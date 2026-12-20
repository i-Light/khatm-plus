import { useSyncExternalStore } from "react";
import { DEFAULT_TAFSIR_EDITIONS, studyRepo } from "./studyRepository";

export const OFFLINE_CACHE_NAME = "quran-tajweed-offline-v5";
const COMPLETE_MARKER_KEY = "quran_tajweed_offline_complete_v1";
const TEXT_COMPLETE_MARKER_KEY = "quran_offline_text_complete_v1";
const TAFSIR_CACHED_LIST_KEY = "quran_offline_tafsir_editions_v1";

export interface OfflineSelectionRequest {
  includeQuranText: boolean;
  includeMushafFonts: boolean;
  tafsirEditionIds: string[];
}

export interface OfflineState {
  isDownloaded: boolean; // All 604 Mushaf page fonts cached
  isQuranTextCached: boolean; // Core Quran text, Uthmani font & WBW meanings cached
  cachedTafsirIds: string[]; // Tafsir edition IDs cached for offline study
  isDownloading: boolean;
  progress: number; // 0..1
  downloadedFiles: number;
  totalFiles: number;
  error: string | null;
  canInstallPwa: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function pad3(n: number): string {
  return String(n).padStart(3, "0");
}

function readStoredCachedTafsirIds(): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(TAFSIR_CACHED_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(DEFAULT_TAFSIR_EDITIONS.map((e) => e.id));
    return Array.from(
      new Set(
        parsed.filter(
          (id): id is string => typeof id === "string" && validIds.has(id)
        )
      )
    );
  } catch {
    return [];
  }
}

function writeStoredCachedTafsirIds(ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids));
    globalThis.localStorage?.setItem(
      TAFSIR_CACHED_LIST_KEY,
      JSON.stringify(unique)
    );
  } catch {
    // ignore
  }
}

function readBoolMarker(key: string): boolean {
  try {
    return globalThis.localStorage?.getItem(key) === "true";
  } catch {
    return false;
  }
}

/**
 * Core Quran Text, App Shell, Uthmani Fonts & Word-by-Word Meanings.
 * Deliberately excludes ONNX AI voice models (/model/, /ort/) and Sheikh reciter MP3s,
 * which download on-demand only when the user taps the Mic or Reciters button.
 */
export function buildQuranTextAssetUrls(
  base = import.meta.env.BASE_URL
): string[] {
  const urls = new Set<string>([
    `${base}`,
    `${base}index.html`,
    `${base}manifest.json`,
    `${base}icon-512.png`,
    `${base}assets/khatma-icon.png`,
    `${base}assets/data/surahs.tsv`,
    `${base}assets/data/verses.tsv`,
    `${base}assets/data/colr_layers.bin`,
    `${base}assets/fonts/uthmani.ttf`,
    `${base}assets/fonts/UthmanicHafs1Ver18.woff2`,
    `${base}assets/fonts/surah_icons.ttf`,
    `${base}assets/fonts/bismillah.ttf`,
    `${base}assets/fonts/chapter_headers.ttf`,
    `${base}assets/study/roots-lexicon.json`,
  ]);

  if (typeof document !== "undefined" && typeof window !== "undefined") {
    document
      .querySelectorAll<HTMLScriptElement>("script[src]")
      .forEach((s) => {
        if (s.src && s.src.startsWith(window.location.origin)) {
          urls.add(s.src);
        }
      });
    document
      .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
      .forEach((l) => {
        if (l.href && l.href.startsWith(window.location.origin)) {
          urls.add(l.href);
        }
      });
  }

  for (let s = 1; s <= 114; s++) {
    const s3 = pad3(s);
    urls.add(`${base}assets/study/wbw/s${s3}.json`);
    urls.add(`${base}assets/study/intros/s${s3}.json`);
    urls.add(`${base}assets/study/insights-meta/s${s3}.json`);
  }

  return Array.from(urls);
}

/**
 * All 604 QCF V4 Tajweed Mushaf Page Fonts (p001.ttf .. p604.ttf).
 */
