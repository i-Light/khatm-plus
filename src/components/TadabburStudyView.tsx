import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { AppStrings } from "../data/strings";
import { quranRepo, type VerseData } from "../data/quranRepository";
import {
  studyRepo,
  type SurahInsightsData,
  type WbwSurahData,
} from "../data/studyRepository";
import { SwipeableTafsirCarousel } from "./SwipeableTafsirCarousel";
import { AyahThreeLensPanel } from "./AyahThreeLensPanel";

export interface TadabburWordTapPayload {
  surahId: number;
  verseNumber: number;
  wordIndex: number;
  uthmaniText: string;
}

export interface TadabburStudyViewProps {
  surahId: number;
  verses: VerseData[];
  initialVerse: number;
  fontSizeSp: number;
  isTajweedEnabled: boolean;
  bookmarkedSet: Set<number>;
  activeVoiceWordKey: string | null;
  activeVoiceAyah: number | null;
  playingWbwWordKey?: string | null;
  strings: AppStrings;
  colors: ThemeColors;
  activeWirdSlot?: {
    label: string;
    pages: number[];
    done: boolean;
    onToggleDone: () => void;
  } | null;
  pagesReadToday: number;
  dailyPagesGoal: number;
  onLogFreeWirdPages: () => void;
  onOpenPage: (page: number) => void;
  onToggleBookmark: (surahId: number, verseNumber: number) => void;
  onWordTap: (payload: TadabburWordTapPayload) => void;
  onJumpToConnectedVerse: (
    targetSurahId: number,
    targetAyah: number,
    fromSurahId: number,
    fromAyah: number
  ) => void;
  onCurrentVerseChange?: (verseNumber: number) => void;
  onBackgroundTap?: () => void;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
}

const PREF_INLINE_WBW = "quran_study_inline_wbw_glosses";
const PREF_INLINE_EN = "quran_study_inline_en_meaning";

