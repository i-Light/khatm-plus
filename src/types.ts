export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type TabId = 'today' | 'reader' | 'preview' | 'settings';
export type ReaderTheme = 'light' | 'sepia' | 'dark';
export type ReaderFont = 'uthmani' | 'amiri';
export type TilawaTier = 'auto' | 'lite' | 'full';
export type ConfirmMode = 'next-word' | 'delay';

export interface AppState {
  location: {
    lat: number;
    lng: number;
    tz: 'Africa/Cairo';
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
  reader: {
    theme: ReaderTheme;
    fontPx: number; // 20..40
    fontFamily: ReaderFont;
    dualPage: boolean;
    showTajweedColors: boolean;
    activeViewPage: number; // currently viewed page in reader (1..604)
  };
  tilawa: {
    modelReady: boolean;
    cachedTier: 'lite' | 'full' | null;
    tier: TilawaTier;
    pronunciation: boolean;
    minConfidence: number;
    confirmMode: ConfirmMode;
    countSelfCorrections: boolean;
    firstRunDismissed: boolean;
  };
}

export type CompactWordSegment = [text: string, rule: string];
export type CompactWord = string | CompactWordSegment[];

export interface MushafAyah {
  s: number; // surah 1..114
  a: number; // ayah 1..N
  sj?: number; // 1 if sajda ayah
  w: CompactWord[]; // 1-based word index aligns 1:1 with @tilawa/core ref-v3
}

export interface MushafPage {
  p: number; // 1..604
  j: number; // juz 1..30
  hq: number; // hizbQuarter 1..240
  a: MushafAyah[];
}

export interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  revelationType: 'Meccan' | 'Medinan' | string;
  ayahCount: number;
  startPage: number;
  endPage: number;
  juz: number;
}

export interface MushafDataset {
  version: number;
  surahs: SurahMeta[];
  pages: MushafPage[];
}

export interface WordCoordinate {
  surah: number;
  ayah: number;
  word: number; // 1-based
}

export interface RecitationNote {
  id: string;
  location: WordCoordinate;
  errorClass: string;
  state: 'confirmed' | 'due' | 'resolved' | 'uncertain';
  isPronunciation: boolean;
  label: string;
  expected?: string;
  observed?: string;
  confidence: number;
}

export interface ComputedPrayerSlot {
  id: PrayerId;
  nameEn: string;
  nameAr: string;
  prayerTime: Date;
  readingTime: Date;
  spacingMin: number;
  done: boolean;
  assignedPages: number[]; // 4 pages [p1, p2, p3, p4]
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
