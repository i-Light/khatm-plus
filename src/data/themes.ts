export type AppThemeId = "oled" | "dark" | "sepia" | "light";

export interface AppThemeInfo {
  id: AppThemeId;
  titleArabic: string;
  descriptionArabic: string;
  titleEnglish: string;
  descriptionEnglish: string;
}

export const APP_THEMES: AppThemeInfo[] = [
  {
    id: "oled",
    titleArabic: "أسود داكن (OLED)",
    descriptionArabic: "خلفية سوداء مريحة في الإضاءة المنخفضة وموفرة للطاقة",
    titleEnglish: "Pure Black (OLED)",
    descriptionEnglish: "True black background for low light and OLED displays",
  },
  {
    id: "dark",
    titleArabic: "داكن",
    descriptionArabic: "درجات رمادية هادئة مريحة للقراءة الطويلة ليلاً",
    titleEnglish: "Dark",
    descriptionEnglish: "Calm warm-graphite surfaces for night reading",
  },
  {
    id: "sepia",
    titleArabic: "ورقي دافئ",
    descriptionArabic: "لون ورق المصحف الدافئ لتخفيف إجهاد العين",
    titleEnglish: "Warm Paper",
    descriptionEnglish: "Tinted Mushaf paper tone for extended reading",
  },
  {
    id: "light",
    titleArabic: "فاتح",
    descriptionArabic: "خلفية فاتحة بحبر داكن واضح للقراءة النهارية",
    titleEnglish: "Light",
    descriptionEnglish: "Clean daylight paper surface with crisp dark ink",
  },
];

export interface ThemeColors {
  themeId: AppThemeId;
  isDark: boolean;
  deepSurface: string;
  background: string;
  cardSurface: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  textSubtle: string;
  accentEmerald: string;
  accentGold: string;
  onAccent: string;
  pillBackground: string;
  pillBorder: string;
  semanticSuccess: string;
  semanticWarning: string;
  semanticDanger: string;
  scrimBackdrop: string;
  topHighlight: string;
}

/**
 * Unslop neutral ramps:
 * - Three strict text roles (primary, secondary, muted/subtle) at >= 4.5:1 contrast.
 * - Quiet hairline borders (~8-10% primary text opacity) instead of neon borders.
 * - Single primary accent (`accentEmerald`) and quiet warm gold (`accentGold`) for manuscript moments.
 */
