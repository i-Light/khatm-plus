# Wird & Tilawa — Offline Tajweed & Prayer Reader

Phone-first, local-first Quran Tajweed & Egyptian Prayer Reader built with **Vite + React + TypeScript + Capacitor**, pairing `@tilawa/core/web` on-device ONNX recitation AI with `adhan` (`CalculationMethod.Egyptian()`) anchored to **Imbaba, Giza (`30.0763, 31.2089`, `Africa/Cairo`)** and a bundled **604-page Uthmani Tajweed Madani Mushaf**.

## Features

- **Today / Prayer Timeline**: Read-only Fajr–Isha Egyptian General Authority of Survey prayer times, live countdown ring to next reading window, optional locked Pre-Fajr Extra Reading (`Fajr - 60 min`), post-prayer reading offsets (`+20 min` default), 4-page modulo-604 auto-advance cursor (`20 pages/day`), and one-day catch-up nudge.
- **604-Page Offline Tajweed Mushaf + Tilawa Read-Along**:
  - Bundled `public/data/mushaf-604.json` (all 114 Surahs, 6,236 Ayahs, 17 character-level Tajweed rules, 0 word-index mismatches against Tilawa `ref-v3.json`).
  - Locally bundled `.woff2` Mushaf scripts (`KFGQPC Uthmanic Script` & `Amiri Quran`), Light / Sepia / Dark themes, `20–40px` slider + two-finger pinch-to-zoom, dual-page spread mode on wide screens, tap-to-jump Page (`1–604`), Surah (`1–114`), or Juz (`1–30`), and word-level tap Tajweed rule inspector.
  - `@tilawa/core/web` live microphone tracking (`prepareMicrophone()` + `startMemorization()` + `session.subscribe()`) with non-color-overriding translucent active word wash, Pronunciation Mode (`madd`, `shadda`, `ghunna`, `qalqalah`, `tafkheem`, `makharij`), calm *Tartil* pace hint, and interactive Demo Read-Along simulator.
- **Spacing & Rules Settings**: Independent `-5/-1/+1/+5` steppers + `10/15/20/30m` presets per prayer, 48-hour cancel-and-reschedule local notification loop, GPS re-anchor + Imbaba reset, and AlAdhan `method=5` verification table.
- **7-Day Preview & Streak**: Daily streak, pages read vs. 20-page goal, 604-page Mushaf completion bar, Khatma finish-date projection, 7-day consistency heatmap, and 7-day computed prayer/reading schedule table.
- **First-Run Offline AI Setup**: One-time Wi-Fi download of `tilawa-v3-lite-c16-l256-int8` (`25 MB`) or `full` (`68 MB`) cached in Cache API, with local `/ort/*.wasm` + `/data/ref-v3.json` and instant reader-only skip mode.

## Commands

```bash
npm run dev         # Start phone-first dev server (LAN-accessible via --host)
npm run typecheck   # Strict TypeScript check
npm test            # Run Vitest unit & Mushaf dataset verification suite
npm run build       # Production offline bundle in dist/
```
