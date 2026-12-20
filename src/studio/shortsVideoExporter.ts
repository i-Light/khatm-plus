import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { quranRepo } from "../data/quranRepository";
import { toWesternNumerals } from "../data/strings";
import {
  renderShortsStudioFrame,
  type ShortsRenderContextData,
} from "./shortsCanvasRenderer";
import type { ShortsStudioConfig } from "./shortsTypes";

export interface ShortsExportProgress {
  phase: "preparing" | "encoding" | "finalizing";
  fraction: number; // 0..1
  currentFrame: number;
  totalFrames: number;
  speedMultiplier: number; // e.g. 3.8x real-time
  engineLabel: "WebCodecs MP4" | "MediaRecorder";
}

export interface ShortsExportResult {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  extension: "mp4" | "webm";
  width: number;
  height: number;
  durationSec: number;
  engineUsed: "WebCodecs MP4" | "MediaRecorder";
}

function resolveDimensions(config: ShortsStudioConfig): {
  width: number;
  height: number;
  bitrate: number;
} {
  if (config.resolution === "720p") {
    return { width: 720, height: 1280, bitrate: 5_500_000 };
  }
  return { width: 1080, height: 1920, bitrate: 9_500_000 };
}

function buildExportFilename(
  config: ShortsStudioConfig,
  ext: "mp4" | "webm" | "png"
): string {
  const rangePart =
    config.toAyah > config.fromAyah
      ? `${config.fromAyah}-${config.toAyah}`
      : `${config.fromAyah}`;
  return toWesternNumerals(
    `khatm-short-s${config.surahId}-${rangePart}-${config.reciterId}.${ext}`
  );
}

async function probeSupportedWebCodecsConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  sampleRate: number
): Promise<{
  videoConfig: VideoEncoderConfig;
  audioConfig: AudioEncoderConfig;
} | null> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof AudioEncoder === "undefined" ||
    typeof VideoFrame === "undefined" ||
    typeof AudioData === "undefined"
  ) {
    return null;
  }

  // Test AAC-LC audio support first
  const candidateAudio: AudioEncoderConfig = {
    codec: "mp4a.40.2",
    sampleRate,
    numberOfChannels: 2,
    bitrate: 160_000,
  };
  try {
    const audioSup = await AudioEncoder.isConfigSupported(candidateAudio);
    if (!audioSup.supported) return null;
  } catch {
    return null;
  }

  // H.264 / AVC profiles supporting up to 1080x1920 @ 30/60fps (Level 4.2 / 4.0 / 3.1)
  const codecCandidates = [
    "avc1.64002a", // High Profile Level 4.2
    "avc1.4d002a", // Main Profile Level 4.2
    "avc1.42002a", // Baseline Profile Level 4.2
    "avc1.640028", // High Profile Level 4.0
    "avc1.4d0028", // Main Profile Level 4.0
    "avc1.420028", // Baseline Profile Level 4.0
    "avc1.42001f", // Baseline Profile Level 3.1 (720p)
  ];

  const accelCandidates: HardwareAcceleration[] = [
    "prefer-hardware",
    "no-preference",
    "prefer-software",
  ];

  for (const codec of codecCandidates) {
    for (const hardwareAcceleration of accelCandidates) {
      const candidateVideo: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: "avc" },
      };
      try {
        const sup = await VideoEncoder.isConfigSupported(candidateVideo);
        if (sup.supported && sup.config) {
          return {
            videoConfig: {
              ...candidateVideo,
              ...sup.config,
              avc: { format: "avc" },
            },
            audioConfig: candidateAudio,
          };
        }
      } catch {
        // try next profile
      }
    }
  }

  return null;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

