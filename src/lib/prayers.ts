import {
  Coordinates,
  PrayerTimes,
} from "adhan";
import type {
  AppState,
  ComputedDaySchedule,
  ComputedPrayerSlot,
  KhatmAyahCursor,
  KhatmTrackData,
  KhatmTrackId,
  PrayerId,
} from "../types";
import {
  DEFAULT_PRAYER_SPACING_MIN,
  DEFAULT_TADABBUR_KHATM,
  sanitizePrayerPages,
} from "./storage";
import {
  buildAdhanCalculationParams,
  getAlAdhanMethodNumber,
  getTimeZoneUtcOffsetHours,
  resolveSafeTimeZone,
  type AsrMadhabId,
  type PrayerCalcMethodId,
} from "./worldLocations";

export const CAIRO_TZ = "Africa/Cairo";

export const PRAYER_META: ReadonlyArray<{
  id: PrayerId;
  nameEn: string;
  nameAr: string;
}> = [
  { id: "fajr", nameEn: "Fajr", nameAr: "الفجر" },
  { id: "dhuhr", nameEn: "Dhuhr", nameAr: "الظهر" },
  { id: "asr", nameEn: "Asr", nameAr: "العصر" },
  { id: "maghrib", nameEn: "Maghrib", nameAr: "المغرب" },
  { id: "isha", nameEn: "Isha", nameAr: "العشاء" },
];

export function wrapMushafPage(page: number): number {
  return ((((page - 1) % 604) + 604) % 604) + 1;
}

export function getPageRangeOfLength(
  startPage: number,
  length: number
): number[] {
  const count = Math.max(0, Math.round(length));
  if (count <= 0) return [];
  const base = wrapMushafPage(startPage);
  return Array.from({ length: count }, (_, idx) => wrapMushafPage(base + idx));
}

export function getFourPageRange(startPage: number): number[] {
  return getPageRangeOfLength(startPage, 4);
}

export function formatPageRange(pages: number[]): string {
  if (!pages.length) return "0p (Covered)";
  const first = pages[0];
  const last = pages[pages.length - 1];
  if (pages.length === 1 || first === last) return `p. ${first}`;
  return `p. ${first}–${last}`;
}

export function sumPrayerVolumes(pagesMap: Record<PrayerId, number>): number {
  return PRAYER_META.reduce(
    (sum, m) => sum + Math.max(0, Math.round(pagesMap[m.id] ?? 0)),
    0
  );
}

export function resolvePrayerVolumes(state: AppState): Record<PrayerId, number> {
  if (state.tilawaPrayerPages) {
    return sanitizePrayerPages(state.tilawaPrayerPages, state.dailyPagesGoal || 20);
  }
  return sanitizePrayerPages(undefined, state.dailyPagesGoal || 20);
}

/**
 * Projects full AppState onto either the `"tilawa"` or `"tadabbur"` Khatm track
 * so schedule generation, 30-Juz mosaics, streaks, and finish-date timelines
 * run identically across both independent Khatm journeys.
 */
export function resolveEffectiveTodayGoal(
  state: AppState,
  dateKey: string
): {
  baseDailyGoal: number;
  effectiveDailyGoal: number;
  hasOverride: boolean;
} {
  const vols = resolvePrayerVolumes(state);
  const baseDailyGoal = Math.max(1, sumPrayerVolumes(vols));
  const rawOverride = state.todayGoalOverrides?.[dateKey];
  const hasOverride =
    typeof rawOverride === "number" && Number.isFinite(rawOverride);
  const effectiveDailyGoal = hasOverride
    ? Math.max(0, Math.min(604, Math.round(rawOverride!)))
    : baseDailyGoal;
  return { baseDailyGoal, effectiveDailyGoal, hasOverride };
}

export function computeTodayPrayerAllocations(
  baseAllocations: ReadonlyArray<number>,
  doneList: ReadonlyArray<PrayerId>,
  pagesReadToday: number,
  effectiveDailyGoal: number
): {
  uncompletedCounts: number[];
  sumBaseUncompleted: number;
  remainingNeeded: number;
} {
  const uncompletedCounts = [...baseAllocations];
  const remainingNeeded = Math.max(0, effectiveDailyGoal - pagesReadToday);
  const uncompletedIndices = PRAYER_META.map((_, idx) => idx).filter(
    (idx) => !doneList.includes(PRAYER_META[idx].id)
  );
  const sumBaseUncompleted = uncompletedIndices.reduce(
    (sum, idx) => sum + baseAllocations[idx],
    0
  );

  if (uncompletedIndices.length === 0) {
    return { uncompletedCounts, sumBaseUncompleted, remainingNeeded };
  }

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

  if (remainingNeeded < sumBaseUncompleted) {
    let creditToDeduct = sumBaseUncompleted - remainingNeeded;
    for (const idx of orderedUncompleted) {
      if (creditToDeduct <= 0) break;
      const deduct = Math.min(uncompletedCounts[idx], creditToDeduct);
      uncompletedCounts[idx] -= deduct;
      creditToDeduct -= deduct;
    }
  } else if (remainingNeeded > sumBaseUncompleted) {
    const extraToAdd = remainingNeeded - sumBaseUncompleted;
    const activeRecipients = orderedUncompleted.filter(
      (idx) => baseAllocations[idx] > 0
    );
    const recipients =
      activeRecipients.length > 0 ? activeRecipients : orderedUncompleted;
    const perSlot = Math.floor(extraToAdd / recipients.length);
    const rem = extraToAdd % recipients.length;
    for (let r = 0; r < recipients.length; r++) {
      uncompletedCounts[recipients[r]] += perSlot + (r < rem ? 1 : 0);
    }
  }

  return { uncompletedCounts, sumBaseUncompleted, remainingNeeded };
}

