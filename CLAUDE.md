# Khatm Plus — Engineering & Unslop Design System Contract

Every UI, copy, styling, audio, or feature change in this repository MUST follow `.claude/skills/unslop/SKILL.md` (including `references/rtl.md`, `references/tokens.md`, and `references/signs.md` — adapted from [heydamir/unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky, CC BY 4.0) and `.claude/rules/unslop-design-system.md`.

## 1. Design Direction (Immutable)
- **Product**: 604-page Madinah Mushaf & prayer-anchored daily Khatm reader with Tafsir, reciters, and offline voice tracking.
- **Character**: `calm, exact, warm-paper`.
- **World**: Madinah Mushaf paper, calligrapher's ink, and quiet dawn light.
- **Focal Moments**:
  1. Official QCF V4 color-tajweed scripture calligraphy (untouched from verified source, zero glow/gradient).
  2. Active prayer Wird focal card with the 5-prayer progress ring.
- **Signature**: `1.5px`-stroke `Rub' el-Hizb` octagram (`RubElHizbIcon`) + `tabular-nums` (`tnum`).

## 2. Zero Hardcoding Anywhere (Single Sources of Truth)
Never hardcode magic hex colors, ad-hoc spacing, inline animation curves, raw emoji icons, or scattered UI strings in components:
- **Design Tokens & CSS Sync**: Import `SPACING`, `RADIUS`, `FONT_WEIGHT`, `FONT_SIZE`, `LINE_HEIGHT`, `ICON_METRICS`, `LAYOUT_METRICS`, `MOTION`, `FONT_FAMILIES`, and `syncThemeCssTokens` from `src/styles/tokens.ts`. Stylesheets consume `:root` CSS variables (`--deep`, `--bg`, `--card`, `--pill`, `--border`, `--pill-border`, `--text`, `--text-secondary`, `--subtle`, `--emerald`, `--gold`, `--on-accent`, `--danger`).
- **Theme Surfaces**: Edit neutral/paper surface ramps strictly in `src/data/themes.ts` (`oled`, `dark`, `sepia`, `light`). Never alter the official Quran.com QCF V4 `TAJWEED_*_COLORS` palettes.
- **Icons**: Use `<UiIcon name="..." />` from `src/components/UiIcons.tsx` (`lucide-react`, `1.5px` stroke, `16px` or `18px`, `.qt-icon-box` `20x20`, `.qt-icon-dir` directional RTL mirroring strictly on arrows/chevrons). Never use emojis (`📖`, `✨`, `🎬`, `✕`, `✓`, etc.) as UI icons.
- **Interaction & Motion Primitives**: Use `SlidingSegmentedControl`, `RollingNumber`, `AnimatedCollapse`, and `AnimatedCheckmark` from `src/components/MotionPrimitives.tsx` and `.qt-tap-btn` / `.qt-switch` / `.qt-view-enter` from `src/index.css`.
  - Single curve: `MOTION.easeOut` (`cubic-bezier(0.22, 1, 0.36, 1)`).
  - Never use `transition: all` or animate layout properties (`top`, `left`, `margin`, `height`).
  - No idle infinite pulsing/shimmer loops when no process is running.
- **UI Copy**: Place shared bilingual strings in `src/data/strings.ts` (`strings.ui.*`).
  - Write effortless, concise native Arabic and English — sentence case, no `!` in UI status/toasts/headers, no greeting walls, no SDK/version jargon (`Tilawa v5`, `Client-Side`, `ONNX`), no transliterated English slang (`أوفلاين`, `الشورتس`, `ديسكورد`), and no melodramatic/artificial labels (`محراب الورد`, `مساحات العمل`, `سكون العشاء`, `Scroll-Stopping`).
  - Always use standard Western digits (`0-9`) across all UI text (`toWesternNumerals`); keep official QCF V4 `endGlyph` font medallions for Ayah endings.
- **Audio Integrity**: Keep reciters' voices pure and untouched by default (`DEFAULT_SHORTS_CONFIG.acousticMode = "clean"` — zero default synthetic white-noise convolution reverb or artificial sound effects).

## 3. Verification, Git & Live Deployment Workflow
1. Run `npm run lint:unslop`, `npm test`, and `npm run build` — all checks must pass with zero errors and every `dist/` asset `< 25 MB`.
2. Commit verified changes cleanly to `main`, `git push` to `origin`, and deploy live via `npm run deploy` automatically.
