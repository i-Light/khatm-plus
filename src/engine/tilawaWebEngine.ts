import { useSyncExternalStore } from "react";
import type { OrtModule } from "./tilawa-core/runtime/ort";
import type { InferenceBackend, LoadedModel } from "./tilawa-core/runtime/model";
import type { TilawaSession } from "./tilawa-core/session";
import type { createEngine as CreateEngineFn } from "./tilawa-core/index";
import type { EngineEvent, ReferenceIndex } from "./tilawa-core/engine/index";
import type { RecitationGuard as RecitationGuardType } from "./recitation-guard";

interface TilawaRuntimeModules {
  ort: typeof import("onnxruntime-web");
  createEngine: typeof import("./tilawa-core/index").createEngine;
  loadReferenceIndex: typeof import("./tilawa-core/index").loadReferenceIndex;
  MODEL_REGISTRY: typeof import("./tilawa-core/registry").MODEL_REGISTRY;
  BUNDLED_PHRASES: typeof import("./tilawa-core/tilawa").BUNDLED_PHRASES;
  Resampler: typeof import("./tilawa-core/runtime/audio").Resampler;
  ortBackend: typeof import("./tilawa-core/runtime/ort").ortBackend;
  RecitationGuard: typeof import("./recitation-guard").RecitationGuard;
}

let tilawaRuntimePromise: Promise<TilawaRuntimeModules> | null = null;

