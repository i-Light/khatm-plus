import {
  cacheStorage,
  createTilawa,
  prepareMicrophone,
  type LoadProgress,
  type Microphone,
  type PreparedMicrophone,
  type Tilawa,
} from '@tilawa/core/web';
import type { EngineEvent, TilawaSession } from '@tilawa/core';
import type {
  MushafPage,
  RecitationNote,
  TilawaTier,
  WordCoordinate,
} from '../types';
import { resolvePagePassages } from './mushaf';

const PRONUNCIATION_CLASSES = new Set([
  'short_vowel',
  'consonant_h_ha',
  'consonant_ain_hamza',
  'consonant_sad_sin',
  'consonant_dad_dal',
  'consonant_ta_ta',
  'consonant_qaf_kaf',
  'consonant_dhal_zay',
  'consonant_tha_sin',
  'missing_shadda',
  'madd_natural',
  'tafkheem',
  'ghunna',
  'qalqalah',
]);

const ERROR_LABELS: Record<string, string> = {
  wrong_word: 'Different word recited',
  omitted_word: 'Omitted word',
  added_word: 'Extra word added',
  skipped_passage: 'Skipped passage',
  short_vowel: 'Harakat vowel shift',
  consonant_h_ha: 'Makhraj: ه vs ح',
  consonant_ain_hamza: 'Makhraj: ع vs ء',
  consonant_sad_sin: 'Makhraj: ص vs س',
  consonant_dad_dal: 'Makhraj: ض vs د',
  consonant_ta_ta: 'Makhraj: ط vs ت',
  consonant_qaf_kaf: 'Makhraj: ق vs ك',
  consonant_dhal_zay: 'Makhraj: ذ vs ز',
  consonant_tha_sin: 'Makhraj: ث vs س',
  missing_shadda: 'Shaddah held too lightly',
  madd_natural: 'Obligatory Madd shortened',
  tafkheem: 'Tafkheem / Tarqeeq depth',
  ghunna: 'Ghunnah nasal hold missed',
  qalqalah: 'Qalqalah bounce missed',
};

let sharedTilawa: Tilawa | null = null;
let loadedTierKey: TilawaTier | null = null;
let cachedRefJson: unknown = null;

export interface CachedModelInspection {
  hasCachedModel: boolean;
  cachedTier: 'lite' | 'full' | null;
  cachedKeys: string[];
}

export async function inspectTilawaCache(): Promise<CachedModelInspection> {
  if (typeof caches === 'undefined') {
    return { hasCachedModel: false, cachedTier: null, cachedKeys: [] };
  }
  try {
    // Check both default Tilawa Cache API buckets ('tilawa' & 'tilawa-models')
    const keysA = await cacheStorage('tilawa').keys().catch(() => []);
    const keysB = await cacheStorage('tilawa-models').keys().catch(() => []);
    const allKeys = Array.from(new Set([...keysA, ...keysB]));
    const hasFull = allKeys.some((k) => k.includes('full'));
    const hasLite = allKeys.some((k) => k.includes('lite'));
    return {
      hasCachedModel: hasFull || hasLite,
      cachedTier: hasFull ? 'full' : hasLite ? 'lite' : null,
      cachedKeys: allKeys,
    };
  } catch {
    return { hasCachedModel: false, cachedTier: null, cachedKeys: [] };
  }
}

export async function clearTilawaModelCache(): Promise<void> {
  if (sharedTilawa) {
    await sharedTilawa.dispose().catch(() => {});
    sharedTilawa = null;
    loadedTierKey = null;
  }
  if (typeof caches !== 'undefined') {
    await caches.delete('tilawa').catch(() => {});
    await caches.delete('tilawa-models').catch(() => {});
  }
}

export function isTilawaLoadedInMemory(): boolean {
  return sharedTilawa !== null;
}

export { prepareMicrophone };
export type { PreparedMicrophone };

export interface InitTilawaParams {
  tier: TilawaTier;
  signal?: AbortSignal;
  onProgress?: (info: {
    stage: string;
    percent: number;
    loadedMb: number;
    totalMb: number;
    fromCache: boolean;
  }) => void;
}

