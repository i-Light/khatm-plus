import { quranRepo, type VerseData } from "../data/quranRepository";
import {
  formatChapterStorageKey,
  getReciterById,
  normalizeChapterTimings,
  type NormalizedVerseTiming,
  type SheikhReciterProfile,
} from "../engine/sheikhRecitationService";
import type { ShortsAcousticMode } from "./shortsTypes";

export interface ShortsWordCue {
  surahId: number;
  ayah: number;
  wordIndex: number; // 1-based
  wordKey: string;
  startSec: number;
  endSec: number;
  isBismillah?: boolean;
}

export interface ShortsVerseCue {
  surahId: number;
  ayah: number;
  startSec: number;
  endSec: number;
  words: ShortsWordCue[];
}

export interface PreparedShortsAudio {
  reciter: SheikhReciterProfile;
  surahId: number;
  fromAyah: number;
  toAyah: number;
  sampleRate: number;
  durationSec: number;
  audioBuffer: AudioBuffer;
  wavBlobUrl: string;
  bismillahCue: ShortsVerseCue | null;
  verseCues: ShortsVerseCue[];
  allWordCues: ShortsWordCue[];
  /** 60Hz normalized voice RMS envelope (0..1) for deterministic audio-reactive Canvas VFX */
  energyEnvelope60Hz: Float32Array;
}

interface CachedChapterMetaEntry {
  remoteAudioUrl: string;
  timings: NormalizedVerseTiming[];
  totalChapterDurationMs: number;
}

const SHEIKH_CACHE_NAME = "khatm-sheikh-recitations-v1";
const SHEIKH_IDB_NAME = "khatm-sheikh-recitations-idb";
const STORE_MP3 = "chapters_mp3";

const chapterMetaMemCache = new Map<string, CachedChapterMetaEntry>();
const fullMp3MemCache = new Map<string, ArrayBuffer>();

function makeSyntheticCacheUrl(reciterId: string, surahId: number): string {
  return `https://khatm.local/sheikh-audio/${encodeURIComponent(reciterId)}/${surahId}.mp3`;
}

