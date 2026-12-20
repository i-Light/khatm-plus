import type { AppThemeId } from "./themes";

/**
 * Official Quran.com / Quran Foundation Tajweed Rule & Color System.
 *
 * Grounded directly in:
 * 1. Quran Foundation Official Developer Docs ("Integrating Quran Font Rendering"):
 *    https://api-docs.quran.foundation/docs/tutorials/fonts/font-rendering/
 * 2. Quran.com Production Frontend (`quran/quran.com-frontend-next` TajweedBar & QCF V4 CPAL):
 *    8 QCF V4 rules (`edgham`, `mad-2`, `mad-2-4-6`, `mad-4-5`, `mad-6`, `ekhfa`, `qalqala`, `tafkhim`)
 *    across Light (CPAL Palette 0), Dark/OLED (CPAL Palette 1), and Sepia (CPAL Palette 2),
 *    plus all 19 `text_uthmani_tajweed` HTML `<tajweed>` / `<rule>` markup classes.
 *
 * Every visual example word references an authentic verse & word index in `quranRepo`
 * (`public/assets/data/verses.tsv` + `colr_layers.bin`) so zero unauthentic or hand-split
 * Quranic letters are ever hardcoded in UI components.
 */

export type QuranComTajweedRuleId =
  | "edgham"
  | "mad-2"
  | "mad-2-4-6"
  | "mad-4-5"
  | "mad-6"
  | "ekhfa"
  | "qalqala"
  | "tafkhim";

export interface AuthenticMushafWordRef {
  surahId: number;
  verseNumber: number;
  page: number;
  /** 0-based word index inside `VerseData.words` and `VerseData.uthmaniText.split(/\s+/)` */
  wordIndex: number;
}

export interface QuranComTajweedRuleSpec {
  id: QuranComTajweedRuleId;
  /** Official `colr_layers.bin` / QCF V4 CPAL palette indices associated with this rule */
  cpalColorIds: readonly number[];
  colors: {
    light: string;
    dark: string;
    sepia: string;
  };
  /** Exact Quran.com English label (`locales/en/quran-reader.json`) */
  enTitle: string;
  /** Compact English label for mobile reader chips */
  enShort: string;
  /** Clear Arabic Tajweed title aligned with Quran.com (`locales/ar/quran-reader.json`) */
  arTitle: string;
  /** Compact Arabic label for mobile reader chips */
  arShort: string;
  badgeEn: string;
  badgeAr: string;
  descriptionEn: string;
  descriptionAr: string;
  /** Pure single-rule word reference from `quranRepo` (zero competing rule colors on the word) */
  sampleWordRef: AuthenticMushafWordRef;
}

