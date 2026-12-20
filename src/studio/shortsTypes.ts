import { toWesternNumerals } from "../data/strings";
import type { WbwSurahData } from "../data/studyRepository";

export type ShortsSceneStyleId =
  | "mihrab-arch"
  | "riwaq-sanctuary"
  | "sahar-lantern"
  | "andalus-mandala"
  | "desert-dunes"
  | "madinah-vellum"
  | "celestial-aurora"
  | "minimal-cinematic";

export type ShortsPaletteId =
  | "royal-emerald"
  | "sahar-cobalt"
  | "fajr-dawn"
  | "maghrib-dusk"
  | "oled-obsidian"
  | "kiswah-gold"
  | "madinah-parchment"
  | "aqsa-olive"
  | "andalus-terracotta"
  | "royal-amethyst"
  | "dhuhr-alabaster"
  | "deep-sapphire";

export type ShortsPatternId =
  | "square-octagon"
  | "eight-star"
  | "hex-girih"
  | "scallop-mihrab"
  | "editorial-grid"
  | "none";

export type ShortsCompositionId =
  | "arch-page"
  | "cinema-ayah"
  | "word-lens"
  | "split-tadabbur";

export type ShortsCompanionMode =
  | "mufradat"
  | "tafsir-mukhtasar"
  | "tafsir-muyassar"
  | "tafsir-saadi"
  | "en-translation"
  | "mufradat-and-en"
  | "none";

export type ShortsCalligraphyMode = "tajweed" | "pearl" | "gold";

export type ShortsWordHighlightStyle =
  | "gold-halo"
  | "karaoke-fill"
  | "emerald-pill"
  | "subtle"
  | "off";

export type ShortsBismillahMode = "auto" | "always" | "hide";
export type ShortsHookDisplayMode = "off" | "intro-3s" | "persistent";
export type ShortsAcousticMode = "clean" | "studio-warm" | "haram-sanctuary";
export type ShortsResolutionId = "1080p" | "720p";

export interface ShortsPaletteDef {
  id: ShortsPaletteId;
  nameAr: string;
  nameEn: string;
  isDark: boolean;
  tajweedTheme: "dark" | "oled" | "sepia" | "light";
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  horizonGlow: string;
  archStroke: string;
  archSecondary: string;
  textPrimary: string;
  textSubtle: string;
  goldBright: string;
  accentHighlight: string;
  cardBg: string;
  cardBorder: string;
  patternStroke: string;
}

export interface ShortsSceneStyleDef {
  id: ShortsSceneStyleId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  badgeAr: string;
  badgeEn: string;
  recommendedPalette: ShortsPaletteId;
  recommendedPattern: ShortsPatternId;
}

export interface ShortsPatternDef {
  id: ShortsPatternId;
  nameAr: string;
  nameEn: string;
}

export interface ShortsCompositionDef {
  id: ShortsCompositionId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  retentionTagAr: string;
  retentionTagEn: string;
}

export interface ShortsViralPassagePreset {
  id: string;
  titleAr: string;
  titleEn: string;
  hookAr: string;
  hookEn: string;
  surahId: number;
  fromAyah: number;
  toAyah: number;
  recommendedReciterId: string;
  recommendedScene: ShortsSceneStyleId;
  recommendedPalette: ShortsPaletteId;
  recommendedComposition: ShortsCompositionId;
  recommendedCompanion: ShortsCompanionMode;
}

export interface ShortsScholarlyItem {
  id: string;
  ayah: number;
  wordArabic?: string;
  rootArabic?: string;
  textAr: string;
  textEn?: string;
  enabled: boolean;
}

export interface ShortsStudioConfig {
  surahId: number;
  fromAyah: number;
  toAyah: number;
  reciterId: string;
  playbackSpeed: number;
  includeSpokenBismillah: boolean;
  acousticMode: ShortsAcousticMode;

  sceneStyle: ShortsSceneStyleId;
  paletteId: ShortsPaletteId;
  useCustomColors: boolean;
  customBgTop: string;
  customBgBottom: string;
  customAccentGold: string;
  patternId: ShortsPatternId;
  patternOpacity: number; // 0..1
  motionIntensity: number; // 0..1

  composition: ShortsCompositionId;
  calligraphyMode: ShortsCalligraphyMode;
  wordHighlightStyle: ShortsWordHighlightStyle;
  fontScale: number; // 0.80 .. 1.35
  showSurahHeader: boolean;
  showBismillahBanner: ShortsBismillahMode;
  showAudioVisualizer: boolean;
  showProgressBar: boolean;

  companionMode: ShortsCompanionMode;
  customCompanionOverrides: Record<string, string>;
  disabledCompanionIds: string[];

  hookMode: ShortsHookDisplayMode;
  hookText: string;
  showFooterWatermark: boolean;
  footerWatermarkText: string;

  resolution: ShortsResolutionId;
  fps: 30 | 60;
}

