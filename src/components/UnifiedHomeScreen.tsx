import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { isEditableEventTarget, useViewportTier } from "../lib/useViewportTier";
import { quranRepo } from "../data/quranRepository";
import type {
  BookmarkEntry,
  LastReadPosition,
  SurahInfo,
} from "../data/quranRepository";
import { toWesternNumerals, type AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import {
  tilawaEngine,
  useTilawaReaderState,
  type TilawaAudioInputMode,
} from "../engine/tilawaWebEngine";
import {
  useMicLongPressHandlers,
  VoiceAudioSourceModal,
  VoiceModeIcon,
} from "./VoiceAudioSourceModal";
import {
  getReciterById,
  useSheikhWordTrackingState,
} from "../engine/sheikhRecitationService";
import {
  HeadphoneReciterIcon,
  SheikhRecitationMiniPlayer,
  SheikhRecitationSheet,
} from "./SheikhRecitationSheet";
import type {
  AppState,
  ComputedDaySchedule,
  HomeSectionTab,
  KhatmTrackId,
  PrayerId,
} from "../types";
import {
  addCairoDays,
  computePagesReadOnDay,
  computeTodayPrayerAllocations,
  formatCairoTime,
  formatPageRange,
  getCairoDateParts,
  PRAYER_META,
  resolveEffectiveTodayGoal,
  resolvePrayerVolumes,
  type NextSlotCountdown,
} from "../lib/prayers";
import { localizeLocationLabel } from "../lib/storage";
import { resolveSafeTimeZone } from "../lib/worldLocations";
import {
  pickNextHeaderMessage,
  type HeaderMessageContext,
} from "../data/headerMessages";
const WorldLocationModal = React.lazy(() =>
  import("./WorldLocationModal").then((m) => ({ default: m.WorldLocationModal }))
);
import {
  CelestialMihrabBackdrop,
  FivePrayerSegmentedRing,
  getPrayerAtmosphereCaption,
  LiveVoiceEqualizer,
  resolveAstronomicalSkyPhase,
} from "./SacredIllustrationsAndVfx";
const TimeSimulatorSidebar = React.lazy(() =>
  import("./TimeSimulatorSidebar").then((m) => ({
    default: m.TimeSimulatorSidebar,
  }))
);
import {
  BellAlarmIcon,
  CalendarPlanIcon,
  CheckCircleIcon,
  FlameStreakIcon,
  HistoryIcon,
  MosqueArchIcon,
  OctagonalVerseMedallion,
  OpenMushafIcon,
  PaletteSwatchIcon,
  PRAYER_VISUALS,
  PinLocationIcon,
  SearchLensIcon,
  SlidersGearIcon,
  SquircleBadge,
  VoiceWaveIcon,
} from "./AppIcons";
import { QuickJumpModal } from "./QuickJumpModal";

export interface DualKhatmTrackBundle {
  track: KhatmTrackId;
  state: AppState;
  todaySchedule: ComputedDaySchedule;
  sevenDays: ComputedDaySchedule[];
  countdown: NextSlotCountdown;
  stats: {
    pagesReadToday: number;
    slotsDoneToday: number;
    effectiveTodayGoal?: number;
    hasTodayGoalOverride?: boolean;
    streakDays: number;
    yesterdayMissedSlots: number;
    projectedFinishDateLabel: string;
    daysRemainingForKhatma: number;
  };
}

export interface DualKhatmOverview {
  activeTrack: KhatmTrackId;
  tilawa: DualKhatmTrackBundle;
  tadabbur: DualKhatmTrackBundle;
}

interface UnifiedHomeScreenProps {
  state: AppState;
  rawState: AppState;
  dualKhatm: DualKhatmOverview;
  onSelectKhatmTrack: (track: KhatmTrackId) => void;
  onUpdatePrayerVolume: (
    track: KhatmTrackId,
    slot: PrayerId | "extra",
    pages: number
  ) => void;
  onApplyVolumeToAllPrayers: (track: KhatmTrackId, pagesEach: number) => void;
  onStartVoiceFromHome: (explicitMode?: TilawaAudioInputMode) => void;
  strings: AppStrings;
  colors: ThemeColors;
  todaySchedule: ComputedDaySchedule;
  sevenDays: ComputedDaySchedule[];
  countdown: NextSlotCountdown;
  pagesReadToday: number;
  slotsDoneToday: number;
  streakDays: number;
  yesterdayMissedSlots: number;
  projectedFinishDateLabel: string;
  daysRemainingForKhatma: number;
  lastRead: LastReadPosition | null;
  bookmarks: BookmarkEntry[];
  effectiveNow: Date;
  simulatedNowMs: number | null;
  simPlaying: boolean;
  simSpeed: number;
  showTimeSim: boolean;
  onToggleTimeSim: () => void;
  onSetSimulatedTime: (nextInstant: Date) => void;
  onToggleSimPlay: () => void;
  onSetSimSpeed: (speed: number) => void;
  onResetSimLive: () => void;
  onReplayOnboarding?: () => void;
  onOpenShortsStudio?: () => void;
  onOpenWirdSlot: (
    pages: number[],
    slotId: PrayerId | "extra",
    track?: KhatmTrackId
  ) => void;
  onToggleSlotDone: (slotId: PrayerId, track?: KhatmTrackId) => void;
  onToggleExtraDone: (track?: KhatmTrackId) => void;
  onLogCustomPages: (params: {
    slotId: PrayerId | "extra" | "external";
    pageCount: number;
    mode?: "set_count" | "add_count";
    track?: KhatmTrackId;
  }) => void;
  onSetTodayGoalOverride: (
    targetPages: number | null,
    track?: KhatmTrackId
  ) => void;
  onUpdateLocation: (loc: AppState["location"]) => void;
  onAdvanceCatchUp: (pagesCount: number, track?: KhatmTrackId) => void;
  onOpenSurah: (surahId: number, initialVerse: number) => void;
  onOpenSurahFromVoice: (surahId: number, initialVerse: number) => void;
  onOpenPage: (page: number) => void;
  onRemoveBookmark: (surahId: number, verseNumber: number) => void;
  onCycleTheme: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onShowToast: (msg: string) => void;
}

type SurahFilterMode = "all" | "meccan" | "medinan" | "bookmarks";

function formatCountdown(totalSec: number, isAr: boolean): string {
  if (totalSec <= 0) return isAr ? "متاح للقراءة الآن" : "Window Open Now";
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return isAr
      ? `بعد ${h} س و ${m} د`
      : `in ${h}h ${String(m).padStart(2, "0")}m`;
  }
  return isAr
    ? `بعد ${m} د و ${s} ث`
    : `in ${m}m ${String(s).padStart(2, "0")}s`;
}

