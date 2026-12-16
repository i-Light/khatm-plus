import React, { useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import type { ReaderStudyMode } from "../data/studyRepository";
import { CheckCircleIcon } from "./AppIcons";
import { RubElHizbPullGauge } from "./SacredIllustrationsAndVfx";
import {
  buildCenteredSurahLines,
  SurahOrnamentHeaderBanner,
  TajweedCenteredLineRow,
  TajweedWordGlyph,
} from "./TajweedCanvasRenderer";

export interface WirdEndUnlockFooterProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  readerMode: ReaderStudyMode;
  wirdLabel: string;
  baseWirdPageCount: number;
  effectivePages: number[];
  extraUnlockedCount: number;
  wirdDone: boolean;
  nextPeekPage: number;
  fontSizeSp: number;
  containerWidth: number;
  isTajweedEnabled: boolean;
  strings: AppStrings;
  colors: ThemeColors;
  onCompleteWird: () => void;
  onUnlockExtraPage: (nextPage: number) => void;
}

const EMPTY_BOOKMARK_SET = new Set<number>();
const EMPTY_MISTAKE_MAP: Record<string, string> = {};
const TOUCH_DEADZONE_PX = 10;
const TOUCH_UNLOCK_DISTANCE_PX = 105;
const WHEEL_UNLOCK_ACC_PX = 260;