export const SHORTS_PALETTES: ReadonlyArray<ShortsPaletteDef> = [
  {
    id: "royal-emerald",
    nameAr: "زمرد المحراب المذهّب",
    nameEn: "Royal Mihrab Emerald",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#0B3238",
    bgMid: "#0E3C42",
    bgBottom: "#08272C",
    horizonGlow: "#1B6B73",
    archStroke: "#C9A65B",
    archSecondary: "rgba(201, 166, 91, 0.34)",
    textPrimary: "#F7FBF9",
    textSubtle: "#B4CFCB",
    goldBright: "#E3BE6D",
    accentHighlight: "#34D399",
    cardBg: "rgba(22, 69, 75, 0.72)",
    cardBorder: "rgba(201, 166, 91, 0.38)",
    patternStroke: "rgba(182, 224, 218, 0.085)",
  },
  {
    id: "sahar-cobalt",
    nameAr: "سماء السَّحَر الملكية",
    nameEn: "Sahar Celestial Cobalt",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#020819",
    bgMid: "#081E4B",
    bgBottom: "#0E316D",
    horizonGlow: "#4882D9",
    archStroke: "#DCE9FF",
    archSecondary: "rgba(168, 200, 248, 0.34)",
    textPrimary: "#F6FAFF",
    textSubtle: "#A9C4EB",
    goldBright: "#F5C665",
    accentHighlight: "#60A5FA",
    cardBg: "rgba(9, 28, 68, 0.74)",
    cardBorder: "rgba(168, 200, 248, 0.34)",
    patternStroke: "rgba(168, 204, 255, 0.09)",
  },
  {
    id: "fajr-dawn",
    nameAr: "مطلع الفجر الوردي",
    nameEn: "Fajr Dawn Gouache",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#05122C",
    bgMid: "#13396D",
    bgBottom: "#386896",
    horizonGlow: "#F29D64",
    archStroke: "#FBE0A8",
    archSecondary: "rgba(251, 224, 168, 0.36)",
    textPrimary: "#FFFDF9",
    textSubtle: "#D6E3F5",
    goldBright: "#FFE4A3",
    accentHighlight: "#FBBF24",
    cardBg: "rgba(10, 29, 61, 0.72)",
    cardBorder: "rgba(251, 224, 168, 0.38)",
    patternStroke: "rgba(255, 228, 178, 0.085)",
  },
  {
    id: "maghrib-dusk",
    nameAr: "شفق المغرب الدافئ",
    nameEn: "Maghrib Velvet Dusk",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#070D28",
    bgMid: "#1B2E6B",
    bgBottom: "#4A3E78",
    horizonGlow: "#F28B44",
    archStroke: "#F7C572",
    archSecondary: "rgba(247, 197, 114, 0.34)",
    textPrimary: "#FFFDF8",
    textSubtle: "#CBD5F0",
    goldBright: "#FFD98E",
    accentHighlight: "#FB7185",
    cardBg: "rgba(14, 22, 58, 0.74)",
    cardBorder: "rgba(247, 197, 114, 0.38)",
    patternStroke: "rgba(255, 214, 162, 0.085)",
  },
  {
    id: "oled-obsidian",
    nameAr: "سواد أوليد والزمرد",
    nameEn: "Mihrab OLED Obsidian",
    isDark: true,
    tajweedTheme: "oled",
    bgTop: "#000000",
    bgMid: "#050C0A",
    bgBottom: "#081613",
    horizonGlow: "#10B981",
    archStroke: "#E2B04A",
    archSecondary: "rgba(16, 185, 129, 0.34)",
    textPrimary: "#FFFFFF",
    textSubtle: "#9DB5AE",
    goldBright: "#F0C362",
    accentHighlight: "#10B981",
    cardBg: "rgba(11, 24, 21, 0.82)",
    cardBorder: "rgba(226, 176, 74, 0.36)",
    patternStroke: "rgba(16, 185, 129, 0.08)",
  },
  {
    id: "kiswah-gold",
    nameAr: "كسوة الكعبة والذهب",
    nameEn: "Kiswah Black & Woven Gold",
    isDark: true,
    tajweedTheme: "oled",
    bgTop: "#08080A",
    bgMid: "#111015",
    bgBottom: "#19171F",
    horizonGlow: "#D4A137",
    archStroke: "#ECC05B",
    archSecondary: "rgba(236, 192, 91, 0.36)",
    textPrimary: "#FFFDF6",
    textSubtle: "#C9BC9C",
    goldBright: "#F8D377",
    accentHighlight: "#F59E0B",
    cardBg: "rgba(24, 21, 28, 0.82)",
    cardBorder: "rgba(236, 192, 91, 0.42)",
    patternStroke: "rgba(236, 192, 91, 0.08)",
  },
  {
    id: "madinah-parchment",
    nameAr: "رقّ مصحف المدينة",
    nameEn: "Madinah Illuminated Vellum",
    isDark: false,
    tajweedTheme: "sepia",
    bgTop: "#FAF1DC",
    bgMid: "#F3E4C2",
    bgBottom: "#E7D2A5",
    horizonGlow: "#D69E3A",
    archStroke: "#9E670C",
    archSecondary: "rgba(27, 66, 117, 0.28)",
    textPrimary: "#1F150B",
    textSubtle: "#634F37",
    goldBright: "#9B6207",
    accentHighlight: "#0D7A5F",
    cardBg: "rgba(255, 249, 235, 0.80)",
    cardBorder: "rgba(158, 103, 12, 0.36)",
    patternStroke: "rgba(138, 92, 18, 0.095)",
  },
  {
    id: "aqsa-olive",
    nameAr: "قبة الصخرة والزيتون",
    nameEn: "Al-Aqsa Olive & Brass",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#0B1B14",
    bgMid: "#153024",
    bgBottom: "#0E241A",
    horizonGlow: "#3D8B64",
    archStroke: "#DFB85C",
    archSecondary: "rgba(223, 184, 92, 0.34)",
    textPrimary: "#F8FCF9",
    textSubtle: "#B5CEBF",
    goldBright: "#F0CB73",
    accentHighlight: "#34D399",
    cardBg: "rgba(18, 44, 33, 0.76)",
    cardBorder: "rgba(223, 184, 92, 0.38)",
    patternStroke: "rgba(205, 232, 214, 0.08)",
  },
  {
    id: "andalus-terracotta",
    nameAr: "زليج الأندلس والمرجان",
    nameEn: "Andalusian Zellige & Terracotta",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#0E2429",
    bgMid: "#193B42",
    bgBottom: "#122B30",
    horizonGlow: "#E58A5E",
    archStroke: "#EFBE6F",
    archSecondary: "rgba(229, 138, 94, 0.36)",
    textPrimary: "#FFFDF9",
    textSubtle: "#BDD2D4",
    goldBright: "#F7CC7F",
    accentHighlight: "#F59E0B",
    cardBg: "rgba(19, 49, 55, 0.76)",
    cardBorder: "rgba(239, 190, 111, 0.38)",
    patternStroke: "rgba(247, 204, 127, 0.085)",
  },
  {
    id: "royal-amethyst",
    nameAr: "ليلة القدر الأرجوانية",
    nameEn: "Laylatul-Qadr Indigo",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#0B071D",
    bgMid: "#1C1240",
    bgBottom: "#120B2E",
    horizonGlow: "#8B5CF6",
    archStroke: "#EAC66E",
    archSecondary: "rgba(192, 132, 252, 0.34)",
    textPrimary: "#FAF8FF",
    textSubtle: "#C6BBE8",
    goldBright: "#F5D582",
    accentHighlight: "#A78BFA",
    cardBg: "rgba(26, 17, 61, 0.76)",
    cardBorder: "rgba(234, 198, 110, 0.36)",
    patternStroke: "rgba(216, 194, 255, 0.08)",
  },
  {
    id: "dhuhr-alabaster",
    nameAr: "رخام الظهيرة المشرق",
    nameEn: "Dhuhr Alabaster Marble",
    isDark: false,
    tajweedTheme: "light",
    bgTop: "#F2F7FB",
    bgMid: "#E1ECF6",
    bgBottom: "#CFDFEE",
    horizonGlow: "#89BBE6",
    archStroke: "#1B467B",
    archSecondary: "rgba(180, 105, 14, 0.32)",
    textPrimary: "#0F1D2C",
    textSubtle: "#4A6178",
    goldBright: "#B06D0E",
    accentHighlight: "#059669",
    cardBg: "rgba(255, 255, 255, 0.84)",
    cardBorder: "rgba(27, 70, 123, 0.28)",
    patternStroke: "rgba(27, 70, 123, 0.085)",
  },
  {
    id: "deep-sapphire",
    nameAr: "ياقوت المحيط العميق",
    nameEn: "Deep Ocean Sapphire",
    isDark: true,
    tajweedTheme: "dark",
    bgTop: "#041322",
    bgMid: "#0A2B4C",
    bgBottom: "#061C33",
    horizonGlow: "#0284C7",
    archStroke: "#F3C35A",
    archSecondary: "rgba(56, 189, 248, 0.32)",
    textPrimary: "#F5FAFF",
    textSubtle: "#A5C8E4",
    goldBright: "#FAD173",
    accentHighlight: "#38BDF8",
    cardBg: "rgba(8, 36, 64, 0.76)",
    cardBorder: "rgba(243, 195, 90, 0.36)",
    patternStroke: "rgba(148, 212, 255, 0.085)",
  },
];

