import React, { useMemo, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import {
  formatChapterStorageKey,
  formatMegabytes,
  getReciterById,
  POPULAR_SHEIKH_RECITERS,
  sheikhRecitationService,
  useSheikhRecitationState,
  type SheikhFollowMode,
  type SheikhRepeatMode,
} from "../engine/sheikhRecitationService";

const SPEED_STEPS = [0.75, 1, 1.25, 1.5] as const;
const JUZ_30_SURAHS = Array.from({ length: 37 }, (_, i) => 78 + i);

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const HeadphoneReciterIcon: React.FC<{ size?: number }> = ({
  size = 18,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
    <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
  </svg>
);

export interface SheikhMiniPlayerProps {
  currentReaderSurahId: number;
  currentReaderAyah: number;
  playlistSurahs?: number[];
  strings: AppStrings;
  colors: ThemeColors;
  onOpenSheet: () => void;
  onShowToast?: (msg: string) => void;
}

export const SheikhRecitationMiniPlayer: React.FC<SheikhMiniPlayerProps> =
  React.memo(
    ({
      currentReaderSurahId,
      currentReaderAyah,
      playlistSurahs,
      strings,
      colors,
      onOpenSheet,
      onShowToast,
    }) => {
      const snap = useSheikhRecitationState();
      const isAr = strings.isArabic;

      const isActive =
        snap.isPlaying ||
        snap.isPaused ||
        snap.isLoadingAudio ||
        snap.currentSurahId !== null;

      if (!isActive) return null;

      const reciter = getReciterById(snap.selectedReciterId);
      const activeSurahId = snap.currentSurahId ?? currentReaderSurahId;
      const activeAyah = snap.currentAyah ?? currentReaderAyah;
      const surahInfo = quranRepo.getSurah(activeSurahId);
      const isSavedOffline = sheikhRecitationService.isChapterDownloaded(
        reciter.id,
        activeSurahId
      );
      const isDownloadingThis =
        snap.activeDownload?.reciterId === reciter.id &&
        snap.activeDownload?.currentSurahId === activeSurahId;

      const progressPct =
        snap.durationSec > 0
          ? Math.min(100, Math.max(0, (snap.currentTimeSec / snap.durationSec) * 100))
          : 0;

      const syncLabel =
        snap.syncSource === "tilawa-ai" || snap.followMode === "ai-model"
          ? isAr
            ? "🧠 الذكاء الاصطناعي يستمع للشيخ"
            : "🧠 AI Model Hearing"
          : snap.syncSource === "segments"
            ? isAr
              ? "✦ متابعة كلمة بكلمة"
              : "✦ Word-by-Word Sync"
            : isAr
              ? "◈ متابعة الآية"
              : "◈ Verse Sync";

      const handleCycleSpeed = () => {
        const idx = SPEED_STEPS.indexOf(
          snap.playbackRate as (typeof SPEED_STEPS)[number]
        );
        const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
        sheikhRecitationService.setPlaybackRate(next);
      };

      const handleQuickDownloadOrOpen = async () => {
        if (isDownloadingThis) {
          sheikhRecitationService.cancelDownload();
          return;
        }
        if (isSavedOffline) {
          onOpenSheet();
          return;
        }
        const ok = await sheikhRecitationService.downloadChapters(reciter.id, [
          activeSurahId,
        ]);
        if (ok && onShowToast) {
          onShowToast(
            isAr
              ? `تم حفظ ${strings.surahName(surahInfo)} بصوت ${reciter.nameAr} بدون إنترنت`
              : `Saved ${strings.surahName(surahInfo)} (${reciter.nameEn}) offline`
          );
        }
      };

      return (
        <div
          dir={isAr ? "rtl" : "ltr"}
          data-sheikh-mini-player="1"
          style={{
            borderRadius: 18,
            backgroundColor: colors.isDark
              ? "rgba(11, 18, 32, 0.94)"
              : "rgba(255, 253, 248, 0.96)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            border: `1.3px solid ${reciter.accent}77`,
            boxShadow: colors.isDark
              ? "0 14px 34px rgba(0, 0, 0, 0.58)"
              : "0 10px 28px rgba(15, 23, 42, 0.14)",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Interactive Audio Scrubber Track */}
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPct)}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const rawFrac = (e.clientX - rect.left) / rect.width;
              const frac = isAr ? 1 - rawFrac : rawFrac;
              sheikhRecitationService.seekToFraction(frac);
            }}
            style={{
              width: "100%",
              height: 5,
              backgroundColor: colors.pillBackground,
              cursor: "pointer",
              position: "relative",
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: "100%",
                background: `linear-gradient(90deg, ${reciter.accent}, ${colors.accentGold})`,
                transition: "width 140ms linear",
              }}
            />
          </div>

          <div
            style={{
              padding: "8px 11px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {/* Reciter Name & Live Ayah / Sync Badge (Tappable to open Sheet) */}
            <button
              type="button"
              onClick={onOpenSheet}
              className="qt-tap-btn"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                minWidth: 0,
                flex: 1,
                textAlign: "start",
              }}
            >
              <span
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 11,
                  backgroundColor: `${reciter.accent}22`,
                  border: `1px solid ${reciter.accent}66`,
                  color: reciter.accent,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <HeadphoneReciterIcon size={17} />
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12.6,
                    fontWeight: 850,
                    color: colors.textPrimary,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  <span>{isAr ? reciter.nameAr : reciter.nameEn}</span>
                  <span style={{ color: reciter.accent, fontSize: 10.5 }}>▴</span>
                </div>
                <div
                  className="tnum"
                  style={{
                    fontSize: 10.8,
                    color: colors.textSubtle,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  <strong style={{ color: reciter.accent }}>
                    {surahInfo ? strings.surahName(surahInfo) : activeSurahId}:
                    {activeAyah}
                  </strong>
                  <span>•</span>
                  <span>{syncLabel}</span>
                  {snap.durationSec > 0 && (
                    <>
                      <span>•</span>
                      <span>
                        {formatClock(snap.currentTimeSec)}/
                        {formatClock(snap.durationSec)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </button>

            {/* Transport & Offline Controls */}
            <div
              className="tnum"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => sheikhRecitationService.stepAyah(-1)}
                className="qt-tap-btn"
                title={isAr ? "الآية السابقة" : "Previous Ayah"}
                aria-label={isAr ? "الآية السابقة" : "Previous Ayah"}
                style={{
                  width: 31,
                  height: 31,
                  borderRadius: 9,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                {isAr ? "⏭" : "⏮"}
              </button>

              <button
                type="button"
                onClick={() =>
                  sheikhRecitationService.togglePlayPause({
                    surahId: currentReaderSurahId,
                    startAyah: currentReaderAyah,
                    playlistSurahs,
                  })
                }
                className="qt-tap-btn"
                aria-label={
                  snap.isPlaying
                    ? isAr
                      ? "إيقاف مؤقت"
                      : "Pause"
                    : isAr
                      ? "تشغيل"
                      : "Play"
                }
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 11,
                  backgroundColor: reciter.accent,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 900,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: `0 4px 14px ${reciter.accent}55`,
                }}
              >
                {snap.isLoadingAudio ? "…" : snap.isPlaying ? "⏸" : "▶"}
              </button>

              <button
                type="button"
                onClick={() => sheikhRecitationService.stepAyah(1)}
                className="qt-tap-btn"
                title={isAr ? "الآية التالية" : "Next Ayah"}
                aria-label={isAr ? "الآية التالية" : "Next Ayah"}
                style={{
                  width: 31,
                  height: 31,
                  borderRadius: 9,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                {isAr ? "⏮" : "⏭"}
              </button>

              <button
                type="button"
                onClick={handleCycleSpeed}
                className="qt-tap-btn"
                title={isAr ? "سرعة التلاوة" : "Playback Speed"}
                style={{
                  height: 31,
                  padding: "0 7px",
                  borderRadius: 9,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.accentGold,
                  fontSize: 11.2,
                  fontWeight: 850,
                }}
              >
                {snap.playbackRate}x
              </button>

              <button
                type="button"
                onClick={() => void handleQuickDownloadOrOpen()}
                className="qt-tap-btn"
                title={
                  isSavedOffline
                    ? isAr
                      ? "محفوظة بدون إنترنت (إدارة)"
                      : "Saved offline (Manage)"
                    : isAr
                      ? "تحميل السورة للاستماع بدون إنترنت"
                      : "Download Surah for offline listening"
                }
                style={{
                  height: 31,
                  padding: "0 8px",
                  borderRadius: 9,
                  backgroundColor: isSavedOffline
                    ? `${colors.accentEmerald}22`
                    : colors.pillBackground,
                  border: `1px solid ${
                    isSavedOffline ? colors.accentEmerald : colors.pillBorder
                  }`,
                  color: isSavedOffline
                    ? colors.accentEmerald
                    : colors.textPrimary,
                  fontSize: 11.5,
                  fontWeight: 850,
                }}
              >
                {isDownloadingThis
                  ? `${Math.round(
                      (snap.activeDownload?.currentFileFraction ?? 0) * 100
                    )}%`
                  : isSavedOffline
                    ? "✓"
                    : "⬇"}
              </button>

              <button
                type="button"
                onClick={() => void sheikhRecitationService.stop()}
                className="qt-tap-btn"
                title={isAr ? "إغلاق المشغل" : "Stop player"}
                aria-label={isAr ? "إغلاق المشغل" : "Stop player"}
                style={{
                  width: 29,
                  height: 31,
                  borderRadius: 9,
                  color: colors.textSubtle,
                  fontSize: 13,
                  fontWeight: 800,
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {snap.error && (
            <div
              style={{
                padding: "4px 11px 7px",
                fontSize: 11.2,
                color: "#F87171",
                fontWeight: 700,
              }}
            >
              {snap.error}
            </div>
          )}
        </div>
      );
    }
  );

export interface SheikhRecitationSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentSurahId: number;
  currentAyah: number;
  activeWirdSurahIds?: number[];
  strings: AppStrings;
  colors: ThemeColors;
  onShowToast?: (msg: string) => void;
}

export const SheikhRecitationSheet: React.FC<SheikhRecitationSheetProps> = ({
  isOpen,
  onClose,
  currentSurahId,
  currentAyah,
  activeWirdSurahIds,
  strings,
  colors,
  onShowToast,
}) => {
  const snap = useSheikhRecitationState();
  const isAr = strings.isArabic;

  const [tab, setTab] = useState<"reciters" | "downloads">("reciters");
  const [manageReciterId, setManageReciterId] = useState<string>(
    snap.selectedReciterId
  );
  const [surahQuery, setSurahQuery] = useState("");
  const [onlyDownloadedFilter, setOnlyDownloadedFilter] = useState(false);

  const selectedReciter = getReciterById(snap.selectedReciterId);
  const managedReciter = getReciterById(manageReciterId);
  const currentSurah = quranRepo.getSurah(currentSurahId);

  const managedStats = useMemo(
    () => sheikhRecitationService.getReciterDownloadedStats(managedReciter.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [managedReciter.id, snap.downloadedChapters]
  );

  const totalSavedChaptersCount = useMemo(
    () => Object.keys(snap.downloadedChapters).length,
    [snap.downloadedChapters]
  );

  const filteredSurahs = useMemo(() => {
    const base = surahQuery.trim()
      ? quranRepo.searchSurahs(surahQuery)
      : quranRepo.surahs;
    if (!onlyDownloadedFilter) return base;
    return base.filter((s) =>
      sheikhRecitationService.isChapterDownloaded(managedReciter.id, s.id)
    );
  }, [surahQuery, onlyDownloadedFilter, managedReciter.id, snap.downloadedChapters]);

  if (!isOpen) return null;

  const playlist =
    activeWirdSurahIds && activeWirdSurahIds.length > 0
      ? activeWirdSurahIds
      : [currentSurahId];

  const handlePlayWithReciter = (reciterId: string, surahToPlay = currentSurahId, ayahToPlay = currentAyah) => {
    setManageReciterId(reciterId);
    void sheikhRecitationService.play({
      reciterId,
      surahId: surahToPlay,
      startAyah: ayahToPlay,
      playlistSurahs: surahToPlay === currentSurahId ? playlist : [surahToPlay],
    });
  };

  const handleDownloadSingle = async (reciterId: string, surahId: number) => {
    const rec = getReciterById(reciterId);
    const sInfo = quranRepo.getSurah(surahId);
    const ok = await sheikhRecitationService.downloadChapters(reciterId, [
      surahId,
    ]);
    if (ok && onShowToast) {
      onShowToast(
        isAr
          ? `تم تحميل ${strings.surahName(sInfo)} (${rec.nameAr}) للاستماع بدون إنترنت`
          : `Downloaded ${strings.surahName(sInfo)} (${rec.nameEn}) offline`
      );
    }
  };

  const handleRemoveSingle = async (reciterId: string, surahId: number) => {
    const rec = getReciterById(reciterId);
    const sInfo = quranRepo.getSurah(surahId);
    await sheikhRecitationService.removeDownloadedChapter(reciterId, surahId);
    if (onShowToast) {
      onShowToast(
        isAr
          ? `تم حذف ${strings.surahName(sInfo)} (${rec.nameAr}) وتحرير المساحة`
          : `Removed ${strings.surahName(sInfo)} (${rec.nameEn})`
      );
    }
  };

  const repeatOptions: Array<{
    id: SheikhRepeatMode;
    ar: string;
    en: string;
  }> = [
    { id: "off", ar: "متواصل", en: "Continuous" },
    { id: "ayah-3", ar: "الآية 3x", en: "Ayah 3x" },
    { id: "ayah-inf", ar: "تكرار الآية ∞", en: "Loop Ayah" },
    { id: "surah", ar: "تكرار السورة", en: "Loop Surah" },
  ];

  const followOptions: Array<{
    id: SheikhFollowMode;
    ar: string;
    en: string;
    descAr: string;
    descEn: string;
  }> = [
    {
      id: "auto",
      ar: "✦ تلقائي ذكي (مزامنة دقيقة + ذكاء اصطناعي)",
      en: "✦ Smart Auto (Studio Word Timings + Tilawa AI)",
      descAr: "يستخدم توقيت الكلمات الدقيق إن وُجد، ويشغّل نموذج تلاوة تلقائياً لبقية القراء",
      descEn: "Uses studio millisecond word segments when available & Tilawa AI for other reciters",
    },
    {
      id: "ai-model",
      ar: "🧠 اجعل نموذج تلاوة يستمع لصوت الشيخ مباشرة",
      en: "🧠 Let On-Device Tilawa AI Hear the Sheikh Live",
      descAr: "يمرر صوت الشيخ رقمياً لنموذج ONNX المحلي ليتتبع الكلمات كما يتتبع صوتك تماماً",
      descEn: "Pipes the Sheikh's audio stream into your local ONNX model to track words live",
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        isAr
          ? "تلاوات أشهر القراء والتحميل بدون إنترنت"
          : "Popular Sheikh Recitations & Offline Downloads"
      }
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 110,
        backgroundColor: "rgba(3, 8, 20, 0.72)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 640,
          maxHeight: "88dvh",
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          backgroundColor: colors.cardSurface,
          borderTop: `1.5px solid ${selectedReciter.accent}77`,
          boxShadow: "0 -16px 48px rgba(0, 0, 0, 0.52)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Sheet Header */}
        <div
          style={{
            padding: "14px 16px 11px",
            borderBottom: `1px solid ${colors.cardBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: `${selectedReciter.accent}22`,
                border: `1px solid ${selectedReciter.accent}66`,
                color: selectedReciter.accent,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <HeadphoneReciterIcon size={20} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 16,
                  fontWeight: 850,
                  color: colors.textPrimary,
                }}
              >
                {isAr
                  ? "تلاوات أشهر القراء مع متابعة الكلمات"
                  : "Sheikh Recitations & Word Follow"}
              </div>
              <div
                className="tnum"
                style={{
                  fontSize: 11.6,
                  color: colors.textSubtle,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  flexWrap: "wrap",
                }}
              >
                <span>
                  {currentSurah
                    ? strings.surahName(currentSurah)
                    : `Surah ${currentSurahId}`}{" "}
                  • {strings.verseNumberLabel(currentAyah)}
                </span>
                <span>•</span>
                <span style={{ color: colors.accentEmerald, fontWeight: 750 }}>
                  {isAr
                    ? `${totalSavedChaptersCount} سورة محفوظة (${formatMegabytes(
                        snap.totalDownloadedBytes,
                        true
                      )})`
                    : `${totalSavedChaptersCount} saved (${formatMegabytes(
                        snap.totalDownloadedBytes,
                        false
                      )})`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="qt-tap-btn"
            aria-label={isAr ? "إغلاق" : "Close"}
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              fontSize: 15,
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Active Download Progress Bar */}
        {snap.activeDownload && (
          <div
            className="tnum"
            style={{
              padding: "9px 16px",
              backgroundColor: `${colors.accentEmerald}18`,
              borderBottom: `1px solid ${colors.accentEmerald}55`,
              display: "flex",
              flexDirection: "column",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              <span style={{ color: colors.accentEmerald }}>
                {(() => {
                  const dlRec = getReciterById(snap.activeDownload.reciterId);
                  const dlSurah = quranRepo.getSurah(
                    snap.activeDownload.currentSurahId
                  );
                  const pct = Math.round(
                    snap.activeDownload.overallFraction * 100
                  );
                  return isAr
                    ? `جارٍ تحميل ${strings.surahName(dlSurah)} (${dlRec.nameAr}) • ${snap.activeDownload.completedCount + 1}/${snap.activeDownload.totalCount} (${pct}%)`
                    : `Downloading ${strings.surahName(dlSurah)} (${dlRec.nameEn}) • ${snap.activeDownload.completedCount + 1}/${snap.activeDownload.totalCount} (${pct}%)`;
                })()}
              </span>
              <button
                type="button"
                onClick={() => sheikhRecitationService.cancelDownload()}
                style={{
                  color: "#EF4444",
                  fontSize: 11.8,
                  fontWeight: 850,
                }}
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
            </div>
            <div
              style={{
                height: 6,
                borderRadius: 999,
                backgroundColor: colors.pillBackground,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.max(
                    4,
                    Math.round(snap.activeDownload.overallFraction * 100)
                  )}%`,
                  height: "100%",
                  borderRadius: 999,
                  backgroundColor: colors.accentEmerald,
                  transition: "width 120ms linear",
                }}
              />
            </div>
          </div>
        )}

        {/* 2-Tab Navigation: Popular Sheikhs vs Offline Downloads Manager */}
        <div
          style={{
            padding: "10px 16px 6px",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            flexShrink: 0,
          }}
        >
          {(
            [
              {
                id: "reciters",
                ar: "🎙️ أشهر القرّاء (14)",
                en: "🎙️ Popular Sheikhs (14)",
              },
              {
                id: "downloads",
                ar: `📥 التحميلات بدون إنترنت (${totalSavedChaptersCount})`,
                en: `📥 Offline Downloads (${totalSavedChaptersCount})`,
              },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="qt-tap-btn tnum"
                style={{
                  minHeight: 38,
                  borderRadius: 12,
                  backgroundColor: active
                    ? `${colors.accentEmerald}22`
                    : colors.pillBackground,
                  border: `1.2px solid ${
                    active ? colors.accentEmerald : colors.pillBorder
                  }`,
                  color: active ? colors.accentEmerald : colors.textSubtle,
                  fontSize: 12.4,
                  fontWeight: active ? 850 : 700,
                }}
              >
                {isAr ? t.ar : t.en}
              </button>
            );
          })}
        </div>

        {/* Scrollable Sheet Body */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "8px 16px calc(20px + env(safe-area-inset-bottom, 0px))",
            display: "flex",
            flexDirection: "column",
            gap: 11,
          }}
        >
          {tab === "reciters" ? (
            <>
              {/* Word-Following Sync Engine Selector + Speed & Repeat Controls */}
              <div
                style={{
                  borderRadius: 16,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  padding: "11px 12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 9,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span
                    style={{
                      fontSize: 11.8,
                      fontWeight: 800,
                      color: colors.textSubtle,
                    }}
                  >
                    {isAr
                      ? "طريقة متابعة النص وتظليل الكلمات:"
                      : "Word-by-Word Text Following Engine:"}
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {followOptions.map((fo) => {
                      const sel = snap.followMode === fo.id;
                      return (
                        <button
                          key={fo.id}
                          type="button"
                          onClick={() =>
                            sheikhRecitationService.setFollowMode(fo.id)
                          }
                          className="qt-tap-btn"
                          style={{
                            borderRadius: 12,
                            padding: "8px 10px",
                            textAlign: "start",
                            backgroundColor: sel
                              ? `${colors.accentEmerald}1e`
                              : colors.cardSurface,
                            border: `1.2px solid ${
                              sel ? colors.accentEmerald : colors.cardBorder
                            }`,
                            display: "flex",
                            flexDirection: "column",
                            gap: 2,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12.4,
                              fontWeight: 850,
                              color: sel
                                ? colors.accentEmerald
                                : colors.textPrimary,
                            }}
                          >
                            {isAr ? fo.ar : fo.en}
                          </span>
                          <span
                            style={{
                              fontSize: 10.9,
                              color: colors.textSubtle,
                            }}
                          >
                            {isAr ? fo.descAr : fo.descEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Repeat & Speed Pills */}
                <div
                  className="tnum"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                    {repeatOptions.map((ro) => {
                      const sel = snap.repeatMode === ro.id;
                      return (
                        <button
                          key={ro.id}
                          type="button"
                          onClick={() =>
                            sheikhRecitationService.setRepeatMode(ro.id)
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "4px 9px",
                            borderRadius: 999,
                            backgroundColor: sel
                              ? `${colors.accentGold}24`
                              : colors.cardSurface,
                            border: `1px solid ${
                              sel ? colors.accentGold : colors.cardBorder
                            }`,
                            color: sel ? colors.accentGold : colors.textSubtle,
                            fontSize: 11.2,
                            fontWeight: 800,
                          }}
                        >
                          🔁 {isAr ? ro.ar : ro.en}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: "flex", gap: 4 }}>
                    {SPEED_STEPS.map((sp) => {
                      const sel = snap.playbackRate === sp;
                      return (
                        <button
                          key={sp}
                          type="button"
                          onClick={() =>
                            sheikhRecitationService.setPlaybackRate(sp)
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "4px 8px",
                            borderRadius: 8,
                            backgroundColor: sel
                              ? colors.accentEmerald
                              : colors.cardSurface,
                            border: `1px solid ${
                              sel ? colors.accentEmerald : colors.cardBorder
                            }`,
                            color: sel ? "#FFFFFF" : colors.textSubtle,
                            fontSize: 11.2,
                            fontWeight: 800,
                          }}
                        >
                          {sp}x
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 14 Popular Sheikhs List */}
              {POPULAR_SHEIKH_RECITERS.map((rec) => {
                const isSelected = snap.selectedReciterId === rec.id;
                const isThisPlaying =
                  isSelected &&
                  snap.isPlaying &&
                  snap.currentSurahId === currentSurahId;
                const isCurrSurahSaved =
                  sheikhRecitationService.isChapterDownloaded(
                    rec.id,
                    currentSurahId
                  );
                const recStats =
                  sheikhRecitationService.getReciterDownloadedStats(rec.id);
                const savedBytes =
                  snap.downloadedChapters[
                    formatChapterStorageKey(rec.id, currentSurahId)
                  ] ?? 0;

                return (
                  <div
                    key={rec.id}
                    data-sheikh-card={rec.id}
                    style={{
                      borderRadius: 17,
                      padding: "11px 13px",
                      backgroundColor: isSelected
                        ? `${rec.accent}14`
                        : colors.pillBackground,
                      border: `${isSelected ? "1.5px" : "1px"} solid ${
                        isSelected ? rec.accent : colors.pillBorder
                      }`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        minWidth: 0,
                        flex: 1,
                      }}
                    >
                      <span
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 13,
                          backgroundColor: `${rec.accent}24`,
                          border: `1px solid ${rec.accent}66`,
                          color: rec.accent,
                          fontSize: 15,
                          fontWeight: 900,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {rec.nameAr.slice(0, 1)}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            flexWrap: "wrap",
                          }}
                        >
                          <span
                            style={{
                              fontSize: 14,
                              fontWeight: 850,
                              color: colors.textPrimary,
                            }}
                          >
                            {isAr ? rec.nameAr : rec.nameEn}
                          </span>
                          <span
                            style={{
                              fontSize: 10.2,
                              fontWeight: 800,
                              padding: "1px 7px",
                              borderRadius: 999,
                              backgroundColor: `${rec.accent}22`,
                              color: rec.accent,
                            }}
                          >
                            {isAr ? rec.styleAr : rec.styleEn}
                          </span>
                        </div>
                        <div
                          className="tnum"
                          style={{
                            fontSize: 11.2,
                            color: colors.textSubtle,
                            marginTop: 2,
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            flexWrap: "wrap",
                          }}
                        >
                          <span>
                            {rec.hasWordSegments ? "✦ " : "🧠 "}
                            {isAr ? rec.badgeAr : rec.badgeEn}
                          </span>
                          {recStats.surahCount > 0 && (
                            <>
                              <span>•</span>
                              <span
                                style={{
                                  color: colors.accentEmerald,
                                  fontWeight: 750,
                                }}
                              >
                                {isAr
                                  ? `محفوظ ${recStats.surahCount} سور (${formatMegabytes(
                                      recStats.totalBytes,
                                      true
                                    )})`
                                  : `${recStats.surahCount} saved (${formatMegabytes(
                                      recStats.totalBytes,
                                      false
                                    )})`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className="tnum"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexShrink: 0,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isThisPlaying) {
                            sheikhRecitationService.togglePlayPause();
                          } else {
                            handlePlayWithReciter(rec.id);
                          }
                        }}
                        className="qt-tap-btn"
                        style={{
                          height: 35,
                          padding: "0 12px",
                          borderRadius: 10,
                          backgroundColor: isThisPlaying
                            ? rec.accent
                            : `${rec.accent}22`,
                          border: `1.2px solid ${rec.accent}`,
                          color: isThisPlaying ? "#FFFFFF" : rec.accent,
                          fontSize: 12,
                          fontWeight: 850,
                        }}
                      >
                        {isThisPlaying
                          ? isAr
                            ? "⏸ إيقاف"
                            : "⏸ Pause"
                          : isAr
                            ? "▶ استماع"
                            : "▶ Listen"}
                      </button>

                      {isCurrSurahSaved ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleRemoveSingle(rec.id, currentSurahId)
                          }
                          className="qt-tap-btn"
                          title={
                            isAr
                              ? `حذف السورة المحفوظة (${formatMegabytes(savedBytes, true)})`
                              : `Remove downloaded Surah (${formatMegabytes(savedBytes, false)})`
                          }
                          style={{
                            height: 35,
                            padding: "0 9px",
                            borderRadius: 10,
                            backgroundColor: `${colors.accentEmerald}1c`,
                            border: `1px solid ${colors.accentEmerald}66`,
                            color: colors.accentEmerald,
                            fontSize: 11.4,
                            fontWeight: 800,
                          }}
                        >
                          {isAr ? "✓ حذف" : "✓ Remove"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void handleDownloadSingle(rec.id, currentSurahId)
                          }
                          disabled={Boolean(snap.activeDownload)}
                          className="qt-tap-btn"
                          title={
                            isAr
                              ? "تحميل هذه السورة للاستماع بدون إنترنت"
                              : "Download this Surah offline"
                          }
                          style={{
                            height: 35,
                            padding: "0 9px",
                            borderRadius: 10,
                            backgroundColor: colors.cardSurface,
                            border: `1px solid ${colors.cardBorder}`,
                            color: colors.textPrimary,
                            fontSize: 11.5,
                            fontWeight: 800,
                            opacity: snap.activeDownload ? 0.55 : 1,
                          }}
                        >
                          {isAr ? "⬇ تحميل" : "⬇ Save"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setManageReciterId(rec.id);
                          setTab("downloads");
                        }}
                        className="qt-tap-btn"
                        title={
                          isAr
                            ? "إدارة وتحميل سور هذا القارئ"
                            : "Manage & download Surahs for this Sheikh"
                        }
                        style={{
                          height: 35,
                          padding: "0 9px",
                          borderRadius: 10,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          color: colors.textSubtle,
                          fontSize: 11.4,
                          fontWeight: 750,
                        }}
                      >
                        {isAr ? "السور" : "Surahs"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <>
              {/* TAB 2: OFFLINE DOWNLOAD & DELETE MANAGER */}
              {/* Horizontal Sheikh Switcher for Downloads */}
              <div
                className="qt-no-scrollbar"
                style={{
                  display: "flex",
                  gap: 6,
                  overflowX: "auto",
                  paddingBottom: 3,
                }}
              >
                {POPULAR_SHEIKH_RECITERS.map((rec) => {
                  const sel = managedReciter.id === rec.id;
                  const st = sheikhRecitationService.getReciterDownloadedStats(
                    rec.id
                  );
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setManageReciterId(rec.id)}
                      className="qt-tap-btn tnum"
                      style={{
                        padding: "6px 11px",
                        borderRadius: 999,
                        whiteSpace: "nowrap",
                        backgroundColor: sel
                          ? `${rec.accent}24`
                          : colors.pillBackground,
                        border: `1px solid ${
                          sel ? rec.accent : colors.pillBorder
                        }`,
                        color: sel ? rec.accent : colors.textPrimary,
                        fontSize: 11.8,
                        fontWeight: sel ? 850 : 700,
                        flexShrink: 0,
                      }}
                    >
                      {isAr ? rec.nameAr : rec.nameEn}
                      {st.surahCount > 0 ? ` (${st.surahCount})` : ""}
                    </button>
                  );
                })}
              </div>

              {/* Batch Download & Storage Card for Selected Sheikh */}
              <div
                className="tnum"
                style={{
                  borderRadius: 16,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${managedReciter.accent}55`,
                  padding: "12px",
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
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.6, fontWeight: 850 }}>
                      {isAr ? managedReciter.nameAr : managedReciter.nameEn}
                    </div>
                    <div style={{ fontSize: 11.4, color: colors.textSubtle }}>
                      {isAr
                        ? `المحفوظ بدون إنترنت: ${managedStats.surahCount} من 114 سورة • ${formatMegabytes(
                            managedStats.totalBytes,
                            true
                          )}`
                        : `Offline storage: ${managedStats.surahCount}/114 Surahs • ${formatMegabytes(
                            managedStats.totalBytes,
                            false
                          )}`}
                    </div>
                  </div>

                  {managedStats.surahCount > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await sheikhRecitationService.removeAllForReciter(
                          managedReciter.id
                        );
                        onShowToast?.(
                          isAr
                            ? `تم حذف جميع تلاوات ${managedReciter.nameAr} المحفوظة`
                            : `Removed all offline Surahs for ${managedReciter.nameEn}`
                        );
                      }}
                      className="qt-tap-btn"
                      style={{
                        padding: "5px 10px",
                        borderRadius: 9,
                        backgroundColor: "rgba(239, 68, 68, 0.14)",
                        border: "1px solid rgba(239, 68, 68, 0.45)",
                        color: "#F87171",
                        fontSize: 11.4,
                        fontWeight: 800,
                      }}
                    >
                      {isAr ? "🗑 حذف كل سور القارئ" : "🗑 Delete All for Sheikh"}
                    </button>
                  )}
                </div>

                {/* Quick Batch Download Buttons */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    disabled={Boolean(snap.activeDownload)}
                    onClick={() =>
                      void handleDownloadSingle(
                        managedReciter.id,
                        currentSurahId
                      )
                    }
                    className="qt-tap-btn"
                    style={{
                      padding: "6px 11px",
                      borderRadius: 10,
                      backgroundColor: `${managedReciter.accent}22`,
                      border: `1px solid ${managedReciter.accent}77`,
                      color: managedReciter.accent,
                      fontSize: 11.6,
                      fontWeight: 800,
                    }}
                  >
                    {isAr
                      ? `⬇ تحميل ${currentSurah ? strings.surahName(currentSurah) : "السورة الحالية"}`
                      : `⬇ Save ${currentSurah ? strings.surahName(currentSurah) : "Current Surah"}`}
                  </button>

                  {activeWirdSurahIds && activeWirdSurahIds.length > 1 && (
                    <button
                      type="button"
                      disabled={Boolean(snap.activeDownload)}
                      onClick={async () => {
                        const ok =
                          await sheikhRecitationService.downloadChapters(
                            managedReciter.id,
                            activeWirdSurahIds
                          );
                        if (ok) {
                          onShowToast?.(
                            isAr
                              ? `تم تحميل سور الورد (${activeWirdSurahIds.length} سور) بدون إنترنت`
                              : `Saved active Wird (${activeWirdSurahIds.length} Surahs) offline`
                          );
                        }
                      }}
                      className="qt-tap-btn"
                      style={{
                        padding: "6px 11px",
                        borderRadius: 10,
                        backgroundColor: `${colors.accentGold}20`,
                        border: `1px solid ${colors.accentGold}77`,
                        color: colors.accentGold,
                        fontSize: 11.6,
                        fontWeight: 800,
                      }}
                    >
                      {isAr
                        ? `⬇ تحميل سور الورد (${activeWirdSurahIds.length})`
                        : `⬇ Save Wird Surahs (${activeWirdSurahIds.length})`}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(snap.activeDownload)}
                    onClick={async () => {
                      const ok = await sheikhRecitationService.downloadChapters(
                        managedReciter.id,
                        JUZ_30_SURAHS
                      );
                      if (ok) {
                        onShowToast?.(
                          isAr
                            ? `تم تحميل جزء عمّ كاملاً (37 سورة) بصوت ${managedReciter.nameAr}`
                            : `Saved all 37 Surahs of Juz' 30 (${managedReciter.nameEn})`
                        );
                      }
                    }}
                    className="qt-tap-btn"
                    style={{
                      padding: "6px 11px",
                      borderRadius: 10,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      color: colors.textPrimary,
                      fontSize: 11.6,
                      fontWeight: 800,
                    }}
                  >
                    {isAr
                      ? "⬇ تحميل جزء عمّ (37 سورة)"
                      : "⬇ Download Juz' 30 (37 Surahs)"}
                  </button>
                </div>
              </div>

              {/* Search & Filter Surahs (All 114 vs Downloaded Only) */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                  flexWrap: "wrap",
                }}
              >
                <input
                  type="text"
                  value={surahQuery}
                  onChange={(e) => setSurahQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? "ابحث باسم السورة للتحميل أو الحذف..."
                      : "Search Surah to download or remove…"
                  }
                  style={{
                    flex: 1,
                    minWidth: 170,
                    height: 38,
                    borderRadius: 11,
                    padding: "0 12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontSize: 12.6,
                    outline: "none",
                  }}
                />
                <button
                  type="button"
                  onClick={() => setOnlyDownloadedFilter((v) => !v)}
                  className="qt-tap-btn tnum"
                  style={{
                    height: 38,
                    padding: "0 11px",
                    borderRadius: 11,
                    backgroundColor: onlyDownloadedFilter
                      ? `${colors.accentEmerald}22`
                      : colors.pillBackground,
                    border: `1px solid ${
                      onlyDownloadedFilter
                        ? colors.accentEmerald
                        : colors.pillBorder
                    }`,
                    color: onlyDownloadedFilter
                      ? colors.accentEmerald
                      : colors.textSubtle,
                    fontSize: 11.8,
                    fontWeight: 800,
                  }}
                >
                  {onlyDownloadedFilter
                    ? isAr
                      ? `✓ المحفوظة فقط (${managedStats.surahCount})`
                      : `✓ Saved Only (${managedStats.surahCount})`
                    : isAr
                      ? "المحفوظة فقط"
                      : "Saved Only"}
                </button>
              </div>

              {/* 114 Surahs Download / Play / Delete List */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                {filteredSurahs.length === 0 ? (
                  <div
                    style={{
                      padding: "24px 12px",
                      textAlign: "center",
                      color: colors.textSubtle,
                      fontSize: 12.8,
                    }}
                  >
                    {isAr
                      ? "لا توجد سور محفوظة مطابقة حالياً"
                      : "No matching downloaded Surahs yet"}
                  </div>
                ) : (
                  filteredSurahs.map((s) => {
                    const key = formatChapterStorageKey(
                      managedReciter.id,
                      s.id
                    );
                    const bytes = snap.downloadedChapters[key] ?? 0;
                    const isSaved = bytes > 0;
                    const isPlayingThis =
                      snap.selectedReciterId === managedReciter.id &&
                      snap.currentSurahId === s.id &&
                      snap.isPlaying;

                    return (
                      <div
                        key={s.id}
                        className="tnum"
                        style={{
                          borderRadius: 13,
                          padding: "8px 11px",
                          backgroundColor: isSaved
                            ? `${colors.accentEmerald}10`
                            : colors.pillBackground,
                          border: `1px solid ${
                            isSaved
                              ? `${colors.accentEmerald}44`
                              : colors.pillBorder
                          }`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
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
                              width: 28,
                              height: 28,
                              borderRadius: 8,
                              backgroundColor: colors.cardSurface,
                              border: `1px solid ${colors.cardBorder}`,
                              fontSize: 11.4,
                              fontWeight: 850,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {s.id}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 13.4,
                                fontWeight: 800,
                                color: colors.textPrimary,
                              }}
                            >
                              {strings.surahName(s)}
                            </div>
                            <div
                              style={{
                                fontSize: 11,
                                color: isSaved
                                  ? colors.accentEmerald
                                  : colors.textSubtle,
                              }}
                            >
                              {isSaved
                                ? `✓ ${formatMegabytes(bytes, isAr)}`
                                : isAr
                                  ? `${s.versesCount} آية • ص ${s.startPage}`
                                  : `${s.versesCount} ayahs • p. ${s.startPage}`}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => {
                              if (isPlayingThis) {
                                sheikhRecitationService.togglePlayPause();
                              } else {
                                handlePlayWithReciter(
                                  managedReciter.id,
                                  s.id,
                                  s.id === currentSurahId ? currentAyah : 1
                                );
                              }
                            }}
                            className="qt-tap-btn"
                            style={{
                              height: 32,
                              padding: "0 10px",
                              borderRadius: 9,
                              backgroundColor: isPlayingThis
                                ? managedReciter.accent
                                : colors.cardSurface,
                              border: `1px solid ${
                                isPlayingThis
                                  ? managedReciter.accent
                                  : colors.cardBorder
                              }`,
                              color: isPlayingThis
                                ? "#FFFFFF"
                                : colors.textPrimary,
                              fontSize: 11.5,
                              fontWeight: 800,
                            }}
                          >
                            {isPlayingThis ? "⏸" : "▶"}
                          </button>

                          {isSaved ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleRemoveSingle(managedReciter.id, s.id)
                              }
                              className="qt-tap-btn"
                              style={{
                                height: 32,
                                padding: "0 10px",
                                borderRadius: 9,
                                backgroundColor: "rgba(239, 68, 68, 0.13)",
                                border: "1px solid rgba(239, 68, 68, 0.42)",
                                color: "#F87171",
                                fontSize: 11.4,
                                fontWeight: 800,
                              }}
                            >
                              {isAr ? "🗑 حذف" : "🗑 Remove"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(snap.activeDownload)}
                              onClick={() =>
                                void handleDownloadSingle(
                                  managedReciter.id,
                                  s.id
                                )
                              }
                              className="qt-tap-btn"
                              style={{
                                height: 32,
                                padding: "0 10px",
                                borderRadius: 9,
                                backgroundColor: `${colors.accentEmerald}1c`,
                                border: `1px solid ${colors.accentEmerald}66`,
                                color: colors.accentEmerald,
                                fontSize: 11.4,
                                fontWeight: 800,
                                opacity: snap.activeDownload ? 0.55 : 1,
                              }}
                            >
                              {isAr ? "⬇ تحميل" : "⬇ Download"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
