import { Preferences } from "@capacitor/preferences";
import type {
  AppState,
  KhatmAyahCursor,
  KhatmTrackData,
  PrayerId,
} from "../types";
import {
  detectInitialWorldLocation,
  isValidTimeZone,
  localizeWorldLocationLabel,
  PRAYER_CALC_METHODS,
  resolveNearestWorldCity,
  WORLD_CITY_PRESETS,
  type AsrMadhabId,
  type PrayerCalcMethodId,
  type WorldCityPreset,
} from "./worldLocations";

export const STORAGE_KEY = "wird_tilawa_state_v2";
export const ONBOARDING_COMPLETED_KEY = "khatm_plus_onboarding_completed_v1";

export function markOnboardingCompletedStorage(): void {
  try {
    globalThis.localStorage?.setItem(ONBOARDING_COMPLETED_KEY, "true");
  } catch {
    // ignore
  }
}

export function hasEstablishedUserActivity(
  raw?: Partial<AppState> | null
): boolean {
  try {
    if (globalThis.localStorage?.getItem(ONBOARDING_COMPLETED_KEY) === "true") {
      return true;
    }
    if (
      Boolean(
        globalThis.localStorage?.getItem("quran_tajweed_web_last_surah_id")
      )
    ) {
      return true;
    }
  } catch {
    // ignore
  }
  if (!raw || typeof raw !== "object") return false;
  if (raw.onboardingCompleted === true) return true;
  if (raw.locationCustomized || raw.spacingCustomized) return true;
  if (typeof raw.cursorPage === "number" && raw.cursorPage > 1) return true;
  if (typeof raw.completedKhatmas === "number" && raw.completedKhatmas > 0) {
    return true;
  }
  if (
    raw.completedSlots &&
    typeof raw.completedSlots === "object" &&
    Object.keys(raw.completedSlots).length > 0
  ) {
    return true;
  }
  if (
    raw.slotPagesRead &&
    typeof raw.slotPagesRead === "object" &&
    Object.keys(raw.slotPagesRead).length > 0
  ) {
    return true;
  }
  return false;
}

export function shouldAutoOpenOnboarding(state?: AppState | null): boolean {
  try {
    if (globalThis.localStorage?.getItem(ONBOARDING_COMPLETED_KEY) === "true") {
      return false;
    }
  } catch {
    // ignore
  }
  if (!state) return true;
  if (state.onboardingCompleted === true) return false;
  return !hasEstablishedUserActivity(state);
}

export type CityLocationPreset = WorldCityPreset;

export const CITY_LOCATION_PRESETS: ReadonlyArray<WorldCityPreset> =
  WORLD_CITY_PRESETS;

export const DEFAULT_LOCATION_ANCHOR: AppState["location"] = {
  lat: 30.0444,
  lng: 31.2357,
  tz: "Africa/Cairo",
  label: "Cairo",
  country: "Egypt",
  calcMethod: "auto",
  asrMadhab: "shafi",
};

export function resolveNearestCityLabel(lat: number, lng: number): string {
  return resolveNearestWorldCity(lat, lng).label;
}

export function localizeLocationLabel(
  rawLabel: string,
  isArabic: boolean,
  countryHint?: string
): string {
  return localizeWorldLocationLabel(rawLabel, isArabic, countryHint);
}

export const DEFAULT_PRAYER_SPACING_MIN: Record<PrayerId, number> = {
  fajr: 25,
  dhuhr: 20,
  asr: 20,
  maghrib: 15,
  isha: 20,
};

export const DEFAULT_TILAWA_PRAYER_PAGES: Record<PrayerId, number> = {
  fajr: 4,
  dhuhr: 4,
  asr: 4,
  maghrib: 4,
  isha: 4,
};

export const DEFAULT_TADABBUR_PRAYER_PAGES: Record<PrayerId, number> = {
  fajr: 1,
  dhuhr: 1,
  asr: 1,
  maghrib: 1,
  isha: 1,
};

export const DEFAULT_TADABBUR_KHATM: KhatmTrackData = {
  cursorPage: 1,
  cursorAyah: null,
  completedKhatmas: 0,
  prayerPages: { ...DEFAULT_TADABBUR_PRAYER_PAGES },
  extraPages: 1,
  completedSlots: {},
  completedExtra: {},
  slotPagesRead: {},
  bonusPagesByDay: {},
  todayGoalOverrides: {},
};

