import type { PrayerSkyPhase } from "../components/SacredIllustrationsAndVfx";

export interface HeaderMessageContext {
  isArabic: boolean;
  skyPhase: PrayerSkyPhase;
  localHour: number; // 0..23 in user's active timezone
  isFriday: boolean;
  cursorPage: number; // 1..604
  daysRemainingForKhatma: number;
  pagesReadToday: number;
  effectiveDailyGoal: number;
  streakDays: number;
  priorActiveDaysCount: number; // Count of prior days (before today) with > 0 pages recorded
  priorDaysBeatenCount: number; // How many of those prior active days have strictly fewer pages than pagesReadToday
  priorAveragePages: number; // Mean pages across prior active days
}

export interface HeaderMessageEntry {
  id: string;
  ar: string;
  en: string;
  weight: number;
  /** True when the phrase should NEVER be shown unless its specific condition is met */
  conditional: boolean;
  /** True for occasional spiritual gems surfaced probabilistically rather than every cycle */
  randomOnly?: boolean;
  isEligible: (ctx: HeaderMessageContext) => boolean;
}

/**
 * Strict eligibility check for "You did better today than most days":
 * - Must have read at least 1 page today
 * - Must have at least 3 prior active days in recorded history (never triggers on Day 1 or Day 2!)
 * - Today's pages must strictly beat MORE than half of prior active days AND exceed the prior average
 */
export function isDoingBetterTodayThanMostDays(
  ctx: Pick<
    HeaderMessageContext,
    | "pagesReadToday"
    | "priorActiveDaysCount"
    | "priorDaysBeatenCount"
    | "priorAveragePages"
  >
): boolean {
  if (ctx.pagesReadToday <= 0) return false;
  if (ctx.priorActiveDaysCount < 3) return false;
  return (
    ctx.priorDaysBeatenCount > ctx.priorActiveDaysCount / 2 &&
    ctx.pagesReadToday > ctx.priorAveragePages
  );
}

/**
 * Strict eligibility check for "close to finish your Khatm" / "Khatm is around the corner":
 * - Must be at or past page 484 (last 20% / final 6 Juz of the 604-page Mushaf), OR
 * - Already past page 120 AND within 5 days of finishing at current daily rate
 */
export function isCloseToFinishingKhatm(
  ctx: Pick<HeaderMessageContext, "cursorPage" | "daysRemainingForKhatma">
): boolean {
  if (ctx.cursorPage >= 484) return true;
  return ctx.cursorPage >= 120 && ctx.daysRemainingForKhatma <= 5;
}