export const QURAN_COM_TAJWEED_RULES: ReadonlyArray<QuranComTajweedRuleSpec> = [
  {
    id: "edgham",
    cpalColorIds: [1, 2, 15],
    colors: {
      light: "#A5A5A5",
      dark: "#999999",
      sepia: "#ABABAB",
    },
    enTitle: "Silent letter",
    enShort: "Silent letter",
    arTitle: "حرف لا يُنطق (وصل وإدغام)",
    arShort: "حرف لا يُنطق",
    badgeEn: "Unpronounced",
    badgeAr: "وصل / إدغام كامل",
    descriptionEn:
      "Hamzat al-wasl in connected recitation, Lam shamsiyyah, silent orthographic letters, and complete Idgham without ghunnah.",
    descriptionAr:
      "همزة الوصل في درج الكلام، واللام الشمسية، والألفات الساقطة نطقاً، والإدغام الكامل بغير غنة.",
    // 2:14 word 3: ءَامَنُواْ (pure colorId 2 on the silent trailing alif)
    sampleWordRef: { surahId: 2, verseNumber: 14, page: 3, wordIndex: 3 },
  },
  {
    id: "mad-2",
    cpalColorIds: [5],
    colors: {
      light: "#CE9E00",
      dark: "#FFC1E0",
      sepia: "#C09725",
    },
    enTitle: "Normal madd (2)",
    enShort: "Normal madd (2)",
    arTitle: "مدّ طبيعي (حركتان)",
    arShort: "مدّ حركتان",
    badgeEn: "2 counts",
    badgeAr: "حركتان",
    descriptionEn:
      "Natural two-count vowel elongation (Madd Tabi'i, dagger alif, and minor Silah).",
    descriptionAr:
      "المد الطبيعي الأصلي والألف الخنجرية ومد الصلة الصغرى بمقدار حركتين.",
    // 1:4 word 0: مَٰلِكِ (pure colorId 5 on dagger alif)
    sampleWordRef: { surahId: 1, verseNumber: 4, page: 1, wordIndex: 0 },
  },
  {
    id: "mad-2-4-6",
    cpalColorIds: [4],
    colors: {
      light: "#FF7B00",
      dark: "#FF8E3B",
      sepia: "#E67B00",
    },
    enTitle: "Separated madd (2/4/6)",
    enShort: "Madd (2/4/6)",
    arTitle: "المد المنفصل والعارض (2 / 4 / 6)",
    arShort: "مد (2 / 4 / 6)",
    badgeEn: "2 / 4 / 6 counts",
    badgeAr: "2 / 4 / 6 حركات",
    descriptionEn:
      "Permissible elongation of 2, 4, or 6 counts (Madd 'Arid Lissukun and Madd Lin when stopping).",
    descriptionAr:
      "المد الجائز بمقدار 2 أو 4 أو 6 حركات كالمد العارض للسكون ومد اللين عند الوقف.",
    // 1:5 word 3: نَسۡتَعِينُ (pure colorId 4 on yaa madd before final letter)
    sampleWordRef: { surahId: 1, verseNumber: 5, page: 1, wordIndex: 3 },
  },
  {
    id: "mad-4-5",
    cpalColorIds: [9],
    colors: {
      light: "#F40000",
      dark: "#FF5E8E",
      sepia: "#FF0000",
    },
    enTitle: "Connected madd (4/5)",
    enShort: "Madd (4/5)",
    arTitle: "المد المتصل والهمز (4 أو 5 حركات)",
    arShort: "مد متصل (4–5)",
    badgeEn: "4–5 counts",
    badgeAr: "4 أو 5 حركات",
    descriptionEn:
      "Elongation of 4 or 5 counts due to Hamzah in Hafs 'an 'Asim (Madd Wajib Muttasil, Ja'iz Munfasil via Shatibiyyah, and Major Silah).",
    descriptionAr:
      "المد بسبب الهمز بمقدار 4 أو 5 حركات في رواية حفص من طريق الشاطبية (المتصل والمنفصل والصلة الكبرى).",
    // 2:6 word 3: سَوَآءٌ (pure colorId 9 on connected madd before hamzah)
    sampleWordRef: { surahId: 2, verseNumber: 6, page: 3, wordIndex: 3 },
  },
  {
    id: "mad-6",
    cpalColorIds: [3],
    colors: {
      light: "#B50000",
      dark: "#E30000",
      sepia: "#B7001C",
    },
    enTitle: "Necessary madd (6)",
    enShort: "Necessary madd (6)",
    arTitle: "المد اللازم (6 حركات)",
    arShort: "مد لازم (6)",
    badgeEn: "6 counts",
    badgeAr: "6 حركات",
    descriptionEn:
      "Necessary six-count elongation before a permanent sukoon or shaddah in words and opening Muqatta'at letters.",
    descriptionAr:
      "المد اللازم الكلمي والحرفي (المثقل والمخفف) ويُمد 6 حركات لزوماً.",
    // 2:1 word 0: الٓمٓ (pure colorId 3 on opening necessary madd letters)
    sampleWordRef: { surahId: 2, verseNumber: 1, page: 2, wordIndex: 0 },
  },
  {
    id: "ekhfa",
    cpalColorIds: [6],
    colors: {
      light: "#09B000",
      dark: "#26B55D",
      sepia: "#09B000",
    },
    enTitle: "Ghunna/ikhfa'",
    enShort: "Ghunna/ikhfa'",
    arTitle: "غنة / إخفاء",
    arShort: "غنة / إخفاء",
    badgeEn: "2 counts",
    badgeAr: "حركتان",
    descriptionEn:
      "Two-count nasalization: Noon/Meem Mushaddadah, Ikhfa', Ikhfa' Shafawi, Idgham with Ghunnah, and Iqlab.",
    descriptionAr:
      "مواضع الغنة بمقدار حركتين: النون والميم المشددتان، والإخفاء الحقيقي والشفوي، والإدغام بغنة، والإقلاب.",
    // 2:4 word 3: أُنزِلَ (pure colorId 6 on ikhfa noon/zay)
    sampleWordRef: { surahId: 2, verseNumber: 4, page: 2, wordIndex: 3 },
  },
  {
    id: "qalqala",
    cpalColorIds: [8],
    colors: {
      light: "#2FADFF",
      dark: "#00DEFF",
      sepia: "#00B4E0",
    },
    enTitle: "Qalqala (echo)",
    enShort: "Qalqala (echo)",
    arTitle: "قلقلة",
    arShort: "قلقلة (قطب جد)",
    badgeEn: "Echoing letter",
    badgeAr: "قطب جد",
    descriptionEn:
      "Controlled echoing bounce on the five Qalqalah letters (ق ط ب ج د) when vocalized with sukoon or stopped upon.",
    descriptionAr:
      "اهتزاز ونبرة في حروف (ق ط ب ج د) إذا جاءت ساكنة أو عند الوقف عليها.",
    // 112:1 word 3: أَحَدٌ (pure colorId 8 on final dal when stopping)
    sampleWordRef: { surahId: 112, verseNumber: 1, page: 604, wordIndex: 3 },
  },
  {
    id: "tafkhim",
    cpalColorIds: [7],
    colors: {
      light: "#3F48E6",
      dark: "#3C84D5",
      sepia: "#134FE1",
    },
    enTitle: "Tafkhim (heavy)",
    enShort: "Tafkhim (heavy)",
    arTitle: "تفخيم الصوت",
    arShort: "تفخيم",
    badgeEn: "Heavy articulation",
    badgeAr: "استعلاء وتفخيم",
    descriptionEn:
      "Full, heavy resonance on the seven elevated Isti'la letters (خص ضغط قظ), heavy Ra', and heavy Lam in Allah's name.",
    descriptionAr:
      "تسمين الصوت في حروف الاستعلاء السبعة (خُصَّ ضَغْطٍ قِظْ)، والراء المفخمة، ولام لفظ الجلالة المفخمة.",
    // 1:7 word 4: غَيۡرِ (pure colorId 7 on heavy ghayn)
    sampleWordRef: { surahId: 1, verseNumber: 7, page: 1, wordIndex: 4 },
  },
];

