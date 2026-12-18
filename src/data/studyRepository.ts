export interface TafsirEditionMeta {
  id: string;
  lang: "ar" | "en";
  shortAr: string;
  shortEn: string;
  titleAr: string;
  titleEn: string;
  authorAr: string;
  authorEn: string;
  bundled: boolean;
  cdnSlug?: string;
}

export interface WbwWordEntry {
  /** 1-based word position inside the ayah */
  i: number;
  /** Uthmani Arabic word text */
  u: string;
  /** English word-by-word gloss (Quran.com WBW) */
  en: string;
  /** Arabic word explanation (Al-Siraj / Ma'ani al-Kalimat / Mufradat) */
  ar: string;
  /** Trilateral Arabic root (e.g. "رحم") */
  r: string;
  /** Relative Quran.com WBW audio path (e.g. "wbw/001_001_001.mp3") */
  aud: string;
  /** Optional classical Furuq Lughawiyyah synonym distinction */
  fq?: string;
}

export interface WbwVerseData {
  enTrans: string;
  translit: string;
  sirajAr: string;
  words: WbwWordEntry[];
}

export interface WbwSurahData {
  surah: number;
  verses: Record<string, WbwVerseData>;
}

export interface RootLexiconEntry {
  b: string;
  mEn: string;
  mAr: string;
  freq: number;
  fam: string;
  famEn: string;
  famAr: string;
  groupEn: string;
  groupAr: string;
  verses: string[];
}

export interface AyahTopicInfo {
  topicAr: string;
  categoryAr: string;
  familyAr: string;
  color: string;
  from: number;
  to: number;
}

export interface CrossQuranConnection {
  verseKey: string;
  surahId: number;
  ayah: number;
  type: "citation" | "topic" | "root";
  sourceAr?: string;
  sourceEn?: string;
  reasonAr: string;
  reasonEn: string;
  previewAr: string;
  previewEn: string;
}

export interface PropheticEraContext {
  hasSabab: boolean;
  sourceAr: string;
  sourceEn: string;
  ar: string;
  en: string;
}

export interface TadabburReflectionAr {
  quote?: string;
  text: string;
  question: string;
  scholar: string;
}

export interface LifeTodayInsight {
  reflectionsAr: TadabburReflectionAr[];
  directivesAr?: string[];
  actionsAr: string[];
  reflectionEn: string;
  actionPromptEn: string;
  focusEn: string;
}

export interface AyahInsightEntry {
  topic: AyahTopicInfo;
  connections: CrossQuranConnection[];
  prophetic: PropheticEraContext;
  lifeToday: LifeTodayInsight;
}

export interface SurahInsightsData {
  surah: number;
  verses: Record<string, AyahInsightEntry>;
}

export interface AyahInsightMeta {
  t: string;
  c: string;
  cc: number;
  s: 0 | 1;
  tc: number;
}

export interface SurahInsightsMetaData {
  surah: number;
  verses: Record<string, AyahInsightMeta>;
}

export interface SurahMacroGroupStat {
  groupEn: string;
  groupAr: string;
  coveragePct: number;
}

export interface SurahFamilyStat {
  id: string;
  nameEn: string;
  nameAr: string;
  count: number;
}

export interface SurahRoadmapItem {
  from: number;
  to: number;
  topicAr: string;
  categoryAr: string;
  familyAr?: string;
  color: string;
}

export interface SisterSurahLink {
  surahId: number;
  relationAr: string;
  relationEn: string;
  sourceAr?: string;
  sourceEn?: string;
}

export interface MushafDivisionBadge {
  id: string;
  nameAr: string;
  nameEn: string;
  sourceAr: string;
  sourceEn: string;
}

export interface SurahClusterMembership {
  id: string;
  kind: "prophetic_pair" | "sunnah_recitation" | "canonical_family";
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  sourceAr: string;
  sourceEn: string;
  memberSurahs: number[];
}

export interface InternalSurahSymmetry {
  openingFrom: number;
  openingTo: number;
  openingTopicAr: string;
  closingFrom: number;
  closingTo: number;
  closingTopicAr: string;
  synthesisAr: string;
  synthesisEn: string;
  sourceAr: string;
  sourceEn: string;
}