export function projectStateForTrack(
  state: AppState,
  track: KhatmTrackId
): AppState {
  if (track === "tilawa") {
    const vols = resolvePrayerVolumes(state);
    return {
      ...state,
      cursorAyah:
        state.cursorAyah && state.cursorAyah.page === state.cursorPage
          ? state.cursorAyah
          : null,
      tilawaPrayerPages: vols,
      dailyPagesGoal: Math.max(1, sumPrayerVolumes(vols)),
      todayGoalOverrides: state.todayGoalOverrides ?? {},
    };
  }
  const tad = state.tadabburKhatm ?? DEFAULT_TADABBUR_KHATM;
  const vols = sanitizePrayerPages(tad.prayerPages, DEFAULT_TADABBUR_KHATM.prayerPages);
  return {
    ...state,
    activeKhatmTrack: "tadabbur",
    cursorPage: tad.cursorPage,
    cursorAyah:
      tad.cursorAyah && tad.cursorAyah.page === tad.cursorPage
        ? tad.cursorAyah
        : null,
    completedKhatmas: tad.completedKhatmas ?? 0,
    dailyPagesGoal: Math.max(1, sumPrayerVolumes(vols)),
    tilawaPrayerPages: vols,
    tilawaExtraPages: Math.max(1, tad.extraPages || 1),
    completedSlots: tad.completedSlots ?? {},
    completedExtra: tad.completedExtra ?? {},
    slotPagesRead: tad.slotPagesRead ?? {},
    bonusPagesByDay: tad.bonusPagesByDay ?? {},
    todayGoalOverrides: tad.todayGoalOverrides ?? {},
  };
}

/**
 * When multiple slots on the same day (e.g. Pre-Fajr Sahar added after Fajr,
 * or Fajr marked after Dhuhr) cover a single contiguous block of Mushaf pages
 * ending right before `cursorPage`, re-sequences their saved page arrays in
 * strict chronological order (`extra` -> `fajr` -> `dhuhr` -> `asr` -> `maghrib` -> `isha`)
 * while preserving each slot's exact page count—preventing inverted displays like
 * Fajr showing p. 5–8 above Dhuhr showing p. 1–4.
 */
function isDayMapContiguousWithCursor(
  dayMap: Partial<Record<PrayerId | "extra", number[]>>,
  doneSlots: PrayerId[],
  extraDone: boolean,
  cursorPage: number
): boolean {
  const orderedKeys: Array<PrayerId | "extra"> = [];
  if (extraDone && Array.isArray(dayMap.extra) && dayMap.extra.length > 0) {
    orderedKeys.push("extra");
  }
  for (const m of PRAYER_META) {
    if (
      doneSlots.includes(m.id) &&
      Array.isArray(dayMap[m.id]) &&
      (dayMap[m.id]?.length ?? 0) > 0
    ) {
      orderedKeys.push(m.id);
    }
  }
  if (orderedKeys.length === 0) return true;
  const totalLen = orderedKeys.reduce((s, k) => s + dayMap[k]!.length, 0);
  if (totalLen <= 0 || totalLen > 604) return false;
  const expectedStart = wrapMushafPage(cursorPage - totalLen);
  const expectedRange = getPageRangeOfLength(expectedStart, totalLen);
  const actualAll = orderedKeys.flatMap((k) => dayMap[k]!);
  if (actualAll.length !== expectedRange.length) return false;
  const counts = new Map<number, number>();
  for (const p of expectedRange) counts.set(p, (counts.get(p) ?? 0) + 1);
  for (const p of actualAll) {
    const c = counts.get(p);
    if (!c) return false;
    if (c === 1) counts.delete(p);
    else counts.set(p, c - 1);
  }
  return counts.size === 0;
}