export const TadabburStudyView: React.FC<TadabburStudyViewProps> = ({
  surahId,
  verses,
  initialVerse,
  fontSizeSp,
  bookmarkedSet,
  activeVoiceWordKey,
  activeVoiceAyah,
  playingWbwWordKey = null,
  strings,
  colors,
  activeWirdSlot,
  pagesReadToday,
  dailyPagesGoal,
  onLogFreeWirdPages,
  onOpenPage,
  onToggleBookmark,
  onWordTap,
  onJumpToConnectedVerse,
  onCurrentVerseChange,
  headerSlot,
  footerSlot,
}) => {
  const isAr = strings.isArabic;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [wbwSurah, setWbwSurah] = useState<WbwSurahData | null>(null);
  const [insightsSurah, setInsightsSurah] =
    useState<SurahInsightsData | null>(null);

  const [activeEditionId, setActiveEditionId] = useState<string>(() =>
    studyRepo.getPreferredTafsirEdition(strings.isArabic)
  );
  const [langFilter, setLangFilter] = useState<"ar" | "en" | "all">(() =>
    studyRepo.getTafsirLangFilter(strings.isArabic)
  );

  const [showInlineGlosses, setShowInlineGlosses] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PREF_INLINE_WBW) === "true";
    } catch {
      return false;
    }
  });
  const [showEnglishLine, setShowEnglishLine] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(PREF_INLINE_EN);
      return raw !== null ? raw === "true" : !strings.isArabic;
    } catch {
      return !strings.isArabic;
    }
  });

  const [expandedTafsirMap, setExpandedTafsirMap] = useState<
    Record<number, boolean>
  >(() => ({ [initialVerse]: true }));
  const [expandedLensMap, setExpandedLensMap] = useState<
    Record<number, boolean>
  >({});

  const [visibleLimit, setVisibleLimit] = useState<number>(() =>
    Math.min(verses.length, Math.max(24, initialVerse + 16))
  );

  useEffect(() => {
    setVisibleLimit(Math.min(verses.length, Math.max(24, initialVerse + 16)));
    setExpandedTafsirMap((prev) => ({ ...prev, [initialVerse]: true }));
  }, [surahId, initialVerse, verses.length]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      studyRepo.loadSurahWbw(surahId),
      studyRepo.loadSurahInsights(surahId),
    ]).then(([wbw, ins]) => {
      if (cancelled) return;
      setWbwSurah(wbw);
      setInsightsSurah(ins);
    });
    return () => {
      cancelled = true;
    };
  }, [surahId]);

  // Smooth scroll to initialVerse whenever surahId or initialVerse changes
  const lastScrolledTargetRef = useRef<string>("");
  useEffect(() => {
    const targetKey = `${surahId}:${initialVerse}`;
    if (lastScrolledTargetRef.current === targetKey) return;
    lastScrolledTargetRef.current = targetKey;

    if (initialVerse <= 1) {
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
      }
      return;
    }

    const timer = window.setTimeout(() => {
      const root = containerRef.current;
      if (!root) return;
      const card = root.querySelector<HTMLElement>(
        `[data-ayah="${initialVerse}"]`
      );
      if (card) {
        card.scrollIntoView({
          behavior: initialVerse > 18 ? "auto" : "smooth",
          block: "start",
        });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [surahId, initialVerse]);

  const handleSelectEdition = useCallback(
    (editionId: string) => {
      setActiveEditionId(editionId);
      studyRepo.savePreferredTafsirEdition(editionId, strings.isArabic);
    },
    [strings.isArabic]
  );

  const handleChangeLangFilter = useCallback(
    (filter: "ar" | "en" | "all") => {
      setLangFilter(filter);
      studyRepo.saveTafsirLangFilter(filter);
    },
    []
  );

  const toggleInlineGlosses = () => {
    setShowInlineGlosses((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PREF_INLINE_WBW, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleEnglishLine = () => {
    setShowEnglishLine((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PREF_INLINE_EN, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const initialAnchorPage = useMemo(() => {
    const found =
      verses.find((v) => v.verseNumber === initialVerse) ?? verses[0];
    return found?.page ?? 1;
  }, [verses, initialVerse]);

  const renderedVerses = useMemo(
    () => verses.slice(0, visibleLimit),
    [verses, visibleLimit]
  );

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (
        visibleLimit < verses.length &&
        el.scrollTop + el.clientHeight >= el.scrollHeight - 750
      ) {
        setVisibleLimit((prev) => Math.min(verses.length, prev + 24));
      }

      if (onCurrentVerseChange) {
        const cards = el.querySelectorAll<HTMLElement>("[data-ayah]");
        const probeY = el.getBoundingClientRect().top + 130;
        let currentAyah = initialVerse;
        for (let i = 0; i < cards.length; i++) {
          const rect = cards[i].getBoundingClientRect();
          const num = Number(cards[i].dataset.ayah);
          if (rect.top <= probeY && Number.isInteger(num)) {
            currentAyah = num;
          } else if (rect.top > probeY) {
            break;
          }
        }
        onCurrentVerseChange(currentAyah);
      }
    },
    [visibleLimit, verses.length, onCurrentVerseChange, initialVerse]
  );

  const activeEditionMeta = useMemo(
    () =>
      studyRepo.getEditions().find((ed) => ed.id === activeEditionId) ??
      studyRepo.getEditions()[0],
    [activeEditionId]
  );

  const arabicFontSizePx = Math.max(22, Math.min(40, Math.round(fontSizeSp * 1.05)));

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      style={{
        height: "100%",
        overflowY: "auto",
        overflowX: "hidden",
        padding: "76px 12px 120px",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <div style={{ maxWidth: 650, margin: "0 auto" }}>
        {headerSlot}

        {/* Compact Study Mode Toolbar */}
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            flexWrap: "wrap",
            padding: "9px 12px",
            marginBottom: 12,
            borderRadius: 14,
            background: colors.cardSurface,
            border: `1px solid ${colors.cardBorder}`,
          }}
        >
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
              onClick={toggleInlineGlosses}
              style={{
                padding: "5px 11px",
                borderRadius: 999,
                border: `1px solid ${
                  showInlineGlosses ? colors.accentEmerald : colors.pillBorder
                }`,
                background: showInlineGlosses
                  ? `${colors.accentEmerald}20`
                  : colors.pillBackground,
                color: showInlineGlosses
                  ? colors.accentEmerald
                  : colors.textPrimary,
                fontSize: 11.8,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {showInlineGlosses ? "✓ " : ""}
              {isAr ? "معاني الكلمات تحت الآية" : "Word-by-Word Glosses"}
            </button>

            <button
              type="button"
              onClick={toggleEnglishLine}
              style={{
                padding: "5px 11px",
                borderRadius: 999,
                border: `1px solid ${
                  showEnglishLine ? colors.accentGold : colors.pillBorder
                }`,
                background: showEnglishLine
                  ? `${colors.accentGold}22`
                  : colors.pillBackground,
                color: showEnglishLine
                  ? colors.accentGold
                  : colors.textPrimary,
                fontSize: 11.8,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {showEnglishLine ? "✓ " : ""}
              {isAr ? "ترجمة المعنى (EN)" : "English Meaning Line"}
            </button>
          </div>

          <span
            style={{
              fontSize: 11.3,
              color: colors.textSubtle,
              fontWeight: 600,
            }}
          >
            {isAr
              ? `المس أي كلمة لمعناها وصوت Quran.com • التفسير: ${activeEditionMeta.shortAr}`
              : `Tap any word for meaning & Quran.com voice • ${activeEditionMeta.shortEn}`}
          </span>
        </div>

        {/* Ayah Study Cards + Inline Mushaf Page-by-Page Dividers */}
        {renderedVerses.map((v, idx) => {
          const verseWbw = wbwSurah?.verses[String(v.verseNumber)] ?? null;
          const insight =
            insightsSurah?.verses[String(v.verseNumber)] ?? null;
          const isBookmarked = bookmarkedSet.has(v.verseNumber);
          const isVoiceActiveAyah = activeVoiceAyah === v.verseNumber;

          const uthmaniWords =
            verseWbw && verseWbw.words.length > 0
              ? verseWbw.words.map((w) => ({
                  index: w.i,
                  text: w.u,
                  arGloss: w.ar,
                  enGloss: w.en,
                }))
              : v.uthmaniText
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((w, wIdx) => ({
                    index: wIdx + 1,
                    text: w,
                    arGloss: "",
                    enGloss: "",
                  }));

          const nextVerseInFullList = verses[idx + 1];
          const isEndOfMushafPage =
            !nextVerseInFullList || nextVerseInFullList.page !== v.page;

          const wirdPages = activeWirdSlot?.pages ?? [];
          const wirdStepIdx = wirdPages.indexOf(v.page);
          const stepInWird = wirdStepIdx >= 0 ? wirdStepIdx + 1 : null;
          const totalWirdPages = wirdPages.length > 0 ? wirdPages.length : 4;
          const sessionPageCount = Math.max(1, v.page - initialAnchorPage + 1);
          const isGoalReached =
            stepInWird !== null
              ? stepInWird === totalWirdPages
              : sessionPageCount % 4 === 0;
          const nextCrossSurahPage =
            !nextVerseInFullList &&
            stepInWird !== null &&
            stepInWird < totalWirdPages
              ? wirdPages[wirdStepIdx + 1] ?? null
              : null;

          return (
            <React.Fragment key={v.verseKey}>
              <article
                data-ayah={v.verseNumber}
                style={{
                  marginBottom: 14,
                  padding: "13px 14px",
                  borderRadius: 16,
                  background: colors.cardSurface,
                  border: `1.5px solid ${
                    isVoiceActiveAyah
                      ? colors.accentEmerald
                      : colors.cardBorder
                  }`,
                  boxShadow: colors.isDark
                    ? "0 3px 14px rgba(0, 0, 0, 0.22)"
                    : "0 2px 10px rgba(0, 0, 0, 0.04)",
                }}
              >
                {/* Ayah Top Meta Row */}
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: 10,
                  }}
                >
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
                        padding: "3px 10px",
                        borderRadius: 999,
                        background: `${colors.accentEmerald}20`,
                        border: `1px solid ${colors.accentEmerald}55`,
                        color: colors.accentEmerald,
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      {strings.formatNumber(surahId)}:
                      {strings.formatNumber(v.verseNumber)}
                    </span>

                    <span
                      style={{
                        fontSize: 11.4,
                        color: colors.textSubtle,
                        fontWeight: 600,
                      }}
                    >
                      {isAr
                        ? `ص ${strings.formatNumber(v.page)} • جزء ${strings.formatNumber(v.juz)}`
                        : `p. ${v.page} • Juz ${v.juz}`}
                    </span>

                    {insight?.topic.topicAr && (
                      <span
                        dir="rtl"
                        style={{
                          padding: "2px 9px",
                          borderRadius: 999,
                          background: colors.pillBackground,
                          border: `1px solid ${
                            insight.topic.color || colors.pillBorder
                          }`,
                          fontSize: 11.2,
                          fontWeight: 600,
                          color: colors.textPrimary,
                          maxWidth: 260,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {insight.topic.topicAr}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(surahId, v.verseNumber)}
                    aria-label={isAr ? "حفظ العلامة" : "Toggle Bookmark"}
                    style={{
                      padding: "4px 9px",
                      borderRadius: 999,
                      border: `1px solid ${
                        isBookmarked ? colors.accentGold : colors.pillBorder
                      }`,
                      background: isBookmarked
                        ? `${colors.accentGold}24`
                        : colors.pillBackground,
                      color: isBookmarked
                        ? colors.accentGold
                        : colors.textSubtle,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {isBookmarked
                      ? isAr
                        ? "★ محفوظة"
                        : "★ Saved"
                      : isAr
                      ? "☆ علامة"
                      : "☆ Save"}
                  </button>
                </div>

                {/* Interactive Tappable Arabic Verse Words */}
                <div
                  dir="rtl"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "flex-start",
                    gap: showInlineGlosses ? "8px 7px" : "4px 6px",
                    padding: "4px 2px 6px",
                    textAlign: "right",
                  }}
                >
                  {uthmaniWords.map((w) => {
                    const wKey = `${surahId}:${v.verseNumber}:${w.index}`;
                    const isTilawaWord = activeVoiceWordKey === wKey;
                    const isWbwPlaying = playingWbwWordKey === wKey;
                    const gloss = isAr ? w.arGloss || w.enGloss : w.enGloss;

                    return (
                      <button
                        key={w.index}
                        type="button"
                        onClick={() =>
                          onWordTap({
                            surahId,
                            verseNumber: v.verseNumber,
                            wordIndex: w.index,
                            uthmaniText: w.text,
                          })
                        }
                        style={{
                          display: "inline-flex",
                          flexDirection: "column",
                          alignItems: "center",
                          padding: showInlineGlosses
                            ? "5px 8px"
                            : "2px 5px",
                          borderRadius: 10,
                          border: isWbwPlaying
                            ? `1.5px solid ${colors.accentGold}`
                            : isTilawaWord
                            ? `1.5px solid ${colors.accentEmerald}`
                            : showInlineGlosses
                            ? `1px solid ${colors.cardBorder}`
                            : "1.5px solid transparent",
                          background: isWbwPlaying
                            ? `${colors.accentGold}26`
                            : isTilawaWord
                            ? `${colors.accentEmerald}24`
                            : showInlineGlosses
                            ? colors.isDark
                              ? "rgba(255, 255, 255, 0.025)"
                              : "rgba(0, 0, 0, 0.018)"
                            : "transparent",
                          cursor: "pointer",
                          transition: "background 130ms ease",
                        }}
                      >
                        <span
                          style={{
                            fontFamily:
                              '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
                            fontSize: arabicFontSizePx,
                            lineHeight: 1.65,
                            color: colors.textPrimary,
                          }}
                        >
                          {w.text}
                        </span>
                        {showInlineGlosses && gloss && (
                          <span
                            dir={isAr ? "rtl" : "ltr"}
                            style={{
                              fontSize: 10.6,
                              lineHeight: 1.35,
                              color: colors.textSubtle,
                              maxWidth: 112,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              marginTop: 2,
                            }}
                          >
                            {gloss}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* End-of-Ayah Medallion */}
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "2px 7px",
                      marginTop: 4,
                      borderRadius: 999,
                      border: `1px solid ${colors.accentGold}77`,
                      color: colors.accentGold,
                      fontSize: 13,
                      fontWeight: 800,
                      alignSelf: "center",
                    }}
                  >
                    ﴿{strings.formatNumber(v.verseNumber)}﴾
                  </span>
                </div>

                {/* Optional English Meaning Line */}
                {showEnglishLine && verseWbw?.enTrans && (
                  <div
                    dir="ltr"
                    style={{
                      marginTop: 6,
                      padding: "7px 10px",
                      borderRadius: 10,
                      background: colors.isDark
                        ? "rgba(255, 255, 255, 0.02)"
                        : "rgba(0, 0, 0, 0.015)",
                      fontSize: 13.6,
                      lineHeight: 1.62,
                      color: colors.textPrimary,
                      textAlign: "left",
                    }}
                  >
                    {verseWbw.enTrans}
                  </div>
                )}

                {/* 1. Single-Press Expandable & Swipeable Multi-Tafsir Carousel */}
                <SwipeableTafsirCarousel
                  surahId={surahId}
                  verseNumber={v.verseNumber}
                  isExpanded={Boolean(expandedTafsirMap[v.verseNumber])}
                  onToggleExpand={() =>
                    setExpandedTafsirMap((prev) => ({
                      ...prev,
                      [v.verseNumber]: !prev[v.verseNumber],
                    }))
                  }
                  activeEditionId={activeEditionId}
                  onSelectEdition={handleSelectEdition}
                  langFilter={langFilter}
                  onChangeLangFilter={handleChangeLangFilter}
                  strings={strings}
                  colors={colors}
                />

                {/* 2. Single-Press Expandable 3-Lens Tadabbur & Connections Panel */}
                <AyahThreeLensPanel
                  surahId={surahId}
                  verseNumber={v.verseNumber}
                  insight={insight}
                  isExpanded={Boolean(expandedLensMap[v.verseNumber])}
                  onToggleExpand={() =>
                    setExpandedLensMap((prev) => ({
                      ...prev,
                      [v.verseNumber]: !prev[v.verseNumber],
                    }))
                  }
                  strings={strings}
                  colors={colors}
                  onJumpToConnectedVerse={onJumpToConnectedVerse}
                />
              </article>

              {/* Inline Mushaf Page-by-Page & 4th-Page Wird Goal Divider */}
              {isEndOfMushafPage && (
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  style={{
                    margin: "12px 0 18px",
                    padding: isGoalReached ? "14px 16px" : "10px 14px",
                    borderRadius: 15,
                    border: `1.5px solid ${
                      isGoalReached ? colors.accentGold : colors.cardBorder
                    }`,
                    background: isGoalReached
                      ? colors.isDark
                        ? "linear-gradient(135deg, rgba(16,185,129,0.16), rgba(217,164,65,0.14))"
                        : "linear-gradient(135deg, rgba(16,185,129,0.1), rgba(217,164,65,0.1))"
                      : colors.cardSurface,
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
                        fontSize: 12.2,
                        fontWeight: 800,
                        color: isGoalReached
                          ? colors.accentGold
                          : colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? `نهاية صفحة ${strings.formatNumber(v.page)} من ٦٠٤ • الجزء ${strings.formatNumber(v.juz)} • الحزب ${strings.formatNumber(v.hizb)}`
                        : `End of Page ${v.page} of 604 • Juz ${v.juz} • Hizb ${v.hizb}`}
                    </span>

                    <span
                      style={{
                        padding: "2px 9px",
                        borderRadius: 999,
                        fontSize: 11.2,
                        fontWeight: 700,
                        background: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        color: colors.accentEmerald,
                      }}
                    >
                      {stepInWird !== null
                        ? isAr
                          ? `${strings.formatNumber(stepInWird)} من ${strings.formatNumber(totalWirdPages)} صفحات الورد`
                          : `${stepInWird} of ${totalWirdPages} Wird pages`
                        : isAr
                        ? `اليوم: ${strings.formatNumber(pagesReadToday)}/${strings.formatNumber(dailyPagesGoal)} ص`
                        : `Today: ${pagesReadToday}/${dailyPagesGoal} pages`}
                    </span>
                  </div>

                  {isGoalReached && (
                    <div
                      style={{
                        marginTop: 10,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12.6,
                          fontWeight: 800,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr
                          ? "★ أتممت نصاب الورد (٤ صفحات مباركة)!"
                          : "★ Wird Goal Reached • 4 / 4 Pages Read!"}
                      </span>

                      {activeWirdSlot ? (
                        <button
                          type="button"
                          onClick={activeWirdSlot.onToggleDone}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 999,
                            border: "none",
                            background: activeWirdSlot.done
                              ? colors.pillBackground
                              : colors.accentEmerald,
                            color: activeWirdSlot.done
                              ? colors.accentEmerald
                              : "#FFFFFF",
                            fontSize: 12.2,
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {activeWirdSlot.done
                            ? isAr
                              ? "✓ تم تسجيل الورد"
                              : "✓ Wird Completed"
                            : isAr
                            ? `✓ إتمام ${activeWirdSlot.label}`
                            : `✓ Complete ${activeWirdSlot.label}`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onLogFreeWirdPages}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 999,
                            border: "none",
                            background: colors.accentEmerald,
                            color: "#FFFFFF",
                            fontSize: 12.2,
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          {isAr
                            ? "✓ تسجيل +٤ صفحات في ورد اليوم"
                            : "✓ Log +4 Pages Toward Daily Goal"}
                        </button>
                      )}
                    </div>
                  )}

                  {nextCrossSurahPage !== null && (
                    <div style={{ marginTop: 9 }}>
                      <button
                        type="button"
                        onClick={() => onOpenPage(nextCrossSurahPage)}
                        style={{
                          width: "100%",
                          padding: "7px 12px",
                          borderRadius: 10,
                          border: `1px solid ${colors.accentEmerald}`,
                          background: `${colors.accentEmerald}18`,
                          color: colors.accentEmerald,
                          fontSize: 12.2,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {isAr
                          ? `متابعة بقية الورد في الصفحة ${strings.formatNumber(nextCrossSurahPage)} ←`
                          : `Continue Wird on Page ${nextCrossSurahPage} →`}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </React.Fragment>
          );
        })}

        {visibleLimit < verses.length && (
          <div style={{ textAlign: "center", margin: "12px 0 18px" }}>
            <button
              type="button"
              onClick={() =>
                setVisibleLimit((prev) => Math.min(verses.length, prev + 32))
              }
              style={{
                padding: "9px 18px",
                borderRadius: 999,
                border: `1px solid ${colors.accentEmerald}`,
                background: `${colors.accentEmerald}16`,
                color: colors.accentEmerald,
                fontSize: 12.8,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {isAr
                ? `عرض المزيد من الآيات (${strings.formatNumber(visibleLimit)}/${strings.formatNumber(verses.length)})`
                : `Show More Verses (${visibleLimit}/${verses.length})`}
            </button>
          </div>
        )}

        {footerSlot}
      </div>
    </div>
  );
};

export interface AyahStudyBottomSheetProps {
  verse: VerseData | null;
  strings: AppStrings;
  colors: ThemeColors;
  isBookmarked: boolean;
  playingWbwWordKey?: string | null;
  onToggleBookmark: () => void;
  onClose: () => void;
  onWordTap: (payload: TadabburWordTapPayload) => void;
  onJumpToConnectedVerse: (
    targetSid: number,
    targetAyah: number,
    fromSid: number,
    fromAyah: number
  ) => void;
}

export const AyahStudyBottomSheet: React.FC<AyahStudyBottomSheetProps> = ({
  verse,
  strings,
  colors,
  isBookmarked,
  playingWbwWordKey = null,
  onToggleBookmark,
  onClose,
  onWordTap,
  onJumpToConnectedVerse,
}) => {
  const isAr = strings.isArabic;
  const [activeEditionId, setActiveEditionId] = useState<string>(() =>
    studyRepo.getPreferredTafsirEdition(strings.isArabic)
  );
  const [langFilter, setLangFilter] = useState<"ar" | "en" | "all">(() =>
    studyRepo.getTafsirLangFilter(strings.isArabic)
  );
  const [tafsirOpen, setTafsirOpen] = useState<boolean>(true);
  const [lensesOpen, setLensesOpen] = useState<boolean>(true);
  const [insightsSurah, setInsightsSurah] =
    useState<SurahInsightsData | null>(null);
  const [wbwSurah, setWbwSurah] = useState<WbwSurahData | null>(null);

  useEffect(() => {
    if (!verse) return;
    let cancelled = false;
    setTafsirOpen(true);
    setLensesOpen(true);
    Promise.all([
      studyRepo.loadSurahInsights(verse.surahId),
      studyRepo.loadSurahWbw(verse.surahId),
    ]).then(([ins, wbw]) => {
      if (cancelled) return;
      setInsightsSurah(ins);
      setWbwSurah(wbw);
    });
    return () => {
      cancelled = true;
    };
  }, [verse]);

  if (!verse) return null;

  const surahInfo = quranRepo.getSurah(verse.surahId);
  const insight = insightsSurah?.verses[String(verse.verseNumber)] ?? null;
  const verseWbw = wbwSurah?.verses[String(verse.verseNumber)] ?? null;

  const words =
    verseWbw && verseWbw.words.length > 0
      ? verseWbw.words.map((w) => ({ index: w.i, text: w.u }))
      : verse.uthmaniText
          .split(/\s+/)
          .filter(Boolean)
          .map((w, idx) => ({ index: idx + 1, text: w }));

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 68,
        background: "rgba(0, 0, 0, 0.58)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 580,
          maxHeight: "86vh",
          display: "flex",
          flexDirection: "column",
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          background: colors.background,
          border: `1px solid ${colors.cardBorder}`,
          boxShadow: "0 -10px 36px rgba(0, 0, 0, 0.42)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "12px 16px",
            borderBottom: `1px solid ${colors.cardBorder}`,
            background: colors.cardSurface,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                fontWeight: 800,
                fontSize: 14.5,
                color: colors.textPrimary,
              }}
            >
              {strings.surahName(surahInfo)} •{" "}
              {strings.formatNumber(verse.surahId)}:
              {strings.formatNumber(verse.verseNumber)}
            </span>
            <span style={{ fontSize: 11.5, color: colors.textSubtle }}>
              {isAr
                ? `ص ${strings.formatNumber(verse.page)}`
                : `p. ${verse.page}`}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <button
              type="button"
              onClick={onToggleBookmark}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                border: `1px solid ${
                  isBookmarked ? colors.accentGold : colors.pillBorder
                }`,
                background: isBookmarked
                  ? `${colors.accentGold}24`
                  : colors.pillBackground,
                color: isBookmarked ? colors.accentGold : colors.textPrimary,
                fontSize: 11.8,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {isBookmarked
                ? isAr
                  ? "★ محفوظة"
                  : "★ Saved"
                : isAr
                ? "☆ حفظ العلامة"
                : "☆ Bookmark"}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? "إغلاق" : "Close"}
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                border: `1px solid ${colors.pillBorder}`,
                background: colors.pillBackground,
                color: colors.textPrimary,
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "13px 16px 20px",
          }}
        >
          {/* Tappable Verse Words */}
          <div
            style={{
              padding: "10px 12px",
              borderRadius: 13,
              background: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                fontSize: 11,
                color: colors.textSubtle,
                marginBottom: 5,
                fontWeight: 600,
              }}
            >
              {isAr
                ? "المس أي كلمة لمعناها وجذرها ونطق Quran.com:"
                : "Tap any word for its meaning, root & Quran.com voice:"}
            </div>
            <div
              dir="rtl"
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "4px 6px",
                textAlign: "right",
              }}
            >
              {words.map((w) => {
                const wKey = `${verse.surahId}:${verse.verseNumber}:${w.index}`;
                const isSpeaking = playingWbwWordKey === wKey;
                return (
                  <button
                    key={w.index}
                    type="button"
                    onClick={() =>
                      onWordTap({
                        surahId: verse.surahId,
                        verseNumber: verse.verseNumber,
                        wordIndex: w.index,
                        uthmaniText: w.text,
                      })
                    }
                    style={{
                      padding: "2px 6px",
                      borderRadius: 8,
                      border: isSpeaking
                        ? `1.5px solid ${colors.accentGold}`
                        : "1px solid transparent",
                      background: isSpeaking
                        ? `${colors.accentGold}24`
                        : "transparent",
                      fontFamily:
                        '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
                      fontSize: 23,
                      lineHeight: 1.65,
                      color: colors.textPrimary,
                      cursor: "pointer",
                    }}
                  >
                    {w.text}
                  </button>
                );
              })}
            </div>
            {verseWbw?.enTrans && (
              <div
                dir="ltr"
                style={{
                  marginTop: 7,
                  paddingTop: 6,
                  borderTop: `1px dashed ${colors.cardBorder}`,
                  fontSize: 13,
                  lineHeight: 1.6,
                  color: colors.textSubtle,
                  textAlign: "left",
                }}
              >
                {verseWbw.enTrans}
              </div>
            )}
          </div>

          <SwipeableTafsirCarousel
            surahId={verse.surahId}
            verseNumber={verse.verseNumber}
            isExpanded={tafsirOpen}
            onToggleExpand={() => setTafsirOpen((p) => !p)}
            activeEditionId={activeEditionId}
            onSelectEdition={(id) => {
              setActiveEditionId(id);
              studyRepo.savePreferredTafsirEdition(id, strings.isArabic);
            }}
            langFilter={langFilter}
            onChangeLangFilter={(f) => {
              setLangFilter(f);
              studyRepo.saveTafsirLangFilter(f);
            }}
            strings={strings}
            colors={colors}
          />

          <AyahThreeLensPanel
            surahId={verse.surahId}
            verseNumber={verse.verseNumber}
            insight={insight}
            isExpanded={lensesOpen}
            onToggleExpand={() => setLensesOpen((p) => !p)}
            strings={strings}
            colors={colors}
            onJumpToConnectedVerse={(tSid, tAy, fSid, fAy) => {
              onClose();
              onJumpToConnectedVerse(tSid, tAy, fSid, fAy);
            }}
          />
        </div>
      </div>
    </div>
  );
};