export const QURAN_COM_SAMPLE_FONT_PAGES: readonly number[] = Array.from(
  new Set(QURAN_COM_TAJWEED_RULES.map((r) => r.sampleWordRef.page))
);

export function getQuranComRuleColor(
  rule: QuranComTajweedRuleSpec,
  theme: AppThemeId
): string {
  if (theme === "sepia") return rule.colors.sepia;
  if (theme === "light") return rule.colors.light;
  return rule.colors.dark;
}

/**
 * All 19 official `text_uthmani_tajweed` HTML markup classes documented by
 * Quran Foundation (`https://api-docs.quran.foundation/docs/tutorials/fonts/font-rendering/`),
 * mapped both to Quran Foundation's suggested CSS color and to the matching 8-rule QCF V4 rule ID.
 */
export type QuranComUthmaniTajweedClass =
  | "ham_wasl"
  | "slnt"
  | "laam_shamsiyah"
  | "madda_normal"
  | "madda_permissible"
  | "madda_necessary"
  | "madda_obligatory"
  | "madda_obligatory_mottasel"
  | "madda_obligatory_monfasel"
  | "qalaqah"
  | "ikhafa_shafawi"
  | "ikhafa"
  | "iqlab"
  | "idgham_shafawi"
  | "idgham_ghunnah"
  | "idgham_wo_ghunnah"
  | "idgham_mutajanisayn"
  | "idgham_mutaqaribayn"
  | "ghunnah";

export const QURAN_COM_UTHMANI_TAJWEED_CLASS_MAP: Readonly<
  Record<
    QuranComUthmaniTajweedClass,
    {
      ruleId: QuranComTajweedRuleId;
      suggestedCssColor: string;
    }
  >
> = {
  ham_wasl: { ruleId: "edgham", suggestedCssColor: "#AAAAAA" },
  slnt: { ruleId: "edgham", suggestedCssColor: "#AAAAAA" },
  laam_shamsiyah: { ruleId: "edgham", suggestedCssColor: "#AAAAAA" },
  madda_normal: { ruleId: "mad-2", suggestedCssColor: "#537FFF" },
  madda_permissible: { ruleId: "mad-2-4-6", suggestedCssColor: "#4050FF" },
  madda_necessary: { ruleId: "mad-6", suggestedCssColor: "#000EBC" },
  madda_obligatory: { ruleId: "mad-4-5", suggestedCssColor: "#2144C1" },
  madda_obligatory_mottasel: { ruleId: "mad-4-5", suggestedCssColor: "#2144C1" },
  madda_obligatory_monfasel: { ruleId: "mad-4-5", suggestedCssColor: "#2144C1" },
  qalaqah: { ruleId: "qalqala", suggestedCssColor: "#DD0008" },
  ikhafa_shafawi: { ruleId: "ekhfa", suggestedCssColor: "#D500B7" },
  ikhafa: { ruleId: "ekhfa", suggestedCssColor: "#9400A8" },
  iqlab: { ruleId: "ekhfa", suggestedCssColor: "#26BFFD" },
  idgham_shafawi: { ruleId: "ekhfa", suggestedCssColor: "#58B800" },
  idgham_ghunnah: { ruleId: "ekhfa", suggestedCssColor: "#169200" },
  idgham_wo_ghunnah: { ruleId: "edgham", suggestedCssColor: "#169200" },
  idgham_mutajanisayn: { ruleId: "edgham", suggestedCssColor: "#A1A1A1" },
  idgham_mutaqaribayn: { ruleId: "edgham", suggestedCssColor: "#A1A1A1" },
  ghunnah: { ruleId: "ekhfa", suggestedCssColor: "#FF7E1E" },
};

