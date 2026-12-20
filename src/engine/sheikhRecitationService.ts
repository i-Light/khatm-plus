import { useSyncExternalStore } from "react";
import { quranRepo } from "../data/quranRepository";
import { ENGLISH_SURAH_NAMES } from "../data/strings";
import {
  tilawaEngine,
  type ExternalAudioTrackerHandle,
  type TilawaWordPosition,
} from "./tilawaWebEngine";

export type SheikhFollowMode = "auto" | "ai-model";
export type SheikhRepeatMode = "off" | "ayah-3" | "ayah-inf" | "surah";
export type SheikhSyncSource = "idle" | "segments" | "tilawa-ai" | "verse-interp";

export interface SheikhReciterProfile {
  id: string;
  qdcId: number;
  nameAr: string;
  nameEn: string;
  styleAr: string;
  styleEn: string;
  badgeAr: string;
  badgeEn: string;
  accent: string;
  hasWordSegments: boolean;
}

export const POPULAR_SHEIKH_RECITERS: ReadonlyArray<SheikhReciterProfile> = [
  {
    id: "alafasy",
    qdcId: 7,
    nameAr: "مشاري راشد العفاسي",
    nameEn: "Mishary Rashid Alafasy",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#10B981",
    hasWordSegments: true,
  },
  {
    id: "husary",
    qdcId: 6,
    nameAr: "محمود خليل الحصري",
    nameEn: "Mahmoud Khalil Al-Husary",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#D97706",
    hasWordSegments: true,
  },
  {
    id: "husary-muallim",
    qdcId: 12,
    nameAr: "محمود خليل الحصري (المعلم)",
    nameEn: "Al-Husary (Mu'allim)",
    styleAr: "المصحف المعلم",
    styleEn: "Teacher Mode",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#F59E0B",
    hasWordSegments: true,
  },
  {
    id: "minshawi",
    qdcId: 9,
    nameAr: "محمد صديق المنشاوي",
    nameEn: "Mohamed Siddiq Al-Minshawi",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#14B8A6",
    hasWordSegments: true,
  },
  {
    id: "minshawi-mujawwad",
    qdcId: 8,
    nameAr: "محمد صديق المنشاوي (مجوّد)",
    nameEn: "Al-Minshawi (Mujawwad)",
    styleAr: "مجوّد",
    styleEn: "Mujawwad",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#0D9488",
    hasWordSegments: true,
  },
  {
    id: "abdulbaset",
    qdcId: 2,
    nameAr: "عبد الباسط عبد الصمد",
    nameEn: "AbdulBaset AbdulSamad",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#8B5CF6",
    hasWordSegments: true,
  },
  {
    id: "abdulbaset-mujawwad",
    qdcId: 1,
    nameAr: "عبد الباسط عبد الصمد (مجوّد)",
    nameEn: "AbdulBaset (Mujawwad)",
    styleAr: "مجوّد",
    styleEn: "Mujawwad",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#A78BFA",
    hasWordSegments: true,
  },
  {
    id: "muaiqly",
    qdcId: 159,
    nameAr: "ماهر المعيقلي",
    nameEn: "Maher Al-Muaiqly",
    styleAr: "الحرم المكي",
    styleEn: "Al-Haram",
    badgeAr: "تتبع بالذكاء الاصطناعي",
    badgeEn: "Tilawa AI Sync",
    accent: "#EC4899",
    hasWordSegments: false,
  },
  {
    id: "dosari",
    qdcId: 174,
    nameAr: "ياسر الدوسري",
    nameEn: "Yasser Al-Dosari",
    styleAr: "الحرم المكي",
    styleEn: "Al-Haram",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#3B82F6",
    hasWordSegments: true,
  },
  {
    id: "sudais",
    qdcId: 3,
    nameAr: "عبد الرحمن السديس",
    nameEn: "Abdul Rahman Al-Sudais",
    styleAr: "الحرم المكي",
    styleEn: "Al-Haram",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#06B6D4",
    hasWordSegments: true,
  },
  {
    id: "shuraym",
    qdcId: 10,
    nameAr: "سعود الشريم",
    nameEn: "Saud Ash-Shuraym",
    styleAr: "الحرم المكي",
    styleEn: "Al-Haram",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#6366F1",
    hasWordSegments: true,
  },
  {
    id: "ghamdi",
    qdcId: 13,
    nameAr: "سعد الغامدي",
    nameEn: "Saad Al-Ghamdi",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "تتبع بالذكاء الاصطناعي",
    badgeEn: "Tilawa AI Sync",
    accent: "#22C55E",
    hasWordSegments: false,
  },
  {
    id: "shatri",
    qdcId: 4,
    nameAr: "أبو بكر الشاطري",
    nameEn: "Abu Bakr Al-Shatri",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "مزامنة كلمة بكلمة",
    badgeEn: "Word-by-Word Sync",
    accent: "#F97316",
    hasWordSegments: true,
  },
  {
    id: "qatami",
    qdcId: 104,
    nameAr: "ناصر القطامي",
    nameEn: "Nasser Al-Qatami",
    styleAr: "مرتل",
    styleEn: "Murattal",
    badgeAr: "تتبع بالذكاء الاصطناعي",
    badgeEn: "Tilawa AI Sync",
    accent: "#EAB308",
    hasWordSegments: false,
  },
];

export interface NormalizedWordSegment {
  word: number;
  startMs: number;
  endMs: number;
}

export interface NormalizedVerseTiming {
  ayah: number;
  fromMs: number;
  toMs: number;
  segments: NormalizedWordSegment[];
}

export interface StoredChapterMeta {
  key: string; // `${reciterId}:${surahId}`
  reciterId: string;
  surahId: number;
  byteLength: number;
  downloadedAt: number;
  remoteAudioUrl: string;
  timings: NormalizedVerseTiming[];
}

export interface SheikhActiveWord {
  surah: number;
  ayah: number;
  word: number;
  wordKey: string;
}

export interface DownloadTaskProgress {
  reciterId: string;
  currentSurahId: number;
  completedCount: number;
  totalCount: number;
  currentFileFraction: number; // 0..1
  overallFraction: number; // 0..1
}

export interface SheikhRecitationUiState {
  selectedReciterId: string;
  isPlaying: boolean;
  isPaused: boolean;
  isLoadingAudio: boolean;
  currentSurahId: number | null;
  currentAyah: number | null;
  activeWord: SheikhActiveWord | null;
  syncSource: SheikhSyncSource;
  followMode: SheikhFollowMode;
  repeatMode: SheikhRepeatMode;
  playbackRate: number;
  currentTimeSec: number;
  durationSec: number;
  error: string | null;
  // Offline Download Manager state
  downloadedChapters: Record<string, number>; // `${reciterId}:${surahId}` -> byteLength
  totalDownloadedBytes: number;
  activeDownload: DownloadTaskProgress | null;
}

const SHEIKH_CACHE_NAME = "khatm-sheikh-recitations-v1";
const SHEIKH_IDB_NAME = "khatm-sheikh-recitations-idb";
const SHEIKH_IDB_VERSION = 1;
const STORE_META = "chapters_meta";
const STORE_MP3 = "chapters_mp3";