export const DEFAULT_STATE: AppState = {
  location: { ...DEFAULT_LOCATION_ANCHOR },
  locationCustomized: false,
  onboardingCompleted: false,
  reminderPromptDismissed: false,
  spacingMin: { ...DEFAULT_PRAYER_SPACING_MIN },
  spacingCustomized: false,
  extraSlot: {
    enabled: true,
    offsetMin: -60,
    locked: false,
    cursorLockExplicit: false,
  },
  activeKhatmTrack: "tilawa",
  cursorPage: 1,
  cursorAyah: null,
  completedKhatmas: 0,
  dailyPagesGoal: 20,
  tilawaPrayerPages: { ...DEFAULT_TILAWA_PRAYER_PAGES },
  tilawaExtraPages: 4,
  completedSlots: {},
  completedExtra: {},
  slotPagesRead: {},
  bonusPagesByDay: {},
  todayGoalOverrides: {},
  tadabburKhatm: structuredClone(DEFAULT_TADABBUR_KHATM),
  reader: {
    theme: "dark",
    fontPx: 30,
    showTajweedColors: true,
    activeViewPage: 1,
  },
  tilawa: {
    modelReady: false,
    cachedTier: null,
    tier: "full",
    pronunciation: true,
    minConfidence: 0.6,
    confirmMode: "next-word",
    countSelfCorrections: false,
    firstRunDismissed: false,
  },
};

const PRAYER_IDS: PrayerId[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const VALID_CALC_METHODS = new Set<string>(
  PRAYER_CALC_METHODS.map((m) => m.id)
);

function clampInt(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

function sanitizeGoalOverrides(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === "number" && Number.isFinite(v)) {
      out[k] = clampInt(v, 0, 604);
    }
  }
  return out;
}

function sanitizeCursorAyah(
  raw: unknown,
  expectedPage: number
): KhatmAyahCursor | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<KhatmAyahCursor>;
  if (
    typeof c.surahId !== "number" ||
    !Number.isFinite(c.surahId) ||
    typeof c.verseNumber !== "number" ||
    !Number.isFinite(c.verseNumber) ||
    typeof c.page !== "number" ||
    !Number.isFinite(c.page)
  ) {
    return null;
  }
  const page = clampInt(c.page, 1, 604);
  if (page !== expectedPage) return null;
  return {
    surahId: clampInt(c.surahId, 1, 114),
    verseNumber: clampInt(c.verseNumber, 1, 286),
    page,
  };
}

export function sanitizePrayerPages(
  rawPages: Partial<Record<PrayerId, number>> | undefined,
  fallbackGoalOrMap: number | Record<PrayerId, number>
): Record<PrayerId, number> {
  let defaults: Record<PrayerId, number>;
  if (typeof fallbackGoalOrMap === "number") {
    const g = clampInt(fallbackGoalOrMap, 1, 100);
    const floor = Math.floor(g / 5);
    const rem = g % 5;
    defaults = {
      fajr: floor + (0 < rem ? 1 : 0),
      dhuhr: floor + (1 < rem ? 1 : 0),
      asr: floor + (2 < rem ? 1 : 0),
      maghrib: floor + (3 < rem ? 1 : 0),
      isha: floor + (4 < rem ? 1 : 0),
    };
  } else {
    defaults = { ...fallbackGoalOrMap };
  }

  const out: Record<PrayerId, number> = { ...defaults };
  if (rawPages && typeof rawPages === "object") {
    for (const p of PRAYER_IDS) {
      const v = rawPages[p];
      if (typeof v === "number" && Number.isFinite(v)) {
        out[p] = clampInt(v, 0, 25);
      }
    }
  }
  const sum = PRAYER_IDS.reduce((acc, p) => acc + out[p], 0);
  if (sum <= 0) {
    out.fajr = 1;
  }
  return out;
}

function sanitizeTadabburTrack(raw: unknown): KhatmTrackData {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_TADABBUR_KHATM);
  }
  const t = raw as Partial<KhatmTrackData>;
  const prayerPages = sanitizePrayerPages(
    t.prayerPages,
    DEFAULT_TADABBUR_PRAYER_PAGES
  );
  const cursorPage = clampInt(t.cursorPage ?? 1, 1, 604);
  return {
    cursorPage,
    cursorAyah: sanitizeCursorAyah(t.cursorAyah, cursorPage),
    completedKhatmas: clampInt(t.completedKhatmas ?? 0, 0, 999),
    prayerPages,
    extraPages: clampInt(t.extraPages ?? 1, 1, 25),
    completedSlots:
      t.completedSlots && typeof t.completedSlots === "object"
        ? t.completedSlots
        : {},
    completedExtra:
      t.completedExtra && typeof t.completedExtra === "object"
        ? t.completedExtra
        : {},
    slotPagesRead:
      t.slotPagesRead && typeof t.slotPagesRead === "object"
        ? t.slotPagesRead
        : {},
    bonusPagesByDay:
      t.bonusPagesByDay && typeof t.bonusPagesByDay === "object"
        ? t.bonusPagesByDay
        : {},
    todayGoalOverrides: sanitizeGoalOverrides(t.todayGoalOverrides),
  };
}

