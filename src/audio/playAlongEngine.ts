import { scoreData, getBarAndBeatAtTime } from '../data/noteEvents';
import type { LoopRange, MetronomeMode } from '../data/types';

export interface EngineCallbacks {
  onTimeUpdate: (time: number, playing: boolean) => void;
  onCountIn: (beat: number | null) => void;
  onReady: (ready: boolean) => void;
  onEnded: () => void;
}

export class PlayAlongEngine {
  private ctx: AudioContext | null = null;
  private backingEl: HTMLAudioElement;
  private pianoEl: HTMLAudioElement;
  private backingGain: GainNode | null = null;
  private pianoGain: GainNode | null = null;
  private nodesConnected = false;

  private rafId: number | null = null;
  private countInTimerIds: number[] = [];

  private backingVolume = 1.0;
  private pianoVolume = 0.0; // Default: stripped of piano!
  private playbackRate = 1.0;
  private metronomeMode: MetronomeMode = 'off';
  private loopEnabled = false;
  private loopRange: LoopRange = { startBar: 9, endBar: 16 };

  private isPlaying = false;
  private isCountingIn = false;
  private mediaUnlocked = false;
  private lastClickKey = '';
  private readyCount = 0;

  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;

    this.backingEl = this.createAudioEl('./audio/backing.mp3');
    this.pianoEl = this.createAudioEl('./audio/piano-guide.mp3');

    const markReady = () => {
      this.readyCount++;
      if (this.readyCount >= 2) {
        this.callbacks.onReady(true);
      }
    };

    this.backingEl.addEventListener('canplaythrough', markReady, { once: true });
    this.pianoEl.addEventListener('canplaythrough', markReady, { once: true });
    // Fallback if cached / already ready
    this.backingEl.addEventListener('loadeddata', () => {
      if (this.backingEl.readyState >= 2 && this.pianoEl.readyState >= 2) {
        this.callbacks.onReady(true);
      }
    });
    this.pianoEl.addEventListener('loadeddata', () => {
      if (this.backingEl.readyState >= 2 && this.pianoEl.readyState >= 2) {
        this.callbacks.onReady(true);
      }
    });

