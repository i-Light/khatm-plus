import type { ErrorClass, MaddDetail } from "./tilawa-core/index";

export const ALL_V5_ERROR_CLASSES: readonly ErrorClass[] = [
  "wrong_word",
  "omitted_word",
  "added_word",
  "skipped_passage",
  "short_vowel",
  "long_vowel",
  "vowel_length",
  "consonant_h_ha",
  "consonant_ain_hamza",
  "consonant_sad_sin",
  "consonant_dad_dal",
  "consonant_ta_ta",
  "consonant_qaf_kaf",
  "consonant_dhal_zay",
  "consonant_tha_sin",
  "consonant_zha_dhal",
  "consonant_kha_ha",
  "consonant_shin_sin",
  "missing_shadda",
  "madd_natural",
  "tafkheem",
  "ghunna",
  "qalqalah",
] as const;

export type TilawaMistakeCategory =
  | "memorization"
  | "skip"
  | "tajweed"
  | "pronunciation";

export interface TilawaMistakeLike {
  errorClass: string;
  expected?: string;
  observed?: string;
  madd?: MaddDetail;
}

export interface TilawaMistakeDescription {
  category: TilawaMistakeCategory;
  categoryBadge: string;
  label: string;
  hint: string;
  accentHex: string;
  accentRgb: string;
}

const SKIP_CLASSES = new Set<string>(["omitted_word", "skipped_passage"]);
const MEMORIZATION_CLASSES = new Set<string>([
  "wrong_word",
  "omitted_word",
  "added_word",
  "skipped_passage",
]);
const TAJWEED_RULE_CLASSES = new Set<string>([
  "missing_shadda",
  "madd_natural",
  "tafkheem",
  "ghunna",
  "qalqalah",
]);

export function classifyTilawaMistake(
  errorClass: string
): TilawaMistakeCategory {
  if (SKIP_CLASSES.has(errorClass)) return "skip";
  if (MEMORIZATION_CLASSES.has(errorClass)) return "memorization";
  if (TAJWEED_RULE_CLASSES.has(errorClass)) return "tajweed";
  return "pronunciation";
}

export function isTajweedOrPronunciationMistake(errorClass: string): boolean {
  return Boolean(errorClass) && !MEMORIZATION_CLASSES.has(errorClass);
}

export function getMistakeCategoryPalette(category: TilawaMistakeCategory): {
  accentHex: string;
  accentRgb: string;
} {
  switch (category) {
    case "skip":
      return { accentHex: "#FACC15", accentRgb: "250, 204, 21" };
    case "tajweed":
      return { accentHex: "#A855F7", accentRgb: "168, 85, 247" };
    case "pronunciation":
      return { accentHex: "#F97316", accentRgb: "249, 115, 22" };
    case "memorization":
    default:
      return { accentHex: "#EF4444", accentRgb: "239, 68, 68" };
  }
}

/** Priority when multiple findings target the same Mushaf word cell. */
export function getMistakeHighlightPriority(errorClass: string): number {
  const cat = classifyTilawaMistake(errorClass);
  switch (cat) {
    case "memorization":
      return 4;
    case "tajweed":
      return 3;
    case "pronunciation":
      return 2;
    case "skip":
    default:
      return 1;
  }
}

const VOWEL_NAMES: Record<
  string,
  { arDef: string; arIndef: string; en: string }
> = {
  a: { arDef: "الفتحة", arIndef: "فتحة", en: "fatha (a)" },
  i: { arDef: "الكسرة", arIndef: "كسرة", en: "kasra (i)" },
  u: { arDef: "الضمة", arIndef: "ضمة", en: "damma (u)" },
  A: { arDef: "الألف المدية", arIndef: "ألف مدية", en: "long alif (aa)" },
  I: { arDef: "الياء المدية", arIndef: "ياء مدية", en: "long ya (ii)" },
  U: { arDef: "الواو المدية", arIndef: "واو مدية", en: "long waw (uu)" },
};

const ARABIC_CONSONANT_RE = /^[\u0621-\u064A]$/;