async function readOfflineMp3Buffer(
  reciterId: string,
  surahId: number
): Promise<ArrayBuffer | null> {
  const memKey = formatChapterStorageKey(reciterId, surahId);
  const memHit = fullMp3MemCache.get(memKey);
  if (memHit && memHit.byteLength > 0) return memHit;

  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(SHEIKH_CACHE_NAME);
      const match = await cache.match(makeSyntheticCacheUrl(reciterId, surahId));
      if (match && match.ok) {
        const buf = await match.arrayBuffer();
        if (buf.byteLength > 0) {
          if (buf.byteLength <= 12_000_000) fullMp3MemCache.set(memKey, buf);
          return buf;
        }
      }
    } catch {
      // ignore and check IDB
    }
  }

  if (typeof indexedDB !== "undefined") {
    try {
      const buf = await new Promise<ArrayBuffer | null>((resolve) => {
        const req = indexedDB.open(SHEIKH_IDB_NAME, 1);
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_MP3)) {
            db.close();
            resolve(null);
            return;
          }
          try {
            const tx = db.transaction(STORE_MP3, "readonly");
            const getReq = tx.objectStore(STORE_MP3).get(memKey);
            getReq.onsuccess = () => {
              const res = getReq.result;
              db.close();
              resolve(
                res instanceof ArrayBuffer && res.byteLength > 0 ? res : null
              );
            };
            getReq.onerror = () => {
              db.close();
              resolve(null);
            };
          } catch {
            db.close();
            resolve(null);
          }
        };
      });
      if (buf) {
        if (buf.byteLength <= 12_000_000) fullMp3MemCache.set(memKey, buf);
        return buf;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

async function fetchChapterMeta(
  reciter: SheikhReciterProfile,
  surahId: number,
  signal?: AbortSignal
): Promise<CachedChapterMetaEntry> {
  const key = formatChapterStorageKey(reciter.id, surahId);
  const cached = chapterMetaMemCache.get(key);
  if (cached) return cached;

  const apiUrl = `https://api.qurancdn.com/api/qdc/audio/reciters/${reciter.qdcId}/audio_files?chapter=${surahId}&segments=true`;
  const resp = await fetch(apiUrl, { signal });
  if (!resp.ok) {
    throw new Error(`Audio metadata HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as {
    audio_files?: Array<{
      audio_url?: string;
      duration?: number;
      verse_timings?: Array<{
        verse_key?: string;
        timestamp_from?: number;
        timestamp_to?: number;
        segments?: unknown[];
      }>;
    }>;
  };
  const af = json.audio_files?.[0];
  if (!af || !af.audio_url) {
    throw new Error("Sheikh audio metadata unavailable for this Surah");
  }
  let remoteAudioUrl = af.audio_url.trim();
  if (remoteAudioUrl.startsWith("//")) {
    remoteAudioUrl = `https:${remoteAudioUrl}`;
  } else if (!remoteAudioUrl.startsWith("http")) {
    remoteAudioUrl = `https://audio.qurancdn.com/${remoteAudioUrl.replace(/^\/+/, "")}`;
  }
  const timings = normalizeChapterTimings(surahId, af.verse_timings);
  const lastToMs =
    timings.length > 0 ? timings[timings.length - 1].toMs : 0;
  const totalChapterDurationMs = Math.max(
    lastToMs,
    Number(af.duration ?? 0)
  );
  const entry: CachedChapterMetaEntry = {
    remoteAudioUrl,
    timings,
    totalChapterDurationMs,
  };
  chapterMetaMemCache.set(key, entry);
  return entry;
}

/**
 * Inspects an MP3 header buffer to skip ID3v2 tags and locate Xing/VBRI TOC if present.
 */
function parseMp3HeaderInfo(headerBytes: Uint8Array): {
  audioDataOffset: number;
  xingToc: Uint8Array | null;
} {
  let offset = 0;
  if (
    headerBytes.length >= 10 &&
    headerBytes[0] === 0x49 && // 'I'
    headerBytes[1] === 0x44 && // 'D'
    headerBytes[2] === 0x33 // '3'
  ) {
    const size =
      ((headerBytes[6] & 0x7f) << 21) |
      ((headerBytes[7] & 0x7f) << 14) |
      ((headerBytes[8] & 0x7f) << 7) |
      (headerBytes[9] & 0x7f);
    offset = Math.min(headerBytes.length, 10 + size);
  }

  let xingToc: Uint8Array | null = null;
  for (let i = offset; i + 120 < headerBytes.length; i++) {
    const tag =
      String.fromCharCode(
        headerBytes[i],
        headerBytes[i + 1],
        headerBytes[i + 2],
        headerBytes[i + 3]
      );
    if (tag === "Xing" || tag === "Info") {
      const flags =
        (headerBytes[i + 4] << 24) |
        (headerBytes[i + 5] << 16) |
        (headerBytes[i + 6] << 8) |
        headerBytes[i + 7];
      let cursor = i + 8;
      if (flags & 0x01) cursor += 4; // frames
      if (flags & 0x02) cursor += 4; // bytes
      if ((flags & 0x04) && cursor + 100 <= headerBytes.length) {
        xingToc = headerBytes.slice(cursor, cursor + 100);
      }
      break;
    }
  }

  return { audioDataOffset: offset, xingToc };
}

/**
 * Aligns a raw MP3 byte slice to the first valid MPEG audio frame sync word
 * so `AudioContext.decodeAudioData()` decodes arbitrary mid-file HTTP Range slices cleanly.
 */
function alignMp3SliceToFrameSync(raw: Uint8Array): Uint8Array {
  for (let i = 0; i + 4 < raw.length; i++) {
    if (raw[i] === 0xff && (raw[i + 1] & 0xe0) === 0xe0) {
      const versionBits = (raw[i + 1] >> 3) & 0x03;
      const layerBits = (raw[i + 1] >> 1) & 0x03;
      const bitrateIdx = (raw[i + 2] >> 4) & 0x0f;
      const sampleIdx = (raw[i + 2] >> 2) & 0x03;
      if (
        versionBits !== 0x01 &&
        layerBits === 0x01 && // Layer III
        bitrateIdx !== 0x00 &&
        bitrateIdx !== 0x0f &&
        sampleIdx !== 0x03
      ) {
        return i === 0 ? raw : raw.subarray(i);
      }
    }
  }
  return raw;
}

let sharedDecodeCtx: AudioContext | null = null;
function getDecodeAudioContext(): AudioContext {
  if (!sharedDecodeCtx || sharedDecodeCtx.state === "closed") {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    sharedDecodeCtx = new Ctor();
  }
  return sharedDecodeCtx;
}

async function decodeMp3Window(params: {
  reciter: SheikhReciterProfile;
  surahId: number;
  remoteAudioUrl: string;
  totalChapterDurationMs: number;
  clipStartMs: number;
  clipEndMs: number;
  signal?: AbortSignal;
}): Promise<{
  decodedBuffer: AudioBuffer;
  bufferOriginMs: number;
}> {
  const {
    reciter,
    surahId,
    remoteAudioUrl,
    totalChapterDurationMs,
    clipStartMs,
    clipEndMs,
    signal,
  } = params;
  const ctx = getDecodeAudioContext();
  const memKey = formatChapterStorageKey(reciter.id, surahId);

  // 1. Check offline cache / memory cache first
  const offlineBuf = await readOfflineMp3Buffer(reciter.id, surahId);
  if (offlineBuf) {
    const copy = offlineBuf.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    return { decodedBuffer: decoded, bufferOriginMs: 0 };
  }

  // 2. Probe first 16 KB via Range header to learn exact Content-Range total size & ID3/Xing header
  let totalBytes = 0;
  let headerBytes: Uint8Array | null = null;
  let supportsByteRange = false;

  try {
    const probeResp = await fetch(remoteAudioUrl, {
      headers: { Range: "bytes=0-16383" },
      signal,
    });
    if (probeResp.status === 206) {
      const cr = probeResp.headers.get("content-range") || "";
      const m = cr.match(/\/(\d+)\s*$/);
      if (m) {
        totalBytes = Number(m[1]);
        supportsByteRange = totalBytes > 0;
      }
      headerBytes = new Uint8Array(await probeResp.arrayBuffer());
    } else if (probeResp.ok) {
      // Server ignored Range and returned the full file (200 OK)
      const fullBuf = await probeResp.arrayBuffer();
      if (fullBuf.byteLength <= 12_000_000) {
        fullMp3MemCache.set(memKey, fullBuf);
      }
      const decoded = await ctx.decodeAudioData(fullBuf.slice(0));
      return { decodedBuffer: decoded, bufferOriginMs: 0 };
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  // 3. For compact Surahs (<= 6.5 MB) or if Range isn't available, download full chapter once for 100% 0ms accuracy
  if (!supportsByteRange || totalBytes <= 6_500_000 || totalChapterDurationMs <= 0) {
    const resp = await fetch(remoteAudioUrl, { signal });
    if (!resp.ok) {
      throw new Error(`Audio download HTTP ${resp.status}`);
    }
    const fullBuf = await resp.arrayBuffer();
    if (fullBuf.byteLength <= 12_000_000) {
      fullMp3MemCache.set(memKey, fullBuf);
    }
    const decoded = await ctx.decodeAudioData(fullBuf.slice(0));
    return { decodedBuffer: decoded, bufferOriginMs: 0 };
  }

  // 4. Large Surah fast path (e.g. Al-Baqarah 116 MB): fetch ONLY the required MP3 byte window!
  const { audioDataOffset, xingToc } = headerBytes
    ? parseMp3HeaderInfo(headerBytes)
    : { audioDataOffset: 0, xingToc: null };
  const audioPayloadBytes = Math.max(1, totalBytes - audioDataOffset);

  const safetyPadBeforeMs = 2400;
  const safetyPadAfterMs = 2800;
  const reqStartMs = Math.max(0, clipStartMs - safetyPadBeforeMs);
  const reqEndMs = Math.min(
    totalChapterDurationMs,
    clipEndMs + safetyPadAfterMs
  );

  const timeToByteOffset = (ms: number): number => {
    const frac = Math.max(0, Math.min(1, ms / totalChapterDurationMs));
    if (xingToc) {
      const pct = frac * 100;
      const idx = Math.min(99, Math.floor(pct));
      const nextIdx = Math.min(99, idx + 1);
      const fa = xingToc[idx];
      const fb = idx === 99 ? 256 : xingToc[nextIdx];
      const interp = fa + (fb - fa) * (pct - idx);
      return (
        audioDataOffset +
        Math.floor((interp / 256) * audioPayloadBytes)
      );
    }
    return audioDataOffset + Math.floor(frac * audioPayloadBytes);
  };

  const startByte = reqStartMs <= 50 ? 0 : timeToByteOffset(reqStartMs);
  const endByte = Math.min(totalBytes - 1, timeToByteOffset(reqEndMs) + 32768);

  const rangeResp = await fetch(remoteAudioUrl, {
    headers: { Range: `bytes=${startByte}-${endByte}` },
    signal,
  });
  if (rangeResp.status !== 206 && !rangeResp.ok) {
    throw new Error(`Audio range HTTP ${rangeResp.status}`);
  }
  const rawSlice = new Uint8Array(await rangeResp.arrayBuffer());
  const rawCopy = new Uint8Array(rawSlice).buffer;
  if (rangeResp.status !== 206 || startByte === 0) {
    const decoded = await ctx.decodeAudioData(rawCopy);
    return { decodedBuffer: decoded, bufferOriginMs: 0 };
  }

  const aligned = alignMp3SliceToFrameSync(rawSlice);
  const syncDeltaBytes = aligned.byteOffset - rawSlice.byteOffset;
  const actualStartByte = startByte + syncDeltaBytes;
  const actualOriginMs =
    ((actualStartByte - audioDataOffset) / audioPayloadBytes) *
    totalChapterDurationMs;

  const alignedCopy = new Uint8Array(aligned).buffer;
  const decoded = await ctx.decodeAudioData(alignedCopy);
  return {
    decodedBuffer: decoded,
    bufferOriginMs: Math.max(0, actualOriginMs),
  };
}

/**
 * Estimates natural word weights when a reciter lacks QDC word-level segments,
 * giving extra temporal weight to Quranic Madd letters and word-final pauses.
 */
function estimateWordTemporalWeight(uthmaniWord: string, isLastWord: boolean): number {
  let weight = 1.4;
  for (let i = 0; i < uthmaniWord.length; i++) {
    const ch = uthmaniWord[i];
    const cp = ch.charCodeAt(0);
    if (ch === "ٓ" || cp === 0x0653) {
      weight += 2.6; // Maddah sign (4-6 harakat)
    } else if (ch === "ا" || ch === "و" || ch === "ي" || ch === "ى" || cp === 0x0670) {
      weight += 1.05;
    } else if (cp >= 0x0621 && cp <= 0x064a) {
      weight += 0.65;
    }
  }
  if (isLastWord) weight += 1.5;
  return weight;
}

function buildWordCuesForVerse(params: {
  surahId: number;
  verse: VerseData | undefined;
  ayah: number;
  timing: NormalizedVerseTiming;
  clipOriginMs: number;
  timeOffsetSec: number;
  playbackSpeed: number;
  isBismillah?: boolean;
}): ShortsVerseCue {
  const {
    surahId,
    verse,
    ayah,
    timing,
    clipOriginMs,
    timeOffsetSec,
    playbackSpeed,
    isBismillah = false,
  } = params;

  const uthmaniWords = isBismillah
    ? ["بِسْمِ", "اللَّهِ", "الرَّحْمَٰنِ", "الرَّحِيمِ"]
    : (verse?.uthmaniText || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
  const wordCount = Math.max(
    1,
    isBismillah ? 4 : verse?.words.length || uthmaniWords.length || 1
  );

  const toOutSec = (chapterMs: number): number =>
    timeOffsetSec + Math.max(0, (chapterMs - clipOriginMs) / 1000) / playbackSpeed;

  const vStartSec = toOutSec(timing.fromMs);
  const vEndSec = Math.max(vStartSec + 0.25, toOutSec(timing.toMs));

  const words: ShortsWordCue[] = [];
  if (timing.segments && timing.segments.length > 0) {
    // Group segments by word index in case a word has multiple sub-segments
    const byWord = new Map<number, { s: number; e: number }>();
    for (const seg of timing.segments) {
      if (seg.word < 1 || seg.word > wordCount) continue;
      const existing = byWord.get(seg.word);
      if (!existing) {
        byWord.set(seg.word, { s: seg.startMs, e: seg.endMs });
      } else {
        existing.s = Math.min(existing.s, seg.startMs);
        existing.e = Math.max(existing.e, seg.endMs);
      }
    }

    for (let w = 1; w <= wordCount; w++) {
      const hit = byWord.get(w);
      if (hit) {
        const ws = toOutSec(hit.s);
        const we = Math.max(ws + 0.06, toOutSec(hit.e));
        words.push({
          surahId,
          ayah,
          wordIndex: w,
          wordKey: isBismillah ? `bismillah:${w}` : `${surahId}:${ayah}:${w}`,
          startSec: ws,
          endSec: we,
          isBismillah,
        });
      }
    }
  }

  // Fallback or fill missing words proportionally using phonetic Madd weights
  if (words.length < Math.max(1, Math.floor(wordCount * 0.6))) {
    words.length = 0;
    const weights: number[] = [];
    let totalW = 0;
    for (let w = 0; w < wordCount; w++) {
      const wt = estimateWordTemporalWeight(
        uthmaniWords[w] || "كلمة",
        w === wordCount - 1
      );
      weights.push(wt);
      totalW += wt;
    }
    let cursorSec = vStartSec;
    const spanSec = Math.max(0.25, vEndSec - vStartSec);
    for (let w = 0; w < wordCount; w++) {
      const dur = (weights[w] / Math.max(0.01, totalW)) * spanSec;
      words.push({
        surahId,
        ayah,
        wordIndex: w + 1,
        wordKey: isBismillah
          ? `bismillah:${w + 1}`
          : `${surahId}:${ayah}:${w + 1}`,
        startSec: cursorSec,
        endSec: cursorSec + dur,
        isBismillah,
      });
      cursorSec += dur;
    }
  } else {
    words.sort((a, b) => a.wordIndex - b.wordIndex);
  }

  const actualStart =
    words.length > 0 ? Math.min(vStartSec, words[0].startSec) : vStartSec;
  const actualEnd =
    words.length > 0
      ? Math.max(vEndSec, words[words.length - 1].endSec)
      : vEndSec;

  return {
    surahId,
    ayah,
    startSec: actualStart,
    endSec: actualEnd,
    words,
  };
}

/**
 * Generates an algorithmic stereo Masjid / Sanctuary impulse response for OfflineAudioContext ConvolverNode.
 */
function createSanctuaryImpulseResponse(
  ctx: BaseAudioContext,
  durationSec: number,
  decay: number
): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * durationSec));
  const impulse = ctx.createBuffer(2, length, sr);

  // Deterministic PRNG so offline renders are 100% reproducible
  let seed = 0x517cc1b7;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sr;
      // 18ms pre-delay for crisp vocal intelligibility before sanctuary reflections bloom
      if (t < 0.018) {
        data[i] = 0;
        continue;
      }
      const env = Math.pow(1 - i / length, decay);
      const white = nextRand() * 2 - 1;
      // Gentle low-pass damping so high frequencies decay softly like marble & carpet acoustics
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env * 0.55;
    }
  }
  return impulse;
}