    this.backingEl.addEventListener('ended', () => {
      if (this.loopEnabled) {
        this.jumpToLoopStart();
      } else {
        this.pause();
        this.callbacks.onEnded();
      }
    });
  }

  private createAudioEl(src: string): HTMLAudioElement {
    const el = new Audio(src);
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    // Preserve concert pitch when changing tempo
    const anyEl = el as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    anyEl.preservesPitch = true;
    anyEl.mozPreservesPitch = true;
    anyEl.webkitPreservesPitch = true;
    return el;
  }

  private ensureAudioGraph() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.nodesConnected && this.ctx) {
      const backSrc = this.ctx.createMediaElementSource(this.backingEl);
      const pianoSrc = this.ctx.createMediaElementSource(this.pianoEl);

      this.backingGain = this.ctx.createGain();
      this.pianoGain = this.ctx.createGain();
      this.backingGain.gain.value = this.backingVolume;
      this.pianoGain.gain.value = this.pianoVolume;

      backSrc.connect(this.backingGain).connect(this.ctx.destination);
      pianoSrc.connect(this.pianoGain).connect(this.ctx.destination);
      this.nodesConnected = true;
    }
  }

  public playClick(accent: boolean, gainLevel = 0.24) {
    this.ensureAudioGraph();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Warm woodblock click: short pitched triangle + subtle woody overtone
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1046.5 : 783.99, now);
    osc2.frequency.setValueAtTime(accent ? 1567.98 : 1174.66, now);

    const peak = accent ? gainLevel : gainLevel * 0.62;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (accent ? 0.065 : 0.048));

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.08);
    osc2.stop(now + 0.08);
  }

  public setBackingVolume(vol: number) {
    this.backingVolume = Math.max(0, Math.min(1, vol));
    if (this.backingGain && this.ctx) {
      this.backingGain.gain.setTargetAtTime(this.backingVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setPianoVolume(vol: number) {
    this.pianoVolume = Math.max(0, Math.min(1, vol));
    if (this.pianoGain && this.ctx) {
      this.pianoGain.gain.setTargetAtTime(this.pianoVolume, this.ctx.currentTime, 0.015);
    }
  }

  public setPlaybackRate(rate: number) {
    this.playbackRate = rate;
    this.backingEl.playbackRate = rate;
    this.pianoEl.playbackRate = rate;
  }

  public setMetronomeMode(mode: MetronomeMode) {
    this.metronomeMode = mode;
  }

  public setLoop(enabled: boolean, range: LoopRange) {
    this.loopEnabled = enabled;
    this.loopRange = range;
  }

  public getCurrentTime(): number {
    return this.backingEl.currentTime;
  }

  public seek(seconds: number) {
    const clamped = Math.max(0, Math.min(scoreData.duration - 0.05, seconds));
    this.cancelCountIn();
    this.backingEl.currentTime = clamped;
    this.pianoEl.currentTime = clamped;
    this.lastClickKey = '';
    this.callbacks.onTimeUpdate(clamped, this.isPlaying);
  }

  private cancelCountIn() {
    for (const id of this.countInTimerIds) {
      window.clearTimeout(id);
    }
    this.countInTimerIds = [];
    if (this.isCountingIn) {
      this.isCountingIn = false;
      this.callbacks.onCountIn(null);
    }
  }

  private async unlockMobileMedia() {
    if (this.mediaUnlocked) return;
    // Synchronously bless both HTMLAudioElements inside the user's tap gesture
    // so delayed playback after a 1-2-3 count-in is never blocked on Mobile Chrome / iOS Safari.
    const savedTime = this.backingEl.currentTime;
    this.backingEl.muted = true;
    this.pianoEl.muted = true;
    try {
      await Promise.all([this.backingEl.play(), this.pianoEl.play()]);
      this.backingEl.pause();
      this.pianoEl.pause();
      this.backingEl.currentTime = savedTime;
      this.pianoEl.currentTime = savedTime;
      this.mediaUnlocked = true;
    } catch {
      // Ignore if already allowed or interrupted
    } finally {
      this.backingEl.muted = false;
      this.pianoEl.muted = false;
    }
  }

  public async play(withCountIn = false) {
    this.ensureAudioGraph();
    this.cancelCountIn();

    // If at very end, rewind to start (or loop start)
    if (this.backingEl.currentTime >= scoreData.duration - 0.25) {
      const startT = this.loopEnabled
        ? scoreData.bars[this.loopRange.startBar - 1].start
        : 0;
      this.backingEl.currentTime = startT;
      this.pianoEl.currentTime = startT;
    } else if (this.loopEnabled) {
      const loopStart = scoreData.bars[this.loopRange.startBar - 1].start;
      const loopEnd = scoreData.bars[this.loopRange.endBar - 1].end;
      if (this.backingEl.currentTime < loopStart - 0.05 || this.backingEl.currentTime >= loopEnd - 0.05) {
        this.backingEl.currentTime = loopStart;
        this.pianoEl.currentTime = loopStart;
      }
    }

    if (withCountIn) {
      // Unlock mobile audio elements immediately during user gesture before setTimeout count-in!
      await this.unlockMobileMedia();
      this.isCountingIn = true;
      const beatMs = ((scoreData.barPeriod / 3) / this.playbackRate) * 1000;

      // Beat 1, 2, 3 count-in, then start playback!
      [1, 2, 3].forEach((beatNum, idx) => {
        const id = window.setTimeout(() => {
          if (!this.isCountingIn) return;
          this.playClick(beatNum === 1, 0.30);
          this.callbacks.onCountIn(beatNum);
        }, Math.round(idx * beatMs));
        this.countInTimerIds.push(id);
      });

      const startId = window.setTimeout(() => {
        if (!this.isCountingIn) return;
        this.isCountingIn = false;
        this.callbacks.onCountIn(null);
        void this.startMediaPlayback();
      }, Math.round(3 * beatMs));
      this.countInTimerIds.push(startId);
      return;
    }

    await this.startMediaPlayback();
  }

  private async startMediaPlayback() {
    this.backingEl.playbackRate = this.playbackRate;
    this.pianoEl.playbackRate = this.playbackRate;
    this.pianoEl.currentTime = this.backingEl.currentTime;
    this.lastClickKey = '';

    try {
      await Promise.all([this.backingEl.play(), this.pianoEl.play()]);
      this.isPlaying = true;
      this.startTickLoop();
    } catch (err) {
      console.error('Playback start error:', err);
      this.isPlaying = false;
    }
  }

  public pause() {
    this.cancelCountIn();
    this.backingEl.pause();
    this.pianoEl.pause();
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.callbacks.onTimeUpdate(this.backingEl.currentTime, false);
  }

  private jumpToLoopStart() {
    const startT = scoreData.bars[this.loopRange.startBar - 1].start;
    this.backingEl.currentTime = startT;
    this.pianoEl.currentTime = startT;
    this.lastClickKey = '';
  }

  private startTickLoop() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    const tick = () => {
      if (!this.isPlaying) return;
      const t = this.backingEl.currentTime;

      // Keep piano guide tightly sample-synced to backing track
      if (Math.abs(this.pianoEl.currentTime - t) > 0.03) {
        this.pianoEl.currentTime = t;
      }

      // Enforce A-B loop cleanly
      if (this.loopEnabled) {
        const endT = scoreData.bars[this.loopRange.endBar - 1].end;
        if (t >= endT - 0.02) {
          this.jumpToLoopStart();
          this.callbacks.onTimeUpdate(this.backingEl.currentTime, true);
          this.rafId = requestAnimationFrame(tick);
          return;
        }
      }

      // Smart Metronome click trigger on beat boundaries
      if (this.metronomeMode !== 'off' && t >= scoreData.firstBarStart - 0.015) {
        const { bar, beat } = getBarAndBeatAtTime(t + 0.012);
        const shouldClick =
          this.metronomeMode === 'always' ||
          (this.metronomeMode === 'until-strings' && bar <= 24);
        const key = `${bar}-${beat}`;
        if (shouldClick && key !== this.lastClickKey) {
          this.lastClickKey = key;
          this.playClick(beat === 1, 0.22);
        }
      }

      this.callbacks.onTimeUpdate(t, true);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.pause();
    this.backingEl.src = '';
    this.pianoEl.src = '';
    if (this.ctx) {
      void this.ctx.close();
    }
  }
}
