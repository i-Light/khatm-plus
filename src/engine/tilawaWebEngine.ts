import { useSyncExternalStore } from "react";
import type { OrtModule } from "./tilawa-core/runtime/ort";
import type { InferenceBackend, LoadedModel } from "./tilawa-core/runtime/model";
import type { WordVerifier, WordVerifierSpec } from "./tilawa-core/runtime/word-verifier";
import type { TilawaSession } from "./tilawa-core/session";
import type {
  createEngine as CreateEngineFn,
  MaddDetail,
} from "./tilawa-core/index";
import type {
  EngineEvent,
  ReferenceIndex,
} from "./tilawa-core/engine/index";
import type { RecitationGuard as RecitationGuardType } from "./recitation-guard";
import type {
  TilawaWorkerInitResult,
  TilawaWorkerMessage,
  TilawaWorkerRequest,
} from "./tilawaWorkerProtocol";
import {
  classifyTilawaMistake,
  describeTilawaMistake,
  getMistakeCategoryPalette,
  getMistakeHighlightPriority,
  getTilawaMistakeShortLabel,
  isTajweedOrPronunciationMistake,
  type TilawaMistakeCategory,
  type TilawaMistakeDescription,
} from "./tilawaMistakeGuide";

export {
  classifyTilawaMistake,
  describeTilawaMistake,
  getMistakeCategoryPalette,
  getMistakeHighlightPriority,
  getTilawaMistakeShortLabel,
  isTajweedOrPronunciationMistake,
  type TilawaMistakeCategory,
  type TilawaMistakeDescription,
};

interface TilawaRuntimeModules {
  ort: typeof import("onnxruntime-web/wasm");
  createEngine: typeof import("./tilawa-core/index").createEngine;
  loadReferenceIndex: typeof import("./tilawa-core/index").loadReferenceIndex;
  MODEL_REGISTRY: typeof import("./tilawa-core/registry").MODEL_REGISTRY;
  BUNDLED_PHRASES: typeof import("./tilawa-core/tilawa").BUNDLED_PHRASES;
  Resampler: typeof import("./tilawa-core/runtime/audio").Resampler;
  ortBackend: typeof import("./tilawa-core/runtime/ort").ortBackend;
  createWordVerifier: typeof import("./tilawa-core/runtime/word-verifier").createWordVerifier;
  RecitationGuard: typeof import("./recitation-guard").RecitationGuard;
}

type ResamplerConstructor = typeof import("./tilawa-core/runtime/audio").Resampler;
let audioResamplerPromise: Promise<ResamplerConstructor> | null = null;

function loadAudioResampler(): Promise<ResamplerConstructor> {
  if (!audioResamplerPromise) {
    audioResamplerPromise = import("./tilawa-core/runtime/audio")
      .then((m) => m.Resampler)
      .catch((err) => {
        audioResamplerPromise = null;
        throw err;
      });
  }
  return audioResamplerPromise;
}

let tilawaRuntimePromise: Promise<TilawaRuntimeModules> | null = null;

function loadTilawaRuntime(): Promise<TilawaRuntimeModules> {
  if (!tilawaRuntimePromise) {
    tilawaRuntimePromise = Promise.all([
      import("onnxruntime-web/wasm"),
      import("./tilawa-core/index"),
      import("./tilawa-core/registry"),
      import("./tilawa-core/tilawa"),
      import("./tilawa-core/runtime/audio"),
      import("./tilawa-core/runtime/ort"),
      import("./tilawa-core/runtime/word-verifier"),
      import("./recitation-guard"),
    ])
      .then(
        ([
          ort,
          core,
          registry,
          tilawa,
          audio,
          ortMod,
          verifierMod,
          guardMod,
        ]) => ({
          ort,
          createEngine: core.createEngine,
          loadReferenceIndex: core.loadReferenceIndex,
          MODEL_REGISTRY: registry.MODEL_REGISTRY,
          BUNDLED_PHRASES: tilawa.BUNDLED_PHRASES,
          Resampler: audio.Resampler,
          ortBackend: ortMod.ortBackend,
          createWordVerifier: verifierMod.createWordVerifier,
          RecitationGuard: guardMod.RecitationGuard,
        })
      )
      .catch((err) => {
        tilawaRuntimePromise = null;
        throw err;
      });
  }
  return tilawaRuntimePromise;
}

export interface TilawaWordPosition {
  surah: number;
  ayah: number;
  word: number;
  confidence: number;
  timestampMs: number;
  wordKey: string;
  provisional?: boolean;
}

export interface TilawaMistake {
  id: string;
  errorClass: string;
  category: TilawaMistakeCategory;
  surah: number;
  ayah: number;
  word: number;
  endAyah: number;
  endWord: number;
  isConfirmed: boolean;
  timestampMs: number;
  wordKey: string;
  isSkip: boolean;
  expected?: string;
  observed?: string;
  madd?: MaddDetail;
}

export type TilawaModelTierId = "lite" | "full";

export interface TilawaPriorAyahRange {
  from: { surah: number; ayah: number };
  to: { surah: number; ayah: number };
}

export interface TilawaListeningContext {
  surahId: number;
  anchorAyah: number;
  fromAyah?: number;
  toAyah?: number;
  /** Allowed Surahs on screen (multi-Surah Wird + next peek page + next Surah); null allows all 114 Surahs */
  allowedSurahs?: number[] | null;
  /** Multi-Surah or page ranges visible to the reader for instant acquisition bonus */
  priorRanges?: TilawaPriorAyahRange[];
  /** When true, reciting any Surah outside the current screen jumps smoothly to that Surah */
  allowFreeJump?: boolean;
  /** Only true when caller explicitly requires rigid start-at-fromAyah memorization grading */
  strictDeclaredPassage?: boolean;
}

export type TilawaAudioInputMode = "mic" | "mic+system" | "system";

export interface TilawaMicDeviceOption {
  deviceId: string;
  label: string;
}

export function isSystemAudioCaptureSupported(): boolean {
  if (typeof navigator === "undefined" || !navigator.mediaDevices) {
    return false;
  }
  if (typeof navigator.mediaDevices.getDisplayMedia !== "function") {
    return false;
  }
  if (
    typeof navigator.userAgent === "string" &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  ) {
    return false;
  }
  return true;
}

export const DEFAULT_TILAWA_MODEL_TIER: TilawaModelTierId = "full";

const AUDIO_INPUT_MODE_STORAGE_KEY = "khatm_tilawa_audio_input_mode_v1";
const MIC_DEVICE_ID_STORAGE_KEY = "khatm_tilawa_mic_device_id_v1";
const TAJWEED_MISTAKES_STORAGE_KEY = "voice_tajweed_enabled";
const PREFERRED_MODEL_TIER_STORAGE_KEY = "khatm_tilawa_preferred_tier_v1";

function loadSavedPreferredModelTier(): TilawaModelTierId {
  try {
    const raw = globalThis.localStorage?.getItem(PREFERRED_MODEL_TIER_STORAGE_KEY);
    if (raw === "lite" || raw === "full") return raw;
  } catch {
    // ignore
  }
  return DEFAULT_TILAWA_MODEL_TIER;
}

function loadSavedTajweedMistakesEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(TAJWEED_MISTAKES_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

function loadSavedAudioInputMode(): TilawaAudioInputMode {
  try {
    const raw = globalThis.localStorage?.getItem(AUDIO_INPUT_MODE_STORAGE_KEY);
    if (raw === "mic+system" || raw === "system") {
      return isSystemAudioCaptureSupported() ? raw : "mic";
    }
  } catch {
    // ignore
  }
  return "mic";
}

function loadSavedMicDeviceId(): string {
  try {
    return globalThis.localStorage?.getItem(MIC_DEVICE_ID_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function isArabicDocumentUi(): boolean {
  if (typeof document === "undefined") return true;
  const dir = document.documentElement?.getAttribute("dir") ?? "";
  const lang = document.documentElement?.getAttribute("lang") ?? "";
  return dir === "rtl" || lang.startsWith("ar");
}

export interface TilawaUiState {
  isModelDownloaded: boolean;
  preferredTier: TilawaModelTierId;
  cachedTier: TilawaModelTierId | null;
  isWordVerifierReady: boolean;
  tajweedMistakesEnabled: boolean;
  isDownloadingModel: boolean;
  downloadingTier: TilawaModelTierId | null;
  downloadProgress: number;
  downloadError: string | null;
  isWarmReady: boolean;
  isInitializing: boolean;
  isListening: boolean;
  isFreeMode: boolean;
  audioInputMode: TilawaAudioInputMode;
  activeCaptureMode: TilawaAudioInputMode | null;
  selectedMicDeviceId: string;
  systemAudioSupported: boolean;
  trackingState: string;
  micLevel: number;
  activeWord: TilawaWordPosition | null;
  lastHoldOrLossMs: number;
  mistakes: TilawaMistake[];
  latestAlert: TilawaMistake | null;
  engineError: string | null;
}

interface ModelBinarySpec {
  localUrl: string;
  urls: string[];
  legacyCacheKey: string;
  idbKey: string;
  bytes: number;
  minValidBytes: number;
  sha256: string;
}

const MODEL_SPECS: Record<TilawaModelTierId, ModelBinarySpec> = {
  lite: {
    localUrl: `${import.meta.env.BASE_URL}model/tilawa-v3-lite-c16-l256-int8-v1.onnx`,
    urls: [
      `${import.meta.env.BASE_URL}model/tilawa-v3-lite-c16-l256-int8-v1.onnx`,
      "https://tilawa.dev/v3/models/tilawa-v3-lite-c16-l256-int8/1/model.onnx",
    ],
    legacyCacheKey: "https://tilawa.models/tilawa-v3-lite-c16-l256-int8-v1.onnx",
    idbKey: "tilawa-v3-lite-c16-l256-int8-v1.onnx",
    bytes: 24_869_045,
    minValidBytes: 10_000_000,
    sha256: "532f6195f75e4801ce4f99797de891debc5dc6bde27d9cfc4d9a8ab87409533a",
  },
  full: {
    localUrl: `${import.meta.env.BASE_URL}model/tilawa-v3-full-c16-l256-int8-v1.onnx`,
    urls: [
      `${import.meta.env.BASE_URL}model/tilawa-v3-full-c16-l256-int8-v1.onnx`,
      "https://tilawa.dev/v3/models/tilawa-v3-full-c16-l256-int8/1/model.onnx",
    ],
    legacyCacheKey: "https://tilawa.models/tilawa-v3-full-c16-l256-int8-v1.onnx",
    idbKey: "tilawa-v3-full-c16-l256-int8-v1.onnx",
    bytes: 68_114_094,
    minValidBytes: 10_000_000,
    sha256: "411d8e8b2767953c456bb0fe1daa937b7de8631f8e88e8fbed647c3b09c4f6b0",
  },
};

const VERIFIER_SPEC: ModelBinarySpec = {
  localUrl: `${import.meta.env.BASE_URL}model/tilawa-v5-word-microscope-int8-v1.onnx`,
  urls: [
    `${import.meta.env.BASE_URL}model/tilawa-v5-word-microscope-int8-v1.onnx`,
    "https://tilawa.dev/v3/models/tilawa-v5-word-microscope-int8/1/model.onnx",
  ],
  legacyCacheKey: "https://tilawa.models/tilawa-v5-word-microscope-int8-v1.onnx",
  idbKey: "tilawa-v5-word-microscope-int8-v1.onnx",
  bytes: 2_293_351,
  minValidBytes: 1_000_000,
  sha256: "419d9d508b8898e015043e64611961d63cbcee956f963f965b62f63827058013",
};

const OBSOLETE_V2_IDB_KEYS = [
  "tilawa-v2-lite-c16-l128-int8-v1.onnx",
  "tilawa-v2-full-c16-l128-int8-v1.onnx",
  "https://tilawa.models/tilawa-v2-lite-c16-l128-int8-v1.onnx",
  "https://tilawa.models/tilawa-v2-full-c16-l128-int8-v1.onnx",
];

const CACHE_NAME = "tilawa-models-v3";
const OBSOLETE_CACHE_NAMES = ["tilawa-models-v2", "tilawa-models-v1"] as const;
const IDB_NAME = "tilawa-models-idb";
const IDB_STORE = "models";
const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 320; // 20 ms at 16 kHz (2 fbank frames) — triggers Zipformer windows immediately with zero 80 ms buffering delay
const MAX_DRAIN_SAMPLES = 6400; // Coalesce up to 400 ms in one worker transfer while an inference window is in flight
const MAX_BACKLOG_SAMPLES = 32000; // Cap backlog at 2.0 s so latency never snowballs on slower phones
const LIVE_ACQUIRE_MS = 200;
const CALIBRATED_MIN_CONFIDENCE = 0.6;

export function isLoopbackHost(hostname?: string): boolean {
  const h =
    hostname ??
    (typeof window !== "undefined" && window.location
      ? window.location.hostname
      : "");
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
}

function getSameOriginCacheUrlForIdbKey(idbKey: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://tilawa.local";
  return `${origin}${import.meta.env.BASE_URL}__tilawa_cached_models/${idbKey}`;
}

function getSameOriginCacheUrl(tierId: TilawaModelTierId): string {
  return getSameOriginCacheUrlForIdbKey(MODEL_SPECS[tierId].idbKey);
}

const WORKLET_CODE = `
registerProcessor("tilawa-tap", class extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0]) return true;
    if (input.length === 1) {
      this.port.postMessage(input[0].slice(0));
      return true;
    }
    const len = input[0].length;
    const mono = new Float32Array(len);
    const scale = 1 / input.length;
    for (let c = 0; c < input.length; c++) {
      const ch = input[c];
      if (!ch) continue;
      for (let i = 0; i < len; i++) {
        mono[i] += ch[i] * scale;
      }
    }
    this.port.postMessage(mono);
    return true;
  }
});
`;

// Pure-JS SHA-256 fallback so plain HTTP LAN IPs (where crypto.subtle is undefined) never crash!
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256PureJs(data: Uint8Array): string {
  let h0 = 0x6a09e667,
    h1 = 0xbb67ae85,
    h2 = 0x3c6ef372,
    h3 = 0xa54ff53a,
    h4 = 0x510e527f,
    h5 = 0x9b05688c,
    h6 = 0x1f83d9ab,
    h7 = 0x5be0cd19;

  const len = data.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const paddedLen = ((len + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, bitLenHi, false);
  dv.setUint32(paddedLen - 4, bitLenLo, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const y = w[i - 2];
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
    try {
      const copy =
        bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
          ? (bytes.buffer as ArrayBuffer)
          : bytes.slice().buffer;
      const hashBuf = await crypto.subtle.digest("SHA-256", copy);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // fall through to pure JS
    }
  }
  return sha256PureJs(bytes);
}

// IndexedDB storage (works across both HTTPS and plain HTTP LAN IPs, survives SW cache rotations)
function openModelIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetBytes(
  keys: string[],
  minBytes = 1_000_000
): Promise<Uint8Array | null> {
  const db = await openModelIdb();
  if (!db) return null;
  try {
    for (const key of keys) {
      const found = await new Promise<Uint8Array | null>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, "readonly");
          const req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = () => {
            const res = req.result;
            if (res instanceof Uint8Array && res.byteLength >= minBytes) {
              resolve(res);
            } else if (res instanceof ArrayBuffer && res.byteLength >= minBytes) {
              resolve(new Uint8Array(res));
            } else {
              resolve(null);
            }
          };
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (found) {
        db.close();
        return found;
      }
    }
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
  return null;
}

async function idbPutBytes(key: string, bytes: Uint8Array): Promise<boolean> {
  const db = await openModelIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(bytes, key);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbHasAnyKey(keys: string[]): Promise<boolean> {
  const db = await openModelIdb();
  if (!db) return false;
  try {
    for (const key of keys) {
      const exists = await new Promise<boolean>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE, "readonly");
          const req = tx.objectStore(IDB_STORE).getKey(key);
          req.onsuccess = () => resolve(req.result !== undefined);
          req.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
      if (exists) {
        db.close();
        return true;
      }
    }
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
  return false;
}

async function idbDeleteKeys(keys: string[]): Promise<void> {
  const db = await openModelIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      for (const k of keys) store.delete(k);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function warmupBackend(
  backend: InferenceBackend,
  manifest: LoadedModel["manifest"]
) {
  const feeds: Parameters<InferenceBackend["run"]>[0] = {
    x: {
      type: "float32",
      data: new Float32Array(manifest.window * manifest.fbank.mels).fill(
        manifest.fbank.padValue
      ),
      dims: [1, manifest.window, manifest.fbank.mels],
    },
  };
  for (const s of manifest.states) {
    const n = s.shape.reduce((a, b) => a * b, 1);
    feeds[s.name] = {
      type: s.dtype,
      data: s.dtype === "int64" ? new BigInt64Array(n) : new Float32Array(n),
      dims: s.shape,
    };
  }
  await backend.run(feeds);
}

async function warmupWordVerifierBackend(backend: InferenceBackend) {
  await backend.run({
    fbank: {
      type: "float32",
      data: new Float32Array(20 * 80),
      dims: [1, 20, 80],
    },
    lengths: {
      type: "int64",
      data: BigInt64Array.from([20n]),
      dims: [1],
    },
  });
}

let purgedObsoleteV2Once = false;
async function purgeObsoleteV2StorageOnce(): Promise<void> {
  if (purgedObsoleteV2Once) return;
  purgedObsoleteV2Once = true;
  const tasks: Promise<unknown>[] = [idbDeleteKeys(OBSOLETE_V2_IDB_KEYS)];
  if (typeof caches !== "undefined") {
    for (const oldCache of OBSOLETE_CACHE_NAMES) {
      tasks.push(caches.delete(oldCache).catch(() => false));
    }
  }
  await Promise.allSettled(tasks);
}

interface GestureAudioHandle {
  micStream: MediaStream | null;
  systemStream: MediaStream | null;
  mode: TilawaAudioInputMode;
  micDeviceId: string;
  ctx: AudioContext;
}

type DiskModelKey = TilawaModelTierId | "verifier";

export class TilawaWebEngine {
  private _state: TilawaUiState = {
    isModelDownloaded: false,
    preferredTier: loadSavedPreferredModelTier(),
    cachedTier: null,
    isWordVerifierReady: false,
    tajweedMistakesEnabled: loadSavedTajweedMistakesEnabled(),
    isDownloadingModel: false,
    downloadingTier: null,
    downloadProgress: 0,
    downloadError: null,
    isWarmReady: false,
    isInitializing: false,
    isListening: false,
    isFreeMode: false,
    audioInputMode: loadSavedAudioInputMode(),
    activeCaptureMode: null,
    selectedMicDeviceId: loadSavedMicDeviceId(),
    systemAudioSupported: isSystemAudioCaptureSupported(),
    trackingState: "idle",
    micLevel: 0,
    activeWord: null,
    lastHoldOrLossMs: 0,
    mistakes: [],
    latestAlert: null,
    engineError: null,
  };

  private listeners = new Set<() => void>();
  private downloadAbort: AbortController | null = null;
  private memoryModel: { bytes: Uint8Array; tierId: TilawaModelTierId } | null =
    null;
  private memoryVerifierBytes: Uint8Array | null = null;
  private serverDiskModels: Record<DiskModelKey, boolean> | null = null;
  private serverProbePromise: Promise<Record<DiskModelKey, boolean>> | null =
    null;

  private engine: ReturnType<typeof CreateEngineFn> | null = null;
  private loadedEngineTier: TilawaModelTierId | null = null;
  private referenceIndex: ReferenceIndex | null = null;
  private referenceLoadPromise: Promise<ReferenceIndex> | null = null;
  private backend: InferenceBackend | null = null;
  private verifierBackend: InferenceBackend | null = null;
  private wordVerifier: WordVerifier | null = null;
  private runtime: TilawaRuntimeModules | null = null;
  private initPromise: Promise<void> | null = null;
  private backgroundWarmupStarted = false;

  private worker: Worker | null = null;
  private workerReady = false;
  private workerWordVerifierReady = false;
  private workerFailed = false;
  private workerReqSeq = 0;
  private workerMediaSeq = 0;
  private workerPending = new Map<
    number,
    { resolve: (val: unknown) => void; reject: (err: Error) => void }
  >();
  private workerEventHandlers = new Map<
    string,
    (events: EngineEvent[]) => void
  >();
  private workerMicActive = false;
  private workerMicGeneration = 0;

  private session: TilawaSession | null = null;
  private activeGuard: RecitationGuardType | null = null;
  private unsubSession: (() => void) | null = null;
  private activeContext: TilawaListeningContext | null = null;
  private pendingRetargetContext: TilawaListeningContext | null = null;
  private hasLockedInSession = false;
  private lastLockedWord: TilawaWordPosition | null = null;
  private sessionAllowedSurahs: ReadonlySet<number> | null = null;

  private micStream: MediaStream | null = null;
  private systemStream: MediaStream | null = null;
  private capturedMicDeviceId = "";
  private audioCtx: AudioContext | null = null;
  private tapNode: AudioNode | null = null;
  private mixNodes: AudioNode[] = [];

  getState = (): TilawaUiState => this._state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private updateState(updater: (prev: TilawaUiState) => TilawaUiState): void {
    const next = updater(this._state);
    if (next === this._state) return;
    this._state = next;
    this.listeners.forEach((l) => l());
  }

  /**
   * Probes whether the host server / machine disk already serves the verified `.onnx` file(s)
   * so switching browsers on the same machine or refreshing after HMR never triggers redownloads.
   */
  private async probeServerDiskModels(
    force = false
  ): Promise<Record<DiskModelKey, boolean>> {
    if (typeof window === "undefined" || typeof fetch === "undefined") {
      return { lite: false, full: false, verifier: false };
    }
    if (this.serverDiskModels && !force) return this.serverDiskModels;
    if (this.serverProbePromise && !force) return this.serverProbePromise;

    this.serverProbePromise = (async () => {
      const result: Record<DiskModelKey, boolean> = {
        lite: false,
        full: false,
        verifier: false,
      };
      try {
        const diskResp = await fetch(
          `${import.meta.env.BASE_URL}__tilawa_disk_models`,
          { cache: "no-store" }
        );
        if (
          diskResp.ok &&
          (diskResp.headers.get("content-type") ?? "").includes("application/json")
        ) {
          const json = (await diskResp.json()) as Partial<
            Record<DiskModelKey, boolean>
          >;
          result.lite = Boolean(json.lite);
          result.full = Boolean(json.full);
          result.verifier = Boolean(json.verifier);
          this.serverDiskModels = result;
          return result;
        }
      } catch {
        // Fall back to static HEAD check (production static hosting / Capacitor / PWA)
      }

      await Promise.all(
        (["full", "lite", "verifier"] as const).map(async (key) => {
          try {
            const spec = key === "verifier" ? VERIFIER_SPEC : MODEL_SPECS[key];
            const headResp = await fetch(spec.localUrl, { method: "HEAD" });
            if (!headResp.ok) return;
            const ctype = (headResp.headers.get("content-type") ?? "").toLowerCase();
            if (ctype.includes("text/html")) return;
            const len = Number(headResp.headers.get("content-length") || "0");
            if (len === spec.bytes || len >= spec.minValidBytes) {
              result[key] = true;
            }
          } catch {
            // ignore
          }
        })
      );
      this.serverDiskModels = result;
      return result;
    })().finally(() => {
      this.serverProbePromise = null;
    });

    return this.serverProbePromise;
  }

  private async hasStoredBinary(
    spec: ModelBinarySpec,
    diskKey: DiskModelKey
  ): Promise<boolean> {
    if (
      diskKey === "verifier" &&
      (this.memoryVerifierBytes || this.workerWordVerifierReady)
    ) {
      return true;
    }
    if (
      diskKey !== "verifier" &&
      (this.memoryModel?.tierId === diskKey || this.loadedEngineTier === diskKey)
    ) {
      return true;
    }
    const sameOriginKey = getSameOriginCacheUrlForIdbKey(spec.idbKey);

    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(CACHE_NAME);
        if (await cache.match(sameOriginKey)) return true;
      } catch {
        // ignore
      }
    }
    if (await idbHasAnyKey([spec.idbKey, spec.legacyCacheKey])) {
      return true;
    }

    // Only treat the host machine's disk model as already local when running on localhost!
    // A phone connecting over Wi-Fi/LAN or HTTPS MUST download and persist the model into its own IndexedDB/Cache.
    if (isLoopbackHost()) {
      const disk = await this.probeServerDiskModels();
      return Boolean(disk[diskKey]);
    }
    return false;
  }

  private async hasStoredTier(tierId: TilawaModelTierId): Promise<boolean> {
    return this.hasStoredBinary(MODEL_SPECS[tierId], tierId);
  }

  private async hasStoredVerifier(): Promise<boolean> {
    return this.hasStoredBinary(VERIFIER_SPEC, "verifier");
  }

  private savePreferredTier(tierId: TilawaModelTierId): void {
    try {
      globalThis.localStorage?.setItem(PREFERRED_MODEL_TIER_STORAGE_KEY, tierId);
    } catch {
      // ignore
    }
    if (this._state.preferredTier !== tierId) {
      this.updateState((s) => ({ ...s, preferredTier: tierId }));
    }
  }

  async setPreferredModelTier(tierId: TilawaModelTierId): Promise<void> {
    this.savePreferredTier(tierId);
    if (this.memoryModel && this.memoryModel.tierId !== tierId) {
      this.memoryModel = null;
    }
    if (this.loadedEngineTier && this.loadedEngineTier !== tierId) {
      const hasChosen = await this.hasStoredTier(tierId);
      if (hasChosen) {
        await this.releaseLoadedRuntime().catch(() => {});
        void this.ensureEngineInitialized().catch(() => {});
      }
    }
    await this.refreshModelStatus();
  }

  async refreshModelStatus(): Promise<boolean> {
    try {
      void purgeObsoleteV2StorageOnce();
      const [hasFull, hasLite, hasVerifier] = await Promise.all([
        this.hasStoredTier("full"),
        this.hasStoredTier("lite"),
        this.hasStoredVerifier(),
      ]);
      const preferred = this._state.preferredTier;
      const cachedTier: TilawaModelTierId | null =
        preferred === "lite"
          ? hasLite
            ? "lite"
            : hasFull
              ? "full"
              : null
          : hasFull
            ? "full"
            : hasLite
              ? "lite"
              : null;
      const preferredReady = preferred === "full" ? hasFull : hasLite;
      this.updateState((s) => ({
        ...s,
        isModelDownloaded: preferredReady,
        cachedTier,
        isWordVerifierReady:
          this.workerWordVerifierReady ||
          Boolean(this.wordVerifier) ||
          hasVerifier,
        isWarmReady: Boolean(
          (this.workerReady || (this.engine && this.referenceIndex)) &&
            this.loadedEngineTier === preferred
        ),
      }));
      return preferredReady;
    } catch {
      return false;
    }
  }

  /**
   * Silently preloads ONNX Runtime Web, the 77,429-word Quran ReferenceIndex, and the
   * local/cached ONNX voice model during browser idle time so the user's VERY FIRST
   * recitation session starts instantaneously without a multi-second cold boot.
   */
  preloadInBackground(): void {
    if (typeof window === "undefined") return;
    if (
      this.backgroundWarmupStarted ||
      this.workerReady ||
      (this.engine && this.referenceIndex)
    ) {
      return;
    }
    this.backgroundWarmupStarted = true;

    const runWarmup = async () => {
      try {
        void loadAudioResampler().catch(() => {});
        const ready = await this.refreshModelStatus();
        if (ready || this._state.cachedTier !== null) {
          await this.ensureEngineInitialized();
        }
      } catch {
        this.backgroundWarmupStarted = false;
      }
    };

    const ric = (
      window as Window & {
        requestIdleCallback?: (
          cb: () => void,
          opts?: { timeout: number }
        ) => number;
      }
    ).requestIdleCallback;
    if (typeof ric === "function") {
      ric(() => void runWarmup(), { timeout: 900 });
    } else {
      window.setTimeout(() => void runWarmup(), 220);
    }
  }

  private async mirrorModelToServerDisk(
    diskKey: DiskModelKey,
    bytes: Uint8Array
  ): Promise<void> {
    if (typeof window === "undefined" || typeof fetch === "undefined") return;
    try {
      const resp = await fetch(
        `${import.meta.env.BASE_URL}__tilawa_disk_models/${diskKey}`,
        {
          method: "PUT",
          headers: { "content-type": "application/octet-stream" },
          body: bytes as unknown as BodyInit,
        }
      );
      if (resp.ok && this.serverDiskModels) {
        this.serverDiskModels[diskKey] = true;
      }
    } catch {
      // Static production server won't accept PUT; safe no-op
    }
  }

  private async persistBinaryBytes(
    spec: ModelBinarySpec,
    diskKey: DiskModelKey,
    bytes: Uint8Array,
    mirrorToDisk = false
  ): Promise<void> {
    if (diskKey === "verifier") {
      this.memoryVerifierBytes = bytes;
    } else {
      this.memoryModel = { bytes, tierId: diskKey };
    }
    const sameOriginKey = getSameOriginCacheUrlForIdbKey(spec.idbKey);

    // Store in BOTH same-origin Cache API and IndexedDB so refreshes, SW updates, or HTTP LAN contexts never lose it
    const tasks: Promise<unknown>[] = [idbPutBytes(spec.idbKey, bytes)];

    if (typeof caches !== "undefined") {
      tasks.push(
        (async () => {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(
              sameOriginKey,
              new Response(bytes as unknown as BodyInit, {
                headers: {
                  "content-type": "application/octet-stream",
                  "content-length": String(bytes.byteLength),
                  "cache-control": "public, max-age=31536000, immutable",
                },
              })
            );
          } catch {
            // ignore
          }
        })()
      );
    }

    if (mirrorToDisk) {
      tasks.push(this.mirrorModelToServerDisk(diskKey, bytes));
    }

    await Promise.allSettled(tasks);
  }

  private async persistModelBytes(
    tierId: TilawaModelTierId,
    bytes: Uint8Array,
    mirrorToDisk = false
  ): Promise<void> {
    return this.persistBinaryBytes(MODEL_SPECS[tierId], tierId, bytes, mirrorToDisk);
  }

  private async readCachedBinaryBytes(
    spec: ModelBinarySpec,
    diskKey: DiskModelKey
  ): Promise<Uint8Array | null> {
    if (diskKey === "verifier" && this.memoryVerifierBytes) {
      return this.memoryVerifierBytes;
    }
    if (diskKey !== "verifier" && this.memoryModel?.tierId === diskKey) {
      return this.memoryModel.bytes;
    }

    const sameOriginKey = getSameOriginCacheUrlForIdbKey(spec.idbKey);
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(CACHE_NAME);
        const match = await cache.match(sameOriginKey);
        if (match) {
          const buf = await match.arrayBuffer();
          if (buf.byteLength >= spec.minValidBytes) {
            return new Uint8Array(buf);
          }
        }
      } catch {
        // ignore
      }
    }

    const idbBytes = await idbGetBytes(
      [spec.idbKey, spec.legacyCacheKey],
      spec.minValidBytes
    );
    if (idbBytes) {
      return idbBytes;
    }

    if (!isLoopbackHost()) return null;
    const disk = await this.probeServerDiskModels();
    if (!disk[diskKey]) return null;
    try {
      const resp = await fetch(spec.localUrl, { cache: "force-cache" });
      if (!resp.ok) return null;
      const ctype = (resp.headers.get("content-type") ?? "").toLowerCase();
      if (ctype.includes("text/html")) return null;
      const bytes = new Uint8Array(await resp.arrayBuffer());
      if (bytes.byteLength === spec.bytes || bytes.byteLength >= spec.minValidBytes) {
        await this.persistBinaryBytes(spec, diskKey, bytes, false);
        return bytes;
      }
    } catch {
      // ignore
    }
    return null;
  }

  private async readCachedModelBytes(): Promise<{
    bytes: Uint8Array;
    tierId: TilawaModelTierId;
  } | null> {
    const preferred = this._state.preferredTier;
    if (this.memoryModel && this.memoryModel.tierId === preferred) {
      return this.memoryModel;
    }

    const order: readonly TilawaModelTierId[] =
      preferred === "lite" ? ["lite", "full"] : ["full", "lite"];
    for (const tierId of order) {
      const bytes = await this.readCachedBinaryBytes(MODEL_SPECS[tierId], tierId);
      if (bytes) {
        this.memoryModel = { bytes, tierId };
        return this.memoryModel;
      }
    }
    return this.memoryModel;
  }

  private async fetchVerifiedBinary(
    spec: ModelBinarySpec,
    signal?: AbortSignal,
    onBytesProgress?: (received: number, total: number) => void
  ): Promise<{ bytes: Uint8Array; loadedFromLocalOrigin: boolean }> {
    let fullBytes: Uint8Array | null = null;
    let loadedFromLocalOrigin = false;
    let lastErr: unknown = null;

    for (const url of spec.urls) {
      const isLocalUrl = url === spec.localUrl;
      for (let attempt = 1; attempt <= 2 && !fullBytes; attempt++) {
        try {
          const resp = await fetch(url, signal ? { signal } : undefined);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const ctype = (resp.headers.get("content-type") ?? "").toLowerCase();
          if (ctype.includes("text/html")) throw new Error("Not a model file");
          const totalBytes =
            Number(resp.headers.get("content-length")) || spec.bytes;
          const reader = resp.body?.getReader();

          let bytes: Uint8Array;
          if (reader) {
            const chunks: Uint8Array[] = [];
            let received = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                received += value.byteLength;
                onBytesProgress?.(received, totalBytes);
              }
            }
            bytes = new Uint8Array(received);
            let offset = 0;
            for (const c of chunks) {
              bytes.set(c, offset);
              offset += c.byteLength;
            }
          } else {
            bytes = new Uint8Array(await resp.arrayBuffer());
            onBytesProgress?.(bytes.byteLength, totalBytes);
          }

          if (bytes.byteLength < spec.minValidBytes) {
            throw new Error("Incomplete model file");
          }

          // Skip expensive pure-JS SHA-256 loop when served from local origin with exact expected size
          if (!(isLocalUrl && bytes.byteLength === spec.bytes)) {
            const hex = await sha256Hex(bytes);
            if (hex.toLowerCase() !== spec.sha256.toLowerCase()) {
              lastErr = new Error("SHA-256 checksum mismatch");
              break;
            }
          }
          fullBytes = bytes;
          loadedFromLocalOrigin = isLocalUrl;
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError") throw e;
          lastErr = e;
          if (
            e instanceof Error &&
            (e.message === "Not a model file" ||
              e.message.startsWith("HTTP 404"))
          ) {
            break;
          }
          await new Promise((r) => setTimeout(r, 500 * attempt));
        }
      }
      if (fullBytes) break;
    }

    if (!fullBytes) throw lastErr ?? new Error("DOWNLOAD_FAILED");
    return { bytes: fullBytes, loadedFromLocalOrigin };
  }

  private async ensureWordVerifierBytes(): Promise<Uint8Array | null> {
    const cached = await this.readCachedBinaryBytes(VERIFIER_SPEC, "verifier");
    if (cached) {
      this.memoryVerifierBytes = cached;
      return cached;
    }
    try {
      const { bytes, loadedFromLocalOrigin } =
        await this.fetchVerifiedBinary(VERIFIER_SPEC);
      await this.persistBinaryBytes(
        VERIFIER_SPEC,
        "verifier",
        bytes,
        !loadedFromLocalOrigin
      );
      return bytes;
    } catch {
      return null;
    }
  }

  async downloadFullModel(onComplete?: (ok: boolean) => void): Promise<boolean> {
    return this.downloadModel("full", onComplete);
  }

  async downloadModel(
    tierId: TilawaModelTierId = this._state.preferredTier,
    onComplete?: (ok: boolean) => void
  ): Promise<boolean> {
    if (this._state.isDownloadingModel) return false;
    this.savePreferredTier(tierId);
    const spec = MODEL_SPECS[tierId];

    // Check if BOTH this tracker tier and the V5 Tajweed word verifier are already stored
    const [alreadyStoredTier, alreadyStoredVerifier] = await Promise.all([
      this.hasStoredTier(tierId),
      this.hasStoredVerifier(),
    ]);
    if (alreadyStoredTier && alreadyStoredVerifier) {
      if (this.memoryModel && this.memoryModel.tierId !== tierId) {
        this.memoryModel = null;
      }
      if (this.backend && this.loadedEngineTier !== tierId) {
        await this.backend.release().catch(() => {});
        this.backend = null;
        this.engine = null;
        this.loadedEngineTier = null;
        this.initPromise = null;
      }
      this.updateState((s) => ({
        ...s,
        preferredTier: tierId,
        isModelDownloaded: true,
        isWordVerifierReady: true,
        cachedTier: tierId,
        downloadProgress: 1,
        downloadError: null,
      }));
      void this.ensureEngineInitialized().catch(() => {});
      onComplete?.(true);
      return true;
    }

    this.downloadAbort?.abort();
    const abort = new AbortController();
    this.downloadAbort = abort;

    this.updateState((s) => ({
      ...s,
      isDownloadingModel: true,
      downloadingTier: tierId,
      downloadProgress: 0,
      downloadError: null,
    }));

    try {
      const totalPlannedBytes =
        (alreadyStoredTier ? 0 : spec.bytes) +
        (alreadyStoredVerifier ? 0 : VERIFIER_SPEC.bytes);
      let completedStageBytes = 0;
      let lastReportedPct = -1;

      const reportCombinedProgress = (stageReceived: number, stageTotal: number) => {
        const denom = Math.max(1, totalPlannedBytes || stageTotal);
        const fraction = Math.max(
          0,
          Math.min(1, (completedStageBytes + stageReceived) / denom)
        );
        const pct = Math.round(fraction * 100);
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          this.updateState((s) => ({
            ...s,
            downloadProgress: fraction,
          }));
        }
      };

      if (!alreadyStoredTier) {
        const { bytes: trackerBytes, loadedFromLocalOrigin } =
          await this.fetchVerifiedBinary(
            spec,
            abort.signal,
            reportCombinedProgress
          );
        completedStageBytes += trackerBytes.byteLength;

        if (this.backend && this.loadedEngineTier !== tierId) {
          await this.backend.release().catch(() => {});
          this.backend = null;
          this.engine = null;
          this.loadedEngineTier = null;
          this.initPromise = null;
        }
        await this.persistModelBytes(
          tierId,
          trackerBytes,
          !loadedFromLocalOrigin
        );
      }

      let verifierReady = alreadyStoredVerifier;
      if (!alreadyStoredVerifier) {
        try {
          const { bytes: vBytes, loadedFromLocalOrigin: vLocal } =
            await this.fetchVerifiedBinary(
              VERIFIER_SPEC,
              abort.signal,
              reportCombinedProgress
            );
          await this.persistBinaryBytes(
            VERIFIER_SPEC,
            "verifier",
            vBytes,
            !vLocal
          );
          verifierReady = true;
          // Force engine rebuild if it was previously initialized without wordVerifier
          if (this.engine && !this.wordVerifier) {
            this.engine = null;
            this.initPromise = null;
          }
        } catch (vErr) {
          if (vErr instanceof DOMException && vErr.name === "AbortError") {
            throw vErr;
          }
        }
      }

      this.downloadAbort = null;
      this.updateState((s) => ({
        ...s,
        preferredTier: tierId,
        isModelDownloaded: true,
        cachedTier: tierId,
        isWordVerifierReady: verifierReady,
        isDownloadingModel: false,
        downloadingTier: null,
        downloadProgress: 1,
        downloadError: null,
      }));
      // Kick off background engine warmup right away so first click is instant
      void this.ensureEngineInitialized().catch(() => {});
      onComplete?.(true);
      return true;
    } catch (err: unknown) {
      this.downloadAbort = null;
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      if (isAbort) {
        this.updateState((s) => ({
          ...s,
          isDownloadingModel: false,
          downloadingTier: null,
          downloadProgress: 0,
        }));
        onComplete?.(false);
        return false;
      }
      const reallyOffline =
        typeof navigator !== "undefined" && navigator.onLine === false;
      this.updateState((s) => ({
        ...s,
        isDownloadingModel: false,
        downloadingTier: null,
        downloadProgress: 0,
        downloadError: reallyOffline
          ? "NO_INTERNET"
          : err instanceof Error
            ? err.message
            : "DOWNLOAD_FAILED",
      }));
      onComplete?.(false);
      return false;
    }
  }

  cancelDownload(): void {
    this.downloadAbort?.abort();
    this.downloadAbort = null;
    this.updateState((s) => ({
      ...s,
      isDownloadingModel: false,
      downloadingTier: null,
      downloadProgress: 0,
    }));
  }

  private shouldUseWorker(): boolean {
    return (
      !this.workerFailed &&
      typeof window !== "undefined" &&
      typeof Worker !== "undefined"
    );
  }

  private ensureWorkerInstance(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(
      new URL("./tilawaEngine.worker.ts", import.meta.url),
      { type: "module", name: "tilawa-v5-engine" }
    );
    w.onmessage = (ev: MessageEvent<TilawaWorkerMessage>) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "response") {
        const pending = this.workerPending.get(msg.id);
        if (!pending) return;
        this.workerPending.delete(msg.id);
        if (msg.ok === true) {
          pending.resolve(msg.result);
        } else {
          const errText = "error" in msg ? msg.error : "Worker request failed";
          pending.reject(new Error(errText));
        }
      } else if (msg.type === "event") {
        const handler = this.workerEventHandlers.get(msg.sessionId);
        if (handler) {
          handler(msg.events);
        }
      }
    };
    w.onerror = (err) => {
      for (const [, p] of this.workerPending) {
        p.reject(new Error(err.message || "Tilawa worker crashed"));
      }
      this.workerPending.clear();
    };
    this.worker = w;
    return w;
  }

  private sendWorkerRequest<T = void>(
    payload:
      | Omit<Extract<TilawaWorkerRequest, { type: "init" }>, "id">
      | Omit<Extract<TilawaWorkerRequest, { type: "startSession" }>, "id">
      | Omit<Extract<TilawaWorkerRequest, { type: "updateContext" }>, "id">
      | Omit<Extract<TilawaWorkerRequest, { type: "pushAudio" }>, "id">
      | Omit<Extract<TilawaWorkerRequest, { type: "endSession" }>, "id">
      | Omit<Extract<TilawaWorkerRequest, { type: "disposeSession" }>, "id">
      | Omit<Extract<TilawaWorkerRequest, { type: "releaseEngine" }>, "id">,
    transfer?: Transferable[]
  ): Promise<T> {
    const w = this.ensureWorkerInstance();
    const id = ++this.workerReqSeq;
    const fullReq = { ...payload, id } as TilawaWorkerRequest;
    return new Promise<T>((resolve, reject) => {
      this.workerPending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
      });
      if (transfer && transfer.length > 0) {
        w.postMessage(fullReq, transfer);
      } else {
        w.postMessage(fullReq);
      }
    });
  }

  private async releaseLoadedRuntime(): Promise<void> {
    if (this.worker) {
      await this.sendWorkerRequest({ type: "releaseEngine" }).catch(() => {});
    }
    this.workerReady = false;
    this.workerWordVerifierReady = false;
    if (this.backend) {
      await this.backend.release().catch(() => {});
      this.backend = null;
    }
    if (this.verifierBackend) {
      await this.verifierBackend.release().catch(() => {});
      this.verifierBackend = null;
    }
    this.wordVerifier = null;
    this.memoryModel = null;
    this.memoryVerifierBytes = null;
    this.engine = null;
    this.loadedEngineTier = null;
    this.initPromise = null;
  }

  async deleteModel(): Promise<void> {
    await this.stopListening();
    await this.releaseLoadedRuntime();
    try {
      if (typeof caches !== "undefined") {
        const cache = await caches.open(CACHE_NAME);
        await cache.delete(getSameOriginCacheUrl("full"));
        await cache.delete(getSameOriginCacheUrl("lite"));
        await cache.delete(
          getSameOriginCacheUrlForIdbKey(VERIFIER_SPEC.idbKey)
        );
        for (const oldCache of OBSOLETE_CACHE_NAMES) {
          await caches.delete(oldCache).catch(() => false);
        }
      }
    } catch {
      // ignore
    }
    await idbDeleteKeys([
      MODEL_SPECS.full.idbKey,
      MODEL_SPECS.lite.idbKey,
      VERIFIER_SPEC.idbKey,
      MODEL_SPECS.full.legacyCacheKey,
      MODEL_SPECS.lite.legacyCacheKey,
      VERIFIER_SPEC.legacyCacheKey,
      ...OBSOLETE_V2_IDB_KEYS,
    ]);

    await this.refreshModelStatus();
  }

  setTajweedMistakesEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    try {
      globalThis.localStorage?.setItem(
        TAJWEED_MISTAKES_STORAGE_KEY,
        String(next)
      );
    } catch {
      // ignore
    }
    const prev = this._state.tajweedMistakesEnabled;
    this.updateState((s) => ({
      ...s,
      tajweedMistakesEnabled: next,
      mistakes: next
        ? s.mistakes
        : s.mistakes.filter(
            (m) => !isTajweedOrPronunciationMistake(m.errorClass)
          ),
      latestAlert:
        !next &&
        s.latestAlert &&
        isTajweedOrPronunciationMistake(s.latestAlert.errorClass)
          ? null
          : s.latestAlert,
    }));

    // Hot-swap active live recitation session policy without closing the microphone
    if (prev !== next && this._state.isListening && this.activeContext) {
      this.swapActiveSession(this.activeContext);
    }
  }

  dismissLatestAlert(): void {
    this.updateState((s) => ({ ...s, latestAlert: null }));
  }

  clearMistakes(): void {
    this.updateState((s) => ({ ...s, mistakes: [], latestAlert: null }));
  }

  clearEngineError(): void {
    this.updateState((s) => ({ ...s, engineError: null }));
  }

  getEffectiveAudioInputMode(): TilawaAudioInputMode {
    const mode = this._state.audioInputMode;
    if ((mode === "mic+system" || mode === "system") && !isSystemAudioCaptureSupported()) {
      return "mic";
    }
    return mode;
  }

  setAudioInputMode(mode: TilawaAudioInputMode): void {
    const supported = isSystemAudioCaptureSupported();
    const normalized: TilawaAudioInputMode =
      (mode === "mic+system" || mode === "system") && !supported ? "mic" : mode;
    try {
      globalThis.localStorage?.setItem(AUDIO_INPUT_MODE_STORAGE_KEY, normalized);
    } catch {
      // ignore
    }
    this.updateState((s) => ({
      ...s,
      audioInputMode: normalized,
      systemAudioSupported: supported,
      engineError: null,
    }));
  }

  setSelectedMicDeviceId(deviceId: string): void {
    const clean = deviceId.trim();
    try {
      if (clean) {
        globalThis.localStorage?.setItem(MIC_DEVICE_ID_STORAGE_KEY, clean);
      } else {
        globalThis.localStorage?.removeItem(MIC_DEVICE_ID_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    this.updateState((s) => ({
      ...s,
      selectedMicDeviceId: clean,
    }));
  }

  async listAudioInputDevices(): Promise<TilawaMicDeviceOption[]> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const isAr = isArabicDocumentUi();
      return devices
        .filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "communications")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label:
            d.label && d.label.trim().length > 0
              ? d.label.trim()
              : isAr
                ? `ميكروفون ${idx + 1}`
                : `Microphone ${idx + 1}`,
        }));
    } catch {
      return [];
    }
  }

  private hasActiveAudioStream(): boolean {
    return Boolean(this.micStream || this.systemStream);
  }

  private disposeGestureAudioHandle(handle: GestureAudioHandle): void {
    handle.micStream?.getTracks().forEach((t) => t.stop());
    handle.systemStream?.getTracks().forEach((t) => t.stop());
    void handle.ctx.close().catch(() => {});
  }

  private async acquireGestureAudio(
    explicitMode?: TilawaAudioInputMode
  ): Promise<GestureAudioHandle> {
    const isAr = isArabicDocumentUi();
    const requestedMode = explicitMode ?? this.getEffectiveAudioInputMode();
    const wantsSystem = requestedMode === "mic+system" || requestedMode === "system";
    const wantsMic = requestedMode === "mic" || requestedMode === "mic+system";

    if (wantsSystem && !navigator.mediaDevices?.getDisplayMedia) {
      throw new Error(
        isAr
          ? "التقاط صوت الويندوز/الجهاز متاح فقط على متصفحات الكمبيوتر (Chrome أو Edge)"
          : "System audio capture is only available on desktop browsers (Chrome / Edge)."
      );
    }
    if (wantsMic && !navigator.mediaDevices?.getUserMedia) {
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        throw new Error(
          isAr
            ? "متصفح الجوال يتطلب رابط HTTPS آمن للسماح بالميكروفون"
            : "Phone browsers require an HTTPS link (not plain http://) for microphone access."
        );
      }
      throw new Error(
        isAr
          ? "واجهة الميكروفون غير متاحة في هذا المتصفح"
          : "Microphone API unavailable in this browser."
      );
    }

    const ctx = new AudioContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    let systemStream: MediaStream | null = null;
    let micStream: MediaStream | null = null;
    const preferredMicId = this._state.selectedMicDeviceId;

    try {
      // CRITICAL: Always invoke getDisplayMedia FIRST inside the user tap gesture so transient activation never expires!
      if (wantsSystem) {
        const displayConstraints = {
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            suppressLocalAudioPlayback: false,
          },
          systemAudio: "include",
          surfaceSwitching: "include",
          selfBrowserSurface: "exclude",
        } as DisplayMediaStreamOptions;

        systemStream = await navigator.mediaDevices.getDisplayMedia(
          displayConstraints
        );

        if (systemStream.getAudioTracks().length === 0) {
          systemStream.getTracks().forEach((t) => t.stop());
          systemStream = null;
          throw new Error(
            isAr
              ? "لم يتم تفعيل صوت الويندوز — اختر (الشاشة كاملة) وفعل خيار (مشاركة صوت النظام / Also share system audio) أسفل النافذة"
              : "System audio was not shared — select Entire Screen and enable 'Also share system audio' at the bottom of the picker."
          );
        }

        // Mute unused video frames to 0 CPU/GPU while keeping Windows WASAPI audio loopback alive
        systemStream.getVideoTracks().forEach((vt) => {
          vt.enabled = false;
        });
      }

      if (wantsMic) {
        const baseMicAudio: MediaTrackConstraints = {
          channelCount: 1,
          // In mic+system group mode, enable hardware AEC on the mic leg so speaker bleed from Discord doesn't double-feed
          echoCancellation: wantsSystem,
          noiseSuppression: false,
          autoGainControl: false,
        };
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: preferredMicId
              ? { ...baseMicAudio, deviceId: { ideal: preferredMicId } }
              : baseMicAudio,
          });
        } catch (micErr) {
          if (preferredMicId) {
            // Retry default mic if saved headset was unplugged
            micStream = await navigator.mediaDevices.getUserMedia({
              audio: baseMicAudio,
            }).catch((retryErr) => {
              throw retryErr;
            });
          } else if (
            wantsSystem &&
            systemStream &&
            micErr instanceof DOMException &&
            micErr.name === "NotFoundError"
          ) {
            // Desktop PC has no physical microphone connected — continue seamlessly with Windows system audio!
            micStream = null;
          } else {
            throw micErr;
          }
        }
      }

      const resolvedMode: TilawaAudioInputMode =
        micStream && systemStream
          ? "mic+system"
          : systemStream
            ? "system"
            : "mic";

      return {
        micStream,
        systemStream,
        mode: resolvedMode,
        micDeviceId: preferredMicId,
        ctx,
      };
    } catch (e) {
      micStream?.getTracks().forEach((t) => t.stop());
      systemStream?.getTracks().forEach((t) => t.stop());
      await ctx.close().catch(() => {});
      throw e;
    }
  }

  private async ensureReferenceLoaded(
    rt: TilawaRuntimeModules
  ): Promise<ReferenceIndex> {
    if (this.referenceIndex) return this.referenceIndex;
    if (this.referenceLoadPromise) return this.referenceLoadPromise;

    this.referenceLoadPromise = (async () => {
      const baseUrl = import.meta.env.BASE_URL;
      const resp = await fetch(`${baseUrl}assets/tilawa/ref-v3.bin`, {
        cache: "force-cache",
      });
      if (!resp.ok || !resp.body) throw new Error("Failed to fetch ref-v3.bin");
      const ds = new DecompressionStream("gzip");
      const text = await new Response(resp.body.pipeThrough(ds)).text();
      const refAsset = JSON.parse(text);
      const index = rt.loadReferenceIndex(refAsset);
      this.referenceIndex = index;
      return index;
    })().catch((err) => {
      this.referenceLoadPromise = null;
      throw err;
    });

    return this.referenceLoadPromise;
  }

  private async ensureEngineInitialized(): Promise<void> {
    if (
      (this.workerReady || (this.engine && this.referenceIndex)) &&
      this.loadedEngineTier === this._state.preferredTier
    ) {
      return;
    }
    if (this.initPromise) return this.initPromise;
    if (
      (this.workerReady || this.engine) &&
      this.loadedEngineTier &&
      this.loadedEngineTier !== this._state.preferredTier
    ) {
      const hasPreferred = await this.hasStoredTier(this._state.preferredTier);
      if (!hasPreferred && (this.workerReady || this.referenceIndex)) {
        return;
      }
      await this.releaseLoadedRuntime();
    }

    this.initPromise = (async () => {
      const [cached, verifierBytes] = await Promise.all([
        this.readCachedModelBytes(),
        this.ensureWordVerifierBytes(),
      ]);

      if (!cached) {
        throw new Error("Model not downloaded");
      }

      const baseUrl = import.meta.env.BASE_URL;

      // 1. Primary path: Dedicated Web Worker (0 ms main-thread WASM/JSON blocking + multi-thread SIMD)
      if (this.shouldUseWorker()) {
        try {
          await loadAudioResampler();
          const modelBuf =
            cached.bytes.byteOffset === 0 &&
            cached.bytes.byteLength === cached.bytes.buffer.byteLength
              ? (cached.bytes.buffer as ArrayBuffer)
              : cached.bytes.slice().buffer;
          const verBuf = verifierBytes
            ? verifierBytes.byteOffset === 0 &&
              verifierBytes.byteLength === verifierBytes.buffer.byteLength
              ? (verifierBytes.buffer as ArrayBuffer)
              : verifierBytes.slice().buffer
            : null;
          // Clear main-thread byte copies before transferring ownership to the worker (saves ~70 MB RAM)
          this.memoryModel = null;
          this.memoryVerifierBytes = null;
          const transfers: Transferable[] = [modelBuf];
          if (verBuf && verBuf !== modelBuf) transfers.push(verBuf);

          const res = await this.sendWorkerRequest<TilawaWorkerInitResult>(
            {
              type: "init",
              tierId: cached.tierId,
              modelBuffer: modelBuf,
              verifierBuffer: verBuf,
              origin: window.location.origin,
              baseUrl,
            },
            transfers
          );

          this.workerReady = true;
          this.workerWordVerifierReady = res.isWordVerifierReady;
          this.loadedEngineTier = res.loadedTier;
          this.updateState((s) => ({
            ...s,
            isModelDownloaded: res.loadedTier === s.preferredTier,
            cachedTier: res.loadedTier,
            isWordVerifierReady: res.isWordVerifierReady,
            isWarmReady: res.loadedTier === s.preferredTier,
          }));
          return;
        } catch {
          this.workerFailed = true;
          this.workerReady = false;
          if (this.worker) {
            try {
              this.worker.terminate();
            } catch {
              // ignore
            }
            this.worker = null;
          }
        }
      }

      // 2. Fallback path (Node/Vitest or environments without module Web Workers)
      const [rt, fallbackCached, fallbackVerifier] = await Promise.all([
        loadTilawaRuntime(),
        this.readCachedModelBytes(),
        this.ensureWordVerifierBytes(),
      ]);
      this.runtime = rt;
      if (!fallbackCached) {
        throw new Error("Model not downloaded");
      }

      const tier =
        rt.MODEL_REGISTRY.tiers.find((t) => t.tier === fallbackCached.tierId) ??
        rt.MODEL_REGISTRY.tiers[0];
      if (!tier) {
        throw new Error("Unknown Tilawa model tier");
      }
      const refPromise = this.ensureReferenceLoaded(rt);

      if (typeof window !== "undefined" && window.location) {
        rt.ort.env.wasm.wasmPaths = `${window.location.origin}${baseUrl}ort/`;
      }
      rt.ort.env.wasm.numThreads = 1;

      const vSpec: WordVerifierSpec | undefined = rt.MODEL_REGISTRY.verifier;

      const [backend, loadedVerifier, reference] = await Promise.all([
        (async () => {
          const b = await rt.ortBackend(
            rt.ort as unknown as OrtModule,
            fallbackCached.bytes,
            "onnxruntime-web/wasm",
            { executionProviders: ["wasm"] }
          );
          await warmupBackend(b, tier.manifest);
          return b;
        })(),
        (async (): Promise<{
          vBackend: InferenceBackend;
          verifier: WordVerifier;
        } | null> => {
          if (
            !fallbackVerifier ||
            !vSpec ||
            vSpec.inventory !== tier.manifest.inventory
          ) {
            return null;
          }
          try {
            const vb = await rt.ortBackend(
              rt.ort as unknown as OrtModule,
              fallbackVerifier,
              "onnxruntime-web/wasm",
              { executionProviders: ["wasm"], intraOpNumThreads: 1 }
            );
            await warmupWordVerifierBackend(vb);
            return {
              vBackend: vb,
              verifier: rt.createWordVerifier(vSpec, vb),
            };
          } catch {
            return null;
          }
        })(),
        refPromise,
      ]);

      this.backend = backend;
      this.verifierBackend = loadedVerifier?.vBackend ?? null;
      this.wordVerifier = loadedVerifier?.verifier ?? null;
      this.loadedEngineTier = fallbackCached.tierId;

      const model: LoadedModel = {
        manifest: tier.manifest,
        backend,
        supported: tier.supported,
        ...(this.wordVerifier ? { wordVerifier: this.wordVerifier } : {}),
      };

      this.engine = rt.createEngine({
        reference,
        phrases: rt.BUNDLED_PHRASES,
        model,
        asyncWordVerification: true,
        info: {
          modelRelease: tier.version,
          modelSha256: tier.sha256,
          tier: tier.tier,
          backend: "onnxruntime-web/wasm",
        },
      });

      this.updateState((s) => ({
        ...s,
        isModelDownloaded: fallbackCached.tierId === s.preferredTier,
        cachedTier: fallbackCached.tierId,
        isWordVerifierReady: Boolean(this.wordVerifier),
        isWarmReady: fallbackCached.tierId === s.preferredTier,
      }));
    })().catch((err) => {
      this.initPromise = null;
      throw err;
    });

    return this.initPromise;
  }

  private buildSessionForContext(
    rt: TilawaRuntimeModules,
    ctx: TilawaListeningContext,
    options?: { disablePronunciation?: boolean }
  ): { sess: TilawaSession; guard: RecitationGuardType } {
    if (!this.engine || !this.referenceIndex) {
      throw new Error("Engine not ready");
    }

    const surahId = Math.max(1, Math.min(114, ctx.surahId || 1));
    const surahWords = this.referenceIndex.words.filter(
      (w) => w.surah === surahId && w.end > w.start
    );
    const maxSurahAyah =
      surahWords.length > 0 ? surahWords[surahWords.length - 1]!.ayah : 1;
    const anchorAyah = Math.max(
      1,
      Math.min(maxSurahAyah, ctx.anchorAyah || ctx.fromAyah || 1)
    );
    const fromAyah = Math.max(
      1,
      Math.min(maxSurahAyah, ctx.fromAyah ?? anchorAyah)
    );
    const toAyah = Math.max(
      fromAyah,
      Math.min(maxSurahAyah, ctx.toAyah ?? maxSurahAyah)
    );

    const prior = { surah: surahId, ayah: anchorAyah, weight: 1 };
    const ranges: TilawaPriorAyahRange[] =
      ctx.priorRanges && ctx.priorRanges.length > 0
        ? ctx.priorRanges
        : [
            {
              from: { surah: surahId, ayah: 1 },
              to: { surah: surahId, ayah: maxSurahAyah },
            },
          ];

    const allowFreeJump = Boolean(ctx.allowFreeJump);
    const allowedSet =
      allowFreeJump || ctx.allowedSurahs === null
        ? null
        : new Set<number>(
            ctx.allowedSurahs && ctx.allowedSurahs.length > 0
              ? ctx.allowedSurahs
              : [surahId]
          );

    const enablePronunciation = options?.disablePronunciation
      ? false
      : this._state.tajweedMistakesEnabled;

    const policy = {
      confirm: { after: "next-word" as const },
      minConfidence: CALIBRATED_MIN_CONFIDENCE,
      countSelfCorrections: false,
      pronunciation: enablePronunciation,
      asyncWordVerification: true,
      acquireMs: LIVE_ACQUIRE_MS,
      prior,
      priorRange: { ranges, weight: 0.92 },
    };

    // Latched `startFreeRecitation` locks onto whichever visible ayah the reader actually begins reciting
    // and latches from that exact starting word—preventing false missing-word bursts above the starting line.
    const sess = ctx.strictDeclaredPassage
      ? this.engine.startMemorization({ surah: surahId, fromAyah, toAyah }, policy)
      : this.engine.startFreeRecitation(policy);

    this.sessionAllowedSurahs = allowedSet;

    const guard = new rt.RecitationGuard(this.referenceIndex.words, {
      surah: allowedSet,
    });

    return { sess, guard };
  }

  private computeAllowedSet(
    ctx: TilawaListeningContext
  ): ReadonlySet<number> | null {
    if (ctx.allowFreeJump || ctx.allowedSurahs === null) return null;
    const list =
      ctx.allowedSurahs && ctx.allowedSurahs.length > 0
        ? ctx.allowedSurahs
        : [Math.max(1, Math.min(114, ctx.surahId || 1))];
    return new Set<number>(list);
  }

  private updateAllowedSurahsInPlace(ctx: TilawaListeningContext): void {
    const nextSet = this.computeAllowedSet(ctx);
    this.sessionAllowedSurahs = nextSet;
    if (this.workerReady && this.workerMicActive) {
      void this.sendWorkerRequest({
        type: "updateContext",
        sessionId: "mic",
        allowedSurahs: nextSet ? Array.from(nextSet) : null,
      }).catch(() => {});
    } else if (this.activeGuard) {
      this.activeGuard.setAllowedSurahs(nextSet);
    }
  }

  private async mountMicSession(
    ctx: TilawaListeningContext,
    options?: { preserveWord?: TilawaWordPosition | null }
  ): Promise<void> {
    this.activeContext = ctx;
    const preserved = options?.preserveWord ?? null;
    this.hasLockedInSession = Boolean(preserved);
    this.lastLockedWord = preserved;
    this.sessionAllowedSurahs = this.computeAllowedSet(ctx);

    if (this.workerReady) {
      const gen = ++this.workerMicGeneration;
      this.workerMicActive = true;
      this.workerEventHandlers.set("mic", (events) => {
        if (!this.workerMicActive || this.workerMicGeneration !== gen) return;
        for (const ev of events) {
          this.processEvent(ev);
        }
      });
      await this.sendWorkerRequest({
        type: "startSession",
        sessionId: "mic",
        ctx,
        tajweedMistakesEnabled: this._state.tajweedMistakesEnabled,
      });
    } else {
      if (!this.runtime || !this.engine || !this.referenceIndex) return;
      if (this.unsubSession) {
        this.unsubSession();
        this.unsubSession = null;
      }
      if (this.session) {
        const prev = this.session;
        this.session = null;
        try {
          prev.dispose();
        } catch {
          // ignore
        }
      }
      const { sess, guard } = this.buildSessionForContext(this.runtime, ctx);
      this.session = sess;
      this.activeGuard = guard;
      this.unsubSession = sess.subscribe((ev) =>
        this.handleGuardedEvent(sess, guard, ev)
      );
    }

    this.updateState((s) => ({
      ...s,
      isFreeMode: Boolean(ctx.allowFreeJump),
      trackingState: preserved ? "locked" : "acquiring",
      activeWord: preserved,
      engineError: null,
    }));
  }

  private swapActiveSession(
    ctx: TilawaListeningContext,
    options?: { preserveWord?: TilawaWordPosition | null }
  ): void {
    void this.mountMicSession(ctx, options).catch(() => {});
  }

  /**
   * Seamlessly retargets an ALREADY ACTIVE microphone session to a new Surah, Ayah,
   * page range, or Tadabbur/Mushaf view WITHOUT closing the microphone or re-calling getUserMedia!
   */
  retargetListening(ctx: TilawaListeningContext): boolean {
    if (this._state.isInitializing && !this._state.isListening) {
      this.pendingRetargetContext = ctx;
      this.activeContext = ctx;
      return true;
    }
    if (!this._state.isListening || !this.hasActiveAudioStream() || !this.audioCtx) {
      return false;
    }
    const prev = this.activeContext;

    // Keep live Zipformer encoder & lock completely intact when scrolling or unlocking Wird pages!
    if (prev && Boolean(prev.allowFreeJump) === Boolean(ctx.allowFreeJump)) {
      if (this.hasLockedInSession && this.lastLockedWord) {
        const lw = this.lastLockedWord;
        const surahStillCovered =
          ctx.allowFreeJump ||
          ctx.allowedSurahs === null ||
          (ctx.allowedSurahs && ctx.allowedSurahs.length > 0
            ? ctx.allowedSurahs.includes(lw.surah)
            : lw.surah === ctx.surahId);
        if (surahStillCovered) {
          this.activeContext = ctx;
          this.updateAllowedSurahsInPlace(ctx);
          return true;
        }
      } else if (
        prev.surahId === ctx.surahId &&
        Math.abs(prev.anchorAyah - ctx.anchorAyah) <= 2
      ) {
        this.activeContext = ctx;
        this.updateAllowedSurahsInPlace(ctx);
        return true;
      }
    }

    this.swapActiveSession(ctx);
    return true;
  }

  async startListeningWithContext(
    ctx: TilawaListeningContext,
    options?: { forceRestartCapture?: boolean; explicitMode?: TilawaAudioInputMode }
  ): Promise<void> {
    if (options?.explicitMode) {
      this.setAudioInputMode(options.explicitMode);
    }
    const desiredMode = options?.explicitMode ?? this.getEffectiveAudioInputMode();

    // If audio capture is already open & matches desired mode/device, retarget seamlessly without dropping audio!
    if (
      !options?.forceRestartCapture &&
      this._state.isListening &&
      this.hasActiveAudioStream() &&
      this.audioCtx &&
      this._state.activeCaptureMode === desiredMode &&
      this.capturedMicDeviceId === this._state.selectedMicDeviceId
    ) {
      this.swapActiveSession(ctx);
      return;
    }

    await this.stopListening();
    this.pendingRetargetContext = null;
    this.activeContext = ctx;

    const usesSystemAudio =
      desiredMode === "mic+system" || desiredMode === "system";
    const desiredTier = this._state.preferredTier;
    const needsPreferredDownload =
      !this._state.isModelDownloaded &&
      this.memoryModel?.tierId !== desiredTier;

    // Acquire microphone / system audio immediately inside the user tap gesture BEFORE any async model download
    // so browser user activation never expires and recitation starts on the very first tap!
    let preAcquiredAudio: GestureAudioHandle | null = null;
    if (usesSystemAudio || needsPreferredDownload) {
      try {
        preAcquiredAudio = await this.acquireGestureAudio(desiredMode);
      } catch (err) {
        this.updateState((s) => ({
          ...s,
          isInitializing: false,
          isListening: false,
          engineError: err instanceof Error ? err.message : String(err),
        }));
        return;
      }
    }

    if (needsPreferredDownload) {
      const hasDesired = await this.hasStoredTier(desiredTier);
      if (!hasDesired) {
        let ok = await this.downloadModel(desiredTier);
        // Offline fallback: if Studio ("full") download cannot reach CDN offline, gracefully use bundled/cached "lite"!
        if (!ok && desiredTier === "full") {
          const hasLiteFallback = await this.hasStoredTier("lite");
          ok = hasLiteFallback || (await this.downloadModel("lite"));
          if (ok) {
            this.savePreferredTier("full");
          }
        }
        if (!ok) {
          if (preAcquiredAudio) {
            this.disposeGestureAudioHandle(preAcquiredAudio);
          }
          return;
        }
        await this.ensureEngineInitialized().catch(() => {});
      }
    }

    let gestureAudio: GestureAudioHandle;
    if (preAcquiredAudio) {
      gestureAudio = preAcquiredAudio;
      if (gestureAudio.ctx.state === "suspended") {
        await gestureAudio.ctx.resume().catch(() => {});
      }
    } else {
      try {
        gestureAudio = await this.acquireGestureAudio(desiredMode);
        if (gestureAudio.ctx.state === "suspended") {
          await gestureAudio.ctx.resume().catch(() => {});
        }
        if (needsPreferredDownload && gestureAudio.ctx.state !== "running") {
          // iOS Safari expired user activation during multi-second first-time download; engine is now 100% warm for immediate next tap
          this.disposeGestureAudioHandle(gestureAudio);
          return;
        }
      } catch (err) {
        this.updateState((s) => ({
          ...s,
          isInitializing: false,
          isListening: false,
          engineError: err instanceof Error ? err.message : String(err),
        }));
        return;
      }
    }

    this.updateState((s) => ({
      ...s,
      isInitializing: true,
      isListening: false,
      isFreeMode: Boolean(ctx.allowFreeJump),
      trackingState: "acquiring",
      activeWord: null,
      mistakes: [],
      engineError: null,
      latestAlert: null,
    }));

    try {
      await this.ensureEngineInitialized();
      if (!this.workerReady) {
        const rt = this.runtime ?? (await loadTilawaRuntime());
        this.runtime = rt;
        if (!this.engine || !this.referenceIndex) {
          throw new Error("Engine not ready");
        }
      }

      const finalCtx = this.pendingRetargetContext ?? ctx;
      this.pendingRetargetContext = null;
      await this.mountMicSession(finalCtx);

      await this.attachAudioToSession(gestureAudio);
    } catch (err: unknown) {
      this.disposeGestureAudioHandle(gestureAudio);
      await this.stopListening();
      this.updateState((s) => ({
        ...s,
        isInitializing: false,
        isListening: false,
        isFreeMode: false,
        trackingState: "idle",
        engineError: err instanceof Error ? err.message : String(err),
      }));
    }
  }

  async startListening(
    surahId: number,
    fromAyah: number,
    toAyah: number,
    extra?: Partial<TilawaListeningContext>
  ): Promise<void> {
    return this.startListeningWithContext({
      surahId,
      anchorAyah: extra?.anchorAyah ?? fromAyah,
      fromAyah,
      toAyah,
      allowedSurahs: extra?.allowedSurahs,
      priorRanges: extra?.priorRanges,
      allowFreeJump: extra?.allowFreeJump ?? false,
    });
  }

  async startFreeListening(anchor?: {
    surahId: number;
    anchorAyah: number;
    priorRanges?: TilawaPriorAyahRange[];
  }): Promise<void> {
    return this.startListeningWithContext({
      surahId: anchor?.surahId ?? 1,
      anchorAyah: anchor?.anchorAyah ?? 1,
      priorRanges: anchor?.priorRanges,
      allowedSurahs: null,
      allowFreeJump: true,
    });
  }

  private async attachAudioToSession(
    gestureAudio: GestureAudioHandle
  ): Promise<void> {
    const { micStream, systemStream, mode, micDeviceId, ctx } = gestureAudio;
    this.micStream = micStream;
    this.systemStream = systemStream;
    this.capturedMicDeviceId = micDeviceId;
    this.audioCtx = ctx;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const ResamplerCtor = await loadAudioResampler();
    const resampler = new ResamplerCtor(ctx.sampleRate, TARGET_SAMPLE_RATE);
    let pendingPcm = new Float32Array(0);
    let draining = false;
    const hasActiveTarget = () =>
      (this.workerReady && this.workerMicActive) || Boolean(this.session);

    const drainPending = async () => {
      if (draining) return;
      draining = true;
      try {
        while (pendingPcm.length >= CHUNK_SAMPLES && hasActiveTarget()) {
          const take = Math.min(pendingPcm.length, MAX_DRAIN_SAMPLES);
          const chunk = pendingPcm.slice(0, take);
          pendingPcm = pendingPcm.slice(take);

          let sumSq = 0;
          for (let i = 0; i < chunk.length; i++) {
            sumSq += chunk[i] * chunk[i];
          }
          const rms = Math.sqrt(sumSq / chunk.length);
          const level = Math.round(Math.max(0, Math.min(1, rms * 5.0)) * 20) / 20;
          if (Math.abs(level - this._state.micLevel) >= 0.12) {
            this.updateState((s) => ({ ...s, micLevel: level }));
          }

          if (this.workerReady && this.workerMicActive) {
            const buf = chunk.buffer as ArrayBuffer;
            await this.sendWorkerRequest(
              {
                type: "pushAudio",
                sessionId: "mic",
                pcmBuffer: buf,
                sampleRate: TARGET_SAMPLE_RATE,
              },
              [buf]
            ).catch(() => {});
          } else {
            const targetSess = this.session;
            if (!targetSess) break;
            await targetSess.pushAudio(chunk, TARGET_SAMPLE_RATE).catch(() => {});
          }
        }
      } finally {
        draining = false;
        if (pendingPcm.length >= CHUNK_SAMPLES && hasActiveTarget()) {
          void drainPending();
        }
      }
    };

    const handleRawFrame = (raw: Float32Array) => {
      if (!hasActiveTarget()) return;
      const resampled = resampler.push(raw);
      if (!resampled.length) return;

      const totalLen = pendingPcm.length + resampled.length;
      if (totalLen > MAX_BACKLOG_SAMPLES) {
        // Drop stale oldest backlog if a slow mobile CPU ever paused so tracking stays real-time!
        const keepOld = Math.max(0, MAX_BACKLOG_SAMPLES - resampled.length);
        const trimmed = new Float32Array(keepOld + resampled.length);
        if (keepOld > 0) {
          trimmed.set(pendingPcm.subarray(pendingPcm.length - keepOld), 0);
        }
        trimmed.set(resampled, keepOld);
        pendingPcm = trimmed;
      } else {
        const combined = new Float32Array(totalLen);
        combined.set(pendingPcm, 0);
        combined.set(resampled, pendingPcm.length);
        pendingPcm = combined;
      }

      if (pendingPcm.length >= CHUNK_SAMPLES && !draining) {
        void drainPending();
      }
    };

    const mixBus = ctx.createGain();
    mixBus.gain.value = 1.0;
    try {
      mixBus.channelCount = 1;
      mixBus.channelCountMode = "explicit";
      mixBus.channelInterpretation = "speakers";
    } catch {
      // Some older WebKit builds restrict explicit channelCount on GainNode; WORKLET_CODE also downmixes cleanly.
    }

    const createdNodes: AudioNode[] = [mixBus];

    if (micStream && micStream.getAudioTracks().length > 0) {
      const micSource = ctx.createMediaStreamSource(micStream);
      micSource.connect(mixBus);
      createdNodes.push(micSource);
      for (const track of micStream.getAudioTracks()) {
        track.addEventListener(
          "ended",
          () => {
            if (this.micStream !== micStream) return;
            try {
              micSource.disconnect();
            } catch {
              // ignore
            }
            this.micStream = null;
            if (this.systemStream) {
              this.updateState((s) => ({ ...s, activeCaptureMode: "system" }));
            } else {
              void this.stopListening();
            }
          },
          { once: true }
        );
      }
    }

    if (systemStream && systemStream.getAudioTracks().length > 0) {
      const sysSource = ctx.createMediaStreamSource(systemStream);
      sysSource.connect(mixBus);
      createdNodes.push(sysSource);
      const handleSystemEnded = () => {
        if (this.systemStream !== systemStream) return;
        try {
          sysSource.disconnect();
        } catch {
          // ignore
        }
        systemStream.getTracks().forEach((t) => t.stop());
        this.systemStream = null;
        if (this.micStream) {
          this.updateState((s) => ({ ...s, activeCaptureMode: "mic" }));
        } else {
          void this.stopListening();
        }
      };
      for (const track of systemStream.getTracks()) {
        track.addEventListener("ended", handleSystemEnded, { once: true });
      }
    }

    const mute = ctx.createGain();
    mute.gain.value = 0;
    createdNodes.push(mute);
    this.mixNodes = createdNodes;

    if (ctx.audioWorklet) {
      const blobUrl = URL.createObjectURL(
        new Blob([WORKLET_CODE], { type: "application/javascript" })
      );
      await ctx.audioWorklet.addModule(blobUrl);
      URL.revokeObjectURL(blobUrl);

      const tap = new AudioWorkletNode(ctx, "tilawa-tap");
      tap.port.onmessage = (ev: MessageEvent<Float32Array>) =>
        handleRawFrame(ev.data);
      mixBus.connect(tap);
      tap.connect(mute).connect(ctx.destination);
      this.tapNode = tap;
    } else {
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      proc.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        handleRawFrame(new Float32Array(ch));
      };
      mixBus.connect(proc);
      proc.connect(mute).connect(ctx.destination);
      this.tapNode = proc;
    }

    this.updateState((s) => ({
      ...s,
      isInitializing: false,
      isListening: true,
      activeCaptureMode: mode,
      isFreeMode: Boolean(this.activeContext?.allowFreeJump),
      engineError: null,
    }));
  }

  async stopListening(): Promise<void> {
    this.pendingRetargetContext = null;
    this.activeContext = null;
    this.hasLockedInSession = false;
    this.lastLockedWord = null;
    this.capturedMicDeviceId = "";

    if (this.tapNode) {
      if ("port" in this.tapNode && (this.tapNode as AudioWorkletNode).port) {
        (this.tapNode as AudioWorkletNode).port.onmessage = null;
      }
      try {
        this.tapNode.disconnect();
      } catch {
        // ignore
      }
      this.tapNode = null;
    }
    if (this.mixNodes.length > 0) {
      for (const n of this.mixNodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      this.mixNodes = [];
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.systemStream) {
      this.systemStream.getTracks().forEach((t) => t.stop());
      this.systemStream = null;
    }
    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }
    if (this.workerMicActive) {
      this.workerMicActive = false;
      this.workerMicGeneration++;
      await this.sendWorkerRequest({
        type: "endSession",
        sessionId: "mic",
      }).catch(() => {});
      this.workerEventHandlers.delete("mic");
    }
    this.activeGuard = null;
    if (this.unsubSession) {
      this.unsubSession();
      this.unsubSession = null;
    }
    if (this.session) {
      const s = this.session;
      this.session = null;
      try {
        await s.end();
      } catch {
        // ignore
      }
      try {
        s.dispose();
      } catch {
        // ignore
      }
    }

    this.updateState((s) => ({
      ...s,
      isInitializing: false,
      isListening: false,
      activeCaptureMode: null,
      isFreeMode: false,
      trackingState: "idle",
      micLevel: 0,
      engineError: null,
    }));
  }

  private handleGuardedEvent(
    sourceSess: TilawaSession,
    guard: RecitationGuardType,
    rawEv: EngineEvent
  ): void {
    if (this.session !== sourceSess) return;

    let events: EngineEvent[];
    try {
      events = guard.push(rawEv);
    } catch {
      events = [rawEv];
    }
    for (const ev of events) {
      this.processEvent(ev);
    }
  }

  private processEvent(ev: EngineEvent): void {
    if (ev.type === "position") {
      const trState = ev.state ?? "acquiring";
      const hasHoldOrLoss = ev.hold === "start" || trState !== "locked";
      const nowMs = Date.now();
      let pos: TilawaWordPosition | null = null;

      if (trState === "locked") {
        this.hasLockedInSession = true;
        if (ev.observed && ev.observed.length > 0 && ev.observed[0]?.word) {
          const top = ev.observed[0];
          const w = top.word;
          pos = {
            surah: w.surah,
            ayah: w.ayah,
            word: w.word,
            confidence: top.confidence ?? 0,
            timestampMs: nowMs,
            wordKey: `${w.surah}:${w.ayah}:${w.word}`,
          };
        } else if (ev.expected) {
          const w = ev.expected;
          pos = {
            surah: w.surah,
            ayah: w.ayah,
            word: w.word,
            confidence: 1,
            timestampMs: nowMs,
            wordKey: `${w.surah}:${w.ayah}:${w.word}`,
          };
        }
      } else if (
        !this.hasLockedInSession &&
        (trState === "acquiring" || trState === "ambiguous") &&
        ev.observed &&
        ev.observed.length > 0 &&
        ev.observed[0]?.word
      ) {
        // Immediate Word-1/Word-2 cursor wake-up when top candidate cleanly fits the visible anchor ayah
        const top = ev.observed[0];
        const w = top.word;
        const ctx = this.activeContext;
        const allowedMatch =
          this.sessionAllowedSurahs === null ||
          this.sessionAllowedSurahs.has(w.surah);
        const nearVisibleAnchor =
          ctx !== null &&
          w.surah === ctx.surahId &&
          Math.abs(w.ayah - ctx.anchorAyah) <= 2;
        if (
          allowedMatch &&
          nearVisibleAnchor &&
          (top.per ?? 1) <= 0.15 &&
          (top.confidence ?? 0) >= 0.45
        ) {
          pos = {
            surah: w.surah,
            ayah: w.ayah,
            word: w.word,
            confidence: top.confidence ?? 0.5,
            timestampMs: nowMs,
            wordKey: `${w.surah}:${w.ayah}:${w.word}`,
            provisional: true,
          };
        }
      }

      const validPos =
        pos && pos.surah >= 1 && pos.surah <= 114 && pos.ayah > 0 ? pos : null;
      if (validPos && !validPos.provisional) {
        this.lastLockedWord = validPos;
      }
      this.updateState((current) => {
        const nextWord = validPos ?? current.activeWord;
        const wordUnchanged = nextWord?.wordKey === current.activeWord?.wordKey;
        if (
          wordUnchanged &&
          current.trackingState === trState &&
          (!hasHoldOrLoss || nowMs - current.lastHoldOrLossMs < 400)
        ) {
          return current;
        }
        return {
          ...current,
          trackingState: trState,
          lastHoldOrLossMs: hasHoldOrLoss ? nowMs : current.lastHoldOrLossMs,
          activeWord: nextWord,
        };
      });
    } else if (ev.type === "checker") {
      const id = ev.id ?? "";
      const stateStr = ev.state ?? "";
      const errorClass = ev.errorClass ?? "wrong_word";
      if (!id) return;

      // Strictly clear resolved or uncertain issues; NEVER surface unconfirmed suspicions as mistakes.
      if (stateStr === "resolved" || stateStr === "uncertain") {
        this.updateState((current) => {
          if (!current.mistakes.some((m) => m.id === id) && current.latestAlert?.id !== id) {
            return current;
          }
          return {
            ...current,
            mistakes: current.mistakes.filter((m) => m.id !== id),
            latestAlert:
              current.latestAlert?.id === id ? null : current.latestAlert,
          };
        });
      } else if (stateStr === "confirmed") {
        const loc = ev.location as unknown as {
          surah?: number;
          ayah?: number;
          word?: number;
          from?: { surah: number; ayah: number; word: number };
          to?: { surah: number; ayah: number; word: number };
        };
        const ref = loc?.from ?? loc;
        const toObj = loc?.to;
        const surah = ref?.surah ?? 0;
        const ayah = ref?.ayah ?? 0;
        const word = Math.max(1, ref?.word ?? 1);
        const endAyah = Math.max(ayah, toObj?.ayah ?? ayah);
        const endWord = Math.max(1, toObj?.word ?? word);

        if (surah >= 1 && surah <= 114 && ayah > 0) {
          if (
            !this._state.tajweedMistakesEnabled &&
            isTajweedOrPronunciationMistake(errorClass)
          ) {
            return;
          }
          const category = classifyTilawaMistake(errorClass);
          const mistake: TilawaMistake = {
            id,
            errorClass,
            category,
            surah,
            ayah,
            word,
            endAyah,
            endWord,
            isConfirmed: true,
            timestampMs: Date.now(),
            wordKey: `${surah}:${ayah}:${word}`,
            isSkip:
              errorClass === "omitted_word" || errorClass === "skipped_passage",
            ...(ev.expected !== undefined ? { expected: ev.expected } : {}),
            ...(ev.observed !== undefined ? { observed: ev.observed } : {}),
            ...(ev.madd !== undefined ? { madd: ev.madd } : {}),
          };

          this.updateState((current) => {
            const filtered = current.mistakes.filter((m) => m.id !== id);
            return {
              ...current,
              mistakes: [...filtered, mistake],
              latestAlert: mistake,
            };
          });
        }
      }
    }
  }

  /**
   * Lets the on-device Tilawa ONNX model "hear" an HTMLAudioElement (Sheikh recitation)
   * directly via Web Audio 16kHz PCM resampling—zero speaker-to-mic noise, zero mic prompt,
   * and independent of the user's own microphone session!
   */
  async attachMediaElementTracker(
    audioEl: HTMLAudioElement,
    initialCtx: TilawaListeningContext,
    onWord: (pos: TilawaWordPosition) => void
  ): Promise<ExternalAudioTrackerHandle> {
    const ready = await this.refreshModelStatus();
    if (!ready && this._state.cachedTier === null) {
      const desired = this._state.preferredTier;
      let ok = await this.downloadModel(desired);
      if (!ok && desired === "full") {
        ok = (await this.hasStoredTier("lite")) || (await this.downloadModel("lite"));
      }
      if (!ok) throw new Error("Could not load voice model");
    }
    await this.ensureEngineInitialized();
    const ResamplerCtor = await loadAudioResampler();
    const useWorker = this.workerReady;
    if (!useWorker) {
      const rt = this.runtime ?? (await loadTilawaRuntime());
      this.runtime = rt;
      if (!this.engine || !this.referenceIndex) {
        throw new Error("Engine not ready");
      }
    }

    const mediaSessionId = `media-${++this.workerMediaSeq}`;
    let currentCtx = initialCtx;
    let activeSess: TilawaSession | null = null;
    let unsub: (() => void) | null = null;
    let disposed = false;

    const emitLockedEvents = (events: EngineEvent[]) => {
      const nowMs = Date.now();
      for (const ev of events) {
        if (ev.type === "position" && ev.state === "locked") {
          const top = ev.observed?.[0]?.word ?? ev.expected;
          if (top && top.surah >= 1 && top.surah <= 114 && top.ayah > 0) {
            onWord({
              surah: top.surah,
              ayah: top.ayah,
              word: top.word,
              confidence: ev.observed?.[0]?.confidence ?? 0.9,
              timestampMs: nowMs,
              wordKey: `${top.surah}:${top.ayah}:${top.word}`,
            });
          }
        }
      }
    };

    const mountSession = (nextCtx: TilawaListeningContext) => {
      if (disposed) return;
      currentCtx = nextCtx;
      if (useWorker) {
        this.workerEventHandlers.set(mediaSessionId, (events) => {
          if (!disposed) emitLockedEvents(events);
        });
        void this.sendWorkerRequest({
          type: "startSession",
          sessionId: mediaSessionId,
          ctx: nextCtx,
          tajweedMistakesEnabled: false,
          disablePronunciation: true,
        }).catch(() => {});
        return;
      }
      if (!this.runtime || !this.engine || !this.referenceIndex) {
        return;
      }
      if (unsub) {
        unsub();
        unsub = null;
      }
      if (activeSess) {
        const old = activeSess;
        activeSess = null;
        try {
          old.dispose();
        } catch {
          // ignore
        }
      }
      const { sess, guard } = this.buildSessionForContext(this.runtime, nextCtx, {
        disablePronunciation: true,
      });
      activeSess = sess;
      unsub = sess.subscribe((rawEv) => {
        if (disposed || activeSess !== sess) return;
        let events: EngineEvent[];
        try {
          events = guard.push(rawEv);
        } catch {
          events = [rawEv];
        }
        emitLockedEvents(events);
      });
    };

    mountSession(initialCtx);

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    const maybeCapture = audioEl as HTMLAudioElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };

    let dedicatedCtx: AudioContext | null = null;
    let sourceNode: AudioNode;
    let workletCtx: AudioContext;
    let workletAlreadyLoaded = false;

    const capturedStream =
      typeof maybeCapture.captureStream === "function"
        ? maybeCapture.captureStream()
        : typeof maybeCapture.mozCaptureStream === "function"
          ? maybeCapture.mozCaptureStream()
          : null;

    if (capturedStream && capturedStream.getAudioTracks().length > 0) {
      dedicatedCtx = new AudioCtx();
      if (dedicatedCtx.state === "suspended") {
        await dedicatedCtx.resume();
      }
      sourceNode = dedicatedCtx.createMediaStreamSource(capturedStream);
      workletCtx = dedicatedCtx;
    } else {
      let cached = mediaElementAudioGraphCache.get(audioEl);
      if (!cached) {
        const sharedCtx = new AudioCtx();
        const elemSource = sharedCtx.createMediaElementSource(audioEl);
        elemSource.connect(sharedCtx.destination);
        cached = { ctx: sharedCtx, source: elemSource, workletLoaded: false };
        mediaElementAudioGraphCache.set(audioEl, cached);
      }
      if (cached.ctx.state === "suspended") {
        await cached.ctx.resume();
      }
      sourceNode = cached.source;
      workletCtx = cached.ctx;
      workletAlreadyLoaded = cached.workletLoaded;
    }

    const resampler = new ResamplerCtor(workletCtx.sampleRate, TARGET_SAMPLE_RATE);
    let pendingPcm = new Float32Array(0);
    let localBusy = false;
    const hasMediaTarget = () => useWorker || Boolean(activeSess);

    const drainLocalPending = () => {
      if (localBusy || disposed || !hasMediaTarget() || audioEl.paused) return;
      if (pendingPcm.length < CHUNK_SAMPLES) return;
      localBusy = true;
      const drainLen = Math.min(pendingPcm.length, MAX_DRAIN_SAMPLES);
      const chunk = pendingPcm.slice(0, drainLen);
      pendingPcm = pendingPcm.slice(drainLen);
      const pushPromise = useWorker
        ? (() => {
            const buf = chunk.buffer as ArrayBuffer;
            return this.sendWorkerRequest(
              {
                type: "pushAudio",
                sessionId: mediaSessionId,
                pcmBuffer: buf,
                sampleRate: TARGET_SAMPLE_RATE,
              },
              [buf]
            );
          })()
        : (() => {
            const targetSess = activeSess;
            return Promise.resolve(
              !disposed && targetSess && activeSess === targetSess
                ? targetSess.pushAudio(chunk, TARGET_SAMPLE_RATE)
                : undefined
            );
          })();
      pushPromise
        .catch(() => {})
        .finally(() => {
          localBusy = false;
          if (!disposed && pendingPcm.length >= CHUNK_SAMPLES) {
            drainLocalPending();
          }
        });
    };

    const handleRawFrame = (raw: Float32Array) => {
      if (disposed || !hasMediaTarget() || audioEl.paused) return;
      const resampled = resampler.push(raw);
      if (!resampled.length) return;

      let combined = new Float32Array(pendingPcm.length + resampled.length);
      combined.set(pendingPcm, 0);
      combined.set(resampled, pendingPcm.length);
      if (combined.length > MAX_BACKLOG_SAMPLES) {
        combined = combined.slice(combined.length - MAX_BACKLOG_SAMPLES);
      }
      pendingPcm = combined;
      drainLocalPending();
    };

    const mute = workletCtx.createGain();
    mute.gain.value = 0;
    let localTap: AudioNode | null = null;

    if (workletCtx.audioWorklet) {
      if (!workletAlreadyLoaded) {
        const blobUrl = URL.createObjectURL(
          new Blob([WORKLET_CODE], { type: "application/javascript" })
        );
        await workletCtx.audioWorklet.addModule(blobUrl);
        URL.revokeObjectURL(blobUrl);
        const cached = mediaElementAudioGraphCache.get(audioEl);
        if (cached && cached.ctx === workletCtx) {
          cached.workletLoaded = true;
        }
      }
      const tap = new AudioWorkletNode(workletCtx, "tilawa-tap");
      tap.port.onmessage = (ev: MessageEvent<Float32Array>) =>
        handleRawFrame(ev.data);
      sourceNode.connect(tap);
      tap.connect(mute).connect(workletCtx.destination);
      localTap = tap;
    } else {
      const proc = workletCtx.createScriptProcessor(2048, 1, 1);
      proc.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        handleRawFrame(new Float32Array(ch));
      };
      sourceNode.connect(proc);
      proc.connect(mute).connect(workletCtx.destination);
      localTap = proc;
    }

    return {
      retarget: (nextCtx: TilawaListeningContext) => {
        if (disposed) return;
        if (
          nextCtx.surahId === currentCtx.surahId &&
          Math.abs(nextCtx.anchorAyah - currentCtx.anchorAyah) <= 1
        ) {
          currentCtx = nextCtx;
          return;
        }
        pendingPcm = new Float32Array(0);
        mountSession(nextCtx);
      },
      dispose: async () => {
        if (disposed) return;
        disposed = true;
        if (localTap) {
          if ("port" in localTap && (localTap as AudioWorkletNode).port) {
            (localTap as AudioWorkletNode).port.onmessage = null;
          }
          try {
            sourceNode.disconnect(localTap);
          } catch {
            // ignore
          }
          try {
            localTap.disconnect();
          } catch {
            // ignore
          }
          localTap = null;
        }
        try {
          mute.disconnect();
        } catch {
          // ignore
        }
        if (useWorker) {
          this.workerEventHandlers.delete(mediaSessionId);
          await this.sendWorkerRequest({
            type: "disposeSession",
            sessionId: mediaSessionId,
          }).catch(() => {});
        }
        if (unsub) {
          unsub();
          unsub = null;
        }
        if (activeSess) {
          const s = activeSess;
          activeSess = null;
          try {
            s.dispose();
          } catch {
            // ignore
          }
        }
        if (dedicatedCtx) {
          await dedicatedCtx.close().catch(() => {});
          dedicatedCtx = null;
        }
      },
    };
  }
}