function findSingleSubstitution(
  expected?: string,
  observed?: string
): { expCh: string; obsCh: string } | null {
  if (!expected || !observed || expected.length !== observed.length) {
    return null;
  }
  let diffIdx = -1;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] !== observed[i]) {
      if (diffIdx !== -1) return null;
      diffIdx = i;
    }
  }
  if (diffIdx === -1) return null;
  return { expCh: expected[diffIdx]!, obsCh: observed[diffIdx]! };
}

function findSingleDeletion(
  expected?: string,
  observed?: string
): string | null {
  if (!expected || !observed || expected.length !== observed.length + 1) {
    return null;
  }
  let i = 0;
  while (i < observed.length && expected[i] === observed[i]) {
    i++;
  }
  const dropped = expected[i]!;
  if (expected.slice(0, i) + expected.slice(i + 1) === observed) {
    return dropped;
  }
  return null;
}

function formatMaddRuleName(rule: string, isAr: boolean): string {
  switch (rule) {
    case "muttasil":
    case "muttasil_waqf":
      return isAr ? "مد واجب متصل" : "Obligatory Connected Madd";
    case "lazim":
      return isAr ? "مد لازم" : "Necessary Madd (Lazim)";
    case "aarid":
      return isAr ? "مد عارض للسكون" : "Pausal Madd ('Arid)";
    default:
      return isAr ? "مقدار المد" : "Madd elongation";
  }
}

export function getTilawaMistakeShortLabel(
  errorClass: string,
  isAr: boolean,
  expected?: string
): string {
  switch (errorClass) {
    case "wrong_word":
      return isAr ? "كلمة مختلفة" : "Different word";
    case "omitted_word":
      return isAr ? "كلمة متجاوزة" : "Missed word";
    case "added_word":
      return isAr ? "كلمة زائدة" : "Extra word";
    case "skipped_passage":
      return isAr ? "تجاوز آيات" : "Skipped passage";
    case "short_vowel":
      return isAr ? "حركة (تشكيل)" : "Short vowel (Harakah)";
    case "long_vowel":
      return isAr ? "حرف مد" : "Long vowel";
    case "vowel_length":
      return isAr ? "زمن الحركة" : "Vowel length";
    case "consonant_h_ha":
      return isAr ? "مخرج (ح / هـ)" : "Makhraj (ح / ه)";
    case "consonant_ain_hamza":
      return isAr ? "مخرج (ع / ء)" : "Makhraj (ع / ء)";
    case "consonant_sad_sin":
      return isAr ? "مخرج (ص / س)" : "Makhraj (ص / س)";
    case "consonant_dad_dal":
      return isAr ? "مخرج (ض / د)" : "Makhraj (ض / د)";
    case "consonant_ta_ta":
      return isAr ? "مخرج (ط / ت)" : "Makhraj (ط / ت)";
    case "consonant_qaf_kaf":
      return isAr ? "مخرج (ق / ك)" : "Makhraj (ق / ك)";
    case "consonant_dhal_zay":
      return isAr ? "مخرج (ذ / ز / د)" : "Makhraj (ذ / ز / د)";
    case "consonant_tha_sin":
      return isAr ? "مخرج (ث / س / ت)" : "Makhraj (ث / س / ت)";
    case "consonant_zha_dhal":
      return isAr ? "مخرج (ظ / ذ / ض)" : "Makhraj (ظ / ذ / ض)";
    case "consonant_kha_ha":
      return isAr ? "مخرج (خ / ح / غ)" : "Makhraj (خ / ح / غ)";
    case "consonant_shin_sin":
      return isAr ? "مخرج (ش / س)" : "Makhraj (ش / س)";
    case "missing_shadda":
      return isAr ? "تخفيف الشدّة" : "Dropped Shadda";
    case "madd_natural":
      return isAr ? "نقص مقدار المد" : "Shortened Madd";
    case "tafkheem":
      if (expected === "light") {
        return isAr ? "ترقيق الحرف" : "Tarqeeq (Lightness)";
      }
      if (expected === "heavy") {
        return isAr ? "تفخيم الحرف" : "Tafkheem (Heaviness)";
      }
      return isAr ? "تفخيم / ترقيق" : "Tafkheem / Tarqeeq";
    case "ghunna":
      return isAr ? "نقص زمن الغنّة" : "Short Ghunna";
    case "qalqalah":
      return isAr ? "ضعف القلقلة" : "Weak Qalqalah";
    default:
      return isAr ? "ملاحظة تلاوة" : "Recitation note";
  }
}

