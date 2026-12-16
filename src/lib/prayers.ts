import {
  CalculationMethod,
  Coordinates,
  Madhab,
  PrayerTimes,
} from 'adhan';
import type {
  AppState,
  ComputedDaySchedule,
  ComputedPrayerSlot,
  PrayerId,
} from '../types';

export const CAIRO_TZ = 'Africa/Cairo';

export const PRAYER_META: ReadonlyArray<{
  id: PrayerId;
  nameEn: string;
  nameAr: string;
}> = [
  { id: 'fajr', nameEn: 'Fajr', nameAr: 'الفجر' },
  { id: 'dhuhr', nameEn: 'Dhuhr', nameAr: 'الظهر' },
  { id: 'asr', nameEn: 'Asr', nameAr: 'العصر' },
  { id: 'maghrib', nameEn: 'Maghrib', nameAr: 'المغرب' },
  { id: 'isha', nameEn: 'Isha', nameAr: 'العشاء' },
];

export function wrapMushafPage(page: number): number {
  return ((((page - 1) % 604) + 604) % 604) + 1;
}

export function getPageRangeOfLength(startPage: number, length: number): number[] {
  const count = Math.max(0, Math.round(length));
  if (count <= 0) return [];
  const base = wrapMushafPage(startPage);
  return Array.from({ length: count }, (_, idx) => wrapMushafPage(base + idx));
}

export function getFourPageRange(startPage: number): number[] {
  return getPageRangeOfLength(startPage, 4);
}

export function formatPageRange(pages: number[]): string {
  if (!pages.length) return '0p (Covered)';
  const first = pages[0];
  const last = pages[pages.length - 1];
  if (pages.length === 1 || first === last) return `p. ${first}`;
  return `p. ${first}–${last}`;
}

export function computePagesReadOnDay(state: AppState, dateKey: string): number {
  const doneSlots = state.completedSlots[dateKey] ?? [];
  const slotMap = state.slotPagesRead?.[dateKey] ?? {};
  let total = 0;
  for (const pid of doneSlots) {
    const recorded = slotMap[pid];
    total += Array.isArray(recorded) && recorded.length > 0 ? recorded.length : 4;
  }
  if (state.completedExtra[dateKey]) {
    const recordedExtra = slotMap.extra;
    total +=
      Array.isArray(recordedExtra) && recordedExtra.length > 0
        ? recordedExtra.length
        : 4;
  }
  const bonus = state.bonusPagesByDay?.[dateKey];
  if (typeof bonus === 'number' && Number.isFinite(bonus) && bonus > 0) {
    total += Math.round(bonus);
  }
  return total;
}

