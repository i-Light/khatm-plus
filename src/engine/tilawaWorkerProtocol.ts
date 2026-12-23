import type { EngineEvent } from "./tilawa-core/engine/index";

export type WorkerModelTierId = "lite" | "full";

export interface WorkerPriorAyahRange {
  from: { surah: number; ayah: number };
  to: { surah: number; ayah: number };
}

export interface WorkerListeningContext {
  surahId: number;
  anchorAyah: number;
  fromAyah?: number;
  toAyah?: number;
  allowedSurahs?: number[] | null;
  priorRanges?: WorkerPriorAyahRange[];
  allowFreeJump?: boolean;
}

export type TilawaWorkerRequest =
  | {
      id: number;
      type: "init";
      tierId: WorkerModelTierId;
      modelBuffer: ArrayBuffer;
      verifierBuffer?: ArrayBuffer | null;
      origin: string;
      baseUrl: string;
    }
  | {
      id: number;
      type: "startSession";
      sessionId: string;
      ctx: WorkerListeningContext;
    }
  | {
      id: number;
      type: "updateContext";
      sessionId: string;
      ctx: WorkerListeningContext;
    }
  | {
      id: number;
      type: "pushAudio";
      sessionId: string;
      pcmBuffer: ArrayBuffer;
      sampleRate: number;
    }
  | {
      type: "pushAudioFast";
      sessionId: string;
      pcmBuffer: ArrayBuffer;
      sampleRate: number;
    }
  | {
      id: number;
      type: "confirmJump";
      sessionId: string;
    }
  | {
      id: number;
      type: "dismissJump";
      sessionId: string;
    }
  | {
      id: number;
      type: "endSession";
      sessionId: string;
    }
  | {
      id: number;
      type: "disposeSession";
      sessionId: string;
    }
  | {
      id: number;
      type: "releaseEngine";
    };

export interface TilawaWorkerInitResult {
  loadedTier: WorkerModelTierId;
  isWordVerifierReady: boolean;
  numThreads: number;
  crossOriginIsolated: boolean;
}

export type TilawaWorkerMessage =
  | {
      type: "response";
      id: number;
      ok: true;
      result?: unknown;
    }
  | {
      type: "response";
      id: number;
      ok: false;
      error: string;
    }
  | {
      type: "event";
      sessionId: string;
      events: EngineEvent[];
    };