export const SHORTS_SCENE_STYLES: ReadonlyArray<ShortsSceneStyleDef> = [
  {
    id: "mihrab-arch",
    nameAr: "المحراب المملوكي المذهّب",
    nameEn: "Golden Mamluk Mihrab",
    descAr: "قوس محراب مزدوج بحلية رأسية وزخارف هندسية متحركة وذرات نور",
    descEn: "Ornate double pointed arch with Rub el Hizb finial, lattice & golden dust",
    badgeAr: "الأكثر مشاهدة",
    badgeEn: "Classic Viral",
    recommendedPalette: "royal-emerald",
    recommendedPattern: "square-octagon",
  },
  {
    id: "riwaq-sanctuary",
    nameAr: "رواق السكينة والضوء (الجواش)",
    nameEn: "Celestial Gouache Riwaq",
    descAr: "أعمدة وأقواس الرواق المملوكي من الصفحة الرئيسية مع أشعة الشمس والقمر الحية",
    descEn: "Our signature 3D Mamluk colonnade with sky vista, tiles & swaying light beams",
    badgeAr: "هوية ختم+",
    badgeEn: "Home Signature",
    recommendedPalette: "sahar-cobalt",
    recommendedPattern: "none",
  },
  {
    id: "sahar-lantern",
    nameAr: "مشكاة السَّحَر المضيئة",
    nameEn: "Sahar Hanging Mishkat",
    descAr: "قناديل نحاسية متأرجحة تبعث مخاريط نور دافئة مع نجوم السحر المتلألئة",
    descEn: "Gently swaying pierced-brass lanterns casting volumetric light cones",
    badgeAr: "روحاني عميق",
    badgeEn: "Atmospheric",
    recommendedPalette: "kiswah-gold",
    recommendedPattern: "eight-star",
  },
  {
    id: "andalus-mandala",
    nameAr: "شمسة الأندلس الهندسية",
    nameEn: "Andalusian Shamsa Rosette",
    descAr: "زخرفة شمسة إسلامية اثني عشرية تدور بهدوء وتنبض مع صوت القارئ",
    descEn: "Counter-rotating 12-fold sacred geometric star mandala pulsing with voice",
    badgeAr: "تفاعل صوتي",
    badgeEn: "Audio-Reactive",
    recommendedPalette: "andalus-terracotta",
    recommendedPattern: "hex-girih",
  },
  {
    id: "desert-dunes",
    nameAr: "كثبان الفجر وأفق المئذنة",
    nameEn: "Horizon Dunes & Minaret",
    descAr: "طبقات كثبان جواش متحركة بعمق بصري مع هلال ومئذنة بعيدة",
    descEn: "Parallax gouache desert dunes, distant sanctuary silhouette & celestial orb",
    badgeAr: "سينمائي",
    badgeEn: "Cinematic",
    recommendedPalette: "fajr-dawn",
    recommendedPattern: "none",
  },
  {
    id: "madinah-vellum",
    nameAr: "مخطوطة المدينة المذهّبة",
    nameEn: "Illuminated Mushaf Manuscript",
    descAr: "ورق كريمي دافئ بإطار مملوكي مذهّب يخطف العين وسط الخلاصات الداكنة",
    descEn: "Warm illuminated parchment that pops dramatically in dark-mode social feeds",
    badgeAr: "خاطف للأنظار",
    badgeEn: "Scroll-Stopper",
    recommendedPalette: "madinah-parchment",
    recommendedPattern: "editorial-grid",
  },
  {
    id: "celestial-aurora",
    nameAr: "أطياف النور الانسيابية",
    nameEn: "Ethereal Noor Silk Waves",
    descAr: "أمواج حريرية مضيئة تتفاعل مع التلاوة فوق شبكة هندسية دقيقة",
    descEn: "Flowing translucent light ribbons & radial voice halos",
    badgeAr: "حديث وجذاب",
    badgeEn: "Modern Glow",
    recommendedPalette: "royal-amethyst",
    recommendedPattern: "eight-star",
  },
  {
    id: "minimal-cinematic",
    nameAr: "سبوتلايت زجاجي فاخر",
    nameEn: "Editorial Spotlight Glass",
    descAr: "إضاءة علوية مركزة مع بطاقات زجاجية مصقولة وموجة صوتية متناظرة",
    descEn: "Clean obsidian spotlight cone, frosted glass cards & symmetrical wave",
    badgeAr: "فائق الوضوح",
    badgeEn: "Ultra Crisp",
    recommendedPalette: "oled-obsidian",
    recommendedPattern: "editorial-grid",
  },
];

