import React, { useEffect, useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { AppStrings } from "../data/strings";
import { quranRepo } from "../data/quranRepository";
import { studyRepo, type SurahIntroEntry } from "../data/studyRepository";

export interface SurahIntroCardProps {
  surahId: number;
  strings: AppStrings;
  colors: ThemeColors;
  onJumpToAyah: (ayah: number) => void;
  onNavigateToSurah: (targetSurahId: number) => void;
}

type IntroTab = "insights" | "connections" | "roadmap";

export const SurahIntroCard: React.FC<SurahIntroCardProps> = ({
  surahId,
  strings,
  colors,
  onJumpToAyah,
  onNavigateToSurah,
}) => {
  const isAr = strings.isArabic;
  const [intro, setIntro] = useState<SurahIntroEntry | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<IntroTab>("insights");

  useEffect(() => {
    let cancelled = false;
    setIsExpanded(false);
    setActiveTab("insights");
    studyRepo.getSurahIntro(surahId).then((data) => {
      if (!cancelled) {
        setIntro(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [surahId]);

  if (!intro) return null;

  const surahInfo = quranRepo.getSurah(surahId);
  const prevSurah = surahId > 1 ? quranRepo.getSurah(surahId - 1) : null;
  const nextSurah = surahId < 114 ? quranRepo.getSurah(surahId + 1) : null;

  const maqsadText = isAr
    ? intro.maqsadAr || intro.shortInfoAr
    : intro.maqsadEn || intro.shortInfoEn;

  const overviewText = isAr ? intro.shortInfoAr : intro.shortInfoEn;
  const takeaways =
    (isAr ? intro.keyTakeawaysAr : intro.keyTakeawaysEn) ?? [];
  const topGroup = intro.topMacroGroups[0];

  const tabs: Array<{ id: IntroTab; label: string }> = [
    {
      id: "insights",
      label: isAr ? "✦ البصائر والمحاور" : "✦ Insights & Themes",
    },
    {
      id: "connections",
      label: isAr ? "🔗 علاقتها بالسور" : "🔗 Connected Surahs",
    },
    {
      id: "roadmap",
      label: isAr
        ? `🗺 خريطة الآيات (${strings.formatNumber(intro.roadmap.length)})`
        : `🗺 Section Map (${intro.roadmap.length})`,
    },
  ];

  return (
    <section
      dir={isAr ? "rtl" : "ltr"}
      onClick={(e) => e.stopPropagation()}
      style={{
        maxWidth: 630,
        margin: "6px auto 12px",
        borderRadius: 16,
        border: `1.5px solid ${colors.cardBorder}`,
        background: colors.cardSurface,
        boxShadow: colors.isDark
          ? "0 4px 16px rgba(0, 0, 0, 0.25)"
          : "0 2px 10px rgba(0, 0, 0, 0.04)",
        overflow: "hidden",
      }}
    >
      {/* Collapsed / Summary Header */}
      <div style={{ padding: "12px 14px 10px" }}>
        {/* Meta Row */}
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
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12.8,
                fontWeight: 800,
                color: colors.accentEmerald,
              }}
            >
              <span>🧭</span>
              <span>
                {isAr
                  ? `مدخل ومقصد ${strings.surahName(surahInfo)}`
                  : `${strings.surahName(surahInfo)} — Guide & Purpose`}
              </span>
            </span>

            <span
              style={{
                padding: "2px 8px",
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                background: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textSubtle,
              }}
            >
              {intro.isMeccan ? strings.meccanLabel : strings.medinanLabel} •{" "}
              {strings.formatNumber(intro.versesCount)}{" "}
              {isAr ? "آية" : "Ayahs"}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {topGroup && (
              <span
                style={{
                  padding: "2px 8px",
                  borderRadius: 999,
                  fontSize: 10.8,
                  fontWeight: 700,
                  background: `${colors.accentGold}20`,
                  border: `1px solid ${colors.accentGold}66`,
                  color: colors.accentGold,
                }}
              >
                {isAr ? topGroup.groupAr : topGroup.groupEn}
              </span>
            )}
            <span style={{ fontSize: 11, color: colors.textSubtle }}>
              {isAr
                ? `ص ${strings.formatNumber(intro.startPage)}${
                    intro.endPage > intro.startPage
                      ? `–${strings.formatNumber(intro.endPage)}`
                      : ""
                  }`
                : `p. ${intro.startPage}${
                    intro.endPage > intro.startPage ? `–${intro.endPage}` : ""
                  }`}
            </span>
          </div>
        </div>

        {/* Core Maqsad */}
        <div
          style={{
            padding: "9px 11px",
            borderRadius: 11,
            background: colors.isDark
              ? "rgba(16, 185, 129, 0.08)"
              : "rgba(16, 185, 129, 0.05)",
            border: `1px solid ${colors.accentEmerald}3d`,
            fontSize: 13.5,
            lineHeight: isAr ? 1.75 : 1.6,
            color: colors.textPrimary,
            marginBottom: 9,
          }}
        >
          <strong style={{ color: colors.accentEmerald }}>
            {isAr ? "المقصد المحوري: " : "Core Axis: "}
          </strong>
          {maqsadText}
        </div>

        {/* 1-Tap Expand / Collapse Button */}
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          style={{
            width: "100%",
            padding: "7px 12px",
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
              ? "البصائر الرئيسة، علاقتها بالسور، وخريطة الموضوعات"
              : "Main Insights, Connected Surahs & Section Roadmap"}
          </span>
          <span
            style={{
              display: "inline-block",
              transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 160ms ease",
            }}
          >
            ▾
          </span>
        </button>
      </div>

      {/* Expanded Multi-Tab Body */}
      {isExpanded && (
        <div
          style={{
            borderTop: `1px solid ${colors.cardBorder}`,
            padding: "11px 14px 13px",
          }}
        >
          {/* Sub-Tabs */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              overflowX: "auto",
              paddingBottom: 3,
              marginBottom: 11,
            }}
          >
            {tabs.map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    flex: "0 0 auto",
                    padding: "5px 11px",
                    borderRadius: 999,
                    border: `1px solid ${
                      active ? colors.accentEmerald : colors.pillBorder
                    }`,
                    background: active
                      ? colors.accentEmerald
                      : colors.pillBackground,
                    color: active ? "#FFFFFF" : colors.textPrimary,
                    fontSize: 11.8,
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: INSIGHTS & THEMES */}
          {activeTab === "insights" && (
            <div>
              <p
                style={{
                  margin: "0 0 10px",
                  fontSize: 13.4,
                  lineHeight: isAr ? 1.8 : 1.65,
                  color: colors.textPrimary,
                }}
              >
                {overviewText}
              </p>

              {takeaways.length > 0 && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    background: colors.isDark
                      ? "rgba(255, 255, 255, 0.025)"
                      : "rgba(0, 0, 0, 0.018)",
                    border: `1px solid ${colors.cardBorder}`,
                    marginBottom: 10,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: colors.accentGold,
                      marginBottom: 6,
                    }}
                  >
                    {isAr
                      ? "★ أبرز البصائر والمرتكزات التدبرية:"
                      : "★ Main Study Insights & Pillars:"}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {takeaways.map((pt, idx) => (
                      <div
                        key={idx}
                        style={{
                          fontSize: 12.8,
                          lineHeight: isAr ? 1.72 : 1.6,
                          color: colors.textPrimary,
                        }}
                      >
                        • {pt}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Thematic Semantic Families */}
              {intro.topFamilies.length > 0 && (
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
                      fontSize: 11.2,
                      fontWeight: 700,
                      color: colors.textSubtle,
                    }}
                  >
                    {isAr ? "الحقول الدلالية:" : "Key Themes:"}
                  </span>
                  {intro.topFamilies.map((fam) => (
                    <span
                      key={fam.id}
                      style={{
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: colors.pillBackground,
                        border: `1px solid ${colors.pillBorder}`,
                        fontSize: 11,
                        fontWeight: 600,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr ? fam.nameAr : fam.nameEn}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CONNECTED SURAHS (MUNASABAT & PAIRED SURAHS) */}
          {activeTab === "connections" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 9,
              }}
            >
              {/* Preceding Surah Bridge */}
              {(intro.prevConnectionAr || intro.prevConnectionEn) && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    border: `1px solid ${colors.cardBorder}`,
                    background: colors.isDark
                      ? "rgba(255, 255, 255, 0.02)"
                      : "rgba(0, 0, 0, 0.015)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      marginBottom: 5,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: colors.accentEmerald,
                      }}
                    >
                      {prevSurah
                        ? isAr
                          ? `⤴ اتصالها بما قبلها (${strings.surahName(prevSurah)})`
                          : `⤴ Connection to Preceding Surah (${strings.surahName(prevSurah)})`
                        : isAr
                        ? "⤴ موقعها في فاتحة المصحف الشريف"
                        : "⤴ Opening Position in the Mushaf"}
                    </span>

                    {prevSurah && (
                      <button
                        type="button"
                        onClick={() => onNavigateToSurah(prevSurah.id)}
                        style={{
                          padding: "3px 9px",
                          borderRadius: 999,
                          border: `1px solid ${colors.pillBorder}`,
                          background: colors.pillBackground,
                          color: colors.textPrimary,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {strings.surahName(prevSurah)} ↵
                      </button>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12.8,
                      lineHeight: isAr ? 1.72 : 1.6,
                      color: colors.textPrimary,
                    }}
                  >
                    {isAr ? intro.prevConnectionAr : intro.prevConnectionEn}
                  </div>
                </div>
              )}

              {/* Following Surah Handoff */}
              {(intro.nextConnectionAr || intro.nextConnectionEn) && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    border: `1px solid ${colors.cardBorder}`,
                    background: colors.isDark
                      ? "rgba(255, 255, 255, 0.02)"
                      : "rgba(0, 0, 0, 0.015)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      marginBottom: 5,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: colors.accentEmerald,
                      }}
                    >
                      {nextSurah
                        ? isAr
                          ? `⤵ تمهيدها لما بعدها (${strings.surahName(nextSurah)})`
                          : `⤵ Handoff to Following Surah (${strings.surahName(nextSurah)})`
                        : isAr
                        ? "⤵ ختام المصحف الشريف واتصالها بالفاتحة"
                        : "⤵ Sealing the Mushaf & Returning to Al-Fatihah"}
                    </span>

                    {nextSurah ? (
                      <button
                        type="button"
                        onClick={() => onNavigateToSurah(nextSurah.id)}
                        style={{
                          padding: "3px 9px",
                          borderRadius: 999,
                          border: `1px solid ${colors.pillBorder}`,
                          background: colors.pillBackground,
                          color: colors.textPrimary,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {strings.surahName(nextSurah)} ↵
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigateToSurah(1)}
                        style={{
                          padding: "3px 9px",
                          borderRadius: 999,
                          border: `1px solid ${colors.pillBorder}`,
                          background: colors.pillBackground,
                          color: colors.textPrimary,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {strings.surahName(quranRepo.getSurah(1))} ↵
                      </button>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12.8,
                      lineHeight: isAr ? 1.72 : 1.6,
                      color: colors.textPrimary,
                    }}
                  >
                    {isAr ? intro.nextConnectionAr : intro.nextConnectionEn}
                  </div>
                </div>
              )}

              {/* Paired / Sister Surahs Across the Qur'an */}
              {intro.sisterSurahs && intro.sisterSurahs.length > 0 && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    border: `1px solid ${colors.accentGold}66`,
                    background: colors.isDark
                      ? "rgba(217, 164, 65, 0.08)"
                      : "rgba(217, 164, 65, 0.05)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: colors.accentGold,
                      marginBottom: 7,
                    }}
                  >
                    {isAr
                      ? "🔗 سور شقيقة ونظائر موضوعية في القرآن:"
                      : "🔗 Paired & Thematically Connected Surahs:"}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    {intro.sisterSurahs.map((s) => {
                      const target = quranRepo.getSurah(s.surahId);
                      return (
                        <div
                          key={s.surahId}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 4,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                            }}
                          >
                            <span
                              style={{
                                fontWeight: 700,
                                fontSize: 12.6,
                                color: colors.textPrimary,
                              }}
                            >
                              • {strings.surahName(target)} (
                              {strings.formatNumber(s.surahId)})
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigateToSurah(s.surahId)}
                              style={{
                                padding: "2px 9px",
                                borderRadius: 999,
                                border: `1px solid ${colors.accentEmerald}`,
                                background: `${colors.accentEmerald}18`,
                                color: colors.accentEmerald,
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {isAr ? "افتح السورة ↵" : "Open Surah ↵"}
                            </button>
                          </div>
                          <div
                            style={{
                              fontSize: 12.4,
                              lineHeight: isAr ? 1.68 : 1.56,
                              color: colors.textSubtle,
                            }}
                          >
                            {isAr ? s.relationAr : s.relationEn}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SECTION ROADMAP */}
          {activeTab === "roadmap" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {intro.roadmap.map((item, idx) => (
                <button
                  key={`${item.from}-${item.to}-${idx}`}
                  type="button"
                  onClick={() => onJumpToAyah(item.from)}
                  style={{
                    width: "100%",
                    padding: "8px 11px",
                    borderRadius: 10,
                    border: `1px solid ${colors.cardBorder}`,
                    borderInlineStart: `4px solid ${
                      item.color || colors.accentEmerald
                    }`,
                    background: colors.isDark
                      ? "rgba(255, 255, 255, 0.02)"
                      : "rgba(0, 0, 0, 0.014)",
                    color: colors.textPrimary,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    textAlign: isAr ? "right" : "left",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      dir="rtl"
                      style={{
                        fontSize: 12.8,
                        fontWeight: 700,
                        color: colors.textPrimary,
                      }}
                    >
                      {item.topicAr}
                    </div>
                    {item.categoryAr && (
                      <div
                        dir="rtl"
                        style={{
                          fontSize: 11.2,
                          color: colors.textSubtle,
                          marginTop: 2,
                        }}
                      >
                        {item.categoryAr}
                      </div>
                    )}
                  </div>

                  <span
                    style={{
                      padding: "3px 9px",
                      borderRadius: 999,
                      background: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.accentEmerald,
                      fontSize: 11.2,
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {isAr
                      ? `آية ${strings.formatNumber(item.from)}–${strings.formatNumber(item.to)} ↵`
                      : `Ayah ${item.from}–${item.to} ↵`}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Scholarly Attribution Footer */}
          <div
            style={{
              marginTop: 11,
              paddingTop: 8,
              borderTop: `1px dashed ${colors.cardBorder}`,
              fontSize: 11,
              color: colors.textSubtle,
            }}
          >
            {isAr
              ? "📚 المصادر المعتمدة: المختصر في التفسير وبطاقات التعريف (مركز تفسير) • تيسير الكريم الرحمن للسعدي • التفسير الموضوعي"
              : "📚 Authenticated Sources: Al-Mukhtasar (Tafsir Center) • Tafsir As-Sa'di • Ibn Kathir • Al-Tafsir al-Mawdu'i"}
          </div>
        </div>
      )}
    </section>
  );
};
