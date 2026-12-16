import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import { MIN_DWELL_MS } from "../data/readingLog";
import type { BookmarkEntry, VerseData } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import {
  APP_THEMES,
  getThemeColors,
  type AppThemeId,
  type ThemeColors,
} from "../data/themes";
import { tilawaEngine, useTilawaState } from "../engine/tilawaWebEngine";
import type { TilawaWordPosition } from "../engine/tilawaWebEngine";
import {
  BismillahOrnamentBanner,
  buildCenteredSurahLines,
  type CenteredLineToken,
  type CenteredSurahLine,
  SurahOrnamentHeaderBanner,
  TajweedCenteredLineRow,
} from "./TajweedCanvasRenderer";
import { QuickJumpModal } from "./QuickJumpModal";
import {
  CheckCircleIcon,
  RubElHizbIcon,
  SlidersGearIcon,
  VoiceWaveIcon,
} from "./AppIcons";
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

export interface ActiveWirdReaderSlot {
  label: string;
  pages: number[];
  done: boolean;
  onToggleDone: () => void;
  onJumpPage: (page: number) => void;
  onDismiss: () => void;
}

interface ContinuousReaderScreenProps {
  surahId: number;
  initialVerse: number;
  fontSizeSp: number;
  maxFontSize: number;
  onFontSizeChange: (size: number) => void;
  autoScrollSpeed: number;
  onAutoScrollSpeedChange: (speed: number) => void;
  strings: AppStrings;
  colors: ThemeColors;
  currentTheme: AppThemeId;
  onThemeSelect: (theme: AppThemeId) => void;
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
  voiceHighlightOpacity: number;
  voiceVibrateEnabled: boolean;
  voiceVibrateStrength: number;
  onVibrateAlert: (strength: number) => void;
  onShowToast: (msg: string) => void;
  activeWirdSlot?: ActiveWirdReaderSlot | null;
  pagesReadToday: number;
  dailyPagesGoal: number;
  onLogFreeWirdPages: () => void;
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
  stepInWird: number | null; // 1..4 when page belongs to activeWirdSlot
  totalWirdPages: number;
  sessionPageCount: number; // 1-based pages covered from initial reading page
  isGoalReached: boolean;
  nextCrossSurahWirdPage: number | null;
}

type VirtualStreamItem = LineStreamItem | PageDividerStreamItem;

