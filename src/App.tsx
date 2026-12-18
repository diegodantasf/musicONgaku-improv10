import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Gauge,
  Keyboard,
  Loader2,
  LocateFixed,
  Pause,
  Piano,
  Play,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { PlayAlongEngine } from './audio/playAlongEngine';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SheetMusicView } from './components/SheetMusicView';
import { WaveformScrubber } from './components/WaveformScrubber';
import { getBarAndBeatAtTime, LOOP_PRESETS, scoreData, SECTIONS } from './data/noteEvents';
import type { LoopRange, MetronomeMode } from './data/types';

const SPEEDS = [0.6, 0.75, 0.85, 1.0];
const ZOOM_LEVELS = [1, 1.35, 1.65];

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
  const [loadingSpeed, setLoadingSpeed] = useState(false);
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
  const [selectingLoop, setSelectingLoop] = useState(false);
  const [showLoopMenu, setShowLoopMenu] = useState(false);
  const [showMobileControls, setShowMobileControls] = useState(false);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [sheetZoomIdx, setSheetZoomIdx] = useState(0);

  const lastPianoNonZeroRef = useRef(0.45);
  const sheetZoom = ZOOM_LEVELS[sheetZoomIdx];

  useEffect(() => {
    const engine = new PlayAlongEngine({
      onTimeUpdate: (t, playing) => {
        setCurrentTime(t);
        setIsPlaying(playing);
      },
      onCountIn: (beat) => setCountInBeat(beat),
      onReady: (ready) => setAudioReady(ready),
      onLoadingSpeed: (loading) => setLoadingSpeed(loading),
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
    void engineRef.current?.setPlaybackRate(playbackRate);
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

  // Global keyboard shortcuts for desktop practice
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
  const hasActiveDrawerSetting = loopEnabled || playbackRate !== 1.0 || backingVolume < 0.99;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#121110] text-[#F3EFE8]">
      {/* Sticky Top Studio Header */}
      <header className="safe-pt z-30 shrink-0 border-b border-[#25221f] bg-[#171513]/96 backdrop-blur-md">
        {/* Primary Header Row */}
        <div className="mx-auto flex max-w-[1260px] items-center justify-between gap-2 px-3 py-2 sm:px-5 sm:py-2.5 [@media(max-height:520px)]:py-1.5">
          {/* Left: Piece Title & Metadata */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#3a3123] bg-gradient-to-br from-[#2b2318] to-[#1a1612] text-[#E5A93C] sm:flex">
              <Piano className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1
                className="truncate text-[17px] font-bold leading-none tracking-tight text-[#f7f3ec] sm:text-xl"
                style={{ fontFamily: 'var(--font-serif)', fontVariantNumeric: 'lining-nums' }}
              >
                musicONgaku_improv10
              </h1>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[#8d8478] sm:gap-2">
                <span>3/4</span>
                <span>·</span>
                <span>{Math.round(scoreData.bpm * playbackRate)} BPM</span>
                <span className="hidden xs:inline sm:inline">·</span>
                <span
                  className={`hidden sm:inline ${
                    pianoVolume < 0.02 ? 'text-[#5cc0bf]' : 'text-[#E5A93C]'
                  }`}
                >
                  {pianoVolume < 0.02
                    ? 'Piano Stripped'
                    : `Guide ${Math.round(pianoVolume * 100)}%`}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Clickable Section Pills (Desktop lg+) */}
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
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Strings Cue Pill (md+) */}
            {barsUntilStrings > 0 && barsUntilStrings <= 4 && (
              <div className="hidden items-center gap-1.5 rounded-full border border-[#4AA3A2]/45 bg-[#4AA3A2]/15 px-2.5 py-1 text-[11px] font-medium text-[#81d8d7] md:inline-flex">
                <Sparkles className="h-3 w-3 animate-pulse" />
                Strings in {barsUntilStrings} {barsUntilStrings === 1 ? 'bar' : 'bars'}
              </div>
            )}
            {activeBar >= 25 && (
              <div className="hidden items-center gap-1.5 rounded-full border border-[#4AA3A2]/45 bg-[#4AA3A2]/15 px-2.5 py-1 text-[11px] font-medium text-[#81d8d7] md:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5cc0bf]" />
                Strings Active
              </div>
            )}

            {/* Live Measure + Chord + 3/4 Beat Dots */}
            <div className="flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#12100f] px-2 py-1 sm:gap-2.5 sm:px-2.5 sm:py-1.5">
              <div className="font-mono text-[11px] sm:text-xs">
                <span className="text-[#8e8579]">m.</span>
                <span className="font-semibold text-[#f3efe8]">
                  {activeBar.toString().padStart(2, '0')}
                </span>
                <span className="mx-1 text-[#3c3630] sm:mx-1.5">|</span>
                <span className="font-semibold text-[#E5A93C]">{activeBarInfo.chord}</span>
              </div>
              <div className="flex items-center gap-1" title="3/4 Beat Pulse">
                {[1, 2, 3].map((b) => {
                  const lit = (isPlaying && activeBeat === b) || countInBeat === b;
                  return (
                    <span
                      key={b}
                      className={`h-1.5 w-1.5 rounded-full transition-all duration-75 sm:h-2 sm:w-2 ${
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

            {/* Mobile Portrait Score Zoom Toggle (< md) */}
            <button
              type="button"
              onClick={() => setSheetZoomIdx((i) => (i + 1) % ZOOM_LEVELS.length)}
              title="Zoom Sheet Music"
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors md:hidden ${
                sheetZoom > 1
                  ? 'border-[#E5A93C]/50 bg-[#E5A93C]/15 text-[#f5ca77]'
                  : 'border-[#2b2723] bg-[#1c1a17] text-[#a9a094]'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
              {sheetZoom > 1 && <span className="font-mono text-[10px]">{Math.round(sheetZoom * 100)}%</span>}
            </button>

            {/* Toggle Visual Keyboard */}
            <button
              type="button"
              onClick={() => setShowKeyboard((v) => !v)}
              title="Toggle Live Piano Keyboard & MIDI (K)"
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors sm:px-2.5 ${
                showKeyboard
                  ? 'border-[#E5A93C]/50 bg-[#E5A93C]/15 text-[#f5ca77]'
                  : 'border-[#2b2723] bg-[#1c1a17] text-[#a9a094] hover:border-[#413b35] hover:text-[#f3efe8]'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keys</span>
            </button>

            {/* Toggle Auto-Scroll (visible sm+) */}
            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              title={autoScroll ? 'Auto-scroll ON' : 'Auto-scroll OFF'}
              className={`hidden h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors sm:inline-flex ${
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
              title="Download High-Res Sheet PDF"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#342e27] bg-[#211d19] px-2 text-xs font-medium text-[#ede7dd] transition-colors hover:border-[#E5A93C]/50 hover:bg-[#2a241e] sm:px-2.5"
            >
              <Download className="h-3.5 w-3.5 text-[#E5A93C]" />
              <span className="hidden md:inline">Sheet PDF</span>
            </a>
          </div>
        </div>

        {/* Mobile / Tablet Quick Section Strip (< lg, hidden in short phone landscape) */}
        <div className="no-scrollbar flex items-center justify-between gap-2 overflow-x-auto border-t border-[#211e1b] bg-[#141210]/90 px-3 py-1.5 lg:hidden [@media(max-height:520px)]:hidden">
          <div className="flex items-center gap-1">
            {SECTIONS.map((sec) => {
              const isCurrent = activeBar >= sec.startBar && activeBar <= sec.endBar;
              const isStrings = sec.id === 'outro';
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleSeekToBar(sec.startBar)}
                  className={`shrink-0 cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-all ${
                    isCurrent
                      ? isStrings
                        ? 'bg-[#4AA3A2]/22 text-[#85dad9] shadow-[inset_0_0_0_1px_rgba(74,163,162,0.45)]'
                        : 'bg-[#E5A93C]/22 text-[#f5ca77] shadow-[inset_0_0_0_1px_rgba(229,169,60,0.45)]'
                      : 'text-[#8e8579] active:bg-white/5'
                  }`}
                >
                  {isStrings ? 'Strings' : sec.label}
                  <span className="ml-1 font-mono text-[9px] opacity-65">m.{sec.startBar}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile compact status badge */}
          {barsUntilStrings > 0 && barsUntilStrings <= 4 ? (
            <span className="shrink-0 rounded-full border border-[#4AA3A2]/45 bg-[#4AA3A2]/15 px-2 py-0.5 font-mono text-[10px] text-[#81d8d7]">
              Strings −{barsUntilStrings}
            </span>
          ) : activeBar >= 25 ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#4AA3A2]/40 bg-[#4AA3A2]/12 px-2 py-0.5 text-[10px] font-medium text-[#81d8d7]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#5cc0bf]" /> Strings
            </span>
          ) : null}
        </div>
      </header>

      {/* Main Scrollable Sheet Music Stage */}
      <main
        ref={scrollContainerRef}
        className={`relative flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#1d1a17_0%,_#121110_62%)] ${
          sheetZoom > 1 ? 'overflow-x-auto' : 'overflow-x-hidden'
        }`}
      >
        <SheetMusicView
          currentTime={currentTime}
          countInBeat={countInBeat}
          autoScroll={autoScroll}
          sheetZoom={sheetZoom}
          loopEnabled={loopEnabled}
          loopRange={loopRange}
          selectingLoop={selectingLoop}
          onCancelSelectLoop={() => setSelectingLoop(false)}
          onSeekToBar={handleSeekToBar}
          onSetLoopRange={handleSetLoopRange}
          scrollContainerRef={scrollContainerRef}
        />
      </main>

      {/* Collapsible Live Visual Piano Keyboard & Web MIDI */}
      {showKeyboard && <PianoKeyboard currentTime={currentTime} isPlaying={isPlaying} />}

      {/* Mobile / Tablet Studio Controls & Mixer Sheet Drawer (< lg) */}
      {showMobileControls && (
        <div className="z-40 max-h-[72dvh] shrink-0 overflow-y-auto border-t border-[#322d28] bg-[#1a1715]/98 px-3.5 py-3 shadow-[0_-16px_40px_rgba(0,0,0,0.65)] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-[680px] flex-col gap-3">
            {/* Drawer Header */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#a9a094]">
                Mixer &amp; Practice Controls
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoScroll((v) => !v)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                    autoScroll
                      ? 'border-[#4AA3A2]/45 bg-[#4AA3A2]/15 text-[#7fd5d4]'
                      : 'border-[#2d2925] bg-[#141210] text-[#8d8478]'
                  }`}
                >
                  <LocateFixed className="h-3 w-3" /> Auto-Scroll
                </button>
                <button
                  type="button"
                  onClick={() => setShowMobileControls(false)}
                  aria-label="Close Controls"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#2f2b27] bg-[#141210] text-[#a9a094]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Dual-Stem Faders */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#282420] bg-[#131110] p-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#b9dcdc]">
                    <Volume2 className="h-3.5 w-3.5 text-[#5cc0bf]" /> Bells &amp; Strings
                  </span>
                  <span className="font-mono text-[11px] text-[#7c8c8c]">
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
                  className="studio-slider studio-slider-teal w-full"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      pianoVolume > 0.02 ? 'text-[#f4c975]' : 'text-[#9a9084]'
                    }`}
                  >
                    <Piano className="h-3.5 w-3.5 text-[#E5A93C]" /> Piano Guide
                  </span>
                  <span className="font-mono text-[11px] text-[#8d8478]">
                    {pianoVolume < 0.02 ? 'OFF (Stripped)' : `${Math.round(pianoVolume * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={pianoVolume}
                  onChange={(e) => setPianoVolume(parseFloat(e.target.value))}
                  className="studio-slider studio-slider-amber w-full"
                />
              </div>
            </div>

            {/* Speed + Count-In + Metronome */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-[#282420] bg-[#131110] px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9e9589]">
                  {loadingSpeed ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5A93C]" />
                  ) : (
                    <Gauge className="h-3.5 w-3.5" />
                  )}{' '}
                  Speed
                </span>
                <div className="flex items-center gap-1">
                  {SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackRate(spd)}
                      className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[11px] font-medium ${
                        playbackRate === spd
                          ? 'bg-[#2e2821] text-[#f5ca77]'
                          : 'text-[#847b70]'
                      }`}
                    >
                      {spd === 1 ? '1×' : `${spd}×`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 rounded-lg border border-[#282420] bg-[#131110] px-2.5 py-1.5">
                <button
                  type="button"
                  onClick={() => setCountInEnabled((v) => !v)}
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border py-1 text-[11px] font-medium ${
                    countInEnabled
                      ? 'border-[#E5A93C]/45 bg-[#E5A93C]/15 text-[#f4c975]'
                      : 'border-[#2a2622] text-[#8d8478]'
                  }`}
                >
                  <Timer className="h-3 w-3" /> 1-2-3 Count-In
                </button>
                <button
                  type="button"
                  onClick={cycleMetronome}
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border py-1 text-[11px] font-medium ${
                    metronomeMode !== 'off'
                      ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/15 text-[#7fd5d4]'
                      : 'border-[#2a2622] text-[#8d8478]'
                  }`}
                >
                  {metronomeMode === 'off'
                    ? 'Click: Off'
                    : metronomeMode === 'until-strings'
                      ? 'Click: m.1–24'
                      : 'Click: All'}
                </button>
              </div>
            </div>

            {/* Practice Loops + Touch Bar-Picker */}
            <div className="rounded-lg border border-[#282420] bg-[#131110] p-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#b5aca0]">
                  <Repeat className="h-3.5 w-3.5 text-[#5cc0bf]" />
                  A–B Practice Loop
                  {loopEnabled && (
                    <span className="rounded bg-[#4AA3A2]/20 px-1.5 py-0.5 font-mono text-[10px] text-[#82dad9]">
                      m.{loopRange.startBar}–{loopRange.endBar}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectingLoop(true);
                      setShowMobileControls(false);
                    }}
                    className="cursor-pointer rounded-md border border-[#4AA3A2]/40 bg-[#4AA3A2]/12 px-2 py-1 text-[11px] font-medium text-[#82dad9]"
                  >
                    Tap 2 Bars
                  </button>
                  {loopEnabled && (
                    <button
                      type="button"
                      onClick={() => setLoopEnabled(false)}
                      className="cursor-pointer rounded-md border border-[#322d28] px-2 py-1 text-[11px] text-[#a9a094]"
                    >
                      Off
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {LOOP_PRESETS.map((p) => {
                  const active =
                    loopEnabled &&
                    loopRange.startBar === p.startBar &&
                    loopRange.endBar === p.endBar;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        handleSetLoopRange({ startBar: p.startBar, endBar: p.endBar });
                        setShowMobileControls(false);
                      }}
                      className={`cursor-pointer truncate rounded-md border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/18 text-[#85dad9]'
                          : 'border-[#262320] bg-[#1a1715] text-[#cfc7bc]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Studio Transport & Stem Mixer Dock */}
      <footer className="safe-pb z-30 shrink-0 border-t border-[#262320] bg-[#171513]/96 px-3 pt-2 backdrop-blur-md sm:px-5 sm:pt-2.5 [@media(max-height:520px)]:pt-1.5">
        <div className="mx-auto flex max-w-[1260px] flex-col gap-2 sm:gap-2.5 [@media(max-height:520px)]:gap-1.5">
          {/* Row 1: Interactive Dual-Layer Waveform + Timecode */}
          <div className="flex items-end gap-2 sm:gap-3">
            <span className="mb-1.5 shrink-0 font-mono text-[10px] text-[#a9a094] sm:mb-2.5 sm:text-[11px]">
              {formatTime(currentTime)}
            </span>
            <WaveformScrubber
              currentTime={currentTime}
              pianoVolume={pianoVolume}
              loopEnabled={loopEnabled}
              loopRange={loopRange}
              onSeek={handleSeek}
            />
            <span className="mb-1.5 shrink-0 font-mono text-[10px] text-[#756d63] sm:mb-2.5 sm:text-[11px]">
              {formatTime(scoreData.duration)}
            </span>
          </div>

          {/* Row 2A: Mobile / Tablet Clean Single-Row Transport Bar (< lg) */}
          <div className="flex items-center justify-between gap-2 lg:hidden">
            {/* Transport Cluster */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRestart}
                title="Restart"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#2c2824] bg-[#1e1b18] text-[#b5aca0] active:bg-[#2a2520]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleSeekToBar(activeBar - 1)}
                title="Previous bar"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#2c2824] bg-[#1e1b18] text-[#b5aca0] active:bg-[#2a2520]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!audioReady && false}
                title="Play / Pause"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-gradient-to-b from-[#ebb449] to-[#d49123] text-[#14110c] shadow-[0_4px_16px_rgba(229,169,60,0.42)] active:scale-95"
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
                title="Next bar"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#2c2824] bg-[#1e1b18] text-[#b5aca0] active:bg-[#2a2520]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Mobile Right Controls: Piano Guide + Click + Mixer Drawer */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePianoGuide}
                title="Toggle Piano Guide"
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                  pianoVolume > 0.02
                    ? 'border-[#E5A93C]/50 bg-[#E5A93C]/16 text-[#f5ca77]'
                    : 'border-[#2c2824] bg-[#1e1b18] text-[#8f867a]'
                }`}
              >
                <Piano className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">
                  {pianoVolume > 0.02 ? `${Math.round(pianoVolume * 100)}%` : 'Guide'}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleMetronome}
                title="Cycle 3/4 Click"
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                  metronomeMode !== 'off'
                    ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/16 text-[#7fd5d4]'
                    : 'border-[#2c2824] bg-[#1e1b18] text-[#8f867a]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    metronomeMode === 'off' ? 'bg-[#5a534b]' : 'bg-[#5cc0bf]'
                  }`}
                />
                <span>
                  {metronomeMode === 'off'
                    ? 'Click'
                    : metronomeMode === 'until-strings'
                      ? 'm.1–24'
                      : 'All'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowMobileControls((v) => !v)}
                title="Mixer, Speed & Loop Controls"
                className={`relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                  showMobileControls || hasActiveDrawerSetting
                    ? 'border-[#4AA3A2]/50 bg-[#4AA3A2]/16 text-[#85dad9]'
                    : 'border-[#2c2824] bg-[#1e1b18] text-[#cfc7bc]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Controls</span>
                {hasActiveDrawerSetting && !showMobileControls && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E5A93C]" />
                )}
              </button>
            </div>
          </div>

          {/* Row 2B: Full Desktop Studio Transport + Practice Tools + Dual-Stem Mixer (lg+) */}
          <div className="hidden flex-wrap items-center justify-between gap-x-4 gap-y-2.5 lg:flex">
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
                <span>1-2-3</span>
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

            {/* Pitch-Preserving Speed Selector (Offline Rubber Band R3 stems) */}
            <div className="flex items-center gap-1 rounded-lg border border-[#282420] bg-[#12100f] p-0.5">
              {loadingSpeed ? (
                <Loader2 className="mx-1.5 h-3.5 w-3.5 animate-spin text-[#E5A93C]" />
              ) : (
                <Gauge className="mx-1.5 h-3.5 w-3.5 text-[#7c7368]" />
              )}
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
            <div className="flex items-center gap-4">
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
                    className="studio-slider studio-slider-teal mt-1.5 w-28"
                  />
                </div>
              </div>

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
                    className="studio-slider studio-slider-amber mt-1.5 w-28"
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
