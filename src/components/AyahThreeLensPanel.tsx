import React, { useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { AppStrings } from "../data/strings";
import { quranRepo } from "../data/quranRepository";
import type {
  AyahInsightEntry,
  CrossQuranConnection,
} from "../data/studyRepository";

export interface AyahThreeLensPanelProps {
  surahId: number;
  verseNumber: number;
  insight: AyahInsightEntry | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  strings: AppStrings;
  colors: ThemeColors;
  onJumpToConnectedVerse: (
    targetSurahId: number,
    targetAyah: number,
    fromSurahId: number,
    fromAyah: number
  ) => void;
}

type LensFilter = "all" | "connections" | "prophetic" | "life";

export const AyahThreeLensPanel: React.FC<AyahThreeLensPanelProps> = ({
  surahId,
  verseNumber,
  insight,
  isExpanded,
  onToggleExpand,
  strings,
  colors,
  onJumpToConnectedVerse,
}) => {
  const isAr = strings.isArabic;
  const [activeLens, setActiveLens] = useState<LensFilter>("all");
  const [peekedKeys, setPeekedKeys] = useState<Record<string, boolean>>({});
  const [showArabicSababHadith, setShowArabicSababHadith] =
    useState<boolean>(false);
  const [showArabicReflectionsInEn, setShowArabicReflectionsInEn] =
    useState<boolean>(false);

  const connCount = insight?.connections.length ?? 0;
  const hasSabab = Boolean(insight?.prophetic.hasSabab);

  const togglePeek = (verseKey: string) => {
    setPeekedKeys((prev) => ({
      ...prev,
      [verseKey]: !prev[verseKey],
    }));
  };

  const renderConnectionTypeBadge = (type: CrossQuranConnection["type"]) => {
    const labels: Record<
      CrossQuranConnection["type"],
      { ar: string; en: string }
    > = {
      citation: { ar: "تفسير بالمأثور", en: "Classical Cross-Ref" },
      topic: { ar: "وحدة موضوعية", en: "Thematic Link" },
      root: { ar: "جذر لغوي مشترك", en: "Trilateral Root Bridge" },
    };
    const item = labels[type];
    return (
      <span
        style={{
          fontSize: 10.5,
          fontWeight: 600,
          padding: "2px 7px",
          borderRadius: 999,
          background: colors.pillBackground,
          border: `1px solid ${colors.pillBorder}`,
          color: colors.textSubtle,
        }}
      >
        {isAr ? item.ar : item.en}
      </span>
    );
  };

  const filterTabs: Array<{ id: LensFilter; label: string }> = [
    {
      id: "all",
      label: isAr ? "الكل (٣)" : "All 3",
    },
    {
      id: "connections",
      label: isAr ? "🔗 ربط بالقرآن" : "🔗 Qur'an Links",
    },
    {
      id: "prophetic",
      label: isAr ? "🕌 عهد النبي ﷺ" : "🕌 Prophetic Era",
    },
    {
      id: "life",
      label: isAr ? "🌱 حياتنا اليوم" : "🌱 Real Life Today",
    },
  ];

  const showConnectionsCard =
    activeLens === "all" || activeLens === "connections";
  const showPropheticCard = activeLens === "all" || activeLens === "prophetic";
  const showLifeCard = activeLens === "all" || activeLens === "life";

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        marginTop: 8,
        borderRadius: 12,
        border: `1px solid ${colors.cardBorder}`,
        background: colors.isDark
          ? "rgba(255, 255, 255, 0.02)"
          : "rgba(0, 0, 0, 0.014)",
        overflow: "hidden",
      }}
    >
      {/* Single-Press Expand / Contract Header with 3 Scannable Chips */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleExpand();
        }}
        aria-expanded={isExpanded}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "9px 12px",
          background: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: isAr ? "right" : "left",
          flexWrap: "wrap",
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
          {/* Chip 1: Cross-Quran Connections */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "3px 9px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 600,
              background: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
            }}
          >
            {isAr
              ? `🔗 ${strings.formatNumber(connCount)} روابط بالقرآن`
              : `🔗 ${strings.formatNumber(connCount)} Qur'an Links`}
          </span>

          {/* Chip 2: Prophetic Era / Sahih Sabab Gold Verified Badge */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "3px 9px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: hasSabab ? 700 : 600,
              background: hasSabab
                ? colors.isDark
                  ? "rgba(217, 164, 65, 0.18)"
                  : "rgba(217, 164, 65, 0.14)"
                : colors.pillBackground,
              border: `1px solid ${
                hasSabab ? colors.accentGold : colors.pillBorder
              }`,
              color: hasSabab ? colors.accentGold : colors.textPrimary,
            }}
          >
            {hasSabab
              ? isAr
                ? "🕌 سبب نزول صحيح"
                : "🕌 Sahih Sabab"
              : isAr
              ? "🕌 سياق التنزيل"
              : "🕌 Prophetic Era"}
          </span>

          {/* Chip 3: Real Life Today */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              padding: "3px 9px",
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 600,
              background: `${colors.accentEmerald}18`,
              border: `1px solid ${colors.accentEmerald}55`,
              color: colors.accentEmerald,
            }}
          >
            {isAr ? "🌱 التدبر والحياة اليوم" : "🌱 Real Life Today"}
          </span>
        </div>

        <span
          aria-hidden="true"
          style={{
            display: "inline-block",
            fontSize: 12,
            color: colors.textSubtle,
            marginInlineStart: "auto",
            transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 160ms ease",
          }}
        >
          ▾
        </span>
      </button>

      {/* Expanded 3-Lens Body */}
      {isExpanded && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            borderTop: `1px solid ${colors.cardBorder}`,
            padding: "10px 12px 13px",
          }}
        >
          {/* Quick Lens Filter Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              overflowX: "auto",
              paddingBottom: 4,
              marginBottom: 10,
            }}
          >
            {filterTabs.map((tab) => {
              const active = activeLens === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveLens(tab.id)}
                  style={{
                    flex: "0 0 auto",
                    padding: "4px 10px",
                    borderRadius: 999,
                    border: `1px solid ${
                      active ? colors.accentEmerald : colors.pillBorder
                    }`,
                    background: active
                      ? colors.accentEmerald
                      : colors.pillBackground,
                    color: active ? "#FFFFFF" : colors.textPrimary,
                    fontSize: 11.5,
                    fontWeight: active ? 700 : 500,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {!insight ? (
            <div
              style={{
                padding: "12px 6px",
                textAlign: "center",
                fontSize: 13,
                color: colors.textSubtle,
              }}
            >
              {isAr
                ? "جارٍ تحميل بصائر التدبر وروابط الآيات..."
                : "Loading verse connections and Tadabbur insights..."}
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              {/* CARD 1: CROSS-QURAN CONNECTIONS */}
              {showConnectionsCard && (
                <div
                  style={{
                    borderRadius: 11,
                    padding: "11px 12px",
                    background: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12.6,
                      fontWeight: 800,
                      color: colors.accentEmerald,
                      marginBottom: 8,
                    }}
                  >
                    {isAr
                      ? "🔗 ترابط الآية بالقرآن — تفسير القرآن بالقرآن"
                      : "🔗 Cross-Qur'an Connections — Explaining Qur'an by Qur'an"}
                  </div>

                  {insight.connections.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: colors.textSubtle }}>
                      {isAr
                        ? `محور الآية الموضوعي: ${insight.topic.topicAr} (${insight.topic.categoryAr})`
                        : `Thematic Axis: ${insight.topic.topicAr}`}
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {insight.connections.map((c) => {
                        const targetSurah = quranRepo.getSurah(c.surahId);
                        const isPeeked = Boolean(peekedKeys[c.verseKey]);
                        return (
                          <div
                            key={c.verseKey}
                            style={{
                              padding: "9px 10px",
                              borderRadius: 10,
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
                                gap: 6,
                                flexWrap: "wrap",
                                marginBottom: 5,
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
                                    fontWeight: 800,
                                    fontSize: 12.6,
                                    color: colors.textPrimary,
                                  }}
                                >
                                  {strings.surahName(targetSurah)} ({c.verseKey})
                                </span>
                                {renderConnectionTypeBadge(c.type)}
                              </div>

                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 6,
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => togglePeek(c.verseKey)}
                                  style={{
                                    padding: "3px 8px",
                                    borderRadius: 999,
                                    border: `1px solid ${colors.pillBorder}`,
                                    background: colors.pillBackground,
                                    color: colors.textPrimary,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                >
                                  {isPeeked
                                    ? isAr
                                      ? "إخفاء الآية"
                                      : "Hide Peek"
                                    : isAr
                                    ? "معاينة الآية"
                                    : "Peek Ayah"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onJumpToConnectedVerse(
                                      c.surahId,
                                      c.ayah,
                                      surahId,
                                      verseNumber
                                    )
                                  }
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
                                  {isAr
                                    ? "انتقل (مع زر العودة) ↵"
                                    : "Jump (with Return) ↵"}
                                </button>
                              </div>
                            </div>

                            <div
                              style={{
                                fontSize: 12.5,
                                lineHeight: 1.6,
                                color: colors.textSubtle,
                              }}
                            >
                              {isAr ? c.reasonAr : c.reasonEn}
                            </div>

                            {isPeeked && (
                              <div
                                style={{
                                  marginTop: 8,
                                  padding: "8px 10px",
                                  borderRadius: 8,
                                  background: colors.cardSurface,
                                  border: `1px solid ${colors.cardBorder}`,
                                }}
                              >
                                <div
                                  dir="rtl"
                                  style={{
                                    fontFamily:
                                      '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
                                    fontSize: 18,
                                    lineHeight: 1.75,
                                    color: colors.textPrimary,
                                    textAlign: "right",
                                  }}
                                >
                                  {c.previewAr}
                                </div>
                                {c.previewEn && (
                                  <div
                                    dir="ltr"
                                    style={{
                                      marginTop: 5,
                                      fontSize: 12.2,
                                      lineHeight: 1.55,
                                      color: colors.textSubtle,
                                      textAlign: "left",
                                    }}
                                  >
                                    {c.previewEn}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* CARD 2: AT THE TIME OF THE PROPHET ﷺ */}
              {showPropheticCard && (
                <div
                  style={{
                    borderRadius: 11,
                    padding: "11px 12px",
                    background: colors.cardSurface,
                    border: `1.5px solid ${
                      hasSabab ? `${colors.accentGold}88` : colors.cardBorder
                    }`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      marginBottom: 7,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12.6,
                        fontWeight: 800,
                        color: hasSabab
                          ? colors.accentGold
                          : colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? "🕌 في عهد النبي ﷺ وسياق التنزيل"
                        : "🕌 At the Time of the Prophet ﷺ & Revelation Context"}
                    </span>

                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 999,
                        fontSize: 10.8,
                        fontWeight: 700,
                        background: hasSabab
                          ? `${colors.accentGold}24`
                          : colors.pillBackground,
                        border: `1px solid ${
                          hasSabab ? colors.accentGold : colors.pillBorder
                        }`,
                        color: hasSabab
                          ? colors.accentGold
                          : colors.textSubtle,
                      }}
                    >
                      {hasSabab
                        ? isAr
                          ? "✓ سبب نزول صحيح مسند"
                          : "✓ Hadith-Authenticated Sabab al-Nuzul"
                        : isAr
                        ? "سياق مرحلة التنزيل (لا يثبت سبب نزول خاص)"
                        : "Verified Revelation Stage (No specific Sabab narrated)"}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: 13.4,
                      lineHeight: isAr ? 1.82 : 1.66,
                      color: colors.textPrimary,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {isAr ? insight.prophetic.ar : insight.prophetic.en}
                  </div>

                  {!isAr && hasSabab && insight.prophetic.ar && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        onClick={() =>
                          setShowArabicSababHadith((prev) => !prev)
                        }
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          border: `1px solid ${colors.accentGold}77`,
                          background: "transparent",
                          color: colors.accentGold,
                          fontSize: 11.2,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {showArabicSababHadith
                          ? "Hide Original Arabic Hadith"
                          : "Show Original Authenticated Arabic Hadith"}
                      </button>
                      {showArabicSababHadith && (
                        <div
                          dir="rtl"
                          style={{
                            marginTop: 7,
                            padding: "9px 11px",
                            borderRadius: 9,
                            background: colors.isDark
                              ? "rgba(255, 255, 255, 0.03)"
                              : "rgba(0, 0, 0, 0.02)",
                            fontSize: 14,
                            lineHeight: 1.85,
                            color: colors.textPrimary,
                            textAlign: "right",
                            fontFamily:
                              '"Amiri", "Traditional Arabic", serif',
                          }}
                        >
                          {insight.prophetic.ar}
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: 8,
                      paddingTop: 6,
                      borderTop: `1px dashed ${colors.cardBorder}`,
                      fontSize: 11.2,
                      color: colors.textSubtle,
                      fontWeight: 600,
                    }}
                  >
                    📚{" "}
                    {isAr
                      ? insight.prophetic.sourceAr
                      : insight.prophetic.sourceEn}
                  </div>
                </div>
              )}

              {/* CARD 3: REAL LIFE TODAY — TADABBUR & PRACTICAL ACTION */}
              {showLifeCard && (
                <div
                  style={{
                    borderRadius: 11,
                    padding: "11px 12px",
                    background: colors.cardSurface,
                    border: `1px solid ${colors.cardBorder}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12.6,
                      fontWeight: 800,
                      color: colors.accentEmerald,
                      marginBottom: 8,
                    }}
                  >
                    {isAr
                      ? "🌱 التدبر والعمل بالآية في حياتنا اليوم"
                      : "🌱 Living This Verse Today — Reflection & Action"}
                  </div>

                  {isAr ? (
                    <>
                      {insight.lifeToday.reflectionsAr.map((ref, idx) => (
                        <div
                          key={idx}
                          style={{
                            marginBottom: 9,
                            paddingBottom:
                              idx + 1 < insight.lifeToday.reflectionsAr.length
                                ? 8
                                : 0,
                            borderBottom:
                              idx + 1 < insight.lifeToday.reflectionsAr.length
                                ? `1px dashed ${colors.cardBorder}`
                                : "none",
                          }}
                        >
                          {ref.text && (
                            <div
                              style={{
                                fontSize: 13.8,
                                lineHeight: 1.8,
                                color: colors.textPrimary,
                              }}
                            >
                              {ref.text}{" "}
                              {ref.scholar && (
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    color: colors.accentEmerald,
                                  }}
                                >
                                  [{ref.scholar}]
                                </span>
                              )}
                            </div>
                          )}

                          {ref.question && (
                            <div
                              style={{
                                marginTop: 6,
                                padding: "7px 10px",
                                borderRadius: 9,
                                background: colors.isDark
                                  ? "rgba(217, 164, 65, 0.1)"
                                  : "rgba(217, 164, 65, 0.08)",
                                border: `1px solid ${colors.accentGold}55`,
                                fontSize: 12.8,
                                lineHeight: 1.7,
                                color: colors.textPrimary,
                              }}
                            >
                              <strong style={{ color: colors.accentGold }}>
                                💭 سؤال للتفكر:{" "}
                              </strong>
                              {ref.question}
                            </div>
                          )}
                        </div>
                      ))}

                      {insight.lifeToday.actionsAr.length > 0 && (
                        <div
                          style={{
                            marginTop: 8,
                            padding: "9px 11px",
                            borderRadius: 10,
                            background: colors.isDark
                              ? "rgba(16, 185, 129, 0.1)"
                              : "rgba(16, 185, 129, 0.07)",
                            border: `1px solid ${colors.accentEmerald}55`,
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12,
                              fontWeight: 800,
                              color: colors.accentEmerald,
                              marginBottom: 4,
                            }}
                          >
                            🎯 العمل التطبيقي اليوم:
                          </div>
                          {insight.lifeToday.actionsAr.map((act, aIdx) => (
                            <div
                              key={aIdx}
                              style={{
                                fontSize: 13,
                                lineHeight: 1.7,
                                color: colors.textPrimary,
                                marginTop: aIdx > 0 ? 4 : 0,
                              }}
                            >
                              • {act}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div
                        style={{
                          fontSize: 13.5,
                          lineHeight: 1.68,
                          color: colors.textPrimary,
                          marginBottom: 9,
                        }}
                      >
                        {insight.lifeToday.reflectionEn}
                      </div>

                      {insight.lifeToday.actionPromptEn && (
                        <div
                          style={{
                            padding: "9px 11px",
                            borderRadius: 10,
                            background: colors.isDark
                              ? "rgba(16, 185, 129, 0.1)"
                              : "rgba(16, 185, 129, 0.07)",
                            border: `1px solid ${colors.accentEmerald}55`,
                            fontSize: 12.8,
                            lineHeight: 1.62,
                            color: colors.textPrimary,
                          }}
                        >
                          <strong style={{ color: colors.accentEmerald }}>
                            🎯 Practical Action & Reflection:{" "}
                          </strong>
                          {insight.lifeToday.actionPromptEn}
                        </div>
                      )}

                      {insight.lifeToday.reflectionsAr.length > 0 && (
                        <div style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            onClick={() =>
                              setShowArabicReflectionsInEn((prev) => !prev)
                            }
                            style={{
                              padding: "3px 9px",
                              borderRadius: 999,
                              border: `1px solid ${colors.pillBorder}`,
                              background: colors.pillBackground,
                              color: colors.textSubtle,
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            {showArabicReflectionsInEn
                              ? "Hide Arabic Tadabbur wa 'Amal Notes"
                              : "Show Arabic Tadabbur wa 'Amal Scholarly Notes"}
                          </button>

                          {showArabicReflectionsInEn && (
                            <div
                              dir="rtl"
                              style={{
                                marginTop: 7,
                                padding: "8px 10px",
                                borderRadius: 9,
                                background: colors.isDark
                                  ? "rgba(255, 255, 255, 0.03)"
                                  : "rgba(0, 0, 0, 0.02)",
                                textAlign: "right",
                                fontSize: 13.4,
                                lineHeight: 1.8,
                                color: colors.textPrimary,
                              }}
                            >
                              {insight.lifeToday.reflectionsAr.map((r, i) => (
                                <div
                                  key={i}
                                  style={{ marginBottom: i > 0 ? 6 : 0 }}
                                >
                                  {r.text}{" "}
                                  {r.scholar ? `[${r.scholar}]` : ""}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  <div
                    style={{
                      marginTop: 8,
                      fontSize: 11,
                      color: colors.textSubtle,
                    }}
                  >
                    {isAr
                      ? "المصدر: مشروع «القرآن تدبر وعمل» (مركز الخبرات المهنية) • المختصر في التفسير"
                      : "Authenticated Source: Al-Qur'an Tadabbur wa 'Amal (18-Scholar Committee) • Al-Mukhtasar"}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
