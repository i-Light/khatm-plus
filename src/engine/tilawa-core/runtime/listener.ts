import { HeadsBuffer } from "../engine/index.js";
import type { DecodedPhoneme, MultiHeadPosteriors, PhonemeEvidence } from "../engine/index.js";
import { Resampler } from "./audio.js";
import { Fbank } from "./fbank.js";
import type { LoadedModel, Tensor } from "./model.js";
import { SnrEstimator } from "./snr.js";

export interface ListenerOptions {
  /** Attach per-frame top-k posteriors to each chunk: the checker's local-window check reads them. Default false; sessions turn it on. */
  posteriors?: boolean;
  topK?: number;
  /**
   * Attach a Tilawa-v2 multi-head model's extra outputs (`inter1_log_probs`, `timing_log_probs`, `gem`, `boundary`,
   * `conf`, `speech_state`, articulatory heads) plus a per-frame local SNR as `evidence.heads`. Default: with `posteriors`. A
   * single-head model has none, and its evidence is unchanged.
   */
  heads?: boolean;
  /**
   * Keep a rolling buffer of recent 10 ms fbank frames for the Tilawa v5 local word verifier (`fbankSlice`).
   * Default false (~640 KB when enabled with default 20 s history).
   */
  keepFbank?: boolean;
  /** Maximum 10 ms fbank frames retained when `keepFbank` is true. Default 2000 (20 s). */
  fbankHistoryFrames?: number;
  /**
   * Enable non-mutating sub-window lookahead (`peek()`) between 320 ms shift boundaries so live word following
   * updates every ~110-160 ms instead of waiting for a full 450 ms window. Self-throttles automatically on slower CPUs.
   */
  subWindowPreview?: boolean;
}

/** Tilawa-v2 head names in one streaming graph (`modal/v2_student_export.py`). */
export const V2_HEADS = ["inter1_log_probs", "timing_log_probs", "gem", "boundary", "conf", "speech_state", "tafkheem", "ghunna", "qalqalah"] as const;

/** Whether a graph's outputs include any Tilawa-v2 head. */
export const isMultiHead = (outputs: Record<string, unknown>) => V2_HEADS.some((h) => h in outputs);

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export interface Listener {
  /** Audio at any sample rate; returns the evidence that became final, or null when none did. */
  push(samples: Float32Array, sampleRate: number): Promise<PhonemeEvidence | null>;
  /** Pads and drains the stream: the rest of the evidence. */
  end(): Promise<PhonemeEvidence | null>;
  /** Fbank frames consumed so far; audio time is `frames * 10 ms`. */
  readonly frames: number;
  /** Output frames before this one are final: every phoneme starting earlier has been returned. */
  readonly decoded: number;
  /**
   * Flat `[endFrame10ms - startFrame10ms, mels]` slice of 10 ms fbank frames when `keepFbank` is enabled, or null
   * if unavailable or evicted from the rolling history.
   */
  fbankSlice(startFrame10ms: number, endFrame10ms: number): Float32Array | null;
  /**
   * Non-mutating sub-window preview decode over real fbank frames accumulated since the last committed shift.
   * Never mutates recurrent encoder states or emitted frame counters.
   */
  peek?(): Promise<PhonemeEvidence | null>;
}

const round4 = (x: number) => Math.round(x * 1e4) / 1e4;

/**
 * Streaming phoneme listener: fbank, then the streaming Zipformer one window at a time, then a greedy CTC decode.
 * A chunk covers every frame decoded so far. A token run cut by a window's end is emitted with that window, its end
 * frame where the window ended.
 */
