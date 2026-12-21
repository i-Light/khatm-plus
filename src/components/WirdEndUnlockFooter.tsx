import React, { useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import type { ReaderStudyMode } from "../data/studyRepository";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { CheckCircleIcon, RubElHizbIcon } from "./AppIcons";
import { UiIcon } from "./UiIcons";
import {
  buildCenteredSurahLines,
  QuranAyahEndGlyph,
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
  onUndoExtraPage?: (pageToUndo: number) => void;
}

const EMPTY_BOOKMARK_SET = new Set<number>();
const EMPTY_MISTAKE_MAP: Record<string, string> = {};
const TOUCH_DEADZONE_PX = 8;
const TOUCH_UNLOCK_DISTANCE_PX = 96;
const WHEEL_UNLOCK_ACC_PX = 210;
const WHEEL_STAGE1_COOLDOWN_MS = 220;
const POST_UNLOCK_COOLDOWN_MS = 480;
const MAX_RUBBER_LIFT_PX = 30;

type PullPhase = "idle" | "armed" | "pulling" | "ready";

export const WirdEndUnlockFooter: React.FC<WirdEndUnlockFooterProps> = React.memo(({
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
  onUndoExtraPage,
}) => {
  const isAr = strings.isArabic;
  const [peekFontReady, setPeekFontReady] = useState<boolean>(() =>
    quranRepo.isFontLoaded(nextPeekPage)
  );
  const [pullPhase, setPullPhase] = useState<PullPhase>("idle");

  const peekCardRef = useRef<HTMLDivElement | null>(null);
  const [measuredPeekW, setMeasuredPeekW] = useState<number>(0);
  const progressBarWrapRef = useRef<HTMLDivElement | null>(null);
  const progressBarFillRef = useRef<HTMLDivElement | null>(null);
  const gaugeRingRef = useRef<SVGCircleElement | null>(null);
  const gaugeSealRef = useRef<SVGGElement | null>(null);
  const pctSpanRef = useRef<HTMLSpanElement | null>(null);

  const onUnlockRef = useRef(onUnlockExtraPage);
  onUnlockRef.current = onUnlockExtraPage;
  const nextPeekPageRef = useRef(nextPeekPage);
  nextPeekPageRef.current = nextPeekPage;
  const formatNumRef = useRef(strings.formatNumber);
  formatNumRef.current = strings.formatNumber;
  const lastUnlockTsRef = useRef<number>(0);

  // Sync font readiness immediately during render AND load if missing
  const isNextPeekFontReady =
    peekFontReady && quranRepo.isFontLoaded(nextPeekPage);

  // Track actual inner width of peekCardRef so Mushaf preview lines never stretch or mismatch container width
  useEffect(() => {
    const el = peekCardRef.current;
    if (!el) return;
    const sync = () => {
      const innerW = Math.max(0, Math.floor(el.clientWidth - 20));
      if (innerW > 0) {
        setMeasuredPeekW((prev) => (Math.abs(prev - innerW) >= 1 ? innerW : prev));
      }
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset pull state whenever the unlocked page list advances
  useEffect(() => {
    setPullPhase("idle");
    if (pctSpanRef.current) pctSpanRef.current.textContent = "0";
    lastUnlockTsRef.current = performance.now();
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

  // Smooth GPU-driven two-stage bottom overscroll pull-up gesture (touch + wheel/trackpad)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    let touchStartY: number | null = null;
    let touchArmed = false;
    let vibratedReady = false;

    let wheelArmed = false;
    let reachedBottomAt = 0;
    let lastBottomWheelEventAt = 0;
    let lastWheelAt = 0;

    let targetProgress = 0;
    let visualProgress = 0;
    let rafId: number | null = null;
    let activePhase: PullPhase = "idle";
    let lastPctShown = 0;

    const checkAtBottom = (tolerance = 16) =>
      el.scrollHeight - (el.scrollTop + el.clientHeight) <= tolerance;

    const syncPhase = (next: PullPhase, pctNum: number) => {
      if (next !== activePhase) {
        activePhase = next;
        setPullPhase(next);
      }
      if (next === "pulling" || next === "ready") {
        if (Math.abs(pctNum - lastPctShown) >= 3 || (pctNum === 100 && lastPctShown !== 100)) {
          lastPctShown = pctNum;
          if (pctSpanRef.current) {
            pctSpanRef.current.textContent = formatNumRef.current(pctNum);
          }
        }
      } else if (lastPctShown !== 0) {
        lastPctShown = 0;
        if (pctSpanRef.current) {
          pctSpanRef.current.textContent = "0";
        }
      }
    };

    const applyVisuals = (prog: number) => {
      const clamped = Math.max(0, Math.min(1.15, prog));
      const norm = Math.min(1, clamped);
      // Smooth rubber-band curve for card lift
      const liftPx =
        clamped > 0
          ? MAX_RUBBER_LIFT_PX * (1 - Math.exp(-clamped * 1.45))
          : 0;
      if (peekCardRef.current) {
        peekCardRef.current.style.transform =
          liftPx > 0.05 ? `translate3d(0, ${-liftPx.toFixed(2)}px, 0)` : "translate3d(0, 0, 0)";
      }
      if (progressBarFillRef.current) {
        progressBarFillRef.current.style.transform = `scaleX(${norm.toFixed(4)})`;
      }
      const circ = 2 * Math.PI * 17;
      if (gaugeRingRef.current) {
        gaugeRingRef.current.style.strokeDashoffset = `${(circ * (1 - norm)).toFixed(2)}`;
      }
      if (gaugeSealRef.current) {
        gaugeSealRef.current.setAttribute(
          "transform",
          `translate(21,21) rotate(${(norm * 135).toFixed(1)})`
        );
      }
    };

    const tick = (now: number) => {
      rafId = null;

      // Gentle spring-back decay when wheel has been idle for >280ms
      if (touchStartY === null && targetProgress > 0 && now - lastWheelAt > 280) {
        targetProgress = Math.max(0, targetProgress - 0.055);
      }

      const diff = targetProgress - visualProgress;
      if (Math.abs(diff) < 0.004) {
        visualProgress = targetProgress;
      } else {
        visualProgress += diff * (touchStartY !== null ? 0.42 : 0.28);
      }

      applyVisuals(visualProgress);

      if (targetProgress > 0 || visualProgress > 0.005) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        visualProgress = 0;
        applyVisuals(0);
        if (activePhase === "pulling" || activePhase === "ready") {
          syncPhase(wheelArmed || checkAtBottom(16) ? "armed" : "idle", 0);
        }
      }
    };

    const ensureLoop = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onScroll = () => {
      const atBot = checkAtBottom(16);
      if (atBot) {
        if (reachedBottomAt === 0) {
          reachedBottomAt = performance.now();
        }
      } else if (
        el.scrollHeight - (el.scrollTop + el.clientHeight) > 48 &&
        touchStartY === null
      ) {
        wheelArmed = false;
        reachedBottomAt = 0;
        targetProgress = 0;
        syncPhase("idle", 0);
        ensureLoop();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y === undefined) return;
      touchStartY = y;
      vibratedReady = false;
      // Armed if already at bottom before starting this pull
      touchArmed = checkAtBottom(20);
      if (touchArmed) {
        syncPhase("armed", 0);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchStartY === null) return;
      const y = e.touches[0]?.clientY;
      if (y === undefined) return;

      if (!touchArmed) {
        if (checkAtBottom(16)) {
          syncPhase("armed", 0);
        }
        return;
      }

      const deltaUp = touchStartY - y;
      if (deltaUp <= TOUCH_DEADZONE_PX) {
        if (targetProgress !== 0) {
          targetProgress = 0;
          syncPhase("armed", 0);
          ensureLoop();
        }
        return;
      }

      // Allow generous tolerance while armed so mobile overscroll bounce doesn't flicker
      if (!checkAtBottom(32)) {
        targetProgress = 0;
        syncPhase("idle", 0);
        ensureLoop();
        return;
      }

      const nextProg = Math.min(
        1.15,
        (deltaUp - TOUCH_DEADZONE_PX) / TOUCH_UNLOCK_DISTANCE_PX
      );
      targetProgress = nextProg;
      const pct = Math.min(100, Math.round(nextProg * 100));
      syncPhase(nextProg >= 1 ? "ready" : "pulling", pct);
      ensureLoop();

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
      const shouldUnlock = touchArmed && targetProgress >= 1;
      const endedAtBottom = checkAtBottom(20);
      touchStartY = null;
      touchArmed = false;
      targetProgress = 0;
      ensureLoop();

      if (shouldUnlock) {
        lastUnlockTsRef.current = performance.now();
        syncPhase("idle", 0);
        onUnlockRef.current(nextPeekPageRef.current);
      } else if (endedAtBottom) {
        syncPhase("armed", 0);
      } else {
        syncPhase("idle", 0);
      }
    };

    const onWheel = (e: WheelEvent) => {
      const now = performance.now();
      if (now - lastUnlockTsRef.current < POST_UNLOCK_COOLDOWN_MS) {
        return;
      }

      if (!checkAtBottom(18)) {
        wheelArmed = false;
        reachedBottomAt = 0;
        lastBottomWheelEventAt = 0;
        if (targetProgress > 0) {
          targetProgress = 0;
          syncPhase("idle", 0);
          ensureLoop();
        }
        return;
      }

      if (e.deltaY <= 0) {
        if (targetProgress > 0) {
          targetProgress = Math.max(0, targetProgress + e.deltaY / WHEEL_UNLOCK_ACC_PX);
          syncPhase(targetProgress > 0.02 ? "pulling" : "armed", Math.round(targetProgress * 100));
          ensureLoop();
        }
        return;
      }

      if (reachedBottomAt === 0) {
        reachedBottomAt = now;
        lastBottomWheelEventAt = now;
        syncPhase("armed", 0);
        return;
      }

      if (!wheelArmed) {
        syncPhase("armed", 0);
        // Require a genuine pause (>= 300ms quiet gap) so fast momentum flick-scrolls NEVER unlock extra pages by mistake!
        const quietGapMs = now - lastBottomWheelEventAt;
        lastBottomWheelEventAt = now;
        if (
          quietGapMs >= 300 &&
          now - reachedBottomAt >= WHEEL_STAGE1_COOLDOWN_MS
        ) {
          wheelArmed = true;
        } else {
          return;
        }
      }

      lastWheelAt = now;
      const stepDelta = Math.min(90, e.deltaY);
      targetProgress = Math.min(1, targetProgress + stepDelta / WHEEL_UNLOCK_ACC_PX);
      const pct = Math.min(100, Math.round(targetProgress * 100));
      syncPhase(targetProgress >= 1 ? "ready" : "pulling", pct);
      ensureLoop();

      if (targetProgress >= 1) {
        lastUnlockTsRef.current = now;
        wheelArmed = false;
        reachedBottomAt = 0;
        targetProgress = 0;
        visualProgress = 0;
        applyVisuals(0);
        syncPhase("idle", 0);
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
      if (rafId !== null) window.cancelAnimationFrame(rafId);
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

  const peekLineWidthPx = useMemo(
    () =>
      measuredPeekW > 0
        ? Math.max(220, measuredPeekW)
        : Math.max(220, Math.min(1080, containerWidth) - 24),
    [measuredPeekW, containerWidth]
  );
  const peekFontSizePx = Math.min(fontSizeSp, 40);

  const peekMushafLines = useMemo(() => {
    if (
      readerMode !== "mushaf" ||
      !isNextPeekFontReady ||
      peekVerses.length === 0 ||
      peekLineWidthPx <= 0
    ) {
      return [];
    }
    const sampleVerses = peekVerses.slice(0, 5);
    const lines = buildCenteredSurahLines(
      sampleVerses,
      peekFontSizePx,
      peekLineWidthPx
    );
    return lines.slice(0, 3);
  }, [readerMode, isNextPeekFontReady, peekVerses, peekFontSizePx, peekLineWidthPx]);

  const firstPg = effectivePages[0] ?? 1;
  const lastPg = effectivePages[effectivePages.length - 1] ?? firstPg;
  const totalCount = effectivePages.length;
  const isReadyToRelease = pullPhase === "ready";
  const isPulling = pullPhase === "pulling" || pullPhase === "ready";
  const stoppedAtBottomOnce = pullPhase !== "idle";
  const gaugeAccent = isReadyToRelease
    ? colors.accentEmerald
    : isPulling || stoppedAtBottomOnce
      ? colors.accentGold
      : colors.textSubtle;
  const gaugeCirc = 2 * Math.PI * 17;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      data-testid="wird-end-unlock-footer"
      style={{
        width: "100%",
        maxWidth: 1080,
        margin: "18px auto 12px",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        overflowAnchor: "none",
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
            <RubElHizbIcon size={13} />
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
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <div
              style={{
                fontSize: 12.2,
                fontWeight: 700,
                color: colors.accentGold,
              }}
            >
              {isAr
                ? `القراءة الإضافية (+${strings.formatNumber(extraUnlockedCount)} ص) تُخصم تلقائياً من ورد الصلاة القادمة اليوم`
                : `Extra pages (+${extraUnlockedCount}p) automatically count toward your next prayer Wird today`}
            </div>
            {onUndoExtraPage && (
              <button
                type="button"
                data-testid="undo-extra-page-btn"
                onClick={() => onUndoExtraPage(lastPg)}
                className="qt-tap-btn tnum"
                style={{
                  padding: "4px 10px",
                  borderRadius: RADIUS.control,
                  backgroundColor: `${colors.semanticDanger}18`,
                  border: `1px solid ${colors.semanticDanger}66`,
                  color: colors.semanticDanger,
                  fontSize: 11.5,
                  fontWeight: FONT_WEIGHT.semibold,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <UiIcon name="undo" size={12} />
                <span>
                  {isAr
                    ? `عدم احتساب ص ${strings.formatNumber(lastPg)}`
                    : `Undo p. ${lastPg}`}
                </span>
              </button>
            )}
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
        ref={peekCardRef}
        style={{
          position: "relative",
          borderRadius: 20,
          border: `1px dashed ${
            isPulling ? colors.accentGold : colors.cardBorder
          }`,
          backgroundColor: colors.cardSurface,
          overflow: "hidden",
          padding: "12px 10px 14px",
          willChange: "transform",
          transition: "border-color 0.16s ease",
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
                <div style={{ width: "100%", padding: "0 12px" }}>
                  <SurahOrnamentHeaderBanner
                    surah={peekSurah}
                    availableWidthPx={Math.max(180, peekLineWidthPx - 24)}
                    isDarkTheme={colors.isDark}
                    themeId={colors.themeId}
                    onTap={() => {}}
                  />
                </div>
              )}
              {peekMushafLines.length > 0 ? (
                peekMushafLines.map((ln) => (
                  <TajweedCenteredLineRow
                    key={`peek_${nextPeekPage}_${ln.lineIndex}`}
                    line={ln}
                    widthPx={peekLineWidthPx}
                    fontSizePx={peekFontSizePx}
                    selectedVerseKey={null}
                    bookmarkedVerseNums={EMPTY_BOOKMARK_SET}
                    isDarkTheme={colors.isDark}
                    themeId={colors.themeId}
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
                backgroundColor: "transparent",
                border: "none",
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
                            themeId={colors.themeId}
                            isTajweedEnabled={isTajweedEnabled}
                            fontLoaded={isNextPeekFontReady}
                            fallbackColor={colors.textPrimary}
                          />
                        ))}
                        <QuranAyahEndGlyph
                          page={pv.page}
                          endGlyph={pv.endGlyph}
                          verseNumber={pv.verseNumber}
                          fontSizePx={23}
                          isDarkTheme={colors.isDark}
                          themeId={colors.themeId}
                          isTajweedEnabled={isTajweedEnabled}
                          fontLoaded={isNextPeekFontReady}
                          fallbackColor={colors.textPrimary}
                        />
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
              background: `linear-gradient(180deg, ${colors.cardSurface}00 0%, ${colors.cardSurface}94 46%, ${colors.cardSurface}ee 78%, ${colors.cardSurface} 100%)`,
            }}
          />
        </div>

        {/* Action Overlay at Bottom of Faded Peek: 1-Tap Unlock Extra Page Button + Two-Stage Pull Indicator */}
        <div
          style={{
            position: "relative",
            zIndex: 2,
            marginTop: 0,
            paddingTop: 8,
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
            <div
              aria-hidden="true"
              style={{
                width: 42,
                height: 42,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                transform: isReadyToRelease ? "scale(1.12)" : "scale(1)",
                transition: "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <svg width="42" height="42" viewBox="0 0 42 42">
                <circle
                  cx="21"
                  cy="21"
                  r={17}
                  fill="none"
                  stroke={colors.cardBorder}
                  strokeWidth="2.4"
                />
                <circle
                  ref={gaugeRingRef}
                  cx="21"
                  cy="21"
                  r={17}
                  fill="none"
                  stroke={gaugeAccent}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCirc}
                  strokeDashoffset={gaugeCirc}
                  transform="rotate(-90 21 21)"
                  style={{
                    filter: isPulling
                      ? `drop-shadow(0 0 5px ${gaugeAccent}88)`
                      : "none",
                  }}
                />
                <g ref={gaugeSealRef} transform="translate(21,21) rotate(0)">
                  <rect
                    x="-7"
                    y="-7"
                    width="14"
                    height="14"
                    rx="1.5"
                    fill={isReadyToRelease ? `${colors.accentEmerald}30` : "none"}
                    stroke={gaugeAccent}
                    strokeWidth="1.3"
                  />
                  <rect
                    x="-7"
                    y="-7"
                    width="14"
                    height="14"
                    rx="1.5"
                    transform="rotate(45)"
                    fill={isReadyToRelease ? `${colors.accentEmerald}30` : "none"}
                    stroke={gaugeAccent}
                    strokeWidth="1.3"
                  />
                </g>
              </svg>
            </div>

            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              <div
                ref={progressBarWrapRef}
                style={{
                  width: "100%",
                  height: isPulling ? 6 : 0,
                  opacity: isPulling ? 1 : 0,
                  borderRadius: 999,
                  backgroundColor: colors.pillBackground,
                  border: isPulling ? `1px solid ${colors.pillBorder}` : "none",
                  overflow: "hidden",
                  transition: "height 0.14s ease, opacity 0.14s ease",
                }}
              >
                <div
                  ref={progressBarFillRef}
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: 999,
                    transform: "scaleX(0)",
                    transformOrigin: isAr ? "right center" : "left center",
                    willChange: "transform",
                    backgroundColor: isReadyToRelease
                      ? colors.accentEmerald
                      : colors.accentGold,
                  }}
                />
              </div>

              <span
                style={{
                  fontSize: 11.4,
                  fontWeight: isPulling ? 800 : 650,
                  color: isReadyToRelease
                    ? colors.accentEmerald
                    : isPulling || stoppedAtBottomOnce
                      ? colors.accentGold
                      : colors.textSubtle,
                  lineHeight: 1.4,
                }}
              >
                {isReadyToRelease
                  ? isAr
                    ? `أفلت لفتح صفحة ${strings.formatNumber(nextPeekPage)}`
                    : `Release to open page ${nextPeekPage}`
                  : isPulling
                    ? isAr
                      ? (
                          <>
                            {`↑ اسحب للأعلى أكثر لفتح صفحة ${strings.formatNumber(nextPeekPage)} (`}
                            <span ref={pctSpanRef}>0</span>
                            {"%)..."}
                          </>
                        )
                      : (
                          <>
                            {`↑ Keep pulling up to unlock Page ${nextPeekPage} (`}
                            <span ref={pctSpanRef}>0</span>
                            {"%)..."}
                          </>
                        )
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
});