export function getThemeColors(theme: AppThemeId): ThemeColors {
  switch (theme) {
    case "oled":
      return {
        themeId: "oled",
        isDark: true,
        deepSurface: "#000000",
        background: "#000000",
        cardSurface: "#101011",
        cardBorder: "rgba(239, 235, 226, 0.09)",
        textPrimary: "#EFEBE2",
        textSecondary: "#B3ADA3",
        textSubtle: "#8A857C",
        accentEmerald: "#28A97B",
        accentGold: "#C99A45",
        onAccent: "#071711",
        pillBackground: "#1A1A1C",
        pillBorder: "rgba(239, 235, 226, 0.12)",
        semanticSuccess: "#4CC38A",
        semanticWarning: "#D99B38",
        semanticDanger: "#E5484D",
        scrimBackdrop: "rgba(0, 0, 0, 0.72)",
        topHighlight: "inset 0 1px 0 rgba(255, 255, 255, 0.08)",
      };
    case "dark":
      return {
        themeId: "dark",
        isDark: true,
        deepSurface: "#111110",
        background: "#151513",
        cardSurface: "#1C1B19",
        cardBorder: "rgba(239, 233, 222, 0.085)",
        textPrimary: "#EFE9DE",
        textSecondary: "#B2ABA0",
        textSubtle: "#8C867C",
        accentEmerald: "#2EA87D",
        accentGold: "#CCA04E",
        onAccent: "#081711",
        pillBackground: "#252421",
        pillBorder: "rgba(239, 233, 222, 0.12)",
        semanticSuccess: "#4CC38A",
        semanticWarning: "#D99B38",
        semanticDanger: "#E5484D",
        scrimBackdrop: "rgba(9, 9, 8, 0.68)",
        topHighlight: "inset 0 1px 0 rgba(255, 255, 255, 0.08)",
      };
    case "sepia":
      return {
        themeId: "sepia",
        isDark: false,
        deepSurface: "#EFE6D4",
        background: "#F6EFE0",
        cardSurface: "#FCF8EF",
        cardBorder: "rgba(31, 26, 19, 0.095)",
        textPrimary: "#1F1A13",
        textSecondary: "#594F42",
        textSubtle: "#756A5C",
        accentEmerald: "#0E7459",
        accentGold: "#9A6712",
        onAccent: "#FFFFFF",
        pillBackground: "#ECE2CE",
        pillBorder: "rgba(31, 26, 19, 0.13)",
        semanticSuccess: "#16804B",
        semanticWarning: "#A8660C",
        semanticDanger: "#C92A2A",
        scrimBackdrop: "rgba(24, 19, 13, 0.46)",
        topHighlight: "inset 0 1px 0 rgba(255, 255, 255, 0.5)",
      };
    case "light":
      return {
        themeId: "light",
        isDark: false,
        deepSurface: "#F2F1EE",
        background: "#F8F7F4",
        cardSurface: "#FFFFFF",
        cardBorder: "rgba(23, 23, 22, 0.085)",
        textPrimary: "#171716",
        textSecondary: "#52514E",
        textSubtle: "#706E6A",
        accentEmerald: "#0D7A5C",
        accentGold: "#9E6B14",
        onAccent: "#FFFFFF",
        pillBackground: "#EFECE6",
        pillBorder: "rgba(23, 23, 22, 0.12)",
        semanticSuccess: "#16804B",
        semanticWarning: "#A8660C",
        semanticDanger: "#C92A2A",
        scrimBackdrop: "rgba(18, 18, 17, 0.42)",
        topHighlight: "inset 0 1px 0 rgba(255, 255, 255, 0.7)",
      };
  }
}

/**
 * Official Quran.com QCF V4 Tajweed CPAL Palette 1 (Dark / OLED)
 * Entries 0..15 match `https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/ttf/p1.ttf` CPAL Palette 1
 * and `quran/quran.com-frontend-next` `TajweedBar.module.scss`.
 */
export const TAJWEED_DARK_COLORS: readonly string[] = [
  "#FFFFFF", // 0: Normal Quran letters (White)
  "#9D9999", // 1: Silent letter / Hamzat al-wasl (CPAL 1: #9D9999)
  "#999999", // 2: Silent letter / Idgham / Lam shamsiyyah (CPAL 1: #999999)
  "#E30000", // 3: Necessary madd (6) — mad-6 (CPAL 1: #E30000)
  "#FF8E3B", // 4: Separated / Permissible madd (2/4/6) — mad-2-4-6 (CPAL 1: #FF8E3B)
  "#FFC1E0", // 5: Normal madd (2) — mad-2 (CPAL 1: #FFC1E0)
  "#26B55D", // 6: Ghunna / Ikhfa' / Iqlab — ekhfa (CPAL 1: #26B55D)
  "#3C84D5", // 7: Tafkhim (heavy) — tafkhim (CPAL 1: #3C84D5)
  "#00DEFF", // 8: Qalqala (echo) — qalqala (CPAL 1: #00DEFF)
  "#FF5E8E", // 9: Connected / Obligatory madd (4/5) — mad-4-5 (CPAL 1: #FF5E8E)
  "#009B68", // 10: Emerald (Ayah ornament outer ring / Surah header frame)
  "#AA8A1C", // 11: Gold (Ayah ornament accents / Surah header frame)
  "#2E544F", // 12: Dark Teal (Ayah ornament inner fill)
  "#FFFFFF", // 13: White (Ayah ornament digits / Surah header calligraphy)
  "#FBFFFF", // 14: Pure White (CPAL 1: #FBFFFF)
  "#919999", // 15: Silent letter / Hamzat al-wasl variant (CPAL 1: #919999)
  "#CC9E00", // 16: Gold Accent (Surah header)
  "#00B000", // 17: Green Accent
  "#080808", // 18: Deep Dark fill
  "#18322E", // 19: Deep Emerald fill (Surah header background)
];

