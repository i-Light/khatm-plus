import { Preferences } from "@capacitor/preferences";
import type { AppState, PrayerId } from "../types";

export const STORAGE_KEY = "wird_tilawa_state_v2";

export const IMBABA_ANCHOR = {
  lat: 30.0763,
  lng: 31.2089,
  tz: "Africa/Cairo" as const,
  label: "Imbaba, Giza",
};

export const DEFAULT_STATE: AppState = {
  location: { ...IMBABA_ANCHOR },
  spacingMin: {
    fajr: 20,
    dhuhr: 20,
    asr: 20,
    maghrib: 20,
    isha: 20,
  },
  extraSlot: {
    enabled: true,
    offsetMin: -60,
    locked: true,
  },
  cursorPage: 1,
  dailyPagesGoal: 20,
  completedSlots: {},
  completedExtra: {},
  slotPagesRead: {},
  bonusPagesByDay: {},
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

export function sanitizeState(raw: unknown): AppState {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_STATE);
  }
  const r = raw as Partial<AppState>;
  const cursorPage = clampInt(r.cursorPage ?? DEFAULT_STATE.cursorPage, 1, 604);
  const activeViewPage = clampInt(
    r.reader?.activeViewPage ?? cursorPage,
    1,
    604
  );

  const spacingMin = { ...DEFAULT_STATE.spacingMin };
  if (r.spacingMin && typeof r.spacingMin === "object") {
    for (const p of PRAYER_IDS) {
      const val = r.spacingMin[p];
      if (typeof val === "number" && Number.isFinite(val)) {
        spacingMin[p] = clampInt(val, 0, 180);
      }
    }
  }

  return {
    location: {
      lat:
        typeof r.location?.lat === "number" && Number.isFinite(r.location.lat)
          ? r.location.lat
          : IMBABA_ANCHOR.lat,
      lng:
        typeof r.location?.lng === "number" && Number.isFinite(r.location.lng)
          ? r.location.lng
          : IMBABA_ANCHOR.lng,
      tz: "Africa/Cairo",
      label:
        typeof r.location?.label === "string" && r.location.label.trim()
          ? r.location.label.trim()
          : IMBABA_ANCHOR.label,
    },
    spacingMin,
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
      locked:
        typeof r.extraSlot?.locked === "boolean"
          ? r.extraSlot.locked
          : DEFAULT_STATE.extraSlot.locked,
    },
    cursorPage,
    dailyPagesGoal: clampInt(r.dailyPagesGoal ?? 20, 4, 60),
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
    reader: {
      theme:
        r.reader?.theme === "oled" ||
        r.reader?.theme === "dark" ||
        r.reader?.theme === "sepia" ||
        r.reader?.theme === "light"
          ? r.reader.theme
          : DEFAULT_STATE.reader.theme,
      fontPx: clampInt(r.reader?.fontPx ?? DEFAULT_STATE.reader.fontPx, 18, 120),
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
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value) {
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
  return loadSyncFallbackState();
}

export async function savePersistedState(state: AppState): Promise<void> {
  const payload = JSON.stringify(state);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, payload);
  } catch {
    // ignore
  }
  try {
    await Preferences.set({ key: STORAGE_KEY, value: payload });
  } catch {
    // ignore
  }
}
