import { Preferences } from "@capacitor/preferences";
import type {
  AppState,
  KhatmAyahCursor,
  KhatmTrackData,
  PrayerId,
} from "../types";

export const STORAGE_KEY = "wird_tilawa_state_v2";

export interface CityLocationPreset {
  id: string;
  lat: number;
  lng: number;
  tz: "Africa/Cairo";
  labelEn: string;
  labelAr: string;
}

export const CITY_LOCATION_PRESETS: ReadonlyArray<CityLocationPreset> = [
  { id: "cairo", lat: 30.0444, lng: 31.2357, tz: "Africa/Cairo", labelEn: "Cairo", labelAr: "القاهرة" },
  { id: "alexandria", lat: 31.2001, lng: 29.9187, tz: "Africa/Cairo", labelEn: "Alexandria", labelAr: "الإسكندرية" },
  { id: "giza", lat: 30.0131, lng: 31.2089, tz: "Africa/Cairo", labelEn: "Giza", labelAr: "الجيزة" },
  { id: "mansoura", lat: 31.0409, lng: 31.3785, tz: "Africa/Cairo", labelEn: "Mansoura", labelAr: "المنصورة" },
  { id: "tanta", lat: 30.7865, lng: 31.0004, tz: "Africa/Cairo", labelEn: "Tanta", labelAr: "طنطا" },
  { id: "asyut", lat: 27.1783, lng: 31.1859, tz: "Africa/Cairo", labelEn: "Asyut", labelAr: "أسيوط" },
  { id: "aswan", lat: 24.0889, lng: 32.8998, tz: "Africa/Cairo", labelEn: "Aswan", labelAr: "أسوان" },
];

export const DEFAULT_LOCATION_ANCHOR = {
  lat: 30.0444,
  lng: 31.2357,
  tz: "Africa/Cairo" as const,
  label: "Cairo",
};

export function resolveNearestCityLabel(lat: number, lng: number): string {
  let best: CityLocationPreset | null = null;
  let bestDistSq = Infinity;
  for (const c of CITY_LOCATION_PRESETS) {
    const dLat = lat - c.lat;
    const dLng = lng - c.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = c;
    }
  }
  // Within ~0.42 deg (~45 km), use clean city name
  if (best && bestDistSq <= 0.42 * 0.42) {
    return best.labelEn;
  }
  return "Current Location";
}

export function localizeLocationLabel(rawLabel: string, isArabic: boolean): string {
  const trimmed = (rawLabel || "").trim();
  if (!trimmed) return isArabic ? "القاهرة" : "Cairo";
  const found = CITY_LOCATION_PRESETS.find(
    (c) =>
      c.labelEn.toLowerCase() === trimmed.toLowerCase() ||
      c.labelAr === trimmed ||
      c.id === trimmed.toLowerCase()
  );
  if (found) return isArabic ? found.labelAr : found.labelEn;
  if (trimmed === "Current Location" || trimmed.startsWith("GPS (")) {
    return isArabic ? "موقعي الحالي" : "Current Location";
  }
  return trimmed;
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
};

export const DEFAULT_STATE: AppState = {
  location: { ...DEFAULT_LOCATION_ANCHOR },
  locationCustomized: false,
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
    tier: "lite",
    pronunciation: true,
    minConfidence: 0.6,
    confirmMode: "next-word",
    countSelfCorrections: false,
    firstRunDismissed: false,
  },
};

const PRAYER_IDS: PrayerId[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

function clampInt(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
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

  return {
    location: isLegacyHardcodedDistrict
      ? { ...DEFAULT_LOCATION_ANCHOR }
      : {
          lat:
            typeof r.location?.lat === "number" && Number.isFinite(r.location.lat)
              ? r.location.lat
              : DEFAULT_LOCATION_ANCHOR.lat,
          lng:
            typeof r.location?.lng === "number" && Number.isFinite(r.location.lng)
              ? r.location.lng
              : DEFAULT_LOCATION_ANCHOR.lng,
          tz: "Africa/Cairo",
          label:
            typeof r.location?.label === "string" && r.location.label.trim()
              ? r.location.label.trim()
              : DEFAULT_LOCATION_ANCHOR.label,
        },
    locationCustomized,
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
          : "lite",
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

export function loadSyncFallbackState(): AppState {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (raw) {
      return sanitizeState(JSON.parse(raw));
    }
  } catch {
    // ignore
  }
  return structuredClone(DEFAULT_STATE);
}

export async function loadPersistedState(): Promise<AppState> {
  let localCandidate: AppState | null = null;
  let localRaw: string | null = null;
  try {
    localRaw = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    if (localRaw) {
      localCandidate = sanitizeState(JSON.parse(localRaw));
    }
  } catch {
    // ignore
  }

  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value) {
      // If localStorage was written synchronously right before unload and differs, prefer the fresher write if localStorage exists in browser
      if (localRaw && localCandidate && localRaw !== value) {
        try {
          await Preferences.set({ key: STORAGE_KEY, value: localRaw });
        } catch {
          // ignore
        }
        return localCandidate;
      }
      const parsed = sanitizeState(JSON.parse(value));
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
  return localCandidate ?? structuredClone(DEFAULT_STATE);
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