/**
 * Official Quran.com QCF V4 Tajweed CPAL Palette 0 (Light)
 * Entries 0..15 match `https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/ttf/p1.ttf` CPAL Palette 0
 * (`@font-palette-values --Light { base-palette: 0; }` in `quran/quran.com-frontend-next`).
 */
export const TAJWEED_LIGHT_COLORS: readonly string[] = [
  "#0F1C17", // 0: Normal Quran letters (Crisp Dark Ink)
  "#A5A5A5", // 1: Silent letter / Hamzat al-wasl (CPAL 0: #A5A5A5)
  "#A3A5A5", // 2: Silent letter / Idgham / Lam shamsiyyah (CPAL 0: #A3A5A5)
  "#B50000", // 3: Necessary madd (6) — mad-6 (CPAL 0: #B50000)
  "#FF7B00", // 4: Separated / Permissible madd (2/4/6) — mad-2-4-6 (CPAL 0: #FF7B00)
  "#CE9E00", // 5: Normal madd (2) — mad-2 (CPAL 0: #CE9E00)
  "#09B000", // 6: Ghunna / Ikhfa' / Iqlab — ekhfa (CPAL 0: #09B000)
  "#3F48E6", // 7: Tafkhim (heavy) — tafkhim (CPAL 0: #3F48E6)
  "#2FADFF", // 8: Qalqala (echo) — qalqala (CPAL 0: #2FADFF)
  "#F40000", // 9: Connected / Obligatory madd (4/5) — mad-4-5 (CPAL 0: #F40000)
  "#2CA4AB", // 10: Ayah end ornament crown jewel (CPAL 0: #2CA4AB)
  "#FF0080", // 11: Ayah end ornament finial accent (CPAL 0: #FF0080)
  "#D8E9D8", // 12: Ayah end ornament mint-sage inner fill (CPAL 0: #D8E9D8)
  "#000000", // 13: Ayah end ornament KFGQPC rosette & calligraphic verse number (CPAL 0: #000000)
  "#0F1C17", // 14: Normal Ink (CPAL 0: #040000)
  "#9FA5A5", // 15: Silent letter / Hamzat al-wasl variant (CPAL 0: #9FA5A5)
  "#B45309", // 16: Gold Accent
  "#09B000", // 17: Green Accent
  "#18181B", // 18: Dark fill
  "#132A24", // 19: Deep Emerald fill
];

/**
 * Official Quran.com QCF V4 Tajweed CPAL Palette 2 (Sepia / Madinah Parchment)
 * Entries 0..15 match `https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/ttf/p1.ttf` CPAL Palette 2
 * (`@font-palette-values --Sepia { base-palette: 2; }` in `quran/quran.com-frontend-next`).
 */
export const TAJWEED_SEPIA_COLORS: readonly string[] = [
  "#21170D", // 0: Normal Quran letters (Warm Madinah Ink)
  "#AFABAB", // 1: Silent letter / Hamzat al-wasl (CPAL 2: #AFABAB)
  "#ABABAB", // 2: Silent letter / Idgham / Lam shamsiyyah (CPAL 2: #ABABAB)
  "#B7001C", // 3: Necessary madd (6) — mad-6 (CPAL 2: #B7001C)
  "#E67B00", // 4: Separated / Permissible madd (2/4/6) — mad-2-4-6 (CPAL 2: #E67B00)
  "#C09725", // 5: Normal madd (2) — mad-2 (CPAL 2: #C09725)
  "#09B000", // 6: Ghunna / Ikhfa' / Iqlab — ekhfa (CPAL 2: #09B000)
  "#134FE1", // 7: Tafkhim (heavy) — tafkhim (CPAL 2: #134FE1)
  "#00B4E0", // 8: Qalqala (echo) — qalqala (CPAL 2: #00B4E0)
  "#FF0000", // 9: Connected / Obligatory madd (4/5) — mad-4-5 (CPAL 2: #FF0000)
  "#D52B5E", // 10: Ayah end ornament crimson-rose jewel (CPAL 2: #D52B5E)
  "#56A977", // 11: Ayah end ornament jade finial accent (CPAL 2: #56A977)
  "#FFFFFF", // 12: Ayah end ornament crisp white inner fill (CPAL 2: #FFFFFF)
  "#6C0000", // 13: Ayah end ornament KFGQPC rosette & calligraphic verse number (CPAL 2: #6C0000)
  "#21170D", // 14: Warm Madinah Ink (CPAL 2: #000009)
  "#A6ABAB", // 15: Silent letter / Hamzat al-wasl variant (CPAL 2: #A6ABAB)
  "#A36A0A", // 16: Gold Accent
  "#09B000", // 17: Green Accent
  "#21170D", // 18: Dark fill
  "#163029", // 19: Deep Emerald fill
];