const LiveCountdownText: React.FC<{
  targetTime: Date;
  isAr: boolean;
  simulatedNowMs?: number | null;
}> = React.memo(({ targetTime, isAr, simulatedNowMs = null }) => {
  const [liveSec, setLiveSec] = useState<number>(() =>
    Math.max(0, Math.floor((targetTime.getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    if (simulatedNowMs !== null) return;
    const update = () => {
      setLiveSec(
        Math.max(0, Math.floor((targetTime.getTime() - Date.now()) / 1000))
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [targetTime, simulatedNowMs]);

  const remainingSec =
    simulatedNowMs !== null
      ? Math.max(0, Math.floor((targetTime.getTime() - simulatedNowMs) / 1000))
      : liveSec;

  return <>{formatCountdown(remainingSec, isAr)}</>;
});

const HeaderRotatingDhikr: React.FC<{
  context: HeaderMessageContext;
  colors: ThemeColors;
}> = React.memo(({ context, colors }) => {
  const [current, setCurrent] = useState<{ id: string; text: string; tick: number }>(() => {
    const initial = pickNextHeaderMessage(context, null);
    return { ...initial, tick: 0 };
  });

  // Re-evaluate immediately if language changes or current conditional message becomes ineligible
  useEffect(() => {
    setCurrent((prev) => {
      const picked = pickNextHeaderMessage(context, null);
      // Keep current message if it is still eligible and in the active language; otherwise refresh cleanly
      const refreshed = pickNextHeaderMessage(context, prev.id);
      const next = prev.tick === 0 ? picked : refreshed;
      return { id: next.id, text: next.text, tick: prev.tick + 1 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context.isArabic, context.skyPhase, context.isFriday]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCurrent((prev) => {
        const next = pickNextHeaderMessage(context, prev.id);
        return { id: next.id, text: next.text, tick: prev.tick + 1 };
      });
    }, 6500);
    return () => window.clearInterval(id);
  }, [context]);

  return (
    <div
      data-testid="header-rotating-dhikr"
      data-message-id={current.id}
      style={{
        color: colors.accentGold,
        fontSize: 11.5,
        fontWeight: 700,
        marginTop: 2,
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <span
        key={current.tick}
        className="qt-section-enter"
        style={{
          display: "block",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {current.text}
      </span>
    </div>
  );
});

export const UnifiedHomeScreen: React.FC<UnifiedHomeScreenProps> = React.memo(({
  state,
  rawState: _rawState,
  dualKhatm,
  onSelectKhatmTrack,
  onUpdatePrayerVolume,
  onApplyVolumeToAllPrayers,
  onStartVoiceFromHome,
  strings,
  colors,
  todaySchedule,
  sevenDays,
  countdown,
  pagesReadToday,
  streakDays,
  yesterdayMissedSlots,
  projectedFinishDateLabel,
  daysRemainingForKhatma,
  lastRead,
  bookmarks,
  effectiveNow,
  simulatedNowMs,
  simPlaying,
  simSpeed,
  showTimeSim,
  onToggleTimeSim,
  onSetSimulatedTime,
  onToggleSimPlay,
  onSetSimSpeed,
  onResetSimLive,
  onReplayOnboarding,
  onOpenShortsStudio,
  onOpenWirdSlot,
  onToggleSlotDone,
  onToggleExtraDone,
  onLogCustomPages,
  onSetTodayGoalOverride,
  onUpdateLocation,
  onAdvanceCatchUp,
  onOpenSurah,
  onOpenSurahFromVoice,
  onOpenPage,
  onRemoveBookmark,
  onCycleTheme,
  onOpenHistory,
  onOpenSettings,
  onShowToast,
}) => {
  const { isDesktop, isTablet, isWideDesktop } = useViewportTier();
  const tilawaState = useTilawaReaderState();
  const [activeTab, setActiveTab] = useState<HomeSectionTab>("wird");
  const [searchQuery, setSearchQuery] = useState("");
  const [surahFilter, setSurahFilter] = useState<SurahFilterMode>("all");
  const [tableMode, setTableMode] = useState<"reading" | "adhan">("reading");
  const [dismissedCatchup, setDismissedCatchup] = useState(false);
  const sheikhState = useSheikhWordTrackingState();
  const [showHomeSheikhSheet, setShowHomeSheikhSheet] = useState(false);
  const [showHomeVoiceSourceModal, setShowHomeVoiceSourceModal] = useState(false);
  const [showHomeQuickJump, setShowHomeQuickJump] = useState(false);

  const homeMicPressHandlers = useMicLongPressHandlers(
    () => onStartVoiceFromHome(),
    () => setShowHomeVoiceSourceModal(true)
  );
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [logTargetSlot, setLogTargetSlot] = useState<PrayerId | "extra" | "external">("extra");
  const [logInputMode, setLogInputMode] = useState<"count" | "target_page">("count");
  const [logPagesCount, setLogPagesCount] = useState<number>(4);
  const [logTargetPage, setLogTargetPage] = useState<number>(state.cursorPage);
  const [todayGoalSheetOpen, setTodayGoalSheetOpen] = useState(false);
  const [draftTodayGoal, setDraftTodayGoal] = useState<number>(state.dailyPagesGoal || 20);
  const [showWorldLocationModal, setShowWorldLocationModal] = useState(false);
  const surahSearchInputRef = useRef<HTMLInputElement | null>(null);

  const isAr = strings.isArabic;
  const activeTz = useMemo(
    () => resolveSafeTimeZone(state.location.tz),
    [state.location.tz]
  );

  useEffect(() => {
    void tilawaEngine.refreshModelStatus();
  }, []);

  // Desktop keyboard navigation & command shortcuts on Home
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[data-testid="first-time-onboarding-modal"]')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowHomeQuickJump((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        if (showHomeQuickJump) {
          setShowHomeQuickJump(false);
          return;
        }
        if (todayGoalSheetOpen) {
          setTodayGoalSheetOpen(false);
          return;
        }
        if (logSheetOpen) {
          setLogSheetOpen(false);
          return;
        }
        if (showWorldLocationModal) {
          setShowWorldLocationModal(false);
          return;
        }
        if (showHomeSheikhSheet) {
          setShowHomeSheikhSheet(false);
          return;
        }
        if (showTimeSim) {
          onToggleTimeSim();
          return;
        }
      }
      if (isEditableEventTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === "1") {
        setActiveTab("wird");
      } else if (e.key === "2") {
        setActiveTab("surahs");
      } else if (e.key === "3") {
        setActiveTab("schedule");
      } else if (e.key === "/") {
        e.preventDefault();
        setActiveTab("surahs");
        window.setTimeout(() => surahSearchInputRef.current?.focus(), 30);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showHomeQuickJump,
    todayGoalSheetOpen,
    logSheetOpen,
    showWorldLocationModal,
    showHomeSheikhSheet,
    showTimeSim,
    onToggleTimeSim,
  ]);

  // Direct voice recitation recognition from Home
  useEffect(() => {
    if (!tilawaState.isListening || !tilawaState.isFreeMode) return;
    const pos = tilawaState.activeWord;
    if (!pos) return;
    if (
      pos.surah >= 1 &&
      pos.surah <= 114 &&
      pos.ayah > 0 &&
      (tilawaState.trackingState === "locked" || pos.confidence >= 0.45)
    ) {
      onOpenSurahFromVoice(pos.surah, pos.ayah);
    }
  }, [
    tilawaState.activeWord,
    tilawaState.trackingState,
    tilawaState.isListening,
    tilawaState.isFreeMode,
    onOpenSurahFromVoice,
  ]);

  const isDirectActive =
    tilawaState.isFreeMode &&
    (tilawaState.isListening || tilawaState.isInitializing);
  const activeTrack = dualKhatm.activeTrack;

  const openCustomLogSheet = (
    slot: PrayerId | "extra" | "external",
    initialCount?: number
  ) => {
    let suggested = initialCount;
    if (!suggested || suggested < 1) {
      if (slot === "extra") {
        const savedLen = todaySchedule.extraSlot.assignedPages?.length ?? 0;
        suggested =
          todaySchedule.extraSlot.done && savedLen > 0
            ? savedLen
            : Math.max(1, todaySchedule.extraSlot.volumePages || 4);
      } else if (slot === "external") {
        suggested = 4;
      } else {
        const found = todaySchedule.slots.find((s) => s.id === slot);
        suggested = Math.max(
          1,
          found?.assignedPages.length || found?.basePageCount || 4
        );
      }
    }
    setLogTargetSlot(slot);
    setLogInputMode("count");
    setLogPagesCount(suggested);
    setLogTargetPage(((state.cursorPage - 1 + suggested - 1) % 604) + 1);
    setLogSheetOpen(true);
  };

  const isFriday = useMemo(() => {
    try {
      return (
        new Intl.DateTimeFormat("en-US", {
          timeZone: activeTz,
          weekday: "short",
        }).format(effectiveNow) === "Fri"
      );
    } catch {
      return effectiveNow.getDay() === 5;
    }
  }, [activeTz, effectiveNow]);

  // Compute exact 30-Juz start/end pages directly from King Fahd Mushaf dataset
  const juzBoundaries = useMemo(() => {
    const startMap = new Map<number, number>();
    const endMap = new Map<number, number>();
    for (const v of quranRepo.allVerses) {
      if (!startMap.has(v.juz) || v.page < (startMap.get(v.juz) ?? 999)) {
        startMap.set(v.juz, v.page);
      }
      if (!endMap.has(v.juz) || v.page > (endMap.get(v.juz) ?? 0)) {
        endMap.set(v.juz, v.page);
      }
    }
    return Array.from({ length: 30 }, (_, idx) => {
      const juz = idx + 1;
      const fallbackStart = idx === 0 ? 1 : idx * 20 + 2;
      const startPage = startMap.get(juz) ?? fallbackStart;
      const endPage = endMap.get(juz) ?? Math.min(604, startPage + 19);
      return { juz, startPage, endPage };
    });
  }, [quranRepo.allVerses.length]);

  const matchingSurahs = useMemo(() => {
    const base = quranRepo.searchSurahs(searchQuery);
    if (surahFilter === "meccan") return base.filter((s) => s.isMeccan);
    if (surahFilter === "medinan") return base.filter((s) => !s.isMeccan);
    return base;
  }, [searchQuery, surahFilter]);

  const matchingVerses = useMemo(
    () => (searchQuery.trim() ? quranRepo.searchVerses(searchQuery, 80) : []),
    [searchQuery]
  );

  const baseGoalPages = state.dailyPagesGoal || 20;
  const todayGoalInfo = useMemo(
    () => resolveEffectiveTodayGoal(state, todaySchedule.dateKey),
    [state, todaySchedule.dateKey]
  );
  const goalPages = todayGoalInfo.effectiveDailyGoal;

  const openTodayGoalAdjuster = () => {
    setDraftTodayGoal(todayGoalInfo.effectiveDailyGoal);
    setTodayGoalSheetOpen(true);
  };
  const mushafPct = Math.min(
    100,
    Math.round(((state.cursorPage - 1) / 604) * 100)
  );
  const currentJuz = useMemo(() => {
    const found = juzBoundaries.find(
      (jb) =>
        state.cursorPage >= jb.startPage && state.cursorPage <= jb.endPage
    );
    return found
      ? found.juz
      : Math.min(30, Math.floor((state.cursorPage - 1) / 20) + 1);
  }, [juzBoundaries, state.cursorPage]);

  const completedPrayersMap = useMemo(() => {
    const rec: Record<PrayerId, boolean> = {
      fajr: false,
      dhuhr: false,
      asr: false,
      maghrib: false,
      isha: false,
    };
    for (const s of todaySchedule.slots) {
      rec[s.id] = Boolean(s.done || s.coveredByExtra || s.scheduledRest);
    }
    return rec;
  }, [todaySchedule.slots]);

  const skyPhase = useMemo(
    () =>
      resolveAstronomicalSkyPhase(
        effectiveNow,
        todaySchedule,
        countdown.slotId,
        activeTz
      ),
    [effectiveNow, todaySchedule, countdown.slotId, activeTz]
  );

  const last7Heatmap = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = addCairoDays(effectiveNow, i - 6, activeTz);
      const parts = getCairoDateParts(d, activeTz);
      const weekday = new Intl.DateTimeFormat(
        isAr ? "ar-EG-u-nu-latn" : "en-US",
        {
          timeZone: activeTz,
          weekday: "narrow",
        }
      ).format(d);
      const count = state.completedSlots[parts.dateKey]?.length ?? 0;
      return {
        dateKey: parts.dateKey,
        dayNum: parts.day,
        weekday,
        count,
        isToday: i === 6,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.completedSlots, isAr, todaySchedule.dateKey, activeTz]);

  const nextVisual = PRAYER_VISUALS[countdown.slotId] ?? PRAYER_VISUALS.fajr;

  const localizedHeaderDate = useMemo(() => {
    if (!isAr) {
      return `${todaySchedule.weekdayShort}, ${todaySchedule.dateLabel}${
        todaySchedule.hijriLabel ? ` • ${todaySchedule.hijriLabel}` : ""
      }`;
    }
    const greg = toWesternNumerals(
      new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
        timeZone: activeTz,
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(effectiveNow)
    );
    let hijri = "";
    try {
      hijri = toWesternNumerals(
        new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", {
          timeZone: activeTz,
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(effectiveNow)
      );
    } catch {
      hijri = todaySchedule.hijriLabel;
    }
    return hijri ? `${greg} • ${hijri}` : greg;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAr, todaySchedule, activeTz]);

  const localizedCountdownLabel = useMemo(() => {
    if (!isAr) return countdown.label;
    const slotNamesAr: Record<string, string> = {
      fajr: "ورد الفجر",
      dhuhr: "ورد الظهر",
      asr: "ورد العصر",
      maghrib: "ورد المغرب",
      isha: "ورد العشاء",
      extra: "ورد السَّحَر",
    };
    const base = slotNamesAr[countdown.slotId] ?? countdown.label;
    return countdown.label.includes("Tomorrow") ? `${base} (غداً)` : base;
  }, [isAr, countdown.slotId, countdown.label]);

  const localizedCountdownSublabel = useMemo(() => {
    if (!isAr) {
      return countdown.sublabel.replace(
        /(?:Locked at\s*)?Fajr\s*-\s*(\d+)\s*m(?:in)?/i,
        "Before Fajr"
      );
    }
    return toWesternNumerals(
      countdown.sublabel
        .replace(/Tomorrow\s*•\s*/i, "غداً • ")
        .replace(/Adhan\s+(.+)/i, "الأذان $1")
        .replace(/(?:Locked at\s*)?Fajr\s*-\s*(\d+)\s*m(?:in)?/i, "قبل الفجر")
    );
  }, [isAr, countdown.sublabel]);

  const localHourNow = useMemo(
    () => getCairoDateParts(effectiveNow, activeTz).hour,
    [effectiveNow, activeTz]
  );

  const headerMessageContext = useMemo((): HeaderMessageContext => {
    const priorPages: number[] = [];
    for (let i = 1; i <= 14; i++) {
      const dKey = getCairoDateParts(
        addCairoDays(effectiveNow, -i, activeTz),
        activeTz
      ).dateKey;
      const p = computePagesReadOnDay(state, dKey);
      if (p > 0) {
        priorPages.push(p);
      }
    }
    const priorActiveDaysCount = priorPages.length;
    const priorDaysBeatenCount = priorPages.filter(
      (p) => pagesReadToday > p
    ).length;
    const priorAveragePages =
      priorActiveDaysCount > 0
        ? priorPages.reduce((acc, v) => acc + v, 0) / priorActiveDaysCount
        : 0;

    return {
      isArabic: isAr,
      skyPhase,
      localHour: localHourNow,
      isFriday,
      cursorPage: state.cursorPage,
      daysRemainingForKhatma,
      pagesReadToday,
      effectiveDailyGoal: goalPages,
      streakDays,
      priorActiveDaysCount,
      priorDaysBeatenCount,
      priorAveragePages,
    };
  }, [
    isAr,
    skyPhase,
    localHourNow,
    isFriday,
    state,
    effectiveNow,
    activeTz,
    daysRemainingForKhatma,
    pagesReadToday,
    goalPages,
    streakDays,
  ]);

  const localizedLocation = useMemo(
    () =>
      localizeLocationLabel(
        state.location.label,
        isAr,
        state.location.country
      ),
    [state.location.label, state.location.country, isAr]
  );

  const formatRangeLocalized = (pages: number[], scheduledRest = false) => {
    if (!pages.length) {
      if (scheduledRest) {
        return isAr ? "راحة مجدولة (0 ص)" : "Scheduled rest (0p)";
      }
      return isAr ? "0 ص (مُغطّى بالزيادة)" : "0p (Covered by extra)";
    }
    const first = pages[0] ?? 1;
    const last = pages[pages.length - 1] ?? first;
    if (pages.length === 1 || first === last) {
      return isAr ? `ص ${strings.formatNumber(first)}` : `p. ${first}`;
    }
    return isAr
      ? `ص ${strings.formatNumber(first)}–${strings.formatNumber(last)}`
      : formatPageRange(pages);
  };

  const renderDualKhatmSwitcher = (stacked = false) => {
    const tracks: Array<{
      id: KhatmTrackId;
      icon: string;
      titleAr: string;
      titleEn: string;
      accent: string;
      bundle: DualKhatmTrackBundle;
    }> = [
      {
        id: "tilawa",
        icon: "📖",
        titleAr: "ختمة التلاوة",
        titleEn: "Khatm Tilawa",
        accent: colors.accentEmerald,
        bundle: dualKhatm.tilawa,
      },
      {
        id: "tadabbur",
        icon: "🌱",
        titleAr: "ختمة التدبر",
        titleEn: "Khatm Tadabbur",
        accent: colors.accentGold,
        bundle: dualKhatm.tadabbur,
      },
    ];

    return (
      <div
        role="tablist"
        aria-label={isAr ? "مسارا الختمة" : "Dual Khatm Tracks"}
        style={{
          display: "grid",
          gridTemplateColumns: stacked ? "1fr" : "1fr 1fr",
          gap: 6,
          padding: 4,
          borderRadius: 15,
          backgroundColor: colors.cardSurface,
          border: `1px solid ${colors.cardBorder}`,
        }}
      >
        {tracks.map((tr) => {
          const selected = activeTrack === tr.id;
          const cursor = tr.bundle.state.cursorPage;
          return (
            <button
              key={tr.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-khatm-track={tr.id}
              onClick={() => onSelectKhatmTrack(tr.id)}
              className="qt-tap-btn tnum"
              style={{
                borderRadius: 11,
                minHeight: 38,
                padding: "6px 10px",
                backgroundColor: selected ? `${tr.accent}20` : "transparent",
                border: `1px solid ${selected ? `${tr.accent}88` : "transparent"}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
              }}
            >
              <span
                style={{
                  fontSize: 12.6,
                  fontWeight: selected ? 850 : 750,
                  color: selected ? tr.accent : colors.textPrimary,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                <span>{tr.icon}</span>
                <span>{isAr ? tr.titleAr : tr.titleEn}</span>
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: selected ? tr.accent : colors.textSubtle,
                  flexShrink: 0,
                }}
              >
                {isAr ? `ص ${cursor}` : `p.${cursor}`}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const navDestinations = [
    {
      id: "wird" as const,
      label: isAr ? "أوراد اليوم" : "Daily Wird",
      desc: isAr ? "المواقيت والورد القادم" : "Today's prayers & next wird",
      kbd: "1",
      icon: <MosqueArchIcon size={17} />, 
    },
    {
      id: "surahs" as const,
      label: isAr ? "المصحف (114)" : "Mushaf (114)",
      desc: isAr ? "فهرس السور والأجزاء والبحث" : "114 Surahs, 30 Juz & search",
      kbd: "2",
      icon: <OpenMushafIcon size={17} />,
    },
    {
      id: "schedule" as const,
      label: isAr ? "خطة الختمة" : "Khatma Plan",
      desc: isAr ? "خريطة الـ 30 جزءاً و7 أيام" : "30-Juz mosaic & 7-day table",
      kbd: "3",
      icon: <CalendarPlanIcon size={17} />,
    },
  ];

  const doneSlotsCount = useMemo(
    () =>
      todaySchedule.slots.filter(
        (s) => s.done || s.coveredByExtra || s.scheduledRest
      ).length,
    [todaySchedule.slots]
  );

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        height: "100dvh",
        width: "100%",
        backgroundColor: colors.background,
        display: "flex",
        justifyContent: isDesktop ? "stretch" : "center",
        overflow: "hidden",
      }}
    >
      {/* PERSISTENT DESKTOP SANCTUARY SIDEBAR RAIL (>= 1040px) */}
      {isDesktop && (
        <aside
          aria-label={isAr ? "التنقل الرئيسي" : "Primary Sanctuary Navigation"}
          data-testid="desktop-sanctuary-rail"
          style={{
            width: isWideDesktop ? 284 : 262,
            flexShrink: 0,
            height: "100%",
            backgroundColor: colors.cardSurface,
            borderInlineEnd: `1px solid ${colors.cardBorder}`,
            display: "flex",
            flexDirection: "column",
            padding: "18px 14px 16px",
            gap: 14,
            overflowY: "auto",
            zIndex: 28,
          }}
        >
          {/* 1. Sanctuary Emblem & Rotating Wisdom */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 11,
              padding: "2px 4px 12px",
              borderBottom: `1px solid ${colors.cardBorder}`,
            }}
          >
            <img
              src="/assets/khatma-icon.png"
              alt={isAr ? "شعار ختمة" : "Khatma App Emblem"}
              width={44}
              height={44}
              draggable={false}
              style={{
                width: 44,
                height: 44,
                objectFit: "contain",
                pointerEvents: "none",
                userSelect: "none",
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  color: colors.textPrimary,
                  fontSize: 16,
                  fontWeight: 900,
                  lineHeight: 1.2,
                  letterSpacing: "-0.01em",
                }}
              >
                {isAr ? "محراب التلاوة والورد" : "Quran & Prayer Wird"}
              </div>
              <HeaderRotatingDhikr
                context={headerMessageContext}
                colors={colors}
              />
            </div>
          </div>

          {/* 2. Dual Khatm Track Switcher Cards */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              style={{
                fontSize: 10.6,
                fontWeight: 850,
                color: colors.textSubtle,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                padding: "0 4px",
              }}
            >
              {isAr ? "مسار الختمة النشط" : "Active Khatm Track"}
            </div>
            {renderDualKhatmSwitcher(true)}
          </div>

          {/* 3. Primary Workspace Navigation */}
          <nav
            aria-label={isAr ? "أقسام التطبيق" : "Home sections"}
            style={{ display: "flex", flexDirection: "column", gap: 5 }}
          >
            <div
              style={{
                fontSize: 10.6,
                fontWeight: 850,
                color: colors.textSubtle,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                padding: "2px 4px 0",
              }}
            >
              {isAr ? "مساحات العمل" : "Workspace"}
            </div>
            {navDestinations.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? "page" : undefined}
                  className="qt-tap-btn qt-nav-rail-btn"
                  style={{
                    width: "100%",
                    borderRadius: 14,
                    padding: "10px 12px",
                    backgroundColor: active
                      ? `${colors.accentEmerald}20`
                      : "transparent",
                    border: `1.2px solid ${
                      active ? `${colors.accentEmerald}77` : "transparent"
                    }`,
                    color: active ? colors.accentEmerald : colors.textPrimary,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    textAlign: "start",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        backgroundColor: active
                          ? `${colors.accentEmerald}28`
                          : colors.pillBackground,
                        border: `1px solid ${
                          active ? `${colors.accentEmerald}66` : colors.pillBorder
                        }`,
                        color: active ? colors.accentEmerald : colors.textSubtle,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {tab.icon}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13.4,
                          fontWeight: active ? 850 : 750,
                          color: active
                            ? colors.accentEmerald
                            : colors.textPrimary,
                        }}
                      >
                        {tab.label}
                      </div>
                      <div
                        style={{
                          fontSize: 10.8,
                          color: colors.textSubtle,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {tab.desc}
                      </div>
                    </div>
                  </div>
                  <span className="qt-kbd">{tab.kbd}</span>
                </button>
              );
            })}
          </nav>

          {/* 4. Quick Jump Command Trigger (Ctrl+K) */}
          <button
            type="button"
            data-testid="desktop-quick-jump-btn"
            onClick={() => setShowHomeQuickJump(true)}
            className="qt-tap-btn qt-nav-rail-btn"
            style={{
              width: "100%",
              minHeight: 40,
              borderRadius: 13,
              padding: "0 12px",
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textSubtle,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              fontSize: 12.2,
              fontWeight: 750,
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                minWidth: 0,
              }}
            >
              <span style={{ color: colors.accentGold, display: "inline-flex" }}>
                <SearchLensIcon size={15} />
              </span>
              <span
                style={{
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isAr ? "انتقال سريع..." : "Quick Jump..."}
              </span>
            </span>
            <span className="qt-kbd">Ctrl K</span>
          </button>

          <div style={{ flex: 1 }} />

          {/* 5. Docked Home Sheikh Mini-Player when active */}
          {(sheikhState.isPlaying ||
            sheikhState.isPaused ||
            sheikhState.isLoadingAudio) && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <SheikhRecitationMiniPlayer
                currentReaderSurahId={
                  sheikhState.currentSurahId ??
                  quranRepo.getFirstVerseForPage(
                    countdown.pages[0] ?? state.cursorPage
                  ).surahId
                }
                currentReaderAyah={
                  sheikhState.currentAyah ??
                  quranRepo.getFirstVerseForPage(
                    countdown.pages[0] ?? state.cursorPage
                  ).verseNumber
                }
                strings={strings}
                colors={colors}
                onOpenSheet={() => setShowHomeSheikhSheet(true)}
                onShowToast={onShowToast}
              />
              {sheikhState.currentSurahId !== null && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenSurah(
                      sheikhState.currentSurahId ?? 1,
                      sheikhState.currentAyah ?? 1
                    )
                  }
                  className="qt-tap-btn"
                  style={{
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: 10,
                    backgroundColor: `${colors.accentEmerald}22`,
                    border: `1px solid ${colors.accentEmerald}77`,
                    color: colors.accentEmerald,
                    fontSize: 11.4,
                    fontWeight: 850,
                  }}
                >
                  {isAr
                    ? "📖 متابعة التظليل في المصحف"
                    : "📖 Follow Highlight in Reader"}
                </button>
              )}
            </div>
          )}

          {/* 6. Direct Studio & Utility Shortcuts */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 5,
              paddingTop: 10,
              borderTop: `1px solid ${colors.cardBorder}`,
            }}
          >
            <button
              type="button"
              onClick={onOpenHistory}
              className="qt-tap-btn qt-nav-rail-btn"
              style={{
                width: "100%",
                minHeight: 37,
                borderRadius: 11,
                padding: "0 10px",
                backgroundColor: "transparent",
                border: "1px solid transparent",
                color: colors.textPrimary,
                fontSize: 12.4,
                fontWeight: 750,
                display: "flex",
                alignItems: "center",
                gap: 9,
                textAlign: "start",
              }}
            >
              <span style={{ color: colors.accentEmerald, display: "inline-flex" }}>
                <HistoryIcon size={16} />
              </span>
              <span>{strings.historyTitle}</span>
            </button>

            {onOpenShortsStudio && (
              <button
                type="button"
                data-testid="desktop-open-shorts-studio-btn"
                onClick={onOpenShortsStudio}
                className="qt-tap-btn qt-nav-rail-btn"
                style={{
                  width: "100%",
                  minHeight: 37,
                  borderRadius: 11,
                  padding: "0 10px",
                  backgroundColor: "transparent",
                  border: "1px solid transparent",
                  color: colors.textPrimary,
                  fontSize: 12.4,
                  fontWeight: 750,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  textAlign: "start",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                  <span style={{ fontSize: 14 }}>🎬</span>
                  <span>
                    {isAr ? "استوديو مقاطع التلاوة" : "Recitation Shorts Studio"}
                  </span>
                </span>
                <span
                  style={{
                    fontSize: 9.8,
                    fontWeight: 850,
                    padding: "1px 6px",
                    borderRadius: 999,
                    backgroundColor: `${colors.accentGold}22`,
                    color: colors.accentGold,
                  }}
                >
                  MP4
                </span>
              </button>
            )}

            <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
              <button
                type="button"
                onClick={onCycleTheme}
                className="qt-tap-btn qt-nav-rail-btn"
                title={isAr ? "تبديل سمة المظهر" : "Cycle reading theme"}
                style={{
                  flex: 1,
                  minHeight: 36,
                  borderRadius: 11,
                  padding: "0 10px",
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 11.8,
                  fontWeight: 750,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <PaletteSwatchIcon size={14} />
                <span>{isAr ? "المظهر" : "Theme"}</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="qt-tap-btn qt-nav-rail-btn"
                style={{
                  flex: 1.15,
                  minHeight: 36,
                  borderRadius: 11,
                  padding: "0 10px",
                  backgroundColor: `${colors.accentEmerald}1c`,
                  border: `1px solid ${colors.accentEmerald}55`,
                  color: colors.accentEmerald,
                  fontSize: 11.8,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <SlidersGearIcon size={14} />
                <span>{isAr ? "الإعدادات" : "Settings"}</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      <div
        style={{
          position: "relative",
          flex: isDesktop ? 1 : undefined,
          minWidth: 0,
          width: "100%",
          maxWidth: isDesktop ? "100%" : isTablet ? 760 : 640,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* 1. Compact Illuminated Sticky App / Workspace Header */}
        <header
          className="qt-glass-header"
          style={{
            padding: isDesktop
              ? "12px 28px"
              : "calc(10px + env(safe-area-inset-top, 0px)) 15px 10px 15px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            borderBottom: `1px solid ${colors.cardBorder}`,
            backgroundColor: `${colors.background}f0`,
            flexShrink: 0,
            zIndex: 25,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minWidth: 0,
            }}
          >
            {!isDesktop && (
              <img
                src="/assets/khatma-icon.png"
                alt={isAr ? "شعار ختمة" : "Khatma App Emblem"}
                width={40}
                height={40}
                draggable={false}
                style={{
                  width: 40,
                  height: 40,
                  objectFit: "contain",
                  pointerEvents: "none",
                  userSelect: "none",
                  flexShrink: 0,
                }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  color: colors.textPrimary,
                  fontSize: isDesktop ? 19 : 16.5,
                  fontWeight: 900,
                  lineHeight: 1.2,
                  letterSpacing: "-0.01em",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {activeTab === "surahs"
                  ? isAr
                    ? "فهرس المصحف الشريف"
                    : "Noble Mushaf Index"
                  : activeTab === "schedule"
                    ? isAr
                      ? "رحلة الختمة والمواقيت"
                      : "Khatma Journey & Schedule"
                    : isAr
                      ? "محراب التلاوة والورد"
                      : "Quran & Prayer Wird"}
              </div>
              {isDesktop ? (
                <div
                  className="tnum"
                  style={{
                    fontSize: 12,
                    color: colors.textSubtle,
                    marginTop: 2,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span>{localizedHeaderDate}</span>
                  <span>•</span>
                  <span style={{ color: colors.accentEmerald, fontWeight: 750 }}>
                    {isAr
                      ? `${doneSlotsCount}/5 صلوات مكتملة اليوم (${pagesReadToday}/${goalPages} ص)`
                      : `${doneSlotsCount}/5 prayers done today (${pagesReadToday}/${goalPages}p)`}
                  </span>
                </div>
              ) : (
                <HeaderRotatingDhikr
                  context={headerMessageContext}
                  colors={colors}
                />
              )}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: isDesktop ? 8 : 6,
              flexShrink: 0,
            }}
          >
            {isDesktop && activeTab !== "wird" && (
              <button
                type="button"
                onClick={() => setShowWorldLocationModal(true)}
                className="qt-tap-btn"
                style={{
                  height: 36,
                  padding: "0 12px",
                  borderRadius: 11,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12,
                  fontWeight: 750,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span style={{ color: colors.accentEmerald, display: "inline-flex" }}>
                  <PinLocationIcon size={13} />
                </span>
                <span>{localizedLocation}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="top-time-sim-btn"
              onClick={onToggleTimeSim}
              className="qt-tap-btn"
              title={
                simulatedNowMs !== null
                  ? `${isAr ? "محاكاة: " : "SIM: "}${toWesternNumerals(
                      formatCairoTime(effectiveNow, false, activeTz)
                    )}`
                  : isAr
                    ? "محاكي الوقت والخط الزمني"
                    : "Time-of-Day Timeline Simulator"
              }
              aria-label={isAr ? "محاكي الوقت" : "Time Simulator"}
              style={{
                position: "relative",
                width: isDesktop ? "auto" : 38,
                height: 38,
                padding: isDesktop ? "0 12px" : 0,
                gap: 6,
                borderRadius: 12,
                backgroundColor:
                  showTimeSim || simulatedNowMs !== null
                    ? `${colors.accentGold}26`
                    : colors.pillBackground,
                border: `1px solid ${
                  showTimeSim || simulatedNowMs !== null
                    ? colors.accentGold
                    : colors.pillBorder
                }`,
                color:
                  showTimeSim || simulatedNowMs !== null
                    ? colors.accentGold
                    : colors.textPrimary,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15.5 14" />
              </svg>
              {isDesktop && (
                <span className="tnum">
                  {simulatedNowMs !== null
                    ? toWesternNumerals(
                        formatCairoTime(effectiveNow, false, activeTz)
                      )
                    : isAr
                      ? "محاكي الوقت"
                      : "Time Sim"}
                </span>
              )}
              {simulatedNowMs !== null && (
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    top: -2,
                    insetInlineEnd: -2,
                    width: 9,
                    height: 9,
                    borderRadius: "50%",
                    backgroundColor: colors.accentGold,
                    border: `2px solid ${colors.background}`,
                    boxShadow: `0 0 8px ${colors.accentGold}`,
                  }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="qt-tap-btn"
              title={strings.settingsTitle}
              aria-label={strings.settingsTitle}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: `${colors.accentEmerald}1e`,
                border: `1px solid ${colors.accentEmerald}55`,
                color: colors.accentEmerald,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SlidersGearIcon size={18} />
            </button>
          </div>
        </header>

        {/* 2. Dedicated Full-Viewport Scroll Canvas per Section */}
        <main
          style={{
            flex: 1,
            overflowY: "auto",
            padding: isDesktop
              ? "22px 28px 36px"
              : "12px 14px calc(92px + env(safe-area-inset-bottom, 0px)) 14px",
            display: "flex",
            flexDirection: "column",
            gap: isDesktop ? 18 : 12,
          }}
        >
          {/* ================= SECTION 1: DAILY PRAYER WIRD SANCTUARY ================= */}
          {activeTab === "wird" && (
            <div
              className="qt-section-enter"
              style={{
                width: "100%",
                maxWidth: isDesktop ? 1320 : "100%",
                margin: isDesktop ? "0 auto" : undefined,
                display: isDesktop ? "grid" : "flex",
                flexDirection: "column",
                gridTemplateColumns: isDesktop
                  ? isWideDesktop
                    ? "minmax(430px, 476px) minmax(0, 1fr)"
                    : "minmax(384px, 430px) minmax(0, 1fr)"
                  : undefined,
                gap: isDesktop ? 24 : 12,
                alignItems: isDesktop ? "start" : undefined,
              }}
            >
              {/* START COLUMN ON DESKTOP: Sticky Gouache Hero + Resume + Khatm Snapshot */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: isDesktop ? 14 : 12,
                  position: isDesktop ? "sticky" : undefined,
                  top: isDesktop ? 4 : undefined,
                  minWidth: 0,
                }}
              >
              {/* Dual Khatm Track Switcher (shown inline on mobile/tablet; in sidebar on desktop) */}
              {!isDesktop && renderDualKhatmSwitcher()}

              {/* Editorial Gouache Sanctuary Hero Card with Asymmetric Scenic White Space */}
              <section
                className="qt-sacred-card"
                style={{
                  position: "relative",
                  borderRadius: 26,
                  overflow: "hidden",
                  border: `1.2px solid ${
                    colors.isDark
                      ? "rgba(246, 195, 84, 0.34)"
                      : "rgba(39, 89, 150, 0.22)"
                  }`,
                  padding: "20px 20px 18px",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: colors.isDark
                    ? "0 18px 42px rgba(2, 6, 20, 0.56), inset 0 1px 0 rgba(255, 246, 214, 0.12)"
                    : "0 14px 32px rgba(20, 46, 82, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
                }}
              >
                <CelestialMihrabBackdrop
                  phase={skyPhase}
                  isDark={colors.isDark}
                  isArabic={isAr}
                  currentTime={effectiveNow}
                  schedule={todaySchedule}
                  timeZone={activeTz}
                />

                {/* 1. Top Metadata Row (Date + Location in Card + Streak) */}
                <div
                  style={{
                    position: "relative",
                    zIndex: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      minWidth: 0,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "4px 10px",
                        borderRadius: 999,
                        backgroundColor: colors.isDark
                          ? "rgba(4, 11, 26, 0.76)"
                          : "rgba(255, 253, 248, 0.90)",
                        border: `1px solid ${
                          colors.isDark
                            ? "rgba(255, 255, 255, 0.14)"
                            : "rgba(27, 66, 117, 0.15)"
                        }`,
                        fontSize: 11,
                        fontWeight: 700,
                        color: colors.textPrimary,
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          color: colors.accentEmerald,
                          display: "inline-flex",
                          flexShrink: 0,
                        }}
                      >
                        <CalendarPlanIcon size={12} />
                      </span>
                      <span
                        style={{
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {localizedHeaderDate}
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid="hero-card-location"
                      onClick={() => setShowWorldLocationModal(true)}
                      className="qt-tap-btn"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "4px 10px",
                        borderRadius: 999,
                        backgroundColor: colors.isDark
                          ? "rgba(4, 11, 26, 0.76)"
                          : "rgba(255, 253, 248, 0.90)",
                        border: `1px solid ${
                          colors.isDark
                            ? "rgba(255, 255, 255, 0.14)"
                            : "rgba(27, 66, 117, 0.15)"
                        }`,
                        fontSize: 11,
                        fontWeight: 750,
                        color: colors.textPrimary,
                      }}
                    >
                      <span
                        style={{
                          color: colors.accentEmerald,
                          display: "inline-flex",
                          flexShrink: 0,
                        }}
                      >
                        <PinLocationIcon size={11} />
                      </span>
                      <span>{localizedLocation}</span>
                    </button>
                  </div>

                  {streakDays > 0 && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "4px 10px",
                        borderRadius: 999,
                        backgroundColor: colors.isDark
                          ? "rgba(6, 14, 34, 0.78)"
                          : "rgba(255, 250, 238, 0.92)",
                        border: `1px solid ${
                          colors.isDark
                            ? "rgba(246, 195, 84, 0.45)"
                            : `${colors.accentGold}55`
                        }`,
                        fontSize: 11,
                        fontWeight: 800,
                        color: colors.isDark ? "#FCE397" : colors.accentGold,
                        flexShrink: 0,
                      }}
                    >
                      <FlameStreakIcon size={12} />
                      <span className="tnum">
                        {isAr
                          ? `${strings.formatNumber(streakDays)} يوم`
                          : `${streakDays}d`}
                      </span>
                    </div>
                  )}
                </div>

                {/* 2. Open Scenic Sanctuary Copy Block (Zero Opaque Box Hiding the Riwaq Illustration & Animations) */}
                <div
                  style={{
                    position: "relative",
                    zIndex: 1,
                    marginTop: 22,
                    marginBottom: 18,
                    maxWidth: "min(100%, 340px)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    textShadow: colors.isDark
                      ? "0 2px 12px rgba(2, 8, 24, 0.85), 0 1px 3px rgba(2, 8, 24, 0.92)"
                      : "0 1px 8px rgba(255, 253, 247, 0.92)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <FivePrayerSegmentedRing
                      completedPrayers={completedPrayersMap}
                      activePrayerId={countdown.slotId}
                      pagesReadToday={pagesReadToday}
                      dailyPagesGoal={goalPages}
                      colors={colors}
                      size={68}
                      testId="hero-counter-ring-btn"
                      onClick={openTodayGoalAdjuster}
                      ariaLabel={
                        isAr
                          ? `تعديل هدف وأوراد اليوم (${pagesReadToday} من ${goalPages} صفحة)`
                          : `Adjust today's target & wirds (${pagesReadToday} of ${goalPages} pages)`
                      }
                    />

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          color: colors.isDark ? "#FCE08D" : colors.accentGold,
                          fontSize: 11.4,
                          fontWeight: 800,
                        }}
                      >
                        {nextVisual.renderIcon(12)}
                        <span>{getPrayerAtmosphereCaption(skyPhase, isAr)}</span>
                      </div>

                      <div
                        style={{
                          fontSize: "clamp(17px, 4.8vw, 20px)",
                          fontWeight: 900,
                          color: colors.textPrimary,
                          lineHeight: 1.18,
                          marginTop: 2,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {localizedCountdownLabel}
                      </div>

                      <div
                        className="tnum"
                        style={{
                          fontSize: "clamp(18.5px, 5vw, 21.5px)",
                          fontWeight: 900,
                          color: colors.accentEmerald,
                          lineHeight: 1.22,
                          marginTop: 2,
                        }}
                      >
                        <LiveCountdownText
                          targetTime={countdown.targetTime}
                          isAr={isAr}
                          simulatedNowMs={simulatedNowMs}
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    className="tnum"
                    style={{
                      fontSize: 11.5,
                      color: colors.isDark
                        ? "rgba(232, 240, 252, 0.90)"
                        : colors.textSubtle,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      flexWrap: "wrap",
                    }}
                  >
                    <BellAlarmIcon size={12} />
                    <span>
                      {localizedCountdownSublabel} •{" "}
                      {isAr ? "الورد " : "Wird "}
                      <strong style={{ color: colors.textPrimary }}>
                        {formatCairoTime(countdown.targetTime, false, activeTz)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* 3. Compact Inline-Start Footer: Tight Start Wird Button + Mic & Headset Icons Only */}
                <div
                  style={{
                    position: "relative",
                    zIndex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "inline-flex",
                      maxWidth: "100%",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {(() => {
                      const firstUnreadSlot =
                        countdown.slotId === "extra"
                          ? null
                          : todaySchedule.slots.find(
                              (s) =>
                                !s.done &&
                                !s.coveredByExtra &&
                                !s.scheduledRest &&
                                s.assignedPages.length > 0
                            ) ?? null;
                      const startPages = firstUnreadSlot
                        ? firstUnreadSlot.assignedPages
                        : countdown.pages;
                      const startSlotId = firstUnreadSlot
                        ? firstUnreadSlot.id
                        : countdown.slotId;
                      return (
                        <button
                          type="button"
                          data-testid="hero-start-wird-btn"
                          className="qt-tap-btn"
                          onClick={() =>
                            onOpenWirdSlot(startPages, startSlotId, activeTrack)
                          }
                          style={{
                            flex: "0 1 auto",
                            minWidth: 0,
                            minHeight: 44,
                            borderRadius: 14,
                            background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                            color: "#FFFFFF",
                            fontSize: 13.5,
                            fontWeight: 850,
                            padding: "0 17px",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 7,
                            whiteSpace: "nowrap",
                            boxShadow: `0 8px 22px ${colors.accentEmerald}44`,
                          }}
                        >
                          <OpenMushafIcon size={17} />
                          <span
                            style={{
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {isAr
                              ? `ابدأ الورد (${formatRangeLocalized(startPages)})`
                              : `Start Wird (${formatRangeLocalized(startPages)})`}
                          </span>
                        </button>
                      );
                    })()}

                    <div
                      style={{
                        height: 44,
                        borderRadius: 14,
                        overflow: "hidden",
                        display: "flex",
                        alignItems: "stretch",
                        flexShrink: 0,
                        backgroundColor: isDirectActive
                          ? colors.accentEmerald
                          : colors.isDark
                            ? "rgba(6, 15, 36, 0.72)"
                            : "rgba(255, 253, 248, 0.88)",
                        backdropFilter: "blur(10px)",
                        WebkitBackdropFilter: "blur(10px)",
                        border: `1.2px solid ${
                          isDirectActive
                            ? colors.accentEmerald
                            : tilawaState.audioInputMode !== "mic"
                              ? colors.accentGold
                              : colors.isDark
                                ? "rgba(246, 195, 84, 0.36)"
                                : "rgba(39, 89, 150, 0.22)"
                        }`,
                      }}
                    >
                      <button
                        type="button"
                        data-testid="hero-mic-btn"
                        {...homeMicPressHandlers}
                        className={`qt-tap-btn ${isDirectActive ? "qt-pulse" : ""}`}
                        title={
                          isAr
                            ? "افتح المصحف وابدأ التسميع • اضغط مطولاً لاختيار (المايك + صوت الويندوز)"
                            : "Open Quran & recite • Long-press for Mic + Windows Audio"
                        }
                        aria-label={isAr ? "تسميع فوري" : "Instant Recite"}
                        style={{
                          width: 42,
                          height: "100%",
                          border: "none",
                          borderRadius: 0,
                          backgroundColor: "transparent",
                          color: isDirectActive ? "#FFFFFF" : colors.accentEmerald,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {isDirectActive ? (
                          <LiveVoiceEqualizer color="#FFFFFF" />
                        ) : (
                          <VoiceModeIcon
                            mode={tilawaState.audioInputMode}
                            size={19}
                          />
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="home-mic-settings-btn"
                        onClick={() => setShowHomeVoiceSourceModal(true)}
                        className="qt-tap-btn"
                        title={
                          isAr
                            ? "إعدادات مصدر الصوت (المايك + صوت الويندوز للديسكورد)"
                            : "Audio Source Settings (Mic + Windows Audio for Discord)"
                        }
                        aria-label={
                          isAr
                            ? "إعدادات مصدر صوت التسميع"
                            : "Voice Audio Source Settings"
                        }
                        style={{
                          width: 30,
                          height: "100%",
                          border: "none",
                          borderInlineStart: `1px solid ${
                            isDirectActive
                              ? "rgba(255,255,255,0.28)"
                              : colors.isDark
                                ? "rgba(246, 195, 84, 0.22)"
                                : "rgba(39, 89, 150, 0.16)"
                          }`,
                          borderRadius: 0,
                          backgroundColor:
                            tilawaState.audioInputMode !== "mic" && !isDirectActive
                              ? `${colors.accentGold}20`
                              : "transparent",
                          color: isDirectActive
                            ? "#FFFFFF"
                            : tilawaState.audioInputMode !== "mic"
                              ? colors.accentGold
                              : colors.accentEmerald,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          position: "relative",
                        }}
                      >
                        <SlidersGearIcon size={14} />
                        {tilawaState.audioInputMode !== "mic" && (
                          <span
                            style={{
                              position: "absolute",
                              top: 6,
                              insetInlineEnd: 4,
                              width: 5.5,
                              height: 5.5,
                              borderRadius: "50%",
                              backgroundColor: isDirectActive
                                ? "#FFFFFF"
                                : colors.accentGold,
                            }}
                          />
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowHomeSheikhSheet(true)}
                      className="qt-tap-btn"
                      data-testid="home-sheikh-recitations-btn"
                      title={
                        isAr
                          ? "تلاوات أشهر القراء والتحميل بدون إنترنت"
                          : "Popular Sheikh Recitations & Offline Downloads"
                      }
                      aria-label={
                        isAr
                          ? "تلاوات أشهر القراء"
                          : "Popular Sheikh Recitations"
                      }
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        backgroundColor: sheikhState.isPlaying
                          ? getReciterById(sheikhState.selectedReciterId).accent
                          : colors.isDark
                            ? "rgba(6, 15, 36, 0.72)"
                            : "rgba(255, 253, 248, 0.88)",
                        backdropFilter: "blur(10px)",
                        WebkitBackdropFilter: "blur(10px)",
                        border: `1.2px solid ${
                          sheikhState.isPlaying
                            ? getReciterById(sheikhState.selectedReciterId).accent
                            : colors.isDark
                              ? "rgba(246, 195, 84, 0.36)"
                              : "rgba(39, 89, 150, 0.22)"
                        }`,
                        color: sheikhState.isPlaying
                          ? "#FFFFFF"
                          : colors.accentGold,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <HeadphoneReciterIcon size={18} />
                    </button>
                  </div>

                  {isDirectActive && (
                    <div
                      style={{
                        width: "100%",
                        borderRadius: 12,
                        backgroundColor: `${colors.accentEmerald}22`,
                        border: `1px solid ${colors.accentEmerald}66`,
                        padding: "8px 12px",
                        fontSize: 12.2,
                        fontWeight: 700,
                        color: colors.accentEmerald,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        {isAr
                          ? "🎙️ استمع لتلاوتك لفتح الآية تلقائيًا..."
                          : "🎙️ Listening… recite any verse to open"}
                      </span>
                      <button
                        type="button"
                        onClick={() => tilawaEngine.stopListening()}
                        style={{ fontWeight: 850 }}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Paired Row: Continue From Last Point of Tilawa + Record Pages Next to It */}
              {(() => {
                const resumeTarget =
                  state.cursorAyah
                    ? {
                        surahId: state.cursorAyah.surahId,
                        verseNumber: state.cursorAyah.verseNumber,
                      }
                    : lastRead ?? quranRepo.getFirstVerseForPage(state.cursorPage);
                return (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "stretch",
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      data-testid="resume-last-tilawa-btn"
                      onClick={() =>
                        onOpenSurah(resumeTarget.surahId, resumeTarget.verseNumber)
                      }
                      className="qt-card-hover"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        borderRadius: 16,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.accentGold}55`,
                        padding: "9px 12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        textAlign: "start",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 9,
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 10,
                            backgroundColor: `${colors.accentGold}1E`,
                            border: `1px solid ${colors.accentGold}55`,
                            color: colors.accentGold,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 13,
                            flexShrink: 0,
                          }}
                        >
                          🔖
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 10.6,
                              fontWeight: 750,
                              color: colors.accentGold,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {isAr ? "متابعة آخر موضع تلاوة" : "Continue Last Tilawa"}
                          </div>
                          <div
                            className="tnum"
                            style={{
                              fontSize: 13,
                              fontWeight: 800,
                              color: colors.textPrimary,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {strings.surahName(
                              quranRepo.getSurah(resumeTarget.surahId)
                            )}{" "}
                            • {strings.verseNumberLabel(resumeTarget.verseNumber)}
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11.6,
                          fontWeight: 800,
                          color: colors.accentGold,
                          flexShrink: 0,
                        }}
                      >
                        {strings.continueArrow}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="hero-log-pages-btn"
                      className="qt-tap-btn"
                      onClick={() => openCustomLogSheet("extra")}
                      style={{
                        borderRadius: 16,
                        padding: "0 13px",
                        backgroundColor: colors.cardSurface,
                        border: `1.2px solid ${colors.accentEmerald}66`,
                        color: colors.accentEmerald,
                        fontSize: 12.2,
                        fontWeight: 850,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 5,
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      <span>+</span>
                      <span>{isAr ? "تسجيل صفحات" : "Log Pages"}</span>
                    </button>
                  </div>
                );
              })()}

              {/* Friday Surah Al-Kahf Sunnah Banner directly visible on Friday */}
              {isFriday && (
                <button
                  type="button"
                  onClick={() => onOpenSurah(18, 1)}
                  className="qt-card-hover"
                  style={{
                    width: "100%",
                    borderRadius: 16,
                    backgroundColor: `${colors.accentGold}18`,
                    border: `1.2px solid ${colors.accentGold}66`,
                    padding: "10px 13px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    textAlign: "start",
                  }}
                >
                  <div>
                    <div
                      style={{
                        color: colors.accentGold,
                        fontSize: 13.4,
                        fontWeight: 850,
                      }}
                    >
                      {strings.fridayKahfTitle}
                    </div>
                    <div style={{ color: colors.textSubtle, fontSize: 11.6 }}>
                      {strings.fridayKahfSubtitle}
                    </div>
                  </div>
                  <span
                    style={{
                      color: colors.accentGold,
                      fontWeight: 850,
                      fontSize: 12.5,
                    }}
                  >
                    {strings.readNowArrow}
                  </span>
                </button>
              )}

              {/* Yesterday Catch-Up Nudge */}
              {yesterdayMissedSlots > 0 && !dismissedCatchup && (
                <div
                  style={{
                    borderRadius: 16,
                    backgroundColor: `${colors.accentGold}16`,
                    border: `1px solid ${colors.accentGold}55`,
                    padding: "11px 13px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 7,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <strong style={{ color: colors.accentGold, fontSize: 12.8 }}>
                      {isAr
                        ? `تبقّى من الأمس ${strings.formatNumber(yesterdayMissedSlots)} أوراد`
                        : `${yesterdayMissedSlots} unfinished slot${
                            yesterdayMissedSlots > 1 ? "s" : ""
                          } yesterday`}
                    </strong>
                    <button
                      type="button"
                      onClick={() => setDismissedCatchup(true)}
                      style={{ color: colors.textSubtle, fontSize: 12 }}
                    >
                      ✕
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: colors.textSubtle }}>
                    {isAr
                      ? `توقف المؤشر بأمان عند ص ${strings.formatNumber(state.cursorPage)} حتى لا تفوتك أي آية.`
                      : `Your cursor stayed safely at p. ${state.cursorPage} so no verses were skipped.`}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        onAdvanceCatchUp(4);
                        setDismissedCatchup(true);
                      }}
                      style={{
                        borderRadius: 10,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.accentGold}66`,
                        color: colors.accentGold,
                        padding: "5px 11px",
                        fontSize: 11.8,
                        fontWeight: 750,
                      }}
                    >
                      {isAr ? "تقديم المؤشر +4 صفحات" : "Advance Cursor +4p"}
                    </button>
                  </div>
                </div>
              )}

              {/* Desktop At-a-Glance Khatma Journey & Daily Pace Card */}
              {isDesktop && (
                <div
                  className="qt-sacred-card tnum"
                  style={{
                    borderRadius: 20,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: "15px 16px",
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
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {activeTrack === "tadabbur"
                        ? isAr
                          ? "🌱 مسيرة ختمة التدبر"
                          : "🌱 Khatm Tadabbur Progress"
                        : isAr
                          ? "📖 مسيرة ختمة التلاوة"
                          : "📖 Khatm Tilawa Progress"}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 850,
                        padding: "2px 9px",
                        borderRadius: 999,
                        backgroundColor: `${colors.accentEmerald}20`,
                        color: colors.accentEmerald,
                      }}
                    >
                      {isAr
                        ? `الجزء ${strings.formatNumber(currentJuz)} • ص ${strings.formatNumber(state.cursorPage)} / 604`
                        : `Juz ${currentJuz} • p. ${state.cursorPage} / 604`}
                    </span>
                  </div>

                  <div
                    style={{
                      width: "100%",
                      height: 7,
                      borderRadius: 999,
                      backgroundColor: colors.pillBackground,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(2, mushafPct)}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: `linear-gradient(${isAr ? "270deg" : "90deg"}, ${colors.accentEmerald}, ${colors.accentGold})`,
                        transition: "width 240ms ease",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: 11.6,
                      color: colors.textSubtle,
                    }}
                  >
                    <span>
                      {isAr
                        ? `هدف اليوم: ${pagesReadToday}/${goalPages} ص • الختم خلال ~${strings.formatNumber(daysRemainingForKhatma)} يوم`
                        : `Today: ${pagesReadToday}/${goalPages}p • ~${daysRemainingForKhatma}d remaining`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("schedule")}
                      style={{
                        color: colors.accentGold,
                        fontWeight: 800,
                        fontSize: 11.6,
                      }}
                    >
                      {isAr ? "خريطة الأجزاء ←" : "30-Juz Map →"}
                    </button>
                  </div>
                </div>
              )}
              </div>

              {/* END COLUMN ON DESKTOP: Connected Vertical Daily Prayer Timeline Spine */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
                {isDesktop && (
                  <div
                    className="tnum"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "2px 4px 0",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 14.5,
                        fontWeight: 900,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? "جدول الصلوات والأوراد اليومية"
                        : "Today's Prayer & Wird Timeline"}
                    </div>
                    <button
                      type="button"
                      onClick={openTodayGoalAdjuster}
                      className="qt-tap-btn"
                      style={{
                        padding: "4px 11px",
                        borderRadius: 999,
                        backgroundColor: `${colors.accentEmerald}18`,
                        border: `1px solid ${colors.accentEmerald}55`,
                        color: colors.accentEmerald,
                        fontSize: 11.5,
                        fontWeight: 800,
                      }}
                    >
                      {isAr
                        ? `تعديل هدف اليوم (${goalPages} ص)`
                        : `Today's Target (${goalPages}p)`}
                    </button>
                  </div>
                )}
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                {/* Pre-Fajr Sahar / Qiyam Optional Card */}
                {todaySchedule.extraSlot && (
                  <div
                    style={{
                      position: "relative",
                      paddingInlineStart: 26,
                    }}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        insetInlineStart: 10,
                        top: 29,
                        bottom: -34,
                        width: 2,
                        borderRadius: 99,
                        background: `linear-gradient(180deg, ${colors.accentGold}88 0%, ${colors.accentEmerald}88 100%)`,
                        pointerEvents: "none",
                      }}
                    />
                    {/* Timeline Node Dot */}
                    <span
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        insetInlineStart: 4,
                        top: 22,
                        width: 14,
                        height: 14,
                        borderRadius: "50%",
                        backgroundColor: todaySchedule.extraSlot.done
                          ? colors.accentEmerald
                          : colors.cardSurface,
                        border: `2.5px solid ${
                          todaySchedule.extraSlot.done
                            ? colors.accentEmerald
                            : PRAYER_VISUALS.extra.accent
                        }`,
                        zIndex: 2,
                      }}
                    />

                    <article
                      className="qt-card-hover qt-sacred-card"
                      style={{
                        borderRadius: 18,
                        backgroundColor: todaySchedule.extraSlot.done
                          ? `${colors.accentEmerald}14`
                          : colors.cardSurface,
                        border: `1px solid ${
                          countdown.slotId === "extra"
                            ? PRAYER_VISUALS.extra.accent
                            : todaySchedule.extraSlot.done
                              ? `${colors.accentEmerald}66`
                              : colors.cardBorder
                        }`,
                        padding: "12px 13px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 9,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 11,
                        }}
                      >
                        <SquircleBadge
                          color={PRAYER_VISUALS.extra.accent}
                          size={42}
                          radius={13}
                        >
                          {PRAYER_VISUALS.extra.renderIcon(20)}
                        </SquircleBadge>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 7,
                              flexWrap: "wrap",
                            }}
                          >
                            <span
                              style={{
                                fontSize: 15,
                                fontWeight: 850,
                                color: colors.textPrimary,
                              }}
                            >
                              {isAr
                                ? "قيام السَّحَر قبل الفجر"
                                : "Pre-Fajr Sahar / Qiyam"}
                            </span>
                            <span
                              style={{
                                fontSize: 10.2,
                                fontWeight: 800,
                                padding: "2px 7px",
                                borderRadius: 999,
                                backgroundColor: `${PRAYER_VISUALS.extra.accent}22`,
                                color: PRAYER_VISUALS.extra.accent,
                              }}
                            >
                              {isAr ? "نافلة" : "OPTIONAL"}
                            </span>
                          </div>
                          <div
                            className="tnum"
                            style={{
                              fontSize: 11.6,
                              color: colors.textSubtle,
                              marginTop: 2,
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            <span
                              style={{
                                color: PRAYER_VISUALS.extra.accent,
                                fontWeight: 750,
                              }}
                            >
                              {formatCairoTime(
                                todaySchedule.extraSlot.readingTime,
                                false,
                                activeTz
                              )}
                            </span>
                            <span>•</span>
                            <strong style={{ color: colors.textPrimary }}>
                              {formatRangeLocalized(
                                todaySchedule.extraSlot.assignedPages ?? []
                              )}
                            </strong>
                            {todaySchedule.extraSlot.done &&
                              (todaySchedule.extraSlot.assignedPages?.length ?? 0) > 0 && (
                                <span style={{ color: colors.accentEmerald, fontWeight: 800 }}>
                                  ({todaySchedule.extraSlot.assignedPages!.length}{" "}
                                  {isAr ? "ص" : "p"})
                                </span>
                              )}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          paddingTop: 8,
                          borderTop: `1px solid ${colors.cardBorder}`,
                        }}
                      >
                        <button
                          type="button"
                          data-testid="sahar-custom-pages-btn"
                          className="qt-tap-btn tnum"
                          onClick={() => openCustomLogSheet("extra")}
                          style={{
                            height: 34,
                            padding: "0 10px",
                            borderRadius: 10,
                            backgroundColor: `${colors.accentGold}18`,
                            border: `1px solid ${colors.accentGold}55`,
                            color: colors.accentGold,
                            fontSize: 11.5,
                            fontWeight: 800,
                          }}
                        >
                          {isAr ? "+ تحديد عدد الصفحات" : "+ Set Pages"}
                        </button>

                        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="qt-tap-btn"
                            onClick={() => {
                              const extraAssigned =
                                todaySchedule.extraSlot.assignedPages &&
                                todaySchedule.extraSlot.assignedPages.length > 0
                                  ? todaySchedule.extraSlot.assignedPages
                                  : Array.from(
                                      {
                                        length: Math.max(
                                          1,
                                          todaySchedule.extraSlot.volumePages ?? 4
                                        ),
                                      },
                                      (_, idx) =>
                                        ((state.cursorPage - 1 + idx) % 604) + 1
                                    );
                              onOpenWirdSlot(extraAssigned, "extra", activeTrack);
                            }}
                            style={{
                              height: 35,
                              padding: "0 11px",
                              borderRadius: 10,
                              backgroundColor: colors.pillBackground,
                              border: `1px solid ${colors.pillBorder}`,
                              color: colors.textPrimary,
                              fontSize: 12,
                              fontWeight: 750,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            <OpenMushafIcon size={14} />
                            <span>{isAr ? "قراءة" : "Read"}</span>
                          </button>

                          <button
                            type="button"
                            data-testid="sahar-toggle-done-btn"
                            className="qt-tap-btn tnum"
                            onClick={() => onToggleExtraDone(activeTrack)}
                            style={{
                              height: 35,
                              padding: "0 11px",
                              borderRadius: 10,
                              backgroundColor: todaySchedule.extraSlot.done
                                ? colors.accentEmerald
                                : `${colors.accentEmerald}18`,
                              border: `1.2px solid ${colors.accentEmerald}`,
                              color: todaySchedule.extraSlot.done
                                ? "#FFFFFF"
                                : colors.accentEmerald,
                              fontSize: 12,
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <CheckCircleIcon size={14} />
                            <span>
                              {todaySchedule.extraSlot.done
                                ? isAr
                                  ? "مكتمل"
                                  : "Done"
                                : isAr
                                  ? `+${todaySchedule.extraSlot.volumePages || 4} ص`
                                  : `+${todaySchedule.extraSlot.volumePages || 4}p`}
                            </span>
                          </button>
                        </div>
                      </div>
                    </article>
                  </div>
                )}

                {/* 5 Obligatory Daily Prayer Timeline Cards */}
                {todaySchedule.slots.map((slot, slotIdx) => {
                  const vis = PRAYER_VISUALS[slot.id];
                  const isNext =
                    countdown.slotId === slot.id &&
                    !slot.done &&
                    !slot.scheduledRest;
                  const isCompleted = Boolean(
                    slot.done || slot.coveredByExtra || slot.scheduledRest
                  );
                  const isLastSlot = slotIdx === todaySchedule.slots.length - 1;
                  const ctx = quranRepo.getPageRangeContext(slot.assignedPages);
                  const firstSurah: SurahInfo | null = ctx.firstSurah;
                  const lastSurah: SurahInfo | null = ctx.lastSurah;
                  const surahRangeText =
                    firstSurah && lastSurah
                      ? firstSurah.id === lastSurah.id
                        ? strings.surahName(firstSurah)
                        : `${strings.surahName(firstSurah)} → ${strings.surahName(
                            lastSurah
                          )}`
                      : "";

                  return (
                    <React.Fragment key={slot.id}>
                      <div
                        style={{
                          position: "relative",
                          paddingInlineStart: 26,
                        }}
                      >
                        {!isLastSlot && (
                          <div
                            aria-hidden="true"
                            style={{
                              position: "absolute",
                              insetInlineStart: 10,
                              top: 32,
                              bottom: slot.id === "fajr" ? -68 : -41,
                              width: 2,
                              borderRadius: 99,
                              background: isCompleted
                                ? `${colors.accentEmerald}88`
                                : `linear-gradient(180deg, ${
                                    isNext ? colors.accentGold : colors.cardBorder
                                  } 0%, ${colors.cardBorder} 100%)`,
                              pointerEvents: "none",
                            }}
                          />
                        )}
                        {/* Spine Node Jewel */}
                        <span
                          aria-hidden="true"
                          style={{
                            position: "absolute",
                            insetInlineStart: isNext ? 2 : 4,
                            top: 24,
                            width: isNext ? 18 : 14,
                            height: isNext ? 18 : 14,
                            borderRadius: "50%",
                            backgroundColor: isCompleted
                              ? colors.accentEmerald
                              : isNext
                                ? colors.accentGold
                                : colors.cardSurface,
                            border: `2.5px solid ${
                              isCompleted
                                ? colors.accentEmerald
                                : isNext
                                  ? "#FFFFFF"
                                  : colors.pillBorder
                            }`,
                            boxShadow: isNext
                              ? `0 0 0 4px ${colors.accentGold}38`
                              : isCompleted
                                ? `0 0 8px ${colors.accentEmerald}66`
                                : "none",
                            zIndex: 2,
                          }}
                        />

                        <article
                          className={`qt-card-hover qt-sacred-card ${
                            isNext ? "qt-active-prayer-aura" : ""
                          }`}
                          style={{
                            borderRadius: 19,
                            backgroundColor: slot.done
                              ? `${colors.accentEmerald}13`
                              : colors.cardSurface,
                            border: `${isNext ? "1.6px" : "1px"} solid ${
                              isNext
                                ? colors.accentGold
                                : slot.done
                                  ? `${colors.accentEmerald}66`
                                  : colors.cardBorder
                            }`,
                            padding: "13px",
                            display: "flex",
                            flexDirection: "column",
                            gap: 10,
                          }}
                        >
                          {/* Top Row: Prayer Icon + Name & Times + Calligraphic Surah Header */}
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 11,
                            }}
                          >
                            <SquircleBadge
                              color={vis.accent}
                              size={44}
                              radius={14}
                              glow={isNext}
                            >
                              {vis.renderIcon(22)}
                            </SquircleBadge>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 7,
                                  flexWrap: "wrap",
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: 16,
                                    fontWeight: 850,
                                    color: colors.textPrimary,
                                  }}
                                >
                                  {isAr ? slot.nameAr : slot.nameEn}
                                </span>
                                {!isAr && (
                                  <span
                                    style={{
                                      fontSize: 13.5,
                                      color: colors.textSubtle,
                                      fontWeight: 650,
                                    }}
                                  >
                                    {slot.nameAr}
                                  </span>
                                )}
                                {isNext && (
                                  <span
                                    style={{
                                      fontSize: 10.2,
                                      fontWeight: 850,
                                      padding: "2px 8px",
                                      borderRadius: 999,
                                      backgroundColor: `${colors.accentGold}24`,
                                      border: `1px solid ${colors.accentGold}66`,
                                      color: colors.accentGold,
                                    }}
                                  >
                                    {isAr ? "الورد الحالي" : "ACTIVE"}
                                  </span>
                                )}
                              </div>

                              <div
                                className="tnum"
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  flexWrap: "wrap",
                                  marginTop: 3,
                                  fontSize: 11.5,
                                  color: colors.textSubtle,
                                }}
                              >
                                <span>
                                  {isAr ? "الأذان" : "Adhan"}{" "}
                                  <strong style={{ color: colors.textPrimary }}>
                                    {formatCairoTime(slot.prayerTime, false, activeTz)}
                                  </strong>
                                </span>
                                <span>•</span>
                                <span style={{ color: colors.accentEmerald, fontWeight: 750 }}>
                                  {isAr ? "الورد" : "Wird"} {formatCairoTime(slot.readingTime, false, activeTz)}
                                </span>
                              </div>
                            </div>

                            {firstSurah && (
                              <div
                                title={surahRangeText}
                                style={{
                                  fontFamily: '"QuranSurahIcons", serif',
                                  fontSize: "clamp(24px, 6.2vw, 32px)",
                                  color: slot.done
                                    ? colors.accentEmerald
                                    : colors.accentGold,
                                  lineHeight: 1.15,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  flexShrink: 0,
                                  padding: "0 3px",
                                }}
                              >
                                {firstSurah.iconChar}
                              </div>
                            )}
                          </div>

                          {/* Bottom Row: Assigned Pages + Read & Done Actions */}
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              paddingTop: 9,
                              borderTop: `1px solid ${colors.cardBorder}`,
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div
                                className="tnum"
                                style={{
                                  fontSize: 13.6,
                                  fontWeight: 850,
                                  color: slot.coveredByExtra
                                    ? colors.accentEmerald
                                    : colors.textPrimary,
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 5,
                                  flexWrap: "wrap",
                                }}
                              >
                                <span>
                                  {formatRangeLocalized(
                                    slot.assignedPages,
                                    Boolean(slot.scheduledRest)
                                  )}
                                </span>
                                {!slot.coveredByExtra &&
                                  slot.assignedPages.length > 0 && (
                                    <span
                                      style={{
                                        fontSize: 11.2,
                                        fontWeight: 700,
                                        color: colors.accentGold,
                                      }}
                                    >
                                      •{" "}
                                      {isAr
                                        ? `الجزء ${strings.formatNumber(ctx.juz)}`
                                        : `Juz ${ctx.juz}`}
                                    </span>
                                  )}
                                {!slot.done &&
                                  !slot.coveredByExtra &&
                                  (slot.reducedByExtra ?? 0) > 0 && (
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        padding: "1px 7px",
                                        borderRadius: 999,
                                        backgroundColor: `${colors.accentGold}24`,
                                        border: `1px solid ${colors.accentGold}66`,
                                        color: colors.accentGold,
                                      }}
                                    >
                                      {isAr
                                        ? `−${strings.formatNumber(slot.reducedByExtra ?? 0)} ص بالزيادة`
                                        : `−${slot.reducedByExtra}p extra`}
                                    </span>
                                  )}
                                {slot.done &&
                                  slot.assignedPages.length >
                                    (slot.basePageCount ?? 4) && (
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        padding: "1px 7px",
                                        borderRadius: 999,
                                        backgroundColor: `${colors.accentEmerald}22`,
                                        border: `1px solid ${colors.accentEmerald}66`,
                                        color: colors.accentEmerald,
                                      }}
                                    >
                                      {isAr
                                        ? `+${strings.formatNumber(slot.assignedPages.length - (slot.basePageCount ?? 4))} زيادة`
                                        : `+${slot.assignedPages.length - (slot.basePageCount ?? 4)} extra`}
                                    </span>
                                  )}
                              </div>

                              {slot.scheduledRest ? (
                                <div
                                  style={{
                                    fontSize: 11.6,
                                    color: colors.textSubtle,
                                  }}
                                >
                                  {isAr
                                    ? "مُعيّن كوقت راحة (0 صفحات لهذه الصلاة)"
                                    : "Set to 0 pages on this Khatm track"}
                                </div>
                              ) : slot.coveredByExtra ? (
                                <div
                                  style={{
                                    fontSize: 11.6,
                                    color: colors.textSubtle,
                                  }}
                                >
                                  {isAr
                                    ? "تمت تغطيته من قراءتك الإضافية اليوم"
                                    : "Covered by your extra reading today"}
                                </div>
                              ) : (
                                surahRangeText && (
                                  <div
                                    style={{
                                      fontSize: 11.8,
                                      color: colors.textSubtle,
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                    }}
                                  >
                                    {surahRangeText}
                                  </div>
                                )
                              )}
                            </div>

                            <div
                              style={{
                                display: "flex",
                                gap: 6,
                                flexShrink: 0,
                              }}
                            >
                              <button
                                type="button"
                                className="qt-tap-btn"
                                onClick={() =>
                                  onOpenWirdSlot(
                                    slot.assignedPages.length > 0
                                      ? slot.assignedPages
                                      : [state.cursorPage],
                                    slot.id,
                                    activeTrack
                                  )
                                }
                                style={{
                                  height: 36,
                                  padding: "0 12px",
                                  borderRadius: 11,
                                  backgroundColor: isNext
                                    ? `${colors.accentEmerald}22`
                                    : colors.pillBackground,
                                  border: `1px solid ${
                                    isNext
                                      ? `${colors.accentEmerald}77`
                                      : colors.pillBorder
                                  }`,
                                  color: isNext
                                    ? colors.accentEmerald
                                    : colors.textPrimary,
                                  fontSize: 12.2,
                                  fontWeight: 800,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5,
                                }}
                              >
                                <OpenMushafIcon size={14} />
                                <span>
                                  {slot.coveredByExtra || slot.scheduledRest
                                    ? isAr
                                      ? "+ زيادة"
                                      : "+ Extra"
                                    : activeTrack === "tadabbur"
                                      ? isAr
                                        ? "تدبر"
                                        : "Study"
                                      : isAr
                                        ? "قراءة"
                                        : "Read"}
                                </span>
                              </button>

                              {slot.scheduledRest && !slot.done ? (
                                <span
                                  style={{
                                    height: 36,
                                    padding: "0 11px",
                                    borderRadius: 11,
                                    backgroundColor: colors.pillBackground,
                                    border: `1px solid ${colors.pillBorder}`,
                                    color: colors.textSubtle,
                                    fontSize: 11.4,
                                    fontWeight: 750,
                                    display: "inline-flex",
                                    alignItems: "center",
                                  }}
                                >
                                  {isAr ? "0 ص" : "0p"}
                                </span>
                              ) : slot.coveredByExtra && !slot.done ? (
                                <span
                                  style={{
                                    height: 36,
                                    padding: "0 11px",
                                    borderRadius: 11,
                                    backgroundColor: `${colors.accentEmerald}1c`,
                                    border: `1px solid ${colors.accentEmerald}66`,
                                    color: colors.accentEmerald,
                                    fontSize: 11.8,
                                    fontWeight: 800,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                >
                                  <CheckCircleIcon size={13} />
                                  <span>{isAr ? "مُغطّى" : "Covered"}</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="qt-tap-btn"
                                  onClick={() =>
                                    onToggleSlotDone(slot.id, activeTrack)
                                  }
                                  aria-pressed={slot.done}
                                  style={{
                                    height: 36,
                                    padding: "0 12px",
                                    borderRadius: 11,
                                    backgroundColor: slot.done
                                      ? colors.accentEmerald
                                      : `${colors.accentEmerald}18`,
                                    border: `1.2px solid ${colors.accentEmerald}`,
                                    color: slot.done
                                      ? "#FFFFFF"
                                      : colors.accentEmerald,
                                    fontSize: 12.2,
                                    fontWeight: 800,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                >
                                  <CheckCircleIcon size={14} />
                                  <span>
                                    {slot.done
                                      ? isAr
                                        ? "مكتمل"
                                        : "Done"
                                      : isAr
                                        ? `+${strings.formatNumber(slot.assignedPages.length || 1)} ص`
                                        : `+${slot.assignedPages.length || 1}p`}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      </div>

                      {/* Shuruq / Sunrise Horizon Marker right after Fajr */}
                      {slot.id === "fajr" && (
                        <div
                          className="tnum"
                          style={{
                            paddingInlineStart: 26,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            fontSize: 11.2,
                            color: colors.textSubtle,
                          }}
                        >
                          <span
                            style={{
                              flex: 1,
                              height: 1,
                              backgroundColor: colors.cardBorder,
                            }}
                          />
                          <span>
                            ☀ {isAr ? "الشروق" : "Sunrise"}{" "}
                            {formatCairoTime(todaySchedule.sunrise, false, activeTz)}
                          </span>
                          <span
                            style={{
                              flex: 1,
                              height: 1,
                              backgroundColor: colors.cardBorder,
                            }}
                          />
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
              </div>
            </div>
          )}

          {/* ================= SECTION 2: FULL-VIEWPORT 114-SURAH & 30-JUZ MUSHAF INDEX ================= */}
          {activeTab === "surahs" && (
            <div
              className="qt-section-enter"
              style={{
                width: "100%",
                maxWidth: isDesktop ? 1320 : "100%",
                margin: isDesktop ? "0 auto" : undefined,
                display: "flex",
                flexDirection: "column",
                gap: isDesktop ? 16 : 10,
              }}
            >
              {/* Unified Search & 4-Pill Filter Toolbar (Single Row on Desktop) */}
              <div
                style={{
                  display: "flex",
                  flexDirection: isDesktop ? "row" : "column",
                  alignItems: isDesktop ? "center" : "stretch",
                  gap: isDesktop ? 12 : 10,
                }}
              >
                <div
                  style={{
                    flex: isDesktop ? 1 : undefined,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    borderRadius: 15,
                    backgroundColor: colors.cardSurface,
                    border: `1.2px solid ${colors.cardBorder}`,
                    padding: "0 14px",
                    minHeight: 46,
                  }}
                >
                  <span
                    style={{ color: colors.accentGold, display: "inline-flex" }}
                  >
                    <SearchLensIcon size={17} />
                  </span>
                  <input
                    ref={surahSearchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={strings.searchPlaceholder}
                    style={{
                      flex: 1,
                      border: "none",
                      background: "transparent",
                      color: colors.textPrimary,
                      fontSize: 13.8,
                      outline: "none",
                    }}
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      style={{ color: colors.textSubtle, fontSize: 13 }}
                    >
                      ✕
                    </button>
                  ) : (
                    <span className="qt-kbd">/</span>
                  )}
                </div>

                {/* 4-Pill Filter Bar: All (114) | Meccan (86) | Medinan (28) | Bookmarks */}
                <div
                  className="qt-no-scrollbar"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    overflowX: "auto",
                    flexShrink: 0,
                  }}
                >
                  {(
                    [
                      {
                        id: "all",
                        label: isAr ? "كل السور (114)" : "All (114)",
                      },
                      {
                        id: "meccan",
                        label: isAr ? "مكية (86)" : "Meccan (86)",
                      },
                      {
                        id: "medinan",
                        label: isAr ? "مدنية (28)" : "Medinan (28)",
                      },
                      {
                        id: "bookmarks",
                        label: isAr
                          ? `★ المحفوظات (${strings.formatNumber(bookmarks.length)})`
                          : `★ Bookmarks (${bookmarks.length})`,
                      },
                    ] as const
                  ).map((pill) => {
                    const active = surahFilter === pill.id;
                    const isGold = pill.id === "bookmarks";
                    const accent = isGold
                      ? colors.accentGold
                      : colors.accentEmerald;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setSurahFilter(pill.id)}
                        className="qt-tap-btn"
                        style={{
                          padding: isDesktop ? "9px 14px" : "6px 12px",
                          borderRadius: 999,
                          fontSize: 12.2,
                          fontWeight: active ? 800 : 650,
                          whiteSpace: "nowrap",
                          backgroundColor: active
                            ? `${accent}22`
                            : colors.cardSurface,
                          border: `1px solid ${
                            active ? `${accent}88` : colors.cardBorder
                          }`,
                          color: active ? accent : colors.textSubtle,
                        }}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile/Tablet Juz' 1-30 Horizontal Quick-Jump Ribbon (Desktop gets a full 30-Juz Docked Panel!) */}
              {!isDesktop && surahFilter !== "bookmarks" && !searchQuery.trim() && (
                <div
                  className="qt-no-scrollbar"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    overflowX: "auto",
                    paddingBottom: 2,
                  }}
                >
                  {juzBoundaries.map((jb) => {
                    const isCurr = jb.juz === currentJuz;
                    return (
                      <button
                        key={jb.juz}
                        type="button"
                        onClick={() => onOpenPage(jb.startPage)}
                        className="qt-tap-btn tnum"
                        style={{
                          padding: "5px 10px",
                          borderRadius: 11,
                          backgroundColor: isCurr
                            ? `${colors.accentGold}24`
                            : colors.pillBackground,
                          border: `1px solid ${
                            isCurr
                              ? `${colors.accentGold}88`
                              : colors.pillBorder
                          }`,
                          color: isCurr
                            ? colors.accentGold
                            : colors.textPrimary,
                          fontSize: 11.4,
                          fontWeight: isCurr ? 850 : 700,
                          whiteSpace: "nowrap",
                          flexShrink: 0,
                        }}
                      >
                        {isAr ? `الجزء ${jb.juz}` : `Juz ${jb.juz}`}
                        <span
                          style={{
                            color: colors.textSubtle,
                            fontSize: 10.2,
                            marginInlineStart: 4,
                          }}
                        >
                          {isAr ? `ص${jb.startPage}` : `p.${jb.startPage}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bookmarks Grid OR Desktop 2-Pane (30-Juz Dock + Multi-Column 114 Surahs) */}
              {surahFilter === "bookmarks" ? (
                bookmarks.length === 0 ? (
                  <div
                    style={{
                      borderRadius: 18,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      padding: "42px 16px",
                      textAlign: "center",
                      color: colors.textSubtle,
                      fontSize: 13.5,
                    }}
                  >
                    {strings.noBookmarksTitle}
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop
                        ? "repeat(auto-fill, minmax(310px, 1fr))"
                        : "1fr",
                      gap: 10,
                    }}
                  >
                  {bookmarks.map((bm) => {
                    const s = quranRepo.getSurah(bm.surahId);
                    return (
                      <div
                        key={bm.verseKey}
                        className="qt-card-hover"
                        style={{
                          borderRadius: 16,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          padding: "11px 13px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSurah(bm.surahId, bm.verseNumber)
                          }
                          style={{
                            flex: 1,
                            textAlign: "start",
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <OctagonalVerseMedallion
                            label={strings.formatNumber(bm.verseNumber)}
                            accent={colors.accentGold}
                            bg={colors.pillBackground}
                          />
                          <div
                            style={{
                              fontSize: 14.2,
                              fontWeight: 800,
                              color: colors.textPrimary,
                            }}
                          >
                            {strings.surahName(s)} •{" "}
                            {strings.verseNumberLabel(bm.verseNumber)}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRemoveBookmark(bm.surahId, bm.verseNumber)
                          }
                          style={{
                            color: colors.textSubtle,
                            padding: "6px 8px",
                            fontSize: 13,
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                  </div>
                )
              ) : (
                <div
                  style={{
                    display: isDesktop && !searchQuery.trim() ? "grid" : "flex",
                    flexDirection: "column",
                    gridTemplateColumns:
                      isDesktop && !searchQuery.trim()
                        ? "244px minmax(0, 1fr)"
                        : undefined,
                    gap: isDesktop ? 20 : 10,
                    alignItems: "start",
                  }}
                >
                  {/* Desktop Sticky 30-Juz Quick-Jump Navigator Panel */}
                  {isDesktop && !searchQuery.trim() && (
                    <aside
                      aria-label={isAr ? "فهرس الأجزاء الثلاثين" : "30 Juz' Index"}
                      className="qt-sacred-card"
                      style={{
                        position: "sticky",
                        top: 4,
                        borderRadius: 18,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        padding: "13px 12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 9,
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
                            fontWeight: 850,
                            color: colors.textPrimary,
                          }}
                        >
                          {isAr ? "۞ الأجزاء (30)" : "۞ 30 Juz'"}
                        </span>
                        <span
                          className="tnum"
                          style={{
                            fontSize: 10.8,
                            fontWeight: 800,
                            color: colors.accentGold,
                          }}
                        >
                          {isAr ? `الحالي: ج ${currentJuz}` : `Juz ${currentJuz}`}
                        </span>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: 5,
                        }}
                      >
                        {juzBoundaries.map((jb) => {
                          const isCurr = jb.juz === currentJuz;
                          return (
                            <button
                              key={jb.juz}
                              type="button"
                              onClick={() => onOpenPage(jb.startPage)}
                              className="qt-tap-btn tnum"
                              style={{
                                padding: "6px 8px",
                                borderRadius: 10,
                                backgroundColor: isCurr
                                  ? `${colors.accentGold}24`
                                  : colors.pillBackground,
                                border: `1px solid ${
                                  isCurr
                                    ? `${colors.accentGold}88`
                                    : colors.pillBorder
                                }`,
                                color: isCurr
                                  ? colors.accentGold
                                  : colors.textPrimary,
                                fontSize: 11.2,
                                fontWeight: isCurr ? 850 : 700,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 4,
                              }}
                            >
                              <span>
                                {isAr ? `ج ${jb.juz}` : `Juz ${jb.juz}`}
                              </span>
                              <span
                                style={{
                                  color: colors.textSubtle,
                                  fontSize: 10,
                                }}
                              >
                                {isAr ? `ص${jb.startPage}` : `p.${jb.startPage}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </aside>
                  )}

                  <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
                  {/* Direct Verse Text Matches */}
                  {matchingVerses.length > 0 && (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: isDesktop
                          ? "repeat(auto-fill, minmax(380px, 1fr))"
                          : "1fr",
                        gap: 8,
                      }}
                    >
                      {matchingVerses.slice(0, 8).map((v) => {
                        const s = quranRepo.getSurah(v.surahId);
                        return (
                          <button
                            key={v.verseKey}
                            type="button"
                            onClick={() =>
                              onOpenSurah(v.surahId, v.verseNumber)
                            }
                            className="qt-card-hover"
                            style={{
                              borderRadius: 15,
                              backgroundColor: colors.cardSurface,
                              border: `1px solid ${colors.accentEmerald}44`,
                              padding: "10px 13px",
                              textAlign: "start",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4,
                            }}
                          >
                            <div
                              className="tnum"
                              style={{
                                fontSize: 11.8,
                                fontWeight: 750,
                                color: colors.accentEmerald,
                              }}
                            >
                              {strings.surahName(s)} ({v.surahId}:
                              {v.verseNumber}) • {strings.pageShort(v.page)}
                            </div>
                            <div
                              dir="rtl"
                              style={{
                                fontFamily: '"QuranUthmani", serif',
                                fontSize: 17,
                                color: colors.textPrimary,
                                lineHeight: 1.7,
                              }}
                            >
                              {v.uthmaniText}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Illuminated 114 Surahs Multi-Column Grid on Desktop */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: isDesktop
                        ? "repeat(auto-fill, minmax(272px, 1fr))"
                        : isTablet
                          ? "repeat(2, minmax(0, 1fr))"
                          : "1fr",
                      gap: isDesktop ? 11 : 10,
                    }}
                  >
                  {matchingSurahs.map((s) => {
                    const isLastReadSurah = lastRead?.surahId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onOpenSurah(s.id, 1)}
                        className="qt-card-hover qt-sacred-card"
                        style={{
                          borderRadius: 17,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${
                            isLastReadSurah
                              ? `${colors.accentGold}77`
                              : colors.cardBorder
                          }`,
                          padding: "10px 13px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          textAlign: "start",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 11,
                            minWidth: 0,
                          }}
                        >
                          <OctagonalVerseMedallion
                            label={strings.formatNumber(s.id)}
                            accent={
                              isLastReadSurah
                                ? colors.accentGold
                                : colors.accentEmerald
                            }
                            bg={colors.pillBackground}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 14.8,
                                  fontWeight: 800,
                                  color: colors.textPrimary,
                                }}
                              >
                                {strings.surahName(s)}
                              </span>
                              {isLastReadSurah && (
                                <span
                                  style={{
                                    fontSize: 9.8,
                                    fontWeight: 800,
                                    padding: "1px 6px",
                                    borderRadius: 999,
                                    backgroundColor: `${colors.accentGold}22`,
                                    color: colors.accentGold,
                                  }}
                                >
                                  {isAr ? "آخر تلاوة" : "LAST"}
                                </span>
                              )}
                            </div>
                            <div
                              className="tnum"
                              style={{
                                fontSize: 11.8,
                                color: colors.textSubtle,
                                marginTop: 2,
                              }}
                            >
                              {s.isMeccan
                                ? strings.meccanLabel
                                : strings.medinanLabel}{" "}
                              •{" "}
                              {strings.versesAndPageMeta(
                                s.versesCount,
                                s.startPage
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          style={{
                            fontFamily: '"QuranSurahIcons", serif',
                            fontSize: isDesktop ? 28 : "clamp(24px, 6.2vw, 32px)",
                            color: colors.accentGold,
                            lineHeight: 1.15,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          {s.iconChar}
                        </span>
                      </button>
                    );
                  })}
                  </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 3: 30-JUZ KHATMA JOURNEY MOSAIC & 7-DAY SCHEDULE ================= */}
          {activeTab === "schedule" && (
            <div
              className="qt-section-enter"
              style={{
                width: "100%",
                maxWidth: isDesktop ? 1320 : "100%",
                margin: isDesktop ? "0 auto" : undefined,
                display: "flex",
                flexDirection: "column",
                gap: isDesktop ? 18 : 12,
              }}
            >
              {/* Dual Khatm Switcher (shown inline on mobile/tablet; in sidebar rail on desktop) */}
              {!isDesktop && renderDualKhatmSwitcher()}

              {/* Desktop 2-Column Planning & Analytics Grid */}
              <div
                style={{
                  display: isDesktop ? "grid" : "flex",
                  flexDirection: "column",
                  gridTemplateColumns: isDesktop
                    ? "minmax(360px, 420px) minmax(0, 1fr)"
                    : undefined,
                  gap: isDesktop ? 22 : 12,
                  alignItems: isDesktop ? "start" : undefined,
                }}
              >
              <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>

              {/* Per-Prayer Volume & Expectations Customizer for Active Track (Tilawa or Tadabbur) */}
              {(() => {
                const trackVols = resolvePrayerVolumes(state);
                const trackAccent =
                  activeTrack === "tadabbur"
                    ? colors.accentGold
                    : colors.accentEmerald;
                const extraVol = Math.max(
                  1,
                  todaySchedule.extraSlot.volumePages ??
                    (activeTrack === "tadabbur" ? 1 : 4)
                );
                const presets =
                  activeTrack === "tadabbur"
                    ? [
                        { pages: 1, ar: "1 ص/صلاة (5/يوم)", en: "1p/prayer (5/d)" },
                        { pages: 2, ar: "2 ص/صلاة (10/يوم)", en: "2p/prayer (10/d)" },
                        { pages: 3, ar: "3 ص/صلاة (15/يوم)", en: "3p/prayer (15/d)" },
                      ]
                    : [
                        { pages: 2, ar: "2 ص/صلاة (شهران)", en: "2p/prayer (2 mo)" },
                        { pages: 4, ar: "4 ص/صلاة (شهر)", en: "4p/prayer (30d)" },
                        { pages: 8, ar: "8 ص/صلاة (15 يوم)", en: "8p/prayer (15d)" },
                      ];
                return (
                  <div
                    className="qt-sacred-card tnum"
                    style={{
                      borderRadius: 20,
                      backgroundColor: colors.cardSurface,
                      border: `1.2px solid ${trackAccent}66`,
                      padding: "14px",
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
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13.8, fontWeight: 850 }}>
                          {activeTrack === "tadabbur"
                            ? isAr
                              ? "🌱 مقدار ختمة التدبر لكل صلاة"
                              : "🌱 Khatm Tadabbur Volume per Prayer"
                            : isAr
                              ? "📖 مقدار ختمة التلاوة لكل صلاة"
                              : "📖 Khatm Tilawa Volume per Prayer"}
                        </div>
                        <div style={{ fontSize: 11.4, color: colors.textSubtle }}>
                          {isAr
                            ? `الإجمالي اليومي: ${goalPages} ص/يوم • الختم المتوقع خلال ~${daysRemainingForKhatma} يوم`
                            : `Daily expectation: ${goalPages}p/day • Finishes in ~${daysRemainingForKhatma} days`}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                        {presets.map((pr) => (
                          <button
                            key={pr.pages}
                            type="button"
                            className="qt-tap-btn"
                            onClick={() =>
                              onApplyVolumeToAllPrayers(activeTrack, pr.pages)
                            }
                            style={{
                              padding: "4px 9px",
                              borderRadius: 999,
                              backgroundColor: `${trackAccent}18`,
                              border: `1px solid ${trackAccent}66`,
                              color: trackAccent,
                              fontSize: 11,
                              fontWeight: 800,
                            }}
                          >
                            {isAr ? pr.ar : pr.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: 7,
                      }}
                    >
                      {PRAYER_META.map((pm) => {
                        const val = trackVols[pm.id] ?? 1;
                        return (
                          <div
                            key={pm.id}
                            style={{
                              borderRadius: 13,
                              padding: "8px 10px",
                              backgroundColor: colors.pillBackground,
                              border: `1px solid ${colors.pillBorder}`,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 6,
                            }}
                          >
                            <span style={{ fontSize: 12.4, fontWeight: 800 }}>
                              {isAr ? pm.nameAr : pm.nameEn}
                            </span>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 5,
                              }}
                            >
                              <button
                                type="button"
                                className="qt-tap-btn"
                                aria-label={`Decrease ${pm.nameEn} pages`}
                                onClick={() =>
                                  onUpdatePrayerVolume(
                                    activeTrack,
                                    pm.id,
                                    Math.max(0, val - 1)
                                  )
                                }
                                style={{
                                  width: 26,
                                  height: 26,
                                  borderRadius: 8,
                                  backgroundColor: colors.cardSurface,
                                  border: `1px solid ${colors.cardBorder}`,
                                  fontWeight: 850,
                                }}
                              >
                                −
                              </button>
                              <span
                                style={{
                                  minWidth: 34,
                                  textAlign: "center",
                                  fontSize: 12.2,
                                  fontWeight: 850,
                                  color: val === 0 ? colors.textSubtle : trackAccent,
                                }}
                              >
                                {val} {isAr ? "ص" : "p"}
                              </span>
                              <button
                                type="button"
                                className="qt-tap-btn"
                                aria-label={`Increase ${pm.nameEn} pages`}
                                onClick={() =>
                                  onUpdatePrayerVolume(
                                    activeTrack,
                                    pm.id,
                                    Math.min(25, val + 1)
                                  )
                                }
                                style={{
                                  width: 26,
                                  height: 26,
                                  borderRadius: 8,
                                  backgroundColor: colors.cardSurface,
                                  border: `1px solid ${colors.cardBorder}`,
                                  fontWeight: 850,
                                }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* Sahar / Pre-Fajr Optional Volume */}
                      <div
                        style={{
                          borderRadius: 13,
                          padding: "8px 10px",
                          backgroundColor: `${PRAYER_VISUALS.extra.accent}14`,
                          border: `1px solid ${PRAYER_VISUALS.extra.accent}44`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                        }}
                      >
                        <span style={{ fontSize: 12.2, fontWeight: 800 }}>
                          {isAr ? "قيام السحر" : "Sahar"}
                        </span>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                          }}
                        >
                          <button
                            type="button"
                            className="qt-tap-btn"
                            aria-label="Decrease Sahar pages"
                            onClick={() =>
                              onUpdatePrayerVolume(
                                activeTrack,
                                "extra",
                                Math.max(1, extraVol - 1)
                              )
                            }
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 8,
                              backgroundColor: colors.cardSurface,
                              border: `1px solid ${colors.cardBorder}`,
                              fontWeight: 850,
                            }}
                          >
                            −
                          </button>
                          <span
                            style={{
                              minWidth: 34,
                              textAlign: "center",
                              fontSize: 12.2,
                              fontWeight: 850,
                              color: PRAYER_VISUALS.extra.accent,
                            }}
                          >
                            {extraVol} {isAr ? "ص" : "p"}
                          </span>
                          <button
                            type="button"
                            className="qt-tap-btn"
                            aria-label="Increase Sahar pages"
                            onClick={() =>
                              onUpdatePrayerVolume(
                                activeTrack,
                                "extra",
                                Math.min(20, extraVol + 1)
                              )
                            }
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 8,
                              backgroundColor: colors.cardSurface,
                              border: `1px solid ${colors.cardBorder}`,
                              fontWeight: 850,
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2x2 KPI Tiles */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <div
                  className="qt-sacred-card"
                  style={{
                    borderRadius: 19,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: "13px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <SquircleBadge
                    color={colors.accentGold}
                    size={40}
                    radius={13}
                  >
                    <FlameStreakIcon size={19} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 11.2, color: colors.textSubtle }}>
                      {isAr ? "السلسلة اليومية" : "Daily Streak"}
                    </div>
                    <div
                      className="tnum"
                      style={{
                        fontSize: 18,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {strings.formatNumber(streakDays)}{" "}
                      {isAr ? "أيام" : streakDays === 1 ? "day" : "days"}
                    </div>
                  </div>
                </div>

                <div
                  className="qt-sacred-card"
                  style={{
                    borderRadius: 19,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: "13px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <SquircleBadge
                    color={colors.accentEmerald}
                    size={40}
                    radius={13}
                  >
                    <CalendarPlanIcon size={19} />
                  </SquircleBadge>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11.2, color: colors.textSubtle }}>
                      {isAr ? "ختم المصحف المتوقع" : "Projected Khatma"}
                    </div>
                    <div
                      className="tnum"
                      style={{
                        fontSize: 14,
                        fontWeight: 850,
                        color: colors.textPrimary,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {isAr
                        ? toWesternNumerals(
                            new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
                              timeZone: activeTz,
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            }).format(
                              addCairoDays(
                                effectiveNow,
                                daysRemainingForKhatma,
                                activeTz
                              )
                            )
                          )
                        : projectedFinishDateLabel}
                    </div>
                    <div
                      className="tnum"
                      style={{ fontSize: 10.8, color: colors.accentEmerald }}
                    >
                      ~{strings.formatNumber(daysRemainingForKhatma)}
                      {isAr ? " يوم متبقٍ" : "d left"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Reading Record & Progress Log inside Plans Tab */}
              <button
                type="button"
                data-testid="plans-open-reading-record-btn"
                onClick={onOpenHistory}
                className="qt-card-hover qt-sacred-card"
                style={{
                  width: "100%",
                  borderRadius: 18,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: "12px 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  textAlign: "start",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                  <SquircleBadge color={colors.accentEmerald} size={40} radius={13}>
                    <HistoryIcon size={18} />
                  </SquircleBadge>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.8, fontWeight: 850, color: colors.textPrimary }}>
                      {strings.historyTitle}
                    </div>
                    <div className="tnum" style={{ fontSize: 11.6, color: colors.textSubtle, marginTop: 2 }}>
                      {isAr
                        ? `${strings.formatNumber(quranRepo.getReadingSessions().length)} جلسة قراءة مسجّلة • مراجعة السجل الكامل`
                        : `${quranRepo.getReadingSessions().length} recorded reading sessions • View full log`}
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 850,
                    color: colors.accentEmerald,
                    padding: "5px 11px",
                    borderRadius: 999,
                    backgroundColor: `${colors.accentEmerald}1c`,
                    flexShrink: 0,
                  }}
                >
                  {isAr ? "عرض السجل" : "Open Log"}
                </span>
              </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
              {/* Illuminated 30-Juz' Khatma Journey Mosaic */}
              <div
                className="qt-sacred-card"
                style={{
                  borderRadius: 20,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: "14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontSize: 13.8, fontWeight: 850 }}>
                    {isAr
                      ? "۞ خريطة أجزاء الختمة (30 جزءًا)"
                      : "۞ 30-Juz' Khatma Mosaic"}
                  </span>
                  <span
                    className="tnum"
                    style={{
                      fontSize: 11.6,
                      fontWeight: 850,
                      color: colors.accentEmerald,
                      padding: "2px 9px",
                      borderRadius: 999,
                      backgroundColor: `${colors.accentEmerald}20`,
                    }}
                  >
                    {isAr
                      ? `ص ${strings.formatNumber(state.cursorPage)} / 604 (${strings.formatNumber(mushafPct)}%)`
                      : `p. ${state.cursorPage} / 604 (${mushafPct}%)`}
                  </span>
                </div>

                {/* Overall 604-Page Liquid Emerald-Gold Bar */}
                <div
                  style={{
                    width: "100%",
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: colors.pillBackground,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(2, mushafPct)}%`,
                      height: "100%",
                      borderRadius: 999,
                      background: `linear-gradient(${isAr ? "270deg" : "90deg"}, ${colors.accentEmerald}, ${colors.accentGold})`,
                      transition: "width 260ms ease",
                    }}
                  />
                </div>

                {/* 10x3 on Desktop / 6x5 on Mobile Interactive 30-Juz Tile Mosaic */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isDesktop
                      ? "repeat(10, minmax(0, 1fr))"
                      : "repeat(6, minmax(0, 1fr))",
                    gap: isDesktop ? 7 : 6,
                    marginTop: 2,
                  }}
                >
                  {juzBoundaries.map((jb) => {
                    const isCompleted = state.cursorPage > jb.endPage;
                    const isActiveJuz = jb.juz === currentJuz;
                    const span = Math.max(1, jb.endPage - jb.startPage + 1);
                    const innerPct = isCompleted
                      ? 100
                      : isActiveJuz
                        ? Math.min(
                            100,
                            Math.max(
                              8,
                              Math.round(
                                ((state.cursorPage - jb.startPage) / span) * 100
                              )
                            )
                          )
                        : 0;

                    return (
                      <button
                        key={jb.juz}
                        type="button"
                        onClick={() => onOpenPage(jb.startPage)}
                        title={
                          isAr
                            ? `الجزء ${jb.juz} (ص ${jb.startPage}–${jb.endPage})`
                            : `Juz ${jb.juz} (p. ${jb.startPage}–${jb.endPage})`
                        }
                        className="qt-tap-btn tnum"
                        style={{
                          position: "relative",
                          overflow: "hidden",
                          borderRadius: 11,
                          padding: "7px 2px 9px",
                          backgroundColor: isCompleted
                            ? `${colors.accentEmerald}24`
                            : isActiveJuz
                              ? `${colors.accentGold}20`
                              : colors.pillBackground,
                          border: `1.2px solid ${
                            isCompleted
                              ? `${colors.accentEmerald}88`
                              : isActiveJuz
                                ? colors.accentGold
                                : colors.pillBorder
                          }`,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 1,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12.2,
                            fontWeight: 850,
                            color: isCompleted
                              ? colors.accentEmerald
                              : isActiveJuz
                                ? colors.accentGold
                                : colors.textPrimary,
                          }}
                        >
                          {jb.juz}
                        </span>
                        <span
                          style={{
                            fontSize: 9.2,
                            fontWeight: 700,
                            color: colors.textSubtle,
                          }}
                        >
                          {isCompleted
                            ? "✓"
                            : isAr
                              ? `ص${jb.startPage}`
                              : `p.${jb.startPage}`}
                        </span>
                        {(isCompleted || isActiveJuz) && (
                          <span
                            style={{
                              position: "absolute",
                              bottom: 0,
                              insetInlineStart: 0,
                              height: 2.5,
                              width: `${innerPct}%`,
                              backgroundColor: isCompleted
                                ? colors.accentEmerald
                                : colors.accentGold,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 11.6,
                    color: colors.textSubtle,
                  }}
                >
                  <span>
                    {isAr
                      ? `أنت الآن في الجزء ${strings.formatNumber(currentJuz)} • اضغط أي جزء للانتقال إليه`
                      : `Currently in Juz ${currentJuz} • Tap any Juz to open`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenPage(state.cursorPage)}
                    style={{
                      color: colors.accentEmerald,
                      fontWeight: 800,
                    }}
                  >
                    {isAr
                      ? `ص ${strings.formatNumber(state.cursorPage)} ←`
                      : `p. ${state.cursorPage} →`}
                  </button>
                </div>
              </div>

              {/* 7-Day Consistency Dot Matrix */}
              <div
                className="qt-sacred-card"
                style={{
                  borderRadius: 20,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: "14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontSize: 13.5, fontWeight: 850 }}>
                    {isAr ? "انتظام آخر 7 أيام" : "Last 7 Days Consistency"}
                  </span>
                  <span style={{ fontSize: 11.2, color: colors.textSubtle }}>
                    {isAr ? "5 نقاط = 5 صلوات" : "5 dots = 5 prayers"}
                  </span>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
                    gap: 6,
                  }}
                >
                  {last7Heatmap.map((cell) => (
                    <div
                      key={cell.dateKey}
                      style={{
                        borderRadius: 13,
                        padding: "8px 4px",
                        backgroundColor: cell.isToday
                          ? `${colors.accentEmerald}1e`
                          : colors.pillBackground,
                        border: `1px solid ${
                          cell.isToday
                            ? colors.accentEmerald
                            : colors.pillBorder
                        }`,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: colors.textSubtle,
                        }}
                      >
                        {cell.weekday}
                      </span>
                      <span
                        className="tnum"
                        style={{ fontSize: 13, fontWeight: 850 }}
                      >
                        {strings.formatNumber(cell.dayNum)}
                      </span>
                      <div style={{ display: "flex", gap: 2 }}>
                        {[0, 1, 2, 3, 4].map((dot) => (
                          <span
                            key={dot}
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: "50%",
                              backgroundColor:
                                dot < cell.count
                                  ? colors.accentEmerald
                                  : colors.cardBorder,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 7-Day Computed Prayer & Reading Table */}
              <div
                className="qt-sacred-card"
                style={{
                  borderRadius: 20,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: "14px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 11,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 13.8, fontWeight: 850 }}>
                    {isAr
                      ? "جدول المواقيت والأوراد (7 أيام)"
                      : "7-Day Prayer & Wird Schedule"}
                  </span>

                  <div
                    style={{
                      display: "flex",
                      padding: 3,
                      borderRadius: 11,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                    }}
                  >
                    {(
                      [
                        {
                          id: "reading",
                          label: isAr ? "موعد القراءة" : "Reading",
                        },
                        {
                          id: "adhan",
                          label: isAr ? "الأذان" : "Adhan",
                        },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTableMode(m.id)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 8,
                          backgroundColor:
                            tableMode === m.id
                              ? colors.accentEmerald
                              : "transparent",
                          color:
                            tableMode === m.id ? "#FFFFFF" : colors.textSubtle,
                          fontSize: 11.5,
                          fontWeight: 750,
                        }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table
                    className="tnum"
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 12,
                    }}
                  >
                    <thead>
                      <tr style={{ color: colors.textSubtle }}>
                        <th
                          style={{
                            padding: "8px 6px",
                            textAlign: "start",
                            borderBottom: `1px solid ${colors.cardBorder}`,
                          }}
                        >
                          {isAr ? "اليوم" : "Day"}
                        </th>
                        {["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"].map(
                          (pName, idx) => (
                            <th
                              key={pName}
                              style={{
                                padding: "8px 6px",
                                textAlign: "start",
                                borderBottom: `1px solid ${colors.cardBorder}`,
                              }}
                            >
                              {isAr
                                ? [
                                    "الفجر",
                                    "الظهر",
                                    "العصر",
                                    "المغرب",
                                    "العشاء",
                                  ][idx]
                                : pName}
                            </th>
                          )
                        )}
                        <th
                          style={{
                            padding: "8px 6px",
                            textAlign: "start",
                            borderBottom: `1px solid ${colors.cardBorder}`,
                          }}
                        >
                          {isAr ? "الورد" : "Pages"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sevenDays.map((day, dIdx) => {
                        const dayRange = day.slots.flatMap(
                          (s) => s.assignedPages
                        );
                        return (
                          <tr key={day.dateKey}>
                            <td
                              style={{
                                padding: "9px 6px",
                                fontWeight: 750,
                                whiteSpace: "nowrap",
                                borderBottom: `1px solid ${colors.cardBorder}`,
                              }}
                            >
                              {(() => {
                                if (!isAr) {
                                  return (
                                    <>
                                      {dIdx === 0 ? "Today" : day.weekdayShort}{" "}
                                      <span style={{ color: colors.textSubtle }}>
                                        {day.dateLabel}
                                      </span>
                                    </>
                                  );
                                }
                                const dInst = addCairoDays(
                                  effectiveNow,
                                  dIdx,
                                  activeTz
                                );
                                const wdAr = toWesternNumerals(
                                  new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
                                    timeZone: activeTz,
                                    weekday: "short",
                                  }).format(dInst)
                                );
                                const dmAr = toWesternNumerals(
                                  new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
                                    timeZone: activeTz,
                                    day: "numeric",
                                    month: "short",
                                  }).format(dInst)
                                );
                                return (
                                  <>
                                    {dIdx === 0 ? "اليوم" : wdAr}{" "}
                                    <span style={{ color: colors.textSubtle }}>
                                      {dmAr}
                                    </span>
                                  </>
                                );
                              })()}
                            </td>
                            {day.slots.map((s) => (
                              <td
                                key={s.id}
                                style={{
                                  padding: "9px 6px",
                                  whiteSpace: "nowrap",
                                  borderBottom: `1px solid ${colors.cardBorder}`,
                                }}
                              >
                                {formatCairoTime(
                                  tableMode === "reading"
                                    ? s.readingTime
                                    : s.prayerTime,
                                  false,
                                  activeTz
                                )}
                              </td>
                            ))}
                            <td
                              style={{
                                padding: "9px 6px",
                                whiteSpace: "nowrap",
                                borderBottom: `1px solid ${colors.cardBorder}`,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenPage(dayRange[0] ?? state.cursorPage)
                                }
                                style={{
                                  padding: "3px 8px",
                                  borderRadius: 8,
                                  backgroundColor: `${colors.accentEmerald}20`,
                                  color: colors.accentEmerald,
                                  fontWeight: 750,
                                  fontSize: 11.5,
                                }}
                              >
                                {formatRangeLocalized(dayRange)}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              </div>
              </div>
            </div>
          )}
        </main>

        {/* 3. Ergonomic Floating Thumb-Zone Glassmorphic Bottom Navigation Dock (Mobile & Tablet only) */}
        {!isDesktop && (
        <nav
          aria-label={isAr ? "أقسام التطبيق" : "Home sections"}
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 30,
            padding:
              "18px 14px calc(10px + env(safe-area-inset-bottom, 0px)) 14px",
            background: `linear-gradient(180deg, ${colors.background}00 0%, ${colors.background}d8 38%, ${colors.background} 100%)`,
            pointerEvents: "none",
          }}
        >
          {(sheikhState.isPlaying ||
            sheikhState.isPaused ||
            sheikhState.isLoadingAudio) && (
            <div
              style={{
                pointerEvents: "auto",
                marginBottom: 8,
                display: "flex",
                flexDirection: "column",
                gap: 5,
              }}
            >
              <SheikhRecitationMiniPlayer
                currentReaderSurahId={
                  sheikhState.currentSurahId ??
                  quranRepo.getFirstVerseForPage(
                    countdown.pages[0] ?? state.cursorPage
                  ).surahId
                }
                currentReaderAyah={
                  sheikhState.currentAyah ??
                  quranRepo.getFirstVerseForPage(
                    countdown.pages[0] ?? state.cursorPage
                  ).verseNumber
                }
                strings={strings}
                colors={colors}
                onOpenSheet={() => setShowHomeSheikhSheet(true)}
                onShowToast={onShowToast}
              />
              {sheikhState.currentSurahId !== null && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenSurah(
                      sheikhState.currentSurahId ?? 1,
                      sheikhState.currentAyah ?? 1
                    )
                  }
                  className="qt-tap-btn"
                  style={{
                    alignSelf: "center",
                    padding: "4px 13px",
                    borderRadius: 999,
                    backgroundColor: colors.accentEmerald,
                    color: "#FFFFFF",
                    fontSize: 11.4,
                    fontWeight: 850,
                    boxShadow: `0 4px 14px ${colors.accentEmerald}55`,
                  }}
                >
                  {isAr
                    ? "📖 فتح المصحف لمتابعة تظليل كلمات الشيخ"
                    : "📖 Open Reader to Follow Highlighted Text"}
                </button>
              )}
            </div>
          )}
          <div
            className="qt-glass-nav"
            style={{
              pointerEvents: "auto",
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 6,
              padding: 5,
              borderRadius: 20,
              backgroundColor: colors.isDark
                ? `${colors.cardSurface}f5`
                : `${colors.cardSurface}fa`,
              border: `1.2px solid ${colors.cardBorder}`,
              boxShadow: colors.isDark
                ? "0 12px 32px rgba(0, 0, 0, 0.58)"
                : "0 10px 28px rgba(15, 28, 23, 0.12)",
            }}
          >
            {(
              [
                {
                  id: "wird",
                  label: isAr ? "أوراد اليوم" : "Daily Wird",
                  icon: <MosqueArchIcon size={17} />,
                },
                {
                  id: "surahs",
                  label: isAr ? "المصحف (114)" : "Mushaf (114)",
                  icon: <OpenMushafIcon size={17} />,
                },
                {
                  id: "schedule",
                  label: isAr ? "خطة الختمة" : "Khatma Plan",
                  icon: <CalendarPlanIcon size={17} />,
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="qt-tap-btn"
                  aria-current={active ? "page" : undefined}
                  style={{
                    minHeight: 44,
                    borderRadius: 15,
                    backgroundColor: active
                      ? `${colors.accentEmerald}22`
                      : "transparent",
                    border: `1px solid ${
                      active ? `${colors.accentEmerald}77` : "transparent"
                    }`,
                    color: active ? colors.accentEmerald : colors.textSubtle,
                    fontSize: 12.2,
                    fontWeight: active ? 850 : 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "0 8px",
                  }}
                >
                  {tab.icon}
                  <span
                    style={{
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
        )}
      </div>

      {showTimeSim && (
        <Suspense fallback={null}>
          <TimeSimulatorSidebar
            isOpen={showTimeSim}
            onClose={onToggleTimeSim}
            effectiveNow={effectiveNow}
            timeZone={activeTz}
            isSimulating={simulatedNowMs !== null}
            isPlaying={simPlaying}
            speed={simSpeed}
            skyPhase={skyPhase}
            todaySchedule={todaySchedule}
            strings={strings}
            colors={colors}
            onSetSimulatedTime={onSetSimulatedTime}
            onTogglePlay={onToggleSimPlay}
            onSetSpeed={onSetSimSpeed}
            onResetLive={onResetSimLive}
            onReplayOnboarding={onReplayOnboarding}
            onOpenShortsStudio={onOpenShortsStudio}
          />
        </Suspense>
      )}

      {(() => {
        const anchorPos = lastRead
          ? lastRead
          : quranRepo.getFirstVerseForPage(
              countdown.pages[0] ?? state.cursorPage
            );
        const wirdSurahIds = Array.from(
          new Set(
            quranRepo
              .getVersesForPages(
                countdown.pages.length > 0
                  ? countdown.pages
                  : [state.cursorPage]
              )
              .map((v) => v.surahId)
          )
        );
        return (
          <SheikhRecitationSheet
            isOpen={showHomeSheikhSheet}
            onClose={() => setShowHomeSheikhSheet(false)}
            currentSurahId={sheikhState.currentSurahId ?? anchorPos.surahId}
            currentAyah={sheikhState.currentAyah ?? anchorPos.verseNumber}
            activeWirdSurahIds={wirdSurahIds}
            strings={strings}
            colors={colors}
            onShowToast={onShowToast}
          />
        );
      })()}

      {logSheetOpen && (() => {
        const clampedTargetPage = Math.max(1, Math.min(604, Math.round(logTargetPage || state.cursorPage)));
        const derivedFromTarget = ((clampedTargetPage - state.cursorPage + 604) % 604) + 1;
        const effectivePagesToLog =
          logInputMode === "target_page"
            ? Math.max(1, Math.min(604, derivedFromTarget))
            : Math.max(1, Math.min(604, Math.round(logPagesCount || 1)));
        const previewStart = state.cursorPage;
        const previewEnd = ((previewStart - 1 + effectivePagesToLog - 1) % 604) + 1;
        const previewNext = ((previewEnd) % 604) + 1;

        const slotChoices: Array<{
          id: PrayerId | "extra" | "external";
          labelAr: string;
          labelEn: string;
        }> = [
          { id: "extra", labelAr: "🌙 السَّحَر قبل الفجر", labelEn: "🌙 Pre-Fajr Sahar" },
          { id: "external", labelAr: "📖 قراءة خارجية / إضافية", labelEn: "📖 External / Extra" },
          { id: "fajr", labelAr: "الفجر", labelEn: "Fajr" },
          { id: "dhuhr", labelAr: "الظهر", labelEn: "Dhuhr" },
          { id: "asr", labelAr: "العصر", labelEn: "Asr" },
          { id: "maghrib", labelAr: "المغرب", labelEn: "Maghrib" },
          { id: "isha", labelAr: "العشاء", labelEn: "Isha" },
        ];

        return (
          <div
            role="dialog"
            aria-modal="true"
            data-testid="custom-pages-log-sheet"
            dir={isAr ? "rtl" : "ltr"}
            onClick={() => setLogSheetOpen(false)}
            className="qt-bottom-sheet-backdrop"
            style={{ zIndex: 95 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="qt-responsive-sheet"
              style={{
                width: "100%",
                maxWidth: 540,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                backgroundColor: colors.cardSurface,
                borderTop: `1.5px solid ${colors.cardBorder}`,
                padding: "20px 18px calc(22px + env(safe-area-inset-bottom, 0px)) 18px",
                display: "flex",
                flexDirection: "column",
                gap: 14,
                boxShadow: "0 -14px 36px rgba(0,0,0,0.45)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: colors.textPrimary }}>
                    {isAr ? "تسجيل صفحات مقروءة" : "Log Read Pages"}
                  </div>
                  <div className="tnum" style={{ fontSize: 11.8, color: colors.textSubtle, marginTop: 2 }}>
                    {isAr
                      ? `مؤشر الختمة الحالي: ص ${state.cursorPage}`
                      : `Current Khatm position: p. ${state.cursorPage}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLogSheetOpen(false)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontWeight: 850,
                  }}
                >
                  ✕
                </button>
              </div>

              {/* 1. Target Wird / External Selector */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {slotChoices.map((ch) => {
                  const active = logTargetSlot === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`log-slot-${ch.id}`}
                      onClick={() => setLogTargetSlot(ch.id)}
                      className="qt-tap-btn"
                      style={{
                        padding: "6px 11px",
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: active ? 850 : 700,
                        backgroundColor: active ? `${colors.accentEmerald}22` : colors.pillBackground,
                        border: `1.2px solid ${active ? colors.accentEmerald : colors.pillBorder}`,
                        color: active ? colors.accentEmerald : colors.textPrimary,
                      }}
                    >
                      {isAr ? ch.labelAr : ch.labelEn}
                    </button>
                  );
                })}
              </div>

              {/* 2. Mode Toggle: Count of Pages vs Reached Page Number */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 6,
                  padding: 4,
                  borderRadius: 12,
                  backgroundColor: colors.pillBackground,
                }}
              >
                <button
                  type="button"
                  onClick={() => setLogInputMode("count")}
                  style={{
                    padding: "7px 10px",
                    borderRadius: 9,
                    fontSize: 12.2,
                    fontWeight: 800,
                    backgroundColor: logInputMode === "count" ? colors.cardSurface : "transparent",
                    color: logInputMode === "count" ? colors.accentEmerald : colors.textSubtle,
                  }}
                >
                  {isAr ? "عدد الصفحات" : "Number of Pages"}
                </button>
                <button
                  type="button"
                  onClick={() => setLogInputMode("target_page")}
                  style={{
                    padding: "7px 10px",
                    borderRadius: 9,
                    fontSize: 12.2,
                    fontWeight: 800,
                    backgroundColor: logInputMode === "target_page" ? colors.cardSurface : "transparent",
                    color: logInputMode === "target_page" ? colors.accentGold : colors.textSubtle,
                  }}
                >
                  {isAr ? "وصلت لصفحة رقم" : "Stopped After Page"}
                </button>
              </div>

              {logInputMode === "count" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                    <button
                      type="button"
                      onClick={() => setLogPagesCount((c) => Math.max(1, c - 1))}
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.textPrimary,
                        fontSize: 20,
                        fontWeight: 850,
                      }}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      data-testid="custom-pages-count-input"
                      min={1}
                      max={604}
                      value={logPagesCount}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) setLogPagesCount(Math.max(1, Math.min(604, n)));
                      }}
                      className="tnum"
                      style={{
                        width: 96,
                        height: 44,
                        borderRadius: 12,
                        textAlign: "center",
                        fontSize: 19,
                        fontWeight: 900,
                        backgroundColor: colors.background,
                        border: `1.4px solid ${colors.accentEmerald}`,
                        color: colors.textPrimary,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setLogPagesCount((c) => Math.min(604, c + 1))}
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.textPrimary,
                        fontSize: 20,
                        fontWeight: 850,
                      }}
                    >
                      +
                    </button>
                  </div>

                  <div className="tnum" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
                    {[1, 2, 4, 8, 10, 15, 17, 20].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`preset-pages-${preset}`}
                        onClick={() => setLogPagesCount(preset)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 9,
                          fontSize: 12,
                          fontWeight: 800,
                          backgroundColor:
                            logPagesCount === preset ? `${colors.accentGold}24` : colors.pillBackground,
                          border: `1px solid ${
                            logPagesCount === preset ? colors.accentGold : colors.pillBorder
                          }`,
                          color: logPagesCount === preset ? colors.accentGold : colors.textPrimary,
                        }}
                      >
                        {isAr ? `${preset} ص` : `${preset}p`}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                  <span style={{ fontSize: 13, fontWeight: 750, color: colors.textSubtle }}>
                    {isAr ? "أنهيت القراءة حتى نهاية ص:" : "Finished through end of page:"}
                  </span>
                  <input
                    type="number"
                    data-testid="custom-target-page-input"
                    min={1}
                    max={604}
                    value={logTargetPage}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      if (!Number.isNaN(n)) setLogTargetPage(Math.max(1, Math.min(604, n)));
                    }}
                    className="tnum"
                    style={{
                      width: 96,
                      height: 44,
                      borderRadius: 12,
                      textAlign: "center",
                      fontSize: 18,
                      fontWeight: 900,
                      backgroundColor: colors.background,
                      border: `1.4px solid ${colors.accentGold}`,
                      color: colors.textPrimary,
                    }}
                  />
                </div>
              )}

              <div
                className="tnum"
                style={{
                  borderRadius: 12,
                  padding: "9px 12px",
                  backgroundColor: `${colors.accentEmerald}14`,
                  border: `1px solid ${colors.accentEmerald}44`,
                  fontSize: 12.2,
                  color: colors.textPrimary,
                  textAlign: "center",
                }}
              >
                {isAr
                  ? `سيُسجَّل ${effectivePagesToLog} صفحة (ص ${previewStart}–${previewEnd}) وتقف الختمة عند بداية ص ${previewNext}`
                  : `Will record ${effectivePagesToLog} pages (p. ${previewStart}–${previewEnd}) & move Khatm to p. ${previewNext}`}
              </div>

              <button
                type="button"
                data-testid="confirm-custom-pages-btn"
                className="qt-tap-btn tnum"
                onClick={() => {
                  onLogCustomPages({
                    slotId: logTargetSlot,
                    pageCount: effectivePagesToLog,
                    mode: "set_count",
                    track: activeTrack,
                  });
                  setLogSheetOpen(false);
                }}
                style={{
                  minHeight: 46,
                  borderRadius: 14,
                  background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 900,
                  boxShadow: `0 8px 20px ${colors.accentEmerald}44`,
                }}
              >
                {isAr
                  ? `تأكيد وتسجيل ${effectivePagesToLog} صفحة`
                  : `Confirm & Log ${effectivePagesToLog} Pages`}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Worldwide Location & Calculation Method Quick Modal (from Hero Location Pill) */}
      {showWorldLocationModal && (
        <Suspense fallback={null}>
          <WorldLocationModal
            isOpen={showWorldLocationModal}
            location={state.location}
            isArabic={isAr}
            colors={colors}
            onUpdateLocation={(loc) => {
              onUpdateLocation(loc);
              onShowToast(
                isAr
                  ? `تم تحديث الموقع إلى ${localizeLocationLabel(loc.label, true, loc.country)}`
                  : `Location updated to ${localizeLocationLabel(loc.label, false, loc.country)}`
              );
            }}
            onClose={() => setShowWorldLocationModal(false)}
          />
        </Suspense>
      )}

      {/* Interactive Circle Counter Sheet: Today's Target & Pushed-Back Wird Adjuster */}
      {todayGoalSheetOpen && (() => {
        const prayerVols = resolvePrayerVolumes(state);
        const baseAllocations = PRAYER_META.map((m) =>
          Math.max(0, Math.round(prayerVols[m.id] ?? 0))
        );
        const doneList = state.completedSlots[todaySchedule.dateKey] ?? [];
        const uncompletedSlots = todaySchedule.slots.filter((s) => !s.done);
        const sumBaseUncompleted = uncompletedSlots.reduce(
          (acc, s) => acc + (s.basePageCount ?? 0),
          0
        );
        const currentAssignedUncompleted = uncompletedSlots.reduce(
          (acc, s) => acc + s.assignedPages.length,
          0
        );
        const pushedBackPages = Math.max(
          0,
          sumBaseUncompleted - currentAssignedUncompleted
        );
        const restoreFullRemainingTarget = pagesReadToday + sumBaseUncompleted;

        const clampedDraft = Math.max(
          0,
          Math.min(604, Math.round(draftTodayGoal))
        );
        const previewAlloc = computeTodayPrayerAllocations(
          baseAllocations,
          doneList,
          pagesReadToday,
          clampedDraft
        );

        return (
          <div
            role="dialog"
            aria-modal="true"
            data-testid="today-goal-sheet"
            dir={isAr ? "rtl" : "ltr"}
            onClick={() => setTodayGoalSheetOpen(false)}
            className="qt-bottom-sheet-backdrop"
            style={{ zIndex: 98 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="qt-responsive-sheet"
              style={{
                width: "100%",
                maxWidth: 540,
                maxHeight: "88dvh",
                overflowY: "auto",
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                backgroundColor: colors.cardSurface,
                borderTop: `1.5px solid ${colors.cardBorder}`,
                padding:
                  "20px 18px calc(22px + env(safe-area-inset-bottom, 0px)) 18px",
                display: "flex",
                flexDirection: "column",
                gap: 13,
                boxShadow: "0 -14px 36px rgba(0, 0, 0, 0.48)",
              }}
            >
              {/* Header */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 16,
                      fontWeight: 900,
                      color: colors.textPrimary,
                    }}
                  >
                    {isAr
                      ? "هدف وأوراد اليوم"
                      : "Today's Target & Prayer Wirds"}
                  </div>
                  <div
                    className="tnum"
                    style={{
                      fontSize: 11.8,
                      color: colors.textSubtle,
                      marginTop: 2,
                    }}
                  >
                    {isAr
                      ? `قرأت اليوم ${pagesReadToday} ص • خطتك المعتادة ${baseGoalPages} ص/يوم`
                      : `Read ${pagesReadToday}p today • Regular plan ${baseGoalPages}p/day`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTodayGoalSheetOpen(false)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontWeight: 850,
                  }}
                >
                  ✕
                </button>
              </div>

              {/* 1-Tap Restore Full Remaining Prayers Banner (whenever manual/Sahar pages pushed down today's prayers!) */}
              {pushedBackPages > 0 && sumBaseUncompleted > 0 && (
                <div
                  className="tnum"
                  style={{
                    borderRadius: 14,
                    padding: "11px 12px",
                    backgroundColor: `${colors.accentGold}18`,
                    border: `1.2px solid ${colors.accentGold}66`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12.2,
                      fontWeight: 750,
                      color: colors.textPrimary,
                      lineHeight: 1.45,
                    }}
                  >
                    {isAr
                      ? `تم تخفيف ${pushedBackPages} ص من صلوات اليوم المتبقية بسبب الصفحات المضافة يدوياً أو السَّحَر. هل تريد قراءة أوراد الصلوات المتبقية كاملة اليوم؟`
                      : `${pushedBackPages}p of today's remaining prayers were reduced by extra/manual pages. Want to keep your full remaining prayer wirds today?`}
                  </div>
                  <button
                    type="button"
                    data-testid="restore-pushed-wirds-btn"
                    onClick={() => {
                      onSetTodayGoalOverride(
                        restoreFullRemainingTarget,
                        activeTrack
                      );
                      setTodayGoalSheetOpen(false);
                    }}
                    className="qt-tap-btn"
                    style={{
                      minHeight: 40,
                      borderRadius: 11,
                      padding: "7px 12px",
                      backgroundColor: colors.accentGold,
                      color: "#0A101D",
                      fontSize: 12.5,
                      fontWeight: 900,
                    }}
                  >
                    {isAr
                      ? `استعادة أوراد الصلوات المتبقية كاملة (${restoreFullRemainingTarget} ص اليوم)`
                      : `Restore Full Remaining Prayer Wirds (${restoreFullRemainingTarget}p today)`}
                  </button>
                </div>
              )}

              {/* Stepper & Direct Target Input for Today */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 9,
                }}
              >
                <div
                  style={{
                    fontSize: 12.2,
                    fontWeight: 800,
                    color: colors.textSubtle,
                    textAlign: "center",
                  }}
                >
                  {isAr
                    ? "إجمالي الصفحات المستهدفة لليوم فقط"
                    : "Total Pages Target for Today Only"}
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                  }}
                >
                  <button
                    type="button"
                    data-testid="today-goal-minus-btn"
                    onClick={() =>
                      setDraftTodayGoal((g) => Math.max(0, g - 1))
                    }
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 20,
                      fontWeight: 850,
                    }}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    data-testid="today-goal-input"
                    min={0}
                    max={604}
                    value={clampedDraft}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      if (!Number.isNaN(n)) {
                        setDraftTodayGoal(Math.max(0, Math.min(604, n)));
                      }
                    }}
                    className="tnum"
                    style={{
                      width: 102,
                      height: 44,
                      borderRadius: 12,
                      textAlign: "center",
                      fontSize: 19,
                      fontWeight: 900,
                      backgroundColor: colors.background,
                      border: `1.4px solid ${colors.accentEmerald}`,
                      color: colors.textPrimary,
                    }}
                  />
                  <button
                    type="button"
                    data-testid="today-goal-plus-btn"
                    onClick={() =>
                      setDraftTodayGoal((g) => Math.min(604, g + 1))
                    }
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 20,
                      fontWeight: 850,
                    }}
                  >
                    +
                  </button>
                </div>

                {/* Quick Delta Boost Chips (+2, +4, +8, +12, +20) */}
                <div
                  className="tnum"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  {[2, 4, 8, 12, 20].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      data-testid={`today-goal-add-${delta}`}
                      onClick={() =>
                        setDraftTodayGoal((g) =>
                          Math.min(604, Math.max(g, pagesReadToday) + delta)
                        )
                      }
                      className="qt-tap-btn"
                      style={{
                        padding: "5px 10px",
                        borderRadius: 9,
                        fontSize: 11.8,
                        fontWeight: 800,
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.accentEmerald,
                      }}
                    >
                      +{delta} {isAr ? "ص اليوم" : "p today"}
                    </button>
                  ))}
                  {(todayGoalInfo.hasOverride || clampedDraft !== baseGoalPages) && (
                    <button
                      type="button"
                      data-testid="reset-today-goal-btn"
                      onClick={() => setDraftTodayGoal(baseGoalPages)}
                      className="qt-tap-btn"
                      style={{
                        padding: "5px 10px",
                        borderRadius: 9,
                        fontSize: 11.8,
                        fontWeight: 750,
                        backgroundColor: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.textSubtle,
                      }}
                    >
                      {isAr
                        ? `المعتاد (${baseGoalPages} ص)`
                        : `Normal (${baseGoalPages}p)`}
                    </button>
                  )}
                </div>
              </div>

              {/* Live Per-Prayer Distribution Preview for Today */}
              <div
                className="tnum"
                style={{
                  borderRadius: 13,
                  padding: "10px 12px",
                  backgroundColor: `${colors.accentEmerald}12`,
                  border: `1px solid ${colors.accentEmerald}3d`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 7,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 11.8,
                    fontWeight: 800,
                    color: colors.textPrimary,
                  }}
                >
                  <span>
                    {isAr
                      ? `المتبقي لليوم: ${previewAlloc.remainingNeeded} ص`
                      : `Remaining today: ${previewAlloc.remainingNeeded}p`}
                  </span>
                  <span style={{ color: colors.textSubtle, fontWeight: 700 }}>
                    {isAr ? "توزيع الصلوات:" : "Today's prayers:"}
                  </span>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(5, 1fr)",
                    gap: 5,
                  }}
                >
                  {todaySchedule.slots.map((sl, idx) => {
                    const count = sl.done
                      ? sl.assignedPages.length
                      : previewAlloc.uncompletedCounts[idx];
                    return (
                      <div
                        key={sl.id}
                        style={{
                          borderRadius: 9,
                          padding: "5px 4px",
                          textAlign: "center",
                          backgroundColor: sl.done
                            ? `${colors.accentEmerald}22`
                            : colors.background,
                          border: `1px solid ${
                            sl.done ? colors.accentEmerald : colors.cardBorder
                          }`,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 10.4,
                            fontWeight: 750,
                            color: sl.done
                              ? colors.accentEmerald
                              : colors.textSubtle,
                          }}
                        >
                          {isAr ? sl.nameAr : sl.nameEn}
                        </div>
                        <div
                          style={{
                            fontSize: 11.8,
                            fontWeight: 900,
                            color: sl.done
                              ? colors.accentEmerald
                              : count > 0
                                ? colors.textPrimary
                                : colors.textSubtle,
                          }}
                        >
                          {sl.done ? `✓ ${count}` : `${count}${isAr ? " ص" : "p"}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Primary Save + Quick Log / Permanent Plan Links */}
              <button
                type="button"
                data-testid="save-today-goal-btn"
                className="qt-tap-btn tnum"
                onClick={() => {
                  const nextOverride =
                    clampedDraft === baseGoalPages ? null : clampedDraft;
                  onSetTodayGoalOverride(nextOverride, activeTrack);
                  setTodayGoalSheetOpen(false);
                }}
                style={{
                  minHeight: 46,
                  borderRadius: 14,
                  background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 900,
                  boxShadow: `0 8px 20px ${colors.accentEmerald}44`,
                }}
              >
                {isAr
                  ? `حفظ هدف اليوم (${clampedDraft} صفحة)`
                  : `Save Today's Target (${clampedDraft} Pages)`}
              </button>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: 11.6,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setTodayGoalSheetOpen(false);
                    openCustomLogSheet("external");
                  }}
                  style={{
                    background: "transparent",
                    color: colors.accentEmerald,
                    fontWeight: 800,
                  }}
                >
                  + {isAr ? "تسجيل صفحات مقروءة" : "Log Read Pages"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTodayGoalSheetOpen(false);
                    setActiveTab("schedule");
                  }}
                  style={{
                    background: "transparent",
                    color: colors.textSubtle,
                    fontWeight: 750,
                  }}
                >
                  {isAr
                    ? "تعديل الخطة اليومية الدائمة ←"
                    : "Edit permanent daily plan →"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showHomeQuickJump && (
        <QuickJumpModal
          currentSurah={quranRepo.getSurah(
            lastRead?.surahId ??
              quranRepo.getFirstVerseForPage(state.cursorPage).surahId
          )}
          strings={strings}
          colors={colors}
          onDismiss={() => setShowHomeQuickJump(false)}
          onSelectSurahAndVerse={(targetSurahId, targetVerseNum) => {
            setShowHomeQuickJump(false);
            onOpenSurah(targetSurahId, targetVerseNum);
          }}
        />
      )}

      <VoiceAudioSourceModal
        open={showHomeVoiceSourceModal}
        onClose={() => setShowHomeVoiceSourceModal(false)}
        onStartWithMode={(mode) => onStartVoiceFromHome(mode)}
        colors={colors}
        isAr={isAr}
      />
    </div>
  );
});
