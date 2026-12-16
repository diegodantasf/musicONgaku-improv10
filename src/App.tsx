import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Gauge,
  Keyboard,
  LocateFixed,
  Pause,
  Piano,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PlayAlongEngine } from './audio/playAlongEngine';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SheetMusicView } from './components/SheetMusicView';
import { WaveformScrubber } from './components/WaveformScrubber';
import { getBarAndBeatAtTime, LOOP_PRESETS, scoreData, SECTIONS } from './data/noteEvents';
import type { LoopRange, MetronomeMode } from './data/types';

const SPEEDS = [0.6, 0.75, 0.85, 1.0];

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export default function App() {
  const engineRef = useRef<PlayAlongEngine | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const [audioReady, setAudioReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);

  // Studio controls (Piano stripped by default: 0% piano, 100% backing bells+strings!)
  const [backingVolume, setBackingVolume] = useState(1.0);
  const [pianoVolume, setPianoVolume] = useState(0.0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [metronomeMode, setMetronomeMode] = useState<MetronomeMode>('off');
  const [countInEnabled, setCountInEnabled] = useState(true);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopRange, setLoopRange] = useState<LoopRange>({ startBar: 9, endBar: 16 });
  const [showLoopMenu, setShowLoopMenu] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);

  const lastPianoNonZeroRef = useRef(0.45);

  useEffect(() => {
    const engine = new PlayAlongEngine({
      onTimeUpdate: (t, playing) => {
        setCurrentTime(t);
        setIsPlaying(playing);
      },
      onCountIn: (beat) => setCountInBeat(beat),
      onReady: (ready) => setAudioReady(ready),
      onEnded: () => setIsPlaying(false),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setBackingVolume(backingVolume);
  }, [backingVolume]);

  useEffect(() => {
    engineRef.current?.setPianoVolume(pianoVolume);
    if (pianoVolume > 0.02) lastPianoNonZeroRef.current = pianoVolume;
  }, [pianoVolume]);

  useEffect(() => {
    engineRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    engineRef.current?.setMetronomeMode(metronomeMode);
  }, [metronomeMode]);

  useEffect(() => {
    engineRef.current?.setLoop(loopEnabled, loopRange);
  }, [loopEnabled, loopRange]);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying || countInBeat !== null) {
      engine.pause();
      setIsPlaying(false);
    } else {
      const atStart = engine.getCurrentTime() < 0.25;
      const atLoopStart =
        loopEnabled &&
        Math.abs(engine.getCurrentTime() - scoreData.bars[loopRange.startBar - 1].start) < 0.25;
      const useCountIn = countInEnabled && (atStart || atLoopStart);
      void engine.play(useCountIn);
    }
  }, [isPlaying, countInBeat, countInEnabled, loopEnabled, loopRange]);

  const handleSeek = useCallback((seconds: number) => {
    engineRef.current?.seek(seconds);
  }, []);

  const handleSeekToBar = useCallback((bar: number) => {
    const clamped = Math.max(1, Math.min(40, bar));
    const t = clamped === 1 ? 0 : scoreData.bars[clamped - 1].start;
    engineRef.current?.seek(t);
  }, []);

  const handleRestart = useCallback(() => {
    const startBar = loopEnabled ? loopRange.startBar : 1;
    const t = startBar === 1 ? 0 : scoreData.bars[startBar - 1].start;
    engineRef.current?.seek(t);
  }, [loopEnabled, loopRange]);

  const cycleMetronome = useCallback(() => {
    setMetronomeMode((prev) =>
      prev === 'off' ? 'until-strings' : prev === 'until-strings' ? 'always' : 'off'
    );
  }, []);

  const togglePianoGuide = useCallback(() => {
    setPianoVolume((prev) => (prev > 0.02 ? 0 : lastPianoNonZeroRef.current));
  }, []);

  const handleSetLoopRange = useCallback((range: LoopRange) => {
    setLoopRange(range);
    setLoopEnabled(true);
    engineRef.current?.seek(scoreData.bars[range.startBar - 1].start);
  }, []);

  // Global keyboard shortcuts for hands-free piano practice
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const { bar } = getBarAndBeatAtTime(engineRef.current?.getCurrentTime() ?? 0);

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          handleTogglePlay();
          break;
        case 'KeyR':
          e.preventDefault();
          handleRestart();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          handleSeekToBar(bar - 1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          handleSeekToBar(bar + 1);
          break;
        case 'KeyM':
          e.preventDefault();
          cycleMetronome();
          break;
        case 'KeyP':
          e.preventDefault();
          togglePianoGuide();
          break;
        case 'KeyL':
          e.preventDefault();
          setLoopEnabled((v) => !v);
          break;
        case 'KeyK':
          e.preventDefault();
          setShowKeyboard((v) => !v);
          break;
        case 'Digit1':
          handleSeekToBar(1);
          break;
        case 'Digit2':
          handleSeekToBar(9);
          break;
        case 'Digit3':
          handleSeekToBar(17);
          break;
        case 'Digit4':
          handleSeekToBar(25);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handleRestart, handleSeekToBar, cycleMetronome, togglePianoGuide]);

  const { bar: activeBar, beat: activeBeat } = getBarAndBeatAtTime(currentTime);
  const activeBarInfo = scoreData.bars[activeBar - 1];
  const barsUntilStrings = activeBar < 25 ? 25 - activeBar : 0;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#121110] text-[#F3EFE8]">
      {/* Sticky Top Studio Header */}
      <header className="z-30 shrink-0 border-b border-[#25221f] bg-[#171513]/95 px-3 py-2.5 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex max-w-[1260px] flex-wrap items-center justify-between gap-2.5">
          {/* Left: Piece Title & Metadata */}
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a3123] bg-gradient-to-br from-[#2b2318] to-[#1a1612] text-[#E5A93C]">
              <Piano className="h-4 w-4" />
            </div>
            <div>
              <h1
                className="text-lg font-bold leading-none tracking-tight text-[#f7f3ec] sm:text-xl"
                style={{ fontFamily: 'var(--font-serif)', fontVariantNumeric: 'lining-nums' }}
              >
                musicONgaku_improv10
              </h1>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[#8d8478]">
                <span>3/4</span>
                <span>·</span>
                <span>{Math.round(scoreData.bpm * playbackRate)} BPM</span>
                <span>·</span>
                <span className={pianoVolume < 0.02 ? 'text-[#5cc0bf]' : 'text-[#E5A93C]'}>
                  {pianoVolume < 0.02 ? 'Piano Stripped' : `Guide ${Math.round(pianoVolume * 100)}%`}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Clickable Section Pills */}
          <nav className="hidden items-center gap-1 rounded-lg border border-[#272420] bg-[#12100f] p-1 lg:flex">
            {SECTIONS.map((sec) => {
              const isCurrent = activeBar >= sec.startBar && activeBar <= sec.endBar;
              const isStrings = sec.id === 'outro';
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleSeekToBar(sec.startBar)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-all ${
                    isCurrent
                      ? isStrings
                        ? 'bg-[#4AA3A2]/20 text-[#7fd5d4] shadow-[inset_0_0_0_1px_rgba(74,163,162,0.45)]'
                        : 'bg-[#E5A93C]/20 text-[#f5ca77] shadow-[inset_0_0_0_1px_rgba(229,169,60,0.45)]'
                      : 'text-[#8e8579] hover:bg-white/5 hover:text-[#e5dfd5]'
                  }`}
                >
                  {sec.label}
                  <span className="ml-1.5 font-mono text-[10px] opacity-65">m.{sec.startBar}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Live Measure/Beat Monitor + Tools */}
          <div className="flex items-center gap-2">
            {/* Strings Cue Pill */}
            {barsUntilStrings > 0 && barsUntilStrings <= 4 && (
              <div className="hidden items-center gap-1.5 rounded-full border border-[#4AA3A2]/45 bg-[#4AA3A2]/15 px-2.5 py-1 text-[11px] font-medium text-[#81d8d7] sm:inline-flex">
                <Sparkles className="h-3 w-3 animate-pulse" />
                Strings in {barsUntilStrings} {barsUntilStrings === 1 ? 'bar' : 'bars'}
              </div>
            )}
            {activeBar >= 25 && (
              <div className="hidden items-center gap-1.5 rounded-full border border-[#4AA3A2]/45 bg-[#4AA3A2]/15 px-2.5 py-1 text-[11px] font-medium text-[#81d8d7] sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5cc0bf]" />
                Strings Active
              </div>
            )}

            {/* Live Measure + Chord + 3/4 Beat Dots */}
            <div className="flex items-center gap-2.5 rounded-lg border border-[#2a2622] bg-[#12100f] px-2.5 py-1.5">
              <div className="font-mono text-xs">
                <span className="text-[#8e8579]">m.</span>
                <span className="font-semibold text-[#f3efe8]">
                  {activeBar.toString().padStart(2, '0')}
                </span>
                <span className="mx-1.5 text-[#3c3630]">|</span>
                <span className="font-semibold text-[#E5A93C]">{activeBarInfo.chord}</span>
              </div>
              <div className="flex items-center gap-1" title="3/4 Beat Pulse">
                {[1, 2, 3].map((b) => {
                  const lit = (isPlaying && activeBeat === b) || countInBeat === b;
                  return (
                    <span
                      key={b}
                      className={`h-2 w-2 rounded-full transition-all duration-75 ${
                        lit
                          ? b === 1
                            ? 'scale-115 bg-[#E5A93C] shadow-[0_0_8px_rgba(229,169,60,0.85)]'
                            : 'scale-105 bg-[#5cc0bf]'
                          : 'bg-[#2f2b27]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Toggle Visual Keyboard */}
            <button
              type="button"
              onClick={() => setShowKeyboard((v) => !v)}
              title="Toggle Live Piano Keyboard & MIDI (K)"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showKeyboard
                  ? 'border-[#E5A93C]/50 bg-[#E5A93C]/15 text-[#f5ca77]'
                  : 'border-[#2b2723] bg-[#1c1a17] text-[#a9a094] hover:border-[#413b35] hover:text-[#f3efe8]'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keys</span>
            </button>

            {/* Toggle Auto-Scroll */}
            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              title={autoScroll ? 'Auto-scroll ON' : 'Auto-scroll OFF'}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                autoScroll
                  ? 'border-[#4AA3A2]/45 bg-[#4AA3A2]/15 text-[#7fd5d4]'
                  : 'border-[#2b2723] bg-[#1c1a17] text-[#8d8478] hover:text-[#f3efe8]'
              }`}
            >
              <LocateFixed className="h-3.5 w-3.5" />
            </button>

            {/* Download High-Res Sheet PDF */}
            <a
              href="./score/musicONgaku_improv10.pdf"
              download="musicONgaku_improv10.pdf"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#342e27] bg-[#211d19] px-2.5 py-1.5 text-xs font-medium text-[#ede7dd] transition-colors hover:border-[#E5A93C]/50 hover:bg-[#2a241e]"
            >
              <Download className="h-3.5 w-3.5 text-[#E5A93C]" />
              <span className="hidden md:inline">Sheet PDF</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Scrollable Sheet Music Stage */}
      <main
        ref={scrollContainerRef}
        className="relative flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#1d1a17_0%,_#121110_62%)]"
      >
        <SheetMusicView
          currentTime={currentTime}
          countInBeat={countInBeat}
          autoScroll={autoScroll}
          loopEnabled={loopEnabled}
          loopRange={loopRange}
          onSeekToBar={handleSeekToBar}
          onSetLoopRange={handleSetLoopRange}
          scrollContainerRef={scrollContainerRef}
        />
      </main>

      {/* Collapsible Live Visual Piano Keyboard & Web MIDI */}
      {showKeyboard && <PianoKeyboard currentTime={currentTime} isPlaying={isPlaying} />}

      {/* Sticky Bottom Studio Transport & Stem Mixer Dock */}
      <footer className="z-30 shrink-0 border-t border-[#262320] bg-[#171513]/96 px-3 py-2.5 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex max-w-[1260px] flex-col gap-2.5">
          {/* Row 1: Interactive Dual-Layer Waveform + Timecode */}
          <div className="flex items-end gap-3">
            <span className="mb-2.5 shrink-0 font-mono text-[11px] text-[#a9a094]">
              {formatTime(currentTime)}
            </span>
            <WaveformScrubber
              currentTime={currentTime}
              pianoVolume={pianoVolume}
              loopEnabled={loopEnabled}
              loopRange={loopRange}
              onSeek={handleSeek}
            />
            <span className="mb-2.5 shrink-0 font-mono text-[11px] text-[#756d63]">
              {formatTime(scoreData.duration)}
            </span>
          </div>

          {/* Row 2: Transport + Practice Tools + Dual-Stem Mixer */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            {/* Transport Cluster */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRestart}
                title="Restart (R)"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#2c2824] bg-[#1e1b18] text-[#b5aca0] transition-colors hover:border-[#443e37] hover:text-[#f3efe8]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleSeekToBar(activeBar - 1)}
                title="Previous bar (←)"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#2c2824] bg-[#1e1b18] text-[#b5aca0] transition-colors hover:border-[#443e37] hover:text-[#f3efe8]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!audioReady && false}
                title="Play / Pause (Space)"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-gradient-to-b from-[#ebb449] to-[#d49123] text-[#14110c] shadow-[0_4px_18px_rgba(229,169,60,0.4)] transition-transform hover:scale-105 active:scale-95"
              >
                {isPlaying || countInBeat !== null ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSeekToBar(activeBar + 1)}
                title="Next bar (→)"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#2c2824] bg-[#1e1b18] text-[#b5aca0] transition-colors hover:border-[#443e37] hover:text-[#f3efe8]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <div className="mx-1 h-5 w-px bg-[#2a2622]" />

              {/* Count-in Toggle */}
              <button
                type="button"
                onClick={() => setCountInEnabled((v) => !v)}
                title="1-bar Count-In (1-2-3) before starting at m.1 or loop start"
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  countInEnabled
                    ? 'border-[#E5A93C]/45 bg-[#E5A93C]/15 text-[#f4c975]'
                    : 'border-[#2c2824] bg-[#1e1b18] text-[#8d8478] hover:text-[#e5dfd5]'
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">1-2-3</span>
              </button>

              {/* Smart Metronome Toggle */}
              <button
                type="button"
                onClick={cycleMetronome}
                title="Cycle 3/4 Metronome: Off → Until Strings (m.1–24) → Always (M)"
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  metronomeMode !== 'off'
                    ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/15 text-[#7fd5d4]'
                    : 'border-[#2c2824] bg-[#1e1b18] text-[#8d8478] hover:text-[#e5dfd5]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    metronomeMode === 'off' ? 'bg-[#5a534b]' : 'bg-[#5cc0bf]'
                  }`}
                />
                <span>
                  {metronomeMode === 'off'
                    ? 'Click Off'
                    : metronomeMode === 'until-strings'
                      ? 'Click m.1–24'
                      : 'Click All'}
                </span>
              </button>

              {/* Practice Loop + Presets */}
              <div className="relative">
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setLoopEnabled((v) => !v)}
                    title="Toggle A-B Loop (L)"
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-l-lg border px-2.5 text-xs font-medium transition-colors ${
                      loopEnabled
                        ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/18 text-[#7fd5d4]'
                        : 'border-[#2c2824] bg-[#1e1b18] text-[#8d8478] hover:text-[#e5dfd5]'
                    }`}
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    <span className="font-mono text-[11px]">
                      {loopEnabled ? `m.${loopRange.startBar}–${loopRange.endBar}` : 'Loop'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLoopMenu((v) => !v)}
                    title="Choose Loop Section"
                    className={`inline-flex h-8 cursor-pointer items-center rounded-r-lg border border-l-0 px-1.5 text-[10px] transition-colors ${
                      loopEnabled
                        ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/18 text-[#7fd5d4]'
                        : 'border-[#2c2824] bg-[#1e1b18] text-[#8d8478] hover:text-[#e5dfd5]'
                    }`}
                  >
                    ▾
                  </button>
                </div>

                {showLoopMenu && (
                  <div className="absolute bottom-10 left-0 z-50 w-48 rounded-lg border border-[#342f2a] bg-[#1b1816] p-1 shadow-2xl">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#7d7468]">
                      Practice Loops
                    </div>
                    {LOOP_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          handleSetLoopRange({ startBar: p.startBar, endBar: p.endBar });
                          setShowLoopMenu(false);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[#dfd8ce] transition-colors hover:bg-[#2a2520]"
                      >
                        <span>{p.label}</span>
                      </button>
                    ))}
                    {loopEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoopEnabled(false);
                          setShowLoopMenu(false);
                        }}
                        className="mt-1 flex w-full cursor-pointer items-center justify-center rounded-md border-t border-[#2b2723] px-2 py-1.5 text-xs text-[#9c9285] hover:bg-[#2a2520] hover:text-[#f3efe8]"
                      >
                        Clear Loop
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Pitch-Preserving Speed Selector */}
            <div className="flex items-center gap-1 rounded-lg border border-[#282420] bg-[#12100f] p-0.5">
              <Gauge className="mx-1.5 h-3.5 w-3.5 text-[#7c7368]" />
              {SPEEDS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackRate(spd)}
                  className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                    playbackRate === spd
                      ? 'bg-[#2a2520] text-[#f5ca77]'
                      : 'text-[#847b70] hover:text-[#e5dfd5]'
                  }`}
                >
                  {spd === 1 ? '1×' : `${spd}×`}
                </button>
              ))}
            </div>

            {/* Dual-Stem Studio Mixer: Stripped Backing + Optional Piano Guide */}
            <div className="flex flex-wrap items-center gap-4">
              {/* Backing (Bells + Strings) */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBackingVolume((v) => (v > 0 ? 0 : 1))}
                  title="Mute / Unmute Backing Track (Bells & Strings)"
                  className="cursor-pointer text-[#5cc0bf] hover:text-[#8be0df]"
                >
                  {backingVolume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#70685e]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <div className="flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
                    <span className="font-medium text-[#b9dcdc]">Bells &amp; Strings</span>
                    <span className="font-mono text-[#7c8c8c]">
                      {Math.round(backingVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={backingVolume}
                    onChange={(e) => setBackingVolume(parseFloat(e.target.value))}
                    className="studio-slider studio-slider-teal mt-1.5 w-24 sm:w-28"
                  />
                </div>
              </div>

              {/* Optional Piano Guide (0% default = completely stripped!) */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePianoGuide}
                  title="Toggle Original Piano Guide (P)"
                  className={`cursor-pointer transition-colors ${
                    pianoVolume > 0.02 ? 'text-[#E5A93C]' : 'text-[#6c645a] hover:text-[#b7aea2]'
                  }`}
                >
                  <Piano className="h-3.5 w-3.5" />
                </button>
                <div className="flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
                    <span
                      className={`font-medium ${
                        pianoVolume > 0.02 ? 'text-[#f4c975]' : 'text-[#8c8377]'
                      }`}
                    >
                      Piano Guide
                    </span>
                    <span className="font-mono text-[#7c7469]">
                      {pianoVolume < 0.02 ? 'OFF' : `${Math.round(pianoVolume * 100)}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={pianoVolume}
                    onChange={(e) => setPianoVolume(parseFloat(e.target.value))}
                    className="studio-slider studio-slider-amber mt-1.5 w-24 sm:w-28"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
