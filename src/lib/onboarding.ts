import { toWesternNumerals } from "../data/strings";
import type { PrayerId } from "../types";
import { addCairoDays, wrapMushafPage } from "./prayers";
import { resolveSafeTimeZone } from "./worldLocations";

export type WordAudioOfflineScope = "upcoming20" | "juz_amma" | "all";

const PRAYER_IDS: readonly PrayerId[] = [
  "fajr",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
];

export const TAFSIR_EDITION_SIZE_LABELS: Readonly<Record<string, string>> = {
  "ar-mukhtasar": "1.9 MB",
  "ar-muyassar": "2.7 MB",
  "ar-saadi": "5.4 MB",
  "en-mukhtasar": "1.7 MB",
  "en-saheeh": "0.9 MB",
  "ar-ibn-kathir": "~14 MB",
  "ar-baghawi": "~11 MB",
  "ar-tabari": "~18 MB",
  "en-ibn-kathir": "~12 MB",
};

export interface KhatmPaceReflection {
  dailyPages: number;
  activePrayerCount: number;
  isUniformAcrossFive: boolean;
  uniformPagesPerPrayer: number | null;
  daysForFullKhatm: number;
  khatmasPerYearLabel: string;
  minutesPerPrayer: number;
  timeframeHeadline: string;
  reflectionSentence: string;
  finishDateLabel: string;
}

export function distributeDailyPagesToPrayers(
  dailyPages: number
): Record<PrayerId, number> {
  const clamped = Math.max(1, Math.min(125, Math.round(dailyPages)));
  const base = Math.floor(clamped / 5);
  const rem = clamped % 5;
  return {
    fajr: base + (0 < rem ? 1 : 0),
    dhuhr: base + (1 < rem ? 1 : 0),
    asr: base + (2 < rem ? 1 : 0),
    maghrib: base + (3 < rem ? 1 : 0),
    isha: base + (4 < rem ? 1 : 0),
  };
}

function formatKhatmTimeframeLabel(days: number, isArabic: boolean): string {
  if (days >= 28 && days <= 33) {
    return isArabic ? `شهر واحد (${days} يوماً)` : `1 month (${days} days)`;
  }
  if (days >= 14 && days <= 16) {
    return isArabic ? `أسبوعين (${days} يوماً)` : `2 weeks (${days} days)`;
  }
  if (days >= 57 && days <= 65) {
    return isArabic ? `شهرين (${days} يوماً)` : `2 months (${days} days)`;
  }
  if (days >= 86 && days <= 96) {
    return isArabic ? `3 أشهر (${days} يوماً)` : `3 months (${days} days)`;
  }
  if (days >= 115 && days <= 126) {
    return isArabic ? `4 أشهر (${days} يوماً)` : `4 months (${days} days)`;
  }
  if (days > 126 && days <= 365) {
    const months = (days / 30.2).toFixed(1).replace(/\.0$/, "");
    return isArabic
      ? `~${months} أشهر (${days} يوماً)`
      : `~${months} months (${days} days)`;
  }
  if (days > 365) {
    const years = (days / 365).toFixed(1).replace(/\.0$/, "");
    return isArabic
      ? `~${years} سنة (${days} يوماً)`
      : `~${years} years (${days} days)`;
  }
  return isArabic ? `${days} يوماً` : `${days} days`;
}