export function buildMushafPageFontUrls(
  base = import.meta.env.BASE_URL
): string[] {
  const urls: string[] = [];
  for (let p = 1; p <= 604; p++) {
    urls.push(`${base}assets/fonts/pages/p${pad3(p)}.ttf`);
  }
  return urls;
}

/**
 * Origin-hosted 114-surah JSON chunks for a bundled Tafsir edition.
 * Non-bundled CDN editions return [] here and are cached into IndexedDB via studyRepo.
 */
export function buildBundledTafsirUrls(
  editionId: string,
  base = import.meta.env.BASE_URL
): string[] {
  const meta = DEFAULT_TAFSIR_EDITIONS.find((e) => e.id === editionId);
  if (!meta || !meta.bundled) return [];
  const urls: string[] = [];
  for (let s = 1; s <= 114; s++) {
    const s3 = pad3(s);
    if (meta.id === "ar-saadi") {
      urls.push(`${base}assets/study/tafsir-opt/ar-saadi/s${s3}.json`);
    } else {
      urls.push(`${base}assets/study/tafsir/${meta.id}/s${s3}.json`);
    }
  }
  return urls;
}

class OfflineMushafManager {
  private _state: OfflineState = {
    isDownloaded: readBoolMarker(COMPLETE_MARKER_KEY),
    isQuranTextCached: readBoolMarker(TEXT_COMPLETE_MARKER_KEY),
    cachedTafsirIds: readStoredCachedTafsirIds(),
    isDownloading: false,
    progress: 0,
    downloadedFiles: 0,
    totalFiles: 618,
    error: null,
    canInstallPwa: false,
  };

