import React,
{
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isEditableEventTarget } from "../lib/useViewportTier";
import { quranRepo, type VerseData } from "../data/quranRepository";
import {
  ENGLISH_SURAH_NAMES,
  toWesternNumerals,
  type AppStrings,
} from "../data/strings";
import { studyRepo, type WbwSurahData } from "../data/studyRepository";
import type { ThemeColors } from "../data/themes";
import {
  POPULAR_SHEIKH_RECITERS,
  getReciterById,
  sheikhRecitationService,
} from "../engine/sheikhRecitationService";
import {
  prepareShortsRecitationAudio,
  type PreparedShortsAudio,
} from "../studio/shortsAudioEngine";
import {
  renderShortsStudioFrame,
  type ShortsRenderContextData,
} from "../studio/shortsCanvasRenderer";
import {
  DEFAULT_SHORTS_CONFIG,
  SHORTS_COMPOSITIONS,
  SHORTS_PALETTES,
  SHORTS_PATTERNS,
  SHORTS_SCENE_STYLES,
  SHORTS_VIRAL_PRESETS,
  buildScholarlyCompanionItems,
  generateSmartHookSuggestions,
  getShortsPalette,
  type ShortsAcousticMode,
  type ShortsBismillahMode,
  type ShortsCalligraphyMode,
  type ShortsCompanionMode,
  type ShortsCompositionId,
  type ShortsHookDisplayMode,
  type ShortsPaletteId,
  type ShortsPatternId,
  type ShortsSceneStyleId,
  type ShortsStudioConfig,
  type ShortsWordHighlightStyle,
} from "../studio/shortsTypes";
import {
  exportShortsPosterPng,
  exportShortsVideoClientSide,
  type ShortsExportProgress,
  type ShortsExportResult,
} from "../studio/shortsVideoExporter";

export interface ShortsStudioPageProps {
  strings: AppStrings;
  colors: ThemeColors;
  currentKhatmPage?: number;
  onClose: () => void;
  onShowToast?: (msg: string) => void;
}

type StudioInspectorTab =
  | "passage"
  | "scene"
  | "layout"
  | "scholarly"
  | "export";

const STUDIO_STORAGE_KEY = "khatm_shorts_studio_config_v1";

function loadSavedStudioConfig(): ShortsStudioConfig {
  try {
    const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
    if (!raw) return DEFAULT_SHORTS_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ShortsStudioConfig>;
    return {
      ...DEFAULT_SHORTS_CONFIG,
      ...parsed,
      surahId: Math.max(1, Math.min(114, Number(parsed.surahId ?? 112))),
      fromAyah: Math.max(1, Number(parsed.fromAyah ?? 1)),
      toAyah: Math.max(1, Number(parsed.toAyah ?? 4)),
    };
  } catch {
    return DEFAULT_SHORTS_CONFIG;
  }
}

function formatClockSec(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return toWesternNumerals(`${m}:${String(s).padStart(2, "0")}`);
}

function formatFileSizeMb(bytes: number, isAr: boolean): string {
  const mb = bytes / (1024 * 1024);
  const num = mb >= 10 ? mb.toFixed(1) : mb.toFixed(2);
  return toWesternNumerals(isAr ? `${num} ميجا` : `${num} MB`);
}

const StudioKeyboardListener: React.FC<{
  isBusy: boolean;
  onTogglePlay: () => void;
  onEscape: () => void;
}> = ({ isBusy, onTogglePlay, onEscape }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!isBusy) onEscape();
        return;
      }
      if (
        e.code === "Space" &&
        !isBusy &&
        !isEditableEventTarget(e.target) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        onTogglePlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isBusy, onTogglePlay, onEscape]);
  return null;
};