export function getCairoDateParts(instant: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instant);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(
    2,
    '0'
  )}-${String(day).padStart(2, '0')}`;

  return { year, month, day, hour, minute, dateKey };
}

/**
 * Adds `daysOffset` calendar days to a Cairo date anchor cleanly at midday UTC
 * so DST transitions never skip or duplicate a calendar date.
 */
export function addCairoDays(baseInstant: Date, daysOffset: number): Date {
  const { year, month, day } = getCairoDateParts(baseInstant);
  const utcNoon = Date.UTC(year, month - 1, day + daysOffset, 12, 0, 0);
  return new Date(utcNoon);
}

export function formatCairoTime(date: Date, use24h = false): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: !use24h,
  }).format(date);
}

export function formatHijriCairo(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
      timeZone: CAIRO_TZ,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function computeEgyptianPrayerTimesForCairoDay(
  targetDayInstant: Date,
  lat: number,
  lng: number
): {
  dateKey: string;
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
} {
  const { year, month, day, dateKey } = getCairoDateParts(targetDayInstant);
  // adhan-js reads local getFullYear()/getMonth()/getDate() on the passed Date
  const localCalendarAnchor = new Date(year, month - 1, day, 12, 0, 0);
  const coords = new Coordinates(lat, lng);
  const params = CalculationMethod.Egyptian();
  params.madhab = Madhab.Shafi; // Standard Egyptian General Authority of Survey (Shafi'i shadow ratio + 19.5°/17.5°)

  const pt = new PrayerTimes(coords, localCalendarAnchor, params);
  return {
    dateKey,
    fajr: pt.fajr,
    sunrise: pt.sunrise,
    dhuhr: pt.dhuhr,
    asr: pt.asr,
    maghrib: pt.maghrib,
    isha: pt.isha,
  };
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

/**
 * Builds the full schedule for a single Cairo calendar day, assigning page ranges
 * sequentially across uncompleted slots starting from `startingCursorPage`.
 * On today's schedule, any extra pages read (via unlocked extra pages, Pre-Fajr extra,
 * or bonus pages) automatically reduce the next upcoming uncompleted Salahs so total
 * daily pages stay aligned with `dailyPagesGoal`.
 */
export function buildDaySchedule(
  state: AppState,
  dayInstant: Date,
  startingCursorPage: number,
  referenceNow: Date = new Date()
): { schedule: ComputedDaySchedule; nextCursorPage: number } {
  const raw = computeEgyptianPrayerTimesForCairoDay(
    dayInstant,
    state.location.lat,
    state.location.lng
  );
  const doneList = state.completedSlots[raw.dateKey] ?? [];
  const extraDone = Boolean(state.completedExtra[raw.dateKey]);
  const savedSlotPages = state.slotPagesRead?.[raw.dateKey] ?? {};

  const weekdayShort = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TZ,
    weekday: 'short',
  }).format(dayInstant);

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TZ,
    month: 'short',
    day: 'numeric',
  }).format(dayInstant);

  const dailyGoal = Math.max(4, state.dailyPagesGoal || 20);
  const baseFloor = Math.floor(dailyGoal / 5);
  const baseRem = dailyGoal % 5;
  const baseAllocations = PRAYER_META.map(
    (_, idx) => baseFloor + (idx < baseRem ? 1 : 0)
  );

  let runningCursor = wrapMushafPage(startingCursorPage);
  const todayKey = getCairoDateParts(referenceNow).dateKey;
  const isToday = raw.dateKey === todayKey;

  // Reconstruct legacy completed slots that did not persist explicit slotPagesRead
  const legacyDoneCount = doneList.filter((pid) => {
    const s = savedSlotPages[pid];
    return !Array.isArray(s) || s.length === 0;
  }).length;
  const savedDonePagesCount = doneList.reduce((sum, pid) => {
    const s = savedSlotPages[pid];
    return sum + (Array.isArray(s) && s.length > 0 ? s.length : 0);
  }, 0);
  let completedBackCursor = wrapMushafPage(
    state.cursorPage - savedDonePagesCount - legacyDoneCount * 4
  );

  // Dynamic allocation for today's remaining uncompleted prayer slots
  const uncompletedCounts = [...baseAllocations];
  if (isToday) {
    const pagesReadToday = computePagesReadOnDay(state, raw.dateKey);
    const remainingNeeded = Math.max(0, dailyGoal - pagesReadToday);
    const uncompletedIndices = PRAYER_META.map((_, idx) => idx).filter(
      (idx) => !doneList.includes(PRAYER_META[idx].id)
    );
    const sumBaseUncompleted = uncompletedIndices.reduce(
      (sum, idx) => sum + baseAllocations[idx],
      0
    );

    if (uncompletedIndices.length > 0 && remainingNeeded < sumBaseUncompleted) {
      let creditToDeduct = sumBaseUncompleted - remainingNeeded;
      // Start deducting from the very next Salah right after the latest completed prayer
      let lastCompletedIdx = -1;
      for (let idx = 0; idx < PRAYER_META.length; idx++) {
        if (doneList.includes(PRAYER_META[idx].id)) {
          lastCompletedIdx = idx;
        }
      }
      const orderedUncompleted = [
        ...uncompletedIndices.filter((idx) => idx > lastCompletedIdx),
        ...uncompletedIndices.filter((idx) => idx <= lastCompletedIdx),
      ];
      for (const idx of orderedUncompleted) {
        if (creditToDeduct <= 0) break;
        const deduct = Math.min(uncompletedCounts[idx], creditToDeduct);
        uncompletedCounts[idx] -= deduct;
        creditToDeduct -= deduct;
      }
    }
  }

  const slots: ComputedPrayerSlot[] = PRAYER_META.map((meta, idx) => {
    const prayerTime = raw[meta.id];
    const spacing = state.spacingMin[meta.id] ?? 20;
    const readingTime = addMinutes(prayerTime, spacing);
    const done = doneList.includes(meta.id);
    const basePageCount = baseAllocations[idx];

    let assignedPages: number[];
    let reducedByExtra = 0;
    let coveredByExtra = false;

    if (isToday && done) {
      const saved = savedSlotPages[meta.id];
      if (Array.isArray(saved) && saved.length > 0) {
        assignedPages = [...saved];
      } else {
        assignedPages = getFourPageRange(completedBackCursor);
        completedBackCursor = wrapMushafPage(completedBackCursor + 4);
      }
    } else if (isToday) {
      const targetCount = uncompletedCounts[idx];
      assignedPages = getPageRangeOfLength(runningCursor, targetCount);
      if (targetCount > 0) {
        runningCursor = wrapMushafPage(runningCursor + targetCount);
      }
      reducedByExtra = Math.max(0, basePageCount - targetCount);
      coveredByExtra = targetCount === 0 && reducedByExtra > 0;
    } else {
      assignedPages = getPageRangeOfLength(runningCursor, basePageCount);
      runningCursor = wrapMushafPage(runningCursor + basePageCount);
    }

    return {
      id: meta.id,
      nameEn: meta.nameEn,
      nameAr: meta.nameAr,
      prayerTime,
      readingTime,
      spacingMin: spacing,
      done,
      assignedPages,
      basePageCount,
      reducedByExtra,
      coveredByExtra,
    };
  });

  const extraReadingTime = addMinutes(raw.fajr, state.extraSlot.offsetMin);

  return {
    schedule: {
      dateKey: raw.dateKey,
      weekdayShort,
      dateLabel,
      hijriLabel: formatHijriCairo(dayInstant),
      sunrise: raw.sunrise,
      extraSlot: {
        enabled: state.extraSlot.enabled,
        locked: state.extraSlot.locked,
        offsetMin: state.extraSlot.offsetMin,
        readingTime: extraReadingTime,
        done: extraDone,
      },
      slots,
    },
    nextCursorPage: runningCursor,
  };
}

export function buildSevenDayPreview(
  state: AppState,
  now: Date = new Date()
): ComputedDaySchedule[] {
  const days: ComputedDaySchedule[] = [];
  let cursor = state.cursorPage;
  for (let i = 0; i < 7; i++) {
    const dayInstant = addCairoDays(now, i);
    const { schedule, nextCursorPage } = buildDaySchedule(
      state,
      dayInstant,
      cursor,
      now
    );
    days.push(schedule);
    cursor = nextCursorPage;
  }
  return days;
}

export function computeStreakAndTodayStats(
  state: AppState,
  now: Date = new Date()
): {
  todayKey: string;
  slotsDoneToday: number;
  pagesReadToday: number;
  streakDays: number;
  yesterdayMissedSlots: number;
  projectedFinishDateLabel: string;
  daysRemainingForKhatma: number;
} {
  const todayKey = getCairoDateParts(now).dateKey;
  const slotsDoneToday = (state.completedSlots[todayKey] ?? []).length;
  const pagesReadToday = computePagesReadOnDay(state, todayKey);

  // Streak counts consecutive days (including today if active, otherwise starting yesterday)
  // with at least 1 completed prayer reading slot or extra pages read.
  let streakDays = 0;
  const startOffset =
    slotsDoneToday > 0 || pagesReadToday > 0 || state.completedExtra[todayKey]
      ? 0
      : -1;
  for (let offset = startOffset; offset >= -365; offset--) {
    const key = getCairoDateParts(addCairoDays(now, offset)).dateKey;
    const count =
      (state.completedSlots[key]?.length ?? 0) +
      (state.completedExtra[key] ? 1 : 0) +
      ((state.bonusPagesByDay?.[key] ?? 0) > 0 ? 1 : 0);
    if (count > 0) {
      streakDays++;
    } else {
      break;
    }
  }

  const yesterdayKey = getCairoDateParts(addCairoDays(now, -1)).dateKey;
  const hasPriorHistory = Object.keys(state.completedSlots).some(
    (k) => k < todayKey
  );
  const yesterdayDone = state.completedSlots[yesterdayKey]?.length ?? 0;
  const yesterdayMissedSlots = hasPriorHistory
    ? Math.max(0, 5 - yesterdayDone)
    : 0;

  const remainingPages = Math.max(0, 604 - (state.cursorPage - 1));
  const dailyRate = Math.max(4, state.dailyPagesGoal || 20);
  const daysRemainingForKhatma = Math.ceil(remainingPages / dailyRate);
  const finishInstant = addCairoDays(now, Math.max(0, daysRemainingForKhatma));
  const projectedFinishDateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: CAIRO_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(finishInstant);

  return {
    todayKey,
    slotsDoneToday,
    pagesReadToday,
    streakDays,
    yesterdayMissedSlots,
    projectedFinishDateLabel,
    daysRemainingForKhatma,
  };
}

export interface NextSlotCountdown {
  label: string;
  sublabel: string;
  targetTime: Date;
  remainingSec: number;
  progressFraction: number; // 0..1 within window
  pages: number[];
  slotId: PrayerId | 'extra';
}

export function getNextSlotCountdown(
  today: ComputedDaySchedule,
  tomorrow: ComputedDaySchedule,
  now: Date = new Date()
): NextSlotCountdown {
  const candidates: Array<{
    label: string;
    sublabel: string;
    targetTime: Date;
    windowStart: Date;
    pages: number[];
    slotId: PrayerId | 'extra';
  }> = [];

  const pushDay = (d: ComputedDaySchedule, prefix: string) => {
    if (d.extraSlot.enabled && !d.extraSlot.done) {
      const firstNonEmpty =
        d.slots.find((sl) => sl.assignedPages.length > 0)?.assignedPages ?? [
          1, 2, 3, 4,
        ];
      candidates.push({
        label: `${prefix}Pre-Fajr Extra Reading`,
        sublabel: `Locked at Fajr ${d.extraSlot.offsetMin} min`,
        targetTime: d.extraSlot.readingTime,
        windowStart: addMinutes(d.extraSlot.readingTime, -60),
        pages: firstNonEmpty,
        slotId: 'extra',
      });
    }
    for (const s of d.slots) {
      if (!s.done && !s.coveredByExtra && s.assignedPages.length > 0) {
        candidates.push({
          label: `${prefix}${s.nameEn} Reading`,
          sublabel: `${formatCairoTime(s.prayerTime)} Adhan + ${s.spacingMin}m`,
          targetTime: s.readingTime,
          windowStart: s.prayerTime,
          pages: s.assignedPages,
          slotId: s.id,
        });
      }
    }
  };

  pushDay(today, '');
  pushDay(tomorrow, 'Tomorrow • ');

  const upcoming =
    candidates.find((c) => c.targetTime.getTime() > now.getTime() - 15 * 60_000) ??
    candidates[0];

  const diffMs = upcoming.targetTime.getTime() - now.getTime();
  const remainingSec = Math.max(0, Math.floor(diffMs / 1000));
  const spanMs = Math.max(
    60_000,
    upcoming.targetTime.getTime() - upcoming.windowStart.getTime()
  );
  const elapsedMs = now.getTime() - upcoming.windowStart.getTime();
  const progressFraction = Math.min(1, Math.max(0.06, elapsedMs / spanMs));

  return {
    label: upcoming.label,
    sublabel: upcoming.sublabel,
    targetTime: upcoming.targetTime,
    remainingSec,
    progressFraction,
    pages: upcoming.pages,
    slotId: upcoming.slotId,
  };
}

export async function crossCheckAlAdhanMethod5(
  lat: number,
  lng: number,
  now: Date = new Date()
): Promise<{
  dateKey: string;
  rows: Array<{
    prayer: string;
    localTime: string;
    apiTime: string;
    diffMin: number;
  }>;
}> {
  const { day, month, year, dateKey } = getCairoDateParts(now);
  const local = computeEgyptianPrayerTimesForCairoDay(now, lat, lng);
  const url = `https://api.aladhan.com/v1/timings/${String(day).padStart(
    2,
    '0'
  )}-${String(month).padStart(
    2,
    '0'
  )}-${year}?latitude=${lat}&longitude=${lng}&method=5`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`AlAdhan HTTP ${res.status}`);
  }
  const json = await res.json();
  const timings = json?.data?.timings ?? {};

  const to24 = (d: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: CAIRO_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);

  const toMin = (hhmm: string) => {
    const clean = hhmm.slice(0, 5);
    const [h, m] = clean.split(':').map(Number);
    return h * 60 + m;
  };

  const pairs: Array<[string, Date, string]> = [
    ['Fajr', local.fajr, String(timings.Fajr ?? '')],
    ['Dhuhr', local.dhuhr, String(timings.Dhuhr ?? '')],
    ['Asr', local.asr, String(timings.Asr ?? '')],
    ['Maghrib', local.maghrib, String(timings.Maghrib ?? '')],
    ['Isha', local.isha, String(timings.Isha ?? '')],
  ];

  return {
    dateKey,
    rows: pairs.map(([prayer, d, apiRaw]) => {
      const local24 = to24(d);
      const api24 = apiRaw.slice(0, 5);
      return {
        prayer,
        localTime: local24,
        apiTime: api24,
        diffMin: Math.abs(toMin(local24) - toMin(api24)),
      };
    }),
  };
}
