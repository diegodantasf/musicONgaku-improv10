import rawScoreData from './scoreData.json';
import type { NoteEvent, ScoreData } from './types';

export const scoreData = rawScoreData as unknown as ScoreData;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[midi % 12]}${octave}`;
}

// Pitch constants (MIDI numbers)
const E3 = 52, F3 = 53, G3 = 55, A3 = 57;
const C4 = 60, E4 = 64, G4 = 67, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, E5 = 76, G5 = 79, A5 = 81, B5 = 83;

interface RawRhNote {
  bar: number;
  beat: number; // 0-indexed beats within bar (0..3)
  dur: number;  // duration in beats
  midi: number;
}

// Exact verified RH melody events across m.9-m.24
const RH_MELODY: RawRhNote[] = [
  // Theme I (m.9-16)
  { bar: 9, beat: 0, dur: 1, midi: D5 },
  { bar: 9, beat: 1, dur: 1.5, midi: E5 },
  { bar: 9, beat: 2.5, dur: 0.5, midi: B4 },
  { bar: 10, beat: 0, dur: 2, midi: A4 },
  { bar: 10, beat: 2, dur: 1, midi: G5 },
  { bar: 11, beat: 0, dur: 2.5, midi: E5 },
  { bar: 11, beat: 2.5, dur: 0.125, midi: D5 },
  { bar: 11, beat: 2.625, dur: 0.125, midi: E5 },
  { bar: 11, beat: 2.75, dur: 0.25, midi: D5 },
  { bar: 12, beat: 0, dur: 2.5, midi: B4 },
  { bar: 12, beat: 2.5, dur: 0.5, midi: G4 },
  { bar: 13, beat: 0, dur: 1, midi: A4 },
  { bar: 13, beat: 1, dur: 1.5, midi: C5 },
  { bar: 13, beat: 2.5, dur: 0.5, midi: G5 },
  { bar: 14, beat: 0, dur: 2, midi: E5 },
  { bar: 14, beat: 2, dur: 1, midi: A5 },
  { bar: 15, beat: 0, dur: 3, midi: G5 },
  { bar: 16, beat: 0, dur: 3, midi: E5 },

  // Theme II (m.17-24)
  { bar: 17, beat: 0, dur: 1, midi: D5 },
  { bar: 17, beat: 1, dur: 1.5, midi: E5 },
  { bar: 17, beat: 2.5, dur: 0.5, midi: B4 },
  { bar: 18, beat: 0, dur: 2, midi: A4 },
  { bar: 18, beat: 2, dur: 1, midi: G5 },
  { bar: 19, beat: 0, dur: 2.5, midi: E5 },
  { bar: 19, beat: 2.5, dur: 0.125, midi: D5 },
  { bar: 19, beat: 2.625, dur: 0.125, midi: E5 },
  { bar: 19, beat: 2.75, dur: 0.25, midi: D5 },
  { bar: 20, beat: 0, dur: 2.5, midi: B4 },
  { bar: 20, beat: 2.5, dur: 0.5, midi: G4 },
  { bar: 21, beat: 0, dur: 1, midi: A4 },
  { bar: 21, beat: 1, dur: 1.5, midi: C5 },
  { bar: 21, beat: 2.5, dur: 0.5, midi: G5 },
  { bar: 22, beat: 0, dur: 2, midi: E5 },
  { bar: 22, beat: 2, dur: 1, midi: A5 },
  { bar: 23, beat: 0, dur: 3, midi: G5 },
  { bar: 24, beat: 0, dur: 3, midi: B5 },
];

function buildAllNotes(): NoteEvent[] {
  const events: NoteEvent[] = [];

  for (const barInfo of scoreData.bars) {
    const beatDur = (barInfo.end - barInfo.start) / 3;
    const isF = barInfo.chord === 'Fmaj9';
    const lhPattern: Array<{ beat: number; dur: number; midi: number }> = [
      { beat: 0, dur: 0.48, midi: isF ? F3 : E3 },
      { beat: 0.5, dur: 0.48, midi: isF ? A3 : G3 },
      { beat: 1.0, dur: 0.48, midi: E4 },
      { beat: 1.5, dur: 0.48, midi: C4 },
    ];
    if (barInfo.bar < 40) {
      lhPattern.push({ beat: 2.0, dur: 0.92, midi: G4 });
    }

    for (const n of lhPattern) {
      events.push({
        midi: n.midi,
        name: midiToName(n.midi),
        hand: 'lh',
        bar: barInfo.bar,
        startBeat: n.beat,
        durationBeats: n.dur,
        startTime: barInfo.start + n.beat * beatDur,
        endTime: barInfo.start + (n.beat + n.dur) * beatDur,
      });
    }
  }

  for (const r of RH_MELODY) {
    const barInfo = scoreData.bars[r.bar - 1];
    const beatDur = (barInfo.end - barInfo.start) / 3;
    events.push({
      midi: r.midi,
      name: midiToName(r.midi),
      hand: 'rh',
      bar: r.bar,
      startBeat: r.beat,
      durationBeats: r.dur,
      startTime: barInfo.start + r.beat * beatDur,
      endTime: barInfo.start + (r.beat + Math.max(0.11, r.dur - 0.03)) * beatDur,
    });
  }

  return events;
}

export const ALL_NOTE_EVENTS: NoteEvent[] = buildAllNotes();

export function getActiveNotesAtTime(t: number): { lh: Set<number>; rh: Set<number> } {
  const lh = new Set<number>();
  const rh = new Set<number>();
  for (const ev of ALL_NOTE_EVENTS) {
    if (t >= ev.startTime && t < ev.endTime) {
      if (ev.hand === 'lh') lh.add(ev.midi);
      else rh.add(ev.midi);
    }
  }
  return { lh, rh };
}

export function getBarAndBeatAtTime(t: number): {
  barIndex: number; // 0..39
  bar: number;      // 1..40
  beatFloat: number; // 0..3
  beat: number;     // 1..3
} {
  const bars = scoreData.bars;
  if (t <= bars[0].start) {
    return { barIndex: 0, bar: 1, beatFloat: 0, beat: 1 };
  }
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (t < b.end || i === bars.length - 1) {
      const frac = Math.max(0, Math.min(0.9999, (t - b.start) / (b.end - b.start)));
      const beatFloat = frac * 3;
      return {
        barIndex: i,
        bar: b.bar,
        beatFloat,
        beat: Math.min(3, Math.floor(beatFloat) + 1),
      };
    }
  }
  return { barIndex: 39, bar: 40, beatFloat: 2.99, beat: 3 };
}

export function getPlayheadX(barIndex: number, beatFloat: number): number {
  const box = scoreData.bars[barIndex].box;
  if (beatFloat < 1) {
    return box.beat1X + (box.beat2X - box.beat1X) * beatFloat;
  }
  if (beatFloat < 2) {
    return box.beat2X + (box.beat3X - box.beat2X) * (beatFloat - 1);
  }
  return box.beat3X + (box.x1 - 5 - box.beat3X) * Math.min(1, beatFloat - 2);
}

export const SECTIONS = [
  { id: 'intro', label: 'Intro', sub: 'Bells · m.1', startBar: 1, endBar: 8 },
  { id: 'theme1', label: 'Theme I', sub: 'm.9–16', startBar: 9, endBar: 16 },
  { id: 'theme2', label: 'Theme II', sub: 'm.17–24', startBar: 17, endBar: 24 },
  { id: 'outro', label: 'Strings Outro', sub: 'm.25–40', startBar: 25, endBar: 40 },
] as const;

export const LOOP_PRESETS = [
  { label: 'Intro (m.1–8)', startBar: 1, endBar: 8 },
  { label: 'Theme I (m.9–16)', startBar: 9, endBar: 16 },
  { label: 'm.11–12 Ornament', startBar: 11, endBar: 12 },
  { label: 'Theme II (m.17–24)', startBar: 17, endBar: 24 },
  { label: 'Strings Entry (m.23–28)', startBar: 23, endBar: 28 },
  { label: 'Strings Outro (m.25–40)', startBar: 25, endBar: 40 },
] as const;
