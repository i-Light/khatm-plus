import { useSyncExternalStore } from "react";
import { quranRepo } from "../data/quranRepository";
import { getQuranComWordAudioUrl } from "../data/studyRepository";

export interface WordAudioUiState {
  isPlaying: boolean;
  isSequencePlaying: boolean;
  playingWordKey: string | null;
  audioError: string | null;
  isPrecaching: boolean;
  precacheProgress: number;
  precachedCount: number;
  precacheTotal: number;
}

const CACHE_STORAGE_NAME = "quran-wbw-audio-v1";
const IDB_DATABASE_NAME = "quran-wbw-audio-idb";
const IDB_DATABASE_VERSION = 1;
const IDB_STORE_NAME = "mp3s";
const PRECACHE_CONCURRENCY = 6;

const INITIAL_STATE: WordAudioUiState = {
  isPlaying: false,
  isSequencePlaying: false,
  playingWordKey: null,
  audioError: null,
  isPrecaching: false,
  precacheProgress: 0,
  precachedCount: 0,
  precacheTotal: 0,
};

export function formatWordAudioKey(
  surahId: number,
  verseNumber: number,
  wordIndex: number
): string {
  return `${surahId}:${verseNumber}:${wordIndex}`;
}

export function formatWordCacheId(
  surahId: number,
  verseNumber: number,
  wordIndex: number
): string {
  const sss = String(surahId).padStart(3, "0");
  const aaa = String(verseNumber).padStart(3, "0");
  const www = String(wordIndex).padStart(3, "0");
  return `${sss}_${aaa}_${www}`;
}

function canUseCacheStorage(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.caches !== "undefined" &&
      typeof window.caches.open === "function"
    );
  } catch {
    return false;
  }
}

function canUseIndexedDb(): boolean {
  try {
    return (
      typeof indexedDB !== "undefined" &&
      typeof indexedDB.open === "function"
    );
  } catch {
    return false;
  }
}

function toStrictArrayBuffer(value: unknown): ArrayBuffer | null {
  if (value instanceof ArrayBuffer) {
    return value.byteLength > 0 ? value : null;
  }
  if (ArrayBuffer.isView(value)) {
    if (value.byteLength === 0) return null;
    const copy = new Uint8Array(value.byteLength);
    copy.set(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
    return copy.buffer;
  }
  return null;
}

class OfflineWordAudioStorage {
  private idbPromise: Promise<IDBDatabase | null> | null = null;

  private openIdb(): Promise<IDBDatabase | null> {
    if (!canUseIndexedDb()) {
      return Promise.resolve(null);
    }
    if (this.idbPromise) {
      return this.idbPromise;
    }

    this.idbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(IDB_DATABASE_NAME, IDB_DATABASE_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
            db.createObjectStore(IDB_STORE_NAME);
          }
        };

        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.idbPromise = null;
          };
          resolve(db);
        };

        request.onerror = () => {
          this.idbPromise = null;
          resolve(null);
        };

        request.onblocked = () => {
          this.idbPromise = null;
          resolve(null);
        };
      } catch {
        this.idbPromise = null;
        resolve(null);
      }
    });

    return this.idbPromise;
  }

  async has(
    surahId: number,
    verseNumber: number,
    wordIndex: number
  ): Promise<boolean> {
    const remoteUrl = getQuranComWordAudioUrl(surahId, verseNumber, wordIndex);

    if (canUseCacheStorage()) {
      try {
        const cache = await window.caches.open(CACHE_STORAGE_NAME);
        const match = await cache.match(remoteUrl);
        if (match && match.ok) {
          return true;
        }
      } catch {
        // Fall back to IndexedDB on non-secure HTTP LAN origins or restricted contexts
      }
    }

    const db = await this.openIdb();
    if (!db) return false;

    const idbKey = formatWordCacheId(surahId, verseNumber, wordIndex);
    return new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, "readonly");
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.count(idbKey);
        req.onsuccess = () => resolve(req.result > 0);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  async get(
    surahId: number,
    verseNumber: number,
    wordIndex: number
  ): Promise<ArrayBuffer | null> {
    const remoteUrl = getQuranComWordAudioUrl(surahId, verseNumber, wordIndex);

    if (canUseCacheStorage()) {
      try {
        const cache = await window.caches.open(CACHE_STORAGE_NAME);
        const match = await cache.match(remoteUrl);
        if (match && match.ok) {
          const buffer = await match.arrayBuffer();
          if (buffer.byteLength > 0) {
            return buffer;
          }
        }
      } catch {
        // Fall back to IndexedDB
      }
    }

    const db = await this.openIdb();
    if (!db) return null;

    const idbKey = formatWordCacheId(surahId, verseNumber, wordIndex);
    return new Promise<ArrayBuffer | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, "readonly");
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.get(idbKey);
        req.onsuccess = () => resolve(toStrictArrayBuffer(req.result));
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async put(
    surahId: number,
    verseNumber: number,
    wordIndex: number,
    buffer: ArrayBuffer
  ): Promise<void> {
    if (buffer.byteLength === 0) return;

    const remoteUrl = getQuranComWordAudioUrl(surahId, verseNumber, wordIndex);
    let storedInCacheApi = false;

    if (canUseCacheStorage()) {
      try {
        const cache = await window.caches.open(CACHE_STORAGE_NAME);
        const response = new Response(buffer.slice(0), {
          status: 200,
          headers: {
            "Content-Type": "audio/mpeg",
            "Content-Length": String(buffer.byteLength),
          },
        });
        await cache.put(remoteUrl, response);
        storedInCacheApi = true;
      } catch {
        storedInCacheApi = false;
      }
    }

    if (!storedInCacheApi) {
      const db = await this.openIdb();
      if (!db) return;

      const idbKey = formatWordCacheId(surahId, verseNumber, wordIndex);
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(IDB_STORE_NAME, "readwrite");
          const store = tx.objectStore(IDB_STORE_NAME);
          store.put(buffer.slice(0), idbKey);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  }
}

