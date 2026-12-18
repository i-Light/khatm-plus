import React, { useEffect, useRef, useState } from "react";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";

export interface MorphingWirdProgressBarProps {
  /** Continuous reading progress within the base Wird (or Surah in free mode), clamped 0..1 */
  progress?: number;
  /** Optional scroll container ref to track scroll progress directly on the DOM without parent re-renders */
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  /** Changes whenever the scroll container's content/mode changes so initial ratio re-syncs */
  scrollTrackKey?: string;
  /** Current active Mushaf page (1..604) */
  currentPage: number;
  /** Ordered list of pages in the active Wird (base + any unlocked extra pages), or single/session pages in free mode */
  pages: number[];
  /** Count of base Wird pages before extra pages were unlocked */
  basePageCount: number;
  /** Count of unlocked extra bonus pages beyond the base Wird */
  extraCount: number;
  /** Whether the Wird has been marked done */
  isDone?: boolean;
  strings: AppStrings;
  colors: ThemeColors;
  onJumpToPage?: (page: number) => void;
}

/**
 * Living Single-Fill Progress Bar with:
 * 1. Dim/gray track background + single solid fill color by default.
 * 2. Continuous GPU-clipped sweeping shine across the filled portion.
 * 3. Non-clipping percentage-locked animated progress head beacon that never breaks across
 *    continuous scrolling, viewport resizing, or RTL/LTR switching—and NEVER stops animating at 100%.
 * 4. End-part bonus gradient growth: whenever extra pages are unlocked beyond the base Wird,
 *    the fill stays at max (100%) with the animated head pulsing at the max end while each added
 *    extra page expands a golden-amber gradient zone at the end part of the bar.
 * 5. Creative Dynamic Morph: briefly morphs from the sleek 7px continuous bar into segmented
 *    page-number pills when crossing into a new Mushaf page (or when tapped), then fuses back.
 */
