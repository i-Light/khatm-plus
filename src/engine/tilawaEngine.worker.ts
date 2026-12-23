import * as ort from "onnxruntime-web/wasm";
import { createEngine, loadReferenceIndex } from "./tilawa-core/index";
import type { EngineEvent, ReferenceIndex } from "./tilawa-core/engine/index";
import { MODEL_REGISTRY } from "./tilawa-core/registry";
import { BUNDLED_PHRASES } from "./tilawa-core/tilawa";
import { ortBackend, type OrtModule } from "./tilawa-core/runtime/ort";
import type { InferenceBackend, LoadedModel } from "./tilawa-core/runtime/model";
import type { TilawaSession } from "./tilawa-core/session";
import { RecitationGuard } from "./recitation-guard";
import type {
  TilawaWorkerInitResult,
  TilawaWorkerMessage,
  TilawaWorkerRequest,
  WorkerListeningContext,
  WorkerModelTierId,
  WorkerPriorAyahRange,
} from "./tilawaWorkerProtocol";

const MAX_WORKER_BACKLOG_SAMPLES = 32000; // 2.0 s at 16 kHz

interface ManagedSession {
  sessionId: string;
  sess: TilawaSession;
  guard: RecitationGuard;
  allowedSurahs: ReadonlySet<number> | null;
  unsub: () => void;
  pcmQueue: Float32Array[];
  queuedSamples: number;
  sampleRate: number;
  draining: boolean;
  disposed: boolean;
}

let referenceIndex: ReferenceIndex | null = null;
let referencePromise: Promise<ReferenceIndex> | null = null;
const maxAyahBySurah = new Map<number, number>();

let loadedTier: WorkerModelTierId | null = null;
let trackerBackend: InferenceBackend | null = null;
let engine: ReturnType<typeof createEngine> | null = null;
let activeThreads = 1;

const sessions = new Map<string, ManagedSession>();

function postToMain(msg: TilawaWorkerMessage): void {
  self.postMessage(msg);
}