export const SHORTS_PATTERNS: ReadonlyArray<ShortsPatternDef> = [
  {
    id: "square-octagon",
    nameAr: "تربيعات المحراب",
    nameEn: "Mihrab Tile Lattice",
  },
  {
    id: "eight-star",
    nameAr: "نجمة ربع الحزب (8)",
    nameEn: "8-Point Rub el Hizb",
  },
  {
    id: "hex-girih",
    nameAr: "تعشيق مملوكي سداسي",
    nameEn: "Mamluk Hex Girih",
  },
  {
    id: "scallop-mihrab",
    nameAr: "عقود مقرنصة",
    nameEn: "Scalloped Arches",
  },
  {
    id: "editorial-grid",
    nameAr: "تأطير هندسي ناعم",
    nameEn: "Editorial Hairlines",
  },
  {
    id: "none",
    nameAr: "بدون نقش",
    nameEn: "Clean (None)",
  },
];

export const SHORTS_COMPOSITIONS: ReadonlyArray<ShortsCompositionDef> = [
  {
    id: "arch-page",
    nameAr: "لوحة المحراب الكاملة",
    nameEn: "Full Passage Mihrab Poster",
    descAr: "يعرض الآيات معاً داخل القوس مع إضاءة الكلمة المقروءة وبطاقة المعاني بالأسفل",
    descEn: "Full passage inside the arch with live word glow & scholarly card below",
    retentionTagAr: "مثالي للسور القصيرة",
    retentionTagEn: "Best for 1–5 Ayahs",
  },
  {
    id: "cinema-ayah",
    nameAr: "تركيز سينمائي آية بآية",
    nameEn: "Dynamic Ayah-by-Ayah Cinema",
    descAr: "انتقال انسيابي لكل آية بخط كبير واضح مع تفسيرها أو معانيها الخاصة لحظياً",
    descEn: "Large crystal-clear single-ayah spotlight transitioning smoothly with its Tafsir",
    retentionTagAr: "أعلى إكمال للمشاهدة",
    retentionTagEn: "Max Watch-Through",
  },
  {
    id: "word-lens",
    nameAr: "عدسة معاني الكلمات الحية",
    nameEn: "Kinetic Live Word Meaning Lens",
    descAr: "بطاقة ذكية تكشف معنى وجذر كل كلمة قرآنية فور نطق الشيخ لها!",
    descEn: "Reveals each word's Arabic meaning, trilateral root & gloss as recited live",
    retentionTagAr: "تعليمي فائق التفاعل",
    retentionTagEn: "High Save & Share",
  },
  {
    id: "split-tadabbur",
    nameAr: "المشهد والتدبر المزدوج",
    nameEn: "Dual Sanctuary & Tadabbur Split",
    descAr: "نصف علوي للعمارة المتوهجة والآية، ونصف سفلي واسع للتفسير والتأمل",
    descEn: "Upper vector scene + recitation paired with a spacious editorial Tafsir card",
    retentionTagAr: "مثالي للتفسير العميق",
    retentionTagEn: "Best for Tafsir",
  },
];