export interface CitationVersePair {
  fromAyah: number;
  targetAyah: number;
  sourceBookAr: string;
  sourceBookEn: string;
  direction: "outbound" | "inbound" | "mutual";
}

export interface SurahCitationBridge {
  surahId: number;
  pairCount: number;
  pairs: CitationVersePair[];
}

export interface ThematicPassageAnchor {
  myFrom: number;
  myTo: number;
  myTopicAr?: string;
  targetFrom: number;
  targetTo: number;
  targetTopicAr?: string;
  categoryAr: string;
}

export interface SurahThematicBridge {
  surahId: number;
  sharedCategoryCount: number;
  sharedCategoriesAr: string[];
  anchors: ThematicPassageAnchor[];
}

export interface SurahIntroEntry {
  surahId: number;
  nameAr: string;
  isMeccan: boolean;
  versesCount: number;
  startPage: number;
  endPage: number;
  shortInfoAr: string;
  fullInfoAr: string;
  shortInfoEn: string;
  fullInfoEn: string;
  mushafDivision?: MushafDivisionBadge;
  clusters?: SurahClusterMembership[];
  internalSymmetry?: InternalSurahSymmetry;
  maqsadAr?: string;
  maqsadEn?: string;
  prevConnectionAr?: string;
  prevConnectionEn?: string;
  nextConnectionAr?: string;
  nextConnectionEn?: string;
  keyTakeawaysAr?: string[];
  keyTakeawaysEn?: string[];
  scholarlyReflectionsAr?: TadabburReflectionAr[];
  practicalDirectivesAr?: string[];
  sisterSurahs?: SisterSurahLink[];
  citationLinks?: SurahCitationBridge[];
  thematicLinks?: SurahThematicBridge[];
  topMacroGroups: SurahMacroGroupStat[];
  topFamilies: SurahFamilyStat[];
  roadmap: SurahRoadmapItem[];
}

export type ReaderStudyMode = "mushaf" | "tadabbur";

const BASE_URL = import.meta.env.BASE_URL;
const STUDY_IDB_NAME = "quran-study-offline-v1";
const STUDY_IDB_STORE = "json_cache";

const PREF_TAFSIR_AR = "quran_study_pref_tafsir_ar";
const PREF_TAFSIR_EN = "quran_study_pref_tafsir_en";
const PREF_TAFSIR_LANG_FILTER = "quran_study_tafsir_lang_filter";
const PREF_STUDY_MODE = "quran_study_reader_mode";
const PREF_WORD_AUTO_AUDIO = "quran_study_word_auto_audio";
const PREF_AUTO_NIYYAH = "quran_study_auto_niyyah";

