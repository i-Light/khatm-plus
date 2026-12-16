export type PrayerId = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";
export type HomeSectionTab = "wird" | "surahs" | "schedule";
export type ReaderTheme = "oled" | "dark" | "sepia" | "light";
export type TilawaTier = "auto" | "lite" | "full";
export type ConfirmMode = "next-word" | "delay";

export interface AppState {
  location: {
    lat: number;
    lng: number;
    tz: "Africa/Cairo";
    label: string;
  };
  spacingMin: Record<PrayerId, number>; // default 20 each
  extraSlot: {
    enabled: boolean;
    offsetMin: number; // default -60 (Fajr - 60 min)
    locked: boolean;
  };
  cursorPage: number; // 1..604, wraps +4 per completed slot
  dailyPagesGoal: number; // default 20 (5 x 4)
  completedSlots: Record<string, PrayerId[]>; // 'YYYY-MM-DD' -> done slots
  completedExtra: Record<string, boolean>; // 'YYYY-MM-DD' -> extra slot done
  slotPagesRead?: Record<string, Partial<Record<PrayerId | "extra", number[]>>>; // 'YYYY-MM-DD' -> exact pages read per slot (including extra unlocked pages)
  bonusPagesByDay?: Record<string, number>; // 'YYYY-MM-DD' -> standalone extra pages read today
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
  assignedPages: number[]; // Dynamic pages (default 4, reduced when extra pages read earlier today)
  basePageCount?: number;
  reducedByExtra?: number;
  coveredByExtra?: boolean;
}

export interface ComputedDaySchedule {
  dateKey: string; // YYYY-MM-DD in Africa/Cairo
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
