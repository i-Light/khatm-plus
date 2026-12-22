import * as ort from "onnxruntime-web/wasm";
import { createEngine, loadReferenceIndex } from "./tilawa-core/index";
import type { EngineEvent, ReferenceIndex } from "./tilawa-core/engine/index";
import { MODEL_REGISTRY } from "./tilawa-core/registry";
import { BUNDLED_PHRASES } from "./tilawa-core/tilawa";
import { ortBackend, type OrtModule } from "./tilawa-core/runtime/ort";
import type { InferenceBackend, LoadedModel } from "./tilawa-core/runtime/model";
import {
  createWordVerifier,
  type WordVerifier,
  type WordVerifierSpec,
} from "./tilawa-core/runtime/word-verifier";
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

const LIVE_ACQUIRE_MS = 200;
const CALIBRATED_MIN_CONFIDENCE = 0.6;

interface ManagedSession {
  sessionId: string;
  sess: TilawaSession;
  guard: RecitationGuard;
  unsub: () => void;
}

let referenceIndex: ReferenceIndex | null = null;
let referencePromise: Promise<ReferenceIndex> | null = null;

let loadedTier: WorkerModelTierId | null = null;
let trackerBackend: InferenceBackend | null = null;
let verifierBackend: InferenceBackend | null = null;
let wordVerifier: WordVerifier | null = null;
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

async function warmupVerifierBackend(backend: InferenceBackend): Promise<void> {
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
  if (verifierBackend) {
    await verifierBackend.release().catch(() => {});
    verifierBackend = null;
  }
  wordVerifier = null;
  engine = null;
  loadedTier = null;
}

function disposeManagedSession(sessionId: string): void {
  const existing = sessions.get(sessionId);
  if (!existing) return;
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

async function handleInit(
  req: Extract<TilawaWorkerRequest, { type: "init" }>
): Promise<TilawaWorkerInitResult> {
  if (engine && referenceIndex && loadedTier === req.tierId) {
    return {
      loadedTier,
      isWordVerifierReady: Boolean(wordVerifier),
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
  // Ticket 02 + Rollup ES Worker safety: 1 SIMD thread inside our Dedicated Web Worker runs on its own CPU core
  // (~50 ms per 320 ms audio shift = 6x faster than real-time) with 0 main-thread UI impact and 0 nested em-pthread deadlock.
  ort.env.wasm.numThreads = 1;
  activeThreads = 1;

  const modelBytes = new Uint8Array(req.modelBuffer);
  const verifierBytes = req.verifierBuffer
    ? new Uint8Array(req.verifierBuffer)
    : null;
  const vSpec: WordVerifierSpec | undefined = MODEL_REGISTRY.verifier;

  const [b, loadedV, ref] = await Promise.all([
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
    (async (): Promise<{
      vb: InferenceBackend;
      verifier: WordVerifier;
    } | null> => {
      if (
        !verifierBytes ||
        !vSpec ||
        vSpec.inventory !== tier.manifest.inventory
      ) {
        return null;
      }
      try {
        // Keep the compact 2.3 MB WordMicroscope on 1 intra-op thread so it never contends with Zipformer pthreads.
        const vb = await ortBackend(
          ort as unknown as OrtModule,
          verifierBytes,
          "onnxruntime-web/wasm",
          {
            executionProviders: ["wasm"],
            intraOpNumThreads: 1,
          }
        );
        await warmupVerifierBackend(vb);
        return {
          vb,
          verifier: createWordVerifier(vSpec, vb),
        };
      } catch {
        return null;
      }
    })(),
    ensureWorkerReferenceLoaded(req.origin, req.baseUrl),
  ]);

  trackerBackend = b;
  verifierBackend = loadedV?.vb ?? null;
  wordVerifier = loadedV?.verifier ?? null;
  loadedTier = req.tierId;

  const loadedModel: LoadedModel = {
    manifest: tier.manifest,
    backend: b,
    supported: tier.supported,
    ...(wordVerifier ? { wordVerifier } : {}),
  };

  engine = createEngine({
    reference: ref,
    phrases: BUNDLED_PHRASES,
    model: loadedModel,
    asyncWordVerification: true,
    info: {
      modelRelease: tier.version,
      modelSha256: tier.sha256,
      tier: tier.tier,
      backend: "onnxruntime-web/wasm-worker",
    },
  });

  return {
    loadedTier,
    isWordVerifierReady: Boolean(wordVerifier),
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

  const ctx: WorkerListeningContext = req.ctx;
  const surahId = Math.max(1, Math.min(114, ctx.surahId || 1));
  const surahWords = referenceIndex.words.filter(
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

  const enablePronunciation = req.disablePronunciation
    ? false
    : req.tajweedMistakesEnabled;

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

  // Use latched `startFreeRecitation` by default so reciting from ANY visible ayah on the page/Wird locks
  // immediately and latches from that exact starting word—eliminating false "missing words" above the reader's start!
  const sess = ctx.strictDeclaredPassage
    ? engine.startMemorization({ surah: surahId, fromAyah, toAyah }, policy)
    : engine.startFreeRecitation(policy);

  const guard = new RecitationGuard(referenceIndex.words, {
    surah: allowedSet,
  });

  const unsub = sess.subscribe((rawEv) => {
    if (sessions.get(req.sessionId)?.sess !== sess) return;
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
    unsub,
  });
}

self.onmessage = async (ev: MessageEvent<TilawaWorkerRequest>) => {
  const req = ev.data;
  if (!req || typeof req.id !== "number") return;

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
        const s = sessions.get(req.sessionId);
        if (s) {
          s.guard.setAllowedSurahs(
            req.allowedSurahs ? new Set(req.allowedSurahs) : null
          );
        }
        postToMain({ type: "response", id: req.id, ok: true });
        return;
      }
      case "pushAudio": {
        const s = sessions.get(req.sessionId);
        if (s) {
          const pcm = new Float32Array(req.pcmBuffer);
          await s.sess.pushAudio(pcm, req.sampleRate);
        }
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
