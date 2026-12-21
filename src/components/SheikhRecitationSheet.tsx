import React, { useMemo, useState } from "react";
import { useViewportTier } from "../lib/useViewportTier";
import { quranRepo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import { UiIcon } from "./UiIcons";
import {
  formatChapterStorageKey,
  formatMegabytes,
  getReciterById,
  POPULAR_SHEIKH_RECITERS,
  sheikhRecitationService,
  useSheikhRecitationState,
  type SheikhRepeatMode,
} from "../engine/sheikhRecitationService";

export function formatFineRate(rate: number): string {
  const r = Math.round(rate * 100) / 100;
  if (Number.isInteger(r)) return `${r}.0x`;
  if (Math.round(r * 10) === r * 10) return `${r.toFixed(1)}x`;
  return `${r.toFixed(2)}x`;
}
const REPEAT_CYCLE: ReadonlyArray<SheikhRepeatMode> = [
  "off",
  "ayah-3",
  "ayah-inf",
  "surah",
];
const JUZ_30_SURAHS = Array.from({ length: 37 }, (_, i) => 78 + i);

export const HeadphoneReciterIcon: React.FC<{ size?: number }> = ({
  size = 18,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
    <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
  </svg>
);

const PlaySvg: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 5.5v13l11-6.5-11-6.5z" />
  </svg>
);

const PauseSvg: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="5" width="4" height="14" rx="1.2" />
    <rect x="14" y="5" width="4" height="14" rx="1.2" />
  </svg>
);

const SkipPrevSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 6h2v12H6V6zm3.5 6 8.5 6V6l-8.5 6z" />
  </svg>
);

const SkipNextSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M16 6h2v12h-2V6zM6 18l8.5-6L6 6v12z" />
  </svg>
);

const DownloadArrowSvg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 4v11" />
    <path d="m7.5 11.5 4.5 4.5 4.5-4.5" />
    <path d="M5 19h14" />
  </svg>
);

const CheckSavedSvg: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

const TrashSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 6h18" />
    <path d="M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6" />
    <path d="M19 6v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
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

      const progressPct =
        snap.durationSec > 0
          ? Math.min(
              100,
              Math.max(0, (snap.currentTimeSec / snap.durationSec) * 100)
            )
          : 0;

      return (
        <div
          dir={isAr ? "rtl" : "ltr"}
          data-sheikh-mini-player="1"
          style={{
            borderRadius: 15,
            backgroundColor: colors.isDark
              ? "rgba(13, 20, 34, 0.96)"
              : "rgba(255, 253, 249, 0.97)",
            border: `1px solid ${colors.cardBorder}`,
            boxShadow: colors.isDark
              ? "0 8px 24px rgba(0, 0, 0, 0.45)"
              : "0 6px 20px rgba(15, 23, 42, 0.10)",
            overflow: "hidden",
          }}
        >
          {/* Thin 3px Scrubber Line */}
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
              height: 3,
              backgroundColor: colors.pillBackground,
              cursor: "pointer",
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: "100%",
                backgroundColor: colors.accentEmerald,
                transition: "width 140ms linear",
              }}
            />
          </div>

          {/* Single Non-Wrapping 46px Phone Bar */}
          <div
            style={{
              height: 46,
              padding: "0 8px 0 10px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "nowrap",
            }}
          >
            <button
              type="button"
              onClick={onOpenSheet}
              className="qt-tap-btn"
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                gap: 8,
                textAlign: "start",
              }}
            >
              <span
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  backgroundColor: `${colors.accentEmerald}1e`,
                  color: colors.accentEmerald,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <HeadphoneReciterIcon size={15} />
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 12.6,
                    fontWeight: 800,
                    color: colors.textPrimary,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    lineHeight: 1.2,
                  }}
                >
                  {isAr ? reciter.nameAr : reciter.nameEn}
                </div>
                <div
                  className="tnum"
                  style={{
                    fontSize: 11,
                    color: colors.textSubtle,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    lineHeight: 1.2,
                  }}
                >
                  {surahInfo ? strings.surahName(surahInfo) : activeSurahId} •{" "}
                  {isAr ? `آية ${activeAyah}` : `Ayah ${activeAyah}`}
                </div>
              </div>
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => sheikhRecitationService.stepAyah(-1)}
                className="qt-tap-btn"
                aria-label={isAr ? "الآية السابقة" : "Previous Ayah"}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  color: colors.textPrimary,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isAr ? <SkipNextSvg size={15} /> : <SkipPrevSvg size={15} />}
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
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  backgroundColor: colors.accentEmerald,
                  color: "#FFFFFF",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {snap.isLoadingAudio ? (
                  <span style={{ fontSize: 11, fontWeight: 800 }}>…</span>
                ) : snap.isPlaying ? (
                  <PauseSvg size={14} />
                ) : (
                  <PlaySvg size={14} />
                )}
              </button>

              <button
                type="button"
                onClick={() => sheikhRecitationService.stepAyah(1)}
                className="qt-tap-btn"
                aria-label={isAr ? "الآية التالية" : "Next Ayah"}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  color: colors.textPrimary,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {isAr ? <SkipPrevSvg size={15} /> : <SkipNextSvg size={15} />}
              </button>

              <button
                type="button"
                onClick={() => void sheikhRecitationService.stop()}
                className="qt-tap-btn"
                aria-label={isAr ? "إغلاق المشغل" : "Close player"}
                style={{
                  width: 28,
                  height: 32,
                  borderRadius: 8,
                  color: colors.textSubtle,
                  fontSize: 13,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiIcon name="close" size={14} />
              </button>
            </div>
          </div>
        </div>
      );
    }
  );