async function exportViaWebCodecsMp4(params: {
  config: ShortsStudioConfig;
  data: ShortsRenderContextData;
  width: number;
  height: number;
  fps: number;
  videoConfig: VideoEncoderConfig;
  audioConfig: AudioEncoderConfig;
  onProgress?: (p: ShortsExportProgress) => void;
  previewCanvas?: HTMLCanvasElement | null;
  signal?: AbortSignal;
}): Promise<ShortsExportResult> {
  const {
    config,
    data,
    width,
    height,
    fps,
    videoConfig,
    audioConfig,
    onProgress,
    previewCanvas,
    signal,
  } = params;

  const audio = data.audio;
  if (!audio) {
    throw new Error("Audio buffer not ready for video export");
  }

  const durationSec = Math.max(1, audio.durationSec);
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: "avc",
      width,
      height,
    },
    audio: {
      codec: "aac",
      numberOfChannels: 2,
      sampleRate: audioConfig.sampleRate,
    },
    fastStart: "in-memory",
    firstTimestampBehavior: "offset",
  });

  let encoderError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure(videoConfig);

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err instanceof Error ? err : new Error(String(err));
    },
  });
  audioEncoder.configure(audioConfig);

  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = width;
  renderCanvas.height = height;
  const ctx = renderCanvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Unable to allocate 2D Canvas context for video export");
  }

  try {
    // 1. Feed PCM audio frames in 1024-sample stereo chunks
    const audioBuf = audio.audioBuffer;
    const ch0 = audioBuf.getChannelData(0);
    const ch1 =
      audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : ch0;
    const sr = audioBuf.sampleRate;
    const chunkFrames = 1024;

    for (let offset = 0; offset < audioBuf.length; offset += chunkFrames) {
      if (signal?.aborted) {
        throw new DOMException("Export cancelled", "AbortError");
      }
      if (encoderError) throw encoderError;

      const count = Math.min(chunkFrames, audioBuf.length - offset);
      const planar = new Float32Array(count * 2);
      planar.set(ch0.subarray(offset, offset + count), 0);
      planar.set(ch1.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate: sr,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sr) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();

      if (audioEncoder.encodeQueueSize > 24) {
        await yieldToMainThread();
      }
    }

    // 2. Render & encode deterministic 9:16 video frames faster than real-time!
    const startedAtMs = performance.now();
    const frameDurationUs = Math.round(1_000_000 / fps);
    const keyFrameInterval = fps * 2;
    const previewCtx = previewCanvas?.getContext("2d") ?? null;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal?.aborted) {
        throw new DOMException("Export cancelled", "AbortError");
      }
      if (encoderError) throw encoderError;

      const tSec = frameIdx / fps;
      renderShortsStudioFrame({
        ctx,
        canvasWidth: width,
        canvasHeight: height,
        tSec,
        totalDurationSec: durationSec,
        config,
        data,
      });

      const timestampUs = Math.round(tSec * 1_000_000);
      const vf = new VideoFrame(renderCanvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      videoEncoder.encode(vf, {
        keyFrame: frameIdx % keyFrameInterval === 0,
      });
      vf.close();

      // Mirror every 4th encoded frame onto the live preview stage so user watches it render!
      if (
        previewCtx &&
        previewCanvas &&
        (frameIdx % 4 === 0 || frameIdx === totalFrames - 1)
      ) {
        previewCtx.drawImage(
          renderCanvas,
          0,
          0,
          previewCanvas.width,
          previewCanvas.height
        );
      }

      // Respect hardware encoder queue backpressure & keep UI silky smooth
      while (videoEncoder.encodeQueueSize > 6) {
        if (signal?.aborted) {
          throw new DOMException("Export cancelled", "AbortError");
        }
        if (encoderError) throw encoderError;
        await yieldToMainThread();
      }

      if (frameIdx % 3 === 0 || frameIdx === totalFrames - 1) {
        const elapsedWallSec = Math.max(
          0.05,
          (performance.now() - startedAtMs) / 1000
        );
        const encodedVideoSec = (frameIdx + 1) / fps;
        onProgress?.({
          phase: "encoding",
          fraction: Math.min(0.97, (frameIdx + 1) / totalFrames),
          currentFrame: frameIdx + 1,
          totalFrames,
          speedMultiplier: encodedVideoSec / elapsedWallSec,
          engineLabel: "WebCodecs MP4",
        });
        await yieldToMainThread();
      }
    }

    onProgress?.({
      phase: "finalizing",
      fraction: 0.99,
      currentFrame: totalFrames,
      totalFrames,
      speedMultiplier:
        durationSec / Math.max(0.1, (performance.now() - startedAtMs) / 1000),
      engineLabel: "WebCodecs MP4",
    });

    await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
    if (encoderError) throw encoderError;

    videoEncoder.close();
    audioEncoder.close();
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: "video/mp4" });
    const url = URL.createObjectURL(blob);

    return {
      blob,
      url,
      filename: buildExportFilename(config, "mp4"),
      mimeType: "video/mp4",
      extension: "mp4",
      width,
      height,
      durationSec,
      engineUsed: "WebCodecs MP4",
    };
  } catch (err) {
    try {
      if (videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder.state !== "closed") audioEncoder.close();
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * Universal fallback client-side video exporter via `MediaRecorder` + `canvas.captureStream()`
 * for browsers lacking WebCodecs H.264/AAC encoders.
 */
async function exportViaMediaRecorderFallback(params: {
  config: ShortsStudioConfig;
  data: ShortsRenderContextData;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  onProgress?: (p: ShortsExportProgress) => void;
  previewCanvas?: HTMLCanvasElement | null;
  signal?: AbortSignal;
}): Promise<ShortsExportResult> {
  const {
    config,
    data,
    width,
    height,
    fps,
    bitrate,
    onProgress,
    previewCanvas,
    signal,
  } = params;

  const audio = data.audio;
  if (!audio) {
    throw new Error("Audio buffer not ready for video export");
  }

  const mimeCandidates: Array<{ mime: string; ext: "mp4" | "webm" }> = [
    { mime: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];

  const chosen =
    mimeCandidates.find((c) => MediaRecorder.isTypeSupported(c.mime)) ??
    mimeCandidates[mimeCandidates.length - 1];

  const renderCanvas = document.createElement("canvas");
  renderCanvas.width = width;
  renderCanvas.height = height;
  const ctx = renderCanvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Unable to create 2D Canvas context");
  }

  const durationSec = Math.max(1, audio.durationSec);
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

  // Prime frame 0 before starting captureStream
  renderShortsStudioFrame({
    ctx,
    canvasWidth: width,
    canvasHeight: height,
    tSec: 0,
    totalDurationSec: durationSec,
    config,
    data,
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtx({ sampleRate: audio.sampleRate });
  const streamDest = audioCtx.createMediaStreamDestination();
  const bufSource = audioCtx.createBufferSource();
  bufSource.buffer = audio.audioBuffer;
  bufSource.connect(streamDest);

  const canvasStream = renderCanvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...streamDest.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: bitrate,
    audioBitsPerSecond: 160_000,
  });

  return new Promise<ShortsExportResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;
    const previewCtx = previewCanvas?.getContext("2d") ?? null;

    const cleanup = () => {
      window.cancelAnimationFrame(rafId);
      try {
        bufSource.stop();
      } catch {
        // ignore
      }
      void audioCtx.close().catch(() => {});
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // ignore
      }
      cleanup();
      reject(new DOMException("Export cancelled", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      cleanup();
      reject(new Error("MediaRecorder video capture error"));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      cleanup();
      const blob = new Blob(chunks, { type: chosen.mime });
      const url = URL.createObjectURL(blob);
      resolve({
        blob,
        url,
        filename: buildExportFilename(config, chosen.ext),
        mimeType: chosen.mime,
        extension: chosen.ext,
        width,
        height,
        durationSec,
        engineUsed: "MediaRecorder",
      });
    };

    void audioCtx.resume().then(() => {
      const tOrigin = audioCtx.currentTime;
      recorder.start(250);
      bufSource.start(tOrigin);

      const tick = () => {
        if (settled) return;
        const elapsed = Math.max(0, audioCtx.currentTime - tOrigin);
        const clampedT = Math.min(durationSec, elapsed);
        renderShortsStudioFrame({
          ctx,
          canvasWidth: width,
          canvasHeight: height,
          tSec: clampedT,
          totalDurationSec: durationSec,
          config,
          data,
        });

        if (previewCtx && previewCanvas) {
          previewCtx.drawImage(
            renderCanvas,
            0,
            0,
            previewCanvas.width,
            previewCanvas.height
          );
        }

        const curFrame = Math.min(totalFrames, Math.round(clampedT * fps));
        onProgress?.({
          phase: elapsed >= durationSec ? "finalizing" : "encoding",
          fraction: Math.min(0.99, clampedT / durationSec),
          currentFrame: curFrame,
          totalFrames,
          speedMultiplier: 1.0,
          engineLabel: "MediaRecorder",
        });

        if (elapsed >= durationSec + 0.05) {
          if (recorder.state !== "inactive") {
            recorder.stop();
          }
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    });
  });
}

/**
 * Generates a full YouTube Short video 100% client-side in the browser!
 * Automatically uses faster-than-realtime WebCodecs H.264 + AAC `.mp4` muxing when supported,
 * with seamless fallback to `MediaRecorder`.
 */
export async function exportShortsVideoClientSide(params: {
  config: ShortsStudioConfig;
  data: ShortsRenderContextData;
  onProgress?: (p: ShortsExportProgress) => void;
  previewCanvas?: HTMLCanvasElement | null;
  signal?: AbortSignal;
}): Promise<ShortsExportResult> {
  const { config, data, onProgress, previewCanvas, signal } = params;
  if (!data.audio) {
    throw new Error("Please wait for Sheikh audio to finish loading before exporting");
  }

  onProgress?.({
    phase: "preparing",
    fraction: 0.02,
    currentFrame: 0,
    totalFrames: Math.max(1, Math.ceil(data.audio.durationSec * config.fps)),
    speedMultiplier: 1,
    engineLabel: "WebCodecs MP4",
  });

  // Guarantee all QCF V4 COLR layers, Surah Header, Bismillah, and page fonts are 100% loaded
  await quranRepo.ensureLoaded();
  await quranRepo.ensureReaderAssetsLoaded();
  await quranRepo.ensureFontsForVerses(data.verses);

  const { width, height, bitrate } = resolveDimensions(config);
  const webCodecs = await probeSupportedWebCodecsConfig(
    width,
    height,
    config.fps,
    bitrate,
    data.audio.sampleRate
  );

  if (webCodecs) {
    return exportViaWebCodecsMp4({
      config,
      data,
      width,
      height,
      fps: config.fps,
      videoConfig: webCodecs.videoConfig,
      audioConfig: webCodecs.audioConfig,
      onProgress,
      previewCanvas,
      signal,
    });
  }

  return exportViaMediaRecorderFallback({
    config,
    data,
    width,
    height,
    fps: config.fps,
    bitrate,
    onProgress,
    previewCanvas,
    signal,
  });
}

/**
 * Exports a crisp 1080x1920 PNG poster / thumbnail at timestamp `tSec`.
 */
export async function exportShortsPosterPng(params: {
  config: ShortsStudioConfig;
  data: ShortsRenderContextData;
  tSec: number;
}): Promise<{ blob: Blob; url: string; filename: string }> {
  const { config, data, tSec } = params;
  await quranRepo.ensureLoaded();
  await quranRepo.ensureReaderAssetsLoaded();
  await quranRepo.ensureFontsForVerses(data.verses);

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Unable to create 2D Canvas context");
  }

  renderShortsStudioFrame({
    ctx,
    canvasWidth: 1080,
    canvasHeight: 1920,
    tSec,
    totalDurationSec: data.audio?.durationSec ?? 15,
    config,
    data,
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });

  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: buildExportFilename(config, "png"),
  };
}
