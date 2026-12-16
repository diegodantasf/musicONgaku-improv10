import React, { useRef } from 'react';
import { scoreData, SECTIONS } from '../data/noteEvents';
import type { LoopRange } from '../data/types';

interface WaveformScrubberProps {
  currentTime: number;
  pianoVolume: number;
  loopEnabled: boolean;
  loopRange: LoopRange;
  onSeek: (time: number) => void;
}

export const WaveformScrubber: React.FC<WaveformScrubberProps> = ({
  currentTime,
  pianoVolume,
  loopEnabled,
  loopRange,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const { duration, waveform, bars } = scoreData;
  const progress = Math.max(0, Math.min(1, currentTime / duration));

  const loopStartPct = loopEnabled ? (bars[loopRange.startBar - 1].start / duration) * 100 : 0;
  const loopEndPct = loopEnabled ? (bars[loopRange.endBar - 1].end / duration) * 100 : 0;

  const seekFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    seekFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const nBins = waveform.backing.length;

  return (
    <div className="min-w-0 flex-1 select-none">
      {/* Section Markers Row (hidden in very short mobile landscape to maximize sheet height) */}
      <div className="relative mb-1 h-3.5 w-full text-[9px] font-medium tracking-wide text-[#8c8377] sm:h-4 sm:text-[10px] [@media(max-height:520px)]:hidden">
        {SECTIONS.map((sec) => {
          const leftPct = (bars[sec.startBar - 1].start / duration) * 100;
          const isStrings = sec.id === 'outro';
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => onSeek(bars[sec.startBar - 1].start)}
              style={{ left: `${leftPct}%` }}
              className={`absolute top-0 -translate-x-0.5 cursor-pointer whitespace-nowrap transition-colors hover:text-[#f3efe8] ${
                isStrings ? 'text-[#5cc0bf]' : ''
              }`}
            >
              {isStrings ? (
                <>
                  <span className="sm:hidden">Strings</span>
                  <span className="hidden sm:inline">{sec.label}</span>
                </>
              ) : (
                sec.label
              )}
            </button>
          );
        })}
      </div>

      {/* Dual-Layer Waveform Canvas (touch-none for smooth finger scrubbing on mobile) */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="group relative h-8 w-full cursor-pointer touch-none overflow-hidden rounded-lg border border-[#2a2623] bg-[#161412] sm:h-11 [@media(max-height:520px)]:h-7"
      >
        {/* Loop region tint */}
        {loopEnabled && (
          <div
            className="pointer-events-none absolute inset-y-0 border-x border-[#4aa3a2]/70 bg-[#4aa3a2]/14"
            style={{
              left: `${loopStartPct}%`,
              width: `${Math.max(0.5, loopEndPct - loopStartPct)}%`,
            }}
          />
        )}

        {/* Section divider ticks */}
        {SECTIONS.slice(1).map((sec) => {
          const leftPct = (bars[sec.startBar - 1].start / duration) * 100;
          return (
            <div
              key={sec.id}
              className={`pointer-events-none absolute inset-y-0 w-px ${
                sec.id === 'outro' ? 'bg-[#4aa3a2]/45' : 'bg-white/10'
              }`}
              style={{ left: `${leftPct}%` }}
            />
          );
        })}

        {/* SVG Bars: Piano Ghost Layer + Stripped Backing (Bells + Strings) Layer */}
        <svg
          viewBox={`0 0 ${nBins} 40`}
          preserveAspectRatio="none"
          className="pointer-events-none h-full w-full"
        >
          {waveform.piano.map((pVal, i) => {
            const bVal = waveform.backing[i];
            const isPast = i / nBins <= progress;
            const pHeight = Math.max(0.8, pVal * 32);
            const bHeight = bVal > 0.01 ? Math.max(1.5, bVal * 34) : 0;

            return (
              <g key={i}>
                <rect
                  x={i + 0.15}
                  y={20 - pHeight / 2}
                  width="0.65"
                  height={pHeight}
                  rx="0.25"
                  fill={isPast ? '#E5A93C' : '#9c8c74'}
                  opacity={
                    pianoVolume > 0.02
                      ? isPast
                        ? 0.35 + pianoVolume * 0.55
                        : 0.18 + pianoVolume * 0.25
                      : isPast
                        ? 0.22
                        : 0.12
                  }
                />
                {bHeight > 0 && (
                  <rect
                    x={i + 0.1}
                    y={20 - bHeight / 2}
                    width="0.78"
                    height={bHeight}
                    rx="0.3"
                    fill={isPast ? '#4AA3A2' : '#356d6d'}
                    opacity={isPast ? 0.95 : 0.72}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Crisp Playhead Cursor */}
        <div
          className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#E5A93C] shadow-[0_0_8px_rgba(229,169,60,0.9)]"
          style={{ left: `${progress * 100}%` }}
        />
      </div>
    </div>
  );
};