const RULES_BY_ID: Readonly<Record<QuranComTajweedRuleId, QuranComTajweedRuleSpec>> =
  Object.fromEntries(
    QURAN_COM_TAJWEED_RULES.map((r) => [r.id, r])
  ) as Record<QuranComTajweedRuleId, QuranComTajweedRuleSpec>;

export interface ParsedTajweedTextSegment {
  text: string;
  ruleClass: QuranComUthmaniTajweedClass | null;
  ruleId: QuranComTajweedRuleId | null;
  isEndMarker: boolean;
}

/**
 * Stack-based nested parser for official Quran Foundation `text_uthmani_tajweed` HTML
 * (`<tajweed class=...>`, `<rule class=...>`, `<span class=end>`).
 *
 * Follows Quran Foundation's documented rules:
 * - Supports nested tags (e.g. `<rule class=madda_normal><rule class=custom-alef-maksora>ٰ</rule></rule>`)
 *   without breaking on inner tags.
 * - Leaves `custom-alef-maksora` transparent so the enclosing outer Tajweed rule color applies.
 * - Strips or marks `<span class=end>` verse-number tokens cleanly without treating them as Tajweed rules.
 */
export function parseQuranComTajweedMarkup(
  html: string,
  options?: { omitEndMarker?: boolean }
): ParsedTajweedTextSegment[] {
  if (!html) return [];
  const omitEnd = options?.omitEndMarker ?? false;
  const segments: ParsedTajweedTextSegment[] = [];

  interface Frame {
    tag: string;
    ruleClass: QuranComUthmaniTajweedClass | null;
    isEnd: boolean;
  }

  const stack: Frame[] = [];
  const tagRegex = /<\/?([a-zA-Z0-9_-]+)(?:\s+[^>]*)?>/g;
  let lastIdx = 0;

  const currentContext = (): {
    ruleClass: QuranComUthmaniTajweedClass | null;
    isEnd: boolean;
  } => {
    let isEnd = false;
    let ruleClass: QuranComUthmaniTajweedClass | null = null;
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].isEnd) isEnd = true;
      if (!ruleClass && stack[i].ruleClass) {
        ruleClass = stack[i].ruleClass;
      }
    }
    return { ruleClass, isEnd };
  };

  const pushText = (rawText: string) => {
    if (!rawText) return;
    const { ruleClass, isEnd } = currentContext();
    if (isEnd && omitEnd) return;
    const mapped = ruleClass
      ? QURAN_COM_UTHMANI_TAJWEED_CLASS_MAP[ruleClass]
      : null;
    const ruleId = mapped ? mapped.ruleId : null;
    const prev = segments[segments.length - 1];
    if (
      prev &&
      prev.ruleClass === ruleClass &&
      prev.ruleId === ruleId &&
      prev.isEndMarker === isEnd
    ) {
      prev.text += rawText;
    } else {
      segments.push({
        text: rawText,
        ruleClass,
        ruleId,
        isEndMarker: isEnd,
      });
    }
  };

  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(html)) !== null) {
    if (match.index > lastIdx) {
      pushText(html.slice(lastIdx, match.index));
    }
    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const isClosing = fullTag.startsWith("</");

    if (isClosing) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tagName) {
          stack.splice(i, 1);
          break;
        }
      }
    } else if (!fullTag.endsWith("/>")) {
      const classMatch = /class\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(
        fullTag
      );
      const rawClass = (
        classMatch?.[1] ||
        classMatch?.[2] ||
        classMatch?.[3] ||
        ""
      )
        .trim()
        .split(/\s+/)[0];

      const isEnd = rawClass === "end";
      // Leave `custom-alef-maksora` unstyled (ruleClass = null) so outer rule inherits!
      const ruleClass =
        rawClass &&
        rawClass !== "custom-alef-maksora" &&
        rawClass in QURAN_COM_UTHMANI_TAJWEED_CLASS_MAP
          ? (rawClass as QuranComUthmaniTajweedClass)
          : null;

      stack.push({ tag: tagName, ruleClass, isEnd });
    }

    lastIdx = tagRegex.lastIndex;
  }

  if (lastIdx < html.length) {
    pushText(html.slice(lastIdx));
  }

  return segments;
}

export function resolveSegmentColor(
  segment: ParsedTajweedTextSegment,
  theme: AppThemeId,
  normalTextColor: string
): string {
  if (!segment.ruleId) return normalTextColor;
  const spec = RULES_BY_ID[segment.ruleId];
  return spec ? getQuranComRuleColor(spec, theme) : normalTextColor;
}
