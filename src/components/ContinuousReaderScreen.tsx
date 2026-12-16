import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import { MIN_DWELL_MS } from "../data/readingLog";
import type { BookmarkEntry, SurahInfo, VerseData } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import {
  APP_THEMES,
  getThemeColors,
  type AppThemeId,
  type ThemeColors,
} from "../data/themes";
import { tilawaEngine, useTilawaState } from "../engine/tilawaWebEngine";
import type { TilawaWordPosition } from "../engine/tilawaWebEngine";
import { wrapMushafPage } from "../lib/prayers";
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
import { WirdEndUnlockFooter } from "./WirdEndUnlockFooter";
import { LiveVoiceEqualizer } from "./SacredIllustrationsAndVfx";

export interface ActiveWirdReaderSlot {
  slotKey: string;
  label: string;
  basePageCount: number;
  pages: number[];
  extraCount: number;
  done: boolean;
  onToggleDone: () => void;
  onUnlockExtraPage: (nextPage: number) => void;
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
}

type VirtualStreamItem = LineStreamItem | PageDividerStreamItem;

const PAGE_DIVIDER_QUIET_H = 54;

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
  runs: WirdSurahRun[];
}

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

  const isWirdStream = Boolean(
    activeWirdSlot && activeWirdSlot.pages.length > 0
  );
  const wirdPages = activeWirdSlot?.pages ?? [];
  const nextPeekPage =
    wirdPages.length > 0
      ? wrapMushafPage(wirdPages[wirdPages.length - 1] + 1)
      : 1;

  const surah = useMemo(() => quranRepo.getSurah(surahId), [surahId]);
  const verses = useMemo(() => quranRepo.getVersesForSurah(surahId), [surahId]);
  const wirdVerses = useMemo(
    () => (isWirdStream ? quranRepo.getVersesForPages(wirdPages) : []),
    [isWirdStream, wirdPages]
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
  const [autoScrollActive, setAutoScrollActive] = useState(false);

  const [currentReadingSurahId, setCurrentReadingSurahId] =
    useState<number>(surahId);
  const [currentReadingVerseNumber, setCurrentReadingVerseNumber] =
    useState<number>(initialVerse);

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
    setCurrentReadingSurahId(surahId);
    setCurrentReadingVerseNumber(initialVerse);
    setStudyJumpTarget({ surahId, verseNumber: initialVerse });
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

  // Preload all fonts for Wird pages + nextPeekPage at once when in Wird Stream Mode
  useEffect(() => {
    if (!isWirdStream || wirdPages.length === 0) return;
    let cancelled = false;
    quranRepo
      .ensureFontsForPages([...wirdPages, nextPeekPage])
      .then(() => {
        if (!cancelled) {
          setWirdFontTick((t) => t + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isWirdStream, wirdPages, nextPeekPage]);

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

    quranRepo.ensureFontsForVerses(slice).then(() => {
      if (!cancelled) {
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
  }, [readerMode, surahId, isWirdStream]);

  const wirdFontsReady = useMemo(() => {
    void wirdFontTick;
    if (!isWirdStream || wirdPages.length === 0) return false;
    return wirdPages.every((pg) => quranRepo.isFontLoaded(pg));
  }, [isWirdStream, wirdPages, wirdFontTick]);

  // Build continuous Multi-Surah Wird Page Blocks for Mushaf Mode
  const wirdPageBlocks: WirdPageBlock[] = useMemo(() => {
    if (!isWirdStream || !wirdFontsReady || containerWidth <= 0) return [];
    const baseCount = activeWirdSlot?.basePageCount ?? wirdPages.length;
    return wirdPages.map((pg, idx) => {
      const pgVerses = quranRepo.getVersesForPage(pg);
      const runs: WirdSurahRun[] = [];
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
          lines: buildCenteredSurahLines(slice, fontSizeSp, containerWidth),
        });
        runStart = runEnd;
      }
      const firstV = pgVerses[0];
      return {
        page: pg,
        juz: firstV?.juz ?? 1,
        hizb: firstV?.hizb ?? 1,
        stepIndex: idx + 1,
        isExtraPage: idx >= baseCount,
        runs,
      };
    });
  }, [
    isWirdStream,
    wirdFontsReady,
    wirdPages,
    activeWirdSlot?.basePageCount,
    fontSizeSp,
    containerWidth,
  ]);

  const readyChunks = readyState.surahId === surahId ? readyState.chunks : 0;
  const fontsReady = isWirdStream ? wirdFontsReady : readyChunks > 0;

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
    return buildCenteredSurahLines(loadedVerses, fontSizeSp, containerWidth);
  }, [isWirdStream, fontsReady, loadedVerses, fontSizeSp, containerWidth]);

  const lineHeightPx = Math.ceil(fontSizeSp * 1.94);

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

  // Initial scroll in Free Surah Mode
  useEffect(() => {
    if (isWirdStream) return;
    if (!initialScrollDoneRef.current && centeredLines.length > 0) {
      initialScrollDoneRef.current = true;
      setCurrentReadingVerseNumber(initialVerse);
      if (initialVerse > 1) {
        const targetIdx = centeredLines.findIndex((l) =>
          l.tokens.some((t) => t.verse.verseNumber === initialVerse)
        );
        scrollToLineIndex(Math.max(0, targetIdx), "auto", 0.12);
      } else {
        scrollToLineIndex(0, "auto", 0.36);
      }
    }
  }, [isWirdStream, centeredLines, initialVerse, scrollToLineIndex]);

  // Maintain exact Ayah centered when font size or viewport width changes in Free Surah Mode
  useEffect(() => {
    if (isWirdStream) return;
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
    isWirdStream,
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
        onSaveReadingPosition(currentReadingSurahId, currentReadingVerseNumber);
      }
    }, 200);
    return () => window.clearTimeout(t);
  }, [
    currentReadingSurahId,
    currentReadingVerseNumber,
    onSaveReadingPosition,
  ]);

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
          currentReadingSurahId,
          currentReadingVerseNumber,
          topVerseRef.current
        );
      }
    }, MIN_DWELL_MS);
    return () => window.clearTimeout(t);
  }, [
    currentReadingSurahId,
    currentReadingVerseNumber,
    voiceActive,
    userActedSinceVoice,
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
  }, [voiceActive, tilawaState.trackingState, voiceSurah, voiceAyah]);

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

  // Voice-driven scrolling
  useEffect(() => {
    if (!tilawaState.isListening) return;
    const pos = tilawaState.activeWord;
    if (!pos) return;

    if (isWirdStream) {
      const container =
        readerMode === "tadabbur"
          ? tadabburScrollRef.current
          : scrollContainerRef.current;
      if (!container) return;
      const verseMatch = wirdVerses.some(
        (v) => v.surahId === pos.surah && v.verseNumber === pos.ayah
      );
      if (verseMatch) {
        setCurrentReadingSurahId(pos.surah);
        setCurrentReadingVerseNumber(pos.ayah);
        const rowEl = container.querySelector<HTMLElement>(
          readerMode === "tadabbur"
            ? `[data-verse-key="${pos.surah}:${pos.ayah}"]`
            : `[data-line-verses*="|${pos.surah}:${pos.ayah}|"]`
        );
        if (rowEl) {
          rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      return;
    }

    if (pos.surah >= 1 && pos.surah <= 114 && pos.surah !== surahId) {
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
        }
      }
      return;
    }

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
    isWirdStream,
    readerMode,
    wirdVerses,
    surahId,
    verses,
    centeredLines,
    getChunkForVerse,
    requestedChunks,
    onNavigateToSurah,
    onSaveReadingPosition,
    scrollToLineIndex,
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
    tilawaState.isListening,
    fontSizeSp,
    maxFontSize,
    onBackToHome,
    onFontSizeChange,
  ]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    markUserActed();
    const st = el.scrollTop;

    if (isWirdStream) {
      const probeY = el.getBoundingClientRect().top + el.clientHeight * 0.36;
      const rows = el.querySelectorAll<HTMLElement>("[data-first-ayah]");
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
        if (Number.isInteger(sid) && sid > 0) setCurrentReadingSurahId(sid);
        if (Number.isInteger(ay) && ay > 0) setCurrentReadingVerseNumber(ay);
      }
      return;
    }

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
    markUserActed,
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
  const activeVoiceKey = tilawaState.isListening
    ? tilawaState.activeWord?.wordKey ?? null
    : null;

  const mistakeWordMap = useMemo(() => {
    if (!voiceMistakesEnabled) return {};
    const map: Record<string, string> = { ...jumpedSkippedWords };
    for (const m of tilawaState.mistakes) {
      if (!isWirdStream && m.surah !== surahId) continue;
      if (
        m.errorClass === "skipped_passage" &&
        (m.endAyah > m.ayah || m.endWord > m.word)
      ) {
        for (const v of activeStreamVerses) {
          if (v.surahId !== m.surah) continue;
          if (v.verseNumber < m.ayah || v.verseNumber > m.endAyah) continue;
          const wStart = v.verseNumber === m.ayah ? m.word : 1;
          const wEnd =
            v.verseNumber === m.endAyah
              ? Math.min(m.endWord, v.words.length)
              : v.words.length;
          for (let wIdx = wStart; wIdx <= wEnd; wIdx++) {
            map[`${v.surahId}:${v.verseNumber}:${wIdx}`] = "skipped_passage";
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
    isWirdStream,
    surahId,
    activeStreamVerses,
  ]);

  const activeDisplaySurah = useMemo(
    () => quranRepo.getSurah(currentReadingSurahId),
    [currentReadingSurahId]
  );

  const currentVisibleVerse = useMemo(() => {
    return (
      activeStreamVerses.find(
        (v) =>
          v.surahId === currentReadingSurahId &&
          v.verseNumber === currentReadingVerseNumber
      ) ??
      activeStreamVerses[0] ??
      null
    );
  }, [activeStreamVerses, currentReadingSurahId, currentReadingVerseNumber]);

  const currentPage = currentVisibleVerse?.page ?? initialAnchorPage;
  const currentJuz = currentVisibleVerse?.juz ?? 1;

  const currentWirdStep = useMemo(() => {
    if (!activeWirdSlot) return null;
    const idx = activeWirdSlot.pages.indexOf(currentPage);
    if (idx >= 0) return idx + 1;
    return 1;
  }, [activeWirdSlot, currentPage]);

  const freeSessionPageNumber =
    ((currentPage - initialAnchorPage + 604) % 604) + 1;

  const handleSingleTap = useCallback(() => {
    if (selectedVerseRef.current) {
      setSelectedVerse(null);
    } else if (showDisplayMenu) {
      setShowDisplayMenu(false);
    }
  }, [showDisplayMenu]);

  const handleAyahNumberTap = useCallback((v: VerseData) => {
    setSelectedVerse((prev) => (prev?.verseKey === v.verseKey ? null : v));
  }, []);

  const handleLongPressVerse = useCallback((v: VerseData) => {
    setSelectedVerse(v);
  }, []);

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

  // Single-Button Mode Toggle (Mushaf <-> Tadabbur)
  const handleToggleReaderMode = useCallback(() => {
    const nextMode: ReaderStudyMode =
      readerMode === "mushaf" ? "tadabbur" : "mushaf";
    setAutoScrollActive(false);
    setShowDisplayMenu(false);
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
    const targetSurahInfo = quranRepo.getSurah(currentReadingSurahId);
    const surahVerses = quranRepo.getVersesForSurah(currentReadingSurahId);
    const maxAyah =
      surahVerses[surahVerses.length - 1]?.verseNumber ??
      targetSurahInfo.versesCount;
    const startAyah = Math.max(
      1,
      Math.min(maxAyah, currentReadingVerseNumber - 1)
    );
    await tilawaEngine.startListening(
      currentReadingSurahId,
      startAyah,
      maxAyah
    );
  };

  const activeVoiceSurah = tilawaState.activeWord?.surah ?? null;
  const activeAyah =
    tilawaState.activeWord &&
    (isWirdStream || tilawaState.activeWord.surah === surahId)
      ? tilawaState.activeWord.ayah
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

  const speedFormatted =
    autoScrollSpeed % 1 === 0
      ? `${autoScrollSpeed}x`
      : `${autoScrollSpeed
          .toFixed(2)
          .replace(/\.00$/, "")
          .replace(/\.50$/, ".5")}x`;

  const surahMistakeCount =
    tilawaState.mistakes.filter((m) =>
      isWirdStream ? true : m.surah === surahId
    ).length + Object.keys(jumpedSkippedWords).length;

  const renderQuietFreePageDivider = (item: PageDividerStreamItem) => (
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
        padding: "7px 4px",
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
          borderRadius: 999,
          backgroundColor: colors.cardSurface,
          border: `1px solid ${colors.cardBorder}`,
          padding: "0 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          fontSize: 11.8,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            color: colors.textPrimary,
            fontWeight: 750,
          }}
        >
          <span style={{ color: colors.accentGold, display: "inline-flex" }}>
            <RubElHizbIcon size={14} />
          </span>
          <span className="tnum">
            {isAr
              ? `صفحة ${strings.formatNumber(item.page)} من 604`
              : `Page ${item.page} of 604`}
          </span>
        </div>

        <span
          className="tnum"
          style={{
            color: colors.textSubtle,
            fontSize: 11.2,
            fontWeight: 650,
          }}
        >
          {isAr
            ? `الجزء ${strings.formatNumber(item.juz)} • الحزب ${strings.formatNumber(item.hizb)}`
            : `Juz ${item.juz} • Hizb ${item.hizb}`}
        </span>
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
      {/* ROW 1: NON-OVERLAPPING TOP HEADER BAR + LIQUID-GOLD PROGRESS HAIRLINE */}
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
          style={{
            width: "100%",
            maxWidth: 860,
            paddingTop: "calc(8px + env(safe-area-inset-top, 0px))",
            paddingBottom: 8,
            paddingLeft: "calc(12px + env(safe-area-inset-left, 0px))",
            paddingRight: "calc(12px + env(safe-area-inset-right, 0px))",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 7,
          }}
        >
          {/* Compact Back Button */}
          <button
            type="button"
            onClick={() => {
              setAutoScrollActive(false);
              onBackToHome();
            }}
            aria-label={strings.surahsBackButton}
            title={strings.surahsBackButton}
            className="qt-tap-btn"
            style={{
              width: 36,
              height: 36,
              borderRadius: 11,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: colors.accentEmerald,
              fontSize: 17,
              fontWeight: 850,
              flexShrink: 0,
            }}
          >
            {isAr ? "→" : "←"}
          </button>

          {/* Center Surah & Page Quick-Jump Pill (Cleanly Truncated, Zero Overlap) */}
          <button
            type="button"
            onClick={() => {
              setShowDisplayMenu(false);
              setShowQuickJumpModal(true);
            }}
            style={{
              flex: 1,
              minWidth: 0,
              borderRadius: 11,
              padding: "2px 6px",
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
                style={{
                  color: colors.textPrimary,
                  fontSize: 14.5,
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
            </div>
            <div
              className="tnum"
              style={{
                color: colors.textSubtle,
                fontSize: 11,
                fontWeight: 650,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: "100%",
              }}
            >
              {isAr
                ? `ص ${strings.formatNumber(currentPage)}/604 • جزء ${strings.formatNumber(currentJuz)} • آية ${strings.formatNumber(currentReadingVerseNumber)}`
                : `p. ${currentPage}/604 • Juz ${currentJuz} • Ayah ${currentReadingVerseNumber}`}
            </div>
          </button>

          {/* Right Action Cluster: Single-Button Mode Toggle + Niyyah + Aa */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              flexShrink: 0,
            }}
          >
            {/* Single-Button Toggle (Flips directly between Mushaf and Tadabbur on press) */}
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
              className="qt-tap-btn"
              style={{
                height: 36,
                padding: "0 10px",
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
              <span style={{ fontSize: 12.5 }}>
                {readerMode === "mushaf" ? "📖" : "📜"}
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

            {/* Niyyah Renewal & Fada'il Trigger */}
            <button
              type="button"
              aria-label={
                isAr
                  ? "تجديد النية وفضائل التلاوة"
                  : "Renew Intentions & Rewards"
              }
              title={
                isAr
                  ? "تجديد النية وفضائل السور"
                  : "Renew Intentions & Rewards"
              }
              onClick={() => {
                setShowDisplayMenu(false);
                setShowNiyyahModal(true);
              }}
              className="qt-tap-btn"
              style={{
                width: 35,
                height: 36,
                borderRadius: 11,
                backgroundColor: niyyahRenewedInSession
                  ? `${colors.accentEmerald}22`
                  : colors.pillBackground,
                border: `1px solid ${
                  niyyahRenewedInSession
                    ? `${colors.accentEmerald}77`
                    : colors.pillBorder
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

            {/* Aa Display & Settings Menu */}
            <button
              type="button"
              aria-label="Reader display options"
              onClick={() => setShowDisplayMenu((v) => !v)}
              className="qt-tap-btn"
              style={{
                height: 36,
                padding: "0 10px",
                borderRadius: 11,
                backgroundColor: showDisplayMenu
                  ? `${colors.accentEmerald}26`
                  : colors.pillBackground,
                border: `1px solid ${
                  showDisplayMenu ? colors.accentEmerald : colors.pillBorder
                }`,
                color: showDisplayMenu
                  ? colors.accentEmerald
                  : colors.textPrimary,
                fontSize: 13,
                fontWeight: 850,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              Aa
            </button>
          </div>
        </div>

        {/* Liquid-Gold / Emerald Reading Progress Hairline */}
        {(() => {
          const pct =
            activeWirdSlot && activeWirdSlot.pages.length > 0
              ? Math.min(
                  100,
                  Math.max(
                    8,
                    Math.round(
                      ((currentWirdStep ?? 1) / activeWirdSlot.pages.length) *
                        100
                    )
                  )
                )
              : Math.min(
                  100,
                  Math.max(
                    4,
                    Math.round(
                      (currentReadingVerseNumber /
                        Math.max(1, activeDisplaySurah.versesCount)) *
                        100
                    )
                  )
                );
          return (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                bottom: 0,
                insetInlineStart: 0,
                width: `${pct}%`,
                height: 2.5,
                background: `linear-gradient(90deg, ${colors.accentEmerald}, ${colors.accentGold})`,
                transition: "width 240ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          );
        })()}
      </header>

      {/* ROW 2: DEDICATED FLEX-1 SCROLL VIEWPORT (ZERO OVERLAP WITH TOP OR BOTTOM BARS) */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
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
            playingWbwWordKey={activeInspectedWordKey}
            strings={strings}
            colors={colors}
            activeWirdSlot={activeWirdSlot}
            effectiveWirdPages={wirdPages}
            pagesReadToday={pagesReadToday}
            dailyPagesGoal={dailyPagesGoal}
            onLogFreeWirdPages={onLogFreeWirdPages}
            onOpenPage={scrollToWirdPageInStream}
            onToggleBookmark={(sid, vid) => {
              onToggleBookmark(sid, vid);
            }}
            onWordTap={handleWordTap}
            onJumpToConnectedVerse={handleJumpWithReturn}
            onCurrentVerseChange={(vNum, vSid) => {
              markUserActed();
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
                  onOpen={() => setShowNiyyahModal(true)}
                />
                {!isWirdStream && (
                  <>
                    <SurahOrnamentHeaderBanner
                      surah={surah}
                      availableWidthPx={Math.min(620, containerWidth)}
                      isDarkTheme={colors.isDark}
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
                          availableWidthPx={Math.min(620, containerWidth)}
                          isDarkTheme={colors.isDark}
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
                  onCompleteWird={activeWirdSlot.onToggleDone}
                  onUnlockExtraPage={activeWirdSlot.onUnlockExtraPage}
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
              if (showDisplayMenu) setShowDisplayMenu(false);
            }}
            style={{
              width: "100%",
              height: "100%",
              overflowY: "auto",
              overflowX: "hidden",
              paddingTop: 12,
              paddingLeft: "calc(12px + env(safe-area-inset-left, 0px))",
              paddingRight: "calc(12px + env(safe-area-inset-right, 0px))",
              paddingBottom: 24,
              WebkitOverflowScrolling: "touch",
            }}
          >
            <div
              ref={contentWrapperRef}
              style={{
                width: "100%",
                maxWidth: 680,
                margin: "0 auto",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {isWirdStream ? (
                /* CONTINUOUS MULTI-SURAH WIRD STREAM: Loads all Wird pages together across Surahs! */
                <>
                  {!wirdFontsReady ? (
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
                    wirdPageBlocks.map((block, blockIdx) => {
                      const isLastWirdPage =
                        blockIdx === wirdPageBlocks.length - 1;
                      return (
                        <div
                          key={`wird_pg_${block.page}`}
                          data-wird-page={block.page}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                          }}
                        >
                          {block.runs.map((run, runIdx) => {
                            const showMidSurahLead =
                              blockIdx === 0 &&
                              runIdx === 0 &&
                              !run.startsAtVerse1;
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
                                      marginTop:
                                        blockIdx === 0 && runIdx === 0 ? 4 : 16,
                                    }}
                                  >
                                    <SurahOrnamentHeaderBanner
                                      surah={run.surah}
                                      availableWidthPx={containerWidth}
                                      isDarkTheme={colors.isDark}
                                      onTap={handleSingleTap}
                                    />
                                    <SurahIntroCard
                                      surahId={run.surahId}
                                      strings={strings}
                                      colors={colors}
                                      compactMode={true}
                                      onJumpToAyah={(ay) =>
                                        jumpToVerseDirect(run.surahId, ay)
                                      }
                                      onNavigateToSurah={(targetSid) =>
                                        handleJumpWithReturn(
                                          targetSid,
                                          1,
                                          run.surahId,
                                          1
                                        )
                                      }
                                      onJumpToVerse={(targetSid, targetAy) =>
                                        handleJumpWithReturn(
                                          targetSid,
                                          targetAy,
                                          run.surahId,
                                          1
                                        )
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
                                          onTap={handleSingleTap}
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
                                      onJumpToAyah={(ay) =>
                                        jumpToVerseDirect(run.surahId, ay)
                                      }
                                      onNavigateToSurah={(targetSid) =>
                                        handleJumpWithReturn(
                                          targetSid,
                                          1,
                                          run.surahId,
                                          run.verses[0]?.verseNumber ?? 1
                                        )
                                      }
                                      onJumpToVerse={(targetSid, targetAy) =>
                                        handleJumpWithReturn(
                                          targetSid,
                                          targetAy,
                                          run.surahId,
                                          run.verses[0]?.verseNumber ?? 1
                                        )
                                      }
                                    />
                                  </div>
                                )}

                                {run.lines.map((ln) => {
                                  const verseTagList = `|${Array.from(
                                    new Set(
                                      ln.tokens.map(
                                        (t) =>
                                          `${t.verse.surahId}:${t.verse.verseNumber}`
                                      )
                                    )
                                  ).join("|")}|`;
                                  return (
                                    <div
                                      key={`wline_${block.page}_s${run.surahId}_${ln.lineIndex}`}
                                      data-surah-id={run.surahId}
                                      data-first-ayah={ln.firstVerseNumber}
                                      data-line-verses={verseTagList}
                                      style={{
                                        width: "100%",
                                        height: lineHeightPx,
                                      }}
                                    >
                                      <TajweedCenteredLineRow
                                        line={ln}
                                        widthPx={containerWidth}
                                        fontSizePx={fontSizeSp}
                                        selectedVerseKey={
                                          selectedVerse?.verseKey ?? null
                                        }
                                        bookmarkedVerseNums={bookmarkedSet}
                                        bookmarkedVerseKeys={bookmarkedKeySet}
                                        isDarkTheme={colors.isDark}
                                        isTajweedEnabled={isTajweedEnabled}
                                        activeVoiceWordKey={activeVoiceKey}
                                        activeInspectedWordKey={
                                          activeInspectedWordKey
                                        }
                                        mistakeWordKeys={mistakeWordMap}
                                        voiceHighlightOpacity={
                                          voiceHighlightOpacity
                                        }
                                        onSingleTapEmptyOrWord={handleSingleTap}
                                        onWordTap={handleCanvasWordTap}
                                        onAyahNumberTap={handleAyahNumberTap}
                                        onLongPressVerse={handleLongPressVerse}
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}

                          {/* Intermediate Wird Page Separator: Quiet 1-Line Marker (ZERO Buttons / ZERO Prompts!) */}
                          {!isLastWirdPage && (
                            <div
                              dir={isAr ? "rtl" : "ltr"}
                              style={{
                                margin: "12px auto",
                                width: "100%",
                                maxWidth: 560,
                                borderRadius: 999,
                                backgroundColor: colors.cardSurface,
                                border: `1px solid ${
                                  block.isExtraPage
                                    ? `${colors.accentGold}66`
                                    : colors.cardBorder
                                }`,
                                padding: "7px 14px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                fontSize: 11.6,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                  color: colors.textPrimary,
                                  fontWeight: 750,
                                }}
                              >
                                <span
                                  style={{
                                    color: colors.accentGold,
                                    display: "inline-flex",
                                  }}
                                >
                                  <RubElHizbIcon size={14} />
                                </span>
                                <span className="tnum">
                                  {isAr
                                    ? `صفحة ${strings.formatNumber(block.page)} من 604`
                                    : `Page ${block.page} of 604`}
                                </span>
                              </div>

                              <span
                                className="tnum"
                                style={{
                                  color: block.isExtraPage
                                    ? colors.accentGold
                                    : colors.accentEmerald,
                                  fontWeight: 800,
                                }}
                              >
                                {block.isExtraPage
                                  ? isAr
                                    ? `صفحة إضافية • ص ${strings.formatNumber(block.page)}`
                                    : `Extra Page • p. ${block.page}`
                                  : isAr
                                    ? `${strings.formatNumber(block.stepIndex)} / ${strings.formatNumber(wirdPages.length)} من ${activeWirdSlot?.label ?? "الورد"}`
                                    : `${block.stepIndex} / ${wirdPages.length} of ${activeWirdSlot?.label ?? "Wird"}`}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}

                  {/* End-of-Wird Card + Gradient-Faded Next-Page Peek + 2-Stage Pull-Up Unlock */}
                  {wirdFontsReady && activeWirdSlot && (
                    <WirdEndUnlockFooter
                      scrollContainerRef={scrollContainerRef}
                      readerMode="mushaf"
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
                      onCompleteWird={activeWirdSlot.onToggleDone}
                      onUnlockExtraPage={activeWirdSlot.onUnlockExtraPage}
                    />
                  )}
                </>
              ) : (
                /* FREE SINGLE-SURAH BROWSE MODE (Non-Overlapping Header + Quiet Page Markers) */
                <>
                  <div ref={mushafHeaderRef}>
                    <SurahOrnamentHeaderBanner
                      surah={surah}
                      availableWidthPx={containerWidth}
                      isDarkTheme={colors.isDark}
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
                              fontSizePx={fontSizeSp}
                              selectedVerseKey={
                                selectedVerse?.verseKey ?? null
                              }
                              bookmarkedVerseNums={bookmarkedSet}
                              bookmarkedVerseKeys={bookmarkedKeySet}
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
                        maxWidth: 860,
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
            maxWidth: 540,
            display: "flex",
            flexDirection: "column",
            gap: 7,
          }}
        >
          {/* Contextual Sub-Strip: Assigned & Unlocked Wird Pages OR Live Voice Mistake Counter */}
          {(activeWirdSlot ||
            (voiceMistakesEnabled && surahMistakeCount > 0)) && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
                paddingBottom: 5,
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
                    overflowX: "auto",
                  }}
                >
                  <span
                    style={{
                      color: colors.textSubtle,
                      fontSize: 11.4,
                      fontWeight: 750,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {activeWirdSlot.label}:
                  </span>
                  <div
                    className="qt-no-scrollbar"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0,
                    }}
                  >
                    {activeWirdSlot.pages.map((pg, idx) => {
                      const isCurr = currentPage === pg;
                      const currIdx = Math.max(0, (currentWirdStep ?? 1) - 1);
                      const isPassed = idx < currIdx || activeWirdSlot.done;
                      const isExtra = idx >= activeWirdSlot.basePageCount;
                      return (
                        <React.Fragment key={`${pg}_${idx}`}>
                          {idx > 0 && (
                            <span
                              aria-hidden="true"
                              style={{
                                width: 8,
                                height: 2,
                                backgroundColor:
                                  idx <= currIdx || activeWirdSlot.done
                                    ? isExtra
                                      ? colors.accentGold
                                      : colors.accentEmerald
                                    : colors.pillBorder,
                                flexShrink: 0,
                              }}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => scrollToWirdPageInStream(pg)}
                            className="qt-tap-btn tnum"
                            style={{
                              minWidth: 28,
                              height: 22,
                              padding: "0 6px",
                              borderRadius: 999,
                              backgroundColor: isCurr
                                ? isExtra
                                  ? colors.accentGold
                                  : colors.accentEmerald
                                : isPassed
                                  ? `${colors.accentEmerald}22`
                                  : isExtra
                                    ? `${colors.accentGold}20`
                                    : colors.pillBackground,
                              border: `1.2px solid ${
                                isCurr
                                  ? isExtra
                                    ? colors.accentGold
                                    : colors.accentEmerald
                                  : isPassed
                                    ? `${colors.accentEmerald}88`
                                    : isExtra
                                      ? `${colors.accentGold}77`
                                      : colors.pillBorder
                              }`,
                              color: isCurr
                                ? isExtra
                                  ? "#111827"
                                  : "#FFFFFF"
                                : isPassed
                                  ? colors.accentEmerald
                                  : isExtra
                                    ? colors.accentGold
                                    : colors.textSubtle,
                              fontSize: 10.8,
                              fontWeight: 850,
                              flexShrink: 0,
                            }}
                          >
                            {isExtra ? "+" : ""}
                            {strings.formatNumber(pg)}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <span
                  style={{
                    color: colors.textSubtle,
                    fontSize: 11.4,
                    fontWeight: 700,
                  }}
                >
                  {isAr ? "ملاحظات التسميع" : "Recitation Alerts"}
                </span>
              )}

              {voiceMistakesEnabled && surahMistakeCount > 0 && (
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
                    fontSize: 11.4,
                    fontWeight: 800,
                    padding: "2px 9px",
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    flexShrink: 0,
                  }}
                >
                  <span>{strings.voiceMistakesCount(surahMistakeCount)}</span>
                  <span>✕</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Thumb Action Row: 1) Read-Along Mic | 2) Wird Complete | 3) Bookmark | 4) Auto-Scroll */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
            }}
          >
            {/* 1. Read-Along Voice Tracking */}
            <button
              type="button"
              onClick={handleVoiceToggleClick}
              aria-label={
                isVoiceSessionActive ? "Stop Read-Along" : "Start Read-Along"
              }
              className="qt-tap-btn"
              style={{
                flex: 1.3,
                minWidth: 0,
                height: 42,
                borderRadius: 13,
                backgroundColor: isVoiceSessionActive
                  ? colors.accentEmerald
                  : `${colors.accentEmerald}1c`,
                border: `1.5px solid ${
                  isVoiceSessionActive
                    ? colors.accentEmerald
                    : `${colors.accentEmerald}78`
                }`,
                color: isVoiceSessionActive ? "#FFFFFF" : colors.accentEmerald,
                padding: "0 10px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                fontSize: 12.6,
                fontWeight: 850,
              }}
            >
              {tilawaState.isListening ? (
                <LiveVoiceEqualizer color="#FFFFFF" />
              ) : (
                <VoiceWaveIcon size={17} />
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
                          ? "إيقاف التسميع"
                          : "Stop Voice"
                      : isAr
                        ? "تسميع ومتابعة"
                        : "Read-Along"}
              </span>
            </button>

            {/* 2. Wird / Daily Goal Progress & 1-Tap Completion */}
            {activeWirdSlot ? (
              <button
                type="button"
                onClick={activeWirdSlot.onToggleDone}
                className="qt-tap-btn tnum"
                style={{
                  flex: 1.05,
                  minWidth: 0,
                  height: 42,
                  borderRadius: 13,
                  backgroundColor: activeWirdSlot.done
                    ? `${colors.accentEmerald}24`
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
                  fontSize: 12.2,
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
                      ? `تم (${strings.formatNumber(activeWirdSlot.pages.length)} ص)`
                      : `Done (${activeWirdSlot.pages.length}p)`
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
                    ? "تسجيل 4 صفحات مكتملة في ورد اليوم"
                    : "Log +4 pages toward today's prayer Wird"
                }
                className="qt-tap-btn tnum"
                style={{
                  flex: 1.05,
                  minWidth: 0,
                  height: 42,
                  borderRadius: 13,
                  backgroundColor:
                    freeSessionPageNumber >= 4 &&
                    freeSessionPageNumber % 4 === 0
                      ? `${colors.accentGold}28`
                      : colors.pillBackground,
                  border: `1.2px solid ${
                    freeSessionPageNumber >= 4 &&
                    freeSessionPageNumber % 4 === 0
                      ? colors.accentGold
                      : colors.pillBorder
                  }`,
                  color:
                    freeSessionPageNumber >= 4 &&
                    freeSessionPageNumber % 4 === 0
                      ? colors.accentGold
                      : colors.textPrimary,
                  padding: "0 10px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  fontSize: 12.2,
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
                    ? `+4ص (${strings.formatNumber(pagesReadToday)}/${strings.formatNumber(dailyPagesGoal)})`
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
                width: 42,
                height: 42,
                borderRadius: 13,
                backgroundColor: isCurrentAyahBookmarked
                  ? `${colors.accentGold}29`
                  : colors.pillBackground,
                border: `1.2px solid ${
                  isCurrentAyahBookmarked
                    ? colors.accentGold
                    : colors.pillBorder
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
                height: 42,
                padding: "0 10px",
                borderRadius: 13,
                backgroundColor: autoScrollActive
                  ? `${colors.accentEmerald}26`
                  : colors.pillBackground,
                border: `1.2px solid ${
                  autoScrollActive ? colors.accentEmerald : colors.pillBorder
                }`,
                color: autoScrollActive
                  ? colors.accentEmerald
                  : colors.textPrimary,
                fontSize: 11.8,
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                flexShrink: 0,
              }}
            >
              <span>{autoScrollActive ? "⏸" : "▶"}</span>
              <span style={{ fontSize: 10.8 }}>{speedFormatted}</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Compact 'Aa' Display & Navigation Popover */}
      {showDisplayMenu && (
        <div
          dir={isAr ? "rtl" : "ltr"}
          style={{
            position: "fixed",
            top: "calc(58px + env(safe-area-inset-top, 0px))",
            left: 12,
            right: 12,
            margin: "0 auto",
            maxWidth: 420,
            zIndex: 52,
            borderRadius: 20,
            backgroundColor: `${colors.cardSurface}fa`,
            backdropFilter: "blur(16px)",
            border: `1px solid ${colors.cardBorder}`,
            padding: "14px 15px",
            display: "flex",
            flexDirection: "column",
            gap: 11,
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
                ? `التجويد: ${isTajweedEnabled ? "مفعل" : "إيقاف"}`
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

          {/* 4. Secondary Surah Jump + Open Full Settings */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              paddingTop: 6,
              borderTop: `1px solid ${colors.cardBorder}`,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setShowDisplayMenu(false);
                onOpenSettings();
              }}
              style={{
                flex: 1,
                height: 34,
                borderRadius: 10,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                fontSize: 12,
                fontWeight: 750,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <SlidersGearIcon size={15} />
              <span>
                {isAr ? "جميع الإعدادات والمواقيت" : "All Settings & Prayer Times"}
              </span>
            </button>

            {activeWirdSlot && (
              <button
                type="button"
                onClick={() => {
                  setShowDisplayMenu(false);
                  activeWirdSlot.onDismiss();
                }}
                style={{
                  height: 34,
                  padding: "0 11px",
                  borderRadius: 10,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSubtle,
                  fontSize: 11.8,
                  fontWeight: 700,
                }}
              >
                {isAr ? "تصفح السورة كاملة" : "Full Surah"}
              </button>
            )}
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
          selectedVerse
            ? bookmarkedKeySet.has(selectedVerse.verseKey)
            : false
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
      />

      {/* Niyyah Renewal & Authenticated Fada'il Special Rewards Modal */}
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

      {/* Quick Jump Modal */}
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
    </div>
  );
};