export const MorphingWirdProgressBar: React.FC<MorphingWirdProgressBarProps> = React.memo(({
  progress = 0.02,
  scrollContainerRef,
  scrollTrackKey,
  currentPage,
  pages,
  basePageCount,
  extraCount,
  isDone = false,
  strings,
  colors,
  onJumpToPage,
}) => {
  const isAr = strings.isArabic;
  const [isMorphedToPills, setIsMorphedToPills] = useState(false);
  const lastPageRef = useRef<number>(currentPage);
  const morphTimerRef = useRef<number | null>(null);
  const fillElRef = useRef<HTMLDivElement | null>(null);
  const headElRef = useRef<HTMLDivElement | null>(null);
  const latestRatioRef = useRef<number>(
    Math.max(0.02, Math.min(1, Number.isFinite(progress) ? progress : 0.02))
  );

  const triggerTemporaryMorph = (durationMs = 1350) => {
    if (pages.length <= 1) return;
    setIsMorphedToPills(true);
    if (morphTimerRef.current !== null) {
      window.clearTimeout(morphTimerRef.current);
    }
    morphTimerRef.current = window.setTimeout(() => {
      setIsMorphedToPills(false);
      morphTimerRef.current = null;
    }, durationMs);
  };

  // Trigger the pills <-> progress-bar morph whenever the user moves into a new Mushaf page
  useEffect(() => {
    if (lastPageRef.current !== currentPage) {
      lastPageRef.current = currentPage;
      triggerTemporaryMorph(1350);
    }
  }, [currentPage, pages.length]);

  useEffect(() => {
    return () => {
      if (morphTimerRef.current !== null) {
        window.clearTimeout(morphTimerRef.current);
      }
    };
  }, []);

  // Once extra pages are added (or Wird is marked done), fill stays at max (1.0) and head stays pulsing at max!
  const hasExtraPages = extraCount > 0;
  const forceFull = isDone || hasExtraPages;

  useEffect(() => {
    const applyDomRatio = (ratio: number) => {
      const effective = forceFull
        ? 1
        : Math.max(0.02, Math.min(1, Number.isFinite(ratio) ? ratio : 0.02));
      const pct = `${(effective * 100).toFixed(3)}%`;
      if (fillElRef.current) fillElRef.current.style.width = pct;
      if (headElRef.current) headElRef.current.style.insetInlineStart = pct;
    };

    const el = scrollContainerRef?.current;
    if (!el) {
      latestRatioRef.current = Math.max(
        0.02,
        Math.min(1, Number.isFinite(progress) ? progress : 0.02)
      );
      applyDomRatio(latestRatioRef.current);
      return;
    }

    let rafId: number | null = null;
    const computeRatio = () => {
      rafId = null;
      const maxRaw = Math.max(1, el.scrollHeight - el.clientHeight);
      const footerEl = el.querySelector<HTMLElement>(
        '[data-testid="wird-end-unlock-footer"]'
      );
      let denom = maxRaw;
      if (footerEl) {
        denom = Math.max(
          1,
          Math.min(maxRaw, footerEl.offsetTop - el.clientHeight * 0.62)
        );
      }
      const raw = el.scrollTop / denom;
      const clamped = Math.max(
        0.02,
        Math.min(1, Number.isFinite(raw) ? raw : 0.02)
      );
      latestRatioRef.current = clamped;
      applyDomRatio(clamped);
    };

    const scheduleCompute = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(computeRatio);
      }
    };

    computeRatio();
    el.addEventListener("scroll", scheduleCompute, { passive: true });
    window.addEventListener("resize", scheduleCompute);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(scheduleCompute);
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      el.removeEventListener("scroll", scheduleCompute);
      window.removeEventListener("resize", scheduleCompute);
      ro?.disconnect();
    };
  }, [scrollContainerRef, scrollTrackKey, forceFull, progress]);

  const effectiveRatio = forceFull
    ? 1
    : scrollContainerRef
      ? latestRatioRef.current
      : Math.max(0.02, Math.min(1, Number.isFinite(progress) ? progress : 0.02));

  const pctNum = effectiveRatio * 100;
  const pctStr = `${pctNum.toFixed(3)}%`;

  // Compute solid base zone vs end-part bonus gradient zone when extra pages are added
  const safeBase = Math.max(1, basePageCount);
  const totalWithExtra = safeBase + Math.max(0, extraCount);
  const baseSharePct = hasExtraPages
    ? Math.max(22, Math.min(88, (safeBase / totalWithExtra) * 100))
    : 100;

  const dimTrackBg = colors.isDark
    ? "rgba(148, 163, 184, 0.22)"
    : "rgba(100, 116, 139, 0.22)";

  const solidFillColor = colors.accentEmerald;
  const gradDir = isAr ? "to left" : "to right";

  // Single solid fill color by default; when extra pages are added, only the end part transitions into a rich golden gradient!
  const barFillBackground = hasExtraPages
    ? `linear-gradient(${gradDir}, ${solidFillColor} 0%, ${solidFillColor} ${baseSharePct.toFixed(
        1
      )}%, ${colors.accentGold} ${Math.min(
        96,
        baseSharePct + (100 - baseSharePct) * 0.48
      ).toFixed(1)}%, #F59E0B 100%)`
    : solidFillColor;

  const headColor = hasExtraPages ? colors.accentGold : solidFillColor;
  const currIdx = Math.max(0, pages.indexOf(currentPage));

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      data-testid="morphing-wird-progress"
      data-morphed={isMorphedToPills ? "pills" : "bar"}
      onClick={() => {
        if (!isMorphedToPills && pages.length > 1) {
          triggerTemporaryMorph(1900);
        }
      }}
      title={
        isAr
          ? `صفحة ${strings.formatNumber(currentPage)}`
          : `Page ${currentPage}`
      }
      style={{
        position: "relative",
        width: "100%",
        height: 28,
        display: "flex",
        alignItems: "center",
        cursor: pages.length > 1 ? "pointer" : "default",
        userSelect: "none",
      }}
    >
      {/* LAYER 1: MORPHING SEGMENTED PAGE PILLS (Blooms open when crossing into a new page, fuses back into bar!) */}
      {pages.length > 1 && (
        <div
          aria-hidden={!isMorphedToPills}
          className="qt-no-scrollbar"
          style={{
            position: "absolute",
            inset: isMorphedToPills ? "0px 4px" : "4.5px 12px",
            display: "flex",
            alignItems: "center",
            overflowX: "auto",
            gap: isMorphedToPills ? 5 : 0,
            opacity: isMorphedToPills ? 1 : 0,
            pointerEvents: isMorphedToPills ? "auto" : "none",
            transform: isMorphedToPills ? "scaleY(1)" : "scaleY(0.32)",
            transition:
              "opacity 210ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1), gap 260ms cubic-bezier(0.22, 1, 0.36, 1), inset 260ms cubic-bezier(0.22, 1, 0.36, 1)",
            zIndex: 4,
          }}
        >
          {pages.map((pg, idx) => {
            const isCurr = pg === currentPage;
            const isPassed = idx < currIdx || isDone;
            const isExtraPill = idx >= safeBase;

            return (
              <button
                key={`${pg}_${idx}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToPage?.(pg);
                  triggerTemporaryMorph(950);
                }}
                className="tnum"
                style={{
                  flex: isCurr ? "1.35 0 42px" : "1 0 36px",
                  minWidth: 36,
                  height: "100%",
                  borderRadius: 999,
                  background: isCurr
                    ? isExtraPill
                      ? `linear-gradient(135deg, ${colors.accentGold}, #F59E0B)`
                      : solidFillColor
                    : isExtraPill
                      ? `linear-gradient(135deg, ${colors.accentGold}38, #F59E0B38)`
                      : isPassed
                        ? `${solidFillColor}48`
                        : dimTrackBg,
                  border: `1px solid ${
                    isCurr
                      ? isExtraPill
                        ? colors.accentGold
                        : solidFillColor
                      : isExtraPill
                        ? `${colors.accentGold}88`
                        : isPassed
                          ? `${solidFillColor}77`
                          : "transparent"
                  }`,
                  color: isCurr
                    ? isExtraPill
                      ? "#111827"
                      : "#FFFFFF"
                    : isExtraPill
                      ? colors.accentGold
                      : colors.textPrimary,
                  fontSize: 10.8,
                  fontWeight: isCurr ? 900 : 750,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  boxShadow: isCurr
                    ? `0 0 12px ${
                        isExtraPill ? colors.accentGold : solidFillColor
                      }66`
                    : "none",
                  transition:
                    "flex 240ms cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease",
                }}
              >
                {isCurr && (
                  <span
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: "50%",
                      backgroundColor: isExtraPill ? "#111827" : "#FFFFFF",
                      flexShrink: 0,
                    }}
                  />
                )}
                <span>
                  {isExtraPill ? "+" : ""}
                  {strings.formatNumber(pg)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* LAYER 2: CONTINUOUS SINGLE-FILL PROGRESS BAR + SWEEPING SHINE + NON-STOPPING HEAD BEACON */}
      <div
        style={{
          position: "relative",
          width: "100%",
          paddingInline: 14,
          opacity: isMorphedToPills ? 0 : 1,
          transform: isMorphedToPills ? "scaleY(1.8)" : "scaleY(1)",
          transition:
            "opacity 200ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
          pointerEvents: "none",
        }}
      >
        {/* Shared Inner Coordinate Rail (Track + Unclipped Head Beacon share exact 0%..100% bounds!) */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 7,
          }}
        >
          {/* Clipped Dim/Gray Track + Filled Region + Animated Shine */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 999,
              backgroundColor: dimTrackBg,
              overflow: "hidden",
            }}
          >
            {/* Filled Progress Region */}
            <div
              ref={fillElRef}
              data-testid="wird-progress-fill"
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                insetInlineStart: 0,
                width: pctStr,
                borderRadius: 999,
                background: barFillBackground,
                overflow: "hidden",
                transition: "width 85ms linear",
              }}
            >
              {/* Subtle Extra-Page Segment Dividers inside the End-Part Gradient Zone */}
              {hasExtraPages &&
                Array.from({ length: extraCount }, (_, idx) => {
                  const splitPct = ((safeBase + idx) / totalWithExtra) * 100;
                  return (
                    <span
                      key={idx}
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        insetInlineStart: `${splitPct.toFixed(2)}%`,
                        width: 1.5,
                        backgroundColor: "rgba(255, 255, 255, 0.52)",
                      }}
                    />
                  );
                })}

              {/* Animated Simple Specular Shine Sweeping Across the Filled Bar */}
              <div
                aria-hidden="true"
                className={
                  isAr ? "qt-progress-shine-rtl" : "qt-progress-shine-ltr"
                }
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  insetInlineStart: 0,
                  width: "55%",
                  minWidth: 48,
                  background:
                    "linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.48) 50%, rgba(255,255,255,0) 100%)",
                  pointerEvents: "none",
                }}
              />
            </div>
          </div>

          {/* Unclipped Animated Progress Head Point (Locked to exact pctStr in RTL & LTR, never stops animating at max!) */}
          <div
            ref={headElRef}
            data-testid="wird-progress-head"
            aria-hidden="true"
            style={{
              position: "absolute",
              top: "50%",
              insetInlineStart: pctStr,
              width: 0,
              height: 0,
              transition: "inset-inline-start 85ms linear",
              zIndex: 3,
            }}
          >
            {/* Outer Breathing Halo Ring */}
            <span
              className="qt-progress-head-halo"
              style={{
                position: "absolute",
                top: -9,
                left: -9,
                width: 18,
                height: 18,
                borderRadius: "50%",
                backgroundColor: `${headColor}55`,
                border: `1.5px solid ${headColor}`,
              }}
            />
            {/* Luminous Solid Core Point */}
            <span
              className="qt-progress-head-core"
              style={{
                position: "absolute",
                top: -5.5,
                left: -5.5,
                width: 11,
                height: 11,
                borderRadius: "50%",
                backgroundColor: "#FFFFFF",
                border: `2.4px solid ${headColor}`,
                boxShadow: `0 0 10px ${headColor}, 0 0 4px rgba(255,255,255,0.9)`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
});