export function resequenceContiguousDaySlots(
  dayMap: Partial<Record<PrayerId | "extra", number[]>>,
  doneSlots: PrayerId[],
  extraDone: boolean,
  cursorPage: number,
  forceResequence = false
): Partial<Record<PrayerId | "extra", number[]>> {
  const orderedKeys: Array<PrayerId | "extra"> = [];
  if (extraDone && Array.isArray(dayMap.extra) && dayMap.extra.length > 0) {
    orderedKeys.push("extra");
  }
  for (const m of PRAYER_META) {
    if (
      doneSlots.includes(m.id) &&
      Array.isArray(dayMap[m.id]) &&
      (dayMap[m.id]?.length ?? 0) > 0
    ) {
      orderedKeys.push(m.id);
    }
  }
  if (orderedKeys.length === 0) return dayMap;
  if (!forceResequence && orderedKeys.length <= 1) return dayMap;

  const lengths = orderedKeys.map((k) => dayMap[k]!.length);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  if (totalLen <= 0 || totalLen > 604) return dayMap;

  const expectedStart = wrapMushafPage(cursorPage - totalLen);
  const expectedRange = getPageRangeOfLength(expectedStart, totalLen);

  if (!forceResequence) {
    const actualAll = orderedKeys.flatMap((k) => dayMap[k]!);
    if (actualAll.length !== expectedRange.length) return dayMap;

    const expectedCounts = new Map<number, number>();
    for (const p of expectedRange) {
      expectedCounts.set(p, (expectedCounts.get(p) ?? 0) + 1);
    }
    for (const p of actualAll) {
      const c = expectedCounts.get(p);
      if (!c) return dayMap;
      if (c === 1) expectedCounts.delete(p);
      else expectedCounts.set(p, c - 1);
    }
    if (expectedCounts.size !== 0) return dayMap;
  }

  const nextMap: Partial<Record<PrayerId | "extra", number[]>> = { ...dayMap };
  let offset = 0;
  for (let i = 0; i < orderedKeys.length; i++) {
    const k = orderedKeys[i];
    const len = lengths[i];
    nextMap[k] = expectedRange.slice(offset, offset + len);
    offset += len;
  }
  return nextMap;
}

/**
 * Records, updates, or toggles page completion on any Prayer slot or Pre-Fajr Sahar (`"extra"`),
 * supporting arbitrary page counts (e.g. 17 pages read in Sahar or outside the app),
 * target end pages, and out-of-order logging (such as logging Sahar after Fajr is already done).
 */
export function applySlotPagesMutation(
  curr: KhatmTrackData,
  todayKey: string,
  slotId: PrayerId | "extra",
  opts: {
    mode: "toggle" | "set_count" | "add_count" | "set_pages";
    pageCount?: number;
    explicitPages?: number[];
    moveCursor?: boolean;
  }
): Partial<KhatmTrackData> {
  const moveCursor = opts.moveCursor ?? true;
  const currentDoneSlots = curr.completedSlots[todayKey] ?? [];
  const currentExtraDone = Boolean(curr.completedExtra[todayKey]);
  const isAlreadyDone =
    slotId === "extra"
      ? currentExtraDone
      : currentDoneSlots.includes(slotId);

  const prevDayMap: Partial<Record<PrayerId | "extra", number[]>> = {
    ...(curr.slotPagesRead[todayKey] ?? {}),
  };
  const wasContiguousBefore = isDayMapContiguousWithCursor(
    prevDayMap,
    currentDoneSlots,
    currentExtraDone,
    curr.cursorPage
  );
  const existingPages = prevDayMap[slotId] ?? [];
  const defaultLen =
    slotId === "extra"
      ? Math.max(1, curr.extraPages || 4)
      : Math.max(1, curr.prayerPages[slotId] || 4);
  const existingLen =
    existingPages.length > 0 ? existingPages.length : isAlreadyDone ? defaultLen : 0;

  // 1. Toggle OFF an already-completed slot
  if (opts.mode === "toggle" && isAlreadyDone) {
    delete prevDayMap[slotId];
    const rawCursor = moveCursor
      ? curr.cursorPage - existingLen
      : curr.cursorPage;
    const nextCursor = wrapMushafPage(rawCursor);
    const nextKhatmas =
      moveCursor && rawCursor < 1
        ? Math.max(0, curr.completedKhatmas - 1)
        : curr.completedKhatmas;

    const nextDoneSlots =
      slotId === "extra"
        ? currentDoneSlots
        : currentDoneSlots.filter((id) => id !== slotId);
    const nextExtraDone = slotId === "extra" ? false : currentExtraDone;
    const normalizedDayMap = resequenceContiguousDaySlots(
      prevDayMap,
      nextDoneSlots,
      nextExtraDone,
      nextCursor,
      moveCursor && wasContiguousBefore
    );

    return {
      cursorPage: nextCursor,
      cursorAyah: null,
      completedKhatmas: nextKhatmas,
      completedSlots: {
        ...curr.completedSlots,
        [todayKey]: nextDoneSlots,
      },
      completedExtra: {
        ...curr.completedExtra,
        [todayKey]: nextExtraDone,
      },
      slotPagesRead: {
        ...curr.slotPagesRead,
        [todayKey]: normalizedDayMap,
      },
    };
  }

  // 2. Determine target pages to record for this slot
  let nextSlotPages: number[];
  let deltaPages = 0;

  if (opts.mode === "set_pages" && opts.explicitPages && opts.explicitPages.length > 0) {
    nextSlotPages = opts.explicitPages.map(wrapMushafPage);
    deltaPages = nextSlotPages.length - existingLen;
  } else if (opts.mode === "add_count") {
    const addN = Math.max(1, Math.min(604, Math.round(opts.pageCount ?? 1)));
    const baseExisting =
      existingPages.length > 0
        ? existingPages
        : isAlreadyDone
          ? getPageRangeOfLength(wrapMushafPage(curr.cursorPage - existingLen), existingLen)
          : [];
    const addedRange = getPageRangeOfLength(curr.cursorPage, addN);
    nextSlotPages = [...baseExisting, ...addedRange];
    deltaPages = addN;
  } else if (opts.mode === "set_count") {
    const desiredCount = Math.max(
      1,
      Math.min(604, Math.round(opts.pageCount ?? defaultLen))
    );
    deltaPages = desiredCount - existingLen;
    if (isAlreadyDone && existingPages.length > 0) {
      nextSlotPages =
        deltaPages >= 0
          ? [...existingPages, ...getPageRangeOfLength(curr.cursorPage, deltaPages)]
          : existingPages.slice(0, desiredCount);
    } else {
      const slotStart = isAlreadyDone
        ? wrapMushafPage(curr.cursorPage - existingLen)
        : curr.cursorPage;
      nextSlotPages = getPageRangeOfLength(slotStart, desiredCount);
    }
  } else {
    // mode === "toggle" (completing an uncompleted slot)
    if (opts.explicitPages && opts.explicitPages.length > 0) {
      nextSlotPages = opts.explicitPages.map(wrapMushafPage);
    } else {
      const count = Math.max(
        1,
        Math.min(604, Math.round(opts.pageCount ?? defaultLen))
      );
      nextSlotPages = getPageRangeOfLength(curr.cursorPage, count);
    }
    deltaPages = nextSlotPages.length;
  }

  prevDayMap[slotId] = nextSlotPages;
  const rawNextCursor = moveCursor
    ? curr.cursorPage + deltaPages
    : curr.cursorPage;
  const nextCursor = wrapMushafPage(rawNextCursor);
  const nextKhatmas =
    moveCursor && rawNextCursor > 604
      ? curr.completedKhatmas + Math.floor((rawNextCursor - 1) / 604)
      : moveCursor && rawNextCursor < 1
        ? Math.max(0, curr.completedKhatmas - 1)
        : curr.completedKhatmas;

  const nextDoneSlots =
    slotId === "extra"
      ? currentDoneSlots
      : currentDoneSlots.includes(slotId)
        ? currentDoneSlots
        : [...currentDoneSlots, slotId];
  const nextExtraDone = slotId === "extra" ? true : currentExtraDone;

  const normalizedDayMap = resequenceContiguousDaySlots(
    prevDayMap,
    nextDoneSlots,
    nextExtraDone,
    nextCursor,
    moveCursor && wasContiguousBefore && opts.mode !== "set_pages"
  );

  return {
    cursorPage: nextCursor,
    cursorAyah: null,
    completedKhatmas: nextKhatmas,
    completedSlots: {
      ...curr.completedSlots,
      [todayKey]: nextDoneSlots,
    },
    completedExtra: {
      ...curr.completedExtra,
      [todayKey]: nextExtraDone,
    },
    slotPagesRead: {
      ...curr.slotPagesRead,
      [todayKey]: normalizedDayMap,
    },
  };
}