const PREF_RECITER_KEY = "khatm_sheikh_reciter_id_v1";
const PREF_RATE_KEY = "khatm_sheikh_playback_rate_v1";
const PREF_REPEAT_KEY = "khatm_sheikh_repeat_mode_v1";
const PREF_FOLLOW_MODE_KEY = "khatm_sheikh_follow_mode_v1";
const PREF_DOWNLOAD_INDEX_KEY = "khatm_sheikh_dl_index_v1";

export function getReciterById(reciterId: string): SheikhReciterProfile {
  return (
    POPULAR_SHEIKH_RECITERS.find((r) => r.id === reciterId) ??
    POPULAR_SHEIKH_RECITERS[0]
  );
}

export function formatChapterStorageKey(
  reciterId: string,
  surahId: number
): string {
  return `${reciterId}:${surahId}`;
}

function makeSyntheticCacheUrl(reciterId: string, surahId: number): string {
  return `https://khatm.local/sheikh-audio/${encodeURIComponent(reciterId)}/${surahId}.mp3`;
}

export function formatMegabytes(bytes: number, isAr = false): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return isAr ? "0 ميجا" : "0 MB";
  }
  const mb = bytes / (1024 * 1024);
  const formatted = mb >= 10 ? mb.toFixed(1) : mb.toFixed(2);
  return isAr ? `${formatted} ميجا` : `${formatted} MB`;
}

interface RawQdcVerseTiming {
  verse_key?: string;
  timestamp_from?: number;
  timestamp_to?: number;
  segments?: unknown[];
}

export function normalizeChapterTimings(
  surahId: number,
  rawList: RawQdcVerseTiming[] | undefined
): NormalizedVerseTiming[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const out: NormalizedVerseTiming[] = [];

  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== "object") continue;
    let ayah = i + 1;
    if (typeof item.verse_key === "string" && item.verse_key.includes(":")) {
      const parts = item.verse_key.split(":");
      const parsedSurah = Number(parts[0]);
      const parsedAyah = Number(parts[1]);
      if (parsedSurah === surahId && Number.isFinite(parsedAyah) && parsedAyah > 0) {
        ayah = parsedAyah;
      }
    }
    const fromMs = Math.max(0, Number(item.timestamp_from ?? 0));
    const rawTo = Number(item.timestamp_to ?? fromMs);
    const toMs = rawTo >= fromMs ? rawTo : fromMs + Math.abs(rawTo);

    const segments: NormalizedWordSegment[] = [];
    if (Array.isArray(item.segments)) {
      for (const seg of item.segments) {
        if (!Array.isArray(seg) || seg.length < 3) continue;
        const w = Math.round(Number(seg[0]));
        const sMs = Number(seg[1]);
        const eMs = Number(seg[2]);
        if (
          Number.isFinite(w) &&
          w >= 1 &&
          Number.isFinite(sMs) &&
          Number.isFinite(eMs) &&
          eMs >= sMs
        ) {
          segments.push({ word: w, startMs: sMs, endMs: eMs });
        }
      }
      segments.sort((a, b) => a.startMs - b.startMs || a.word - b.word);
    }

    out.push({ ayah, fromMs, toMs, segments });
  }

  out.sort((a, b) => a.fromMs - b.fromMs || a.ayah - b.ayah);
  return out;
}

export interface MonotonicWordCursor {
  surah: number;
  ayah: number;
  word: number;
  timeMs: number;
}

export function clampMonotonicSheikhWord(
  prevMono: MonotonicWordCursor | null,
  surahId: number,
  ayah: number,
  word: number,
  timeMs: number
): MonotonicWordCursor {
  let stableAyah = ayah;
  let stableWord = word;
  if (
    prevMono &&
    prevMono.surah === surahId &&
    timeMs >= prevMono.timeMs - 60 &&
    timeMs - prevMono.timeMs < 3500
  ) {
    if (stableAyah < prevMono.ayah) {
      stableAyah = prevMono.ayah;
      stableWord = prevMono.word;
    } else if (stableAyah === prevMono.ayah && stableWord < prevMono.word) {
      stableWord = prevMono.word;
    }
  }
  return {
    surah: surahId,
    ayah: stableAyah,
    word: stableWord,
    timeMs,
  };
}

export function lookupActiveWordAtMs(
  timings: NormalizedVerseTiming[],
  surahId: number,
  timeMs: number,
  getWordCountForAyah: (surah: number, ayah: number) => number,
  aiWord?: TilawaWordPosition | null,
  preferAiModel = false
): { ayah: number; word: number; source: SheikhSyncSource } | null {
  if (!timings.length) {
    if (aiWord && aiWord.surah === surahId && aiWord.ayah > 0) {
      return {
        ayah: aiWord.ayah,
        word: Math.max(1, aiWord.word),
        source: "tilawa-ai",
      };
    }
    return null;
  }

  // Binary search verse containing timeMs
  let lo = 0;
  let hi = timings.length - 1;
  let chosenIdx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const v = timings[mid];
    if (timeMs < v.fromMs) {
      hi = mid - 1;
    } else if (timeMs >= v.toMs && mid < timings.length - 1 && timeMs >= timings[mid + 1].fromMs) {
      lo = mid + 1;
    } else {
      chosenIdx = mid;
      break;
    }
  }
  if (lo > hi) {
    chosenIdx = Math.max(0, Math.min(timings.length - 1, hi));
  }

  const verse = timings[chosenIdx];
  const maxWords = Math.max(1, getWordCountForAyah(surahId, verse.ayah));

  const aiIsFreshAndPlausible =
    aiWord &&
    aiWord.surah === surahId &&
    Date.now() - aiWord.timestampMs < 2600 &&
    Math.abs(aiWord.ayah - verse.ayah) <= 1;

  if (preferAiModel && aiIsFreshAndPlausible && aiWord) {
    const aiMax = Math.max(1, getWordCountForAyah(surahId, aiWord.ayah));
    return {
      ayah: aiWord.ayah,
      word: Math.max(1, Math.min(aiMax, aiWord.word)),
      source: "tilawa-ai",
    };
  }

  if (verse.segments.length > 0) {
    let segWord = verse.segments[0].word;
    for (let i = 0; i < verse.segments.length; i++) {
      const seg = verse.segments[i];
      if (timeMs >= seg.startMs && timeMs <= seg.endMs) {
        segWord = seg.word;
        break;
      }
      if (timeMs >= seg.startMs) {
        segWord = seg.word;
      } else {
        break;
      }
    }
    return {
      ayah: verse.ayah,
      word: Math.max(1, Math.min(maxWords, segWord)),
      source: "segments",
    };
  }

  // No studio word segments on this reciter (e.g. Maher Al-Muaiqly, Saad Al-Ghamdi, Nasser Al-Qatami):
  // Prefer live Tilawa ONNX AI audio tracking if locked/fresh, else smooth verse-window word interpolation!
  if (aiIsFreshAndPlausible && aiWord) {
    const aiMax = Math.max(1, getWordCountForAyah(surahId, aiWord.ayah));
    return {
      ayah: aiWord.ayah,
      word: Math.max(1, Math.min(aiMax, aiWord.word)),
      source: "tilawa-ai",
    };
  }

  const span = Math.max(250, verse.toMs - verse.fromMs);
  const rel = Math.max(0, Math.min(0.999, (timeMs - verse.fromMs) / span));
  const interpWord = Math.max(1, Math.min(maxWords, Math.floor(rel * maxWords) + 1));
  return {
    ayah: verse.ayah,
    word: interpWord,
    source: "verse-interp",
  };
}