  private listeners = new Set<() => void>();
  private abortController: AbortController | null = null;
  private deferredInstallPrompt: BeforeInstallPromptEvent | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        this.deferredInstallPrompt = e as BeforeInstallPromptEvent;
        this.updateState((s) => ({ ...s, canInstallPwa: true }));
      });
      window.addEventListener("appinstalled", () => {
        this.deferredInstallPrompt = null;
        this.updateState((s) => ({ ...s, canInstallPwa: false }));
      });
    }
  }

  getState = (): OfflineState => this._state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private updateState(updater: (prev: OfflineState) => OfflineState): void {
    this._state = updater(this._state);
    this.listeners.forEach((l) => l());
  }

  private async ensurePersistentServiceWorker(): Promise<void> {
    try {
      await navigator.storage?.persist?.();
    } catch {
      // ignore
    }
    try {
      if (
        typeof navigator !== "undefined" &&
        "serviceWorker" in navigator &&
        typeof window !== "undefined" &&
        window.isSecureContext
      ) {
        const reg = await navigator.serviceWorker.register(
          `${import.meta.env.BASE_URL}sw.js`,
          { updateViaCache: "none" }
        );
        void reg.update();
      }
    } catch {
      // ignore
    }
  }

  async refreshStatus(): Promise<boolean> {
    try {
      const textMarked = readBoolMarker(TEXT_COMPLETE_MARKER_KEY);
      const fontsMarked = readBoolMarker(COMPLETE_MARKER_KEY);
      const storedTafsirs = readStoredCachedTafsirIds();

      if (typeof caches === "undefined") {
        this.updateState((s) => ({
          ...s,
          isDownloaded: fontsMarked,
          isQuranTextCached: textMarked,
          cachedTafsirIds: storedTafsirs,
        }));
        return fontsMarked;
      }

      const cache = await caches.open(OFFLINE_CACHE_NAME);
      const base = import.meta.env.BASE_URL;

      let fontsOk = false;
      if (fontsMarked) {
        const check1 = await cache.match(`${base}assets/fonts/pages/p001.ttf`);
        const check604 = await cache.match(
          `${base}assets/fonts/pages/p604.ttf`
        );
        fontsOk = Boolean(check1 && check604);
        if (!fontsOk) {
          localStorage.removeItem(COMPLETE_MARKER_KEY);
        }
      }

      let textOk = false;
      if (textMarked) {
        const checkVerses = await cache.match(`${base}assets/data/verses.tsv`);
        const checkWbw = await cache.match(
          `${base}assets/study/wbw/s001.json`
        );
        textOk = Boolean(checkVerses && checkWbw);
        if (!textOk) {
          localStorage.removeItem(TEXT_COMPLETE_MARKER_KEY);
        }
      }

      this.updateState((s) => ({
        ...s,
        isDownloaded: fontsOk,
        isQuranTextCached: textOk,
        cachedTafsirIds: storedTafsirs,
      }));
      return fontsOk;
    } catch {
      return false;
    }
  }

  async downloadSelectedPacks(req: OfflineSelectionRequest): Promise<boolean> {
    if (this._state.isDownloading) return false;

    const validEditionMap = new Map(
      DEFAULT_TAFSIR_EDITIONS.map((e) => [e.id, e])
    );
    const chosenEditions = Array.from(new Set(req.tafsirEditionIds))
      .map((id) => validEditionMap.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e));

    const urlSet = new Set<string>();
    if (req.includeQuranText) {
      for (const u of buildQuranTextAssetUrls()) urlSet.add(u);
    }
    if (req.includeMushafFonts) {
      // Include base shell + Uthmani fonts whenever 604 page fonts are cached
      const base = import.meta.env.BASE_URL;
      urlSet.add(`${base}`);
      urlSet.add(`${base}index.html`);
      urlSet.add(`${base}manifest.json`);
      urlSet.add(`${base}icon-512.png`);
      urlSet.add(`${base}assets/data/surahs.tsv`);
      urlSet.add(`${base}assets/data/verses.tsv`);
      urlSet.add(`${base}assets/data/colr_layers.bin`);
      urlSet.add(`${base}assets/fonts/uthmani.ttf`);
      urlSet.add(`${base}assets/fonts/UthmanicHafs1Ver18.woff2`);
      urlSet.add(`${base}assets/fonts/surah_icons.ttf`);
      urlSet.add(`${base}assets/fonts/bismillah.ttf`);
      urlSet.add(`${base}assets/fonts/chapter_headers.ttf`);
      for (const u of buildMushafPageFontUrls()) urlSet.add(u);
    }

    const cdnTafsirTasks: Array<{ editionId: string; surahId: number }> = [];
    for (const ed of chosenEditions) {
      if (ed.bundled) {
        for (const u of buildBundledTafsirUrls(ed.id)) urlSet.add(u);
      } else {
        for (let s = 1; s <= 114; s++) {
          cdnTafsirTasks.push({ editionId: ed.id, surahId: s });
        }
      }
    }

    const urls = Array.from(urlSet);
    const total = urls.length + cdnTafsirTasks.length;
    if (total === 0) return true;

    await this.ensurePersistentServiceWorker();

    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;

    this.updateState((s) => ({
      ...s,
      isDownloading: true,
      progress: 0,
      downloadedFiles: 0,
      totalFiles: total,
      error: null,
    }));

    const hasCacheApi = typeof caches !== "undefined";

    try {
      const cache = hasCacheApi ? await caches.open(OFFLINE_CACHE_NAME) : null;
      let completed = 0;
      const concurrency = 10;

      const bumpProgress = () => {
        completed++;
        if (completed % 4 === 0 || completed === total) {
          this.updateState((s) => ({
            ...s,
            downloadedFiles: completed,
            progress: Math.min(1, completed / total),
          }));
        }
      };

      // 1. Cache origin URLs into CacheStorage
      let urlCursor = 0;
      const urlWorker = async () => {
        while (urlCursor < urls.length) {
          if (controller.signal.aborted) return;
          const idx = urlCursor++;
          const url = urls[idx];

          const existing = cache ? await cache.match(url) : null;
          if (!existing) {
            const resp = await fetch(url, { signal: controller.signal });
            if (resp.ok) {
              if (cache) {
                await cache.put(url, resp.clone());
              } else {
                await resp.arrayBuffer();
              }
            } else {
              throw new Error(`HTTP ${resp.status} for ${url}`);
            }
          }
          bumpProgress();
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, Math.max(1, urls.length)) }, () =>
          urlWorker()
        )
      );

      // 2. Cache non-bundled CDN Tafsir editions into StudyRepository IndexedDB
      if (!controller.signal.aborted && cdnTafsirTasks.length > 0) {
        let cdnCursor = 0;
        const cdnWorker = async () => {
          while (cdnCursor < cdnTafsirTasks.length) {
            if (controller.signal.aborted) return;
            const idx = cdnCursor++;
            const task = cdnTafsirTasks[idx];
            await studyRepo.loadSurahTafsir(task.surahId, task.editionId);
            bumpProgress();
          }
        };
        await Promise.all(
          Array.from(
            { length: Math.min(8, cdnTafsirTasks.length) },
            () => cdnWorker()
          )
        );
      }

      if (controller.signal.aborted) {
        this.updateState((s) => ({ ...s, isDownloading: false, progress: 0 }));
        return false;
      }

      if (req.includeQuranText) {
        try {
          localStorage.setItem(TEXT_COMPLETE_MARKER_KEY, "true");
        } catch {
          // ignore
        }
      }
      if (req.includeMushafFonts) {
        try {
          localStorage.setItem(COMPLETE_MARKER_KEY, "true");
        } catch {
          // ignore
        }
      }

      const nextCachedTafsirs = Array.from(
        new Set([
          ...this._state.cachedTafsirIds,
          ...chosenEditions.map((e) => e.id),
        ])
      );
      if (chosenEditions.length > 0) {
        writeStoredCachedTafsirIds(nextCachedTafsirs);
      }

      this.abortController = null;
      this.updateState((s) => ({
        ...s,
        isDownloaded: s.isDownloaded || req.includeMushafFonts,
        isQuranTextCached: s.isQuranTextCached || req.includeQuranText,
        cachedTafsirIds: nextCachedTafsirs,
        isDownloading: false,
        progress: 1,
        downloadedFiles: total,
        totalFiles: total,
        error: null,
      }));
      return true;
    } catch (err: unknown) {
      this.abortController = null;
      const isAbort =
        err instanceof DOMException && err.name === "AbortError";
      if (isAbort) {
        this.updateState((s) => ({ ...s, isDownloading: false, progress: 0 }));
        return false;
      }
      const isOffline =
        typeof navigator !== "undefined" && navigator.onLine === false;
      this.updateState((s) => ({
        ...s,
        isDownloading: false,
        error: isOffline ? "NO_INTERNET" : "DOWNLOAD_FAILED",
      }));
      return false;
    }
  }

  async downloadAllForOffline(): Promise<boolean> {
    return this.downloadSelectedPacks({
      includeQuranText: true,
      includeMushafFonts: true,
      tafsirEditionIds: [],
    });
  }

  cancelDownload(): void {
    this.abortController?.abort();
    this.abortController = null;
    this.updateState((s) => ({ ...s, isDownloading: false, progress: 0 }));
  }

  async deleteOfflineCache(): Promise<void> {
    this.cancelDownload();
    try {
      localStorage.removeItem(COMPLETE_MARKER_KEY);
      localStorage.removeItem(TEXT_COMPLETE_MARKER_KEY);
      localStorage.removeItem(TAFSIR_CACHED_LIST_KEY);
      if (typeof caches !== "undefined") {
        await caches.delete(OFFLINE_CACHE_NAME);
      }
    } catch {
      // ignore
    }
    this.updateState((s) => ({
      ...s,
      isDownloaded: false,
      isQuranTextCached: false,
      cachedTafsirIds: [],
      progress: 0,
      downloadedFiles: 0,
      error: null,
    }));
  }

  async promptInstallPwa(): Promise<boolean> {
    if (!this.deferredInstallPrompt) return false;
    try {
      await this.deferredInstallPrompt.prompt();
      const choice = await this.deferredInstallPrompt.userChoice;
      if (choice.outcome === "accepted") {
        this.deferredInstallPrompt = null;
        this.updateState((s) => ({ ...s, canInstallPwa: false }));
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }
}

export const offlineManager = new OfflineMushafManager();

export function useOfflineState(): OfflineState {
  return useSyncExternalStore(
    offlineManager.subscribe,
    offlineManager.getState
  );
}
