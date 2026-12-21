---
paths:
  - "src/**"
  - "index.html"
---

# Unslop Design System & Native Copy Rules (Mandatory for All New & Edited Code)

1. **No Hardcoded Tokens**:
   - Import `SPACING`, `RADIUS`, `FONT_WEIGHT`, `MOTION`, `LAYOUT_METRICS`, and `FONT_FAMILIES` from `src/styles/tokens.ts`.
   - Use `colors.*` from `ThemeColors` (`src/data/themes.ts`) or `:root` CSS variables synced by `syncThemeCssTokens`. Never introduce ad-hoc `#hex` colors or hue-to-hue surface gradients (`linear-gradient(135deg, ...)` on buttons/cards) or colored glow `box-shadow`s.
2. **Typography & RTL Arabic (`references/rtl.md`)**:
   - Weights strictly `400`, `500`, `600` (`FONT_WEIGHT.regular`, `FONT_WEIGHT.medium`, `FONT_WEIGHT.semibold`). Avoid `750..950` in UI chrome.
   - Arabic (`[dir="rtl"]`, `:lang(ar)`): `letter-spacing: 0` always, never `italic`, never `uppercase`, body line-height `1.6-1.8`, heading line-height `1.3-1.4`.
   - All numeric counters, prayer countdowns, page numbers, and percentages carry `className="tnum"` (`font-variant-numeric: tabular-nums`) and standard Western numerals `0-9`.
   - Quranic scripture glyphs and QCF V4 COLR/CPAL Tajweed palettes stay 100% authentic and untouched (no drop-shadow glow or gradient text).
3. **Icons (`src/components/UiIcons.tsx`)**:
   - Zero emoji glyphs in UI chrome, tabs, chips, buttons, headers, or alerts.
   - Use `<UiIcon name="..." size={16} />` (`1.5px` stroke). Only directional navigation icons (`arrow-forward`, `arrow-back`, `chevron-forward`, `chevron-back`) mirror in RTL via `.qt-icon-dir`.
4. **Satisfying Tactile Motion (`src/components/MotionPrimitives.tsx`)**:
   - Use `SlidingSegmentedControl` for 2-4 option segmented tabs, `RollingNumber` for live numeric steppers/counters, `AnimatedCollapse` for expandable drawers (`grid-template-rows: 0fr -> 1fr`), and `AnimatedCheckmark` for completion states.
   - Use `MOTION.easeOut` (`cubic-bezier(0.22, 1, 0.36, 1)`), 120-180ms on controls, 180-220ms on popovers, 240-320ms on sheets/drawers. Never write `transition: all`.
5. **Natural Native Arabic & English Copy + Clean Audio**:
   - Centralize shared UI strings in `src/data/strings.ts` (`strings.ui.*`).
   - Use direct, everyday native Arabic (`الرئيسية`, `المصحف`, `ورد اليوم`, `خطة الختمة`, `القراءة دون اتصال`, `مقاطع التلاوة`, `المتابعة بالصوت`) — never `أوفلاين`, `الشورتس`, `محراب الورد`, `مساحات العمل`, `سكون العشاء`, `Scroll-Stopping`, or internal engine version tags (`Tilawa v5`).
   - Keep audio defaults 100% natural (`acousticMode: "clean"`).