function loadSavedDownloadIndex(): Record<string, number> {
  try {
    const raw = localStorage.getItem(PREF_DOWNLOAD_INDEX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        clean[k] = Math.round(v);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveDownloadIndex(map: Record<string, number>): void {
  try {
    localStorage.setItem(PREF_DOWNLOAD_INDEX_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function sumBytes(map: Record<string, number>): number {
  let total = 0;
  for (const b of Object.values(map)) {
    if (Number.isFinite(b) && b > 0) total += b;
  }
  return total;
}

class SheikhRecitationStorage {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(SHEIKH_IDB_NAME, SHEIKH_IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: "key" });
          }
          if (!db.objectStoreNames.contains(STORE_MP3)) {
            db.createObjectStore(STORE_MP3);
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          this.dbPromise = null;
          resolve(null);
        };
        req.onblocked = () => {
          this.dbPromise = null;
          resolve(null);
        };
      } catch {
        this.dbPromise = null;
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async getAllMeta(): Promise<StoredChapterMeta[]> {
    const db = await this.openDb();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_META, "readonly");
        const req = tx.objectStore(STORE_META).getAll();
        req.onsuccess = () =>
          resolve(Array.isArray(req.result) ? (req.result as StoredChapterMeta[]) : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async getMeta(
    reciterId: string,
    surahId: number
  ): Promise<StoredChapterMeta | null> {
    const db = await this.openDb();
    if (!db) return null;
    const key = formatChapterStorageKey(reciterId, surahId);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_META, "readonly");
        const req = tx.objectStore(STORE_META).get(key);
        req.onsuccess = () => resolve((req.result as StoredChapterMeta) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async putMetaOnly(meta: StoredChapterMeta): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_META, "readwrite");
        tx.objectStore(STORE_META).put(meta);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async putDownloadedChapter(
    meta: StoredChapterMeta,
    mp3Bytes: Uint8Array
  ): Promise<void> {
    const cacheUrl = makeSyntheticCacheUrl(meta.reciterId, meta.surahId);
    let storedInCacheApi = false;
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(SHEIKH_CACHE_NAME);
        const copy = new Uint8Array(mp3Bytes.byteLength);
        copy.set(mp3Bytes);
        await cache.put(
          cacheUrl,
          new Response(copy.buffer, {
            headers: {
              "Content-Type": "audio/mpeg",
              "Content-Length": String(mp3Bytes.byteLength),
            },
          })
        );
        storedInCacheApi = true;
      } catch {
        storedInCacheApi = false;
      }
    }

    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const stores = storedInCacheApi
          ? [STORE_META]
          : [STORE_META, STORE_MP3];
        const tx = db.transaction(stores, "readwrite");
        tx.objectStore(STORE_META).put(meta);
        if (!storedInCacheApi) {
          const copy = new Uint8Array(mp3Bytes.byteLength);
          copy.set(mp3Bytes);
          tx.objectStore(STORE_MP3).put(copy.buffer, meta.key);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async getDownloadedBlob(
    reciterId: string,
    surahId: number
  ): Promise<Blob | null> {
    const cacheUrl = makeSyntheticCacheUrl(reciterId, surahId);
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(SHEIKH_CACHE_NAME);
        const match = await cache.match(cacheUrl);
        if (match && match.ok) {
          const blob = await match.blob();
          if (blob.size > 0) return blob;
        }
      } catch {
        // fallback to IDB
      }
    }

    const db = await this.openDb();
    if (!db) return null;
    const key = formatChapterStorageKey(reciterId, surahId);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_MP3, "readonly");
        const req = tx.objectStore(STORE_MP3).get(key);
        req.onsuccess = () => {
          const res = req.result;
          if (res instanceof ArrayBuffer && res.byteLength > 0) {
            resolve(new Blob([res], { type: "audio/mpeg" }));
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async deleteChapter(reciterId: string, surahId: number): Promise<void> {
    const cacheUrl = makeSyntheticCacheUrl(reciterId, surahId);
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(SHEIKH_CACHE_NAME);
        await cache.delete(cacheUrl);
      } catch {
        // ignore
      }
    }
    const db = await this.openDb();
    if (!db) return;
    const key = formatChapterStorageKey(reciterId, surahId);
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([STORE_META, STORE_MP3], "readwrite");
        tx.objectStore(STORE_META).delete(key);
        tx.objectStore(STORE_MP3).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export interface PlaySheikhOptions {
  surahId: number;
  startAyah?: number;
  reciterId?: string;
  playlistSurahs?: number[];
}

class SheikhRecitationService {
  private storage = new SheikhRecitationStorage();
  private listeners = new Set<() => void>();
  private audio: HTMLAudioElement | null = null;
  private audioGestureUnlocked = false;
  private activeBlobUrl: string | null = null;
  private activeTimings: NormalizedVerseTiming[] = [];
  private rafId: number | null = null;
  private playToken = 0;

  // Playlist & repeat tracking
  private playlistSurahs: number[] = [];
  private currentAyahRepeatCount = 0;
  private lastTrackedAyahForRepeat: number | null = null;
  private monotonicCursor: {
    surah: number;
    ayah: number;
    word: number;
    timeMs: number;
  } | null = null;

  // Live Tilawa ONNX AI audio tap handle & latest AI word
  private aiTrackerHandle: ExternalAudioTrackerHandle | null = null;
  private latestAiWord: TilawaWordPosition | null = null;
  private wordCountCache = new Map<string, number>();
  private metaMemoryCache = new Map<string, StoredChapterMeta>();

  // Download abort controller
  private downloadAbort: AbortController | null = null;

  private _state: SheikhRecitationUiState = (() => {
    const dlMap =
      typeof window !== "undefined" ? loadSavedDownloadIndex() : {};
    let savedReciter = "alafasy";
    let savedRate = 1;
    let savedRepeat: SheikhRepeatMode = "off";
    let savedFollow: SheikhFollowMode = "auto";
    if (typeof window !== "undefined") {
      try {
        const r = localStorage.getItem(PREF_RECITER_KEY);
        if (r && POPULAR_SHEIKH_RECITERS.some((p) => p.id === r)) {
          savedReciter = r;
        }
        const rt = Number(localStorage.getItem(PREF_RATE_KEY));
        if (Number.isFinite(rt) && rt >= 0.5 && rt <= 2.0) {
          savedRate = rt;
        }
        const rp = localStorage.getItem(PREF_REPEAT_KEY);
        if (
          rp === "off" ||
          rp === "ayah-3" ||
          rp === "ayah-inf" ||
          rp === "surah"
        ) {
          savedRepeat = rp;
        }
        const fm = localStorage.getItem(PREF_FOLLOW_MODE_KEY);
        if (fm === "auto" || fm === "ai-model") {
          savedFollow = fm;
        }
      } catch {
        // ignore
      }
    }
    return {
      selectedReciterId: savedReciter,
      isPlaying: false,
      isPaused: false,
      isLoadingAudio: false,
      currentSurahId: null,
      currentAyah: null,
      activeWord: null,
      syncSource: "idle",
      followMode: savedFollow,
      repeatMode: savedRepeat,
      playbackRate: savedRate,
      currentTimeSec: 0,
      durationSec: 0,
      error: null,
      downloadedChapters: dlMap,
      totalDownloadedBytes: sumBytes(dlMap),
      activeDownload: null,
    };
  })();

  constructor() {
    if (typeof window !== "undefined") {
      void this.reconcileDownloadsFromStorage();
    }
  }

  getState = (): SheikhRecitationUiState => this._state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private updateState(
    updater: (prev: SheikhRecitationUiState) => SheikhRecitationUiState
  ): void {
    this._state = updater(this._state);
    this.listeners.forEach((l) => l());
  }

  private getWordCountForAyah = (surahId: number, ayah: number): number => {
    const key = `${surahId}:${ayah}`;
    const hit = this.wordCountCache.get(key);
    if (hit !== undefined) return hit;
    const verses = quranRepo.getVersesForSurah(surahId);
    for (const v of verses) {
      this.wordCountCache.set(
        `${surahId}:${v.verseNumber}`,
        Math.max(1, v.words.length)
      );
    }
    return this.wordCountCache.get(key) ?? 1;
  };

  async reconcileDownloadsFromStorage(): Promise<void> {
    try {
      const metas = await this.storage.getAllMeta();
      const verified: Record<string, number> = {};
      for (const m of metas) {
        if (m.byteLength > 0) {
          const blob = await this.storage.getDownloadedBlob(
            m.reciterId,
            m.surahId
          );
          if (blob && blob.size > 0) {
            verified[m.key] = blob.size;
          }
        }
      }
      saveDownloadIndex(verified);
      this.updateState((s) => ({
        ...s,
        downloadedChapters: verified,
        totalDownloadedBytes: sumBytes(verified),
      }));
    } catch {
      // ignore
    }
  }

  isChapterDownloaded(reciterId: string, surahId: number): boolean {
    const key = formatChapterStorageKey(reciterId, surahId);
    return (this._state.downloadedChapters[key] ?? 0) > 0;
  }

  getReciterDownloadedStats(reciterId: string): {
    surahCount: number;
    totalBytes: number;
    surahIds: number[];
  } {
    const prefix = `${reciterId}:`;
    let surahCount = 0;
    let totalBytes = 0;
    const surahIds: number[] = [];
    for (const [key, bytes] of Object.entries(this._state.downloadedChapters)) {
      if (key.startsWith(prefix) && bytes > 0) {
        const sid = Number(key.slice(prefix.length));
        if (Number.isFinite(sid) && sid >= 1 && sid <= 114) {
          surahCount++;
          totalBytes += bytes;
          surahIds.push(sid);
        }
      }
    }
    surahIds.sort((a, b) => a - b);
    return { surahCount, totalBytes, surahIds };
  }

  selectReciter(reciterId: string): void {
    const profile = getReciterById(reciterId);
    try {
      localStorage.setItem(PREF_RECITER_KEY, profile.id);
    } catch {
      // ignore
    }
    const wasActive = this._state.isPlaying || this._state.isPaused;
    const currSurah = this._state.currentSurahId;
    const currAyah = this._state.currentAyah ?? 1;
    const shouldResume = this._state.isPlaying;

    this.updateState((s) => ({
      ...s,
      selectedReciterId: profile.id,
      error: null,
    }));

    if (wasActive && currSurah !== null && shouldResume) {
      void this.play({
        surahId: currSurah,
        startAyah: currAyah,
        reciterId: profile.id,
        playlistSurahs:
          this.playlistSurahs.length > 0 ? this.playlistSurahs : undefined,
      });
    }
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2.0, Math.round(rate * 100) / 100));
    try {
      localStorage.setItem(PREF_RATE_KEY, String(clamped));
    } catch {
      // ignore
    }
    if (this.audio) {
      this.applyPitchPreservation(this.audio);
      this.audio.playbackRate = clamped;
    }
    this.updateState((s) => ({ ...s, playbackRate: clamped }));
  }

  setRepeatMode(mode: SheikhRepeatMode): void {
    try {
      localStorage.setItem(PREF_REPEAT_KEY, mode);
    } catch {
      // ignore
    }
    this.currentAyahRepeatCount = 0;
    this.updateState((s) => ({ ...s, repeatMode: mode }));
  }

  setFollowMode(mode: SheikhFollowMode): void {
    try {
      localStorage.setItem(PREF_FOLLOW_MODE_KEY, mode);
    } catch {
      // ignore
    }
    this.updateState((s) => ({ ...s, followMode: mode }));
    if (
      this.audio &&
      this._state.isPlaying &&
      this._state.currentSurahId !== null
    ) {
      void this.syncAiAudioTapForCurrentSession(
        this._state.currentSurahId,
        this._state.currentAyah ?? 1
      );
    }
  }

  private async fetchRemoteChapterMeta(
    reciter: SheikhReciterProfile,
    surahId: number,
    signal?: AbortSignal
  ): Promise<{ remoteAudioUrl: string; timings: NormalizedVerseTiming[] }> {
    const apiUrl = `https://api.qurancdn.com/api/qdc/audio/reciters/${reciter.qdcId}/audio_files?chapter=${surahId}&segments=true`;
    const resp = await fetch(apiUrl, { signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const json = (await resp.json()) as {
      audio_files?: Array<{
        audio_url?: string;
        verse_timings?: RawQdcVerseTiming[];
      }>;
    };
    const af = json.audio_files?.[0];
    if (!af || !af.audio_url) {
      throw new Error("Audio metadata unavailable");
    }
    let remoteAudioUrl = af.audio_url.trim();
    if (remoteAudioUrl.startsWith("//")) {
      remoteAudioUrl = `https:${remoteAudioUrl}`;
    } else if (!remoteAudioUrl.startsWith("http")) {
      remoteAudioUrl = `https://audio.qurancdn.com/${remoteAudioUrl.replace(/^\/+/, "")}`;
    }
    const timings = normalizeChapterTimings(surahId, af.verse_timings);
    return { remoteAudioUrl, timings };
  }

  private applyPitchPreservation(el: HTMLAudioElement): void {
    const ext = el as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    ext.preservesPitch = true;
    ext.mozPreservesPitch = true;
    ext.webkitPreservesPitch = true;
  }

  private ensureAudioElement(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const el = new Audio();
    el.crossOrigin = "anonymous";
    el.preload = "auto";
    this.applyPitchPreservation(el);

    const isSilentUnlockSrc = () =>
      !el.src || el.src.startsWith("data:audio/wav");

    el.addEventListener("loadedmetadata", () => {
      if (isSilentUnlockSrc()) return;
      this.updateState((s) => ({
        ...s,
        durationSec: Number.isFinite(el.duration) ? el.duration : 0,
      }));
    });

    el.addEventListener("play", () => {
      if (isSilentUnlockSrc()) return;
      this.updateState((s) => ({
        ...s,
        isPlaying: true,
        isPaused: false,
        isLoadingAudio: false,
      }));
      this.startSyncLoop();
    });

    el.addEventListener("pause", () => {
      if (isSilentUnlockSrc() || el.ended) return;
      this.stopSyncLoop();
      this.updateState((s) => ({
        ...s,
        isPlaying: false,
        isPaused: s.currentSurahId !== null && !s.isLoadingAudio,
      }));
    });

    el.addEventListener("ended", () => {
      if (isSilentUnlockSrc() || this._state.isLoadingAudio) return;
      this.stopSyncLoop();
      this.handleTrackEnded();
    });

    el.addEventListener("error", () => {
      if (isSilentUnlockSrc()) return;
      this.stopSyncLoop();
      this.updateState((s) => ({
        ...s,
        isPlaying: false,
        isLoadingAudio: false,
        error: "Audio stream unavailable — check internet or download Surah offline",
      }));
    });

    this.audio = el;
    return el;
  }

  private revokeActiveBlobUrl(): void {
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
  }

  private async disposeAiTracker(): Promise<void> {
    this.latestAiWord = null;
    if (this.aiTrackerHandle) {
      const h = this.aiTrackerHandle;
      this.aiTrackerHandle = null;
      await h.dispose().catch(() => {});
    }
  }

  private async syncAiAudioTapForCurrentSession(
    surahId: number,
    anchorAyah: number
  ): Promise<void> {
    const reciter = getReciterById(this._state.selectedReciterId);
    const modelAlreadyCached = tilawaEngine.getState().isModelDownloaded;
    const needsAiTap =
      this._state.followMode === "ai-model" ||
      (!reciter.hasWordSegments && modelAlreadyCached);

    if (!needsAiTap || !this.audio) {
      await this.disposeAiTracker();
      return;
    }

    const surahInfo = quranRepo.getSurah(surahId);
    const maxAyah = surahInfo?.versesCount ?? 286;
    const ctx = {
      surahId,
      anchorAyah: Math.max(1, anchorAyah),
      fromAyah: 1,
      toAyah: maxAyah,
      allowedSurahs: [surahId],
      allowFreeJump: false,
    };

    if (this.aiTrackerHandle) {
      this.aiTrackerHandle.retarget(ctx);
      return;
    }

    try {
      this.aiTrackerHandle = await tilawaEngine.attachMediaElementTracker(
        this.audio,
        ctx,
        (pos) => {
          this.latestAiWord = pos;
        }
      );
    } catch {
      // Graceful fallback to segments / verse-window interpolation if AudioContext blocked
      this.aiTrackerHandle = null;
    }
  }

  private startSyncLoop(): void {
    this.stopSyncLoop();
    const tick = () => {
      const el = this.audio;
      const surahId = this._state.currentSurahId;
      if (!el || el.paused || surahId === null) return;

      const timeSec = el.currentTime || 0;
      const timeMs = timeSec * 1000;
      const preferAi = this._state.followMode === "ai-model";
      const match = lookupActiveWordAtMs(
        this.activeTimings,
        surahId,
        timeMs,
        this.getWordCountForAyah,
        this.latestAiWord,
        preferAi
      );

      // Ayah repeat check ("ayah-3" or "ayah-inf")
      const rep = this._state.repeatMode;
      if (
        (rep === "ayah-3" || rep === "ayah-inf") &&
        this.lastTrackedAyahForRepeat !== null &&
        this.activeTimings.length > 0
      ) {
        const lockedVerse = this.activeTimings.find(
          (v) => v.ayah === this.lastTrackedAyahForRepeat
        );
        if (lockedVerse && timeMs >= lockedVerse.toMs - 35) {
          if (rep === "ayah-inf" || this.currentAyahRepeatCount < 2) {
            this.currentAyahRepeatCount++;
            this.monotonicCursor = null;
            el.currentTime = Math.max(0, lockedVerse.fromMs / 1000);
            this.rafId = window.requestAnimationFrame(tick);
            return;
          } else {
            this.currentAyahRepeatCount = 0;
            this.lastTrackedAyahForRepeat = match?.ayah ?? null;
          }
        }
      }

      if (match) {
        // Enforce smooth monotonic forward word progression during continuous playback (never jitter backward!)
        const clamped = clampMonotonicSheikhWord(
          this.monotonicCursor,
          surahId,
          match.ayah,
          match.word,
          timeMs
        );
        const stableAyah = clamped.ayah;
        const stableWord = clamped.word;
        this.monotonicCursor = clamped;

        if (this.lastTrackedAyahForRepeat === null) {
          this.lastTrackedAyahForRepeat = match.ayah;
        } else if (
          match.ayah !== this.lastTrackedAyahForRepeat &&
          rep !== "ayah-3" &&
          rep !== "ayah-inf"
        ) {
          this.lastTrackedAyahForRepeat = match.ayah;
          this.currentAyahRepeatCount = 0;
        }

        const nextWordKey = `${surahId}:${stableAyah}:${stableWord}`;
        const prevKey = this._state.activeWord?.wordKey;
        const timeChangedEnough =
          Math.abs(timeSec - this._state.currentTimeSec) >= 0.18;

        if (
          nextWordKey !== prevKey ||
          match.source !== this._state.syncSource ||
          timeChangedEnough
        ) {
          this.updateState((s) => ({
            ...s,
            currentTimeSec: timeSec,
            durationSec: Number.isFinite(el.duration)
              ? el.duration
              : s.durationSec,
            currentAyah: stableAyah,
            syncSource: match.source,
            activeWord: {
              surah: surahId,
              ayah: stableAyah,
              word: stableWord,
              wordKey: nextWordKey,
            },
          }));
        }
      } else if (Math.abs(timeSec - this._state.currentTimeSec) >= 0.22) {
        this.updateState((s) => ({
          ...s,
          currentTimeSec: timeSec,
          durationSec: Number.isFinite(el.duration)
            ? el.duration
            : s.durationSec,
        }));
      }

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopSyncLoop(): void {
    if (this.rafId !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private handleTrackEnded(): void {
    const currSurah = this._state.currentSurahId;
    if (currSurah === null) {
      void this.stop();
      return;
    }

    if (this._state.repeatMode === "surah") {
      void this.play({
        surahId: currSurah,
        startAyah: 1,
        playlistSurahs:
          this.playlistSurahs.length > 0 ? this.playlistSurahs : undefined,
      });
      return;
    }

    // Advance to next Surah in Wird playlist (or next Mushaf Surah if auto-next enabled)
    if (this.playlistSurahs.length > 1) {
      const idx = this.playlistSurahs.indexOf(currSurah);
      if (idx !== -1 && idx + 1 < this.playlistSurahs.length) {
        const nextSurah = this.playlistSurahs[idx + 1];
        void this.play({
          surahId: nextSurah,
          startAyah: 1,
          playlistSurahs: this.playlistSurahs,
        });
        return;
      }
    } else if (quranRepo.isAutoNextSurahEnabled() && currSurah < 114) {
      void this.play({
        surahId: currSurah + 1,
        startAyah: 1,
      });
      return;
    }

    this.updateState((s) => ({
      ...s,
      isPlaying: false,
      isPaused: false,
      activeWord: null,
      syncSource: "idle",
      currentTimeSec: 0,
    }));
  }

  async play(opts: PlaySheikhOptions): Promise<void> {
    const token = ++this.playToken;
    // Unlock HTMLAudioElement synchronously inside the user tap gesture before any async fetch (critical for iOS Safari!)
    const gestureAudioEl = this.ensureAudioElement();
    if (!this.audioGestureUnlocked && !gestureAudioEl.src) {
      this.audioGestureUnlocked = true;
      try {
        gestureAudioEl.src =
          "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
        void gestureAudioEl.play().then(
          () => {
            if (this.playToken === token && this._state.isLoadingAudio) {
              gestureAudioEl.pause();
            }
          },
          () => {}
        );
      } catch {
        // ignore
      }
    }
    const reciter = getReciterById(
      opts.reciterId ?? this._state.selectedReciterId
    );
    const surahId = Math.max(1, Math.min(114, Math.round(opts.surahId)));
    const startAyah = Math.max(1, Math.round(opts.startAyah ?? 1));

    if (opts.playlistSurahs && opts.playlistSurahs.length > 0) {
      this.playlistSurahs = Array.from(new Set(opts.playlistSurahs));
    } else {
      this.playlistSurahs = [surahId];
    }

    if (reciter.id !== this._state.selectedReciterId) {
      try {
        localStorage.setItem(PREF_RECITER_KEY, reciter.id);
      } catch {
        // ignore
      }
    }

    this.stopSyncLoop();
    this.currentAyahRepeatCount = 0;
    this.lastTrackedAyahForRepeat = startAyah;
    this.monotonicCursor = null;

    // Fast path: already loaded same reciter + same Surah! Just seek to startAyah & resume!
    if (
      this.audio &&
      this.audio.src &&
      this._state.currentSurahId === surahId &&
      this._state.selectedReciterId === reciter.id &&
      this.activeTimings.length > 0 &&
      !this._state.error
    ) {
      this.seekToAyah(startAyah);
      this.audio.playbackRate = this._state.playbackRate;
      await this.audio.play().catch((err) => {
        this.updateState((s) => ({
          ...s,
          isPlaying: false,
          isLoadingAudio: false,
          error: err instanceof Error ? err.message : "Playback blocked",
        }));
      });
      void this.syncAiAudioTapForCurrentSession(surahId, startAyah);
      return;
    }

    this.updateState((s) => ({
      ...s,
      selectedReciterId: reciter.id,
      isLoadingAudio: true,
      isPlaying: false,
      isPaused: false,
      currentSurahId: surahId,
      currentAyah: startAyah,
      activeWord: {
        surah: surahId,
        ayah: startAyah,
        word: 1,
        wordKey: `${surahId}:${startAyah}:1`,
      },
      error: null,
    }));

    try {
      const metaKey = formatChapterStorageKey(reciter.id, surahId);
      const memMeta = this.metaMemoryCache.get(metaKey) ?? null;
      // 1. Check 100% Offline Downloaded Audio + Cached Timings first (ZERO repeated API fetches!)
      const [offlineBlob, diskMeta] = await Promise.all([
        this.storage.getDownloadedBlob(reciter.id, surahId),
        memMeta ? Promise.resolve(memMeta) : this.storage.getMeta(reciter.id, surahId),
      ]);
      const savedMeta = memMeta ?? diskMeta;
      if (savedMeta) {
        this.metaMemoryCache.set(metaKey, savedMeta);
      }
      if (token !== this.playToken) return;

      let playSrcUrl: string;
      let timings: NormalizedVerseTiming[] = savedMeta?.timings ?? [];

      if (offlineBlob && offlineBlob.size > 0) {
        this.revokeActiveBlobUrl();
        playSrcUrl = URL.createObjectURL(offlineBlob);
        this.activeBlobUrl = playSrcUrl;
        if (timings.length === 0 && navigator.onLine) {
          try {
            const fetched = await this.fetchRemoteChapterMeta(reciter, surahId);
            timings = fetched.timings;
            const nextMeta: StoredChapterMeta = {
              key: metaKey,
              reciterId: reciter.id,
              surahId,
              byteLength: offlineBlob.size,
              downloadedAt: savedMeta?.downloadedAt ?? Date.now(),
              remoteAudioUrl: fetched.remoteAudioUrl,
              timings,
            };
            this.metaMemoryCache.set(metaKey, nextMeta);
            await this.storage.putMetaOnly(nextMeta);
          } catch {
            // offline without timings -> Tilawa AI tap will still track words!
          }
        }
      } else if (
        savedMeta &&
        savedMeta.remoteAudioUrl &&
        (savedMeta.timings.length > 0 || !reciter.hasWordSegments)
      ) {
        this.revokeActiveBlobUrl();
        playSrcUrl = savedMeta.remoteAudioUrl;
        timings = savedMeta.timings;
      } else {
        const fetched = await this.fetchRemoteChapterMeta(reciter, surahId);
        if (token !== this.playToken) return;
        this.revokeActiveBlobUrl();
        playSrcUrl = fetched.remoteAudioUrl;
        timings = fetched.timings;
        const nextMeta: StoredChapterMeta = {
          key: metaKey,
          reciterId: reciter.id,
          surahId,
          byteLength: 0,
          downloadedAt: 0,
          remoteAudioUrl: fetched.remoteAudioUrl,
          timings,
        };
        this.metaMemoryCache.set(metaKey, nextMeta);
        // Persist lightweight verse/word timings metadata so subsequent plays start in 0ms without re-downloading!
        void this.storage.putMetaOnly(nextMeta);
      }

      if (token !== this.playToken) return;
      this.activeTimings = timings;

      // Quietly pre-warm next Surah metadata in a multi-Surah Wird playlist
      const plIdx = this.playlistSurahs.indexOf(surahId);
      if (plIdx !== -1 && plIdx + 1 < this.playlistSurahs.length) {
        const nextSid = this.playlistSurahs[plIdx + 1];
        const nextKey = formatChapterStorageKey(reciter.id, nextSid);
        if (!this.metaMemoryCache.has(nextKey)) {
          void this.storage.getMeta(reciter.id, nextSid).then((existing) => {
            if (existing && existing.remoteAudioUrl) {
              this.metaMemoryCache.set(nextKey, existing);
            } else if (navigator.onLine) {
              void this.fetchRemoteChapterMeta(reciter, nextSid)
                .then((fetchedNext) => {
                  const m: StoredChapterMeta = {
                    key: nextKey,
                    reciterId: reciter.id,
                    surahId: nextSid,
                    byteLength: 0,
                    downloadedAt: 0,
                    remoteAudioUrl: fetchedNext.remoteAudioUrl,
                    timings: fetchedNext.timings,
                  };
                  this.metaMemoryCache.set(nextKey, m);
                  void this.storage.putMetaOnly(m);
                })
                .catch(() => {});
            }
          });
        }
      }

      const el = gestureAudioEl;
      el.pause();
      el.src = playSrcUrl;
      this.applyPitchPreservation(el);
      el.playbackRate = this._state.playbackRate;
      el.load();

      if (startAyah > 1 && timings.length > 0) {
        const targetTiming = timings.find((t) => t.ayah === startAyah);
        if (targetTiming) {
          const targetSec = Math.max(0, targetTiming.fromMs / 1000);
          if (el.readyState >= 1) {
            el.currentTime = targetSec;
          } else {
            el.addEventListener(
              "loadedmetadata",
              () => {
                if (this.playToken === token) {
                  el.currentTime = targetSec;
                }
              },
              { once: true }
            );
          }
        }
      }

      await el.play();
      if (token !== this.playToken) return;
      this.setupMediaSession(reciter, surahId);
      // Attach Tilawa ONNX AI audio tap asynchronously so playback never waits on cold WASM compile!
      void this.syncAiAudioTapForCurrentSession(surahId, startAyah);
    } catch (err) {
      if (token !== this.playToken) return;
      this.updateState((s) => ({
        ...s,
        isLoadingAudio: false,
        isPlaying: false,
        error:
          err instanceof Error && err.message
            ? err.message
            : "Unable to play recitation",
      }));
    }
  }

  togglePlayPause(fallback?: PlaySheikhOptions): void {
    if (this._state.isPlaying && this.audio) {
      this.audio.pause();
      return;
    }
    if (
      this._state.isPaused &&
      this.audio &&
      this.audio.src &&
      this._state.currentSurahId !== null
    ) {
      void this.audio.play().catch(() => {});
      return;
    }
    if (fallback) {
      void this.play(fallback);
    }
  }

  seekToAyah(ayahNumber: number): void {
    const surahId = this._state.currentSurahId;
    if (!this.audio || surahId === null) return;
    const clampedAyah = Math.max(1, Math.round(ayahNumber));
    this.currentAyahRepeatCount = 0;
    this.lastTrackedAyahForRepeat = clampedAyah;
    this.monotonicCursor = null;

    const found = this.activeTimings.find((t) => t.ayah === clampedAyah);
    if (found) {
      this.audio.currentTime = Math.max(0, found.fromMs / 1000);
    } else if (clampedAyah === 1) {
      this.audio.currentTime = 0;
    }

    if (this.aiTrackerHandle) {
      const surahInfo = quranRepo.getSurah(surahId);
      this.aiTrackerHandle.retarget({
        surahId,
        anchorAyah: clampedAyah,
        fromAyah: 1,
        toAyah: surahInfo?.versesCount ?? 286,
        allowedSurahs: [surahId],
        allowFreeJump: false,
      });
    }

    this.updateState((s) => ({
      ...s,
      currentAyah: clampedAyah,
      activeWord: {
        surah: surahId,
        ayah: clampedAyah,
        word: 1,
        wordKey: `${surahId}:${clampedAyah}:1`,
      },
    }));
  }

  stepAyah(delta: -1 | 1): void {
    const surahId = this._state.currentSurahId;
    if (surahId === null) return;
    const maxAyah = quranRepo.getSurah(surahId)?.versesCount ?? 1;
    const curr = this._state.currentAyah ?? 1;
    const next = Math.max(1, Math.min(maxAyah, curr + delta));
    this.seekToAyah(next);
  }

  seekToFraction(fraction: number): void {
    if (!this.audio || !Number.isFinite(this.audio.duration) || this.audio.duration <= 0) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, fraction));
    this.monotonicCursor = null;
    this.audio.currentTime = clamped * this.audio.duration;
  }

  async stop(): Promise<void> {
    this.playToken++;
    this.stopSyncLoop();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    this.revokeActiveBlobUrl();
    await this.disposeAiTracker();
    this.activeTimings = [];
    this.playlistSurahs = [];
    this.monotonicCursor = null;
    this.updateState((s) => ({
      ...s,
      isPlaying: false,
      isPaused: false,
      isLoadingAudio: false,
      currentSurahId: null,
      currentAyah: null,
      activeWord: null,
      syncSource: "idle",
      currentTimeSec: 0,
      durationSec: 0,
      error: null,
    }));
  }

  private setupMediaSession(reciter: SheikhReciterProfile, surahId: number): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    try {
      const surah = quranRepo.getSurah(surahId);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: surah
          ? `${surah.nameArabic} — ${ENGLISH_SURAH_NAMES[surahId] ?? `Surah ${surahId}`}`
          : `Surah ${surahId}`,
        artist: `${reciter.nameAr} (${reciter.nameEn})`,
        album: "Quran & Prayer Wird",
      });
      navigator.mediaSession.setActionHandler("play", () =>
        this.togglePlayPause()
      );
      navigator.mediaSession.setActionHandler("pause", () =>
        this.togglePlayPause()
      );
      navigator.mediaSession.setActionHandler("previoustrack", () =>
        this.stepAyah(-1)
      );
      navigator.mediaSession.setActionHandler("nexttrack", () =>
        this.stepAyah(1)
      );
    } catch {
      // ignore
    }
  }

  // ==================== OFFLINE DOWNLOAD & DELETE MANAGER ====================

  cancelDownload(): void {
    if (this.downloadAbort) {
      this.downloadAbort.abort();
      this.downloadAbort = null;
    }
    this.updateState((s) => ({ ...s, activeDownload: null }));
  }

  async downloadChapters(
    reciterId: string,
    surahIds: number[]
  ): Promise<boolean> {
    const cleanIds = Array.from(
      new Set(
        surahIds
          .map((n) => Math.round(n))
          .filter((n) => n >= 1 && n <= 114)
      )
    );
    if (cleanIds.length === 0) return false;

    this.cancelDownload();
    const abort = new AbortController();
    this.downloadAbort = abort;
    const reciter = getReciterById(reciterId);

    try {
      await navigator.storage?.persist?.();
    } catch {
      // ignore
    }

    this.updateState((s) => ({
      ...s,
      error: null,
      activeDownload: {
        reciterId: reciter.id,
        currentSurahId: cleanIds[0],
        completedCount: 0,
        totalCount: cleanIds.length,
        currentFileFraction: 0,
        overallFraction: 0,
      },
    }));

    try {
      for (let idx = 0; idx < cleanIds.length; idx++) {
        if (abort.signal.aborted) return false;
        const surahId = cleanIds[idx];
        const key = formatChapterStorageKey(reciter.id, surahId);

        this.updateState((s) => ({
          ...s,
          activeDownload: {
            reciterId: reciter.id,
            currentSurahId: surahId,
            completedCount: idx,
            totalCount: cleanIds.length,
            currentFileFraction: 0,
            overallFraction: idx / cleanIds.length,
          },
        }));

        // Skip re-fetching if already downloaded & verified on disk
        const existingBlob = await this.storage.getDownloadedBlob(
          reciter.id,
          surahId
        );
        if (existingBlob && existingBlob.size > 0) {
          const nextMap = {
            ...this._state.downloadedChapters,
            [key]: existingBlob.size,
          };
          saveDownloadIndex(nextMap);
          this.updateState((s) => ({
            ...s,
            downloadedChapters: nextMap,
            totalDownloadedBytes: sumBytes(nextMap),
          }));
          continue;
        }

        const { remoteAudioUrl, timings } = await this.fetchRemoteChapterMeta(
          reciter,
          surahId,
          abort.signal
        );

        const audioResp = await fetch(remoteAudioUrl, { signal: abort.signal });
        if (!audioResp.ok) {
          throw new Error(`HTTP ${audioResp.status} downloading Surah ${surahId}`);
        }

        const contentLength = Number(
          audioResp.headers.get("content-length") ?? 0
        );
        let mp3Bytes: Uint8Array;

        if (audioResp.body) {
          const reader = audioResp.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;
          let lastUiEmit = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (abort.signal.aborted) {
              await reader.cancel().catch(() => {});
              return false;
            }
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              const now = performance.now();
              if (contentLength > 0 && now - lastUiEmit >= 90) {
                lastUiEmit = now;
                const frac = Math.min(0.99, received / contentLength);
                this.updateState((s) => ({
                  ...s,
                  activeDownload: {
                    reciterId: reciter.id,
                    currentSurahId: surahId,
                    completedCount: idx,
                    totalCount: cleanIds.length,
                    currentFileFraction: frac,
                    overallFraction: (idx + frac) / cleanIds.length,
                  },
                }));
              }
            }
          }

          mp3Bytes = new Uint8Array(received);
          let offset = 0;
          for (const ch of chunks) {
            mp3Bytes.set(ch, offset);
            offset += ch.byteLength;
          }
        } else {
          const buf = await audioResp.arrayBuffer();
          mp3Bytes = new Uint8Array(buf);
        }

        if (mp3Bytes.byteLength === 0) {
          throw new Error("Empty audio file");
        }

        const meta: StoredChapterMeta = {
          key,
          reciterId: reciter.id,
          surahId,
          byteLength: mp3Bytes.byteLength,
          downloadedAt: Date.now(),
          remoteAudioUrl,
          timings,
        };
        this.metaMemoryCache.set(key, meta);
        await this.storage.putDownloadedChapter(meta, mp3Bytes);

        const nextMap = {
          ...this._state.downloadedChapters,
          [key]: mp3Bytes.byteLength,
        };
        saveDownloadIndex(nextMap);
        this.updateState((s) => ({
          ...s,
          downloadedChapters: nextMap,
          totalDownloadedBytes: sumBytes(nextMap),
        }));
      }

      if (this.downloadAbort === abort) {
        this.downloadAbort = null;
      }
      this.updateState((s) => ({ ...s, activeDownload: null }));
      return true;
    } catch (err) {
      if (abort.signal.aborted) {
        this.updateState((s) => ({ ...s, activeDownload: null }));
        return false;
      }
      if (this.downloadAbort === abort) {
        this.downloadAbort = null;
      }
      this.updateState((s) => ({
        ...s,
        activeDownload: null,
        error:
          err instanceof Error && err.message
            ? err.message
            : "Download failed — check internet connection",
      }));
      return false;
    }
  }

  async removeDownloadedChapter(
    reciterId: string,
    surahId: number
  ): Promise<void> {
    const key = formatChapterStorageKey(reciterId, surahId);
    this.metaMemoryCache.delete(key);
    await this.storage.deleteChapter(reciterId, surahId);
    const nextMap = { ...this._state.downloadedChapters };
    delete nextMap[key];
    saveDownloadIndex(nextMap);
    this.updateState((s) => ({
      ...s,
      downloadedChapters: nextMap,
      totalDownloadedBytes: sumBytes(nextMap),
    }));
  }

  async removeAllForReciter(reciterId: string): Promise<void> {
    const prefix = `${reciterId}:`;
    const keysToRemove = Object.keys(this._state.downloadedChapters).filter(
      (k) => k.startsWith(prefix)
    );
    for (const k of keysToRemove) {
      const sid = Number(k.slice(prefix.length));
      if (Number.isFinite(sid)) {
        await this.storage.deleteChapter(reciterId, sid);
      }
    }
    const nextMap = { ...this._state.downloadedChapters };
    for (const k of keysToRemove) {
      delete nextMap[k];
    }
    saveDownloadIndex(nextMap);
    this.updateState((s) => ({
      ...s,
      downloadedChapters: nextMap,
      totalDownloadedBytes: sumBytes(nextMap),
    }));
  }

  async removeAllDownloads(): Promise<void> {
    if (this.downloadAbort) {
      this.downloadAbort.abort();
      this.downloadAbort = null;
    }
    const entries = Object.keys(this._state.downloadedChapters);
    for (const k of entries) {
      const idx = k.lastIndexOf(":");
      if (idx > 0) {
        const recId = k.slice(0, idx);
        const sid = Number(k.slice(idx + 1));
        if (Number.isFinite(sid)) {
          await this.storage.deleteChapter(recId, sid);
        }
      }
    }
    saveDownloadIndex({});
    this.updateState((s) => ({
      ...s,
      downloadedChapters: {},
      totalDownloadedBytes: 0,
      activeDownload: null,
    }));
  }
}

const globalForSheikh = globalThis as unknown as {
  __khatmSheikhRecitationSingleton?: SheikhRecitationService;
};

export const sheikhRecitationService: SheikhRecitationService =
  globalForSheikh.__khatmSheikhRecitationSingleton ??
  (globalForSheikh.__khatmSheikhRecitationSingleton =
    new SheikhRecitationService());

export function useSheikhRecitationState(): SheikhRecitationUiState {
  return useSyncExternalStore(
    sheikhRecitationService.subscribe,
    sheikhRecitationService.getState
  );
}

export interface SheikhWordTrackingSlice {
  selectedReciterId: string;
  isPlaying: boolean;
  isPaused: boolean;
  isLoadingAudio: boolean;
  currentSurahId: number | null;
  currentAyah: number | null;
  activeWord: SheikhActiveWord | null;
  syncSource: SheikhSyncSource;
  followMode: SheikhFollowMode;
  repeatMode: SheikhRepeatMode;
  playbackRate: number;
  error: string | null;
}

let cachedWordTrackingSlice: SheikhWordTrackingSlice | null = null;

function getSheikhWordTrackingSlice(): SheikhWordTrackingSlice {
  const s = sheikhRecitationService.getState();
  if (
    cachedWordTrackingSlice &&
    cachedWordTrackingSlice.selectedReciterId === s.selectedReciterId &&
    cachedWordTrackingSlice.isPlaying === s.isPlaying &&
    cachedWordTrackingSlice.isPaused === s.isPaused &&
    cachedWordTrackingSlice.isLoadingAudio === s.isLoadingAudio &&
    cachedWordTrackingSlice.currentSurahId === s.currentSurahId &&
    cachedWordTrackingSlice.currentAyah === s.currentAyah &&
    cachedWordTrackingSlice.activeWord?.wordKey === s.activeWord?.wordKey &&
    cachedWordTrackingSlice.syncSource === s.syncSource &&
    cachedWordTrackingSlice.followMode === s.followMode &&
    cachedWordTrackingSlice.repeatMode === s.repeatMode &&
    cachedWordTrackingSlice.playbackRate === s.playbackRate &&
    cachedWordTrackingSlice.error === s.error
  ) {
    return cachedWordTrackingSlice;
  }
  cachedWordTrackingSlice = {
    selectedReciterId: s.selectedReciterId,
    isPlaying: s.isPlaying,
    isPaused: s.isPaused,
    isLoadingAudio: s.isLoadingAudio,
    currentSurahId: s.currentSurahId,
    currentAyah: s.currentAyah,
    activeWord: s.activeWord,
    syncSource: s.syncSource,
    followMode: s.followMode,
    repeatMode: s.repeatMode,
    playbackRate: s.playbackRate,
    error: s.error,
  };
  return cachedWordTrackingSlice;
}

/**
 * High-performance selector hook for Mushaf/Tadabbur screens:
 * ignores 5.5Hz `currentTimeSec` scrubber ticks so the reader ONLY re-renders on actual word/ayah transitions!
 */
export function useSheikhWordTrackingState(): SheikhWordTrackingSlice {
  return useSyncExternalStore(
    sheikhRecitationService.subscribe,
    getSheikhWordTrackingSlice
  );
}
