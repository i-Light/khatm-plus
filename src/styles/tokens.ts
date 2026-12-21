import type { ThemeColors } from "../data/themes";

/**
 * Centralized Unslop Design System Tokens for Khatm Plus.
 *
 * Rules enforced across all new and existing UI code:
 * 1. Zero hardcoded hex colors, magic spacing values, ad-hoc curves, or raw emoji icons in components.
 * 2. Strict 4px spacing grid (2px allowed only for micro-control alignment).
 * 3. Single easing curve `cubic-bezier(0.22, 1, 0.36, 1)` across all interactions.
 * 4. Typography weights restricted to 400, 500, and 600; zero letter-spacing and zero italic on Arabic.
 * 5. Nested radii: control (8px), card (12px), panel/sheet (16px); keycap/tag (6px).
 */

export const SPACING = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  hero: 48,
} as const;

export const RADIUS = {
  tag: 6,
  control: 8,
  card: 12,
  panel: 16,
  sheet: 20,
  round: 999,
} as const;

export const FONT_WEIGHT = {
  regular: 400,
  medium: 500,
  semibold: 600,
} as const;

export const FONT_SIZE = {
  meta: 12,
  caption: 13,
  body: 14,
  bodyAr: 15,
  lead: 16,
  sectionTitle: 18,
  figure: 28,
  pageTitle: 28,
} as const;

export const LINE_HEIGHT = {
  tight: 1.15,
  headingAr: 1.35,
  body: 1.5,
  bodyAr: 1.68,
  scripture: 2.1,
} as const;

export const ICON_METRICS = {
  sm: 16,
  md: 18,
  strokeWidth: 1.5,
  boxWidth: 20,
  labelGap: 8,
} as const;

export const LAYOUT_METRICS = {
  sidebarWidth: 256,
  sidebarCompactWidth: 240,
  headerHeight: 56,
  navRowHeight: 36,
  controlHeight: 36,
  touchControlHeight: 40,
  primaryCtaHeight: 44,
  contentMaxWidth: 1440,
} as const;

export const MOTION = {
  easeOut: "cubic-bezier(0.22, 1, 0.36, 1)",
  durationFastMs: 140,
  durationControlMs: 160,
  durationPopoverMs: 190,
  durationSheetMs: 260,
  durationLayoutMs: 320,
  staggerStepMs: 44,
  maxStaggerItems: 6,
  pressScale: 0.975,
  cardPressScale: 0.99,
  enterRisePx: 8,
  transitionColors:
    "background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1)",
  transitionInteractive:
    "transform 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms cubic-bezier(0.22, 1, 0.36, 1)",
  transitionTransform:
    "transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

export const FONT_FAMILIES = {
  ui: '"IBM Plex Sans Arabic", "Noto Sans Arabic", "IBM Plex Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, "Cascadia Mono", "Segoe UI Mono", monospace',
  scripture: '"UthmanicHafs", "QuranUthmani", serif',
} as const;

/**
 * Synchronizes active ThemeColors + Design System tokens onto `:root` CSS custom properties
 * so CSS stylesheets and React components share one runtime source of truth with zero hardcoding.
 */
export function syncThemeCssTokens(colors: ThemeColors): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--deep", colors.deepSurface);
  root.style.setProperty("--bg", colors.background);
  root.style.setProperty("--card", colors.cardSurface);
  root.style.setProperty("--pill", colors.pillBackground);
  root.style.setProperty("--border", colors.cardBorder);
  root.style.setProperty("--pill-border", colors.pillBorder);
  root.style.setProperty("--text", colors.textPrimary);
  root.style.setProperty("--text-secondary", colors.textSecondary);
  root.style.setProperty("--subtle", colors.textSubtle);
  root.style.setProperty("--emerald", colors.accentEmerald);
  root.style.setProperty("--gold", colors.accentGold);
  root.style.setProperty("--on-accent", colors.onAccent);
  root.style.setProperty("--success", colors.semanticSuccess);
  root.style.setProperty("--warning", colors.semanticWarning);
  root.style.setProperty("--danger", colors.semanticDanger);
  root.style.setProperty("--scrim", colors.scrimBackdrop);
  root.style.setProperty("--top-highlight", colors.topHighlight);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", colors.background);
  }
}
