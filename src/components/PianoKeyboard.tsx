import React, { useEffect, useMemo, useState } from 'react';
import { Cable, Piano } from 'lucide-react';
import { getActiveNotesAtTime, midiToName } from '../data/noteEvents';

interface PianoKeyboardProps {
  currentTime: number;
  isPlaying: boolean;
}

const START_MIDI = 52; // E3
const END_MIDI = 84;   // C6
const BLACK_OFFSETS = new Set([1, 3, 6, 8, 10]);

interface KeyDef {
  midi: number;
  name: string;
  isBlack: boolean;
  whiteIndex: number;
}

function buildKeys(): { whites: KeyDef[]; blacks: KeyDef[] } {
  const whites: KeyDef[] = [];
  const blacks: KeyDef[] = [];
  let wIdx = 0;

  for (let m = START_MIDI; m <= END_MIDI; m++) {
    const isBlack = BLACK_OFFSETS.has(m % 12);
    const name = midiToName(m);
    if (isBlack) {
      blacks.push({ midi: m, name, isBlack: true, whiteIndex: wIdx - 1 });
    } else {
      whites.push({ midi: m, name, isBlack: false, whiteIndex: wIdx });
      wIdx++;
    }
  }
  return { whites, blacks };
}

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({ currentTime, isPlaying }) => {
  const { whites, blacks } = useMemo(() => buildKeys(), []);
  const [midiNotes, setMidiNotes] = useState<Set<number>>(new Set());
  const [midiStatus, setMidiStatus] = useState<'idle' | 'connected' | 'unsupported' | 'denied'>('idle');
  const [midiDevice, setMidiDevice] = useState<string>('');
  const hasWebMidi = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;

  const { lh, rh } = useMemo(
    () =>
      isPlaying || currentTime > 0.01
        ? getActiveNotesAtTime(currentTime)
        : { lh: new Set<number>(), rh: new Set<number>() },
    [currentTime, isPlaying]
  );

  const connectMidi = async () => {
    if (!hasWebMidi) {
      setMidiStatus('unsupported');
      return;
    }
    try {
      const access = await navigator.requestMIDIAccess();
      const bindInputs = () => {
        const names: string[] = [];
        access.inputs.forEach((input) => {
          if (input.name) names.push(input.name);
          input.onmidimessage = (msg) => {
            const data = msg.data;
            if (!data || data.length < 3) return;
            const status = data[0] & 0xf0;
            const note = data[1];
            const vel = data[2];
            setMidiNotes((prev) => {
              const next = new Set(prev);
              if (status === 0x90 && vel > 0) next.add(note);
              else if (status === 0x80 || (status === 0x90 && vel === 0)) next.delete(note);
              return next;
            });
          };
        });
        setMidiDevice(names[0] || 'MIDI Ready');
        setMidiStatus('connected');
      };
      bindInputs();
      access.onstatechange = bindInputs;
    } catch {
      setMidiStatus('denied');
    }
  };

  useEffect(() => {
    return () => {
      setMidiNotes(new Set());
    };
  }, []);

  const totalWhites = whites.length;

  return (
    <div className="shrink-0 border-t border-[#262320] bg-[#161412]/96 px-2.5 py-2 backdrop-blur-md sm:px-4 sm:py-2.5">
      <div className="mx-auto max-w-[940px]">
        {/* Header / Legend / Web MIDI Connect */}
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] sm:mb-2 sm:text-[11px]">
          <div className="flex items-center gap-2.5 text-[#a39a8e] sm:gap-3.5">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#e7e1d7]">
              <Piano className="h-3.5 w-3.5 text-[#E5A93C]" />
              <span className="hidden sm:inline">Live Key Guide</span>
              <span className="sm:hidden">Keys</span>
              <span className="text-[#6d655b]">(E3–C6)</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#4AA3A2] sm:h-2.5 sm:w-2.5" />
              <span className="sm:hidden">LH</span>
              <span className="hidden sm:inline">Left Hand</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#E5A93C] sm:h-2.5 sm:w-2.5" />
              <span className="sm:hidden">RH</span>
              <span className="hidden sm:inline">Right Hand</span>
            </span>
            {midiStatus === 'connected' && (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <span className="h-2 w-2 rounded-sm bg-emerald-400 sm:h-2.5 sm:w-2.5" /> MIDI
              </span>
            )}
          </div>

          {hasWebMidi && (
            <button
              type="button"
              onClick={() => void connectMidi()}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors sm:px-2.5 sm:py-1 sm:text-[11px] ${
                midiStatus === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-[#2f2b27] bg-[#1e1b18] text-[#b4ab9f] hover:border-[#47413b] hover:text-[#f3efe8]'
              }`}
            >
              <Cable className="h-3 w-3 shrink-0" />
              <span className="max-w-[110px] truncate sm:max-w-none">
                {midiStatus === 'connected'
                  ? midiDevice
                  : midiStatus === 'denied'
                    ? 'MIDI Denied'
                    : 'MIDI Piano'}
              </span>
            </button>
          )}
        </div>

        {/* Keyboard Render */}
        <div className="relative h-[58px] w-full overflow-hidden rounded-lg border border-[#2a2623] bg-[#0f0e0d] sm:h-[82px] [@media(max-height:520px)]:h-[48px]">
          {/* White Keys */}
          <div className="flex h-full w-full">
            {whites.map((k) => {
              const isLh = lh.has(k.midi);
              const isRh = rh.has(k.midi);
              const isMidi = midiNotes.has(k.midi);
              const isC = k.midi % 12 === 0;

              let bg = 'bg-[#f4f1ea] hover:bg-[#ebe6dc]';
              let text = 'text-[#8c8479]';
              if (isMidi) {
                bg = 'bg-emerald-400 shadow-[inset_0_-4px_12px_rgba(6,78,59,0.45)]';
                text = 'text-[#0b291e] font-bold';
              } else if (isRh && isLh) {
                bg = 'bg-gradient-to-b from-[#E5A93C] to-[#4AA3A2]';
                text = 'text-[#121110] font-bold';
              } else if (isRh) {
                bg = 'bg-[#E5A93C] shadow-[inset_0_-4px_12px_rgba(120,66,0,0.35)]';
                text = 'text-[#1c1406] font-bold';
              } else if (isLh) {
                bg = 'bg-[#4AA3A2] shadow-[inset_0_-4px_12px_rgba(15,65,64,0.38)]';
                text = 'text-[#0a2424] font-bold';
              }

              return (
                <div
                  key={k.midi}
                  style={{ width: `${100 / totalWhites}%` }}
                  className={`relative flex h-full flex-col items-center justify-end border-r border-[#c8c1b5] pb-1 transition-colors duration-75 last:border-r-0 sm:pb-1.5 ${bg}`}
                >
                  {(isRh || isLh || isMidi || isC) && (
                    <span className={`font-mono text-[7px] leading-none sm:text-[10px] ${text}`}>
                      {k.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Black Keys */}
          {blacks.map((k) => {
            const isMidi = midiNotes.has(k.midi);
            const leftPct = ((k.whiteIndex + 0.68) / totalWhites) * 100;
            const widthPct = (0.62 / totalWhites) * 100;

            return (
              <div
                key={k.midi}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`pointer-events-none absolute top-0 h-[58%] rounded-b-[3px] border border-t-0 border-[#090808] shadow-md transition-colors duration-75 sm:rounded-b-[4px] ${
                  isMidi ? 'bg-emerald-400' : 'bg-gradient-to-b from-[#2b2724] to-[#141211]'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
