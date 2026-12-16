# Quran & Prayer Wird — القرآن والورد اليومي

Phone-first, 100% offline-capable Quran Tajweed & Egyptian Prayer Wird web app built with **React 19 + Vite + TypeScript + Capacitor**, uniting:

1. **Authentic 604-Page King Fahd Complex COLR Tajweed Canvas Reader & `RecitationGuard`** from [`ksa402/quran-tajweed-android`](https://github.com/ksa402/quran-tajweed-android) / [`ksa402/Quran-Tajweed-Web`](https://github.com/ksa402/Quran-Tajweed-Web) (`p001.ttf`–`p604.ttf`, `colr_layers.bin` 7-rule Tajweed color layers, `chapter_headers.ttf`, `bismillah.ttf`, `surah_icons.ttf`, `ref-v3.bin`, voice-driven auto-scroll, and `RecitationGuard`).
2. **Icon-Rich Imbaba Prayer & 20-Page Daily Wird Dashboard (`30.0763, 31.2089 • Africa/Cairo`)**:
   - Offline `adhan` (`CalculationMethod.Egyptian()`) prayer times with custom duo-tone time-of-day squircle iconography (Pre-Fajr Extra Wird, Fajr, Sunrise divider, Dhuhr, Asr, Maghrib, Isha).
   - Live circular 20-page progress ring & next reading window countdown, 4-page modulo-604 auto-advance cursor (`+4p` per prayer), floating **Active Prayer Wird Strip** inside the reader, 114 Surahs search & bookmarks, Reading History log, and 7-Day Khatma projection & consistency matrix.
3. **Polished Bilingual Settings (`OLED Black`, `Dark Slate`, `Warm Sepia`, `Daylight White` • `العربية / English`)**:
   - Independent post-prayer reading offsets (`-5 / -1 / +1 / +5` steppers + `10 / 15 / 20 / 30m` presets), 48-hour cancel-and-reschedule alarm queue, 25 MB Lite / 65 MB Full SHA-256 verified offline Tilawa ONNX model downloader, one-tap offline pre-cacher for all 604 Mushaf fonts, AlAdhan `method=5` cross-check, and XML backup/restore.

## Commands

```bash
pnpm install
pnpm run dev        # Start phone-first dev server (--host)
pnpm run typecheck  # Strict TypeScript check
pnpm test           # Run Vitest unit & 604-font asset suite
pnpm run build      # Build offline production bundle into dist/
pnpm run preview    # Serve production build on port 4179 (--host)
```

## License & Credits

- Application code: MIT License (incorporating reader & Tilawa web engine components from `ksa402/quran-tajweed-android` & `ksa402/Quran-Tajweed-Web`, MIT).
- Mushaf calligraphy fonts: King Fahd Glorious Quran Printing Complex.
- On-device recitation engine: [Tilawa](https://github.com/yazinsai/tilawa) (code MIT, model weights CC BY 4.0).