export async function ensureTilawaReady(
  params: InitTilawaParams
): Promise<Tilawa> {
  if (sharedTilawa && loadedTierKey === params.tier) {
    return sharedTilawa;
  }
  if (sharedTilawa) {
    await sharedTilawa.dispose().catch(() => {});
    sharedTilawa = null;
  }

  // Load locally bundled ref-v3.json first so reference requires 0 cloud bytes
  if (!cachedRefJson) {
    params.onProgress?.({
      stage: 'reference',
      percent: 8,
      loadedMb: 0,
      totalMb: 8.1,
      fromCache: true,
    });
    const refRes = await fetch('/data/ref-v3.json', { signal: params.signal });
    if (refRes.ok) {
      cachedRefJson = await refRes.json();
    }
  }

  const expectedTotalBytes =
    params.tier === 'full' ? 68 * 1024 * 1024 : 25 * 1024 * 1024;

  const instance = await createTilawa({
    tier: params.tier,
    models: 'v3',
    // Self-hosted onnxruntime-web WASM files in /ort/ so offline boot never fails
    wasmPaths: `${window.location.origin}/ort/`,
    ...(cachedRefJson ? { reference: cachedRefJson as never } : {}),
    telemetry: false,
    signal: params.signal,
    onProgress: (p: LoadProgress) => {
      const total = p.total > 0 ? p.total : expectedTotalBytes;
      const stagePct =
        p.stage === 'model'
          ? Math.round(10 + p.fraction * 80)
          : p.stage === 'warmup'
          ? Math.round(90 + p.fraction * 10)
          : Math.round(p.fraction * 100);
      params.onProgress?.({
        stage: p.stage,
        percent: Math.min(100, Math.max(0, stagePct)),
        loadedMb: Number((p.loaded / (1024 * 1024)).toFixed(1)),
        totalMb: Number((total / (1024 * 1024)).toFixed(1)),
        fromCache: p.fromCache,
      });
    },
  });

  sharedTilawa = instance;
  loadedTierKey = params.tier;
  return instance;
}

export interface LiveSessionCallbacks {
  onTrackerState: (
    state: 'acquiring' | 'locked' | 'ambiguous' | 'lost',
    confidence: number
  ) => void;
  onActiveWord: (word: WordCoordinate, expected: WordCoordinate | null) => void;
  onNotesChange: (notes: RecitationNote[]) => void;
  onLevelDb: (db: number) => void;
  onLowConfidenceWarning: () => void;
  onPassageCompleted?: () => void;
  onError: (message: string) => void;
}

export interface ActiveReadAlongHandle {
  mode: 'mic' | 'demo';
  passageLabel: string;
  stop: () => Promise<void>;
}

export async function startMicReadAlongSession(options: {
  pageData: MushafPage;
  tier: TilawaTier;
  pronunciation: boolean;
  minConfidence: number;
  confirmMode: 'next-word' | 'delay';
  countSelfCorrections: boolean;
  prepared?: PreparedMicrophone;
  onDownloadProgress?: InitTilawaParams['onProgress'];
  callbacks: LiveSessionCallbacks;
}): Promise<ActiveReadAlongHandle> {
  const passages = resolvePagePassages(options.pageData);
  if (passages.length === 0) {
    options.prepared?.release();
    throw new Error('No verses found on this page.');
  }

  let tilawa: Tilawa;
  try {
    tilawa = await ensureTilawaReady({
      tier: options.tier,
      onProgress: options.onDownloadProgress,
    });
  } catch (err) {
    options.prepared?.release();
    throw err;
  }

  let passageIdx = 0;
  let currentSession: TilawaSession | null = null;
  let currentMic: Microphone | null = null;
  let unsub: (() => void) | null = null;
  let stopped = false;
  let lowConfStreak = 0;
  const notesMap = new Map<string, RecitationNote>();

  const startPassageAt = async (
    idx: number,
    preparedMic?: PreparedMicrophone
  ) => {
    const passage = passages[idx];
    const session = tilawa.startMemorization(passage, {
      confirm:
        options.confirmMode === 'next-word'
          ? { after: 'next-word' }
          : { after: 'delay', ms: 2500 },
      minConfidence: options.minConfidence,
      countSelfCorrections: options.countSelfCorrections,
      pronunciation: options.pronunciation,
    });
    currentSession = session;

    // Determine last word index of this passage on the page so multi-surah pages roll forward smoothly
    const lastAyahOnPassage = [...options.pageData.a]
      .reverse()
      .find((ay) => ay.s === passage.surah && ay.a === passage.toAyah);
    const lastWordCount = lastAyahOnPassage?.w.length ?? 1;

    unsub = session.subscribe((ev: EngineEvent) => {
      if (stopped) return;
      if (ev.type === 'position') {
        const top = ev.observed[0];
        const conf = top?.confidence ?? 0;
        options.callbacks.onTrackerState(ev.state, conf);

        if (ev.state === 'ambiguous' || (top && conf < 0.48)) {
          lowConfStreak++;
          if (lowConfStreak >= 4) {
            options.callbacks.onLowConfidenceWarning();
          }
        } else if (ev.state === 'locked' && conf >= 0.62) {
          lowConfStreak = 0;
        }

        if (top) {
          options.callbacks.onActiveWord(top.word, ev.expected);
          if (
            top.word.surah === passage.surah &&
            top.word.ayah === passage.toAyah &&
            top.word.word >= lastWordCount
          ) {
            if (idx + 1 < passages.length) {
              // Advance to next surah on this Mushaf page
              passageIdx = idx + 1;
              void switchPassage(passageIdx);
            } else {
              options.callbacks.onPassageCompleted?.();
            }
          }
        }
      } else if (ev.type === 'checker') {
        if (ev.state === 'confirmed' || ev.due) {
          notesMap.set(ev.id, {
            id: ev.id,
            location: ev.location,
            errorClass: ev.errorClass,
            state: ev.state === 'confirmed' ? 'confirmed' : 'due',
            isPronunciation: PRONUNCIATION_CLASSES.has(ev.errorClass),
            label: ERROR_LABELS[ev.errorClass] ?? ev.errorClass,
            expected: ev.expected,
            observed: ev.observed,
            confidence: ev.confidence,
          });
          options.callbacks.onNotesChange(Array.from(notesMap.values()));
        } else if (ev.state === 'resolved' || ev.state === 'uncertain') {
          if (ev.state === 'uncertain' && PRONUNCIATION_CLASSES.has(ev.errorClass)) {
            lowConfStreak++;
            if (lowConfStreak >= 3) {
              options.callbacks.onLowConfidenceWarning();
            }
          }
          if (notesMap.delete(ev.id)) {
            options.callbacks.onNotesChange(Array.from(notesMap.values()));
          }
        }
      }
    });

    currentMic = await tilawa.listen(session, {
      prepared: preparedMic,
      onLevel: (db) => {
        if (!stopped) options.callbacks.onLevelDb(db);
      },
      onError: (e) => {
        if (!stopped) {
          options.callbacks.onError(
            e instanceof Error ? e.message : String(e)
          );
        }
      },
    });
  };

  const switchPassage = async (nextIdx: number) => {
    unsub?.();
    unsub = null;
    const prevMic = currentMic;
    const prevSession = currentSession;
    currentMic = null;
    currentSession = null;
    await prevMic?.stop().catch(() => {});
    prevSession?.dispose();
    if (!stopped) {
      await startPassageAt(nextIdx);
    }
  };

  await startPassageAt(0, options.prepared);

  const firstP = passages[0];
  const lastP = passages[passages.length - 1];
  const passageLabel =
    firstP.surah === lastP.surah
      ? `Surah ${firstP.surah} (${firstP.fromAyah}–${firstP.toAyah})`
      : `Surah ${firstP.surah}:${firstP.fromAyah} → ${lastP.surah}:${lastP.toAyah}`;

  return {
    mode: 'mic',
    passageLabel,
    stop: async () => {
      if (stopped) return;
      stopped = true;
      unsub?.();
      unsub = null;
      await currentMic?.stop().catch(() => {});
      currentSession?.dispose();
      currentMic = null;
      currentSession = null;
    },
  };
}

