import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "./data/quranRepository";
import type { BookmarkEntry, LastReadPosition } from "./data/quranRepository";
import {
  ArabicStrings,
  EnglishStrings,
  resolveIsArabic,
  type AppLanguageCode,
} from "./data/strings";
import { offlineManager, useOfflineState } from "./data/offlineManager";
import { getThemeColors, type AppThemeId } from "./data/themes";
import {
  isLoopbackHost,
  tilawaEngine,
  type TilawaAudioInputMode,
} from "./engine/tilawaWebEngine";
import { useWordAudioState, wordAudioService } from "./engine/wordAudioService";
import type { ActiveWirdReaderSlot } from "./components/ContinuousReaderScreen";
import { UnifiedHomeScreen } from "./components/UnifiedHomeScreen";

const FirstTimeOnboardingModal = React.lazy(() =>
  import("./components/FirstTimeOnboardingModal").then((m) => ({
    default: m.FirstTimeOnboardingModal,
  }))
);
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
const ShortsStudioPage = React.lazy(() =>
  import("./components/ShortsStudioPage").then((m) => ({
    default: m.ShortsStudioPage,
  }))
);
import type {
  AppState,
  KhatmTrackData,
  KhatmTrackId,
  PrayerId,
  QueuedAlarmItem,
} from "./types";
import type { ReaderStudyMode } from "./data/studyRepository";
import {
  DEFAULT_TADABBUR_KHATM,
  loadPersistedState,
  loadSyncFallbackState,
  markOnboardingCompletedStorage,
  sanitizePrayerPages,
  savePersistedState,
  savePersistedStateSync,
  shouldAutoOpenOnboarding,
} from "./lib/storage";
import {
  resolveNearestWorldCity,
  reverseGeocodeLocationOnline,
} from "./lib/worldLocations";
import {
  applySlotPagesMutation,
  applyStopKhatmAtPosition,
  buildSevenDayPreview,
  computeStreakAndTodayStats,
  getCairoDateParts,
  getNextSlotCountdown,
  projectStateForTrack,
  resolvePrayerVolumes,
  sumPrayerVolumes,
  wrapMushafPage,
} from "./lib/prayers";
import {
  getNotificationPermissionStatus,
  requestNotificationPermissions,
  reschedule48HourNotifications,
} from "./lib/notifications";

const THEME_CYCLE: AppThemeId[] = ["dark", "oled", "sepia", "light"];

function mutateKhatmTrack(
  prev: AppState,
  track: KhatmTrackId,
  updater: (t: KhatmTrackData) => Partial<KhatmTrackData>
): AppState {
  if (track === "tilawa") {
    const current: KhatmTrackData = {
      cursorPage: prev.cursorPage,
      cursorAyah: prev.cursorAyah ?? null,
      completedKhatmas: prev.completedKhatmas ?? 0,
      prayerPages: resolvePrayerVolumes(prev),
      extraPages: Math.max(1, prev.tilawaExtraPages ?? 4),
      completedSlots: prev.completedSlots,
      completedExtra: prev.completedExtra,
      slotPagesRead: prev.slotPagesRead ?? {},
      bonusPagesByDay: prev.bonusPagesByDay ?? {},
      todayGoalOverrides: prev.todayGoalOverrides ?? {},
    };
    const patch = updater(current);
    const nextCursorPage = patch.cursorPage ?? current.cursorPage;
    const nextCursorAyah =
      "cursorAyah" in patch
        ? (patch.cursorAyah ?? null)
        : current.cursorAyah && current.cursorAyah.page === nextCursorPage
          ? current.cursorAyah
          : null;
    const nextPrayerPages = patch.prayerPages
      ? sanitizePrayerPages(patch.prayerPages, current.prayerPages)
      : current.prayerPages;
    return {
      ...prev,
      cursorPage: nextCursorPage,
      cursorAyah: nextCursorAyah,
      completedKhatmas: patch.completedKhatmas ?? current.completedKhatmas,
      tilawaPrayerPages: nextPrayerPages,
      dailyPagesGoal: Math.max(1, sumPrayerVolumes(nextPrayerPages)),
      tilawaExtraPages: Math.max(1, patch.extraPages ?? current.extraPages),
      completedSlots: patch.completedSlots ?? current.completedSlots,
      completedExtra: patch.completedExtra ?? current.completedExtra,
      slotPagesRead: patch.slotPagesRead ?? current.slotPagesRead,
      bonusPagesByDay: patch.bonusPagesByDay ?? current.bonusPagesByDay,
      todayGoalOverrides: patch.todayGoalOverrides ?? current.todayGoalOverrides,
    };
  }

  const base = prev.tadabburKhatm ?? DEFAULT_TADABBUR_KHATM;
  const current: KhatmTrackData = {
    cursorPage: base.cursorPage,
    cursorAyah: base.cursorAyah ?? null,
    completedKhatmas: base.completedKhatmas ?? 0,
    prayerPages: sanitizePrayerPages(
      base.prayerPages,
      DEFAULT_TADABBUR_KHATM.prayerPages
    ),
    extraPages: Math.max(1, base.extraPages || 1),
    completedSlots: base.completedSlots ?? {},
    completedExtra: base.completedExtra ?? {},
    slotPagesRead: base.slotPagesRead ?? {},
    bonusPagesByDay: base.bonusPagesByDay ?? {},
    todayGoalOverrides: base.todayGoalOverrides ?? {},
  };
  const patch = updater(current);
  const nextCursorPage = patch.cursorPage ?? current.cursorPage;
  const nextCursorAyah =
    "cursorAyah" in patch
      ? (patch.cursorAyah ?? null)
      : current.cursorAyah && current.cursorAyah.page === nextCursorPage
        ? current.cursorAyah
        : null;
  const nextPrayerPages = patch.prayerPages
    ? sanitizePrayerPages(patch.prayerPages, current.prayerPages)
    : current.prayerPages;
  return {
    ...prev,
    tadabburKhatm: {
      ...current,
      ...patch,
      cursorPage: nextCursorPage,
      cursorAyah: nextCursorAyah,
      prayerPages: nextPrayerPages,
      extraPages: Math.max(1, patch.extraPages ?? current.extraPages),
    },
  };
}