export function sanitizeState(raw: unknown): AppState {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_STATE);
  }
  const r = raw as Partial<AppState>;
  const cursorPage = clampInt(r.cursorPage ?? DEFAULT_STATE.cursorPage, 1, 604);
  const cursorAyah = sanitizeCursorAyah(r.cursorAyah, cursorPage);
  const activeViewPage = clampInt(
    r.reader?.activeViewPage ?? cursorPage,
    1,
    604
  );

  const spacingCustomized = Boolean(r.spacingCustomized);
  const spacingMin = { ...DEFAULT_PRAYER_SPACING_MIN };
  if (r.spacingMin && typeof r.spacingMin === "object") {
    const isLegacyUniform20 =
      !spacingCustomized &&
      PRAYER_IDS.every((p) => r.spacingMin?.[p] === 20);
    if (!isLegacyUniform20) {
      for (const p of PRAYER_IDS) {
        const val = r.spacingMin[p];
        if (typeof val === "number" && Number.isFinite(val)) {
          spacingMin[p] = clampInt(val, 0, 180);
        }
      }
    }
  }

  const rawGoal = clampInt(r.dailyPagesGoal ?? 20, 1, 125);
  const tilawaPrayerPages = sanitizePrayerPages(r.tilawaPrayerPages, rawGoal);
  const tilawaDailySum = PRAYER_IDS.reduce(
    (acc, p) => acc + tilawaPrayerPages[p],
    0
  );

  // Migrate legacy states where extraSlot.locked defaulted to true without explicit user choice
  const explicitCursorLock = Boolean(r.extraSlot?.cursorLockExplicit);
  const resolvedExtraLocked =
    explicitCursorLock && typeof r.extraSlot?.locked === "boolean"
      ? r.extraSlot.locked
      : false;

  const locationCustomized = Boolean(r.locationCustomized);
  const isLegacyHardcodedDistrict =
    !locationCustomized &&
    typeof r.location?.label === "string" &&
    /^\x69mbaba/i.test(r.location.label.trim());

  const lat =
    typeof r.location?.lat === "number" && Number.isFinite(r.location.lat)
      ? Math.max(-89.9, Math.min(89.9, r.location.lat))
      : DEFAULT_LOCATION_ANCHOR.lat;
  const lng =
    typeof r.location?.lng === "number" && Number.isFinite(r.location.lng)
      ? Math.max(-180, Math.min(180, r.location.lng))
      : DEFAULT_LOCATION_ANCHOR.lng;
  const rawTz = r.location?.tz;
  const tz = isValidTimeZone(rawTz)
    ? rawTz.trim()
    : resolveNearestWorldCity(lat, lng).tz;
  const rawCalcMethod = r.location?.calcMethod;
  const calcMethod: PrayerCalcMethodId =
    typeof rawCalcMethod === "string" && VALID_CALC_METHODS.has(rawCalcMethod)
      ? (rawCalcMethod as PrayerCalcMethodId)
      : "auto";
  const asrMadhab: AsrMadhabId =
    r.location?.asrMadhab === "hanafi" ? "hanafi" : "shafi";
  const country =
    typeof r.location?.country === "string" && r.location.country.trim()
      ? r.location.country.trim()
      : undefined;

  return {
    location: isLegacyHardcodedDistrict
      ? { ...DEFAULT_LOCATION_ANCHOR }
      : {
          lat,
          lng,
          tz,
          label:
            typeof r.location?.label === "string" && r.location.label.trim()
              ? r.location.label.trim()
              : DEFAULT_LOCATION_ANCHOR.label,
          country,
          calcMethod,
          asrMadhab,
        },
    locationCustomized,
    onboardingCompleted:
      typeof r.onboardingCompleted === "boolean"
        ? r.onboardingCompleted
        : hasEstablishedUserActivity(r),
    reminderPromptDismissed: Boolean(r.reminderPromptDismissed),
    spacingMin,
    spacingCustomized,
    extraSlot: {
      enabled:
        typeof r.extraSlot?.enabled === "boolean"
          ? r.extraSlot.enabled
          : DEFAULT_STATE.extraSlot.enabled,
      offsetMin:
        typeof r.extraSlot?.offsetMin === "number" &&
        Number.isFinite(r.extraSlot.offsetMin)
          ? clampInt(r.extraSlot.offsetMin, -180, -5)
          : DEFAULT_STATE.extraSlot.offsetMin,
      locked: resolvedExtraLocked,
      cursorLockExplicit: explicitCursorLock,
    },
    activeKhatmTrack:
      r.activeKhatmTrack === "tadabbur" ? "tadabbur" : "tilawa",
    cursorPage,
    cursorAyah,
    completedKhatmas: clampInt(r.completedKhatmas ?? 0, 0, 999),
    dailyPagesGoal: tilawaDailySum,
    tilawaPrayerPages,
    tilawaExtraPages: clampInt(r.tilawaExtraPages ?? 4, 1, 25),
    completedSlots:
      r.completedSlots && typeof r.completedSlots === "object"
        ? r.completedSlots
        : {},
    completedExtra:
      r.completedExtra && typeof r.completedExtra === "object"
        ? r.completedExtra
        : {},
    slotPagesRead:
      r.slotPagesRead && typeof r.slotPagesRead === "object"
        ? r.slotPagesRead
        : {},
    bonusPagesByDay:
      r.bonusPagesByDay && typeof r.bonusPagesByDay === "object"
        ? r.bonusPagesByDay
        : {},
    todayGoalOverrides: sanitizeGoalOverrides(r.todayGoalOverrides),
    tadabburKhatm: sanitizeTadabburTrack(r.tadabburKhatm),
    reader: {
      theme:
        r.reader?.theme === "oled" ||
        r.reader?.theme === "dark" ||
        r.reader?.theme === "sepia" ||
        r.reader?.theme === "light"
          ? r.reader.theme
          : DEFAULT_STATE.reader.theme,
      fontPx: clampInt(
        r.reader?.fontPx ?? DEFAULT_STATE.reader.fontPx,
        18,
        120
      ),
      showTajweedColors:
        typeof r.reader?.showTajweedColors === "boolean"
          ? r.reader.showTajweedColors
          : true,
      activeViewPage,
    },
    tilawa: {
      modelReady: Boolean(r.tilawa?.modelReady),
      cachedTier:
        r.tilawa?.cachedTier === "lite" || r.tilawa?.cachedTier === "full"
          ? r.tilawa.cachedTier
          : null,
      tier:
        r.tilawa?.tier === "lite" ||
        r.tilawa?.tier === "full" ||
        r.tilawa?.tier === "auto"
          ? r.tilawa.tier
          : "full",
      pronunciation:
        typeof r.tilawa?.pronunciation === "boolean"
          ? r.tilawa.pronunciation
          : true,
      minConfidence:
        typeof r.tilawa?.minConfidence === "number" &&
        Number.isFinite(r.tilawa.minConfidence)
          ? Math.min(0.9, Math.max(0.4, r.tilawa.minConfidence))
          : 0.6,
      confirmMode: r.tilawa?.confirmMode === "delay" ? "delay" : "next-word",
      countSelfCorrections: Boolean(r.tilawa?.countSelfCorrections),
      firstRunDismissed: Boolean(r.tilawa?.firstRunDismissed),
    },
  };
}