export const SHORTS_VIRAL_PRESETS: ReadonlyArray<ShortsViralPassagePreset> = [
  {
    id: "ikhlas-full",
    titleAr: "سورة الإخلاص (1–4) • معاني الصمد وكفواً",
    titleEn: "Surah Al-Ikhlas (1–4) • Word Meanings",
    hookAr: "ما معنى «الصَّمَد» و«كُفُوًا»؟ تدبّر تعدل ثلث القرآن",
    hookEn: "What does 'As-Samad' truly mean? Equal to 1/3 of the Quran",
    surahId: 112,
    fromAyah: 1,
    toAyah: 4,
    recommendedReciterId: "alafasy",
    recommendedScene: "mihrab-arch",
    recommendedPalette: "royal-emerald",
    recommendedComposition: "arch-page",
    recommendedCompanion: "mufradat",
  },
  {
    id: "ayat-alkursi",
    titleAr: "آية الكرسي • البقرة (255)",
    titleEn: "Ayat Al-Kursi • Al-Baqarah (255)",
    hookAr: "أعظم آية في كتاب الله • استمع وتدبّر كل كلمة",
    hookEn: "The greatest verse in the Quran — listen & reflect",
    surahId: 2,
    fromAyah: 255,
    toAyah: 255,
    recommendedReciterId: "dosari",
    recommendedScene: "riwaq-sanctuary",
    recommendedPalette: "sahar-cobalt",
    recommendedComposition: "word-lens",
    recommendedCompanion: "mufradat",
  },
  {
    id: "ayat-annur",
    titleAr: "آية النور والمشكاة • النور (35)",
    titleEn: "Verse of Light • An-Nur (35)",
    hookAr: "﴿اللَّهُ نُورُ السَّمَاوَاتِ وَالْأَرْضِ﴾ • مشهد المشكاة",
    hookEn: "Allah is the Light of the heavens and the earth (24:35)",
    surahId: 24,
    fromAyah: 35,
    toAyah: 35,
    recommendedReciterId: "minshawi",
    recommendedScene: "sahar-lantern",
    recommendedPalette: "kiswah-gold",
    recommendedComposition: "cinema-ayah",
    recommendedCompanion: "tafsir-mukhtasar",
  },
  {
    id: "ash-sharh",
    titleAr: "سورة الشرح (1–8) • إن مع العسر يسراً",
    titleEn: "Surah Ash-Sharh (1–8) • Relief with Hardship",
    hookAr: "رسالة طمأنينة لقلبك: ﴿فَإِنَّ مَعَ الْعُسْرِ يُسْرًا﴾",
    hookEn: "For every heavy heart: Indeed, with hardship comes ease",
    surahId: 94,
    fromAyah: 1,
    toAyah: 8,
    recommendedReciterId: "alafasy",
    recommendedScene: "desert-dunes",
    recommendedPalette: "fajr-dawn",
    recommendedComposition: "arch-page",
    recommendedCompanion: "mufradat",
  },
  {
    id: "ad-duha",
    titleAr: "سورة الضحى (1–11) • ما ودعك ربك",
    titleEn: "Surah Ad-Duha (1–11) • Your Lord Has Not Forsaken You",
    hookAr: "حين يضيق صدرك.. اسمع كيف واسى الله نبيّه ﷺ",
    hookEn: "Your Lord has not taken leave of you, nor has He detested you",
    surahId: 93,
    fromAyah: 1,
    toAyah: 11,
    recommendedReciterId: "shatri",
    recommendedScene: "madinah-vellum",
    recommendedPalette: "madinah-parchment",
    recommendedComposition: "cinema-ayah",
    recommendedCompanion: "tafsir-mukhtasar",
  },
  {
    id: "az-zumar-hope",
    titleAr: "أرجى آية في القرآن • الزمر (53)",
    titleEn: "Most Hopeful Verse • Az-Zumar (53)",
    hookAr: "أرجى آية في القرآن لمن أثقلته الذنوب • لا تقنطوا",
    hookEn: "The most hopeful verse in the Quran — Do not despair (39:53)",
    surahId: 39,
    fromAyah: 53,
    toAyah: 54,
    recommendedReciterId: "dosari",
    recommendedScene: "celestial-aurora",
    recommendedPalette: "royal-amethyst",
    recommendedComposition: "cinema-ayah",
    recommendedCompanion: "tafsir-saadi",
  },
  {
    id: "ar-rahman-opening",
    titleAr: "مطلع سورة الرحمن (1–13)",
    titleEn: "Surah Ar-Rahman Opening (1–13)",
    hookAr: "عروس القرآن • ﴿عَلَّمَ الْقُرْآنَ • خَلَقَ الْإِنسَانَ﴾",
    hookEn: "Ar-Rahman — He taught the Quran, created humanity",
    surahId: 55,
    fromAyah: 1,
    toAyah: 9,
    recommendedReciterId: "abdulbaset-mujawwad",
    recommendedScene: "andalus-mandala",
    recommendedPalette: "andalus-terracotta",
    recommendedComposition: "cinema-ayah",
    recommendedCompanion: "mufradat",
  },
  {
    id: "al-asr",
    titleAr: "سورة العصر (1–3) • منهج النجاة في 15 ثانية",
    titleEn: "Surah Al-Asr (1–3) • Blueprint of Time",
    hookAr: "سورة قال عنها الشافعي: لو ما أنزل الله حجة غيرها لكفتهم!",
    hookEn: "Imam Ash-Shafi'i: If people pondered only this Surah, it would suffice",
    surahId: 103,
    fromAyah: 1,
    toAyah: 3,
    recommendedReciterId: "husary",
    recommendedScene: "mihrab-arch",
    recommendedPalette: "aqsa-olive",
    recommendedComposition: "arch-page",
    recommendedCompanion: "tafsir-muyassar",
  },
];