/**
 * Interactive word-by-word read-along simulator for testing live word highlighting,
 * Tajweed color preservation, and gentle pronunciation feedback without live mic audio.
 */
export function startDemoReadAlongSession(options: {
  pageData: MushafPage;
  pronunciation: boolean;
  callbacks: LiveSessionCallbacks;
}): ActiveReadAlongHandle {
  const sequence: WordCoordinate[] = [];
  for (const ay of options.pageData.a) {
    for (let i = 0; i < ay.w.length; i++) {
      sequence.push({ surah: ay.s, ayah: ay.a, word: i + 1 });
    }
  }

  let idx = 0;
  let stopped = false;
  const notes: RecitationNote[] = [];

  options.callbacks.onTrackerState('acquiring', 0.74);

  const timer = setInterval(() => {
    if (stopped) return;
    if (idx >= sequence.length) {
      clearInterval(timer);
      options.callbacks.onLevelDb(-55);
      options.callbacks.onPassageCompleted?.();
      return;
    }

    const current = sequence[idx];
    const next = sequence[idx + 1] ?? null;
    const syntheticDb = -24 + Math.sin(idx * 0.9) * 8;
    options.callbacks.onLevelDb(syntheticDb);
    options.callbacks.onTrackerState('locked', 0.94);
    options.callbacks.onActiveWord(current, next);

    // Emit one gentle sample Tajweed pronunciation note mid-page if Pronunciation Mode is on
    if (options.pronunciation && idx === Math.min(7, sequence.length - 1)) {
      notes.push({
        id: `demo-pron-${current.surah}-${current.ayah}-${current.word}`,
        location: current,
        errorClass: 'ghunna',
        state: 'confirmed',
        isPronunciation: true,
        label: 'Demo: Hold Ghunnah / Madd for full count',
        confidence: 0.86,
      });
      options.callbacks.onNotesChange([...notes]);
    }

    idx++;
  }, 460);

  return {
    mode: 'demo',
    passageLabel: `Demo Read-Along • Page ${options.pageData.p}`,
    stop: async () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      options.callbacks.onLevelDb(-60);
    },
  };
}