/**
 * Stops the Khatm at an exact Ayah or end of a specific Mushaf page,
 * recording all full pages covered from `curr.cursorPage` up to that point
 * (whether 1 page or 17+ pages) and saving `cursorAyah` when stopping mid-page
 * so the Khatm position is never lost and all remaining daily prayers update immediately.
 */
export function applyStopKhatmAtPosition(
  curr: KhatmTrackData,
  todayKey: string,
  params: {
    surahId: number;
    verseNumber: number;
    page: number;
    isLastVerseOnPage: boolean;
    nextVerseOnSamePage?: { surahId: number; verseNumber: number } | null;
    activeSlotId?: PrayerId | "extra" | null;
    moveCursor?: boolean;
  }
): {
  patch: Partial<KhatmTrackData>;
  pagesRecordedCount: number;
  newCursorPage: number;
  newCursorAyah: KhatmAyahCursor | null;
} {
  const targetPage = wrapMushafPage(params.page);
  const moveCursor = params.moveCursor ?? true;
  const forwardDist = (targetPage - curr.cursorPage + 604) % 604;
  // Treat up to 120 forward pages (6 full Juz in one sitting!) as genuine continuous reading
  const isContinuousForward = forwardDist <= 120;

  let fullPagesCovered: number[] = [];
  let newCursorPage: number;
  let newCursorAyah: KhatmAyahCursor | null = null;

  if (params.isLastVerseOnPage) {
    if (isContinuousForward) {
      fullPagesCovered = getPageRangeOfLength(curr.cursorPage, forwardDist + 1);
    }
    newCursorPage = moveCursor ? wrapMushafPage(targetPage + 1) : curr.cursorPage;
    newCursorAyah = null;
  } else {
    if (isContinuousForward && forwardDist > 0) {
      fullPagesCovered = getPageRangeOfLength(curr.cursorPage, forwardDist);
    }
    newCursorPage = moveCursor ? targetPage : curr.cursorPage;
    if (moveCursor) {
      const resumeTarget = params.nextVerseOnSamePage ?? {
        surahId: params.surahId,
        verseNumber: params.verseNumber,
      };
      newCursorAyah = {
        surahId: resumeTarget.surahId,
        verseNumber: resumeTarget.verseNumber,
        page: targetPage,
      };
    }
  }

  const wrappedKhatmaCrossed =
    moveCursor &&
    fullPagesCovered.length > 0 &&
    curr.cursorPage + fullPagesCovered.length > 604;
  const nextKhatmas = wrappedKhatmaCrossed
    ? curr.completedKhatmas + 1
    : curr.completedKhatmas;

  const slotId = params.activeSlotId ?? null;
  const currentDoneSlots = curr.completedSlots[todayKey] ?? [];
  const currentExtraDone = Boolean(curr.completedExtra[todayKey]);
  const prevDayMap: Partial<Record<PrayerId | "extra", number[]>> = {
    ...(curr.slotPagesRead[todayKey] ?? {}),
  };

  if (slotId) {
    const prevSlotPages = prevDayMap[slotId] ?? [];
    const mergedPages = [...prevSlotPages];
    for (const p of fullPagesCovered) {
      if (!mergedPages.includes(p)) mergedPages.push(p);
    }
    if (mergedPages.length > 0) {
      prevDayMap[slotId] = mergedPages;
    }
    // Mark slot done if >= 1 full page was finished OR user explicitly stopped their Wird here after reading
    const shouldMarkSlotDone = mergedPages.length > 0;
    const nextDoneSlots =
      slotId === "extra" || !shouldMarkSlotDone
        ? currentDoneSlots
        : currentDoneSlots.includes(slotId)
          ? currentDoneSlots
          : [...currentDoneSlots, slotId];
    const nextExtraDone =
      slotId === "extra"
        ? shouldMarkSlotDone || currentExtraDone
        : currentExtraDone;

    const normalizedDayMap = resequenceContiguousDaySlots(
      prevDayMap,
      nextDoneSlots,
      nextExtraDone,
      newCursorPage
    );

    return {
      patch: {
        cursorPage: newCursorPage,
        cursorAyah: newCursorAyah,
        completedKhatmas: nextKhatmas,
        completedSlots: {
          ...curr.completedSlots,
          [todayKey]: nextDoneSlots,
        },
        completedExtra: {
          ...curr.completedExtra,
          [todayKey]: nextExtraDone,
        },
        slotPagesRead: {
          ...curr.slotPagesRead,
          [todayKey]: normalizedDayMap,
        },
      },
      pagesRecordedCount: fullPagesCovered.length,
      newCursorPage,
      newCursorAyah,
    };
  }

  // Free Mushaf/Tadabbur reading stop (no specific prayer slot open):
  // Credit fullPagesCovered to today's bonusPagesByDay so today's remaining prayers react & deduct automatically!
  const nextBonus =
    (curr.bonusPagesByDay[todayKey] ?? 0) + fullPagesCovered.length;
  return {
    patch: {
      cursorPage: newCursorPage,
      cursorAyah: newCursorAyah,
      completedKhatmas: nextKhatmas,
      bonusPagesByDay:
        fullPagesCovered.length > 0
          ? {
              ...curr.bonusPagesByDay,
              [todayKey]: nextBonus,
            }
          : curr.bonusPagesByDay,
    },
    pagesRecordedCount: fullPagesCovered.length,
    newCursorPage,
    newCursorAyah,
  };
}

