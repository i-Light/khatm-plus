import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isEditableEventTarget, useViewportTier } from "../lib/useViewportTier";
import { quranRepo } from "../data/quranRepository";
import { MIN_DWELL_MS } from "../data/readingLog";
import type { BookmarkEntry, SurahInfo, VerseData } from "../data/quranRepository";
import type { AppLanguageCode, AppStrings } from "../data/strings";
import {
  APP_THEMES,
  getThemeColors,
  type AppThemeId,
  type ThemeColors,
} from "../data/themes";
import { tilawaEngine, useTilawaReaderState } from "../engine/tilawaWebEngine";
import type {
  TilawaAudioInputMode,
  TilawaListeningContext,
  TilawaPriorAyahRange,
  TilawaWordPosition,
} from "../engine/tilawaWebEngine";
import {
  describeTilawaMistake,
  getMistakeHighlightPriority,
} from "../engine/tilawaMistakeGuide";
import { getVerseRefWordCount } from "../engine/mushafWordMapper";
import {
  useMicLongPressHandlers,
  VoiceAudioSourceModal,
  VoiceModeIcon,
} from "./VoiceAudioSourceModal";
import { wrapMushafPage } from "../lib/prayers";
import {
  BismillahOrnamentBanner,
  buildCenteredSurahLines,
  type CenteredLineToken,
  type CenteredSurahLine,
  getMushafLineHeightPx,
  SurahOrnamentHeaderBanner,
  TajweedCenteredLineRow,
} from "./TajweedCanvasRenderer";
import { QuranComTajweedGuideChips } from "./QuranComTajweedGuideChips";
import { QuickJumpModal } from "./QuickJumpModal";
import { DesktopReaderNavSidebar } from "./DesktopReaderNavSidebar";
import {
  CheckCircleIcon,
  RubElHizbIcon,
  SlidersGearIcon,
  VoiceWaveIcon,
} from "./AppIcons";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { UiIcon, type UiIconName } from "./UiIcons";
import { studyRepo, type ReaderStudyMode } from "../data/studyRepository";
import { hasRenewedNiyyahToday } from "../data/niyyahRewardsData";
import { NiyyahRewardsModal, NiyyahSessionPill } from "./NiyyahRewardsModal";
import { SurahIntroCard } from "./SurahIntroCard";
import {
  AyahStudyBottomSheet,
  TadabburStudyView,
  type TadabburWordTapPayload,
} from "./TadabburStudyView";
import {
  WordInspectorSheet,
  type SelectedWordTarget,
} from "./WordInspectorSheet";
import {
  useWordAudioState,
  wordAudioService,
} from "../engine/wordAudioService";
import {
  getReciterById,
  useSheikhWordTrackingState,
} from "../engine/sheikhRecitationService";
import {
  formatFineRate,
  HeadphoneReciterIcon,
  SheikhRecitationMiniPlayer,
  SheikhRecitationSheet,
  SpeedAndListeningSheet,
} from "./SheikhRecitationSheet";
import { WirdEndUnlockFooter } from "./WirdEndUnlockFooter";
import { LiveVoiceEqualizer } from "./SacredIllustrationsAndVfx";
import { MorphingWirdProgressBar } from "./MorphingWirdProgressBar";

export interface ActiveWirdReaderSlot {
  slotKey: string;
  trackId?: "tilawa" | "tadabbur";
  label: string;
  basePageCount: number;
  pages: number[];
  extraCount: number;
  done: boolean;
  onToggleDone: (pagesOverride?: number[]) => void;
  onUnlockExtraPage: (nextPage: number) => void;
  onUndoExtraPage?: (pageToUndo: number) => void;
  onJumpPage: (page: number) => void;
  onDismiss: () => void;
}

interface ContinuousReaderScreenProps {
  surahId: number;
  initialVerse: number;
  requestedReaderMode?: ReaderStudyMode | null;
  requestedReaderModeNonce?: number;
  accidentalOpenUndo?: {
    label: string;
    onUndo: () => void;
    onDismiss: () => void;
  } | null;
  fontSizeSp: number;
  maxFontSize: number;
  onFontSizeChange: (size: number) => void;
  autoScrollSpeed: number;
  onAutoScrollSpeedChange: (speed: number) => void;
  strings: AppStrings;
  colors: ThemeColors;
  currentTheme: AppThemeId;
  onThemeSelect: (theme: AppThemeId) => void;
  currentLanguage: AppLanguageCode;
  onLanguageSelect: (lang: AppLanguageCode) => void;
  isTajweedEnabled: boolean;
  onTajweedEnabledChange: (enabled: boolean) => void;
  bookmarks: BookmarkEntry[];
  onToggleBookmark: (surahId: number, verseNumber: number) => boolean;
  onNavigateToSurah: (surahId: number, initialVerse: number) => void;
  onOpenPage: (page: number) => void;
  onSaveReadingPosition: (surahId: number, verseNumber: number) => void;
  onBackToHome: () => void;
  onOpenSettings: () => void;
  voiceFollowEnabled: boolean;
  onVoiceFollowChange: (enabled: boolean) => void;
  voiceMistakesEnabled: boolean;
  onVoiceMistakesChange: (enabled: boolean) => void;
  voiceHighlightOpacity: number;
  voiceVibrateEnabled: boolean;
  onVoiceVibrateChange: (enabled: boolean) => void;
  voiceVibrateStrength: number;
  onVibrateAlert: (strength: number) => void;
  onShowToast: (msg: string) => void;
  activeWirdSlot?: ActiveWirdReaderSlot | null;
  pagesReadToday: number;
  dailyPagesGoal: number;
  onLogFreeWirdPages: (track?: "tilawa" | "tadabbur") => void;
  onStopKhatmAtAyah: (surahId: number, verseNumber: number) => void;
  onFinishPageAt: (page: number) => void;
  khatmStoppedAtVerseKey?: string | null;
}

interface LineStreamItem {
  kind: "line";
  id: string;
  topPx: number;
  heightPx: number;
  line: CenteredSurahLine;
}

interface PageDividerStreamItem {
  kind: "page-divider";
  id: string;
  topPx: number;
  heightPx: number;
  page: number;
  juz: number;
  hizb: number;
}

type VirtualStreamItem = LineStreamItem | PageDividerStreamItem;

const PAGE_DIVIDER_QUIET_H = 58;
const EMPTY_WIRD_PAGES: number[] = [];

// Official 8-rule Quran.com QCF V4 Tajweed chips are rendered via <QuranComTajweedGuideChips />

interface WirdSurahRun {
  surahId: number;
  surah: SurahInfo;
  verses: VerseData[];
  startsAtVerse1: boolean;
  lines: CenteredSurahLine[];
}

interface WirdPageBlock {
  page: number;
  juz: number;
  hizb: number;
  stepIndex: number; // 1-based index in effective wird pages
  isExtraPage: boolean;
  fontLoaded: boolean;
  runs: WirdSurahRun[];
}

interface WirdPageBlockViewProps {
  block: WirdPageBlock;
  blockIdx: number;
  prevBlockPage: number | null;
  totalWirdPages: number;
  wirdLabel: string;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  containerWidth: number;
  fontSizeSp: number;
  lineHeightPx: number;
  selectedVerseKey: string | null;
  bookmarkedSet: Set<number>;
  bookmarkedKeySet: Set<string>;
  isTajweedEnabled: boolean;
  activeVoiceKey: string | null;
  activeInspectedWordKey: string | null;
  mistakeWordMap: Record<string, string>;
  voiceHighlightOpacity: number;
  strings: AppStrings;
  colors: ThemeColors;
  onSingleTap: () => void;
  onWordTap: (token: CenteredLineToken) => void;
  onAyahNumberTap: (verse: VerseData) => void;
  onLongPressVerse: (verse: VerseData) => void;
  onJumpToAyah: (surahId: number, ayah: number) => void;
  onJumpWithReturn: (
    targetSurahId: number,
    targetAyah: number,
    fromSurahId: number,
    fromAyah: number
  ) => void;
  isPageBookmarked: boolean;
  onTogglePageBookmark: (page: number) => void;
  onFinishPageAt: (page: number) => void;
  onUndoExtraPage?: (pageToUndo: number) => void;
}

const WirdPageBlockView: React.FC<WirdPageBlockViewProps> = React.memo(
  ({
    block,
    blockIdx,
    prevBlockPage,
    totalWirdPages: _totalWirdPages,
    wirdLabel: _wirdLabel,
    scrollContainerRef,
    containerWidth,
    fontSizeSp,
    lineHeightPx,
    selectedVerseKey,
    bookmarkedSet,
    bookmarkedKeySet,
    isTajweedEnabled,
    activeVoiceKey,
    activeInspectedWordKey,
    mistakeWordMap,
    voiceHighlightOpacity,
    strings,
    colors,
    onSingleTap,
    onWordTap,
    onAyahNumberTap,
    onLongPressVerse,
    onJumpToAyah,
    onJumpWithReturn,
    isPageBookmarked,
    onTogglePageBookmark,
    onFinishPageAt,
    onUndoExtraPage,
  }) => {
    const isAr = strings.isArabic;
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const [isNearViewport, setIsNearViewport] = useState<boolean>(
      () => typeof IntersectionObserver === "undefined" || blockIdx < 2
    );

    const blockHasActiveVoice = useMemo(() => {
      if (!activeVoiceKey) return false;
      const parts = activeVoiceKey.split(":");
      const vSid = Number(parts[0]);
      const vAy = Number(parts[1]);
      if (!vSid || !vAy) return false;
      return block.runs.some(
        (r) =>
          r.surahId === vSid &&
          r.verses.some((v) => v.verseNumber === vAy)
      );
    }, [activeVoiceKey, block.runs]);

    const shouldRenderLines = isNearViewport || blockHasActiveVoice;

    useEffect(() => {
      if (typeof IntersectionObserver === "undefined") return;
      const el = wrapperRef.current;
      if (!el) return;
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            setIsNearViewport(entry.isIntersecting);
          }
        },
        {
          root: scrollContainerRef.current,
          rootMargin: "900px 0px",
        }
      );
      observer.observe(el);
      return () => observer.disconnect();
    }, [scrollContainerRef, block.page]);

    return (
      <div
        ref={wrapperRef}
        data-wird-page={block.page}
        style={{
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Per-Page Header Strip with Bookmark Toggle on Every Page */}
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            margin: "2px auto 10px",
            width: "100%",
            maxWidth: "100%",
            padding: "6px 14px",
            borderRadius: 999,
            backgroundColor: `${colors.cardSurface}cc`,
            border: `1px solid ${colors.cardBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            fontSize: 11.4,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: colors.textSubtle,
              fontWeight: 750,
            }}
          >
            <span style={{ color: colors.accentGold, display: "inline-flex" }}>
              <RubElHizbIcon size={13} />
            </span>
            <span className="tnum" style={{ color: colors.textPrimary }}>
              {isAr
                ? `ص ${strings.formatNumber(block.page)}`
                : `Page ${block.page}`}
            </span>
            <span>•</span>
            <span className="tnum">
              {isAr
                ? `الجزء ${strings.formatNumber(block.juz)}`
                : `Juz ${block.juz}`}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            {prevBlockPage !== null && (
              <button
                type="button"
                onClick={() => onFinishPageAt(prevBlockPage)}
                className="qt-tap-btn tnum"
                style={{
                  height: 26,
                  padding: "0 10px",
                  borderRadius: 999,
                  backgroundColor: `${colors.accentEmerald}1e`,
                  border: `1px solid ${colors.accentEmerald}77`,
                  color: colors.accentEmerald,
                  fontSize: 11,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <UiIcon name="check" size={12} />
                <span>{isAr ? "الاكتفاء هنا" : "Finish here"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onTogglePageBookmark(block.page)}
              className="qt-tap-btn"
              aria-label={
                isAr
                  ? `حفظ علامة صفحة ${strings.formatNumber(block.page)}`
                  : `Bookmark Page ${block.page}`
              }
              style={{
                height: 26,
                padding: "0 9px",
                borderRadius: 999,
                backgroundColor: isPageBookmarked
                  ? `${colors.accentGold}24`
                  : colors.pillBackground,
                border: `1px solid ${
                  isPageBookmarked ? colors.accentGold : colors.pillBorder
                }`,
                color: isPageBookmarked ? colors.accentGold : colors.textSubtle,
                fontSize: 11,
                fontWeight: 800,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <UiIcon name="bookmark" size={12} filled={isPageBookmarked} />
              <span>{isAr ? "علامة" : "Mark"}</span>
            </button>
          </div>
        </div>

        {block.isExtraPage && (
          <div
            dir={isAr ? "rtl" : "ltr"}
            style={{
              margin: "4px auto 10px",
              width: "100%",
              maxWidth: "100%",
              padding: "7px 13px",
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
                ? `صفحة إضافية • ص ${strings.formatNumber(block.page)}`
                : `Extra page • p. ${block.page}`}
            </span>
            {onUndoExtraPage && (
              <button
                type="button"
                onClick={() => onUndoExtraPage(block.page)}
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
                    ? `عدم احتساب ص ${strings.formatNumber(block.page)}`
                    : `Undo p. ${block.page}`}
                </span>
              </button>
            )}
          </div>
        )}
        {!block.fontLoaded ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              minHeight: 280,
              padding: "48px 0",
            }}
          >
            <div className="qt-spinner" />
          </div>
        ) : (
          block.runs.map((run, runIdx) => {
            const showMidSurahLead =
              blockIdx === 0 && runIdx === 0 && !run.startsAtVerse1;
            return (
              <div
                key={`run_${block.page}_s${run.surahId}_${runIdx}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {run.startsAtVerse1 && (
                  <div
                    style={{
                      marginTop: blockIdx === 0 && runIdx === 0 ? 4 : 16,
                    }}
                  >
                    <SurahOrnamentHeaderBanner
                      surah={run.surah}
                      availableWidthPx={containerWidth}
                      isDarkTheme={colors.isDark}
                      themeId={colors.themeId}
                      onTap={onSingleTap}
                    />
                    <SurahIntroCard
                      surahId={run.surahId}
                      strings={strings}
                      colors={colors}
                      compactMode={true}
                      onJumpToAyah={(ay) => onJumpToAyah(run.surahId, ay)}
                      onNavigateToSurah={(targetSid) =>
                        onJumpWithReturn(targetSid, 1, run.surahId, 1)
                      }
                      onJumpToVerse={(targetSid, targetAy) =>
                        onJumpWithReturn(targetSid, targetAy, run.surahId, 1)
                      }
                    />
                    {run.surahId !== 1 && run.surahId !== 9 ? (
                      <div
                        style={{
                          paddingTop: 8,
                          paddingBottom: 14,
                        }}
                      >
                        <BismillahOrnamentBanner
                          surahId={run.surahId}
                          availableWidthPx={containerWidth}
                          isDarkTheme={colors.isDark}
                          themeId={colors.themeId}
                          isTajweedEnabled={isTajweedEnabled}
                          onTap={onSingleTap}
                        />
                      </div>
                    ) : (
                      <div style={{ height: 10 }} />
                    )}
                  </div>
                )}

                {showMidSurahLead && (
                  <div style={{ marginBottom: 6 }}>
                    <SurahIntroCard
                      surahId={run.surahId}
                      strings={strings}
                      colors={colors}
                      compactMode={true}
                      onJumpToAyah={(ay) => onJumpToAyah(run.surahId, ay)}
                      onNavigateToSurah={(targetSid) =>
                        onJumpWithReturn(
                          targetSid,
                          1,
                          run.surahId,
                          run.verses[0]?.verseNumber ?? 1
                        )
                      }
                      onJumpToVerse={(targetSid, targetAy) =>
                        onJumpWithReturn(
                          targetSid,
                          targetAy,
                          run.surahId,
                          run.verses[0]?.verseNumber ?? 1
                        )
                      }
                    />
                  </div>
                )}

                {!shouldRenderLines ? (
                  <div
                    data-surah-id={run.surahId}
                    data-first-ayah={run.verses[0]?.verseNumber ?? 1}
                    style={{
                      width: "100%",
                      height: run.lines.length * lineHeightPx,
                    }}
                  />
                ) : (
                  run.lines.map((ln) => {
                    const verseTagList = `|${Array.from(
                      new Set(
                        ln.tokens.map(
                          (t) => `${t.verse.surahId}:${t.verse.verseNumber}`
                        )
                      )
                    ).join("|")}|`;
                    const wordKeyTagList = `|${ln.tokens
                      .filter((t) => !t.isAyahEnd && t.wordIndex > 0)
                      .flatMap((t) =>
                        t.extraWordKey ? [t.wordKey, t.extraWordKey] : [t.wordKey]
                      )
                      .join("|")}|`;
                    return (
                      <div
                        key={`wline_${block.page}_s${run.surahId}_${ln.lineIndex}`}
                        data-mushaf-line="1"
                        data-surah-id={run.surahId}
                        data-first-ayah={ln.firstVerseNumber}
                        data-line-verses={verseTagList}
                        data-line-word-keys={wordKeyTagList}
                        style={{
                          width: "100%",
                          height: lineHeightPx,
                        }}
                      >
                        <TajweedCenteredLineRow
                          line={ln}
                          widthPx={containerWidth}
                          fontSizePx={fontSizeSp}
                          selectedVerseKey={selectedVerseKey}
                          bookmarkedVerseNums={bookmarkedSet}
                          bookmarkedVerseKeys={bookmarkedKeySet}
                          isDarkTheme={colors.isDark}
                          themeId={colors.themeId}
                          isTajweedEnabled={isTajweedEnabled}
                          activeVoiceWordKey={activeVoiceKey}
                          activeInspectedWordKey={activeInspectedWordKey}
                          mistakeWordKeys={mistakeWordMap}
                          voiceHighlightOpacity={voiceHighlightOpacity}
                          onSingleTapEmptyOrWord={onSingleTap}
                          onWordTap={onWordTap}
                          onAyahNumberTap={onAyahNumberTap}
                          onLongPressVerse={onLongPressVerse}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            );
          })
        )}

      </div>
    );
  }
);

function findFirstStreamItemIndex(
  items: VirtualStreamItem[],
  minY: number
): number {
  let lo = 0;
  let hi = items.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const item = items[mid];
    if (item.topPx + item.heightPx >= minY) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return ans;
}

function findLineIndexAtY(
  lineTopOffsets: number[],
  lineHeightPx: number,
  relY: number
): number {
  if (lineTopOffsets.length === 0) return 0;
  let lo = 0;
  let hi = lineTopOffsets.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (lineTopOffsets[mid] <= relY) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (
    best + 1 < lineTopOffsets.length &&
    relY > lineTopOffsets[best] + lineHeightPx
  ) {
    return best + 1;
  }
  return best;
}