function buildFreshInitialWorldState(): AppState {
  const base = structuredClone(DEFAULT_STATE);
  base.location = detectInitialWorldLocation();
  return base;
}

function maybeAdoptBrowserTimezoneIfUncustomized(state: AppState): AppState {
  if (state.locationCustomized) return state;
  const detected = detectInitialWorldLocation();
  if (
    detected.tz !== state.location.tz &&
    state.location.tz === "Africa/Cairo" &&
    state.location.label === "Cairo"
  ) {
    return {
      ...state,
      location: detected,
    };
  }
  return state;
}

export function loadSyncFallbackState(): AppState {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      return maybeAdoptBrowserTimezoneIfUncustomized(
        sanitizeState(JSON.parse(raw))
      );
    }
  } catch {
    // ignore
  }
  return buildFreshInitialWorldState();
}

export async function loadPersistedState(): Promise<AppState> {
  let localCandidate: AppState | null = null;
  let localRaw: string | null = null;
  try {
    localRaw = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    if (localRaw) {
      localCandidate = maybeAdoptBrowserTimezoneIfUncustomized(
        sanitizeState(JSON.parse(localRaw))
      );
    }
  } catch {
    // ignore
  }

  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value) {
      if (localRaw && localCandidate && localRaw !== value) {
        try {
          await Preferences.set({ key: STORAGE_KEY, value: localRaw });
        } catch {
          // ignore
        }
        return localCandidate;
      }
      const parsed = maybeAdoptBrowserTimezoneIfUncustomized(
        sanitizeState(JSON.parse(value))
      );
      try {
        globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(parsed));
      } catch {
        // ignore
      }
      return parsed;
    }
  } catch {
    // Fall back to localStorage
  }
  return localCandidate ?? buildFreshInitialWorldState();
}

export function savePersistedStateSync(state: AppState): string {
  const payload = JSON.stringify(state);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, payload);
  } catch {
    // ignore
  }
  return payload;
}

export async function savePersistedState(state: AppState): Promise<void> {
  const payload = savePersistedStateSync(state);
  try {
    await Preferences.set({ key: STORAGE_KEY, value: payload });
  } catch {
    // ignore
  }
}