/**
 * Slices, concatenates (if spoken Bismillah is enabled), time-scales, and masters the audio clip
 * via `OfflineAudioContext`.
 */
async function masterShortsAudioBuffer(params: {
  segments: Array<{
    decoded: AudioBuffer;
    startSecInBuf: number;
    endSecInBuf: number;
    fadeInSec: number;
    fadeOutSec: number;
    gapAfterSec: number;
  }>;
  playbackSpeed: number;
  acousticMode: ShortsAcousticMode;
}): Promise<AudioBuffer> {
  const { segments, playbackSpeed, acousticMode } = params;
  const targetSampleRate = 48000;
  const reverbTailSec =
    acousticMode === "haram-sanctuary"
      ? 0.95
      : acousticMode === "studio-warm"
        ? 0.35
        : 0.15;

  let totalRawOutSec = 0;
  for (const seg of segments) {
    const dur = Math.max(0.05, seg.endSecInBuf - seg.startSecInBuf);
    totalRawOutSec += dur / playbackSpeed + seg.gapAfterSec;
  }
  const finalDurationSec = Math.max(1.0, totalRawOutSec + reverbTailSec);
  const totalFrames = Math.ceil(finalDurationSec * targetSampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, targetSampleRate);

  // Master compressor/limiter to guarantee zero digital clipping
  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -3.0;
  limiter.knee.value = 6.0;
  limiter.ratio.value = 8.0;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;
  limiter.connect(offline.destination);

  // Optional Studio Warmth / Haram Sanctuary Acoustics
  const dryBus = offline.createGain();
  dryBus.gain.value = acousticMode === "haram-sanctuary" ? 0.9 : 0.96;

  if (acousticMode !== "clean") {
    const lowShelf = offline.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 145;
    lowShelf.gain.value = 1.4;

    const airShelf = offline.createBiquadFilter();
    airShelf.type = "highshelf";
    airShelf.frequency.value = 4600;
    airShelf.gain.value = 1.1;

    dryBus.connect(lowShelf);
    lowShelf.connect(airShelf);
    airShelf.connect(limiter);

    const convolver = offline.createConvolver();
    convolver.buffer = createSanctuaryImpulseResponse(
      offline,
      acousticMode === "haram-sanctuary" ? 1.85 : 0.75,
      acousticMode === "haram-sanctuary" ? 2.35 : 3.2
    );
    const wetHighpass = offline.createBiquadFilter();
    wetHighpass.type = "highpass";
    wetHighpass.frequency.value = 230;

    const wetGain = offline.createGain();
    wetGain.gain.value = acousticMode === "haram-sanctuary" ? 0.24 : 0.08;

    airShelf.connect(wetHighpass);
    wetHighpass.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(limiter);
  } else {
    dryBus.connect(limiter);
  }

  let timelineCursor = 0.06; // subtle 60ms silent settle at video frame 0
  for (const seg of segments) {
    const segDurInBuf = Math.max(0.05, seg.endSecInBuf - seg.startSecInBuf);
    const outDur = segDurInBuf / playbackSpeed;

    const src = offline.createBufferSource();
    src.buffer = seg.decoded;
    src.playbackRate.value = playbackSpeed;

    const envGain = offline.createGain();
    const t0 = timelineCursor;
    const tFadeInEnd = Math.min(t0 + outDur * 0.4, t0 + seg.fadeInSec);
    const tFadeOutStart = Math.max(tFadeInEnd, t0 + outDur - seg.fadeOutSec);
    const t1 = t0 + outDur;

    envGain.gain.setValueAtTime(0.0001, t0);
    envGain.gain.linearRampToValueAtTime(1.0, tFadeInEnd);
    envGain.gain.setValueAtTime(1.0, tFadeOutStart);
    envGain.gain.linearRampToValueAtTime(0.0001, t1);

    src.connect(envGain);
    envGain.connect(dryBus);

    src.start(t0, seg.startSecInBuf, segDurInBuf);
    timelineCursor += outDur + seg.gapAfterSec;
  }

  return offline.startRendering();
}

