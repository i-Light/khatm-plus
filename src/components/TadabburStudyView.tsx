import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useViewportTier } from "../lib/useViewportTier";
import type { ThemeColors } from "../data/themes";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { UiIcon } from "./UiIcons";
import type { AppStrings } from "../data/strings";
import { quranRepo, type VerseData } from "../data/quranRepository";
import {
  studyRepo,
  type AyahInsightEntry,
  type AyahInsightMeta,
  type SurahInsightsData,
  type SurahInsightsMetaData,
  type TafsirEditionMeta,
  type WbwSurahData,
  type WbwVerseData,
} from "../data/studyRepository";
import { SwipeableTafsirCarousel } from "./SwipeableTafsirCarousel";
import { AyahThreeLensPanel, type LensFilter } from "./AyahThreeLensPanel";
import { SurahIntroCard } from "./SurahIntroCard";
import {
  BismillahOrnamentBanner,
  QuranAyahEndGlyph,
  SurahOrnamentHeaderBanner,
  TajweedWordGlyph,
} from "./TajweedCanvasRenderer";
import { useWordAudioState, wordAudioService } from "../engine/wordAudioService";
import {
  classifyTilawaMistake,
  getMistakeCategoryPalette,
  getTilawaMistakeShortLabel,
} from "../engine/tilawaMistakeGuide";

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
  mistakeWordMap?: Record<string, string>;
  playingWbwWordKey?: string | null;
  strings: AppStrings;
  colors: ThemeColors;
  activeWirdSlot?: {
    label: string;
    basePageCount?: number;
    pages: number[];
    done: boolean;
    onToggleDone: () => void;
    onUndoExtraPage?: (page: number) => void;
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
  onStopKhatmAtAyah?: (surahId: number, verseNumber: number) => void;
  onFinishPageAt?: (page: number) => void;
  onTogglePageBookmark?: (page: number) => void;
  isPageBookmarked?: (page: number) => boolean;
  khatmStoppedAtVerseKey?: string | null;
  selectedSidebarVerseKey?: string | null;
  onOpenAyahInSidebar?: (verse: VerseData) => void;
  headerSlot?: React.ReactNode;
  footerSlot?: React.ReactNode;
}

const PREF_INLINE_WBW = "quran_study_inline_wbw_glosses";
const PREF_INLINE_EN = "quran_study_inline_en_meaning";

type ActiveAyahStudyTab = "tafsir" | "connections" | "prophetic" | "life";

interface AlignedTadabburWord {
  index: number;
  endIndex: number;
  text: string;
  arGloss: string;
  enGloss: string;
  glyphText?: string;
}

function buildAlignedVerseWords(
  v: VerseData,
  rawWords: Array<{ index: number; text: string; arGloss: string; enGloss: string }>
): AlignedTadabburWord[] {
  if (v.words.length === rawWords.length) {
    return rawWords.map((w, i) => ({
      ...w,
      endIndex: w.index,
      glyphText: v.words[i],
    }));
  }
  if (rawWords.length === v.words.length + 1 && rawWords.length >= 2) {
    let mergeAt = rawWords.findIndex(
      (w, idx) =>
        idx + 1 < rawWords.length &&
        (w.text.includes("إِل") ||
          (w.text.includes("بَع") && rawWords[idx + 1].text.includes("مَا")))
    );
    if (mergeAt < 0) mergeAt = rawWords.length - 2;
    const merged: AlignedTadabburWord[] = [];
    let gIdx = 0;
    for (let i = 0; i < rawWords.length; i++) {
      if (i === mergeAt) {
        const next = rawWords[i + 1];
        merged.push({
          index: rawWords[i].index,
          endIndex: next.index,
          text: `${rawWords[i].text} ${next.text}`,
          arGloss: [rawWords[i].arGloss, next.arGloss].filter(Boolean).join(" "),
          enGloss: [rawWords[i].enGloss, next.enGloss].filter(Boolean).join(" "),
          glyphText: v.words[gIdx],
        });
        gIdx += 1;
        i += 1;
      } else {
        merged.push({
          ...rawWords[i],
          endIndex: rawWords[i].index,
          glyphText: v.words[gIdx],
        });
        gIdx += 1;
      }
    }
    return merged;
  }
  return rawWords.map((w, i) => ({
    ...w,
    endIndex: w.index,
    glyphText: i < v.words.length ? v.words[i] : undefined,
  }));
}

interface TadabburVerseCardProps {
  v: VerseData;
  verseWbw: WbwVerseData | null;
  insight: AyahInsightEntry | null;
  insightMeta: AyahInsightMeta | null;
  isInsightLoading: boolean;
  activeTab: ActiveAyahStudyTab | null;
  isBookmarked: boolean;
  isVoiceActiveAyah: boolean;
  activeVoiceWordIndex: number | null;
  mistakeWordMap?: Record<string, string>;
  playingWordIndex: number | null;
  isThisAyahPlaying: boolean;
  pageFontReady: boolean;
  arabicFontSizePx: number;
  isTajweedEnabled: boolean;
  showInlineGlosses: boolean;
  showEnglishLine: boolean;
  activeEditionId: string;
  activeEditionMeta: TafsirEditionMeta;
  langFilter: "ar" | "en" | "all";
  strings: AppStrings;
  colors: ThemeColors;
  onToggleTab: (verseKey: string, surahId: number, tabId: ActiveAyahStudyTab) => void;
  onSelectEdition: (editionId: string) => void;
  onChangeLangFilter: (filter: "ar" | "en" | "all") => void;
  isKhatmStopVerse?: boolean;
  isDesktop?: boolean;
  isPinnedInSidebar?: boolean;
  onOpenAyahInSidebar?: (verse: VerseData) => void;
  onStopKhatmAtAyah?: (surahId: number, verseNumber: number) => void;
  onToggleBookmark: (surahId: number, verseNumber: number) => void;
  onWordTap: (payload: TadabburWordTapPayload) => void;
  onJumpToConnectedVerse: (
    targetSurahId: number,
    targetAyah: number,
    fromSurahId: number,
    fromAyah: number
  ) => void;
}