export const WirdEndUnlockFooter: React.FC<WirdEndUnlockFooterProps> = ({
  scrollContainerRef,
  readerMode,
  wirdLabel,
  baseWirdPageCount,
  effectivePages,
  extraUnlockedCount,
  wirdDone,
  nextPeekPage,
  fontSizeSp,
  containerWidth,
  isTajweedEnabled,
  strings,
  colors,
  onCompleteWird,
  onUnlockExtraPage,
}) => {
  const isAr = strings.isArabic;
  const [peekFontReady, setPeekFontReady] = useState<boolean>(() =>
    quranRepo.isFontLoaded(nextPeekPage)
  );
  const [pullProgress, setPullProgress] = useState<number>(0); // 0..1
  const [stoppedAtBottomOnce, setStoppedAtBottomOnce] =
    useState<boolean>(false);

  const onUnlockRef = useRef(onUnlockExtraPage);
  onUnlockRef.current = onUnlockExtraPage;
  const nextPeekPageRef = useRef(nextPeekPage);
  nextPeekPageRef.current = nextPeekPage;

  // Reset pull state whenever the unlocked page list advances
  useEffect(() => {
    setPullProgress(0);
    setStoppedAtBottomOnce(false);
  }, [effectivePages.length, nextPeekPage]);

  // Ensure the font for nextPeekPage is loaded so Mushaf calligraphy preview renders crisply
  useEffect(() => {
    let cancelled = false;
    if (quranRepo.isFontLoaded(nextPeekPage)) {
      setPeekFontReady(true);
      return;
    }
    setPeekFontReady(false);
    quranRepo.ensureFontLoaded(nextPeekPage).then(() => {
      if (!cancelled) setPeekFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [nextPeekPage]);

  // Two-stage bottom overscroll pull-up gesture (Stage 1 = Stop cleanly; Stage 2 = Pull up again to unlock)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    let touchStartY: number | null = null;
    let touchArmed = false;
    let currentProgress = 0;
    let vibratedReady = false;

    let wheelArmed = false;
    let wheelIdleTimer: number | null = null;
    let wheelAcc = 0;

    const checkAtBottom = () =>
      el.scrollHeight - (el.scrollTop + el.clientHeight) <= 12;

    const onScroll = () => {
      const atBot = checkAtBottom();
      if (!atBot) {
        if (
          el.scrollHeight - (el.scrollTop + el.clientHeight) > 36 &&
          touchStartY === null
        ) {
          wheelArmed = false;
          wheelAcc = 0;
          setStoppedAtBottomOnce(false);
          if (currentProgress > 0) {
            currentProgress = 0;
            setPullProgress(0);
          }
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y === undefined) return;
      touchStartY = y;
      vibratedReady = false;
      // Armed ONLY if the user was already resting at the bottom before starting this pull
      touchArmed = checkAtBottom();
      if (touchArmed) {
        setStoppedAtBottomOnce(true);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY === null) return;
      const y = e.touches[0]?.clientY;
      if (y === undefined) return;

      if (!touchArmed) {
        // Stage 1: User scrolled into the bottom during this touch — stop naturally, arm on release!
        if (checkAtBottom()) {
          setStoppedAtBottomOnce(true);
        }
        return;
      }

      const deltaUp = touchStartY - y; // > 0 when pulling finger upward at bottom
      if (deltaUp <= TOUCH_DEADZONE_PX) {
        if (currentProgress !== 0) {
          currentProgress = 0;
          setPullProgress(0);
        }
        return;
      }

      if (!checkAtBottom()) {
        currentProgress = 0;
        setPullProgress(0);
        return;
      }

      const nextProg = Math.min(
        1,
        (deltaUp - TOUCH_DEADZONE_PX) / TOUCH_UNLOCK_DISTANCE_PX
      );
      currentProgress = nextProg;
      setPullProgress(nextProg);

      if (nextProg >= 1 && !vibratedReady) {
        vibratedReady = true;
        try {
          if (
            typeof navigator !== "undefined" &&
            (!("userActivation" in navigator) ||
              navigator.userActivation.hasBeenActive)
          ) {
            navigator.vibrate?.(16);
          }
        } catch {
          // ignore
        }
      }
    };

    const onTouchEnd = () => {
      const shouldUnlock = touchArmed && currentProgress >= 1;
      const endedAtBottom = checkAtBottom();
      touchStartY = null;
      touchArmed = false;
      currentProgress = 0;
      setPullProgress(0);

      if (shouldUnlock) {
        setStoppedAtBottomOnce(false);
        onUnlockRef.current(nextPeekPageRef.current);
      } else if (endedAtBottom) {
        // Completed Stage 1 stop -> next pull-up at bottom will engage Stage 2
        setStoppedAtBottomOnce(true);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!checkAtBottom()) {
        wheelArmed = false;
        wheelAcc = 0;
        return;
      }
      if (e.deltaY <= 0) {
        wheelAcc = 0;
        setPullProgress(0);
        return;
      }

      if (!wheelArmed) {
        // Stage 1 stop on wheel: require a brief pause at the bottom before Stage 2 arms
        setStoppedAtBottomOnce(true);
        if (wheelIdleTimer !== null) window.clearTimeout(wheelIdleTimer);
        wheelIdleTimer = window.setTimeout(() => {
          if (checkAtBottom()) {
            wheelArmed = true;
          }
        }, 340);
        return;
      }

      wheelAcc = Math.min(WHEEL_UNLOCK_ACC_PX, wheelAcc + e.deltaY);
      const prog = Math.min(1, wheelAcc / WHEEL_UNLOCK_ACC_PX);
      setPullProgress(prog);

      if (wheelIdleTimer !== null) window.clearTimeout(wheelIdleTimer);
      wheelIdleTimer = window.setTimeout(() => {
        wheelAcc = 0;
        setPullProgress(0);
      }, 450);

      if (prog >= 1) {
        wheelArmed = false;
        wheelAcc = 0;
        setPullProgress(0);
        setStoppedAtBottomOnce(false);
        onUnlockRef.current(nextPeekPageRef.current);
      }
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });

    return () => {
      if (wheelIdleTimer !== null) window.clearTimeout(wheelIdleTimer);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
    };
  }, [scrollContainerRef, readerMode]);

  const peekVerses = useMemo(
    () => quranRepo.getVersesForPage(nextPeekPage),
    [nextPeekPage]
  );

  const peekFirstVerse = peekVerses[0] ?? null;
  const peekSurah = useMemo(
    () => (peekFirstVerse ? quranRepo.getSurah(peekFirstVerse.surahId) : null),
    [peekFirstVerse]
  );

  const peekMushafLines = useMemo(() => {
    if (
      readerMode !== "mushaf" ||
      !peekFontReady ||
      peekVerses.length === 0 ||
      containerWidth <= 0
    ) {
      return [];
    }
    const sampleVerses = peekVerses.slice(0, 4);
    const lines = buildCenteredSurahLines(
      sampleVerses,
      Math.min(fontSizeSp, 34),
      Math.min(620, containerWidth)
    );
    return lines.slice(0, 3);
  }, [readerMode, peekFontReady, peekVerses, fontSizeSp, containerWidth]);

  const firstPg = effectivePages[0] ?? 1;
  const lastPg = effectivePages[effectivePages.length - 1] ?? firstPg;
  const totalCount = effectivePages.length;
  const isReadyToRelease = pullProgress >= 1;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      data-testid="wird-end-unlock-footer"
      style={{
        width: "100%",
        maxWidth: 620,
        margin: "18px auto 12px",
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      {/* 1. End-of-Wird Completion Card (ONLY appears after the final Wird page) */}
      <div
        style={{
          borderRadius: 20,
          padding: "14px 16px",
          background: colors.isDark
            ? `linear-gradient(135deg, ${colors.accentEmerald}22, ${colors.accentGold}18)`
            : `linear-gradient(135deg, ${colors.accentEmerald}14, ${colors.accentGold}14)`,
          border: `1.5px solid ${
            wirdDone ? colors.accentEmerald : `${colors.accentGold}99`
          }`,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          boxShadow: colors.isDark
            ? "0 8px 24px rgba(0,0,0,0.3)"
            : "0 6px 16px rgba(15,118,110,0.08)",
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
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 11px",
              borderRadius: 999,
              backgroundColor: `${colors.accentEmerald}24`,
              border: `1px solid ${colors.accentEmerald}66`,
              color: colors.accentEmerald,
              fontSize: 11.8,
              fontWeight: 850,
            }}
          >
            <span>★</span>
            <span>
              {extraUnlockedCount > 0
                ? isAr
                  ? `نهاية ${wirdLabel} + ${strings.formatNumber(extraUnlockedCount)} ص إضافية`
                  : `${wirdLabel} + ${extraUnlockedCount} Extra Page${extraUnlockedCount > 1 ? "s" : ""}`
                : isAr
                  ? `نهاية ${wirdLabel} (${strings.formatNumber(baseWirdPageCount)} صفحات)`
                  : `End of ${wirdLabel} (${baseWirdPageCount} Pages)`}
            </span>
          </span>

          <span
            className="tnum"
            style={{
              fontSize: 11.8,
              fontWeight: 750,
              color: colors.textSubtle,
            }}
          >
            {firstPg === lastPg
              ? isAr
                ? `ص ${strings.formatNumber(firstPg)}`
                : `Page ${firstPg}`
              : isAr
                ? `ص ${strings.formatNumber(firstPg)}–${strings.formatNumber(lastPg)}`
                : `Pages ${firstPg}–${lastPg}`}
          </span>
        </div>

        {extraUnlockedCount > 0 && (
          <div
            style={{
              fontSize: 12.2,
              fontWeight: 700,
              color: colors.accentGold,
            }}
          >
            {isAr
              ? `✦ قراءتك الإضافية (+${strings.formatNumber(extraUnlockedCount)} ص) تُخفّف ورد الصلاة القادمة اليوم تلقائياً`
              : `✦ Your +${extraUnlockedCount} extra page${extraUnlockedCount > 1 ? "s" : ""} automatically reduce your next Salah quota today`}
          </div>
        )}

        <button
          type="button"
          onClick={onCompleteWird}
          className="qt-tap-btn"
          style={{
            height: 42,
            borderRadius: 13,
            backgroundColor: wirdDone
              ? `${colors.accentEmerald}22`
              : colors.accentEmerald,
            border: `1.5px solid ${colors.accentEmerald}`,
            color: wirdDone ? colors.accentEmerald : "#FFFFFF",
            fontSize: 13,
            fontWeight: 850,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            cursor: "pointer",
          }}
        >
          <CheckCircleIcon size={16} />
          <span>
            {wirdDone
              ? isAr
                ? `تم تسجيل ${wirdLabel} (${strings.formatNumber(totalCount)} ص)`
                : `${wirdLabel} Completed (${totalCount}p)`
              : isAr
                ? `إتمام ${wirdLabel} (${strings.formatNumber(totalCount)} صفحات)`
                : `Complete ${wirdLabel} (${totalCount} Pages)`}
          </span>
        </button>
      </div>

      {/* 2. Partial Next-Page Preview Faded Out in a Gradient + Unlock Extra Button + Pull-Up Indicator */}
      <div
        style={{
          position: "relative",
          borderRadius: 20,
          border: `1px dashed ${
            pullProgress > 0 ? colors.accentGold : colors.cardBorder
          }`,
          backgroundColor: colors.cardSurface,
          overflow: "hidden",
          padding: "12px 10px 14px",
          transform:
            pullProgress > 0
              ? `translateY(${-Math.round(pullProgress * 10)}px)`
              : "none",
          transition:
            pullProgress > 0 ? "border-color 0.12s ease" : "transform 0.2s ease",
        }}
      >
        {/* Header Label inside Peek */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 6px 8px",
            fontSize: 11.4,
            fontWeight: 750,
            color: colors.textSubtle,
          }}
        >
          <span>
            {isAr
              ? `معاينة الصفحة التالية (زيادة اختيارية) • ص ${strings.formatNumber(nextPeekPage)}`
              : `Next Page Preview (Optional Extra) • Page ${nextPeekPage}`}
          </span>
          {peekSurah && (
            <span style={{ color: colors.accentGold }}>
              {strings.surahName(peekSurah)}
            </span>
          )}
        </div>

        {/* Partial Next-Page Content Box with Bottom Fade-Out Gradient */}
        <div
          aria-hidden="true"
          style={{
            position: "relative",
            maxHeight: 176,
            overflow: "hidden",
            pointerEvents: "none",
            userSelect: "none",
            opacity: 0.9,
          }}
        >
          {readerMode === "mushaf" ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              {peekFirstVerse?.verseNumber === 1 && peekSurah && (
                <div style={{ width: "100%", transform: "scale(0.92)" }}>
                  <SurahOrnamentHeaderBanner
                    surah={peekSurah}
                    availableWidthPx={Math.min(580, containerWidth - 20)}
                    isDarkTheme={colors.isDark}
                    onTap={() => {}}
                  />
                </div>
              )}
              {peekMushafLines.length > 0 ? (
                peekMushafLines.map((ln) => (
                  <TajweedCenteredLineRow
                    key={`peek_${nextPeekPage}_${ln.lineIndex}`}
                    line={ln}
                    widthPx={Math.min(600, Math.max(220, containerWidth - 24))}
                    fontSizePx={Math.min(fontSizeSp, 34)}
                    selectedVerseKey={null}
                    bookmarkedVerseNums={EMPTY_BOOKMARK_SET}
                    isDarkTheme={colors.isDark}
                    isTajweedEnabled={isTajweedEnabled}
                    activeVoiceWordKey={null}
                    mistakeWordKeys={EMPTY_MISTAKE_MAP}
                    voiceHighlightOpacity={0.5}
                    onSingleTapEmptyOrWord={() => {}}
                    onAyahNumberTap={() => {}}
                    onLongPressVerse={() => {}}
                  />
                ))
              ) : (
                <div
                  dir="rtl"
                  style={{
                    fontFamily: '"QuranUthmani", serif',
                    fontSize: 24,
                    lineHeight: 1.8,
                    textAlign: "center",
                    color: colors.textPrimary,
                    padding: "8px 12px 28px",
                  }}
                >
                  {peekVerses
                    .slice(0, 2)
                    .map((v) => v.uthmaniText)
                    .join(" ۝ ")}
                </div>
              )}
            </div>
          ) : (
            <div
              dir="rtl"
              style={{
                padding: "10px 12px 34px",
                borderRadius: 14,
                backgroundColor: colors.background,
                border: `1px solid ${colors.cardBorder}`,
              }}
            >
              {peekFirstVerse && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "3px 6px",
                  }}
                >
                  {peekVerses.slice(0, 2).map((pv) => {
                    const uTokens = pv.uthmaniText.split(/\s+/).filter(Boolean);
                    return (
                      <React.Fragment key={pv.verseKey}>
                        {pv.words.map((gw, gIdx) => (
                          <TajweedWordGlyph
                            key={`${pv.verseKey}_${gIdx}`}
                            page={pv.page}
                            glyphText={gw}
                            fallbackUthmani={uTokens[gIdx] ?? ""}
                            fontSizePx={23}
                            isDarkTheme={colors.isDark}
                            isTajweedEnabled={isTajweedEnabled}
                            fontLoaded={peekFontReady}
                            fallbackColor={colors.textPrimary}
                          />
                        ))}
                        <span
                          className="tnum"
                          style={{
                            fontSize: 11.5,
                            fontWeight: 850,
                            color: colors.accentGold,
                            padding: "1px 6px",
                            borderRadius: 999,
                            border: `1px solid ${colors.accentGold}66`,
                          }}
                        >
                          {strings.formatNumber(pv.verseNumber)}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Smooth Multi-Stop Gradient Fade-Out Mask */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `linear-gradient(180deg, rgba(0,0,0,0) 0%, ${colors.cardSurface}94 42%, ${colors.cardSurface}eb 75%, ${colors.cardSurface} 97%)`,
            }}
          />
        </div>

        {/* Action Overlay at Bottom of Faded Peek: 1-Tap Unlock Extra Page Button + Two-Stage Pull Indicator */}
        <div
          style={{
            position: "relative",
            zIndex: 2,
            marginTop: -22,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 9,
          }}
        >
          <button
            type="button"
            data-testid="unlock-extra-page-btn"
            onClick={() => onUnlockExtraPage(nextPeekPage)}
            className="qt-tap-btn"
            style={{
              width: "100%",
              maxWidth: 420,
              minHeight: 42,
              padding: "8px 16px",
              borderRadius: 14,
              backgroundColor: colors.accentGold,
              color: "#111827",
              border: "none",
              fontSize: 12.8,
              fontWeight: 850,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: "pointer",
              boxShadow: "0 6px 18px rgba(217, 164, 65, 0.28)",
            }}
          >
            <span>+</span>
            <span>
              {isAr
                ? `فتح صفحة إضافية (ص ${strings.formatNumber(nextPeekPage)}) • تخفّف الصلاة القادمة`
                : `Unlock Extra Page (p. ${nextPeekPage}) • Reduces Next Salah`}
            </span>
          </button>

          {/* Live Two-Stage Pull-Up Portal Seal & Progress Indicator */}
          <div
            style={{
              width: "100%",
              maxWidth: 420,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              padding: "4px 8px 2px",
            }}
          >
            <RubElHizbPullGauge
              progress={pullProgress}
              armed={stoppedAtBottomOnce}
              colors={colors}
            />

            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {pullProgress > 0 && (
                <div
                  style={{
                    width: "100%",
                    height: 6,
                    borderRadius: 999,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${Math.round(pullProgress * 100)}%`,
                      height: "100%",
                      borderRadius: 999,
                      backgroundColor: isReadyToRelease
                        ? colors.accentEmerald
                        : colors.accentGold,
                      transition: "width 40ms linear",
                    }}
                  />
                </div>
              )}

              <span
                style={{
                  fontSize: 11.4,
                  fontWeight: pullProgress > 0 ? 800 : 650,
                  color: isReadyToRelease
                    ? colors.accentEmerald
                    : pullProgress > 0 || stoppedAtBottomOnce
                      ? colors.accentGold
                      : colors.textSubtle,
                  lineHeight: 1.4,
                }}
              >
                {isReadyToRelease
                  ? isAr
                    ? `✓ أفلت الآن لفتح صفحة ${strings.formatNumber(nextPeekPage)} الإضافية`
                    : `✓ Release now to unlock extra Page ${nextPeekPage}`
                  : pullProgress > 0
                    ? isAr
                      ? `↑ اسحب للأعلى أكثر لفتح صفحة ${strings.formatNumber(nextPeekPage)} (${strings.formatNumber(Math.round(pullProgress * 100))}%)...`
                      : `↑ Keep pulling up to unlock Page ${nextPeekPage} (${Math.round(pullProgress * 100)}%)...`
                    : stoppedAtBottomOnce
                      ? isAr
                        ? `۞ البوابة جاهزة • اسحب للأعلى مجدداً لفتح صفحة ${strings.formatNumber(nextPeekPage)}`
                        : `۞ Seal armed • Pull up again to unlock Page ${nextPeekPage}`
                      : isAr
                        ? `توقّف هنا لنهاية الورد • اسحب للأعلى مجدداً أو اضغط الزر للزيادة`
                        : `Stopped at end of Wird • Pull up again or tap above to read extra`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
