# musicONgaku_improv10 — Piano Play-Along Studio

An interactive piano play-along web app for **musicONgaku_improv10** featuring the original track stripped of its piano part (preserving the opening bell rings and the orchestral strings outro), synchronized with a publication-grade LilyPond vector score.

## Live App
- **Play-Along Web App:** `https://diegodantasf.github.io/musicONgaku-improv10/`

## Features
- **Piano-Stripped Backing Track (`BS-RoFormer-SW`):** Cleanly removes the piano while preserving the opening bells (`m. 1`) and orchestral strings (`m. 25–40`).
- **Optional Piano Guide Fader:** Dial the phase-aligned original piano stem from `0%` (default, fully stripped) up to `100%` for reference while learning.
- **Beat-Synced Vector Sheet Music:** Pure-path LilyPond engraving with a live playhead interpolated across exact beat positions, click-to-jump measures, and `Shift+Click` A–B practice looping.
- **Practice Tools:** 1-bar `1-2-3` count-in, smart `3/4` metronome (`Off` / `Until Strings m.1–24` / `Always`), studio-grade offline **Rubber Band R3** time-stretched speed presets (`0.6×`, `0.75×`, `0.85×`, `1×`), collapsible live key guide with **Web MIDI** input, and printable high-res PDF download.

## Development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```