const TadabburVerseCard: React.FC<TadabburVerseCardProps> = React.memo(
  ({
    v,
    verseWbw,
    insight,
    insightMeta,
    isInsightLoading,
    activeTab,
    isBookmarked,
    isVoiceActiveAyah,
    activeVoiceWordIndex,
    mistakeWordMap,
    playingWordIndex,
    isThisAyahPlaying,
    pageFontReady,
    arabicFontSizePx,
    isTajweedEnabled,
    showInlineGlosses,
    showEnglishLine,
    activeEditionId,
    activeEditionMeta,
    langFilter,
    strings,
    colors,
    onToggleTab,
    onSelectEdition,
    onChangeLangFilter,
    isKhatmStopVerse = false,
    isDesktop = false,
    isPinnedInSidebar = false,
    onOpenAyahInSidebar,
    onStopKhatmAtAyah,
    onToggleBookmark,
    onWordTap,
    onJumpToConnectedVerse,
  }) => {
    const isAr = strings.isArabic;
    const vSid = v.surahId;

    const uthmaniWords = useMemo(() => {
      const rawUthmaniWords =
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
      return buildAlignedVerseWords(v, rawUthmaniWords);
    }, [v, verseWbw]);

    const topicAr = insight?.topic.topicAr ?? insightMeta?.t ?? "";
    const topicColor = insight?.topic.color ?? insightMeta?.c ?? "";
    const connCount = insight
      ? insight.connections.length
      : (insightMeta?.cc ?? 0);
    const hasSabab = insight
      ? Boolean(insight.prophetic.hasSabab)
      : insightMeta?.s === 1;
    const tadabburCount = insight
      ? (insight.lifeToday.reflectionsAr.length ?? 0) +
        (insight.lifeToday.directivesAr?.length ?? 0) +
        (insight.lifeToday.actionsAr.length ?? 0)
      : (insightMeta?.tc ?? 0);

    return (
      <article
        data-ayah={v.verseNumber}
        data-surah={vSid}
        data-page={v.page}
        data-verse-key={v.verseKey}
        style={{
          marginBottom: isDesktop ? 18 : 14,
          padding: isDesktop ? "20px 26px" : "13px 14px",
          borderRadius: isDesktop ? 20 : 16,
          background: colors.cardSurface,
          border: `1.5px solid ${
            isVoiceActiveAyah
              ? colors.accentEmerald
              : isPinnedInSidebar
                ? `${colors.accentGold}88`
                : colors.cardBorder
          }`,
          boxShadow: colors.isDark
            ? "0 4px 18px rgba(0, 0, 0, 0.24)"
            : "0 2px 12px rgba(0, 0, 0, 0.04)",
          contentVisibility:
            activeTab === null && !isVoiceActiveAyah ? "auto" : "visible",
          containIntrinsicSize: isDesktop ? "auto 250px" : "auto 210px",
        }}
      >
        {/* Clean Ayah Top Row (with Quran.com Verse Key Badge on Desktop) */}
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: isDesktop ? 12 : 6,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              minWidth: 0,
              flexWrap: "wrap",
            }}
          >
            {isDesktop && (
              <span
                className="tnum"
                style={{
                  padding: "3px 10px",
                  borderRadius: 9,
                  backgroundColor: `${colors.accentEmerald}18`,
                  border: `1px solid ${colors.accentEmerald}55`,
                  color: colors.accentEmerald,
                  fontSize: 12.2,
                  fontWeight: 850,
                  whiteSpace: "nowrap",
                }}
              >
                {vSid}:{v.verseNumber} • {isAr ? `ص ${v.page}` : `p.${v.page}`}
              </span>
            )}
            {topicAr && (
              <span
                dir="rtl"
                style={{
                  padding: isDesktop ? "3px 11px" : "2px 9px",
                  borderRadius: 999,
                  background: colors.pillBackground,
                  border: `1px solid ${topicColor || colors.pillBorder}`,
                  fontSize: isDesktop ? 11.8 : 11.1,
                  fontWeight: 650,
                  color: colors.textSubtle,
                  maxWidth: isDesktop ? 360 : 250,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {topicAr}
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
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
              title={
                isAr ? "استماع للآية كلمة بكلمة" : "Play verse word-by-word"
              }
              style={{
                padding: "4px 9px",
                borderRadius: 999,
                border: `1px solid ${
                  isThisAyahPlaying ? colors.accentEmerald : colors.pillBorder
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
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <UiIcon name={isThisAyahPlaying ? "stop" : "volume"} size={13} />
                <span>
                  {isThisAyahPlaying
                    ? isAr
                      ? "إيقاف"
                      : "Stop"
                    : isAr
                      ? "استماع"
                      : "Play"}
                </span>
              </span>
            </button>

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
                color: isBookmarked ? colors.accentGold : colors.textSubtle,
                fontSize: 11.8,
                fontWeight: 750,
                cursor: "pointer",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <UiIcon name="bookmark" size={12} filled={isBookmarked} />
                <span>
                  {isBookmarked
                    ? isAr
                      ? "محفوظة"
                      : "Saved"
                    : isAr
                      ? "علامة"
                      : "Mark"}
                </span>
              </span>
            </button>

            {isDesktop && onOpenAyahInSidebar && (
              <button
                type="button"
                onClick={() => onOpenAyahInSidebar(v)}
                className="qt-tap-btn"
                title={
                  isAr
                    ? "فتح تفسير وعدسات هذه الآية في الشريط الجانبي"
                    : "Open this verse's Tafsir & 3-Lens study in sidebar"
                }
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  border: `1px solid ${
                    isPinnedInSidebar ? colors.accentGold : colors.pillBorder
                  }`,
                  background: isPinnedInSidebar
                    ? `${colors.accentGold}24`
                    : colors.pillBackground,
                  color: isPinnedInSidebar
                    ? colors.accentGold
                    : colors.textSubtle,
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {isPinnedInSidebar
                  ? isAr
                    ? "◫ معروضة جانبياً"
                    : "◫ In Sidebar"
                  : isAr
                    ? "◫ لوحة جانبية"
                    : "◫ Sidebar"}
              </button>
            )}

            {onStopKhatmAtAyah && (
              <button
                type="button"
                onClick={() => onStopKhatmAtAyah(vSid, v.verseNumber)}
                className="qt-tap-btn"
                title={
                  isAr
                    ? "الوقوف عند هذه الآية في الختمة وتحديث الأوراد"
                    : "Stop Khatm here & update today's prayers"
                }
                style={{
                  padding: "4px 9px",
                  borderRadius: 999,
                  border: `1px solid ${
                    isKhatmStopVerse ? colors.accentEmerald : colors.pillBorder
                  }`,
                  background: isKhatmStopVerse
                    ? `${colors.accentEmerald}26`
                    : colors.pillBackground,
                  color: isKhatmStopVerse
                    ? colors.accentEmerald
                    : colors.textSubtle,
                  fontSize: 11.4,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <UiIcon name={isKhatmStopVerse ? "check" : "pin"} size={12} />
                  <span>
                    {isKhatmStopVerse
                      ? isAr
                        ? "موضع الختمة"
                        : "Khatm stop"
                      : isAr
                        ? "توقف هنا"
                        : "Stop here"}
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Tappable Arabic Verse Words */}
        <div
          dir="rtl"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-start",
            gap: showInlineGlosses
              ? isDesktop
                ? "12px 10px"
                : "8px 7px"
              : isDesktop
                ? "8px 11px"
                : "4px 6px",
            padding: isDesktop ? "8px 4px 12px" : "4px 2px 6px",
            textAlign: "right",
          }}
        >
          {uthmaniWords.map((w) => {
            const isTilawaWord =
              activeVoiceWordIndex !== null &&
              activeVoiceWordIndex >= w.index &&
              activeVoiceWordIndex <= w.endIndex;
            const isWbwPlaying =
              playingWordIndex !== null &&
              playingWordIndex >= w.index &&
              playingWordIndex <= w.endIndex;
            let wordMistakeClass: string | undefined;
            if (mistakeWordMap) {
              for (let idx = w.index; idx <= w.endIndex; idx++) {
                const hit = mistakeWordMap[`${vSid}:${v.verseNumber}:${idx}`];
                if (hit) {
                  wordMistakeClass = hit;
                  break;
                }
              }
            }
            const mistakeCat = wordMistakeClass
              ? classifyTilawaMistake(wordMistakeClass)
              : null;
            const mistakePalette = mistakeCat
              ? getMistakeCategoryPalette(mistakeCat)
              : null;
            const mistakeShort = wordMistakeClass
              ? getTilawaMistakeShortLabel(wordMistakeClass, isAr)
              : null;
            const gloss = isAr ? w.arGloss || w.enGloss : w.enGloss;

            return (
              <button
                key={w.index}
                type="button"
                data-voice-word-active={isTilawaWord ? "1" : undefined}
                data-voice-word-mistake={wordMistakeClass ?? undefined}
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
                  border: mistakePalette
                    ? `1.6px ${
                        mistakeCat === "tajweed" || mistakeCat === "pronunciation"
                          ? "dashed"
                          : "solid"
                      } ${mistakePalette.accentHex}`
                    : isWbwPlaying
                      ? `1.5px solid ${colors.accentGold}`
                      : isTilawaWord
                        ? `1.5px solid ${colors.accentEmerald}`
                        : showInlineGlosses
                          ? `1px solid ${colors.cardBorder}`
                          : "1.5px solid transparent",
                  background: mistakePalette
                    ? `rgba(${mistakePalette.accentRgb}, 0.16)`
                    : isWbwPlaying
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
                <TajweedWordGlyph
                  page={v.page}
                  glyphText={w.glyphText}
                  fallbackUthmani={w.text}
                  fontSizePx={arabicFontSizePx}
                  isDarkTheme={colors.isDark}
                  themeId={colors.themeId}
                  isTajweedEnabled={isTajweedEnabled}
                  fontLoaded={pageFontReady}
                  fallbackColor={colors.textPrimary}
                />
                {mistakeShort && mistakePalette && (
                  <span
                    dir={isAr ? "rtl" : "ltr"}
                    style={{
                      fontSize: 9.8,
                      fontWeight: 800,
                      lineHeight: 1.25,
                      color: mistakePalette.accentHex,
                      marginTop: 2,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {mistakeShort}
                  </span>
                )}
                {showInlineGlosses && gloss && (
                  <span
                    dir={isAr ? "rtl" : "ltr"}
                    style={{
                      fontSize: isDesktop ? 12 : 10.6,
                      lineHeight: 1.38,
                      color: colors.textSubtle,
                      maxWidth: isDesktop ? 156 : 112,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      marginTop: isDesktop ? 4 : 2,
                    }}
                  >
                    {gloss}
                  </span>
                )}
              </button>
            );
          })}

          {/* Authentic Quran.com QCF V4 / UthmanicHafs End-of-Ayah Glyph */}
          <span
            onClick={
              isDesktop && onOpenAyahInSidebar
                ? () => onOpenAyahInSidebar(v)
                : undefined
            }
            title={
              isDesktop
                ? isAr
                  ? "فتح التفسير في الشريط الجانبي"
                  : "Open Tafsir in sidebar"
                : undefined
            }
            style={{
              display: "inline-flex",
              alignItems: "center",
              padding: showInlineGlosses ? "5px 6px" : "2px 5px",
              borderRadius: 10,
              border: "1.5px solid transparent",
              cursor:
                isDesktop && onOpenAyahInSidebar ? "pointer" : undefined,
            }}
          >
            <QuranAyahEndGlyph
              page={v.page}
              endGlyph={v.endGlyph}
              verseNumber={v.verseNumber}
              fontSizePx={arabicFontSizePx}
              isDarkTheme={colors.isDark}
              themeId={colors.themeId}
              isTajweedEnabled={isTajweedEnabled}
              fontLoaded={pageFontReady}
              isHighlighted={isVoiceActiveAyah || isPinnedInSidebar}
              highlightColor={colors.accentEmerald}
              fallbackColor={colors.textPrimary}
            />
          </span>
        </div>

        {/* Optional English Meaning Line */}
        {showEnglishLine && verseWbw?.enTrans && (
          <div
            dir="ltr"
            style={{
              marginTop: isDesktop ? 10 : 6,
              padding: isDesktop ? "11px 14px" : "7px 10px",
              borderRadius: 12,
              background: colors.isDark
                ? "rgba(255, 255, 255, 0.025)"
                : "rgba(0, 0, 0, 0.018)",
              fontSize: isDesktop ? 15.8 : 13.6,
              lineHeight: isDesktop ? 1.72 : 1.62,
              color: colors.textPrimary,
              textAlign: "left",
            }}
          >
            {verseWbw.enTrans}
          </div>
        )}

        {/* Single Simple-Toggle Tab Bar */}
        <div
          dir={isAr ? "rtl" : "ltr"}
          className="qt-no-scrollbar"
          style={{
            marginTop: 8,
            paddingTop: 8,
            borderTop: `1px solid ${colors.cardBorder}`,
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={() => onToggleTab(v.verseKey, vSid, "tafsir")}
            className="qt-tap-btn"
            aria-pressed={activeTab === "tafsir"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "5px 11px",
              borderRadius: 999,
              fontSize: 11.6,
              fontWeight: activeTab === "tafsir" ? 800 : 700,
              backgroundColor:
                activeTab === "tafsir"
                  ? `${colors.accentEmerald}24`
                  : colors.pillBackground,
              border: `1px solid ${
                activeTab === "tafsir"
                  ? colors.accentEmerald
                  : colors.pillBorder
              }`,
              color:
                activeTab === "tafsir"
                  ? colors.accentEmerald
                  : colors.textPrimary,
            }}
          >
            <UiIcon name="book-marked" size={13} />
            <span>
              {isAr
                ? `التفسير (${activeEditionMeta.shortAr})`
                : `Tafsir (${activeEditionMeta.shortEn})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTab(v.verseKey, vSid, "connections")}
            className="qt-tap-btn"
            aria-pressed={activeTab === "connections"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "5px 10px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: activeTab === "connections" ? 800 : 650,
              backgroundColor:
                activeTab === "connections"
                  ? `${colors.accentEmerald}22`
                  : colors.pillBackground,
              border: `1px solid ${
                activeTab === "connections"
                  ? colors.accentEmerald
                  : colors.pillBorder
              }`,
              color:
                activeTab === "connections"
                  ? colors.accentEmerald
                  : colors.textPrimary,
            }}
          >
            <span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <UiIcon name="link" size={12} />
                <span>
                  {isAr
                    ? `${strings.formatNumber(connCount)} روابط`
                    : `${connCount} links`}
                </span>
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTab(v.verseKey, vSid, "prophetic")}
            className="qt-tap-btn"
            aria-pressed={activeTab === "prophetic"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "5px 10px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight:
                activeTab === "prophetic" || hasSabab ? 800 : 650,
              backgroundColor:
                activeTab === "prophetic"
                  ? `${colors.accentGold}28`
                  : hasSabab
                    ? `${colors.accentGold}18`
                    : colors.pillBackground,
              border: `1px solid ${
                activeTab === "prophetic"
                  ? colors.accentGold
                  : hasSabab
                    ? `${colors.accentGold}88`
                    : colors.pillBorder
              }`,
              color:
                hasSabab || activeTab === "prophetic"
                  ? colors.accentGold
                  : colors.textPrimary,
            }}
          >
            <span>
              {hasSabab
                ? isAr
                  ? "سبب نزول"
                  : "Sabab"
                : isAr
                  ? "التنزيل"
                  : "Revelation"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTab(v.verseKey, vSid, "life")}
            className="qt-tap-btn"
            aria-pressed={activeTab === "life"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "5px 10px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: activeTab === "life" ? 800 : 650,
              backgroundColor:
                activeTab === "life"
                  ? `${colors.accentEmerald}26`
                  : `${colors.accentEmerald}12`,
              border: `1px solid ${
                activeTab === "life"
                  ? colors.accentEmerald
                  : `${colors.accentEmerald}4D`
              }`,
              color: colors.accentEmerald,
            }}
          >
            <span>
              {isAr
                ? `تدبر${tadabburCount > 0 ? ` (${strings.formatNumber(tadabburCount)})` : ""}`
                : `Reflect${tadabburCount > 0 ? ` (${tadabburCount})` : ""}`}
            </span>
          </button>
        </div>

        {activeTab === "tafsir" && (
          <SwipeableTafsirCarousel
            surahId={vSid}
            verseNumber={v.verseNumber}
            isExpanded={true}
            onToggleExpand={() => onToggleTab(v.verseKey, vSid, "tafsir")}
            activeEditionId={activeEditionId}
            onSelectEdition={onSelectEdition}
            langFilter={langFilter}
            onChangeLangFilter={onChangeLangFilter}
            strings={strings}
            colors={colors}
            hideCollapsedHeader
          />
        )}

        {activeTab !== null && activeTab !== "tafsir" && (
          <AyahThreeLensPanel
            surahId={vSid}
            verseNumber={v.verseNumber}
            insight={insight}
            isLoading={isInsightLoading}
            isExpanded={true}
            onToggleExpand={() => onToggleTab(v.verseKey, vSid, activeTab)}
            requestedLens={activeTab as LensFilter}
            hideCollapsedHeader
            strings={strings}
            colors={colors}
            onJumpToConnectedVerse={onJumpToConnectedVerse}
          />
        )}
      </article>
    );
  }
);

