import React, { useEffect, useMemo, useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { AppStrings } from "../data/strings";
import { quranRepo } from "../data/quranRepository";
import { studyRepo, type SurahIntroEntry } from "../data/studyRepository";
import {
  SurahRelationConstellation,
  type ConstellationNodeInput,
} from "./SacredIllustrationsAndVfx";

export type IntroTab = "connections" | "insights" | "roadmap";
type RelationLayerFilter =
  | "all"
  | "clusters"
  | "symmetry"
  | "sisters"
  | "citations"
  | "thematic";

export interface SurahIntroCardProps {
  surahId: number;
  strings: AppStrings;
  colors: ThemeColors;
  onJumpToAyah: (ayah: number) => void;
  onNavigateToSurah: (targetSurahId: number) => void;
  onJumpToVerse?: (targetSurahId: number, targetAyah: number) => void;
  defaultExpanded?: boolean;
  defaultTab?: IntroTab;
  compactMode?: boolean;
}

export const SurahIntroCard: React.FC<SurahIntroCardProps> = ({
  surahId,
  strings,
  colors,
  onJumpToAyah,
  onNavigateToSurah,
  onJumpToVerse,
  defaultExpanded = false,
  defaultTab = "connections",
  compactMode = false,
}) => {
  const isAr = strings.isArabic;
  const [intro, setIntro] = useState<SurahIntroEntry | null>(null);
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [activeTab, setActiveTab] = useState<IntroTab>(defaultTab);
  const [relationFilter, setRelationFilter] =
    useState<RelationLayerFilter>("all");

  // Progressive reveal states (never hide permanently; 1-tap shows 100% of items!)
  const [showAllCitations, setShowAllCitations] = useState<boolean>(false);
  const [expandedCitationSurahs, setExpandedCitationSurahs] = useState<
    Record<number, boolean>
  >({});
  const [peekedCitationPairs, setPeekedCitationPairs] = useState<
    Record<string, boolean>
  >({});
  const [showAllThematic, setShowAllThematic] = useState<boolean>(false);
  const [expandedThematicSurahs, setExpandedThematicSurahs] = useState<
    Record<number, boolean>
  >({});
  const [showAllReflections, setShowAllReflections] = useState<boolean>(false);
  const [showAllRoadmap, setShowAllRoadmap] = useState<boolean>(false);
  const [roadmapQuery, setRoadmapQuery] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    setIsExpanded(defaultExpanded);
    setActiveTab(defaultTab);
    setRelationFilter("all");
    setShowAllCitations(false);
    setExpandedCitationSurahs({});
    setPeekedCitationPairs({});
    setShowAllThematic(false);
    setExpandedThematicSurahs({});
    setShowAllReflections(false);
    setShowAllRoadmap(false);
    setRoadmapQuery("");
    studyRepo.getSurahIntro(surahId).then((data) => {
      if (!cancelled) {
        setIntro(data);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [surahId, defaultExpanded, defaultTab]);

  const jumpToTargetVerse = (targetSurahId: number, targetAyah: number) => {
    if (targetSurahId === surahId) {
      onJumpToAyah(targetAyah);
    } else if (onJumpToVerse) {
      onJumpToVerse(targetSurahId, targetAyah);
    } else {
      onNavigateToSurah(targetSurahId);
    }
  };

  const getVerseUthmani = (targetSid: number, ayahNum: number): string => {
    const found = quranRepo
      .getVersesForSurah(targetSid)
      .find((v) => v.verseNumber === ayahNum);
    return found?.uthmaniText ?? "";
  };

  const connectedSurahSummary = useMemo(() => {
    if (!intro) {
      return {
        totalDistinct: 0,
        atlasItems: [] as Array<{
          sid: number;
          badgeKind: "prophetic" | "sister" | "citation" | "thematic";
          noteAr: string;
          noteEn: string;
        }>,
      };
    }
    const kindMap = new Map<
      number,
      {
        badgeKind: "prophetic" | "sister" | "citation" | "thematic";
        noteAr: string;
        noteEn: string;
      }
    >();

    if (surahId > 1) {
      kindMap.set(surahId - 1, {
        badgeKind: "sister",
        noteAr: "السورة السابقة",
        noteEn: "Preceding",
      });
    }
    if (surahId < 114) {
      kindMap.set(surahId + 1, {
        badgeKind: "sister",
        noteAr: "السورة التالية",
        noteEn: "Following",
      });
    }

    for (const th of intro.thematicLinks ?? []) {
      if (th.surahId !== surahId && !kindMap.has(th.surahId)) {
        kindMap.set(th.surahId, {
          badgeKind: "thematic",
          noteAr: `${th.sharedCategoryCount} محاور`,
          noteEn: `${th.sharedCategoryCount} themes`,
        });
      }
    }

    for (const cit of intro.citationLinks ?? []) {
      if (cit.surahId !== surahId) {
        kindMap.set(cit.surahId, {
          badgeKind: "citation",
          noteAr: `${cit.pairCount} إحالة`,
          noteEn: `${cit.pairCount} refs`,
        });
      }
    }

    for (const sis of intro.sisterSurahs ?? []) {
      if (sis.surahId !== surahId) {
        kindMap.set(sis.surahId, {
          badgeKind: "sister",
          noteAr: "شقيقة",
          noteEn: "Sister",
        });
      }
    }

    for (const cl of intro.clusters ?? []) {
      for (const mSid of cl.memberSurahs) {
        if (mSid !== surahId) {
          kindMap.set(mSid, {
            badgeKind: "prophetic",
            noteAr: cl.kind === "canonical_family" ? "مجموعة" : "هدي نبوي",
            noteEn: cl.kind === "canonical_family" ? "Cluster" : "Sunnah",
          });
        }
      }
    }

    const orderRank = { prophetic: 0, sister: 1, citation: 2, thematic: 3 };
    const atlasItems = Array.from(kindMap.entries())
      .map(([sid, info]) => ({ sid, ...info }))
      .sort(
        (a, b) =>
          orderRank[a.badgeKind] - orderRank[b.badgeKind] || a.sid - b.sid
      );

    return {
      totalDistinct: kindMap.size,
      atlasItems,
    };
  }, [intro, surahId]);

  const constellationNodes = useMemo((): ConstellationNodeInput[] => {
    if (!intro) return [];
    const map = new Map<number, ConstellationNodeInput>();

    // Ring 1 (Gold): Prophetic / Canonical Cluster peers + Sequential Mushaf neighbors
    for (const cl of intro.clusters ?? []) {
      for (const mSid of cl.memberSurahs) {
        if (mSid !== surahId && !map.has(mSid)) {
          const s = quranRepo.getSurah(mSid);
          map.set(mSid, {
            surahId: mSid,
            nameAr: s.nameArabic,
            nameEn: strings.surahName(s),
            ring: 1,
            badgeAr: cl.titleAr,
            badgeEn: cl.titleEn,
            detailAr: `${cl.descriptionAr} (${cl.sourceAr})`,
            detailEn: `${cl.descriptionEn} (${cl.sourceEn})`,
          });
        }
      }
    }

    if (surahId > 1 && !map.has(surahId - 1)) {
      const prevS = quranRepo.getSurah(surahId - 1);
      map.set(surahId - 1, {
        surahId: surahId - 1,
        nameAr: prevS.nameArabic,
        nameEn: strings.surahName(prevS),
        ring: 1,
        badgeAr: "السورة السابقة في المصحف",
        badgeEn: "Preceding Surah",
        detailAr:
          intro.prevConnectionAr ||
          "مناسبة الترتيب المصحفي مع السورة السابقة.",
        detailEn:
          intro.prevConnectionEn || "Sequential Mushaf order connection.",
      });
    }
    if (surahId < 114 && !map.has(surahId + 1)) {
      const nextS = quranRepo.getSurah(surahId + 1);
      map.set(surahId + 1, {
        surahId: surahId + 1,
        nameAr: nextS.nameArabic,
        nameEn: strings.surahName(nextS),
        ring: 1,
        badgeAr: "السورة التالية في المصحف",
        badgeEn: "Following Surah",
        detailAr:
          intro.nextConnectionAr ||
          "مناسبة الترتيب المصحفي مع السورة اللاحقة.",
        detailEn:
          intro.nextConnectionEn || "Sequential Mushaf order connection.",
      });
    }

    // Ring 2 (Emerald): Classical Sister Surahs & Tafsir bi-l-Qur'an Citations
    for (const sis of intro.sisterSurahs ?? []) {
      if (sis.surahId !== surahId && !map.has(sis.surahId)) {
        const s = quranRepo.getSurah(sis.surahId);
        map.set(sis.surahId, {
          surahId: sis.surahId,
          nameAr: s.nameArabic,
          nameEn: strings.surahName(s),
          ring: 2,
          badgeAr: "سورة شقيقة ونظيرة",
          badgeEn: "Classical Sister Surah",
          detailAr: sis.relationAr,
          detailEn: sis.relationEn,
        });
      }
    }

    for (const cit of intro.citationLinks ?? []) {
      if (cit.surahId !== surahId && !map.has(cit.surahId)) {
        const s = quranRepo.getSurah(cit.surahId);
        const firstPair = cit.pairs?.[0];
        map.set(cit.surahId, {
          surahId: cit.surahId,
          nameAr: s.nameArabic,
          nameEn: strings.surahName(s),
          ring: 2,
          badgeAr: `تفسير القرآن بالقرآن (${cit.pairCount} إحالة)`,
          badgeEn: `Tafsir Citations (${cit.pairCount} refs)`,
          detailAr: firstPair
            ? `إحالة تفسيرية موثقة بين الآية (${surahId}:${firstPair.fromAyah}) والآية (${cit.surahId}:${firstPair.targetAyah}) في ${firstPair.sourceBookAr}.`
            : `ترابط تفسيري موثق بعدد ${cit.pairCount} إحالات في التفاسير المعتمدة.`,
          detailEn: firstPair
            ? `Verified Tafsir cross-reference linking (${surahId}:${firstPair.fromAyah}) and (${cit.surahId}:${firstPair.targetAyah}) in ${firstPair.sourceBookEn}.`
            : `${cit.pairCount} authenticated Tafsir verse cross-references.`,
          targetAyah: firstPair?.targetAyah ?? 1,
        });
      }
    }

    // Ring 3 (Teal): Al-Tafsir al-Mawdu'i Thematic Parallels
    for (const th of intro.thematicLinks ?? []) {
      if (th.surahId !== surahId && !map.has(th.surahId)) {
        const s = quranRepo.getSurah(th.surahId);
        const sampleTopics = (th.sharedCategoriesAr ?? []).slice(0, 3).join(" • ");
        map.set(th.surahId, {
          surahId: th.surahId,
          nameAr: s.nameArabic,
          nameEn: strings.surahName(s),
          ring: 3,
          badgeAr: `نظير موضوعي (${th.sharedCategoryCount} محاور)`,
          badgeEn: `Thematic Parallel (${th.sharedCategoryCount} themes)`,
          detailAr: sampleTopics
            ? `تشترك معها في محاور التفسير الموضوعي: ${sampleTopics}.`
            : `تشترك معها في ${th.sharedCategoryCount} محاور من التفسير الموضوعي.`,
          detailEn: `Shares ${th.sharedCategoryCount} thematic axes in Al-Tafsir al-Mawdu'i.`,
          targetAyah: th.anchors?.[0]?.targetFrom ?? 1,
        });
      }
    }

    return Array.from(map.values());
  }, [intro, surahId, strings]);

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
  const clusters = intro.clusters ?? [];
  const sisterSurahs = intro.sisterSurahs ?? [];
  const citationLinks = intro.citationLinks ?? [];
  const thematicLinks = intro.thematicLinks ?? [];
  const scholarlyReflections = intro.scholarlyReflectionsAr ?? [];
  const practicalDirectives = intro.practicalDirectivesAr ?? [];
  const division = intro.mushafDivision;
  const symmetry = intro.internalSymmetry;

  const tabs: Array<{ id: IntroTab; label: string }> = [
    {
      id: "connections",
      label: isAr
        ? `🔗 خريطة علاقات السورة (${strings.formatNumber(
            connectedSurahSummary.totalDistinct
          )} سورة)`
        : `🔗 Full Surah Map (${connectedSurahSummary.totalDistinct} Surahs)`,
    },
    {
      id: "insights",
      label: isAr
        ? `✦ البصائر والتدبر (${strings.formatNumber(
            takeaways.length + scholarlyReflections.length
          )})`
        : `✦ Insights & Themes (${
            takeaways.length + scholarlyReflections.length
          })`,
    },
    {
      id: "roadmap",
      label: isAr
        ? `🗺 خريطة المقاطع (${strings.formatNumber(intro.roadmap.length)})`
        : `🗺 Section Map (${intro.roadmap.length})`,
    },
  ];

  const relationLayerChips: Array<{
    id: RelationLayerFilter;
    label: string;
    show: boolean;
  }> = [
    {
      id: "all",
      label: isAr ? "الكل" : "All Layers",
      show: true,
    },
    {
      id: "clusters",
      label: isAr
        ? `🕌 المجموعات المأثورة (${strings.formatNumber(
            clusters.length + (division ? 1 : 0)
          )})`
        : `🕌 Prophetic & Canonical (${clusters.length + (division ? 1 : 0)})`,
      show: clusters.length > 0 || Boolean(division),
    },
    {
      id: "symmetry",
      label: isAr
        ? "🔄 المطلع والختام والترتيب"
        : "🔄 Ring & Sequential Order",
      show: true,
    },
    {
      id: "sisters",
      label: isAr
        ? `⚖️ السور الشقيقة (${strings.formatNumber(sisterSurahs.length)})`
        : `⚖️ Sister Surahs (${sisterSurahs.length})`,
      show: sisterSurahs.length > 0,
    },
    {
      id: "citations",
      label: isAr
        ? `📖 تفسير القرآن بالقرآن (${strings.formatNumber(
            citationLinks.length
          )})`
        : `📖 Tafsir Citations (${citationLinks.length})`,
      show: citationLinks.length > 0,
    },
    {
      id: "thematic",
      label: isAr
        ? `🧭 النظائر الموضوعية (${strings.formatNumber(thematicLinks.length)})`
        : `🧭 Topical Parallels (${thematicLinks.length})`,
      show: thematicLinks.length > 0,
    },
  ];

  const visibleCitations = showAllCitations
    ? citationLinks
    : citationLinks.slice(0, 8);
  const visibleThematic = showAllThematic
    ? thematicLinks
    : thematicLinks.slice(0, 8);
  const visibleReflections = showAllReflections
    ? scholarlyReflections
    : scholarlyReflections.slice(0, 4);

  const trimmedRoadmapQuery = roadmapQuery.trim().toLowerCase();
  const filteredRoadmap = trimmedRoadmapQuery
    ? intro.roadmap.filter(
        (item) =>
          item.topicAr.toLowerCase().includes(trimmedRoadmapQuery) ||
          item.categoryAr.toLowerCase().includes(trimmedRoadmapQuery) ||
          `${item.from}-${item.to}`.includes(trimmedRoadmapQuery)
      )
    : intro.roadmap;
  const visibleRoadmap =
    trimmedRoadmapQuery || showAllRoadmap
      ? filteredRoadmap
      : filteredRoadmap.slice(0, 20);

  if (compactMode && !isExpanded) {
    return (
      <div
        dir={isAr ? "rtl" : "ltr"}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 630,
          margin: "4px auto 8px",
        }}
      >
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          aria-expanded={false}
          className="qt-tap-btn"
          style={{
            width: "100%",
            minHeight: 36,
            padding: "6px 12px",
            borderRadius: 999,
            border: `1px solid ${colors.accentGold}55`,
            backgroundColor: colors.isDark
              ? "rgba(217, 164, 65, 0.08)"
              : "rgba(217, 164, 65, 0.06)",
            color: colors.textPrimary,
            fontSize: 12,
            fontWeight: 750,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            cursor: "pointer",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            <span>🧭</span>
            <span style={{ color: colors.accentGold, fontWeight: 800 }}>
              {isAr
                ? `خريطة ومقصد ${strings.surahName(surahInfo)}`
                : `${strings.surahName(surahInfo)} — Purpose & Map`}
            </span>
            <span style={{ color: colors.textSubtle, fontSize: 11.2 }}>
              •{" "}
              {isAr
                ? `${strings.formatNumber(connectedSurahSummary.totalDistinct)} سورة مرتبطة`
                : `${connectedSurahSummary.totalDistinct} Surahs`}
            </span>
          </span>
          <span style={{ color: colors.accentGold, flexShrink: 0 }}>▾</span>
        </button>
      </div>
    );
  }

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
                  ? `مدخل وخريطة ${strings.surahName(surahInfo)}`
                  : `${strings.surahName(surahInfo)} — Guide & Relationship Map`}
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
              flexWrap: "wrap",
            }}
          >
            {division && (
              <span
                title={isAr ? division.sourceAr : division.sourceEn}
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
                {isAr ? division.nameAr : division.nameEn}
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
            padding: "8px 12px",
            borderRadius: 10,
            border: `1px solid ${colors.pillBorder}`,
            background: colors.pillBackground,
            color: colors.textPrimary,
            fontSize: 12.1,
            fontWeight: 700,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <span>
            {isAr
              ? `🔗 خريطة العلاقات الموثقة (${strings.formatNumber(
                  connectedSurahSummary.totalDistinct
                )} سورة) • البصائر • خريطة الآيات (${strings.formatNumber(
                  intro.roadmap.length
                )})`
              : `🔗 Authenticated Surah Map (${connectedSurahSummary.totalDistinct} Surahs) • Insights • ${intro.roadmap.length} Sections`}
          </span>
          <span
            style={{
              display: "inline-block",
              transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 160ms ease",
              flexShrink: 0,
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
          {/* Main Sub-Tabs */}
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

          {/* ============================================================== */}
          {/* TAB 1: FULL MULTI-LAYERED AUTHENTICATED SURAH RELATIONSHIP MAP */}
          {/* ============================================================== */}
          {activeTab === "connections" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              {/* Interactive 3-Ring Radial Constellation Mandala */}
              <SurahRelationConstellation
                centerSurahId={surahId}
                centerNameAr={surahInfo.nameArabic}
                centerNameEn={strings.surahName(surahInfo)}
                totalConnectedCount={connectedSurahSummary.totalDistinct}
                nodes={constellationNodes}
                isArabic={isAr}
                colors={colors}
                onJumpToSurah={(targetSid, targetAy) =>
                  jumpToTargetVerse(targetSid, targetAy ?? 1)
                }
              />

              {/* Visual Connected-Surahs Atlas Strip */}
              {connectedSurahSummary.atlasItems.length > 0 && (
                <div
                  style={{
                    padding: "9px 11px",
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
                      marginBottom: 7,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11.8,
                        fontWeight: 800,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? `🌐 أطلس السور المرتبطة بـ ${strings.surahName(
                            surahInfo
                          )} في المصادر المعتمدة (${strings.formatNumber(
                            connectedSurahSummary.totalDistinct
                          )} سورة):`
                        : `🌐 Connected Surahs Atlas across Authenticated Sources (${connectedSurahSummary.totalDistinct} Surahs):`}
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 5,
                      maxHeight: 118,
                      overflowY: "auto",
                      paddingBottom: 2,
                    }}
                  >
                    {connectedSurahSummary.atlasItems.map((item) => {
                      const target = quranRepo.getSurah(item.sid);
                      const isGold =
                        item.badgeKind === "prophetic" ||
                        item.badgeKind === "sister";
                      const isEmerald = item.badgeKind === "citation";
                      return (
                        <button
                          key={item.sid}
                          type="button"
                          onClick={() => onNavigateToSurah(item.sid)}
                          title={
                            isAr
                              ? `انتقل إلى ${strings.surahName(target)} (${
                                  item.noteAr
                                })`
                              : `Open ${strings.surahName(target)} (${
                                  item.noteEn
                                })`
                          }
                          style={{
                            padding: "3px 8px",
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            border: `1px solid ${
                              isGold
                                ? `${colors.accentGold}88`
                                : isEmerald
                                  ? `${colors.accentEmerald}77`
                                  : colors.pillBorder
                            }`,
                            background: isGold
                              ? `${colors.accentGold}18`
                              : isEmerald
                                ? `${colors.accentEmerald}16`
                                : colors.pillBackground,
                            color: isGold
                              ? colors.accentGold
                              : isEmerald
                                ? colors.accentEmerald
                                : colors.textPrimary,
                          }}
                        >
                          {strings.formatNumber(item.sid)}.{" "}
                          {strings.surahName(target)} ·{" "}
                          <span style={{ opacity: 0.85, fontWeight: 600 }}>
                            {isAr ? item.noteAr : item.noteEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Relationship Layer Filter Chips */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  overflowX: "auto",
                  paddingBottom: 3,
                }}
              >
                {relationLayerChips
                  .filter((c) => c.show)
                  .map((chip) => {
                    const active = relationFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setRelationFilter(chip.id)}
                        style={{
                          flex: "0 0 auto",
                          padding: "4px 10px",
                          borderRadius: 999,
                          border: `1px solid ${
                            active ? colors.accentGold : colors.pillBorder
                          }`,
                          background: active
                            ? `${colors.accentGold}24`
                            : colors.pillBackground,
                          color: active
                            ? colors.accentGold
                            : colors.textSubtle,
                          fontSize: 11.2,
                          fontWeight: active ? 800 : 600,
                          cursor: "pointer",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
              </div>

              {/* LAYER 1: PROPHETIC & CANONICAL SURAH CLUSTERS */}
              {(relationFilter === "all" || relationFilter === "clusters") &&
                (division || clusters.length > 0) && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: 11,
                      border: `1.5px solid ${colors.accentGold}66`,
                      background: colors.isDark
                        ? "rgba(217, 164, 65, 0.08)"
                        : "rgba(217, 164, 65, 0.05)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 9,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12.2,
                        fontWeight: 800,
                        color: colors.accentGold,
                      }}
                    >
                      {isAr
                        ? "🕌 المجموعات القرآنية والاقترانات النبوية الثابتة:"
                        : "🕌 Authenticated Prophetic Pairings & Canonical Surah Clusters:"}
                    </div>

                    {division && (
                      <div
                        style={{
                          padding: "8px 10px",
                          borderRadius: 9,
                          background: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                        }}
                      >
                        <div
                          style={{
                            fontSize: 12.2,
                            fontWeight: 800,
                            color: colors.textPrimary,
                            marginBottom: 3,
                          }}
                        >
                          {isAr
                            ? `• قسمها في المصحف: ${division.nameAr}`
                            : `• Canonical Mushaf Division: ${division.nameEn}`}
                        </div>
                        <div
                          style={{
                            fontSize: 11.2,
                            color: colors.textSubtle,
                            fontWeight: 600,
                          }}
                        >
                          📚 {isAr ? division.sourceAr : division.sourceEn}
                        </div>
                      </div>
                    )}

                    {clusters.map((cl) => (
                      <div
                        key={cl.id}
                        style={{
                          padding: "9px 10px",
                          borderRadius: 9,
                          background: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12.6,
                              fontWeight: 800,
                              color: colors.accentGold,
                            }}
                          >
                            ★ {isAr ? cl.titleAr : cl.titleEn}
                          </span>
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: 999,
                              fontSize: 10.4,
                              fontWeight: 700,
                              background: colors.pillBackground,
                              border: `1px solid ${colors.pillBorder}`,
                              color: colors.textSubtle,
                            }}
                          >
                            {cl.kind === "prophetic_pair"
                              ? isAr
                                ? "حديث صحيح"
                                : "Sahih Hadith"
                              : cl.kind === "sunnah_recitation"
                                ? isAr
                                  ? "سنة القراءة النبوية"
                                  : "Prophetic Sunnah"
                                : isAr
                                  ? "مجموعة قرآنية مأثورة"
                                  : "Canonical Cluster"}
                          </span>
                        </div>

                        <div
                          style={{
                            fontSize: 12.6,
                            lineHeight: isAr ? 1.72 : 1.58,
                            color: colors.textPrimary,
                          }}
                        >
                          {isAr ? cl.descriptionAr : cl.descriptionEn}
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 5,
                            flexWrap: "wrap",
                          }}
                        >
                          {cl.memberSurahs.map((mSid) => {
                            const mInfo = quranRepo.getSurah(mSid);
                            const isSelf = mSid === surahId;
                            return (
                              <button
                                key={mSid}
                                type="button"
                                disabled={isSelf}
                                onClick={() => {
                                  if (!isSelf) onNavigateToSurah(mSid);
                                }}
                                style={{
                                  padding: "3px 9px",
                                  borderRadius: 999,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  cursor: isSelf ? "default" : "pointer",
                                  border: `1px solid ${
                                    isSelf
                                      ? colors.accentGold
                                      : colors.accentEmerald
                                  }`,
                                  background: isSelf
                                    ? `${colors.accentGold}22`
                                    : `${colors.accentEmerald}15`,
                                  color: isSelf
                                    ? colors.accentGold
                                    : colors.accentEmerald,
                                }}
                              >
                                {strings.formatNumber(mSid)}.{" "}
                                {strings.surahName(mInfo)}
                                {isSelf ? "" : " ↵"}
                              </button>
                            );
                          })}
                        </div>

                        <div
                          style={{
                            fontSize: 11,
                            color: colors.textSubtle,
                            fontWeight: 600,
                          }}
                        >
                          📚 {isAr ? cl.sourceAr : cl.sourceEn}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              {/* LAYER 2: INTERNAL OPENING-TO-CLOSING SYMMETRY & SEQUENTIAL MUNASABAT */}
              {(relationFilter === "all" || relationFilter === "symmetry") && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  {symmetry && (
                    <div
                      style={{
                        padding: "10px 12px",
                        borderRadius: 11,
                        border: `1px solid ${colors.accentEmerald}55`,
                        background: colors.isDark
                          ? "rgba(16, 185, 129, 0.06)"
                          : "rgba(16, 185, 129, 0.04)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          flexWrap: "wrap",
                          marginBottom: 6,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12.2,
                            fontWeight: 800,
                            color: colors.accentEmerald,
                          }}
                        >
                          {isAr
                            ? "🔄 تناسب فاتحة السورة وخاتمتها (الوحدة البنائية):"
                            : "🔄 Internal Opening-to-Closing Symmetry:"}
                        </span>
                        <div style={{ display: "flex", gap: 5 }}>
                          <button
                            type="button"
                            onClick={() => onJumpToAyah(symmetry.openingFrom)}
                            style={{
                              padding: "2px 8px",
                              borderRadius: 999,
                              border: `1px solid ${colors.pillBorder}`,
                              background: colors.pillBackground,
                              color: colors.accentEmerald,
                              fontSize: 10.8,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {isAr
                              ? `المطلع (${symmetry.openingFrom}–${symmetry.openingTo}) ↵`
                              : `Opening (${symmetry.openingFrom}–${symmetry.openingTo}) ↵`}
                          </button>
                          {symmetry.closingFrom !== symmetry.openingFrom && (
                            <button
                              type="button"
                              onClick={() => onJumpToAyah(symmetry.closingFrom)}
                              style={{
                                padding: "2px 8px",
                                borderRadius: 999,
                                border: `1px solid ${colors.pillBorder}`,
                                background: colors.pillBackground,
                                color: colors.accentEmerald,
                                fontSize: 10.8,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {isAr
                                ? `الختام (${symmetry.closingFrom}–${symmetry.closingTo}) ↵`
                                : `Closing (${symmetry.closingFrom}–${symmetry.closingTo}) ↵`}
                            </button>
                          )}
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 12.7,
                          lineHeight: isAr ? 1.74 : 1.6,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr ? symmetry.synthesisAr : symmetry.synthesisEn}
                      </div>
                      <div
                        style={{
                          marginTop: 5,
                          fontSize: 10.9,
                          color: colors.textSubtle,
                          fontWeight: 600,
                        }}
                      >
                        📚 {isAr ? symmetry.sourceAr : symmetry.sourceEn}
                      </div>
                    </div>
                  )}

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
                              ? `⤴ اتصالها بما قبلها (${strings.surahName(
                                  prevSurah
                                )})`
                              : `⤴ Connection to Preceding Surah (${strings.surahName(
                                  prevSurah
                                )})`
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
                              ? `⤵ تمهيدها لما بعدها (${strings.surahName(
                                  nextSurah
                                )})`
                              : `⤵ Handoff to Following Surah (${strings.surahName(
                                  nextSurah
                                )})`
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
                </div>
              )}

              {/* LAYER 3: CLASSICAL SISTER & COMPLEMENTARY SURAHS */}
              {(relationFilter === "all" || relationFilter === "sisters") &&
                sisterSurahs.length > 0 && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: 11,
                      border: `1px solid ${colors.accentGold}55`,
                      background: colors.isDark
                        ? "rgba(217, 164, 65, 0.05)"
                        : "rgba(217, 164, 65, 0.035)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12.2,
                        fontWeight: 800,
                        color: colors.accentGold,
                        marginBottom: 8,
                      }}
                    >
                      {isAr
                        ? `⚖️ السور الشقيقة والتناسب الكلي عند المفسرين (${strings.formatNumber(
                            sisterSurahs.length
                          )}):`
                        : `⚖️ Classical Sister & Complementary Surahs (${sisterSurahs.length}):`}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {sisterSurahs.map((s) => {
                        const target = quranRepo.getSurah(s.surahId);
                        return (
                          <div
                            key={s.surahId}
                            style={{
                              padding: "8px 10px",
                              borderRadius: 9,
                              background: colors.cardSurface,
                              border: `1px solid ${colors.cardBorder}`,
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
                                fontSize: 12.5,
                                lineHeight: isAr ? 1.7 : 1.56,
                                color: colors.textPrimary,
                              }}
                            >
                              {isAr ? s.relationAr : s.relationEn}
                            </div>
                            {(s.sourceAr || s.sourceEn) && (
                              <div
                                style={{
                                  fontSize: 10.8,
                                  color: colors.textSubtle,
                                  fontWeight: 600,
                                }}
                              >
                                📚 {isAr ? s.sourceAr : s.sourceEn}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* LAYER 4: EMPIRICAL TAFSIR AL-QUR'AN BI-L-QUR'AN CITATION NETWORK */}
              {(relationFilter === "all" || relationFilter === "citations") &&
                citationLinks.length > 0 && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: 11,
                      border: `1px solid ${colors.accentEmerald}55`,
                      background: colors.isDark
                        ? "rgba(16, 185, 129, 0.05)"
                        : "rgba(16, 185, 129, 0.03)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12.2,
                        fontWeight: 800,
                        color: colors.accentEmerald,
                        marginBottom: 4,
                      }}
                    >
                      {isAr
                        ? `📖 شبكة «تفسير القرآن بالقرآن» الموثقة مع بقية السور (${strings.formatNumber(
                            citationLinks.length
                          )} سورة):`
                        : `📖 Empirical 'Explaining Qur'an by Qur'an' Citation Network (${citationLinks.length} Surahs):`}
                    </div>
                    <div
                      style={{
                        fontSize: 11.4,
                        color: colors.textSubtle,
                        marginBottom: 8,
                        lineHeight: 1.55,
                      }}
                    >
                      {isAr
                        ? "إحالات الآيات الصريحة والمقتبسة في تيسير الكريم الرحمن للسعدي، والمختصر في التفسير، والتفسير الميسر، والقرآن تدبر وعمل — اضغط على أي سورة لعرض مواضع الارتباط آيةً بآية:"
                        : "Verified verse-to-verse scholarly citations extracted from Tafsir As-Sa'di, Al-Mukhtasar, Al-Muyassar, and Tadabbur wa 'Amal — tap any Surah to inspect exact linked verse pairs:"}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 7,
                      }}
                    >
                      {visibleCitations.map((bridge) => {
                        const target = quranRepo.getSurah(bridge.surahId);
                        const open = Boolean(
                          expandedCitationSurahs[bridge.surahId]
                        );
                        return (
                          <div
                            key={bridge.surahId}
                            style={{
                              borderRadius: 9,
                              border: `1px solid ${colors.cardBorder}`,
                              background: colors.cardSurface,
                              overflow: "hidden",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCitationSurahs((prev) => ({
                                  ...prev,
                                  [bridge.surahId]: !prev[bridge.surahId],
                                }))
                              }
                              style={{
                                width: "100%",
                                padding: "8px 10px",
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                color: colors.textPrimary,
                              }}
                            >
                              <span
                                style={{
                                  fontWeight: 800,
                                  fontSize: 12.5,
                                }}
                              >
                                {strings.formatNumber(bridge.surahId)}.{" "}
                                {strings.surahName(target)}
                              </span>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                }}
                              >
                                <span
                                  style={{
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: `${colors.accentEmerald}18`,
                                    border: `1px solid ${colors.accentEmerald}55`,
                                    color: colors.accentEmerald,
                                    fontSize: 11,
                                    fontWeight: 700,
                                  }}
                                >
                                  {isAr
                                    ? `${strings.formatNumber(
                                        bridge.pairCount
                                      )} ${
                                        bridge.pairCount === 1
                                          ? "موضع تفسيري"
                                          : "مواضع تفسيرية"
                                      }`
                                    : `${bridge.pairCount} linked ${
                                        bridge.pairCount === 1
                                          ? "pair"
                                          : "pairs"
                                      }`}
                                </span>
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    color: colors.textSubtle,
                                    transform: open
                                      ? "rotate(180deg)"
                                      : "rotate(0deg)",
                                    transition: "transform 150ms ease",
                                  }}
                                >
                                  ▾
                                </span>
                              </span>
                            </button>

                            {open && (
                              <div
                                style={{
                                  borderTop: `1px solid ${colors.cardBorder}`,
                                  padding: "8px 10px",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 7,
                                }}
                              >
                                {bridge.pairs.map((p, pIdx) => {
                                  const pairKey = `${surahId}:${p.fromAyah}-${bridge.surahId}:${p.targetAyah}-${pIdx}`;
                                  const peeked = Boolean(
                                    peekedCitationPairs[pairKey]
                                  );
                                  return (
                                    <div
                                      key={pairKey}
                                      style={{
                                        padding: "7px 9px",
                                        borderRadius: 8,
                                        background: colors.isDark
                                          ? "rgba(255, 255, 255, 0.025)"
                                          : "rgba(0, 0, 0, 0.018)",
                                        border: `1px solid ${colors.cardBorder}`,
                                      }}
                                    >
                                      <div
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          gap: 6,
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
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onJumpToAyah(p.fromAyah)
                                            }
                                            style={{
                                              padding: "2px 7px",
                                              borderRadius: 6,
                                              border: `1px solid ${colors.pillBorder}`,
                                              background: colors.pillBackground,
                                              color: colors.textPrimary,
                                              fontSize: 11.4,
                                              fontWeight: 800,
                                              cursor: "pointer",
                                            }}
                                          >
                                            {surahId}:{p.fromAyah}
                                          </button>
                                          <span
                                            style={{
                                              color: colors.accentGold,
                                              fontWeight: 800,
                                            }}
                                          >
                                            ↔
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              jumpToTargetVerse(
                                                bridge.surahId,
                                                p.targetAyah
                                              )
                                            }
                                            style={{
                                              padding: "2px 8px",
                                              borderRadius: 6,
                                              border: `1px solid ${colors.accentEmerald}`,
                                              background: `${colors.accentEmerald}18`,
                                              color: colors.accentEmerald,
                                              fontSize: 11.4,
                                              fontWeight: 800,
                                              cursor: "pointer",
                                            }}
                                          >
                                            {strings.surahName(target)} (
                                            {bridge.surahId}:{p.targetAyah}) ↵
                                          </button>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPeekedCitationPairs((prev) => ({
                                              ...prev,
                                              [pairKey]: !prev[pairKey],
                                            }))
                                          }
                                          style={{
                                            padding: "2px 8px",
                                            borderRadius: 999,
                                            border: `1px solid ${colors.pillBorder}`,
                                            background: colors.pillBackground,
                                            color: colors.textSubtle,
                                            fontSize: 10.6,
                                            fontWeight: 700,
                                            cursor: "pointer",
                                          }}
                                        >
                                          {peeked
                                            ? isAr
                                              ? "إخفاء النص"
                                              : "Hide Text"
                                            : isAr
                                              ? "معاينة الآيتين"
                                              : "Peek Verses"}
                                        </button>
                                      </div>

                                      <div
                                        style={{
                                          marginTop: 4,
                                          fontSize: 10.9,
                                          color: colors.textSubtle,
                                          fontWeight: 600,
                                        }}
                                      >
                                        📚{" "}
                                        {isAr
                                          ? p.sourceBookAr
                                          : p.sourceBookEn}
                                      </div>

                                      {peeked && (
                                        <div
                                          dir="rtl"
                                          style={{
                                            marginTop: 7,
                                            padding: "7px 9px",
                                            borderRadius: 7,
                                            background: colors.cardSurface,
                                            border: `1px solid ${colors.cardBorder}`,
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: 6,
                                            textAlign: "right",
                                          }}
                                        >
                                          <div
                                            style={{
                                              fontFamily:
                                                '"QuranUthmani", "Amiri Quran", serif',
                                              fontSize: 16.5,
                                              lineHeight: 1.75,
                                              color: colors.textPrimary,
                                            }}
                                          >
                                            <span
                                              style={{
                                                fontSize: 11.5,
                                                fontFamily: "sans-serif",
                                                color: colors.accentGold,
                                                fontWeight: 800,
                                                marginInlineEnd: 6,
                                              }}
                                            >
                                              [{surahId}:{p.fromAyah}]
                                            </span>
                                            {getVerseUthmani(
                                              surahId,
                                              p.fromAyah
                                            )}
                                          </div>
                                          <div
                                            style={{
                                              borderTop: `1px dashed ${colors.cardBorder}`,
                                              paddingTop: 5,
                                              fontFamily:
                                                '"QuranUthmani", "Amiri Quran", serif',
                                              fontSize: 16.5,
                                              lineHeight: 1.75,
                                              color: colors.textPrimary,
                                            }}
                                          >
                                            <span
                                              style={{
                                                fontSize: 11.5,
                                                fontFamily: "sans-serif",
                                                color: colors.accentEmerald,
                                                fontWeight: 800,
                                                marginInlineEnd: 6,
                                              }}
                                            >
                                              [{bridge.surahId}:{p.targetAyah}]
                                            </span>
                                            {getVerseUthmani(
                                              bridge.surahId,
                                              p.targetAyah
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {citationLinks.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setShowAllCitations((prev) => !prev)}
                        style={{
                          marginTop: 8,
                          width: "100%",
                          padding: "7px 10px",
                          borderRadius: 9,
                          border: `1px solid ${colors.accentEmerald}66`,
                          background: `${colors.accentEmerald}14`,
                          color: colors.accentEmerald,
                          fontSize: 11.8,
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        {showAllCitations
                          ? isAr
                            ? "طيّ القائمة المطولة ▴"
                            : "Collapse Full Citation List ▴"
                          : isAr
                            ? `عرض جميع السور المرتبطة بالتفسير (${strings.formatNumber(
                                citationLinks.length
                              )} سورة كاملة) ▾`
                            : `Show All ${citationLinks.length} Cited Surahs ▾`}
                      </button>
                    )}
                  </div>
                )}

              {/* LAYER 5: AL-TAFSIR AL-MAWDU'I CROSS-SURAH TOPICAL PARALLELS */}
              {(relationFilter === "all" || relationFilter === "thematic") &&
                thematicLinks.length > 0 && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: 11,
                      border: `1px solid ${colors.cardBorder}`,
                      background: colors.isDark
                        ? "rgba(255, 255, 255, 0.02)"
                        : "rgba(0, 0, 0, 0.014)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12.2,
                        fontWeight: 800,
                        color: colors.textPrimary,
                        marginBottom: 4,
                      }}
                    >
                      {isAr
                        ? `🧭 خريطة النظائر الموضوعية في «التفسير الموضوعي» (${strings.formatNumber(
                            thematicLinks.length
                          )} سورة):`
                        : `🧭 Parallel Topical Passages in Al-Tafsir al-Mawdu'i (${thematicLinks.length} Surahs):`}
                    </div>
                    <div
                      style={{
                        fontSize: 11.3,
                        color: colors.textSubtle,
                        marginBottom: 8,
                      }}
                    >
                      {isAr
                        ? "سور تشارك هذه السورة في نفس القضايا والمقاطع الموضوعية الموثقة — اضغط لعرض المقاطع المتناظرة والانتقال إليها:"
                        : "Surahs sharing verified topical passages with this Surah — tap to view and jump directly to parallel sections:"}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 7,
                      }}
                    >
                      {visibleThematic.map((th) => {
                        const target = quranRepo.getSurah(th.surahId);
                        const open = Boolean(
                          expandedThematicSurahs[th.surahId]
                        );
                        return (
                          <div
                            key={th.surahId}
                            style={{
                              borderRadius: 9,
                              border: `1px solid ${colors.cardBorder}`,
                              background: colors.cardSurface,
                              overflow: "hidden",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedThematicSurahs((prev) => ({
                                  ...prev,
                                  [th.surahId]: !prev[th.surahId],
                                }))
                              }
                              style={{
                                width: "100%",
                                padding: "8px 10px",
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                color: colors.textPrimary,
                              }}
                            >
                              <span
                                style={{
                                  fontWeight: 800,
                                  fontSize: 12.4,
                                }}
                              >
                                {strings.formatNumber(th.surahId)}.{" "}
                                {strings.surahName(target)}
                              </span>
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                }}
                              >
                                <span
                                  style={{
                                    padding: "2px 8px",
                                    borderRadius: 999,
                                    background: colors.pillBackground,
                                    border: `1px solid ${colors.pillBorder}`,
                                    color: colors.textSubtle,
                                    fontSize: 10.9,
                                    fontWeight: 700,
                                  }}
                                >
                                  {isAr
                                    ? `${strings.formatNumber(
                                        th.sharedCategoryCount
                                      )} محاور مشتركة`
                                    : `${th.sharedCategoryCount} shared axes`}
                                </span>
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    color: colors.textSubtle,
                                    transform: open
                                      ? "rotate(180deg)"
                                      : "rotate(0deg)",
                                    transition: "transform 150ms ease",
                                  }}
                                >
                                  ▾
                                </span>
                              </span>
                            </button>

                            <div
                              style={{
                                padding: "0 10px 8px",
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 4,
                              }}
                            >
                              {th.sharedCategoriesAr.map((cat) => (
                                <span
                                  key={cat}
                                  dir="rtl"
                                  style={{
                                    padding: "2px 7px",
                                    borderRadius: 999,
                                    fontSize: 10.6,
                                    background: colors.pillBackground,
                                    border: `1px solid ${colors.pillBorder}`,
                                    color: colors.textSubtle,
                                  }}
                                >
                                  {cat}
                                </span>
                              ))}
                            </div>

                            {open && (
                              <div
                                style={{
                                  borderTop: `1px solid ${colors.cardBorder}`,
                                  padding: "8px 10px",
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 6,
                                }}
                              >
                                {th.anchors.map((anc, aIdx) => (
                                  <div
                                    key={aIdx}
                                    style={{
                                      padding: "7px 9px",
                                      borderRadius: 8,
                                      border: `1px solid ${colors.cardBorder}`,
                                      background: colors.isDark
                                        ? "rgba(255, 255, 255, 0.02)"
                                        : "rgba(0, 0, 0, 0.015)",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 5,
                                    }}
                                  >
                                    <div
                                      dir="rtl"
                                      style={{
                                        fontSize: 11.4,
                                        fontWeight: 700,
                                        color: colors.accentGold,
                                      }}
                                    >
                                      • {anc.categoryAr}
                                    </div>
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
                                        onClick={() =>
                                          onJumpToAyah(anc.myFrom)
                                        }
                                        style={{
                                          padding: "3px 8px",
                                          borderRadius: 7,
                                          border: `1px solid ${colors.pillBorder}`,
                                          background: colors.pillBackground,
                                          color: colors.textPrimary,
                                          fontSize: 11,
                                          fontWeight: 700,
                                          cursor: "pointer",
                                          textAlign: "right",
                                        }}
                                      >
                                        {anc.myTopicAr
                                          ? `${anc.myTopicAr} (${anc.myFrom}–${anc.myTo})`
                                          : `${surahId}:${anc.myFrom}–${anc.myTo}`}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          jumpToTargetVerse(
                                            th.surahId,
                                            anc.targetFrom
                                          )
                                        }
                                        style={{
                                          padding: "3px 9px",
                                          borderRadius: 7,
                                          border: `1px solid ${colors.accentEmerald}`,
                                          background: `${colors.accentEmerald}16`,
                                          color: colors.accentEmerald,
                                          fontSize: 11,
                                          fontWeight: 700,
                                          cursor: "pointer",
                                          textAlign: "right",
                                        }}
                                      >
                                        {strings.surahName(target)} (
                                        {anc.targetFrom}–{anc.targetTo}
                                        {anc.targetTopicAr
                                          ? ` • ${anc.targetTopicAr.slice(0, 34)}`
                                          : ""}
                                        ) ↵
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {thematicLinks.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setShowAllThematic((prev) => !prev)}
                        style={{
                          marginTop: 8,
                          width: "100%",
                          padding: "7px 10px",
                          borderRadius: 9,
                          border: `1px solid ${colors.pillBorder}`,
                          background: colors.pillBackground,
                          color: colors.textPrimary,
                          fontSize: 11.8,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {showAllThematic
                          ? isAr
                            ? "طيّ القائمة ▴"
                            : "Collapse List ▴"
                          : isAr
                            ? `عرض جميع النظائر الموضوعية (${strings.formatNumber(
                                thematicLinks.length
                              )} سورة) ▾`
                            : `Show All ${thematicLinks.length} Thematic Parallels ▾`}
                      </button>
                    )}
                  </div>
                )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: EXPANDED INSIGHTS, SCHOLARLY TADABBUR & SEMANTIC ANATOMY */}
          {/* ============================================================== */}
          {activeTab === "insights" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <p
                style={{
                  margin: 0,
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
                      ? "★ المرتكزات الكلية والمحاور الرئيسة للسورة:"
                      : "★ Core Pillars & Foundational Axes:"}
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

              {/* Distilled Scholarly Reflections from Al-Qur'an Tadabbur wa 'Amal */}
              {scholarlyReflections.length > 0 && (
                <div
                  dir="rtl"
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    border: `1px solid ${colors.accentEmerald}4d`,
                    background: colors.isDark
                      ? "rgba(16, 185, 129, 0.05)"
                      : "rgba(16, 185, 129, 0.03)",
                    textAlign: "right",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12.2,
                      fontWeight: 800,
                      color: colors.accentEmerald,
                      marginBottom: 8,
                    }}
                  >
                    {isAr
                      ? `📖 وقفات تدبرية مختارة لأئمة التفسير في السورة (${strings.formatNumber(
                          scholarlyReflections.length
                        )}):`
                      : `📖 Selected Classical Scholarly Reflections (Al-Qur'an Tadabbur wa 'Amal — ${scholarlyReflections.length}):`}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 9,
                    }}
                  >
                    {visibleReflections.map((ref, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "8px 10px",
                          borderRadius: 9,
                          background: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                        }}
                      >
                        {ref.quote && (
                          <div
                            style={{
                              fontFamily:
                                '"QuranUthmani", "Amiri Quran", serif',
                              fontSize: 15.5,
                              lineHeight: 1.7,
                              color: colors.accentGold,
                              marginBottom: 4,
                            }}
                          >
                            {ref.quote}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 12.9,
                            lineHeight: 1.76,
                            color: colors.textPrimary,
                          }}
                        >
                          {ref.text}{" "}
                          {ref.scholar && (
                            <span
                              style={{
                                fontSize: 11.2,
                                fontWeight: 800,
                                color: colors.accentEmerald,
                              }}
                            >
                              [{ref.scholar}]
                            </span>
                          )}
                        </div>
                        {ref.question && (
                          <div
                            style={{
                              marginTop: 5,
                              fontSize: 11.8,
                              color: colors.textSubtle,
                              lineHeight: 1.6,
                            }}
                          >
                            <strong style={{ color: colors.accentGold }}>
                              💭 للتفكر:{" "}
                            </strong>
                            {ref.question}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {scholarlyReflections.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllReflections((prev) => !prev)}
                      style={{
                        marginTop: 8,
                        width: "100%",
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: `1px solid ${colors.accentEmerald}55`,
                        background: `${colors.accentEmerald}14`,
                        color: colors.accentEmerald,
                        fontSize: 11.6,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {showAllReflections
                        ? "طيّ الوقفات الإضافية ▴"
                        : `عرض جميع الوقفات التدبرية المختارة (${strings.formatNumber(
                            scholarlyReflections.length
                          )}) ▾`}
                    </button>
                  )}
                </div>
              )}

              {/* Practical Directives across the Surah */}
              {practicalDirectives.length > 0 && (
                <div
                  dir="rtl"
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    border: `1px solid ${colors.cardBorder}`,
                    background: colors.isDark
                      ? "rgba(255, 255, 255, 0.02)"
                      : "rgba(0, 0, 0, 0.015)",
                    textAlign: "right",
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
                    🎯 هدايات وتوجيهات عملية من السورة (القرآن تدبر وعمل):
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 5,
                    }}
                  >
                    {practicalDirectives.map((dir, dIdx) => (
                      <div
                        key={dIdx}
                        style={{
                          fontSize: 12.6,
                          lineHeight: 1.7,
                          color: colors.textPrimary,
                        }}
                      >
                        • {dir}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Complete Macro-Group Coverage Breakdown */}
              {intro.topMacroGroups.length > 0 && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 11,
                    border: `1px solid ${colors.cardBorder}`,
                    background: colors.cardSurface,
                  }}
                >
                  <div
                    style={{
                      fontSize: 11.8,
                      fontWeight: 800,
                      color: colors.textSubtle,
                      marginBottom: 7,
                    }}
                  >
                    {isAr
                      ? "📊 البنية الموضوعية للجذور القرآنية في السورة:"
                      : "📊 Qur'anic Root Macro-Axis Coverage in This Surah:"}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                    }}
                  >
                    {intro.topMacroGroups.map((g) => (
                      <span
                        key={g.groupEn}
                        style={{
                          padding: "3px 9px",
                          borderRadius: 999,
                          background: colors.pillBackground,
                          border: `1px solid ${colors.pillBorder}`,
                          fontSize: 11.1,
                          fontWeight: 700,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr ? g.groupAr : g.groupEn}:{" "}
                        <strong style={{ color: colors.accentEmerald }}>
                          {strings.formatNumber(g.coveragePct)}%
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Uncapped Thematic Semantic Families */}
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
                    {isAr
                      ? `الحقول الدلالية (${strings.formatNumber(
                          intro.topFamilies.length
                        )}):`
                      : `Semantic Fields (${intro.topFamilies.length}):`}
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
                      {isAr ? fam.nameAr : fam.nameEn} (
                      {strings.formatNumber(fam.count)})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: FULL UNCAPPED SECTION ROADMAP (ALL 1,231 TOPICAL UNITS) */}
          {/* ============================================================== */}
          {activeTab === "roadmap" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 7,
              }}
            >
              {intro.roadmap.length > 10 && (
                <input
                  type="search"
                  value={roadmapQuery}
                  onChange={(e) => setRoadmapQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? `ابحث في مقاطع السورة الكاملة (${strings.formatNumber(
                          intro.roadmap.length
                        )} مقطعاً)...`
                      : `Filter all ${intro.roadmap.length} sections by topic or verse...`
                  }
                  style={{
                    width: "100%",
                    padding: "7px 11px",
                    borderRadius: 9,
                    border: `1px solid ${colors.pillBorder}`,
                    background: colors.pillBackground,
                    color: colors.textPrimary,
                    fontSize: 12.2,
                    outline: "none",
                  }}
                />
              )}

              {visibleRoadmap.map((item, idx) => (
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
                      ? `آية ${strings.formatNumber(
                          item.from
                        )}–${strings.formatNumber(item.to)} ↵`
                      : `Ayah ${item.from}–${item.to} ↵`}
                  </span>
                </button>
              ))}

              {!trimmedRoadmapQuery && filteredRoadmap.length > 20 && (
                <button
                  type="button"
                  onClick={() => setShowAllRoadmap((prev) => !prev)}
                  style={{
                    marginTop: 4,
                    width: "100%",
                    padding: "8px 11px",
                    borderRadius: 9,
                    border: `1px solid ${colors.accentEmerald}66`,
                    background: `${colors.accentEmerald}14`,
                    color: colors.accentEmerald,
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {showAllRoadmap
                    ? isAr
                      ? "طيّ القائمة إلى أول 20 مقطعاً ▴"
                      : "Show First 20 Sections ▴"
                    : isAr
                      ? `عرض جميع مقاطع السورة الكاملة (${strings.formatNumber(
                          filteredRoadmap.length
                        )} مقطعاً) ▾`
                      : `Show All ${filteredRoadmap.length} Sections in Full ▾`}
                </button>
              )}
            </div>
          )}

          {/* Scholarly Attribution Footer */}
          <div
            style={{
              marginTop: 11,
              paddingTop: 8,
              borderTop: `1px dashed ${colors.cardBorder}`,
              fontSize: 11,
              lineHeight: 1.6,
              color: colors.textSubtle,
            }}
          >
            {isAr
              ? "📚 المصادر المعتمدة (بلا اجتهاد ظني): الصحيحان والسنن • الإتقان وتناسق الدرر للسيوطي • نظم الدرر للبقاعي • تفسير ابن كثير والسعدي • المختصر في التفسير • القرآن تدبر وعمل • التفسير الموضوعي"
              : "📚 Authenticated Sources Only (Zero Speculation): Sahih Bukhari & Muslim • Al-Itqan & Tanasuq al-Durar (Al-Suyuti) • Nazm al-Durar (Al-Biqa'i) • Ibn Kathir • As-Sa'di • Al-Mukhtasar • Tadabbur wa 'Amal • Al-Tafsir al-Mawdu'i"}
          </div>
        </div>
      )}
    </section>
  );
};
