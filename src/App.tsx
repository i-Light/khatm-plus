import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "./data/quranRepository";
import type { BookmarkEntry, LastReadPosition } from "./data/quranRepository";
import {
  ArabicStrings,
  EnglishStrings,
  resolveIsArabic,
  type AppLanguageCode,
} from "./data/strings";
import { getThemeColors, type AppThemeId } from "./data/themes";
import { tilawaEngine } from "./engine/tilawaWebEngine";
import type { ActiveWirdReaderSlot } from "./components/ContinuousReaderScreen";
import { UnifiedHomeScreen } from "./components/UnifiedHomeScreen";
import {
  SacredCelebrationOverlay,
  type CelebrationBurstPayload,
} from "./components/SacredIllustrationsAndVfx";

const ContinuousReaderScreen = React.lazy(() =>
  import("./components/ContinuousReaderScreen").then((m) => ({
    default: m.ContinuousReaderScreen,
  }))
);
const ReadingHistoryPage = React.lazy(() =>
  import("./components/ReadingHistoryPage").then((m) => ({
    default: m.ReadingHistoryPage,
  }))
);
const UnifiedSettingsModal = React.lazy(() =>
  import("./components/UnifiedSettingsModal").then((m) => ({
    default: m.UnifiedSettingsModal,
  }))
);
import type { AppState, PrayerId, QueuedAlarmItem } from "./types";
import {
  loadPersistedState,
  loadSyncFallbackState,
  savePersistedState,
} from "./lib/storage";
import {
  buildSevenDayPreview,
  computeStreakAndTodayStats,
  getCairoDateParts,
  getNextSlotCountdown,
  wrapMushafPage,
} from "./lib/prayers";
import {
  getNotificationPermissionStatus,
  reschedule48HourNotifications,
} from "./lib/notifications";

const THEME_CYCLE: AppThemeId[] = ["dark", "oled", "sepia", "light"];