export const TadabburStudyView: React.FC<TadabburStudyViewProps> = ({
  surahId,
  verses,
  initialVerse,
  isWirdStream = false,
  renderInlineSurahHeaders = false,
  externalScrollRef,
  containerWidth = 600,
  fontSizeSp,
  isTajweedEnabled,
  bookmarkedSet,
  bookmarkedKeySet,
  activeVoiceWordKey,
  activeVoiceSurah = null,
  activeVoiceAyah,
  mistakeWordMap,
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
  onStopKhatmAtAyah,
  onFinishPageAt,
  onTogglePageBookmark,
  isPageBookmarked,
  khatmStoppedAtVerseKey = null,
  selectedSidebarVerseKey = null,
  onOpenAyahInSidebar,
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
  const [insightsMetaMap, setInsightsMetaMap] = useState<
    Record<number, SurahInsightsMetaData>
  >({});
  const [loadingInsightsSurahs, setLoadingInsightsSurahs] = useState<
    Record<number, boolean>
  >({});

  const onToggleBookmarkRef = useRef(onToggleBookmark);
  onToggleBookmarkRef.current = onToggleBookmark;
  const onWordTapRef = useRef(onWordTap);
  onWordTapRef.current = onWordTap;
  const onJumpRef = useRef(onJumpToConnectedVerse);
  onJumpRef.current = onJumpToConnectedVerse;

  const stableToggleBookmark = useCallback(
    (sid: number, vid: number) => onToggleBookmarkRef.current(sid, vid),
    []
  );
  const stableWordTap = useCallback(
    (payload: TadabburWordTapPayload) => onWordTapRef.current(payload),
    []
  );
  const stableJumpToConnectedVerse = useCallback(
    (
      targetSurahId: number,
      targetAyah: number,
      fromSurahId: number,
      fromAyah: number
    ) => onJumpRef.current(targetSurahId, targetAyah, fromSurahId, fromAyah),
    []
  );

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
  const [activeVerseTabMap, setActiveVerseTabMap] = useState<
    Record<string, ActiveAyahStudyTab | null>
  >(() => ({ [initialTargetKey]: "tafsir" }));
  const [fontLoadTick, setFontLoadTick] = useState<number>(0);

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
    setActiveVerseTabMap((prev) => ({
      ...prev,
      [`${surahId}:${initialVerse}`]: prev[`${surahId}:${initialVerse}`] ?? "tafsir",
    }));
  }, [surahId, initialVerse, verses.length, isWirdStream]);

  // Automatically expand rendered Tadabbur cards ahead of live voice recitation
  useEffect(() => {
    if (isWirdStream || !activeVoiceAyah) return;
    if (
      (activeVoiceSurah === null || activeVoiceSurah === surahId) &&
      activeVoiceAyah + 10 > visibleLimit &&
      visibleLimit < verses.length
    ) {
      setVisibleLimit((prev) =>
        Math.min(verses.length, Math.max(prev + 24, activeVoiceAyah + 16))
      );
    }
  }, [
    isWirdStream,
    activeVoiceAyah,
    activeVoiceSurah,
    surahId,
    visibleLimit,
    verses.length,
  ]);

  const distinctSurahIds = useMemo(() => {
    const s = new Set<number>();
    s.add(surahId);
    for (const v of verses) s.add(v.surahId);
    return Array.from(s);
  }, [surahId, verses]);
  const distinctSurahKey = distinctSurahIds.join(",");

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      distinctSurahIds.map(async (sid) => {
        const meta = await studyRepo.loadSurahInsightsMeta(sid);
        return { sid, meta };
      })
    ).then((entries) => {
      if (cancelled) return;
      const nextMeta: Record<number, SurahInsightsMetaData> = {};
      for (const e of entries) {
        if (e.meta) nextMeta[e.sid] = e.meta;
      }
      if (Object.keys(nextMeta).length > 0) {
        setInsightsMetaMap((prev) => ({ ...prev, ...nextMeta }));
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distinctSurahKey]);

  useEffect(() => {
    if (!showInlineGlosses && !showEnglishLine) return;
    let cancelled = false;
    const missingIds = distinctSurahIds.filter((sid) => !wbwMap[sid]);
    if (missingIds.length === 0) return;
    Promise.all(
      missingIds.map(async (sid) => ({
        sid,
        wbw: await studyRepo.loadSurahWbw(sid),
      }))
    ).then((entries) => {
      if (cancelled) return;
      const nextWbw: Record<number, WbwSurahData> = {};
      for (const e of entries) {
        if (e.wbw) nextWbw[e.sid] = e.wbw;
      }
      if (Object.keys(nextWbw).length > 0) {
        setWbwMap((prev) => ({ ...prev, ...nextWbw }));
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distinctSurahKey, showInlineGlosses, showEnglishLine]);

  const ensureFullInsightsLoaded = useCallback(
    (sid: number) => {
      if (insightsMap[sid] || loadingInsightsSurahs[sid]) return;
      setLoadingInsightsSurahs((prev) => ({ ...prev, [sid]: true }));
      void studyRepo.loadSurahInsights(sid).then((ins) => {
        if (ins) {
          setInsightsMap((prev) => ({ ...prev, [sid]: ins }));
        }
        setLoadingInsightsSurahs((prev) => ({ ...prev, [sid]: false }));
      });
    },
    [insightsMap, loadingInsightsSurahs]
  );

  const activeVerseTabMapRef = useRef(activeVerseTabMap);
  activeVerseTabMapRef.current = activeVerseTabMap;

  const handleToggleVerseTab = useCallback(
    (verseKey: string, sid: number, tabId: ActiveAyahStudyTab) => {
      const willOpen =
        tabId !== "tafsir" && activeVerseTabMapRef.current[verseKey] !== tabId;
      setActiveVerseTabMap((prev) => ({
        ...prev,
        [verseKey]: prev[verseKey] === tabId ? null : tabId,
      }));
      if (willOpen) {
        ensureFullInsightsLoaded(sid);
      }
    },
    [ensureFullInsightsLoaded]
  );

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

  useEffect(() => {
    let cancelled = false;
    if (renderedVerses.length === 0) return;
    const missing =
      !quranRepo.readerAssetsLoaded ||
      renderedVerses.some((rv) => !quranRepo.isFontLoaded(rv.page));
    if (!missing) return;
    Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontsForVerses(renderedVerses),
    ]).then(() => {
      if (!cancelled) {
        setFontLoadTick((t) => t + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [renderedVerses]);
  void fontLoadTick;

  const scrollProbeRafRef = useRef<number | null>(null);
  const lastProbeMsRef = useRef<number>(0);
  const lastEmittedVerseRef = useRef<{ ayah: number; sid: number }>({
    ayah: initialVerse,
    sid: surahId,
  });

  useEffect(() => {
    lastEmittedVerseRef.current = { ayah: initialVerse, sid: surahId };
  }, [surahId, initialVerse]);

  useEffect(() => {
    return () => {
      if (scrollProbeRafRef.current !== null) {
        window.cancelAnimationFrame(scrollProbeRafRef.current);
      }
    };
  }, []);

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

      if (onCurrentVerseChange && scrollProbeRafRef.current === null) {
        scrollProbeRafRef.current = window.requestAnimationFrame(() => {
          scrollProbeRafRef.current = null;
          const targetEl = internalRef.current;
          if (!targetEl) return;
          lastProbeMsRef.current = performance.now();
          const cards = targetEl.querySelectorAll<HTMLElement>("[data-verse-key]");
          if (cards.length === 0) return;
          const probeY =
            targetEl.getBoundingClientRect().top +
            Math.min(220, targetEl.clientHeight * 0.34);
          let currentAyah = Number(cards[0].dataset.ayah) || initialVerse;
          let currentSid = Number(cards[0].dataset.surah) || surahId;
          for (let i = 0; i < cards.length; i++) {
            const rect = cards[i].getBoundingClientRect();
            const num = Number(cards[i].dataset.ayah);
            const sid = Number(cards[i].dataset.surah);
            if (rect.top <= probeY && Number.isInteger(num) && num > 0) {
              currentAyah = num;
              if (Number.isInteger(sid) && sid > 0) currentSid = sid;
            } else if (rect.top > probeY) {
              break;
            }
          }
          if (
            currentAyah !== lastEmittedVerseRef.current.ayah ||
            currentSid !== lastEmittedVerseRef.current.sid
          ) {
            lastEmittedVerseRef.current = { ayah: currentAyah, sid: currentSid };
            onCurrentVerseChange(currentAyah, currentSid);
          }
        });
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

  const { isDesktop, isWideDesktop } = useViewportTier();
  const arabicFontSizePx = Math.max(
    22,
    Math.min(
      isDesktop ? 62 : 40,
      Math.round(fontSizeSp * (isWideDesktop ? 1.36 : isDesktop ? 1.26 : 1.05))
    )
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
        overscrollBehaviorY: "contain",
        overflowAnchor: "none",
        padding: isDesktop ? "20px 32px 44px" : "10px 12px 24px",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <div style={{ width: "100%", maxWidth: isDesktop ? 1180 : 650, margin: "0 auto" }}>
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
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                {showInlineGlosses && <UiIcon name="check" size={12} />}
                <span>{isAr ? "معاني الكلمات تحت الآية" : "Word-by-word glosses"}</span>
              </span>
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
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                {showEnglishLine && <UiIcon name="check" size={12} />}
                <span>{isAr ? "ترجمة المعنى (EN)" : "English translation"}</span>
              </span>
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
          const metaSurah = insightsMetaMap[vSid] ?? null;
          const verseWbw = wbwSurah?.verses[String(v.verseNumber)] ?? null;
          const insight =
            insightsSurah?.verses[String(v.verseNumber)] ?? null;
          const insightMeta = metaSurah?.verses[String(v.verseNumber)] ?? null;
          const isBookmarked = bookmarkedKeySet
            ? bookmarkedKeySet.has(v.verseKey)
            : vSid === surahId && bookmarkedSet.has(v.verseNumber);
          const isVoiceActiveAyah =
            activeVoiceAyah === v.verseNumber &&
            (activeVoiceSurah === null || activeVoiceSurah === vSid);
          const ayahPrefix = `${vSid}:${v.verseNumber}:`;
          const activeVoiceWordIndex =
            isVoiceActiveAyah && activeVoiceWordKey?.startsWith(ayahPrefix)
              ? Number(activeVoiceWordKey.slice(ayahPrefix.length)) || null
              : null;
          const playingWordIndex =
            playingWbwWordKey?.startsWith(ayahPrefix)
              ? Number(playingWbwWordKey.slice(ayahPrefix.length)) || null
              : null;
          const isThisAyahPlaying =
            wordAudioState.isPlaying &&
            Boolean(wordAudioState.playingWordKey?.startsWith(ayahPrefix));

          const isNewSurahBlock =
            renderInlineSurahHeaders &&
            (idx === 0 || vSid !== renderedVerses[idx - 1].surahId);
          const showSurahStartHeader = isNewSurahBlock && v.verseNumber === 1;
          const showSurahContinuationLabel =
            isNewSurahBlock && v.verseNumber > 1;
          const pageFontReady =
            quranRepo.readerAssetsLoaded && quranRepo.isFontLoaded(v.page);

          const nextVerseInFullList = verses[idx + 1];
          const isEndOfMushafPage =
            !nextVerseInFullList || nextVerseInFullList.page !== v.page;
          const isVeryLastVerseInStream = idx === verses.length - 1;

          const wirdStepIdx = wirdPages.indexOf(v.page);
          const stepInWird = wirdStepIdx >= 0 ? wirdStepIdx + 1 : null;
          const totalWirdPages = wirdPages.length;
          const baseCount = activeWirdSlot?.basePageCount ?? totalWirdPages;
          const isFirstVerseOfExtraWirdPage =
            isWirdStream &&
            wirdStepIdx >= baseCount &&
            (idx === 0 || renderedVerses[idx - 1].page !== v.page);

          return (
            <React.Fragment key={`${v.verseKey}_p${v.page}_${idx}`}>
              {isFirstVerseOfExtraWirdPage && (
                <div
                  data-wird-page={v.page}
                  dir={isAr ? "rtl" : "ltr"}
                  style={{
                    margin: "8px 0 10px",
                    padding: "7px 12px",
                    borderRadius: 12,
                    backgroundColor: `${colors.accentGold}18`,
                    border: `1px solid ${colors.accentGold}66`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                    fontSize: 11.8,
                  }}
                >
                  <span style={{ fontWeight: FONT_WEIGHT.semibold, color: colors.accentGold }}>
                    {isAr
                      ? `صفحة إضافية • ص ${strings.formatNumber(v.page)}`
                      : `Extra page • p. ${v.page}`}
                  </span>
                  {activeWirdSlot?.onUndoExtraPage && (
                    <button
                      type="button"
                      onClick={() => activeWirdSlot.onUndoExtraPage?.(v.page)}
                      className="qt-tap-btn tnum"
                      style={{
                        padding: "3px 10px",
                        borderRadius: RADIUS.control,
                        backgroundColor: `${colors.semanticDanger}18`,
                        border: `1px solid ${colors.semanticDanger}66`,
                        color: colors.semanticDanger,
                        fontSize: 11.5,
                        fontWeight: FONT_WEIGHT.medium,
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <UiIcon name="undo" size={12} />
                      <span>
                        {isAr
                          ? `عدم احتساب ص ${strings.formatNumber(v.page)}`
                          : `Undo p. ${v.page}`}
                      </span>
                    </button>
                  )}
                </div>
              )}
              {showSurahStartHeader && (
                <div style={{ margin: idx === 0 ? "0 0 10px" : "20px 0 10px" }}>
                  <SurahOrnamentHeaderBanner
                    surah={vSurah}
                    availableWidthPx={isDesktop ? Math.min(960, containerWidth) : Math.min(620, containerWidth)}
                    isDarkTheme={colors.isDark}
                    themeId={colors.themeId}
                    onTap={() => {}}
                  />
                  <SurahIntroCard
                    surahId={vSid}
                    strings={strings}
                    colors={colors}
                    onJumpToAyah={(ay) =>
                      stableJumpToConnectedVerse(vSid, ay, vSid, v.verseNumber)
                    }
                    onNavigateToSurah={(targetSid) =>
                      stableJumpToConnectedVerse(targetSid, 1, vSid, v.verseNumber)
                    }
                    onJumpToVerse={(targetSid, targetAyah) =>
                      stableJumpToConnectedVerse(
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
                        availableWidthPx={isDesktop ? Math.min(960, containerWidth) : Math.min(620, containerWidth)}
                        isDarkTheme={colors.isDark}
                        themeId={colors.themeId}
                        isTajweedEnabled={isTajweedEnabled}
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
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <UiIcon name="compass" size={12} />
                          <span>{isAr ? "علاقات السورة" : "Surah map"}</span>
                        </span>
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
                        stableJumpToConnectedVerse(vSid, ay, vSid, v.verseNumber)
                      }
                      onNavigateToSurah={(targetSid) =>
                        stableJumpToConnectedVerse(
                          targetSid,
                          1,
                          vSid,
                          v.verseNumber
                        )
                      }
                      onJumpToVerse={(targetSid, targetAyah) =>
                        stableJumpToConnectedVerse(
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

              <TadabburVerseCard
                v={v}
                verseWbw={verseWbw}
                insight={insight}
                insightMeta={insightMeta}
                isInsightLoading={Boolean(loadingInsightsSurahs[vSid])}
                activeTab={activeVerseTabMap[v.verseKey] ?? null}
                isBookmarked={isBookmarked}
                isVoiceActiveAyah={isVoiceActiveAyah}
                activeVoiceWordIndex={activeVoiceWordIndex}
                mistakeWordMap={mistakeWordMap}
                playingWordIndex={playingWordIndex}
                isThisAyahPlaying={isThisAyahPlaying}
                pageFontReady={pageFontReady}
                arabicFontSizePx={arabicFontSizePx}
                isTajweedEnabled={isTajweedEnabled}
                showInlineGlosses={showInlineGlosses}
                showEnglishLine={showEnglishLine}
                activeEditionId={activeEditionId}
                activeEditionMeta={activeEditionMeta}
                langFilter={langFilter}
                strings={strings}
                colors={colors}
                onToggleTab={handleToggleVerseTab}
                onSelectEdition={handleSelectEdition}
                onChangeLangFilter={handleChangeLangFilter}
                isKhatmStopVerse={khatmStoppedAtVerseKey === v.verseKey}
                isDesktop={isDesktop}
                isPinnedInSidebar={selectedSidebarVerseKey === v.verseKey}
                onOpenAyahInSidebar={onOpenAyahInSidebar}
                onStopKhatmAtAyah={onStopKhatmAtAyah}
                onToggleBookmark={stableToggleBookmark}
                onWordTap={stableWordTap}
                onJumpToConnectedVerse={stableJumpToConnectedVerse}
              />

              {/* Mushaf Page Footer Marker with Per-Page Bookmark & 1-Tap Page Completion */}
              {isEndOfMushafPage && !(isWirdStream && isVeryLastVerseInStream) && (
                <div
                  dir={isAr ? "rtl" : "ltr"}
                  style={{
                    margin: "8px 0 14px",
                    padding: "7px 12px",
                    borderRadius: 16,
                    border: `1px solid ${colors.cardBorder}`,
                    background: colors.cardSurface,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                    fontSize: 11.4,
                    color: colors.textSubtle,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span style={{ fontWeight: 800, color: colors.textPrimary }}>
                      {isAr
                        ? `ص ${strings.formatNumber(v.page)} • ج ${strings.formatNumber(v.juz)}`
                        : `p. ${v.page} • Juz ${v.juz}`}
                    </span>
                    {stepInWird !== null && totalWirdPages > 0 && (
                      <span
                        style={{
                          fontWeight: 750,
                          color: colors.accentEmerald,
                        }}
                      >
                        ({strings.formatNumber(stepInWird)}/{strings.formatNumber(totalWirdPages)})
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {onTogglePageBookmark && (
                      <button
                        type="button"
                        onClick={() => onTogglePageBookmark(v.page)}
                        className="qt-tap-btn"
                        style={{
                          height: 28,
                          padding: "0 9px",
                          borderRadius: 999,
                          backgroundColor: isPageBookmarked?.(v.page)
                            ? `${colors.accentGold}24`
                            : colors.pillBackground,
                          border: `1px solid ${
                            isPageBookmarked?.(v.page)
                              ? colors.accentGold
                              : colors.pillBorder
                          }`,
                          color: isPageBookmarked?.(v.page)
                            ? colors.accentGold
                            : colors.textPrimary,
                          fontSize: 11.2,
                          fontWeight: 750,
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <UiIcon name="bookmark" size={12} filled={Boolean(isPageBookmarked?.(v.page))} />
                          <span>
                            {isPageBookmarked?.(v.page)
                              ? isAr
                                ? "محفوظة"
                                : "Saved"
                              : isAr
                                ? "علامة"
                                : "Mark"}
                          </span>
                        </span>
                      </button>
                    )}
                    {onFinishPageAt && (
                      <button
                        type="button"
                        onClick={() => onFinishPageAt(v.page)}
                        className="qt-tap-btn"
                        style={{
                          height: 28,
                          padding: "0 10px",
                          borderRadius: 999,
                          backgroundColor: `${colors.accentEmerald}1e`,
                          border: `1px solid ${colors.accentEmerald}77`,
                          color: colors.accentEmerald,
                          fontSize: 11.2,
                          fontWeight: 800,
                        }}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <UiIcon name="check" size={12} />
                          <span>{isAr ? "الاكتفاء هنا" : "Finish here"}</span>
                        </span>
                      </button>
                    )}
                  </div>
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
  docked?: boolean;
  isTajweedEnabled?: boolean;
  isBookmarked: boolean;
  playingWbwWordKey?: string | null;
  onToggleBookmark: () => void;
  onStopKhatmHere?: () => void;
  isKhatmStopHere?: boolean;
  onStepVerse?: (delta: -1 | 1) => void;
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
  docked = false,
  isTajweedEnabled = true,
  isBookmarked,
  playingWbwWordKey = null,
  onToggleBookmark,
  onStopKhatmHere,
  isKhatmStopHere = false,
  onStepVerse,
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
  const [sheetTab, setSheetTab] = useState<ActiveAyahStudyTab | null>("tafsir");
  const [sheetFontReady, setSheetFontReady] = useState<boolean>(false);
  const [insightsSurah, setInsightsSurah] =
    useState<SurahInsightsData | null>(null);
  const [wbwSurah, setWbwSurah] = useState<WbwSurahData | null>(null);

  useEffect(() => {
    if (!verse) return;
    let cancelled = false;
    setSheetTab("tafsir");
    setSheetFontReady(quranRepo.isFontLoaded(verse.page));
    Promise.all([
      studyRepo.loadSurahInsights(verse.surahId),
      studyRepo.loadSurahWbw(verse.surahId),
      quranRepo.ensureFontLoaded(verse.page),
    ]).then(([ins, wbw]) => {
      if (cancelled) return;
      setInsightsSurah(ins);
      setWbwSurah(wbw);
      setSheetFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [verse]);

  if (!verse) return null;

  const surahInfo = quranRepo.getSurah(verse.surahId);
  const insight = insightsSurah?.verses[String(verse.verseNumber)] ?? null;
  const verseWbw = wbwSurah?.verses[String(verse.verseNumber)] ?? null;

  const rawSheetWords =
    verseWbw && verseWbw.words.length > 0
      ? verseWbw.words.map((w) => ({ index: w.i, text: w.u, arGloss: w.ar, enGloss: w.en }))
      : verse.uthmaniText
          .split(/\s+/)
          .filter(Boolean)
          .map((w, idx) => ({ index: idx + 1, text: w, arGloss: "", enGloss: "" }));
  const words = buildAlignedVerseWords(verse, rawSheetWords);

  const sheetContent = (
      <div
        dir={isAr ? "rtl" : "ltr"}
        data-testid={docked ? "docked-ayah-study-panel" : "modal-ayah-study-panel"}
        onClick={(e) => {
          if (!docked) e.stopPropagation();
        }}
        className={docked ? undefined : "qt-responsive-sheet"}
        style={
          docked
            ? {
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                background: colors.background,
                overflow: "hidden",
              }
            : {
                width: "100%",
                maxWidth: 660,
                maxHeight: "86vh",
                display: "flex",
                flexDirection: "column",
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
                background: colors.background,
                border: `1px solid ${colors.cardBorder}`,
                boxShadow: "0 -10px 36px rgba(0, 0, 0, 0.42)",
                overflow: "hidden",
              }
        }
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
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            {docked && onStepVerse && (
              <div style={{ display: "inline-flex", gap: 4 }}>
                <button
                  type="button"
                  onClick={() => onStepVerse(-1)}
                  disabled={verse.verseNumber <= 1}
                  title={isAr ? "الآية السابقة" : "Previous Ayah"}
                  className="qt-tap-btn"
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontSize: 12,
                    fontWeight: 850,
                    opacity: verse.verseNumber <= 1 ? 0.35 : 1,
                  }}
                >
                  <UiIcon name="chevron-back" size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onStepVerse(1)}
                  disabled={verse.verseNumber >= surahInfo.versesCount}
                  title={isAr ? "الآية التالية" : "Next Ayah"}
                  className="qt-tap-btn"
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontSize: 12,
                    fontWeight: 850,
                    opacity: verse.verseNumber >= surahInfo.versesCount ? 0.35 : 1,
                  }}
                >
                  <UiIcon name="chevron-forward" size={14} />
                </button>
              </div>
            )}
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

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {onStopKhatmHere && (
              <button
                type="button"
                onClick={() => {
                  onStopKhatmHere();
                  onClose();
                }}
                className="qt-tap-btn"
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  border: `1px solid ${colors.accentEmerald}`,
                  background: isKhatmStopHere
                    ? colors.accentEmerald
                    : `${colors.accentEmerald}20`,
                  color: isKhatmStopHere ? "#FFFFFF" : colors.accentEmerald,
                  fontSize: 11.6,
                  fontWeight: 850,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <UiIcon name={isKhatmStopHere ? "check" : "pin"} size={12} />
                  <span>
                    {isKhatmStopHere
                      ? isAr
                        ? "موضع الختمة"
                        : "Khatm stop"
                      : isAr
                        ? "الوقوف هنا"
                        : "Stop here"}
                  </span>
                </span>
              </button>
            )}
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
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <UiIcon name="bookmark" size={12} filled={isBookmarked} />
                <span>
                  {isBookmarked
                    ? isAr
                      ? "محفوظة"
                      : "Saved"
                    : isAr
                    ? "حفظ علامة"
                    : "Bookmark"}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? "إغلاق" : "Close"}
              style={{
                width: 30,
                height: 30,
                borderRadius: RADIUS.control,
                border: `1px solid ${colors.pillBorder}`,
                backgroundColor: colors.pillBackground,
                color: colors.textSecondary,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <UiIcon name="close" size={14} />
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
                      cursor: "pointer",
                    }}
                  >
                    <TajweedWordGlyph
                      page={verse.page}
                      glyphText={w.glyphText}
                      fallbackUthmani={w.text}
                      fontSizePx={24}
                      isDarkTheme={colors.isDark}
                      themeId={colors.themeId}
                      isTajweedEnabled={isTajweedEnabled}
                      fontLoaded={sheetFontReady && quranRepo.isFontLoaded(verse.page)}
                      fallbackColor={colors.textPrimary}
                    />
                  </button>
                );
              })}
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "2px 4px",
                }}
              >
                <QuranAyahEndGlyph
                  page={verse.page}
                  endGlyph={verse.endGlyph}
                  verseNumber={verse.verseNumber}
                  fontSizePx={24}
                  isDarkTheme={colors.isDark}
                  themeId={colors.themeId}
                  isTajweedEnabled={isTajweedEnabled}
                  fontLoaded={sheetFontReady && quranRepo.isFontLoaded(verse.page)}
                  fallbackColor={colors.textPrimary}
                />
              </span>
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

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
              marginBottom: 4,
            }}
          >
            {(
              [
                { id: "tafsir" as const, label: isAr ? "التفسير" : "Tafsir" },
                {
                  id: "connections" as const,
                  label: isAr
                    ? `${strings.formatNumber(insight?.connections.length ?? 0)} روابط`
                    : `${insight?.connections.length ?? 0} links`,
                },
                {
                  id: "prophetic" as const,
                  label: insight?.prophetic.hasSabab
                    ? isAr
                      ? "سبب نزول"
                      : "Sabab"
                    : isAr
                      ? "التنزيل"
                      : "Revelation",
                },
                { id: "life" as const, label: isAr ? "التدبر" : "Reflect" },
              ]
            ).map((tb) => {
              const active = sheetTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setSheetTab((curr) => (curr === tb.id ? null : tb.id))}
                  className="qt-tap-btn"
                  style={{
                    padding: "5px 11px",
                    borderRadius: 999,
                    fontSize: 11.6,
                    fontWeight: active ? 800 : 700,
                    backgroundColor: active ? `${colors.accentEmerald}24` : colors.pillBackground,
                    border: `1px solid ${active ? colors.accentEmerald : colors.pillBorder}`,
                    color: active ? colors.accentEmerald : colors.textPrimary,
                  }}
                >
                  {tb.label}
                </button>
              );
            })}
          </div>

          {sheetTab === "tafsir" && (
            <SwipeableTafsirCarousel
              surahId={verse.surahId}
              verseNumber={verse.verseNumber}
              isExpanded={true}
              onToggleExpand={() => setSheetTab(null)}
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
              hideCollapsedHeader
            />
          )}

          {sheetTab !== null && sheetTab !== "tafsir" && (
            <AyahThreeLensPanel
              surahId={verse.surahId}
              verseNumber={verse.verseNumber}
              insight={insight}
              isExpanded={true}
              onToggleExpand={() => setSheetTab(null)}
              requestedLens={sheetTab as LensFilter}
              hideCollapsedHeader
              strings={strings}
              colors={colors}
              onJumpToConnectedVerse={(tSid, tAy, fSid, fAy) => {
                if (!docked) onClose();
                onJumpToConnectedVerse(tSid, tAy, fSid, fAy);
              }}
            />
          )}
        </div>
      </div>
  );

  if (docked) {
    return sheetContent;
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="qt-bottom-sheet-backdrop"
      onClick={onClose}
      style={{ zIndex: 68 }}
    >
      {sheetContent}
    </div>
  );
};