export function getSurahHeaderLayerColor(
  colorId: number,
  themeOrIsDark: AppThemeId | boolean = true
): string {
  const isSepia = themeOrIsDark === "sepia";
  const isLight = themeOrIsDark === "light" || themeOrIsDark === false;
  switch (colorId) {
    case 10:
      return isSepia ? "#0D7A5F" : isLight ? "#047857" : "#009B68";
    case 11:
      return isSepia ? "#A36A0A" : isLight ? "#B45309" : "#AA8A1C";
    case 13:
      return "#FFFFFF";
    case 16:
      return isSepia ? "#A36A0A" : isLight ? "#B45309" : "#CC9E00";
    case 18:
      return isSepia ? "#21170D" : isLight ? "#18181B" : "#080808";
    case 19:
      return isSepia ? "#163029" : isLight ? "#132A24" : "#18322E";
    default:
      return getTajweedColor(colorId, themeOrIsDark);
  }
}

export function resolveTajweedPalette(
  themeOrIsDark: AppThemeId | boolean = true
): readonly string[] {
  if (typeof themeOrIsDark === "string") {
    if (themeOrIsDark === "sepia") return TAJWEED_SEPIA_COLORS;
    if (themeOrIsDark === "light") return TAJWEED_LIGHT_COLORS;
    return TAJWEED_DARK_COLORS;
  }
  return themeOrIsDark ? TAJWEED_DARK_COLORS : TAJWEED_LIGHT_COLORS;
}

export function getTajweedColor(
  colorId: number,
  themeOrIsDark: AppThemeId | boolean = true
): string {
  const palette = resolveTajweedPalette(themeOrIsDark);
  if (colorId >= 0 && colorId < palette.length) {
    return palette[colorId];
  }
  return getNormalTextColor(themeOrIsDark);
}

export function getNormalTextColor(
  themeOrIsDark: AppThemeId | boolean = true
): string {
  if (themeOrIsDark === "sepia") return "#21170D";
  if (themeOrIsDark === "light" || themeOrIsDark === false) return "#0F1C17";
  return "#FFFFFF";
}

/** Official 8 Quran.com Tajweed Rule Swatches (Dark default + theme-aware resolver) */
export const TAJWEED_RULE_COLORS = [
  "#999999", // 1. Silent letter (edgham)
  "#FFC1E0", // 2. Normal madd (2)
  "#FF8E3B", // 3. Separated madd (2/4/6)
  "#FF5E8E", // 4. Connected madd (4/5)
  "#E30000", // 5. Necessary madd (6)
  "#26B55D", // 6. Ghunna/ikhfa'
  "#00DEFF", // 7. Qalqala (echo)
  "#3C84D5", // 8. Tafkhim (heavy)
];

export function getTajweedRuleSwatches(theme: AppThemeId): string[] {
  const p = resolveTajweedPalette(theme);
  const edghamSwatch = theme === "light" ? p[1] : p[2];
  return [edghamSwatch, p[5], p[4], p[9], p[3], p[6], p[8], p[7]];
}