export const DEFAULT_SHORTS_CONFIG: ShortsStudioConfig = {
  surahId: 112,
  fromAyah: 1,
  toAyah: 4,
  reciterId: "alafasy",
  playbackSpeed: 1.0,
  includeSpokenBismillah: false,
  acousticMode: "studio-warm",

  sceneStyle: "mihrab-arch",
  paletteId: "royal-emerald",
  useCustomColors: false,
  customBgTop: "#0B3238",
  customBgBottom: "#08272C",
  customAccentGold: "#E3BE6D",
  patternId: "square-octagon",
  patternOpacity: 0.58,
  motionIntensity: 0.75,

  composition: "arch-page",
  calligraphyMode: "tajweed",
  wordHighlightStyle: "gold-halo",
  fontScale: 1.0,
  showSurahHeader: true,
  showBismillahBanner: "auto",
  showAudioVisualizer: true,
  showProgressBar: true,

  companionMode: "mufradat",
  customCompanionOverrides: {},
  disabledCompanionIds: [],

  hookMode: "off",
  hookText: "ما معنى «الصَّمَد» و«كُفُوًا»؟ تدبّر في 15 ثانية",
  showFooterWatermark: true,
  footerWatermarkText: "ختم+ • القرآن والورد",

  resolution: "1080p",
  fps: 30,
};

export function getShortsPalette(config: ShortsStudioConfig): ShortsPaletteDef {
  const base =
    SHORTS_PALETTES.find((p) => p.id === config.paletteId) ?? SHORTS_PALETTES[0];
  if (!config.useCustomColors) return base;
  return {
    ...base,
    bgTop: config.customBgTop || base.bgTop,
    bgMid: config.customBgTop || base.bgMid,
    bgBottom: config.customBgBottom || base.bgBottom,
    archStroke: config.customAccentGold || base.archStroke,
    goldBright: config.customAccentGold || base.goldBright,
  };
}

/**
 * Cleans grammatical boilerplate when extracting scroll-stopping Mufradat (Word Meanings)
 * so short-form video cards surface vivid classical Gharib al-Qur'an meanings (like Al-Siraj)
 * rather than dry syntax notes ("ضمير للغائب", "حرف جر", "حرف لنفي المضارع").
 */