function loadTilawaRuntime(): Promise<TilawaRuntimeModules> {
  if (!tilawaRuntimePromise) {
    tilawaRuntimePromise = Promise.all([
      import("onnxruntime-web"),
      import("./tilawa-core/index"),
      import("./tilawa-core/registry"),
      import("./tilawa-core/tilawa"),
      import("./tilawa-core/runtime/audio"),
      import("./tilawa-core/runtime/ort"),
      import("./recitation-guard"),
    ]).then(([ort, core, registry, tilawa, audio, ortMod, guardMod]) => ({
      ort,
      createEngine: core.createEngine,
      loadReferenceIndex: core.loadReferenceIndex,
      MODEL_REGISTRY: registry.MODEL_REGISTRY,
      BUNDLED_PHRASES: tilawa.BUNDLED_PHRASES,
      Resampler: audio.Resampler,
      ortBackend: ortMod.ortBackend,
      RecitationGuard: guardMod.RecitationGuard,
    })).catch((err) => {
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
}

export interface TilawaMistake {
  id: string;
  errorClass: string;
  surah: number;
  ayah: number;
  word: number;
  endAyah: number;
  endWord: number;
  isConfirmed: boolean;
  timestampMs: number;
  wordKey: string;
  isSkip: boolean;
}

export type TilawaModelTierId = "lite" | "full";

export interface TilawaUiState {
  isModelDownloaded: boolean;
  cachedTier: TilawaModelTierId | null;
  isDownloadingModel: boolean;
  downloadingTier: TilawaModelTierId | null;
  downloadProgress: number;
  downloadError: string | null;
  isInitializing: boolean;
  isListening: boolean;
  isFreeMode: boolean;
  trackingState: string;
  micLevel: number;
  activeWord: TilawaWordPosition | null;
  lastHoldOrLossMs: number;
  mistakes: TilawaMistake[];
  latestAlert: TilawaMistake | null;
  engineError: string | null;
}

const MODEL_SPECS: Record<
  TilawaModelTierId,
  {
    localUrl: string;
    urls: string[];
    cacheKey: string;
    bytes: number;
    sha256: string;
  }
> = {
  lite: {
    localUrl: `${import.meta.env.BASE_URL}model/tilawa-v2-lite-c16-l128-int8-v1.onnx`,
    urls: [
      `${import.meta.env.BASE_URL}model/tilawa-v2-lite-c16-l128-int8-v1.onnx`,
      "https://tilawa.dev/v2/models/tilawa-v2-lite-c16-l128-int8/1/model.onnx",
    ],
    cacheKey: "https://tilawa.models/tilawa-v2-lite-c16-l128-int8-v1.onnx",
    bytes: 24_684_101,
    sha256: "46a9eb19dd20174dd7236364202f98d6f35027c6aba9e1c550d4ad69f34557af",
  },
  full: {
    localUrl: `${import.meta.env.BASE_URL}model/tilawa-v2-full-c16-l128-int8-v1.onnx`,
    urls: [
      `${import.meta.env.BASE_URL}model/tilawa-v2-full-c16-l128-int8-v1.onnx`,
      "https://ksa402.github.io/Quran-Tajweed-Web/model/tilawa-v2-full-c16-l128-int8-v1.onnx",
      "https://tilawa.dev/v2/models/tilawa-v2-full-c16-l128-int8/1/model.onnx",
    ],
    cacheKey: "https://tilawa.models/tilawa-v2-full-c16-l128-int8-v1.onnx",
    bytes: 67_805_289,
    sha256: "755f72bd74d7a1867823ad1a5849c04439454a0fbf571713a49168a01c157f8a",
  },
};

const CACHE_NAME = "tilawa-models-v1";
const IDB_NAME = "tilawa-models-idb";
const IDB_STORE = "models";
const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 2560; // 160 ms at 16 kHz

const WORKLET_CODE = `
registerProcessor("tilawa-tap", class extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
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
  const paddedLen = (((len + 9 + 63) >> 6) << 6);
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

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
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
      const copy = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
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

// IndexedDB fallback for HTTP LAN contexts where window.caches is undefined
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

async function idbGetBytes(key: string): Promise<Uint8Array | null> {
  const db = await openModelIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const res = req.result;
        db.close();
        if (res instanceof Uint8Array && res.byteLength >= 10_000_000) {
          resolve(res);
        } else if (res instanceof ArrayBuffer && res.byteLength >= 10_000_000) {
          resolve(new Uint8Array(res));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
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

async function idbHasKey(key: string): Promise<boolean> {
  const db = await openModelIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getKey(key);
      req.onsuccess = () => {
        db.close();
        resolve(req.result !== undefined);
      };
      req.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbDeleteKey(key: string): Promise<void> {
  const db = await openModelIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(key);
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

async function warmupBackend(backend: InferenceBackend, manifest: LoadedModel["manifest"]) {
  const feeds: Parameters<InferenceBackend["run"]>[0] = {
    x: {
      type: "float32",
      data: new Float32Array(manifest.window * manifest.fbank.mels).fill(manifest.fbank.padValue),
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

interface GestureMicHandle {
  stream: MediaStream;
  ctx: AudioContext;
}

class TilawaWebEngine {
  private _state: TilawaUiState = {
    isModelDownloaded: false,
    cachedTier: null,
    isDownloadingModel: false,
    downloadingTier: null,
    downloadProgress: 0,
    downloadError: null,
    isInitializing: false,
    isListening: false,
    isFreeMode: false,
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
  private memoryModel: { bytes: Uint8Array; tierId: TilawaModelTierId } | null = null;

  private engine: ReturnType<typeof CreateEngineFn> | null = null;
  private loadedEngineTier: TilawaModelTierId | null = null;
  private referenceIndex: ReferenceIndex | null = null;
  private backend: InferenceBackend | null = null;
  private runtime: TilawaRuntimeModules | null = null;
  private initPromise: Promise<void> | null = null;

  private session: TilawaSession | null = null;
  private unsubSession: (() => void) | null = null;

  private micStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private tapNode: AudioNode | null = null;
  private pushQueue: Promise<unknown> = Promise.resolve();

  getState = (): TilawaUiState => this._state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private updateState(updater: (prev: TilawaUiState) => TilawaUiState): void {
    this._state = updater(this._state);
    this.listeners.forEach((l) => l());
  }

  private async hasStoredTier(tierId: TilawaModelTierId): Promise<boolean> {
    if (this.memoryModel?.tierId === tierId) return true;
    const key = MODEL_SPECS[tierId].cacheKey;
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(CACHE_NAME);
        if (await cache.match(key)) return true;
      } catch {
        // ignore
      }
    }
    return idbHasKey(key);
  }

  async refreshModelStatus(): Promise<boolean> {
    try {
      const hasFull = await this.hasStoredTier("full");
      const hasLite = hasFull ? false : await this.hasStoredTier("lite");
      const cachedTier: TilawaModelTierId | null = hasFull
        ? "full"
        : hasLite
          ? "lite"
          : null;
      const ready = cachedTier !== null;
      this.updateState((s) => ({ ...s, isModelDownloaded: ready, cachedTier }));
      return ready;
    } catch {
      return false;
    }
  }

  private async persistModelBytes(
    tierId: TilawaModelTierId,
    bytes: Uint8Array
  ): Promise<void> {
    this.memoryModel = { bytes, tierId };
    const key = MODEL_SPECS[tierId].cacheKey;
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(
          key,
          new Response(bytes as unknown as BodyInit, {
            headers: {
              "content-type": "application/octet-stream",
              "content-length": String(bytes.byteLength),
            },
          })
        );
        return;
      } catch {
        // fall through to IndexedDB
      }
    }
    await idbPutBytes(key, bytes);
  }

  private async readCachedModelBytes(): Promise<{
    bytes: Uint8Array;
    tierId: TilawaModelTierId;
  } | null> {
    if (this.memoryModel) return this.memoryModel;

    for (const tierId of ["full", "lite"] as const) {
      const key = MODEL_SPECS[tierId].cacheKey;
      if (typeof caches !== "undefined") {
        try {
          const cache = await caches.open(CACHE_NAME);
          const match = await cache.match(key);
          if (match) {
            const buf = await match.arrayBuffer();
            if (buf.byteLength >= 10_000_000) {
              const bytes = new Uint8Array(buf);
              this.memoryModel = { bytes, tierId };
              return this.memoryModel;
            }
          }
        } catch {
          // ignore
        }
      }

      const idbBytes = await idbGetBytes(key);
      if (idbBytes) {
        this.memoryModel = { bytes: idbBytes, tierId };
        return this.memoryModel;
      }
    }
    return null;
  }

  async downloadFullModel(onComplete?: (ok: boolean) => void): Promise<boolean> {
    return this.downloadModel("full", onComplete);
  }

  async downloadModel(
    tierId: TilawaModelTierId = "lite",
    onComplete?: (ok: boolean) => void
  ): Promise<boolean> {
    if (this._state.isDownloadingModel) return false;
    const spec = MODEL_SPECS[tierId];

    // Check if this exact tier is already in Cache API or IndexedDB
    let alreadyStored = this.memoryModel?.tierId === tierId;
    if (!alreadyStored && typeof caches !== "undefined") {
      const cache = await caches.open(CACHE_NAME).catch(() => null);
      alreadyStored = Boolean(await cache?.match(spec.cacheKey));
    }
    if (!alreadyStored) {
      alreadyStored = await idbHasKey(spec.cacheKey);
    }
    if (alreadyStored) {
      this.updateState((s) => ({
        ...s,
        isModelDownloaded: true,
        cachedTier: tierId,
        downloadProgress: 1,
        downloadError: null,
      }));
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
      let fullBytes: Uint8Array | null = null;
      let lastErr: unknown = null;

      for (const url of spec.urls) {
        for (let attempt = 1; attempt <= 2 && !fullBytes; attempt++) {
          try {
            const resp = await fetch(url, { signal: abort.signal });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const ctype = (resp.headers.get("content-type") ?? "").toLowerCase();
            if (ctype.includes("text/html")) throw new Error("Not a model file");
            const totalBytes = Number(resp.headers.get("content-length")) || spec.bytes;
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
                  const fraction = Math.max(0, Math.min(1, received / totalBytes));
                  this.updateState((s) => ({ ...s, downloadProgress: fraction }));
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
              this.updateState((s) => ({ ...s, downloadProgress: 1 }));
            }

            if (bytes.byteLength < 10_000_000) {
              throw new Error("Incomplete model file");
            }

            const hex = await sha256Hex(bytes);
            if (hex.toLowerCase() !== spec.sha256.toLowerCase()) {
              lastErr = new Error("SHA-256 checksum mismatch");
              break;
            }
            fullBytes = bytes;
          } catch (e) {
            if (e instanceof DOMException && e.name === "AbortError") throw e;
            lastErr = e;
            if (
              e instanceof Error &&
              (e.message === "Not a model file" || e.message.startsWith("HTTP 404"))
            ) {
              break;
            }
            await new Promise((r) => setTimeout(r, 700 * attempt));
          }
        }
        if (fullBytes) break;
      }

      if (!fullBytes) throw lastErr ?? new Error("DOWNLOAD_FAILED");

      if (this.backend && this.loadedEngineTier !== tierId) {
        await this.backend.release().catch(() => {});
        this.backend = null;
        this.engine = null;
        this.loadedEngineTier = null;
        this.initPromise = null;
      }

      await this.persistModelBytes(tierId, fullBytes);

      this.downloadAbort = null;
      this.updateState((s) => ({
        ...s,
        isModelDownloaded: true,
        cachedTier: tierId,
        isDownloadingModel: false,
        downloadingTier: null,
        downloadProgress: 1,
        downloadError: null,
      }));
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

  async deleteModel(): Promise<void> {
    await this.stopListening();
    if (this.backend) {
      await this.backend.release().catch(() => {});
      this.backend = null;
    }
    this.memoryModel = null;
    this.engine = null;
    this.loadedEngineTier = null;
    this.initPromise = null;
    try {
      if (typeof caches !== "undefined") {
        const cache = await caches.open(CACHE_NAME);
        await cache.delete(MODEL_SPECS.full.cacheKey);
        await cache.delete(MODEL_SPECS.lite.cacheKey);
      }
    } catch {
      // ignore
    }
    await idbDeleteKey(MODEL_SPECS.full.cacheKey);
    await idbDeleteKey(MODEL_SPECS.lite.cacheKey);

    this.updateState((s) => ({
      ...s,
      isModelDownloaded: false,
      cachedTier: null,
      downloadProgress: 0,
      downloadError: null,
    }));
  }

  dismissLatestAlert(): void {
    this.updateState((s) => ({ ...s, latestAlert: null }));
  }

  clearMistakes(): void {
    this.updateState((s) => ({ ...s, mistakes: [], latestAlert: null }));
  }

  private async acquireGestureMic(): Promise<GestureMicHandle> {
    if (!navigator.mediaDevices?.getUserMedia) {
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        throw new Error(
          "Phone browsers require an HTTPS link (not plain http://) for microphone access."
        );
      }
      throw new Error("Microphone API unavailable in this browser.");
    }
    const ctx = new AudioContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      return { stream, ctx };
    } catch (e) {
      await ctx.close().catch(() => {});
      throw e;
    }
  }

  private async ensureEngineInitialized(): Promise<void> {
    if (this.engine && this.referenceIndex) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const cached = await this.readCachedModelBytes();
      if (!cached) {
        throw new Error("Model not downloaded");
      }

      const rt = await loadTilawaRuntime();
      this.runtime = rt;

      const tier =
        rt.MODEL_REGISTRY.tiers.find((t) => t.tier === cached.tierId) ??
        rt.MODEL_REGISTRY.tiers[0];
      if (!tier) {
        throw new Error("Unknown Tilawa model tier");
      }
      const modelBytes = cached.bytes;

      const baseUrl = import.meta.env.BASE_URL;
      const refPromise = (async () => {
        if (this.referenceIndex) return this.referenceIndex;
        const resp = await fetch(`${baseUrl}assets/tilawa/ref-v3.bin`);
        if (!resp.ok || !resp.body) throw new Error("Failed to fetch ref-v3.bin");
        const ds = new DecompressionStream("gzip");
        const text = await new Response(resp.body.pipeThrough(ds)).text();
        const refAsset = JSON.parse(text);
        const index = rt.loadReferenceIndex(refAsset);
        this.referenceIndex = index;
        return index;
      })();

      rt.ort.env.wasm.wasmPaths = `${window.location.origin}${baseUrl}ort/`;
      rt.ort.env.wasm.numThreads = 1;

      const backend = await rt.ortBackend(
        rt.ort as unknown as OrtModule,
        modelBytes,
        "onnxruntime-web/wasm",
        { executionProviders: ["wasm"] }
      );
      await warmupBackend(backend, tier.manifest);
      this.backend = backend;
      this.loadedEngineTier = cached.tierId;

      const reference = await refPromise;

      const model: LoadedModel = {
        manifest: tier.manifest,
        backend,
        supported: tier.supported,
      };

      this.engine = rt.createEngine({
        reference,
        phrases: rt.BUNDLED_PHRASES,
        model,
        info: {
          modelRelease: tier.version,
          modelSha256: tier.sha256,
          tier: tier.tier,
          backend: "onnxruntime-web/wasm",
        },
      });
    })().catch((err) => {
      this.initPromise = null;
      throw err;
    });

    return this.initPromise;
  }

  async startListening(surahId: number, fromAyah: number, toAyah: number): Promise<void> {
    await this.stopListening();

    // Acquire microphone inside user tap gesture FIRST (critical for iOS Safari & mobile Chrome!)
    let gestureMic: GestureMicHandle;
    try {
      gestureMic = await this.acquireGestureMic();
    } catch (err) {
      this.updateState((s) => ({
        ...s,
        isInitializing: false,
        isListening: false,
        engineError: err instanceof Error ? err.message : String(err),
      }));
      return;
    }

    this.updateState((s) => ({
      ...s,
      isInitializing: true,
      isListening: false,
      isFreeMode: false,
      trackingState: "acquiring",
      activeWord: null,
      engineError: null,
      latestAlert: null,
    }));

    try {
      const ready = await this.refreshModelStatus();
      if (!ready) {
        const ok = await this.downloadModel("lite");
        if (!ok) throw new Error("Could not load voice model");
      }
      await this.ensureEngineInitialized();
      const rt = this.runtime ?? (await loadTilawaRuntime());
      this.runtime = rt;
      if (!this.engine || !this.referenceIndex) throw new Error("Engine not ready");

      const sess = this.engine.startMemorization(
        { surah: surahId, fromAyah, toAyah },
        {
          confirm: { after: "next-word" },
          minConfidence: 0.3,
          countSelfCorrections: false,
        }
      );
      this.session = sess;
      const guard = new rt.RecitationGuard(this.referenceIndex.words, { surah: surahId });
      this.unsubSession = sess.subscribe((ev) => this.handleGuardedEvent(guard, ev));

      await this.attachMicToSession(sess, gestureMic);
    } catch (err: unknown) {
      gestureMic.stream.getTracks().forEach((t) => t.stop());
      await gestureMic.ctx.close().catch(() => {});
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

  async startFreeListening(): Promise<void> {
    await this.stopListening();

    let gestureMic: GestureMicHandle;
    try {
      gestureMic = await this.acquireGestureMic();
    } catch (err) {
      this.updateState((s) => ({
        ...s,
        isInitializing: false,
        isListening: false,
        engineError: err instanceof Error ? err.message : String(err),
      }));
      throw err;
    }

    this.updateState((s) => ({
      ...s,
      isInitializing: true,
      isListening: false,
      isFreeMode: true,
      trackingState: "acquiring",
      activeWord: null,
      mistakes: [],
      engineError: null,
      latestAlert: null,
    }));

    try {
      const ready = await this.refreshModelStatus();
      if (!ready) {
        const ok = await this.downloadModel("lite");
        if (!ok) throw new Error("Could not load voice model");
      }
      await this.ensureEngineInitialized();
      const rt = this.runtime ?? (await loadTilawaRuntime());
      this.runtime = rt;
      if (!this.engine || !this.referenceIndex) throw new Error("Engine not ready");

      const sess = this.engine.startFreeRecitation({
        confirm: { after: "next-word" },
        minConfidence: 0.3,
        countSelfCorrections: false,
      });
      this.session = sess;
      const guard = new rt.RecitationGuard(this.referenceIndex.words, { surah: null });
      this.unsubSession = sess.subscribe((ev) => this.handleGuardedEvent(guard, ev));

      await this.attachMicToSession(sess, gestureMic);
    } catch (err: unknown) {
      gestureMic.stream.getTracks().forEach((t) => t.stop());
      await gestureMic.ctx.close().catch(() => {});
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

  private async attachMicToSession(
    sess: TilawaSession,
    gestureMic: GestureMicHandle
  ): Promise<void> {
    const { stream, ctx } = gestureMic;
    this.micStream = stream;
    this.audioCtx = ctx;

    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const rt = this.runtime ?? (await loadTilawaRuntime());
    this.runtime = rt;
    const resampler = new rt.Resampler(ctx.sampleRate, TARGET_SAMPLE_RATE);
    let pendingPcm = new Float32Array(0);
    this.pushQueue = Promise.resolve();

    const handleRawFrame = (raw: Float32Array) => {
      if (this.session !== sess) return;
      const resampled = resampler.push(raw);
      if (!resampled.length) return;

      const combined = new Float32Array(pendingPcm.length + resampled.length);
      combined.set(pendingPcm, 0);
      combined.set(resampled, pendingPcm.length);
      pendingPcm = combined;

      while (pendingPcm.length >= CHUNK_SAMPLES) {
        const chunk = pendingPcm.slice(0, CHUNK_SAMPLES);
        pendingPcm = pendingPcm.slice(CHUNK_SAMPLES);

        let sumSq = 0;
        for (let i = 0; i < chunk.length; i++) {
          sumSq += chunk[i] * chunk[i];
        }
        const rms = Math.sqrt(sumSq / chunk.length);
        const level = Math.max(0, Math.min(1, rms * 5.0));
        this.updateState((s) => ({ ...s, micLevel: level }));

        this.pushQueue = this.pushQueue
          .then(() => {
            if (this.session !== sess) return;
            return sess.pushAudio(chunk, TARGET_SAMPLE_RATE);
          })
          .catch((err) => {
            console.error("Tilawa pushAudio error:", err);
          });
      }
    };

    const source = ctx.createMediaStreamSource(stream);
    const mute = ctx.createGain();
    mute.gain.value = 0;

    if (ctx.audioWorklet) {
      const blobUrl = URL.createObjectURL(
        new Blob([WORKLET_CODE], { type: "application/javascript" })
      );
      await ctx.audioWorklet.addModule(blobUrl);
      URL.revokeObjectURL(blobUrl);

      const tap = new AudioWorkletNode(ctx, "tilawa-tap");
      tap.port.onmessage = (ev: MessageEvent<Float32Array>) => handleRawFrame(ev.data);
      source.connect(tap);
      tap.connect(mute).connect(ctx.destination);
      this.tapNode = tap;
    } else {
      // Fallback for older WebViews lacking AudioWorklet
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      proc.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        handleRawFrame(new Float32Array(ch));
      };
      source.connect(proc);
      proc.connect(mute).connect(ctx.destination);
      this.tapNode = proc;
    }

    this.updateState((s) => ({
      ...s,
      isInitializing: false,
      isListening: true,
      engineError: null,
    }));
  }

  async stopListening(): Promise<void> {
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
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }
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
      isFreeMode: false,
      trackingState: "idle",
      micLevel: 0,
    }));
  }

  private handleGuardedEvent(guard: RecitationGuardType, rawEv: EngineEvent): void {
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
      }

      this.updateState((current) => ({
        ...current,
        trackingState: trState,
        lastHoldOrLossMs: hasHoldOrLoss ? nowMs : current.lastHoldOrLossMs,
        activeWord:
          pos && pos.surah >= 1 && pos.surah <= 114 && pos.ayah > 0
            ? pos
            : current.activeWord,
      }));
    } else if (ev.type === "checker") {
      const id = ev.id ?? "";
      const stateStr = ev.state ?? "";
      const errorClass = ev.errorClass ?? "wrong_word";
      const confidence = ev.confidence ?? 0.5;
      if (!id) return;

      if (stateStr === "resolved") {
        this.updateState((current) => ({
          ...current,
          mistakes: current.mistakes.filter((m) => m.id !== id),
          latestAlert:
            current.latestAlert?.id === id ? null : current.latestAlert,
        }));
      } else if (
        stateStr === "suspected" ||
        stateStr === "confirmed" ||
        stateStr === "uncertain"
      ) {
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
          const mistake: TilawaMistake = {
            id,
            errorClass,
            surah,
            ayah,
            word,
            endAyah,
            endWord,
            isConfirmed: stateStr === "confirmed",
            timestampMs: Date.now(),
            wordKey: `${surah}:${ayah}:${word}`,
            isSkip:
              errorClass === "omitted_word" || errorClass === "skipped_passage",
          };

          this.updateState((current) => {
            const alreadyPresent = current.mistakes.some((m) => m.id === id);
            if (stateStr === "uncertain" && !alreadyPresent && confidence < 0.28) {
              return current;
            }
            const filtered = current.mistakes.filter((m) => m.id !== id);
            return {
              ...current,
              mistakes: [...filtered, mistake],
              latestAlert:
                stateStr === "confirmed" ||
                (!alreadyPresent && errorClass === "wrong_word")
                  ? mistake
                  : current.latestAlert,
            };
          });
        }
      }
    }
  }
}

export const tilawaEngine = new TilawaWebEngine();

export function useTilawaState(): TilawaUiState {
  return useSyncExternalStore(tilawaEngine.subscribe, tilawaEngine.getState);
}