export const HEADER_MESSAGE_CATALOG: ReadonlyArray<HeaderMessageEntry> = [
  // 1. Evergreen core dhikr & sincere reading reminders (always eligible)
  {
    id: "subhan_allah",
    ar: "سبحان الله وبحمده • سبحان الله العظيم",
    en: "SubhanAllah",
    weight: 1.0,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "masha_allah",
    ar: "ما شاء الله لا قوة إلا بالله",
    en: "Masha'Allah",
    weight: 0.95,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "allahumma_barik",
    ar: "اللهم بارك",
    en: "Allahumma barik",
    weight: 0.95,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "read_and_ascend",
    ar: "اقرأ وارتقِ",
    en: "Read and ascend",
    weight: 1.05,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "sincere_intention",
    ar: "استحضر النية واقرأ بإخلاص",
    en: "Remember to read with intention and sincerity",
    weight: 1.05,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "salawat_prophet",
    ar: "اللهم صلِّ وسلِّم على نبينا محمد ﷺ",
    en: "May Allah's peace and blessings be upon the Messenger of Allah",
    weight: 1.05,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "never_miss_prayer",
    ar: "حافظ على صلاتك في وقتها",
    en: "Never miss a prayer",
    weight: 1.0,
    conditional: false,
    isEligible: () => true,
  },
  {
    id: "hasten_dhikr_mercy",
    ar: "سارعوا إلى ذكر الله ورحمته ومغفرته",
    en: "Hasten for Allah's dhikr, mercy, and forgiveness",
    weight: 1.0,
    conditional: false,
    isEligible: () => true,
  },

  // 2. Occasional random-only gems (low probability weight so they feel special & non-repetitive)
  {
    id: "alhamdulillah_quran",
    ar: "الحمد لله على نعمة القرآن",
    en: "Alhamdulillah for the blessing of the Quran",
    weight: 0.38,
    conditional: false,
    randomOnly: true,
    isEligible: () => true,
  },
  {
    id: "hawqala",
    ar: "لا حول ولا قوة إلا بالله",
    en: "La hawla wa la quwwata illa billah",
    weight: 0.36,
    conditional: false,
    randomOnly: true,
    isEligible: () => true,
  },
  {
    id: "istighfar_gem",
    ar: "أستغفر الله وأتوب إليه",
    en: "Astaghfirullah wa atubu ilayh",
    weight: 0.36,
    conditional: false,
    randomOnly: true,
    isEligible: () => true,
  },
  {
    id: "spring_of_hearts",
    ar: "اللهم اجعل القرآن ربيع قلوبنا ونور صدورنا",
    en: "O Allah, make the Quran the spring of our hearts",
    weight: 0.42,
    conditional: false,
    randomOnly: true,
    isEligible: () => true,
  },

  // 3. Strictly Condition-Gated Phrases (NEVER included if their condition is false!)
  {
    id: "did_better_today",
    ar: "قراءتك اليوم أفضل من معظم أيامك، اللهم بارك",
    en: "You did better today than most days",
    weight: 1.55,
    conditional: true,
    randomOnly: true,
    isEligible: (ctx) => isDoingBetterTodayThanMostDays(ctx),
  },
  {
    id: "close_to_khatm",
    ar: "أنت قريب من إتمام ختمتك، أبشر",
    en: "You are close to finishing your Khatm",
    weight: 1.5,
    conditional: true,
    isEligible: (ctx) => isCloseToFinishingKhatm(ctx),
  },
  {
    id: "khatm_around_corner",
    ar: "أحسنت، الختمة على الأبواب",
    en: "You are doing great — Khatm is around the corner",
    weight: 1.35,
    conditional: true,
    randomOnly: true,
    isEligible: (ctx) => isCloseToFinishingKhatm(ctx),
  },
  {
    id: "morning_adhkar",
    ar: "لا تنسَ أذكار الصباح",
    en: "Remember your morning adhkar",
    weight: 1.65,
    conditional: true,
    isEligible: (ctx) =>
      ctx.skyPhase === "fajr" || (ctx.localHour >= 5 && ctx.localHour < 11),
  },
  {
    id: "evening_adhkar",
    ar: "لا تنسَ أذكار المساء",
    en: "Remember your evening adhkar",
    weight: 1.6,
    conditional: true,
    isEligible: (ctx) =>
      ctx.skyPhase === "asr" || ctx.skyPhase === "maghrib",
  },
  {
    id: "night_dhikr",
    ar: "لا تنسَ أذكار الليل",
    en: "Remember your night dhikr",
    weight: 1.6,
    conditional: true,
    isEligible: (ctx) =>
      ctx.skyPhase === "isha" || ctx.skyPhase === "sahar",
  },
  {
    id: "sahar_blessed_window",
    ar: "وقت السَّحَر المبارك • ساعة الدعاء والاستغفار",
    en: "Blessed pre-dawn hours — remember du'a and istighfar",
    weight: 1.7,
    conditional: true,
    isEligible: (ctx) => ctx.skyPhase === "sahar",
  },
  {
    id: "friday_kahf_salawat",
    ar: "جمعة مباركة • لا تنسَ سورة الكهف والصلاة على النبي ﷺ",
    en: "Jumu'ah Mubarakah — remember Surah Al-Kahf & Salawat",
    weight: 1.75,
    conditional: true,
    isEligible: (ctx) => ctx.isFriday,
  },
  {
    id: "today_target_complete",
    ar: "ما شاء الله • أتممت هدفك اليومي، تقبّل الله منك",
    en: "Masha'Allah — you completed today's target, may Allah accept it",
    weight: 1.5,
    conditional: true,
    isEligible: (ctx) =>
      ctx.effectiveDailyGoal > 0 &&
      ctx.pagesReadToday >= ctx.effectiveDailyGoal,
  },
  {
    id: "streak_consistency",
    ar: "أحبُّ الأعمال إلى الله أدومها وإن قلّ • بارك الله في مواظبتك",
    en: "Steadfast consistency — Allah loves deeds done regularly",
    weight: 1.25,
    conditional: true,
    randomOnly: true,
    isEligible: (ctx) => ctx.streakDays >= 3,
  },
];

export function buildEligibleHeaderMessages(
  ctx: HeaderMessageContext
): HeaderMessageEntry[] {
  return HEADER_MESSAGE_CATALOG.filter((entry) => entry.isEligible(ctx));
}

/**
 * Selects the next header phrase using weighted probability over ONLY eligible
 * messages, avoiding consecutive duplicates so rotation feels alive, contextual,
 * and never shows an unearned conditional claim.
 */
export function pickNextHeaderMessage(
  ctx: HeaderMessageContext,
  previousId?: string | null,
  rng: () => number = Math.random
): { id: string; text: string } {
  const eligible = buildEligibleHeaderMessages(ctx);
  if (eligible.length === 0) {
    const fallback = HEADER_MESSAGE_CATALOG[0];
    return {
      id: fallback.id,
      text: ctx.isArabic ? fallback.ar : fallback.en,
    };
  }

  const pool =
    eligible.length > 1 && previousId
      ? eligible.filter((m) => m.id !== previousId)
      : eligible;

  const totalWeight = pool.reduce((sum, m) => sum + Math.max(0.05, m.weight), 0);
  const rawRoll = Math.max(0, Math.min(0.999999, rng()));
  let cursor = rawRoll * totalWeight;

  for (const item of pool) {
    cursor -= Math.max(0.05, item.weight);
    if (cursor <= 0) {
      return {
        id: item.id,
        text: ctx.isArabic ? item.ar : item.en,
      };
    }
  }

  const last = pool[pool.length - 1];
  return {
    id: last.id,
    text: ctx.isArabic ? last.ar : last.en,
  };
}