export const ContinuousReaderScreen: React.FC<ContinuousReaderScreenProps> = ({
  surahId,
  initialVerse,
  requestedReaderMode = null,
  requestedReaderModeNonce = 0,
  accidentalOpenUndo = null,
  fontSizeSp,
  maxFontSize,
  onFontSizeChange,
  autoScrollSpeed,
  onAutoScrollSpeedChange,
  strings,
  colors,
  currentTheme,
  onThemeSelect,
  currentLanguage,
  onLanguageSelect,
  isTajweedEnabled,
  onTajweedEnabledChange,
  bookmarks,
  onToggleBookmark,
  onNavigateToSurah,
  onOpenPage,
  onSaveReadingPosition,
  onBackToHome,
  onOpenSettings,
  voiceFollowEnabled,
  onVoiceFollowChange,
  voiceMistakesEnabled,
  onVoiceMistakesChange,
  voiceHighlightOpacity,
  voiceVibrateEnabled,
  onVoiceVibrateChange,
  voiceVibrateStrength,
  onVibrateAlert,
  onShowToast,
  activeWirdSlot,
  pagesReadToday,
  dailyPagesGoal,
  onLogFreeWirdPages,
  onStopKhatmAtAyah,
  onFinishPageAt,
  khatmStoppedAtVerseKey = null,
}) => {
  const tilawaState = useTilawaReaderState();
  const wordAudioState = useWordAudioState();
  const isAr = strings.isArabic;

  const isWirdStream = Boolean(
    activeWirdSlot && activeWirdSlot.pages.length > 0
  );
  const wirdPages = activeWirdSlot?.pages ?? EMPTY_WIRD_PAGES;
  const wirdPagesKey = wirdPages.join(",");
  const nextPeekPage =
    wirdPages.length > 0
      ? wrapMushafPage(wirdPages[wirdPages.length - 1] + 1)
      : 1;

  const surah = useMemo(() => quranRepo.getSurah(surahId), [surahId]);
  const verses = useMemo(() => quranRepo.getVersesForSurah(surahId), [surahId]);
  const wirdVerses = useMemo(
    () => (isWirdStream ? quranRepo.getVersesForPages(wirdPages) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isWirdStream, wirdPagesKey]
  );
  const peekVerses = useMemo(
    () => (isWirdStream ? quranRepo.getVersesForPage(nextPeekPage) : []),
    [isWirdStream, nextPeekPage]
  );
  const activeStreamVerses = isWirdStream ? wirdVerses : verses;
  const hasBismillah = surahId !== 1 && surahId !== 9;

  const initialAnchorPage = useMemo(() => {
    if (isWirdStream && wirdPages.length > 0) return wirdPages[0];
    const found = verses.find((v) => v.verseNumber === initialVerse) ?? verses[0];
    return found?.page ?? surah.startPage;
  }, [isWirdStream, wirdPages, verses, initialVerse, surah.startPage]);

  const bookmarkedSet = useMemo(() => {
    const s = new Set<number>();
    for (const b of bookmarks) {
      if (b.surahId === surahId) s.add(b.verseNumber);
    }
    return s;
  }, [bookmarks, surahId]);

  const bookmarkedKeySet = useMemo(() => {
    const s = new Set<string>();
    for (const b of bookmarks) {
      s.add(`${b.surahId}:${b.verseNumber}`);
    }
    return s;
  }, [bookmarks]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tadabburScrollRef = useRef<HTMLDivElement | null>(null);
  const contentWrapperRef = useRef<HTMLDivElement | null>(null);
  const mushafHeaderRef = useRef<HTMLDivElement | null>(null);
  const [measuredHeaderHeight, setMeasuredHeaderHeight] = useState<number>(0);

  // Free-Surah progressive chunking (for 286-ayah single-Surah browsing)
  const totalChunks = verses.length > 35 ? 5 : 1;
  const getChunkForVerse = useCallback(
    (verseNum: number) => {
      if (totalChunks <= 1 || verses.length === 0) return 1;
      const chunkSize = Math.ceil(verses.length / totalChunks);
      return Math.max(1, Math.min(totalChunks, Math.ceil(verseNum / chunkSize)));
    },
    [totalChunks, verses.length]
  );

  const [requestedChunks, setRequestedChunks] = useState<number>(() =>
    getChunkForVerse(initialVerse)
  );
  const [readyState, setReadyState] = useState<{
    surahId: number;
    chunks: number;
  }>({
    surahId: 0,
    chunks: 0,
  });
  const [isLoadingMoreChunk, setIsLoadingMoreChunk] = useState(false);
  const [wirdFontTick, setWirdFontTick] = useState(0);
  const [readerAssetsReady, setReaderAssetsReady] = useState<boolean>(
    () => quranRepo.readerAssetsLoaded
  );
  const pendingJumpVerseRef = useRef<number | null>(null);

  const { isDesktop, isDesktopInspector, isWideDesktop } = useViewportTier();
  const desktopMushafScale = isWideDesktop ? 1.38 : isDesktop ? 1.28 : 1;
  const effectiveMushafFontPx = Math.round(fontSizeSp * desktopMushafScale);
  const [desktopNavOpen, setDesktopNavOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = localStorage.getItem("quran_desktop_nav_sidebar_open");
      if (saved !== null) return saved === "true";
    } catch {
      // ignore
    }
    return window.innerWidth >= 1240;
  });
  const [navFocusSearchNonce, setNavFocusSearchNonce] = useState<number>(0);
  const [desktopRightTab, setDesktopRightTab] = useState<
    "study" | "sheikh" | "speed" | "settings" | "niyyah" | null
  >(null);
  const [containerWidth, setContainerWidth] = useState<number>(
    typeof window !== "undefined" ? Math.max(240, window.innerWidth - 24) : 600
  );
  const [containerHeight, setContainerHeight] = useState<number>(
    typeof window !== "undefined" ? window.innerHeight : 800
  );
  const [scrollTop, setScrollTop] = useState(0);

  const [readerMode, setReaderMode] = useState<ReaderStudyMode>(() =>
    requestedReaderMode ?? studyRepo.getReaderStudyMode()
  );

  useEffect(() => {
    if (requestedReaderMode) {
      setReaderMode(requestedReaderMode);
    }
  }, [requestedReaderMode, requestedReaderModeNonce]);
  const [studyJumpTarget, setStudyJumpTarget] = useState<{
    surahId: number;
    verseNumber: number;
  }>({ surahId, verseNumber: initialVerse });

  const [inspectedWord, setInspectedWord] = useState<SelectedWordTarget | null>(
    null
  );
  const [showNiyyahModal, setShowNiyyahModal] = useState<boolean>(false);
  const [niyyahRenewedInSession, setNiyyahRenewedInSession] = useState<boolean>(
    () => hasRenewedNiyyahToday()
  );
  const lastAutoShownWirdRef = useRef<string>("");
  const [returnOrigin, setReturnOrigin] = useState<{
    surahId: number;
    verseNumber: number;
  } | null>(null);

  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [selectedVerse, setSelectedVerse] = useState<VerseData | null>(null);
  const selectedVerseRef = useRef<VerseData | null>(null);
  selectedVerseRef.current = selectedVerse;
  const [showQuickJumpModal, setShowQuickJumpModal] = useState(false);
  const [showVoiceSourceModal, setShowVoiceSourceModal] = useState(false);
  const [autoScrollActive, setAutoScrollActive] = useState(false);

  const [currentReadingSurahId, setCurrentReadingSurahId] =
    useState<number>(surahId);
  const [currentReadingVerseNumber, setCurrentReadingVerseNumber] =
    useState<number>(initialVerse);
  const [visibleMushafPage, setVisibleMushafPage] = useState<number | null>(null);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof document === "undefined") return false;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  });

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      setIsFullscreen(
        Boolean(doc.fullscreenElement || doc.webkitFullscreenElement)
      );
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void>;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
        return;
      }
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else {
        onShowToast(strings.fullscreenIosHint);
      }
    } catch {
      onShowToast(strings.fullscreenIosHint);
    }
  }, [onShowToast, strings.fullscreenIosHint]);

  const sheikhState = useSheikhWordTrackingState();
  const [showSheikhSheet, setShowSheikhSheet] = useState(false);
  const [showSpeedSheet, setShowSpeedSheet] = useState(false);

  // Voice tracking refs & state
  const lastVoiceScrolledLineRef = useRef(-1);
  const lastVoiceTargetScrollYRef = useRef<number>(-1);
  const lastVoiceScrollIssuedAtRef = useRef<number>(0);
  const lastAutoUnlockedPageRef = useRef<number>(-1);
  const lastLockedPosRef = useRef<TilawaWordPosition | null>(null);
  const vibratedMistakeIdsRef = useRef<Set<string>>(new Set());
  const lastVibrateMsRef = useRef(0);
  const confirmedAyahsRef = useRef<Set<number>>(new Set());
  const isFreeSurahLockedRef = useRef(false);

  // Fast-scroll / skimming & verified-reading Khatm guard state
  const lastScrollSampleRef = useRef<{ y: number; ms: number }>({
    y: 0,
    ms: 0,
  });
  const lastTadabburEmitSampleRef = useRef<{ ayah: number; ms: number }>({
    ayah: initialVerse,
    ms: 0,
  });
  const lastFastScrollMsRef = useRef<number>(0);
  const hadFastJumpBeforeDwellRef = useRef<boolean>(false);
  const pageDwellMsMapRef = useRef<Map<number, number>>(new Map());
  const [verifiedReadPages, setVerifiedReadPages] = useState<number[]>([]);

  const markPageVerifiedRead = useCallback((pg: number) => {
    if (!Number.isInteger(pg) || pg < 1 || pg > 604) return;
    setVerifiedReadPages((prev) => (prev.includes(pg) ? prev : [...prev, pg]));
  }, []);

  const initialScrollDoneRef = useRef(false);
  const prevFontSizeRef = useRef(effectiveMushafFontPx);
  const prevWidthRef = useRef(containerWidth);
  const isLayoutTransitioningRef = useRef(false);

  const buildListeningContext = useCallback(
    (
      overrideSid?: number,
      overrideAyah?: number,
      preserveFreeJump?: boolean
    ): TilawaListeningContext => {
      const targetSid = overrideSid ?? currentReadingSurahId ?? surahId;
      const targetAy = Math.max(
        1,
        overrideAyah ?? currentReadingVerseNumber ?? initialVerse
      );

      if (isWirdStream && wirdVerses.length > 0) {
        // Include peekVerses unconditionally if same Surah (keeps startMemorization!), or if already on the final Surah of the Wird
        const lastWirdSurahId = wirdVerses[wirdVerses.length - 1]!.surahId;
        const includePeek =
          peekVerses.length > 0 &&
          (peekVerses.every((pv) => pv.surahId === lastWirdSurahId) ||
            targetSid === lastWirdSurahId);
        const combined = includePeek
          ? [...wirdVerses, ...peekVerses]
          : wirdVerses;
        const allowedSet = new Set<number>();
        const rangesBySurah = new Map<
          number,
          { minAy: number; maxAy: number }
        >();
        for (const v of combined) {
          allowedSet.add(v.surahId);
          const cur = rangesBySurah.get(v.surahId);
          if (!cur) {
            rangesBySurah.set(v.surahId, {
              minAy: v.verseNumber,
              maxAy: v.verseNumber,
            });
          } else {
            cur.minAy = Math.min(cur.minAy, v.verseNumber);
            cur.maxAy = Math.max(cur.maxAy, v.verseNumber);
          }
        }
        const priorRanges: TilawaPriorAyahRange[] = Array.from(
          rangesBySurah.entries()
        ).map(([sid, b]) => ({
          from: { surah: sid, ayah: b.minAy },
          to: { surah: sid, ayah: b.maxAy },
        }));
        const activeSurahRange = rangesBySurah.get(targetSid);

        return {
          surahId: targetSid,
          anchorAyah: targetAy,
          fromAyah: activeSurahRange ? activeSurahRange.minAy : undefined,
          toAyah: activeSurahRange ? activeSurahRange.maxAy : undefined,
          allowedSurahs: preserveFreeJump ? null : Array.from(allowedSet),
          priorRanges,
          allowFreeJump: Boolean(preserveFreeJump),
        };
      }

      // Single Surah mode: bias full Surah in priorRange + exact visible ayah as prior; include next Surah when auto-next is on.
      const sInfo = quranRepo.getSurah(targetSid);
      const sVerses = quranRepo.getVersesForSurah(targetSid);
      const maxAyah =
        sVerses[sVerses.length - 1]?.verseNumber ?? sInfo.versesCount;
      const includeNextSurah =
        !preserveFreeJump &&
        targetSid < 114 &&
        quranRepo.isAutoNextSurahEnabled();
      const allowedSurahs = preserveFreeJump
        ? null
        : includeNextSurah
          ? [targetSid, targetSid + 1]
          : [targetSid];
      const priorRanges: TilawaPriorAyahRange[] = [
        {
          from: { surah: targetSid, ayah: 1 },
          to: { surah: targetSid, ayah: maxAyah },
        },
      ];
      if (includeNextSurah) {
        const nextInfo = quranRepo.getSurah(targetSid + 1);
        priorRanges.push({
          from: { surah: targetSid + 1, ayah: 1 },
          to: {
            surah: targetSid + 1,
            ayah: Math.min(6, Math.max(1, nextInfo.versesCount)),
          },
        });
      }

      return {
        surahId: targetSid,
        anchorAyah: Math.max(1, Math.min(maxAyah, targetAy)),
        fromAyah: Math.max(1, Math.min(maxAyah, targetAy)),
        toAyah: maxAyah,
        allowedSurahs,
        priorRanges,
        allowFreeJump: Boolean(preserveFreeJump),
      };
    },
    [
      currentReadingSurahId,
      currentReadingVerseNumber,
      surahId,
      initialVerse,
      isWirdStream,
      wirdVerses,
      peekVerses,
    ]
  );

  // Reset per-navigation scroll & seamlessly retarget active voice session WITHOUT closing mic!
  useEffect(() => {
    setSelectedVerse(null);
    setInspectedWord(null);
    setShowDisplayMenu(false);
    setShowSpeedSheet(false);
    setAutoScrollActive(false);
    setCurrentReadingSurahId(surahId);
    setCurrentReadingVerseNumber(initialVerse);
    setVisibleMushafPage(null);
    setStudyJumpTarget({ surahId, verseNumber: initialVerse });
    setRequestedChunks(getChunkForVerse(initialVerse));
    pendingJumpVerseRef.current = null;
    initialScrollDoneRef.current = false;
    lastVoiceScrolledLineRef.current = -1;
    lastVoiceTargetScrollYRef.current = -1;
    lastLockedPosRef.current = null;
    vibratedMistakeIdsRef.current.clear();
    confirmedAyahsRef.current.clear();
    isFreeSurahLockedRef.current = false;

    if (tilawaState.isListening || tilawaState.isInitializing) {
      tilawaEngine.retargetListening(
        buildListeningContext(surahId, initialVerse, tilawaState.isFreeMode)
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surahId, initialVerse]);

  // Keep multi-Surah Wird + nextPeekPage context updated in live voice tracker when pages unlock
  useEffect(() => {
    if (!isWirdStream) return;
    if (tilawaState.isListening || tilawaState.isInitializing) {
      tilawaEngine.retargetListening(
        buildListeningContext(
          currentReadingSurahId,
          currentReadingVerseNumber,
          tilawaState.isFreeMode
        )
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWirdStream, wirdPagesKey, nextPeekPage]);

  // Prevent sudden jump-to-bottom when opening a Wird slot or unlocking a new Extra Page!
  const prevWirdSlotKeyRef = useRef<string | null>(
    activeWirdSlot?.slotKey ?? null
  );
  const prevWirdPagesRef = useRef<number[]>(wirdPages);

  useEffect(() => {
    const currKey = activeWirdSlot?.slotKey ?? null;
    const prevKey = prevWirdSlotKeyRef.current;
    const prevPages = prevWirdPagesRef.current;
    prevWirdSlotKeyRef.current = currKey;
    prevWirdPagesRef.current = wirdPages;

    if (!isWirdStream || wirdPages.length === 0) return;

    // 1. Brand-new Wird slot opened -> resume at exact mid-page stop Ayah if provided, else top!
    if (currKey !== prevKey) {
      lastAutoUnlockedPageRef.current = -1;
      pageDwellMsMapRef.current.clear();
      setVerifiedReadPages([]);
      const firstWirdVerse = wirdVerses[0];
      if (
        firstWirdVerse &&
        (surahId !== firstWirdVerse.surahId ||
          initialVerse !== firstWirdVerse.verseNumber)
      ) {
        window.setTimeout(() => {
          const row = scrollContainerRef.current?.querySelector<HTMLElement>(
            `[data-line-verses*="|${surahId}:${initialVerse}|"]`
          );
          if (row) {
            row.scrollIntoView({ behavior: "auto", block: "start" });
          } else {
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: "auto" });
          }
        }, 45);
      } else {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: "auto" });
        tadabburScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }

    // 2. Newly unlocked extra page appended -> frame the FIRST line of that newly opened page, NEVER its bottom!
    if (
      wirdPages.length === prevPages.length + 1 &&
      prevPages.length > 0 &&
      wirdPages[0] === prevPages[0]
    ) {
      const newlyOpenedPage = wirdPages[wirdPages.length - 1];
      const alignToFirstLineOfNewPage = () => {
        const container =
          readerMode === "tadabbur"
            ? tadabburScrollRef.current
            : scrollContainerRef.current;
        if (!container) return;
        const pageEl =
          container.querySelector<HTMLElement>(
            `[data-wird-page="${newlyOpenedPage}"]`
          ) ??
          container.querySelector<HTMLElement>(
            `[data-page="${newlyOpenedPage}"]`
          );
        if (!pageEl) return;
        const cRect = container.getBoundingClientRect();
        const pRect = pageEl.getBoundingClientRect();
        const delta = pRect.top - cRect.top;
        const desiredTop = Math.max(0, container.scrollTop + delta - 14);
        // If browser scroll-anchoring ever pulled scroll PAST the top of the new page (delta < 0), snap immediately to first line!
        container.scrollTo({
          top: desiredTop,
          behavior: delta < 0 || Math.abs(delta) > container.clientHeight ? "auto" : "smooth",
        });
      };
      alignToFirstLineOfNewPage();
      window.requestAnimationFrame(() => {
        alignToFirstLineOfNewPage();
      });
    }
  }, [isWirdStream, activeWirdSlot?.slotKey, wirdPages, readerMode]);

  // Preload all fonts for Wird pages + next 2 peek pages at once when in Wird Stream Mode
  useEffect(() => {
    if (!isWirdStream || wirdPages.length === 0) return;
    let cancelled = false;
    Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontsForPages([
        ...wirdPages,
        nextPeekPage,
        wrapMushafPage(nextPeekPage + 1),
      ]),
    ]).then(() => {
      if (!cancelled) {
        setReaderAssetsReady(true);
        setWirdFontTick((t) => t + 1);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWirdStream, wirdPagesKey, nextPeekPage]);

  // Load page fonts for progressive chunks in Free Surah Mode
  useEffect(() => {
    if (isWirdStream) return;
    let cancelled = false;
    const chunkSize = Math.ceil(verses.length / totalChunks);
    const targetCount = Math.min(verses.length, requestedChunks * chunkSize);
    const slice = verses.slice(0, targetCount);

    const alreadyHasSome =
      readyState.surahId === surahId && readyState.chunks > 0;
    if (alreadyHasSome && requestedChunks > readyState.chunks) {
      setIsLoadingMoreChunk(true);
    }

    Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontsForVerses(slice),
    ]).then(() => {
      if (!cancelled) {
        setReaderAssetsReady(true);
        setReadyState({ surahId, chunks: requestedChunks });
        setIsLoadingMoreChunk(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isWirdStream, surahId, verses, requestedChunks, totalChunks]);

  // Auto-open Niyyah reminder once per new Wird session when user enabled auto-remind
  useEffect(() => {
    const sessionKey = activeWirdSlot
      ? `wird:${activeWirdSlot.slotKey}`
      : "";
    if (
      sessionKey &&
      lastAutoShownWirdRef.current !== sessionKey &&
      studyRepo.getAutoShowNiyyahOnWird()
    ) {
      lastAutoShownWirdRef.current = sessionKey;
      if (isDesktop) {
        setDesktopRightTab("niyyah");
      } else {
        setShowNiyyahModal(true);
      }
    }
  }, [activeWirdSlot, isDesktop]);

  // Measure container width, height & dynamic Mushaf header height reactively
  useEffect(() => {
    const updateDims = () => {
      if (scrollContainerRef.current) {
        setContainerHeight(scrollContainerRef.current.clientHeight);
      }
      if (contentWrapperRef.current) {
        setContainerWidth(Math.max(240, contentWrapperRef.current.clientWidth));
      } else if (tadabburScrollRef.current) {
        setContainerWidth(
          Math.min(1180, Math.max(240, tadabburScrollRef.current.clientWidth - 48))
        );
      } else {
        setContainerWidth(
          Math.min(1100, Math.max(240, window.innerWidth - 24))
        );
      }
      if (mushafHeaderRef.current) {
        setMeasuredHeaderHeight(mushafHeaderRef.current.offsetHeight);
      }
    };
    updateDims();
    const ro = new ResizeObserver(updateDims);
    if (scrollContainerRef.current) ro.observe(scrollContainerRef.current);
    if (contentWrapperRef.current) ro.observe(contentWrapperRef.current);
    if (tadabburScrollRef.current) ro.observe(tadabburScrollRef.current);
    if (mushafHeaderRef.current) ro.observe(mushafHeaderRef.current);
    window.addEventListener("resize", updateDims);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateDims);
    };
  }, [readerMode, surahId, isWirdStream, desktopNavOpen, desktopRightTab]);

  const baseWirdCount = activeWirdSlot?.basePageCount ?? wirdPages.length;
  const wirdBaseFontsReady = useMemo(() => {
    void wirdFontTick;
    if (!isWirdStream || !readerAssetsReady || wirdPages.length === 0) return false;
    const baseSlice = wirdPages.slice(0, Math.max(1, baseWirdCount));
    return baseSlice.every((pg) => quranRepo.isFontLoaded(pg));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWirdStream, readerAssetsReady, wirdPagesKey, baseWirdCount, wirdFontTick]);

  const wirdFontsReady = useMemo(() => {
    void wirdFontTick;
    if (!isWirdStream || !readerAssetsReady || wirdPages.length === 0) return false;
    return wirdPages.every((pg) => quranRepo.isFontLoaded(pg));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWirdStream, readerAssetsReady, wirdPagesKey, wirdFontTick]);

  const wirdPageRunsCacheRef = useRef<Map<string, WirdSurahRun[]>>(new Map());

  // Build continuous Multi-Surah Wird Page Blocks for Mushaf Mode
  // Cache per-page runs so unlocking an extra page never recomputes prior pages!
  const wirdPageBlocks: WirdPageBlock[] = useMemo(() => {
    void wirdFontTick;
    if (!isWirdStream || !wirdBaseFontsReady || containerWidth <= 0) return [];
    const baseCount = activeWirdSlot?.basePageCount ?? wirdPages.length;
    const cache = wirdPageRunsCacheRef.current;

    return wirdPages.map((pg, idx) => {
      const pgFontLoaded = quranRepo.isFontLoaded(pg);
      let runs: WirdSurahRun[] = [];
      if (pgFontLoaded) {
        const cacheKey = `${pg}:${effectiveMushafFontPx}:${containerWidth}`;
        const cachedRuns = cache.get(cacheKey);
        if (cachedRuns) {
          runs = cachedRuns;
        } else {
          const pgVerses = quranRepo.getVersesForPage(pg);
          let runStart = 0;
          while (runStart < pgVerses.length) {
            const sid = pgVerses[runStart].surahId;
            let runEnd = runStart + 1;
            while (runEnd < pgVerses.length && pgVerses[runEnd].surahId === sid) {
              runEnd++;
            }
            const slice = pgVerses.slice(runStart, runEnd);
            runs.push({
              surahId: sid,
              surah: quranRepo.getSurah(sid),
              verses: slice,
              startsAtVerse1: slice[0]?.verseNumber === 1,
              lines: buildCenteredSurahLines(slice, effectiveMushafFontPx, containerWidth),
            });
            runStart = runEnd;
          }
          if (cache.size >= 64) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
          }
          cache.set(cacheKey, runs);
        }
      }
      const firstV = quranRepo.getVersesForPage(pg)[0];
      return {
        page: pg,
        juz: firstV?.juz ?? 1,
        hizb: firstV?.hizb ?? 1,
        stepIndex: idx + 1,
        isExtraPage: idx >= baseCount,
        fontLoaded: pgFontLoaded,
        runs,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isWirdStream,
    wirdBaseFontsReady,
    wirdFontTick,
    wirdPagesKey,
    activeWirdSlot?.basePageCount,
    effectiveMushafFontPx,
    containerWidth,
  ]);

  const readyChunks = readyState.surahId === surahId ? readyState.chunks : 0;
  const fontsReady = isWirdStream ? wirdFontsReady : (readerAssetsReady && readyChunks > 0);

  const loadedVerses = useMemo(() => {
    if (isWirdStream || !fontsReady) return [];
    if (readyChunks >= totalChunks) return verses;
    const chunkSize = Math.ceil(verses.length / totalChunks);
    return verses.slice(0, Math.min(verses.length, readyChunks * chunkSize));
  }, [isWirdStream, fontsReady, readyChunks, totalChunks, verses]);

  const centeredLines = useMemo(() => {
    if (
      isWirdStream ||
      !fontsReady ||
      containerWidth <= 0 ||
      loadedVerses.length === 0
    ) {
      return [];
    }
    return buildCenteredSurahLines(loadedVerses, effectiveMushafFontPx, containerWidth);
  }, [isWirdStream, fontsReady, loadedVerses, effectiveMushafFontPx, containerWidth]);

  const lineHeightPx = getMushafLineHeightPx(effectiveMushafFontPx);

  // Free Surah Mode virtualized stream with quiet non-interrupting page markers
  const streamData = useMemo(() => {
    const items: VirtualStreamItem[] = [];
    const lineTopOffsets: number[] = new Array(centeredLines.length);
    let cursorY = 0;
    const allChunksLoaded = readyChunks >= totalChunks;

    for (let idx = 0; idx < centeredLines.length; idx++) {
      const line = centeredLines[idx];
      lineTopOffsets[idx] = cursorY;
      items.push({
        kind: "line",
        id: `line_${surahId}_${line.lineIndex}`,
        topPx: cursorY,
        heightPx: lineHeightPx,
        line,
      });
      cursorY += lineHeightPx;

      const isPageTransition =
        idx < centeredLines.length - 1 &&
        centeredLines[idx + 1].page !== line.page;
      const isTrueEndOfSurah =
        idx === centeredLines.length - 1 && allChunksLoaded;

      if (isPageTransition || isTrueEndOfSurah) {
        items.push({
          kind: "page-divider",
          id: `pgdiv_${surahId}_p${line.page}_l${line.lineIndex}`,
          topPx: cursorY,
          heightPx: PAGE_DIVIDER_QUIET_H,
          page: line.page,
          juz: line.juz,
          hizb: line.hizb,
        });
        cursorY += PAGE_DIVIDER_QUIET_H;
      }
    }

    return {
      items,
      lineTopOffsets,
      totalStreamHeight: cursorY,
    };
  }, [centeredLines, lineHeightPx, readyChunks, totalChunks, surahId]);

  const estimatedHeaderHeightPx = useMemo(() => {
    const maxFrameWidthPx = Math.min(490, containerWidth * 0.96);
    const targetWidthPx = Math.min(
      maxFrameWidthPx,
      Math.max(200, containerWidth - 8)
    );
    const surahH = Math.ceil(
      (targetWidthPx / (8256 / 2500)) * (1026 / 2500) + 32
    );
    const extraStudyCardsH = 210;

    if (!hasBismillah) return surahH + extraStudyCardsH + 20;
    const maxBisW = Math.min(
      Math.min(440, containerWidth * 0.88),
      Math.max(180, containerWidth - 12)
    );
    const effSize = maxBisW / 11.2056;
    const bisH = Math.ceil(effSize * ((3174 + 483) / 2500) + 36) + 38;
    return surahH + extraStudyCardsH + bisH;
  }, [containerWidth, hasBismillah]);

  const headerHeightPx =
    measuredHeaderHeight > 40 ? measuredHeaderHeight : estimatedHeaderHeightPx;

  const scrollToLineIndex = useCallback(
    (lineIdx: number, behavior: ScrollBehavior = "auto", topFraction = 0.36) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      if (lineIdx <= 0 && topFraction >= 0.33) {
        el.scrollTo({ top: 0, behavior });
        return;
      }
      const lineOffset =
        streamData.lineTopOffsets[
          Math.max(0, Math.min(streamData.lineTopOffsets.length - 1, lineIdx))
        ] ?? lineIdx * lineHeightPx;
      const lineTop = headerHeightPx + lineOffset;
      const desiredTop = Math.max(0, lineTop - containerHeight * topFraction);
      el.scrollTo({ top: desiredTop, behavior });
    },
    [headerHeightPx, streamData.lineTopOffsets, lineHeightPx, containerHeight]
  );

  // Execute pending Quick Jump in Free Surah Mode
  useEffect(() => {
    if (isWirdStream) return;
    const targetV = pendingJumpVerseRef.current;
    if (targetV === null || centeredLines.length === 0) return;
    const idx = centeredLines.findIndex((l) =>
      l.tokens.some((t) => t.verse.verseNumber === targetV)
    );
    if (idx >= 0) {
      pendingJumpVerseRef.current = null;
      scrollToLineIndex(idx, "smooth", 0.12);
    }
  }, [isWirdStream, centeredLines, scrollToLineIndex]);

  // Initial scroll in Free Surah Mode (always lands at top / first line of target verse, never bottom)
  useEffect(() => {
    if (isWirdStream) return;
    if (!initialScrollDoneRef.current && centeredLines.length > 0) {
      initialScrollDoneRef.current = true;
      setCurrentReadingVerseNumber(initialVerse);
      if (initialVerse > 1) {
        const targetIdx = centeredLines.findIndex((l) =>
          l.tokens.some((t) => t.verse.verseNumber === initialVerse)
        );
        scrollToLineIndex(Math.max(0, targetIdx), "auto", 0.08);
      } else {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: "auto" });
      }
    }
  }, [isWirdStream, centeredLines, initialVerse, scrollToLineIndex]);

  // Maintain exact Ayah centered when font size or viewport width changes in Free Surah Mode
  useEffect(() => {
    if (isWirdStream) return;
    const fontChanged = prevFontSizeRef.current !== effectiveMushafFontPx;
    const widthChanged = Math.abs(prevWidthRef.current - containerWidth) > 8;
    if ((fontChanged || widthChanged) && centeredLines.length > 0) {
      prevFontSizeRef.current = effectiveMushafFontPx;
      prevWidthRef.current = containerWidth;
      isLayoutTransitioningRef.current = true;

      const verseToRestore = currentReadingVerseNumber;
      const targetIdx =
        verseToRestore <= 1
          ? 0
          : Math.max(
              0,
              centeredLines.findIndex((l) =>
                l.tokens.some((t) => t.verse.verseNumber === verseToRestore)
              )
            );
      scrollToLineIndex(targetIdx, "auto", 0.36);

      const t = window.setTimeout(() => {
        isLayoutTransitioningRef.current = false;
      }, 220);
      return () => window.clearTimeout(t);
    }
  }, [
    isWirdStream,
    effectiveMushafFontPx,
    containerWidth,
    centeredLines,
    currentReadingVerseNumber,
    scrollToLineIndex,
  ]);

  // Calm, skim-guarded persist of last read position (fast scrolling to search never overwrites lastRead!)
  useEffect(() => {
    const sinceFastScroll = Date.now() - lastFastScrollMsRef.current;
    const delayMs = tilawaState.isListening
      ? 350
      : sinceFastScroll < 2500
        ? 4500
        : 2400;
    const t = window.setTimeout(() => {
      if (
        !isLayoutTransitioningRef.current &&
        Date.now() - lastFastScrollMsRef.current >= 2200
      ) {
        onSaveReadingPosition(currentReadingSurahId, currentReadingVerseNumber);
      }
    }, delayMs);
    return () => window.clearTimeout(t);
  }, [
    currentReadingSurahId,
    currentReadingVerseNumber,
    tilawaState.isListening,
    onSaveReadingPosition,
  ]);

  // Reading history tracking (skim-guarded: fast scrolling never bridges or back-fills skipped verses!)
  const voiceActive = tilawaState.isListening;
  const userActedRef = useRef<boolean>(!tilawaState.isListening);
  const [userActedSinceVoice, setUserActedSinceVoice] = useState<boolean>(
    userActedRef.current
  );
  const markUserActed = useCallback(() => {
    if (!userActedRef.current) {
      userActedRef.current = true;
      setUserActedSinceVoice(true);
    }
  }, []);
  useEffect(() => {
    if (voiceActive) {
      userActedRef.current = false;
      setUserActedSinceVoice(false);
    }
  }, [voiceActive]);
  useEffect(() => {
    if (autoScrollActive) markUserActed();
  }, [autoScrollActive, markUserActed]);

  const topVerseRef = useRef<number | null>(null);
  const INTENTIONAL_READING_DWELL_MS = Math.max(MIN_DWELL_MS, 6200);
  useEffect(() => {
    if (voiceActive || !userActedSinceVoice) return;
    const t = window.setTimeout(() => {
      if (
        !isLayoutTransitioningRef.current &&
        Date.now() - lastFastScrollMsRef.current >= 4500
      ) {
        const allowContinuity = !hadFastJumpBeforeDwellRef.current;
        hadFastJumpBeforeDwellRef.current = false;
        quranRepo.recordReading(
          currentReadingSurahId,
          currentReadingVerseNumber,
          topVerseRef.current,
          allowContinuity
        );
      }
    }, INTENTIONAL_READING_DWELL_MS);
    return () => window.clearTimeout(t);
  }, [
    currentReadingSurahId,
    currentReadingVerseNumber,
    voiceActive,
    userActedSinceVoice,
    INTENTIONAL_READING_DWELL_MS,
  ]);

  const voiceAyah = tilawaState.activeWord?.ayah ?? 0;
  const voiceSurah = tilawaState.activeWord?.surah ?? 0;
  useEffect(() => {
    if (
      !voiceActive ||
      tilawaState.trackingState !== "locked" ||
      voiceSurah < 1 ||
      voiceAyah < 1
    )
      return;
    quranRepo.recordReading(voiceSurah, voiceAyah);
    const vFound = quranRepo
      .getVersesForSurah(voiceSurah)
      .find((v) => v.verseNumber === voiceAyah);
    if (vFound) {
      markPageVerifiedRead(vFound.page);
    }
  }, [
    voiceActive,
    tilawaState.trackingState,
    voiceSurah,
    voiceAyah,
    markPageVerifiedRead,
  ]);

  // Smooth 60/120fps auto-scroll loop (works in both Mushaf and Tadabbur modes!)
  useEffect(() => {
    if (!autoScrollActive) return;
    let rafId = 0;
    let lastTs = 0;
    let subPixelAcc = 0;

    const tick = (ts: number) => {
      const el =
        readerMode === "tadabbur"
          ? tadabburScrollRef.current
          : scrollContainerRef.current;
      if (el && lastTs > 0) {
        const dt = Math.min(0.1, (ts - lastTs) / 1000);
        subPixelAcc += autoScrollSpeed * 38 * dt;
        if (subPixelAcc >= 1) {
          const step = Math.floor(subPixelAcc);
          subPixelAcc -= step;
          el.scrollTop += step;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
            setAutoScrollActive(false);
            return;
          }
        }
      }
      lastTs = ts;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoScrollActive, autoScrollSpeed, readerMode]);

  const triggerAlertVibrationIfEnabled = useCallback(() => {
    if (!voiceMistakesEnabled || !voiceVibrateEnabled) return;
    const now = Date.now();
    if (now - lastVibrateMsRef.current >= 600) {
      lastVibrateMsRef.current = now;
      onVibrateAlert(voiceVibrateStrength);
    }
  }, [
    voiceMistakesEnabled,
    voiceVibrateEnabled,
    voiceVibrateStrength,
    onVibrateAlert,
  ]);

  useEffect(() => {
    if (!tilawaState.isListening) {
      lastLockedPosRef.current = null;
      confirmedAyahsRef.current.clear();
      isFreeSurahLockedRef.current = false;
    }
    if (!voiceMistakesEnabled) {
      vibratedMistakeIdsRef.current.clear();
      tilawaEngine.clearMistakes();
    } else if (tilawaState.mistakes.length === 0 && !tilawaState.isListening) {
      vibratedMistakeIdsRef.current.clear();
    }
  }, [
    tilawaState.isListening,
    voiceMistakesEnabled,
    tilawaState.mistakes.length,
  ]);

  useEffect(() => {
    if (!voiceMistakesEnabled || !voiceVibrateEnabled) return;
    let hasNew = false;
    for (const m of tilawaState.mistakes) {
      if (
        m.surah === currentReadingSurahId &&
        !vibratedMistakeIdsRef.current.has(m.id)
      ) {
        vibratedMistakeIdsRef.current.add(m.id);
        hasNew = true;
      }
    }
    if (hasNew) {
      triggerAlertVibrationIfEnabled();
    }
  }, [
    tilawaState.mistakes,
    currentReadingSurahId,
    voiceMistakesEnabled,
    voiceVibrateEnabled,
    triggerAlertVibrationIfEnabled,
  ]);

  const issueDedupedVoiceScroll = useCallback(
    (container: HTMLElement, desiredTop: number) => {
      const clamped = Math.max(
        0,
        Math.min(container.scrollHeight - container.clientHeight, desiredTop)
      );
      const now = performance.now();
      const deltaFromCurrent = clamped - container.scrollTop;
      const prevDelta = lastVoiceTargetScrollYRef.current - container.scrollTop;
      const reversedDirection =
        lastVoiceTargetScrollYRef.current >= 0 &&
        deltaFromCurrent * prevDelta < -100;
      if (
        Math.abs(deltaFromCurrent) < 16 ||
        (!reversedDirection &&
          Math.abs(clamped - lastVoiceTargetScrollYRef.current) < 26 &&
          now - lastVoiceScrollIssuedAtRef.current < 260)
      ) {
        return;
      }
      lastVoiceTargetScrollYRef.current = clamped;
      lastVoiceScrollIssuedAtRef.current = now;
      container.scrollTo({ top: clamped, behavior: "smooth" });
    },
    []
  );

  const wirdPlaylistSurahs = useMemo(() => {
    if (!isWirdStream || wirdVerses.length === 0) return [surahId];
    const seen: number[] = [];
    for (const v of wirdVerses) {
      if (!seen.includes(v.surahId)) seen.push(v.surahId);
    }
    if (peekVerses.length > 0 && !seen.includes(peekVerses[0].surahId)) {
      seen.push(peekVerses[0].surahId);
    }
    return seen;
  }, [isWirdStream, wirdVerses, peekVerses, surahId]);

  const liveFollowWord: TilawaWordPosition | null = useMemo(() => {
    if (tilawaState.isListening && tilawaState.activeWord) {
      return tilawaState.activeWord;
    }
    if (sheikhState.isPlaying && sheikhState.activeWord) {
      return {
        surah: sheikhState.activeWord.surah,
        ayah: sheikhState.activeWord.ayah,
        word: sheikhState.activeWord.word,
        wordKey: sheikhState.activeWord.wordKey,
        confidence: 1,
        timestampMs: 0,
        provisional: false,
      };
    }
    return null;
  }, [
    tilawaState.isListening,
    tilawaState.activeWord,
    sheikhState.isPlaying,
    sheikhState.activeWord,
  ]);

  const isAnyFollowActive = tilawaState.isListening || sheikhState.isPlaying;
  const isSheikhDrivingFollow =
    !tilawaState.isListening && sheikhState.isPlaying;

  // Unified Voice & Sheikh Recitation Viewport Framing + Auto-Open Next Page (Works across Wird, Free Surah, Mushaf & Tadabbur!)
  useEffect(() => {
    if (!isAnyFollowActive) return;
    const pos = liveFollowWord;
    if (!pos) return;

    const isAuthoritativeLock =
      isSheikhDrivingFollow ||
      (tilawaState.trackingState === "locked" && !pos.provisional);

    if (isAuthoritativeLock) {
      lastLockedPosRef.current = pos;
      if (pos.surah === surahId) {
        isFreeSurahLockedRef.current = true;
      }
    }

    // 1. WIRD STREAM MODE (Multi-Surah Mushaf OR Multi-Surah Tadabbur + Auto-Unlock Next Page!)
    if (isWirdStream) {
      const inCurrentWird = wirdVerses.some(
        (v) => v.surahId === pos.surah && v.verseNumber === pos.ayah
      );
      const inNextPeekPage =
        !inCurrentWird &&
        peekVerses.some(
          (v) => v.surahId === pos.surah && v.verseNumber === pos.ayah
        );

      // Issue #6: Automatically open/unlock the next page when reciting into its first line!
      if (
        inNextPeekPage &&
        activeWirdSlot &&
        lastAutoUnlockedPageRef.current !== nextPeekPage &&
        (isSheikhDrivingFollow ||
          tilawaState.trackingState === "locked" ||
          !pos.provisional)
      ) {
        lastAutoUnlockedPageRef.current = nextPeekPage;
        setCurrentReadingSurahId(pos.surah);
        setCurrentReadingVerseNumber(pos.ayah);
        markPageVerifiedRead(nextPeekPage);
        activeWirdSlot.onUnlockExtraPage(nextPeekPage);
        return;
      }

      if (!inCurrentWird) {
        // If user recited a completely different Surah in Free-Jump mode (e.g. from Home screen mic), exit Wird filter & follow them!
        if (
          tilawaState.isFreeMode &&
          (tilawaState.trackingState === "locked" || pos.confidence >= 0.42) &&
          pos.surah >= 1 &&
          pos.surah <= 114
        ) {
          activeWirdSlot?.onDismiss();
          onNavigateToSurah(pos.surah, pos.ayah);
        }
        return;
      }

      setCurrentReadingSurahId(pos.surah);
      setCurrentReadingVerseNumber(pos.ayah);
      onSaveReadingPosition(pos.surah, pos.ayah);

      const container =
        readerMode === "tadabbur"
          ? tadabburScrollRef.current
          : scrollContainerRef.current;
      if (!container) return;

      if (readerMode === "tadabbur") {
        const activeWordBtn = container.querySelector<HTMLElement>(
          '[data-voice-word-active="1"]'
        );
        const cardEl = container.querySelector<HTMLElement>(
          `[data-verse-key="${pos.surah}:${pos.ayah}"]`
        );
        const anchorEl = activeWordBtn ?? cardEl;
        if (anchorEl) {
          const cRect = container.getBoundingClientRect();
          const aRect = anchorEl.getBoundingClientRect();
          // Responsive teleprompter framing: scroll down when entering bottom 34%, and scroll up immediately when going back near the top edge!
          const topClip = cRect.top + Math.min(72, container.clientHeight * 0.14);
          const bottomSafe =
            cRect.bottom - Math.max(145, container.clientHeight * 0.34);
          if (aRect.top < topClip || aRect.bottom > bottomSafe) {
            const desiredTop =
              container.scrollTop +
              (aRect.top - cRect.top) -
              container.clientHeight * 0.24;
            issueDedupedVoiceScroll(container, desiredTop);
          }
        }
      } else {
        const exactWordRow = container.querySelector<HTMLElement>(
          `[data-line-word-keys*="|${pos.surah}:${pos.ayah}:${pos.word}|"]`
        );
        const fallbackAyahRow = container.querySelector<HTMLElement>(
          `[data-line-verses*="|${pos.surah}:${pos.ayah}|"]`
        );
        const rowEl = exactWordRow ?? fallbackAyahRow;
        if (rowEl) {
          const cRect = container.getBoundingClientRect();
          const rRect = rowEl.getBoundingClientRect();
          const topClip = cRect.top + Math.max(48, lineHeightPx * 0.85);
          // Advance smoothly forward when active line approaches lower third, and scroll upward cleanly when jumping back to an earlier line!
          const bottomSafe =
            cRect.bottom - Math.max(lineHeightPx * 1.55, container.clientHeight * 0.3);
          if (rRect.top < topClip || rRect.bottom > bottomSafe) {
            const desiredTop =
              container.scrollTop +
              (rRect.top - cRect.top) -
              container.clientHeight * 0.26;
            issueDedupedVoiceScroll(container, desiredTop);
          }
        }
      }
      return;
    }

    // 2. CROSS-SURAH NAVIGATION IN FREE SURAH MODE (Home Mic Free-Jump OR Auto-Advance to Next Surah!)
    if (pos.surah >= 1 && pos.surah <= 114 && pos.surah !== surahId) {
      if (pos.ayah > 0) {
        const prev = lastLockedPosRef.current;
        const finishedCurrentSurah =
          quranRepo.isAutoNextSurahEnabled() &&
          pos.surah === surahId + 1 &&
          pos.ayah <= 2 &&
          (prev === null || prev.ayah >= Math.max(1, verses.length - 2));
        const freeJumpAllowed =
          tilawaState.isFreeMode &&
          (!isFreeSurahLockedRef.current || finishedCurrentSurah);
        if (
          isSheikhDrivingFollow ||
          (finishedCurrentSurah && tilawaState.trackingState === "locked") ||
          freeJumpAllowed
        ) {
          onNavigateToSurah(pos.surah, pos.ayah);
        }
      }
      return;
    }

    setCurrentReadingSurahId(surahId);
    setCurrentReadingVerseNumber(pos.ayah);
    onSaveReadingPosition(surahId, pos.ayah);
    const followVersePage = verses.find((v) => v.verseNumber === pos.ayah)?.page;
    if (followVersePage) {
      markPageVerifiedRead(followVersePage);
    }

    // 3. FREE SURAH + TADABBUR STUDY MODE (Previously broken because scrollContainerRef was null!)
    if (readerMode === "tadabbur") {
      const container = tadabburScrollRef.current;
      if (!container) return;
      const activeWordBtn = container.querySelector<HTMLElement>(
        '[data-voice-word-active="1"]'
      );
      const cardEl = container.querySelector<HTMLElement>(
        `[data-verse-key="${surahId}:${pos.ayah}"]`
      );
      const anchorEl = activeWordBtn ?? cardEl;
      if (anchorEl) {
        const cRect = container.getBoundingClientRect();
        const aRect = anchorEl.getBoundingClientRect();
        const topClip = cRect.top + Math.min(72, container.clientHeight * 0.14);
        const bottomSafe =
          cRect.bottom - Math.max(145, container.clientHeight * 0.34);
        if (aRect.top < topClip || aRect.bottom > bottomSafe) {
          const desiredTop =
            container.scrollTop +
            (aRect.top - cRect.top) -
            container.clientHeight * 0.24;
          issueDedupedVoiceScroll(container, desiredTop);
        }
      }
      return;
    }

    // 4. FREE SURAH + MUSHAF MODE (Keep current line + next line always in frame & preload next chunk early!)
    if (centeredLines.length === 0) return;

    const neededChunk = getChunkForVerse(pos.ayah);
    if (neededChunk > requestedChunks) {
      setRequestedChunks(neededChunk);
    }

    let targetLineIdx = centeredLines.findIndex((line) =>
      line.tokens.some(
        (t) =>
          !t.isAyahEnd &&
          t.verse.verseNumber === pos.ayah &&
          pos.word >= t.wordIndex &&
          pos.word <= t.endWordIndex
      )
    );
    if (targetLineIdx < 0) {
      targetLineIdx = centeredLines.findIndex((line) =>
        line.tokens.some((t) => t.verse.verseNumber === pos.ayah)
      );
    }

    if (targetLineIdx >= 0) {
      // Proactively preload the next chunk when within 5 lines of the chunk boundary!
      if (
        requestedChunks < totalChunks &&
        targetLineIdx >= centeredLines.length - 5
      ) {
        setRequestedChunks((curr) => Math.min(totalChunks, curr + 1));
      }

      lastVoiceScrolledLineRef.current = targetLineIdx;
      const el = scrollContainerRef.current;
      if (el) {
        const lineOffset =
          streamData.lineTopOffsets[
            Math.max(
              0,
              Math.min(streamData.lineTopOffsets.length - 1, targetLineIdx)
            )
          ] ?? targetLineIdx * lineHeightPx;
        const lineTop = headerHeightPx + lineOffset;
        const lineBottom = lineTop + lineHeightPx;
        const viewTop = el.scrollTop;
        const viewBottom = viewTop + el.clientHeight;
        const topClip = viewTop + Math.max(48, lineHeightPx * 0.85);
        // Responsive teleprompter framing: keep active line + next lines visible and smoothly reveal earlier lines on backward jumps!
        const bottomSafe =
          viewBottom - Math.max(lineHeightPx * 1.6, el.clientHeight * 0.3);

        if (lineTop < topClip || lineBottom > bottomSafe) {
          const desiredTop = Math.max(0, lineTop - el.clientHeight * 0.26);
          issueDedupedVoiceScroll(el, desiredTop);
        }
      }
    }
  }, [
    liveFollowWord,
    isAnyFollowActive,
    isSheikhDrivingFollow,
    tilawaState.trackingState,
    tilawaState.isFreeMode,
    isWirdStream,
    readerMode,
    wirdVerses,
    peekVerses,
    nextPeekPage,
    activeWirdSlot,
    surahId,
    verses,
    centeredLines,
    getChunkForVerse,
    requestedChunks,
    totalChunks,
    streamData.lineTopOffsets,
    headerHeightPx,
    lineHeightPx,
    markPageVerifiedRead,
    issueDedupedVoiceScroll,
    onNavigateToSurah,
    onSaveReadingPosition,
  ]);

  useEffect(() => {
    if (!tilawaState.latestAlert) return;
    const t = window.setTimeout(() => tilawaEngine.dismissLatestAlert(), 4500);
    return () => window.clearTimeout(t);
  }, [tilawaState.latestAlert?.id, tilawaState.latestAlert?.timestampMs]);

  const scrollRafRef = useRef<number | null>(null);
  const lastWirdProbeMsRef = useRef<number>(0);
  const lastReportedPosRef = useRef<{ surahId: number; verseNumber: number }>({
    surahId,
    verseNumber: initialVerse,
  });
  lastReportedPosRef.current = {
    surahId: currentReadingSurahId,
    verseNumber: currentReadingVerseNumber,
  };

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    markUserActed();

    // Detect fast skimming / searching scrolls so they never count toward Khatm or bridge unread verses
    const nowWall = Date.now();
    const prevSample = lastScrollSampleRef.current;
    const dtMs = nowWall - prevSample.ms;
    const dyPx = Math.abs(el.scrollTop - prevSample.y);
    if (dtMs > 16 && dtMs < 900) {
      const pxPerSec = (dyPx / dtMs) * 1000;
      if (pxPerSec > 1080 && !tilawaState.isListening) {
        lastFastScrollMsRef.current = nowWall;
        hadFastJumpBeforeDwellRef.current = true;
        quranRepo.breakReadingSession();
      }
    }
    if (dtMs >= 48 || prevSample.ms === 0) {
      lastScrollSampleRef.current = { y: el.scrollTop, ms: nowWall };
    }

    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const targetEl = scrollContainerRef.current;
      if (!targetEl) return;
      const st = targetEl.scrollTop;

      if (isWirdStream) {
        lastWirdProbeMsRef.current = performance.now();
        const probeY =
          targetEl.getBoundingClientRect().top + targetEl.clientHeight * 0.36;
        const pageBlocks = targetEl.querySelectorAll<HTMLElement>("[data-wird-page]");
        let matchedBlock: HTMLElement | null = null;
        for (let i = 0; i < pageBlocks.length; i++) {
          const rect = pageBlocks[i].getBoundingClientRect();
          if (rect.bottom >= probeY) {
            matchedBlock = pageBlocks[i];
            break;
          }
        }
        if (!matchedBlock && pageBlocks.length > 0) {
          matchedBlock = pageBlocks[pageBlocks.length - 1];
        }
        if (matchedBlock) {
          const blockPg = Number(matchedBlock.dataset.wirdPage);
          if (Number.isInteger(blockPg) && blockPg >= 1 && blockPg <= 604) {
            setVisibleMushafPage((curr) => (curr === blockPg ? curr : blockPg));
          }
        }

        const searchRoot = matchedBlock ?? targetEl;
        const rows = searchRoot.querySelectorAll<HTMLElement>("[data-first-ayah]");
        let matchedRow: HTMLElement | null = null;
        for (let i = 0; i < rows.length; i++) {
          const rect = rows[i].getBoundingClientRect();
          if (rect.bottom >= probeY) {
            matchedRow = rows[i];
            break;
          }
        }
        if (!matchedRow && rows.length > 0) {
          matchedRow = rows[rows.length - 1];
        }

        if (matchedRow) {
          const sid = Number(matchedRow.dataset.surahId);
          const ay = Number(matchedRow.dataset.firstAyah);
          if (
            Number.isInteger(sid) &&
            sid > 0 &&
            sid !== lastReportedPosRef.current.surahId
          ) {
            setCurrentReadingSurahId(sid);
          }
          if (
            Number.isInteger(ay) &&
            ay > 0 &&
            ay !== lastReportedPosRef.current.verseNumber
          ) {
            setCurrentReadingVerseNumber(ay);
          }
        } else if (matchedBlock) {
          const pg = Number(matchedBlock.dataset.wirdPage);
          if (Number.isInteger(pg) && pg >= 1 && pg <= 604) {
            const firstV = quranRepo.getFirstVerseForPage(pg);
            if (firstV.surahId !== lastReportedPosRef.current.surahId) {
              setCurrentReadingSurahId(firstV.surahId);
            }
            if (firstV.verseNumber !== lastReportedPosRef.current.verseNumber) {
              setCurrentReadingVerseNumber(firstV.verseNumber);
            }
          }
        }
        return;
      }

      setScrollTop(st);

      if (requestedChunks < totalChunks) {
        const remainingPx = targetEl.scrollHeight - (st + targetEl.clientHeight);
        const triggerMargin = Math.max(1200, targetEl.clientHeight * 1.5);
        if (remainingPx < triggerMargin) {
          setRequestedChunks((curr) => Math.min(totalChunks, curr + 1));
        }
      }

      if (isLayoutTransitioningRef.current || centeredLines.length === 0) return;

      if (st < headerHeightPx) {
        topVerseRef.current = 1;
      } else {
        const topIdx = findLineIndexAtY(
          streamData.lineTopOffsets,
          lineHeightPx,
          st - headerHeightPx
        );
        topVerseRef.current =
          centeredLines[topIdx]?.tokens[0]?.verse.verseNumber ?? null;
      }

      const viewportCenterY = st + targetEl.clientHeight * 0.48;
      if (viewportCenterY < headerHeightPx) {
        const firstLinePg = centeredLines[0]?.page ?? null;
        if (firstLinePg !== null) {
          setVisibleMushafPage((curr) => (curr === firstLinePg ? curr : firstLinePg));
        }
        if (lastReportedPosRef.current.verseNumber !== 1) {
          setCurrentReadingVerseNumber(1);
        }
      } else {
        const lineIdx = findLineIndexAtY(
          streamData.lineTopOffsets,
          lineHeightPx,
          viewportCenterY - headerHeightPx
        );
        const lineObj = centeredLines[lineIdx];
        if (lineObj && lineObj.page >= 1) {
          setVisibleMushafPage((curr) => (curr === lineObj.page ? curr : lineObj.page));
        }
        const vNum = lineObj?.tokens[0]?.verse.verseNumber ?? lineObj?.firstVerseNumber ?? 1;
        if (vNum > 0 && vNum !== lastReportedPosRef.current.verseNumber) {
          setCurrentReadingVerseNumber(vNum);
        }
      }
    });
  }, [
    markUserActed,
    tilawaState.isListening,
    isWirdStream,
    requestedChunks,
    totalChunks,
    centeredLines,
    headerHeightPx,
    streamData.lineTopOffsets,
    lineHeightPx,
  ]);

  const visibleStreamItems = useMemo(() => {
    if (isWirdStream) return [];
    const { items } = streamData;
    if (items.length === 0) return [];
    const relTop = scrollTop - headerHeightPx;
    const overscanPx = 720;
    const minY = Math.max(0, relTop - overscanPx);
    const maxY = relTop + containerHeight + overscanPx;
    const startIdx = findFirstStreamItemIndex(items, minY);
    const out: VirtualStreamItem[] = [];
    for (let i = startIdx; i < items.length; i++) {
      if (items[i].topPx > maxY) break;
      out.push(items[i]);
    }
    return out;
  }, [isWirdStream, streamData, scrollTop, headerHeightPx, containerHeight]);

  const isVoiceSessionActive =
    tilawaState.isListening || tilawaState.isInitializing;
  const activeVoiceKey = isAnyFollowActive
    ? liveFollowWord?.wordKey ?? null
    : null;

  const mistakeWordMap = useMemo(() => {
    if (!voiceMistakesEnabled) return {};
    const map: Record<string, string> = {};
    const putWithPriority = (wKey: string, cls: string) => {
      const existing = map[wKey];
      if (
        !existing ||
        getMistakeHighlightPriority(cls) >= getMistakeHighlightPriority(existing)
      ) {
        map[wKey] = cls;
      }
    };
    for (const m of tilawaState.mistakes) {
      if (!m.isConfirmed) continue;
      if (!isWirdStream && m.surah !== surahId) continue;
      if (
        m.errorClass === "skipped_passage" &&
        (m.endAyah > m.ayah || m.endWord > m.word)
      ) {
        for (const v of activeStreamVerses) {
          if (v.surahId !== m.surah) continue;
          if (v.verseNumber < m.ayah || v.verseNumber > m.endAyah) continue;
          const totalRefWords = getVerseRefWordCount(
            v.surahId,
            v.verseNumber,
            v.words.length
          );
          const wStart = v.verseNumber === m.ayah ? m.word : 1;
          const wEnd =
            v.verseNumber === m.endAyah
              ? Math.min(m.endWord, totalRefWords)
              : totalRefWords;
          for (let wIdx = wStart; wIdx <= wEnd; wIdx++) {
            putWithPriority(`${v.surahId}:${v.verseNumber}:${wIdx}`, "skipped_passage");
          }
        }
      } else {
        putWithPriority(m.wordKey, m.errorClass);
      }
    }
    return map;
  }, [
    voiceMistakesEnabled,
    tilawaState.mistakes,
    isWirdStream,
    surahId,
    activeStreamVerses,
  ]);

  const inspectedWordMistakes = useMemo(() => {
    if (!voiceMistakesEnabled || !inspectedWord) return [];
    return tilawaState.mistakes.filter(
      (m) =>
        m.surah === inspectedWord.surahId &&
        m.ayah === inspectedWord.verseNumber &&
        m.word <= inspectedWord.wordIndex &&
        m.endWord >= inspectedWord.wordIndex
    );
  }, [voiceMistakesEnabled, inspectedWord, tilawaState.mistakes]);

  const activeDisplaySurah = useMemo(
    () => quranRepo.getSurah(currentReadingSurahId),
    [currentReadingSurahId]
  );

  const currentVisibleVerse = useMemo(() => {
    return (
      quranRepo
        .getVersesForSurah(currentReadingSurahId)
        .find((v) => v.verseNumber === currentReadingVerseNumber) ??
      activeStreamVerses.find(
        (v) =>
          v.surahId === currentReadingSurahId &&
          v.verseNumber === currentReadingVerseNumber
      ) ??
      activeStreamVerses[0] ??
      null
    );
  }, [activeStreamVerses, currentReadingSurahId, currentReadingVerseNumber]);

  const currentPage =
    readerMode === "mushaf" && visibleMushafPage !== null
      ? visibleMushafPage
      : (currentVisibleVerse?.page ?? initialAnchorPage);
  const currentJuz = currentVisibleVerse?.juz ?? 1;

  // Track genuine active reading dwell per page (>= 7.5s calm non-skimming presence)
  const PAGE_VERIFIED_DWELL_MS = 7500;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      if (Date.now() - lastFastScrollMsRef.current < 2200) {
        return;
      }
      const map = pageDwellMsMapRef.current;
      const nextMs = (map.get(currentPage) ?? 0) + 1000;
      map.set(currentPage, nextMs);
      if (nextMs >= PAGE_VERIFIED_DWELL_MS) {
        markPageVerifiedRead(currentPage);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [currentPage, markPageVerifiedRead]);

  const handleRequestCompleteWird = useCallback(() => {
    if (!activeWirdSlot) return;
    if (activeWirdSlot.done) {
      activeWirdSlot.onToggleDone();
      return;
    }
    activeWirdSlot.onToggleDone(wirdPages);
  }, [activeWirdSlot, wirdPages]);

  const handleSafeLogFreePages = useCallback(() => {
    const activeTrack: "tilawa" | "tadabbur" =
      readerMode === "tadabbur" ? "tadabbur" : "tilawa";
    const isSkimmingNow =
      Date.now() - lastFastScrollMsRef.current < 2800 &&
      verifiedReadPages.length === 0;
    if (isSkimmingNow) {
      onShowToast(
        isAr
          ? "التمرير السريع للتصفح والبحث لا يُحسب في الختمة — تمهّل في القراءة أولاً"
          : "Fast scrolling/searching isn't counted toward Khatm — read steadily first"
      );
      return;
    }
    onLogFreeWirdPages(activeTrack);
  }, [readerMode, verifiedReadPages.length, onShowToast, isAr, onLogFreeWirdPages]);

  const checkPageBookmarked = useCallback(
    (page: number): boolean => {
      const pgVerses = quranRepo.getVersesForPage(page);
      for (const pv of pgVerses) {
        if (bookmarkedKeySet.has(pv.verseKey)) return true;
      }
      return false;
    },
    [bookmarkedKeySet]
  );

  const handleTogglePageBookmark = useCallback(
    (page: number) => {
      const pgVerses = quranRepo.getVersesForPage(page);
      if (pgVerses.length === 0) return;
      const existingOnPage = pgVerses.find((pv) =>
        bookmarkedKeySet.has(pv.verseKey)
      );
      const target = existingOnPage ?? pgVerses[0];
      const added = onToggleBookmark(target.surahId, target.verseNumber);
      onShowToast(
        added
          ? isAr
            ? `تم حفظ علامة الصفحة ص ${strings.formatNumber(page)}`
            : `Bookmarked Page ${page}`
          : isAr
            ? `تمت إزالة علامة الصفحة ص ${strings.formatNumber(page)}`
            : `Removed bookmark from Page ${page}`
      );
    },
    [bookmarkedKeySet, onToggleBookmark, onShowToast, isAr, strings]
  );

  const progressScrollTrackKey = `${readerMode}:${surahId}:${wirdPagesKey}:${effectiveMushafFontPx}:${containerWidth}:${wirdFontsReady}`;

  const freeBrowsePillPages = useMemo(() => {
    const start = activeDisplaySurah.startPage;
    const end = activeDisplaySurah.endPage;
    const totalSpan = Math.max(1, end - start + 1);
    if (totalSpan <= 7) {
      return Array.from({ length: totalSpan }, (_, idx) => start + idx);
    }
    const winStart = Math.max(start, Math.min(end - 6, currentPage - 3));
    return Array.from({ length: 7 }, (_, idx) => winStart + idx);
  }, [activeDisplaySurah.startPage, activeDisplaySurah.endPage, currentPage]);

  const handleSingleTap = useCallback(() => {
    if (!isDesktop && selectedVerseRef.current) {
      setSelectedVerse(null);
    } else if (!isDesktop && showDisplayMenu) {
      setShowDisplayMenu(false);
    }
  }, [isDesktop, showDisplayMenu]);

  const handleAyahNumberTap = useCallback(
    (v: VerseData) => {
      if (isDesktop) {
        if (desktopRightTab === "study" && selectedVerseRef.current?.verseKey === v.verseKey && !inspectedWord) {
          setSelectedVerse(null);
          setDesktopRightTab(null);
        } else {
          setSelectedVerse(v);
          setDesktopRightTab("study");
        }
        return;
      }
      setSelectedVerse((prev) => (prev?.verseKey === v.verseKey ? null : v));
    },
    [isDesktop, desktopRightTab, inspectedWord]
  );

  const handleLongPressVerse = useCallback(
    (v: VerseData) => {
      setSelectedVerse(v);
      if (isDesktop) {
        setDesktopRightTab("study");
      }
    },
    [isDesktop]
  );

  const handleOpenAyahInSidebar = useCallback(
    (v: VerseData) => {
      if (desktopRightTab === "study" && selectedVerseRef.current?.verseKey === v.verseKey && !inspectedWord) {
        setSelectedVerse(null);
        setDesktopRightTab(null);
      } else {
        setInspectedWord(null);
        setSelectedVerse(v);
        setDesktopRightTab("study");
      }
    },
    [desktopRightTab, inspectedWord]
  );

  const scrollToWirdPageInStream = useCallback(
    (targetPage: number) => {
      if (!isWirdStream) {
        onOpenPage(targetPage);
        return;
      }
      if (readerMode === "tadabbur") {
        const firstV = wirdVerses.find((v) => v.page === targetPage);
        if (firstV && tadabburScrollRef.current) {
          const card = tadabburScrollRef.current.querySelector<HTMLElement>(
            `[data-verse-key="${firstV.surahId}:${firstV.verseNumber}"]`
          );
          if (card) {
            card.scrollIntoView({ behavior: "smooth", block: "start" });
            setCurrentReadingSurahId(firstV.surahId);
            setCurrentReadingVerseNumber(firstV.verseNumber);
            return;
          }
        }
      } else if (scrollContainerRef.current) {
        const block = scrollContainerRef.current.querySelector<HTMLElement>(
          `[data-wird-page="${targetPage}"]`
        );
        if (block) {
          setVisibleMushafPage(targetPage);
          block.scrollIntoView({ behavior: "smooth", block: "start" });
          const firstV = wirdVerses.find((v) => v.page === targetPage);
          if (firstV) {
            setCurrentReadingSurahId(firstV.surahId);
            setCurrentReadingVerseNumber(firstV.verseNumber);
          }
          return;
        }
      }
      onOpenPage(targetPage);
    },
    [isWirdStream, readerMode, wirdVerses, onOpenPage]
  );

  const jumpToVerseDirect = useCallback(
    (targetSurahId: number, targetVerseNum: number) => {
      setAutoScrollActive(false);
      setVisibleMushafPage(null);

      if (isWirdStream) {
        const inWird = wirdVerses.find(
          (v) => v.surahId === targetSurahId && v.verseNumber === targetVerseNum
        );
        if (inWird) {
          setCurrentReadingSurahId(targetSurahId);
          setCurrentReadingVerseNumber(targetVerseNum);
          setStudyJumpTarget({
            surahId: targetSurahId,
            verseNumber: targetVerseNum,
          });
          if (readerMode === "mushaf" && scrollContainerRef.current) {
            const row = scrollContainerRef.current.querySelector<HTMLElement>(
              `[data-line-verses*="|${targetSurahId}:${targetVerseNum}|"]`
            );
            row?.scrollIntoView({ behavior: "smooth", block: "center" });
          } else if (readerMode === "tadabbur" && tadabburScrollRef.current) {
            const card = tadabburScrollRef.current.querySelector<HTMLElement>(
              `[data-verse-key="${targetSurahId}:${targetVerseNum}"]`
            );
            card?.scrollIntoView({ behavior: "smooth", block: "start" });
          }
          return;
        }
        // Jumping outside the current Wird pages exits Wird filter cleanly to target verse
        activeWirdSlot?.onDismiss();
        onNavigateToSurah(targetSurahId, targetVerseNum);
        return;
      }

      if (targetSurahId === surahId) {
        setCurrentReadingSurahId(targetSurahId);
        setCurrentReadingVerseNumber(targetVerseNum);
        setStudyJumpTarget({
          surahId: targetSurahId,
          verseNumber: targetVerseNum,
        });
        if (tilawaState.isListening || tilawaState.isInitializing) {
          tilawaEngine.retargetListening(
            buildListeningContext(
              targetSurahId,
              targetVerseNum,
              tilawaState.isFreeMode
            )
          );
        }
        if (readerMode === "mushaf") {
          if (targetVerseNum <= 1) {
            scrollToLineIndex(0, "smooth", 0.36);
          } else {
            const neededChunk = getChunkForVerse(targetVerseNum);
            if (neededChunk > readyChunks) {
              pendingJumpVerseRef.current = targetVerseNum;
              setRequestedChunks((curr) => Math.max(curr, neededChunk));
            } else {
              const idx = centeredLines.findIndex((l) =>
                l.tokens.some((t) => t.verse.verseNumber === targetVerseNum)
              );
              scrollToLineIndex(Math.max(0, idx), "smooth", 0.14);
            }
          }
        }
      } else {
        onNavigateToSurah(targetSurahId, targetVerseNum);
      }
    },
    [
      isWirdStream,
      wirdVerses,
      activeWirdSlot,
      surahId,
      readerMode,
      scrollToLineIndex,
      getChunkForVerse,
      readyChunks,
      centeredLines,
      tilawaState.isListening,
      tilawaState.isInitializing,
      tilawaState.isFreeMode,
      buildListeningContext,
      onNavigateToSurah,
    ]
  );

  const handleJumpWithReturn = useCallback(
    (
      targetSurahId: number,
      targetAyah: number,
      fromSurahId: number,
      fromAyah: number
    ) => {
      if (targetSurahId !== fromSurahId || targetAyah !== fromAyah) {
        setReturnOrigin((prev) =>
          prev ?? { surahId: fromSurahId, verseNumber: fromAyah }
        );
      }
      jumpToVerseDirect(targetSurahId, targetAyah);
    },
    [jumpToVerseDirect]
  );

  const handleWordTap = useCallback(
    (payload: TadabburWordTapPayload) => {
      setInspectedWord({
        surahId: payload.surahId,
        verseNumber: payload.verseNumber,
        wordIndex: payload.wordIndex,
        uthmaniText: payload.uthmaniText,
      });
      if (isDesktop) {
        setDesktopRightTab("study");
      }
      if (studyRepo.getWordTapAutoAudio()) {
        void wordAudioService.playWord(
          payload.surahId,
          payload.verseNumber,
          payload.wordIndex
        );
      }
    },
    [isDesktop]
  );

  const handleCanvasWordTap = useCallback(
    (token: CenteredLineToken) => {
      handleWordTap({
        surahId: token.verse.surahId,
        verseNumber: token.verse.verseNumber,
        wordIndex: token.wordIndex,
        uthmaniText: token.text,
      });
    },
    [handleWordTap]
  );

  // Single-Button Mode Toggle (Mushaf <-> Tadabbur)
  const handleToggleReaderMode = useCallback(() => {
    const nextMode: ReaderStudyMode =
      readerMode === "mushaf" ? "tadabbur" : "mushaf";
    setAutoScrollActive(false);
    setShowDisplayMenu(false);
    if (nextMode === "tadabbur") {
      setSelectedVerse(null);
    }
    setReaderMode(nextMode);
    studyRepo.saveReaderStudyMode(nextMode);
    setStudyJumpTarget({
      surahId: currentReadingSurahId,
      verseNumber: currentReadingVerseNumber,
    });

    if (nextMode === "mushaf") {
      window.setTimeout(() => {
        if (isWirdStream) {
          const row = scrollContainerRef.current?.querySelector<HTMLElement>(
            `[data-line-verses*="|${currentReadingSurahId}:${currentReadingVerseNumber}|"]`
          );
          row?.scrollIntoView({ behavior: "auto", block: "start" });
          return;
        }
        const neededChunk = getChunkForVerse(currentReadingVerseNumber);
        if (neededChunk > readyChunks) {
          pendingJumpVerseRef.current = currentReadingVerseNumber;
          setRequestedChunks((curr) => Math.max(curr, neededChunk));
        } else {
          const idx = centeredLines.findIndex((l) =>
            l.tokens.some(
              (t) => t.verse.verseNumber === currentReadingVerseNumber
            )
          );
          if (idx >= 0) {
            scrollToLineIndex(
              idx,
              "auto",
              currentReadingVerseNumber > 1 ? 0.14 : 0.36
            );
          }
        }
      }, 45);
    }
  }, [
    readerMode,
    currentReadingSurahId,
    currentReadingVerseNumber,
    isWirdStream,
    getChunkForVerse,
    readyChunks,
    centeredLines,
    scrollToLineIndex,
  ]);

  const activeInspectedWordKey =
    wordAudioState.playingWordKey ??
    (inspectedWord
      ? `${inspectedWord.surahId}:${inspectedWord.verseNumber}:${inspectedWord.wordIndex}`
      : null);

  const resolveTopVisibleAnchor = useCallback((): {
    surahId: number;
    verseNumber: number;
  } => {
    if (readerMode === "tadabbur" && tadabburScrollRef.current) {
      const c = tadabburScrollRef.current;
      const cTop = c.getBoundingClientRect().top + 56;
      const cards = c.querySelectorAll<HTMLElement>("article[data-ayah][data-surah]");
      for (let i = 0; i < cards.length; i++) {
        const r = cards[i]!.getBoundingClientRect();
        if (r.bottom >= cTop) {
          const s = Number(cards[i]!.dataset.surah) || currentReadingSurahId;
          const a = Number(cards[i]!.dataset.ayah) || currentReadingVerseNumber;
          return { surahId: s, verseNumber: a };
        }
      }
    } else if (scrollContainerRef.current) {
      const el = scrollContainerRef.current;
      if (isWirdStream) {
        const cTop = el.getBoundingClientRect().top + 56;
        const rows = el.querySelectorAll<HTMLElement>("[data-mushaf-line='1']");
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i]!.getBoundingClientRect();
          if (r.bottom >= cTop) {
            const s = Number(rows[i]!.dataset.surahId) || currentReadingSurahId;
            const a = Number(rows[i]!.dataset.firstAyah) || currentReadingVerseNumber;
            return { surahId: s, verseNumber: a };
          }
        }
      } else if (centeredLines.length > 0) {
        const topY = el.scrollTop + Math.min(72, el.clientHeight * 0.14);
        if (topY <= headerHeightPx) {
          return { surahId, verseNumber: centeredLines[0]?.firstVerseNumber ?? 1 };
        }
        const topIdx = findLineIndexAtY(
          streamData.lineTopOffsets,
          lineHeightPx,
          topY - headerHeightPx
        );
        const topLine = centeredLines[topIdx];
        if (topLine) {
          return {
            surahId,
            verseNumber:
              topLine.tokens[0]?.verse.verseNumber ?? topLine.firstVerseNumber ?? 1,
          };
        }
      }
    }
    return {
      surahId: currentReadingSurahId,
      verseNumber: currentReadingVerseNumber,
    };
  }, [
    readerMode,
    isWirdStream,
    centeredLines,
    headerHeightPx,
    streamData.lineTopOffsets,
    lineHeightPx,
    surahId,
    currentReadingSurahId,
    currentReadingVerseNumber,
  ]);

  const startReaderVoiceWithMode = async (
    explicitMode?: TilawaAudioInputMode
  ) => {
    if (!voiceFollowEnabled) {
      onVoiceFollowChange(true);
    }
    setAutoScrollActive(false);
    setShowDisplayMenu(false);
    const anchor = resolveTopVisibleAnchor();
    await tilawaEngine.startListeningWithContext(
      buildListeningContext(
        anchor.surahId,
        anchor.verseNumber,
        false
      ),
      explicitMode
        ? { explicitMode, forceRestartCapture: true }
        : undefined
    );
  };

  const handleVoiceToggleClick = async () => {
    if (isVoiceSessionActive) {
      await tilawaEngine.stopListening();
      return;
    }
    await startReaderVoiceWithMode();
  };

  const readerMicPressHandlers = useMicLongPressHandlers(
    () => {
      void handleVoiceToggleClick();
    },
    () => setShowVoiceSourceModal(true)
  );

  const activeVoiceSurah = liveFollowWord?.surah ?? null;
  const activeAyah =
    liveFollowWord &&
    (isWirdStream || liveFollowWord.surah === surahId)
      ? liveFollowWord.ayah
      : null;

  const targetBookmarkSurah =
    activeVoiceSurah && isWirdStream
      ? activeVoiceSurah
      : currentReadingSurahId;
  const targetBookmarkAyah = activeAyah ?? currentReadingVerseNumber;
  const isCurrentAyahBookmarked = bookmarkedKeySet.has(
    `${targetBookmarkSurah}:${targetBookmarkAyah}`
  );

  const handleQuickBookmarkTap = () => {
    const added = onToggleBookmark(targetBookmarkSurah, targetBookmarkAyah);
    const sName = strings.surahName(quranRepo.getSurah(targetBookmarkSurah));
    onShowToast(
      added
        ? isAr
          ? `تم حفظ علامة مرجعية: ${sName} • آية ${strings.formatNumber(targetBookmarkAyah)}`
          : `Bookmarked ${sName} : Ayah ${targetBookmarkAyah}`
        : isAr
          ? `تمت إزالة العلامة: ${sName} • آية ${strings.formatNumber(targetBookmarkAyah)}`
          : `Removed bookmark ${sName} : Ayah ${targetBookmarkAyah}`
    );
  };

  const hasVoiceError =
    Boolean(tilawaState.engineError) && !tilawaState.isListening;
  const showVoiceStatusBanner =
    tilawaState.isInitializing ||
    tilawaState.isDownloadingModel ||
    hasVoiceError;

  const effectiveDisplayRate =
    sheikhState.isPlaying || sheikhState.isPaused
      ? sheikhState.playbackRate
      : autoScrollSpeed;
  const speedFormatted = formatFineRate(effectiveDisplayRate);

  const surahMistakeCount = tilawaState.mistakes.filter((m) =>
    m.isConfirmed && (isWirdStream ? true : m.surah === surahId)
  ).length;

  const toggleDesktopNavSidebar = useCallback((next?: boolean) => {
    setDesktopNavOpen((prev) => {
      const val = typeof next === "boolean" ? next : !prev;
      try {
        localStorage.setItem("quran_desktop_nav_sidebar_open", String(val));
      } catch {
        // ignore
      }
      return val;
    });
  }, []);

  const toggleDesktopRightTab = useCallback(
    (tab: "study" | "sheikh" | "speed" | "settings" | "niyyah") => {
      setDesktopRightTab((prev) => {
        if (prev === tab) {
          if (tab === "study") {
            setInspectedWord(null);
            setSelectedVerse(null);
          }
          return null;
        }
        if (tab === "study" && !inspectedWord && !selectedVerse) {
          const found =
            quranRepo
              .getVersesForSurah(currentReadingSurahId)
              .find((v) => v.verseNumber === currentReadingVerseNumber) ??
            quranRepo.getVersesForSurah(currentReadingSurahId)[0] ??
            null;
          if (found) {
            setSelectedVerse(found);
          }
        }
        return tab;
      });
    },
    [inspectedWord, selectedVerse, currentReadingSurahId, currentReadingVerseNumber]
  );

  const hasDockedRightSidebar = isDesktop && desktopRightTab !== null;
  const desktopMushafMaxWidth = isDesktop
    ? Math.min(1180, Math.max(920, Math.round(effectiveMushafFontPx * 25.5)))
    : 680;

  const handleToggleDesktopSideInspector = useCallback(() => {
    toggleDesktopRightTab("study");
  }, [toggleDesktopRightTab]);

  const handleStepSelectedVerse = useCallback(
    (delta: -1 | 1) => {
      const baseVerse =
        selectedVerse ??
        quranRepo
          .getVersesForSurah(currentReadingSurahId)
          .find((v) => v.verseNumber === currentReadingVerseNumber) ??
        null;
      if (!baseVerse) return;
      const sVerses = quranRepo.getVersesForSurah(baseVerse.surahId);
      const nextNum = baseVerse.verseNumber + delta;
      const nextVerse = sVerses.find((v) => v.verseNumber === nextNum);
      if (nextVerse) {
        setSelectedVerse(nextVerse);
      }
    },
    [selectedVerse, currentReadingSurahId, currentReadingVerseNumber]
  );

  // Desktop Reader Keyboard Shortcuts (Zero obstructive popups on desktop!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isDesktop) {
          toggleDesktopNavSidebar(true);
          setNavFocusSearchNonce((n) => n + 1);
        } else {
          setShowDisplayMenu(false);
          setShowQuickJumpModal((v) => !v);
        }
        return;
      }
      if (e.key === "Escape") {
        if (!isDesktop) {
          if (showQuickJumpModal) {
            setShowQuickJumpModal(false);
            return;
          }
          if (showDisplayMenu) {
            setShowDisplayMenu(false);
            return;
          }
          if (showSpeedSheet) {
            setShowSpeedSheet(false);
            return;
          }
          if (showSheikhSheet) {
            setShowSheikhSheet(false);
            return;
          }
          if (showNiyyahModal) {
            setShowNiyyahModal(false);
            return;
          }
          if (inspectedWord) {
            setInspectedWord(null);
            return;
          }
          if (selectedVerse) {
            setSelectedVerse(null);
            return;
          }
        } else if (desktopRightTab !== null) {
          if (desktopRightTab === "study" && inspectedWord && selectedVerse) {
            setInspectedWord(null);
            return;
          }
          setInspectedWord(null);
          setSelectedVerse(null);
          setDesktopRightTab(null);
          return;
        }
        setAutoScrollActive(false);
        onBackToHome();
        return;
      }
      if (isEditableEventTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "m") {
        e.preventDefault();
        handleToggleReaderMode();
      } else if (key === "[" && isDesktop) {
        e.preventDefault();
        toggleDesktopNavSidebar();
      } else if (key === "i" && isDesktop) {
        e.preventDefault();
        toggleDesktopRightTab("study");
      } else if (key === "b") {
        e.preventDefault();
        handleQuickBookmarkTap();
      } else if (key === "f") {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === " " && e.target === document.body) {
        e.preventDefault();
        if (!tilawaState.isListening) {
          setAutoScrollActive((a) => !a);
        }
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        onFontSizeChange(Math.min(maxFontSize, fontSizeSp + 2));
      } else if (e.key === "-") {
        e.preventDefault();
        onFontSizeChange(Math.max(18, fontSizeSp - 2));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isDesktop,
    desktopRightTab,
    toggleDesktopNavSidebar,
    toggleDesktopRightTab,
    showQuickJumpModal,
    showDisplayMenu,
    showSpeedSheet,
    showSheikhSheet,
    showNiyyahModal,
    inspectedWord,
    selectedVerse,
    tilawaState.isListening,
    onBackToHome,
    handleToggleReaderMode,
    toggleFullscreen,
    onFontSizeChange,
    maxFontSize,
    fontSizeSp,
  ]);

  const renderQuietFreePageDivider = (item: PageDividerStreamItem) => {
    const pageSaved = checkPageBookmarked(item.page);
    const prevPageFinished = item.page;
    return (
      <div
        key={item.id}
        dir={isAr ? "rtl" : "ltr"}
        onClick={handleSingleTap}
        style={{
          position: "absolute",
          top: item.topPx,
          left: 0,
          right: 0,
          height: item.heightPx,
          padding: "6px 4px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "100%",
            height: "100%",
            boxSizing: "border-box",
            borderRadius: 999,
            backgroundColor: colors.cardSurface,
            border: `1px solid ${colors.cardBorder}`,
            padding: "0 10px 0 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
            fontSize: 11.5,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: colors.textPrimary,
              fontWeight: 750,
              minWidth: 0,
            }}
          >
            <span style={{ color: colors.accentGold, display: "inline-flex" }}>
              <RubElHizbIcon size={13} />
            </span>
            <span className="tnum" style={{ whiteSpace: "nowrap" }}>
              {isAr
                ? `ص ${strings.formatNumber(item.page)} • ج ${strings.formatNumber(item.juz)}`
                : `p. ${item.page} • Juz ${item.juz}`}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleTogglePageBookmark(item.page);
              }}
              className="qt-tap-btn"
              style={{
                height: 27,
                padding: "0 9px",
                borderRadius: 999,
                backgroundColor: pageSaved
                  ? `${colors.accentGold}24`
                  : colors.pillBackground,
                border: `1px solid ${pageSaved ? colors.accentGold : colors.pillBorder}`,
                color: pageSaved ? colors.accentGold : colors.textSubtle,
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <UiIcon name="bookmark" size={12} filled={pageSaved} />
                <span>{pageSaved ? (isAr ? "محفوظة" : "Saved") : (isAr ? "علامة" : "Mark")}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFinishPageAt(prevPageFinished);
              }}
              className="qt-tap-btn tnum"
              style={{
                height: 27,
                padding: "0 10px",
                borderRadius: 999,
                backgroundColor: `${colors.accentEmerald}1e`,
                border: `1px solid ${colors.accentEmerald}77`,
                color: colors.accentEmerald,
                fontSize: 11,
                fontWeight: 800,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <CheckCircleIcon size={12} />
              <span>{isAr ? "الاكتفاء هنا" : "Finish Here"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderReaderSettingsPanelBody = (dockedInSidebar: boolean) => (
    <div
      style={{
        flex: 1,
        height: dockedInSidebar ? "100%" : undefined,
        overflowY: "auto",
        padding: dockedInSidebar
          ? "14px 16px 24px"
          : "13px 16px calc(18px + env(safe-area-inset-bottom, 0px))",
        display: "flex",
        flexDirection: "column",
        gap: 13,
      }}
    >
      {/* 1. Language Switcher (العربية / English) */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 800, color: colors.textPrimary }}>
          {isAr ? "اللغة" : "Language"}
        </span>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 6,
            width: 190,
          }}
        >
          {(
            [
              { code: "ar" as const, label: "العربية" },
              { code: "en" as const, label: "English" },
            ]
          ).map((lng) => {
            const active =
              lng.code === "ar"
                ? currentLanguage === "ar" ||
                  (currentLanguage === "system" && isAr)
                : currentLanguage === "en" ||
                  (currentLanguage === "system" && !isAr);
            return (
              <button
                key={lng.code}
                type="button"
                onClick={() => onLanguageSelect(lng.code)}
                className="qt-tap-btn"
                style={{
                  height: 33,
                  borderRadius: 10,
                  backgroundColor: active
                    ? `${colors.accentEmerald}24`
                    : colors.pillBackground,
                  border: `1.2px solid ${
                    active ? colors.accentEmerald : colors.pillBorder
                  }`,
                  color: active ? colors.accentEmerald : colors.textPrimary,
                  fontSize: 12.2,
                  fontWeight: active ? 850 : 700,
                }}
              >
                {lng.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Theme / Color + Font Size */}
      <div
        style={{
          borderRadius: 15,
          backgroundColor: colors.pillBackground,
          border: `1px solid ${colors.pillBorder}`,
          padding: "11px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <div style={{ fontSize: 12.4, fontWeight: 800, color: colors.textPrimary }}>
          {isAr ? "لون المظهر وحجم الخط" : "Theme Color & Font Size"}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 6,
          }}
        >
          {APP_THEMES.map((t) => {
            const sel = t.id === currentTheme;
            const tc = getThemeColors(t.id);
            const shortLabel =
              t.id === "oled"
                ? isAr
                  ? "أوليد"
                  : "OLED"
                : t.id === "dark"
                  ? isAr
                    ? "داكن"
                    : "Dark"
                  : t.id === "sepia"
                    ? isAr
                      ? "ورقي"
                      : "Sepia"
                    : isAr
                      ? "نهاري"
                      : "Light";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onThemeSelect(t.id)}
                className="qt-tap-btn"
                style={{
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: sel
                    ? `${colors.accentEmerald}24`
                    : colors.cardSurface,
                  border: `1.2px solid ${
                    sel ? colors.accentEmerald : colors.cardBorder
                  }`,
                  color: sel ? colors.accentEmerald : colors.textPrimary,
                  fontSize: 11.5,
                  fontWeight: sel ? 850 : 750,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                }}
              >
                <span
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: "50%",
                    backgroundColor: tc.background,
                    border: `1px solid ${tc.textSubtle}`,
                    flexShrink: 0,
                  }}
                />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={() => onFontSizeChange(Math.max(18, fontSizeSp - 2))}
            style={{
              width: 36,
              height: 32,
              borderRadius: 9,
              backgroundColor: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              color: colors.textPrimary,
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            A−
          </button>
          <input
            type="range"
            className="qt-slider"
            min={18}
            max={maxFontSize}
            value={Math.round(fontSizeSp)}
            onChange={(e) => onFontSizeChange(Number(e.target.value))}
            style={{ flex: 1 }}
          />
          <span
            className="tnum"
            style={{
              minWidth: 26,
              textAlign: "center",
              fontSize: 12,
              fontWeight: 850,
              color: colors.accentEmerald,
            }}
          >
            {strings.formatNumber(Math.round(fontSizeSp))}
          </span>
          <button
            type="button"
            onClick={() =>
              onFontSizeChange(Math.min(maxFontSize, fontSizeSp + 2))
            }
            style={{
              width: 36,
              height: 32,
              borderRadius: 9,
              backgroundColor: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              color: colors.accentEmerald,
              fontSize: 13.5,
              fontWeight: 850,
            }}
          >
            A+
          </button>
        </div>
      </div>

      {/* 3. Recitation Alerts: Show Mistakes + Tilawa v5 Tajweed Toggle + Mute Vibration */}
      <div
        style={{
          borderRadius: 15,
          backgroundColor: colors.pillBackground,
          border: `1px solid ${colors.pillBorder}`,
          padding: "11px 12px",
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
            gap: 10,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: FONT_WEIGHT.medium, color: colors.textPrimary }}>
            {isAr ? "إظهار ملاحظات النطق" : "Show pronunciation notes"}
          </span>
          <button
            type="button"
            role="switch"
            data-testid="toggle-show-mistakes-switch"
            aria-checked={voiceMistakesEnabled}
            onClick={() => onVoiceMistakesChange(!voiceMistakesEnabled)}
            className={`qt-switch ${voiceMistakesEnabled ? "checked" : ""}`}
          >
            <span className="qt-switch-thumb" />
          </button>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            paddingTop: 8,
            borderTop: `1px solid ${colors.cardBorder}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: FONT_WEIGHT.medium, color: colors.textPrimary }}>
              {isAr
                ? "ملاحظات التجويد والحركات"
                : "Tajweed & vowel check"}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            data-testid="toggle-tajweed-v5-switch"
            disabled={!voiceMistakesEnabled}
            aria-checked={tilawaState.tajweedMistakesEnabled}
            onClick={() => {
              const next = !tilawaState.tajweedMistakesEnabled;
              tilawaEngine.setTajweedMistakesEnabled(next);
              quranRepo.saveVoiceTajweedEnabled(next);
            }}
            className={`qt-switch ${
              voiceMistakesEnabled && tilawaState.tajweedMistakesEnabled
                ? "checked"
                : ""
            }`}
            style={{ opacity: voiceMistakesEnabled ? 1 : 0.45 }}
          >
            <span className="qt-switch-thumb" />
          </button>
        </div>

        {voiceMistakesEnabled && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "5px 10px",
              fontSize: 10.6,
              fontWeight: 750,
              color: colors.textSubtle,
              paddingTop: 2,
            }}
          >
            {(
              [
                { color: "#EF4444", label: isAr ? "حفظ" : "Word" },
                { color: "#A855F7", label: isAr ? "تجويد" : "Tajweed" },
                { color: "#F97316", label: isAr ? "مخارج/حركات" : "Harakah/Makhraj" },
                { color: "#FACC15", label: isAr ? "تجاوز" : "Skip" },
              ] as const
            ).map((leg) => (
              <span
                key={leg.label}
                style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    backgroundColor: leg.color,
                  }}
                />
                <span>{leg.label}</span>
              </span>
            ))}
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            paddingTop: 8,
            borderTop: `1px solid ${colors.cardBorder}`,
          }}
        >
          <span style={{ fontSize: 12.6, fontWeight: 750, color: colors.textPrimary }}>
            {isAr ? "كتم الاهتزاز عند الخطأ" : "Mute Vibration on Mistake"}
          </span>
          <button
            type="button"
            role="switch"
            data-testid="toggle-mute-vibration-switch"
            aria-checked={!voiceVibrateEnabled}
            onClick={() => onVoiceVibrateChange(!voiceVibrateEnabled)}
            className={`qt-switch ${!voiceVibrateEnabled ? "checked" : ""}`}
          >
            <span className="qt-switch-thumb" />
          </button>
        </div>
      </div>

      {/* 4. Tajweed Colors Toggle + Low-Text Visual Guide */}
      <div
        style={{
          borderRadius: 15,
          backgroundColor: colors.pillBackground,
          border: `1px solid ${colors.pillBorder}`,
          padding: "11px 12px",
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
            gap: 10,
          }}
        >
          <span style={{ fontSize: 12.6, fontWeight: 800, color: colors.textPrimary }}>
            {isAr ? "ألوان أحكام التجويد" : "Tajweed Color Coding"}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isTajweedEnabled}
            onClick={() => onTajweedEnabledChange(!isTajweedEnabled)}
            className={`qt-switch ${isTajweedEnabled ? "checked" : ""}`}
          >
            <span className="qt-switch-thumb" />
          </button>
        </div>

        <QuranComTajweedGuideChips
          variant="compact"
          isArabic={isAr}
          colors={colors}
        />
      </div>

      {/* 5. Quick Actions Row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={() => {
            if (dockedInSidebar) {
              setDesktopRightTab("niyyah");
            } else {
              setShowDisplayMenu(false);
              setShowNiyyahModal(true);
            }
          }}
          className="qt-tap-btn"
          style={{
            height: 34,
            padding: "0 11px",
            borderRadius: 10,
            backgroundColor: colors.pillBackground,
            border: `1px solid ${colors.pillBorder}`,
            color: colors.accentGold,
            fontSize: 11.8,
            fontWeight: 800,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <RubElHizbIcon size={13} />
            <span>{isAr ? "النية والفضائل" : "Intentions"}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          className="qt-tap-btn"
          style={{
            height: 34,
            padding: "0 11px",
            borderRadius: RADIUS.control,
            backgroundColor: isFullscreen
              ? `${colors.accentEmerald}18`
              : colors.pillBackground,
            border: `1px solid ${
              isFullscreen ? colors.accentEmerald : colors.pillBorder
            }`,
            color: isFullscreen ? colors.accentEmerald : colors.textPrimary,
            fontSize: 12,
            fontWeight: FONT_WEIGHT.medium,
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <UiIcon name={isFullscreen ? "minimize" : "maximize"} size={13} />
          <span>{isAr ? "ملء الشاشة" : "Fullscreen"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowDisplayMenu(false);
            onOpenSettings();
          }}
          className="qt-tap-btn"
          style={{
            flex: 1,
            minWidth: 130,
            height: 34,
            padding: "0 11px",
            borderRadius: 10,
            backgroundColor: colors.pillBackground,
            border: `1px solid ${colors.pillBorder}`,
            color: colors.textPrimary,
            fontSize: 11.8,
            fontWeight: 750,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          <SlidersGearIcon size={14} />
          <span>{isAr ? "المواقيت والختمة" : "Khatm & Prayer Times"}</span>
        </button>

        {activeWirdSlot && (
          <button
            type="button"
            onClick={() => {
              setShowDisplayMenu(false);
              activeWirdSlot.onDismiss();
            }}
            className="qt-tap-btn"
            style={{
              height: 34,
              padding: "0 11px",
              borderRadius: 10,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textSubtle,
              fontSize: 11.6,
              fontWeight: 700,
            }}
          >
            {isAr ? "السورة كاملة" : "Full Surah"}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100dvh",
        backgroundColor: colors.background,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* ROW 1: NON-OVERLAPPING TOP HEADER BAR (FULL-BLEED 3-PANE ALIGNED ON DESKTOP) */}
      <header
        dir={isAr ? "rtl" : "ltr"}
        style={{
          position: "relative",
          flexShrink: 0,
          zIndex: 34,
          backgroundColor: colors.background,
          borderBottom: `1px solid ${colors.cardBorder}`,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          className="qt-reader-header-inner"
          style={{
            width: "100%",
            maxWidth: isDesktop ? "100%" : 860,
            paddingTop: isDesktop ? 9 : "calc(8px + env(safe-area-inset-top, 0px))",
            paddingBottom: isDesktop ? 9 : 8,
            paddingLeft: isDesktop ? 18 : "calc(12px + env(safe-area-inset-left, 0px))",
            paddingRight: isDesktop ? 18 : "calc(12px + env(safe-area-inset-right, 0px))",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {/* Start Cluster: Back Button + Quran.com Nav Sidebar Toggle + Active Wird Badge */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => {
                setAutoScrollActive(false);
                onBackToHome();
              }}
              aria-label={strings.ui.backHome}
              title={strings.ui.backHome}
              className="qt-tap-btn"
              style={{
                width: isDesktop ? "auto" : 36,
                height: 36,
                padding: isDesktop ? "0 12px" : 0,
                gap: 6,
                borderRadius: RADIUS.control,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: colors.textSecondary,
                fontSize: 13,
                fontWeight: FONT_WEIGHT.medium,
                flexShrink: 0,
              }}
            >
              <UiIcon name="arrow-back" size={16} />
              {isDesktop && (
                <span style={{ color: colors.textPrimary }}>
                  {strings.ui.backHome}
                </span>
              )}
            </button>

            {isDesktop && (
              <button
                type="button"
                data-testid="desktop-nav-sidebar-toggle"
                onClick={() => toggleDesktopNavSidebar()}
                title={
                  isAr
                    ? "إظهار أو طي فهرس السور والأجزاء والصفحات الجانبي ([)"
                    : "Toggle Surah, Juz & Page Navigation Sidebar ([)"
                }
                className="qt-tap-btn"
                style={{
                  height: 36,
                  padding: "0 11px",
                  borderRadius: 11,
                  backgroundColor: desktopNavOpen
                    ? `${colors.accentEmerald}20`
                    : colors.pillBackground,
                  border: `1px solid ${
                    desktopNavOpen ? colors.accentEmerald : colors.pillBorder
                  }`,
                  color: desktopNavOpen
                    ? colors.accentEmerald
                    : colors.textPrimary,
                  fontSize: 12,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  whiteSpace: "nowrap",
                }}
              >
                <UiIcon name="list" size={15} />
                <span>{isAr ? "الفهرس" : "Index"}</span>
              </button>
            )}

            {isDesktop && activeWirdSlot && (
              <span
                className="tnum"
                style={{
                  padding: "5px 11px",
                  borderRadius: 999,
                  backgroundColor: `${colors.accentEmerald}1c`,
                  border: `1px solid ${colors.accentEmerald}66`,
                  color: colors.accentEmerald,
                  fontSize: 11.4,
                  fontWeight: 850,
                  whiteSpace: "nowrap",
                }}
              >
                {activeWirdSlot.label} • {activeWirdSlot.pages.length} {isAr ? "ص" : "p"}
              </span>
            )}
          </div>

          {/* Center Surah & Page Quick-Jump Pill + Top Bookmark Toggle Beside Surah Name */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (isDesktop) {
                  if (desktopNavOpen) {
                    setNavFocusSearchNonce((n) => n + 1);
                  } else {
                    toggleDesktopNavSidebar(true);
                    setNavFocusSearchNonce((n) => n + 1);
                  }
                } else {
                  setShowDisplayMenu(false);
                  setShowQuickJumpModal(true);
                }
              }}
              style={{
                minWidth: 0,
                borderRadius: 11,
                padding: "2px 8px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  maxWidth: "100%",
                }}
              >
                <span
                  className="qt-reader-surah-title"
                  style={{
                    color: colors.textPrimary,
                    fontWeight: 800,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {strings.readerTopSurahTitle(
                    activeDisplaySurah.id,
                    strings.surahName(activeDisplaySurah)
                  )}
                </span>
                <span
                  style={{
                    color: colors.accentEmerald,
                    fontSize: 9.5,
                    flexShrink: 0,
                  }}
                >
                  ▼
                </span>
                {isDesktop && <span className="qt-kbd">Ctrl K</span>}
              </div>
              <div
                className="tnum qt-reader-surah-meta"
                style={{
                  color: colors.textSubtle,
                  fontWeight: 650,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: "100%",
                }}
              >
                {isAr
                  ? `ص ${strings.formatNumber(currentPage)} • جزء ${strings.formatNumber(currentJuz)} • آية ${strings.formatNumber(currentReadingVerseNumber)}`
                  : `p. ${currentPage} • Juz ${currentJuz} • Ayah ${currentReadingVerseNumber}`}
              </div>
            </button>

            {/* Bookmark Icon Positioned Right Next to Surah Name in Top Bar */}
            <button
              type="button"
              onClick={handleQuickBookmarkTap}
              data-testid="top-surah-bookmark-btn"
              aria-label={
                isCurrentAyahBookmarked
                  ? isAr
                    ? "إزالة العلامة"
                    : "Remove bookmark"
                  : isAr
                    ? "حفظ علامة"
                    : "Add bookmark"
              }
              title={
                isAr
                  ? `علامة مرجعية (${strings.surahName(activeDisplaySurah)} • آية ${strings.formatNumber(targetBookmarkAyah)})`
                  : `Bookmark ${strings.surahName(activeDisplaySurah)} : ${targetBookmarkAyah}`
              }
              className="qt-tap-btn"
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                backgroundColor: isCurrentAyahBookmarked
                  ? `${colors.accentGold}28`
                  : colors.pillBackground,
                border: `1px solid ${
                  isCurrentAyahBookmarked ? colors.accentGold : colors.pillBorder
                }`,
                color: isCurrentAyahBookmarked
                  ? colors.accentGold
                  : colors.textSubtle,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <path
                  d="M6.5 4.2h11a1.5 1.5 0 0 1 1.5 1.5v14.6l-7-4.2-7 4.2V5.7a1.5 1.5 0 0 1 1.5-1.5Z"
                  fill={isCurrentAyahBookmarked ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>

          {/* Right Action Cluster: Mode Switcher + Desktop Side Study & Font Stepper + Gear */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: isDesktop ? 8 : 5,
              flexShrink: 0,
            }}
          >
            {isDesktop ? (
              <div
                role="group"
                aria-label={isAr ? "وضع القراءة" : "Reading Mode"}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: 3,
                  gap: 3,
                  borderRadius: 12,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                }}
              >
                <button
                  type="button"
                  data-testid={readerMode === "tadabbur" ? "single-mode-toggle-btn" : "desktop-mode-mushaf-btn"}
                  onClick={() => {
                    if (readerMode !== "mushaf") handleToggleReaderMode();
                  }}
                  className="qt-tap-btn"
                  style={{
                    height: 30,
                    padding: "0 11px",
                    borderRadius: 9,
                    backgroundColor:
                      readerMode === "mushaf"
                        ? `${colors.accentGold}24`
                        : "transparent",
                    border: `1px solid ${
                      readerMode === "mushaf"
                        ? `${colors.accentGold}77`
                        : "transparent"
                    }`,
                    color:
                      readerMode === "mushaf"
                        ? colors.accentGold
                        : colors.textSubtle,
                    fontSize: 12,
                    fontWeight: readerMode === "mushaf" ? 850 : 700,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <UiIcon name="book" size={14} />
                  <span>{strings.ui.mushafView}</span>
                </button>
                <button
                  type="button"
                  data-testid={readerMode === "mushaf" ? "single-mode-toggle-btn" : "desktop-mode-tadabbur-btn"}
                  onClick={() => {
                    if (readerMode !== "tadabbur") handleToggleReaderMode();
                  }}
                  className="qt-tap-btn"
                  style={{
                    height: 30,
                    padding: "0 11px",
                    borderRadius: 9,
                    backgroundColor:
                      readerMode === "tadabbur"
                        ? `${colors.accentEmerald}24`
                        : "transparent",
                    border: `1px solid ${
                      readerMode === "tadabbur"
                        ? `${colors.accentEmerald}77`
                        : "transparent"
                    }`,
                    color:
                      readerMode === "tadabbur"
                        ? colors.accentEmerald
                        : colors.textSubtle,
                    fontSize: 12,
                    fontWeight: readerMode === "tadabbur" ? 850 : 700,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <UiIcon name="scroll" size={14} />
                  <span>{strings.ui.tadabburView}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="single-mode-toggle-btn"
                onClick={handleToggleReaderMode}
                title={
                  readerMode === "mushaf"
                    ? isAr
                      ? "التبديل إلى وضع التدبر والتفسير"
                      : "Switch to Tadabbur & Tafsir view"
                    : isAr
                      ? "التبديل إلى وضع المصحف"
                      : "Switch to Mushaf view"
                }
                className="qt-tap-btn qt-mode-toggle-btn"
                style={{
                  height: 36,
                  borderRadius: 11,
                  backgroundColor:
                    readerMode === "tadabbur"
                      ? `${colors.accentEmerald}22`
                      : `${colors.accentGold}1e`,
                  border: `1.2px solid ${
                    readerMode === "tadabbur"
                      ? `${colors.accentEmerald}77`
                      : `${colors.accentGold}77`
                  }`,
                  color:
                    readerMode === "tadabbur"
                      ? colors.accentEmerald
                      : colors.accentGold,
                  fontSize: 12,
                  fontWeight: 850,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                }}
              >
                <span className="qt-mode-toggle-icon" style={{ display: "inline-flex" }}>
                  <UiIcon name={readerMode === "mushaf" ? "scroll" : "book"} size={14} />
                </span>
                <span>
                  {readerMode === "mushaf"
                    ? isAr
                      ? "تدبر"
                      : "Tadabbur"
                    : isAr
                      ? "مصحف"
                      : "Mushaf"}
                </span>
              </button>
            )}

            {isDesktop && (
              <button
                type="button"
                data-testid="desktop-side-inspector-toggle"
                onClick={() => toggleDesktopRightTab("study")}
                title={
                  isAr
                    ? "فتح أو إغلاق شريط التفسير والجذور الجانبي (I)"
                    : "Toggle side-by-side Tafsir & Word Sidebar (I)"
                }
                className="qt-tap-btn"
                style={{
                  height: 36,
                  padding: "0 11px",
                  borderRadius: 11,
                  backgroundColor:
                    desktopRightTab === "study"
                      ? `${colors.accentEmerald}22`
                      : colors.pillBackground,
                  border: `1px solid ${
                    desktopRightTab === "study"
                      ? colors.accentEmerald
                      : colors.pillBorder
                  }`,
                  color:
                    desktopRightTab === "study"
                      ? colors.accentEmerald
                      : colors.textPrimary,
                  fontSize: 11.8,
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  whiteSpace: "nowrap",
                }}
              >
                <UiIcon name="book-marked" size={14} />
                <span>{strings.ui.tafsirTab}</span>
                <span className="qt-kbd">I</span>
              </button>
            )}

            {isWideDesktop && (
              <div
                className="tnum"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  height: 36,
                  padding: "0 4px",
                  gap: 2,
                  borderRadius: 11,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                }}
              >
                <button
                  type="button"
                  onClick={() => onFontSizeChange(Math.max(18, fontSizeSp - 2))}
                  title={isAr ? "تصغير الخط (-)" : "Smaller text (-)"}
                  className="qt-tap-btn"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    fontSize: 11.5,
                    fontWeight: 850,
                    color: colors.textPrimary,
                  }}
                >
                  A−
                </button>
                <span
                  style={{
                    minWidth: 26,
                    textAlign: "center",
                    fontSize: 11.5,
                    fontWeight: 850,
                    color: colors.accentEmerald,
                  }}
                >
                  {Math.round(fontSizeSp)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onFontSizeChange(Math.min(maxFontSize, fontSizeSp + 2))
                  }
                  title={isAr ? "تكبير الخط (+)" : "Larger text (+)"}
                  className="qt-tap-btn"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    fontSize: 11.8,
                    fontWeight: 850,
                    color: colors.accentEmerald,
                  }}
                >
                  A+
                </button>
              </div>
            )}

            {/* Settings Gear Icon (Opens Docked Right Sidebar on Desktop, Bottom Sheet on Mobile) */}
            <button
              type="button"
              data-testid="reader-settings-gear-btn"
              aria-label={isAr ? "إعدادات القراءة" : "Reader settings"}
              title={isAr ? "إعدادات القراءة والتجويد والتنبيهات" : "Reader, Tajweed & Alert Settings"}
              onClick={() => {
                if (isDesktop) {
                  toggleDesktopRightTab("settings");
                } else {
                  setShowDisplayMenu((v) => !v);
                }
              }}
              className="qt-tap-btn"
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                backgroundColor: (isDesktop ? desktopRightTab === "settings" : showDisplayMenu)
                  ? `${colors.accentEmerald}26`
                  : colors.pillBackground,
                border: `1px solid ${
                  (isDesktop ? desktopRightTab === "settings" : showDisplayMenu)
                    ? colors.accentEmerald
                    : colors.pillBorder
                }`,
                color: (isDesktop ? desktopRightTab === "settings" : showDisplayMenu)
                  ? colors.accentEmerald
                  : colors.textPrimary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SlidersGearIcon size={17} />
            </button>
          </div>
        </div>
      </header>

      {/* ROW 2: 3-PANE QURAN.COM WORKSPACE (START NAV SIDEBAR + EXPANSIVE QURAN CANVAS + END STUDIO/STUDY/SETTINGS SIDEBAR) */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "row",
        }}
      >
        {isDesktop && (
          <DesktopReaderNavSidebar
            isOpen={desktopNavOpen}
            widthPx={isWideDesktop ? 306 : 278}
            currentSurahId={currentReadingSurahId}
            currentVerseNumber={currentReadingVerseNumber}
            currentPage={currentPage}
            currentJuz={currentJuz}
            activeWirdPages={activeWirdSlot?.pages}
            activeWirdLabel={activeWirdSlot?.label}
            focusSearchNonce={navFocusSearchNonce}
            strings={strings}
            colors={colors}
            onSelectSurahAndVerse={(targetSid, targetVid) =>
              jumpToVerseDirect(targetSid, targetVid)
            }
            onSelectPage={(pg) => scrollToWirdPageInStream(pg)}
            onClose={() => toggleDesktopNavSidebar(false)}
          />
        )}

        <div
          style={{
            flex: 1,
            minWidth: 0,
            height: "100%",
            position: "relative",
            overflow: "hidden",
          }}
        >
        {readerMode === "tadabbur" ? (
          <TadabburStudyView
            surahId={studyJumpTarget.surahId}
            verses={isWirdStream ? wirdVerses : verses}
            initialVerse={studyJumpTarget.verseNumber}
            isWirdStream={isWirdStream}
            renderInlineSurahHeaders={isWirdStream}
            externalScrollRef={tadabburScrollRef}
            containerWidth={containerWidth}
            fontSizeSp={fontSizeSp}
            isTajweedEnabled={isTajweedEnabled}
            bookmarkedSet={bookmarkedSet}
            bookmarkedKeySet={bookmarkedKeySet}
            activeVoiceWordKey={activeVoiceKey}
            activeVoiceSurah={activeVoiceSurah}
            activeVoiceAyah={activeAyah}
            mistakeWordMap={mistakeWordMap}
            playingWbwWordKey={activeInspectedWordKey}
            strings={strings}
            colors={colors}
            activeWirdSlot={activeWirdSlot}
            effectiveWirdPages={wirdPages}
            pagesReadToday={pagesReadToday}
            dailyPagesGoal={dailyPagesGoal}
            onLogFreeWirdPages={handleSafeLogFreePages}
            onOpenPage={scrollToWirdPageInStream}
            onToggleBookmark={(sid, vid) => {
              onToggleBookmark(sid, vid);
            }}
            onWordTap={handleWordTap}
            onJumpToConnectedVerse={handleJumpWithReturn}
            onStopKhatmAtAyah={onStopKhatmAtAyah}
            onFinishPageAt={onFinishPageAt}
            onTogglePageBookmark={handleTogglePageBookmark}
            isPageBookmarked={checkPageBookmarked}
            khatmStoppedAtVerseKey={khatmStoppedAtVerseKey}
            selectedSidebarVerseKey={
              hasDockedRightSidebar && desktopRightTab === "study"
                ? selectedVerse?.verseKey ?? null
                : null
            }
            onOpenAyahInSidebar={handleOpenAyahInSidebar}
            onCurrentVerseChange={(vNum, vSid) => {
              markUserActed();
              const nowWall = Date.now();
              const prevTad = lastTadabburEmitSampleRef.current;
              const dt = nowWall - prevTad.ms;
              if (
                dt > 0 &&
                dt < 1100 &&
                Math.abs(vNum - prevTad.ayah) >= 6 &&
                !tilawaState.isListening
              ) {
                lastFastScrollMsRef.current = nowWall;
                hadFastJumpBeforeDwellRef.current = true;
                quranRepo.breakReadingSession();
              }
              lastTadabburEmitSampleRef.current = { ayah: vNum, ms: nowWall };
              setVisibleMushafPage(null);
              if (vSid) setCurrentReadingSurahId(vSid);
              setCurrentReadingVerseNumber(vNum);
            }}
            headerSlot={
              <div>
                <NiyyahSessionPill
                  surahId={currentReadingSurahId}
                  currentPage={currentPage}
                  activePages={
                    isWirdStream ? wirdPages : [currentPage]
                  }
                  renewedInSession={niyyahRenewedInSession}
                  strings={strings}
                  colors={colors}
                  onOpen={() =>
                    isDesktop
                      ? toggleDesktopRightTab("niyyah")
                      : setShowNiyyahModal(true)
                  }
                />
                {!isWirdStream && (
                  <>
                    <SurahOrnamentHeaderBanner
                      surah={surah}
                      availableWidthPx={isDesktop ? Math.min(960, containerWidth) : Math.min(620, containerWidth)}
                      isDarkTheme={colors.isDark}
                      themeId={colors.themeId}
                      onTap={handleSingleTap}
                    />
                    <SurahIntroCard
                      surahId={surahId}
                      strings={strings}
                      colors={colors}
                      onJumpToAyah={(ay) => jumpToVerseDirect(surahId, ay)}
                      onNavigateToSurah={(targetSid) =>
                        handleJumpWithReturn(
                          targetSid,
                          1,
                          surahId,
                          currentReadingVerseNumber
                        )
                      }
                      onJumpToVerse={(targetSid, targetAy) =>
                        handleJumpWithReturn(
                          targetSid,
                          targetAy,
                          surahId,
                          currentReadingVerseNumber
                        )
                      }
                    />
                    {hasBismillah && (
                      <div style={{ paddingTop: 6, paddingBottom: 12 }}>
                        <BismillahOrnamentBanner
                          surahId={surahId}
                          availableWidthPx={isDesktop ? Math.min(960, containerWidth) : Math.min(620, containerWidth)}
                          isDarkTheme={colors.isDark}
                          themeId={colors.themeId}
                          isTajweedEnabled={isTajweedEnabled}
                          onTap={handleSingleTap}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            }
            footerSlot={
              isWirdStream && activeWirdSlot ? (
                <WirdEndUnlockFooter
                  scrollContainerRef={tadabburScrollRef}
                  readerMode="tadabbur"
                  wirdLabel={activeWirdSlot.label}
                  baseWirdPageCount={activeWirdSlot.basePageCount}
                  effectivePages={wirdPages}
                  extraUnlockedCount={activeWirdSlot.extraCount}
                  wirdDone={activeWirdSlot.done}
                  nextPeekPage={nextPeekPage}
                  fontSizeSp={fontSizeSp}
                  containerWidth={containerWidth}
                  isTajweedEnabled={isTajweedEnabled}
                  strings={strings}
                  colors={colors}
                  onCompleteWird={handleRequestCompleteWird}
                  onUnlockExtraPage={activeWirdSlot.onUnlockExtraPage}
                  onUndoExtraPage={activeWirdSlot.onUndoExtraPage}
                />
              ) : (
                <div
                  dir="rtl"
                  style={{
                    width: "100%",
                    display: "flex",
                    gap: 12,
                    padding: "16px 4px 20px",
                  }}
                >
                  <button
                    type="button"
                    disabled={surahId <= 1}
                    onClick={() => onNavigateToSurah(surahId - 1, 1)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      borderRadius: 999,
                      backgroundColor:
                        surahId > 1
                          ? `${colors.accentEmerald}1f`
                          : colors.cardSurface,
                      border: `1.5px solid ${
                        surahId > 1
                          ? `${colors.accentEmerald}73`
                          : colors.cardBorder
                      }`,
                      color:
                        surahId > 1
                          ? colors.accentEmerald
                          : `${colors.textSubtle}66`,
                      fontSize: 13,
                      fontWeight: 700,
                      padding: "12px 10px",
                    }}
                  >
                    {strings.prevSurahButton(
                      surahId > 1
                        ? strings.surahTitlePrefix(
                            strings.surahName(quranRepo.getSurah(surahId - 1))
                          )
                        : strings.surahStartLabel
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={surahId >= 114}
                    onClick={() => onNavigateToSurah(surahId + 1, 1)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      borderRadius: 999,
                      backgroundColor:
                        surahId < 114
                          ? `${colors.accentEmerald}1f`
                          : colors.cardSurface,
                      border: `1.5px solid ${
                        surahId < 114
                          ? `${colors.accentEmerald}73`
                          : colors.cardBorder
                      }`,
                      color:
                        surahId < 114
                          ? colors.accentEmerald
                          : `${colors.textSubtle}66`,
                      fontSize: 13,
                      fontWeight: 700,
                      padding: "12px 10px",
                    }}
                  >
                    {strings.nextSurahButton(
                      surahId < 114
                        ? strings.surahTitlePrefix(
                            strings.surahName(quranRepo.getSurah(surahId + 1))
                          )
                        : strings.surahEndLabel
                    )}
                  </button>
                </div>
              )
            }
          />
        ) : (
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            onClick={() => {
              if (!isDesktop && showDisplayMenu) setShowDisplayMenu(false);
            }}
            style={{
              width: "100%",
              height: "100%",
              overflowY: "auto",
              overflowX: "hidden",
              overscrollBehaviorY: "contain",
              overflowAnchor: "none",
              paddingTop: isDesktop ? 18 : 12,
              paddingLeft: isDesktop ? 28 : "calc(12px + env(safe-area-inset-left, 0px))",
              paddingRight: isDesktop ? 28 : "calc(12px + env(safe-area-inset-right, 0px))",
              paddingBottom: isDesktop ? 36 : 24,
              WebkitOverflowScrolling: "touch",
            }}
          >
            <div
              ref={contentWrapperRef}
              style={{
                width: "100%",
                maxWidth: desktopMushafMaxWidth,
                margin: "0 auto",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {isWirdStream ? (
                /* CONTINUOUS MULTI-SURAH WIRD STREAM: Loads all Wird pages together across Surahs! */
                <>
                  {!wirdBaseFontsReady ? (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        padding: "64px 0",
                      }}
                    >
                      <div className="qt-spinner" />
                    </div>
                  ) : (
                    wirdPageBlocks.map((block, blockIdx) => (
                      <WirdPageBlockView
                        key={`wird_pg_${block.page}`}
                        block={block}
                        blockIdx={blockIdx}
                        prevBlockPage={blockIdx > 0 ? wirdPageBlocks[blockIdx - 1].page : null}
                        totalWirdPages={wirdPages.length}
                        wirdLabel={activeWirdSlot?.label ?? (isAr ? "الورد" : "Wird")}
                        scrollContainerRef={scrollContainerRef}
                        containerWidth={containerWidth}
                        fontSizeSp={effectiveMushafFontPx}
                        lineHeightPx={lineHeightPx}
                        selectedVerseKey={selectedVerse?.verseKey ?? null}
                        bookmarkedSet={bookmarkedSet}
                        bookmarkedKeySet={bookmarkedKeySet}
                        isTajweedEnabled={isTajweedEnabled}
                        activeVoiceKey={activeVoiceKey}
                        activeInspectedWordKey={activeInspectedWordKey}
                        mistakeWordMap={mistakeWordMap}
                        voiceHighlightOpacity={voiceHighlightOpacity}
                        strings={strings}
                        colors={colors}
                        onSingleTap={handleSingleTap}
                        onWordTap={handleCanvasWordTap}
                        onAyahNumberTap={handleAyahNumberTap}
                        onLongPressVerse={handleLongPressVerse}
                        onJumpToAyah={jumpToVerseDirect}
                        onJumpWithReturn={handleJumpWithReturn}
                        isPageBookmarked={checkPageBookmarked(block.page)}
                        onTogglePageBookmark={handleTogglePageBookmark}
                        onFinishPageAt={onFinishPageAt}
                        onUndoExtraPage={activeWirdSlot?.onUndoExtraPage}
                      />
                    ))
                  )}

                  {/* End-of-Wird Card + Gradient-Faded Next-Page Peek + 2-Stage Pull-Up Unlock */}
                  {wirdBaseFontsReady && activeWirdSlot && (
                    <WirdEndUnlockFooter
                      scrollContainerRef={scrollContainerRef}
                      readerMode="mushaf"
                      wirdLabel={activeWirdSlot.label}
                      baseWirdPageCount={activeWirdSlot.basePageCount}
                      effectivePages={wirdPages}
                      extraUnlockedCount={activeWirdSlot.extraCount}
                      wirdDone={activeWirdSlot.done}
                      nextPeekPage={nextPeekPage}
                      fontSizeSp={effectiveMushafFontPx}
                      containerWidth={containerWidth}
                      isTajweedEnabled={isTajweedEnabled}
                      strings={strings}
                      colors={colors}
                      onCompleteWird={handleRequestCompleteWird}
                      onUnlockExtraPage={activeWirdSlot.onUnlockExtraPage}
                      onUndoExtraPage={activeWirdSlot.onUndoExtraPage}
                    />
                  )}
                </>
              ) : (
                /* FREE SINGLE-SURAH BROWSE MODE (Non-Overlapping Header + Quiet Page Markers) */
                <>
                  <div ref={mushafHeaderRef}>
                    {/* Opening Page Strip with Page Bookmark & Page Finish */}
                    <div
                      dir={isAr ? "rtl" : "ltr"}
                      style={{
                        margin: "0 auto 10px",
                        width: "100%",
                        maxWidth: "100%",
                        padding: "6px 14px",
                        borderRadius: 999,
                        backgroundColor: `${colors.cardSurface}cc`,
                        border: `1px solid ${colors.cardBorder}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        fontSize: 11.4,
                      }}
                    >
                      <span className="tnum" style={{ fontWeight: 750, color: colors.textPrimary }}>
                        {isAr
                          ? `ص ${strings.formatNumber(surah.startPage)} من 604`
                          : `Page ${surah.startPage} of 604`}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        <button
                          type="button"
                          onClick={() => handleTogglePageBookmark(surah.startPage)}
                          className="qt-tap-btn"
                          style={{
                            height: 26,
                            padding: "0 9px",
                            borderRadius: 999,
                            backgroundColor: checkPageBookmarked(surah.startPage)
                              ? `${colors.accentGold}24`
                              : colors.pillBackground,
                            border: `1px solid ${
                              checkPageBookmarked(surah.startPage)
                                ? colors.accentGold
                                : colors.pillBorder
                            }`,
                            color: checkPageBookmarked(surah.startPage)
                              ? colors.accentGold
                              : colors.textSubtle,
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <UiIcon
                              name="bookmark"
                              size={12}
                              filled={checkPageBookmarked(surah.startPage)}
                            />
                            <span>
                              {checkPageBookmarked(surah.startPage)
                                ? isAr
                                  ? "محفوظة"
                                  : "Saved"
                                : isAr
                                  ? "علامة"
                                  : "Mark"}
                            </span>
                          </span>
                        </button>
                      </div>
                    </div>

                    <SurahOrnamentHeaderBanner
                      surah={surah}
                      availableWidthPx={containerWidth}
                      isDarkTheme={colors.isDark}
                      themeId={colors.themeId}
                      onTap={handleSingleTap}
                    />

                    <SurahIntroCard
                      surahId={surahId}
                      strings={strings}
                      colors={colors}
                      compactMode={true}
                      onJumpToAyah={(ay) => jumpToVerseDirect(surahId, ay)}
                      onNavigateToSurah={(targetSid) =>
                        handleJumpWithReturn(
                          targetSid,
                          1,
                          surahId,
                          currentReadingVerseNumber
                        )
                      }
                      onJumpToVerse={(targetSid, targetAy) =>
                        handleJumpWithReturn(
                          targetSid,
                          targetAy,
                          surahId,
                          currentReadingVerseNumber
                        )
                      }
                    />

                    {hasBismillah ? (
                      <div style={{ paddingTop: 10, paddingBottom: 16 }}>
                        <BismillahOrnamentBanner
                          surahId={surahId}
                          availableWidthPx={containerWidth}
                          isDarkTheme={colors.isDark}
                          themeId={colors.themeId}
                          isTajweedEnabled={isTajweedEnabled}
                          onTap={handleSingleTap}
                        />
                      </div>
                    ) : (
                      <div style={{ height: 12 }} />
                    )}
                  </div>

                  {!fontsReady ? (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        padding: "64px 0",
                      }}
                    >
                      <div className="qt-spinner" />
                    </div>
                  ) : (
                    <div
                      style={{
                        position: "relative",
                        width: "100%",
                        height: `${streamData.totalStreamHeight}px`,
                        flexShrink: 0,
                      }}
                    >
                      {visibleStreamItems.map((item) =>
                        item.kind === "line" ? (
                          <div
                            key={item.id}
                            style={{
                              position: "absolute",
                              top: item.topPx,
                              left: 0,
                              right: 0,
                              height: item.heightPx,
                            }}
                          >
                            <TajweedCenteredLineRow
                              line={item.line}
                              widthPx={containerWidth}
                              fontSizePx={effectiveMushafFontPx}
                              selectedVerseKey={
                                selectedVerse?.verseKey ?? null
                              }
                              bookmarkedVerseNums={bookmarkedSet}
                              bookmarkedVerseKeys={bookmarkedKeySet}
                              isDarkTheme={colors.isDark}
                              themeId={colors.themeId}
                              isTajweedEnabled={isTajweedEnabled}
                              activeVoiceWordKey={activeVoiceKey}
                              activeInspectedWordKey={activeInspectedWordKey}
                              mistakeWordKeys={mistakeWordMap}
                              voiceHighlightOpacity={voiceHighlightOpacity}
                              onSingleTapEmptyOrWord={handleSingleTap}
                              onWordTap={handleCanvasWordTap}
                              onAyahNumberTap={handleAyahNumberTap}
                              onLongPressVerse={handleLongPressVerse}
                            />
                          </div>
                        ) : (
                          renderQuietFreePageDivider(item)
                        )
                      )}
                    </div>
                  )}

                  {isLoadingMoreChunk && (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "center",
                        padding: "20px 0",
                      }}
                    >
                      <div
                        className="qt-spinner"
                        style={{ width: 24, height: 24 }}
                      />
                    </div>
                  )}

                  {readyChunks >= totalChunks && (
                    <div
                      dir="rtl"
                      style={{
                        width: "100%",
                        maxWidth: 1040,
                        margin: "0 auto",
                        display: "flex",
                        gap: 12,
                        padding: "20px 4px 18px",
                      }}
                    >
                      <button
                        disabled={surahId <= 1}
                        onClick={() => {
                          setAutoScrollActive(false);
                          onNavigateToSurah(surahId - 1, 1);
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          borderRadius: 999,
                          backgroundColor:
                            surahId > 1
                              ? `${colors.accentEmerald}1f`
                              : colors.cardSurface,
                          border: `1.5px solid ${
                            surahId > 1
                              ? `${colors.accentEmerald}73`
                              : colors.cardBorder
                          }`,
                          color:
                            surahId > 1
                              ? colors.accentEmerald
                              : `${colors.textSubtle}66`,
                          fontSize: 13.5,
                          fontWeight: 700,
                          padding: "13px 10px",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {strings.prevSurahButton(
                          surahId > 1
                            ? strings.surahTitlePrefix(
                                strings.surahName(
                                  quranRepo.getSurah(surahId - 1)
                                )
                              )
                            : strings.surahStartLabel
                        )}
                      </button>

                      <button
                        disabled={surahId >= 114}
                        onClick={() => {
                          setAutoScrollActive(false);
                          onNavigateToSurah(surahId + 1, 1);
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          borderRadius: 999,
                          backgroundColor:
                            surahId < 114
                              ? `${colors.accentEmerald}1f`
                              : colors.cardSurface,
                          border: `1.5px solid ${
                            surahId < 114
                              ? `${colors.accentEmerald}73`
                              : colors.cardBorder
                          }`,
                          color:
                            surahId < 114
                              ? colors.accentEmerald
                              : `${colors.textSubtle}66`,
                          fontSize: 13.5,
                          fontWeight: 700,
                          padding: "13px 10px",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {strings.nextSurahButton(
                          surahId < 114
                            ? strings.surahTitlePrefix(
                                strings.surahName(
                                  quranRepo.getSurah(surahId + 1)
                                )
                              )
                            : strings.surahEndLabel
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        </div>

        {/* UNIFIED NON-BLOCKING DESKTOP END SIDEBAR (STUDY, SHEIKH, SPEED, SETTINGS & NIYYAH — ZERO POPUPS!) */}
        {hasDockedRightSidebar && (
          <aside
            aria-label={
              isAr
                ? "الشريط الجانبي للتفسير والقارئ والإعدادات"
                : "Docked Study, Audio & Settings Sidebar"
            }
            data-testid="desktop-docked-inspector"
            className={
              isAr ? "qt-inspector-panel-rtl" : "qt-inspector-panel-ltr"
            }
            style={{
              width: isWideDesktop ? 436 : 394,
              flexShrink: 0,
              height: "100%",
              borderInlineStart: `1px solid ${colors.cardBorder}`,
              backgroundColor: colors.background,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              zIndex: 26,
            }}
          >
            {/* Unified Top 5-Tab Switcher + Collapse Button */}
            <div
              style={{
                padding: "8px 10px",
                backgroundColor: colors.cardSurface,
                borderBottom: `1px solid ${colors.cardBorder}`,
                display: "flex",
                alignItems: "center",
                gap: 4,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  gap: 3,
                  padding: 3,
                  borderRadius: 11,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                }}
              >
                {(
                  [
                    { id: "study", iconName: "book-marked" as UiIconName, label: strings.ui.tafsirTab },
                    { id: "sheikh", iconName: "headphones" as UiIconName, label: strings.ui.reciterTab },
                    { id: "speed", iconName: "gauge" as UiIconName, label: strings.ui.speedTab },
                    { id: "settings", iconName: "sliders" as UiIconName, label: strings.ui.displayTab },
                    { id: "niyyah", iconName: "compass" as UiIconName, label: strings.ui.niyyahTab },
                  ] as const
                ).map((item) => {
                  const active = desktopRightTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (
                          item.id === "study" &&
                          !inspectedWord &&
                          !selectedVerse
                        ) {
                          const found =
                            currentVisibleVerse ??
                            quranRepo.getVersesForSurah(currentReadingSurahId)[0] ??
                            null;
                          if (found) setSelectedVerse(found);
                        }
                        setDesktopRightTab(item.id);
                      }}
                      className="qt-tap-btn"
                      style={{
                        height: 30,
                        borderRadius: RADIUS.control,
                        backgroundColor: active
                          ? colors.cardSurface
                          : "transparent",
                        border: `1px solid ${
                          active ? colors.cardBorder : "transparent"
                        }`,
                        color: active
                          ? colors.accentEmerald
                          : colors.textSubtle,
                        fontSize: 11,
                        fontWeight: active
                          ? FONT_WEIGHT.semibold
                          : FONT_WEIGHT.regular,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 4,
                        padding: "0 4px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.id === "niyyah" ? (
                        <RubElHizbIcon size={12} />
                      ) : (
                        <UiIcon name={item.iconName} size={13} />
                      )}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setInspectedWord(null);
                  setSelectedVerse(null);
                  setDesktopRightTab(null);
                }}
                aria-label={
                  isAr ? "إغلاق الشريط الجانبي" : "Collapse side panel"
                }
                title={isAr ? "إغلاق الشريط الجانبي (Esc)" : "Close sidebar (Esc)"}
                className="qt-tap-btn"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSecondary,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <UiIcon name="close" size={14} />
              </button>
            </div>

            {/* Sub-tab switcher when BOTH an Ayah and a Word are active in Study tab */}
            {desktopRightTab === "study" && selectedVerse && inspectedWord && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 6,
                  padding: "7px 12px",
                  backgroundColor: colors.cardSurface,
                  borderBottom: `1px solid ${colors.cardBorder}`,
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  onClick={() => setInspectedWord(null)}
                  className="qt-tap-btn"
                  style={{
                    height: 29,
                    borderRadius: 9,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textSubtle,
                    fontSize: 11.4,
                    fontWeight: 800,
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <UiIcon name="scroll" size={13} />
                    <span>{isAr ? "تفسير الآية" : "Ayah Tafsir"}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="qt-tap-btn"
                  style={{
                    height: 29,
                    borderRadius: RADIUS.control,
                    backgroundColor: `${colors.accentEmerald}18`,
                    border: `1px solid ${colors.accentEmerald}`,
                    color: colors.accentEmerald,
                    fontSize: 11.5,
                    fontWeight: FONT_WEIGHT.semibold,
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <UiIcon name="search" size={13} />
                    <span>{isAr ? "معنى الكلمة وجذرها" : "Word & root"}</span>
                  </span>
                </button>
              </div>
            )}

            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {desktopRightTab === "study" &&
                (inspectedWord ? (
                  <WordInspectorSheet
                    docked={true}
                    target={inspectedWord}
                    activeWirdPages={activeWirdSlot?.pages}
                    currentPage={currentPage}
                    wordMistakes={inspectedWordMistakes}
                    strings={strings}
                    colors={colors}
                    onClose={() => {
                      setInspectedWord(null);
                      if (!selectedVerse) setDesktopRightTab(null);
                    }}
                    onSelectWord={(next) => setInspectedWord(next)}
                    onJumpToVerse={(targetSid, targetAy) =>
                      handleJumpWithReturn(
                        targetSid,
                        targetAy,
                        currentReadingSurahId,
                        inspectedWord?.verseNumber ?? currentReadingVerseNumber
                      )
                    }
                    onOpenAyahStudy={(sid, vid) => {
                      const found = quranRepo
                        .getVersesForSurah(sid)
                        .find((v) => v.verseNumber === vid);
                      if (found) {
                        setSelectedVerse(found);
                      }
                    }}
                    onStopKhatmAtAyah={onStopKhatmAtAyah}
                  />
                ) : (
                  <AyahStudyBottomSheet
                    docked={true}
                    verse={selectedVerse ?? currentVisibleVerse}
                    strings={strings}
                    colors={colors}
                    isTajweedEnabled={isTajweedEnabled}
                    isBookmarked={
                      (selectedVerse ?? currentVisibleVerse)
                        ? bookmarkedKeySet.has(
                            (selectedVerse ?? currentVisibleVerse)!.verseKey
                          )
                        : false
                    }
                    playingWbwWordKey={activeInspectedWordKey}
                    onToggleBookmark={() => {
                      const vTarget = selectedVerse ?? currentVisibleVerse;
                      if (!vTarget) return;
                      onToggleBookmark(vTarget.surahId, vTarget.verseNumber);
                    }}
                    onStopKhatmHere={
                      selectedVerse ?? currentVisibleVerse
                        ? () => {
                            const vTarget = (selectedVerse ?? currentVisibleVerse)!;
                            onStopKhatmAtAyah(vTarget.surahId, vTarget.verseNumber);
                          }
                        : undefined
                    }
                    isKhatmStopHere={Boolean(
                      (selectedVerse ?? currentVisibleVerse) &&
                        khatmStoppedAtVerseKey ===
                          (selectedVerse ?? currentVisibleVerse)!.verseKey
                    )}
                    onStepVerse={handleStepSelectedVerse}
                    onClose={() => {
                      setSelectedVerse(null);
                      setDesktopRightTab(null);
                    }}
                    onWordTap={handleWordTap}
                    onJumpToConnectedVerse={handleJumpWithReturn}
                  />
                ))}

              {desktopRightTab === "sheikh" && (
                <SheikhRecitationSheet
                  isOpen={true}
                  docked={true}
                  onClose={() => setDesktopRightTab(null)}
                  currentSurahId={currentReadingSurahId}
                  currentAyah={currentReadingVerseNumber}
                  activeWirdSurahIds={wirdPlaylistSurahs}
                  strings={strings}
                  colors={colors}
                  onShowToast={onShowToast}
                />
              )}

              {desktopRightTab === "speed" && (
                <SpeedAndListeningSheet
                  isOpen={true}
                  docked={true}
                  onClose={() => setDesktopRightTab(null)}
                  currentSurahId={currentReadingSurahId}
                  currentAyah={currentReadingVerseNumber}
                  playlistSurahs={wirdPlaylistSurahs}
                  autoScrollActive={autoScrollActive}
                  autoScrollSpeed={autoScrollSpeed}
                  onToggleAutoScroll={() => {
                    if (tilawaState.isListening) {
                      void tilawaEngine.stopListening();
                    }
                    setAutoScrollActive((a) => !a);
                  }}
                  onAutoScrollSpeedChange={onAutoScrollSpeedChange}
                  onOpenReciterPicker={() => setDesktopRightTab("sheikh")}
                  strings={strings}
                  colors={colors}
                />
              )}

              {desktopRightTab === "settings" && renderReaderSettingsPanelBody(true)}

              {desktopRightTab === "niyyah" && (
                <NiyyahRewardsModal
                  isOpen={true}
                  docked={true}
                  surahId={currentReadingSurahId}
                  currentPage={currentPage}
                  activePages={activeWirdSlot?.pages ?? [currentPage]}
                  strings={strings}
                  colors={colors}
                  onClose={() => setDesktopRightTab(null)}
                  onConfirmed={(count) => {
                    setNiyyahRenewedInSession(true);
                    onShowToast(
                      isAr
                        ? `تقبّل الله • تم استحضار ${strings.formatNumber(count)} نوايا للتلاوة والتدبر`
                        : `Intentions renewed (${count} active intentions)`
                    );
                  }}
                  onJumpToVerse={(targetSid, targetAy) =>
                    handleJumpWithReturn(
                      targetSid,
                      targetAy,
                      currentReadingSurahId,
                      currentReadingVerseNumber
                    )
                  }
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* ROW 3: ALWAYS-ON PINNED BOTTOM DOCK (Never auto-hides, never covers text!) */}
      <footer
        dir={isAr ? "rtl" : "ltr"}
        data-testid="always-on-bottom-dock"
        style={{
          flexShrink: 0,
          zIndex: 34,
          backgroundColor: colors.cardSurface,
          borderTop: `1px solid ${colors.cardBorder}`,
          paddingTop: 8,
          paddingBottom: "calc(10px + env(safe-area-inset-bottom, 0px))",
          paddingLeft: "calc(12px + env(safe-area-inset-left, 0px))",
          paddingRight: "calc(12px + env(safe-area-inset-right, 0px))",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: isDesktop ? 1160 : 540,
            display: "flex",
            flexDirection: "column",
            gap: 7,
          }}
        >
          {/* Floating Sheikh Recitation Mini-Player (Word-by-Word Sync + AI Hearing + Offline Badge) */}
          <SheikhRecitationMiniPlayer
            currentReaderSurahId={currentReadingSurahId}
            currentReaderAyah={currentReadingVerseNumber}
            playlistSurahs={wirdPlaylistSurahs}
            strings={strings}
            colors={colors}
            onOpenSheet={() =>
              isDesktop
                ? toggleDesktopRightTab("sheikh")
                : setShowSheikhSheet(true)
            }
            onShowToast={onShowToast}
          />

          {/* Desktop Single-Row Studio Transport Bar vs Mobile Stacked Progress + Thumb Buttons */}
          <div
            style={{
              display: "flex",
              flexDirection: isDesktop ? "row" : "column",
              alignItems: isDesktop ? "center" : "stretch",
              gap: isDesktop ? 14 : 7,
            }}
          >
          {/* Living Single-Fill Progress Bar (Morphs into segmented page pills on page change, grows golden tail gradient on extra pages, never-stopping animated head!) */}
          <div
            style={{
              flex: isDesktop ? 1 : undefined,
              minWidth: 0,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <MorphingWirdProgressBar
                scrollContainerRef={
                  readerMode === "tadabbur"
                    ? tadabburScrollRef
                    : scrollContainerRef
                }
                scrollTrackKey={progressScrollTrackKey}
                currentPage={currentPage}
                pages={
                  activeWirdSlot
                    ? activeWirdSlot.pages
                    : freeBrowsePillPages
                }
                basePageCount={
                  activeWirdSlot
                    ? activeWirdSlot.basePageCount
                    : freeBrowsePillPages.length
                }
                extraCount={activeWirdSlot ? activeWirdSlot.extraCount : 0}
                isDone={Boolean(activeWirdSlot?.done)}
                strings={strings}
                colors={colors}
                onJumpToPage={scrollToWirdPageInStream}
              />
            </div>

            {voiceMistakesEnabled && surahMistakeCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  tilawaEngine.clearMistakes();
                }}
                style={{
                  borderRadius: 999,
                  backgroundColor: "rgba(239, 68, 68, 0.16)",
                  border: "1px solid rgba(239, 68, 68, 0.45)",
                  color: "#F87171",
                  fontSize: 11.2,
                  fontWeight: 800,
                  padding: "2px 9px",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  flexShrink: 0,
                }}
              >
                <span>{strings.voiceMistakesCount(surahMistakeCount)}</span>
                <UiIcon name="close" size={13} />
              </button>
            )}
          </div>

          {/* Primary Thumb / Studio Action Row: 1) Read-Along Mic | 2) Sheikh Reciter | 3) Fine Speed */}
          <div
            className="qt-dock-btn-row"
            style={{
              display: "flex",
              alignItems: "center",
              flexShrink: 0,
              minWidth: isDesktop ? 360 : undefined,
            }}
          >
            {/* 1. Read-Along Voice Tracking + Adjacent Audio Source Gear (or Long-Press) */}
            <div
              style={{
                flex: 1.42,
                minWidth: 0,
                height: 42,
                display: "flex",
                alignItems: "stretch",
                borderRadius: 13,
                overflow: "hidden",
                border: `1.5px solid ${
                  isVoiceSessionActive
                    ? colors.accentEmerald
                    : tilawaState.audioInputMode !== "mic"
                      ? `${colors.accentGold}88`
                      : `${colors.accentEmerald}78`
                }`,
                backgroundColor: isVoiceSessionActive
                  ? colors.accentEmerald
                  : `${colors.accentEmerald}1c`,
              }}
            >
              <button
                type="button"
                data-testid="reader-mic-toggle-btn"
                {...readerMicPressHandlers}
                title={
                  isAr
                    ? "المتابعة بالصوت • اضغط مطولاً لاختيار مصدر الصوت"
                    : "Voice follow • Long-press to choose audio source"
                }
                aria-label={
                  isVoiceSessionActive ? "Stop Read-Along" : "Start Read-Along"
                }
                className="qt-tap-btn"
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: "100%",
                  border: "none",
                  borderRadius: 0,
                  backgroundColor: "transparent",
                  color: isVoiceSessionActive
                    ? "#FFFFFF"
                    : colors.accentEmerald,
                  padding: "0 8px 0 8px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  fontSize: 12.4,
                  fontWeight: 850,
                }}
              >
                {tilawaState.isListening ? (
                  <LiveVoiceEqualizer color="#FFFFFF" />
                ) : (
                  <VoiceModeIcon
                    mode={tilawaState.audioInputMode}
                    size={17}
                  />
                )}
                <span
                  style={{
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {tilawaState.isDownloadingModel
                    ? `${Math.round(tilawaState.downloadProgress * 100)}%`
                    : tilawaState.isInitializing
                      ? isAr
                        ? "جارٍ البدء…"
                        : "Starting…"
                      : tilawaState.isListening
                        ? activeAyah !== null
                          ? isAr
                            ? `إيقاف • آية ${strings.formatNumber(activeAyah)}`
                            : `Stop • Ayah ${activeAyah}`
                          : isAr
                            ? "إيقاف المتابعة"
                            : "Stop voice"
                        : tilawaState.audioInputMode === "mic+system"
                          ? isAr
                            ? "مايك + النظام"
                            : "Mic + Win"
                          : tilawaState.audioInputMode === "system"
                            ? isAr
                              ? "صوت النظام"
                              : "Win Audio"
                            : isAr
                              ? "متابعة بالصوت"
                              : "Voice follow"}
                </span>
              </button>

              <button
                type="button"
                data-testid="reader-mic-settings-btn"
                onClick={() => setShowVoiceSourceModal(true)}
                title={isAr ? "مصدر الصوت" : "Audio source"}
                aria-label={isAr ? "مصدر الصوت" : "Audio source"}
                className="qt-tap-btn"
                style={{
                  width: 33,
                  height: "100%",
                  border: "none",
                  borderInlineStart: `1px solid ${
                    isVoiceSessionActive
                      ? "rgba(255,255,255,0.28)"
                      : `${colors.accentEmerald}44`
                  }`,
                  borderRadius: 0,
                  backgroundColor:
                    tilawaState.audioInputMode !== "mic" && !isVoiceSessionActive
                      ? `${colors.accentGold}24`
                      : "transparent",
                  color: isVoiceSessionActive
                    ? "#FFFFFF"
                    : tilawaState.audioInputMode !== "mic"
                      ? colors.accentGold
                      : colors.accentEmerald,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  position: "relative",
                }}
              >
                <SlidersGearIcon size={14} />
                {tilawaState.audioInputMode !== "mic" && (
                  <span
                    style={{
                      position: "absolute",
                      top: 6,
                      insetInlineEnd: 5,
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      backgroundColor: isVoiceSessionActive
                        ? "#FFFFFF"
                        : colors.accentGold,
                    }}
                  />
                )}
              </button>
            </div>

            {/* 2. Popular Sheikh Recitations & Offline Downloads Button */}
            {(() => {
              const activeSheikh = getReciterById(sheikhState.selectedReciterId);
              const sheikhRunning =
                sheikhState.isPlaying ||
                sheikhState.isLoadingAudio ||
                (isDesktop && desktopRightTab === "sheikh");
              return (
                <button
                  type="button"
                  onClick={() =>
                    isDesktop
                      ? toggleDesktopRightTab("sheikh")
                      : setShowSheikhSheet(true)
                  }
                  data-testid="open-sheikh-recitations-btn"
                  aria-label={isAr ? "تلاوات القراء والتحميل" : "Sheikh Recitations"}
                  title={
                    isAr
                      ? `استمع لأشهر القراء (${activeSheikh.nameAr}) مع متابعة الكلمات والتحميل`
                      : `Listen to Popular Sheikhs (${activeSheikh.nameEn}) with word sync & offline downloads`
                  }
                  className="qt-tap-btn"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 42,
                    padding: "0 10px",
                    borderRadius: 13,
                    backgroundColor: sheikhRunning
                      ? `${activeSheikh.accent}26`
                      : colors.pillBackground,
                    border: `1.2px solid ${
                      sheikhRunning ? activeSheikh.accent : colors.pillBorder
                    }`,
                    color: sheikhRunning
                      ? activeSheikh.accent
                      : colors.textPrimary,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    fontSize: 12.4,
                    fontWeight: 850,
                  }}
                >
                  <HeadphoneReciterIcon size={16} />
                  <span>{isAr ? "القارئ" : "Sheikh"}</span>
                </button>
              );
            })()}

            {/* 3. Speed & Listening Controls Button (Docked Right Sidebar on Desktop, Sheet on Mobile) */}
            <button
              type="button"
              data-testid="open-speed-settings-btn"
              onClick={() => {
                if (isDesktop) {
                  toggleDesktopRightTab("speed");
                } else {
                  setShowDisplayMenu(false);
                  setShowSpeedSheet(true);
                }
              }}
              aria-label={
                isAr ? "إعدادات السرعة والاستماع" : "Speed & Listening Settings"
              }
              className="qt-tap-btn tnum"
              style={{
                height: 42,
                padding: "0 13px",
                borderRadius: 13,
                backgroundColor:
                  autoScrollActive ||
                  Math.abs(effectiveDisplayRate - 1) > 0.01 ||
                  (isDesktop && desktopRightTab === "speed")
                    ? `${colors.accentGold}24`
                    : colors.pillBackground,
                border: `1.2px solid ${
                  autoScrollActive ||
                  Math.abs(effectiveDisplayRate - 1) > 0.01 ||
                  (isDesktop && desktopRightTab === "speed")
                    ? colors.accentGold
                    : colors.pillBorder
                }`,
                color:
                  autoScrollActive ||
                  Math.abs(effectiveDisplayRate - 1) > 0.01 ||
                  (isDesktop && desktopRightTab === "speed")
                    ? colors.accentGold
                    : colors.textPrimary,
                fontSize: 12.2,
                fontWeight: 850,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                flexShrink: 0,
              }}
            >
              <UiIcon name={autoScrollActive ? "pause" : "gauge"} size={14} />
              <span>
                {isAr ? `التمرير ${speedFormatted}` : speedFormatted}
              </span>
            </button>
          </div>
          </div>
        </div>
      </footer>

      {/* Mobile & Tablet Reader Settings Bottom Sheet (< 1040px; Desktop uses Docked End Sidebar!) */}
      {!isDesktop && showDisplayMenu && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? "إعدادات القراءة" : "Reader Settings"}
          dir={isAr ? "rtl" : "ltr"}
          onClick={() => setShowDisplayMenu(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 105,
            backgroundColor: "rgba(3, 8, 20, 0.58)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 480,
              maxHeight: "85dvh",
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              backgroundColor: colors.cardSurface,
              borderTop: `1px solid ${colors.cardBorder}`,
              boxShadow: "0 -12px 36px rgba(0,0,0,0.48)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "10px 16px",
                borderBottom: `1px solid ${colors.cardBorder}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexShrink: 0,
              }}
            >
              <strong style={{ fontSize: 15, fontWeight: FONT_WEIGHT.semibold, color: colors.textPrimary }}>
                {isAr ? "إعدادات العرض والقراءة" : "Display & reading settings"}
              </strong>
              <button
                type="button"
                aria-label={isAr ? "إغلاق" : "Close"}
                onClick={() => setShowDisplayMenu(false)}
                className="qt-tap-btn"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSecondary,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiIcon name="close" size={14} />
              </button>
            </div>
            {renderReaderSettingsPanelBody(false)}
          </div>
        </div>
      )}

      {/* Voice Loading / Error Status Banner */}
      {showVoiceStatusBanner && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            position: "fixed",
            top: "calc(60px + env(safe-area-inset-top, 0px))",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 48,
            borderRadius: 999,
            backgroundColor: `${colors.cardSurface}f5`,
            border: `1px solid ${
              hasVoiceError
                ? "rgba(239, 68, 68, 0.7)"
                : `${colors.accentEmerald}8c`
            }`,
            padding: "7px 14px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 6px 20px rgba(0,0,0,0.4)",
            maxWidth: "92vw",
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              backgroundColor: hasVoiceError ? "#EF4444" : colors.accentGold,
              flexShrink: 0,
            }}
          />
          <span
            style={{
              color: hasVoiceError ? "#F87171" : colors.textPrimary,
              fontSize: 12,
              fontWeight: 650,
              whiteSpace: hasVoiceError ? "normal" : "nowrap",
              lineHeight: 1.4,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {hasVoiceError
              ? tilawaState.engineError
              : tilawaState.isDownloadingModel
                ? strings.voiceModelDownloading(
                    Math.round(tilawaState.downloadProgress * 100)
                  )
                : strings.voiceInitializing}
          </span>
          <button
            type="button"
            className="qt-tap-btn"
            aria-label={isAr ? "إغلاق" : "Close"}
            onClick={() => {
              if (tilawaState.isDownloadingModel) tilawaEngine.cancelDownload();
              else if (hasVoiceError) tilawaEngine.clearEngineError();
              else void tilawaEngine.stopListening();
            }}
            style={{
              color: colors.textSubtle,
              display: "inline-flex",
              padding: 4,
            }}
          >
            <UiIcon name="close" size={14} />
          </button>
        </div>
      )}

      {/* Live Tilawa v5 Tajweed & Memorization Coaching Pill */}
      {voiceMistakesEnabled &&
        tilawaState.latestAlert &&
        (isWirdStream || tilawaState.latestAlert.surah === currentReadingSurahId) &&
        (() => {
          const alert = tilawaState.latestAlert!;
          const desc = describeTilawaMistake(alert, isAr);
          const alertVerse = quranRepo
            .getVersesForSurah(alert.surah)
            .find((v) => v.verseNumber === alert.ayah);
          const uthmaniWords = alertVerse?.uthmaniText
            ? alertVerse.uthmaniText.trim().split(/\s+/)
            : [];
          const wordSnippet =
            uthmaniWords[Math.max(0, alert.word - 1)] ?? "";

          return (
            <div
              dir={isAr ? "rtl" : "ltr"}
              data-testid="tilawa-v5-live-alert-pill"
              style={{
                position: "fixed",
                bottom: "calc(96px + env(safe-area-inset-bottom, 0px))",
                left: 12,
                right: 12,
                margin: "0 auto",
                width: "fit-content",
                maxWidth: "min(520px, calc(100vw - 24px))",
                zIndex: 48,
                borderRadius: 16,
                backgroundColor: `${colors.cardSurface}f7`,
                border: `1.5px solid rgba(${desc.accentRgb}, 0.72)`,
                padding: "8px 12px",
                display: "flex",
                alignItems: "center",
                gap: 10,
                boxShadow: "0 10px 28px rgba(0, 0, 0, 0.44)",
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setInspectedWord({
                    surahId: alert.surah,
                    verseNumber: alert.ayah,
                    wordIndex: alert.word,
                    uthmaniText: wordSnippet || undefined,
                  });
                  if (isDesktop) {
                    setDesktopRightTab("study");
                  }
                  tilawaEngine.dismissLatestAlert();
                }}
                style={{
                  border: "none",
                  background: "transparent",
                  padding: 0,
                  margin: 0,
                  flex: 1,
                  minWidth: 0,
                  textAlign: isAr ? "right" : "left",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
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
                  <span
                    style={{
                      padding: "1.5px 7px",
                      borderRadius: 999,
                      backgroundColor: desc.accentHex,
                      color: desc.category === "skip" ? "#111827" : "#FFFFFF",
                      fontSize: 10.4,
                      fontWeight: 850,
                    }}
                  >
                    {desc.categoryBadge}
                  </span>
                  <strong
                    style={{
                      fontSize: 12.2,
                      fontWeight: 850,
                      color: colors.textPrimary,
                    }}
                  >
                    {desc.label}
                  </strong>
                  {wordSnippet && (
                    <span
                      dir="rtl"
                      lang="ar"
                      style={{
                        fontFamily:
                          '"UthmanicHafs", "QuranUthmani", "Amiri Quran", serif',
                        fontSize: 16.5,
                        lineHeight: 1.25,
                        color: desc.accentHex,
                        padding: "0 4px",
                      }}
                    >
                      ﴿{wordSnippet}﴾
                    </span>
                  )}
                  <span
                    className="tnum"
                    style={{
                      fontSize: 10.8,
                      fontWeight: 700,
                      color: colors.textSubtle,
                    }}
                  >
                    {alert.surah}:{alert.ayah}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 11.6,
                    lineHeight: 1.4,
                    color: colors.textSubtle,
                  }}
                >
                  {desc.hint}
                </div>
              </button>
              <button
                type="button"
                className="qt-tap-btn"
                aria-label={isAr ? "إغلاق التنبيه" : "Dismiss alert"}
                onClick={() => tilawaEngine.dismissLatestAlert()}
                style={{
                  color: colors.textSubtle,
                  display: "inline-flex",
                  padding: 4,
                  flexShrink: 0,
                  cursor: "pointer",
                }}
              >
                <UiIcon name="close" size={14} />
              </button>
            </div>
          );
        })()}

      {/* Accidental Page-Open Undo Pill */}
      {accidentalOpenUndo && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          data-testid="accidental-open-undo-pill"
          style={{
            position: "fixed",
            bottom: "calc(96px + env(safe-area-inset-bottom, 0px))",
            left: 12,
            right: 12,
            margin: "0 auto",
            width: "fit-content",
            maxWidth: "calc(100vw - 24px)",
            zIndex: 49,
            borderRadius: 999,
            backgroundColor: colors.cardSurface,
            border: `1.5px solid ${colors.accentGold}`,
            padding: "6px 12px",
            display: "flex",
            alignItems: "center",
            gap: 9,
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
          }}
        >
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: colors.textPrimary,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {accidentalOpenUndo.label}
          </span>
          <button
            type="button"
            onClick={accidentalOpenUndo.onUndo}
            className="qt-tap-btn"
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
            <span>{isAr ? "عدم الاحتساب" : "Undo"}</span>
          </button>
          <button
            type="button"
            className="qt-tap-btn"
            aria-label={isAr ? "إغلاق" : "Dismiss"}
            onClick={accidentalOpenUndo.onDismiss}
            style={{
              color: colors.textSubtle,
              display: "inline-flex",
              padding: 4,
            }}
          >
            <UiIcon name="close" size={14} />
          </button>
        </div>
      )}



      {/* Return-to-Origin Pill after jumping to a Cross-Quran or Root-Connected Verse */}
      {returnOrigin &&
        (returnOrigin.surahId !== currentReadingSurahId ||
          returnOrigin.verseNumber !== currentReadingVerseNumber) && (
          <div
            dir={isAr ? "rtl" : "ltr"}
            style={{
              position: "fixed",
              bottom: "calc(98px + env(safe-area-inset-bottom, 0px))",
              left: 12,
              right: 12,
              margin: "0 auto",
              width: "fit-content",
              maxWidth: "calc(100vw - 24px)",
              zIndex: 47,
              borderRadius: 999,
              backgroundColor: colors.cardSurface,
              border: `1.5px solid ${colors.accentGold}`,
              padding: "6px 12px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              boxShadow: "0 10px 28px rgba(0, 0, 0, 0.42)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                const origin = returnOrigin;
                setReturnOrigin(null);
                jumpToVerseDirect(origin.surahId, origin.verseNumber);
              }}
              style={{
                border: "none",
                background: "transparent",
                color: colors.accentGold,
                fontSize: 12.5,
                fontWeight: 800,
                cursor: "pointer",
                padding: "2px 4px",
                whiteSpace: "nowrap",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <UiIcon name="undo" size={13} />
                <span>
                  {(() => {
                    const originSurah = quranRepo.getSurah(returnOrigin.surahId);
                    return isAr
                      ? `العودة إلى ${strings.surahName(originSurah)} (${strings.formatNumber(returnOrigin.surahId)}:${strings.formatNumber(returnOrigin.verseNumber)})`
                      : `Return to ${strings.surahName(originSurah)} ${returnOrigin.surahId}:${returnOrigin.verseNumber}`;
                  })()}
                </span>
              </span>
            </button>
            <button
              type="button"
              className="qt-tap-btn"
              onClick={() => setReturnOrigin(null)}
              aria-label={isAr ? "إخفاء زر العودة" : "Dismiss return pill"}
              style={{
                width: 24,
                height: 24,
                borderRadius: RADIUS.control,
                border: `1px solid ${colors.pillBorder}`,
                backgroundColor: colors.pillBackground,
                color: colors.textSubtle,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <UiIcon name="close" size={13} />
            </button>
          </div>
        )}

      {/* Mobile & Tablet Modal/Bottom-Sheet Fallbacks (< 1040px; >= 1040px uses Docked Sidebars above!) */}
      {!isDesktop && (
        <>
          <AyahStudyBottomSheet
            verse={selectedVerse}
            strings={strings}
            colors={colors}
            isTajweedEnabled={isTajweedEnabled}
            isBookmarked={
              selectedVerse
                ? bookmarkedKeySet.has(selectedVerse.verseKey)
                : false
            }
            playingWbwWordKey={activeInspectedWordKey}
            onToggleBookmark={() => {
              if (!selectedVerse) return;
              onToggleBookmark(selectedVerse.surahId, selectedVerse.verseNumber);
            }}
            onStopKhatmHere={
              selectedVerse
                ? () => onStopKhatmAtAyah(selectedVerse.surahId, selectedVerse.verseNumber)
                : undefined
            }
            isKhatmStopHere={Boolean(
              selectedVerse && khatmStoppedAtVerseKey === selectedVerse.verseKey
            )}
            onClose={() => setSelectedVerse(null)}
            onWordTap={handleWordTap}
            onJumpToConnectedVerse={handleJumpWithReturn}
          />

          <WordInspectorSheet
            target={inspectedWord}
            activeWirdPages={activeWirdSlot?.pages}
            currentPage={currentPage}
            wordMistakes={inspectedWordMistakes}
            strings={strings}
            colors={colors}
            onClose={() => setInspectedWord(null)}
            onSelectWord={(next) => setInspectedWord(next)}
            onJumpToVerse={(targetSid, targetAy) =>
              handleJumpWithReturn(
                targetSid,
                targetAy,
                currentReadingSurahId,
                inspectedWord?.verseNumber ?? currentReadingVerseNumber
              )
            }
            onOpenAyahStudy={(sid, vid) => {
              const found = quranRepo
                .getVersesForSurah(sid)
                .find((v) => v.verseNumber === vid);
              if (found) {
                setSelectedVerse(found);
              }
            }}
            onStopKhatmAtAyah={onStopKhatmAtAyah}
          />

          <NiyyahRewardsModal
            isOpen={showNiyyahModal}
            surahId={currentReadingSurahId}
            currentPage={currentPage}
            activePages={activeWirdSlot?.pages ?? [currentPage]}
            strings={strings}
            colors={colors}
            onClose={() => setShowNiyyahModal(false)}
            onConfirmed={(count) => {
              setNiyyahRenewedInSession(true);
              onShowToast(
                isAr
                  ? `تقبّل الله • تم استحضار ${strings.formatNumber(count)} نوايا للتلاوة والتدبر`
                  : `Intentions renewed (${count} active intentions)`
              );
            }}
            onJumpToVerse={(targetSid, targetAy) =>
              handleJumpWithReturn(
                targetSid,
                targetAy,
                currentReadingSurahId,
                currentReadingVerseNumber
              )
            }
          />

          <SheikhRecitationSheet
            isOpen={showSheikhSheet}
            onClose={() => setShowSheikhSheet(false)}
            currentSurahId={currentReadingSurahId}
            currentAyah={currentReadingVerseNumber}
            activeWirdSurahIds={wirdPlaylistSurahs}
            strings={strings}
            colors={colors}
            onShowToast={onShowToast}
          />

          <SpeedAndListeningSheet
            isOpen={showSpeedSheet}
            onClose={() => setShowSpeedSheet(false)}
            currentSurahId={currentReadingSurahId}
            currentAyah={currentReadingVerseNumber}
            playlistSurahs={wirdPlaylistSurahs}
            autoScrollActive={autoScrollActive}
            autoScrollSpeed={autoScrollSpeed}
            onToggleAutoScroll={() => {
              if (tilawaState.isListening) {
                void tilawaEngine.stopListening();
              }
              setAutoScrollActive((a) => !a);
            }}
            onAutoScrollSpeedChange={onAutoScrollSpeedChange}
            onOpenReciterPicker={() => setShowSheikhSheet(true)}
            strings={strings}
            colors={colors}
          />

          {showQuickJumpModal && (
            <QuickJumpModal
              currentSurah={activeDisplaySurah}
              strings={strings}
              colors={colors}
              onDismiss={() => setShowQuickJumpModal(false)}
              onSelectSurahAndVerse={(targetSurahId, targetVerseNum) => {
                setShowQuickJumpModal(false);
                jumpToVerseDirect(targetSurahId, targetVerseNum);
              }}
            />
          )}
        </>
      )}

      <VoiceAudioSourceModal
        open={showVoiceSourceModal}
        onClose={() => setShowVoiceSourceModal(false)}
        onStartWithMode={(mode) => {
          void startReaderVoiceWithMode(mode);
        }}
        colors={colors}
        isAr={isAr}
      />
    </div>
  );
};
