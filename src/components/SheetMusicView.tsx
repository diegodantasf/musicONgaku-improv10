import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { getBarAndBeatAtTime, getPlayheadX, scoreData } from '../data/noteEvents';
import type { BarInfo, LoopRange } from '../data/types';

interface SheetMusicViewProps {
  currentTime: number;
  countInBeat: number | null;
  autoScroll: boolean;
  sheetZoom: number;
  loopEnabled: boolean;
  loopRange: LoopRange;
  selectingLoop: boolean;
  onCancelSelectLoop: () => void;
  onSeekToBar: (bar: number) => void;
  onSetLoopRange: (range: LoopRange) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

export const SheetMusicView: React.FC<SheetMusicViewProps> = ({
  currentTime,
  countInBeat,
  autoScroll,
  sheetZoom,
  loopEnabled,
  loopRange,
  selectingLoop,
  onCancelSelectLoop,
  onSeekToBar,
  onSetLoopRange,
  scrollContainerRef,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const lastSystemRef = useRef<number>(0);
  const lastBarRef = useRef<number>(1);
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const [loopAnchor, setLoopAnchor] = useState<number | null>(null);
  const [resizeTick, setResizeTick] = useState(0);

  // Re-center active measure smoothly if user rotates phone between portrait & landscape
  useEffect(() => {
    const onResize = () => {
      lastSystemRef.current = -1;
      setResizeTick((t) => t + 1);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { barIndex, bar: activeBar, beatFloat } = getBarAndBeatAtTime(currentTime);
  const activeBarInfo = scoreData.bars[barIndex];
  const activeSystem = activeBarInfo.box.system;
  const playheadX = getPlayheadX(barIndex, beatFloat);
  const { width: vbW, height: vbH } = scoreData.svgViewBox;

  // Clear pending anchor if selectingLoop is toggled off externally
  useEffect(() => {
    if (!selectingLoop) setLoopAnchor(null);
  }, [selectingLoop]);

  // Smooth auto-scroll vertically on system change, and horizontally when zoomed in on mobile
  useEffect(() => {
    if (!autoScroll) return;
    const container = scrollContainerRef.current;
    const sheetEl = sheetRef.current;
    if (!container || !sheetEl) return;

    const systemChanged = lastSystemRef.current !== activeSystem;
    const barChanged = lastBarRef.current !== activeBar;
    if (!systemChanged && !(sheetZoom > 1 && barChanged)) return;

    lastSystemRef.current = activeSystem;
    lastBarRef.current = activeBar;

    const sheetRect = sheetEl.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const scaleY = sheetEl.offsetHeight / vbH;
    const scaleX = sheetEl.offsetWidth / vbW;

    const sysCenterY = ((activeBarInfo.box.yTop + activeBarInfo.box.yBot) / 2) * scaleY;
    const sheetTopOffset = sheetRect.top - containerRect.top + container.scrollTop;
    const targetTop = Math.max(0, sheetTopOffset + sysCenterY - container.clientHeight * 0.36);

    let targetLeft = container.scrollLeft;
    if (sheetZoom > 1) {
      const barCenterX = ((activeBarInfo.box.x0 + activeBarInfo.box.x1) / 2) * scaleX;
      const sheetLeftOffset = sheetRect.left - containerRect.left + container.scrollLeft;
      targetLeft = Math.max(0, sheetLeftOffset + barCenterX - container.clientWidth * 0.5);
    } else {
      targetLeft = 0;
    }

    container.scrollTo({
      top: systemChanged ? targetTop : container.scrollTop,
      left: targetLeft,
      behavior: 'smooth',
    });
  }, [activeSystem, activeBar, autoScroll, sheetZoom, activeBarInfo, vbW, vbH, scrollContainerRef, resizeTick]);

  const handleBarClick = (b: BarInfo, e: React.MouseEvent) => {
    if (e.shiftKey || selectingLoop) {
      if (loopAnchor === null) {
        setLoopAnchor(b.bar);
        onSetLoopRange({ startBar: b.bar, endBar: b.bar });
      } else {
        const startBar = Math.min(loopAnchor, b.bar);
        const endBar = Math.max(loopAnchor, b.bar);
        onSetLoopRange({ startBar, endBar });
        setLoopAnchor(null);
        if (selectingLoop) onCancelSelectLoop();
      }
      return;
    }
    setLoopAnchor(null);
    onSeekToBar(b.bar);
  };

  const hoveredInfo = hoveredBar !== null ? scoreData.bars[hoveredBar - 1] : null;

  return (
    <div
      className={`mx-auto w-full ${
        sheetZoom > 1 ? 'max-w-none px-0 py-0' : 'max-w-[940px] px-0 py-0 sm:px-5 sm:py-6'
      }`}
    >
      {/* Touch Loop-Selection Prompt Banner */}
      {selectingLoop && (
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#4AA3A2]/40 bg-[#152424]/95 px-3 py-2 text-xs text-[#9de3e2] backdrop-blur-md sm:mb-3 sm:rounded-lg sm:border">
          <span>
            {loopAnchor === null
              ? 'Tap the first measure of your practice loop'
              : `Loop starts at m.${loopAnchor} — now tap the end measure`}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoopAnchor(null);
              onCancelSelectLoop();
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#233b3b] px-2 py-0.5 text-[11px] font-medium text-[#d4f4f3]"
          >
            <X className="h-3 w-3" /> Done
          </button>
        </div>
      )}

      {/* Archival Warm-Ivory Concert Paper Sheet (edge-to-edge on mobile phones!) */}
      <div
        style={{ width: sheetZoom > 1 ? `${Math.round(sheetZoom * 100)}%` : '100%' }}
        className="relative overflow-hidden border-y border-[#2d2925] bg-[#FCFBF7] shadow-[0_24px_70px_rgba(0,0,0,0.65)] sm:rounded-xl sm:border"
      >
        {/* Subtle Paper Header (compact on mobile, hidden in short phone landscape) */}
        <div className="flex flex-col items-center border-b border-[#ece7dc] px-4 pb-2.5 pt-3.5 text-[#1a1816] sm:px-6 sm:pb-3 sm:pt-6 [@media(max-height:520px)]:hidden">
          <h2
            className="text-center text-xl font-bold tracking-tight sm:text-3xl"
            style={{ fontFamily: 'var(--font-serif)', fontVariantNumeric: 'lining-nums' }}
          >
            musicONgaku_improv10
          </h2>
          <p
            className="mt-0.5 text-xs italic text-[#5c554c] sm:text-sm"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            for Piano Solo &amp; Orchestral Backing
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[10px] text-[#7c7468] sm:gap-x-4 sm:text-[11px]">
            <span>Tap any bar to jump</span>
            <span className="hidden text-[#c5bdb0] sm:inline">•</span>
            <span className="hidden sm:inline">Shift + click two bars to loop</span>
            <span className="text-[#c5bdb0]">•</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#2d7a79]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#389594]" />
              Bells m.1 · Strings enter m.25
            </span>
          </div>
        </div>

        {/* Synchronized Vector SVG Score + Interactive Overlay */}
        <div ref={sheetRef} className="relative w-full">
          <img
            src="./score/score.svg"
            alt="musicONgaku_improv10 piano sheet music"
            className="pointer-events-none block h-auto w-full select-none"
            draggable={false}
          />

          <svg
            viewBox={`0 0 ${vbW} ${vbH}`}
            className="absolute inset-0 h-full w-full"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="playheadGlow" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#E5A93C" stopOpacity="0" />
                <stop offset="50%" stopColor="#E5A93C" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#E5A93C" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Section Subtle Right-Aligned Badges */}
            {[
              { bar: 1, text: 'INTRO · BELLS', color: '#2E7D7B' },
              { bar: 9, text: 'THEME I', color: '#9E6E1E' },
              { bar: 17, text: 'THEME II', color: '#9E6E1E' },
              { bar: 25, text: 'STRINGS ENTER', color: '#2E7D7B' },
            ].map((sec) => {
              const box = scoreData.bars[sec.bar - 1].box;
              return (
                <g key={sec.bar} className="pointer-events-none">
                  <text
                    x={566.5}
                    y={box.yTop - 5.5}
                    textAnchor="end"
                    fontSize="6.6"
                    fontWeight="700"
                    letterSpacing="0.8"
                    fill={sec.color}
                    opacity="0.78"
                    fontFamily="Inter, sans-serif"
                  >
                    {sec.text}
                  </text>
                </g>
              );
            })}

            {/* Interactive Measure Hit Targets & Highlights */}
            {scoreData.bars.map((b) => {
              const isActive = b.bar === activeBar;
              const isHovered = b.bar === hoveredBar;
              const inLoop =
                loopEnabled && b.bar >= loopRange.startBar && b.bar <= loopRange.endBar;
              const isLoopStart = loopEnabled && b.bar === loopRange.startBar;
              const isLoopEnd = loopEnabled && b.bar === loopRange.endBar;
              const isStringsEntry = b.bar === 25;

              const rectX = b.box.x0;
              const rectW = b.box.x1 - b.box.x0;
              const rectY = b.box.yTop;
              const rectH = b.box.yBot - b.box.yTop;

              return (
                <g key={b.bar}>
                  {inLoop && (
                    <rect
                      x={rectX}
                      y={rectY}
                      width={rectW}
                      height={rectH}
                      fill="#389594"
                      fillOpacity="0.10"
                      className="pointer-events-none"
                    />
                  )}

                  {isActive && (
                    <>
                      <rect
                        x={rectX}
                        y={rectY}
                        width={rectW}
                        height={rectH}
                        fill="#E5A93C"
                        fillOpacity="0.13"
                        rx="2"
                        className="pointer-events-none"
                      />
                      <rect
                        x={rectX}
                        y={rectY}
                        width={rectW}
                        height="2.2"
                        fill="#D99326"
                        fillOpacity="0.85"
                        className="pointer-events-none"
                      />
                    </>
                  )}

                  {isStringsEntry && (
                    <line
                      x1={rectX}
                      y1={rectY - 2}
                      x2={rectX}
                      y2={rectY + rectH + 2}
                      stroke="#389594"
                      strokeWidth="2.2"
                      strokeDasharray="3 2"
                      opacity="0.7"
                      className="pointer-events-none"
                    />
                  )}

                  {isLoopStart && (
                    <path
                      d={`M ${rectX + 7} ${rectY - 2} L ${rectX} ${rectY - 2} L ${rectX} ${rectY + rectH + 2} L ${rectX + 7} ${rectY + rectH + 2}`}
                      fill="none"
                      stroke="#2E8685"
                      strokeWidth="2.2"
                      className="pointer-events-none"
                    />
                  )}
                  {isLoopEnd && (
                    <path
                      d={`M ${rectX + rectW - 7} ${rectY - 2} L ${rectX + rectW} ${rectY - 2} L ${rectX + rectW} ${rectY + rectH + 2} L ${rectX + rectW - 7} ${rectY + rectH + 2}`}
                      fill="none"
                      stroke="#2E8685"
                      strokeWidth="2.2"
                      className="pointer-events-none"
                    />
                  )}

                  {isHovered && !isActive && (
                    <rect
                      x={rectX}
                      y={rectY}
                      width={rectW}
                      height={rectH}
                      fill="#1a1816"
                      fillOpacity="0.045"
                      rx="2"
                      className="pointer-events-none"
                    />
                  )}

                  <rect
                    x={rectX}
                    y={rectY}
                    width={rectW}
                    height={rectH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredBar(b.bar)}
                    onMouseLeave={() => setHoveredBar((cur) => (cur === b.bar ? null : cur))}
                    onClick={(e) => handleBarClick(b, e)}
                  />
                </g>
              );
            })}

            {/* Hover Bar Micro-Tooltip (desktop mouse) */}
            {hoveredInfo && (
              <g className="pointer-events-none">
                <rect
                  x={Math.min(vbW - 74, Math.max(28, hoveredInfo.box.beat1X - 18))}
                  y={hoveredInfo.box.yTop - 16}
                  width="66"
                  height="13"
                  rx="3"
                  fill="#1C1917"
                  fillOpacity="0.92"
                />
                <text
                  x={Math.min(vbW - 74, Math.max(28, hoveredInfo.box.beat1X - 18)) + 33}
                  y={hoveredInfo.box.yTop - 7.3}
                  textAnchor="middle"
                  fontSize="6.8"
                  fontWeight="600"
                  fill="#F3EFE8"
                  fontFamily="JetBrains Mono, monospace"
                >
                  m.{hoveredInfo.bar} · {hoveredInfo.chord}
                </text>
              </g>
            )}

            {/* Glowing Live Playhead Needle */}
            <g className="pointer-events-none">
              <rect
                x={playheadX - 8}
                y={activeBarInfo.box.yTop}
                width="16"
                height={activeBarInfo.box.yBot - activeBarInfo.box.yTop + 2}
                fill="url(#playheadGlow)"
              />
              <line
                x1={playheadX}
                y1={activeBarInfo.box.yTop}
                x2={playheadX}
                y2={activeBarInfo.box.yBot + 2}
                stroke="#D98A16"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <polygon
                points={`${playheadX},${activeBarInfo.box.yTop + 3.5} ${playheadX - 3.8},${activeBarInfo.box.yTop - 1.5} ${playheadX + 3.8},${activeBarInfo.box.yTop - 1.5}`}
                fill="#D98A16"
              />
            </g>

            {/* Count-In Floating Badge directly above active bar */}
            {countInBeat !== null && (
              <g className="pointer-events-none">
                <rect
                  x={activeBarInfo.box.beat1X - 16}
                  y={activeBarInfo.box.yTop - 26}
                  width="32"
                  height="20"
                  rx="6"
                  fill="#D98A16"
                />
                <text
                  x={activeBarInfo.box.beat1X}
                  y={activeBarInfo.box.yTop - 12}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill="#121110"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {countInBeat}
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Subtle Desktop Footer Attribution */}
      <div className="mt-4 hidden flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#6d655b] sm:flex">
        <span>Engraved in LilyPond · BS-RoFormer-SW · Rubber Band R3</span>
        <span>
          Shortcuts: <kbd className="rounded bg-[#221f1c] px-1.5 py-0.5 text-[#bdb4a7]">Space</kbd> Play ·{' '}
          <kbd className="rounded bg-[#221f1c] px-1.5 py-0.5 text-[#bdb4a7]">←/→</kbd> Bar ·{' '}
          <kbd className="rounded bg-[#221f1c] px-1.5 py-0.5 text-[#bdb4a7]">M</kbd> Click ·{' '}
          <kbd className="rounded bg-[#221f1c] px-1.5 py-0.5 text-[#bdb4a7]">P</kbd> Piano ·{' '}
          <kbd className="rounded bg-[#221f1c] px-1.5 py-0.5 text-[#bdb4a7]">L</kbd> Loop
        </span>
      </div>
    </div>
  );
};