export const App: React.FC = () => {
  const [isReady, setIsReady] = useState(quranRepo.isLoaded);
  const [state, setState] = useState<AppState>(() => loadSyncFallbackState());
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const [scheduleClock, setScheduleClock] = useState<{
    dateKey: string;
    anchor: Date;
    slotTick: number;
  }>(() => {
    const d = new Date();
    return {
      dateKey: getCairoDateParts(d).dateKey,
      anchor: d,
      slotTick: 0,
    };
  });

  // Reader navigation (0 = Home, 1..114 = King Fahd ContinuousReaderScreen)
  const [activeSurahId, setActiveSurahId] = useState(0);
  const [activeInitialVerse, setActiveInitialVerse] = useState(1);
  const [activeWirdSlotId, setActiveWirdSlotId] = useState<
    PrayerId | "extra" | null
  >(null);
  const [pendingExtraBySlot, setPendingExtraBySlot] = useState<
    Record<string, number[]>
  >({});

  // Quran-Tajweed-Web preferences synced cleanly with quranRepo
  const [currentTheme, setCurrentTheme] = useState<AppThemeId>(() => {
    const saved = localStorage.getItem("quran_tajweed_web_app_theme");
    if (
      saved === "oled" ||
      saved === "dark" ||
      saved === "sepia" ||
      saved === "light"
    ) {
      return saved;
    }
    return "dark";
  });
  const [currentLanguage, setCurrentLanguage] = useState<AppLanguageCode>(() =>
    quranRepo.getAppLanguage()
  );
  const [isTajweedEnabled, setIsTajweedEnabled] = useState<boolean>(() =>
    quranRepo.isTajweedEnabled()
  );
  const [fontSizeSp, setFontSizeSp] = useState<number>(() =>
    quranRepo.getFontSizeSp()
  );
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );
  const maxFontSize = isMobileViewport ? 70 : 120;
  const effectiveFontSize = Math.min(fontSizeSp, maxFontSize);

  const [autoScrollSpeed, setAutoScrollSpeed] = useState<number>(() =>
    quranRepo.getAutoScrollSpeed()
  );
  const [voiceFollowEnabled, setVoiceFollowEnabled] = useState<boolean>(() =>
    quranRepo.isVoiceFollowEnabled()
  );
  const [voiceMistakesEnabled, setVoiceMistakesEnabled] = useState<boolean>(
    () => quranRepo.isVoiceMistakesEnabled()
  );
  const [voiceHighlightOpacity, setVoiceHighlightOpacity] = useState<number>(
    () => quranRepo.getVoiceHighlightOpacity()
  );
  const [voiceVibrateEnabled, setVoiceVibrateEnabled] = useState<boolean>(() =>
    quranRepo.isVoiceVibrateEnabled()
  );
  const [voiceVibrateStrength, setVoiceVibrateStrength] = useState<number>(() =>
    quranRepo.getVoiceVibrateStrength()
  );

  const [lastRead, setLastRead] = useState<LastReadPosition | null>(() =>
    quranRepo.getLastReadPosition()
  );
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() =>
    quranRepo.getBookmarks()
  );
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const [queuedAlarms, setQueuedAlarms] = useState<QueuedAlarmItem[]>([]);
  const [notifPermission, setNotifPermission] = useState<
    "granted" | "denied" | "prompt" | "unsupported"
  >("prompt");

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [celebration, setCelebration] =
    useState<CelebrationBurstPayload | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastCairoDateRef = useRef<string>(
    getCairoDateParts(new Date()).dateKey
  );

  const isArabic = resolveIsArabic(currentLanguage);
  const strings = isArabic ? ArabicStrings : EnglishStrings;
  const colors = useMemo(() => getThemeColors(currentTheme), [currentTheme]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null)
      window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const triggerSacredCelebration = useCallback(
    (
      variant: "wird_complete" | "extra_page",
      title: string,
      subtitle: string
    ) => {
      setCelebration({
        id: Date.now(),
        variant,
        title,
        subtitle,
      });
      try {
        if (
          typeof navigator !== "undefined" &&
          (!("userActivation" in navigator) ||
            navigator.userActivation.hasBeenActive)
        ) {
          navigator.vibrate?.(
            variant === "wird_complete" ? [18, 42, 28] : [16]
          );
        }
      } catch {
        // ignore
      }
      if (celebrationTimerRef.current !== null) {
        window.clearTimeout(celebrationTimerRef.current);
      }
      celebrationTimerRef.current = window.setTimeout(() => {
        setCelebration(null);
      }, 2400);
    },
    []
  );

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth <= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Load persisted Prayer Wird state + King Fahd Mushaf TSV/COLR binary + Tilawa model cache status
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [persisted] = await Promise.all([
        loadPersistedState(),
        quranRepo.ensureLoaded(),
      ]);
      const modelReady = await tilawaEngine.refreshModelStatus();
      const perm = await getNotificationPermissionStatus();

      if (!cancelled) {
        setState(persisted);
        setNotifPermission(perm);
        if (
          modelReady &&
          localStorage.getItem("quran_tajweed_web_voice_follow") === null
        ) {
          setVoiceFollowEnabled(true);
          quranRepo.saveVoiceFollowEnabled(true);
        } else if (!modelReady && quranRepo.isVoiceFollowEnabled()) {
          setVoiceFollowEnabled(false);
        }
        setLastRead(quranRepo.getLastReadPosition());
        setBookmarks(quranRepo.getBookmarks());
        setIsReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist Prayer & Wird state on every mutation
  useEffect(() => {
    void savePersistedState(state);
  }, [state]);

  // Sync CSS custom properties & document direction/lang
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--bg", colors.background);
    root.style.setProperty("--card", colors.cardSurface);
    root.style.setProperty("--border", colors.cardBorder);
    root.style.setProperty("--text", colors.textPrimary);
    root.style.setProperty("--subtle", colors.textSubtle);
    root.style.setProperty("--emerald", colors.accentEmerald);
    root.style.setProperty("--gold", colors.accentGold);
    root.style.setProperty("--pill", colors.pillBackground);
    root.style.setProperty("--pill-border", colors.pillBorder);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", colors.background);

    root.lang = isArabic ? "ar" : "en";
    root.dir = isArabic ? "rtl" : "ltr";
  }, [colors, isArabic]);

  // Interactive Time-of-Day Simulator state (null = Live wall-clock time)
  const [simNowMs, setSimNowMs] = useState<number | null>(null);
  const [simPlaying, setSimPlaying] = useState<boolean>(false);
  const [simSpeed, setSimSpeed] = useState<number>(300);
  const [showTimeSim, setShowTimeSim] = useState<boolean>(false);
  const [liveSimPreviewTick, setLiveSimPreviewTick] = useState<number>(0);

  // Keep live clock readout ticking at 1Hz only while Time Simulator is open in LIVE mode
  useEffect(() => {
    if (!showTimeSim || simNowMs !== null) return;
    const id = window.setInterval(
      () => setLiveSimPreviewTick((t) => t + 1),
      1000
    );
    return () => window.clearInterval(id);
  }, [showTimeSim, simNowMs]);

  // Smooth fast-forward playback loop (~25fps state commits for silky SVG & countdown updates)
  useEffect(() => {
    if (!simPlaying) return;
    let rafId = 0;
    let lastFrame = performance.now();
    let accumSimDeltaMs = 0;
    let lastCommit = performance.now();

    const step = (nowPerf: number) => {
      const dtReal = Math.min(100, Math.max(0, nowPerf - lastFrame));
      lastFrame = nowPerf;
      accumSimDeltaMs += dtReal * simSpeed;

      if (nowPerf - lastCommit >= 36) {
        const deltaToApply = accumSimDeltaMs;
        accumSimDeltaMs = 0;
        lastCommit = nowPerf;
        setSimNowMs((prev) => (prev ?? Date.now()) + deltaToApply);
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [simPlaying, simSpeed]);

  const effectiveNow = useMemo(
    () => (simNowMs !== null ? new Date(simNowMs) : new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [simNowMs, scheduleClock.slotTick, scheduleClock.dateKey, liveSimPreviewTick]
  );
  const effectiveDateKey = getCairoDateParts(effectiveNow).dateKey;

  const sevenDays = useMemo(
    () =>
      buildSevenDayPreview(
        state,
        simNowMs !== null ? effectiveNow : scheduleClock.anchor
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, effectiveDateKey]
  );
  const todaySchedule = sevenDays[0];
  const tomorrowSchedule = sevenDays[1];
  const countdown = useMemo(
    () => getNextSlotCountdown(todaySchedule, tomorrowSchedule, effectiveNow),
    [todaySchedule, tomorrowSchedule, effectiveNow]
  );
  const stats = useMemo(
    () =>
      computeStreakAndTodayStats(
        state,
        simNowMs !== null ? effectiveNow : scheduleClock.anchor
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, effectiveDateKey]
  );

  // Midnight Africa/Cairo rollover + next-slot window expiry watcher (zero 1-second root re-renders!)
  useEffect(() => {
    if (simNowMs !== null) return;
    const windowEndMs = countdown.targetTime.getTime() + 15 * 60_000 + 250;
    const checkRollover = () => {
      const tick = new Date();
      const cairo = getCairoDateParts(tick);
      if (cairo.dateKey !== lastCairoDateRef.current) {
        lastCairoDateRef.current = cairo.dateKey;
        setScheduleClock((c) => ({
          dateKey: cairo.dateKey,
          anchor: tick,
          slotTick: c.slotTick + 1,
        }));
        void reschedule48HourNotifications(
          stateRef.current,
          (title) => showToast(title),
          tick
        ).then(setQueuedAlarms);
      } else if (tick.getTime() >= windowEndMs) {
        setScheduleClock((c) => ({ ...c, slotTick: c.slotTick + 1 }));
      }
    };

    const intervalId = window.setInterval(checkRollover, 30_000);
    const delayMs = Math.max(1000, Math.min(2_147_483_647, windowEndMs - Date.now()));
    const timeoutId = window.setTimeout(checkRollover, delayMs);
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [countdown.targetTime, showToast, simNowMs]);

  // Reschedule 48-hour alarm queue whenever spacing, extraSlot, location, or completions change
  useEffect(() => {
    void reschedule48HourNotifications(state, (title) =>
      showToast(title)
    ).then(setQueuedAlarms);
  }, [
    state.spacingMin,
    state.extraSlot,
    state.location,
    state.completedSlots,
    state.completedExtra,
    state.cursorPage,
    showToast,
  ]);

  // Keep Screen Awake while reading
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    const requestWakeLock = async () => {
      try {
        if (
          "wakeLock" in navigator &&
          document.visibilityState === "visible"
        ) {
          wakeLock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // ignore
      }
    };
    void requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === "visible") void requestWakeLock();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      wakeLock?.release().catch(() => {});
    };
  }, []);

  // Browser back button closes Settings / History or exits Reader back to Home
  useEffect(() => {
    if (!showSettingsDialog && !showHistory) return;
    window.history.pushState({ qtOverlay: true }, "");
    const onPop = () => {
      setShowSettingsDialog(false);
      setShowHistory(false);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
    };
  }, [showSettingsDialog, showHistory]);

  useEffect(() => {
    const onPopState = () => {
      setActiveSurahId((curr) => {
        if (curr !== 0) {
          void tilawaEngine.stopListening();
          return 0;
        }
        return curr;
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const triggerMistakeVibration = useCallback((strength: number) => {
    try {
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        const s = Math.max(0.15, Math.min(1.0, strength));
        navigator.vibrate(Math.round(45 + 135 * s));
      }
    } catch {
      // ignore
    }
  }, []);

  const handleOpenSurah = useCallback(
    (surahId: number, initialVerse: number, preserveWirdSlot = false) => {
      void tilawaEngine.stopListening();
      if (!preserveWirdSlot) {
        setActiveWirdSlotId(null);
      }
      setActiveInitialVerse(initialVerse);
      setActiveSurahId(surahId);
      quranRepo.saveLastReadPosition(surahId, initialVerse);
      setLastRead({ surahId, verseNumber: initialVerse });
      try {
        window.history.pushState({ surahId }, "", `#surah-${surahId}`);
      } catch {
        // ignore
      }
    },
    []
  );

  const handleOpenSurahFromVoice = useCallback(
    (surahId: number, initialVerse: number) => {
      if (!voiceFollowEnabled) {
        setVoiceFollowEnabled(true);
        quranRepo.saveVoiceFollowEnabled(true);
      }
      setActiveWirdSlotId(null);
      setActiveInitialVerse(initialVerse);
      setActiveSurahId(surahId);
      quranRepo.saveLastReadPosition(surahId, initialVerse);
      setLastRead({ surahId, verseNumber: initialVerse });
    },
    [voiceFollowEnabled]
  );

  const handleOpenPage = useCallback(
    (page: number, preserveWirdSlot = false) => {
      const pos = quranRepo.getFirstVerseForPage(page);
      handleOpenSurah(pos.surahId, pos.verseNumber, preserveWirdSlot);
    },
    [handleOpenSurah]
  );

  const handleOpenWirdSlot = useCallback(
    (pages: number[], slotId: PrayerId | "extra") => {
      setActiveWirdSlotId(slotId);
      const firstPage = wrapMushafPage(pages[0] ?? state.cursorPage);
      handleOpenPage(firstPage, true);
    },
    [handleOpenPage, state.cursorPage]
  );

  const handleToggleSlotDone = useCallback(
    (slotId: PrayerId, explicitPages?: number[]) => {
      const todayKey = getCairoDateParts(new Date()).dateKey;
      const schedSlot = todaySchedule.slots.find((s) => s.id === slotId);
      const pendingExtras = pendingExtraBySlot[slotId] ?? [];

      let completedCountForToast = 4;
      let wasAlreadyDone = false;

      setState((prev) => {
        const currentDone = prev.completedSlots[todayKey] ?? [];
        const alreadyDone = currentDone.includes(slotId);
        wasAlreadyDone = alreadyDone;
        const prevDayMap = { ...(prev.slotPagesRead?.[todayKey] ?? {}) };

        if (alreadyDone) {
          const prevPages = prevDayMap[slotId];
          const revertCount =
            Array.isArray(prevPages) && prevPages.length > 0
              ? prevPages.length
              : 4;
          delete prevDayMap[slotId];
          return {
            ...prev,
            cursorPage: wrapMushafPage(prev.cursorPage - revertCount),
            completedSlots: {
              ...prev.completedSlots,
              [todayKey]: currentDone.filter((id) => id !== slotId),
            },
            slotPagesRead: {
              ...(prev.slotPagesRead ?? {}),
              [todayKey]: prevDayMap,
            },
          };
        }

        const baseAssigned =
          schedSlot && schedSlot.assignedPages.length > 0
            ? schedSlot.assignedPages
            : [prev.cursorPage];
        const pagesToSave =
          explicitPages && explicitPages.length > 0
            ? explicitPages
            : [
                ...baseAssigned,
                ...pendingExtras.filter((p) => !baseAssigned.includes(p)),
              ];
        completedCountForToast = pagesToSave.length;
        prevDayMap[slotId] = pagesToSave;

        return {
          ...prev,
          cursorPage: wrapMushafPage(prev.cursorPage + pagesToSave.length),
          completedSlots: {
            ...prev.completedSlots,
            [todayKey]: [...currentDone, slotId],
          },
          slotPagesRead: {
            ...(prev.slotPagesRead ?? {}),
            [todayKey]: prevDayMap,
          },
        };
      });

      setPendingExtraBySlot((curr) => {
        if (!(slotId in curr)) return curr;
        const next = { ...curr };
        delete next[slotId];
        return next;
      });

      if (wasAlreadyDone) {
        showToast(isArabic ? "تم إلغاء إتمام الورد" : "Wird completion undone");
      } else {
        const prayerTitleAr =
          schedSlot?.nameAr ?? "الورد";
        const prayerTitleEn =
          schedSlot?.nameEn ?? "Prayer";
        triggerSacredCelebration(
          "wird_complete",
          isArabic ? "تقبّل الله طاعتك" : "May Allah Accept Your Recitation",
          isArabic
            ? `اكتمل ورد ${prayerTitleAr} (${strings.formatNumber(completedCountForToast)} صفحات)`
            : `${prayerTitleEn} Wird completed (${completedCountForToast} pages)`
        );
      }
    },
    [
      todaySchedule.slots,
      pendingExtraBySlot,
      isArabic,
      showToast,
      triggerSacredCelebration,
      strings,
    ]
  );

  const handleToggleExtraDone = useCallback(
    (explicitPages?: number[]) => {
      const todayKey = getCairoDateParts(new Date()).dateKey;
      const pendingExtras = pendingExtraBySlot.extra ?? [];
      setState((prev) => {
        const wasDone = Boolean(prev.completedExtra[todayKey]);
        const prevDayMap = { ...(prev.slotPagesRead?.[todayKey] ?? {}) };
        if (wasDone) {
          const prevPages = prevDayMap.extra;
          const revertCount =
            Array.isArray(prevPages) && prevPages.length > 0
              ? prevPages.length
              : 4;
          delete prevDayMap.extra;
          const nextCursor = !prev.extraSlot.locked
            ? wrapMushafPage(prev.cursorPage - revertCount)
            : prev.cursorPage;
          return {
            ...prev,
            cursorPage: nextCursor,
            completedExtra: {
              ...prev.completedExtra,
              [todayKey]: false,
            },
            slotPagesRead: {
              ...(prev.slotPagesRead ?? {}),
              [todayKey]: prevDayMap,
            },
          };
        }

        const defaultBase =
          todaySchedule.slots.find((s) => s.assignedPages.length > 0)
            ?.assignedPages ?? [prev.cursorPage];
        const pagesToSave =
          explicitPages && explicitPages.length > 0
            ? explicitPages
            : [
                ...defaultBase,
                ...pendingExtras.filter((p) => !defaultBase.includes(p)),
              ];
        prevDayMap.extra = pagesToSave;
        const nextCursor = !prev.extraSlot.locked
          ? wrapMushafPage(prev.cursorPage + pagesToSave.length)
          : prev.cursorPage;
        return {
          ...prev,
          cursorPage: nextCursor,
          completedExtra: {
            ...prev.completedExtra,
            [todayKey]: true,
          },
          slotPagesRead: {
            ...(prev.slotPagesRead ?? {}),
            [todayKey]: prevDayMap,
          },
        };
      });

      setPendingExtraBySlot((curr) => {
        if (!("extra" in curr)) return curr;
        const next = { ...curr };
        delete next.extra;
        return next;
      });
    },
    [pendingExtraBySlot, todaySchedule.slots]
  );

  const handleUnlockExtraPageInWird = useCallback(
    (slotId: PrayerId | "extra", nextPage: number) => {
      const todayKey = getCairoDateParts(new Date()).dateKey;
      const wrappedNext = wrapMushafPage(nextPage);

      if (slotId === "extra") {
        if (todaySchedule.extraSlot.done) {
          setState((prev) => {
            const prevDayMap = { ...(prev.slotPagesRead?.[todayKey] ?? {}) };
            const existing = prevDayMap.extra ?? [];
            if (existing.includes(wrappedNext)) return prev;
            prevDayMap.extra = [...existing, wrappedNext];
            return {
              ...prev,
              cursorPage: !prev.extraSlot.locked
                ? wrapMushafPage(prev.cursorPage + 1)
                : prev.cursorPage,
              slotPagesRead: {
                ...(prev.slotPagesRead ?? {}),
                [todayKey]: prevDayMap,
              },
            };
          });
        } else {
          setPendingExtraBySlot((curr) => {
            const list = curr.extra ?? [];
            if (list.includes(wrappedNext)) return curr;
            return { ...curr, extra: [...list, wrappedNext] };
          });
        }
        triggerSacredCelebration(
          "extra_page",
          isArabic ? "فتح الله عليك" : "Blessed Extra Recitation",
          isArabic
            ? `فُتحت صفحة ${strings.formatNumber(wrappedNext)} الإضافية • تخفّف ورد اليوم`
            : `Unlocked extra Page ${wrappedNext} • Reduces today's remaining quota`
        );
        return;
      }

      const schedSlot = todaySchedule.slots.find((s) => s.id === slotId);
      if (schedSlot?.done) {
        setState((prev) => {
          const prevDayMap = { ...(prev.slotPagesRead?.[todayKey] ?? {}) };
          const existing =
            prevDayMap[slotId] ?? schedSlot.assignedPages ?? [];
          if (existing.includes(wrappedNext)) return prev;
          prevDayMap[slotId] = [...existing, wrappedNext];
          return {
            ...prev,
            cursorPage: wrapMushafPage(prev.cursorPage + 1),
            slotPagesRead: {
              ...(prev.slotPagesRead ?? {}),
              [todayKey]: prevDayMap,
            },
          };
        });
        triggerSacredCelebration(
          "extra_page",
          isArabic ? "فتح الله عليك" : "Blessed Extra Recitation",
          isArabic
            ? `أُضيفت ص ${strings.formatNumber(wrappedNext)} • خُفّفت الصلاة القادمة بصفحة`
            : `Added extra Page ${wrappedNext} • Next Salah reduced by 1 page`
        );
      } else {
        setPendingExtraBySlot((curr) => {
          const list = curr[slotId] ?? [];
          if (list.includes(wrappedNext)) return curr;
          return { ...curr, [slotId]: [...list, wrappedNext] };
        });
        triggerSacredCelebration(
          "extra_page",
          isArabic ? "فتح الله عليك" : "Blessed Extra Recitation",
          isArabic
            ? `فُتحت ص ${strings.formatNumber(wrappedNext)} الإضافية • تُخفّف الصلاة القادمة`
            : `Unlocked extra Page ${wrappedNext} • Reduces next Salah quota`
        );
      }
    },
    [todaySchedule, isArabic, triggerSacredCelebration, strings]
  );

  const handleThemeSelect = useCallback((theme: AppThemeId) => {
    setCurrentTheme(theme);
    quranRepo.saveAppTheme(theme);
    setState((prev) => ({
      ...prev,
      reader: { ...prev.reader, theme },
    }));
  }, []);

  const handleCycleTheme = useCallback(() => {
    const idx = THEME_CYCLE.indexOf(currentTheme);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    handleThemeSelect(next);
  }, [currentTheme, handleThemeSelect]);

  const handleLogFreeWirdPages = useCallback(() => {
    const nextPendingSlot = todaySchedule.slots.find(
      (s) => !s.done && !s.coveredByExtra && s.assignedPages.length > 0
    );
    if (nextPendingSlot) {
      handleToggleSlotDone(nextPendingSlot.id);
      return;
    }
    const todayKey = getCairoDateParts(new Date()).dateKey;
    setState((prev) => ({
      ...prev,
      cursorPage: wrapMushafPage(prev.cursorPage + 4),
      bonusPagesByDay: {
        ...(prev.bonusPagesByDay ?? {}),
        [todayKey]: (prev.bonusPagesByDay?.[todayKey] ?? 0) + 4,
      },
    }));
    showToast(
      isArabic
        ? "تم تسجيل +4 صفحات إضافية في ورد اليوم والختمة"
        : "Logged +4 extra pages toward today's quota & Khatma"
    );
  }, [todaySchedule, handleToggleSlotDone, isArabic, showToast]);

  const stableWirdPagesRef = useRef<number[]>([]);

  const activeWirdReaderSlot: ActiveWirdReaderSlot | null = useMemo(() => {
    if (!activeWirdSlotId) return null;
    const stabilizePages = (candidate: number[]): number[] => {
      const prev = stableWirdPagesRef.current;
      if (
        prev.length === candidate.length &&
        prev.every((p, idx) => p === candidate[idx])
      ) {
        return prev;
      }
      stableWirdPagesRef.current = candidate;
      return candidate;
    };
    if (activeWirdSlotId === "extra") {
      const basePages =
        todaySchedule.slots.find((s) => s.assignedPages.length > 0)
          ?.assignedPages ?? [state.cursorPage];
      const savedExtraPages =
        todaySchedule.extraSlot.done &&
        state.slotPagesRead?.[todaySchedule.dateKey]?.extra?.length
          ? state.slotPagesRead[todaySchedule.dateKey]!.extra!
          : basePages;
      const pendingExtras = todaySchedule.extraSlot.done
        ? []
        : (pendingExtraBySlot.extra ?? []).filter(
            (p) => !savedExtraPages.includes(p)
          );
      const effectivePages = stabilizePages([...savedExtraPages, ...pendingExtras]);
      const extraCount = Math.max(0, effectivePages.length - basePages.length);

      return {
        slotKey: "extra",
        label: isArabic ? "ورد السحر" : "Extra Wird",
        basePageCount: basePages.length,
        pages: effectivePages,
        extraCount,
        done: todaySchedule.extraSlot.done,
        onToggleDone: () => handleToggleExtraDone(effectivePages),
        onUnlockExtraPage: (nextPg) =>
          handleUnlockExtraPageInWird("extra", nextPg),
        onJumpPage: (pg) => handleOpenPage(pg, true),
        onDismiss: () => setActiveWirdSlotId(null),
      };
    }
    const found = todaySchedule.slots.find((s) => s.id === activeWirdSlotId);
    if (!found) return null;
    const basePages =
      found.assignedPages.length > 0 ? found.assignedPages : [state.cursorPage];
    const pendingExtras = found.done
      ? []
      : (pendingExtraBySlot[found.id] ?? []).filter(
          (p) => !basePages.includes(p)
        );
    const effectivePages = stabilizePages([...basePages, ...pendingExtras]);
    const standardBase = found.done
      ? (found.basePageCount ?? 4)
      : basePages.length;
    const extraCount = Math.max(0, effectivePages.length - standardBase);

    return {
      slotKey: found.id,
      label: isArabic ? `ورد ${found.nameAr}` : `${found.nameEn} Wird`,
      basePageCount: standardBase,
      pages: effectivePages,
      extraCount,
      done: found.done,
      onToggleDone: () => handleToggleSlotDone(found.id, effectivePages),
      onUnlockExtraPage: (nextPg) =>
        handleUnlockExtraPageInWird(found.id, nextPg),
      onJumpPage: (pg) => handleOpenPage(pg, true),
      onDismiss: () => setActiveWirdSlotId(null),
    };
  }, [
    activeWirdSlotId,
    isArabic,
    todaySchedule,
    state.cursorPage,
    state.slotPagesRead,
    pendingExtraBySlot,
    handleToggleExtraDone,
    handleToggleSlotDone,
    handleUnlockExtraPageInWird,
    handleOpenPage,
  ]);

  const handleExportXml = useCallback(() => {
    const xml = quranRepo.exportReadingHistoryXml();
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "quran-wird-backup.xml";
    a.click();
    URL.revokeObjectURL(url);
    showToast(strings.backupExportSuccessToast);
  }, [showToast, strings.backupExportSuccessToast]);

  if (!isReady) {
    return (
      <div
        style={{
          height: "100dvh",
          width: "100%",
          backgroundColor: colors.background,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
        }}
      >
        <div className="qt-spinner" />
        <div
          style={{
            color: colors.textSubtle,
            fontSize: 13.5,
            fontWeight: 650,
          }}
        >
          {isArabic
            ? "جارٍ تجهيز المصحف الشريف ومواقيت إمبابة..."
            : "Loading King Fahd Mushaf & Imbaba Prayer Schedule…"}
        </div>
      </div>
    );
  }

  return (
    <>
      {activeSurahId === 0 ? (
        <UnifiedHomeScreen
          state={state}
          strings={strings}
          colors={colors}
          todaySchedule={todaySchedule}
          sevenDays={sevenDays}
          countdown={countdown}
          pagesReadToday={stats.pagesReadToday}
          slotsDoneToday={stats.slotsDoneToday}
          streakDays={stats.streakDays}
          yesterdayMissedSlots={stats.yesterdayMissedSlots}
          projectedFinishDateLabel={stats.projectedFinishDateLabel}
          daysRemainingForKhatma={stats.daysRemainingForKhatma}
          lastRead={lastRead}
          bookmarks={bookmarks}
          effectiveNow={effectiveNow}
          simulatedNowMs={simNowMs}
          simPlaying={simPlaying}
          simSpeed={simSpeed}
          showTimeSim={showTimeSim}
          onToggleTimeSim={() => setShowTimeSim((v) => !v)}
          onSetSimulatedTime={(nextInstant) => setSimNowMs(nextInstant.getTime())}
          onToggleSimPlay={() => {
            setSimPlaying((playing) => {
              const next = !playing;
              if (next) {
                setSimNowMs((curr) => curr ?? Date.now());
              }
              return next;
            });
          }}
          onSetSimSpeed={(sp) => setSimSpeed(sp)}
          onResetSimLive={() => {
            setSimPlaying(false);
            setSimNowMs(null);
          }}
          onOpenWirdSlot={handleOpenWirdSlot}
          onToggleSlotDone={handleToggleSlotDone}
          onToggleExtraDone={handleToggleExtraDone}
          onAdvanceCatchUp={(n) =>
            setState((prev) => ({
              ...prev,
              cursorPage: wrapMushafPage(prev.cursorPage + n),
            }))
          }
          onOpenSurah={(sid, vid) => handleOpenSurah(sid, vid, false)}
          onOpenSurahFromVoice={handleOpenSurahFromVoice}
          onOpenPage={(pg) => handleOpenPage(pg, false)}
          onRemoveBookmark={(sid, vid) => {
            quranRepo.removeBookmark(sid, vid);
            setBookmarks(quranRepo.getBookmarks());
          }}
          onCycleTheme={handleCycleTheme}
          onOpenHistory={() => {
            setShowSettingsDialog(false);
            setShowHistory(true);
          }}
          onOpenSettings={() => {
            setShowHistory(false);
            setShowSettingsDialog(true);
          }}
          onShowToast={showToast}
        />
      ) : (
        <Suspense
          fallback={
            <div
              style={{
                height: "100dvh",
                width: "100%",
                backgroundColor: colors.background,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div className="qt-spinner" />
            </div>
          }
        >
          <ContinuousReaderScreen
            surahId={activeSurahId}
            initialVerse={activeInitialVerse}
            fontSizeSp={effectiveFontSize}
            maxFontSize={maxFontSize}
            onFontSizeChange={(sz) => {
              setFontSizeSp(sz);
              quranRepo.saveFontSizeSp(sz);
            }}
            autoScrollSpeed={autoScrollSpeed}
            onAutoScrollSpeedChange={(sp) => {
              setAutoScrollSpeed(sp);
              quranRepo.saveAutoScrollSpeed(sp);
            }}
            strings={strings}
            colors={colors}
            currentTheme={currentTheme}
            onThemeSelect={handleThemeSelect}
            isTajweedEnabled={isTajweedEnabled}
            onTajweedEnabledChange={(on) => {
              setIsTajweedEnabled(on);
              quranRepo.saveTajweedEnabled(on);
            }}
            bookmarks={bookmarks}
            onToggleBookmark={(sid, vid) => {
              const added = quranRepo.toggleBookmark(sid, vid);
              setBookmarks(quranRepo.getBookmarks());
              return added;
            }}
            onNavigateToSurah={(sid, vid) =>
              handleOpenSurah(sid, vid, Boolean(activeWirdSlotId))
            }
            onOpenPage={(pg) =>
              handleOpenPage(pg, Boolean(activeWirdSlotId))
            }
            onSaveReadingPosition={(sid, vid) => {
              quranRepo.saveLastReadPosition(sid, vid);
              setLastRead({ surahId: sid, verseNumber: vid });
            }}
            onBackToHome={() => {
              void tilawaEngine.stopListening();
              setActiveSurahId(0);
              setHistoryRefreshKey((k) => k + 1);
            }}
            onOpenSettings={() => setShowSettingsDialog(true)}
            voiceFollowEnabled={voiceFollowEnabled}
            onVoiceFollowChange={(on) => {
              setVoiceFollowEnabled(on);
              quranRepo.saveVoiceFollowEnabled(on);
            }}
            voiceMistakesEnabled={voiceMistakesEnabled}
            voiceHighlightOpacity={voiceHighlightOpacity}
            voiceVibrateEnabled={voiceVibrateEnabled}
            voiceVibrateStrength={voiceVibrateStrength}
            onVibrateAlert={triggerMistakeVibration}
            onShowToast={showToast}
            activeWirdSlot={activeWirdReaderSlot}
            pagesReadToday={stats.pagesReadToday}
            dailyPagesGoal={state.dailyPagesGoal || 20}
            onLogFreeWirdPages={handleLogFreeWirdPages}
          />
        </Suspense>
      )}

      {/* Full-Page Reading History Overlay */}
      {showHistory && (
        <Suspense
          fallback={
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 90,
                backgroundColor: colors.background,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div className="qt-spinner" />
            </div>
          }
        >
          <ReadingHistoryPage
            refreshKey={historyRefreshKey}
            strings={strings}
            colors={colors}
            onOpen={(sid, vid) => {
              setShowHistory(false);
              handleOpenSurah(sid, vid, false);
            }}
            onDismiss={() => setShowHistory(false)}
          />
        </Suspense>
      )}

      {/* Full-Page Icon-Rich Settings Overlay */}
      {showSettingsDialog && (
        <Suspense
          fallback={
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 90,
                backgroundColor: colors.background,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div className="qt-spinner" />
            </div>
          }
        >
          <UnifiedSettingsModal
            state={state}
            todaySchedule={todaySchedule}
            queuedAlarms={queuedAlarms}
            notifPermission={notifPermission}
            currentTheme={currentTheme}
            currentLanguage={currentLanguage}
            isTajweedEnabled={isTajweedEnabled}
            fontSizeSp={effectiveFontSize}
            maxFontSize={maxFontSize}
            autoScrollSpeed={autoScrollSpeed}
            voiceFollowEnabled={voiceFollowEnabled}
            voiceMistakesEnabled={voiceMistakesEnabled}
            voiceHighlightOpacity={voiceHighlightOpacity}
            voiceVibrateEnabled={voiceVibrateEnabled}
            voiceVibrateStrength={voiceVibrateStrength}
            strings={strings}
            colors={colors}
            onThemeSelect={handleThemeSelect}
            onLanguageSelect={(lang) => {
              setCurrentLanguage(lang);
              quranRepo.saveAppLanguage(lang);
            }}
            onTajweedEnabledChange={(on) => {
              setIsTajweedEnabled(on);
              quranRepo.saveTajweedEnabled(on);
            }}
            onFontSizeChange={(sz) => {
              setFontSizeSp(sz);
              quranRepo.saveFontSizeSp(sz);
            }}
            onAutoScrollSpeedChange={(sp) => {
              setAutoScrollSpeed(sp);
              quranRepo.saveAutoScrollSpeed(sp);
            }}
            onVoiceFollowChange={(on) => {
              setVoiceFollowEnabled(on);
              quranRepo.saveVoiceFollowEnabled(on);
            }}
            onVoiceMistakesChange={(on) => {
              setVoiceMistakesEnabled(on);
              quranRepo.saveVoiceMistakesEnabled(on);
            }}
            onVoiceHighlightOpacityChange={(op) => {
              setVoiceHighlightOpacity(op);
              quranRepo.saveVoiceHighlightOpacity(op);
            }}
            onVoiceVibrateChange={(on) => {
              setVoiceVibrateEnabled(on);
              quranRepo.saveVoiceVibrateEnabled(on);
            }}
            onVoiceVibrateStrengthChange={(st) => {
              setVoiceVibrateStrength(st);
              quranRepo.saveVoiceVibrateStrength(st);
            }}
            onPreviewVibration={triggerMistakeVibration}
            onUpdateSpacing={(prayer, minutes) =>
              setState((prev) => ({
                ...prev,
                spacingMin: { ...prev.spacingMin, [prayer]: minutes },
              }))
            }
            onApplySpacingToAll={(minutes) =>
              setState((prev) => ({
                ...prev,
                spacingMin: {
                  fajr: minutes,
                  dhuhr: minutes,
                  asr: minutes,
                  maghrib: minutes,
                  isha: minutes,
                },
              }))
            }
            onUpdateExtraSlot={(patch) =>
              setState((prev) => ({
                ...prev,
                extraSlot: { ...prev.extraSlot, ...patch },
              }))
            }
            onUpdateLocation={(location) =>
              setState((prev) => ({ ...prev, location }))
            }
            onRefreshNotifPermission={setNotifPermission}
            onExportBackupXml={handleExportXml}
            onImportBackupXml={() => fileInputRef.current?.click()}
            onDismiss={() => setShowSettingsDialog(false)}
          />
        </Suspense>
      )}

      {/* Hidden File Input for XML Backup Restore */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xml,text/xml,application/xml"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const res = quranRepo.importReadingHistoryXml(
                String(reader.result ?? "")
              );
              setLastRead(quranRepo.getLastReadPosition());
              setBookmarks(quranRepo.getBookmarks());
              setHistoryRefreshKey((k) => k + 1);
              showToast(strings.backupImportSuccessToast(res.bookmarkCount));
            } catch {
              showToast(strings.backupImportErrorToast);
            }
          };
          reader.readAsText(f);
          e.target.value = "";
        }}
      />

      <SacredCelebrationOverlay
        celebration={celebration}
        colors={colors}
        onDismiss={() => setCelebration(null)}
      />

      {toastMsg && <div className="qt-toast">{toastMsg}</div>}
    </>
  );
};