export function describeTilawaMistake(
  m: TilawaMistakeLike,
  isAr: boolean
): TilawaMistakeDescription {
  const category = classifyTilawaMistake(m.errorClass);
  const { accentHex, accentRgb } = getMistakeCategoryPalette(category);
  const categoryBadge =
    category === "tajweed"
      ? isAr
        ? "تجويد"
        : "Tajweed"
      : category === "pronunciation"
        ? isAr
          ? "نطق ومخارج"
          : "Pronunciation"
        : category === "skip"
          ? isAr
            ? "تجاوز"
            : "Skipped"
          : isAr
            ? "حفظ"
            : "Memorization";

  const label = getTilawaMistakeShortLabel(m.errorClass, isAr, m.expected);
  const sub = findSingleSubstitution(m.expected, m.observed);
  const deletedCh = findSingleDeletion(m.expected, m.observed);

  let hint: string;

  switch (m.errorClass) {
    case "wrong_word":
      hint = isAr
        ? "بدت الكلمة المسموعة مختلفة عن رسم المصحف هنا."
        : "It sounded like a different word here.";
      break;
    case "omitted_word":
      hint = isAr
        ? "يبدو أن هذه الكلمة سقطت أثناء القراءة."
        : "This word appears to have been skipped.";
      break;
    case "added_word":
      hint = isAr
        ? "يبدو أن كلمة زائدة أُضيفت في هذا الموضع."
        : "An extra word seems to have been added here.";
      break;
    case "skipped_passage":
      hint = isAr
        ? "تم تجاوز هذا المقطع أثناء التلاوة."
        : "Part of the passage was skipped from here.";
      break;
    case "short_vowel": {
      if (deletedCh && VOWEL_NAMES[deletedCh]) {
        const v = VOWEL_NAMES[deletedCh]!;
        hint = isAr
          ? `يبدو أن ${v.arDef} في وسط الكلمة سقطت أو خُطف زمنها.`
          : `A short vowel (${v.en}) inside this word sounded dropped.`;
      } else if (sub && VOWEL_NAMES[sub.expCh] && VOWEL_NAMES[sub.obsCh]) {
        const expV = VOWEL_NAMES[sub.expCh]!;
        const obsV = VOWEL_NAMES[sub.obsCh]!;
        hint = isAr
          ? `بدت الحركة كأنها ${obsV.arIndef} بدلاً من ${expV.arDef}.`
          : `Sounded like ${obsV.en} instead of ${expV.en}.`;
      } else {
        hint = isAr
          ? "بدت إحدى الحركات (فتحة / كسرة / ضمة) مختلفة في هذه الكلمة."
          : "A short vowel (harakah) sounded different on this word.";
      }
      break;
    }
    case "long_vowel": {
      if (sub && VOWEL_NAMES[sub.expCh] && VOWEL_NAMES[sub.obsCh]) {
        const expV = VOWEL_NAMES[sub.expCh]!;
        const obsV = VOWEL_NAMES[sub.obsCh]!;
        hint = isAr
          ? `بدا حرف المد كأنه ${obsV.arIndef} بدلاً من ${expV.arDef}.`
          : `Long vowel sounded like ${obsV.en} instead of ${expV.en}.`;
      } else {
        hint = isAr
          ? "بدا حرف المد مختلفاً في هذه الكلمة."
          : "A long vowel sounded different on this word.";
      }
      break;
    }
    case "vowel_length": {
      if (sub && VOWEL_NAMES[sub.expCh] && VOWEL_NAMES[sub.obsCh]) {
        const expV = VOWEL_NAMES[sub.expCh]!;
        const obsV = VOWEL_NAMES[sub.obsCh]!;
        hint = isAr
          ? `اختل زمن الحركة؛ بدت ${obsV.arIndef} بدلاً من ${expV.arDef}.`
          : `Vowel duration shifted (${obsV.en} instead of ${expV.en}).`;
      } else {
        hint = isAr
          ? "بدا طول الحركة أو المد مختلفاً عن المطلوب هنا."
          : "A short or long vowel duration sounded off here.";
      }
      break;
    }
    case "consonant_h_ha":
    case "consonant_ain_hamza":
    case "consonant_sad_sin":
    case "consonant_dad_dal":
    case "consonant_ta_ta":
    case "consonant_qaf_kaf":
    case "consonant_dhal_zay":
    case "consonant_tha_sin":
    case "consonant_zha_dhal":
    case "consonant_kha_ha":
    case "consonant_shin_sin": {
      if (
        sub &&
        ARABIC_CONSONANT_RE.test(sub.expCh) &&
        ARABIC_CONSONANT_RE.test(sub.obsCh)
      ) {
        hint = isAr
          ? `بدا مخرج الحرف قريباً من (${sub.obsCh}) بدلاً من (${sub.expCh}).`
          : `Letter articulation sounded closer to (${sub.obsCh}) instead of (${sub.expCh}).`;
      } else {
        const pair = label.replace(/^.*?\(/, "(");
        hint = isAr
          ? `تحقّق من تمييز مخرج الحرف بدقة ${pair}.`
          : `Check clear letter articulation ${pair}.`;
      }
      break;
    }
    case "missing_shadda":
      hint = isAr
        ? "بدت الشدّة مخففة؛ أعطِ الحرف المشدّد حقّه من التمكين والزمن."
        : "Doubled consonant (shadda) sounded light — hold the gemination clearly.";
      break;
    case "madd_natural": {
      if (m.madd) {
        const heldNum = Math.max(
          0.5,
          Math.round(m.madd.held * 10) / 10
        ).toString();
        const minH = m.madd.expected.min;
        const maxH = m.madd.expected.max;
        const rangeStr = minH === maxH ? `${minH}` : `${minH}-${maxH}`;
        const ruleLabel = formatMaddRuleName(m.madd.rule, isAr);
        hint = isAr
          ? `${ruleLabel}: مددتَ نحو ${heldNum} حركة، والمطلوب ${rangeStr} حركات.`
          : `${ruleLabel}: held ~${heldNum} counts (expected ${rangeStr} counts).`;
      } else {
        hint = isAr
          ? "بدا المد الواجب أقصر من المقدار المطلوب في رواية حفص."
          : "Obligatory madd stretch sounded shorter than required.";
      }
      break;
    }
    case "tafkheem":
      if (m.expected === "heavy") {
        hint = isAr
          ? "هذا الموضع يقتضي التفخيم (في الراء أو اللام)، وقد بدا مرقّقاً."
          : "This ر / ل requires heaviness (tafkheem), but sounded light.";
      } else if (m.expected === "light") {
        hint = isAr
          ? "هذا الموضع يقتضي الترقيق (في الراء أو اللام)، وقد بدا مفخّماً."
          : "This ر / ل requires lightness (tarqeeq), but sounded heavy.";
      } else {
        hint = isAr
          ? "راجع حكم تفخيم أو ترقيق الراء أو اللام في هذه الكلمة."
          : "Check the heaviness or lightness (tafkheem/tarqeeq) of ر / ل here.";
      }
      break;
    case "ghunna":
      hint = isAr
        ? "أطل زمن الغنّة بمقدار حركتين في هذا الموضع."
        : "Hold the nasalization (ghunna) for its full 2-count duration here.";
      break;
    case "qalqalah":
      hint = isAr
        ? "أظهر نبرة القلقلة في حرف السكون بوضوح دون ميل لحركة."
        : "Give the qalqalah consonant a clearer bouncing release.";
      break;
    default:
      hint = isAr
        ? "تستحق هذه الكلمة مراجعة النطق والتجويد."
        : "This word is worth a second look.";
      break;
  }

  return {
    category,
    categoryBadge,
    label,
    hint,
    accentHex,
    accentRgb,
  };
}