function computeEnergyEnvelope60Hz(buf: AudioBuffer): Float32Array {
  const fps = 60;
  const totalBins = Math.max(1, Math.ceil(buf.duration * fps));
  const raw = new Float32Array(totalBins);
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  const samplesPerBin = Math.max(1, Math.floor(buf.sampleRate / fps));

  let peak = 0.02;
  for (let b = 0; b < totalBins; b++) {
    const start = b * samplesPerBin;
    const end = Math.min(ch0.length, start + samplesPerBin);
    if (start >= end) continue;
    let sumSq = 0;
    for (let i = start; i < end; i += 2) {
      const m = (ch0[i] + ch1[i]) * 0.5;
      sumSq += m * m;
    }
    const count = Math.max(1, Math.ceil((end - start) / 2));
    const rms = Math.sqrt(sumSq / count);
    raw[b] = rms;
    if (rms > peak) peak = rms;
  }

  // Smooth attack/release envelope normalized to 0..1
  const smoothed = new Float32Array(totalBins);
  let cur = 0;
  for (let b = 0; b < totalBins; b++) {
    const norm = Math.min(1, raw[b] / peak);
    const coeff = norm > cur ? 0.42 : 0.16;
    cur = cur + (norm - cur) * coeff;
    smoothed[b] = cur;
  }
  return smoothed;
}