export const DEFAULT_TAFSIR_EDITIONS: TafsirEditionMeta[] = [
  {
    id: "ar-mukhtasar",
    lang: "ar",
    shortAr: "المختصر",
    shortEn: "Al-Mukhtasar (AR)",
    titleAr: "المختصر في تفسير القرآن الكريم",
    titleEn: "Al-Mukhtasar fi Tafsir al-Qur'an (Arabic)",
    authorAr: "مركز تفسير للدراسات القرآنية",
    authorEn: "Tafsir Center for Quranic Studies",
    bundled: true,
  },
  {
    id: "ar-muyassar",
    lang: "ar",
    shortAr: "الميسر",
    shortEn: "Al-Muyassar (AR)",
    titleAr: "التفسير الميسر",
    titleEn: "Al-Tafsir al-Muyassar (King Fahd Complex)",
    authorAr: "مجمع الملك فهد لطباعة المصحف الشريف",
    authorEn: "King Fahd Glorious Quran Printing Complex",
    bundled: true,
  },
  {
    id: "ar-saadi",
    lang: "ar",
    shortAr: "السعدي",
    shortEn: "Al-Sa'di (AR)",
    titleAr: "تيسير الكريم الرحمن (تفسير السعدي)",
    titleEn: "Tafsir As-Sa'di (Arabic)",
    authorAr: "الشيخ عبد الرحمن بن ناصر السعدي",
    authorEn: "Shaykh Abdur-Rahman ibn Nasir as-Sa'di",
    bundled: true,
  },
  {
    id: "en-mukhtasar",
    lang: "en",
    shortAr: "المختصر (EN)",
    shortEn: "Al-Mukhtasar",
    titleAr: "المختصر في التفسير (إنجليزي)",
    titleEn: "Abridged Explanation of the Qur'an (Al-Mukhtasar)",
    authorAr: "مركز تفسير للدراسات القرآنية",
    authorEn: "Tafsir Center for Quranic Studies",
    bundled: true,
  },
  {
    id: "en-saheeh",
    lang: "en",
    shortAr: "ترجمة المعاني",
    shortEn: "Sahih Intl",
    titleAr: "ترجمة معاني القرآن (صحيح إنترناشونال)",
    titleEn: "Sahih International Translation of Meanings",
    authorAr: "مركز نور الدولي",
    authorEn: "Saheeh International",
    bundled: true,
  },
  {
    id: "ar-ibn-kathir",
    lang: "ar",
    shortAr: "ابن كثير",
    shortEn: "Ibn Kathir (AR)",
    titleAr: "تفسير القرآن العظيم (ابن كثير)",
    titleEn: "Tafsir Ibn Kathir (Arabic)",
    authorAr: "الحافظ ابن كثير",
    authorEn: "Hafiz Ibn Kathir",
    bundled: false,
    cdnSlug: "ar-tafsir-ibn-kathir",
  },
  {
    id: "ar-baghawi",
    lang: "ar",
    shortAr: "البغوي",
    shortEn: "Al-Baghawi (AR)",
    titleAr: "معالم التنزيل (تفسير البغوي)",
    titleEn: "Ma'alim al-Tanzil — Tafsir al-Baghawi",
    authorAr: "الإمام محيي السنة البغوي",
    authorEn: "Imam al-Baghawi (Muhyi al-Sunnah)",
    bundled: false,
    cdnSlug: "ar-tafsir-al-baghawi",
  },
  {
    id: "ar-tabari",
    lang: "ar",
    shortAr: "الطبري",
    shortEn: "Al-Tabari (AR)",
    titleAr: "جامع البيان (تفسير الطبري)",
    titleEn: "Jami' al-Bayan — Tafsir al-Tabari",
    authorAr: "الإمام ابن جرير الطبري",
    authorEn: "Imam Ibn Jarir al-Tabari",
    bundled: false,
    cdnSlug: "ar-tafsir-al-tabari",
  },
  {
    id: "en-ibn-kathir",
    lang: "en",
    shortAr: "ابن كثير (EN)",
    shortEn: "Ibn Kathir",
    titleAr: "مختصر تفسير ابن كثير المحقق (إنجليزي)",
    titleEn: "Tafsir Ibn Kathir (Darussalam Authenticated Abridgment)",
    authorAr: "الحافظ ابن كثير (دار السلام)",
    authorEn: "Hafiz Ibn Kathir (Darussalam)",
    bundled: false,
    cdnSlug: "en-tafisr-ibn-kathir",
  },
];

const TAFSIR_CDN_BASE =
  "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@v1.2.3/tafsir";

function pad3(n: number): string {
  return String(n).padStart(3, "0");
}

export function getQuranComWordAudioUrl(
  surahId: number,
  verseNumber: number,
  wordIndex: number
): string {
  return `https://audio.qurancdn.com/wbw/${pad3(surahId)}_${pad3(verseNumber)}_${pad3(wordIndex)}.mp3`;
}

let studyIdbPromise: Promise<IDBDatabase | null> | null = null;

function openStudyIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (studyIdbPromise) return studyIdbPromise;
  studyIdbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(STUDY_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STUDY_IDB_STORE)) {
          db.createObjectStore(STUDY_IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          studyIdbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          studyIdbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        studyIdbPromise = null;
        resolve(null);
      };
    } catch {
      studyIdbPromise = null;
      resolve(null);
    }
  });
  return studyIdbPromise;
}