export const App: React.FC = () => {
  const [isReady, setIsReady] = useState(quranRepo.isLoaded);
  const [state, setState] = useState<AppState>(() => loadSyncFallbackState());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() =>
    shouldAutoOpenOnboarding(state)
  );
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const [scheduleClock, setScheduleClock] = useState<{
    dateKey: string;
    anchor: Date;
    slotTick: number;
  }>(() => {
    const d = new Date();
    return {
      dateKey: getCairoDateParts(d, state.location.tz).dateKey,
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
  const [activeWirdTrack, setActiveWirdTrack] = useState<KhatmTrackId>("tilawa");
  const [activeWirdSeedPages, setActiveWirdSeedPages] = useState<number[] | null>(
    null
  );
  const [requestedReaderMode, setRequestedReaderMode] =
    useState<ReaderStudyMode | null>(null);
  const [requestedReaderModeNonce, setRequestedReaderModeNonce] = useState(0);
  const [pendingExtraBySlot, setPendingExtraBySlot] = useState<
    Record<string, number[]>
  >({});
  const [accidentalOpenSnapshot, setAccidentalOpenSnapshot] = useState<{
    id: number;
    label: string;
    onUndo: () => void;
  } | null>(null);
  const accidentalUndoTimerRef = useRef<number | null>(null);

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
  const [showShortsStudio, setShowShortsStudio] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const [queuedAlarms, setQueuedAlarms] = useState<QueuedAlarmItem[]>([]);
  const [notifPermission, setNotifPermission] = useState<
    "granted" | "denied" | "prompt" | "unsupported"
  >("prompt");
  const notifPermissionRef = useRef(notifPermission);
  notifPermissionRef.current = notifPermission;
  const [showFirstReminderPrompt, setShowFirstReminderPrompt] = useState(false);
  const reminderPromptTimerRef = useRef<number | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [celebration, setCelebration] =
    useState<CelebrationBurstPayload | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastCairoDateRef = useRef<string>(
    getCairoDateParts(new Date(), state.location.tz).dateKey
  );

  const offlineSnap = useOfflineState();
  const wordAudioSnap = useWordAudioState();
  const isArabic = resolveIsArabic(currentLanguage);
  const strings = isArabic ? ArabicStrings : EnglishStrings;
  const colors = useMemo(() => getThemeColors(currentTheme), [currentTheme]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null)
      window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }, []);

  const maybePromptForRemindersAfterFirstAction = useCallback(() => {
    if (stateRef.current.reminderPromptDismissed) return;
    if (notifPermissionRef.current !== "prompt") return;
    if (reminderPromptTimerRef.current !== null) {
      window.clearTimeout(reminderPromptTimerRef.current);
    }
    reminderPromptTimerRef.current = window.setTimeout(() => {
      reminderPromptTimerRef.current = null;
      if (
        !stateRef.current.reminderPromptDismissed &&
        notifPermissionRef.current === "prompt"
      ) {
        setShowFirstReminderPrompt(true);
      }
    }, 900);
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

      if (!cancelled) {
        setState(persisted);
        if (!shouldAutoOpenOnboarding(persisted)) {
          setShowOnboarding(false);
        }
        setActiveWirdTrack(persisted.activeKhatmTrack ?? "tilawa");
        setLastRead(quranRepo.getLastReadPosition());
        setBookmarks(quranRepo.getBookmarks());
        setIsReady(true);

        // Defer model cache check & notification permission query out of critical first paint
        void (async () => {
          const [modelReady, perm] = await Promise.all([
            tilawaEngine.refreshModelStatus(),
            getNotificationPermissionStatus(),
          ]);
          if (cancelled) return;
          setNotifPermission(perm);
          if (modelReady) {
            const explicitPref = localStorage.getItem(
              "quran_tajweed_web_voice_follow"
            );
            if (explicitPref === null && !isLoopbackHost()) {
              setVoiceFollowEnabled(true);
              quranRepo.saveVoiceFollowEnabled(true);
            }
            // Only warm up heavy ONNX WASM automatically when user actually cached/enabled voice follow
            if (!isLoopbackHost() || explicitPref === "true") {
              tilawaEngine.preloadInBackground();
            }
          } else if (quranRepo.isVoiceFollowEnabled()) {
            setVoiceFollowEnabled(false);
          }
        })();

        // If location has not been customized and browser geolocation permission is already granted, auto-anchor silently
        if (
          !persisted.locationCustomized &&
          typeof navigator !== "undefined" &&
          navigator.geolocation &&
          navigator.permissions?.query
        ) {
          navigator.permissions
            .query({ name: "geolocation" })
            .then((pStatus) => {
              if (cancelled || pStatus.state !== "granted") return;
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  if (cancelled) return;
                  const lat = Number(pos.coords.latitude.toFixed(4));
                  const lng = Number(pos.coords.longitude.toFixed(4));
                  const nearest = resolveNearestWorldCity(lat, lng);
                  setState((curr) =>
                    curr.locationCustomized
                      ? curr
                      : {
                          ...curr,
                          location: {
                            ...curr.location,
                            lat,
                            lng,
                            tz: nearest.tz,
                            label: nearest.label,
                            country: nearest.country,
                          },
                        }
                  );
                  void reverseGeocodeLocationOnline(lat, lng, "en").then((geo) => {
                    if (cancelled || !geo) return;
                    setState((curr) =>
                      curr.locationCustomized
                        ? curr
                        : {
                            ...curr,
                            location: {
                              ...curr.location,
                              label: geo.city,
                              country: geo.country ?? curr.location.country,
                            },
                          }
                    );
                  });
                },
                () => {},
                { enableHighAccuracy: false, timeout: 5000, maximumAge: 600_000 }
              );
            })
            .catch(() => {});
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist Prayer & Wird state synchronously + asynchronously on every mutation & tab backgrounding
  useEffect(() => {
    savePersistedStateSync(state);
    void savePersistedState(state);
  }, [state]);

  useEffect(() => {
    const flushNow = () => {
      savePersistedStateSync(stateRef.current);
    };
    const onVisHide = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", onVisHide);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", onVisHide);
    };
  }, []);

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
  const effectiveDateKey = getCairoDateParts(
    effectiveNow,
    state.location.tz
  ).dateKey;
  const activeKhatmTrack: KhatmTrackId = state.activeKhatmTrack ?? "tilawa";

  const tilawaProjectedState = useMemo(
    () => projectStateForTrack(state, "tilawa"),
    [state]
  );
  const tadabburProjectedState = useMemo(
    () => projectStateForTrack(state, "tadabbur"),
    [state]
  );

  const scheduleAnchor = simNowMs !== null ? effectiveNow : scheduleClock.anchor;

  const tilawaSevenDays = useMemo(
    () => buildSevenDayPreview(tilawaProjectedState, scheduleAnchor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tilawaProjectedState, effectiveDateKey]
  );
  const tadabburSevenDays = useMemo(
    () => buildSevenDayPreview(tadabburProjectedState, scheduleAnchor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tadabburProjectedState, effectiveDateKey]
  );

  const tilawaCountdown = useMemo(
    () =>
      getNextSlotCountdown(
        tilawaSevenDays[0],
        tilawaSevenDays[1],
        effectiveNow,
        state.location.tz
      ),
    [tilawaSevenDays, effectiveNow, state.location.tz]
  );
  const tadabburCountdown = useMemo(
    () =>
      getNextSlotCountdown(
        tadabburSevenDays[0],
        tadabburSevenDays[1],
        effectiveNow,
        state.location.tz
      ),
    [tadabburSevenDays, effectiveNow, state.location.tz]
  );

  const tilawaStats = useMemo(
    () => computeStreakAndTodayStats(tilawaProjectedState, scheduleAnchor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tilawaProjectedState, effectiveDateKey]
  );
  const tadabburStats = useMemo(
    () => computeStreakAndTodayStats(tadabburProjectedState, scheduleAnchor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tadabburProjectedState, effectiveDateKey]
  );

  const sevenDays =
    activeKhatmTrack === "tadabbur" ? tadabburSevenDays : tilawaSevenDays;
  const todaySchedule = sevenDays[0];
  const countdown =
    activeKhatmTrack === "tadabbur" ? tadabburCountdown : tilawaCountdown;
  const stats = activeKhatmTrack === "tadabbur" ? tadabburStats : tilawaStats;

  const dualKhatm = useMemo(
    () => ({
      activeTrack: activeKhatmTrack,
      tilawa: {
        track: "tilawa" as const,
        state: tilawaProjectedState,
        todaySchedule: tilawaSevenDays[0],
        sevenDays: tilawaSevenDays,
        countdown: tilawaCountdown,
        stats: tilawaStats,
      },
      tadabbur: {
        track: "tadabbur" as const,
        state: tadabburProjectedState,
        todaySchedule: tadabburSevenDays[0],
        sevenDays: tadabburSevenDays,
        countdown: tadabburCountdown,
        stats: tadabburStats,
      },
    }),
    [
      activeKhatmTrack,
      tilawaProjectedState,
      tilawaSevenDays,
      tilawaCountdown,
      tilawaStats,
      tadabburProjectedState,
      tadabburSevenDays,
      tadabburCountdown,
      tadabburStats,
    ]
  );

  // Midnight local-timezone rollover + next-slot window expiry watcher (zero 1-second root re-renders!)
  useEffect(() => {
    if (simNowMs !== null) return;
    const windowEndMs = countdown.targetTime.getTime() + 15 * 60_000 + 250;
    const checkRollover = () => {
      const tick = new Date();
      const localDate = getCairoDateParts(tick, stateRef.current.location.tz);
      if (localDate.dateKey !== lastCairoDateRef.current) {
        lastCairoDateRef.current = localDate.dateKey;
        setScheduleClock((c) => ({
          dateKey: localDate.dateKey,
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

  // Reschedule 48-hour alarm queue whenever spacing, extraSlot, location, overrides, or completions change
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
    state.todayGoalOverrides,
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

  const clearAccidentalOpenUndo = useCallback(() => {
    if (accidentalUndoTimerRef.current !== null) {
      window.clearTimeout(accidentalUndoTimerRef.current);
      accidentalUndoTimerRef.current = null;
    }
    setAccidentalOpenSnapshot(null);
  }, []);

  const registerAccidentalOpenUndo = useCallback(
    (label: string, onUndo: () => void) => {
      if (accidentalUndoTimerRef.current !== null) {
        window.clearTimeout(accidentalUndoTimerRef.current);
      }
      setAccidentalOpenSnapshot({
        id: Date.now(),
        label,
        onUndo,
      });
      accidentalUndoTimerRef.current = window.setTimeout(() => {
        accidentalUndoTimerRef.current = null;
        setAccidentalOpenSnapshot(null);
      }, 11_000);
    },
    []
  );

  const handleSelectKhatmTrack = useCallback((track: KhatmTrackId) => {
    setState((prev) => ({
      ...prev,
      activeKhatmTrack: track,
    }));
    setActiveWirdTrack(track);
  }, []);

  const handleUpdatePrayerVolume = useCallback(
    (track: KhatmTrackId, slot: PrayerId | "extra", pages: number) => {
      const clamped = slot === "extra"
        ? Math.min(20, Math.max(1, Math.round(pages)))
        : Math.min(25, Math.max(0, Math.round(pages)));
      setState((prev) =>
        mutateKhatmTrack(prev, track, (curr) => {
          if (slot === "extra") {
            return { extraPages: clamped };
          }
          return {
            prayerPages: {
              ...curr.prayerPages,
              [slot]: clamped,
            },
          };
        })
      );
    },
    []
  );

  const handleApplyVolumeToAllPrayers = useCallback(
    (track: KhatmTrackId, pagesEach: number) => {
      const clamped = Math.min(20, Math.max(1, Math.round(pagesEach)));
      setState((prev) =>
        mutateKhatmTrack(prev, track, () => ({
          prayerPages: {
            fajr: clamped,
            dhuhr: clamped,
            asr: clamped,
            maghrib: clamped,
            isha: clamped,
          },
        }))
      );
    },
    []
  );

  const handleOpenSurah = useCallback(
    (
      surahId: number,
      initialVerse: number,
      preserveWirdSlot = false,
      options?: { skipUndo?: boolean }
    ) => {
      const prevSurahId = activeSurahId;
      const prevVerse = activeInitialVerse;
      const prevWirdSlot = activeWirdSlotId;
      const prevWirdTrack = activeWirdTrack;
      const prevLastRead = lastRead;
      const prevSessionIds = new Set(
        quranRepo.getReadingSessions().map((s) => s.id)
      );

      // Break reading log continuity so opening a new page never immediately merges into old reading history
      quranRepo.breakReadingSession();

      // Keep tilawaEngine microphone OPEN if already reciting inside the reader; ContinuousReaderScreen retargets seamlessly!
      if (!preserveWirdSlot) {
        setActiveWirdSlotId(null);
        setActiveWirdSeedPages(null);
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

      if (!options?.skipUndo && !tilawaEngine.getState().isListening) {
        const resolvePage = (sid: number, vid: number): number =>
          quranRepo
            .getVersesForSurah(sid)
            .find((v) => v.verseNumber === vid)?.page ??
          quranRepo.getSurah(sid)?.startPage ??
          1;
        const targetPage = resolvePage(surahId, initialVerse);
        const prevPage =
          prevSurahId > 0
            ? resolvePage(prevSurahId, prevVerse)
            : prevLastRead
              ? resolvePage(prevLastRead.surahId, prevLastRead.verseNumber)
              : 0;
        if ((prevSurahId !== 0 || prevLastRead !== null) && targetPage !== prevPage) {
          registerAccidentalOpenUndo(
            isArabic
              ? `فُتحت ص ${strings.formatNumber(targetPage)} • تراجع دون تسجيل`
              : `Opened p. ${targetPage} • Undo & don't record`,
            () => {
              for (const sess of quranRepo.getReadingSessions()) {
                if (!prevSessionIds.has(sess.id)) {
                  quranRepo.deleteReadingSession(sess.id);
                }
              }
              quranRepo.breakReadingSession();
              if (prevLastRead) {
                quranRepo.saveLastReadPosition(
                  prevLastRead.surahId,
                  prevLastRead.verseNumber
                );
                setLastRead(prevLastRead);
              }
              setActiveWirdSlotId(prevWirdSlot);
              setActiveWirdTrack(prevWirdTrack);
              if (prevSurahId === 0) {
                void tilawaEngine.stopListening();
                setActiveSurahId(0);
              } else {
                setActiveInitialVerse(prevVerse);
                setActiveSurahId(prevSurahId);
              }
              showToast(
                isArabic
                  ? "تم التراجع ولم يُسجّل فتح الصفحة"
                  : "Undone — page open was not recorded"
              );
            }
          );
        }
      }
    },
    [
      activeSurahId,
      activeInitialVerse,
      activeWirdSlotId,
      activeWirdTrack,
      lastRead,
      isArabic,
      strings,
      registerAccidentalOpenUndo,
      showToast,
    ]
  );

  const handleOpenSurahFromVoice = useCallback(
    (surahId: number, initialVerse: number) => {
      if (!voiceFollowEnabled) {
        setVoiceFollowEnabled(true);
        quranRepo.saveVoiceFollowEnabled(true);
      }
      clearAccidentalOpenUndo();
      setActiveWirdSlotId(null);
      setActiveInitialVerse(initialVerse);
      setActiveSurahId(surahId);
      quranRepo.saveLastReadPosition(surahId, initialVerse);
      setLastRead({ surahId, verseNumber: initialVerse });
    },
    [voiceFollowEnabled, clearAccidentalOpenUndo]
  );

  const handleOpenPage = useCallback(
    (
      page: number,
      preserveWirdSlot = false,
      options?: { skipUndo?: boolean }
    ) => {
      const pos = quranRepo.getFirstVerseForPage(page);
      handleOpenSurah(pos.surahId, pos.verseNumber, preserveWirdSlot, options);
    },
    [handleOpenSurah]
  );

  const handleOpenWirdSlot = useCallback(
    (
      pages: number[],
      slotId: PrayerId | "extra",
      track?: KhatmTrackId
    ) => {
      const effectiveTrack = track ?? activeKhatmTrack;
      clearAccidentalOpenUndo();
      setActiveWirdTrack(effectiveTrack);
      setActiveWirdSeedPages(pages.length > 0 ? pages : null);
      setActiveWirdSlotId(slotId);
      setRequestedReaderMode(effectiveTrack === "tadabbur" ? "tadabbur" : "mushaf");
      setRequestedReaderModeNonce((n) => n + 1);
      const trackCursor =
        effectiveTrack === "tadabbur"
          ? (state.tadabburKhatm?.cursorPage ?? 1)
          : state.cursorPage;
      const trackAyahCursor =
        effectiveTrack === "tadabbur"
          ? (state.tadabburKhatm?.cursorAyah ?? null)
          : (state.cursorAyah ?? null);
      const firstPage = wrapMushafPage(pages[0] ?? trackCursor);
      if (trackAyahCursor && trackAyahCursor.page === firstPage) {
        handleOpenSurah(
          trackAyahCursor.surahId,
          trackAyahCursor.verseNumber,
          true,
          { skipUndo: true }
        );
      } else {
        handleOpenPage(firstPage, true, { skipUndo: true });
      }
    },
    [
      activeKhatmTrack,
      clearAccidentalOpenUndo,
      handleOpenPage,
      handleOpenSurah,
      state.cursorPage,
      state.cursorAyah,
      state.tadabburKhatm?.cursorPage,
      state.tadabburKhatm?.cursorAyah,
    ]
  );

  const handleStartVoiceFromHome = useCallback(
    (explicitMode?: TilawaAudioInputMode) => {
      if (!voiceFollowEnabled) {
        setVoiceFollowEnabled(true);
        quranRepo.saveVoiceFollowEnabled(true);
      }
      const targetTrack = activeKhatmTrack;
      const trackBundle = dualKhatm[targetTrack];
      const nextPages = trackBundle.countdown.pages;

      let anchorSurah = 1;
      let anchorAyah = 1;
      if (nextPages.length > 0) {
        const pos = quranRepo.getFirstVerseForPage(nextPages[0]);
        anchorSurah = pos.surahId;
        anchorAyah = pos.verseNumber;
      } else if (lastRead) {
        anchorSurah = lastRead.surahId;
        anchorAyah = lastRead.verseNumber;
      } else {
        const pos = quranRepo.getFirstVerseForPage(trackBundle.state.cursorPage);
        anchorSurah = pos.surahId;
        anchorAyah = pos.verseNumber;
      }

      // Acquire mic / system audio inside user tap gesture with constrained passage tracking while opening the reader
      const maxSurahAyah = quranRepo.getSurah(anchorSurah)?.versesCount ?? 286;
      void tilawaEngine
        .startListeningWithContext(
          {
            surahId: anchorSurah,
            anchorAyah,
            fromAyah: Math.max(1, anchorAyah - 1),
            toAyah: maxSurahAyah,
            allowedSurahs: [anchorSurah],
            allowFreeJump: false,
          },
          explicitMode
            ? { explicitMode, forceRestartCapture: true }
            : undefined
        )
        .catch((err) => {
        showToast(
          err instanceof Error && err.message
            ? err.message
            : strings.voiceMicPermissionRequired
        );
      });

    if (nextPages.length > 0) {
      handleOpenWirdSlot(nextPages, trackBundle.countdown.slotId, targetTrack);
    } else {
      setRequestedReaderMode(targetTrack === "tadabbur" ? "tadabbur" : "mushaf");
      setRequestedReaderModeNonce((n) => n + 1);
      handleOpenSurah(anchorSurah, anchorAyah, false, { skipUndo: true });
    }
  }, [
    voiceFollowEnabled,
    activeKhatmTrack,
    dualKhatm,
    lastRead,
    handleOpenWirdSlot,
    handleOpenSurah,
    showToast,
    strings.voiceMicPermissionRequired,
  ]);

  const handleToggleSlotDone = useCallback(
    (slotId: PrayerId, explicitPages?: number[], track?: KhatmTrackId) => {
      const targetTrack = track ?? activeKhatmTrack;
      const todayKey = effectiveDateKey;
      const targetSchedule =
        targetTrack === "tadabbur"
          ? tadabburSevenDays[0]
          : tilawaSevenDays[0];
      const schedSlot = targetSchedule.slots.find((s) => s.id === slotId);
      const pendingKey = `${targetTrack}:${slotId}`;
      const pendingExtras = pendingExtraBySlot[pendingKey] ?? [];

      let completedCountForToast =
        explicitPages && explicitPages.length > 0
          ? explicitPages.length
          : (schedSlot?.assignedPages.length || 1) + pendingExtras.length;
      let wasAlreadyDone = false;

      setState((prev) =>
        mutateKhatmTrack(prev, targetTrack, (curr) => {
          const currentDone = curr.completedSlots[todayKey] ?? [];
          const alreadyDone = currentDone.includes(slotId);
          wasAlreadyDone = alreadyDone && !(explicitPages && explicitPages.length > 0);

          if (alreadyDone && !(explicitPages && explicitPages.length > 0)) {
            return applySlotPagesMutation(curr, todayKey, slotId, {
              mode: "toggle",
            });
          }

          const targetCount =
            explicitPages && explicitPages.length > 0
              ? explicitPages.length
              : Math.max(
                  1,
                  (schedSlot && schedSlot.assignedPages.length > 0
                    ? schedSlot.assignedPages.length
                    : curr.prayerPages[slotId] || 4) + pendingExtras.length
                );
          completedCountForToast = targetCount;
          return applySlotPagesMutation(curr, todayKey, slotId, {
            mode: alreadyDone ? "set_count" : "toggle",
            pageCount: targetCount,
          });
        })
      );

      setPendingExtraBySlot((curr) => {
        if (!(pendingKey in curr)) return curr;
        const next = { ...curr };
        delete next[pendingKey];
        return next;
      });

      const trackNameAr =
        targetTrack === "tadabbur" ? "ختمة التدبر" : "ختمة التلاوة";
      const trackNameEn =
        targetTrack === "tadabbur" ? "Khatm Tadabbur" : "Khatm Tilawa";

      if (wasAlreadyDone) {
        showToast(
          isArabic
            ? `تم إلغاء إتمام الورد (${trackNameAr})`
            : `Wird completion undone (${trackNameEn})`
        );
      } else {
        const prayerTitleAr = schedSlot?.nameAr ?? "الورد";
        const prayerTitleEn = schedSlot?.nameEn ?? "Prayer";
        triggerSacredCelebration(
          "wird_complete",
          isArabic ? "تقبّل الله طاعتك" : "May Allah Accept Your Recitation",
          isArabic
            ? `اكتمل ورد ${prayerTitleAr} • ${trackNameAr} (${strings.formatNumber(completedCountForToast)} ص)`
            : `${prayerTitleEn} • ${trackNameEn} (${completedCountForToast}p)`
        );
        maybePromptForRemindersAfterFirstAction();
      }
    },
    [
      activeKhatmTrack,
      effectiveDateKey,
      tadabburSevenDays,
      tilawaSevenDays,
      pendingExtraBySlot,
      isArabic,
      showToast,
      triggerSacredCelebration,
      maybePromptForRemindersAfterFirstAction,
      strings,
    ]
  );

  const handleToggleExtraDone = useCallback(
    (explicitPages?: number[], track?: KhatmTrackId) => {
      const targetTrack = track ?? activeKhatmTrack;
      const todayKey = effectiveDateKey;
      const pendingKey = `${targetTrack}:extra`;
      const pendingExtras = pendingExtraBySlot[pendingKey] ?? [];

      let wasAlreadyDone = false;
      let recordedCount = explicitPages?.length || 4;

      setState((prev) =>
        mutateKhatmTrack(prev, targetTrack, (curr) => {
          const wasDone = Boolean(curr.completedExtra[todayKey]);
          const shouldToggleOff =
            wasDone && !(explicitPages && explicitPages.length > 0);
          wasAlreadyDone = shouldToggleOff;
          const moveCursor = !prev.extraSlot.locked;

          if (shouldToggleOff) {
            return applySlotPagesMutation(curr, todayKey, "extra", {
              mode: "toggle",
              moveCursor,
            });
          }

          const count =
            explicitPages && explicitPages.length > 0
              ? explicitPages.length
              : Math.max(1, (curr.extraPages || 4) + pendingExtras.length);
          recordedCount = count;
          return applySlotPagesMutation(curr, todayKey, "extra", {
            mode: wasDone ? "set_count" : "toggle",
            pageCount: count,
            moveCursor,
          });
        })
      );

      setPendingExtraBySlot((curr) => {
        if (!(pendingKey in curr)) return curr;
        const next = { ...curr };
        delete next[pendingKey];
        return next;
      });

      if (wasAlreadyDone) {
        showToast(
          isArabic
            ? "تم إلغاء إتمام ورد السَّحَر"
            : "Pre-Fajr Sahar completion undone"
        );
      } else {
        triggerSacredCelebration(
          "wird_complete",
          isArabic ? "تقبّل الله قيامك وتلاوتك" : "May Allah Accept Your Qiyam",
          isArabic
            ? `تم تسجيل ورد السَّحَر (${strings.formatNumber(recordedCount)} ص) وتحديث أوراد اليوم`
            : `Logged Pre-Fajr Sahar (${recordedCount}p) & updated today's schedule`
        );
        maybePromptForRemindersAfterFirstAction();
      }
    },
    [
      activeKhatmTrack,
      effectiveDateKey,
      pendingExtraBySlot,
      isArabic,
      showToast,
      triggerSacredCelebration,
      maybePromptForRemindersAfterFirstAction,
      strings,
    ]
  );

  const handleUndoExtraPageInWird = useCallback(
    (
      slotId: PrayerId | "extra",
      pageToUndo: number,
      track?: KhatmTrackId
    ) => {
      const targetTrack = track ?? activeWirdTrack;
      const todayKey = effectiveDateKey;
      const wrappedTarget = wrapMushafPage(pageToUndo);
      const pendingKey = `${targetTrack}:${slotId}`;
      const targetSchedule =
        targetTrack === "tadabbur"
          ? tadabburSevenDays[0]
          : tilawaSevenDays[0];

      const isSlotAlreadyDone =
        slotId === "extra"
          ? targetSchedule.extraSlot.done
          : Boolean(targetSchedule.slots.find((s) => s.id === slotId)?.done);

      if (isSlotAlreadyDone) {
        setState((prev) =>
          mutateKhatmTrack(prev, targetTrack, (curr) => {
            const prevDayMap = { ...(curr.slotPagesRead[todayKey] ?? {}) };
            const existing = prevDayMap[slotId] ?? [];
            const idx = existing.indexOf(wrappedTarget);
            if (idx === -1) return {};
            const kept = existing.slice(0, idx);
            const removedCount = existing.length - kept.length;
            prevDayMap[slotId] = kept;
            const shouldMoveCursor =
              slotId !== "extra" || !prev.extraSlot.locked;
            return {
              cursorPage: shouldMoveCursor
                ? wrapMushafPage(curr.cursorPage - removedCount)
                : curr.cursorPage,
              slotPagesRead: {
                ...curr.slotPagesRead,
                [todayKey]: prevDayMap,
              },
            };
          })
        );
      } else {
        setPendingExtraBySlot((curr) => {
          const list = curr[pendingKey] ?? [];
          const idx = list.indexOf(wrappedTarget);
          if (idx === -1) return curr;
          const kept = list.slice(0, idx);
          const next = { ...curr };
          if (kept.length === 0) {
            delete next[pendingKey];
          } else {
            next[pendingKey] = kept;
          }
          return next;
        });
      }

      clearAccidentalOpenUndo();
      showToast(
        isArabic
          ? `تم إلغاء فتح ص ${strings.formatNumber(wrappedTarget)} وعدم احتسابها`
          : `Removed extra p. ${wrappedTarget} — not recorded`
      );
    },
    [
      activeWirdTrack,
      effectiveDateKey,
      tadabburSevenDays,
      tilawaSevenDays,
      clearAccidentalOpenUndo,
      showToast,
      isArabic,
      strings,
    ]
  );

  const handleUnlockExtraPageInWird = useCallback(
    (
      slotId: PrayerId | "extra",
      nextPage: number,
      track?: KhatmTrackId
    ) => {
      const targetTrack = track ?? activeWirdTrack;
      const todayKey = effectiveDateKey;
      const wrappedNext = wrapMushafPage(nextPage);
      const pendingKey = `${targetTrack}:${slotId}`;
      const targetSchedule =
        targetTrack === "tadabbur"
          ? tadabburSevenDays[0]
          : tilawaSevenDays[0];

      const isDone =
        slotId === "extra"
          ? targetSchedule.extraSlot.done
          : Boolean(targetSchedule.slots.find((s) => s.id === slotId)?.done);

      if (isDone) {
        const schedSlot =
          slotId === "extra"
            ? null
            : targetSchedule.slots.find((s) => s.id === slotId);
        setState((prev) =>
          mutateKhatmTrack(prev, targetTrack, (curr) => {
            const prevDayMap = { ...(curr.slotPagesRead[todayKey] ?? {}) };
            const existing =
              prevDayMap[slotId] ?? schedSlot?.assignedPages ?? [];
            if (existing.includes(wrappedNext)) return {};
            prevDayMap[slotId] = [...existing, wrappedNext];
            const shouldMoveCursor =
              slotId !== "extra" || !prev.extraSlot.locked;
            return {
              cursorPage: shouldMoveCursor
                ? wrapMushafPage(curr.cursorPage + 1)
                : curr.cursorPage,
              slotPagesRead: {
                ...curr.slotPagesRead,
                [todayKey]: prevDayMap,
              },
            };
          })
        );
      } else {
        setPendingExtraBySlot((curr) => {
          const list = curr[pendingKey] ?? [];
          if (list.includes(wrappedNext)) return curr;
          return { ...curr, [pendingKey]: [...list, wrappedNext] };
        });
      }

      registerAccidentalOpenUndo(
        isArabic
          ? `فُتحت ص ${strings.formatNumber(wrappedNext)} الإضافية • تراجع دون احتساب`
          : `Opened extra p. ${wrappedNext} • Undo & don't count`,
        () => handleUndoExtraPageInWird(slotId, wrappedNext, targetTrack)
      );

      triggerSacredCelebration(
        "extra_page",
        isArabic ? "فتح الله عليك" : "Blessed Extra Recitation",
        isArabic
          ? `فُتحت ص ${strings.formatNumber(wrappedNext)} الإضافية • تُخفّف الصلاة القادمة`
          : `Unlocked extra Page ${wrappedNext} • Reduces next Salah quota`
      );
    },
    [
      activeWirdTrack,
      effectiveDateKey,
      tadabburSevenDays,
      tilawaSevenDays,
      registerAccidentalOpenUndo,
      handleUndoExtraPageInWird,
      triggerSacredCelebration,
      isArabic,
      strings,
    ]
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

  const handleLogFreeWirdPages = useCallback(
    (track?: KhatmTrackId) => {
      const targetTrack = track ?? activeKhatmTrack;
      const targetSchedule =
        targetTrack === "tadabbur"
          ? tadabburSevenDays[0]
          : tilawaSevenDays[0];
      const nextPendingSlot = targetSchedule.slots.find(
        (s) => !s.done && !s.coveredByExtra && s.assignedPages.length > 0
      );
      if (nextPendingSlot) {
        handleToggleSlotDone(nextPendingSlot.id, undefined, targetTrack);
        return;
      }
      const todayKey = effectiveDateKey;
      const stepCount = targetTrack === "tadabbur" ? 1 : 4;
      setState((prev) =>
        mutateKhatmTrack(prev, targetTrack, (curr) => ({
          cursorPage: wrapMushafPage(curr.cursorPage + stepCount),
          cursorAyah: null,
          bonusPagesByDay: {
            ...curr.bonusPagesByDay,
            [todayKey]: (curr.bonusPagesByDay[todayKey] ?? 0) + stepCount,
          },
        }))
      );
      showToast(
        isArabic
          ? `تم تسجيل +${stepCount} صفحات إضافية في ${targetTrack === "tadabbur" ? "ختمة التدبر" : "ختمة التلاوة"}`
          : `Logged +${stepCount} extra page${stepCount > 1 ? "s" : ""} toward ${targetTrack === "tadabbur" ? "Khatm Tadabbur" : "Khatm Tilawa"}`
      );
      maybePromptForRemindersAfterFirstAction();
    },
    [
      activeKhatmTrack,
      effectiveDateKey,
      tadabburSevenDays,
      tilawaSevenDays,
      handleToggleSlotDone,
      isArabic,
      showToast,
      maybePromptForRemindersAfterFirstAction,
    ]
  );

  const handleLogCustomPages = useCallback(
    (params: {
      slotId: PrayerId | "extra" | "external";
      pageCount: number;
      mode?: "set_count" | "add_count";
      track?: KhatmTrackId;
    }) => {
      const targetTrack = params.track ?? activeKhatmTrack;
      const todayKey = effectiveDateKey;
      const count = Math.max(1, Math.min(604, Math.round(params.pageCount || 1)));

      if (params.slotId === "external") {
        setState((prev) =>
          mutateKhatmTrack(prev, targetTrack, (curr) => {
            const rawNext = curr.cursorPage + count;
            return {
              cursorPage: wrapMushafPage(rawNext),
              cursorAyah: null,
              completedKhatmas:
                rawNext > 604
                  ? curr.completedKhatmas + Math.floor((rawNext - 1) / 604)
                  : curr.completedKhatmas,
              bonusPagesByDay: {
                ...curr.bonusPagesByDay,
                [todayKey]: (curr.bonusPagesByDay[todayKey] ?? 0) + count,
              },
            };
          })
        );
      } else {
        const targetSlot = params.slotId;
        setState((prev) =>
          mutateKhatmTrack(prev, targetTrack, (curr) =>
            applySlotPagesMutation(curr, todayKey, targetSlot, {
              mode: params.mode ?? "set_count",
              pageCount: count,
              moveCursor:
                targetSlot === "extra" ? !prev.extraSlot.locked : true,
            })
          )
        );
      }

      triggerSacredCelebration(
        "wird_complete",
        isArabic ? "تقبّل الله طاعتك" : "May Allah Accept Your Recitation",
        isArabic
          ? `تم تسجيل ${strings.formatNumber(count)} صفحة وتحديث أوراد اليوم`
          : `Logged ${count} pages & updated today's schedule`
      );
      maybePromptForRemindersAfterFirstAction();
    },
    [
      activeKhatmTrack,
      effectiveDateKey,
      isArabic,
      strings,
      triggerSacredCelebration,
      maybePromptForRemindersAfterFirstAction,
    ]
  );

  const handleSetTodayGoalOverride = useCallback(
    (targetPages: number | null, track?: KhatmTrackId) => {
      const targetTrack = track ?? activeKhatmTrack;
      const todayKey = effectiveDateKey;
      setState((prev) =>
        mutateKhatmTrack(prev, targetTrack, (curr) => {
          const nextMap: Record<string, number> = {
            ...(curr.todayGoalOverrides ?? {}),
          };
          if (targetPages === null) {
            delete nextMap[todayKey];
          } else {
            nextMap[todayKey] = Math.max(
              0,
              Math.min(604, Math.round(targetPages))
            );
          }
          return { todayGoalOverrides: nextMap };
        })
      );
      showToast(
        targetPages === null
          ? isArabic
            ? "تمت إعادة هدف اليوم إلى الخطة المعتادة"
            : "Reset today's target to normal daily plan"
          : isArabic
            ? `تم تحديث هدف اليوم إلى ${strings.formatNumber(Math.round(targetPages))} صفحة`
            : `Updated today's target to ${Math.round(targetPages)} pages`
      );
    },
    [activeKhatmTrack, effectiveDateKey, isArabic, showToast, strings]
  );

  const handleStopKhatmAtAyah = useCallback(
    (surahId: number, verseNumber: number) => {
      const targetTrack = activeWirdSlotId ? activeWirdTrack : activeKhatmTrack;
      const todayKey = effectiveDateKey;
      const verse = quranRepo
        .getVersesForSurah(surahId)
        .find((v) => v.verseNumber === verseNumber);
      const page = verse?.page ?? quranRepo.getSurah(surahId)?.startPage ?? 1;
      const pageVerses = quranRepo.getVersesForPage(page);
      const idxOnPage = pageVerses.findIndex(
        (v) => v.surahId === surahId && v.verseNumber === verseNumber
      );
      const isLastVerseOnPage =
        idxOnPage >= 0 && idxOnPage === pageVerses.length - 1;

      let nextCursorOut = page;
      setState((prev) =>
        mutateKhatmTrack(prev, targetTrack, (curr) => {
          const res = applyStopKhatmAtPosition(curr, todayKey, {
            surahId,
            verseNumber,
            page,
            isLastVerseOnPage,
            nextVerseOnSamePage: { surahId, verseNumber },
            activeSlotId: activeWirdSlotId,
            moveCursor:
              activeWirdSlotId === "extra" ? !prev.extraSlot.locked : true,
          });
          nextCursorOut = res.newCursorPage;
          return res.patch;
        })
      );

      quranRepo.saveLastReadPosition(surahId, verseNumber);
      setLastRead({ surahId, verseNumber });

      const sName = strings.surahName(quranRepo.getSurah(surahId));
      showToast(
        isLastVerseOnPage
          ? isArabic
            ? `تم إتمام ص ${page} • انتقلت الختمة إلى ص ${nextCursorOut}`
            : `Finished p. ${page} • Khatm moved to p. ${nextCursorOut}`
          : isArabic
            ? `تم تثبيت وقوف الختمة عند ${sName} آية ${verseNumber} (ص ${page})`
            : `Saved Khatm stop at ${sName} v.${verseNumber} (p.${page})`
      );
      maybePromptForRemindersAfterFirstAction();
    },
    [
      activeWirdSlotId,
      activeWirdTrack,
      activeKhatmTrack,
      effectiveDateKey,
      isArabic,
      showToast,
      maybePromptForRemindersAfterFirstAction,
      strings,
    ]
  );

  const handleFinishPageAt = useCallback(
    (page: number) => {
      const targetTrack = activeWirdSlotId ? activeWirdTrack : activeKhatmTrack;
      const todayKey = effectiveDateKey;
      const wrappedPage = wrapMushafPage(page);
      const pageVerses = quranRepo.getVersesForPage(wrappedPage);
      const lastVerse =
        pageVerses[pageVerses.length - 1] ??
        quranRepo.getFirstVerseForPage(wrappedPage);

      let pagesRecorded = 1;
      let nextCursorOut = wrapMushafPage(wrappedPage + 1);
      setState((prev) =>
        mutateKhatmTrack(prev, targetTrack, (curr) => {
          const res = applyStopKhatmAtPosition(curr, todayKey, {
            surahId: lastVerse.surahId,
            verseNumber: lastVerse.verseNumber,
            page: wrappedPage,
            isLastVerseOnPage: true,
            activeSlotId: activeWirdSlotId,
            moveCursor:
              activeWirdSlotId === "extra" ? !prev.extraSlot.locked : true,
          });
          pagesRecorded = Math.max(1, res.pagesRecordedCount);
          nextCursorOut = res.newCursorPage;
          return res.patch;
        })
      );

      const nextFirst = quranRepo.getFirstVerseForPage(nextCursorOut);
      quranRepo.saveLastReadPosition(nextFirst.surahId, nextFirst.verseNumber);
      setLastRead({ surahId: nextFirst.surahId, verseNumber: nextFirst.verseNumber });

      triggerSacredCelebration(
        "wird_complete",
        isArabic ? "تقبّل الله طاعتك" : "May Allah Accept Your Recitation",
        isArabic
          ? `تم إتمام حتى ص ${wrappedPage} (${pagesRecorded} ص) • الختمة الآن عند ص ${nextCursorOut}`
          : `Completed through p. ${wrappedPage} (${pagesRecorded}p) • Khatm at p. ${nextCursorOut}`
      );
      maybePromptForRemindersAfterFirstAction();
    },
    [
      activeWirdSlotId,
      activeWirdTrack,
      activeKhatmTrack,
      effectiveDateKey,
      isArabic,
      triggerSacredCelebration,
      maybePromptForRemindersAfterFirstAction,
    ]
  );

  const stableWirdPagesRef = useRef<number[]>([]);

  const activeWirdReaderSlot: ActiveWirdReaderSlot | null = useMemo(() => {
    if (!activeWirdSlotId) return null;
    const slotTrack = activeWirdTrack;
    const slotBundle = dualKhatm[slotTrack];
    const slotSchedule = slotBundle.todaySchedule;
    const slotState = slotBundle.state;
    const trackBadgeAr = slotTrack === "tadabbur" ? "تدبر" : "تلاوة";
    const trackBadgeEn = slotTrack === "tadabbur" ? "Tadabbur" : "Tilawa";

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
      const extraLen = Math.max(1, slotSchedule.extraSlot.volumePages ?? 4);
      const basePages =
        activeWirdSeedPages && activeWirdSeedPages.length > 0
          ? activeWirdSeedPages
          : Array.from({ length: extraLen }, (_, idx) =>
              wrapMushafPage(slotState.cursorPage + idx)
            );
      const savedTodayExtra =
        slotState.slotPagesRead?.[slotSchedule.dateKey]?.extra;
      const isOpeningAheadOfSavedExtra = Boolean(
        activeWirdSeedPages &&
          activeWirdSeedPages.length > 0 &&
          savedTodayExtra &&
          savedTodayExtra.length > 0 &&
          activeWirdSeedPages[0] !== savedTodayExtra[0]
      );
      const isCurrentExtraDone =
        slotSchedule.extraSlot.done && !isOpeningAheadOfSavedExtra;
      const savedExtraPages =
        isCurrentExtraDone && savedTodayExtra?.length
          ? savedTodayExtra
          : basePages;
      const pendingKey = `${slotTrack}:extra`;
      const pendingExtras = isCurrentExtraDone
        ? []
        : (pendingExtraBySlot[pendingKey] ?? []).filter(
            (p) => !savedExtraPages.includes(p)
          );
      const effectivePages = stabilizePages([...savedExtraPages, ...pendingExtras]);
      const extraCount = Math.max(0, effectivePages.length - basePages.length);

      return {
        slotKey: `${slotTrack}:extra`,
        trackId: slotTrack,
        label: isArabic
          ? `ورد السحر (${trackBadgeAr})`
          : `Sahar Wird (${trackBadgeEn})`,
        basePageCount: basePages.length,
        pages: effectivePages,
        extraCount,
        done: isCurrentExtraDone,
        onToggleDone: (pagesOverride) =>
          handleToggleExtraDone(pagesOverride ?? effectivePages, slotTrack),
        onUnlockExtraPage: (nextPg) =>
          handleUnlockExtraPageInWird("extra", nextPg, slotTrack),
        onUndoExtraPage: (pgToUndo) =>
          handleUndoExtraPageInWird("extra", pgToUndo, slotTrack),
        onJumpPage: (pg) => handleOpenPage(pg, true, { skipUndo: true }),
        onDismiss: () => setActiveWirdSlotId(null),
      };
    }

    const found = slotSchedule.slots.find((s) => s.id === activeWirdSlotId);
    if (!found) return null;
    const basePages =
      found.assignedPages.length > 0
        ? found.assignedPages
        : [slotState.cursorPage];
    const pendingKey = `${slotTrack}:${found.id}`;
    const pendingExtras = found.done
      ? []
      : (pendingExtraBySlot[pendingKey] ?? []).filter(
          (p) => !basePages.includes(p)
        );
    const effectivePages = stabilizePages([...basePages, ...pendingExtras]);
    const standardBase = found.done
      ? Math.max(1, found.basePageCount ?? basePages.length)
      : basePages.length;
    const extraCount = Math.max(0, effectivePages.length - standardBase);

    return {
      slotKey: `${slotTrack}:${found.id}`,
      trackId: slotTrack,
      label: isArabic
        ? `ورد ${found.nameAr} (${trackBadgeAr})`
        : `${found.nameEn} (${trackBadgeEn})`,
      basePageCount: standardBase,
      pages: effectivePages,
      extraCount,
      done: found.done,
      onToggleDone: (pagesOverride) =>
        handleToggleSlotDone(found.id, pagesOverride ?? effectivePages, slotTrack),
      onUnlockExtraPage: (nextPg) =>
        handleUnlockExtraPageInWird(found.id, nextPg, slotTrack),
      onUndoExtraPage: (pgToUndo) =>
        handleUndoExtraPageInWird(found.id, pgToUndo, slotTrack),
      onJumpPage: (pg) => handleOpenPage(pg, true, { skipUndo: true }),
      onDismiss: () => setActiveWirdSlotId(null),
    };
  }, [
    activeWirdSlotId,
    activeWirdTrack,
    activeWirdSeedPages,
    dualKhatm,
    isArabic,
    pendingExtraBySlot,
    handleToggleExtraDone,
    handleToggleSlotDone,
    handleUnlockExtraPageInWird,
    handleUndoExtraPageInWird,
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
            ? "جارٍ تجهيز المصحف الشريف ومواقيت الصلاة..."
            : "Loading Noble Mushaf & Prayer Schedule…"}
        </div>
      </div>
    );
  }

  return (
    <>
      {activeSurahId === 0 ? (
        <UnifiedHomeScreen
          state={dualKhatm[activeKhatmTrack].state}
          rawState={state}
          dualKhatm={dualKhatm}
          onSelectKhatmTrack={handleSelectKhatmTrack}
          onUpdatePrayerVolume={handleUpdatePrayerVolume}
          onApplyVolumeToAllPrayers={handleApplyVolumeToAllPrayers}
          onStartVoiceFromHome={handleStartVoiceFromHome}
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
          onReplayOnboarding={() => {
            setShowTimeSim(false);
            setShowOnboarding(true);
          }}
          onOpenShortsStudio={() => {
            setShowTimeSim(false);
            setShowShortsStudio(true);
          }}
          onOpenWirdSlot={handleOpenWirdSlot}
          onToggleSlotDone={(slotId, track) =>
            handleToggleSlotDone(slotId, undefined, track)
          }
          onToggleExtraDone={(track) => handleToggleExtraDone(undefined, track)}
          onLogCustomPages={handleLogCustomPages}
          onSetTodayGoalOverride={handleSetTodayGoalOverride}
          onUpdateLocation={(location) =>
            setState((prev) => ({
              ...prev,
              location,
              locationCustomized: true,
            }))
          }
          onAdvanceCatchUp={(n, track) =>
            setState((prev) =>
              mutateKhatmTrack(prev, track ?? activeKhatmTrack, (curr) => ({
                cursorPage: wrapMushafPage(curr.cursorPage + n),
              }))
            )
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
            setShowTimeSim(false);
            setShowSettingsDialog(false);
            setShowHistory(true);
          }}
          onOpenSettings={() => {
            setShowTimeSim(false);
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
            requestedReaderMode={requestedReaderMode}
            requestedReaderModeNonce={requestedReaderModeNonce}
            accidentalOpenUndo={
              accidentalOpenSnapshot
                ? {
                    label: accidentalOpenSnapshot.label,
                    onUndo: () => {
                      const fn = accidentalOpenSnapshot.onUndo;
                      clearAccidentalOpenUndo();
                      fn();
                    },
                    onDismiss: clearAccidentalOpenUndo,
                  }
                : null
            }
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
            currentLanguage={currentLanguage}
            onLanguageSelect={(lang) => {
              setCurrentLanguage(lang);
              quranRepo.saveAppLanguage(lang);
            }}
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
              clearAccidentalOpenUndo();
              setActiveSurahId(0);
              setHistoryRefreshKey((k) => k + 1);
            }}
            onOpenSettings={() => {
              setShowTimeSim(false);
              setShowSettingsDialog(true);
            }}
            voiceFollowEnabled={voiceFollowEnabled}
            onVoiceFollowChange={(on) => {
              setVoiceFollowEnabled(on);
              quranRepo.saveVoiceFollowEnabled(on);
            }}
            voiceMistakesEnabled={voiceMistakesEnabled}
            onVoiceMistakesChange={(on) => {
              setVoiceMistakesEnabled(on);
              quranRepo.saveVoiceMistakesEnabled(on);
            }}
            voiceHighlightOpacity={voiceHighlightOpacity}
            voiceVibrateEnabled={voiceVibrateEnabled}
            onVoiceVibrateChange={(on) => {
              setVoiceVibrateEnabled(on);
              quranRepo.saveVoiceVibrateEnabled(on);
            }}
            voiceVibrateStrength={voiceVibrateStrength}
            onVibrateAlert={triggerMistakeVibration}
            onShowToast={showToast}
            activeWirdSlot={activeWirdReaderSlot}
            pagesReadToday={
              activeWirdSlotId
                ? dualKhatm[activeWirdTrack].stats.pagesReadToday
                : stats.pagesReadToday
            }
            dailyPagesGoal={
              activeWirdSlotId
                ? dualKhatm[activeWirdTrack].stats.effectiveTodayGoal ??
                  (dualKhatm[activeWirdTrack].state.dailyPagesGoal || 20)
                : stats.effectiveTodayGoal ??
                  (dualKhatm[activeKhatmTrack].state.dailyPagesGoal || 20)
            }
            onLogFreeWirdPages={handleLogFreeWirdPages}
            onStopKhatmAtAyah={handleStopKhatmAtAyah}
            onFinishPageAt={handleFinishPageAt}
            khatmStoppedAtVerseKey={(() => {
              const ay =
                (activeWirdSlotId
                  ? dualKhatm[activeWirdTrack].state.cursorAyah
                  : dualKhatm[activeKhatmTrack].state.cursorAyah) ?? null;
              return ay ? `${ay.surahId}:${ay.verseNumber}` : null;
            })()}
          />
        </Suspense>
      )}

      {/* Full-Page YouTube Shorts Vector & Recitation Studio */}
      {showShortsStudio && (
        <Suspense
          fallback={
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 105,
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
          <ShortsStudioPage
            strings={strings}
            colors={colors}
            currentKhatmPage={dualKhatm[activeKhatmTrack].state.cursorPage}
            onClose={() => setShowShortsStudio(false)}
            onShowToast={showToast}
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
            dualKhatm={dualKhatm}
            onSelectKhatmTrack={handleSelectKhatmTrack}
            onUpdatePrayerVolume={handleUpdatePrayerVolume}
            onApplyVolumeToAllPrayers={handleApplyVolumeToAllPrayers}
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
                spacingCustomized: true,
                spacingMin: { ...prev.spacingMin, [prayer]: minutes },
              }))
            }
            onApplySpacingToAll={(minutes) =>
              setState((prev) => ({
                ...prev,
                spacingCustomized: true,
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
              setState((prev) => ({
                ...prev,
                location,
                locationCustomized: true,
              }))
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

      {showOnboarding && (
        <Suspense fallback={null}>
          <FirstTimeOnboardingModal
            isOpen={showOnboarding}
            state={dualKhatm.tilawa.state}
            todaySchedule={dualKhatm.tilawa.todaySchedule}
            effectiveNow={effectiveNow}
            currentLanguage={currentLanguage}
            currentTheme={currentTheme}
            isTajweedEnabled={isTajweedEnabled}
            fontSizeSp={effectiveFontSize}
            maxFontSize={maxFontSize}
            strings={strings}
            colors={colors}
            onLanguageSelect={(lang) => {
              setCurrentLanguage(lang);
              quranRepo.saveAppLanguage(lang);
            }}
            onThemeSelect={handleThemeSelect}
            onFontSizeChange={(sz) => {
              setFontSizeSp(sz);
              quranRepo.saveFontSizeSp(sz);
              setState((prev) => ({
                ...prev,
                reader: { ...prev.reader, fontPx: sz },
              }));
            }}
            onUpdateLocation={(location) =>
              setState((prev) => ({
                ...prev,
                location,
                locationCustomized: true,
              }))
            }
            onUpdatePrayerVolume={(prayer, pages) =>
              handleUpdatePrayerVolume("tilawa", prayer, pages)
            }
            onApplyVolumeToAllPrayers={(pagesEach) =>
              handleApplyVolumeToAllPrayers("tilawa", pagesEach)
            }
            onApplyPrayerMap={(map) =>
              setState((prev) =>
                mutateKhatmTrack(prev, "tilawa", () => ({
                  prayerPages: map,
                }))
              )
            }
            onComplete={() => {
              markOnboardingCompletedStorage();
              setState((prev) => ({
                ...prev,
                onboardingCompleted: true,
              }));
              setShowOnboarding(false);
            }}
          />
        </Suspense>
      )}

      {/* Non-Blocking Background Offline Download Pill */}
      {!showOnboarding &&
        (offlineSnap.isDownloading || wordAudioSnap.isPrecaching) && (
          <div
            dir={isArabic ? "rtl" : "ltr"}
            className="tnum"
            data-testid="background-offline-progress-pill"
            style={{
              position: "fixed",
              bottom: "calc(82px + env(safe-area-inset-bottom, 0px))",
              insetInlineEnd: 14,
              zIndex: 108,
              borderRadius: 999,
              padding: "7px 13px",
              backgroundColor: colors.cardSurface,
              border: `1.2px solid ${colors.accentEmerald}88`,
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.42)",
              display: "inline-flex",
              alignItems: "center",
              gap: 9,
              fontSize: 11.6,
              fontWeight: 850,
              color: colors.textPrimary,
            }}
          >
            <span style={{ color: colors.accentEmerald }}>⬇</span>
            <span>
              {offlineSnap.isDownloading
                ? isArabic
                  ? `حفظ المصحف أوفلاين ${Math.round(offlineSnap.progress * 100)}%`
                  : `Saving offline ${Math.round(offlineSnap.progress * 100)}%`
                : isArabic
                  ? `حفظ نطق الكلمات ${Math.round(wordAudioSnap.precacheProgress * 100)}%`
                  : `Caching word audio ${Math.round(wordAudioSnap.precacheProgress * 100)}%`}
            </span>
            <button
              type="button"
              onClick={() => {
                offlineManager.cancelDownload();
                wordAudioService.cancelPrecache();
              }}
              aria-label={isArabic ? "إيقاف" : "Cancel"}
              style={{
                width: 20,
                height: 20,
                borderRadius: "50%",
                padding: 0,
                backgroundColor: colors.pillBackground,
                color: colors.textSubtle,
                fontSize: 10.5,
                fontWeight: 900,
              }}
            >
              ✕
            </button>
          </div>
        )}

      <SacredCelebrationOverlay
        celebration={celebration}
        colors={colors}
        onDismiss={() => setCelebration(null)}
      />

      {/* Post-First-Khatm-Action Gentle Reminder Activation Prompt */}
      {showFirstReminderPrompt && (
        <div
          role="dialog"
          aria-modal="false"
          data-testid="first-khatm-reminder-prompt"
          dir={isArabic ? "rtl" : "ltr"}
          style={{
            position: "fixed",
            left: 12,
            right: 12,
            bottom: "calc(18px + env(safe-area-inset-bottom, 0px))",
            zIndex: 112,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 460,
              pointerEvents: "auto",
              borderRadius: 20,
              backgroundColor: colors.cardSurface,
              border: `1.4px solid ${colors.accentEmerald}88`,
              boxShadow:
                "0 18px 42px rgba(0, 0, 0, 0.52), 0 0 0 1px rgba(255,255,255,0.06)",
              padding: "14px 15px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <div
                  style={{
                    fontSize: 14.2,
                    fontWeight: 900,
                    color: colors.textPrimary,
                  }}
                >
                  {isArabic
                    ? "🔔 تقبّل الله! هل تودّ تفعيل تنبيهات الأوراد؟"
                    : "🔔 Masha'Allah! Enable Prayer Wird Reminders?"}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    lineHeight: 1.45,
                    color: colors.textSubtle,
                  }}
                >
                  {isArabic
                    ? "نذكّرك بهدوء بموعد وردك بعد كل صلاة حسب مواقيت مدينتك لتبقى مواظباً على ختمتك."
                    : "Get gentle post-prayer reminders timed to your local prayer schedule so you stay consistent with your Khatm."}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                data-testid="accept-first-reminder-prompt-btn"
                className="qt-tap-btn"
                onClick={async () => {
                  setShowFirstReminderPrompt(false);
                  setState((prev) => ({
                    ...prev,
                    reminderPromptDismissed: true,
                  }));
                  const res = await requestNotificationPermissions();
                  setNotifPermission(res);
                  if (res === "granted") {
                    const alarms = await reschedule48HourNotifications(
                      stateRef.current,
                      (title) => showToast(title)
                    );
                    setQueuedAlarms(alarms);
                    showToast(
                      isArabic
                        ? "تم تفعيل تنبيهات الأوراد بنجاح"
                        : "Prayer Wird reminders activated"
                    );
                  } else if (res === "denied") {
                    showToast(
                      isArabic
                        ? "التنبيهات محظورة من المتصفح — يمكنك تفعيلها من إعدادات الموقع"
                        : "Notifications blocked in browser settings"
                    );
                  }
                }}
                style={{
                  flex: 1,
                  minHeight: 38,
                  borderRadius: 11,
                  background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                  color: "#FFFFFF",
                  fontSize: 12.6,
                  fontWeight: 850,
                }}
              >
                {isArabic ? "تفعيل التنبيهات" : "Enable Reminders"}
              </button>

              <button
                type="button"
                data-testid="dismiss-first-reminder-prompt-btn"
                className="qt-tap-btn"
                onClick={() => {
                  setShowFirstReminderPrompt(false);
                  setState((prev) => ({
                    ...prev,
                    reminderPromptDismissed: true,
                  }));
                }}
                style={{
                  minHeight: 38,
                  padding: "0 13px",
                  borderRadius: 11,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSubtle,
                  fontSize: 12.2,
                  fontWeight: 750,
                }}
              >
                {isArabic ? "ليس الآن" : "Not Now"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && <div className="qt-toast">{toastMsg}</div>}
    </>
  );
};