const GRAMMATICAL_PARTICLE_RE =
  /^(ضمير(?=\s|$|:|،)|حرف\s+(جر|عطف|نفي|لنفي|استفهام|نداء|توكيد|شرط|جزم|نصب)|اسم\s+(إشارة|موصول)|اللام\s+حرف\s+جر|فعل\s+أمر)/;

export function isGrammaticalParticleNote(explanationAr: string): boolean {
  const trimmed = explanationAr.trim();
  if (!trimmed) return true;
  return GRAMMATICAL_PARTICLE_RE.test(trimmed);
}

export function cleanScholarlySnippet(raw: string, maxChars = 140): string {
  let s = toWesternNumerals(
    raw
      .replace(/\[\d+\]/g, "")
      .replace(/^\(\d+\)\s*/, "")
      .replace(/\s+/g, " ")
      .trim()
  );
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, maxChars);
  const lastStop = Math.max(
    cut.lastIndexOf("."),
    cut.lastIndexOf("،"),
    cut.lastIndexOf(";"),
    cut.lastIndexOf(" ")
  );
  return `${(lastStop > maxChars * 0.55 ? cut.slice(0, lastStop) : cut).trim()}…`;
}

/**
 * Extracts curated scholarly items (Mufradat word meanings, Tafsir, or English translation)
 * for the selected `[fromAyah..toAyah]` range, strictly normalized to Western numerals (0-9).
 */
export function buildScholarlyCompanionItems(params: {
  surahId: number;
  fromAyah: number;
  toAyah: number;
  mode: ShortsCompanionMode;
  wbwData: WbwSurahData | null;
  tafsirMap: Record<string, string> | null;
  enTafsirMap: Record<string, string> | null;
  overrides?: Record<string, string>;
  disabledIds?: ReadonlyArray<string>;
}): ShortsScholarlyItem[] {
  const {
    fromAyah,
    toAyah,
    mode,
    wbwData,
    tafsirMap,
    enTafsirMap,
    overrides = {},
    disabledIds = [],
  } = params;

  if (mode === "none") return [];
  const disabledSet = new Set(disabledIds);
  const out: ShortsScholarlyItem[] = [];

  if (mode === "mufradat" || mode === "mufradat-and-en") {
    for (let ayah = fromAyah; ayah <= toAyah; ayah++) {
      const vData = wbwData?.verses?.[String(ayah)];
      if (!vData) continue;

      const enClean = vData.enTrans
        ? cleanScholarlySnippet(vData.enTrans, 150)
        : undefined;

      // 1. Check if Al-Siraj (`sirajAr`) has a concise single-entry Gharib gem (not multi-line grammar dump)
      const sirajLines = (vData.sirajAr || "")
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);

      const nonGrammarSiraj = sirajLines.filter((line) => {
        const afterColon = line.includes(":")
          ? line.slice(line.indexOf(":") + 1).trim()
          : line;
        return !isGrammaticalParticleNote(afterColon);
      });

      if (nonGrammarSiraj.length > 0 && sirajLines.length <= 2) {
        for (let idx = 0; idx < nonGrammarSiraj.length; idx++) {
          const line = nonGrammarSiraj[idx];
          const colonIdx = line.indexOf(":");
          const wordPart =
            colonIdx > 0 ? line.slice(0, colonIdx).trim() : undefined;
          const meaningPart =
            colonIdx > 0 ? line.slice(colonIdx + 1).trim() : line;
          const itemId = `muf:${ayah}:s${idx}`;
          const defaultText = wordPart
            ? `${wordPart}: ${cleanScholarlySnippet(meaningPart, 115)}`
            : cleanScholarlySnippet(meaningPart, 120);
          out.push({
            id: itemId,
            ayah,
            wordArabic: wordPart,
            textAr: toWesternNumerals(overrides[itemId] ?? defaultText),
            textEn: mode === "mufradat-and-en" ? enClean : undefined,
            enabled: !disabledSet.has(itemId),
          });
        }
        continue;
      }

      // 2. Otherwise pick the richest lexical content word(s) in this Ayah (having a trilateral root & non-particle explanation)
      const lexicalWords = (vData.words || []).filter(
        (w) =>
          w.ar &&
          !isGrammaticalParticleNote(w.ar) &&
          w.u !== "ٱللَّهُ" &&
          w.u !== "ٱللَّهِ" &&
          w.u !== "ٱللَّهَ"
      );

      if (lexicalWords.length > 0) {
        // Pick up to 1 standout word per Ayah for multi-ayah passages, or up to 3 for a single Ayah
        const maxPerAyah = toAyah - fromAyah >= 2 ? 1 : 3;
        // Prefer words that carry classical Furuq (`fq`) or rich root (`r`)
        const ranked = [...lexicalWords].sort((a, b) => {
          const scoreA = (a.fq ? 4 : 0) + (a.r ? 2 : 0);
          const scoreB = (b.fq ? 4 : 0) + (b.r ? 2 : 0);
          return scoreB - scoreA || a.i - b.i;
        });
        const chosen = ranked.slice(0, maxPerAyah).sort((a, b) => a.i - b.i);
        for (const w of chosen) {
          const itemId = `muf:${ayah}:w${w.i}`;
          const defaultText = `${w.u}: ${cleanScholarlySnippet(w.ar, 105)}`;
          out.push({
            id: itemId,
            ayah,
            wordArabic: w.u,
            rootArabic: w.r || undefined,
            textAr: toWesternNumerals(overrides[itemId] ?? defaultText),
            textEn:
              mode === "mufradat-and-en"
                ? `${w.u} — ${toWesternNumerals(w.en)}`
                : undefined,
            enabled: !disabledSet.has(itemId),
          });
        }
      } else if (mode === "mufradat-and-en" && enClean) {
        const itemId = `muf:${ayah}:en`;
        out.push({
          id: itemId,
          ayah,
          textAr: enClean,
          textEn: enClean,
          enabled: !disabledSet.has(itemId),
        });
      }
    }
    return out;
  }

  if (mode === "en-translation") {
    for (let ayah = fromAyah; ayah <= toAyah; ayah++) {
      const itemId = `en:${ayah}`;
      const rawEn =
        enTafsirMap?.[String(ayah)] ||
        wbwData?.verses?.[String(ayah)]?.enTrans ||
        "";
      if (!rawEn) continue;
      const cleaned = cleanScholarlySnippet(rawEn, 190);
      out.push({
        id: itemId,
        ayah,
        textAr: toWesternNumerals(overrides[itemId] ?? cleaned),
        textEn: toWesternNumerals(overrides[itemId] ?? cleaned),
        enabled: !disabledSet.has(itemId),
      });
    }
    return out;
  }

  // Tafsir editions (`tafsir-mukhtasar`, `tafsir-muyassar`, `tafsir-saadi`)
  for (let ayah = fromAyah; ayah <= toAyah; ayah++) {
    const itemId = `${mode}:${ayah}`;
    const rawTafsir = tafsirMap?.[String(ayah)] || "";
    if (!rawTafsir) continue;
    const maxLen = toAyah - fromAyah >= 3 ? 135 : 220;
    const cleaned = cleanScholarlySnippet(rawTafsir, maxLen);
    out.push({
      id: itemId,
      ayah,
      textAr: toWesternNumerals(overrides[itemId] ?? cleaned),
      enabled: !disabledSet.has(itemId),
    });
  }

  return out;
}