async function warmupTrackerBackend(
  backend: InferenceBackend,
  manifest: LoadedModel["manifest"]
): Promise<void> {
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

async function ensureWorkerReferenceLoaded(
  origin: string,
  baseUrl: string
): Promise<ReferenceIndex> {
  if (referenceIndex) return referenceIndex;
  if (referencePromise) return referencePromise;

  referencePromise = (async () => {
    const resp = await fetch(`${origin}${baseUrl}assets/tilawa/ref-v3.bin`, {
      cache: "force-cache",
    });
    if (!resp.ok || !resp.body) {
      throw new Error("Failed to fetch ref-v3.bin in worker");
    }
    const ds = new DecompressionStream("gzip");
    const text = await new Response(resp.body.pipeThrough(ds)).text();
    const parsed = JSON.parse(text);
    const idx = loadReferenceIndex(parsed);
    maxAyahBySurah.clear();
    for (const w of idx.words) {
      if (w.end > w.start) {
        const prev = maxAyahBySurah.get(w.surah) ?? 1;
        if (w.ayah > prev) maxAyahBySurah.set(w.surah, w.ayah);
      }
    }
    referenceIndex = idx;
    return idx;
  })().catch((err) => {
    referencePromise = null;
    throw err;
  });

  return referencePromise;
}

async function releaseCurrentEngine(): Promise<void> {
  for (const id of [...sessions.keys()]) {
    disposeManagedSession(id);
  }
  if (trackerBackend) {
    await trackerBackend.release().catch(() => {});
    trackerBackend = null;
  }
  engine = null;
  loadedTier = null;
}

function disposeManagedSession(sessionId: string): void {
  const existing = sessions.get(sessionId);
  if (!existing) return;
  existing.disposed = true;
  existing.pcmQueue.length = 0;
  existing.queuedSamples = 0;
  sessions.delete(sessionId);
  try {
    existing.unsub();
  } catch {
    // ignore
  }
  try {
    existing.sess.dispose();
  } catch {
    // ignore
  }
}

async function endManagedSession(sessionId: string): Promise<void> {
  const existing = sessions.get(sessionId);
  if (!existing) return;
  existing.disposed = true;
  existing.pcmQueue.length = 0;
  existing.queuedSamples = 0;
  sessions.delete(sessionId);
  try {
    await existing.sess.end();
  } catch {
    // ignore
  }
  try {
    existing.unsub();
  } catch {
    // ignore
  }
  try {
    existing.sess.dispose();
  } catch {
    // ignore
  }
}

function resolveContextParameters(ctx: WorkerListeningContext): {
  surahId: number;
  anchorAyah: number;
  prior: { surah: number; ayah: number; weight: number };
  ranges: WorkerPriorAyahRange[];
  allowedSet: Set<number> | null;
} {
  const surahId = Math.max(1, Math.min(114, ctx.surahId || 1));
  const maxSurahAyah = maxAyahBySurah.get(surahId) ?? 286;
  const anchorAyah = Math.max(
    1,
    Math.min(maxSurahAyah, ctx.anchorAyah || ctx.fromAyah || 1)
  );
  const prior = { surah: surahId, ayah: anchorAyah, weight: 1 };
  const ranges: WorkerPriorAyahRange[] =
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

  return { surahId, anchorAyah, prior, ranges, allowedSet };
}

async function handleInit(
  req: Extract<TilawaWorkerRequest, { type: "init" }>
): Promise<TilawaWorkerInitResult> {
  if (engine && referenceIndex && loadedTier === req.tierId) {
    return {
      loadedTier,
      isWordVerifierReady: false,
      numThreads: activeThreads,
      crossOriginIsolated: Boolean(self.crossOriginIsolated),
    };
  }

  if (engine && loadedTier !== req.tierId) {
    await releaseCurrentEngine();
  }

  const tier =
    MODEL_REGISTRY.tiers.find((t) => t.tier === req.tierId) ??
    MODEL_REGISTRY.tiers[0];
  if (!tier) {
    throw new Error(`Unknown Tilawa model tier: ${req.tierId}`);
  }

  ort.env.wasm.wasmPaths = `${req.origin}${req.baseUrl}ort/`;
  // 1 SIMD thread inside our Dedicated Web Worker runs on its own CPU core with zero main-thread UI cost
  // and zero nested Emscripten pthread chunk deadlock.
  ort.env.wasm.numThreads = 1;
  activeThreads = 1;

  const modelBytes = new Uint8Array(req.modelBuffer);

  const [b, ref] = await Promise.all([
    (async () => {
      const created = await ortBackend(
        ort as unknown as OrtModule,
        modelBytes,
        "onnxruntime-web/wasm",
        {
          executionProviders: ["wasm"],
          intraOpNumThreads: 1,
        }
      );
      await warmupTrackerBackend(created, tier.manifest);
      return created;
    })(),
    ensureWorkerReferenceLoaded(req.origin, req.baseUrl),
  ]);

  trackerBackend = b;
  loadedTier = req.tierId;

  const loadedModel: LoadedModel = {
    manifest: tier.manifest,
    backend: b,
    supported: tier.supported,
  };

  engine = createEngine({
    reference: ref,
    phrases: BUNDLED_PHRASES,
    model: loadedModel,
    info: {
      modelRelease: tier.version,
      modelSha256: tier.sha256,
      tier: tier.tier,
      backend: "onnxruntime-web/wasm-worker-follow",
    },
  });

  return {
    loadedTier,
    isWordVerifierReady: false,
    numThreads: activeThreads,
    crossOriginIsolated: Boolean(self.crossOriginIsolated),
  };
}

function handleStartSession(
  req: Extract<TilawaWorkerRequest, { type: "startSession" }>
): void {
  if (!engine || !referenceIndex) {
    throw new Error("Worker engine not initialized");
  }

  disposeManagedSession(req.sessionId);

  const { surahId, anchorAyah, prior, ranges, allowedSet } =
    resolveContextParameters(req.ctx);

  const sess = engine.startFreeRecitation({
    trackingOnly: true,
    fastFollow: true,
    gatedJumps: true,
    pronunciation: false,
    acquireMs: 0,
    allowedSurahs: allowedSet,
    prior,
    priorRange: { ranges, weight: 0.92 },
  });

  const guard = new RecitationGuard(referenceIndex.words, {
    surah: allowedSet,
    pureFollowing: true,
    gatedJumps: true,
    viewportAnchor: { surah: surahId, ayah: anchorAyah },
  });

  const unsub = sess.subscribe((rawEv) => {
    if (sessions.get(req.sessionId)?.sess !== sess) return;
    if (rawEv.type === "checker") return;
    let guarded: EngineEvent[];
    try {
      guarded = guard.push(rawEv);
    } catch {
      guarded = [rawEv];
    }
    if (guarded.length > 0) {
      postToMain({
        type: "event",
        sessionId: req.sessionId,
        events: guarded,
      });
    }
  });

  sessions.set(req.sessionId, {
    sessionId: req.sessionId,
    sess,
    guard,
    allowedSurahs: allowedSet,
    unsub,
    pcmQueue: [],
    queuedSamples: 0,
    sampleRate: 16000,
    draining: false,
    disposed: false,
  });
}

function handleUpdateContext(
  req: Extract<TilawaWorkerRequest, { type: "updateContext" }>
): void {
  const s = sessions.get(req.sessionId);
  if (!s || s.disposed) return;
  const { surahId, anchorAyah, prior, ranges, allowedSet } =
    resolveContextParameters(req.ctx);
  s.allowedSurahs = allowedSet;
  s.guard.setAllowedSurahs(allowedSet);
  s.guard.setViewportAnchor({ surah: surahId, ayah: anchorAyah });
  s.sess.updateTrackingContext?.({
    allowedSurahs: allowedSet,
    prior,
    priorRange: { ranges, weight: 0.92 },
  });
}

function handleConfirmJump(sessionId: string): void {
  const s = sessions.get(sessionId);
  if (!s || s.disposed) return;
  s.guard.authorizeConfirmedJump();
  const events = s.sess.confirmProposedJump?.() ?? [];
  for (const ev of events) {
    if (ev.type === "position" && ev.state === "locked") {
      const targetWord = ev.observed?.[0]?.word ?? ev.expected;
      if (targetWord) {
        if (s.allowedSurahs !== null && !s.allowedSurahs.has(targetWord.surah)) {
          const expanded = new Set(s.allowedSurahs);
          expanded.add(targetWord.surah);
          s.allowedSurahs = expanded;
          s.guard.setAllowedSurahs(expanded);
        }
        s.guard.setViewportAnchor({ surah: targetWord.surah, ayah: targetWord.ayah });
        s.sess.updateTrackingContext?.({
          allowedSurahs: s.allowedSurahs,
          prior: { surah: targetWord.surah, ayah: targetWord.ayah, weight: 1 },
        });
      }
    }
  }
}

function handleDismissJump(sessionId: string): void {
  const s = sessions.get(sessionId);
  if (!s || s.disposed) return;
  s.sess.dismissProposedJump?.();
}

async function drainManagedAudio(s: ManagedSession): Promise<void> {
  if (s.draining || s.disposed) return;
  s.draining = true;
  try {
    while (!s.disposed && s.pcmQueue.length > 0 && sessions.get(s.sessionId) === s) {
      let chunk: Float32Array;
      if (s.pcmQueue.length === 1) {
        chunk = s.pcmQueue.shift()!;
        s.queuedSamples = 0;
      } else {
        const total = s.queuedSamples;
        chunk = new Float32Array(total);
        let offset = 0;
        for (const part of s.pcmQueue) {
          chunk.set(part, offset);
          offset += part.length;
        }
        s.pcmQueue.length = 0;
        s.queuedSamples = 0;
      }
      await s.sess.pushAudio(chunk, s.sampleRate);
    }
  } catch {
    // ignore disposed or transient push errors
  } finally {
    s.draining = false;
    if (!s.disposed && s.pcmQueue.length > 0 && sessions.get(s.sessionId) === s) {
      void drainManagedAudio(s);
    }
  }
}

function enqueueSessionPcm(
  s: ManagedSession,
  pcm: Float32Array,
  sampleRate: number
): void {
  if (s.disposed || pcm.length === 0) return;
  s.sampleRate = sampleRate;
  s.pcmQueue.push(pcm);
  s.queuedSamples += pcm.length;
  while (s.queuedSamples > MAX_WORKER_BACKLOG_SAMPLES && s.pcmQueue.length > 1) {
    const dropped = s.pcmQueue.shift()!;
    s.queuedSamples -= dropped.length;
  }
}

self.onmessage = async (ev: MessageEvent<TilawaWorkerRequest>) => {
  const req = ev.data;
  if (!req) return;

  if (req.type === "pushAudioFast") {
    const s = sessions.get(req.sessionId);
    if (s && !s.disposed) {
      enqueueSessionPcm(s, new Float32Array(req.pcmBuffer), req.sampleRate);
      void drainManagedAudio(s);
    }
    return;
  }

  if (typeof req.id !== "number") return;

  try {
    switch (req.type) {
      case "init": {
        const result = await handleInit(req);
        postToMain({ type: "response", id: req.id, ok: true, result });
        return;
      }
      case "startSession": {
        handleStartSession(req);
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "updateContext": {
        handleUpdateContext(req);
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "pushAudio": {
        const s = sessions.get(req.sessionId);
        if (s && !s.disposed) {
          enqueueSessionPcm(s, new Float32Array(req.pcmBuffer), req.sampleRate);
          await drainManagedAudio(s);
        }
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "confirmJump": {
        handleConfirmJump(req.sessionId);
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "dismissJump": {
        handleDismissJump(req.sessionId);
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "endSession": {
        await endManagedSession(req.sessionId);
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "disposeSession": {
        disposeManagedSession(req.sessionId);
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "releaseEngine": {
        await releaseCurrentEngine();
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
    }
  } catch (err: unknown) {
    postToMain({
      type: "response",
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