export interface SheikhRecitationSheetProps {
  isOpen: boolean;
  docked?: boolean;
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
  docked = false,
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
  const { isDesktop } = useViewportTier();

  const [view, setView] = useState<"reciters" | "downloads">("reciters");
  const [manageReciterId, setManageReciterId] = useState<string>(
    snap.selectedReciterId
  );
  const [surahQuery, setSurahQuery] = useState("");
  const [onlyDownloadedFilter, setOnlyDownloadedFilter] = useState(false);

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
  }, [
    surahQuery,
    onlyDownloadedFilter,
    managedReciter.id,
    snap.downloadedChapters,
  ]);

  if (!isOpen) return null;

  const playlist =
    activeWirdSurahIds && activeWirdSurahIds.length > 0
      ? activeWirdSurahIds
      : [currentSurahId];

  const handleRowTapReciter = (reciterId: string) => {
    const isThisPlaying =
      snap.selectedReciterId === reciterId &&
      snap.isPlaying &&
      snap.currentSurahId === currentSurahId;
    setManageReciterId(reciterId);
    if (isThisPlaying) {
      sheikhRecitationService.togglePlayPause();
      return;
    }
    void sheikhRecitationService.play({
      reciterId,
      surahId: currentSurahId,
      startAyah: currentAyah,
      playlistSurahs: playlist,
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
          ? `تم حفظ ${strings.surahName(sInfo)} (${rec.nameAr})`
          : `Saved ${strings.surahName(sInfo)} (${rec.nameEn})`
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
          ? `تم حذف ${strings.surahName(sInfo)} (${rec.nameAr})`
          : `Removed ${strings.surahName(sInfo)} (${rec.nameEn})`
      );
    }
  };

  const handleStepSpeed = (delta: number) => {
    const next = Math.max(
      0.5,
      Math.min(2.0, Math.round((snap.playbackRate + delta) * 20) / 20)
    );
    sheikhRecitationService.setPlaybackRate(next);
  };

  const handleCycleRepeat = () => {
    const idx = REPEAT_CYCLE.indexOf(snap.repeatMode);
    const next = REPEAT_CYCLE[(idx + 1) % REPEAT_CYCLE.length];
    sheikhRecitationService.setRepeatMode(next);
  };

  const repeatLabel = (() => {
    switch (snap.repeatMode) {
      case "ayah-3":
        return isAr ? "تكرار: الآية 3x" : "Repeat: Ayah 3x";
      case "ayah-inf":
        return isAr ? "تكرار: الآية ∞" : "Repeat: Ayah ∞";
      case "surah":
        return isAr ? "تكرار: السورة" : "Repeat: Surah";
      default:
        return isAr ? "تكرار: إيقاف" : "Repeat: Off";
    }
  })();

  const sheetBody = (
      <div
        onClick={(e) => e.stopPropagation()}
        className={docked ? undefined : "qt-responsive-sheet"}
        style={
          docked
            ? {
                width: "100%",
                height: "100%",
                backgroundColor: colors.background,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
            : {
                width: "100%",
                maxWidth: isDesktop ? 680 : 480,
                maxHeight: "84dvh",
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
                backgroundColor: colors.cardSurface,
                borderTop: `1px solid ${colors.cardBorder}`,
                boxShadow: "0 -12px 36px rgba(0, 0, 0, 0.45)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
        }
      >
        {/* Drag Handle Pill */}
        {!docked && (
          <div
            className="qt-sheet-grabber"
            style={{
              paddingTop: 8,
              paddingBottom: 2,
              display: "flex",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <span
              style={{
                width: 36,
                height: 4,
                borderRadius: 999,
                backgroundColor: colors.pillBorder,
              }}
            />
          </div>
        )}

        {/* Clean Minimal Single-Row Header */}
        <div
          style={{
            padding: "8px 16px 10px",
            borderBottom: `1px solid ${colors.cardBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              minWidth: 0,
            }}
          >
            {view === "downloads" && (
              <button
                type="button"
                onClick={() => setView("reciters")}
                className="qt-tap-btn"
                aria-label={isAr ? "رجوع" : "Back"}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  backgroundColor: colors.pillBackground,
                  color: colors.textPrimary,
                  fontSize: 15,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {isAr ? "→" : "←"}
              </button>
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 15.5,
                  fontWeight: 800,
                  color: colors.textPrimary,
                  lineHeight: 1.2,
                }}
              >
                {view === "downloads"
                  ? isAr
                    ? "التحميلات بدون إنترنت"
                    : "Offline Downloads"
                  : isAr
                    ? "اختيار القارئ"
                    : "Choose Reciter"}
              </div>
              <div
                className="tnum"
                style={{
                  fontSize: 11.5,
                  color: colors.textSubtle,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {view === "downloads"
                  ? isAr
                    ? `${totalSavedChaptersCount} سور محفوظة • ${formatMegabytes(
                        snap.totalDownloadedBytes,
                        true
                      )}`
                    : `${totalSavedChaptersCount} saved • ${formatMegabytes(
                        snap.totalDownloadedBytes,
                        false
                      )}`
                  : `${
                      currentSurah
                        ? strings.surahName(currentSurah)
                        : `Surah ${currentSurahId}`
                    } • ${
                      isAr ? `آية ${currentAyah}` : `Ayah ${currentAyah}`
                    }`}
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            {view === "reciters" && (
              <button
                type="button"
                onClick={() => {
                  setManageReciterId(snap.selectedReciterId);
                  setView("downloads");
                }}
                className="qt-tap-btn tnum"
                style={{
                  height: 32,
                  padding: "0 10px",
                  borderRadius: 999,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color:
                    totalSavedChaptersCount > 0
                      ? colors.accentEmerald
                      : colors.textPrimary,
                  fontSize: 11.8,
                  fontWeight: 750,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <DownloadArrowSvg size={13} />
                <span>
                  {isAr ? "التحميلات" : "Downloads"}
                  {totalSavedChaptersCount > 0
                    ? ` (${totalSavedChaptersCount})`
                    : ""}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="qt-tap-btn"
              aria-label={isAr ? "إغلاق" : "Close"}
              style={{
                width: 32,
                height: 32,
                borderRadius: "50%",
                backgroundColor: colors.pillBackground,
                color: colors.textSubtle,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <UiIcon name="close" size={15} />
            </button>
          </div>
        </div>

        {/* Slim Download Progress Strip (only visible during active download) */}
        {snap.activeDownload && (
          <div
            className="tnum"
            style={{
              padding: "7px 16px",
              backgroundColor: `${colors.accentEmerald}14`,
              borderBottom: `1px solid ${colors.cardBorder}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              fontSize: 11.6,
              flexShrink: 0,
            }}
          >
            <span
              style={{
                color: colors.accentEmerald,
                fontWeight: 750,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {(() => {
                const dlSurah = quranRepo.getSurah(
                  snap.activeDownload.currentSurahId
                );
                const pct = Math.round(
                  snap.activeDownload.overallFraction * 100
                );
                return isAr
                  ? `جارٍ التحميل: ${strings.surahName(dlSurah)} (${pct}%)`
                  : `Downloading ${strings.surahName(dlSurah)} (${pct}%)`;
              })()}
            </span>
            <button
              type="button"
              onClick={() => sheikhRecitationService.cancelDownload()}
              style={{
                color: "#EF4444",
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {isAr ? "إلغاء" : "Cancel"}
            </button>
          </div>
        )}

        {view === "reciters" ? (
          <>
            {/* Fine 0.05x Speed Stepper + Repeat Strip */}
            <div
              className="tnum"
              style={{
                padding: "8px 16px",
                borderBottom: `1px solid ${colors.cardBorder}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                flexWrap: "wrap",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  height: 32,
                  padding: "0 6px",
                  borderRadius: 999,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                }}
              >
                <button
                  type="button"
                  onClick={() => handleStepSpeed(-0.05)}
                  className="qt-tap-btn"
                  aria-label={isAr ? "تبطيء الصوت" : "Slower"}
                  style={{
                    width: 26,
                    height: 24,
                    borderRadius: 999,
                    color: colors.textPrimary,
                    fontSize: 14,
                    fontWeight: 850,
                  }}
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => sheikhRecitationService.setPlaybackRate(1)}
                  title={isAr ? "إعادة للسرعة الطبيعية 1.0x" : "Reset to 1.0x"}
                  style={{
                    padding: "0 6px",
                    color:
                      Math.abs(snap.playbackRate - 1) > 0.01
                        ? colors.accentEmerald
                        : colors.textPrimary,
                    fontSize: 11.8,
                    fontWeight: 800,
                  }}
                >
                  {isAr
                    ? `السرعة ${formatFineRate(snap.playbackRate)}`
                    : `Speed ${formatFineRate(snap.playbackRate)}`}
                </button>
                <button
                  type="button"
                  onClick={() => handleStepSpeed(0.05)}
                  className="qt-tap-btn"
                  aria-label={isAr ? "تسريع الصوت" : "Faster"}
                  style={{
                    width: 26,
                    height: 24,
                    borderRadius: 999,
                    color: colors.accentEmerald,
                    fontSize: 14,
                    fontWeight: 850,
                  }}
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={handleCycleRepeat}
                className="qt-tap-btn"
                style={{
                  height: 30,
                  padding: "0 11px",
                  borderRadius: 999,
                  backgroundColor:
                    snap.repeatMode !== "off"
                      ? `${colors.accentGold}20`
                      : colors.pillBackground,
                  border: `1px solid ${
                    snap.repeatMode !== "off"
                      ? colors.accentGold
                      : colors.pillBorder
                  }`,
                  color:
                    snap.repeatMode !== "off"
                      ? colors.accentGold
                      : colors.textPrimary,
                  fontSize: 11.8,
                  fontWeight: 750,
                }}
              >
                {repeatLabel}
              </button>
            </div>

            {/* Responsive Reciters List (2-Column Studio Cards on Desktop Dialog, 1-Column Cards in Docked Sidebar, Flat List on Phone) */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                padding: isDesktop || docked ? "12px 14px 16px" : undefined,
                paddingBottom: isDesktop || docked
                  ? 16
                  : "calc(14px + env(safe-area-inset-bottom, 0px))",
                display: isDesktop || docked ? "grid" : undefined,
                gridTemplateColumns: docked
                  ? "minmax(0, 1fr)"
                  : isDesktop
                    ? "repeat(2, minmax(0, 1fr))"
                    : undefined,
                gap: isDesktop || docked ? 8 : undefined,
                alignContent: "start",
              }}
            >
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
                const isDownloadingThis =
                  snap.activeDownload?.reciterId === rec.id &&
                  snap.activeDownload?.currentSurahId === currentSurahId;

                return (
                  <div
                    key={rec.id}
                    data-sheikh-card={rec.id}
                    style={{
                      minHeight: 58,
                      padding: isDesktop ? "8px 13px" : "6px 16px",
                      borderRadius: isDesktop ? 14 : 0,
                      border: isDesktop
                        ? `1.2px solid ${
                            isSelected ? `${colors.accentEmerald}88` : colors.cardBorder
                          }`
                        : undefined,
                      borderBottom: isDesktop
                        ? undefined
                        : `1px solid ${colors.cardBorder}`,
                      backgroundColor: isSelected
                        ? `${colors.accentEmerald}14`
                        : isDesktop
                          ? colors.pillBackground
                          : "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      flexWrap: "nowrap",
                    }}
                  >
                    {/* Main Full-Width Row Tap -> Play / Pause Sheikh */}
                    <button
                      type="button"
                      onClick={() => handleRowTapReciter(rec.id)}
                      className="qt-tap-btn"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        textAlign: "start",
                        padding: "4px 0",
                      }}
                    >
                      <span
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: "50%",
                          backgroundColor: isThisPlaying
                            ? colors.accentEmerald
                            : isSelected
                              ? `${colors.accentEmerald}22`
                              : colors.pillBackground,
                          color: isThisPlaying
                            ? "#FFFFFF"
                            : isSelected
                              ? colors.accentEmerald
                              : colors.textSubtle,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {isThisPlaying ? (
                          <PauseSvg size={14} />
                        ) : (
                          <PlaySvg size={14} />
                        )}
                      </span>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 14.2,
                            fontWeight: isSelected ? 800 : 700,
                            color: isSelected
                              ? colors.accentEmerald
                              : colors.textPrimary,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            lineHeight: 1.25,
                          }}
                        >
                          {isAr ? rec.nameAr : rec.nameEn}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: colors.textSubtle,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            marginTop: 1,
                          }}
                        >
                          {isAr ? rec.styleAr : rec.styleEn}
                          {isCurrSurahSaved && (
                            <span
                              style={{
                                color: colors.accentEmerald,
                                fontWeight: 700,
                              }}
                            >
                              {" "}
                              • {isAr ? "محفوظة" : "Saved"}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Single Clean 36x36 Trailing Icon Action (Download / Remove Current Surah) */}
                    <button
                      type="button"
                      disabled={
                        Boolean(snap.activeDownload) && !isDownloadingThis
                      }
                      onClick={() => {
                        if (isDownloadingThis) {
                          sheikhRecitationService.cancelDownload();
                        } else if (isCurrSurahSaved) {
                          void handleRemoveSingle(rec.id, currentSurahId);
                        } else {
                          void handleDownloadSingle(rec.id, currentSurahId);
                        }
                      }}
                      className="qt-tap-btn tnum"
                      aria-label={
                        isCurrSurahSaved
                          ? isAr
                            ? "حذف السورة المحفوظة"
                            : "Remove downloaded Surah"
                          : isAr
                            ? "تحميل السورة"
                            : "Download Surah"
                      }
                      title={
                        isCurrSurahSaved
                          ? isAr
                            ? "حذف السورة المحفوظة"
                            : "Remove downloaded Surah"
                          : isAr
                            ? "تحميل السورة للاستماع بدون إنترنت"
                            : "Download Surah offline"
                      }
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "50%",
                        backgroundColor: isCurrSurahSaved
                          ? `${colors.accentEmerald}1e`
                          : colors.pillBackground,
                        color: isCurrSurahSaved
                          ? colors.accentEmerald
                          : colors.textSubtle,
                        fontSize: 10.5,
                        fontWeight: 800,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        opacity:
                          snap.activeDownload && !isDownloadingThis ? 0.45 : 1,
                      }}
                    >
                      {isDownloadingThis ? (
                        `${Math.round(
                          (snap.activeDownload?.currentFileFraction ?? 0) * 100
                        )}%`
                      ) : isCurrSurahSaved ? (
                        <CheckSavedSvg size={15} />
                      ) : (
                        <DownloadArrowSvg size={15} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          /* ==================== CLEAN PHONE OFFLINE DOWNLOADS VIEW ==================== */
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* Compact Sheikh Selector Strip + Quick Batch Chips */}
            <div
              style={{
                padding: "10px 16px",
                borderBottom: `1px solid ${colors.cardBorder}`,
                display: "flex",
                flexDirection: "column",
                gap: 8,
                flexShrink: 0,
              }}
            >
              <div
                className="qt-no-scrollbar"
                style={{
                  display: "flex",
                  gap: 6,
                  overflowX: "auto",
                }}
              >
                {POPULAR_SHEIKH_RECITERS.map((rec) => {
                  const sel = managedReciter.id === rec.id;
                  const st =
                    sheikhRecitationService.getReciterDownloadedStats(rec.id);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setManageReciterId(rec.id)}
                      className="qt-tap-btn tnum"
                      style={{
                        height: 30,
                        padding: "0 11px",
                        borderRadius: 999,
                        whiteSpace: "nowrap",
                        backgroundColor: sel
                          ? colors.accentEmerald
                          : colors.pillBackground,
                        color: sel ? "#FFFFFF" : colors.textPrimary,
                        fontSize: 11.8,
                        fontWeight: sel ? 800 : 650,
                        flexShrink: 0,
                      }}
                    >
                      {isAr ? rec.nameAr : rec.nameEn}
                      {st.surahCount > 0 ? ` (${st.surahCount})` : ""}
                    </button>
                  );
                })}
              </div>

              {/* Quick Batch Chips + Search */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  flexWrap: "wrap",
                }}
              >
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
                          ? `تم حفظ جزء عمّ (${managedReciter.nameAr})`
                          : `Saved Juz' 30 (${managedReciter.nameEn})`
                      );
                    }
                  }}
                  className="qt-tap-btn"
                  style={{
                    height: 30,
                    padding: "0 10px",
                    borderRadius: 999,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontSize: 11.4,
                    fontWeight: 750,
                  }}
                >
                  {isAr ? "↓ تحميل جزء عمّ" : "↓ Save Juz' 30"}
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyDownloadedFilter((v) => !v)}
                  className="qt-tap-btn tnum"
                  style={{
                    height: 30,
                    padding: "0 10px",
                    borderRadius: 999,
                    backgroundColor: onlyDownloadedFilter
                      ? `${colors.accentEmerald}20`
                      : colors.pillBackground,
                    border: `1px solid ${
                      onlyDownloadedFilter
                        ? colors.accentEmerald
                        : colors.pillBorder
                    }`,
                    color: onlyDownloadedFilter
                      ? colors.accentEmerald
                      : colors.textSubtle,
                    fontSize: 11.4,
                    fontWeight: 750,
                  }}
                >
                  {isAr
                    ? `المحفوظة (${managedStats.surahCount})`
                    : `Saved (${managedStats.surahCount})`}
                </button>

                {managedStats.surahCount > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await sheikhRecitationService.removeAllForReciter(
                        managedReciter.id
                      );
                      onShowToast?.(
                        isAr
                          ? `تم حذف تلاوات ${managedReciter.nameAr}`
                          : `Cleared ${managedReciter.nameEn} downloads`
                      );
                    }}
                    className="qt-tap-btn"
                    style={{
                      height: 30,
                      padding: "0 10px",
                      borderRadius: 999,
                      backgroundColor: "rgba(239, 68, 68, 0.12)",
                      color: "#F87171",
                      fontSize: 11.4,
                      fontWeight: 750,
                    }}
                  >
                    {isAr ? "حذف الكل" : "Clear All"}
                  </button>
                )}
              </div>

              <input
                type="text"
                value={surahQuery}
                onChange={(e) => setSurahQuery(e.target.value)}
                placeholder={
                  isAr ? "ابحث عن سورة..." : "Search Surah…"
                }
                style={{
                  width: "100%",
                  height: 34,
                  borderRadius: 10,
                  padding: "0 11px",
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12.4,
                  outline: "none",
                }}
              />
            </div>

            {/* Clean Single-Line 114 Surahs List */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
              }}
            >
              {filteredSurahs.length === 0 ? (
                <div
                  style={{
                    padding: "28px 16px",
                    textAlign: "center",
                    color: colors.textSubtle,
                    fontSize: 12.5,
                  }}
                >
                  {isAr ? "لا توجد سور محفوظة" : "No downloaded Surahs"}
                </div>
              ) : (
                filteredSurahs.map((s) => {
                  const key = formatChapterStorageKey(managedReciter.id, s.id);
                  const bytes = snap.downloadedChapters[key] ?? 0;
                  const isSaved = bytes > 0;

                  return (
                    <div
                      key={s.id}
                      className="tnum"
                      style={{
                        height: 50,
                        padding: "0 16px",
                        borderBottom: `1px solid ${colors.cardBorder}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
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
                            width: 24,
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: colors.textSubtle,
                            flexShrink: 0,
                          }}
                        >
                          {s.id}
                        </span>
                        <span
                          style={{
                            fontSize: 13.8,
                            fontWeight: 750,
                            color: colors.textPrimary,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {strings.surahName(s)}
                        </span>
                        {isSaved && (
                          <span
                            style={{
                              fontSize: 11,
                              color: colors.accentEmerald,
                              fontWeight: 700,
                              flexShrink: 0,
                            }}
                          >
                            {formatMegabytes(bytes, isAr)}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(snap.activeDownload)}
                        onClick={() =>
                          isSaved
                            ? void handleRemoveSingle(managedReciter.id, s.id)
                            : void handleDownloadSingle(managedReciter.id, s.id)
                        }
                        className="qt-tap-btn"
                        aria-label={
                          isSaved
                            ? isAr
                              ? "حذف"
                              : "Remove"
                            : isAr
                              ? "تحميل"
                              : "Download"
                        }
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: "50%",
                          backgroundColor: isSaved
                            ? "rgba(239, 68, 68, 0.12)"
                            : colors.pillBackground,
                          color: isSaved ? "#F87171" : colors.textPrimary,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          opacity: snap.activeDownload ? 0.45 : 1,
                        }}
                      >
                        {isSaved ? (
                          <TrashSvg size={14} />
                        ) : (
                          <DownloadArrowSvg size={15} />
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
  );

  if (docked) {
    return (
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{ width: "100%", height: "100%", overflow: "hidden" }}
      >
        {sheetBody}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? "اختيار القارئ" : "Choose Reciter"}
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      className="qt-bottom-sheet-backdrop"
      style={{ zIndex: 110 }}
    >
      {sheetBody}
    </div>
  );
};

export interface SpeedAndListeningSheetProps {
  isOpen: boolean;
  docked?: boolean;
  onClose: () => void;
  currentSurahId: number;
  currentAyah: number;
  playlistSurahs?: number[];
  autoScrollActive: boolean;
  autoScrollSpeed: number;
  onToggleAutoScroll: () => void;
  onAutoScrollSpeedChange: (speed: number) => void;
  onOpenReciterPicker: () => void;
  strings: AppStrings;
  colors: ThemeColors;
}

const FINE_AUDIO_PRESETS = [0.75, 0.85, 1.0, 1.1, 1.25, 1.5, 1.75] as const;
const FINE_SCROLL_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

export const SpeedAndListeningSheet: React.FC<SpeedAndListeningSheetProps> = ({
  isOpen,
  docked = false,
  onClose,
  currentSurahId,
  currentAyah,
  playlistSurahs,
  autoScrollActive,
  autoScrollSpeed,
  onToggleAutoScroll,
  onAutoScrollSpeedChange,
  onOpenReciterPicker,
  strings,
  colors,
}) => {
  const snap = useSheikhRecitationState();
  const isAr = strings.isArabic;
  const [autoNextSurah, setAutoNextSurah] = useState<boolean>(() =>
    quranRepo.isAutoNextSurahEnabled()
  );

  if (!isOpen) return null;

  const reciter = getReciterById(snap.selectedReciterId);
  const surahInfo = quranRepo.getSurah(snap.currentSurahId ?? currentSurahId);

  const stepSheikhRate = (delta: number) => {
    const next = Math.max(
      0.5,
      Math.min(2.0, Math.round((snap.playbackRate + delta) * 20) / 20)
    );
    sheikhRecitationService.setPlaybackRate(next);
  };

  const stepScrollSpeed = (delta: number) => {
    const next = Math.max(
      0.25,
      Math.min(3.5, Math.round((autoScrollSpeed + delta) * 20) / 20)
    );
    onAutoScrollSpeedChange(next);
  };

  const repeatOptions: Array<{ id: SheikhRepeatMode; ar: string; en: string }> = [
    { id: "off", ar: "بدون تكرار", en: "Off" },
    { id: "ayah-3", ar: "الآية 3 مرات", en: "Ayah 3x" },
    { id: "ayah-inf", ar: "تكرار الآية ∞", en: "Ayah ∞" },
    { id: "surah", ar: "تكرار السورة", en: "Surah" },
  ];

  const speedBody = (
      <div
        onClick={(e) => e.stopPropagation()}
        className={docked ? undefined : "qt-responsive-sheet"}
        style={
          docked
            ? {
                width: "100%",
                height: "100%",
                backgroundColor: colors.background,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
            : {
                width: "100%",
                maxWidth: 520,
                maxHeight: "84dvh",
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
                backgroundColor: colors.cardSurface,
                borderTop: `1px solid ${colors.cardBorder}`,
                boxShadow: "0 -12px 36px rgba(0, 0, 0, 0.45)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }
        }
      >
        {/* Drag Handle */}
        {!docked && (
          <div
            className="qt-sheet-grabber"
            style={{
              paddingTop: 8,
              paddingBottom: 2,
              display: "flex",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <span
              style={{
                width: 36,
                height: 4,
                borderRadius: 999,
                backgroundColor: colors.pillBorder,
              }}
            />
          </div>
        )}

        {/* Header */}
        <div
          style={{
            padding: "8px 16px 10px",
            borderBottom: `1px solid ${colors.cardBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            flexShrink: 0,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 15.5,
                fontWeight: 850,
                color: colors.textPrimary,
              }}
            >
              {isAr ? "السرعة وإعدادات الاستماع" : "Speed & Listening Controls"}
            </div>
            <div
              className="tnum"
              style={{
                fontSize: 11.5,
                color: colors.textSubtle,
              }}
            >
              {surahInfo ? strings.surahName(surahInfo) : `Surah ${currentSurahId}`} •{" "}
              {isAr ? `آية ${snap.currentAyah ?? currentAyah}` : `Ayah ${snap.currentAyah ?? currentAyah}`}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="qt-tap-btn"
            aria-label={isAr ? "إغلاق" : "Close"}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              backgroundColor: colors.pillBackground,
              color: colors.textSubtle,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="close" size={15} />
          </button>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "14px 16px calc(18px + env(safe-area-inset-bottom, 0px))",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/* 1. Sheikh Audio Recitation & Fine 0.05x Speed Control */}
          <div
            style={{
              borderRadius: 16,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              padding: "12px 13px",
              display: "flex",
              flexDirection: "column",
              gap: 11,
            }}
          >
            {/* Current Sheikh + Play/Pause + Change Reciter */}
            <div
              style={{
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
                <button
                  type="button"
                  onClick={() =>
                    sheikhRecitationService.togglePlayPause({
                      surahId: currentSurahId,
                      startAyah: currentAyah,
                      playlistSurahs,
                    })
                  }
                  className="qt-tap-btn"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    backgroundColor: colors.accentEmerald,
                    color: "#FFFFFF",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  {snap.isPlaying ? <PauseSvg size={14} /> : <PlaySvg size={14} />}
                </button>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13.4,
                      fontWeight: 800,
                      color: colors.textPrimary,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {isAr ? reciter.nameAr : reciter.nameEn}
                  </div>
                  <div style={{ fontSize: 11.2, color: colors.textSubtle }}>
                    {isAr ? "سرعة تلاوة القارئ (بدرجات 0.05x)" : "Reciter Voice Speed (0.05x steps)"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!docked) onClose();
                  onOpenReciterPicker();
                }}
                className="qt-tap-btn"
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 999,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.accentEmerald,
                  fontSize: 11.5,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {isAr ? "تغيير القارئ" : "Change Sheikh"}
              </button>
            </div>

            {/* Fine Stepper + Slider */}
            <div
              className="tnum"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <button
                type="button"
                onClick={() => stepSheikhRate(-0.05)}
                className="qt-tap-btn"
                style={{
                  width: 38,
                  height: 36,
                  borderRadius: 11,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12.2,
                  fontWeight: 850,
                  flexShrink: 0,
                }}
              >
                −0.05
              </button>

              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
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
                  <span style={{ color: colors.textSubtle }}>0.50x</span>
                  <span
                    style={{
                      color: colors.accentEmerald,
                      fontSize: 15,
                      fontWeight: 900,
                    }}
                  >
                    {formatFineRate(snap.playbackRate)}
                  </span>
                  <span style={{ color: colors.textSubtle }}>2.00x</span>
                </div>
                <input
                  type="range"
                  className="qt-slider"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={snap.playbackRate}
                  onChange={(e) =>
                    sheikhRecitationService.setPlaybackRate(Number(e.target.value))
                  }
                  style={{ width: "100%" }}
                />
              </div>

              <button
                type="button"
                onClick={() => stepSheikhRate(0.05)}
                className="qt-tap-btn"
                style={{
                  width: 38,
                  height: 36,
                  borderRadius: 11,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.accentEmerald,
                  fontSize: 12.2,
                  fontWeight: 850,
                  flexShrink: 0,
                }}
              >
                +0.05
              </button>
            </div>

            {/* Quick Presets */}
            <div
              className="tnum"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                flexWrap: "wrap",
              }}
            >
              {FINE_AUDIO_PRESETS.map((pr) => {
                const active = Math.abs(snap.playbackRate - pr) < 0.015;
                return (
                  <button
                    key={pr}
                    type="button"
                    onClick={() => sheikhRecitationService.setPlaybackRate(pr)}
                    className="qt-tap-btn"
                    style={{
                      flex: "1 1 auto",
                      minWidth: 44,
                      height: 29,
                      borderRadius: 9,
                      backgroundColor: active
                        ? colors.accentEmerald
                        : colors.cardSurface,
                      border: `1px solid ${
                        active ? colors.accentEmerald : colors.cardBorder
                      }`,
                      color: active ? "#FFFFFF" : colors.textPrimary,
                      fontSize: 11.4,
                      fontWeight: active ? 850 : 700,
                    }}
                  >
                    {formatFineRate(pr)}
                  </button>
                );
              })}
            </div>

            {/* Listening Settings: Repeat Mode + Auto-Next Surah + Word Follow */}
            <div
              style={{
                paddingTop: 8,
                borderTop: `1px solid ${colors.cardBorder}`,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div
                style={{
                  fontSize: 11.6,
                  fontWeight: 750,
                  color: colors.textSubtle,
                }}
              >
                {isAr ? "تكرار التلاوة للحفظ والتدبر" : "Repeat Mode"}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                  gap: 5,
                }}
              >
                {repeatOptions.map((opt) => {
                  const sel = snap.repeatMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => sheikhRecitationService.setRepeatMode(opt.id)}
                      className="qt-tap-btn"
                      style={{
                        height: 31,
                        borderRadius: 9,
                        backgroundColor: sel
                          ? `${colors.accentGold}24`
                          : colors.cardSurface,
                        border: `1px solid ${
                          sel ? colors.accentGold : colors.cardBorder
                        }`,
                        color: sel ? colors.accentGold : colors.textPrimary,
                        fontSize: 11,
                        fontWeight: sel ? 850 : 700,
                        padding: "0 4px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {isAr ? opt.ar : opt.en}
                    </button>
                  );
                })}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  paddingTop: 2,
                }}
              >
                <span
                  style={{
                    fontSize: 12.2,
                    fontWeight: 750,
                    color: colors.textPrimary,
                  }}
                >
                  {isAr
                    ? "الانتقال التلقائي للسورة التالية"
                    : "Auto-play Next Surah"}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoNextSurah}
                  onClick={() => {
                    const next = !autoNextSurah;
                    setAutoNextSurah(next);
                    quranRepo.saveAutoNextSurahEnabled(next);
                  }}
                  className={`qt-switch ${autoNextSurah ? "checked" : ""}`}
                >
                  <span className="qt-switch-thumb" />
                </button>
              </div>
            </div>
          </div>

          {/* 2. Silent Mushaf Auto-Scroll Speed (Fine 0.05x Control) */}
          <div
            style={{
              borderRadius: 16,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              padding: "12px 13px",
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
              <div>
                <div
                  style={{
                    fontSize: 13.2,
                    fontWeight: 800,
                    color: colors.textPrimary,
                  }}
                >
                  {isAr ? "التمرير التلقائي للمصحف" : "Silent Mushaf Auto-Scroll"}
                </div>
                <div style={{ fontSize: 11.2, color: colors.textSubtle }}>
                  {isAr
                    ? "تحريك الصفحة تلقائياً للقراءة الصامتة بدرجات دقيقة"
                    : "Smooth hands-free page scrolling in fine 0.05x steps"}
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleAutoScroll}
                className="qt-tap-btn"
                style={{
                  height: 34,
                  padding: "0 13px",
                  borderRadius: 999,
                  backgroundColor: autoScrollActive
                    ? colors.accentEmerald
                    : colors.cardSurface,
                  border: `1px solid ${
                    autoScrollActive ? colors.accentEmerald : colors.cardBorder
                  }`,
                  color: autoScrollActive ? "#FFFFFF" : colors.textPrimary,
                  fontSize: 12,
                  fontWeight: 850,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  flexShrink: 0,
                }}
              >
                <UiIcon name={autoScrollActive ? "pause" : "play"} size={13} filled />
                <span>
                  {autoScrollActive
                    ? isAr
                      ? "إيقاف"
                      : "Pause"
                    : isAr
                      ? "تشغيل"
                      : "Start"}
                </span>
              </button>
            </div>

            <div
              className="tnum"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <button
                type="button"
                onClick={() => stepScrollSpeed(-0.05)}
                className="qt-tap-btn"
                style={{
                  width: 38,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12,
                  fontWeight: 850,
                  flexShrink: 0,
                }}
              >
                −0.05
              </button>
              <input
                type="range"
                className="qt-slider"
                min={0.25}
                max={3.5}
                step={0.05}
                value={autoScrollSpeed}
                onChange={(e) => onAutoScrollSpeedChange(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span
                style={{
                  minWidth: 42,
                  textAlign: "center",
                  fontSize: 13,
                  fontWeight: 850,
                  color: colors.accentGold,
                }}
              >
                {formatFineRate(autoScrollSpeed)}
              </span>
              <button
                type="button"
                onClick={() => stepScrollSpeed(0.05)}
                className="qt-tap-btn"
                style={{
                  width: 38,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.accentGold,
                  fontSize: 12,
                  fontWeight: 850,
                  flexShrink: 0,
                }}
              >
                +0.05
              </button>
            </div>

            <div
              className="tnum"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                flexWrap: "wrap",
              }}
            >
              {FINE_SCROLL_PRESETS.map((pr) => {
                const active = Math.abs(autoScrollSpeed - pr) < 0.015;
                return (
                  <button
                    key={pr}
                    type="button"
                    onClick={() => onAutoScrollSpeedChange(pr)}
                    className="qt-tap-btn"
                    style={{
                      flex: "1 1 auto",
                      minWidth: 44,
                      height: 28,
                      borderRadius: 8,
                      backgroundColor: active
                        ? `${colors.accentGold}26`
                        : colors.cardSurface,
                      border: `1px solid ${
                        active ? colors.accentGold : colors.cardBorder
                      }`,
                      color: active ? colors.accentGold : colors.textPrimary,
                      fontSize: 11.2,
                      fontWeight: active ? 850 : 700,
                    }}
                  >
                    {formatFineRate(pr)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
  );

  if (docked) {
    return (
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{ width: "100%", height: "100%", overflow: "hidden" }}
      >
        {speedBody}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? "إعدادات السرعة والاستماع" : "Speed & Listening Settings"}
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      className="qt-bottom-sheet-backdrop"
      style={{ zIndex: 112 }}
    >
      {speedBody}
    </div>
  );
};
