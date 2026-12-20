import React, { useEffect, useMemo, useRef, useState } from "react";
import { useViewportTier } from "../lib/useViewportTier";
import { quranRepo } from "../data/quranRepository";
import type { SurahInfo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";

interface QuickJumpModalProps {
  currentSurah: SurahInfo;
  strings: AppStrings;
  colors: ThemeColors;
  onDismiss: () => void;
  onSelectSurahAndVerse: (surahId: number, verseNumber: number) => void;
}

type JumpTabId = "surah" | "juz" | "page";

export const QuickJumpModal: React.FC<QuickJumpModalProps> = ({
  currentSurah,
  strings,
  colors,
  onDismiss,
  onSelectSurahAndVerse,
}) => {
  const isAr = strings.isArabic;
  const { isDesktop } = useViewportTier();
  const filterInputRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<JumpTabId>("surah");

  useEffect(() => {
    if (isDesktop && tab === "surah") {
      window.setTimeout(() => filterInputRef.current?.focus(), 30);
    }
  }, [isDesktop, tab]);
  const [selectedSurahId, setSelectedSurahId] = useState(currentSurah.id);
  const [filter, setFilter] = useState("");
  const [pageJump, setPageJump] = useState(String(currentSurah.startPage));

  const selectedSurah = useMemo(
    () => quranRepo.getSurah(selectedSurahId),
    [selectedSurahId]
  );
  const filteredSurahs = useMemo(
    () => quranRepo.searchSurahs(filter),
    [filter]
  );
  const verseNumbers = useMemo(
    () => Array.from({ length: selectedSurah.versesCount }, (_, i) => i + 1),
    [selectedSurah.versesCount]
  );

  const juzStartPages = useMemo(() => {
    const map = new Map<number, number>();
    for (const v of quranRepo.allVerses) {
      if (!map.has(v.juz) || v.page < (map.get(v.juz) ?? 999)) {
        map.set(v.juz, v.page);
      }
    }
    return Array.from({ length: 30 }, (_, idx) => {
      const juz = idx + 1;
      const startPage = map.get(juz) ?? (idx === 0 ? 1 : idx * 20 + 2);
      const firstVerse = quranRepo.getFirstVerseForPage(startPage);
      const surah = quranRepo.getSurah(firstVerse.surahId);
      return { juz, startPage, surah };
    });
  }, [quranRepo.allVerses.length]);

  const jumpToPageNumber = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(604, Math.round(pageNum)));
    const pos = quranRepo.getFirstVerseForPage(clamped);
    onSelectSurahAndVerse(pos.surahId, pos.verseNumber);
  };

  return (
    <div className="qt-bottom-sheet-backdrop" onClick={onDismiss}>
      <div
        dir={isAr ? "rtl" : "ltr"}
        className="qt-sheet-enter qt-responsive-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: isDesktop ? 760 : 560,
          maxHeight:
            "calc(88dvh - env(safe-area-inset-top, 0px))",
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          backgroundColor: colors.cardSurface,
          borderTop: `1.5px solid ${colors.accentGold}66`,
          borderLeft: `1px solid ${colors.cardBorder}`,
          borderRight: `1px solid ${colors.cardBorder}`,
          padding:
            "10px 16px calc(16px + env(safe-area-inset-bottom, 0px)) 16px",
          display: "flex",
          flexDirection: "column",
          gap: 11,
          overflow: "hidden",
          boxShadow: "0 -18px 50px rgba(0, 0, 0, 0.55)",
        }}
      >
        {/* Bottom Sheet Grabber Handle */}
        <div
          aria-hidden="true"
          className="qt-sheet-grabber"
          style={{
            width: 40,
            height: 4,
            borderRadius: 99,
            backgroundColor: colors.pillBorder,
            margin: "0 auto 2px",
          }}
        />

        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span
            style={{
              color: colors.textPrimary,
              fontSize: 16.5,
              fontWeight: 850,
            }}
          >
            {strings.quickJumpTitle}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="qt-tap-btn"
            aria-label={isAr ? "إغلاق" : "Close"}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              fontSize: 13.5,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ✕
          </button>
        </div>

        {/* 3-Mode Segmented Switcher: Surah & Ayah | 30 Juz' | 604 Pages */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 6,
            padding: 4,
            borderRadius: 14,
            backgroundColor: colors.pillBackground,
            border: `1px solid ${colors.pillBorder}`,
          }}
        >
          {(
            [
              {
                id: "surah",
                label: isAr ? "📖 السورة والآية" : "📖 Surah & Ayah",
              },
              {
                id: "juz",
                label: isAr ? "۞ الأجزاء (30)" : "۞ Juz' (30)",
              },
              {
                id: "page",
                label: isAr ? "📄 الصفحات (604)" : "📄 Page (604)",
              },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="qt-tap-btn"
                style={{
                  minHeight: 36,
                  borderRadius: 10,
                  backgroundColor: active ? colors.cardSurface : "transparent",
                  border: `1px solid ${
                    active ? colors.accentEmerald : "transparent"
                  }`,
                  color: active ? colors.accentEmerald : colors.textSubtle,
                  fontSize: 11.8,
                  fontWeight: active ? 850 : 700,
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* MODE 1: SURAH + COMPACT AYAH KEYPAD GRID */}
        {tab === "surah" && (
          <>
            <input
              ref={filterInputRef}
              type="text"
              value={filter}
              onChange={(e) => {
                const val = e.target.value;
                setFilter(val);
                const matches = quranRepo.searchSurahs(val);
                if (matches.length > 0 && !matches.some((m) => m.id === selectedSurahId)) {
                  setSelectedSurahId(matches[0]!.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filteredSurahs.length > 0) {
                  e.preventDefault();
                  const target = filteredSurahs.some((s) => s.id === selectedSurahId)
                    ? selectedSurahId
                    : filteredSurahs[0]!.id;
                  onSelectSurahAndVerse(target, 1);
                }
              }}
              placeholder={strings.quickJumpFilterPlaceholder}
              style={{
                width: "100%",
                borderRadius: 13,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                padding: "9px 13px",
                color: colors.textPrimary,
                fontSize: 13.4,
                outline: "none",
              }}
            />

            <div
              style={{
                display: "flex",
                gap: 9,
                flex: 1,
                minHeight: 210,
                maxHeight: 340,
                overflow: "hidden",
              }}
            >
              {/* Surahs List Column */}
              <div
                style={{
                  flex: 1.25,
                  minWidth: 0,
                  borderRadius: 14,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  padding: 5,
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                }}
              >
                {filteredSurahs.map((s) => {
                  const isSel = s.id === selectedSurahId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSurahId(s.id)}
                      style={{
                        width: "100%",
                        borderRadius: 10,
                        backgroundColor: isSel
                          ? `${colors.accentEmerald}26`
                          : "transparent",
                        border: `1px solid ${
                          isSel ? `${colors.accentEmerald}77` : "transparent"
                        }`,
                        padding: "7px 9px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 6,
                        textAlign: "start",
                      }}
                    >
                      <span
                        className="tnum"
                        style={{
                          color: isSel
                            ? colors.accentEmerald
                            : colors.textPrimary,
                          fontSize: 13.4,
                          fontWeight: isSel ? 850 : 650,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {strings.formatNumber(s.id)}. {strings.surahName(s)}
                      </span>
                      <span
                        className="tnum"
                        style={{
                          color: colors.textSubtle,
                          fontSize: 10.8,
                          flexShrink: 0,
                        }}
                      >
                        {strings.pageShort(s.startPage)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Compact 3-Column Ayah Number Grid */}
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  borderRadius: 14,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  padding: 6,
                  overflowY: "auto",
                }}
              >
                <div
                  style={{
                    fontSize: 10.8,
                    fontWeight: 800,
                    color: colors.accentGold,
                    textAlign: "center",
                    marginBottom: 6,
                  }}
                >
                  {isAr
                    ? `آيات ${strings.surahName(selectedSurah)} (${selectedSurah.versesCount})`
                    : `${strings.surahName(selectedSurah)} (${selectedSurah.versesCount} Ayahs)`}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isDesktop
                      ? "repeat(5, minmax(0, 1fr))"
                      : "repeat(3, minmax(0, 1fr))",
                    gap: 5,
                  }}
                >
                  {verseNumbers.map((vNum) => (
                    <button
                      key={vNum}
                      type="button"
                      onClick={() =>
                        onSelectSurahAndVerse(selectedSurahId, vNum)
                      }
                      className="qt-tap-btn tnum"
                      style={{
                        height: 34,
                        borderRadius: 9,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.textPrimary,
                        fontSize: 12.5,
                        fontWeight: 750,
                      }}
                    >
                      {String(vNum)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectSurahAndVerse(selectedSurahId, 1)}
              className="qt-tap-btn"
              style={{
                width: "100%",
                minHeight: 44,
                borderRadius: 14,
                backgroundColor: colors.accentEmerald,
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 850,
                padding: "10px 16px",
                textAlign: "center",
              }}
            >
              {strings.openSurahStart(strings.surahName(selectedSurah))}
            </button>
          </>
        )}

        {/* MODE 2: 30-JUZ MOSAIC GRID */}
        {tab === "juz" && (
          <div
            style={{
              overflowY: "auto",
              maxHeight: 380,
              padding: "2px 0",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isDesktop
                  ? "repeat(5, minmax(0, 1fr))"
                  : "repeat(3, minmax(0, 1fr))",
                gap: 7,
              }}
            >
              {juzStartPages.map((item) => (
                <button
                  key={item.juz}
                  type="button"
                  onClick={() => jumpToPageNumber(item.startPage)}
                  className="qt-card-hover tnum"
                  style={{
                    borderRadius: 13,
                    padding: "9px 10px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 2,
                    textAlign: "start",
                  }}
                >
                  <div
                    style={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12.6,
                        fontWeight: 850,
                        color: colors.accentGold,
                      }}
                    >
                      {isAr ? `الجزء ${item.juz}` : `Juz ${item.juz}`}
                    </span>
                    <span
                      style={{
                        fontSize: 10.6,
                        fontWeight: 750,
                        color: colors.accentEmerald,
                      }}
                    >
                      {isAr ? `ص ${item.startPage}` : `p. ${item.startPage}`}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      color: colors.textSubtle,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      maxWidth: "100%",
                    }}
                  >
                    {strings.surahName(item.surah)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* MODE 3: DIRECT MUSHAF PAGE JUMP (1..604) */}
        {tab === "page" && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
              padding: "4px 0",
            }}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = parseInt(pageJump, 10);
                if (Number.isFinite(n) && n >= 1 && n <= 604) {
                  jumpToPageNumber(n);
                }
              }}
              style={{ display: "flex", gap: 8 }}
            >
              <input
                type="number"
                min={1}
                max={604}
                value={pageJump}
                onChange={(e) => setPageJump(e.target.value)}
                placeholder={
                  isAr ? "أدخل رقم الصفحة (1 - 604)" : "Enter page (1–604)"
                }
                className="tnum"
                style={{
                  flex: 1,
                  minHeight: 46,
                  borderRadius: 14,
                  backgroundColor: colors.pillBackground,
                  border: `1.2px solid ${colors.accentGold}66`,
                  padding: "0 14px",
                  color: colors.textPrimary,
                  fontSize: 15,
                  fontWeight: 800,
                  outline: "none",
                }}
              />
              <button
                type="submit"
                className="qt-tap-btn"
                style={{
                  minHeight: 46,
                  padding: "0 20px",
                  borderRadius: 14,
                  backgroundColor: colors.accentEmerald,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 850,
                }}
              >
                {isAr ? "افتح الصفحة" : "Open Page"}
              </button>
            </form>

            {/* Quick Milestone Page Chips */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                gap: 7,
              }}
            >
              {[1, 50, 100, 200, 300, 400, 500, 604].map((pg) => {
                const pos = quranRepo.getFirstVerseForPage(pg);
                const s = quranRepo.getSurah(pos.surahId);
                return (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => jumpToPageNumber(pg)}
                    className="qt-card-hover tnum"
                    style={{
                      borderRadius: 12,
                      padding: "8px 6px",
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 2,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr ? `ص ${pg}` : `p. ${pg}`}
                    </span>
                    <span
                      style={{
                        fontSize: 10.2,
                        color: colors.textSubtle,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: "100%",
                      }}
                    >
                      {strings.surahName(s)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
