import React, { useEffect, useMemo, useState } from "react";
import { useViewportTier } from "../lib/useViewportTier";
import { group } from "../data/readingLog";
import type { HistoryRow } from "../data/readingLog";
import { quranRepo } from "../data/quranRepository";
import type { AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";

import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { HistoryIcon } from "./AppIcons";
import { UiIcon } from "./UiIcons";
export { HistoryIcon };

interface Props {
  strings: AppStrings;
  colors: ThemeColors;
  /** Changes when another device's data was merged in, so the list reloads. */
  refreshKey: number;
  onOpen: (surahId: number, verse: number) => void;
  onDismiss: () => void;
}

const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** The automatic reading history as a full page: every reading session, newest first, grouped by day. */
export const ReadingHistoryPage: React.FC<Props> = ({ strings, colors, refreshKey, onOpen, onDismiss }) => {
  const { isDesktop } = useViewportTier();
  const [version, setVersion] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const locale = strings.isArabic ? "ar-u-nu-latn" : "en-US";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  const sessions = useMemo(() => group(quranRepo.getReadingSessions()), [version, refreshKey]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const sourceName = (src: string) => (src === "a" ? strings.sourceAndroid : src === "w" ? strings.sourceWeb : "");
  const timeText = (ms: number) => new Date(ms).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const today = dayKey(Date.now());
  const yesterday = dayKey(Date.now() - 24 * 3600 * 1000);

  const groupedDays = useMemo(() => {
    const groups: Array<{ dayKey: string; header: string; items: HistoryRow[] }> = [];
    for (const s of sessions) {
      const k = dayKey(s.lastMs);
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup.dayKey === k) {
        lastGroup.items.push(s);
      } else {
        const header =
          k === today
            ? strings.historyToday
            : k === yesterday
              ? strings.historyYesterday
              : new Date(s.lastMs).toLocaleDateString(locale, {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                });
        groups.push({ dayKey: k, header, items: [s] });
      }
    }
    return groups;
  }, [sessions, today, yesterday, strings, locale]);

  const summaryMetrics = useMemo(() => {
    const uniqueSurahs = new Set<number>();
    let totalAyahSpan = 0;
    for (const s of sessions) {
      uniqueSurahs.add(s.surah);
      totalAyahSpan += Math.max(1, Math.abs(s.to - s.from) + 1);
    }
    return {
      sessionCount: sessions.length,
      uniqueSurahCount: uniqueSurahs.size,
      totalAyahSpan,
    };
  }, [sessions]);

  const pill: React.CSSProperties = {
    borderRadius: 12,
    border: `1px solid ${colors.pillBorder}`,
    backgroundColor: colors.cardSurface,
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: 700,
    padding: "8px 14px",
  };

  return (
    <div className="qt-settings-page" dir={strings.isArabic ? "rtl" : "ltr"} style={{ backgroundColor: colors.background }}>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          flexShrink: 0,
          backgroundColor: colors.cardSurface,
          borderBottom: `1px solid ${colors.cardBorder}`,
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: isDesktop ? 1080 : "100%",
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: isDesktop
              ? "14px 24px"
              : "calc(12px + env(safe-area-inset-top, 0px)) 16px 12px",
          }}
        >
        <button
          type="button"
          className="qt-tap-btn"
          onClick={onDismiss}
          aria-label={strings.settingsBack}
          style={{
            width: 38,
            height: 38,
            borderRadius: RADIUS.control,
            backgroundColor: colors.pillBackground,
            border: `1px solid ${colors.pillBorder}`,
            color: colors.textPrimary,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <UiIcon name="arrow-back" size={18} />
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ color: colors.textPrimary, fontSize: 19, fontWeight: 800 }}>{strings.historyTitle}</div>
          <div style={{ color: colors.textSubtle, fontSize: 12 }}>{strings.historySubtitle}</div>
        </div>
        {sessions.length > 0 && !confirmClear && (
          <button onClick={() => setConfirmClear(true)} style={{ ...pill, color: colors.textSubtle }}>
            {strings.historyClearAll}
          </button>
        )}
        </div>
      </div>

      {confirmClear && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 16px",
            backgroundColor: "rgba(248,113,113,0.14)",
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: colors.textPrimary, fontSize: 13, flex: 1, minWidth: 180 }}>{strings.historyClearConfirm}</span>
          <button
            onClick={() => {
              quranRepo.clearReadingLog();
              setConfirmClear(false);
              setVersion((v) => v + 1);
            }}
            style={{ ...pill, backgroundColor: "#F87171", border: "none", color: "#000" }}
          >
            {strings.historyClearYes}
          </button>
          <button onClick={() => setConfirmClear(false)} style={pill}>
            {strings.historyCancel}
          </button>
        </div>
      )}

      <div className="qt-settings-body">
        {sessions.length === 0 ? (
          <div
            style={{
              maxWidth: 420,
              margin: "12vh auto 0",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              color: colors.textSubtle,
            }}
          >
            <HistoryIcon size={56} />
            <div style={{ color: colors.textPrimary, fontSize: 16, fontWeight: 700 }}>{strings.historyEmpty}</div>
            <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>{strings.historyEmptyHint}</div>
          </div>
        ) : (
          <div style={{ width: "100%", maxWidth: isDesktop ? 1060 : 720, margin: "0 auto", display: "flex", flexDirection: "column", gap: isDesktop ? 16 : 8 }}>
            {/* Desktop Summary Analytics Strip */}
            {isDesktop && (
              <div
                className="tnum"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 12,
                }}
              >
                {[
                  {
                    label: strings.isArabic ? "إجمالي جلسات التلاوة" : "Recorded Sessions",
                    val: strings.formatNumber(summaryMetrics.sessionCount),
                    accent: colors.accentEmerald,
                  },
                  {
                    label: strings.isArabic ? "السور المقروءة" : "Unique Surahs Read",
                    val: strings.formatNumber(summaryMetrics.uniqueSurahCount),
                    accent: colors.accentGold,
                  },
                  {
                    label: strings.isArabic ? "إجمالي الآيات المسجّلة" : "Total Verses Covered",
                    val: strings.formatNumber(summaryMetrics.totalAyahSpan),
                    accent: colors.accentEmerald,
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="qt-sacred-card"
                    style={{
                      borderRadius: 17,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      padding: "13px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <span style={{ fontSize: 12.6, fontWeight: 750, color: colors.textSubtle }}>
                      {m.label}
                    </span>
                    <span style={{ fontSize: 20, fontWeight: 900, color: m.accent }}>
                      {m.val}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {groupedDays.map((groupItem, gIdx) => (
              <div key={groupItem.dayKey} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ color: colors.textSubtle, fontSize: 12.5, fontWeight: 850, padding: "0 4px", marginTop: gIdx === 0 ? 0 : 8 }}>
                  {groupItem.header}
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isDesktop ? "repeat(2, minmax(0, 1fr))" : "1fr",
                    gap: isDesktop ? 12 : 8,
                    alignItems: "start",
                  }}
                >
                  {groupItem.items.map((s) => {
                    const surah = quranRepo.surahs.find((x) => x.id === s.surah);
                    const name = surah ? strings.surahName(surah) : String(s.surah);
                    const range = s.from === s.to ? strings.historyVerse(s.from) : strings.historyVerseRange(s.from, s.to);
                    const key = s.ids[0];
                    const multi = s.parts.length > 1;
                    const open = multi && expanded.has(key);
                    const toggle = () => {
                      setExpanded((prev) => {
                        const n = new Set(prev);
                        if (n.has(key)) n.delete(key);
                        else n.add(key);
                        return n;
                      });
                    };
                    // Opening a record goes to the last ayah the reader stopped at (for a joined card: in its latest reading).
                    const openAtStop = () => onOpen(s.surah, multi ? [...s.parts].sort((a, b) => b.startMs - a.startMs)[0].to : s.to);
                    const tags = s.sources.map(sourceName).filter(Boolean).join(" • ");
                    const xBtn: React.CSSProperties = { width: 36, height: 36, borderRadius: "50%", color: colors.textSubtle, fontSize: 13, flexShrink: 0 };
                    return (
                      <div
                        key={key}
                        style={{
                          borderRadius: 16,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={openAtStop}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") openAtStop();
                          }}
                          className="qt-card-hover"
                          style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 8px 12px 14px", cursor: "pointer" }}
                        >
                          {surah && (
                            <span
                              style={{
                                fontFamily: '"QuranSurahIcons", serif',
                                fontSize: 26,
                                color: colors.accentGold,
                                lineHeight: 1.1,
                                flexShrink: 0,
                                paddingInlineStart: 4,
                              }}
                            >
                              {surah.iconChar}
                            </span>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ color: colors.textPrimary, fontSize: 15, fontWeight: 800 }}>{strings.surahTitlePrefix(name)}</div>
                        <div style={{ color: colors.accentEmerald, fontSize: 13, fontWeight: 600 }}>{range}</div>
                        {tags && <div style={{ color: colors.textSubtle, fontSize: 11.5 }}>{tags}</div>}
                        {multi && (
                          // A clear chip: this card joins several readings, tap to see each one.
                          <div
                            role="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggle();
                            }}
                            style={{
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              marginTop: 6,
                              borderRadius: 10,
                              backgroundColor: `${colors.accentEmerald}24`,
                              border: `1px solid ${colors.accentEmerald}8c`,
                              color: colors.accentEmerald,
                              fontSize: 12,
                              fontWeight: 700,
                              padding: "4px 10px",
                            }}
                          >
                            <span>{strings.historyParts(s.parts.length)}</span>
                            <UiIcon name={open ? "chevron-up" : "chevron-down"} size={13} />
                          </div>
                        )}
                      </div>
                      <div style={{ color: colors.textSubtle, fontSize: 12, whiteSpace: "nowrap" }}>{timeText(s.lastMs)}</div>
                      <button
                        aria-label={strings.historyDelete}
                        title={strings.historyDelete}
                        onClick={(e) => {
                          e.stopPropagation();
                          s.ids.forEach((id) => quranRepo.deleteReadingSession(id));
                          setVersion((v) => v + 1);
                        }}
                        className="qt-tap-btn"
                        style={{ ...xBtn, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                      >
                        <UiIcon name="close" size={14} />
                      </button>
                    </div>
                    {open &&
                      [...s.parts]
                        .sort((a, b) => b.startMs - a.startMs)
                        .map((part) => (
                          <div
                            key={part.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => onOpen(part.surah, part.to)}
                            className="qt-card-hover"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              padding: "7px 6px 7px 22px",
                              borderTop: `1px solid ${colors.cardBorder}`,
                              cursor: "pointer",
                            }}
                          >
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ color: colors.textPrimary, fontSize: 13, fontWeight: 600 }}>
                                {part.from === part.to ? strings.historyVerse(part.from) : strings.historyVerseRange(part.from, part.to)}
                              </div>
                              {sourceName(part.src) && <div style={{ color: colors.textSubtle, fontSize: 11.5 }}>{sourceName(part.src)}</div>}
                            </div>
                            <div style={{ color: colors.textSubtle, fontSize: 12, whiteSpace: "nowrap" }}>{timeText(part.startMs)}</div>
                            <button
                              aria-label={strings.historyDelete}
                              onClick={(e) => {
                                e.stopPropagation();
                                quranRepo.deleteReadingSession(part.id);
                                setVersion((v) => v + 1);
                              }}
                              className="qt-tap-btn"
                              style={{ ...xBtn, width: 32, height: 32, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                            >
                              <UiIcon name="close" size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