async function idbGetJson<T>(key: string): Promise<T | null> {
  const db = await openStudyIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STUDY_IDB_STORE, "readonly");
      const req = tx.objectStore(STUDY_IDB_STORE).get(key);
      req.onsuccess = () => {
        resolve((req.result as T) ?? null);
      };
      req.onerror = () => {
        resolve(null);
      };
    } catch {
      studyIdbPromise = null;
      resolve(null);
    }
  });
}

async function idbPutJson<T>(key: string, val: T): Promise<void> {
  const db = await openStudyIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STUDY_IDB_STORE, "readwrite");
      tx.objectStore(STUDY_IDB_STORE).put(val, key);
      tx.oncomplete = () => {
        resolve();
      };
      tx.onerror = () => {
        resolve();
      };
    } catch {
      studyIdbPromise = null;
      resolve();
    }
  });
}

const EASTERN_DIGIT_RE = /[\u0660-\u0669\u06F0-\u06F9]/;

function normalizeToWesternNumerals(raw: string): string {
  if (!EASTERN_DIGIT_RE.test(raw)) return raw;
  return raw.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const cp = ch.charCodeAt(0);
    return String(cp >= 0x06f0 ? cp - 0x06f0 : cp - 0x0660);
  });
}

function stripHtmlTags(raw: string): string {
  return normalizeToWesternNumerals(
    raw
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

class StudyRepository {
  private tafsirCache = new Map<string, Record<string, string>>();
  private tafsirPromises = new Map<string, Promise<Record<string, string>>>();

  private wbwCache = new Map<number, WbwSurahData>();
  private wbwPromises = new Map<number, Promise<WbwSurahData | null>>();

  private insightsCache = new Map<number, SurahInsightsData>();
  private insightsPromises = new Map<
    number,
    Promise<SurahInsightsData | null>
  >();

  private insightsMetaCache = new Map<number, SurahInsightsMetaData>();
  private insightsMetaPromises = new Map<
    number,
    Promise<SurahInsightsMetaData | null>
  >();

  private rootsCache: Record<string, RootLexiconEntry> | null = null;
  private rootsPromise: Promise<Record<string, RootLexiconEntry>> | null = null;

  private introsCache: Map<number, SurahIntroEntry> | null = null;
  private introsPromise: Promise<Map<number, SurahIntroEntry>> | null = null;
  private singleIntroCache = new Map<number, SurahIntroEntry>();
  private singleIntroPromises = new Map<number, Promise<SurahIntroEntry | null>>();

  getEditions(): TafsirEditionMeta[] {
    return DEFAULT_TAFSIR_EDITIONS;
  }

  getEditionsForFilter(
    filter: "ar" | "en" | "all",
    isArabicUi: boolean
  ): TafsirEditionMeta[] {
    if (filter === "ar") {
      return DEFAULT_TAFSIR_EDITIONS.filter((e) => e.lang === "ar");
    }
    if (filter === "en") {
      return DEFAULT_TAFSIR_EDITIONS.filter((e) => e.lang === "en");
    }
    // In "all", prioritize the active UI language first
    const primary = isArabicUi ? "ar" : "en";
    return [
      ...DEFAULT_TAFSIR_EDITIONS.filter((e) => e.lang === primary),
      ...DEFAULT_TAFSIR_EDITIONS.filter((e) => e.lang !== primary),
    ];
  }

  async loadSurahTafsir(
    surahId: number,
    editionId: string
  ): Promise<Record<string, string>> {
    const key = `${editionId}:${surahId}`;
    const mem = this.tafsirCache.get(key);
    if (mem) return mem;
    const pending = this.tafsirPromises.get(key);
    if (pending) return pending;

    const meta =
      DEFAULT_TAFSIR_EDITIONS.find((e) => e.id === editionId) ??
      DEFAULT_TAFSIR_EDITIONS[0];

    const p = (async () => {
      if (meta.bundled) {
        if (meta.id === "ar-saadi") {
          try {
            const optResp = await fetch(
              `${BASE_URL}assets/study/tafsir-opt/ar-saadi/s${pad3(surahId)}.json`
            );
            if (optResp.ok) {
              const optDoc = (await optResp.json()) as {
                t?: string[];
                m?: Record<string, number>;
              };
              const texts = Array.isArray(optDoc.t) ? optDoc.t : [];
              const mapping = optDoc.m ?? {};
              const ayahs: Record<string, string> = {};
              for (const [k, idx] of Object.entries(mapping)) {
                ayahs[k] = texts[idx] ?? "";
              }
              this.tafsirCache.set(key, ayahs);
              return ayahs;
            }
          } catch {
            // fall through to unchunked file
          }
        }

        const resp = await fetch(
          `${BASE_URL}assets/study/tafsir/${meta.id}/s${pad3(surahId)}.json`
        );
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const doc = (await resp.json()) as {
          ayahs?: Record<string, string>;
        };
        const rawAyahs = doc.ayahs ?? {};
        const ayahs: Record<string, string> = {};
        for (const [k, val] of Object.entries(rawAyahs)) {
          const s = String(val ?? "");
          ayahs[k] = normalizeToWesternNumerals(s);
        }
        this.tafsirCache.set(key, ayahs);
        return ayahs;
      }

      // Check IndexedDB cache first for non-bundled editions (Ibn Kathir / Al-Baghawi / Al-Tabari)
      const idbKey = `tafsir:${key}`;
      const cached = await idbGetJson<Record<string, string>>(idbKey);
      if (cached) {
        const normalizedCached: Record<string, string> = {};
        for (const [k, val] of Object.entries(cached)) {
          normalizedCached[k] = normalizeToWesternNumerals(String(val ?? ""));
        }
        this.tafsirCache.set(key, normalizedCached);
        return normalizedCached;
      }

      const slug = meta.cdnSlug ?? meta.id;
      const resp = await fetch(`${TAFSIR_CDN_BASE}/${slug}/${surahId}.json`);
      if (!resp.ok) {
        throw new Error(`Offline — connect once to cache ${meta.shortEn}`);
      }
      const doc = (await resp.json()) as {
        ayahs?: Array<{ ayah: number; text: string }> | Record<string, string>;
      };
      const out: Record<string, string> = {};
      if (Array.isArray(doc.ayahs)) {
        for (const row of doc.ayahs) {
          if (row && row.ayah && row.text) {
            out[String(row.ayah)] = stripHtmlTags(row.text);
          }
        }
      } else if (doc.ayahs && typeof doc.ayahs === "object") {
        for (const [k, v] of Object.entries(doc.ayahs)) {
          out[k] = stripHtmlTags(String(v ?? ""));
        }
      }
      this.tafsirCache.set(key, out);
      void idbPutJson(idbKey, out);
      return out;
    })().finally(() => {
      this.tafsirPromises.delete(key);
    });

    this.tafsirPromises.set(key, p);
    return p;
  }

  async loadSurahWbw(surahId: number): Promise<WbwSurahData | null> {
    const mem = this.wbwCache.get(surahId);
    if (mem) return mem;
    const pending = this.wbwPromises.get(surahId);
    if (pending) return pending;

    const p = (async () => {
      try {
        const resp = await fetch(
          `${BASE_URL}assets/study/wbw/s${pad3(surahId)}.json`
        );
        if (!resp.ok) return null;
        const doc = (await resp.json()) as WbwSurahData;
        this.wbwCache.set(surahId, doc);
        return doc;
      } catch {
        return null;
      }
    })().finally(() => {
      this.wbwPromises.delete(surahId);
    });

    this.wbwPromises.set(surahId, p);
    return p;
  }

  async loadSurahInsightsMeta(
    surahId: number
  ): Promise<SurahInsightsMetaData | null> {
    const full = this.insightsCache.get(surahId);
    if (full) {
      const verses: Record<string, AyahInsightMeta> = {};
      for (const [k, entry] of Object.entries(full.verses)) {
        const lt = entry.lifeToday;
        verses[k] = {
          t: entry.topic?.topicAr ?? "",
          c: entry.topic?.color ?? "",
          cc: entry.connections?.length ?? 0,
          s: entry.prophetic?.hasSabab ? 1 : 0,
          tc:
            (lt?.reflectionsAr?.length ?? 0) +
            (lt?.directivesAr?.length ?? 0) +
            (lt?.actionsAr?.length ?? 0),
        };
      }
      const derived: SurahInsightsMetaData = { surah: surahId, verses };
      this.insightsMetaCache.set(surahId, derived);
      return derived;
    }

    const mem = this.insightsMetaCache.get(surahId);
    if (mem) return mem;
    const pending = this.insightsMetaPromises.get(surahId);
    if (pending) return pending;

    const p = (async () => {
      try {
        const resp = await fetch(
          `${BASE_URL}assets/study/insights-meta/s${pad3(surahId)}.json`
        );
        if (!resp.ok) return null;
        const doc = (await resp.json()) as SurahInsightsMetaData;
        this.insightsMetaCache.set(surahId, doc);
        return doc;
      } catch {
        return null;
      }
    })().finally(() => {
      this.insightsMetaPromises.delete(surahId);
    });

    this.insightsMetaPromises.set(surahId, p);
    return p;
  }

  async loadSurahInsights(surahId: number): Promise<SurahInsightsData | null> {
    const mem = this.insightsCache.get(surahId);
    if (mem) return mem;
    const pending = this.insightsPromises.get(surahId);
    if (pending) return pending;

    const p = (async () => {
      try {
        const resp = await fetch(
          `${BASE_URL}assets/study/insights/s${pad3(surahId)}.json`
        );
        if (!resp.ok) return null;
        const doc = (await resp.json()) as SurahInsightsData;
        this.insightsCache.set(surahId, doc);
        return doc;
      } catch {
        return null;
      }
    })().finally(() => {
      this.insightsPromises.delete(surahId);
    });

    this.insightsPromises.set(surahId, p);
    return p;
  }

  async loadRootsLexicon(): Promise<Record<string, RootLexiconEntry>> {
    if (this.rootsCache) return this.rootsCache;
    if (this.rootsPromise) return this.rootsPromise;

    this.rootsPromise = (async () => {
      try {
        const resp = await fetch(`${BASE_URL}assets/study/roots-lexicon.json`);
        if (!resp.ok) return {};
        const doc = (await resp.json()) as Record<string, RootLexiconEntry>;
        this.rootsCache = doc;
        return doc;
      } catch {
        return {};
      }
    })().finally(() => {
      this.rootsPromise = null;
    });

    return this.rootsPromise;
  }

  async loadSurahIntros(): Promise<Map<number, SurahIntroEntry>> {
    if (this.introsCache) return this.introsCache;
    if (this.introsPromise) return this.introsPromise;

    this.introsPromise = (async () => {
      const map = new Map<number, SurahIntroEntry>();
      try {
        // Prefer enriched surah-intros.json, falling back to surah-intros-base.json
        let resp = await fetch(`${BASE_URL}assets/study/surah-intros.json`);
        if (!resp.ok) {
          resp = await fetch(`${BASE_URL}assets/study/surah-intros-base.json`);
        }
        if (resp.ok) {
          const doc = (await resp.json()) as { surahs?: SurahIntroEntry[] };
          for (const entry of doc.surahs ?? []) {
            map.set(entry.surahId, entry);
          }
          // Hydrate omitted anchor topic titles directly from in-memory roadmaps
          for (const entry of map.values()) {
            for (const tLink of entry.thematicLinks ?? []) {
              const targetEntry = map.get(tLink.surahId);
              for (const anc of tLink.anchors ?? []) {
                if (!anc.myTopicAr) {
                  anc.myTopicAr = entry.roadmap.find((r) => r.from === anc.myFrom)?.topicAr;
                }
                if (!anc.targetTopicAr && targetEntry) {
                  anc.targetTopicAr = targetEntry.roadmap.find((r) => r.from === anc.targetFrom)?.topicAr;
                }
              }
            }
          }
        }
      } catch {
        // ignore
      }
      this.introsCache = map;
      return map;
    })().finally(() => {
      this.introsPromise = null;
    });

    return this.introsPromise;
  }

  async getSurahIntro(surahId: number): Promise<SurahIntroEntry | null> {
    const bulk = this.introsCache?.get(surahId);
    if (bulk) return bulk;
    const single = this.singleIntroCache.get(surahId);
    if (single) return single;

    const pending = this.singleIntroPromises.get(surahId);
    if (pending) return pending;

    const p = (async () => {
      try {
        const resp = await fetch(
          `${BASE_URL}assets/study/intros/s${pad3(surahId)}.json`
        );
        if (resp.ok) {
          const entry = (await resp.json()) as SurahIntroEntry;
          this.singleIntroCache.set(surahId, entry);
          return entry;
        }
      } catch {
        // fall through to bulk intros
      }
      const map = await this.loadSurahIntros();
      return map.get(surahId) ?? null;
    })().finally(() => {
      this.singleIntroPromises.delete(surahId);
    });

    this.singleIntroPromises.set(surahId, p);
    return p;
  }

  getSurahIntroSync(surahId: number): SurahIntroEntry | null {
    return (
      this.singleIntroCache.get(surahId) ??
      this.introsCache?.get(surahId) ??
      null
    );
  }

  getPreferredTafsirEdition(isArabicUi: boolean): string {
    try {
      const key = isArabicUi ? PREF_TAFSIR_AR : PREF_TAFSIR_EN;
      const saved = localStorage.getItem(key);
      if (
        saved &&
        DEFAULT_TAFSIR_EDITIONS.some((e) => e.id === saved)
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return isArabicUi ? "ar-mukhtasar" : "en-mukhtasar";
  }

  savePreferredTafsirEdition(editionId: string, isArabicUi: boolean): void {
    try {
      const key = isArabicUi ? PREF_TAFSIR_AR : PREF_TAFSIR_EN;
      localStorage.setItem(key, editionId);
    } catch {
      // ignore
    }
  }

  getTafsirLangFilter(isArabicUi: boolean): "ar" | "en" | "all" {
    try {
      const saved = localStorage.getItem(PREF_TAFSIR_LANG_FILTER);
      if (saved === "ar" || saved === "en" || saved === "all") return saved;
    } catch {
      // ignore
    }
    return isArabicUi ? "ar" : "all";
  }

  saveTafsirLangFilter(filter: "ar" | "en" | "all"): void {
    try {
      localStorage.setItem(PREF_TAFSIR_LANG_FILTER, filter);
    } catch {
      // ignore
    }
  }

  getReaderStudyMode(): ReaderStudyMode {
    try {
      const saved = localStorage.getItem(PREF_STUDY_MODE);
      if (saved === "mushaf" || saved === "tadabbur") return saved;
    } catch {
      // ignore
    }
    return "tadabbur";
  }

  saveReaderStudyMode(mode: ReaderStudyMode): void {
    try {
      localStorage.setItem(PREF_STUDY_MODE, mode);
    } catch {
      // ignore
    }
  }

  getWordTapAutoAudio(): boolean {
    try {
      const saved = localStorage.getItem(PREF_WORD_AUTO_AUDIO);
      if (saved !== null) return saved === "true";
    } catch {
      // ignore
    }
    return true;
  }

  saveWordTapAutoAudio(enabled: boolean): void {
    try {
      localStorage.setItem(PREF_WORD_AUTO_AUDIO, String(enabled));
    } catch {
      // ignore
    }
  }

  getAutoShowNiyyahOnWird(): boolean {
    try {
      const saved = localStorage.getItem(PREF_AUTO_NIYYAH);
      if (saved !== null) return saved === "true";
    } catch {
      // ignore
    }
    return false;
  }

  saveAutoShowNiyyahOnWird(enabled: boolean): void {
    try {
      localStorage.setItem(PREF_AUTO_NIYYAH, String(enabled));
    } catch {
      // ignore
    }
  }
}

export const studyRepo = new StudyRepository();
