import { scoreData, getBarAndBeatAtTime } from '../data/noteEvents';
import type { LoopRange, MetronomeMode } from '../data/types';

export interface EngineCallbacks {
  onTimeUpdate: (time: number, playing: boolean) => void;
  onCountIn: (beat: number | null) => void;
  onReady: (ready: boolean) => void;
  onLoadingSpeed: (loading: boolean) => void;
  onEnded: () => void;
}

const SPEED_STEMS: Record<number, { backing: string; piano: string }> = {
  1.0: { backing: './audio/backing.mp3', piano: './audio/piano-guide.mp3' },
  0.85: { backing: './audio/backing-85.mp3', piano: './audio/piano-guide-85.mp3' },
  0.75: { backing: './audio/backing-75.mp3', piano: './audio/piano-guide-75.mp3' },
  0.6: { backing: './audio/backing-60.mp3', piano: './audio/piano-guide-60.mp3' },
};

function waitForAudioCanPlay(el: HTMLAudioElement): Promise<void> {
  if (el.readyState >= 3) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      el.removeEventListener('canplay', done);
      el.removeEventListener('loadeddata', done);
      el.removeEventListener('error', done);
      resolve();
    };
    el.addEventListener('canplay', done, { once: true });
    el.addEventListener('loadeddata', done, { once: true });
    el.addEventListener('error', done, { once: true });
  });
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
  private currentSpeed = 1.0;
  private currentSongTime = 0; // Canonical 1.0x song timeline (0..scoreData.duration)
  private metronomeMode: MetronomeMode = 'off';
  private loopEnabled = false;
  private loopRange: LoopRange = { startBar: 9, endBar: 16 };

  private isPlaying = false;
  private isCountingIn = false;
  private mediaUnlocked = false;
  private speedSwitchToken = 0;
  private lastClickKey = '';
  private readyCount = 0;

  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;

    this.backingEl = this.createAudioEl(SPEED_STEMS[1.0].backing);
    this.pianoEl = this.createAudioEl(SPEED_STEMS[1.0].piano);

    const markReady = () => {
      this.readyCount++;
      if (this.readyCount >= 2) {
        this.callbacks.onReady(true);
      }
    };

    this.backingEl.addEventListener('canplaythrough', markReady, { once: true });
    this.pianoEl.addEventListener('canplaythrough', markReady, { once: true });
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
    // Native 1.0x playback always — offline Rubber Band R3 stems handle all slow-down presets cleanly
    el.playbackRate = 1.0;
    return el;
  }

  private toAudioTime(songSeconds: number, speed = this.currentSpeed): number {
    return songSeconds / speed;
  }

  private toSongTime(audioSeconds: number, speed = this.currentSpeed): number {
    return Math.min(scoreData.duration, audioSeconds * speed);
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

  public async setPlaybackRate(rate: number) {
    if (rate === this.currentSpeed) return;
    const stems = SPEED_STEMS[rate] ?? SPEED_STEMS[1.0];
    const token = ++this.speedSwitchToken;

    const savedSongTime = this.getCurrentTime();
    const wasPlaying = this.isPlaying;

    this.cancelCountIn();
    if (wasPlaying) {
      this.backingEl.pause();
      this.pianoEl.pause();
      this.isPlaying = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    this.currentSpeed = rate;
    this.currentSongTime = savedSongTime;
    this.callbacks.onLoadingSpeed(true);

    // Swap src to the offline Rubber Band R3 pre-stretched MP3s (always native 1.0x playbackRate!)
    this.backingEl.src = stems.backing;
    this.pianoEl.src = stems.piano;
    this.backingEl.playbackRate = 1.0;
    this.pianoEl.playbackRate = 1.0;
    this.backingEl.load();
    this.pianoEl.load();

    await Promise.all([
      waitForAudioCanPlay(this.backingEl),
      waitForAudioCanPlay(this.pianoEl),
    ]);

    // Ignore stale switch if user clicked another speed while loading
    if (token !== this.speedSwitchToken) return;

    const targetAudioTime = this.toAudioTime(this.currentSongTime, rate);
    this.backingEl.currentTime = targetAudioTime;
    this.pianoEl.currentTime = targetAudioTime;
    this.lastClickKey = '';
    this.callbacks.onLoadingSpeed(false);
    this.callbacks.onTimeUpdate(this.currentSongTime, wasPlaying);

    if (wasPlaying) {
      await this.startMediaPlayback();
    }
  }

  public setMetronomeMode(mode: MetronomeMode) {
    this.metronomeMode = mode;
  }

  public setLoop(enabled: boolean, range: LoopRange) {
    this.loopEnabled = enabled;
    this.loopRange = range;
  }

  public getCurrentTime(): number {
    if (this.isPlaying) {
      this.currentSongTime = this.toSongTime(this.backingEl.currentTime);
    }
    return this.currentSongTime;
  }

  public seek(songSeconds: number) {
    const clamped = Math.max(0, Math.min(scoreData.duration - 0.05, songSeconds));
    this.cancelCountIn();
    this.currentSongTime = clamped;
    const audioTime = this.toAudioTime(clamped);
    if (this.backingEl.readyState >= 1) {
      this.backingEl.currentTime = audioTime;
    }
    if (this.pianoEl.readyState >= 1) {
      this.pianoEl.currentTime = audioTime;
    }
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
    const savedAudioTime = this.toAudioTime(this.currentSongTime);
    this.backingEl.muted = true;
    this.pianoEl.muted = true;
    try {
      await Promise.all([this.backingEl.play(), this.pianoEl.play()]);
      this.backingEl.pause();
      this.pianoEl.pause();
      this.backingEl.currentTime = savedAudioTime;
      this.pianoEl.currentTime = savedAudioTime;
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

    // Ensure target stems are loaded
    if (this.backingEl.readyState < 2 || this.pianoEl.readyState < 2) {
      this.callbacks.onLoadingSpeed(true);
      await Promise.all([
        waitForAudioCanPlay(this.backingEl),
        waitForAudioCanPlay(this.pianoEl),
      ]);
      this.callbacks.onLoadingSpeed(false);
    }

    // Rewind if at very end or outside active loop
    if (this.currentSongTime >= scoreData.duration - 0.25) {
      const startT = this.loopEnabled
        ? scoreData.bars[this.loopRange.startBar - 1].start
        : 0;
      this.currentSongTime = startT;
    } else if (this.loopEnabled) {
      const loopStart = scoreData.bars[this.loopRange.startBar - 1].start;
      const loopEnd = scoreData.bars[this.loopRange.endBar - 1].end;
      if (this.currentSongTime < loopStart - 0.05 || this.currentSongTime >= loopEnd - 0.05) {
        this.currentSongTime = loopStart;
      }
    }

    const audioTime = this.toAudioTime(this.currentSongTime);
    this.backingEl.currentTime = audioTime;
    this.pianoEl.currentTime = audioTime;

    if (withCountIn) {
      await this.unlockMobileMedia();
      this.isCountingIn = true;
      const beatMs = ((scoreData.barPeriod / 3) / this.currentSpeed) * 1000;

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
    this.backingEl.playbackRate = 1.0;
    this.pianoEl.playbackRate = 1.0;
    const targetAudioTime = this.toAudioTime(this.currentSongTime);
    if (Math.abs(this.backingEl.currentTime - targetAudioTime) > 0.04) {
      this.backingEl.currentTime = targetAudioTime;
    }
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
    if (this.isPlaying) {
      this.currentSongTime = this.toSongTime(this.backingEl.currentTime);
    }
    this.backingEl.pause();
    this.pianoEl.pause();
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.callbacks.onTimeUpdate(this.currentSongTime, false);
  }

  private jumpToLoopStart() {
    const startT = scoreData.bars[this.loopRange.startBar - 1].start;
    this.currentSongTime = startT;
    const audioTime = this.toAudioTime(startT);
    this.backingEl.currentTime = audioTime;
    this.pianoEl.currentTime = audioTime;
    this.lastClickKey = '';
  }

  private startTickLoop() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    const tick = () => {
      if (!this.isPlaying) return;
      const audioT = this.backingEl.currentTime;
      const songT = this.toSongTime(audioT);
      this.currentSongTime = songT;

      // Keep piano guide tightly sample-synced to backing track
      if (Math.abs(this.pianoEl.currentTime - audioT) > 0.03) {
        this.pianoEl.currentTime = audioT;
      }

      // Enforce A-B loop cleanly in canonical song time
      if (this.loopEnabled) {
        const endT = scoreData.bars[this.loopRange.endBar - 1].end;
        if (songT >= endT - 0.02 * this.currentSpeed) {
          this.jumpToLoopStart();
          this.callbacks.onTimeUpdate(this.currentSongTime, true);
          this.rafId = requestAnimationFrame(tick);
          return;
        }
      }

      // Smart Metronome click trigger on beat boundaries
      if (this.metronomeMode !== 'off' && songT >= scoreData.firstBarStart - 0.015) {
        const { bar, beat } = getBarAndBeatAtTime(songT + 0.012 * this.currentSpeed);
        const shouldClick =
          this.metronomeMode === 'always' ||
          (this.metronomeMode === 'until-strings' && bar <= 24);
        const key = `${bar}-${beat}`;
        if (shouldClick && key !== this.lastClickKey) {
          this.lastClickKey = key;
          this.playClick(beat === 1, 0.22);
        }
      }

      this.callbacks.onTimeUpdate(songT, true);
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