export function createListener(model: LoadedModel, options: ListenerOptions = {}): Listener {
  const m = model.manifest;
  const k = options.topK ?? 5;
  const fbank = new Fbank();
  const vocab = m.tokens.length + 1;
  let resampler: Resampler | null = null;
  let states: Record<string, Tensor> = Object.fromEntries(
    m.states.map((s) => {
      const n = s.shape.reduce((a, b) => a * b, 1);
      return [s.name, { type: s.dtype, data: s.dtype === "int64" ? new BigInt64Array(n) : new Float32Array(n), dims: s.shape }];
    }),
  );
  let feats: Float32Array[] = [];
  let consumed = 0;
  let fbankFrames = 0;
  const keepFbank = !!options.keepFbank;
  const maxHistory = options.fbankHistoryFrames ?? 2000;
  let fbankRing: Float32Array[] = [];
  let fbankRingStart = 0;
  const pushFbankHistory = (frames: Float32Array[]) => {
    if (!keepFbank || !frames.length) return;
    for (const f of frames) fbankRing.push(f);
    const excess = fbankRing.length - maxHistory;
    if (excess > 256) {
      fbankRing = fbankRing.slice(excess);
      fbankRingStart += excess;
    }
  };
  /** Output frames decoded so far, and the first frame not yet emitted. */
  let outFrames = 0;
  let emitted = 0;
  let prev = 0;
  let open: DecodedPhoneme | null = null;
  /** The run at the end of the previous window was emitted; its continuation is the same phoneme. */
  let carried = false;
  let done: DecodedPhoneme[] = [];
  let ids: number[] = [];
  let probs: number[] = [];
  const wantHeads = options.heads ?? !!options.posteriors;
  const subWindowPreview = !!options.subWindowPreview;
  const stepFetches: readonly string[] | undefined = !wantHeads
    ? ["log_probs", ...m.states.map((s) => `new_${s.name}`)]
    : undefined;
  const peekFetches: readonly string[] = ["log_probs"];
  let lastStepMs = 0;
  let lastPeekAvail = 0;
  /** Set at the first window whose outputs carry a v2 head. */
  let multi = false;
  const heads = new HeadsBuffer();
  const snr = new SnrEstimator();
  /** SNR of every fbank frame not yet folded into a 40 ms frame. */
  let snrFrames: number[] = [];
  let snrFrom = 0;

  /** The v2 rows of the `n` 40 ms frames this window keeps, at 40 ms frame `at`. */
  function collectHeads(out: Record<string, Tensor>, n: number, at: number) {
    const h: MultiHeadPosteriors = { startFrame: at, nFrames: n, vocab };
    const rows = (name: string, w: number, frames: number, map?: (v: Float32Array) => number[]) => {
      const t = out[name];
      if (!t) return undefined;
      const d = (t.data as Float32Array).subarray(0, frames * w);
      return map ? map(d) : Array.from(d);
    };
    h.inter1 = rows("inter1_log_probs", vocab, n);
    // Output frame t covers fbank frames 4t..4t+3; a frame past the audio reads 0 dB.
    h.snr = Array.from({ length: n }, (_, t) => {
      const a = 4 * (at + t) - snrFrom;
      const xs = snrFrames.slice(Math.max(0, a), Math.max(0, a + 4));
      return xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : 0;
    });
    const drop = 4 * (at + n) - snrFrom;
    if (drop > 0) (snrFrames = snrFrames.slice(drop), (snrFrom += drop));
    const nAux = 2 * n;
    const softmax3 = (d: Float32Array) => {
      const o: number[] = [];
      for (let i = 0; i + 3 <= d.length; i += 3) {
        const m = Math.max(d[i], d[i + 1], d[i + 2]);
        const e = [Math.exp(d[i] - m), Math.exp(d[i + 1] - m), Math.exp(d[i + 2] - m)];
        const z = e[0] + e[1] + e[2];
        o.push(e[0] / z, e[1] / z, e[2] / z);
      }
      return o;
    };
    const aux: NonNullable<MultiHeadPosteriors["aux"]> = { startFrame: 2 * at, nFrames: nAux };
    aux.timing = rows("timing_log_probs", vocab, nAux);
    aux.gem = rows("gem", 2, nAux, (d) => { const o: number[] = []; for (let i = 0; i + 2 <= d.length; i += 2) o.push(sigmoid(d[i + 1] - d[i])); return o; });
    aux.boundary = rows("boundary", 1, nAux, (d) => Array.from(d, sigmoid));
    aux.conf = rows("conf", 1, nAux, (d) => Array.from(d, sigmoid));
    aux.speechState = rows("speech_state", 3, nAux, softmax3);
    aux.tafkheem = rows("tafkheem", 3, nAux, softmax3);
    aux.ghunna = rows("ghunna", 3, nAux, softmax3);
    aux.qalqalah = rows("qalqalah", 3, nAux, softmax3);
    for (const k of Object.keys(aux) as (keyof typeof aux)[]) if (aux[k] === undefined) delete aux[k];
    if (Object.keys(aux).length > 2) h.aux = aux;
    if (!h.inter1) delete h.inter1;
    heads.add(h);
  }

  async function step(window: Float32Array[], keep: number) {
    const x = new Float32Array(m.window * m.fbank.mels);
    window.forEach((f, i) => x.set(f, i * m.fbank.mels));
    const t0 = performance.now();
    const out = await model.backend.run(
      { x: { type: "float32", data: x, dims: [1, m.window, m.fbank.mels] }, ...states },
      stepFetches,
    );
    lastStepMs = performance.now() - t0;
    states = Object.fromEntries(m.states.map((s) => [s.name, out[`new_${s.name}`]]));
    const lp = out.log_probs.data as Float32Array;
    const n = Math.min(keep, lp.length / vocab);
    if (wantHeads) {
      multi ||= isMultiHead(out);
      if (multi) collectHeads(out, n, outFrames);
      else snrFrames = [];
    }
    for (let t = 0; t < n; t++) {
      const row = lp.subarray(t * vocab, (t + 1) * vocab);
      let id = 0;
      let p = 1;
      if (options.posteriors) {
        const top = topK(row, k);
        for (const [tid, tp] of top) ids.push(tid), probs.push(round4(tp));
        [id, p] = top[0];
      } else {
        let bestVal = row[0];
        for (let j = 1; j < vocab; j++) {
          if (row[j] > bestVal) {
            bestVal = row[j];
            id = j;
          }
        }
        p = Math.exp(bestVal);
      }
      const frame = outFrames + t;
      if (id !== 0 && id === prev && open) {
        open.end = frame;
        open.conf = Math.max(open.conf, round4(p));
      } else if (!(id !== 0 && id === prev && carried)) {
        if (open) done.push(open);
        open = id !== 0 ? { p: m.tokens[id - 1], start: frame, end: frame, conf: round4(p) } : null;
        carried = false;
      }
      if (id !== prev) carried = false;
      prev = id;
    }
    outFrames += n;
    // A run still open at the window's end goes out with it: continuing it in the next window can't change the token.
    if (open) {
      done.push(open);
      open = null;
      carried = true;
    }
  }

  function flush(final: boolean): PhonemeEvidence | null {
    if (final && open) {
      done.push(open);
      open = null;
    }
    const until = open ? open.start : outFrames;
    if (until <= emitted && !done.length) return null;
    const e: PhonemeEvidence = { inventory: m.inventory, frameMs: m.frameMs, phonemes: done };
    if (options.posteriors) {
      const n = until - emitted;
      e.posteriors = { k, startFrame: emitted, nFrames: n, ids: ids.slice(0, n * k), probs: probs.slice(0, n * k) };
      ids = ids.slice(n * k);
      probs = probs.slice(n * k);
    }
    if (multi && wantHeads) {
      const h = heads.take(until - emitted);
      if (h) e.heads = h;
    }
    done = [];
    emitted = until;
    return e;
  }

  const outputsFor = (frames: number) => Math.floor((Math.floor((frames - 7) / 2) + 1) / 2);

  async function drain() {
    while (feats.length - consumed >= m.window) {
      await step(feats.slice(consumed, consumed + m.window), Infinity);
      consumed += m.shift;
      lastPeekAvail = 0;
    }
    if (consumed > 4 * m.window) {
      feats = feats.slice(consumed);
      consumed = 0;
    }
  }

  async function peek(): Promise<PhonemeEvidence | null> {
    if (!subWindowPreview) return null;
    const avail = feats.length - consumed;
    if (avail >= m.window || avail < 15) return null;
    if (lastStepMs > 125) return null;
    if (lastStepMs > 68) {
      if (avail < 21 || (lastPeekAvail > 0 && avail - lastPeekAvail < 12)) return null;
    } else {
      if (lastPeekAvail > 0 && avail - lastPeekAvail < 9) return null;
    }

    const nKeep = Math.min(8, Math.max(0, Math.min(Math.floor(avail / 4), outputsFor(avail + 4))));
    if (nKeep <= 0) return null;
    lastPeekAvail = avail;

    const mels = m.fbank.mels;
    const x = new Float32Array(m.window * mels);
    for (let i = 0; i < avail; i++) {
      x.set(feats[consumed + i], i * mels);
    }
    if (avail < m.window) {
      // Gently hold the latest real acoustic frame for up to 60 ms before silence padding
      // so Zipformer right-context convolutions don't see an abrupt -23 dB silence cliff at the live edge.
      const edgeFrame = feats[consumed + avail - 1];
      const holdUntil = Math.min(m.window, avail + 6);
      for (let i = avail; i < holdUntil; i++) {
        x.set(edgeFrame, i * mels);
      }
      if (holdUntil < m.window) {
        x.fill(m.fbank.padValue, holdUntil * mels);
      }
    }

    const t0 = performance.now();
    const out = await model.backend.run(
      { x: { type: "float32", data: x, dims: [1, m.window, mels] }, ...states },
      peekFetches,
    );
    lastStepMs = performance.now() - t0;

    const lp = out.log_probs.data as Float32Array;
    const n = Math.min(nKeep, lp.length / vocab);
    let pPrev = prev;
    let pOpen: DecodedPhoneme | null = open ? { ...open } : null;
    let pCarried = carried;
    const pDone: DecodedPhoneme[] = [];

    for (let t = 0; t < n; t++) {
      const row = lp.subarray(t * vocab, (t + 1) * vocab);
      let bestId = 0;
      let bestVal = row[0];
      for (let j = 1; j < vocab; j++) {
        if (row[j] > bestVal) {
          bestVal = row[j];
          bestId = j;
        }
      }
      const p = Math.exp(bestVal);
      const frame = outFrames + t;
      if (bestId !== 0 && bestId === pPrev && pOpen) {
        pOpen.end = frame;
        pOpen.conf = Math.max(pOpen.conf, round4(p));
      } else if (!(bestId !== 0 && bestId === pPrev && pCarried)) {
        if (pOpen) pDone.push(pOpen);
        pOpen = bestId !== 0 ? { p: m.tokens[bestId - 1], start: frame, end: frame, conf: round4(p) } : null;
        pCarried = false;
      }
      if (bestId !== pPrev) pCarried = false;
      pPrev = bestId;
    }
    if (pOpen) {
      pDone.push(pOpen);
    }
    if (!pDone.length) return null;
    return {
      inventory: m.inventory,
      frameMs: m.frameMs,
      phonemes: pDone,
      decodedTo: outFrames + n,
    };
  }

  return {
    get frames() {
      return fbankFrames;
    },
    get decoded() {
      return emitted;
    },
    fbankSlice(startFrame10ms, endFrame10ms) {
      if (!keepFbank) return null;
      const a = Math.floor(startFrame10ms);
      const b = Math.floor(endFrame10ms);
      if (b <= a || a < fbankRingStart || b > fbankRingStart + fbankRing.length) return null;
      const mels = m.fbank.mels;
      const out = new Float32Array((b - a) * mels);
      const base = a - fbankRingStart;
      for (let i = 0; i < b - a; i++) out.set(fbankRing[base + i], i * mels);
      return out;
    },
    async push(samples, sampleRate) {
      if (sampleRate !== m.sampleRate) {
        if (!resampler || resampler.from !== sampleRate) resampler = new Resampler(sampleRate, m.sampleRate);
        samples = resampler.push(samples);
      }
      const f = fbank.push(samples);
      fbankFrames += f.length;
      feats.push(...f);
      pushFbankHistory(f);
      if (wantHeads && (multi || outFrames === 0)) for (const x of f) snrFrames.push(snr.push(x));
      await drain();
      return flush(false);
    },
    peek,
    async end() {
      if (resampler) {
        const f = fbank.push(resampler.flush());
        fbankFrames += f.length;
        feats.push(...f);
        pushFbankHistory(f);
        if (wantHeads && (multi || outFrames === 0)) for (const x of f) snrFrames.push(snr.push(x));
      }
      const total = outputsFor(fbankFrames);
      const pad = new Float32Array(m.fbank.mels).fill(m.fbank.padValue);
      while (outFrames < total) {
        while (feats.length - consumed < m.window) feats.push(pad);
        await step(feats.slice(consumed, consumed + m.window), total - outFrames);
        consumed += m.shift;
      }
      return flush(true);
    },
  };
}

export function topK(row: Float32Array, k: number): [number, number][] {
  const best: [number, number][] = [];
  for (let i = 0; i < row.length; i++) {
    const v = row[i];
    if (best.length < k || v > best[best.length - 1][1]) {
      let j = best.length < k ? best.length : k - 1;
      if (best.length < k) best.push([i, v]);
      while (j > 0 && best[j - 1][1] < v) {
        best[j] = best[j - 1];
        j--;
      }
      best[j] = [i, v];
    }
  }
  return best.map(([i, v]) => [i, Math.exp(v)]);
}