/**
 * Generates contextual scroll-stopping curiosity hook suggestions for any Surah + Ayah range,
 * strictly enforcing Western numerals (0-9).
 */
export function generateSmartHookSuggestions(params: {
  surahNameAr: string;
  surahNameEn: string;
  fromAyah: number;
  toAyah: number;
  durationSec: number;
  scholarlyItems: ShortsScholarlyItem[];
  reciterNameAr: string;
  isArabic: boolean;
}): string[] {
  const {
    surahNameAr,
    surahNameEn,
    fromAyah,
    toAyah,
    durationSec,
    scholarlyItems,
    reciterNameAr,
    isArabic,
  } = params;
  const roundedSec = Math.max(10, Math.round(durationSec));
  const featuredWords = scholarlyItems
    .filter((it) => it.enabled && it.wordArabic)
    .map((it) => `«${it.wordArabic}»`)
    .slice(0, 2);

  if (!isArabic) {
    const list: string[] = [];
    if (featuredWords.length > 0) {
      list.push(
        toWesternNumerals(
          `What does ${featuredWords.join(" & ")} mean in Surah ${surahNameEn}?`
        )
      );
    }
    list.push(
      toWesternNumerals(
        `${roundedSec} seconds of peace • Surah ${surahNameEn} (${fromAyah}${toAyah > fromAyah ? `-${toAyah}` : ""})`
      )
    );
    list.push(
      toWesternNumerals(
        `Pause scrolling & listen with your heart • Surah ${surahNameEn}`
      )
    );
    return list;
  }

  const list: string[] = [];
  if (featuredWords.length > 0) {
    list.push(
      toWesternNumerals(
        `ما معنى ${featuredWords.join(" و")} في سورة ${surahNameAr}؟ تدبّر في ${roundedSec} ثانية`
      )
    );
  }
  list.push(
    toWesternNumerals(
      `${roundedSec} ثانية تملأ قلبك سكينة • سورة ${surahNameAr} بصوت ${reciterNameAr}`
    )
  );
  list.push(
    toWesternNumerals(
      `توقّف لحظة واستمع بقلبك • سورة ${surahNameAr} (${fromAyah}${toAyah > fromAyah ? `–${toAyah}` : ""})`
    )
  );
  list.push(
    toWesternNumerals(
      `آيات عظيمة مع معاني الكلمات والتجويد الملون • سورة ${surahNameAr}`
    )
  );
  return list;
}
