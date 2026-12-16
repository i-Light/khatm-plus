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
    titleArabic: "ليل المحراب (أوليد)",
    descriptionArabic: "سواد نقي 100% بلمسات زمردية وذهبية موفرة للطاقة",
    titleEnglish: "Mihrab Night (OLED)",
    descriptionEnglish: "Pure 100% black with emerald & Mamluk gold accents",
  },
  {
    id: "dark",
    titleArabic: "سماء السحر (داكن)",
    descriptionArabic: "كحلي سحري عميق مريح للتلاوة والتدبر ليلاً",
    titleEnglish: "Sahar Sky (Midnight)",
    descriptionEnglish: "Deep celestial midnight slate for serene night study",
  },
  {
    id: "sepia",
    titleArabic: "ورق المصحف (كريمي)",
    descriptionArabic: "رقّ مصحف المدينة الدافئ يزيل إجهاد العين في القراءة الطويلة",
    titleEnglish: "Madinah Parchment",
    descriptionEnglish: "Warm illuminated Mushaf vellum for long sessions",
  },
  {
    id: "light",
    titleArabic: "نور الفجر (نهاري)",
    descriptionArabic: "بياض رخامي هادئ بحبر واضح وتباين نهاري نقي",
    titleEnglish: "Fajr Alabaster (Light)",
    descriptionEnglish: "Serene alabaster daylight surface with crisp ink",
  },
];

export interface ThemeColors {
  isDark: boolean;
  background: string;
  cardSurface: string;
  cardBorder: string;
  textPrimary: string;
  textSubtle: string;
  accentEmerald: string;
  accentGold: string;
  pillBackground: string;
  pillBorder: string;
}

export function getThemeColors(theme: AppThemeId): ThemeColors {
  switch (theme) {
    case "oled":
      return {
        isDark: true,
        background: "#000000",
        cardSurface: "#080C0B",
        cardBorder: "#192521",
        textPrimary: "#F8FAFC",
        textSubtle: "#96A7A1",
        accentEmerald: "#10B981",
        accentGold: "#E2B04A",
        pillBackground: "#101715",
        pillBorder: "#20302B",
      };
    case "dark":
      return {
        isDark: true,
        background: "#0C1118",
        cardSurface: "#141C26",
        cardBorder: "#233041",
        textPrimary: "#F3F6FA",
        textSubtle: "#94A3B8",
        accentEmerald: "#12B886",
        accentGold: "#E8B954",
        pillBackground: "#1B2533",
        pillBorder: "#2C3B4E",
      };
    case "sepia":
      return {
        isDark: false,
        background: "#F8EED6",
        cardSurface: "#F1E3C3",
        cardBorder: "#D9C398",
        textPrimary: "#21170D",
        textSubtle: "#6E5C47",
        accentEmerald: "#0D7A5F",
        accentGold: "#A36A0A",
        pillBackground: "#E7D5B0",
        pillBorder: "#CEB688",
      };
    case "light":
      return {
        isDark: false,
        background: "#F5F8F6",
        cardSurface: "#FFFFFF",
        cardBorder: "#DAE4DF",
        textPrimary: "#0F1C17",
        textSubtle: "#5B6E67",
        accentEmerald: "#059669",
        accentGold: "#B4690E",
        pillBackground: "#EBF1EE",
        pillBorder: "#CBD8D2",
      };
  }
}

export const TAJWEED_DARK_COLORS: readonly string[] = [
  "#FFFFFF", // 0: White (Normal Quran letters)
  "#9D9999", // 1: Grey (Silent letters / Hamzat Wasl)
  "#999999", // 2: Grey (Idgham / Silent)
  "#E30000", // 3: Red (Madd Necessary / Lazim)
  "#FF8E3B", // 4: Orange (Madd Obligatory / Wajib)
  "#FFC1E0", // 5: Pink (Madd Permissible / Jaiz)
  "#26B55D", // 6: Green (Ghunnah / Ikhfaa)
  "#3C84D5", // 7: Blue (Qalqalah)
  "#00DEFF", // 8: Cyan (Iqlab / Tafkheem)
  "#FF5E8E", // 9: Rose (Madd Normal)
  "#009B68", // 10: Emerald (Ayah ornament outer ring / Surah header frame)
  "#AA8A1C", // 11: Gold (Ayah ornament accents / Surah header frame)
  "#2E544F", // 12: Dark Teal (Ayah ornament inner fill)
  "#FFFFFF", // 13: White (Ayah ornament digits / Surah header calligraphy)
  "#FBFFFF", // 14: Pure White
  "#919999", // 15: Grey
  "#CC9E00", // 16: Gold Accent (Surah header)
  "#00B000", // 17: Green Accent
  "#080808", // 18: Deep Dark fill
  "#18322E", // 19: Deep Emerald fill (Surah header background)
];

export const TAJWEED_LIGHT_COLORS: readonly string[] = [
  "#18181B", // 0: Dark Charcoal (Normal Quran letters)
  "#8E8E93", // 1: Grey (Silent letters / Hamzat Wasl)
  "#8E8E93", // 2: Grey (Idgham / Silent)
  "#D60000", // 3: Deep Red (Madd Necessary / Lazim)
  "#E66E00", // 4: Deep Orange (Madd Obligatory / Wajib)
  "#C2185B", // 5: Rose Pink (Madd Permissible / Jaiz)
  "#15803D", // 6: Forest Green (Ghunnah / Ikhfaa)
  "#1D4ED8", // 7: Deep Blue (Qalqalah)
  "#0284C7", // 8: Deep Cyan (Iqlab / Tafkheem)
  "#BE185D", // 9: Deep Rose (Madd Normal)
  "#047857", // 10: Emerald (Ayah ornament outer ring)
  "#B45309", // 11: Gold (Ayah ornament accents)
  "#1E3A34", // 12: Dark Teal (Ayah ornament inner fill)
  "#FFFFFF", // 13: White (Ayah ornament digits inside dark circle)
  "#FFFFFF", // 14: White
  "#8E8E93", // 15: Grey
  "#B45309", // 16: Gold Accent
  "#15803D", // 17: Green Accent
  "#18181B", // 18: Dark fill
  "#132A24", // 19: Deep Emerald fill
];

export function getTajweedColor(colorId: number, isDark = true): string {
  const palette = isDark ? TAJWEED_DARK_COLORS : TAJWEED_LIGHT_COLORS;
  if (colorId >= 0 && colorId < palette.length) {
    return palette[colorId];
  }
  return isDark ? "#FFFFFF" : "#18181B";
}

export function getNormalTextColor(isDark = true): string {
  return isDark ? "#FFFFFF" : "#18181B";
}

export const TAJWEED_RULE_COLORS = [
  "#E30000",
  "#FF8E3B",
  "#FF5E8E",
  "#26B55D",
  "#3C84D5",
  "#00DEFF",
  "#9D9999",
];
