import React, { useEffect, useRef, useState } from 'react';
import { getBarAndBeatAtTime, getPlayheadX, scoreData } from '../data/noteEvents';
import type { BarInfo, LoopRange } from '../data/types';

interface SheetMusicViewProps {
  currentTime: number;
  countInBeat: number | null;
  autoScroll: boolean;
  loopEnabled: boolean;
  loopRange: LoopRange;
  onSeekToBar: (bar: number) => void;
  onSetLoopRange: (range: LoopRange) => void;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

export const SheetMusicView: React.FC<SheetMusicViewProps> = ({
  currentTime,
  countInBeat,
  autoScroll,
  loopEnabled,
  loopRange,
  onSeekToBar,
  onSetLoopRange,
  scrollContainerRef,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const lastSystemRef = useRef<number>(0);
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const [loopAnchor, setLoopAnchor] = useState<number | null>(null);

  const { barIndex, bar: activeBar, beatFloat } = getBarAndBeatAtTime(currentTime);
  const activeBarInfo = scoreData.bars[barIndex];
  const activeSystem = activeBarInfo.box.system;
  const playheadX = getPlayheadX(barIndex, beatFloat);
  const { width: vbW, height: vbH } = scoreData.svgViewBox;

  // Smooth auto-scroll whenever active system changes (playback, section jump, or loop preset)
  useEffect(() => {
    if (!autoScroll) return;
    if (lastSystemRef.current === activeSystem) return;
    lastSystemRef.current = activeSystem;

    const container = scrollContainerRef.current;
    const sheetEl = sheetRef.current;
    if (!container || !sheetEl) return;

    const sheetRect = sheetEl.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const scaleY = sheetEl.offsetHeight / vbH;
    const sysCenterY = ((activeBarInfo.box.yTop + activeBarInfo.box.yBot) / 2) * scaleY;
    const sheetOffsetInContainer = sheetRect.top - containerRect.top + container.scrollTop;
    const targetTop = Math.max(0, sheetOffsetInContainer + sysCenterY - container.clientHeight * 0.36);

    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [activeSystem, autoScroll, activeBarInfo, vbH, scrollContainerRef]);

  const handleBarClick = (b: BarInfo, e: React.MouseEvent) => {
    if (e.shiftKey) {
      if (loopAnchor === null) {
        setLoopAnchor(b.bar);
        onSetLoopRange({ startBar: b.bar, endBar: b.bar });
      } else {
        const startBar = Math.min(loopAnchor, b.bar);
        const endBar = Math.max(loopAnchor, b.bar);
        onSetLoopRange({ startBar, endBar });
        setLoopAnchor(null);
      }
      return;
    }
    setLoopAnchor(null);
    onSeekToBar(b.bar);
  };

  const hoveredInfo = hoveredBar !== null ? scoreData.bars[hoveredBar - 1] : null;

  return (
    <div className="mx-auto w-full max-w-[940px] px-3 py-5 sm:px-6 sm:py-7">
      {/* Archival Warm-Ivory Concert Paper Sheet */}
      <div className="relative overflow-hidden rounded-xl border border-[#2d2925] bg-[#FCFBF7] shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
        {/* Subtle Paper Header matching the engraved PDF */}
        <div className="flex flex-col items-center border-b border-[#ece7dc] px-6 pb-3 pt-6 text-[#1a1816] sm:pt-7">
          <h2
            className="text-center text-2xl font-bold tracking-tight sm:text-3xl"
            style={{ fontFamily: 'var(--font-serif)', fontVariantNumeric: 'lining-nums' }}
          >
            musicONgaku_improv10
          </h2>
          <p
            className="mt-0.5 text-sm italic text-[#5c554c]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            for Piano Solo &amp; Orchestral Backing
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#7c7468]">
            <span>Click any bar to jump</span>
            <span className="text-[#c5bdb0]">•</span>
            <span>Shift + click two bars to loop</span>
            <span className="text-[#c5bdb0]">•</span>
            <span className="inline-flex items-center gap-1.5 text-[#2d7a79] font-medium">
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
            className="block h-auto w-full select-none pointer-events-none"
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

            {/* Section Subtle Left Badges (m.1, m.9, m.17, m.25) */}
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
                    x={box.x1 > 0 ? 566.5 : 566.5}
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

            {/* Interactive Measure Click Targets & Highlights */}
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
                  {/* Loop highlight fill */}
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

                  {/* Active bar golden wash */}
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

                  {/* Subtle Teal Marker on m.25 Strings Entrance */}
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

                  {/* Loop Start / End crisp vertical brackets */}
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

                  {/* Hover highlight */}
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

                  {/* Clickable Hit Area */}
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

            {/* Hover Bar Micro-Tooltip */}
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

      {/* Subtle Footer Attribution */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#6d655b]">
        <span>Engraved in LilyPond · Separated with BS-RoFormer-SW</span>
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
