import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { AppStrings } from "../data/strings";
import { studyRepo, type TafsirEditionMeta } from "../data/studyRepository";

export interface SwipeableTafsirCarouselProps {
  surahId: number;
  verseNumber: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  activeEditionId: string;
  onSelectEdition: (editionId: string) => void;
  langFilter: "ar" | "en" | "all";
  onChangeLangFilter: (filter: "ar" | "en" | "all") => void;
  strings: AppStrings;
  colors: ThemeColors;
  hideCollapsedHeader?: boolean;
}

function normalizeTafsirText(raw: string): string[] {
  if (!raw) return [];
  const withBreaks = raw
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");

  return withBreaks
    .split(/\n{2,}|\r\n\r\n/)
    .map((paragraph) => paragraph.replace(/[ \t]+/g, " ").trim())
    .filter((paragraph) => paragraph.length > 0);
}

export const SwipeableTafsirCarousel: React.FC<SwipeableTafsirCarouselProps> = ({
  surahId,
  verseNumber,
  isExpanded,
  onToggleExpand,
  activeEditionId,
  onSelectEdition,
  langFilter,
  onChangeLangFilter,
  strings,
  colors,
  hideCollapsedHeader = false,
}) => {
  const editions: TafsirEditionMeta[] = useMemo(() => {
    const filtered = studyRepo.getEditionsForFilter(langFilter, strings.isArabic);
    if (filtered.length > 0) return filtered;
    return studyRepo.getEditionsForFilter("all", strings.isArabic);
  }, [langFilter, strings.isArabic]);

  const activeIndex = useMemo(() => {
    const foundIdx = editions.findIndex((ed) => ed.id === activeEditionId);
    return foundIdx >= 0 ? foundIdx : 0;
  }, [editions, activeEditionId]);

  const activeMeta: TafsirEditionMeta | undefined = editions[activeIndex];

  useEffect(() => {
    if (activeMeta && activeMeta.id !== activeEditionId) {
      onSelectEdition(activeMeta.id);
    }
  }, [activeMeta, activeEditionId, onSelectEdition]);

  const [ayahsMap, setAyahsMap] = useState<Record<string, string> | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [retryTick, setRetryTick] = useState<number>(0);

  useEffect(() => {
    if (!isExpanded || !activeMeta) return;

    let cancelled = false;
    setIsLoading(true);
    setLoadError(false);

    studyRepo
      .loadSurahTafsir(surahId, activeMeta.id)
      .then((data) => {
        if (cancelled) return;
        setAyahsMap(data);
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isExpanded, surahId, activeMeta, retryTick]);

  const stepEdition = useCallback(
    (delta: -1 | 1) => {
      if (editions.length <= 1) return;
      const nextIdx = (activeIndex + delta + editions.length) % editions.length;
      const nextEdition = editions[nextIdx];
      if (nextEdition) {
        onSelectEdition(nextEdition.id);
      }
    },
    [editions, activeIndex, onSelectEdition]
  );

  // Horizontal touch-swipe & mouse-drag state
  const gestureRef = useRef<{
    pointerActive: boolean;
    startX: number;
    startY: number;
    lockedHorizontal: boolean;
    rejectedVertical: boolean;
  }>({
    pointerActive: false,
    startX: 0,
    startY: 0,
    lockedHorizontal: false,
    rejectedVertical: false,
  });

  const [dragDeltaX, setDragDeltaX] = useState<number>(0);
  const [isDraggingHorizontal, setIsDraggingHorizontal] = useState<boolean>(false);

  const beginGesture = (clientX: number, clientY: number) => {
    gestureRef.current = {
      pointerActive: true,
      startX: clientX,
      startY: clientY,
      lockedHorizontal: false,
      rejectedVertical: false,
    };
    setDragDeltaX(0);
    setIsDraggingHorizontal(false);
  };

  const updateGesture = (clientX: number, clientY: number) => {
    const g = gestureRef.current;
    if (!g.pointerActive || g.rejectedVertical) return;

    const dx = clientX - g.startX;
    const dy = clientY - g.startY;

    if (!g.lockedHorizontal) {
      if (Math.abs(dy) > 14 && Math.abs(dy) >= Math.abs(dx)) {
        g.rejectedVertical = true;
        return;
      }
      if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 14) {
        g.lockedHorizontal = true;
        setIsDraggingHorizontal(true);
      } else {
        return;
      }
    }

    const damped = Math.max(-110, Math.min(110, dx * 0.72));
    setDragDeltaX(damped);
  };

  const finishGesture = (finalClientX?: number) => {
    const g = gestureRef.current;
    if (!g.pointerActive) return;

    const rawDx =
      typeof finalClientX === "number" ? finalClientX - g.startX : dragDeltaX / 0.72;

    if (g.lockedHorizontal && Math.abs(rawDx) >= 46 && editions.length > 1) {
      if (strings.isArabic) {
        stepEdition(rawDx > 0 ? 1 : -1);
      } else {
        stepEdition(rawDx < 0 ? 1 : -1);
      }
    }

    gestureRef.current.pointerActive = false;
    gestureRef.current.lockedHorizontal = false;
    gestureRef.current.rejectedVertical = false;
    setDragDeltaX(0);
    setIsDraggingHorizontal(false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    beginGesture(touch.clientX, touch.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    updateGesture(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.changedTouches[0];
    finishGesture(touch ? touch.clientX : undefined);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    beginGesture(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!gestureRef.current.pointerActive) return;
    updateGesture(e.clientX, e.clientY);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    finishGesture(e.clientX);
  };

  const handleMouseLeave = () => {
    if (gestureRef.current.pointerActive) {
      finishGesture();
    }
  };

  const rawCommentary = ayahsMap ? ayahsMap[String(verseNumber)] ?? "" : "";
  const paragraphs = useMemo(() => normalizeTafsirText(rawCommentary), [rawCommentary]);

  const positionBadge =
    editions.length > 0
      ? `${strings.formatNumber(activeIndex + 1)}/${strings.formatNumber(editions.length)}`
      : "0/0";

  const activeShortName = activeMeta
    ? strings.isArabic
      ? activeMeta.shortAr
      : activeMeta.shortEn
    : "";

  const isCommentaryArabic = activeMeta ? activeMeta.lang === "ar" : strings.isArabic;

  const filterOptions: Array<{ value: "ar" | "en" | "all"; label: string }> = [
    { value: "ar", label: strings.isArabic ? "عربي" : "AR" },
    { value: "en", label: "EN" },
    { value: "all", label: strings.isArabic ? "الكل" : "All" },
  ];

  if (hideCollapsedHeader && !isExpanded) {
    return null;
  }

  return (
    <div
      dir={strings.isArabic ? "rtl" : "ltr"}
      className="qt-section-enter"
      style={{
        marginTop: 10,
        borderRadius: 13,
        border: `1px solid ${colors.cardBorder}`,
        background: colors.isDark
          ? "rgba(255, 255, 255, 0.025)"
          : "rgba(0, 0, 0, 0.018)",
        overflow: "hidden",
      }}
    >
      {/* Single-Press Expand / Contract Header */}
      {!hideCollapsedHeader && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleExpand();
        }}
        aria-expanded={isExpanded}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "9px 12px",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          color: colors.textPrimary,
          textAlign: strings.isArabic ? "right" : "left",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            minWidth: 0,
          }}
        >
          <span aria-hidden="true" style={{ fontSize: 15 }}>
            📖
          </span>
          <span
            style={{
              fontWeight: 700,
              fontSize: 13.5,
              color: colors.textPrimary,
            }}
          >
            {strings.isArabic ? "التفسير" : "Tafsir"}
          </span>

          {activeShortName && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "2px 9px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                background: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.accentEmerald,
              }}
            >
              <span>{activeShortName}</span>
              <span
                style={{
                  fontSize: 11,
                  opacity: 0.8,
                  color: colors.textSubtle,
                }}
              >
                ({positionBadge})
              </span>
            </span>
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginInlineStart: "auto",
          }}
        >
          {isExpanded && (
            <span
              style={{
                fontSize: 11.2,
                color: colors.textSubtle,
                whiteSpace: "nowrap",
              }}
            >
              {strings.isArabic
                ? "اسحب يمينًا ويسارًا لتبديل التفسير"
                : "Swipe ◀ ▶ to switch"}
            </span>
          )}
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              fontSize: 12,
              color: colors.textSubtle,
              transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 160ms ease",
            }}
          >
            ▾
          </span>
        </div>
      </button>
      )}

      {/* Expanded Swipeable Body */}
      {isExpanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            borderTop: hideCollapsedHeader
              ? "none"
              : `1px solid ${colors.cardBorder}`,
            padding: "10px 12px 12px",
          }}
        >
          {/* Top Row: Scrollable Edition Pills + Language Filter Chip */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 10,
              flexWrap: "wrap",
            }}
          >
            <div
              role="tablist"
              aria-label={strings.isArabic ? "طبعات التفسير" : "Tafsir editions"}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                overflowX: "auto",
                paddingBottom: 2,
                flex: "1 1 220px",
                scrollbarWidth: "thin",
              }}
            >
              {editions.map((ed) => {
                const isSelected = activeMeta?.id === ed.id;
                const label = strings.isArabic ? ed.shortAr : ed.shortEn;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => onSelectEdition(ed.id)}
                    style={{
                      flex: "0 0 auto",
                      padding: "4px 10px",
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: isSelected ? 700 : 500,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      border: `1px solid ${
                        isSelected ? colors.accentEmerald : colors.pillBorder
                      }`,
                      background: isSelected
                        ? colors.accentEmerald
                        : colors.pillBackground,
                      color: isSelected ? "#FFFFFF" : colors.textPrimary,
                      transition: "all 140ms ease",
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Compact Segmented Language Filter */}
            <div
              role="group"
              aria-label={strings.isArabic ? "تصفية لغة التفسير" : "Filter Tafsir language"}
              style={{
                display: "inline-flex",
                alignItems: "center",
                borderRadius: 999,
                padding: 2,
                background: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                flexShrink: 0,
              }}
            >
              {filterOptions.map((opt) => {
                const active = langFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeLangFilter(opt.value)}
                    style={{
                      padding: "3px 8px",
                      borderRadius: 999,
                      border: "none",
                      fontSize: 11,
                      fontWeight: active ? 700 : 500,
                      cursor: "pointer",
                      background: active ? colors.accentGold : "transparent",
                      color: active ? "#1A1A1A" : colors.textSubtle,
                      transition: "background 130ms ease",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Swipeable Commentary Stage */}
          <div
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => finishGesture()}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            style={{
              position: "relative",
              borderRadius: 10,
              padding: "12px 14px",
              background: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              userSelect: isDraggingHorizontal ? "none" : "text",
              touchAction: "pan-y",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                transform: `translateX(${dragDeltaX}px)`,
                opacity: isDraggingHorizontal
                  ? Math.max(0.58, 1 - Math.abs(dragDeltaX) / 190)
                  : 1,
                transition: isDraggingHorizontal
                  ? "none"
                  : "transform 190ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
              }}
            >
              {isLoading ? (
                <div
                  style={{
                    padding: "14px 4px",
                    fontSize: 13,
                    color: colors.textSubtle,
                    textAlign: "center",
                  }}
                >
                  {strings.isArabic
                    ? "جارٍ تحميل التفسير المعتمد..."
                    : "Loading authenticated Tafsir..."}
                </div>
              ) : loadError ? (
                <div
                  style={{
                    padding: "12px 4px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 8,
                    textAlign: "center",
                  }}
                >
                  <span style={{ fontSize: 13, color: colors.textSubtle }}>
                    {strings.isArabic
                      ? "تعذّر تحميل هذا التفسير حاليًا."
                      : "Unable to load this Tafsir edition right now."}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRetryTick((n) => n + 1)}
                    style={{
                      padding: "4px 12px",
                      borderRadius: 999,
                      border: `1px solid ${colors.accentEmerald}`,
                      background: "transparent",
                      color: colors.accentEmerald,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {strings.isArabic ? "إعادة المحاولة" : "Retry"}
                  </button>
                </div>
              ) : paragraphs.length === 0 ? (
                <div
                  dir={isCommentaryArabic ? "rtl" : "ltr"}
                  style={{
                    padding: "8px 2px",
                    fontSize: 13.5,
                    color: colors.textSubtle,
                  }}
                >
                  {strings.isArabic
                    ? "التفسير لهذه الآية متصل بما قبلها في هذا المصنف."
                    : "Commentary for this verse is grouped with the adjacent passage in this edition."}
                </div>
              ) : (
                <div
                  dir={isCommentaryArabic ? "rtl" : "ltr"}
                  style={{
                    textAlign: isCommentaryArabic ? "right" : "left",
                    lineHeight: isCommentaryArabic ? 1.9 : 1.72,
                    fontSize: isCommentaryArabic ? 15.5 : 14.25,
                    color: colors.textPrimary,
                    fontFamily: isCommentaryArabic
                      ? '"Amiri", "Traditional Arabic", "Geeza Pro", serif'
                      : "inherit",
                  }}
                >
                  {paragraphs.map((para, pIdx) => (
                    <p
                      key={pIdx}
                      style={{
                        margin: pIdx === 0 ? 0 : "10px 0 0 0",
                      }}
                    >
                      {para}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Source Attribution & Prev/Next Controls Footer */}
            {activeMeta && (
              <div
                style={{
                  marginTop: 12,
                  paddingTop: 9,
                  borderTop: `1px dashed ${colors.cardBorder}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div
                  dir={isCommentaryArabic ? "rtl" : "ltr"}
                  style={{
                    fontSize: 11.5,
                    color: colors.textSubtle,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontWeight: 700, color: colors.accentEmerald }}>
                    {isCommentaryArabic ? activeMeta.titleAr : activeMeta.titleEn}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>
                    {isCommentaryArabic ? activeMeta.authorAr : activeMeta.authorEn}
                  </span>
                </div>

                {editions.length > 1 && (
                  <div
                    dir="ltr"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      marginInlineStart: "auto",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => stepEdition(strings.isArabic ? 1 : -1)}
                      aria-label={
                        strings.isArabic ? "التفسير السابق" : "Previous Tafsir"
                      }
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 999,
                        border: `1px solid ${colors.pillBorder}`,
                        background: colors.pillBackground,
                        color: colors.textPrimary,
                        fontSize: 11,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      ◀
                    </button>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: colors.textSubtle,
                        minWidth: 30,
                        textAlign: "center",
                      }}
                    >
                      {positionBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepEdition(strings.isArabic ? -1 : 1)}
                      aria-label={
                        strings.isArabic ? "التفسير التالي" : "Next Tafsir"
                      }
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 999,
                        border: `1px solid ${colors.pillBorder}`,
                        background: colors.pillBackground,
                        color: colors.textPrimary,
                        fontSize: 11,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      ▶
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