const mediaElementAudioGraphCache = new WeakMap<
  HTMLAudioElement,
  {
    ctx: AudioContext;
    source: MediaElementAudioSourceNode;
    workletLoaded: boolean;
  }
>();

export interface ExternalAudioTrackerHandle {
  retarget: (nextCtx: TilawaListeningContext) => void;
  dispose: () => Promise<void>;
}
const globalForTilawa = globalThis as unknown as {
  __khatmTilawaEngineSingleton?: TilawaWebEngine;
};

export const tilawaEngine: TilawaWebEngine =
  globalForTilawa.__khatmTilawaEngineSingleton ??
  (globalForTilawa.__khatmTilawaEngineSingleton = new TilawaWebEngine());

export function useTilawaState(): TilawaUiState {
  return useSyncExternalStore(tilawaEngine.subscribe, tilawaEngine.getState);
}

let cachedReaderTilawaSlice: TilawaUiState | null = null;

function getReaderTilawaSlice(): TilawaUiState {
  const s = tilawaEngine.getState();
  if (
    cachedReaderTilawaSlice &&
    cachedReaderTilawaSlice.isModelDownloaded === s.isModelDownloaded &&
    cachedReaderTilawaSlice.preferredTier === s.preferredTier &&
    cachedReaderTilawaSlice.cachedTier === s.cachedTier &&
    cachedReaderTilawaSlice.isWordVerifierReady === s.isWordVerifierReady &&
    cachedReaderTilawaSlice.tajweedMistakesEnabled === s.tajweedMistakesEnabled &&
    cachedReaderTilawaSlice.isDownloadingModel === s.isDownloadingModel &&
    cachedReaderTilawaSlice.downloadProgress === s.downloadProgress &&
    cachedReaderTilawaSlice.isInitializing === s.isInitializing &&
    cachedReaderTilawaSlice.isListening === s.isListening &&
    cachedReaderTilawaSlice.isFreeMode === s.isFreeMode &&
    cachedReaderTilawaSlice.audioInputMode === s.audioInputMode &&
    cachedReaderTilawaSlice.activeCaptureMode === s.activeCaptureMode &&
    cachedReaderTilawaSlice.selectedMicDeviceId === s.selectedMicDeviceId &&
    cachedReaderTilawaSlice.systemAudioSupported === s.systemAudioSupported &&
    cachedReaderTilawaSlice.trackingState === s.trackingState &&
    cachedReaderTilawaSlice.activeWord?.wordKey === s.activeWord?.wordKey &&
    cachedReaderTilawaSlice.lastHoldOrLossMs === s.lastHoldOrLossMs &&
    cachedReaderTilawaSlice.mistakes === s.mistakes &&
    cachedReaderTilawaSlice.latestAlert === s.latestAlert &&
    cachedReaderTilawaSlice.engineError === s.engineError
  ) {
    return cachedReaderTilawaSlice;
  }
  cachedReaderTilawaSlice = s;
  return s;
}

/**
 * High-performance reader selector that ignores `micLevel` RMS fluctuations,
 * waking the Mushaf reader strictly on actual word/ayah/mistake/status transitions.
 */
export function useTilawaReaderState(): TilawaUiState {
  return useSyncExternalStore(tilawaEngine.subscribe, getReaderTilawaSlice);
}
