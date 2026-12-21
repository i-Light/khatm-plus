import React, { useEffect, useMemo, useRef, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import { RubElHizbIcon } from "./AppIcons";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { UiIcon } from "./UiIcons";

export interface DesktopReaderNavSidebarProps {
  isOpen: boolean;
  widthPx?: number;
  currentSurahId: number;
  currentVerseNumber: number;
  currentPage: number;
  currentJuz: number;
  activeWirdPages?: number[];
  activeWirdLabel?: string;
  focusSearchNonce?: number;
  strings: AppStrings;
  colors: ThemeColors;
  onSelectSurahAndVerse: (surahId: number, verseNumber: number) => void;
  onSelectPage: (page: number) => void;
  onClose: () => void;
}

type NavTabId = "surah" | "juz" | "page";

export const DesktopReaderNavSidebar: React.FC<DesktopReaderNavSidebarProps> =
  React.memo(
    ({
      isOpen,
      widthPx = 300,
      currentSurahId,
      currentVerseNumber,
      currentPage,
      currentJuz,
      activeWirdPages,
      activeWirdLabel,
      focusSearchNonce = 0,
      strings,
      colors,
      onSelectSurahAndVerse,
      onSelectPage,
      onClose,
    }) => {
      const isAr = strings.isArabic;
      const [tab, setTab] = useState<NavTabId>("surah");
      const [query, setQuery] = useState("");
      const [selectedSurahId, setSelectedSurahId] =
        useState<number>(currentSurahId);
      const [pageInput, setPageInput] = useState<string>(String(currentPage));

      const searchInputRef = useRef<HTMLInputElement | null>(null);
      const surahListRef = useRef<HTMLDivElement | null>(null);
      const verseListRef = useRef<HTMLDivElement | null>(null);
      const pageListRef = useRef<HTMLDivElement | null>(null);

      useEffect(() => {
        setSelectedSurahId(currentSurahId);
      }, [currentSurahId]);

      useEffect(() => {
        setPageInput(String(currentPage));
      }, [currentPage]);

      useEffect(() => {
        if (!isOpen || focusSearchNonce <= 0) return;
        setTab("surah");
        const t = window.setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 30);
        return () => window.clearTimeout(t);
      }, [isOpen, focusSearchNonce]);

      const selectedSurah = useMemo(
        () => quranRepo.getSurah(selectedSurahId),
        [selectedSurahId]
      );

      const filteredSurahs = useMemo(() => {
        const trimmed = query.trim();
        if (!trimmed) return quranRepo.surahs;
        const colonMatch = /^(\d{1,3})\s*[:：/]\s*(\d{1,3})$/.exec(trimmed);
        if (colonMatch) {
          const sid = Math.max(1, Math.min(114, Number(colonMatch[1])));
          return [quranRepo.getSurah(sid)];
        }
        return quranRepo.searchSurahs(trimmed);
      }, [query]);

      const verseNumbers = useMemo(
        () =>
          Array.from({ length: selectedSurah.versesCount }, (_, i) => i + 1),
        [selectedSurah.versesCount]
      );

      const juzItems = useMemo(() => {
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
          return { juz, startPage, surah, firstVerse };
        });
      }, []);

      const allPages = useMemo(
        () => Array.from({ length: 604 }, (_, idx) => idx + 1),
        []
      );

      // Keep active Surah scrolled into view inside the Surah column
      useEffect(() => {
        if (!isOpen || tab !== "surah") return;
        const list = surahListRef.current;
        if (!list) return;
        const btn = list.querySelector<HTMLElement>(
          `[data-nav-surah="${selectedSurahId}"]`
        );
        if (!btn) return;
        const lRect = list.getBoundingClientRect();
        const bRect = btn.getBoundingClientRect();
        if (bRect.top < lRect.top + 24 || bRect.bottom > lRect.bottom - 24) {
          btn.scrollIntoView({ block: "center", behavior: "auto" });
        }
      }, [isOpen, tab, selectedSurahId]);

      // Keep live-read Ayah gently visible inside the Verse column
      useEffect(() => {
        if (
          !isOpen ||
          tab !== "surah" ||
          selectedSurahId !== currentSurahId
        ) {
          return;
        }
        const list = verseListRef.current;
        if (!list) return;
        const btn = list.querySelector<HTMLElement>(
          `[data-nav-ayah="${currentVerseNumber}"]`
        );
        if (!btn) return;
        const lRect = list.getBoundingClientRect();
        const bRect = btn.getBoundingClientRect();
        if (bRect.top < lRect.top + 20 || bRect.bottom > lRect.bottom - 20) {
          btn.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }, [isOpen, tab, selectedSurahId, currentSurahId, currentVerseNumber]);

      // Keep current page visible when opening Page tab
      useEffect(() => {
        if (!isOpen || tab !== "page") return;
        const list = pageListRef.current;
        if (!list) return;
        const btn = list.querySelector<HTMLElement>(
          `[data-nav-page="${currentPage}"]`
        );
        btn?.scrollIntoView({ block: "center", behavior: "auto" });
      }, [isOpen, tab, currentPage]);

      if (!isOpen) return null;

      const handleSearchEnter = () => {
        const trimmed = query.trim();
        const colonMatch = /^(\d{1,3})\s*[:：/]\s*(\d{1,3})$/.exec(trimmed);
        if (colonMatch) {
          const sid = Math.max(1, Math.min(114, Number(colonMatch[1])));
          const sInfo = quranRepo.getSurah(sid);
          const ay = Math.max(
            1,
            Math.min(sInfo.versesCount, Number(colonMatch[2]))
          );
          setSelectedSurahId(sid);
          onSelectSurahAndVerse(sid, ay);
          return;
        }
        if (filteredSurahs.length > 0) {
          const target = filteredSurahs.some((s) => s.id === selectedSurahId)
            ? selectedSurahId
            : filteredSurahs[0]!.id;
          setSelectedSurahId(target);
          onSelectSurahAndVerse(target, 1);
        }
      };

      return (
        <aside
          data-testid="desktop-reader-nav-sidebar"
          aria-label={isAr ? "فهرس المصحف الجانبي" : "Quran Navigation Sidebar"}
          dir={isAr ? "rtl" : "ltr"}
          style={{
            width: widthPx,
            flexShrink: 0,
            height: "100%",
            backgroundColor: colors.cardSurface,
            borderInlineEnd: `1px solid ${colors.cardBorder}`,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            zIndex: 25,
          }}
        >
          {/* Top Sidebar Header + Collapse Button */}
          <div
            style={{
              padding: "10px 12px 9px",
              borderBottom: `1px solid ${colors.cardBorder}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  color: colors.accentGold,
                  display: "inline-flex",
                  flexShrink: 0,
                }}
              >
                <RubElHizbIcon size={15} />
              </span>
              <span
                style={{
                  fontSize: 13.4,
                  fontWeight: 850,
                  color: colors.textPrimary,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {isAr ? "فهرس المصحف" : "Navigate Quran"}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="qt-tap-btn"
              aria-label={
                isAr ? "إغلاق الشريط الجانبي" : "Collapse navigation sidebar"
              }
              title={
                isAr ? "طي الفهرس الجانبي" : "Collapse navigation sidebar"
              }
              style={{
                width: 28,
                height: 28,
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

          {/* Active Wird Quick-Pages Strip (when reading a scheduled Prayer Wird) */}
          {activeWirdPages && activeWirdPages.length > 0 && (
            <div
              style={{
                padding: "8px 12px",
                borderBottom: `1px solid ${colors.cardBorder}`,
                backgroundColor: `${colors.accentEmerald}10`,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  color: colors.accentEmerald,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span>{activeWirdLabel || (isAr ? "صفحات الورد" : "Wird Pages")}</span>
                <span className="tnum">
                  {activeWirdPages.length} {isAr ? "ص" : "p"}
                </span>
              </div>
              <div
                className="qt-no-scrollbar"
                style={{
                  display: "flex",
                  gap: 5,
                  flexWrap: "wrap",
                }}
              >
                {activeWirdPages.map((pg) => {
                  const active = pg === currentPage;
                  return (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => onSelectPage(pg)}
                      className="qt-tap-btn tnum"
                      style={{
                        height: 26,
                        padding: "0 9px",
                        borderRadius: 8,
                        backgroundColor: active
                          ? colors.accentEmerald
                          : colors.cardSurface,
                        border: `1px solid ${
                          active ? colors.accentEmerald : colors.cardBorder
                        }`,
                        color: active ? "#FFFFFF" : colors.textPrimary,
                        fontSize: 11.2,
                        fontWeight: active ? 850 : 750,
                      }}
                    >
                      {isAr ? `ص ${pg}` : `p.${pg}`}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3-Tab Switcher: Surahs | Juz | Pages (Quran.com style) */}
          <div
            style={{
              padding: "8px 10px 6px",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 4,
                padding: 3,
                borderRadius: 11,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
              }}
            >
              {(
                [
                  { id: "surah", ar: "السور", en: "Surah" },
                  { id: "juz", ar: "الأجزاء", en: "Juz" },
                  { id: "page", ar: "الصفحات", en: "Page" },
                ] as const
              ).map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className="qt-tap-btn"
                    style={{
                      height: 30,
                      borderRadius: 8,
                      backgroundColor: active
                        ? colors.cardSurface
                        : "transparent",
                      border: `1px solid ${
                        active ? colors.accentEmerald : "transparent"
                      }`,
                      color: active ? colors.accentEmerald : colors.textSubtle,
                      fontSize: 11.8,
                      fontWeight: active ? 850 : 700,
                    }}
                  >
                    {isAr ? t.ar : t.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: QURAN.COM DUAL-COLUMN SURAH + VERSE NAVIGATOR */}
          {tab === "surah" && (
            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                padding: "0 10px 10px",
                gap: 8,
              }}
            >
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  const trimmed = val.trim();
                  const colonMatch = /^(\d{1,3})\s*[:：/]\s*(\d{1,3})$/.exec(
                    trimmed
                  );
                  if (colonMatch) {
                    const sid = Math.max(
                      1,
                      Math.min(114, Number(colonMatch[1]))
                    );
                    setSelectedSurahId(sid);
                    return;
                  }
                  const matches = quranRepo.searchSurahs(val);
                  if (
                    matches.length > 0 &&
                    !matches.some((m) => m.id === selectedSurahId)
                  ) {
                    setSelectedSurahId(matches[0]!.id);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSearchEnter();
                  }
                }}
                placeholder={
                  isAr
                    ? "ابحث بالسورة أو 2:255..."
                    : "Search Surah or 2:255..."
                }
                style={{
                  width: "100%",
                  height: 35,
                  borderRadius: 10,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  padding: "0 11px",
                  color: colors.textPrimary,
                  fontSize: 12.4,
                  outline: "none",
                  flexShrink: 0,
                }}
              />

              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  display: "flex",
                  gap: 6,
                  overflow: "hidden",
                }}
              >
                {/* Column 1: 114 Surahs */}
                <div
                  ref={surahListRef}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    borderRadius: 12,
                    backgroundColor: colors.background,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: 4,
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  {filteredSurahs.map((s) => {
                    const isSel = s.id === selectedSurahId;
                    const isReading = s.id === currentSurahId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        data-nav-surah={s.id}
                        onClick={() => {
                          setSelectedSurahId(s.id);
                          onSelectSurahAndVerse(s.id, 1);
                        }}
                        style={{
                          width: "100%",
                          padding: "7px 8px",
                          borderRadius: 9,
                          backgroundColor: isSel
                            ? `${colors.accentEmerald}20`
                            : "transparent",
                          border: `1px solid ${
                            isSel
                              ? `${colors.accentEmerald}77`
                              : isReading
                                ? `${colors.accentGold}55`
                                : "transparent"
                          }`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          textAlign: "start",
                          cursor: "pointer",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                            minWidth: 0,
                          }}
                        >
                          <span
                            className="tnum"
                            style={{
                              minWidth: 22,
                              height: 22,
                              borderRadius: 6,
                              backgroundColor: isSel
                                ? colors.accentEmerald
                                : colors.pillBackground,
                              color: isSel ? "#FFFFFF" : colors.textSubtle,
                              fontSize: 10.6,
                              fontWeight: 800,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                            }}
                          >
                            {s.id}
                          </span>
                          <span
                            style={{
                              fontSize: 12.8,
                              fontWeight: isSel ? 850 : 650,
                              color: isSel
                                ? colors.accentEmerald
                                : colors.textPrimary,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {strings.surahName(s)}
                          </span>
                        </div>
                        <span
                          className="tnum"
                          style={{
                            fontSize: 10.4,
                            color: colors.textSubtle,
                            flexShrink: 0,
                          }}
                        >
                          {s.startPage}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Column 2: Verses of Selected Surah (Quran.com Split Rail) */}
                <div
                  ref={verseListRef}
                  style={{
                    width: 66,
                    flexShrink: 0,
                    borderRadius: 12,
                    backgroundColor: colors.background,
                    border: `1px solid ${colors.cardBorder}`,
                    padding: 4,
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10.2,
                      fontWeight: 800,
                      color: colors.textSubtle,
                      textAlign: "center",
                      padding: "3px 0 4px",
                      borderBottom: `1px solid ${colors.cardBorder}`,
                      marginBottom: 2,
                    }}
                  >
                    {isAr ? "الآية" : "Verse"}
                  </div>
                  {verseNumbers.map((vNum) => {
                    const isCurrentVerse =
                      selectedSurahId === currentSurahId &&
                      vNum === currentVerseNumber;
                    return (
                      <button
                        key={vNum}
                        type="button"
                        data-nav-ayah={vNum}
                        onClick={() =>
                          onSelectSurahAndVerse(selectedSurahId, vNum)
                        }
                        className="tnum"
                        style={{
                          width: "100%",
                          minHeight: 28,
                          borderRadius: 7,
                          backgroundColor: isCurrentVerse
                            ? `${colors.accentEmerald}26`
                            : "transparent",
                          border: `1px solid ${
                            isCurrentVerse
                              ? colors.accentEmerald
                              : "transparent"
                          }`,
                          color: isCurrentVerse
                            ? colors.accentEmerald
                            : colors.textPrimary,
                          fontSize: 12,
                          fontWeight: isCurrentVerse ? 850 : 650,
                          cursor: "pointer",
                        }}
                      >
                        {vNum}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 30 JUZ NAVIGATOR */}
          {tab === "juz" && (
            <div
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                padding: "2px 10px 12px",
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {juzItems.map((item) => {
                const active = item.juz === currentJuz;
                return (
                  <button
                    key={item.juz}
                    type="button"
                    onClick={() =>
                      onSelectSurahAndVerse(
                        item.firstVerse.surahId,
                        item.firstVerse.verseNumber
                      )
                    }
                    className="tnum"
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 10,
                      backgroundColor: active
                        ? `${colors.accentEmerald}20`
                        : colors.background,
                      border: `1px solid ${
                        active ? colors.accentEmerald : colors.cardBorder
                      }`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12.6,
                          fontWeight: 850,
                          color: active
                            ? colors.accentEmerald
                            : colors.textPrimary,
                        }}
                      >
                        {isAr ? `الجزء ${item.juz}` : `Juz ${item.juz}`}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          color: colors.textSubtle,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {strings.surahName(item.surah)}
                      </span>
                    </div>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 999,
                        backgroundColor: colors.pillBackground,
                        color: colors.accentGold,
                        fontSize: 11,
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {isAr ? `ص ${item.startPage}` : `p. ${item.startPage}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* TAB 3: 604 PAGES NAVIGATOR */}
          {tab === "page" && (
            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                padding: "2px 10px 12px",
                gap: 8,
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Math.max(
                    1,
                    Math.min(604, Math.round(Number(pageInput) || 1))
                  );
                  onSelectPage(num);
                }}
                style={{
                  display: "flex",
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  placeholder="1 - 604"
                  className="tnum"
                  style={{
                    flex: 1,
                    height: 34,
                    borderRadius: 9,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    padding: "0 10px",
                    color: colors.textPrimary,
                    fontSize: 12.6,
                    fontWeight: 750,
                    outline: "none",
                  }}
                />
                <button
                  type="submit"
                  className="qt-tap-btn"
                  style={{
                    height: 34,
                    padding: "0 12px",
                    borderRadius: 9,
                    backgroundColor: colors.accentEmerald,
                    color: "#FFFFFF",
                    fontSize: 12,
                    fontWeight: 850,
                  }}
                >
                  {isAr ? "انتقال" : "Go"}
                </button>
              </form>

              <div
                ref={pageListRef}
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  borderRadius: 12,
                  backgroundColor: colors.background,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: 6,
                  display: "grid",
                  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                  gap: 4,
                  alignContent: "start",
                }}
              >
                {allPages.map((pg) => {
                  const active = pg === currentPage;
                  return (
                    <button
                      key={pg}
                      type="button"
                      data-nav-page={pg}
                      onClick={() => onSelectPage(pg)}
                      className="tnum"
                      style={{
                        height: 30,
                        borderRadius: 7,
                        backgroundColor: active
                          ? colors.accentEmerald
                          : colors.pillBackground,
                        border: `1px solid ${
                          active ? colors.accentEmerald : colors.pillBorder
                        }`,
                        color: active ? "#FFFFFF" : colors.textPrimary,
                        fontSize: 11.4,
                        fontWeight: active ? 850 : 650,
                        cursor: "pointer",
                      }}
                    >
                      {pg}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      );
    }
  );
