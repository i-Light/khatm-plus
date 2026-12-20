import type { AsrMadhabId, PrayerCalcMethodId } from "./lib/worldLocations";

export type PrayerId = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";
export type KhatmTrackId = "tilawa" | "tadabbur";
export type HomeSectionTab = "wird" | "surahs" | "schedule";
export type ReaderTheme = "oled" | "dark" | "sepia" | "light";
export type TilawaTier = "auto" | "lite" | "full";
export type ConfirmMode = "next-word" | "delay";

export interface KhatmAyahCursor {
  surahId: number;
  verseNumber: number;
  page: number;
}

export interface KhatmTrackData {
  cursorPage: number; // 1..604
  cursorAyah?: KhatmAyahCursor | null; // Exact mid-page Ayah stop marker when user stops on a specific Ayah
  completedKhatmas: number;
  prayerPages: Record<PrayerId, number>; // Independent volume per prayer (0..25 pages)
  extraPages: number; // Pre-Fajr Sahar optional volume (1..25 pages)
  completedSlots: Record<string, PrayerId[]>; // 'YYYY-MM-DD' -> done slots
  completedExtra: Record<string, boolean>; // 'YYYY-MM-DD' -> extra slot done
  slotPagesRead: Record<string, Partial<Record<PrayerId | "extra", number[]>>>;
  bonusPagesByDay: Record<string, number>;
  todayGoalOverrides?: Record<string, number>; // 'YYYY-MM-DD' -> explicit today target pages
}

export interface AppState {
  location: {
    lat: number;
    lng: number;
    tz: string; // Valid IANA timezone (e.g. "America/New_York", "Europe/London", "Asia/Riyadh", "Africa/Cairo")
    label: string;
    country?: string;
    calcMethod?: PrayerCalcMethodId;
    asrMadhab?: AsrMadhabId;
  };
  locationCustomized?: boolean;
  onboardingCompleted?: boolean;
  reminderPromptDismissed?: boolean;
  spacingMin: Record<PrayerId, number>; // Post-Adhan Wird reminder offset per prayer
  spacingCustomized?: boolean;
  extraSlot: {
    enabled: boolean;
    offsetMin: number; // default -60 (Fajr - 60 min)
    locked: boolean; // default false so Pre-Fajr Sahar advances Khatm cursor naturally
    cursorLockExplicit?: boolean;
  };
  activeKhatmTrack?: KhatmTrackId; // "tilawa" | "tadabbur"
  // Primary Khatm Tilawa state (kept top-level for 100% backward compatibility)
  cursorPage: number; // 1..604
  cursorAyah?: KhatmAyahCursor | null;
  completedKhatmas?: number;
  dailyPagesGoal: number; // sum of tilawaPrayerPages (default 20 = 5 x 4)
  tilawaPrayerPages?: Record<PrayerId, number>; // Per-prayer volume for Khatm Tilawa
  tilawaExtraPages?: number; // Pre-Fajr volume for Khatm Tilawa
  completedSlots: Record<string, PrayerId[]>; // 'YYYY-MM-DD' -> done slots
  completedExtra: Record<string, boolean>; // 'YYYY-MM-DD' -> extra slot done
  slotPagesRead?: Record<string, Partial<Record<PrayerId | "extra", number[]>>>;
  bonusPagesByDay?: Record<string, number>;
  todayGoalOverrides?: Record<string, number>;
  // Independent Khatm Tadabbur state (own timeline, expectations & per-prayer volume)
  tadabburKhatm?: KhatmTrackData;
  reader: {
    theme: ReaderTheme;
    fontPx: number;
    showTajweedColors: boolean;
    activeViewPage: number;
  };
  tilawa: {
    modelReady: boolean;
    cachedTier: "lite" | "full" | null;
    tier: TilawaTier;
    pronunciation: boolean;
    minConfidence: number;
    confirmMode: ConfirmMode;
    countSelfCorrections: boolean;
    firstRunDismissed: boolean;
  };
}

export interface ComputedPrayerSlot {
  id: PrayerId;
  nameEn: string;
  nameAr: string;
  prayerTime: Date;
  readingTime: Date;
  spacingMin: number;
  done: boolean;
  assignedPages: number[]; // Dynamic pages based on per-prayer volume, extra reading & today's target override
  basePageCount?: number;
  reducedByExtra?: number;
  increasedByOverride?: number;
  coveredByExtra?: boolean;
  scheduledRest?: boolean; // True when user explicitly set 0 pages for this prayer on this track
}

export interface ComputedDaySchedule {
  dateKey: string; // YYYY-MM-DD in active location IANA timezone
  weekdayShort: string;
  dateLabel: string;
  hijriLabel: string;
  sunrise: Date;
  extraSlot: {
    enabled: boolean;
    locked: boolean;
    offsetMin: number;
    readingTime: Date;
    done: boolean;
    volumePages?: number;
    assignedPages?: number[];
  };
  slots: ComputedPrayerSlot[];
}

export interface QueuedAlarmItem {
  id: number;
  slotLabel: string;
  dateKey: string;
  fireAt: Date;
  pagesLabel: string;
}