interface WordTargetItem {
  surahId: number;
  verseNumber: number;
  wordIndex: number;
}

class WordAudioService {
  private state: WordAudioUiState = INITIAL_STATE;
  private readonly listeners = new Set<() => void>();
  private readonly storage = new OfflineWordAudioStorage();
  private readonly inflightCaching = new Map<string, Promise<ArrayBuffer | null>>();

  private audioEl: HTMLAudioElement | null = null;
  private activeBlobUrl: string | null = null;
  private activeCleanup: (() => void) | null = null;
  private playbackToken = 0;
  private precacheAbortController: AbortController | null = null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): WordAudioUiState => {
    return this.state;
  };

  private updateState(patch: Partial<WordAudioUiState>): void {
    let changed = false;
    const nextState: WordAudioUiState = { ...this.state };

    (Object.keys(patch) as Array<keyof WordAudioUiState>).forEach((key) => {
      const nextVal = patch[key];
      if (nextVal !== undefined && nextState[key] !== nextVal) {
        (nextState as unknown as Record<string, unknown>)[key] = nextVal;
        changed = true;
      }
    });

    if (changed) {
      this.state = nextState;
      this.listeners.forEach((listener) => listener());
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === "undefined") {
      return null;
    }
    if (!this.audioEl) {
      const el = new Audio();
      el.preload = "auto";
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private revokeActiveBlobUrl(): void {
    if (this.activeBlobUrl) {
      try {
        URL.revokeObjectURL(this.activeBlobUrl);
      } catch {
        // Ignore URL revocation errors
      }
      this.activeBlobUrl = null;
    }
  }

  private haltCurrentMedia(): void {
    if (this.activeCleanup) {
      const cleanup = this.activeCleanup;
      this.activeCleanup = null;
      cleanup();
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute("src");
        this.audioEl.load();
      } catch {
        // Ignore media reset errors
      }
    }
    this.revokeActiveBlobUrl();
  }

  stop(): void {
    this.playbackToken += 1;
    this.haltCurrentMedia();
    this.updateState({
      isPlaying: false,
      isSequencePlaying: false,
      playingWordKey: null,
    });
  }

  async isWordCached(
    surahId: number,
    verseNumber: number,
    wordIndex: number
  ): Promise<boolean> {
    return this.storage.has(surahId, verseNumber, wordIndex);
  }

  private fetchAndPersistWordAudio(
    surahId: number,
    verseNumber: number,
    wordIndex: number,
    signal?: AbortSignal
  ): Promise<ArrayBuffer | null> {
    const cacheId = formatWordCacheId(surahId, verseNumber, wordIndex);
    const existing = this.inflightCaching.get(cacheId);
    if (existing && !signal) {
      return existing;
    }

    const remoteUrl = getQuranComWordAudioUrl(surahId, verseNumber, wordIndex);
    const task = (async (): Promise<ArrayBuffer | null> => {
      try {
        const response = await fetch(remoteUrl, {
          method: "GET",
          mode: "cors",
          signal,
        });
        if (!response.ok) {
          return null;
        }
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength === 0) {
          return null;
        }
        await this.storage.put(surahId, verseNumber, wordIndex, buffer);
        return buffer;
      } catch {
        return null;
      } finally {
        this.inflightCaching.delete(cacheId);
      }
    })();

    if (!signal) {
      this.inflightCaching.set(cacheId, task);
    }
    return task;
  }

  private async playSingleWordUntilEnded(
    surahId: number,
    verseNumber: number,
    wordIndex: number,
    token: number,
    isSequence: boolean
  ): Promise<boolean> {
    const audio = this.ensureAudioElement();
    if (!audio) {
      this.updateState({
        isPlaying: false,
        isSequencePlaying: false,
        playingWordKey: null,
        audioError: "HTML5 Audio is unavailable in this environment.",
      });
      return false;
    }

    const wordKey = formatWordAudioKey(surahId, verseNumber, wordIndex);
    this.updateState({
      isPlaying: true,
      isSequencePlaying: isSequence,
      playingWordKey: wordKey,
      audioError: null,
    });

    const cachedBuffer = await this.storage.get(surahId, verseNumber, wordIndex);
    if (this.playbackToken !== token) {
      return false;
    }

    this.haltCurrentMedia();

    let playbackSrc: string;
    if (cachedBuffer && cachedBuffer.byteLength > 0) {
      const blob = new Blob([cachedBuffer], { type: "audio/mpeg" });
      this.activeBlobUrl = URL.createObjectURL(blob);
      playbackSrc = this.activeBlobUrl;
    } else {
      playbackSrc = getQuranComWordAudioUrl(surahId, verseNumber, wordIndex);
      void this.fetchAndPersistWordAudio(surahId, verseNumber, wordIndex);
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;

      const finish = (completedOk: boolean, errorMessage?: string) => {
        if (settled) return;
        settled = true;
        audio.removeEventListener("ended", handleEnded);
        audio.removeEventListener("error", handleError);
        if (this.activeCleanup === detachOnly) {
          this.activeCleanup = null;
        }
        this.revokeActiveBlobUrl();

        if (errorMessage && this.playbackToken === token) {
          this.updateState({
            isPlaying: false,
            isSequencePlaying: false,
            playingWordKey: null,
            audioError: errorMessage,
          });
        }

        resolve(completedOk);
      };

      const detachOnly = () => {
        if (settled) return;
        settled = true;
        audio.removeEventListener("ended", handleEnded);
        audio.removeEventListener("error", handleError);
        resolve(false);
      };

      const handleEnded = () => {
        finish(true);
      };

      const handleError = () => {
        finish(
          false,
          "تعذر تشغيل صوت الكلمة. تأكد من الاتصال بالإنترنت أو حفظ الصوتيات أوفلاين."
        );
      };

      this.activeCleanup = detachOnly;
      audio.addEventListener("ended", handleEnded);
      audio.addEventListener("error", handleError);

      audio.src = playbackSrc;
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore currentTime assignment before metadata load
      }

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err: unknown) => {
          if (this.playbackToken !== token) {
            finish(false);
            return;
          }
          const errName =
            err && typeof err === "object" && "name" in err
              ? String((err as { name?: unknown }).name)
              : "";
          if (errName === "NotAllowedError" || errName === "AbortError") {
            this.updateState({
              isPlaying: false,
              isSequencePlaying: false,
              playingWordKey: null,
              audioError: null,
            });
            finish(false);
            return;
          }
          finish(
            false,
            "تعذر تشغيل صوت الكلمة. تأكد من الاتصال بالإنترنت أو حفظ الصوتيات أوفلاين."
          );
        });
      }
    });
  }

  async playWord(
    surahId: number,
    verseNumber: number,
    wordIndex: number
  ): Promise<void> {
    if (surahId < 1 || verseNumber < 1 || wordIndex < 1) return;

    this.playbackToken += 1;
    const token = this.playbackToken;
    this.haltCurrentMedia();

    const completed = await this.playSingleWordUntilEnded(
      surahId,
      verseNumber,
      wordIndex,
      token,
      false
    );

    if (completed && this.playbackToken === token) {
      this.updateState({
        isPlaying: false,
        isSequencePlaying: false,
        playingWordKey: null,
      });
    }
  }

  async playAyahSequence(
    surahId: number,
    verseNumber: number,
    wordCount: number
  ): Promise<void> {
    if (surahId < 1 || verseNumber < 1 || wordCount < 1) return;

    this.playbackToken += 1;
    const token = this.playbackToken;
    this.haltCurrentMedia();

    this.updateState({
      isPlaying: true,
      isSequencePlaying: true,
      playingWordKey: formatWordAudioKey(surahId, verseNumber, 1),
      audioError: null,
    });

    for (let w = 1; w <= wordCount; w += 1) {
      if (this.playbackToken !== token) {
        return;
      }

      const ok = await this.playSingleWordUntilEnded(
        surahId,
        verseNumber,
        w,
        token,
        true
      );

      if (!ok || this.playbackToken !== token) {
        return;
      }
    }

    if (this.playbackToken === token) {
      this.updateState({
        isPlaying: false,
        isSequencePlaying: false,
        playingWordKey: null,
      });
    }
  }

  cancelPrecache(): void {
    if (this.precacheAbortController) {
      this.precacheAbortController.abort();
      this.precacheAbortController = null;
    }
    if (this.state.isPrecaching) {
      this.updateState({
        isPrecaching: false,
      });
    }
  }

  async precachePagesWordAudio(pages: number[]): Promise<boolean> {
    const validPages = Array.from(
      new Set(pages.filter((p) => Number.isInteger(p) && p >= 1))
    );
    if (validPages.length === 0) {
      return true;
    }

    if (this.precacheAbortController) {
      this.precacheAbortController.abort();
    }

    const controller = new AbortController();
    this.precacheAbortController = controller;
    const { signal } = controller;

    const matchingVerses = quranRepo.allVerses.filter((v) =>
      validPages.includes(v.page)
    );

    const targets: WordTargetItem[] = [];
    for (const verse of matchingVerses) {
      const count = verse.words.length;
      for (let wIdx = 1; wIdx <= count; wIdx += 1) {
        targets.push({
          surahId: verse.surahId,
          verseNumber: verse.verseNumber,
          wordIndex: wIdx,
        });
      }
    }

    const total = targets.length;
    if (total === 0) {
      if (this.precacheAbortController === controller) {
        this.precacheAbortController = null;
      }
      this.updateState({
        isPrecaching: false,
        precacheProgress: 1,
        precachedCount: 0,
        precacheTotal: 0,
      });
      return true;
    }

    this.updateState({
      isPrecaching: true,
      precacheProgress: 0,
      precachedCount: 0,
      precacheTotal: total,
      audioError: null,
    });

    let nextIndex = 0;
    let completedCount = 0;
    let failedCount = 0;

    const workerCount = Math.min(PRECACHE_CONCURRENCY, total);
    const runWorker = async (): Promise<void> => {
      while (!signal.aborted) {
        const currentIdx = nextIndex;
        if (currentIdx >= total) {
          return;
        }
        nextIndex += 1;

        const item = targets[currentIdx];
        const alreadyCached = await this.storage.has(
          item.surahId,
          item.verseNumber,
          item.wordIndex
        );

        if (signal.aborted) {
          return;
        }

        if (alreadyCached) {
          completedCount += 1;
        } else {
          const downloaded = await this.fetchAndPersistWordAudio(
            item.surahId,
            item.verseNumber,
            item.wordIndex,
            signal
          );
          if (signal.aborted) {
            return;
          }
          if (downloaded && downloaded.byteLength > 0) {
            completedCount += 1;
          } else {
            failedCount += 1;
          }
        }

        const processed = completedCount + failedCount;
        if (this.precacheAbortController === controller) {
          this.updateState({
            precachedCount: completedCount,
            precacheTotal: total,
            precacheProgress: Math.min(1, processed / total),
          });
        }
      }
    };

    const workers: Array<Promise<void>> = [];
    for (let i = 0; i < workerCount; i += 1) {
      workers.push(runWorker());
    }
    await Promise.all(workers);

    if (this.precacheAbortController !== controller) {
      return false;
    }

    this.precacheAbortController = null;

    if (signal.aborted) {
      this.updateState({
        isPrecaching: false,
      });
      return false;
    }

    this.updateState({
      isPrecaching: false,
      precachedCount: completedCount,
      precacheTotal: total,
      precacheProgress: completedCount / total,
      audioError:
        failedCount > 0
          ? `تعذر تحميل ${failedCount} ملف صوتي. تحقق من الاتصال بالإنترنت وأعد المحاولة.`
          : null,
    });

    return failedCount === 0;
  }
}

export const wordAudioService = new WordAudioService();

export function useWordAudioState(): WordAudioUiState {
  return useSyncExternalStore(
    wordAudioService.subscribe,
    wordAudioService.getState,
    wordAudioService.getState
  );
}