const PAGE_DIVIDER_STANDARD_H = 104;
const PAGE_DIVIDER_MILESTONE_H = 172;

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
  fontSizeSp,
  maxFontSize,
  onFontSizeChange,
  autoScrollSpeed,
  onAutoScrollSpeedChange,
  strings,
  colors,
  currentTheme,
  onThemeSelect,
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
  voiceHighlightOpacity,
  voiceVibrateEnabled,
  voiceVibrateStrength,
  onVibrateAlert,
  onShowToast,
  activeWirdSlot,
  pagesReadToday,
  dailyPagesGoal,
  onLogFreeWirdPages,
}) => {
  const tilawaState = useTilawaState();
  const wordAudioState = useWordAudioState();
  const isAr = strings.isArabic;
  const surah = useMemo(() => quranRepo.getSurah(surahId), [surahId]);
  const verses = useMemo(() => quranRepo.getVersesForSurah(surahId), [surahId]);
  const hasBismillah = surahId !== 1 && surahId !== 9;

  const initialAnchorPage = useMemo(() => {
    const found = verses.find((v) => v.verseNumber === initialVerse) ?? verses[0];
    return found?.page ?? surah.startPage;
  }, [verses, initialVerse, surah.startPage]);

  const bookmarkedSet = useMemo(() => {
    const s = new Set<number>();
    for (const b of bookmarks) {
      if (b.surahId === surahId) s.add(b.verseNumber);
    }
    return s;
  }, [bookmarks, surahId]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const contentWrapperRef = useRef<HTMLDivElement | null>(null);
  const mushafHeaderRef = useRef<HTMLDivElement | null>(null);
  const [measuredHeaderHeight, setMeasuredHeaderHeight] = useState<number>(0);

  // Split long Surahs into 5 progressive chunks so opening & resizing stay instant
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
  const pendingJumpVerseRef = useRef<number | null>(null);

  const [containerWidth, setContainerWidth] = useState<number>(
    typeof window !== "undefined" ? Math.max(240, window.innerWidth - 24) : 600
  );
  const [containerHeight, setContainerHeight] = useState<number>(
    typeof window !== "undefined" ? window.innerHeight : 800
  );
  const [scrollTop, setScrollTop] = useState(0);

  const [readerMode, setReaderMode] = useState<ReaderStudyMode>(() =>
    studyRepo.getReaderStudyMode()
  );
  const [studyJumpVerse, setStudyJumpVerse] = useState<number>(initialVerse);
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

  const [controlsVisible, setControlsVisible] = useState(true);
  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [selectedVerse, setSelectedVerse] = useState<VerseData | null>(null);
  const selectedVerseRef = useRef<VerseData | null>(null);
  selectedVerseRef.current = selectedVerse;
  const [showQuickJumpModal, setShowQuickJumpModal] = useState(false);
  const [autoScrollActive, setAutoScrollActive] = useState(false);
  const [currentReadingVerseNumber, setCurrentReadingVerseNumber] =
    useState(initialVerse);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => {
    if (typeof document === "undefined") return false;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  });

  useEffect(() => {
    if (!controlsVisible) {
      setShowDisplayMenu(false);
    }
  }, [controlsVisible]);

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

  // Voice tracking refs & state
  const lastVoiceScrolledLineRef = useRef(-1);
  const lastLockedPosRef = useRef<TilawaWordPosition | null>(null);
  const [jumpedSkippedWords, setJumpedSkippedWords] = useState<
    Record<string, string>
  >({});
  const vibratedMistakeIdsRef = useRef<Set<string>>(new Set());
  const lastVibrateMsRef = useRef(0);
  const confirmedAyahsRef = useRef<Set<number>>(new Set());
  const confirmedWordsRef = useRef<Set<string>>(new Set());
  const isFreeSurahLockedRef = useRef(false);

  const initialScrollDoneRef = useRef(false);
  const prevFontSizeRef = useRef(fontSizeSp);
  const prevWidthRef = useRef(containerWidth);
  const isLayoutTransitioningRef = useRef(false);

  useEffect(() => {
    if (
      (tilawaState.isListening || tilawaState.isInitializing) &&
      !tilawaState.isFreeMode
    ) {
      const maxAyah = verses[verses.length - 1]?.verseNumber ?? surah.versesCount;
      void tilawaEngine.startListening(
        surahId,
        Math.max(1, Math.min(maxAyah, initialVerse - 1)),
        maxAyah
      );
    }
    setSelectedVerse(null);
    setInspectedWord(null);
    setShowDisplayMenu(false);
    setAutoScrollActive(false);
    setCurrentReadingVerseNumber(initialVerse);
    setStudyJumpVerse(initialVerse);
    setRequestedChunks(getChunkForVerse(initialVerse));
    pendingJumpVerseRef.current = null;
    initialScrollDoneRef.current = false;
    lastVoiceScrolledLineRef.current = -1;
    lastLockedPosRef.current = null;
    setJumpedSkippedWords({});
    vibratedMistakeIdsRef.current.clear();
    confirmedAyahsRef.current.clear();
    confirmedWordsRef.current.clear();
    isFreeSurahLockedRef.current = false;
  }, [surahId]);

  // Load page fonts only for the requested chunks (1..5) of this Surah
  useEffect(() => {
    let cancelled = false;
    const chunkSize = Math.ceil(verses.length / totalChunks);
    const targetCount = Math.min(verses.length, requestedChunks * chunkSize);
    const slice = verses.slice(0, targetCount);

    const alreadyHasSome =
      readyState.surahId === surahId && readyState.chunks > 0;
    if (alreadyHasSome && requestedChunks > readyState.chunks) {
      setIsLoadingMoreChunk(true);
    }

    quranRepo.ensureFontsForVerses(slice).then(() => {
      if (!cancelled) {
        setReadyState({ surahId, chunks: requestedChunks });
        setIsLoadingMoreChunk(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [surahId, verses, requestedChunks, totalChunks]);

  // Auto-open Niyyah reminder once per new Wird session when user enabled auto-remind
  useEffect(() => {
    const sessionKey = activeWirdSlot
      ? `wird:${activeWirdSlot.label}:${activeWirdSlot.pages.join(",")}`
      : "";
    if (
      sessionKey &&
      lastAutoShownWirdRef.current !== sessionKey &&
      studyRepo.getAutoShowNiyyahOnWird()
    ) {
      lastAutoShownWirdRef.current = sessionKey;
      setShowNiyyahModal(true);
    }
  }, [activeWirdSlot]);

  // Measure container width, height & dynamic Mushaf header height reactively
  useEffect(() => {
    const updateDims = () => {
      if (scrollContainerRef.current) {
        setContainerHeight(scrollContainerRef.current.clientHeight);
      }
      if (contentWrapperRef.current) {
        setContainerWidth(Math.max(240, contentWrapperRef.current.clientWidth));
      } else {
        setContainerWidth(Math.max(240, window.innerWidth - 24));
      }
      if (mushafHeaderRef.current) {
        setMeasuredHeaderHeight(mushafHeaderRef.current.offsetHeight);
      }
    };
    updateDims();
    const ro = new ResizeObserver(updateDims);
    if (scrollContainerRef.current) ro.observe(scrollContainerRef.current);
    if (contentWrapperRef.current) ro.observe(contentWrapperRef.current);
    if (mushafHeaderRef.current) ro.observe(mushafHeaderRef.current);
    window.addEventListener("resize", updateDims);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateDims);
    };
  }, [readerMode, surahId]);

  const readyChunks = readyState.surahId === surahId ? readyState.chunks : 0;
  const fontsReady = readyChunks > 0;

  const loadedVerses = useMemo(() => {
    if (!fontsReady) return [];
    if (readyChunks >= totalChunks) return verses;
    const chunkSize = Math.ceil(verses.length / totalChunks);
    return verses.slice(0, Math.min(verses.length, readyChunks * chunkSize));
  }, [fontsReady, readyChunks, totalChunks, verses]);

  // Build centered lines with strict Mushaf page boundaries
  const centeredLines = useMemo(() => {
    if (!fontsReady || containerWidth <= 0 || loadedVerses.length === 0)
      return [];
    return buildCenteredSurahLines(loadedVerses, fontSizeSp, containerWidth);
  }, [fontsReady, loadedVerses, fontSizeSp, containerWidth]);

  const lineHeightPx = Math.ceil(fontSizeSp * 1.94);

  // Build variable-height virtualized stream interleaving Quran lines & Mushaf Page-by-Page Dividers
  const streamData = useMemo(() => {
    const items: VirtualStreamItem[] = [];
    const lineTopOffsets: number[] = new Array(centeredLines.length);
    let cursorY = 0;
    const allChunksLoaded = readyChunks >= totalChunks;
    const wirdPages = activeWirdSlot?.pages ?? [];
    const totalWirdPages = wirdPages.length || 4;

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
        const wirdIdx = wirdPages.indexOf(line.page);
        const stepInWird = wirdIdx >= 0 ? wirdIdx + 1 : null;
        const rawDiff =
          initialAnchorPage >= 590 && line.page <= 15
            ? line.page + 604 - initialAnchorPage
            : line.page - initialAnchorPage;
        const sessionPageCount = rawDiff >= 0 ? rawDiff + 1 : 0;

        let nextCrossSurahWirdPage: number | null = null;
        if (
          isTrueEndOfSurah &&
          wirdIdx >= 0 &&
          wirdIdx + 1 < wirdPages.length
        ) {
          nextCrossSurahWirdPage = wirdPages[wirdIdx + 1];
        }

        const isGoalReached = activeWirdSlot
          ? stepInWird !== null && stepInWird === totalWirdPages
          : sessionPageCount >= 4 && sessionPageCount % 4 === 0;

        const dividerH =
          isGoalReached || nextCrossSurahWirdPage !== null
            ? PAGE_DIVIDER_MILESTONE_H
            : PAGE_DIVIDER_STANDARD_H;

        items.push({
          kind: "page-divider",
          id: `pgdiv_${surahId}_p${line.page}_l${line.lineIndex}`,
          topPx: cursorY,
          heightPx: dividerH,
          page: line.page,
          juz: line.juz,
          hizb: line.hizb,
          stepInWird,
          totalWirdPages,
          sessionPageCount,
          isGoalReached,
          nextCrossSurahWirdPage,
        });
        cursorY += dividerH;
      }
    }

    return {
      items,
      lineTopOffsets,
      totalStreamHeight: cursorY,
    };
  }, [
    centeredLines,
    lineHeightPx,
    readyChunks,
    totalChunks,
    activeWirdSlot,
    surahId,
    initialAnchorPage,
  ]);

  // Header height estimation (uses exact ResizeObserver measurement when mounted)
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

  // Execute pending Quick Jump once its chunk finishes loading
  useEffect(() => {
    const targetV = pendingJumpVerseRef.current;
    if (targetV === null || centeredLines.length === 0) return;
    const idx = centeredLines.findIndex((l) =>
      l.tokens.some((t) => t.verse.verseNumber === targetV)
    );
    if (idx >= 0) {
      pendingJumpVerseRef.current = null;
      scrollToLineIndex(idx, "smooth", 0.11);
    }
  }, [centeredLines, scrollToLineIndex]);

  const prevInitialVerseRef = useRef<{ surahId: number; verse: number }>({
    surahId,
    verse: initialVerse,
  });

  // Handle intra-surah page jumps (e.g. tapping Wird page pills [5] [6] [7] [8])
  useEffect(() => {
    const prev = prevInitialVerseRef.current;
    prevInitialVerseRef.current = { surahId, verse: initialVerse };
    if (prev.surahId !== surahId || prev.verse === initialVerse) return;
    if (!initialScrollDoneRef.current) return;

    setCurrentReadingVerseNumber(initialVerse);
    setStudyJumpVerse(initialVerse);
    const neededChunk = getChunkForVerse(initialVerse);
    if (neededChunk > readyChunks) {
      pendingJumpVerseRef.current = initialVerse;
      setRequestedChunks((curr) => Math.max(curr, neededChunk));
    } else {
      const idx = centeredLines.findIndex((l) =>
        l.tokens.some((t) => t.verse.verseNumber === initialVerse)
      );
      if (idx >= 0) {
        scrollToLineIndex(idx, "smooth", 0.11);
      }
    }
  }, [
    surahId,
    initialVerse,
    getChunkForVerse,
    readyChunks,
    centeredLines,
    scrollToLineIndex,
  ]);

  // Initial scroll to initialVerse
  useEffect(() => {
    if (!initialScrollDoneRef.current && centeredLines.length > 0) {
      initialScrollDoneRef.current = true;
      setCurrentReadingVerseNumber(initialVerse);
      if (initialVerse > 1) {
        const targetIdx = centeredLines.findIndex((l) =>
          l.tokens.some((t) => t.verse.verseNumber === initialVerse)
        );
        scrollToLineIndex(Math.max(0, targetIdx), "auto", 0.11);
      } else {
        scrollToLineIndex(0, "auto", 0.36);
      }
    }
  }, [centeredLines, initialVerse, scrollToLineIndex]);

  // Maintain exact Ayah centered when font size or viewport width changes
  useEffect(() => {
    const fontChanged = prevFontSizeRef.current !== fontSizeSp;
    const widthChanged = Math.abs(prevWidthRef.current - containerWidth) > 8;
    if ((fontChanged || widthChanged) && centeredLines.length > 0) {
      prevFontSizeRef.current = fontSizeSp;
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
    fontSizeSp,
    containerWidth,
    centeredLines,
    currentReadingVerseNumber,
    scrollToLineIndex,
  ]);

  // Debounced persist of last read position
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!isLayoutTransitioningRef.current) {
        onSaveReadingPosition(surahId, currentReadingVerseNumber);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [surahId, currentReadingVerseNumber, onSaveReadingPosition]);

  // Reading history tracking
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
  useEffect(() => {
    if (voiceActive || !userActedSinceVoice) return;
    const t = window.setTimeout(() => {
      if (!isLayoutTransitioningRef.current) {
        quranRepo.recordReading(
          surahId,
          currentReadingVerseNumber,
          topVerseRef.current
        );
      }
    }, MIN_DWELL_MS);
    return () => window.clearTimeout(t);
  }, [surahId, currentReadingVerseNumber, voiceActive, userActedSinceVoice]);

  const voiceAyah = tilawaState.activeWord?.ayah ?? 0;
  const voiceSurah = tilawaState.activeWord?.surah ?? 0;
  useEffect(() => {
    if (
      !voiceActive ||
      tilawaState.trackingState !== "locked" ||
      voiceSurah !== surahId ||
      voiceAyah < 1
    )
      return;
    quranRepo.recordReading(surahId, voiceAyah);
  }, [voiceActive, tilawaState.trackingState, voiceSurah, voiceAyah, surahId]);

  // Smooth 60/120fps auto-scroll loop
  useEffect(() => {
    if (!autoScrollActive) return;
    let rafId = 0;
    let lastTs = 0;
    let subPixelAcc = 0;

    const tick = (ts: number) => {
      const el = scrollContainerRef.current;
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
  }, [autoScrollActive, autoScrollSpeed, surahId]);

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
      confirmedWordsRef.current.clear();
      isFreeSurahLockedRef.current = false;
    }
    if (!voiceMistakesEnabled) {
      setJumpedSkippedWords({});
      vibratedMistakeIdsRef.current.clear();
      tilawaEngine.clearMistakes();
    } else if (tilawaState.mistakes.length === 0 && !tilawaState.isListening) {
      setJumpedSkippedWords({});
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
      if (m.surah === surahId && !vibratedMistakeIdsRef.current.has(m.id)) {
        vibratedMistakeIdsRef.current.add(m.id);
        hasNew = true;
      }
    }
    if (hasNew) {
      triggerAlertVibrationIfEnabled();
    }
  }, [
    tilawaState.mistakes,
    surahId,
    voiceMistakesEnabled,
    voiceVibrateEnabled,
    triggerAlertVibrationIfEnabled,
  ]);

  // Voice-driven scrolling + Free Mode Surah Lock + skipped passage fallback
  useEffect(() => {
    if (!tilawaState.isListening) return;
    const pos = tilawaState.activeWord;
    if (!pos) return;

    if (pos.surah >= 1 && pos.surah <= 114 && pos.surah !== surahId) {
      if (
        quranRepo.isAutoNextSurahEnabled() &&
        pos.surah === surahId - 1 &&
        pos.ayah >= quranRepo.getVersesForSurah(pos.surah).length
      ) {
        return;
      }
      if (
        tilawaState.isFreeMode &&
        tilawaState.trackingState === "locked" &&
        pos.ayah > 0
      ) {
        const prev = lastLockedPosRef.current;
        const finishedCurrentSurah =
          prev !== null &&
          prev.ayah >= verses.length &&
          pos.surah === surahId + 1 &&
          pos.ayah === 1;

        if (!isFreeSurahLockedRef.current || finishedCurrentSurah) {
          onNavigateToSurah(pos.surah, pos.ayah);
        } else if (voiceMistakesEnabled) {
          let expectedKey = `${surahId}:${currentReadingVerseNumber}:1`;
          if (prev && prev.surah === surahId) {
            const prevVerse = verses.find((v) => v.verseNumber === prev.ayah);
            if (prevVerse && prev.word < prevVerse.words.length) {
              expectedKey = `${surahId}:${prev.ayah}:${prev.word + 1}`;
            } else if (prev.ayah < verses.length) {
              expectedKey = `${surahId}:${prev.ayah + 1}:1`;
            } else {
              expectedKey = prev.wordKey;
            }
          }
          setJumpedSkippedWords((curr) => {
            if (curr[expectedKey] === "wrong_word") return curr;
            triggerAlertVibrationIfEnabled();
            return { ...curr, [expectedKey]: "wrong_word" };
          });
        }
      }
      return;
    }

    if (centeredLines.length === 0) return;

    if (
      tilawaState.isFreeMode &&
      tilawaState.trackingState === "locked" &&
      pos.surah === surahId
    ) {
      confirmedAyahsRef.current.add(pos.ayah);
      confirmedWordsRef.current.add(pos.wordKey);
      if (
        !isFreeSurahLockedRef.current &&
        ((confirmedAyahsRef.current.size >= 2 &&
          confirmedWordsRef.current.size >= 6) ||
          confirmedWordsRef.current.size >= 12)
      ) {
        isFreeSurahLockedRef.current = true;
      }
    }

    if (voiceMistakesEnabled && tilawaState.trackingState === "locked") {
      const prev = lastLockedPosRef.current;
      setJumpedSkippedWords((curr) => {
        if (!(pos.wordKey in curr)) return curr;
        const next = { ...curr };
        delete next[pos.wordKey];
        return next;
      });

      if (prev && prev.surah === surahId) {
        const dtMs = Math.max(0, pos.timestampMs - prev.timestampMs);
        const hadHoldOrLossBetween =
          tilawaState.lastHoldOrLossMs >= prev.timestampMs &&
          tilawaState.lastHoldOrLossMs <= pos.timestampMs;

        const gapKeys: string[] = [];
        if (
          pos.ayah > prev.ayah ||
          (pos.ayah === prev.ayah && pos.word > prev.word + 1)
        ) {
          for (const v of verses) {
            if (v.verseNumber < prev.ayah || v.verseNumber > pos.ayah) continue;
            const wStart = v.verseNumber === prev.ayah ? prev.word + 1 : 1;
            const wEnd =
              v.verseNumber === pos.ayah ? pos.word - 1 : v.words.length;
            for (let wIdx = wStart; wIdx <= wEnd; wIdx++) {
              gapKeys.push(`${surahId}:${v.verseNumber}:${wIdx}`);
            }
          }
        }

        if (gapKeys.length > 0) {
          const checkerFlaggedWrongInGap = tilawaState.mistakes.some(
            (m) =>
              m.surah === surahId && !m.isSkip && gapKeys.includes(m.wordKey)
          );
          const jumpedAyahs = pos.ayah > prev.ayah + 1;
          const isSameAyah = pos.ayah === prev.ayah;
          const quickJump = dtMs <= 2500;

          if (
            !hadHoldOrLossBetween &&
            !checkerFlaggedWrongInGap &&
            jumpedAyahs &&
            quickJump &&
            !isSameAyah
          ) {
            setJumpedSkippedWords((curr) => {
              let addedAny = false;
              const next = { ...curr };
              for (const k of gapKeys) {
                if (next[k] !== "skipped_passage") {
                  next[k] = "skipped_passage";
                  addedAny = true;
                }
              }
              if (addedAny) triggerAlertVibrationIfEnabled();
              return addedAny ? next : curr;
            });
          }
        }
      }
      lastLockedPosRef.current = pos;
    }

    const neededChunk = getChunkForVerse(pos.ayah);
    if (neededChunk > requestedChunks) {
      setRequestedChunks(neededChunk);
    }

    let targetLineIdx = centeredLines.findIndex((line) =>
      line.tokens.some(
        (t) =>
          !t.isAyahEnd &&
          t.verse.verseNumber === pos.ayah &&
          t.wordIndex === pos.word
      )
    );
    if (targetLineIdx < 0) {
      targetLineIdx = centeredLines.findIndex((line) =>
        line.tokens.some((t) => t.verse.verseNumber === pos.ayah)
      );
    }

    if (
      targetLineIdx >= 0 &&
      targetLineIdx !== lastVoiceScrolledLineRef.current
    ) {
      lastVoiceScrolledLineRef.current = targetLineIdx;
      setCurrentReadingVerseNumber(pos.ayah);
      onSaveReadingPosition(surahId, pos.ayah);
      scrollToLineIndex(targetLineIdx, "smooth", 0.28);
    }
  }, [
    tilawaState.activeWord,
    tilawaState.isListening,
    tilawaState.trackingState,
    tilawaState.isFreeMode,
    tilawaState.lastHoldOrLossMs,
    tilawaState.mistakes,
    surahId,
    verses,
    centeredLines,
    voiceMistakesEnabled,
    currentReadingVerseNumber,
    getChunkForVerse,
    requestedChunks,
    onNavigateToSurah,
    onSaveReadingPosition,
    scrollToLineIndex,
    triggerAlertVibrationIfEnabled,
  ]);

  // Auto-advance to next Surah after final recited word
  useEffect(() => {
    const pos = tilawaState.activeWord;
    if (!pos || !quranRepo.isAutoNextSurahEnabled()) return;
    if (
      !tilawaState.isListening ||
      tilawaState.isFreeMode ||
      tilawaState.trackingState !== "locked"
    )
      return;
    if (surahId >= 114 || pos.surah !== surahId) return;
    const curVerse = verses.find((v) => v.verseNumber === pos.ayah);
    if (
      !curVerse ||
      pos.ayah !== verses[verses.length - 1].verseNumber ||
      pos.word < curVerse.words.length - 1
    )
      return;
    const timer = window.setTimeout(() => {
      onSaveReadingPosition(surahId, pos.ayah);
      onNavigateToSurah(surahId + 1, 1);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    tilawaState.activeWord,
    tilawaState.isListening,
    tilawaState.isFreeMode,
    tilawaState.trackingState,
    surahId,
    verses,
    onSaveReadingPosition,
    onNavigateToSurah,
  ]);

  useEffect(() => {
    if (!tilawaState.latestAlert) return;
    const t = window.setTimeout(() => tilawaEngine.dismissLatestAlert(), 4500);
    return () => window.clearTimeout(t);
  }, [tilawaState.latestAlert?.id, tilawaState.latestAlert?.timestampMs]);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showQuickJumpModal) return;
      if (e.key === "Escape") {
        if (showDisplayMenu) {
          setShowDisplayMenu(false);
        } else if (selectedVerse) {
          setSelectedVerse(null);
        } else if (controlsVisible) {
          setControlsVisible(false);
        } else {
          setAutoScrollActive(false);
          onBackToHome();
        }
      } else if (e.key === " " && e.target === document.body) {
        e.preventDefault();
        if (!tilawaState.isListening) {
          setAutoScrollActive((a) => !a);
        }
      } else if (e.key === "+" || e.key === "=") {
        onFontSizeChange(Math.min(maxFontSize, fontSizeSp + 2));
      } else if (e.key === "-") {
        onFontSizeChange(Math.max(18, fontSizeSp - 2));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    showQuickJumpModal,
    showDisplayMenu,
    selectedVerse,
    controlsVisible,
    tilawaState.isListening,
    fontSizeSp,
    maxFontSize,
    onBackToHome,
    onFontSizeChange,
  ]);

  const touchStartYRef = useRef<number | null>(null);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const st = el.scrollTop;
    setScrollTop(st);

    if (requestedChunks < totalChunks) {
      const remainingPx = el.scrollHeight - (st + el.clientHeight);
      const triggerMargin = Math.max(1200, el.clientHeight * 1.5);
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

    const viewportCenterY = st + el.clientHeight * 0.48;
    if (viewportCenterY < headerHeightPx) {
      setCurrentReadingVerseNumber(1);
    } else {
      const lineIdx = findLineIndexAtY(
        streamData.lineTopOffsets,
        lineHeightPx,
        viewportCenterY - headerHeightPx
      );
      const vNum = centeredLines[lineIdx]?.tokens[0]?.verse.verseNumber ?? 1;
      if (vNum > 0) {
        setCurrentReadingVerseNumber(vNum);
      }
    }
  }, [
    requestedChunks,
    totalChunks,
    centeredLines,
    headerHeightPx,
    streamData.lineTopOffsets,
    lineHeightPx,
  ]);

  // Slice visible stream items using binary search on cumulative offsets
  const visibleStreamItems = useMemo(() => {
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
  }, [streamData, scrollTop, headerHeightPx, containerHeight]);

  // Active word & mistake highlighting
  const isVoiceSessionActive =
    tilawaState.isListening || tilawaState.isInitializing;
  const activeVoiceKey = tilawaState.isListening
    ? tilawaState.activeWord?.wordKey ?? null
    : null;

  const mistakeWordMap = useMemo(() => {
    if (!voiceMistakesEnabled) return {};
    const map: Record<string, string> = { ...jumpedSkippedWords };
    for (const m of tilawaState.mistakes) {
      if (m.surah !== surahId) continue;
      if (
        m.errorClass === "skipped_passage" &&
        (m.endAyah > m.ayah || m.endWord > m.word)
      ) {
        for (const v of verses) {
          if (v.verseNumber < m.ayah || v.verseNumber > m.endAyah) continue;
          const wStart = v.verseNumber === m.ayah ? m.word : 1;
          const wEnd =
            v.verseNumber === m.endAyah
              ? Math.min(m.endWord, v.words.length)
              : v.words.length;
          for (let wIdx = wStart; wIdx <= wEnd; wIdx++) {
            map[`${surahId}:${v.verseNumber}:${wIdx}`] = "skipped_passage";
          }
        }
      } else {
        map[m.wordKey] = m.errorClass;
      }
    }
    return map;
  }, [
    voiceMistakesEnabled,
    jumpedSkippedWords,
    tilawaState.mistakes,
    surahId,
    verses,
  ]);

  const currentVisibleVerse = useMemo(
    () =>
      verses.find((v) => v.verseNumber === currentReadingVerseNumber) ??
      verses[0] ??
      null,
    [verses, currentReadingVerseNumber]
  );

  const currentPage = currentVisibleVerse?.page ?? surah.startPage;
  const currentJuz = currentVisibleVerse?.juz ?? 1;

  // Live Wird / session page count for top ambient strip & bottom thumb dock
  const currentWirdStep = useMemo(() => {
    if (!activeWirdSlot) return null;
    const idx = activeWirdSlot.pages.indexOf(currentPage);
    if (idx >= 0) return idx + 1;
    // Check if currentPage passed the last page of activeWirdSlot
    const lastPg =
      activeWirdSlot.pages[activeWirdSlot.pages.length - 1] ?? currentPage;
    const dist = (currentPage - lastPg + 604) % 604;
    if (dist > 0 && dist <= 15) return activeWirdSlot.pages.length;
    return 1;
  }, [activeWirdSlot, currentPage]);

  const freeSessionPageNumber =
    ((currentPage - initialAnchorPage + 604) % 604) + 1;

  const handleSingleTap = useCallback(() => {
    if (selectedVerseRef.current) {
      setSelectedVerse(null);
    } else if (showDisplayMenu) {
      setShowDisplayMenu(false);
    } else {
      setControlsVisible((v) => !v);
    }
  }, [showDisplayMenu]);

  const handleAyahNumberTap = useCallback((v: VerseData) => {
    setSelectedVerse((prev) => (prev?.verseKey === v.verseKey ? null : v));
  }, []);

  const handleLongPressVerse = useCallback((v: VerseData) => {
    setSelectedVerse(v);
  }, []);

  const jumpToVerseDirect = useCallback(
    (targetSurahId: number, targetVerseNum: number) => {
      setAutoScrollActive(false);
      if (targetSurahId === surahId) {
        setCurrentReadingVerseNumber(targetVerseNum);
        setStudyJumpVerse(targetVerseNum);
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
      surahId,
      readerMode,
      scrollToLineIndex,
      getChunkForVerse,
      readyChunks,
      centeredLines,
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

  const handleWordTap = useCallback((payload: TadabburWordTapPayload) => {
    setInspectedWord({
      surahId: payload.surahId,
      verseNumber: payload.verseNumber,
      wordIndex: payload.wordIndex,
      uthmaniText: payload.uthmaniText,
    });
    if (studyRepo.getWordTapAutoAudio()) {
      void wordAudioService.playWord(
        payload.surahId,
        payload.verseNumber,
        payload.wordIndex
      );
    }
  }, []);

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

  const handleSwitchReaderMode = useCallback(
    (nextMode: ReaderStudyMode) => {
      if (nextMode === readerMode) return;
      setAutoScrollActive(false);
      setReaderMode(nextMode);
      studyRepo.saveReaderStudyMode(nextMode);
      setStudyJumpVerse(currentReadingVerseNumber);
      if (nextMode === "mushaf") {
        initialScrollDoneRef.current = false;
        window.setTimeout(() => {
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
    },
    [
      readerMode,
      currentReadingVerseNumber,
      getChunkForVerse,
      readyChunks,
      centeredLines,
      scrollToLineIndex,
    ]
  );

  const activeInspectedWordKey =
    wordAudioState.playingWordKey ??
    (inspectedWord
      ? `${inspectedWord.surahId}:${inspectedWord.verseNumber}:${inspectedWord.wordIndex}`
      : null);

  const handleVoiceToggleClick = async () => {
    if (isVoiceSessionActive) {
      await tilawaEngine.stopListening();
      return;
    }
    if (!voiceFollowEnabled) {
      onVoiceFollowChange(true);
    }
    setAutoScrollActive(false);
    setShowDisplayMenu(false);
    const maxAyah = verses[verses.length - 1]?.verseNumber ?? surah.versesCount;
    const startAyah = Math.max(
      1,
      Math.min(maxAyah, currentReadingVerseNumber - 1)
    );
    await tilawaEngine.startListening(surahId, startAyah, maxAyah);
  };

  const activeAyah =
    tilawaState.activeWord?.surah === surahId
      ? tilawaState.activeWord.ayah
      : null;
  const targetBookmarkAyah = activeAyah ?? currentReadingVerseNumber;
  const isCurrentAyahBookmarked = bookmarkedSet.has(targetBookmarkAyah);

  const handleQuickBookmarkTap = () => {
    const added = onToggleBookmark(surahId, targetBookmarkAyah);
    const sName = strings.surahName(surah);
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

  const speedFormatted =
    autoScrollSpeed % 1 === 0
      ? `${autoScrollSpeed}x`
      : `${autoScrollSpeed
          .toFixed(2)
          .replace(/\.00$/, "")
          .replace(/\.50$/, ".5")}x`;

  const surahMistakeCount =
    tilawaState.mistakes.filter((m) => m.surah === surahId).length +
    Object.keys(jumpedSkippedWords).length;

  const renderPageDivider = (item: PageDividerStreamItem) => {
    const totalWird = item.totalWirdPages || 4;

    if (item.isGoalReached || item.nextCrossSurahWirdPage !== null) {
      const isCrossSurahContinuation =
        !item.isGoalReached && item.nextCrossSurahWirdPage !== null;
      const accent = isCrossSurahContinuation
        ? colors.accentGold
        : colors.accentEmerald;

      return (
        <div
          key={item.id}
          dir={isAr ? "rtl" : "ltr"}
          style={{
            position: "absolute",
            top: item.topPx,
            left: 0,
            right: 0,
            height: item.heightPx,
            padding: "14px 4px",
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 560,
              height: "100%",
              boxSizing: "border-box",
              borderRadius: 20,
              background: colors.isDark
                ? `linear-gradient(135deg, ${colors.accentEmerald}22, ${colors.accentGold}18)`
                : `linear-gradient(135deg, ${colors.accentEmerald}16, ${colors.accentGold}16)`,
              border: `1.5px solid ${accent}99`,
              padding: "12px 15px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              boxShadow: colors.isDark
                ? "0 8px 24px rgba(0,0,0,0.34)"
                : "0 6px 18px rgba(15,118,110,0.10)",
            }}
          >
            {/* Row 1: Milestone Badge + Page Number */}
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
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "3px 10px",
                  borderRadius: 999,
                  backgroundColor: `${accent}26`,
                  border: `1px solid ${accent}66`,
                  color: accent,
                  fontSize: 11.5,
                  fontWeight: 850,
                }}
              >
                <span>★</span>
                <span>
                  {isCrossSurahContinuation
                    ? isAr
                      ? `نهاية السورة • ${strings.formatNumber(item.stepInWird ?? 1)} من ${strings.formatNumber(totalWird)} صفحات الورد`
                      : `Surah End • ${item.stepInWird ?? 1} of ${totalWird} Wird Pages`
                    : activeWirdSlot
                      ? isAr
                        ? `اكتمل هدف الورد • ${strings.formatNumber(totalWird)} / ${strings.formatNumber(totalWird)} صفحات`
                        : `Wird Goal Reached • ${totalWird} / ${totalWird} Pages!`
                      : isAr
                        ? `إنجاز ٤ صفحات • الصفحة #${strings.formatNumber(item.sessionPageCount)} في الجلسة`
                        : `4-Page Wird Milestone • Session Page #${item.sessionPageCount}`}
                </span>
              </div>

              <span
                className="tnum"
                style={{
                  color: colors.textSubtle,
                  fontSize: 11.5,
                  fontWeight: 750,
                  whiteSpace: "nowrap",
                }}
              >
                {isAr
                  ? `ص ${strings.formatNumber(item.page)} / ٦٠٤ • جزء ${strings.formatNumber(item.juz)}`
                  : `Page ${item.page} / 604 • Juz ${item.juz}`}
              </span>
            </div>

            {/* Row 2: Context Summary */}
            <div
              style={{
                color: colors.textPrimary,
                fontSize: 12.5,
                fontWeight: 650,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <span>
                {isCrossSurahContinuation
                  ? isAr
                    ? `بقيت صفحات من ${activeWirdSlot?.label ?? "الورد"} في السورة التالية`
                    : `${activeWirdSlot?.label ?? "Wird"} continues on Page ${item.nextCrossSurahWirdPage}`
                  : activeWirdSlot
                    ? isAr
                      ? `أتممت صفحات ${activeWirdSlot.label} الأربع بالكامل`
                      : `You reached the end of ${activeWirdSlot.label} (${totalWird} pages)`
                    : isAr
                      ? `اليوم: ${strings.formatNumber(pagesReadToday)} من ${strings.formatNumber(dailyPagesGoal)} صفحة • الحزب ${strings.formatNumber(item.hizb)}`
                      : `Today: ${pagesReadToday} / ${dailyPagesGoal} pages • Hizb ${item.hizb}`}
              </span>
            </div>

            {/* Row 3: Direct Action Button inside Page Divider */}
            {isCrossSurahContinuation && item.nextCrossSurahWirdPage !== null ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPage(item.nextCrossSurahWirdPage!);
                }}
                className="qt-tap-btn"
                style={{
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: colors.accentGold,
                  color: "#111827",
                  fontSize: 12.5,
                  fontWeight: 850,
                  padding: "0 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <span>
                  {isAr
                    ? `متابعة الورد ← صفحة ${strings.formatNumber(item.nextCrossSurahWirdPage)}`
                    : `Continue Wird → Page ${item.nextCrossSurahWirdPage}`}
                </span>
              </button>
            ) : activeWirdSlot ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!activeWirdSlot.done) {
                    activeWirdSlot.onToggleDone();
                  }
                }}
                className="qt-tap-btn"
                style={{
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: activeWirdSlot.done
                    ? `${colors.accentEmerald}26`
                    : colors.accentEmerald,
                  border: `1px solid ${colors.accentEmerald}`,
                  color: activeWirdSlot.done ? colors.accentEmerald : "#FFFFFF",
                  fontSize: 12.5,
                  fontWeight: 850,
                  padding: "0 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <CheckCircleIcon size={15} />
                <span>
                  {activeWirdSlot.done
                    ? isAr
                      ? `تم تسجيل ${activeWirdSlot.label} مكتملًا`
                      : `${activeWirdSlot.label} Completed!`
                    : isAr
                      ? `إتمام ${activeWirdSlot.label} (+٤ صفحات)`
                      : `Complete ${activeWirdSlot.label} (+4 Pages)`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLogFreeWirdPages();
                }}
                className="qt-tap-btn"
                style={{
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: colors.accentEmerald,
                  color: "#FFFFFF",
                  fontSize: 12.5,
                  fontWeight: 850,
                  padding: "0 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <CheckCircleIcon size={15} />
                <span>
                  {isAr
                    ? "تسجيل +٤ صفحات في ورد اليوم"
                    : "Log +4 Pages to Today's Goal"}
                </span>
              </button>
            )}
          </div>
        </div>
      );
    }

    // Standard Mushaf Page-by-Page Divider (between pages 1..3 of a Wird or normal pages)
    const firstWirdPg = activeWirdSlot?.pages[0] ?? null;
    const lastWirdPg =
      activeWirdSlot?.pages[(activeWirdSlot?.pages.length ?? 1) - 1] ?? null;
    const isBeforeActiveWird =
      activeWirdSlot !== null &&
      activeWirdSlot !== undefined &&
      item.stepInWird === null &&
      firstWirdPg !== null &&
      item.page < firstWirdPg;
    const isAfterActiveWird =
      activeWirdSlot !== null &&
      activeWirdSlot !== undefined &&
      item.stepInWird === null &&
      lastWirdPg !== null &&
      item.page > lastWirdPg;

    const stepForDots =
      item.stepInWird !== null
        ? item.stepInWird
        : isBeforeActiveWird
          ? 0
          : isAfterActiveWird
            ? totalWird
            : item.sessionPageCount > 0
              ? ((item.sessionPageCount - 1) % 4) + 1
              : 0;
    const remainingInWird =
      item.stepInWird !== null ? Math.max(0, totalWird - item.stepInWird) : null;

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
          padding: "11px 4px",
          boxSizing: "border-box",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 560,
            height: "100%",
            boxSizing: "border-box",
            borderRadius: 16,
            backgroundColor: colors.cardSurface,
            border: `1px solid ${colors.cardBorder}`,
            padding: "10px 14px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Top Row: Page X of 604 + Juz & Hizb */}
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
                gap: 7,
                color: colors.textPrimary,
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              <span
                style={{
                  color: colors.accentGold,
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                <RubElHizbIcon size={16} />
              </span>
              <span className="tnum">
                {isAr
                  ? `صفحة ${strings.formatNumber(item.page)} من ٦٠٤`
                  : `End of Page ${item.page} of 604`}
              </span>
            </div>

            <span
              className="tnum"
              style={{
                padding: "2px 9px",
                borderRadius: 999,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textSubtle,
                fontSize: 11,
                fontWeight: 750,
              }}
            >
              {isAr
                ? `الجزء ${strings.formatNumber(item.juz)} • الحزب ${strings.formatNumber(item.hizb)}`
                : `Juz ${item.juz} • Hizb ${item.hizb}`}
            </span>
          </div>

          {/* Bottom Row: 4-Page Progress Segments + Pages Read & Remaining */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                {Array.from({ length: totalWird }, (_, dotIdx) => {
                  const filled = dotIdx < stepForDots;
                  return (
                    <span
                      key={dotIdx}
                      style={{
                        width: filled ? 16 : 8,
                        height: 6,
                        borderRadius: 999,
                        backgroundColor: filled
                          ? colors.accentEmerald
                          : `${colors.textSubtle}38`,
                        transition: "width 0.2s ease",
                      }}
                    />
                  );
                })}
              </div>
              <span
                className="tnum"
                style={{
                  color:
                    stepForDots > 0 ? colors.accentEmerald : colors.textSubtle,
                  fontSize: 11.5,
                  fontWeight: 800,
                }}
              >
                {item.stepInWird !== null
                  ? isAr
                    ? `${strings.formatNumber(item.stepInWird)} من ${strings.formatNumber(totalWird)} صفحات الورد`
                    : `${item.stepInWird} of ${totalWird} Wird pages read`
                  : isBeforeActiveWird && firstWirdPg !== null
                    ? isAr
                      ? `يبدأ ${activeWirdSlot?.label} من ص ${strings.formatNumber(firstWirdPg)}`
                      : `${activeWirdSlot?.label} starts below (p. ${firstWirdPg})`
                    : isAfterActiveWird && lastWirdPg !== null
                      ? isAr
                        ? `+${strings.formatNumber(item.page - lastWirdPg)} ص إضافية بعد الورد`
                        : `+${item.page - lastWirdPg} bonus page past Wird`
                      : item.sessionPageCount > 0
                        ? isAr
                          ? `قرأت ${strings.formatNumber(item.sessionPageCount)} ص في الجلسة`
                          : `${item.sessionPageCount} ${item.sessionPageCount === 1 ? "page" : "pages"} read in session`
                        : isAr
                          ? "صفحة سابقة في السورة"
                          : "Earlier page in Surah"}
              </span>
            </div>

            <span
              className="tnum"
              style={{
                color: colors.textSubtle,
                fontSize: 11.5,
                fontWeight: 650,
              }}
            >
              {remainingInWird !== null
                ? isAr
                  ? remainingInWird === 1
                    ? "بقيت صفحة واحدة للهدف"
                    : `باقي ${strings.formatNumber(remainingInWird)} صفحات للهدف`
                  : `${remainingInWird} ${remainingInWird === 1 ? "page" : "pages"} to goal`
                : isAr
                  ? `هدف اليوم: ${strings.formatNumber(pagesReadToday)} / ${strings.formatNumber(dailyPagesGoal)} ص`
                  : `Today: ${pagesReadToday} / ${dailyPagesGoal}p`}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundColor: colors.background,
        overflow: "hidden",
      }}
    >
      {/* Dual-Mode Body: Verse-by-Verse Tadabbur Study View OR King Fahd COLR Mushaf Canvas */}
      {readerMode === "tadabbur" ? (
        <TadabburStudyView
          surahId={surahId}
          verses={verses}
          initialVerse={studyJumpVerse}
          fontSizeSp={fontSizeSp}
          isTajweedEnabled={isTajweedEnabled}
          bookmarkedSet={bookmarkedSet}
          activeVoiceWordKey={activeVoiceKey}
          activeVoiceAyah={activeAyah}
          playingWbwWordKey={activeInspectedWordKey}
          strings={strings}
          colors={colors}
          activeWirdSlot={activeWirdSlot}
          pagesReadToday={pagesReadToday}
          dailyPagesGoal={dailyPagesGoal}
          onLogFreeWirdPages={onLogFreeWirdPages}
          onOpenPage={onOpenPage}
          onToggleBookmark={(sid, vid) => {
            onToggleBookmark(sid, vid);
          }}
          onWordTap={handleWordTap}
          onJumpToConnectedVerse={handleJumpWithReturn}
          onCurrentVerseChange={(vNum) => {
            markUserActed();
            setCurrentReadingVerseNumber(vNum);
          }}
          headerSlot={
            <div>
              <SurahOrnamentHeaderBanner
                surah={surah}
                availableWidthPx={Math.min(620, containerWidth)}
                isDarkTheme={colors.isDark}
                onTap={handleSingleTap}
              />
              <NiyyahSessionPill
                surahId={surahId}
                currentPage={currentPage}
                activePages={activeWirdSlot?.pages ?? [currentPage]}
                renewedInSession={niyyahRenewedInSession}
                strings={strings}
                colors={colors}
                onOpen={() => setShowNiyyahModal(true)}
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
              />
              {hasBismillah && (
                <div style={{ paddingTop: 6, paddingBottom: 12 }}>
                  <BismillahOrnamentBanner
                    surahId={surahId}
                    availableWidthPx={Math.min(620, containerWidth)}
                    isDarkTheme={colors.isDark}
                    onTap={handleSingleTap}
                  />
                </div>
              )}
            </div>
          }
          footerSlot={
            <div
              dir="rtl"
              style={{
                width: "100%",
                display: "flex",
                gap: 12,
                padding: "16px 4px 36px",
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
                    surahId > 1 ? `${colors.accentEmerald}1f` : colors.cardSurface,
                  border: `1.5px solid ${
                    surahId > 1 ? `${colors.accentEmerald}73` : colors.cardBorder
                  }`,
                  color:
                    surahId > 1 ? colors.accentEmerald : `${colors.textSubtle}66`,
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
                    surahId < 114 ? `${colors.accentEmerald}1f` : colors.cardSurface,
                  border: `1.5px solid ${
                    surahId < 114 ? `${colors.accentEmerald}73` : colors.cardBorder
                  }`,
                  color:
                    surahId < 114 ? colors.accentEmerald : `${colors.textSubtle}66`,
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
          }
        />
      ) : (
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onWheel={() => {
          markUserActed();
          if (!autoScrollActive && controlsVisible) setControlsVisible(false);
        }}
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchMove={(e) => {
          const startY = touchStartYRef.current;
          const curY = e.touches[0]?.clientY;
          if (
            startY !== null &&
            curY !== undefined &&
            Math.abs(curY - startY) > 14
          ) {
            markUserActed();
            if (!autoScrollActive && controlsVisible) setControlsVisible(false);
            touchStartYRef.current = null;
          }
        }}
        onTouchEnd={() => {
          touchStartYRef.current = null;
        }}
        style={{
          width: "100%",
          height: "100%",
          overflowY: "auto",
          overflowX: "hidden",
          paddingTop: "calc(36px + env(safe-area-inset-top, 0px))",
          paddingLeft: "calc(12px + env(safe-area-inset-left, 0px))",
          paddingRight: "calc(12px + env(safe-area-inset-right, 0px))",
          paddingBottom: "calc(168px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div
          ref={contentWrapperRef}
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Measured Mushaf Header: Surah Banner + Niyyah Pill + Surah Intro Card + Bismillah */}
          <div ref={mushafHeaderRef}>
            <SurahOrnamentHeaderBanner
              surah={surah}
              availableWidthPx={containerWidth}
              isDarkTheme={colors.isDark}
              onTap={handleSingleTap}
            />

            <NiyyahSessionPill
              surahId={surahId}
              currentPage={currentPage}
              activePages={activeWirdSlot?.pages ?? [currentPage]}
              renewedInSession={niyyahRenewedInSession}
              strings={strings}
              colors={colors}
              onOpen={() => setShowNiyyahModal(true)}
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
            />

            {hasBismillah ? (
              <div style={{ paddingTop: 12, paddingBottom: 18 }}>
                <BismillahOrnamentBanner
                  surahId={surahId}
                  availableWidthPx={containerWidth}
                  isDarkTheme={colors.isDark}
                  onTap={handleSingleTap}
                />
              </div>
            ) : (
              <div style={{ height: 14 }} />
            )}
          </div>

          {/* 2: Virtualized Quran Lines + Inline Mushaf Page-by-Page Dividers */}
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
                      fontSizePx={fontSizeSp}
                      selectedVerseKey={selectedVerse?.verseKey ?? null}
                      bookmarkedVerseNums={bookmarkedSet}
                      isDarkTheme={colors.isDark}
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
                  renderPageDivider(item)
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
              <div className="qt-spinner" style={{ width: 24, height: 24 }} />
            </div>
          )}

          {/* 3: Natural End-of-Surah Prev / Next Surah Footer */}
          {readyChunks >= totalChunks && (
            <div
              dir="rtl"
              style={{
                width: "100%",
                maxWidth: 860,
                margin: "0 auto",
                display: "flex",
                gap: 12,
                padding: "20px 12px 44px 12px",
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
                        strings.surahName(quranRepo.getSurah(surahId - 1))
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
                        strings.surahName(quranRepo.getSurah(surahId + 1))
                      )
                    : strings.surahEndLabel
                )}
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Whisper-Thin Ambient Page & Goal Pill when bars auto-hide during reading */}
      {!controlsVisible && (
        <button
          type="button"
          onClick={() => setControlsVisible(true)}
          dir={isAr ? "rtl" : "ltr"}
          style={{
            position: "fixed",
            top: "calc(7px + env(safe-area-inset-top, 0px))",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 35,
            borderRadius: 999,
            backgroundColor: `${colors.cardSurface}dc`,
            backdropFilter: "blur(10px)",
            border: `1px solid ${
              tilawaState.isListening
                ? `${colors.accentEmerald}88`
                : colors.cardBorder
            }`,
            padding: "4px 12px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 4px 14px rgba(0,0,0,0.22)",
            maxWidth: "calc(100vw - 24px)",
          }}
        >
          {tilawaState.isListening && (
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                backgroundColor: colors.accentEmerald,
                boxShadow: `0 0 8px ${colors.accentEmerald}`,
                flexShrink: 0,
              }}
            />
          )}
          <span
            className="tnum"
            style={{
              color: colors.textPrimary,
              fontSize: 11.5,
              fontWeight: 750,
              whiteSpace: "nowrap",
            }}
          >
            {isAr
              ? `ص ${strings.formatNumber(currentPage)} / ٦٠٤`
              : `p. ${currentPage} / 604`}
          </span>
          <span style={{ color: colors.cardBorder }}>•</span>
          <span
            className="tnum"
            style={{
              color: colors.accentEmerald,
              fontSize: 11.5,
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            {activeWirdSlot
              ? isAr
                ? `${activeWirdSlot.label}: ${strings.formatNumber(currentWirdStep ?? 1)}/${strings.formatNumber(activeWirdSlot.pages.length)}`
                : `${activeWirdSlot.label}: ${currentWirdStep ?? 1}/${activeWirdSlot.pages.length}`
              : isAr
                ? `اليوم ${strings.formatNumber(pagesReadToday)}/${strings.formatNumber(dailyPagesGoal)} ص`
                : `Today ${pagesReadToday}/${dailyPagesGoal}p`}
          </span>
        </button>
      )}

      {/* Floating Top Bar */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 44,
          backgroundColor: `${colors.background}f2`,
          backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${colors.cardBorder}`,
          transform: controlsVisible ? "translateY(0)" : "translateY(-110%)",
          opacity: controlsVisible ? 1 : 0,
          transition: "transform 0.22s ease, opacity 0.22s ease",
          pointerEvents: controlsVisible ? "auto" : "none",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 860,
            paddingTop: "calc(9px + env(safe-area-inset-top, 0px))",
            paddingBottom: 9,
            paddingLeft: "calc(12px + env(safe-area-inset-left, 0px))",
            paddingRight: "calc(12px + env(safe-area-inset-right, 0px))",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          {/* Back to Home */}
          <button
            type="button"
            onClick={() => {
              setAutoScrollActive(false);
              onBackToHome();
            }}
            aria-label={strings.surahsBackButton}
            style={{
              height: 38,
              borderRadius: 999,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              padding: "0 13px",
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <span style={{ color: colors.accentEmerald, fontSize: 12 }}>
              {isAr ? "▶" : "◀"}
            </span>
            <span
              style={{
                color: colors.textPrimary,
                fontSize: 13,
                fontWeight: 750,
              }}
            >
              {strings.surahsBackButton}
            </span>
          </button>

          {/* Center Surah & Page Pill (Opens Quick Jump) */}
          <button
            type="button"
            onClick={() => {
              setShowDisplayMenu(false);
              setShowQuickJumpModal(true);
            }}
            style={{
              flex: 1,
              minWidth: 0,
              borderRadius: 12,
              padding: "3px 8px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                maxWidth: "100%",
              }}
            >
              <span
                style={{
                  color: colors.textPrimary,
                  fontSize: 15.5,
                  fontWeight: 800,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {strings.readerTopSurahTitle(
                  surah.id,
                  strings.surahName(surah)
                )}
              </span>
              <span style={{ color: colors.accentEmerald, fontSize: 10 }}>
                ▼
              </span>
            </div>
            <div
              className="tnum"
              style={{
                color: colors.textSubtle,
                fontSize: 11.5,
                fontWeight: 650,
                whiteSpace: "nowrap",
              }}
            >
              {isAr
                ? `ص ${strings.formatNumber(currentPage)} من ٦٠٤ • جزء ${strings.formatNumber(currentJuz)} • آية ${strings.formatNumber(currentReadingVerseNumber)}`
                : `Page ${currentPage}/604 • Juz ${currentJuz} • Ayah ${currentReadingVerseNumber}`}
            </div>
          </button>

          {/* Right Action Cluster: Mushaf/Study Mode Switch + Niyyah + Aa + Settings */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              flexShrink: 0,
            }}
          >
            {/* 1-Tap Mushaf Flow <-> Tadabbur Study Toggle */}
            <div
              role="group"
              aria-label={isAr ? "وضع القراءة والتدبر" : "Reading and Study Mode"}
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: 36,
                padding: 2,
                borderRadius: 11,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
              }}
            >
              <button
                type="button"
                onClick={() => handleSwitchReaderMode("tadabbur")}
                style={{
                  height: 30,
                  padding: "0 8px",
                  borderRadius: 9,
                  border: "none",
                  backgroundColor:
                    readerMode === "tadabbur"
                      ? colors.accentEmerald
                      : "transparent",
                  color:
                    readerMode === "tadabbur" ? "#FFFFFF" : colors.textSubtle,
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {isAr ? "تدبر" : "Study"}
              </button>
              <button
                type="button"
                onClick={() => handleSwitchReaderMode("mushaf")}
                style={{
                  height: 30,
                  padding: "0 8px",
                  borderRadius: 9,
                  border: "none",
                  backgroundColor:
                    readerMode === "mushaf"
                      ? colors.accentEmerald
                      : "transparent",
                  color:
                    readerMode === "mushaf" ? "#FFFFFF" : colors.textSubtle,
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {isAr ? "مصحف" : "Mushaf"}
              </button>
            </div>

            <button
              type="button"
              aria-label={isAr ? "تجديد النية وفضائل التلاوة" : "Renew Intentions & Rewards"}
              title={isAr ? "تجديد النية وفضائل السور" : "Renew Intentions & Rewards"}
              onClick={() => {
                setShowDisplayMenu(false);
                setShowNiyyahModal(true);
              }}
              style={{
                width: 36,
                height: 38,
                borderRadius: 12,
                backgroundColor: niyyahRenewedInSession
                  ? `${colors.accentEmerald}22`
                  : `${colors.accentGold}20`,
                border: `1px solid ${
                  niyyahRenewedInSession
                    ? `${colors.accentEmerald}77`
                    : `${colors.accentGold}77`
                }`,
                color: niyyahRenewedInSession
                  ? colors.accentEmerald
                  : colors.accentGold,
                fontSize: 14,
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ✦
            </button>

            <button
              type="button"
              aria-label="Reader display options"
              onClick={() => setShowDisplayMenu((v) => !v)}
              style={{
                height: 38,
                padding: "0 11px",
                borderRadius: 12,
                backgroundColor: showDisplayMenu
                  ? `${colors.accentEmerald}26`
                  : colors.pillBackground,
                border: `1px solid ${
                  showDisplayMenu ? colors.accentEmerald : colors.pillBorder
                }`,
                color: showDisplayMenu
                  ? colors.accentEmerald
                  : colors.textPrimary,
                fontSize: 13.5,
                fontWeight: 850,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                letterSpacing: "-0.02em",
              }}
            >
              Aa
            </button>

            <button
              type="button"
              aria-label="Open full settings"
              onClick={() => {
                setShowDisplayMenu(false);
                onOpenSettings();
              }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <SlidersGearIcon size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Compact 'Aa' Display & Navigation Popover (Font size, Theme, Tajweed, Speed, Prev/Next Surah) */}
      {controlsVisible && showDisplayMenu && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            position: "fixed",
            top: "calc(64px + env(safe-area-inset-top, 0px))",
            left: 12,
            right: 12,
            margin: "0 auto",
            maxWidth: 420,
            zIndex: 48,
            borderRadius: 22,
            backgroundColor: `${colors.cardSurface}fa`,
            backdropFilter: "blur(16px)",
            border: `1px solid ${colors.cardBorder}`,
            padding: "14px 15px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
            boxShadow: "0 16px 40px rgba(0,0,0,0.48)",
          }}
        >
          {/* 1. Font Size Slider + A-/A+ */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: 12,
                fontWeight: 750,
                color: colors.textSubtle,
              }}
            >
              <span>{isAr ? "حجم خط المصحف" : "Mushaf Font Size"}</span>
              <span
                className="tnum"
                style={{ color: colors.accentEmerald, fontWeight: 850 }}
              >
                {strings.formatNumber(Math.round(fontSizeSp))}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.max(18, fontSizeSp - 2))}
                style={{
                  width: 36,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 13.5,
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
              <button
                type="button"
                onClick={() =>
                  onFontSizeChange(Math.min(maxFontSize, fontSizeSp + 2))
                }
                style={{
                  width: 36,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.accentEmerald,
                  fontSize: 14,
                  fontWeight: 850,
                }}
              >
                A+
              </button>
            </div>
          </div>

          {/* 2. Quick 4-Theme Selector */}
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
                  style={{
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: sel
                      ? `${colors.accentEmerald}22`
                      : colors.pillBackground,
                    border: `1.2px solid ${
                      sel ? colors.accentEmerald : colors.pillBorder
                    }`,
                    color: sel ? colors.accentEmerald : colors.textPrimary,
                    fontSize: 11.5,
                    fontWeight: 750,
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

          {/* 3. Tajweed Colors + Auto-Scroll Speed + Fullscreen */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => onTajweedEnabledChange(!isTajweedEnabled)}
              style={{
                height: 34,
                padding: "0 11px",
                borderRadius: 10,
                backgroundColor: isTajweedEnabled
                  ? `${colors.accentEmerald}22`
                  : colors.pillBackground,
                border: `1px solid ${
                  isTajweedEnabled ? colors.accentEmerald : colors.pillBorder
                }`,
                color: isTajweedEnabled
                  ? colors.accentEmerald
                  : colors.textSubtle,
                fontSize: 12,
                fontWeight: 750,
              }}
            >
              {isAr
                ? `ألوان التجويد: ${isTajweedEnabled ? "مفعلة" : "إيقاف"}`
                : `Tajweed: ${isTajweedEnabled ? "ON" : "OFF"}`}
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                borderRadius: 10,
                padding: "2px 6px",
                height: 34,
              }}
            >
              <button
                type="button"
                onClick={() =>
                  onAutoScrollSpeedChange(
                    Math.max(0.25, Math.round((autoScrollSpeed - 0.25) * 4) / 4)
                  )
                }
                style={{
                  width: 24,
                  height: 26,
                  color: colors.textPrimary,
                  fontWeight: 850,
                }}
              >
                −
              </button>
              <span
                className="tnum"
                style={{
                  fontSize: 11.5,
                  fontWeight: 750,
                  color: colors.textPrimary,
                }}
              >
                {speedFormatted}
              </span>
              <button
                type="button"
                onClick={() =>
                  onAutoScrollSpeedChange(
                    Math.min(8.0, Math.round((autoScrollSpeed + 0.25) * 4) / 4)
                  )
                }
                style={{
                  width: 24,
                  height: 26,
                  color: colors.textPrimary,
                  fontWeight: 850,
                }}
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              style={{
                height: 34,
                padding: "0 10px",
                borderRadius: 10,
                backgroundColor: isFullscreen
                  ? `${colors.accentEmerald}22`
                  : colors.pillBackground,
                border: `1px solid ${
                  isFullscreen ? colors.accentEmerald : colors.pillBorder
                }`,
                color: isFullscreen ? colors.accentEmerald : colors.textPrimary,
                fontSize: 12,
                fontWeight: 750,
              }}
            >
              ⛶ {isAr ? "ملء الشاشة" : "Full"}
            </button>
          </div>

          {/* 4. Secondary Surah Jump (Prev / Next Surah moved here out of the prime bottom dock!) */}
          <div
            dir="rtl"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              paddingTop: 4,
              borderTop: `1px solid ${colors.cardBorder}`,
            }}
          >
            <button
              type="button"
              disabled={surahId <= 1}
              onClick={() => {
                setAutoScrollActive(false);
                setShowDisplayMenu(false);
                onNavigateToSurah(surahId - 1, 1);
              }}
              style={{
                flex: 1,
                height: 34,
                borderRadius: 10,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color:
                  surahId > 1 ? colors.textPrimary : `${colors.textSubtle}55`,
                fontSize: 12,
                fontWeight: 750,
                padding: "0 8px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              ▶{" "}
              {surahId > 1
                ? strings.surahName(quranRepo.getSurah(surahId - 1))
                : strings.surahStartLabel}
            </button>

            <button
              type="button"
              disabled={surahId >= 114}
              onClick={() => {
                setAutoScrollActive(false);
                setShowDisplayMenu(false);
                onNavigateToSurah(surahId + 1, 1);
              }}
              style={{
                flex: 1,
                height: 34,
                borderRadius: 10,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color:
                  surahId < 114 ? colors.textPrimary : `${colors.textSubtle}55`,
                fontSize: 12,
                fontWeight: 750,
                padding: "0 8px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {surahId < 114
                ? strings.surahName(quranRepo.getSurah(surahId + 1))
                : strings.surahEndLabel}{" "}
              ◀
            </button>
          </div>
        </div>
      )}

      {/* Voice Loading / Error Status Pill */}
      {showVoiceStatusBanner && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            position: "fixed",
            top: controlsVisible
              ? "calc(68px + env(safe-area-inset-top, 0px))"
              : "calc(38px + env(safe-area-inset-top, 0px))",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 45,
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
            transition: "top 0.2s ease",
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
              whiteSpace: "nowrap",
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
            onClick={() => {
              if (tilawaState.isDownloadingModel) tilawaEngine.cancelDownload();
              else void tilawaEngine.stopListening();
            }}
            style={{
              color: colors.textSubtle,
              fontSize: 12,
              padding: "0 4px",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Floating Return-to-Wird Pill after jumping to a Cross-Quran or Root-Connected Verse */}
      {returnOrigin &&
        (returnOrigin.surahId !== surahId ||
          returnOrigin.verseNumber !== currentReadingVerseNumber) && (
          <div
            dir={isAr ? "rtl" : "ltr"}
            style={{
              position: "fixed",
              bottom: controlsVisible
                ? "calc(112px + env(safe-area-inset-bottom, 0px))"
                : "calc(18px + env(safe-area-inset-bottom, 0px))",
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
              transition: "bottom 0.2s ease",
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
              {(() => {
                const originSurah = quranRepo.getSurah(returnOrigin.surahId);
                return isAr
                  ? `↩ العودة إلى ${strings.surahName(originSurah)} (${strings.formatNumber(returnOrigin.surahId)}:${strings.formatNumber(returnOrigin.verseNumber)})`
                  : `↩ Return to ${strings.surahName(originSurah)} ${returnOrigin.surahId}:${returnOrigin.verseNumber}`;
              })()}
            </button>
            <button
              type="button"
              onClick={() => setReturnOrigin(null)}
              aria-label={isAr ? "إخفاء زر العودة" : "Dismiss return pill"}
              style={{
                width: 22,
                height: 22,
                borderRadius: "50%",
                border: `1px solid ${colors.pillBorder}`,
                backgroundColor: colors.pillBackground,
                color: colors.textSubtle,
                fontSize: 11,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        )}

      {/* Full Ayah Study Bottom Sheet (when tapping ۝ in Mushaf Mode) */}
      <AyahStudyBottomSheet
        verse={selectedVerse}
        strings={strings}
        colors={colors}
        isBookmarked={
          selectedVerse ? bookmarkedSet.has(selectedVerse.verseNumber) : false
        }
        playingWbwWordKey={activeInspectedWordKey}
        onToggleBookmark={() => {
          if (!selectedVerse) return;
          onToggleBookmark(selectedVerse.surahId, selectedVerse.verseNumber);
        }}
        onClose={() => setSelectedVerse(null)}
        onWordTap={handleWordTap}
        onJumpToConnectedVerse={handleJumpWithReturn}
      />

      {/* Single-Word Meaning, Root Lexicography & Official Quran.com Voice Sheet */}
      <WordInspectorSheet
        target={inspectedWord}
        activeWirdPages={activeWirdSlot?.pages}
        currentPage={currentPage}
        strings={strings}
        colors={colors}
        onClose={() => setInspectedWord(null)}
        onSelectWord={(next) => setInspectedWord(next)}
        onJumpToVerse={(targetSid, targetAy) =>
          handleJumpWithReturn(
            targetSid,
            targetAy,
            surahId,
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
      />

      {/* Niyyah Renewal & Authenticated Fada'il Special Rewards Modal */}
      <NiyyahRewardsModal
        isOpen={showNiyyahModal}
        surahId={surahId}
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
            surahId,
            currentReadingVerseNumber
          )
        }
      />

      {/* PRIME BOTTOM THUMB DOCK: Dedicated exclusively to high-frequency reading actions */}
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{
          position: "fixed",
          bottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
          left: "calc(10px + env(safe-area-inset-left, 0px))",
          right: "calc(10px + env(safe-area-inset-right, 0px))",
          margin: "0 auto",
          maxWidth: 480,
          transform: controlsVisible ? "translateY(0)" : "translateY(145%)",
          opacity: controlsVisible ? 1 : 0,
          transition: "transform 0.22s ease, opacity 0.22s ease",
          pointerEvents: controlsVisible ? "auto" : "none",
          zIndex: 44,
          borderRadius: 22,
          backgroundColor: `${colors.cardSurface}f5`,
          backdropFilter: "blur(14px)",
          border: `1px solid ${colors.cardBorder}`,
          padding: "9px 10px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          boxShadow: "0 12px 34px rgba(0,0,0,0.46)",
        }}
      >
        {/* Contextual Sub-Strip: Assigned 4-Page Wird Pills OR Live Voice Mistake Counter */}
        {(activeWirdSlot ||
          (voiceMistakesEnabled && surahMistakeCount > 0)) && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              padding: "0 2px 6px 2px",
              borderBottom: `1px solid ${colors.cardBorder}`,
            }}
          >
            {activeWirdSlot ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  minWidth: 0,
                  flex: 1,
                }}
              >
                <span
                  style={{
                    color: colors.textSubtle,
                    fontSize: 11.5,
                    fontWeight: 750,
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeWirdSlot.label}:
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  {activeWirdSlot.pages.map((pg) => {
                    const isCurr = currentPage === pg;
                    return (
                      <button
                        key={pg}
                        type="button"
                        onClick={() => activeWirdSlot.onJumpPage(pg)}
                        className="tnum"
                        style={{
                          minWidth: 27,
                          height: 23,
                          padding: "0 6px",
                          borderRadius: 999,
                          backgroundColor: isCurr
                            ? colors.accentEmerald
                            : colors.pillBackground,
                          border: `1px solid ${
                            isCurr ? colors.accentEmerald : colors.pillBorder
                          }`,
                          color: isCurr ? "#FFFFFF" : colors.textSubtle,
                          fontSize: 11,
                          fontWeight: 800,
                        }}
                      >
                        {strings.formatNumber(pg)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <span
                style={{
                  color: colors.textSubtle,
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {isAr ? "ملاحظات التسميع" : "Recitation Alerts"}
              </span>
            )}

            {voiceMistakesEnabled && surahMistakeCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  tilawaEngine.clearMistakes();
                  setJumpedSkippedWords({});
                }}
                style={{
                  borderRadius: 999,
                  backgroundColor: "rgba(239, 68, 68, 0.16)",
                  border: "1px solid rgba(239, 68, 68, 0.45)",
                  color: "#F87171",
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: "3px 9px",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  flexShrink: 0,
                }}
              >
                <span>{strings.voiceMistakesCount(surahMistakeCount)}</span>
                <span>✕</span>
              </button>
            ) : activeWirdSlot ? (
              <button
                type="button"
                aria-label="Exit active wird filter"
                onClick={activeWirdSlot.onDismiss}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  color: colors.textSubtle,
                  fontSize: 11,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                ✕
              </button>
            ) : null}
          </div>
        )}

        {/* Primary Thumb Action Row: 1) Read-Along Mic | 2) Wird/Goal Complete | 3) 1-Tap Bookmark | 4) Auto-Scroll */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
          }}
        >
          {/* 1. Always-Accessible Read-Along Voice Tracking Button */}
          <button
            type="button"
            onClick={handleVoiceToggleClick}
            aria-label={
              isVoiceSessionActive ? "Stop Read-Along" : "Start Read-Along"
            }
            className="qt-tap-btn"
            style={{
              flex: 1.35,
              minWidth: 0,
              height: 44,
              borderRadius: 15,
              backgroundColor: isVoiceSessionActive
                ? colors.accentEmerald
                : `${colors.accentEmerald}1c`,
              border: `1.5px solid ${
                isVoiceSessionActive
                  ? colors.accentEmerald
                  : `${colors.accentEmerald}78`
              }`,
              color: isVoiceSessionActive ? "#FFFFFF" : colors.accentEmerald,
              padding: "0 11px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              fontSize: 13,
              fontWeight: 850,
            }}
          >
            <VoiceWaveIcon size={18} />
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
                        ? "إيقاف التسميع"
                        : "Stop Voice"
                    : isAr
                      ? "تسميع ومتابعة"
                      : "Read-Along"}
            </span>
          </button>

          {/* 2. Wird / Daily Goal Progress & 1-Tap +4p Completion */}
          {activeWirdSlot ? (
            <button
              type="button"
              onClick={activeWirdSlot.onToggleDone}
              className="qt-tap-btn tnum"
              style={{
                flex: 1.05,
                minWidth: 0,
                height: 44,
                borderRadius: 15,
                backgroundColor: activeWirdSlot.done
                  ? `${colors.accentEmerald}26`
                  : (currentWirdStep ?? 1) >= activeWirdSlot.pages.length
                    ? colors.accentGold
                    : colors.pillBackground,
                border: `1.5px solid ${
                  activeWirdSlot.done
                    ? colors.accentEmerald
                    : (currentWirdStep ?? 1) >= activeWirdSlot.pages.length
                      ? colors.accentGold
                      : colors.pillBorder
                }`,
                color: activeWirdSlot.done
                  ? colors.accentEmerald
                  : (currentWirdStep ?? 1) >= activeWirdSlot.pages.length
                    ? "#111827"
                    : colors.textPrimary,
                padding: "0 10px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                fontSize: 12.5,
                fontWeight: 850,
              }}
            >
              <CheckCircleIcon size={15} />
              <span
                style={{
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {activeWirdSlot.done
                  ? isAr
                    ? "تم الورد"
                    : "Wird Done"
                  : isAr
                    ? `إتمام (${strings.formatNumber(currentWirdStep ?? 1)}/${strings.formatNumber(activeWirdSlot.pages.length)})`
                    : `Done (${currentWirdStep ?? 1}/${activeWirdSlot.pages.length}p)`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogFreeWirdPages}
              title={
                isAr
                  ? "تسجيل ٤ صفحات مكتملة في ورد اليوم"
                  : "Log +4 pages toward today's prayer Wird"
              }
              className="qt-tap-btn tnum"
              style={{
                flex: 1.05,
                minWidth: 0,
                height: 44,
                borderRadius: 15,
                backgroundColor:
                  freeSessionPageNumber >= 4 && freeSessionPageNumber % 4 === 0
                    ? `${colors.accentGold}28`
                    : colors.pillBackground,
                border: `1.2px solid ${
                  freeSessionPageNumber >= 4 && freeSessionPageNumber % 4 === 0
                    ? colors.accentGold
                    : colors.pillBorder
                }`,
                color:
                  freeSessionPageNumber >= 4 && freeSessionPageNumber % 4 === 0
                    ? colors.accentGold
                    : colors.textPrimary,
                padding: "0 10px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                fontSize: 12.5,
                fontWeight: 800,
              }}
            >
              <CheckCircleIcon size={15} />
              <span
                style={{
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isAr
                  ? `+٤ص (${strings.formatNumber(pagesReadToday)}/${strings.formatNumber(dailyPagesGoal)})`
                  : `+4p (${pagesReadToday}/${dailyPagesGoal})`}
              </span>
            </button>
          )}

          {/* 3. 1-Tap Bookmark Current Ayah */}
          <button
            type="button"
            onClick={handleQuickBookmarkTap}
            aria-label={
              isCurrentAyahBookmarked
                ? "Remove bookmark from current ayah"
                : "Bookmark current ayah"
            }
            title={
              isAr
                ? `حفظ علامة عند الآية ${strings.formatNumber(targetBookmarkAyah)}`
                : `Bookmark Ayah ${targetBookmarkAyah}`
            }
            className="qt-tap-btn"
            style={{
              width: 44,
              height: 44,
              borderRadius: 15,
              backgroundColor: isCurrentAyahBookmarked
                ? `${colors.accentGold}29`
                : colors.pillBackground,
              border: `1.2px solid ${
                isCurrentAyahBookmarked ? colors.accentGold : colors.pillBorder
              }`,
              color: isCurrentAyahBookmarked
                ? colors.accentGold
                : colors.textPrimary,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <path
                d="M6.5 4.2h11a1.5 1.5 0 0 1 1.5 1.5v14.6l-7-4.2-7 4.2V5.7a1.5 1.5 0 0 1 1.5-1.5Z"
                fill={isCurrentAyahBookmarked ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {/* 4. Compact Auto-Scroll Play / Pause */}
          <button
            type="button"
            onClick={() => {
              if (tilawaState.isListening) {
                void tilawaEngine.stopListening();
              }
              setAutoScrollActive((a) => !a);
            }}
            aria-label={
              autoScrollActive ? "Pause auto-scroll" : "Start auto-scroll"
            }
            className="qt-tap-btn tnum"
            style={{
              height: 44,
              padding: "0 11px",
              borderRadius: 15,
              backgroundColor: autoScrollActive
                ? `${colors.accentEmerald}26`
                : colors.pillBackground,
              border: `1.2px solid ${
                autoScrollActive ? colors.accentEmerald : colors.pillBorder
              }`,
              color: autoScrollActive
                ? colors.accentEmerald
                : colors.textPrimary,
              fontSize: 12,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              flexShrink: 0,
            }}
          >
            <span>{autoScrollActive ? "⏸" : "▶"}</span>
            <span style={{ fontSize: 11 }}>{speedFormatted}</span>
          </button>
        </div>
      </div>

      {/* Quick Jump Modal */}
      {showQuickJumpModal && (
        <QuickJumpModal
          currentSurah={surah}
          strings={strings}
          colors={colors}
          onDismiss={() => setShowQuickJumpModal(false)}
          onSelectSurahAndVerse={(targetSurahId, targetVerseNum) => {
            setShowQuickJumpModal(false);
            setControlsVisible(false);
            jumpToVerseDirect(targetSurahId, targetVerseNum);
          }}
        />
      )}
    </div>
  );
};
