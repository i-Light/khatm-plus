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
import { AyahThreeLensPanel, type LensFilter } from "./AyahThreeLensPanel";
import { SurahIntroCard } from "./SurahIntroCard";
import {
  BismillahOrnamentBanner,
  SurahOrnamentHeaderBanner,
} from "./TajweedCanvasRenderer";
import { OrnateAyahMedallion } from "./SacredIllustrationsAndVfx";
import { useWordAudioState, wordAudioService } from "../engine/wordAudioService";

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
  isWirdStream?: boolean;
  renderInlineSurahHeaders?: boolean;
  externalScrollRef?: React.RefObject<HTMLDivElement | null>;
  containerWidth?: number;
  fontSizeSp: number;
  isTajweedEnabled: boolean;
  bookmarkedSet: Set<number>;
  bookmarkedKeySet?: Set<string>;
  activeVoiceWordKey: string | null;
  activeVoiceSurah?: number | null;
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
  effectiveWirdPages?: number[];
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
  onCurrentVerseChange?: (verseNumber: number, verseSurahId?: number) => void;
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
  isWirdStream = false,
  renderInlineSurahHeaders = false,
  externalScrollRef,
  containerWidth = 600,
  fontSizeSp,
  bookmarkedSet,
  bookmarkedKeySet,
  activeVoiceWordKey,
  activeVoiceSurah = null,
  activeVoiceAyah,
  playingWbwWordKey = null,
  strings,
  colors,
  activeWirdSlot,
  effectiveWirdPages,
  pagesReadToday,
  dailyPagesGoal,
  onToggleBookmark,
  onWordTap,
  onJumpToConnectedVerse,
  onCurrentVerseChange,
  headerSlot,
  footerSlot,
}) => {
  const isAr = strings.isArabic;
  const internalRef = useRef<HTMLDivElement | null>(null);
  const setScrollNode = useCallback(
    (node: HTMLDivElement | null) => {
      internalRef.current = node;
      if (externalScrollRef) {
        (
          externalScrollRef as React.MutableRefObject<HTMLDivElement | null>
        ).current = node;
      }
    },
    [externalScrollRef]
  );

  const [wbwMap, setWbwMap] = useState<Record<number, WbwSurahData>>({});
  const [insightsMap, setInsightsMap] = useState<
    Record<number, SurahInsightsData>
  >({});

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
  const [continuationMapOpen, setContinuationMapOpen] = useState<
    Record<number, boolean>
  >({});

  useEffect(() => {
    setActiveEditionId(studyRepo.getPreferredTafsirEdition(strings.isArabic));
    setLangFilter(studyRepo.getTafsirLangFilter(strings.isArabic));
    try {
      if (localStorage.getItem(PREF_INLINE_EN) === null) {
        setShowEnglishLine(!strings.isArabic);
      }
    } catch {
      setShowEnglishLine(!strings.isArabic);
    }
  }, [strings.isArabic]);

  const wordAudioState = useWordAudioState();
  const initialTargetKey = `${surahId}:${initialVerse}`;
  const [expandedTafsirMap, setExpandedTafsirMap] = useState<
    Record<string, boolean>
  >(() => ({ [initialTargetKey]: true }));
  const [expandedLensMap, setExpandedLensMap] = useState<
    Record<string, boolean>
  >({});
  const [requestedLensMap, setRequestedLensMap] = useState<
    Record<string, LensFilter>
  >({});

  const [visibleLimit, setVisibleLimit] = useState<number>(() =>
    isWirdStream
      ? verses.length
      : Math.min(verses.length, Math.max(24, initialVerse + 16))
  );

  useEffect(() => {
    if (isWirdStream) {
      setVisibleLimit(verses.length);
    } else {
      setVisibleLimit(Math.min(verses.length, Math.max(24, initialVerse + 16)));
    }
    setExpandedTafsirMap((prev) => ({
      ...prev,
      [`${surahId}:${initialVerse}`]: true,
    }));
  }, [surahId, initialVerse, verses.length, isWirdStream]);

  const distinctSurahIds = useMemo(() => {
    const s = new Set<number>();
    s.add(surahId);
    for (const v of verses) s.add(v.surahId);
    return Array.from(s);
  }, [surahId, verses]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      distinctSurahIds.map(async (sid) => {
        const [wbw, ins] = await Promise.all([
          studyRepo.loadSurahWbw(sid),
          studyRepo.loadSurahInsights(sid),
        ]);
        return { sid, wbw, ins };
      })
    ).then((entries) => {
      if (cancelled) return;
      const nextWbw: Record<number, WbwSurahData> = {};
      const nextIns: Record<number, SurahInsightsData> = {};
      for (const e of entries) {
        if (e.wbw) nextWbw[e.sid] = e.wbw;
        if (e.ins) nextIns[e.sid] = e.ins;
      }
      setWbwMap((prev) => ({ ...prev, ...nextWbw }));
      setInsightsMap((prev) => ({ ...prev, ...nextIns }));
    });
    return () => {
      cancelled = true;
    };
  }, [distinctSurahIds]);

  // Smooth scroll to initialVerse whenever target changes
  const lastScrolledTargetRef = useRef<string>("");
  useEffect(() => {
    const targetKey = `${surahId}:${initialVerse}`;
    if (lastScrolledTargetRef.current === targetKey) return;
    lastScrolledTargetRef.current = targetKey;

    const firstV = verses[0];
    if (
      firstV &&
      firstV.surahId === surahId &&
      firstV.verseNumber === initialVerse
    ) {
      if (internalRef.current) {
        internalRef.current.scrollTop = 0;
      }
      return;
    }

    const timer = window.setTimeout(() => {
      const root = internalRef.current;
      if (!root) return;
      const card = root.querySelector<HTMLElement>(
        `[data-verse-key="${surahId}:${initialVerse}"]`
      );
      if (card) {
        card.scrollIntoView({
          behavior: initialVerse > 18 ? "auto" : "smooth",
          block: "start",
        });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [surahId, initialVerse, verses]);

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

  const renderedVerses = useMemo(
    () => (isWirdStream ? verses : verses.slice(0, visibleLimit)),
    [isWirdStream, verses, visibleLimit]
  );

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      if (
        !isWirdStream &&
        visibleLimit < verses.length &&
        el.scrollTop + el.clientHeight >= el.scrollHeight - 750
      ) {
        setVisibleLimit((prev) => Math.min(verses.length, prev + 24));
      }

      if (onCurrentVerseChange) {
        const cards = el.querySelectorAll<HTMLElement>("[data-verse-key]");
        const probeY = el.getBoundingClientRect().top + 96;
        let currentAyah = initialVerse;
        let currentSid = surahId;
        for (let i = 0; i < cards.length; i++) {
          const rect = cards[i].getBoundingClientRect();
          const num = Number(cards[i].dataset.ayah);
          const sid = Number(cards[i].dataset.surah);
          if (rect.top <= probeY && Number.isInteger(num)) {
            currentAyah = num;
            if (Number.isInteger(sid) && sid > 0) currentSid = sid;
          } else if (rect.top > probeY) {
            break;
          }
        }
        onCurrentVerseChange(currentAyah, currentSid);
      }
    },
    [
      isWirdStream,
      visibleLimit,
      verses.length,
      onCurrentVerseChange,
      initialVerse,
      surahId,
    ]
  );

  const activeEditionMeta = useMemo(
    () =>
      studyRepo.getEditions().find((ed) => ed.id === activeEditionId) ??
      studyRepo.getEditions()[0],
    [activeEditionId]
  );

  const arabicFontSizePx = Math.max(
    22,
    Math.min(40, Math.round(fontSizeSp * 1.05))
  );
  const wirdPages = effectiveWirdPages ?? activeWirdSlot?.pages ?? [];

  return (
    <div
      ref={setScrollNode}
      onScroll={handleScroll}
      style={{
        height: "100%",
        overflowY: "auto",
        overflowX: "hidden",
        padding: "10px 12px 24px",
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

        {/* Ayah Study Cards + Inline Surah Headers + Quiet Intermediate Page Markers */}
        {renderedVerses.map((v, idx) => {
          const vSid = v.surahId;
          const vSurah = quranRepo.getSurah(vSid);
          const wbwSurah = wbwMap[vSid] ?? null;
          const insightsSurah = insightsMap[vSid] ?? null;
          const verseWbw = wbwSurah?.verses[String(v.verseNumber)] ?? null;
          const insight =
            insightsSurah?.verses[String(v.verseNumber)] ?? null;
          const isBookmarked = bookmarkedKeySet
            ? bookmarkedKeySet.has(v.verseKey)
            : vSid === surahId && bookmarkedSet.has(v.verseNumber);
          const isVoiceActiveAyah =
            activeVoiceAyah === v.verseNumber &&
            (activeVoiceSurah === null || activeVoiceSurah === vSid);

          const isNewSurahBlock =
            renderInlineSurahHeaders &&
            (idx === 0 || vSid !== renderedVerses[idx - 1].surahId);
          const showSurahStartHeader = isNewSurahBlock && v.verseNumber === 1;
          const showSurahContinuationLabel =
            isNewSurahBlock && v.verseNumber > 1;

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
          const isVeryLastVerseInStream = idx === verses.length - 1;

          const wirdStepIdx = wirdPages.indexOf(v.page);
          const stepInWird = wirdStepIdx >= 0 ? wirdStepIdx + 1 : null;
          const totalWirdPages = wirdPages.length;

          return (
            <React.Fragment key={`${v.verseKey}_p${v.page}_${idx}`}>
              {showSurahStartHeader && (
                <div style={{ margin: idx === 0 ? "0 0 10px" : "20px 0 10px" }}>
                  <SurahOrnamentHeaderBanner
                    surah={vSurah}
                    availableWidthPx={Math.min(620, containerWidth)}
                    isDarkTheme={colors.isDark}
                    onTap={() => {}}
                  />
                  <SurahIntroCard
                    surahId={vSid}
                    strings={strings}
                    colors={colors}
                    onJumpToAyah={(ay) =>
                      onJumpToConnectedVerse(vSid, ay, vSid, v.verseNumber)
                    }
                    onNavigateToSurah={(targetSid) =>
                      onJumpToConnectedVerse(targetSid, 1, vSid, v.verseNumber)
                    }
                    onJumpToVerse={(targetSid, targetAyah) =>
                      onJumpToConnectedVerse(
                        targetSid,
                        targetAyah,
                        vSid,
                        v.verseNumber
                      )
                    }
                  />
                  {vSid !== 1 && vSid !== 9 && (
                    <div style={{ paddingTop: 4, paddingBottom: 10 }}>
                      <BismillahOrnamentBanner
                        surahId={vSid}
                        availableWidthPx={Math.min(620, containerWidth)}
                        isDarkTheme={colors.isDark}
                        onTap={() => {}}
                      />
                    </div>
                  )}
                </div>
              )}

              {showSurahContinuationLabel && (
                <div style={{ margin: "4px 0 10px" }}>
                  <div
                    dir={isAr ? "rtl" : "ltr"}
                    style={{
                      padding: "7px 12px",
                      borderRadius: 12,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      fontSize: 12.2,
                      fontWeight: 800,
                      color: colors.accentGold,
                    }}
                  >
                    <span>
                      {strings.surahName(vSurah)} •{" "}
                      {isAr
                        ? `من الآية ${strings.formatNumber(v.verseNumber)}`
                        : `From Ayah ${v.verseNumber}`}
                    </span>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setContinuationMapOpen((prev) => ({
                            ...prev,
                            [vSid]: !prev[vSid],
                          }))
                        }
                        style={{
                          padding: "3px 9px",
                          borderRadius: 999,
                          border: `1px solid ${colors.accentEmerald}66`,
                          background: continuationMapOpen[vSid]
                            ? `${colors.accentEmerald}22`
                            : colors.pillBackground,
                          color: colors.accentEmerald,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {isAr ? "🧭 خريطة وعلاقات السورة" : "🧭 Surah Map"}
                      </button>
                      <span
                        style={{ color: colors.textSubtle, fontWeight: 650 }}
                      >
                        {isAr
                          ? `ص ${strings.formatNumber(v.page)}`
                          : `Page ${v.page}`}
                      </span>
                    </div>
                  </div>
                  {continuationMapOpen[vSid] && (
                    <SurahIntroCard
                      surahId={vSid}
                      strings={strings}
                      colors={colors}
                      defaultExpanded={true}
                      onJumpToAyah={(ay) =>
                        onJumpToConnectedVerse(vSid, ay, vSid, v.verseNumber)
                      }
                      onNavigateToSurah={(targetSid) =>
                        onJumpToConnectedVerse(
                          targetSid,
                          1,
                          vSid,
                          v.verseNumber
                        )
                      }
                      onJumpToVerse={(targetSid, targetAyah) =>
                        onJumpToConnectedVerse(
                          targetSid,
                          targetAyah,
                          vSid,
                          v.verseNumber
                        )
                      }
                    />
                  )}
                </div>
              )}

              <article
                data-ayah={v.verseNumber}
                data-surah={vSid}
                data-verse-key={v.verseKey}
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
                      {distinctSurahIds.length > 1
                        ? `${strings.surahName(vSurah)} `
                        : ""}
                      {strings.formatNumber(vSid)}:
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

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {(() => {
                      const ayahPrefix = `${vSid}:${v.verseNumber}:`;
                      const isThisAyahPlaying =
                        wordAudioState.isPlaying &&
                        Boolean(wordAudioState.playingWordKey?.startsWith(ayahPrefix));
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            if (isThisAyahPlaying) {
                              wordAudioService.stop();
                            } else {
                              void wordAudioService.playAyahSequence(
                                vSid,
                                v.verseNumber,
                                uthmaniWords.length
                              );
                            }
                          }}
                          className="qt-tap-btn"
                          aria-label={isAr ? "استماع للآية كلمة بكلمة" : "Listen to verse"}
                          title={isAr ? "استماع للآية كلمة بكلمة" : "Play verse word-by-word"}
                          style={{
                            padding: "4px 9px",
                            borderRadius: 999,
                            border: `1px solid ${
                              isThisAyahPlaying
                                ? colors.accentEmerald
                                : colors.pillBorder
                            }`,
                            background: isThisAyahPlaying
                              ? `${colors.accentEmerald}24`
                              : colors.pillBackground,
                            color: isThisAyahPlaying
                              ? colors.accentEmerald
                              : colors.textPrimary,
                            fontSize: 11.5,
                            fontWeight: 750,
                            cursor: "pointer",
                          }}
                        >
                          {isThisAyahPlaying
                            ? isAr
                              ? "⏹ إيقاف"
                              : "⏹ Stop"
                            : isAr
                              ? "🔊 استماع"
                              : "🔊 Play"}
                        </button>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(vSid, v.verseNumber)}
                      className="qt-tap-btn"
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
                        fontSize: 11.8,
                        fontWeight: 750,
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
                    const wKey = `${vSid}:${v.verseNumber}:${w.index}`;
                    const isTilawaWord = activeVoiceWordKey === wKey;
                    const isWbwPlaying = playingWbwWordKey === wKey;
                    const gloss = isAr ? w.arGloss || w.enGloss : w.enGloss;

                    return (
                      <button
                        key={w.index}
                        type="button"
                        onClick={() =>
                          onWordTap({
                            surahId: vSid,
                            verseNumber: v.verseNumber,
                            wordIndex: w.index,
                            uthmaniText: w.text,
                          })
                        }
                        style={{
                          display: "inline-flex",
                          flexDirection: "column",
                          alignItems: "center",
                          padding: showInlineGlosses ? "5px 8px" : "2px 5px",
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

                  {/* Ornate 8-Pointed Rub' el-Hizb End-of-Ayah Medallion */}
                  <OrnateAyahMedallion
                    verseNumber={v.verseNumber}
                    colors={colors}
                    isActive={isVoiceActiveAyah}
                    size={34}
                  />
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

                {/* Serene Unified 1-Line Jewel-Pill Study Strip (Zero Double-Box Clutter!) */}
                {(() => {
                  const isTafsirOpen = Boolean(expandedTafsirMap[v.verseKey]);
                  const isLensOpen = Boolean(expandedLensMap[v.verseKey]);
                  const currLens = requestedLensMap[v.verseKey] ?? "all";
                  const connCount = insight?.connections.length ?? 0;
                  const hasSabab = Boolean(insight?.prophetic.hasSabab);
                  const tadabburCount =
                    (insight?.lifeToday.reflectionsAr.length ?? 0) +
                    (insight?.lifeToday.directivesAr?.length ?? 0) +
                    (insight?.lifeToday.actionsAr?.length ?? 0);

                  const toggleLensTarget = (target: LensFilter) => {
                    if (isLensOpen && currLens === target) {
                      setExpandedLensMap((prev) => ({
                        ...prev,
                        [v.verseKey]: false,
                      }));
                    } else {
                      setRequestedLensMap((prev) => ({
                        ...prev,
                        [v.verseKey]: target,
                      }));
                      setExpandedLensMap((prev) => ({
                        ...prev,
                        [v.verseKey]: true,
                      }));
                    }
                  };

                  return (
                    <div
                      dir={isAr ? "rtl" : "ltr"}
                      className="qt-no-scrollbar"
                      style={{
                        marginTop: 10,
                        paddingTop: 9,
                        borderTop: `1px solid ${colors.cardBorder}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      {/* Pill 1: Swipeable Multi-Tafsir */}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTafsirMap((prev) => ({
                            ...prev,
                            [v.verseKey]: !prev[v.verseKey],
                          }))
                        }
                        className="qt-tap-btn"
                        aria-expanded={isTafsirOpen}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          padding: "5px 11px",
                          borderRadius: 999,
                          fontSize: 11.6,
                          fontWeight: isTafsirOpen ? 800 : 700,
                          backgroundColor: isTafsirOpen
                            ? `${colors.accentEmerald}24`
                            : colors.pillBackground,
                          border: `1px solid ${
                            isTafsirOpen
                              ? colors.accentEmerald
                              : colors.pillBorder
                          }`,
                          color: isTafsirOpen
                            ? colors.accentEmerald
                            : colors.textPrimary,
                        }}
                      >
                        <span>📖</span>
                        <span>
                          {isAr
                            ? `التفسير (${activeEditionMeta.shortAr})`
                            : `Tafsir (${activeEditionMeta.shortEn})`}
                        </span>
                      </button>

                      {/* Pill 2: Cross-Quran Links */}
                      <button
                        type="button"
                        onClick={() => toggleLensTarget("connections")}
                        className="qt-tap-btn"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "5px 10px",
                          borderRadius: 999,
                          fontSize: 11.5,
                          fontWeight:
                            isLensOpen && currLens === "connections" ? 800 : 650,
                          backgroundColor:
                            isLensOpen && currLens === "connections"
                              ? `${colors.accentEmerald}22`
                              : colors.pillBackground,
                          border: `1px solid ${
                            isLensOpen && currLens === "connections"
                              ? colors.accentEmerald
                              : colors.pillBorder
                          }`,
                          color:
                            isLensOpen && currLens === "connections"
                              ? colors.accentEmerald
                              : colors.textPrimary,
                        }}
                      >
                        <span>
                          {isAr
                            ? `🔗 ${strings.formatNumber(connCount)} روابط`
                            : `🔗 ${connCount} Links`}
                        </span>
                      </button>

                      {/* Pill 3: Prophetic Era / Sahih Sabab al-Nuzul */}
                      <button
                        type="button"
                        onClick={() => toggleLensTarget("prophetic")}
                        className="qt-tap-btn"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "5px 10px",
                          borderRadius: 999,
                          fontSize: 11.5,
                          fontWeight: hasSabab ? 800 : 650,
                          backgroundColor:
                            isLensOpen && currLens === "prophetic"
                              ? `${colors.accentGold}28`
                              : hasSabab
                                ? `${colors.accentGold}18`
                                : colors.pillBackground,
                          border: `1px solid ${
                            isLensOpen && currLens === "prophetic"
                              ? colors.accentGold
                              : hasSabab
                                ? `${colors.accentGold}88`
                                : colors.pillBorder
                          }`,
                          color: hasSabab
                            ? colors.accentGold
                            : isLensOpen && currLens === "prophetic"
                              ? colors.accentGold
                              : colors.textPrimary,
                        }}
                      >
                        <span>
                          {hasSabab
                            ? isAr
                              ? "🕌 سبب نزول ★"
                              : "🕌 Sahih Sabab ★"
                            : isAr
                              ? "🕌 التنزيل"
                              : "🕌 Revelation"}
                        </span>
                      </button>

                      {/* Pill 4: Tadabbur & Action */}
                      <button
                        type="button"
                        onClick={() => toggleLensTarget("life")}
                        className="qt-tap-btn"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "5px 10px",
                          borderRadius: 999,
                          fontSize: 11.5,
                          fontWeight:
                            isLensOpen && currLens === "life" ? 800 : 650,
                          backgroundColor:
                            isLensOpen && currLens === "life"
                              ? `${colors.accentEmerald}26`
                              : `${colors.accentEmerald}12`,
                          border: `1px solid ${
                            isLensOpen && currLens === "life"
                              ? colors.accentEmerald
                              : `${colors.accentEmerald}4D`
                          }`,
                          color: colors.accentEmerald,
                        }}
                      >
                        <span>
                          {isAr
                            ? `🌱 تدبر${tadabburCount > 0 ? ` (${strings.formatNumber(tadabburCount)})` : ""}`
                            : `🌱 Reflect${tadabburCount > 0 ? ` (${tadabburCount})` : ""}`}
                        </span>
                      </button>
                    </div>
                  );
                })()}

                {/* 1. Expandable & Swipeable Multi-Tafsir Carousel */}
                <SwipeableTafsirCarousel
                  surahId={vSid}
                  verseNumber={v.verseNumber}
                  isExpanded={Boolean(expandedTafsirMap[v.verseKey])}
                  onToggleExpand={() =>
                    setExpandedTafsirMap((prev) => ({
                      ...prev,
                      [v.verseKey]: !prev[v.verseKey],
                    }))
                  }
                  activeEditionId={activeEditionId}
                  onSelectEdition={handleSelectEdition}
                  langFilter={langFilter}
                  onChangeLangFilter={handleChangeLangFilter}
                  strings={strings}
                  colors={colors}
                  hideCollapsedHeader
                />

                {/* 2. Expandable 3-Lens Tadabbur & Connections Panel */}
                <AyahThreeLensPanel
                  surahId={vSid}
                  verseNumber={v.verseNumber}
                  insight={insight}
                  isExpanded={Boolean(expandedLensMap[v.verseKey])}
                  onToggleExpand={() =>
                    setExpandedLensMap((prev) => ({
                      ...prev,
                      [v.verseKey]: !prev[v.verseKey],
                    }))
                  }
                  requestedLens={requestedLensMap[v.verseKey] ?? "all"}
                  onActiveLensChange={(nextLens) =>
                    setRequestedLensMap((prev) => ({
                      ...prev,
                      [v.verseKey]: nextLens,
                    }))
                  }
                  hideCollapsedHeader
                  strings={strings}
                  colors={colors}
                  onJumpToConnectedVerse={onJumpToConnectedVerse}
                />
              </article>

              {/* Quiet Single-Line Mushaf Page Marker (Zero mid-Wird popups or buttons!) */}
              {isEndOfMushafPage && !(isWirdStream && isVeryLastVerseInStream) && (
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  style={{
                    margin: "8px 0 14px",
                    padding: "7px 13px",
                    borderRadius: 999,
                    border: `1px solid ${colors.cardBorder}`,
                    background: colors.cardSurface,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    fontSize: 11.4,
                    color: colors.textSubtle,
                  }}
                >
                  <span style={{ fontWeight: 750, color: colors.textPrimary }}>
                    {isAr
                      ? `صفحة ${strings.formatNumber(v.page)} من 604 • الجزء ${strings.formatNumber(v.juz)}`
                      : `Page ${v.page} of 604 • Juz ${v.juz}`}
                  </span>

                  <span
                    style={{
                      fontWeight: 750,
                      color:
                        stepInWird !== null
                          ? colors.accentEmerald
                          : colors.textSubtle,
                    }}
                  >
                    {stepInWird !== null && totalWirdPages > 0
                      ? isAr
                        ? `${strings.formatNumber(stepInWird)} / ${strings.formatNumber(totalWirdPages)} من الورد`
                        : `${stepInWird} / ${totalWirdPages} of Wird`
                      : isAr
                        ? `الحزب ${strings.formatNumber(v.hizb)}`
                        : `Hizb ${v.hizb}`}
                  </span>
                </div>
              )}
            </React.Fragment>
          );
        })}

        {!isWirdStream && visibleLimit < verses.length && (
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