export const ShortsStudioPage: React.FC<ShortsStudioPageProps> = ({
  strings,
  colors,
  currentKhatmPage = 1,
  onClose,
  onShowToast,
}) => {
  const isAr = strings.isArabic;
  const [config, setConfig] = useState<ShortsStudioConfig>(() =>
    loadSavedStudioConfig()
  );
  const [activeTab, setActiveTab] = useState<StudioInspectorTab>("passage");
  const [surahSearch, setSurahSearch] = useState("");
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 960 : true
  );
  const [isWideStudio, setIsWideStudio] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1320 : false
  );

  // Fonts & Scholarly Data state
  const [fontsVersion, setFontsVersion] = useState(0);
  const [wbwData, setWbwData] = useState<WbwSurahData | null>(null);
  const [tafsirMap, setTafsirMap] = useState<Record<string, string> | null>(
    null
  );
  const [enTafsirMap, setEnTafsirMap] = useState<Record<string, string> | null>(
    null
  );

  // Prepared Sheikh Audio & Live Preview Player state
  const [preparedAudio, setPreparedAudio] =
    useState<PreparedShortsAudio | null>(null);
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioReloadNonce, setAudioReloadNonce] = useState(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewTimeSec, setPreviewTimeSec] = useState(0);

  // Client-Side Video Export state
  const [exportProgress, setExportProgress] =
    useState<ShortsExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ShortsExportResult | null>(
    null
  );
  const [isExportingPng, setIsExportingPng] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewAudioElRef = useRef<HTMLAudioElement | null>(null);
  const idleAnimStartRef = useRef<number>(performance.now());
  const exportAbortRef = useRef<AbortController | null>(null);
  const prevAudioBlobUrlRef = useRef<string | null>(null);

  // Pause background app Sheikh recitation on Studio entry
  useEffect(() => {
    const snap = sheikhRecitationService.getState();
    if (snap.isPlaying) {
      sheikhRecitationService.togglePlayPause();
    }
  }, []);

  useEffect(() => {
    const onResize = () => {
      setIsDesktop(window.innerWidth >= 960);
      setIsWideStudio(window.innerWidth >= 1320);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Persist Studio Settings
  useEffect(() => {
    try {
      localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore
    }
  }, [config]);

  const updateConfig = useCallback(
    (patch: Partial<ShortsStudioConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const surahInfo = useMemo(
    () => quranRepo.getSurah(config.surahId),
    [config.surahId]
  );

  const maxVerses = surahInfo?.versesCount ?? 1;
  const clampedFromAyah = Math.max(1, Math.min(maxVerses, config.fromAyah));
  const clampedToAyah = Math.max(
    clampedFromAyah,
    Math.min(maxVerses, config.toAyah)
  );

  const selectedVerses = useMemo((): VerseData[] => {
    const all = quranRepo.getVersesForSurah(config.surahId);
    return all.filter(
      (v) =>
        v.verseNumber >= clampedFromAyah && v.verseNumber <= clampedToAyah
    );
  }, [config.surahId, clampedFromAyah, clampedToAyah]);

  // Load QCF V4 COLR layers + Bismillah + Chapter Headers + Verse Page Fonts
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await quranRepo.ensureLoaded();
      await quranRepo.ensureReaderAssetsLoaded();
      await quranRepo.ensureFontsForVerses(selectedVerses);
      if (!cancelled) {
        setFontsVersion((v) => v + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedVerses]);

  // Load WBW Word Meanings & Tafsir Data for Active Surah
  useEffect(() => {
    let cancelled = false;
    const tafsirEdition =
      config.companionMode === "tafsir-muyassar"
        ? "ar-muyassar"
        : config.companionMode === "tafsir-saadi"
          ? "ar-saadi"
          : "ar-mukhtasar";

    void Promise.all([
      studyRepo.loadSurahWbw(config.surahId),
      studyRepo.loadSurahTafsir(config.surahId, tafsirEdition).catch(() => null),
      studyRepo.loadSurahTafsir(config.surahId, "en-saheeh").catch(() => null),
    ]).then(([wbw, taf, enTaf]) => {
      if (cancelled) return;
      setWbwData(wbw);
      setTafsirMap(taf);
      setEnTafsirMap(enTaf);
    });

    return () => {
      cancelled = true;
    };
  }, [config.surahId, config.companionMode]);

  // Prepare & Master Sheikh Audio for Selected Ayah Range
  useEffect(() => {
    const abort = new AbortController();
    setIsAudioLoading(true);
    setAudioError(null);

    // Pause active preview audio when audio range/reciter changes
    if (previewAudioElRef.current) {
      previewAudioElRef.current.pause();
    }
    setIsPlayingPreview(false);
    setPreviewTimeSec(0);

    const timer = window.setTimeout(() => {
      void prepareShortsRecitationAudio({
        surahId: config.surahId,
        fromAyah: clampedFromAyah,
        toAyah: clampedToAyah,
        reciterId: config.reciterId,
        playbackSpeed: config.playbackSpeed,
        includeSpokenBismillah: config.includeSpokenBismillah,
        acousticMode: config.acousticMode,
        signal: abort.signal,
      })
        .then((res) => {
          if (abort.signal.aborted) {
            URL.revokeObjectURL(res.wavBlobUrl);
            return;
          }
          if (prevAudioBlobUrlRef.current) {
            URL.revokeObjectURL(prevAudioBlobUrlRef.current);
          }
          prevAudioBlobUrlRef.current = res.wavBlobUrl;
          setPreparedAudio(res);
          setIsAudioLoading(false);
          setPreviewTimeSec(0);
        })
        .catch((err) => {
          if (abort.signal.aborted) return;
          setIsAudioLoading(false);
          setAudioError(
            err instanceof Error
              ? err.message
              : isAr
                ? "تعذّر تحميل الصوت — تأكد من الاتصال بالإنترنت"
                : "Unable to load Sheikh audio — check internet connection"
          );
        });
    }, 210);

    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [
    config.surahId,
    clampedFromAyah,
    clampedToAyah,
    config.reciterId,
    config.playbackSpeed,
    config.includeSpokenBismillah,
    config.acousticMode,
    audioReloadNonce,
    isAr,
  ]);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
      if (prevAudioBlobUrlRef.current) {
        URL.revokeObjectURL(prevAudioBlobUrlRef.current);
      }
    };
  }, []);

  const scholarlyItems = useMemo(
    () =>
      buildScholarlyCompanionItems({
        surahId: config.surahId,
        fromAyah: clampedFromAyah,
        toAyah: clampedToAyah,
        mode: config.companionMode,
        wbwData,
        tafsirMap,
        enTafsirMap,
        overrides: config.customCompanionOverrides,
        disabledIds: config.disabledCompanionIds,
      }),
    [
      config.surahId,
      clampedFromAyah,
      clampedToAyah,
      config.companionMode,
      wbwData,
      tafsirMap,
      enTafsirMap,
      config.customCompanionOverrides,
      config.disabledCompanionIds,
    ]
  );

  const renderData = useMemo(
    (): ShortsRenderContextData => ({
      surah: surahInfo,
      verses: selectedVerses,
      scholarlyItems,
      wbwData,
      audio: preparedAudio,
    }),
    [surahInfo, selectedVerses, scholarlyItems, wbwData, preparedAudio]
  );

  const reciterProfile = useMemo(
    () => getReciterById(config.reciterId),
    [config.reciterId]
  );

  const hookSuggestions = useMemo(
    () =>
      generateSmartHookSuggestions({
        surahNameAr: surahInfo?.nameArabic ?? "",
        surahNameEn: ENGLISH_SURAH_NAMES[config.surahId - 1] ?? "",
        fromAyah: clampedFromAyah,
        toAyah: clampedToAyah,
        durationSec: preparedAudio?.durationSec ?? 20,
        scholarlyItems,
        reciterNameAr: reciterProfile.nameAr,
        isArabic: isAr,
      }),
    [
      surahInfo,
      config.surahId,
      clampedFromAyah,
      clampedToAyah,
      preparedAudio?.durationSec,
      scholarlyItems,
      reciterProfile.nameAr,
      isAr,
    ]
  );

  // Live 60fps Canvas Preview Loop (animates vector background smoothly even while paused!)
  useEffect(() => {
    if (exportProgress !== null) return; // Exporter drives preview canvas directly during render
    let rafId = 0;

    let lastIdlePaintMs = 0;
    const drawLoop = (nowMs = performance.now()) => {
      const shouldAnimateIdle = !isPlayingPreview && config.motionIntensity > 0;
      if (shouldAnimateIdle && lastIdlePaintMs > 0 && nowMs - lastIdlePaintMs < 33) {
        rafId = window.requestAnimationFrame(drawLoop);
        return;
      }
      lastIdlePaintMs = nowMs;

      const canvas = previewCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d", { alpha: false });
        if (ctx) {
          const audioEl = previewAudioElRef.current;
          const effectiveT =
            isPlayingPreview && audioEl && !audioEl.paused
              ? audioEl.currentTime
              : previewTimeSec;
          const ambientSec = isPlayingPreview
            ? effectiveT
            : (nowMs - idleAnimStartRef.current) / 1000;

          renderShortsStudioFrame({
            ctx,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            tSec: effectiveT,
            ambientTimeSec: ambientSec,
            totalDurationSec: preparedAudio?.durationSec ?? 15,
            config: {
              ...config,
              fromAyah: clampedFromAyah,
              toAyah: clampedToAyah,
            },
            data: renderData,
          });

          if (
            isPlayingPreview &&
            audioEl &&
            !audioEl.paused &&
            Math.abs(audioEl.currentTime - previewTimeSec) > 0.08
          ) {
            setPreviewTimeSec(audioEl.currentTime);
          }
        }
      }

      if (isPlayingPreview || shouldAnimateIdle) {
        rafId = window.requestAnimationFrame(drawLoop);
      }
    };

    drawLoop();
    if (isPlayingPreview || config.motionIntensity > 0) {
      rafId = window.requestAnimationFrame(drawLoop);
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    config,
    clampedFromAyah,
    clampedToAyah,
    renderData,
    preparedAudio,
    isPlayingPreview,
    previewTimeSec,
    fontsVersion,
    exportProgress,
  ]);

  const handleTogglePreviewPlay = useCallback(() => {
    const el = previewAudioElRef.current;
    if (!el || !preparedAudio) return;
    if (!el.paused) {
      el.pause();
      setIsPlayingPreview(false);
      return;
    }
    if (el.currentTime >= preparedAudio.durationSec - 0.1) {
      el.currentTime = 0;
      setPreviewTimeSec(0);
    }
    void el.play().then(
      () => setIsPlayingPreview(true),
      () => setIsPlayingPreview(false)
    );
  }, [preparedAudio]);

  const handleSurpriseStyle = useCallback(() => {
    const scene =
      SHORTS_SCENE_STYLES[
        Math.floor(Math.random() * SHORTS_SCENE_STYLES.length)
      ];
    const pal =
      SHORTS_PALETTES[Math.floor(Math.random() * SHORTS_PALETTES.length)];
    const pat =
      SHORTS_PATTERNS[Math.floor(Math.random() * SHORTS_PATTERNS.length)];
    updateConfig({
      sceneStyle: scene.id,
      paletteId: pal.id,
      useCustomColors: false,
      patternId: pat.id,
    });
    onShowToast?.(
      isAr
        ? `تم تطبيق مشهد «${scene.nameAr}» مع لوحة «${pal.nameAr}»`
        : `Applied "${scene.nameEn}" with "${pal.nameEn}"`
    );
  }, [updateConfig, onShowToast, isAr]);

  const handleLoadFromCurrentWird = useCallback(() => {
    const versesOnPage = quranRepo.getVersesForPage(currentKhatmPage);
    if (versesOnPage.length === 0) return;
    const first = versesOnPage[0];
    const sameSurah = versesOnPage.filter((v) => v.surahId === first.surahId);
    const slice = sameSurah.slice(0, Math.min(4, sameSurah.length));
    updateConfig({
      surahId: first.surahId,
      fromAyah: slice[0].verseNumber,
      toAyah: slice[slice.length - 1].verseNumber,
      customCompanionOverrides: {},
      disabledCompanionIds: [],
    });
    onShowToast?.(
      toWesternNumerals(
        isAr
          ? `تم جلب آيات من صفحة وردك الحالية (${currentKhatmPage})`
          : `Loaded passage from your current Khatm page (${currentKhatmPage})`
      )
    );
  }, [currentKhatmPage, updateConfig, onShowToast, isAr]);

  const handleStartVideoExport = useCallback(async () => {
    if (!preparedAudio || exportProgress !== null) return;
    if (previewAudioElRef.current && !previewAudioElRef.current.paused) {
      previewAudioElRef.current.pause();
      setIsPlayingPreview(false);
    }
    if (exportResult) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }

    const abort = new AbortController();
    exportAbortRef.current = abort;

    try {
      const res = await exportShortsVideoClientSide({
        config: {
          ...config,
          fromAyah: clampedFromAyah,
          toAyah: clampedToAyah,
        },
        data: renderData,
        onProgress: (p) => setExportProgress(p),
        previewCanvas: previewCanvasRef.current,
        signal: abort.signal,
      });
      setExportProgress(null);
      setExportResult(res);
      onShowToast?.(
        isAr
          ? "تم توليد فيديو الشورتس بنجاح 100% على جهازك!"
          : "YouTube Short generated 100% client-side!"
      );
    } catch (err) {
      setExportProgress(null);
      if (err instanceof DOMException && err.name === "AbortError") {
        onShowToast?.(isAr ? "تم إلغاء تصدير الفيديو" : "Video export cancelled");
        return;
      }
      onShowToast?.(
        err instanceof Error
          ? err.message
          : isAr
            ? "حدث خطأ أثناء تصدير الفيديو"
            : "Video export error"
      );
    }
  }, [
    preparedAudio,
    exportProgress,
    exportResult,
    config,
    clampedFromAyah,
    clampedToAyah,
    renderData,
    onShowToast,
    isAr,
  ]);

  const handleDownloadPngPoster = useCallback(async () => {
    if (isExportingPng) return;
    setIsExportingPng(true);
    try {
      const png = await exportShortsPosterPng({
        config: {
          ...config,
          fromAyah: clampedFromAyah,
          toAyah: clampedToAyah,
        },
        data: renderData,
        tSec: previewTimeSec,
      });
      const a = document.createElement("a");
      a.href = png.url;
      a.download = png.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(png.url), 5000);
      onShowToast?.(
        isAr
          ? "تم حفظ صورة الغلاف بدقة 1080×1920 PNG"
          : "Downloaded 1080x1920 PNG cover poster"
      );
    } catch {
      onShowToast?.(isAr ? "تعذّر حفظ الصورة" : "Failed to save PNG");
    } finally {
      setIsExportingPng(false);
    }
  }, [
    isExportingPng,
    config,
    clampedFromAyah,
    clampedToAyah,
    renderData,
    previewTimeSec,
    onShowToast,
    isAr,
  ]);

  const filteredSurahs = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    if (!q) return quranRepo.surahs;
    return quranRepo.surahs.filter((s) => {
      const en = (ENGLISH_SURAH_NAMES[s.id - 1] ?? "").toLowerCase();
      return (
        String(s.id) === q ||
        s.nameArabic.includes(q) ||
        s.normalizedName.includes(q) ||
        en.includes(q)
      );
    });
  }, [surahSearch]);

  const activePalette = useMemo(() => getShortsPalette(config), [config]);
  const totalDur = preparedAudio?.durationSec ?? 0;
  const isShortsLengthIdeal = totalDur > 0 && totalDur <= 60;

  const tabs: Array<{ id: StudioInspectorTab; labelAr: string; labelEn: string; icon: string }> = [
    { id: "passage", labelAr: "الآيات والقارئ", labelEn: "Ayahs & Sheikh", icon: "🎙️" },
    { id: "scene", labelAr: "المشهد والألوان", labelEn: "Vector Scene", icon: "🎨" },
    { id: "layout", labelAr: "التكوين والخط", labelEn: "Composition", icon: "🕌" },
    { id: "scholarly", labelAr: "التفسير والمعاني", labelEn: "Meanings & Tafsir", icon: "📖" },
    { id: "export", labelAr: "التشويق والتصدير", labelEn: "Hooks & Export", icon: "🎬" },
  ];

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      data-testid="shorts-studio-page"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 105,
        backgroundColor: colors.background,
        color: colors.textPrimary,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Hidden synchronized preview audio element */}
      <audio
        ref={previewAudioElRef}
        src={preparedAudio?.wavBlobUrl ?? undefined}
        onEnded={() => {
          setIsPlayingPreview(false);
          setPreviewTimeSec(0);
        }}
        onPause={() => setIsPlayingPreview(false)}
        onPlay={() => setIsPlayingPreview(true)}
        style={{ display: "none" }}
      />

      {/* Desktop Keyboard Shortcuts: Space = Preview Play/Pause, Escape = Back */}
      <StudioKeyboardListener
        isBusy={exportProgress !== null}
        onTogglePlay={handleTogglePreviewPlay}
        onEscape={() => {
          if (exportProgress !== null) return;
          previewAudioElRef.current?.pause();
          onClose();
        }}
      />

      {/* Top Studio Header Bar */}
      <header
        style={{
          padding: "10px 16px",
          paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
          backgroundColor: colors.cardSurface,
          borderBottom: `1px solid ${colors.cardBorder}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <button
            type="button"
            data-testid="shorts-studio-back-btn"
            onClick={() => {
              exportAbortRef.current?.abort();
              previewAudioElRef.current?.pause();
              onClose();
            }}
            className="qt-tap-btn"
            style={{
              height: 36,
              padding: "0 12px",
              borderRadius: 11,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              fontSize: 12.5,
              fontWeight: 850,
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <span>{isAr ? "→" : "←"}</span>
            <span>{isAr ? "عودة" : "Back"}</span>
          </button>

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: isDesktop ? 16 : 14.2,
                fontWeight: 900,
                color: colors.textPrimary,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {isAr
                ? "🎬 استوديو الشورتس القرآني • YouTube Shorts"
                : "🎬 Quran YouTube Shorts Studio"}
            </div>
            <div
              className="tnum"
              style={{
                fontSize: 11.2,
                color: colors.textSubtle,
                fontWeight: 700,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {toWesternNumerals(
                isAr
                  ? `سورة ${surahInfo?.nameArabic ?? ""} (${clampedFromAyah}${clampedToAyah > clampedFromAyah ? `–${clampedToAyah}` : ""}) • ${reciterProfile.nameAr} • توليد فيديو MP4 محلياً 100%`
                  : `Surah ${ENGLISH_SURAH_NAMES[config.surahId - 1] ?? ""} (${clampedFromAyah}${clampedToAyah > clampedFromAyah ? `-${clampedToAyah}` : ""}) • ${reciterProfile.nameEn} • 100% Client-Side MP4`
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={handleSurpriseStyle}
            className="qt-tap-btn"
            title={isAr ? "تبديل عشوائي للمشهد والألوان" : "Surprise Scene & Palette"}
            style={{
              height: 36,
              padding: "0 11px",
              borderRadius: 11,
              backgroundColor: `${colors.accentGold}20`,
              border: `1px solid ${colors.accentGold}66`,
              color: colors.accentGold,
              fontSize: 12,
              fontWeight: 850,
              display: "flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <span>🎲</span>
            {isDesktop && (
              <span>{isAr ? "تنسيق مقترح" : "Surprise Style"}</span>
            )}
          </button>

          <button
            type="button"
            data-testid="shorts-header-export-btn"
            disabled={isAudioLoading || !preparedAudio || exportProgress !== null}
            onClick={() => void handleStartVideoExport()}
            className="qt-tap-btn"
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 11,
              background:
                isAudioLoading || !preparedAudio || exportProgress !== null
                  ? colors.pillBackground
                  : `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
              color:
                isAudioLoading || !preparedAudio || exportProgress !== null
                  ? colors.textSubtle
                  : "#FFFFFF",
              fontSize: 12.4,
              fontWeight: 900,
              display: "flex",
              alignItems: "center",
              gap: 6,
              opacity: isAudioLoading ? 0.7 : 1,
            }}
          >
            <span>⬇</span>
            <span>
              {exportProgress
                ? toWesternNumerals(
                    `${Math.round(exportProgress.fraction * 100)}%`
                  )
                : isAr
                  ? "تصدير MP4"
                  : "Export MP4"}
            </span>
          </button>
        </div>
      </header>

      {/* Main Split Studio Workspace */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: isDesktop ? "row" : "column",
          overflow: "hidden",
        }}
      >
        {/* LEFT / TOP PANE: Live 9:16 Vertical Phone Preview Stage + Transport */}
        <section
          aria-label={isAr ? "معاينة الفيديو العمودي 9:16" : "9:16 Vertical Short Preview"}
          style={{
            width: isDesktop ? (isWideStudio ? 490 : 436) : "100%",
            flexShrink: 0,
            backgroundColor: colors.isDark ? "#06090F" : "#E9EEF2",
            borderInlineEnd: isDesktop
              ? `1px solid ${colors.cardBorder}`
              : "none",
            borderBottom: isDesktop
              ? "none"
              : `1px solid ${colors.cardBorder}`,
            padding: isDesktop ? "16px 18px" : "10px 12px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: isDesktop ? 12 : 8,
          }}
        >
          {/* 9:16 Phone Bezel Stage */}
          <div
            style={{
              position: "relative",
              aspectRatio: "9 / 16",
              height: isDesktop
                ? isWideStudio
                  ? "min(74dvh, 710px)"
                  : "min(69dvh, 665px)"
                : "min(37dvh, 330px)",
              maxWidth: "100%",
              borderRadius: isDesktop ? 24 : 16,
              overflow: "hidden",
              boxShadow: colors.isDark
                ? "0 20px 50px rgba(0,0,0,0.75), 0 0 0 2px rgba(227, 190, 109, 0.28)"
                : "0 16px 38px rgba(15, 28, 46, 0.22), 0 0 0 2px rgba(27, 70, 123, 0.18)",
              backgroundColor: activePalette.bgTop,
            }}
          >
            <canvas
              ref={previewCanvasRef}
              data-testid="shorts-preview-canvas"
              width={540}
              height={960}
              onClick={handleTogglePreviewPlay}
              style={{
                width: "100%",
                height: "100%",
                display: "block",
                cursor: "pointer",
              }}
            />

            {/* Loading Audio Overlay Pill */}
            {isAudioLoading && (
              <div
                style={{
                  position: "absolute",
                  top: 12,
                  left: 12,
                  right: 12,
                  padding: "7px 11px",
                  borderRadius: 999,
                  backgroundColor: "rgba(6, 14, 24, 0.84)",
                  backdropFilter: "blur(10px)",
                  border: "1px solid rgba(227, 190, 109, 0.45)",
                  color: "#FFF7DF",
                  fontSize: 11.2,
                  fontWeight: 800,
                  textAlign: "center",
                }}
              >
                {isAr
                  ? `⏳ جاري تجهيز تلاوة ${reciterProfile.nameAr}...`
                  : `⏳ Preparing ${reciterProfile.nameEn} audio...`}
              </div>
            )}

            {/* Live Client-Side Encoding Progress Overlay */}
            {exportProgress && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  backgroundColor: "rgba(4, 10, 18, 0.62)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 18,
                  gap: 10,
                  textAlign: "center",
                  color: "#FFFFFF",
                }}
              >
                <div
                  className="tnum"
                  style={{
                    fontSize: 28,
                    fontWeight: 950,
                    color: "#F5C665",
                  }}
                >
                  {toWesternNumerals(
                    `${Math.round(exportProgress.fraction * 100)}%`
                  )}
                </div>
                <div style={{ fontSize: 12.6, fontWeight: 850 }}>
                  {isAr
                    ? "جاري توليد الفيديو محلياً على متصفحك..."
                    : "Rendering MP4 client-side in your browser..."}
                </div>
                <div
                  className="tnum"
                  style={{
                    fontSize: 11,
                    color: "#CBD5E1",
                    fontWeight: 700,
                  }}
                >
                  {toWesternNumerals(
                    `${exportProgress.currentFrame} / ${exportProgress.totalFrames} frames • ${exportProgress.speedMultiplier.toFixed(1)}x • ${exportProgress.engineLabel}`
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => exportAbortRef.current?.abort()}
                  className="qt-tap-btn"
                  style={{
                    marginTop: 6,
                    padding: "6px 16px",
                    borderRadius: 999,
                    backgroundColor: "rgba(239, 68, 68, 0.25)",
                    border: "1px solid rgba(248, 113, 113, 0.7)",
                    color: "#FCA5A5",
                    fontSize: 11.5,
                    fontWeight: 850,
                  }}
                >
                  {isAr ? "إلغاء التصدير" : "Cancel"}
                </button>
              </div>
            )}
          </div>

          {/* Preview Audio Transport Scrubber Bar */}
          <div
            style={{
              width: "100%",
              maxWidth: 380,
              display: "flex",
              alignItems: "center",
              gap: 8,
              backgroundColor: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              borderRadius: 14,
              padding: "7px 10px",
            }}
          >
            <button
              type="button"
              data-testid="shorts-preview-play-btn"
              disabled={!preparedAudio || isAudioLoading}
              onClick={handleTogglePreviewPlay}
              className="qt-tap-btn"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                backgroundColor: isPlayingPreview
                  ? colors.accentGold
                  : colors.accentEmerald,
                color: "#FFFFFF",
                fontSize: 13,
                fontWeight: 900,
                flexShrink: 0,
                opacity: !preparedAudio || isAudioLoading ? 0.5 : 1,
              }}
            >
              {isPlayingPreview ? "⏸" : "▶"}
            </button>

            <input
              type="range"
              dir="ltr"
              min={0}
              max={Math.max(1, totalDur)}
              step={0.05}
              value={Math.min(previewTimeSec, Math.max(1, totalDur))}
              onChange={(e) => {
                const next = Number(e.target.value);
                setPreviewTimeSec(next);
                if (previewAudioElRef.current) {
                  previewAudioElRef.current.currentTime = next;
                }
              }}
              style={{
                flex: 1,
                accentColor: colors.accentGold,
                cursor: "pointer",
              }}
            />

            <span
              className="tnum"
              style={{
                fontSize: 11.2,
                fontWeight: 850,
                color: colors.textPrimary,
                whiteSpace: "nowrap",
              }}
            >
              {formatClockSec(previewTimeSec)} / {formatClockSec(totalDur)}
            </span>

            <button
              type="button"
              onClick={() => void handleDownloadPngPoster()}
              disabled={isExportingPng}
              title={isAr ? "تحميل غلاف PNG بدقة 1080×1920" : "Download 1080x1920 PNG Poster"}
              className="qt-tap-btn"
              style={{
                height: 30,
                padding: "0 8px",
                borderRadius: 8,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                fontSize: 10.8,
                fontWeight: 850,
                flexShrink: 0,
              }}
            >
              🖼️ PNG
            </button>
          </div>

          {audioError && (
            <div
              style={{
                width: "100%",
                maxWidth: 380,
                padding: "7px 11px",
                borderRadius: 11,
                backgroundColor: "rgba(239, 68, 68, 0.14)",
                border: "1px solid rgba(239, 68, 68, 0.45)",
                color: "#F87171",
                fontSize: 11.4,
                fontWeight: 750,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span>{audioError}</span>
              <button
                type="button"
                onClick={() => setAudioReloadNonce((n) => n + 1)}
                style={{
                  padding: "4px 9px",
                  borderRadius: 8,
                  backgroundColor: "rgba(239, 68, 68, 0.22)",
                  color: "#FCA5A5",
                  fontSize: 11,
                  fontWeight: 850,
                }}
              >
                {isAr ? "إعادة" : "Retry"}
              </button>
            </div>
          )}
        </section>

        {/* RIGHT / BOTTOM PANE: 5-Tab Studio Customizer Inspector */}
        <section
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            backgroundColor: colors.background,
          }}
        >
          {/* Inspector Navigation Tabs */}
          <nav
            aria-label={isAr ? "أقسام تخصيص الشورتس" : "Shorts Studio Tabs"}
            style={{
              display: "flex",
              gap: 6,
              padding: "10px 14px",
              overflowX: "auto",
              backgroundColor: colors.cardSurface,
              borderBottom: `1px solid ${colors.cardBorder}`,
              flexShrink: 0,
            }}
          >
            {tabs.map((tb) => {
              const active = activeTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  data-testid={`studio-tab-${tb.id}`}
                  onClick={() => setActiveTab(tb.id)}
                  className="qt-tap-btn"
                  style={{
                    padding: "8px 13px",
                    borderRadius: 12,
                    backgroundColor: active
                      ? `${colors.accentEmerald}22`
                      : colors.pillBackground,
                    border: `1.3px solid ${
                      active ? colors.accentEmerald : colors.pillBorder
                    }`,
                    color: active ? colors.accentEmerald : colors.textPrimary,
                    fontSize: 12.2,
                    fontWeight: active ? 900 : 750,
                    whiteSpace: "nowrap",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  <span>{tb.icon}</span>
                  <span>{isAr ? tb.labelAr : tb.labelEn}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Tab Body */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: isDesktop ? "22px 28px 42px" : "14px 14px 32px",
            }}
          >
            <div
              style={{
                width: "100%",
                maxWidth: isDesktop ? 940 : "100%",
                margin: isDesktop ? "0 auto" : undefined,
                display: "flex",
                flexDirection: "column",
                gap: 18,
              }}
            >
            {/* Ready Video Result Banner (Shown whenever a video was just rendered!) */}
            {exportResult && (
              <div
                data-testid="shorts-export-result-card"
                style={{
                  borderRadius: 18,
                  padding: 15,
                  backgroundColor: `${colors.accentEmerald}14`,
                  border: `1.5px solid ${colors.accentEmerald}88`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 900,
                        color: colors.accentEmerald,
                      }}
                    >
                      {isAr
                        ? "✅ الفيديو جاهز للنشر على YouTube Shorts و Reels!"
                        : "✅ Your Short is Ready for YouTube Shorts & Reels!"}
                    </div>
                    <div
                      className="tnum"
                      style={{
                        fontSize: 11.5,
                        color: colors.textSubtle,
                        marginTop: 2,
                      }}
                    >
                      {toWesternNumerals(
                        `${exportResult.width}×${exportResult.height} • ${exportResult.extension.toUpperCase()} • ${formatFileSizeMb(exportResult.blob.size, isAr)} • ${formatClockSec(exportResult.durationSec)}`
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    <a
                      href={exportResult.url}
                      download={exportResult.filename}
                      className="qt-tap-btn"
                      style={{
                        padding: "9px 15px",
                        borderRadius: 11,
                        background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                        color: "#FFFFFF",
                        fontSize: 12.5,
                        fontWeight: 900,
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span>⬇</span>
                      <span>
                        {isAr
                          ? `تحميل ${exportResult.extension.toUpperCase()}`
                          : `Download ${exportResult.extension.toUpperCase()}`}
                      </span>
                    </a>

                    {typeof navigator !== "undefined" && "share" in navigator && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const file = new File(
                              [exportResult.blob],
                              exportResult.filename,
                              { type: exportResult.mimeType }
                            );
                            await navigator.share({
                              title: exportResult.filename,
                              files: [file],
                            });
                          } catch {
                            // user dismissed share sheet
                          }
                        }}
                        className="qt-tap-btn"
                        style={{
                          padding: "9px 13px",
                          borderRadius: 11,
                          backgroundColor: colors.pillBackground,
                          border: `1px solid ${colors.pillBorder}`,
                          color: colors.textPrimary,
                          fontSize: 12.2,
                          fontWeight: 850,
                        }}
                      >
                        {isAr ? "مشاركة" : "Share"}
                      </button>
                    )}
                  </div>
                </div>

                <video
                  src={exportResult.url}
                  controls
                  playsInline
                  style={{
                    width: "100%",
                    maxHeight: 280,
                    borderRadius: 12,
                    backgroundColor: "#000000",
                  }}
                />
              </div>
            )}

            {/* TAB 1: AYAHS RANGE & SHEIKH RECITER */}
            {activeTab === "passage" && (
              <>
                {/* 1-Click Viral Passage Presets + Current Khatm Wird */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 900 }}>
                      {isAr
                        ? "⚡ مقاطع سريعة الانتشار (قوالب جاهزة بنقرة واحدة)"
                        : "⚡ 1-Click High-Retention Shorts Presets"}
                    </span>
                    <button
                      type="button"
                      onClick={handleLoadFromCurrentWird}
                      className="qt-tap-btn tnum"
                      style={{
                        padding: "5px 10px",
                        borderRadius: 9,
                        backgroundColor: `${colors.accentGold}20`,
                        border: `1px solid ${colors.accentGold}66`,
                        color: colors.accentGold,
                        fontSize: 11.3,
                        fontWeight: 850,
                      }}
                    >
                      {toWesternNumerals(
                        isAr
                          ? `📖 من وردي الحالي (ص ${currentKhatmPage})`
                          : `📖 From My Wird (p. ${currentKhatmPage})`
                      )}
                    </button>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(220px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {SHORTS_VIRAL_PRESETS.map((pr) => {
                      const isCurr =
                        config.surahId === pr.surahId &&
                        clampedFromAyah === pr.fromAyah &&
                        clampedToAyah === pr.toAyah;
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              surahId: pr.surahId,
                              fromAyah: pr.fromAyah,
                              toAyah: pr.toAyah,
                              reciterId: pr.recommendedReciterId,
                              sceneStyle: pr.recommendedScene,
                              paletteId: pr.recommendedPalette,
                              useCustomColors: false,
                              composition: pr.recommendedComposition,
                              companionMode: pr.recommendedCompanion,
                              hookText: isAr ? pr.hookAr : pr.hookEn,
                              customCompanionOverrides: {},
                              disabledCompanionIds: [],
                            })
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "10px 12px",
                            borderRadius: 13,
                            backgroundColor: isCurr
                              ? `${colors.accentEmerald}1E`
                              : colors.pillBackground,
                            border: `1.2px solid ${
                              isCurr ? colors.accentEmerald : colors.pillBorder
                            }`,
                            textAlign: "start",
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                        >
                          <span
                            className="tnum"
                            style={{
                              fontSize: 12.2,
                              fontWeight: 850,
                              color: colors.textPrimary,
                            }}
                          >
                            {toWesternNumerals(isAr ? pr.titleAr : pr.titleEn)}
                          </span>
                          <span
                            className="tnum"
                            style={{
                              fontSize: 10.8,
                              color: colors.textSubtle,
                              lineHeight: 1.35,
                            }}
                          >
                            {toWesternNumerals(isAr ? pr.hookAr : pr.hookEn)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Surah & Ayah Range Picker */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 900 }}>
                      {isAr
                        ? "🕋 اختيار السورة ونطاق الآيات"
                        : "🕋 Surah & Ayah Range"}
                    </span>
                    {totalDur > 0 && (
                      <span
                        className="tnum"
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          backgroundColor: isShortsLengthIdeal
                            ? `${colors.accentEmerald}22`
                            : `${colors.accentGold}22`,
                          color: isShortsLengthIdeal
                            ? colors.accentEmerald
                            : colors.accentGold,
                          fontSize: 11.3,
                          fontWeight: 850,
                        }}
                      >
                        {toWesternNumerals(
                          isAr
                            ? `مدة المقطع: ${formatClockSec(totalDur)} ${isShortsLengthIdeal ? "(مثالي للشورتس ≤ 60ث)" : "(أطول من 60ث)"}`
                            : `Clip Length: ${formatClockSec(totalDur)} ${isShortsLengthIdeal ? "(Ideal Short ≤ 60s)" : "(> 60s)"}`
                        )}
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop
                        ? "1.3fr 1.5fr 0.8fr 0.8fr"
                        : "1fr 1fr",
                      gap: 10,
                    }}
                  >
                    <input
                      type="search"
                      value={surahSearch}
                      onChange={(e) => setSurahSearch(e.target.value)}
                      placeholder={
                        isAr ? "ابحث باسم السورة أو رقمها..." : "Filter Surah..."
                      }
                      style={{
                        height: 40,
                        borderRadius: 11,
                        padding: "0 12px",
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.textPrimary,
                        fontSize: 12.5,
                      }}
                    />

                    <select
                      data-testid="shorts-surah-select"
                      value={config.surahId}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        const nextInfo = quranRepo.getSurah(nextId);
                        const nextMax = nextInfo?.versesCount ?? 1;
                        updateConfig({
                          surahId: nextId,
                          fromAyah: 1,
                          toAyah: Math.min(4, nextMax),
                          customCompanionOverrides: {},
                          disabledCompanionIds: [],
                        });
                      }}
                      className="tnum"
                      style={{
                        height: 40,
                        borderRadius: 11,
                        padding: "0 10px",
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.textPrimary,
                        fontSize: 12.6,
                        fontWeight: 800,
                      }}
                    >
                      {filteredSurahs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {toWesternNumerals(
                            `${s.id}. سورة ${s.nameArabic} — ${ENGLISH_SURAH_NAMES[s.id - 1] ?? ""} (${s.versesCount})`
                          )}
                        </option>
                      ))}
                    </select>

                    <label
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        fontSize: 11.2,
                        fontWeight: 800,
                        color: colors.textSubtle,
                      }}
                    >
                      <span>{isAr ? "من الآية" : "From Ayah"}</span>
                      <select
                        data-testid="shorts-from-ayah-select"
                        value={clampedFromAyah}
                        onChange={(e) => {
                          const f = Number(e.target.value);
                          updateConfig({
                            fromAyah: f,
                            toAyah: Math.max(f, clampedToAyah),
                          });
                        }}
                        className="tnum"
                        style={{
                          height: 38,
                          borderRadius: 10,
                          padding: "0 10px",
                          backgroundColor: colors.pillBackground,
                          border: `1px solid ${colors.pillBorder}`,
                          color: colors.textPrimary,
                          fontSize: 13,
                          fontWeight: 850,
                        }}
                      >
                        {Array.from({ length: maxVerses }, (_, idx) => idx + 1).map(
                          (num) => (
                            <option key={num} value={num}>
                              {toWesternNumerals(
                                isAr ? `آية ${num}` : `Ayah ${num}`
                              )}
                            </option>
                          )
                        )}
                      </select>
                    </label>

                    <label
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        fontSize: 11.2,
                        fontWeight: 800,
                        color: colors.textSubtle,
                      }}
                    >
                      <span>{isAr ? "إلى الآية" : "To Ayah"}</span>
                      <select
                        data-testid="shorts-to-ayah-select"
                        value={clampedToAyah}
                        onChange={(e) =>
                          updateConfig({ toAyah: Number(e.target.value) })
                        }
                        className="tnum"
                        style={{
                          height: 38,
                          borderRadius: 10,
                          padding: "0 10px",
                          backgroundColor: colors.pillBackground,
                          border: `1px solid ${colors.pillBorder}`,
                          color: colors.textPrimary,
                          fontSize: 13,
                          fontWeight: 850,
                        }}
                      >
                        {Array.from(
                          { length: maxVerses - clampedFromAyah + 1 },
                          (_, idx) => clampedFromAyah + idx
                        ).map((num) => (
                          <option key={num} value={num}>
                            {toWesternNumerals(
                              isAr ? `آية ${num}` : `Ayah ${num}`
                            )}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                {/* Sheikh Reciter Grid + Speed + Sanctuary Acoustics */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "🎙️ اختر القارئ والصوتيات"
                      : "🎙️ Select Sheikh & Sanctuary Acoustics"}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(195px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {POPULAR_SHEIKH_RECITERS.map((rec) => {
                      const active = config.reciterId === rec.id;
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          data-testid={`shorts-reciter-${rec.id}`}
                          onClick={() => updateConfig({ reciterId: rec.id })}
                          className="qt-tap-btn"
                          style={{
                            padding: "10px 12px",
                            borderRadius: 13,
                            backgroundColor: active
                              ? `${rec.accent}22`
                              : colors.pillBackground,
                            border: `1.4px solid ${
                              active ? rec.accent : colors.pillBorder
                            }`,
                            textAlign: "start",
                            display: "flex",
                            flexDirection: "column",
                            gap: 3,
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12.6,
                              fontWeight: 850,
                              color: colors.textPrimary,
                            }}
                          >
                            {isAr ? rec.nameAr : rec.nameEn}
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              fontSize: 10.6,
                              color: active ? rec.accent : colors.textSubtle,
                              fontWeight: 750,
                            }}
                          >
                            <span>{isAr ? rec.styleAr : rec.styleEn}</span>
                            <span>
                              {rec.hasWordSegments ? "⚡ WBW" : "✨ Sync"}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Acoustic Ambience, Playback Pacing & Spoken Bismillah */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr",
                      gap: 12,
                      paddingTop: 4,
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <span
                        style={{
                          fontSize: 11.8,
                          fontWeight: 850,
                          color: colors.textSubtle,
                        }}
                      >
                        {isAr
                          ? "الفضاء الصوتي (صدى المحراب والحرم)"
                          : "Acoustic Atmosphere (Client-Side Mastering)"}
                      </span>
                      <div style={{ display: "flex", gap: 6 }}>
                        {(
                          [
                            {
                              id: "clean",
                              ar: "نقي مباشر",
                              en: "Pure Studio",
                            },
                            {
                              id: "studio-warm",
                              ar: "دفء إذاعي",
                              en: "Warm Broadcast",
                            },
                            {
                              id: "haram-sanctuary",
                              ar: "صدى الحرم",
                              en: "Haram Reverb",
                            },
                          ] as Array<{
                            id: ShortsAcousticMode;
                            ar: string;
                            en: string;
                          }>
                        ).map((ac) => {
                          const on = config.acousticMode === ac.id;
                          return (
                            <button
                              key={ac.id}
                              type="button"
                              onClick={() =>
                                updateConfig({ acousticMode: ac.id })
                              }
                              className="qt-tap-btn"
                              style={{
                                flex: 1,
                                padding: "8px 6px",
                                borderRadius: 10,
                                backgroundColor: on
                                  ? `${colors.accentGold}24`
                                  : colors.pillBackground,
                                border: `1px solid ${
                                  on ? colors.accentGold : colors.pillBorder
                                }`,
                                color: on
                                  ? colors.accentGold
                                  : colors.textPrimary,
                                fontSize: 11.5,
                                fontWeight: 850,
                              }}
                            >
                              {isAr ? ac.ar : ac.en}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <span
                        className="tnum"
                        style={{
                          fontSize: 11.8,
                          fontWeight: 850,
                          color: colors.textSubtle,
                        }}
                      >
                        {toWesternNumerals(
                          isAr
                            ? `إيقاع التلاوة للشورتس (${config.playbackSpeed}x)`
                            : `Recitation Pacing (${config.playbackSpeed}x)`
                        )}
                      </span>
                      <div className="tnum" style={{ display: "flex", gap: 6 }}>
                        {[0.95, 1.0, 1.06, 1.12, 1.2].map((sp) => {
                          const on = Math.abs(config.playbackSpeed - sp) < 0.01;
                          return (
                            <button
                              key={sp}
                              type="button"
                              onClick={() => updateConfig({ playbackSpeed: sp })}
                              className="qt-tap-btn"
                              style={{
                                flex: 1,
                                padding: "8px 0",
                                borderRadius: 10,
                                backgroundColor: on
                                  ? `${colors.accentEmerald}24`
                                  : colors.pillBackground,
                                border: `1px solid ${
                                  on
                                    ? colors.accentEmerald
                                    : colors.pillBorder
                                }`,
                                color: on
                                  ? colors.accentEmerald
                                  : colors.textPrimary,
                                fontSize: 11.5,
                                fontWeight: 850,
                              }}
                            >
                              {toWesternNumerals(`${sp}x`)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {config.surahId !== 1 && config.surahId !== 9 && (
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 9,
                        fontSize: 12.2,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={config.includeSpokenBismillah}
                        onChange={(e) =>
                          updateConfig({
                            includeSpokenBismillah: e.target.checked,
                          })
                        }
                        style={{ accentColor: colors.accentEmerald }}
                      />
                      <span>
                        {isAr
                          ? "إضافة تلاوة البسملة بصوت نفس القارئ قبل بداية المقطع"
                          : "Prepend spoken Bismillah audio in the same Sheikh's voice"}
                      </span>
                    </label>
                  )}
                </div>
              </>
            )}

            {/* TAB 2: VECTOR ART SCENE, PALETTES, CUSTOM COLORS & GEOMETRIC PATTERNS */}
            {activeTab === "scene" && (
              <>
                {/* 8 Vector Art Animated Worlds */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "🏛️ عالم الفن المتجهي المتحرك (Vector Art Animation)"
                      : "🏛️ Animated Vector Art Worlds"}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(225px, 1fr))",
                      gap: 10,
                    }}
                  >
                    {SHORTS_SCENE_STYLES.map((sc) => {
                      const active = config.sceneStyle === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          data-testid={`shorts-scene-${sc.id}`}
                          onClick={() =>
                            updateConfig({
                              sceneStyle: sc.id as ShortsSceneStyleId,
                              paletteId: sc.recommendedPalette,
                              patternId: sc.recommendedPattern,
                              useCustomColors: false,
                            })
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "11px 13px",
                            borderRadius: 14,
                            backgroundColor: active
                              ? `${colors.accentGold}1F`
                              : colors.pillBackground,
                            border: `1.5px solid ${
                              active ? colors.accentGold : colors.pillBorder
                            }`,
                            textAlign: "start",
                            display: "flex",
                            flexDirection: "column",
                            gap: 5,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 6,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 12.6,
                                fontWeight: 900,
                                color: colors.textPrimary,
                              }}
                            >
                              {isAr ? sc.nameAr : sc.nameEn}
                            </span>
                            <span
                              style={{
                                fontSize: 9.8,
                                fontWeight: 850,
                                padding: "2px 7px",
                                borderRadius: 999,
                                backgroundColor: `${colors.accentEmerald}22`,
                                color: colors.accentEmerald,
                              }}
                            >
                              {isAr ? sc.badgeAr : sc.badgeEn}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: 11,
                              color: colors.textSubtle,
                              lineHeight: 1.4,
                            }}
                          >
                            {isAr ? sc.descAr : sc.descEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 12 Curated Color Palettes & Custom Gradient Picker */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "🎨 لوحات الألوان والتدرجات (12 لوحة + تخصيص حر)"
                      : "🎨 Curated Color Palettes & Custom Gradients"}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(165px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {SHORTS_PALETTES.map((pal) => {
                      const active =
                        !config.useCustomColors && config.paletteId === pal.id;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              paletteId: pal.id as ShortsPaletteId,
                              useCustomColors: false,
                              customBgTop: pal.bgTop,
                              customBgBottom: pal.bgBottom,
                              customAccentGold: pal.goldBright,
                            })
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "9px 11px",
                            borderRadius: 13,
                            backgroundColor: colors.pillBackground,
                            border: `1.6px solid ${
                              active ? colors.accentEmerald : colors.pillBorder
                            }`,
                            display: "flex",
                            alignItems: "center",
                            gap: 9,
                            textAlign: "start",
                          }}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: 9,
                              background: `linear-gradient(145deg, ${pal.bgTop}, ${pal.bgBottom})`,
                              border: `2px solid ${pal.goldBright}`,
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontSize: 11.6,
                              fontWeight: active ? 900 : 750,
                              color: colors.textPrimary,
                            }}
                          >
                            {isAr ? pal.nameAr : pal.nameEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom Gradient & Gold Color Overrides */}
                  <div
                    style={{
                      marginTop: 4,
                      padding: 12,
                      borderRadius: 13,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12,
                        fontWeight: 850,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={config.useCustomColors}
                        onChange={(e) =>
                          updateConfig({ useCustomColors: e.target.checked })
                        }
                        style={{ accentColor: colors.accentGold }}
                      />
                      <span>
                        {isAr
                          ? "تخصيص ألوان التدرج والذهب يدوياً"
                          : "Custom Gradient & Gold Hex Colors"}
                      </span>
                    </label>

                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11 }}>
                        <span>{isAr ? "أعلى:" : "Top:"}</span>
                        <input
                          type="color"
                          value={config.customBgTop}
                          onChange={(e) =>
                            updateConfig({
                              useCustomColors: true,
                              customBgTop: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11 }}>
                        <span>{isAr ? "أسفل:" : "Bottom:"}</span>
                        <input
                          type="color"
                          value={config.customBgBottom}
                          onChange={(e) =>
                            updateConfig({
                              useCustomColors: true,
                              customBgBottom: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11 }}>
                        <span>{isAr ? "الزخرفة:" : "Accent:"}</span>
                        <input
                          type="color"
                          value={config.customAccentGold}
                          onChange={(e) =>
                            updateConfig({
                              useCustomColors: true,
                              customAccentGold: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Geometric Patterns & Motion Sliders */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "۞ النقوش الإسلامية الهندسية وحركة الأنيميشن"
                      : "۞ Islamic Geometric Patterns & Motion"}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(145px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {SHORTS_PATTERNS.map((pt) => {
                      const active = config.patternId === pt.id;
                      return (
                        <button
                          key={pt.id}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              patternId: pt.id as ShortsPatternId,
                            })
                          }
                          className="qt-tap-btn tnum"
                          style={{
                            padding: "9px 10px",
                            borderRadius: 11,
                            backgroundColor: active
                              ? `${colors.accentGold}22`
                              : colors.pillBackground,
                            border: `1.3px solid ${
                              active ? colors.accentGold : colors.pillBorder
                            }`,
                            color: active
                              ? colors.accentGold
                              : colors.textPrimary,
                            fontSize: 11.8,
                            fontWeight: active ? 900 : 750,
                          }}
                        >
                          {toWesternNumerals(isAr ? pt.nameAr : pt.nameEn)}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr",
                      gap: 14,
                    }}
                  >
                    <label
                      className="tnum"
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                        fontSize: 11.8,
                        fontWeight: 800,
                      }}
                    >
                      <span>
                        {toWesternNumerals(
                          isAr
                            ? `وضوح النقش الهندسي: ${Math.round(config.patternOpacity * 100)}%`
                            : `Pattern Intensity: ${Math.round(config.patternOpacity * 100)}%`
                        )}
                      </span>
                      <input
                        type="range"
                        dir="ltr"
                        min={0}
                        max={1}
                        step={0.05}
                        value={config.patternOpacity}
                        onChange={(e) =>
                          updateConfig({
                            patternOpacity: Number(e.target.value),
                          })
                        }
                        style={{ accentColor: colors.accentGold }}
                      />
                    </label>

                    <label
                      className="tnum"
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                        fontSize: 11.8,
                        fontWeight: 800,
                      }}
                    >
                      <span>
                        {toWesternNumerals(
                          isAr
                            ? `سرعة الحركة وذرات النور: ${Math.round(config.motionIntensity * 100)}%`
                            : `Vector Motion & Noor Particles: ${Math.round(config.motionIntensity * 100)}%`
                        )}
                      </span>
                      <input
                        type="range"
                        dir="ltr"
                        min={0}
                        max={1}
                        step={0.05}
                        value={config.motionIntensity}
                        onChange={(e) =>
                          updateConfig({
                            motionIntensity: Number(e.target.value),
                          })
                        }
                        style={{ accentColor: colors.accentEmerald }}
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            {/* TAB 3: COMPOSITION, QCF V4 CALLIGRAPHY & HIGHLIGHTING */}
            {activeTab === "layout" && (
              <>
                {/* 4 High-Retention Composition Modes */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "📐 نمط التكوين البصري وإيقاع المشاهدة"
                      : "📐 Visual Composition & Pacing Mode"}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(230px, 1fr))",
                      gap: 10,
                    }}
                  >
                    {SHORTS_COMPOSITIONS.map((cm) => {
                      const active = config.composition === cm.id;
                      return (
                        <button
                          key={cm.id}
                          type="button"
                          data-testid={`shorts-comp-${cm.id}`}
                          onClick={() =>
                            updateConfig({
                              composition: cm.id as ShortsCompositionId,
                            })
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "12px 13px",
                            borderRadius: 14,
                            backgroundColor: active
                              ? `${colors.accentEmerald}1E`
                              : colors.pillBackground,
                            border: `1.5px solid ${
                              active ? colors.accentEmerald : colors.pillBorder
                            }`,
                            textAlign: "start",
                            display: "flex",
                            flexDirection: "column",
                            gap: 5,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 6,
                            }}
                          >
                            <span style={{ fontSize: 12.6, fontWeight: 900 }}>
                              {isAr ? cm.nameAr : cm.nameEn}
                            </span>
                            <span
                              className="tnum"
                              style={{
                                fontSize: 9.8,
                                fontWeight: 850,
                                padding: "2px 7px",
                                borderRadius: 999,
                                backgroundColor: `${colors.accentGold}24`,
                                color: colors.accentGold,
                              }}
                            >
                              {toWesternNumerals(
                                isAr ? cm.retentionTagAr : cm.retentionTagEn
                              )}
                            </span>
                          </div>
                          <span
                            style={{
                              fontSize: 11,
                              color: colors.textSubtle,
                              lineHeight: 1.4,
                            }}
                          >
                            {isAr ? cm.descAr : cm.descEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mushaf Calligraphy Mode, Word Highlight & Elements */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "✒️ خط المصحف الشريف وإضاءة الكلمات المقروءة"
                      : "✒️ King Fahd Mushaf Calligraphy & Word Sync Glow"}
                  </div>

                  {/* Calligraphy Mode */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {(
                      [
                        {
                          id: "tajweed",
                          ar: "مصحف التجويد الملون (QCF V4)",
                          en: "QCF V4 Color Tajweed",
                        },
                        {
                          id: "pearl",
                          ar: "حبر المصحف النقي",
                          en: "Pure Pearl / Crisp Ink",
                        },
                        {
                          id: "gold",
                          ar: "مذهّب مملوكي",
                          en: "Royal Mamluk Gold",
                        },
                      ] as Array<{
                        id: ShortsCalligraphyMode;
                        ar: string;
                        en: string;
                      }>
                    ).map((m) => {
                      const on = config.calligraphyMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateConfig({ calligraphyMode: m.id })}
                          className="qt-tap-btn tnum"
                          style={{
                            flex: 1,
                            minWidth: 150,
                            padding: "9px 12px",
                            borderRadius: 11,
                            backgroundColor: on
                              ? `${colors.accentGold}24`
                              : colors.pillBackground,
                            border: `1.3px solid ${
                              on ? colors.accentGold : colors.pillBorder
                            }`,
                            color: on ? colors.accentGold : colors.textPrimary,
                            fontSize: 12,
                            fontWeight: 850,
                          }}
                        >
                          {toWesternNumerals(isAr ? m.ar : m.en)}
                        </button>
                      );
                    })}
                  </div>

                  {/* Word-by-word highlight style */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <span
                      style={{
                        fontSize: 11.8,
                        fontWeight: 850,
                        color: colors.textSubtle,
                      }}
                    >
                      {isAr
                        ? "تأثير متابعة الكلمة مع صوت الشيخ"
                        : "Active Spoken Word Highlight Style"}
                    </span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {(
                        [
                          {
                            id: "gold-halo",
                            ar: "هالة نور ذهبية",
                            en: "Golden Noor Halo",
                          },
                          {
                            id: "karaoke-fill",
                            ar: "إضاءة متدرجة (كاريوكي)",
                            en: "Progressive Karaoke Lit",
                          },
                          {
                            id: "emerald-pill",
                            ar: "إطار زمردي",
                            en: "Emerald Pill",
                          },
                          {
                            id: "subtle",
                            ar: "خط سفلي هادئ",
                            en: "Subtle Underline",
                          },
                          {
                            id: "off",
                            ar: "بدون تمييز",
                            en: "Off",
                          },
                        ] as Array<{
                          id: ShortsWordHighlightStyle;
                          ar: string;
                          en: string;
                        }>
                      ).map((hl) => {
                        const on = config.wordHighlightStyle === hl.id;
                        return (
                          <button
                            key={hl.id}
                            type="button"
                            onClick={() =>
                              updateConfig({ wordHighlightStyle: hl.id })
                            }
                            className="qt-tap-btn"
                            style={{
                              padding: "8px 11px",
                              borderRadius: 10,
                              backgroundColor: on
                                ? `${colors.accentEmerald}22`
                                : colors.pillBackground,
                              border: `1px solid ${
                                on ? colors.accentEmerald : colors.pillBorder
                              }`,
                              color: on
                                ? colors.accentEmerald
                                : colors.textPrimary,
                              fontSize: 11.5,
                              fontWeight: 850,
                            }}
                          >
                            {isAr ? hl.ar : hl.en}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Font Scale Slider */}
                  <label
                    className="tnum"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      fontSize: 12,
                      fontWeight: 850,
                    }}
                  >
                    <span>
                      {toWesternNumerals(
                        isAr
                          ? `حجم خط الآيات: ${Math.round(config.fontScale * 100)}%`
                          : `Quran Font Scale: ${Math.round(config.fontScale * 100)}%`
                      )}
                    </span>
                    <input
                      type="range"
                      dir="ltr"
                      min={0.78}
                      max={1.35}
                      step={0.03}
                      value={config.fontScale}
                      onChange={(e) =>
                        updateConfig({ fontScale: Number(e.target.value) })
                      }
                      style={{ accentColor: colors.accentGold }}
                    />
                  </label>

                  {/* Ornamental Element Toggles */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr",
                      gap: 10,
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12.2,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={config.showSurahHeader}
                        onChange={(e) =>
                          updateConfig({ showSurahHeader: e.target.checked })
                        }
                        style={{ accentColor: colors.accentEmerald }}
                      />
                      <span>
                        {isAr
                          ? "إظهار مخطوطة اسم السورة المذهّبة"
                          : "Show Golden Surah Calligraphic Title"}
                      </span>
                    </label>

                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12.2,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={config.showAudioVisualizer}
                        onChange={(e) =>
                          updateConfig({
                            showAudioVisualizer: e.target.checked,
                          })
                        }
                        style={{ accentColor: colors.accentEmerald }}
                      />
                      <span>
                        {isAr
                          ? "إظهار الموجة الصوتية التفاعلية"
                          : "Show Symmetrical Audio Soundwave"}
                      </span>
                    </label>

                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12.2,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={config.showProgressBar}
                        onChange={(e) =>
                          updateConfig({ showProgressBar: e.target.checked })
                        }
                        style={{ accentColor: colors.accentEmerald }}
                      />
                      <span>
                        {isAr
                          ? "إظهار شريط تقدم المشاهدة السفلي"
                          : "Show Bottom Watch-Progress Bar"}
                      </span>
                    </label>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      <span>{isAr ? "البسملة:" : "Bismillah:"}</span>
                      {(
                        [
                          { id: "auto", ar: "تلقائي", en: "Auto" },
                          { id: "always", ar: "دائماً", en: "Always" },
                          { id: "hide", ar: "إخفاء", en: "Hide" },
                        ] as Array<{
                          id: ShortsBismillahMode;
                          ar: string;
                          en: string;
                        }>
                      ).map((bm) => (
                        <button
                          key={bm.id}
                          type="button"
                          onClick={() =>
                            updateConfig({ showBismillahBanner: bm.id })
                          }
                          style={{
                            padding: "4px 9px",
                            borderRadius: 8,
                            backgroundColor:
                              config.showBismillahBanner === bm.id
                                ? `${colors.accentGold}26`
                                : colors.pillBackground,
                            border: `1px solid ${
                              config.showBismillahBanner === bm.id
                                ? colors.accentGold
                                : colors.pillBorder
                            }`,
                            color:
                              config.showBismillahBanner === bm.id
                                ? colors.accentGold
                                : colors.textSubtle,
                            fontSize: 11.2,
                            fontWeight: 850,
                          }}
                        >
                          {isAr ? bm.ar : bm.en}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* TAB 4: TAFSIR & WORD MEANINGS (MUFRADAT) */}
            {activeTab === "scholarly" && (
              <>
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "📖 بطاقة معاني المفردات والتفسير والترجمة"
                      : "📖 Word Meanings (Mufradat), Tafsir & Translation Card"}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(175px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {(
                      [
                        {
                          id: "mufradat",
                          ar: "◆ معاني المفردات (السراج)",
                          en: "◆ Word Meanings (AR)",
                        },
                        {
                          id: "tafsir-mukhtasar",
                          ar: "◆ التفسير المختصر",
                          en: "◆ Al-Mukhtasar Tafsir",
                        },
                        {
                          id: "tafsir-muyassar",
                          ar: "◆ التفسير الميسر",
                          en: "◆ Al-Muyassar Tafsir",
                        },
                        {
                          id: "tafsir-saadi",
                          ar: "◆ تفسير السعدي",
                          en: "◆ Tafsir As-Sa'di",
                        },
                        {
                          id: "en-translation",
                          ar: "◆ الترجمة الإنجليزية",
                          en: "◆ English Translation",
                        },
                        {
                          id: "mufradat-and-en",
                          ar: "◆ المعاني + الإنجليزية",
                          en: "◆ Meanings + English",
                        },
                        {
                          id: "none",
                          ar: "✕ بدون بطاقة (الآيات فقط)",
                          en: "✕ None (Ayahs Only)",
                        },
                      ] as Array<{
                        id: ShortsCompanionMode;
                        ar: string;
                        en: string;
                      }>
                    ).map((cm) => {
                      const active = config.companionMode === cm.id;
                      return (
                        <button
                          key={cm.id}
                          type="button"
                          data-testid={`shorts-companion-${cm.id}`}
                          onClick={() => updateConfig({ companionMode: cm.id })}
                          className="qt-tap-btn"
                          style={{
                            padding: "10px 12px",
                            borderRadius: 12,
                            backgroundColor: active
                              ? `${colors.accentGold}22`
                              : colors.pillBackground,
                            border: `1.4px solid ${
                              active ? colors.accentGold : colors.pillBorder
                            }`,
                            color: active
                              ? colors.accentGold
                              : colors.textPrimary,
                            fontSize: 12,
                            fontWeight: active ? 900 : 750,
                            textAlign: "start",
                          }}
                        >
                          {isAr ? cm.ar : cm.en}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inline Editorial Customizer for Extracted Meanings / Tafsir */}
                {config.companionMode !== "none" && (
                  <div
                    style={{
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      borderRadius: 18,
                      padding: 15,
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 900 }}>
                        {isAr
                          ? "✍️ تحرير وانتقاء السطور المعروضة على البطاقة"
                          : "✍️ Curate & Edit Displayed Card Entries"}
                      </span>
                      {(Object.keys(config.customCompanionOverrides).length > 0 ||
                        config.disabledCompanionIds.length > 0) && (
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig({
                              customCompanionOverrides: {},
                              disabledCompanionIds: [],
                            })
                          }
                          style={{
                            padding: "4px 10px",
                            borderRadius: 8,
                            backgroundColor: colors.pillBackground,
                            border: `1px solid ${colors.pillBorder}`,
                            color: colors.textSubtle,
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          {isAr ? "استعادة الأصلي" : "Reset Edits"}
                        </button>
                      )}
                    </div>

                    {scholarlyItems.length === 0 ? (
                      <div style={{ fontSize: 12, color: colors.textSubtle }}>
                        {isAr
                          ? "جاري تحميل بيانات المعاني والتفسير..."
                          : "Loading scholarly items..."}
                      </div>
                    ) : (
                      scholarlyItems.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            padding: "10px 12px",
                            borderRadius: 12,
                            backgroundColor: colors.pillBackground,
                            border: `1px solid ${colors.pillBorder}`,
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            opacity: item.enabled ? 1 : 0.52,
                          }}
                        >
                          <label
                            className="tnum"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              fontSize: 11.8,
                              fontWeight: 850,
                              color: colors.accentGold,
                              cursor: "pointer",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={(e) => {
                                const nextDisabled = e.target.checked
                                  ? config.disabledCompanionIds.filter(
                                      (id) => id !== item.id
                                    )
                                  : [...config.disabledCompanionIds, item.id];
                                updateConfig({
                                  disabledCompanionIds: nextDisabled,
                                });
                              }}
                              style={{ accentColor: colors.accentGold }}
                            />
                            <span>
                              {toWesternNumerals(
                                isAr ? `الآية ${item.ayah}` : `Ayah ${item.ayah}`
                              )}
                              {item.rootArabic
                                ? ` • الجذر (${item.rootArabic})`
                                : ""}
                            </span>
                          </label>

                          <input
                            type="text"
                            value={item.textAr}
                            onChange={(e) =>
                              updateConfig({
                                customCompanionOverrides: {
                                  ...config.customCompanionOverrides,
                                  [item.id]: toWesternNumerals(e.target.value),
                                },
                              })
                            }
                            style={{
                              width: "100%",
                              padding: "7px 10px",
                              borderRadius: 9,
                              backgroundColor: colors.cardSurface,
                              border: `1px solid ${colors.cardBorder}`,
                              color: colors.textPrimary,
                              fontSize: 12.4,
                            }}
                          />
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}

            {/* TAB 5: SCROLL-STOPPING HOOKS, BRANDING & CLIENT-SIDE MP4 EXPORT */}
            {activeTab === "export" && (
              <>
                {/* Viral Curiosity Hook Banner */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "🪝 عنوان الجذب والتشويق (لزيادة النقر وإكمال المشاهدة)"
                      : "🪝 Scroll-Stopping Curiosity Hook"}
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {(
                      [
                        {
                          id: "off",
                          ar: "بدون شريط علوي",
                          en: "No Top Hook",
                        },
                        {
                          id: "intro-3s",
                          ar: "أول 3.5 ثانية فقط (خاطف)",
                          en: "First 3.5s Intro Hook",
                        },
                        {
                          id: "persistent",
                          ar: "ظاهر طوال الفيديو",
                          en: "Persistent Top Pill",
                        },
                      ] as Array<{
                        id: ShortsHookDisplayMode;
                        ar: string;
                        en: string;
                      }>
                    ).map((hm) => {
                      const on = config.hookMode === hm.id;
                      return (
                        <button
                          key={hm.id}
                          type="button"
                          onClick={() => updateConfig({ hookMode: hm.id })}
                          className="qt-tap-btn tnum"
                          style={{
                            flex: 1,
                            minWidth: 140,
                            padding: "8px 10px",
                            borderRadius: 10,
                            backgroundColor: on
                              ? `${colors.accentGold}24`
                              : colors.pillBackground,
                            border: `1.3px solid ${
                              on ? colors.accentGold : colors.pillBorder
                            }`,
                            color: on ? colors.accentGold : colors.textPrimary,
                            fontSize: 11.8,
                            fontWeight: 850,
                          }}
                        >
                          {toWesternNumerals(isAr ? hm.ar : hm.en)}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={config.hookText}
                    onChange={(e) =>
                      updateConfig({
                        hookText: toWesternNumerals(e.target.value),
                      })
                    }
                    placeholder={
                      isAr
                        ? "اكتب سؤالاً تشويقياً أو فائدة..."
                        : "Enter scroll-stopping hook text..."
                    }
                    style={{
                      height: 40,
                      borderRadius: 11,
                      padding: "0 12px",
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 12.6,
                    }}
                  />

                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <span
                      style={{
                        fontSize: 11.2,
                        fontWeight: 800,
                        color: colors.textSubtle,
                      }}
                    >
                      {isAr
                        ? "اقتراحات ذكية مولّدة من الآيات المختارة:"
                        : "Smart suggestions for this passage:"}
                    </span>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {hookSuggestions.map((sug, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            updateConfig({
                              hookText: sug,
                              hookMode:
                                config.hookMode === "off"
                                  ? "intro-3s"
                                  : config.hookMode,
                            })
                          }
                          className="qt-tap-btn tnum"
                          style={{
                            padding: "8px 11px",
                            borderRadius: 10,
                            backgroundColor: colors.pillBackground,
                            border: `1px solid ${colors.pillBorder}`,
                            color: colors.textPrimary,
                            fontSize: 11.8,
                            textAlign: "start",
                          }}
                        >
                          ✨ {sug}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer Signature & Export Settings */}
                <div
                  style={{
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    borderRadius: 18,
                    padding: 15,
                    display: "flex",
                    flexDirection: "column",
                    gap: 14,
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 900 }}>
                    {isAr
                      ? "🎬 إعدادات التوقيع وجودة تصدير الفيديو (Client-Side)"
                      : "🎬 Watermark & Client-Side Video Quality"}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 7,
                        fontSize: 12.2,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={config.showFooterWatermark}
                        onChange={(e) =>
                          updateConfig({
                            showFooterWatermark: e.target.checked,
                          })
                        }
                        style={{ accentColor: colors.accentEmerald }}
                      />
                      <span>{isAr ? "توقيع القناة:" : "Channel Signature:"}</span>
                    </label>

                    <input
                      type="text"
                      value={config.footerWatermarkText}
                      onChange={(e) =>
                        updateConfig({
                          footerWatermarkText: toWesternNumerals(
                            e.target.value
                          ),
                        })
                      }
                      style={{
                        flex: 1,
                        minWidth: 180,
                        height: 38,
                        borderRadius: 10,
                        padding: "0 11px",
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.textPrimary,
                        fontSize: 12.4,
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop ? "1fr 1fr" : "1fr",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "flex", gap: 6 }}>
                      {(["1080p", "720p"] as const).map((res) => {
                        const on = config.resolution === res;
                        return (
                          <button
                            key={res}
                            type="button"
                            onClick={() => updateConfig({ resolution: res })}
                            className="qt-tap-btn tnum"
                            style={{
                              flex: 1,
                              padding: "9px 10px",
                              borderRadius: 10,
                              backgroundColor: on
                                ? `${colors.accentEmerald}22`
                                : colors.pillBackground,
                              border: `1.3px solid ${
                                on ? colors.accentEmerald : colors.pillBorder
                              }`,
                              color: on
                                ? colors.accentEmerald
                                : colors.textPrimary,
                              fontSize: 11.8,
                              fontWeight: 850,
                            }}
                          >
                            {res === "1080p"
                              ? "1080×1920 Full HD"
                              : "720×1280 Fast HD"}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ display: "flex", gap: 6 }}>
                      {([30, 60] as const).map((fps) => {
                        const on = config.fps === fps;
                        return (
                          <button
                            key={fps}
                            type="button"
                            onClick={() => updateConfig({ fps })}
                            className="qt-tap-btn tnum"
                            style={{
                              flex: 1,
                              padding: "9px 10px",
                              borderRadius: 10,
                              backgroundColor: on
                                ? `${colors.accentGold}22`
                                : colors.pillBackground,
                              border: `1.3px solid ${
                                on ? colors.accentGold : colors.pillBorder
                              }`,
                              color: on
                                ? colors.accentGold
                                : colors.textPrimary,
                              fontSize: 11.8,
                              fontWeight: 850,
                            }}
                          >
                            {toWesternNumerals(`${fps} FPS`)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="shorts-main-export-btn"
                    disabled={
                      isAudioLoading ||
                      !preparedAudio ||
                      exportProgress !== null
                    }
                    onClick={() => void handleStartVideoExport()}
                    className="qt-tap-btn"
                    style={{
                      width: "100%",
                      minHeight: 48,
                      borderRadius: 14,
                      background:
                        isAudioLoading ||
                        !preparedAudio ||
                        exportProgress !== null
                          ? colors.pillBackground
                          : `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                      color:
                        isAudioLoading ||
                        !preparedAudio ||
                        exportProgress !== null
                          ? colors.textSubtle
                          : "#FFFFFF",
                      fontSize: 14.2,
                      fontWeight: 950,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 8,
                    }}
                  >
                    <span>🎬</span>
                    <span>
                      {exportProgress
                        ? toWesternNumerals(
                            isAr
                              ? `جاري التصدير (${Math.round(exportProgress.fraction * 100)}%)...`
                              : `Exporting (${Math.round(exportProgress.fraction * 100)}%)...`
                          )
                        : isAr
                          ? "توليد وتحميل فيديو الشورتس MP4 (على جهازك بدون خادم)"
                          : "Generate & Download MP4 Video (100% Client-Side)"}
                    </span>
                  </button>
                </div>
              </>
            )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
