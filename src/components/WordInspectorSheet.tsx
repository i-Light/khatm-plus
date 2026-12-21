import React, { useEffect, useMemo, useState } from "react";
import type { ThemeColors } from "../data/themes";
import { FONT_FAMILIES, FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { UiIcon } from "./UiIcons";
import type { AppStrings } from "../data/strings";
import { quranRepo } from "../data/quranRepository";
import {
  studyRepo,
  type RootLexiconEntry,
  type WbwSurahData,
  type WbwWordEntry,
} from "../data/studyRepository";
import {
  formatWordAudioKey,
  useWordAudioState,
  wordAudioService,
} from "../engine/wordAudioService";
import {
  describeTilawaMistake,
  type TilawaMistakeLike,
} from "../engine/tilawaMistakeGuide";

export interface SelectedWordTarget {
  surahId: number;
  verseNumber: number;
  /** 1-based word position inside the verse */
  wordIndex: number;
  uthmaniText?: string;
}

export interface WordInspectorSheetProps {
  target: SelectedWordTarget | null;
  activeWirdPages?: number[];
  currentPage?: number;
  wordMistakes?: Array<TilawaMistakeLike & { id: string }>;
  strings: AppStrings;
  colors: ThemeColors;
  docked?: boolean;
  onClose: () => void;
  onSelectWord: (next: SelectedWordTarget) => void;
  onJumpToVerse: (surahId: number, verseNumber: number) => void;
  onOpenAyahStudy?: (surahId: number, verseNumber: number) => void;
  onStopKhatmAtAyah?: (surahId: number, verseNumber: number) => void;
}

export const WordInspectorSheet: React.FC<WordInspectorSheetProps> = ({
  target,
  activeWirdPages,
  currentPage,
  wordMistakes = [],
  strings,
  colors,
  docked = false,
  onClose,
  onSelectWord,
  onJumpToVerse,
  onOpenAyahStudy,
  onStopKhatmAtAyah,
}) => {
  const isAr = strings.isArabic;
  const audioState = useWordAudioState();

  const [wbwSurah, setWbwSurah] = useState<WbwSurahData | null>(null);
  const [rootsLexicon, setRootsLexicon] = useState<
    Record<string, RootLexiconEntry>
  >({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [autoAudio, setAutoAudio] = useState<boolean>(() =>
    studyRepo.getWordTapAutoAudio()
  );
  const [showRootVerses, setShowRootVerses] = useState<boolean>(false);
  const [showEnglishInAr, setShowEnglishInAr] = useState<boolean>(false);
  const [isWordCachedOffline, setIsWordCachedOffline] =
    useState<boolean>(false);

  const surahId = target?.surahId ?? 0;
  const verseNumber = target?.verseNumber ?? 0;
  const wordIndex = target?.wordIndex ?? 1;

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setIsLoading(true);

    Promise.all([
      studyRepo.loadSurahWbw(target.surahId),
      studyRepo.loadRootsLexicon(),
    ])
      .then(([wbwData, rootsData]) => {
        if (cancelled) return;
        setWbwSurah(wbwData);
        setRootsLexicon(rootsData);
        setIsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    wordAudioService
      .isWordCached(target.surahId, target.verseNumber, target.wordIndex)
      .then((cached) => {
        if (!cancelled) setIsWordCachedOffline(cached);
      })
      .catch(() => {
        if (!cancelled) setIsWordCachedOffline(false);
      });
    return () => {
      cancelled = true;
    };
  }, [target, audioState.isPlaying, audioState.precachedCount]);

  useEffect(() => {
    setShowRootVerses(false);
  }, [surahId, verseNumber, wordIndex]);

  const surahMeta = useMemo(
    () => (surahId >= 1 ? quranRepo.getSurah(surahId) : null),
    [surahId]
  );

  const repoVerse = useMemo(() => {
    if (surahId < 1 || verseNumber < 1) return null;
    const list = quranRepo.getVersesForSurah(surahId);
    return list.find((v) => v.verseNumber === verseNumber) ?? null;
  }, [surahId, verseNumber]);

  const verseWbw = useMemo(() => {
    if (!wbwSurah || verseNumber < 1) return null;
    return wbwSurah.verses[String(verseNumber)] ?? null;
  }, [wbwSurah, verseNumber]);

  const fallbackUthmaniWords = useMemo(() => {
    if (!repoVerse) return [];
    return repoVerse.uthmaniText
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 0);
  }, [repoVerse]);

  const ayahWordList: WbwWordEntry[] = useMemo(() => {
    if (verseWbw && verseWbw.words.length > 0) {
      return verseWbw.words;
    }
    return fallbackUthmaniWords.map((u, idx) => ({
      i: idx + 1,
      u,
      en: "",
      ar: "",
      r: "",
      aud: "",
    }));
  }, [verseWbw, fallbackUthmaniWords]);

  const totalWordsInAyah = Math.max(
    ayahWordList.length,
    repoVerse?.words.length ?? 0,
    1
  );

  const clampedWordIndex = Math.max(1, Math.min(totalWordsInAyah, wordIndex));

  const wordEntry: WbwWordEntry | null = useMemo(() => {
    return (
      ayahWordList.find((w) => w.i === clampedWordIndex) ??
      ayahWordList[clampedWordIndex - 1] ??
      null
    );
  }, [ayahWordList, clampedWordIndex]);

  const rootKey = wordEntry?.r?.trim() ?? "";
  const rootEntry: RootLexiconEntry | null =
    rootKey && rootsLexicon[rootKey] ? rootsLexicon[rootKey] : null;

  const rootConcordancePreviews = useMemo(() => {
    if (!rootEntry || !showRootVerses) return [];
    const items: Array<{
      surahId: number;
      ayah: number;
      verseKey: string;
      surahTitle: string;
      uthmaniSnippet: string;
    }> = [];
    const currentKey = `${surahId}:${verseNumber}`;
    for (const vk of rootEntry.verses) {
      if (vk === currentKey) continue;
      const parts = vk.split(":");
      const sid = Number(parts[0]);
      const ay = Number(parts[1]);
      if (!Number.isInteger(sid) || !Number.isInteger(ay)) continue;
      const sInfo = quranRepo.getSurah(sid);
      const vObj = quranRepo
        .getVersesForSurah(sid)
        .find((v) => v.verseNumber === ay);
      if (!vObj) continue;
      items.push({
        surahId: sid,
        ayah: ay,
        verseKey: vk,
        surahTitle: strings.surahName(sInfo),
        uthmaniSnippet:
          vObj.uthmaniText.length > 130
            ? `${vObj.uthmaniText.slice(0, 128)}…`
            : vObj.uthmaniText,
      });
      if (items.length >= 8) break;
    }
    return items;
  }, [rootEntry, showRootVerses, surahId, verseNumber, strings]);

  if (!target) return null;

  const displayWordUthmani =
    wordEntry?.u ||
    fallbackUthmaniWords[clampedWordIndex - 1] ||
    target.uthmaniText ||
    "";

  const currentWordAudioKey = formatWordAudioKey(
    surahId,
    verseNumber,
    clampedWordIndex
  );
  const isCurrentWordSpeaking =
    audioState.isPlaying && audioState.playingWordKey === currentWordAudioKey;

  const stepToWord = (nextIdx: number) => {
    if (nextIdx < 1 || nextIdx > totalWordsInAyah) return;
    const nextWordObj =
      ayahWordList.find((w) => w.i === nextIdx) ?? ayahWordList[nextIdx - 1];
    onSelectWord({
      surahId,
      verseNumber,
      wordIndex: nextIdx,
      uthmaniText: nextWordObj?.u,
    });
    if (autoAudio) {
      void wordAudioService.playWord(surahId, verseNumber, nextIdx);
    }
  };

  const handleToggleAutoAudio = () => {
    const next = !autoAudio;
    setAutoAudio(next);
    studyRepo.saveWordTapAutoAudio(next);
  };

  const pagesToCache =
    activeWirdPages && activeWirdPages.length > 0
      ? activeWirdPages
      : currentPage
      ? [currentPage]
      : repoVerse
      ? [repoVerse.page]
      : [];

  const spacedRoot = rootKey ? rootKey.split("").join(" ") : "";

  const sheetBody = (
      <div
        dir={isAr ? "rtl" : "ltr"}
        data-testid={docked ? "docked-word-inspector" : "modal-word-inspector"}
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
                maxWidth: 620,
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
        {/* Sheet Top Bar */}
        <div
          style={{
            padding: "12px 16px 10px",
            borderBottom: `1px solid ${colors.cardBorder}`,
            background: colors.cardSurface,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                padding: "3px 9px",
                borderRadius: 999,
                background: `${colors.accentEmerald}20`,
                border: `1px solid ${colors.accentEmerald}55`,
                color: colors.accentEmerald,
                fontSize: 11.8,
                fontWeight: 800,
              }}
            >
              {surahMeta ? strings.surahName(surahMeta) : ""}{" "}
              {strings.formatNumber(surahId)}:{strings.formatNumber(verseNumber)}
            </span>
            <span style={{ fontSize: 11.8, color: colors.textSubtle }}>
              {isAr
                ? `الكلمة ${strings.formatNumber(clampedWordIndex)} من ${strings.formatNumber(totalWordsInAyah)}`
                : `Word ${clampedWordIndex} of ${totalWordsInAyah}`}
            </span>
            {isWordCachedOffline && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: colors.accentGold,
                }}
              >
                • {isAr ? "محفوظ دون اتصال" : "Saved offline"}
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            {onStopKhatmAtAyah && (
              <button
                type="button"
                onClick={() => {
                  wordAudioService.stop();
                  onStopKhatmAtAyah(surahId, verseNumber);
                  onClose();
                }}
                className="qt-tap-btn"
                style={{
                  height: 30,
                  padding: "0 10px",
                  borderRadius: 999,
                  backgroundColor: `${colors.accentEmerald}22`,
                  border: `1px solid ${colors.accentEmerald}`,
                  color: colors.accentEmerald,
                  fontSize: 11.4,
                  fontWeight: 850,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <UiIcon name="pin" size={12} />
                  <span>{isAr ? "الوقوف هنا" : "Stop here"}</span>
                </span>
              </button>
            )}
            <button
            type="button"
            onClick={() => {
              wordAudioService.stop();
              onClose();
            }}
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

        {/* Scrollable Content */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "14px 16px 18px",
          }}
        >
          {/* Tilawa v5 On-Device Tajweed & Pronunciation Findings for This Word */}
          {wordMistakes.length > 0 && (
            <div
              data-testid="word-inspector-tajweed-notes"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginBottom: 12,
              }}
            >
              {wordMistakes.map((m) => {
                const desc = describeTilawaMistake(m, isAr);
                return (
                  <div
                    key={m.id}
                    style={{
                      borderRadius: 14,
                      padding: "10px 12px",
                      background: `rgba(${desc.accentRgb}, 0.13)`,
                      border: `1.5px solid rgba(${desc.accentRgb}, 0.55)`,
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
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
                          padding: "2px 8px",
                          borderRadius: 999,
                          backgroundColor: desc.accentHex,
                          color: desc.category === "skip" ? "#111827" : "#FFFFFF",
                          fontSize: 10.6,
                          fontWeight: 850,
                        }}
                      >
                        {desc.categoryBadge} • v5
                      </span>
                      <strong
                        style={{
                          fontSize: 13,
                          fontWeight: 850,
                          color: colors.textPrimary,
                        }}
                      >
                        {desc.label}
                      </strong>
                    </div>
                    <div
                      style={{
                        fontSize: 12.2,
                        lineHeight: 1.5,
                        color: colors.textPrimary,
                      }}
                    >
                      {desc.hint}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 1. Prominent Word Showcase & Quran.com Voice Controls */}
          <div
            style={{
              padding: "14px",
              borderRadius: 16,
              background: colors.cardSurface,
              border: `1.5px solid ${
                isCurrentWordSpeaking ? colors.accentGold : colors.cardBorder
              }`,
              marginBottom: 12,
              textAlign: "center",
            }}
          >
            <div
              dir="rtl"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <button
                type="button"
                disabled={clampedWordIndex <= 1}
                onClick={() => stepToWord(clampedWordIndex - 1)}
                style={{
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${colors.pillBorder}`,
                  background: colors.pillBackground,
                  color:
                    clampedWordIndex <= 1
                      ? colors.textSubtle
                      : colors.textPrimary,
                  opacity: clampedWordIndex <= 1 ? 0.45 : 1,
                  fontSize: 11.8,
                  fontWeight: 700,
                  cursor: clampedWordIndex <= 1 ? "default" : "pointer",
                }}
              >
                {isAr ? "→ السابقة" : "→ Prev"}
              </button>

              <div
                style={{
                  fontFamily:
                    '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
                  fontSize: 36,
                  lineHeight: 1.55,
                  color: isCurrentWordSpeaking
                    ? colors.accentGold
                    : colors.textPrimary,
                  padding: "2px 12px",
                  transition: "color 150ms ease",
                }}
              >
                {displayWordUthmani}
              </div>

              <button
                type="button"
                disabled={clampedWordIndex >= totalWordsInAyah}
                onClick={() => stepToWord(clampedWordIndex + 1)}
                style={{
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${colors.pillBorder}`,
                  background: colors.pillBackground,
                  color:
                    clampedWordIndex >= totalWordsInAyah
                      ? colors.textSubtle
                      : colors.textPrimary,
                  opacity: clampedWordIndex >= totalWordsInAyah ? 0.45 : 1,
                  fontSize: 11.8,
                  fontWeight: 700,
                  cursor:
                    clampedWordIndex >= totalWordsInAyah
                      ? "default"
                      : "pointer",
                }}
              >
                {isAr ? "التالية ←" : "Next ←"}
              </button>
            </div>

            {/* Audio Buttons Row */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={() =>
                  void wordAudioService.playWord(
                    surahId,
                    verseNumber,
                    clampedWordIndex
                  )
                }
                style={{
                  padding: "8px 14px",
                  borderRadius: 999,
                  border: "none",
                  background: colors.accentEmerald,
                  color: "#FFFFFF",
                  fontSize: 12.6,
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <UiIcon name="volume" size={14} />
                <span>
                  {isCurrentWordSpeaking
                    ? isAr
                      ? "جارٍ النطق..."
                      : "Playing..."
                    : isAr
                    ? "نطق الكلمة"
                    : "Hear word"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (audioState.isSequencePlaying) {
                    wordAudioService.stop();
                  } else {
                    void wordAudioService.playAyahSequence(
                      surahId,
                      verseNumber,
                      totalWordsInAyah
                    );
                  }
                }}
                style={{
                  padding: "8px 13px",
                  borderRadius: 999,
                  border: `1px solid ${
                    audioState.isSequencePlaying
                      ? colors.accentGold
                      : colors.pillBorder
                  }`,
                  background: audioState.isSequencePlaying
                    ? `${colors.accentGold}24`
                    : colors.pillBackground,
                  color: audioState.isSequencePlaying
                    ? colors.accentGold
                    : colors.textPrimary,
                  fontSize: 12.2,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <UiIcon name={audioState.isSequencePlaying ? "stop" : "play"} size={13} filled />
                  <span>
                    {audioState.isSequencePlaying
                      ? isAr
                        ? "إيقاف"
                        : "Stop"
                      : isAr
                      ? "الآية كلمة بكلمة"
                      : "Play word by word"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleAutoAudio}
                style={{
                  padding: "6px 11px",
                  borderRadius: 999,
                  border: `1px solid ${
                    autoAudio ? `${colors.accentEmerald}88` : colors.pillBorder
                  }`,
                  background: autoAudio
                    ? `${colors.accentEmerald}16`
                    : "transparent",
                  color: autoAudio ? colors.accentEmerald : colors.textSubtle,
                  fontSize: 11.3,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {autoAudio
                  ? isAr
                    ? "نطق تلقائي عند اللمس"
                    : "Auto-speak on tap"
                  : isAr
                  ? "نطق تلقائي: متوقف"
                  : "Auto-speak: Off"}
              </button>
            </div>

            {audioState.audioError && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 11.5,
                  color: "#EF4444",
                }}
              >
                {audioState.audioError}
              </div>
            )}
          </div>

          {/* 2. Interactive Ayah Word Context Strip */}
          {ayahWordList.length > 0 && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 13,
                background: colors.cardSurface,
                border: `1px solid ${colors.cardBorder}`,
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  fontSize: 11.2,
                  fontWeight: 700,
                  color: colors.textSubtle,
                  marginBottom: 7,
                }}
              >
                {isAr
                  ? "سياق الكلمة في الآية (المس أي كلمة لمعناها ونطقها):"
                  : "Word in Ayah Context (tap any word to inspect & hear):"}
              </div>
              <div
                dir="rtl"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  alignItems: "center",
                }}
              >
                {ayahWordList.map((w) => {
                  const isSelected = w.i === clampedWordIndex;
                  const wAudioKey = formatWordAudioKey(
                    surahId,
                    verseNumber,
                    w.i
                  );
                  const isSpeakingThis =
                    audioState.isPlaying &&
                    audioState.playingWordKey === wAudioKey;
                  return (
                    <button
                      key={w.i}
                      type="button"
                      onClick={() => stepToWord(w.i)}
                      style={{
                        padding: "4px 9px",
                        borderRadius: 10,
                        border: `1.5px solid ${
                          isSpeakingThis
                            ? colors.accentGold
                            : isSelected
                            ? colors.accentEmerald
                            : colors.pillBorder
                        }`,
                        background: isSpeakingThis
                          ? `${colors.accentGold}26`
                          : isSelected
                          ? `${colors.accentEmerald}20`
                          : colors.pillBackground,
                        color: colors.textPrimary,
                        fontFamily:
                          '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
                        fontSize: 20,
                        lineHeight: 1.45,
                        cursor: "pointer",
                      }}
                    >
                      {w.u}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Authentic Bilingual Word Meanings Card */}
          <div
            style={{
              padding: "12px 14px",
              borderRadius: 14,
              background: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              marginBottom: 12,
            }}
          >
            {isLoading ? (
              <div
                style={{
                  fontSize: 13,
                  color: colors.textSubtle,
                  textAlign: "center",
                  padding: "10px 0",
                }}
              >
                {isAr
                  ? "جارٍ تحميل بيان الكلمة والمعجم..."
                  : "Loading authenticated word meanings..."}
              </div>
            ) : (
              <>
                {/* Arabic Meaning */}
                {wordEntry?.ar && (
                  <div
                    dir="rtl"
                    style={{
                      marginBottom: (!isAr || showEnglishInAr) && wordEntry?.en ? 11 : 0,
                      paddingBottom: (!isAr || showEnglishInAr) && wordEntry?.en ? 10 : 0,
                      borderBottom:
                        (!isAr || showEnglishInAr) && wordEntry?.en
                          ? `1px dashed ${colors.cardBorder}`
                          : "none",
                      textAlign: "right",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11.2,
                        fontWeight: 700,
                        color: colors.accentEmerald,
                        marginBottom: 4,
                      }}
                    >
                      بيان الكلمة (السراج ومفردات الراغب)
                    </div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        lineHeight: 1.75,
                        color: colors.textPrimary,
                      }}
                    >
                      {wordEntry.ar}
                    </div>
                    {verseWbw?.sirajAr &&
                      verseWbw.sirajAr !== wordEntry.ar && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: "6px 9px",
                            borderRadius: 8,
                            background: colors.isDark
                              ? "rgba(255, 255, 255, 0.03)"
                              : "rgba(0, 0, 0, 0.02)",
                            fontSize: 12.6,
                            lineHeight: 1.7,
                            color: colors.textSubtle,
                          }}
                        >
                          <strong style={{ color: colors.textPrimary }}>
                            غريب الآية (السراج):{" "}
                          </strong>
                          {verseWbw.sirajAr}
                        </div>
                      )}
                  </div>
                )}

                {isAr && wordEntry?.en && (
                  <div style={{ marginTop: 8, textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() => setShowEnglishInAr((prev) => !prev)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        border: `1px solid ${colors.pillBorder}`,
                        background: colors.pillBackground,
                        color: colors.textSubtle,
                        fontSize: 11.2,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <UiIcon name="globe" size={13} />
                        <span>
                          {showEnglishInAr
                            ? "إخفاء المعنى الإنجليزي"
                            : "عرض المعنى بالإنجليزية"}
                        </span>
                        <UiIcon name={showEnglishInAr ? "chevron-up" : "chevron-down"} size={13} />
                      </span>
                    </button>
                  </div>
                )}

                {/* English Meaning */}
                {(!isAr || showEnglishInAr) && wordEntry?.en && (
                  <div
                    dir="ltr"
                    style={{
                      textAlign: "left",
                      marginTop: isAr ? 8 : 0,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11.2,
                        fontWeight: 700,
                        color: colors.accentGold,
                        marginBottom: 3,
                      }}
                    >
                      Word-by-word meaning
                    </div>
                    <div
                      style={{
                        fontSize: 15.5,
                        fontWeight: 800,
                        color: colors.textPrimary,
                        marginBottom: 4,
                      }}
                    >
                      {wordEntry.en}
                    </div>
                    {verseWbw?.translit && (
                      <div
                        style={{
                          fontSize: 12,
                          fontFamily: FONT_FAMILIES.mono,
                          color: colors.textSubtle,
                          lineHeight: 1.55,
                        }}
                      >
                        {verseWbw.translit}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 4. Trilateral Root, Mufradat al-Raghib, Furuq & Root Concordance */}
          {(rootKey || rootEntry || wordEntry?.fq) && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 14,
                background: colors.cardSurface,
                border: `1px solid ${colors.cardBorder}`,
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  flexWrap: "wrap",
                  marginBottom: 8,
                }}
              >
                {rootKey && (
                  <span
                    dir="rtl"
                    style={{
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: `${colors.accentGold}20`,
                      border: `1px solid ${colors.accentGold}77`,
                      color: colors.accentGold,
                      fontSize: 12.6,
                      fontWeight: 800,
                    }}
                  >
                    الجذر: {spacedRoot}
                  </span>
                )}

                {rootEntry && (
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
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        fontSize: 11.2,
                        color: colors.textPrimary,
                        fontWeight: 600,
                      }}
                    >
                      {isAr ? rootEntry.famAr : rootEntry.famEn}
                    </span>
                    <span
                      style={{
                        fontSize: 11.2,
                        color: colors.textSubtle,
                        fontWeight: 600,
                      }}
                    >
                      {isAr
                        ? `ورود الجذر: ${strings.formatNumber(rootEntry.freq)} مرة`
                        : `${rootEntry.freq} Qur'anic occurrences`}
                    </span>
                  </div>
                )}
              </div>

              {rootEntry?.mAr && (
                <div
                  dir="rtl"
                  style={{
                    fontSize: 13.2,
                    lineHeight: 1.72,
                    color: colors.textPrimary,
                    marginBottom: rootEntry.mEn ? 7 : 0,
                    textAlign: "right",
                  }}
                >
                  <strong style={{ color: colors.accentEmerald }}>
                    أصل الجذر (مفردات الراغب الأصفهاني):{" "}
                  </strong>
                  {rootEntry.mAr}
                </div>
              )}

              {(!isAr || showEnglishInAr) && rootEntry?.mEn && (
                <div
                  dir="ltr"
                  style={{
                    fontSize: 12.6,
                    lineHeight: 1.6,
                    color: colors.textSubtle,
                    textAlign: "left",
                    marginBottom: wordEntry?.fq ? 8 : 0,
                  }}
                >
                  <strong style={{ color: colors.textPrimary }}>
                    Root Core Meaning:{" "}
                  </strong>
                  {rootEntry.mEn}
                </div>
              )}

              {wordEntry?.fq && (
                <div
                  style={{
                    marginTop: 8,
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: colors.isDark
                      ? "rgba(16, 185, 129, 0.08)"
                      : "rgba(16, 185, 129, 0.05)",
                    border: `1px solid ${colors.accentEmerald}44`,
                    fontSize: 12.3,
                    lineHeight: 1.65,
                    color: colors.textPrimary,
                  }}
                >
                  <strong>
                    {isAr
                      ? "الفروق اللغوية (أبو هلال العسكري): "
                      : "Synonym distinction (Al-Askari): "}
                  </strong>
                  {wordEntry.fq}
                </div>
              )}

              {rootEntry && rootEntry.verses.length > 1 && (
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    onClick={() => setShowRootVerses((prev) => !prev)}
                    style={{
                      width: "100%",
                      padding: "7px 11px",
                      borderRadius: 10,
                      border: `1px solid ${colors.pillBorder}`,
                      background: colors.pillBackground,
                      color: colors.textPrimary,
                      fontSize: 12.2,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>
                      {isAr
                        ? `آيات أخرى من جذر (${spacedRoot})`
                        : `Other verses sharing root (${spacedRoot})`}
                    </span>
                    <UiIcon name={showRootVerses ? "chevron-up" : "chevron-down"} size={14} />
                  </button>

                  {showRootVerses && rootConcordancePreviews.length > 0 && (
                    <div
                      style={{
                        marginTop: 8,
                        display: "flex",
                        flexDirection: "column",
                        gap: 7,
                      }}
                    >
                      {rootConcordancePreviews.map((item) => (
                        <div
                          key={item.verseKey}
                          style={{
                            padding: "8px 10px",
                            borderRadius: 10,
                            border: `1px solid ${colors.cardBorder}`,
                            background: colors.isDark
                              ? "rgba(255, 255, 255, 0.025)"
                              : "rgba(0, 0, 0, 0.015)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              marginBottom: 4,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11.5,
                                fontWeight: 700,
                                color: colors.accentEmerald,
                              }}
                            >
                              {item.surahTitle} ({item.verseKey})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                wordAudioService.stop();
                                onJumpToVerse(item.surahId, item.ayah);
                                onClose();
                              }}
                              style={{
                                padding: "3px 9px",
                                borderRadius: 999,
                                border: `1px solid ${colors.accentEmerald}`,
                                background: `${colors.accentEmerald}18`,
                                color: colors.accentEmerald,
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {isAr ? "انتقال للآية" : "Open verse"}
                            </button>
                          </div>
                          <div
                            dir="rtl"
                            style={{
                              fontFamily:
                                '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
                              fontSize: 17.5,
                              lineHeight: 1.65,
                              color: colors.textPrimary,
                              textAlign: "right",
                            }}
                          >
                            {item.uthmaniSnippet}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. Footer Actions: Full Ayah Study & Offline Page Word-Audio Cache */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {onOpenAyahStudy && (
              <button
                type="button"
                onClick={() => {
                  wordAudioService.stop();
                  onOpenAyahStudy(surahId, verseNumber);
                  onClose();
                }}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: `1px solid ${colors.accentEmerald}`,
                  background: `${colors.accentEmerald}18`,
                  color: colors.accentEmerald,
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <UiIcon name="book-marked" size={15} />
                  <span>
                    {isAr ? "فتح تفسير الآية وتدبرها" : "Open full verse Tafsir & reflection"}
                  </span>
                </span>
              </button>
            )}

            {pagesToCache.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (audioState.isPrecaching) {
                    wordAudioService.cancelPrecache();
                  } else {
                    void wordAudioService.precachePagesWordAudio(pagesToCache);
                  }
                }}
                style={{
                  width: "100%",
                  padding: "9px 14px",
                  borderRadius: 12,
                  border: `1px solid ${colors.pillBorder}`,
                  background: colors.pillBackground,
                  color: colors.textPrimary,
                  fontSize: 12.2,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <UiIcon name="download" size={14} />
                  <span>
                    {audioState.isPrecaching
                      ? isAr
                        ? `جارٍ الحفظ دون اتصال (${strings.formatNumber(audioState.precachedCount)}/${strings.formatNumber(audioState.precacheTotal)}) — إيقاف`
                        : `Saving offline (${audioState.precachedCount}/${audioState.precacheTotal}) — Cancel`
                      : isAr
                      ? `حفظ نطق كلمات ${
                          pagesToCache.length > 1 ? "صفحات الورد" : "هذه الصفحة"
                        } دون اتصال`
                      : `Save word audio offline (${
                          pagesToCache.length > 1
                            ? `${pagesToCache.length} Wird pages`
                            : `Page ${pagesToCache[0]}`
                        })`}
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
  );

  if (docked) {
    return sheetBody;
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="qt-bottom-sheet-backdrop"
      onClick={() => {
        wordAudioService.stop();
        onClose();
      }}
      style={{ zIndex: 72 }}
    >
      {sheetBody}
    </div>
  );
};
