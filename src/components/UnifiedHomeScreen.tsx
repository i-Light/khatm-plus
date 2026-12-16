import React, { useEffect, useMemo, useState } from "react";
import { HistoryIcon } from "./ReadingHistoryPage";
import { quranRepo } from "../data/quranRepository";
import type {
  BookmarkEntry,
  LastReadPosition,
  SurahInfo,
} from "../data/quranRepository";
import { toWesternNumerals, type AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import { tilawaEngine, useTilawaState } from "../engine/tilawaWebEngine";
import type {
  AppState,
  ComputedDaySchedule,
  HomeSectionTab,
  PrayerId,
} from "../types";
import {
  addCairoDays,
  formatCairoTime,
  formatPageRange,
  getCairoDateParts,
  type NextSlotCountdown,
} from "../lib/prayers";
import { hasRenewedNiyyahToday } from "../data/niyyahRewardsData";
import { NiyyahRewardsModal, NiyyahSessionPill } from "./NiyyahRewardsModal";
import {
  BellAlarmIcon,
  CalendarPlanIcon,
  CheckCircleIcon,
  FlameStreakIcon,
  MosqueArchIcon,
  OctagonalVerseMedallion,
  OpenMushafIcon,
  PRAYER_VISUALS,
  PaletteSwatchIcon,
  PinLocationIcon,
  RubElHizbIcon,
  SearchLensIcon,
  SlidersGearIcon,
  SquircleBadge,
  VoiceWaveIcon,
} from "./AppIcons";

interface UnifiedHomeScreenProps {
  state: AppState;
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
  onOpenWirdSlot: (pages: number[], slotId: PrayerId | "extra") => void;
  onToggleSlotDone: (slotId: PrayerId) => void;
  onToggleExtraDone: () => void;
  onAdvanceCatchUp: (pagesCount: number) => void;
  onOpenSurah: (surahId: number, initialVerse: number) => void;
  onOpenSurahFromVoice: (surahId: number, initialVerse: number) => void;
  onOpenPage: (page: number) => void;
  onRemoveBookmark: (surahId: number, verseNumber: number) => void;
  onCycleTheme: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onShowToast: (msg: string) => void;
}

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

export const UnifiedHomeScreen: React.FC<UnifiedHomeScreenProps> = ({
  state,
  strings,
  colors,
  todaySchedule,
  sevenDays,
  countdown,
  pagesReadToday,
  slotsDoneToday,
  streakDays,
  yesterdayMissedSlots,
  projectedFinishDateLabel,
  daysRemainingForKhatma,
  lastRead,
  bookmarks,
  onOpenWirdSlot,
  onToggleSlotDone,
  onToggleExtraDone,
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
  const tilawaState = useTilawaState();
  const [activeTab, setActiveTab] = useState<HomeSectionTab>("wird");
  const [searchQuery, setSearchQuery] = useState("");
  const [surahSubTab, setSurahSubTab] = useState<"all" | "bookmarks">("all");
  const [tableMode, setTableMode] = useState<"reading" | "adhan">("reading");
  const [dismissedCatchup, setDismissedCatchup] = useState(false);
  const [showHomeNiyyahModal, setShowHomeNiyyahModal] = useState(false);
  const [homeNiyyahRenewed, setHomeNiyyahRenewed] = useState<boolean>(() =>
    hasRenewedNiyyahToday()
  );

  const isAr = strings.isArabic;

  useEffect(() => {
    void tilawaEngine.refreshModelStatus();
  }, []);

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

  const handleDirectVoiceTap = async () => {
    if (isDirectActive) {
      await tilawaEngine.stopListening();
      return;
    }
    try {
      await tilawaEngine.startFreeListening();
    } catch (err) {
      onShowToast(
        err instanceof Error && err.message
          ? err.message
          : strings.voiceMicPermissionRequired
      );
    }
  };

  const isFriday = useMemo(() => new Date().getDay() === 5, []);
  const matchingSurahs = useMemo(
    () => quranRepo.searchSurahs(searchQuery),
    [searchQuery]
  );
  const matchingVerses = useMemo(
    () => (searchQuery.trim() ? quranRepo.searchVerses(searchQuery, 80) : []),
    [searchQuery]
  );

  const goalPages = state.dailyPagesGoal || 20;
  const ringRadius = 38;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringFrac = Math.min(1, pagesReadToday / goalPages);
  const ringOffset = ringCirc * (1 - ringFrac);

  const mushafPct = Math.min(
    100,
    Math.round(((state.cursorPage - 1) / 604) * 100)
  );
  const currentJuz = Math.min(30, Math.floor((state.cursorPage - 1) / 20) + 1);

  const last7Heatmap = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = addCairoDays(now, i - 6);
      const parts = getCairoDateParts(d);
      const weekday = new Intl.DateTimeFormat(
        isAr ? "ar-EG-u-nu-latn" : "en-US",
        {
        timeZone: "Africa/Cairo",
        weekday: "narrow",
      }).format(d);
      const count = state.completedSlots[parts.dateKey]?.length ?? 0;
      return {
        dateKey: parts.dateKey,
        dayNum: parts.day,
        weekday,
        count,
        isToday: i === 6,
      };
    });
  }, [state.completedSlots, isAr]);

  const nextVisual = PRAYER_VISUALS[countdown.slotId] ?? PRAYER_VISUALS.fajr;

  const localizedHeaderDate = useMemo(() => {
    if (!isAr) {
      return `${todaySchedule.weekdayShort}, ${todaySchedule.dateLabel}${
        todaySchedule.hijriLabel ? ` • ${todaySchedule.hijriLabel}` : ""
      }`;
    }
    const nowDate = new Date();
    const greg = toWesternNumerals(
      new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
        timeZone: "Africa/Cairo",
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(nowDate)
    );
    let hijri = "";
    try {
      hijri = toWesternNumerals(
        new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", {
          timeZone: "Africa/Cairo",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(nowDate)
      );
    } catch {
      hijri = todaySchedule.hijriLabel;
    }
    return hijri ? `${greg} • ${hijri}` : greg;
  }, [isAr, todaySchedule]);

  const localizedCountdownLabel = useMemo(() => {
    if (!isAr) return countdown.label;
    const slotNamesAr: Record<string, string> = {
      fajr: "ورد الفجر",
      dhuhr: "ورد الظهر",
      asr: "ورد العصر",
      maghrib: "ورد المغرب",
      isha: "ورد العشاء",
      extra: "ورد السحر والقيام",
    };
    const base = slotNamesAr[countdown.slotId] ?? countdown.label;
    return countdown.label.includes("Tomorrow") ? `${base} (غداً)` : base;
  }, [isAr, countdown.slotId, countdown.label]);

  const localizedCountdownSublabel = useMemo(() => {
    if (!isAr) return countdown.sublabel;
    return toWesternNumerals(
      countdown.sublabel
        .replace(/Tomorrow\s*•\s*/i, "غداً • ")
        .replace(/Adhan\s*\+\s*(\d+)m/i, "الأذان + $1 د")
        .replace(/Fajr\s*-\s*(\d+)m/i, "الفجر -$1 د")
    );
  }, [isAr, countdown.sublabel]);

  const formatRangeLocalized = (pages: number[]) => {
    if (!pages.length) {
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

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        height: "100dvh",
        width: "100%",
        backgroundColor: colors.background,
        display: "flex",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 620,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* 1. Polished Sticky App Header */}
        <header
          style={{
            padding:
              "calc(12px + env(safe-area-inset-top, 0px)) 16px 12px 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            borderBottom: `1px solid ${colors.cardBorder}`,
            backgroundColor: `${colors.background}e8`,
            backdropFilter: "blur(14px)",
            flexShrink: 0,
            zIndex: 20,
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
            <SquircleBadge
              color={colors.accentEmerald}
              size={44}
              radius={14}
              glow
            >
              <RubElHizbIcon size={23} />
            </SquircleBadge>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  color: colors.textPrimary,
                  fontSize: 18,
                  fontWeight: 800,
                  lineHeight: 1.2,
                  letterSpacing: "-0.01em",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isAr ? "القرآن والورد اليومي" : "Quran & Prayer Wird"}
              </div>
              <div
                style={{
                  color: colors.textSubtle,
                  fontSize: 12,
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  marginTop: 2,
                }}
              >
                <span
                  style={{
                    color: colors.accentEmerald,
                    display: "inline-flex",
                  }}
                >
                  <PinLocationIcon size={13} />
                </span>
                <span
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {state.location.label === "Imbaba, Giza" && isAr
                    ? "إمبابة، الجيزة"
                    : state.location.label}{" "}
                  •{" "}
                  {isAr
                    ? `صفحة ${strings.formatNumber(state.cursorPage)}/604`
                    : `p. ${state.cursorPage}/604`}
                </span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              onClick={onCycleTheme}
              className="qt-tap-btn"
              title={isAr ? "تغيير المظهر" : "Switch theme"}
              aria-label={isAr ? "تغيير المظهر" : "Switch theme"}
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.accentGold,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <PaletteSwatchIcon size={19} />
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              className="qt-tap-btn"
              title={strings.historyTitle}
              aria-label={strings.historyTitle}
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <HistoryIcon size={19} />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="qt-tap-btn"
              title={strings.settingsTitle}
              aria-label={strings.settingsTitle}
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: `${colors.accentEmerald}1e`,
                border: `1px solid ${colors.accentEmerald}55`,
                color: colors.accentEmerald,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SlidersGearIcon size={19} />
            </button>
          </div>
        </header>

        {/* Scrollable Main Column */}
        <main
          style={{
            flex: 1,
            overflowY: "auto",
            padding:
              "14px 14px calc(28px + env(safe-area-inset-bottom, 0px)) 14px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/* 2. Luxury Daily Wird & Next Prayer Hero Card */}
          <section
            style={{
              borderRadius: 24,
              background: `linear-gradient(145deg, ${colors.accentEmerald}1c 0%, ${colors.cardSurface} 58%, ${colors.accentGold}12 100%)`,
              border: `1.2px solid ${colors.accentEmerald}4d`,
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: 14,
              boxShadow: colors.isDark
                ? "0 14px 36px rgba(0, 0, 0, 0.38)"
                : "0 10px 28px rgba(15, 23, 42, 0.06)",
            }}
          >
            {/* Top Date + Streak Badges */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "5px 11px",
                  borderRadius: 999,
                  backgroundColor: `${colors.pillBackground}cc`,
                  border: `1px solid ${colors.pillBorder}`,
                  fontSize: 11.5,
                  fontWeight: 650,
                  color: colors.textSubtle,
                }}
              >
                <span
                  style={{
                    color: colors.accentEmerald,
                    display: "inline-flex",
                  }}
                >
                  <CalendarPlanIcon size={13} />
                </span>
                <span>{localizedHeaderDate}</span>
              </div>

              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "5px 11px",
                  borderRadius: 999,
                  backgroundColor: `${colors.accentGold}20`,
                  border: `1px solid ${colors.accentGold}55`,
                  fontSize: 11.5,
                  fontWeight: 750,
                  color: colors.accentGold,
                }}
              >
                <FlameStreakIcon size={14} />
                <span className="tnum">
                  {isAr
                    ? `${strings.formatNumber(streakDays)} يوم متتالي`
                    : `${streakDays}d streak`}
                </span>
              </div>
            </div>

            {/* Center Ring + Next Reading Window */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "92px minmax(0, 1fr)",
                gap: 14,
                alignItems: "center",
              }}
            >
              <div
                style={{
                  width: 92,
                  height: 92,
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="92" height="92" viewBox="0 0 92 92">
                  <circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    fill="none"
                    stroke={colors.pillBorder}
                    strokeWidth="7.5"
                  />
                  <circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    fill="none"
                    stroke={colors.accentEmerald}
                    strokeWidth="7.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 46 46)"
                    style={{ transition: "stroke-dashoffset 320ms ease" }}
                  />
                </svg>
                <div
                  className="tnum"
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    textAlign: "center",
                  }}
                >
                  <span
                    style={{
                      fontSize: 18,
                      fontWeight: 800,
                      color: colors.textPrimary,
                      lineHeight: 1.05,
                    }}
                  >
                    {strings.formatNumber(pagesReadToday)}/
                    {strings.formatNumber(goalPages)}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: colors.textSubtle,
                      marginTop: 2,
                    }}
                  >
                    {isAr ? "صفحة اليوم" : "PAGES"}
                  </span>
                </div>
              </div>

              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    color: nextVisual.accent,
                    fontSize: 12,
                    fontWeight: 750,
                    marginBottom: 3,
                  }}
                >
                  {nextVisual.renderIcon(16)}
                  <span>
                    {isAr ? "موعد الورد القادم" : "Next Reading Window"}
                  </span>
                </div>

                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 800,
                    color: colors.textPrimary,
                    lineHeight: 1.2,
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
                    fontSize: 22,
                    fontWeight: 850,
                    color: colors.accentEmerald,
                    lineHeight: 1.2,
                    marginTop: 2,
                  }}
                >
                  {formatCountdown(countdown.remainingSec, isAr)}
                </div>

                <div
                  className="tnum"
                  style={{
                    fontSize: 12,
                    color: colors.textSubtle,
                    marginTop: 4,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    flexWrap: "wrap",
                  }}
                >
                  <BellAlarmIcon size={13} />
                  <span>
                    {localizedCountdownSublabel} ←{" "}
                    <strong style={{ color: colors.textPrimary }}>
                      {formatCairoTime(countdown.targetTime)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Hero CTA Row: Read Assigned 4-Page Wird + Voice Direct Recite */}
            <div style={{ display: "flex", gap: 9, alignItems: "center" }}>
              <button
                type="button"
                className="qt-tap-btn"
                onClick={() =>
                  onOpenWirdSlot(countdown.pages, countdown.slotId)
                }
                style={{
                  flex: 1,
                  minHeight: 48,
                  borderRadius: 15,
                  background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 800,
                  padding: "0 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  boxShadow: `0 8px 22px ${colors.accentEmerald}3d`,
                }}
              >
                <OpenMushafIcon size={19} />
                <span>
                  {isAr
                    ? `ابدأ القراءة (${formatRangeLocalized(countdown.pages)})`
                    : `Read ${formatRangeLocalized(countdown.pages)} Now`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDirectVoiceTap}
                className={`qt-tap-btn ${isDirectActive ? "qt-pulse" : ""}`}
                title={
                  isAr
                    ? "اقرأ بصوتك للانتقال التلقائي للآية"
                    : "Recite aloud to jump straight to your verse"
                }
                aria-label="Voice direct recitation"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 15,
                  backgroundColor: isDirectActive
                    ? colors.accentEmerald
                    : colors.pillBackground,
                  border: `1.2px solid ${
                    isDirectActive ? colors.accentEmerald : colors.pillBorder
                  }`,
                  color: isDirectActive ? "#FFFFFF" : colors.accentEmerald,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <VoiceWaveIcon size={21} />
              </button>
            </div>

            {/* Optional Session Niyyah Renewal & Contextual Fada'il Pill on Wird Page */}
            <div style={{ margin: "-4px -10px -6px" }}>
              <NiyyahSessionPill
                surahId={
                  quranRepo.getFirstVerseForPage(
                    countdown.pages[0] ?? state.cursorPage
                  ).surahId
                }
                currentPage={countdown.pages[0] ?? state.cursorPage}
                activePages={countdown.pages}
                renewedInSession={homeNiyyahRenewed}
                strings={strings}
                colors={colors}
                onOpen={() => setShowHomeNiyyahModal(true)}
              />
            </div>

            {isDirectActive && (
              <div
                style={{
                  borderRadius: 12,
                  backgroundColor: `${colors.accentEmerald}1c`,
                  border: `1px solid ${colors.accentEmerald}55`,
                  padding: "8px 12px",
                  fontSize: 12.5,
                  fontWeight: 650,
                  color: colors.accentEmerald,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span>
                  {isAr
                    ? "🎙️ جارٍ الاستماع لتلاوتك لفتح السورة تلقائياً..."
                    : "🎙️ Listening… recite any verse to open Mushaf"}
                </span>
                <button
                  type="button"
                  onClick={() => tilawaEngine.stopListening()}
                  style={{ fontWeight: 800 }}
                >
                  ✕
                </button>
              </div>
            )}
          </section>

          {/* 3. Icon-Rich 3-Tab Segmented Switcher */}
          <nav
            aria-label="Home sections"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 6,
              padding: 5,
              borderRadius: 18,
              backgroundColor: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
            }}
          >
            {(
              [
                {
                  id: "wird",
                  label: isAr ? "ورد الصلوات" : "Prayer Wird",
                  icon: <MosqueArchIcon size={16} />,
                },
                {
                  id: "surahs",
                  label: isAr ? "المصحف (114)" : "Mushaf (114)",
                  icon: <OpenMushafIcon size={16} />,
                },
                {
                  id: "schedule",
                  label: isAr ? "خطة 7 أيام" : "7-Day Plan",
                  icon: <CalendarPlanIcon size={16} />,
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
                  style={{
                    minHeight: 42,
                    borderRadius: 13,
                    backgroundColor: active
                      ? `${colors.accentEmerald}22`
                      : "transparent",
                    border: `1px solid ${
                      active ? `${colors.accentEmerald}66` : "transparent"
                    }`,
                    color: active ? colors.accentEmerald : colors.textSubtle,
                    fontSize: 12.5,
                    fontWeight: active ? 800 : 650,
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
          </nav>

          {/* ================= TAB 1: TODAY'S PRAYER WIRD TIMELINE ================= */}
          {activeTab === "wird" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {/* Yesterday Catch-Up Nudge */}
              {yesterdayMissedSlots > 0 && !dismissedCatchup && (
                <div
                  style={{
                    borderRadius: 18,
                    backgroundColor: `${colors.accentGold}18`,
                    border: `1px solid ${colors.accentGold}55`,
                    padding: "12px 14px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <strong style={{ color: colors.accentGold, fontSize: 13 }}>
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
                  <div style={{ fontSize: 12.5, color: colors.textSubtle }}>
                    {isAr
                      ? `توقف المؤشر تلقائياً عند ص ${strings.formatNumber(state.cursorPage)} حتى لا تفوتك أي صفحة.`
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
                        padding: "6px 12px",
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {isAr
                        ? "قرأتها ورقياً (+4 صفحات) ←"
                        : "Advance +4p read on paper →"}
                    </button>
                  </div>
                </div>
              )}

              {/* Section Subtitle */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "2px 4px",
                }}
              >
                <span
                  style={{
                    fontSize: 13.5,
                    fontWeight: 800,
                    color: colors.textPrimary,
                  }}
                >
                  {isAr
                    ? "مواقيت إمبابة وأوراد اليوم (4 صفحات لكل صلاة)"
                    : "Imbaba Prayer Schedule & 4-Page Wirds"}
                </span>
                <span
                  className="tnum"
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: colors.accentEmerald,
                  }}
                >
                  {strings.formatNumber(slotsDoneToday)}/
                  {strings.formatNumber(5)} {isAr ? "مكتمل" : "done"}
                </span>
              </div>

              {/* Optional Pre-Fajr Extra Reading Card */}
              {todaySchedule.extraSlot.enabled && (
                <article
                  className="qt-card-hover"
                  style={{
                    borderRadius: 20,
                    backgroundColor: todaySchedule.extraSlot.done
                      ? `${colors.accentEmerald}12`
                      : colors.cardSurface,
                    border: `1.2px dashed ${
                      todaySchedule.extraSlot.done
                        ? colors.accentEmerald
                        : `${PRAYER_VISUALS.extra.accent}77`
                    }`,
                    padding: "14px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 11,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <SquircleBadge
                      color={PRAYER_VISUALS.extra.accent}
                      size={46}
                      radius={15}
                    >
                      {PRAYER_VISUALS.extra.renderIcon(23)}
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
                            fontSize: 15.5,
                            fontWeight: 800,
                            color: colors.textPrimary,
                          }}
                        >
                          {isAr ? "ورد السحر والقيام" : "Pre-Fajr Extra Wird"}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 750,
                            padding: "2px 8px",
                            borderRadius: 999,
                            backgroundColor: `${PRAYER_VISUALS.extra.accent}22`,
                            color: PRAYER_VISUALS.extra.accent,
                          }}
                        >
                          {todaySchedule.extraSlot.locked
                            ? isAr
                              ? "🔒 ثابت"
                              : "🔒 Locked"
                            : isAr
                              ? "إضافي"
                              : "Bonus"}
                        </span>
                      </div>
                      <div
                        className="tnum"
                        style={{
                          fontSize: 12,
                          color: colors.textSubtle,
                          marginTop: 3,
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <span>
                          {isAr
                            ? `الفجر ${todaySchedule.extraSlot.offsetMin} د`
                            : `Fajr ${todaySchedule.extraSlot.offsetMin}m`}
                        </span>
                        <span>•</span>
                        <span
                          style={{
                            color: PRAYER_VISUALS.extra.accent,
                            fontWeight: 700,
                          }}
                        >
                          {formatCairoTime(todaySchedule.extraSlot.readingTime)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      paddingTop: 10,
                      borderTop: `1px solid ${colors.cardBorder}`,
                    }}
                  >
                    <span style={{ fontSize: 12, color: colors.textSubtle }}>
                      {isAr
                        ? `مراجعة من ص ${strings.formatNumber(state.cursorPage)} دون تحريك المؤشر`
                        : `Opens p. ${state.cursorPage} without shifting main slots`}
                    </span>

                    <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="qt-tap-btn"
                        onClick={() =>
                          onOpenWirdSlot(
                            todaySchedule.slots[0]?.assignedPages ?? [
                              state.cursorPage,
                            ],
                            "extra"
                          )
                        }
                        style={{
                          height: 38,
                          padding: "0 13px",
                          borderRadius: 12,
                          backgroundColor: colors.pillBackground,
                          border: `1px solid ${colors.pillBorder}`,
                          color: colors.textPrimary,
                          fontSize: 12.5,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <OpenMushafIcon size={15} />
                        <span>{isAr ? "قراءة" : "Read"}</span>
                      </button>

                      <button
                        type="button"
                        className="qt-tap-btn"
                        onClick={onToggleExtraDone}
                        style={{
                          height: 38,
                          padding: "0 13px",
                          borderRadius: 12,
                          backgroundColor: todaySchedule.extraSlot.done
                            ? colors.accentEmerald
                            : "transparent",
                          border: `1.2px solid ${
                            todaySchedule.extraSlot.done
                              ? colors.accentEmerald
                              : colors.pillBorder
                          }`,
                          color: todaySchedule.extraSlot.done
                            ? "#FFFFFF"
                            : colors.textPrimary,
                          fontSize: 12.5,
                          fontWeight: 750,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <CheckCircleIcon size={15} />
                        <span>
                          {todaySchedule.extraSlot.done
                            ? isAr
                              ? "تم"
                              : "Done"
                            : isAr
                              ? "إتمام"
                              : "Done"}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              )}

              {/* 5 Obligatory Prayer Cards */}
              {todaySchedule.slots.map((slot) => {
                const vis = PRAYER_VISUALS[slot.id];
                const isNext = countdown.slotId === slot.id && !slot.done;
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
                    <article
                      className="qt-card-hover"
                      style={{
                        borderRadius: 20,
                        backgroundColor: slot.done
                          ? `${colors.accentEmerald}13`
                          : colors.cardSurface,
                        border: `${isNext ? "1.5px" : "1px"} solid ${
                          isNext
                            ? colors.accentEmerald
                            : slot.done
                              ? `${colors.accentEmerald}66`
                              : colors.cardBorder
                        }`,
                        padding: "14px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 11,
                        boxShadow: isNext
                          ? `0 8px 24px ${colors.accentEmerald}22`
                          : "none",
                      }}
                    >
                      {/* Top Row: Colored Time-of-Day Squircle Icon + Prayer Info + Calligraphic Surah Emblem */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <SquircleBadge
                          color={vis.accent}
                          size={46}
                          radius={15}
                          glow={isNext}
                        >
                          {vis.renderIcon(23)}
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
                                fontSize: 16.5,
                                fontWeight: 800,
                                color: colors.textPrimary,
                              }}
                            >
                              {isAr ? slot.nameAr : slot.nameEn}
                            </span>
                            {!isAr && (
                              <span
                                style={{
                                  fontSize: 14,
                                  color: colors.textSubtle,
                                  fontWeight: 600,
                                }}
                              >
                                {slot.nameAr}
                              </span>
                            )}
                            {isNext && (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  padding: "2px 8px",
                                  borderRadius: 999,
                                  backgroundColor: `${colors.accentEmerald}24`,
                                  color: colors.accentEmerald,
                                }}
                              >
                                {isAr ? "القادم" : "NEXT"}
                              </span>
                            )}
                          </div>

                          {/* Adhan & Post-Prayer Reading Time Chips */}
                          <div
                            className="tnum"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                              marginTop: 5,
                              fontSize: 12,
                            }}
                          >
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "2px 8px",
                                borderRadius: 8,
                                backgroundColor: colors.pillBackground,
                                color: colors.textSubtle,
                                fontWeight: 650,
                              }}
                            >
                              <MosqueArchIcon size={12} />
                              <span>
                                {isAr ? "الأذان" : "Adhan"}{" "}
                                <strong style={{ color: colors.textPrimary }}>
                                  {formatCairoTime(slot.prayerTime)}
                                </strong>
                              </span>
                            </span>

                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "2px 8px",
                                borderRadius: 8,
                                backgroundColor: `${colors.accentEmerald}1c`,
                                color: colors.accentEmerald,
                                fontWeight: 750,
                              }}
                            >
                              <BellAlarmIcon size={12} />
                              <span>
                                {formatCairoTime(slot.readingTime)} (+
                                {strings.formatNumber(slot.spacingMin)}
                                {isAr ? "د" : "m"})
                              </span>
                            </span>
                          </div>
                        </div>

                        {/* King Fahd Calligraphic Surah Header Ligature */}
                        {firstSurah && (
                          <div
                            title={surahRangeText}
                            style={{
                              fontFamily: '"QuranChapterHeaders", serif',
                              fontSize: 29,
                              color: slot.done
                                ? colors.accentEmerald
                                : colors.accentGold,
                              lineHeight: 1,
                              flexShrink: 0,
                              padding: "0 4px",
                            }}
                          >
                            {firstSurah.headerChar}
                          </div>
                        )}
                      </div>

                      {/* Bottom Row: Assigned Dynamic Page Range + Tactile Read & Complete Buttons */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          paddingTop: 10,
                          borderTop: `1px solid ${colors.cardBorder}`,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            className="tnum"
                            style={{
                              fontSize: 14,
                              fontWeight: 800,
                              color: slot.coveredByExtra
                                ? colors.accentEmerald
                                : colors.textPrimary,
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            <span>
                              {formatRangeLocalized(slot.assignedPages)}
                            </span>
                            {!slot.coveredByExtra &&
                              slot.assignedPages.length > 0 && (
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 650,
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
                                    fontSize: 10.8,
                                    fontWeight: 800,
                                    padding: "1px 7px",
                                    borderRadius: 999,
                                    backgroundColor: `${colors.accentGold}24`,
                                    border: `1px solid ${colors.accentGold}66`,
                                    color: colors.accentGold,
                                  }}
                                >
                                  {isAr
                                    ? `−${strings.formatNumber(slot.reducedByExtra ?? 0)} ص بفضل الزيادة`
                                    : `−${slot.reducedByExtra}p from extra`}
                                </span>
                              )}
                            {slot.done &&
                              slot.assignedPages.length >
                                (slot.basePageCount ?? 4) && (
                                <span
                                  style={{
                                    fontSize: 10.8,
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
                          {slot.coveredByExtra ? (
                            <div
                              style={{
                                fontSize: 12,
                                color: colors.textSubtle,
                              }}
                            >
                              {isAr
                                ? "تم تغطية ورد هذه الصلاة من قراءتك الإضافية اليوم"
                                : "Quota covered by your extra reading today"}
                            </div>
                          ) : (
                            surahRangeText && (
                              <div
                                style={{
                                  fontSize: 12,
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

                        <div style={{ display: "flex", gap: 7, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="qt-tap-btn"
                            onClick={() =>
                              onOpenWirdSlot(
                                slot.assignedPages.length > 0
                                  ? slot.assignedPages
                                  : [state.cursorPage],
                                slot.id
                              )
                            }
                            style={{
                              height: 38,
                              padding: "0 13px",
                              borderRadius: 12,
                              backgroundColor: colors.pillBackground,
                              border: `1px solid ${colors.pillBorder}`,
                              color: colors.textPrimary,
                              fontSize: 12.5,
                              fontWeight: 700,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <OpenMushafIcon size={15} />
                            <span>
                              {slot.coveredByExtra
                                ? isAr
                                  ? "+ زيادة"
                                  : "+ Extra"
                                : isAr
                                  ? "قراءة"
                                  : "Read"}
                            </span>
                          </button>

                          {slot.coveredByExtra && !slot.done ? (
                            <span
                              style={{
                                height: 38,
                                padding: "0 12px",
                                borderRadius: 12,
                                backgroundColor: `${colors.accentEmerald}1c`,
                                border: `1px solid ${colors.accentEmerald}66`,
                                color: colors.accentEmerald,
                                fontSize: 12,
                                fontWeight: 800,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                              }}
                            >
                              <CheckCircleIcon size={14} />
                              <span>{isAr ? "مُغطّى" : "Covered"}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="qt-tap-btn"
                              onClick={() => onToggleSlotDone(slot.id)}
                              aria-pressed={slot.done}
                              style={{
                                height: 38,
                                padding: "0 13px",
                                borderRadius: 12,
                                backgroundColor: slot.done
                                  ? colors.accentEmerald
                                  : `${colors.accentEmerald}18`,
                                border: `1.2px solid ${colors.accentEmerald}`,
                                color: slot.done
                                  ? "#FFFFFF"
                                  : colors.accentEmerald,
                                fontSize: 12.5,
                                fontWeight: 800,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                              }}
                            >
                              <CheckCircleIcon size={15} />
                              <span>
                                {slot.done
                                  ? isAr
                                    ? "مكتمل"
                                    : "Done"
                                  : isAr
                                    ? `+${strings.formatNumber(slot.assignedPages.length || 4)} ص`
                                    : `+${slot.assignedPages.length || 4}p`}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>

                    {/* Subtle Shuruq / Sunrise Divider right after Fajr */}
                    {slot.id === "fajr" && (
                      <div
                        className="tnum"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                          fontSize: 11.5,
                          color: colors.textSubtle,
                          padding: "1px 0",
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
                          {formatCairoTime(todaySchedule.sunrise)}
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
          )}

          {/* ================= TAB 2: 114 SURAHS, SEARCH & BOOKMARKS ================= */}
          {activeTab === "surahs" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {/* Friday Surah Al-Kahf Reminder */}
              {isFriday && (
                <button
                  type="button"
                  onClick={() => onOpenSurah(18, 1)}
                  className="qt-card-hover"
                  style={{
                    width: "100%",
                    borderRadius: 18,
                    backgroundColor: `${colors.accentGold}1e`,
                    border: `1.2px solid ${colors.accentGold}77`,
                    padding: "12px 14px",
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
                        fontSize: 14,
                        fontWeight: 800,
                      }}
                    >
                      {strings.fridayKahfTitle}
                    </div>
                    <div style={{ color: colors.textSubtle, fontSize: 12 }}>
                      {strings.fridayKahfSubtitle}
                    </div>
                  </div>
                  <span
                    style={{
                      color: colors.accentGold,
                      fontWeight: 800,
                      fontSize: 13,
                    }}
                  >
                    {strings.readNowArrow}
                  </span>
                </button>
              )}

              {/* Continue Last Read Banner */}
              {lastRead && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenSurah(lastRead.surahId, lastRead.verseNumber)
                  }
                  className="qt-card-hover"
                  style={{
                    borderRadius: 18,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.accentEmerald}66`,
                    padding: "12px 14px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    textAlign: "start",
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 11 }}
                  >
                    <SquircleBadge
                      color={colors.accentEmerald}
                      size={40}
                      radius={12}
                    >
                      <OpenMushafIcon size={18} />
                    </SquircleBadge>
                    <div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: colors.accentEmerald,
                        }}
                      >
                        {isAr ? "متابعة آخر موضع قراءة" : "Continue Reading"}
                      </div>
                      <div
                        style={{
                          fontSize: 14.5,
                          fontWeight: 800,
                          color: colors.textPrimary,
                        }}
                      >
                        {strings.surahName(
                          quranRepo.getSurah(lastRead.surahId)
                        )}{" "}
                        • {strings.verseNumberLabel(lastRead.verseNumber)}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: 999,
                      backgroundColor: `${colors.accentEmerald}22`,
                      color: colors.accentEmerald,
                      fontSize: 12,
                      fontWeight: 750,
                    }}
                  >
                    {strings.continueArrow}
                  </span>
                </button>
              )}

              {/* Search Bar + All / Bookmarks Filter */}
              <div style={{ display: "flex", gap: 8 }}>
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    borderRadius: 15,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: "0 13px",
                    minHeight: 44,
                  }}
                >
                  <span
                    style={{ color: colors.textSubtle, display: "inline-flex" }}
                  >
                    <SearchLensIcon size={17} />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={strings.searchPlaceholder}
                    style={{
                      flex: 1,
                      border: "none",
                      background: "transparent",
                      color: colors.textPrimary,
                      fontSize: 13.5,
                      outline: "none",
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      style={{ color: colors.textSubtle, fontSize: 13 }}
                    >
                      ✕
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setSurahSubTab((t) => (t === "all" ? "bookmarks" : "all"))
                  }
                  style={{
                    padding: "0 13px",
                    borderRadius: 15,
                    backgroundColor:
                      surahSubTab === "bookmarks"
                        ? `${colors.accentGold}24`
                        : colors.cardSurface,
                    border: `1px solid ${
                      surahSubTab === "bookmarks"
                        ? colors.accentGold
                        : colors.cardBorder
                    }`,
                    color:
                      surahSubTab === "bookmarks"
                        ? colors.accentGold
                        : colors.textSubtle,
                    fontSize: 12.5,
                    fontWeight: 750,
                    whiteSpace: "nowrap",
                  }}
                >
                  ★ {strings.formatNumber(bookmarks.length)}
                </button>
              </div>

              {surahSubTab === "bookmarks" ? (
                bookmarks.length === 0 ? (
                  <div
                    style={{
                      borderRadius: 18,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      padding: "28px 16px",
                      textAlign: "center",
                      color: colors.textSubtle,
                      fontSize: 13.5,
                    }}
                  >
                    {strings.noBookmarksTitle}
                  </div>
                ) : (
                  bookmarks.map((bm) => {
                    const s = quranRepo.getSurah(bm.surahId);
                    return (
                      <div
                        key={bm.verseKey}
                        className="qt-card-hover"
                        style={{
                          borderRadius: 16,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          padding: "12px 14px",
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
                          <div>
                            <div
                              style={{
                                fontSize: 14.5,
                                fontWeight: 750,
                                color: colors.textPrimary,
                              }}
                            >
                              {strings.surahName(s)} •{" "}
                              {strings.verseNumberLabel(bm.verseNumber)}
                            </div>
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
                  })
                )
              ) : (
                <>
                  {/* Direct Verse Search Hits */}
                  {matchingVerses.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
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
                              style={{
                                fontSize: 12,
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

                  {/* 114 Surahs List with Octagonal Star Medallions & King Fahd Calligraphy */}
                  {matchingSurahs.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onOpenSurah(s.id, 1)}
                      className="qt-card-hover"
                      style={{
                        borderRadius: 18,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        padding: "11px 14px",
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
                          gap: 12,
                          minWidth: 0,
                        }}
                      >
                        <OctagonalVerseMedallion
                          label={strings.formatNumber(s.id)}
                          accent={colors.accentEmerald}
                          bg={colors.pillBackground}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 15,
                              fontWeight: 750,
                              color: colors.textPrimary,
                            }}
                          >
                            {strings.surahName(s)}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: colors.textSubtle,
                              marginTop: 2,
                            }}
                          >
                            {s.isMeccan
                              ? strings.meccanLabel
                              : strings.medinanLabel}{" "}
                            • {strings.versesAndPageMeta(s.versesCount, s.startPage)}
                          </div>
                        </div>
                      </div>

                      <span
                        style={{
                          fontFamily: '"QuranChapterHeaders", serif',
                          fontSize: 31,
                          color: colors.accentGold,
                          lineHeight: 1,
                          flexShrink: 0,
                        }}
                      >
                        {s.headerChar}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}

          {/* ================= TAB 3: 7-DAY SCHEDULE, STREAK & KHATMA ================= */}
          {activeTab === "schedule" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* 2x2 Rich Squircle-Icon KPI Tiles */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    borderRadius: 20,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: "14px",
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                  }}
                >
                  <SquircleBadge
                    color={colors.accentGold}
                    size={42}
                    radius={13}
                  >
                    <FlameStreakIcon size={20} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 11.5, color: colors.textSubtle }}>
                      {isAr ? "السلسلة اليومية" : "Daily Streak"}
                    </div>
                    <div
                      className="tnum"
                      style={{
                        fontSize: 19,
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
                  style={{
                    borderRadius: 20,
                    backgroundColor: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: "14px",
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                  }}
                >
                  <SquircleBadge
                    color={colors.accentEmerald}
                    size={42}
                    radius={13}
                  >
                    <CalendarPlanIcon size={20} />
                  </SquircleBadge>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11.5, color: colors.textSubtle }}>
                      {isAr ? "ختم المصحف المتوقع" : "Projected Khatma"}
                    </div>
                    <div
                      className="tnum"
                      style={{
                        fontSize: 14.5,
                        fontWeight: 800,
                        color: colors.textPrimary,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {isAr
                        ? toWesternNumerals(
                            new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
                              timeZone: "Africa/Cairo",
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            }).format(addCairoDays(new Date(), daysRemainingForKhatma))
                          )
                        : projectedFinishDateLabel}
                    </div>
                    <div style={{ fontSize: 11, color: colors.accentEmerald }}>
                      ~{strings.formatNumber(daysRemainingForKhatma)}
                      {isAr ? " يوم متبقٍ" : "d left"}
                    </div>
                  </div>
                </div>
              </div>

              {/* 604-Page Mushaf Progress Card */}
              <div
                style={{
                  borderRadius: 20,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: "15px",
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
                  <span style={{ fontSize: 14, fontWeight: 800 }}>
                    {isAr ? "تقدّم ختمة المصحف" : "604-Page Mushaf Progress"}
                  </span>
                  <span
                    className="tnum"
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: colors.accentEmerald,
                      padding: "3px 10px",
                      borderRadius: 999,
                      backgroundColor: `${colors.accentEmerald}20`,
                    }}
                  >
                    {isAr
                      ? `ص ${strings.formatNumber(state.cursorPage)} / 604 (${strings.formatNumber(mushafPct)}%)`
                      : `p. ${state.cursorPage} / 604 (${mushafPct}%)`}
                  </span>
                </div>

                <div
                  style={{
                    width: "100%",
                    height: 10,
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
                      backgroundColor: colors.accentEmerald,
                      transition: "width 240ms ease",
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 12,
                    color: colors.textSubtle,
                  }}
                >
                  <span>
                    {isAr
                      ? `الجزء ${strings.formatNumber(currentJuz)} من 30`
                      : `Juz ${currentJuz} of 30`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenPage(state.cursorPage)}
                    style={{
                      color: colors.accentEmerald,
                      fontWeight: 750,
                    }}
                  >
                    {isAr
                      ? `افتح صفحة ${strings.formatNumber(state.cursorPage)} ←`
                      : `Open Page ${state.cursorPage} →`}
                  </button>
                </div>
              </div>

              {/* 7-Day Consistency Dot Matrix */}
              <div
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
                  <span style={{ fontSize: 13.5, fontWeight: 800 }}>
                    {isAr ? "انتظام آخر 7 أيام" : "Last 7 Days Consistency"}
                  </span>
                  <span style={{ fontSize: 11.5, color: colors.textSubtle }}>
                    {isAr ? "5 نقاط = 20 صفحة" : "5 dots = 20 pages"}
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
                        borderRadius: 14,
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
                        style={{ fontSize: 13, fontWeight: 800 }}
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

              {/* 7-Day Computed Imbaba Prayer & Reading Table */}
              <div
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
                  <span style={{ fontSize: 14, fontWeight: 800 }}>
                    {isAr ? "جدول الأيام السبعة القادمة" : "7-Day Imbaba Plan"}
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
                                ? ["الفجر", "الظهر", "العصر", "المغرب", "العشاء"][
                                    idx
                                  ]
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
                        const dayRange = [
                          day.slots[0].assignedPages[0],
                          day.slots[4].assignedPages[3],
                        ];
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
                                const dInst = addCairoDays(new Date(), dIdx);
                                const wdAr = toWesternNumerals(
                                  new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
                                    timeZone: "Africa/Cairo",
                                    weekday: "short",
                                  }).format(dInst)
                                );
                                const dmAr = toWesternNumerals(
                                  new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
                                    timeZone: "Africa/Cairo",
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
                                    : s.prayerTime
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
                                onClick={() => onOpenPage(dayRange[0])}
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
          )}
        </main>
      </div>

      <NiyyahRewardsModal
        isOpen={showHomeNiyyahModal}
        surahId={
          quranRepo.getFirstVerseForPage(
            countdown.pages[0] ?? state.cursorPage
          ).surahId
        }
        currentPage={countdown.pages[0] ?? state.cursorPage}
        activePages={countdown.pages}
        strings={strings}
        colors={colors}
        onClose={() => setShowHomeNiyyahModal(false)}
        onConfirmed={(count) => {
          setHomeNiyyahRenewed(true);
          onShowToast(
            isAr
              ? `تقبّل الله • تم استحضار ${strings.formatNumber(count)} نوايا للتلاوة والتدبر`
              : `Intentions renewed (${count} active intentions)`
          );
        }}
        onJumpToVerse={(targetSid, targetAy) =>
          onOpenSurah(targetSid, targetAy)
        }
      />
    </div>
  );
};