export function computeKhatmPaceReflection(
  prayerPages: Record<PrayerId, number>,
  now: Date,
  tz: string,
  isArabic: boolean
): KhatmPaceReflection {
  const rawSum = PRAYER_IDS.reduce(
    (acc, id) => acc + Math.max(0, Math.round(prayerPages[id] ?? 0)),
    0
  );
  const dailyPages = Math.max(1, rawSum);
  const activePrayerCount = Math.max(
    1,
    PRAYER_IDS.filter((id) => (prayerPages[id] ?? 0) > 0).length
  );
  const isUniformAcrossFive =
    rawSum > 0 && PRAYER_IDS.every((id) => prayerPages[id] === prayerPages.fajr);
  const uniformPagesPerPrayer = isUniformAcrossFive ? prayerPages.fajr : null;

  const daysForFullKhatm = Math.ceil(604 / dailyPages);
  const rawYearly = (dailyPages * 365) / 604;
  const khatmasPerYearLabel =
    rawYearly >= 2.5
      ? String(Math.round(rawYearly))
      : rawYearly.toFixed(1).replace(/\.0$/, "");

  const avgPagesPerSession = dailyPages / activePrayerCount;
  const minutesPerPrayer = Math.max(2, Math.round(avgPagesPerSession * 1.75));

  const safeTz = resolveSafeTimeZone(tz);
  const finishInstant = addCairoDays(now, daysForFullKhatm, safeTz);
  const finishDateLabel = toWesternNumerals(
    new Intl.DateTimeFormat(isArabic ? "ar-EG-u-nu-latn" : "en-US", {
      timeZone: safeTz,
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(finishInstant)
  );

  const timeframeHeadline = formatKhatmTimeframeLabel(
    daysForFullKhatm,
    isArabic
  );

  const reflectionSentence = isArabic
    ? uniformPagesPerPrayer !== null
      ? `بقراءة ${uniformPagesPerPrayer} ${
          uniformPagesPerPrayer === 1
            ? "صفحة واحدة"
            : uniformPagesPerPrayer === 2
              ? "صفحتين"
              : "صفحات"
        } بعد كل صلاة (${dailyPages} صفحة يومياً)، تختم المصحف كاملاً كل ${timeframeHeadline} (~${minutesPerPrayer} دقائق هادئة بعد الصلاة، أي نحو ${khatmasPerYearLabel} ختمات في السنة).`
      : `بمجموع ${dailyPages} ${
          dailyPages === 1 ? "صفحة" : "صفحات"
        } يومياً موزعة على ${activePrayerCount} صلوات، تختم المصحف كاملاً كل ${timeframeHeadline} (~${minutesPerPrayer} دقائق في الجلسة، أي نحو ${khatmasPerYearLabel} ختمات في السنة).`
    : uniformPagesPerPrayer !== null
      ? `Reading ${uniformPagesPerPrayer} ${
          uniformPagesPerPrayer === 1 ? "page" : "pages"
        } after each prayer (${dailyPages} pages/day) completes a full 604-page Khatm every ${timeframeHeadline} — just ~${minutesPerPrayer} calm minutes after prayer (~${khatmasPerYearLabel} Khatmas/year).`
      : `Reading ${dailyPages} ${
          dailyPages === 1 ? "page" : "pages"
        }/day across ${activePrayerCount} prayers completes a full 604-page Khatm every ${timeframeHeadline} — ~${minutesPerPrayer} calm minutes per prayer (~${khatmasPerYearLabel} Khatmas/year).`;

  return {
    dailyPages,
    activePrayerCount,
    isUniformAcrossFive,
    uniformPagesPerPrayer,
    daysForFullKhatm,
    khatmasPerYearLabel,
    minutesPerPrayer,
    timeframeHeadline,
    reflectionSentence,
    finishDateLabel,
  };
}

export function resolveWordAudioPagesForScope(
  scope: WordAudioOfflineScope,
  cursorPage: number
): number[] {
  if (scope === "juz_amma") {
    const out: number[] = [];
    for (let p = 582; p <= 604; p++) out.push(p);
    return out;
  }
  if (scope === "all") {
    const out: number[] = [];
    for (let p = 1; p <= 604; p++) out.push(p);
    return out;
  }
  // Default "upcoming20": 20 upcoming Khatm pages (1 full Juz) starting from cursorPage
  const start = wrapMushafPage(cursorPage);
  const out: number[] = [];
  for (let i = 0; i < 20; i++) {
    out.push(wrapMushafPage(start + i));
  }
  return out;
}