export function computePagesReadOnDay(state: AppState, dateKey: string): number {
  const vols = resolvePrayerVolumes(state);
  const doneSlots = state.completedSlots[dateKey] ?? [];
  const slotMap = state.slotPagesRead?.[dateKey] ?? {};
  let total = 0;
  for (const pid of doneSlots) {
    const recorded = slotMap[pid];
    total +=
      Array.isArray(recorded) && recorded.length > 0
        ? recorded.length
        : Math.max(1, vols[pid] ?? 4);
  }
  if (state.completedExtra[dateKey]) {
    const recordedExtra = slotMap.extra;
    total +=
      Array.isArray(recordedExtra) && recordedExtra.length > 0
        ? recordedExtra.length
        : Math.max(1, state.tilawaExtraPages ?? 4);
  }
  const bonus = state.bonusPagesByDay?.[dateKey];
  if (typeof bonus === "number" && Number.isFinite(bonus) && bonus > 0) {
    total += Math.round(bonus);
  }
  return total;
}

export function getCairoDateParts(
  instant: Date = new Date(),
  tz: string = CAIRO_TZ
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dateKey: string;
} {
  const safeTz = resolveSafeTimeZone(tz);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(instant);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === "24" ? "0" : map.hour);
  const minute = Number(map.minute);
  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(
    2,
    "0"
  )}-${String(day).padStart(2, "0")}`;

  return { year, month, day, hour, minute, dateKey };
}

export function addCairoDays(
  baseInstant: Date,
  daysOffset: number,
  tz: string = CAIRO_TZ
): Date {
  const safeTz = resolveSafeTimeZone(tz);
  const { year, month, day } = getCairoDateParts(baseInstant, safeTz);
  const approxUtc = new Date(Date.UTC(year, month - 1, day + daysOffset, 12, 0, 0));
  const offsetHours = getTimeZoneUtcOffsetHours(safeTz, approxUtc);
  return new Date(
    Date.UTC(year, month - 1, day + daysOffset, 12, 0, 0) -
      Math.round(offsetHours * 3_600_000)
  );
}

export function formatCairoTime(
  date: Date,
  use24h = false,
  tz: string = CAIRO_TZ
): string {
  const safeTz = resolveSafeTimeZone(tz);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  }).format(date);
}

export function formatHijriCairo(
  date: Date,
  tz: string = CAIRO_TZ
): string {
  const safeTz = resolveSafeTimeZone(tz);
  try {
    return new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
      timeZone: safeTz,
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return "";
  }
}

export function computeEgyptianPrayerTimesForCairoDay(
  targetDayInstant: Date,
  lat: number,
  lng: number,
  tz: string = CAIRO_TZ,
  calcMethod: PrayerCalcMethodId = "egyptian",
  asrMadhab: AsrMadhabId = "shafi"
): {
  dateKey: string;
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
} {
  const safeTz = resolveSafeTimeZone(tz);
  const { year, month, day, dateKey } = getCairoDateParts(
    targetDayInstant,
    safeTz
  );
  const localCalendarAnchor = new Date(year, month - 1, day, 12, 0, 0);
  const coords = new Coordinates(lat, lng);
  const params = buildAdhanCalculationParams(
    calcMethod,
    asrMadhab,
    lat,
    lng,
    safeTz
  );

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

export function buildDaySchedule(
  state: AppState,
  dayInstant: Date,
  startingCursorPage: number,
  referenceNow: Date = dayInstant
): { schedule: ComputedDaySchedule; nextCursorPage: number } {
  const activeTz = resolveSafeTimeZone(state.location.tz);
  const raw = computeEgyptianPrayerTimesForCairoDay(
    dayInstant,
    state.location.lat,
    state.location.lng,
    activeTz,
    state.location.calcMethod ?? "auto",
    state.location.asrMadhab ?? "shafi"
  );
  const doneList = state.completedSlots[raw.dateKey] ?? [];
  const extraDone = Boolean(state.completedExtra[raw.dateKey]);
  const rawSavedSlotPages = state.slotPagesRead?.[raw.dateKey] ?? {};

  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    timeZone: activeTz,
    weekday: "short",
  }).format(dayInstant);

  const dateLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: activeTz,
    month: "short",
    day: "numeric",
  }).format(dayInstant);

  const prayerVols = resolvePrayerVolumes(state);
  const baseAllocations = PRAYER_META.map((m) =>
    Math.max(0, Math.round(prayerVols[m.id] ?? 0))
  );

  let runningCursor = wrapMushafPage(startingCursorPage);
  const todayKey = getCairoDateParts(referenceNow, activeTz).dateKey;
  const isToday = raw.dateKey === todayKey;

  const savedSlotPages = isToday
    ? resequenceContiguousDaySlots(
        rawSavedSlotPages,
        doneList,
        extraDone,
        state.cursorPage
      )
    : rawSavedSlotPages;

  const extraVolume = Math.max(1, state.tilawaExtraPages ?? 4);
  const savedExtraList = savedSlotPages.extra;

  // Reconstruct legacy completed slots that did not persist explicit slotPagesRead
  const legacyExtraLen =
    extraDone && !(Array.isArray(savedExtraList) && savedExtraList.length > 0)
      ? extraVolume
      : 0;
  const savedExtraLen =
    extraDone && Array.isArray(savedExtraList) && savedExtraList.length > 0
      ? savedExtraList.length
      : 0;
  const legacyDonePagesSum =
    legacyExtraLen +
    doneList.reduce((sum, pid) => {
      const s = savedSlotPages[pid];
      if (Array.isArray(s) && s.length > 0) return sum;
      return sum + Math.max(1, prayerVols[pid] ?? 4);
    }, 0);
  const savedDonePagesCount =
    savedExtraLen +
    doneList.reduce((sum, pid) => {
      const s = savedSlotPages[pid];
      return sum + (Array.isArray(s) && s.length > 0 ? s.length : 0);
    }, 0);
  let completedBackCursor = wrapMushafPage(
    state.cursorPage - savedDonePagesCount - legacyDonePagesSum
  );

  let extraAssignedPages: number[];
  if (isToday && extraDone) {
    if (Array.isArray(savedExtraList) && savedExtraList.length > 0) {
      extraAssignedPages = [...savedExtraList];
    } else {
      extraAssignedPages = getPageRangeOfLength(completedBackCursor, extraVolume);
      completedBackCursor = wrapMushafPage(completedBackCursor + extraVolume);
    }
  } else {
    extraAssignedPages = getPageRangeOfLength(runningCursor, extraVolume);
  }

  // Dynamic allocation for today's remaining uncompleted prayer slots (both reduction & override increase)
  let uncompletedCounts = [...baseAllocations];
  if (isToday) {
    const pagesReadToday = computePagesReadOnDay(state, raw.dateKey);
    const { effectiveDailyGoal } = resolveEffectiveTodayGoal(
      state,
      raw.dateKey
    );
    uncompletedCounts = computeTodayPrayerAllocations(
      baseAllocations,
      doneList,
      pagesReadToday,
      effectiveDailyGoal
    ).uncompletedCounts;
  }

  const slots: ComputedPrayerSlot[] = PRAYER_META.map((meta, idx) => {
    const prayerTime = raw[meta.id];
    const spacing =
      state.spacingMin[meta.id] ?? DEFAULT_PRAYER_SPACING_MIN[meta.id];
    const readingTime = addMinutes(prayerTime, spacing);
    const done = doneList.includes(meta.id);
    const basePageCount = baseAllocations[idx];
    const targetCount = isToday ? uncompletedCounts[idx] : basePageCount;
    const scheduledRest =
      basePageCount === 0 && targetCount === 0 && !done;

    let assignedPages: number[];
    let reducedByExtra = 0;
    let increasedByOverride = 0;
    let coveredByExtra = false;

    if (isToday && done) {
      const saved = savedSlotPages[meta.id];
      if (Array.isArray(saved) && saved.length > 0) {
        assignedPages = [...saved];
      } else {
        const len = Math.max(1, basePageCount || 4);
        assignedPages = getPageRangeOfLength(completedBackCursor, len);
        completedBackCursor = wrapMushafPage(completedBackCursor + len);
      }
    } else if (isToday) {
      assignedPages = getPageRangeOfLength(runningCursor, targetCount);
      if (targetCount > 0) {
        runningCursor = wrapMushafPage(runningCursor + targetCount);
      }
      reducedByExtra = Math.max(0, basePageCount - targetCount);
      increasedByOverride = Math.max(0, targetCount - basePageCount);
      coveredByExtra =
        !scheduledRest && targetCount === 0 && reducedByExtra > 0;
    } else {
      assignedPages = getPageRangeOfLength(runningCursor, basePageCount);
      if (basePageCount > 0) {
        runningCursor = wrapMushafPage(runningCursor + basePageCount);
      }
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
      increasedByOverride,
      coveredByExtra,
      scheduledRest,
    };
  });

  const extraReadingTime = addMinutes(raw.fajr, state.extraSlot.offsetMin);

  return {
    schedule: {
      dateKey: raw.dateKey,
      weekdayShort,
      dateLabel,
      hijriLabel: formatHijriCairo(dayInstant, activeTz),
      sunrise: raw.sunrise,
      extraSlot: {
        enabled: state.extraSlot.enabled,
        locked: state.extraSlot.locked,
        offsetMin: state.extraSlot.offsetMin,
        readingTime: extraReadingTime,
        done: extraDone,
        volumePages: extraVolume,
        assignedPages: extraAssignedPages,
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
  const activeTz = resolveSafeTimeZone(state.location.tz);
  const days: ComputedDaySchedule[] = [];
  let cursor = state.cursorPage;
  for (let i = 0; i < 7; i++) {
    const dayInstant = addCairoDays(now, i, activeTz);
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
  activeSlotsPerDay: number;
  pagesReadToday: number;
  dailyPagesGoal: number;
  effectiveTodayGoal: number;
  hasTodayGoalOverride: boolean;
  streakDays: number;
  yesterdayMissedSlots: number;
  projectedFinishDateLabel: string;
  daysRemainingForKhatma: number;
} {
  const activeTz = resolveSafeTimeZone(state.location.tz);
  const todayKey = getCairoDateParts(now, activeTz).dateKey;
  const prayerVols = resolvePrayerVolumes(state);
  const dailyRate = Math.max(1, sumPrayerVolumes(prayerVols));
  const { effectiveDailyGoal, hasOverride } = resolveEffectiveTodayGoal(
    state,
    todayKey
  );
  const activeSlotsPerDay = Math.max(
    1,
    PRAYER_META.filter((m) => (prayerVols[m.id] ?? 0) > 0).length
  );

  const slotsDoneToday = (state.completedSlots[todayKey] ?? []).length;
  const pagesReadToday = computePagesReadOnDay(state, todayKey);

  let streakDays = 0;
  const startOffset =
    slotsDoneToday > 0 || pagesReadToday > 0 || state.completedExtra[todayKey]
      ? 0
      : -1;
  for (let offset = startOffset; offset >= -365; offset--) {
    const key = getCairoDateParts(
      addCairoDays(now, offset, activeTz),
      activeTz
    ).dateKey;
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

  const yesterdayKey = getCairoDateParts(
    addCairoDays(now, -1, activeTz),
    activeTz
  ).dateKey;
  const hasPriorHistory = Object.keys(state.completedSlots).some(
    (k) => k < todayKey
  );
  const yesterdayDone = (state.completedSlots[yesterdayKey] ?? []).filter(
    (pid) => (prayerVols[pid] ?? 0) > 0
  ).length;
  const yesterdayMissedSlots = hasPriorHistory
    ? Math.max(0, activeSlotsPerDay - yesterdayDone)
    : 0;

  const remainingPages = Math.max(0, 604 - (state.cursorPage - 1));
  const daysRemainingForKhatma = Math.ceil(remainingPages / dailyRate);
  const finishInstant = addCairoDays(
    now,
    Math.max(0, daysRemainingForKhatma),
    activeTz
  );
  const projectedFinishDateLabel = new Intl.DateTimeFormat("en-US", {
    timeZone: activeTz,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(finishInstant);

  return {
    todayKey,
    slotsDoneToday,
    activeSlotsPerDay,
    pagesReadToday,
    dailyPagesGoal: dailyRate,
    effectiveTodayGoal: effectiveDailyGoal,
    hasTodayGoalOverride: hasOverride,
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
  slotId: PrayerId | "extra";
}

export function getNextSlotCountdown(
  today: ComputedDaySchedule,
  tomorrow: ComputedDaySchedule,
  now: Date = new Date(),
  tz: string = CAIRO_TZ
): NextSlotCountdown {
  const candidates: Array<{
    label: string;
    sublabel: string;
    targetTime: Date;
    windowStart: Date;
    pages: number[];
    slotId: PrayerId | "extra";
  }> = [];

  const pushDay = (d: ComputedDaySchedule, prefix: string) => {
    if (d.extraSlot.enabled && !d.extraSlot.done) {
      const extraVol = Math.max(1, d.extraSlot.volumePages ?? 4);
      const extraPages =
        d.extraSlot.assignedPages && d.extraSlot.assignedPages.length > 0
          ? d.extraSlot.assignedPages
          : getPageRangeOfLength(
              d.slots.find((sl) => !sl.done && sl.assignedPages.length > 0)
                ?.assignedPages[0] ?? 1,
              extraVol
            );
      candidates.push({
        label: `${prefix}Pre-Fajr Extra Reading`,
        sublabel: `Fajr ${d.extraSlot.offsetMin} min`,
        targetTime: d.extraSlot.readingTime,
        windowStart: addMinutes(d.extraSlot.readingTime, -60),
        pages: extraPages,
        slotId: "extra",
      });
    }
    for (const s of d.slots) {
      if (
        !s.done &&
        !s.coveredByExtra &&
        !s.scheduledRest &&
        s.assignedPages.length > 0
      ) {
        candidates.push({
          label: `${prefix}${s.nameEn} Reading`,
          sublabel: `Adhan ${formatCairoTime(s.prayerTime, false, tz)}`,
          targetTime: s.readingTime,
          windowStart: s.prayerTime,
          pages: s.assignedPages,
          slotId: s.id,
        });
      }
    }
  };

  pushDay(today, "");
  pushDay(tomorrow, "Tomorrow • ");

  const fallbackPages = getPageRangeOfLength(1, 4);
  const upcoming =
    candidates.find(
      (c) => c.targetTime.getTime() > now.getTime() - 15 * 60_000
    ) ??
    candidates.find((c) => c.slotId !== "extra") ??
    candidates[0] ?? {
      label: "Fajr Reading",
      sublabel: "Next day cycle",
      targetTime: tomorrow.slots[0]?.readingTime ?? now,
      windowStart: tomorrow.slots[0]?.prayerTime ?? now,
      pages: tomorrow.slots[0]?.assignedPages ?? fallbackPages,
      slotId: "fajr" as const,
    };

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
  now: Date = new Date(),
  tz: string = CAIRO_TZ,
  calcMethod: PrayerCalcMethodId = "auto",
  asrMadhab: AsrMadhabId = "shafi"
): Promise<{
  dateKey: string;
  rows: Array<{
    prayer: string;
    localTime: string;
    apiTime: string;
    diffMin: number;
  }>;
}> {
  const safeTz = resolveSafeTimeZone(tz);
  const { day, month, year, dateKey } = getCairoDateParts(now, safeTz);
  const local = computeEgyptianPrayerTimesForCairoDay(
    now,
    lat,
    lng,
    safeTz,
    calcMethod,
    asrMadhab
  );
  const methodId = getAlAdhanMethodNumber(calcMethod, lat, lng, safeTz);
  const school = asrMadhab === "hanafi" ? 1 : 0;
  const url = `https://api.aladhan.com/v1/timings/${String(day).padStart(
    2,
    "0"
  )}-${String(month).padStart(
    2,
    "0"
  )}-${year}?latitude=${lat}&longitude=${lng}&method=${methodId}&school=${school}&timezonestring=${encodeURIComponent(
    safeTz
  )}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`AlAdhan HTTP ${res.status}`);
  }
  const json = await res.json();
  const timings = json?.data?.timings ?? {};

  const to24 = (d: Date) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: safeTz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);

  const toMin = (hhmm: string) => {
    const clean = hhmm.slice(0, 5);
    const [h, m] = clean.split(":").map(Number);
    return h * 60 + m;
  };

  const pairs: Array<[string, Date, string]> = [
    ["Fajr", local.fajr, String(timings.Fajr ?? "")],
    ["Dhuhr", local.dhuhr, String(timings.Dhuhr ?? "")],
    ["Asr", local.asr, String(timings.Asr ?? "")],
    ["Maghrib", local.maghrib, String(timings.Maghrib ?? "")],
    ["Isha", local.isha, String(timings.Isha ?? "")],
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