export function sampleVoiceEnergyAtTime(
  envelope60Hz: Float32Array | null | undefined,
  tSec: number
): number {
  if (!envelope60Hz || envelope60Hz.length === 0) return 0;
  const pos = Math.max(0, tSec * 60);
  const idx = Math.floor(pos);
  if (idx >= envelope60Hz.length - 1) {
    return envelope60Hz[envelope60Hz.length - 1] ?? 0;
  }
  const frac = pos - idx;
  return envelope60Hz[idx] * (1 - frac) + envelope60Hz[idx + 1] * frac;
}

/**
 * Encodes an AudioBuffer into a 16-bit PCM WAV Blob URL for instant HTMLAudioElement preview scrubbing.
 */
function audioBufferToWavBlobUrl(buffer: AudioBuffer): string {
  const numCh = Math.min(2, buffer.numberOfChannels);
  const sr = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(off + i, s.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numCh; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  const blob = new Blob([arrayBuf], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

/**
 * Prepares the complete audio buffer, word-by-word timeline cues, and 60Hz energy envelope
 * for any `[surahId, fromAyah..toAyah, reciterId]` selection.
 */
export async function prepareShortsRecitationAudio(params: {
  surahId: number;
  fromAyah: number;
  toAyah: number;
  reciterId: string;
  playbackSpeed: number;
  includeSpokenBismillah: boolean;
  acousticMode: ShortsAcousticMode;
  signal?: AbortSignal;
}): Promise<PreparedShortsAudio> {
  await quranRepo.ensureLoaded();

  const reciter = getReciterById(params.reciterId);
  const surahInfo = quranRepo.getSurah(params.surahId);
  const maxAyah = surahInfo?.versesCount ?? 1;
  const fromAyah = Math.max(1, Math.min(maxAyah, Math.round(params.fromAyah)));
  const toAyah = Math.max(fromAyah, Math.min(maxAyah, Math.round(params.toAyah)));
  const speed = Math.max(0.75, Math.min(1.5, params.playbackSpeed || 1));

  const chapterMeta = await fetchChapterMeta(
    reciter,
    params.surahId,
    params.signal
  );
  if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const selectedTimings = chapterMeta.timings.filter(
    (t) => t.ayah >= fromAyah && t.ayah <= toAyah
  );
  if (selectedTimings.length === 0) {
    throw new Error("Verse timing metadata unavailable for selected range");
  }

  const firstT = selectedTimings[0];
  const lastT = selectedTimings[selectedTimings.length - 1];
  const prevT = chapterMeta.timings.find((t) => t.ayah === fromAyah - 1);
  const nextT = chapterMeta.timings.find((t) => t.ayah === toAyah + 1);

  const earliestWordMs =
    firstT.segments.length > 0 ? firstT.segments[0].startMs : firstT.fromMs;
  const latestWordMs =
    lastT.segments.length > 0
      ? lastT.segments[lastT.segments.length - 1].endMs
      : lastT.toMs;

  const minAllowedStartMs = prevT ? Math.max(0, prevT.toMs - 30) : 0;
  const rawClipStartMs =
    fromAyah === 1
      ? 0
      : Math.max(minAllowedStartMs, Math.min(firstT.fromMs, earliestWordMs) - 55);

  const maxAllowedEndMs = nextT
    ? nextT.segments.length > 0
      ? Math.min(nextT.fromMs, nextT.segments[0].startMs)
      : nextT.fromMs
    : Math.max(chapterMeta.totalChapterDurationMs, lastT.toMs + 400);

  const rawClipEndMs = Math.min(
    maxAllowedEndMs,
    Math.max(lastT.toMs, latestWordMs) + 180
  );

  const mainWindow = await decodeMp3Window({
    reciter,
    surahId: params.surahId,
    remoteAudioUrl: chapterMeta.remoteAudioUrl,
    totalChapterDurationMs: chapterMeta.totalChapterDurationMs,
    clipStartMs: rawClipStartMs,
    clipEndMs: rawClipEndMs,
    signal: params.signal,
  });
  if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const mainStartSecInBuf = Math.max(
    0,
    (rawClipStartMs - mainWindow.bufferOriginMs) / 1000
  );
  const mainEndSecInBuf = Math.min(
    mainWindow.decodedBuffer.duration,
    Math.max(
      mainStartSecInBuf + 0.3,
      (rawClipEndMs - mainWindow.bufferOriginMs) / 1000
    )
  );

  const masterSegments: Array<{
    decoded: AudioBuffer;
    startSecInBuf: number;
    endSecInBuf: number;
    fadeInSec: number;
    fadeOutSec: number;
    gapAfterSec: number;
  }> = [];

  let bismillahCue: ShortsVerseCue | null = null;
  let mainTimelineOffsetSec = 0.06; // matches 60ms initial settle in masterShortsAudioBuffer

  const wantBismillahAudio =
    params.includeSpokenBismillah &&
    params.surahId !== 1 &&
    params.surahId !== 9;

  if (wantBismillahAudio) {
    try {
      const fatihahMeta = await fetchChapterMeta(reciter, 1, params.signal);
      const bisTiming = fatihahMeta.timings.find((t) => t.ayah === 1);
      if (bisTiming) {
        const nextFatihah = fatihahMeta.timings.find((t) => t.ayah === 2);
        const bisEndMs = Math.min(
          nextFatihah ? nextFatihah.fromMs - 30 : bisTiming.toMs + 120,
          bisTiming.toMs
        );
        const bisWindow = await decodeMp3Window({
          reciter,
          surahId: 1,
          remoteAudioUrl: fatihahMeta.remoteAudioUrl,
          totalChapterDurationMs: fatihahMeta.totalChapterDurationMs,
          clipStartMs: 0,
          clipEndMs: bisEndMs,
          signal: params.signal,
        });
        const bStart = Math.max(0, (0 - bisWindow.bufferOriginMs) / 1000);
        const bEnd = Math.min(
          bisWindow.decodedBuffer.duration,
          Math.max(bStart + 0.5, (bisEndMs - bisWindow.bufferOriginMs) / 1000)
        );
        const gapAfter = 0.28;
        masterSegments.push({
          decoded: bisWindow.decodedBuffer,
          startSecInBuf: bStart,
          endSecInBuf: bEnd,
          fadeInSec: 0.06,
          fadeOutSec: 0.16,
          gapAfterSec: gapAfter,
        });
        bismillahCue = buildWordCuesForVerse({
          surahId: 1,
          verse: undefined,
          ayah: 1,
          timing: bisTiming,
          clipOriginMs: 0,
          timeOffsetSec: mainTimelineOffsetSec,
          playbackSpeed: speed,
          isBismillah: true,
        });
        mainTimelineOffsetSec += (bEnd - bStart) / speed + gapAfter;
      }
    } catch {
      // Gracefully proceed without spoken Bismillah if Surah 1 fetch fails
    }
  }

  masterSegments.push({
    decoded: mainWindow.decodedBuffer,
    startSecInBuf: mainStartSecInBuf,
    endSecInBuf: mainEndSecInBuf,
    fadeInSec: fromAyah === 1 ? 0.05 : 0.09,
    fadeOutSec: 0.24,
    gapAfterSec: 0,
  });

  const masteredBuffer = await masterShortsAudioBuffer({
    segments: masterSegments,
    playbackSpeed: speed,
    acousticMode: params.acousticMode,
  });
  if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const surahVerses = quranRepo.getVersesForSurah(params.surahId);
  const verseByNum = new Map<number, VerseData>(
    surahVerses.map((v) => [v.verseNumber, v])
  );

  const actualClipOriginMs =
    mainWindow.bufferOriginMs + mainStartSecInBuf * 1000;

  const verseCues: ShortsVerseCue[] = selectedTimings.map((t) =>
    buildWordCuesForVerse({
      surahId: params.surahId,
      verse: verseByNum.get(t.ayah),
      ayah: t.ayah,
      timing: t,
      clipOriginMs: actualClipOriginMs,
      timeOffsetSec: mainTimelineOffsetSec,
      playbackSpeed: speed,
    })
  );

  const allWordCues: ShortsWordCue[] = [];
  if (bismillahCue) {
    allWordCues.push(...bismillahCue.words);
  }
  for (const vc of verseCues) {
    allWordCues.push(...vc.words);
  }

  const energyEnvelope60Hz = computeEnergyEnvelope60Hz(masteredBuffer);
  const wavBlobUrl = audioBufferToWavBlobUrl(masteredBuffer);

  return {
    reciter,
    surahId: params.surahId,
    fromAyah,
    toAyah,
    sampleRate: masteredBuffer.sampleRate,
    durationSec: masteredBuffer.duration,
    audioBuffer: masteredBuffer,
    wavBlobUrl,
    bismillahCue,
    verseCues,
    allWordCues,
    energyEnvelope60Hz,
  };
}

/**
 * Finds the active VerseCue and WordCue at timestamp `tSec` inside a prepared clip.
 */
export function lookupShortsCueAtTime(
  audio: PreparedShortsAudio | null,
  tSec: number
): {
  activeAyah: number;
  activeWordKey: string | null;
  activeWordIndex: number;
  isBismillahActive: boolean;
  ayahProgress: number;
} {
  if (!audio || audio.verseCues.length === 0) {
    return {
      activeAyah: 1,
      activeWordKey: null,
      activeWordIndex: 0,
      isBismillahActive: false,
      ayahProgress: 0,
    };
  }

  if (
    audio.bismillahCue &&
    tSec <= audio.bismillahCue.endSec + 0.12
  ) {
    let bWord = audio.bismillahCue.words[0];
    for (const w of audio.bismillahCue.words) {
      if (tSec >= w.startSec - 0.03) bWord = w;
    }
    return {
      activeAyah: audio.fromAyah,
      activeWordKey: bWord?.wordKey ?? "bismillah:1",
      activeWordIndex: bWord?.wordIndex ?? 1,
      isBismillahActive: true,
      ayahProgress: 0,
    };
  }

  let activeVerse = audio.verseCues[0];
  for (const vc of audio.verseCues) {
    if (tSec >= vc.startSec - 0.05) {
      activeVerse = vc;
    }
  }

  let activeWord = activeVerse.words[0] ?? null;
  for (const w of activeVerse.words) {
    if (tSec >= w.startSec - 0.035) {
      activeWord = w;
    }
  }

  const vSpan = Math.max(0.1, activeVerse.endSec - activeVerse.startSec);
  const ayahProgress = Math.max(
    0,
    Math.min(1, (tSec - activeVerse.startSec) / vSpan)
  );

  return {
    activeAyah: activeVerse.ayah,
    activeWordKey: activeWord?.wordKey ?? null,
    activeWordIndex: activeWord?.wordIndex ?? 1,
    isBismillahActive: false,
    ayahProgress,
  };
}
