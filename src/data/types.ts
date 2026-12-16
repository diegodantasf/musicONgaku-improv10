export interface MeasureBox {
  system: number;
  x0: number;
  x1: number;
  beat1X: number;
  beat2X: number;
  beat3X: number;
  yTop: number;
  yBot: number;
}

export interface BarInfo {
  bar: number;
  start: number;
  end: number;
  chord: 'Fmaj9' | 'C/E';
  section: 'Intro' | 'Theme I' | 'Theme II' | 'Strings Outro';
  box: MeasureBox;
}

export interface ScoreData {
  duration: number;
  bpm: number;
  barPeriod: number;
  firstBarStart: number;
  timeSignature: [number, number];
  stringsEntryTime: number;
  svgViewBox: {
    width: number;
    height: number;
  };
  bars: BarInfo[];
  waveform: {
    piano: number[];
    backing: number[];
  };
}

export type MetronomeMode = 'off' | 'until-strings' | 'always';

export interface LoopRange {
  startBar: number; // 1-indexed inclusive
  endBar: number;   // 1-indexed inclusive
}

export interface NoteEvent {
  midi: number;
  name: string;
  hand: 'lh' | 'rh';
  bar: number;
  startBeat: number; // 0..3 within bar
  durationBeats: number;
  startTime: number;
  endTime: number;
}
