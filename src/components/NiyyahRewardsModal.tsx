import React, { useEffect, useMemo, useState } from "react";
import type { ThemeColors } from "../data/themes";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { RubElHizbIcon } from "./AppIcons";
import { UiIcon } from "./UiIcons";
import type { AppStrings } from "../data/strings";
import { studyRepo } from "../data/studyRepository";
import {
  detectContextualRewards,
  getSavedNiyyahIds,
  markNiyyahRenewedToday,
  NIYYAH_FOUNDATION_HADITH,
  NIYYAH_INTENTIONS,
  saveNiyyahIds,
  type SpecialQuranReward,
} from "../data/niyyahRewardsData";

export interface NiyyahSessionPillProps {
  surahId: number;
  currentPage: number;
  activePages: number[];
  renewedInSession: boolean;
  strings: AppStrings;
  colors: ThemeColors;
  onOpen: () => void;
  embedded?: boolean;
}

export const NiyyahSessionPill: React.FC<NiyyahSessionPillProps> = ({
  surahId,
  currentPage,
  activePages,
  renewedInSession,
  strings,
  colors,
  onOpen,
  embedded = false,
}) => {
  const isAr = strings.isArabic;
  const { matchedRewards } = useMemo(
    () =>
      detectContextualRewards({
        surahId,
        activePages,
        currentPage,
      }),
    [surahId, activePages, currentPage]
  );

  const rewardCount = matchedRewards.length;

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      style={{
        display: "flex",
        justifyContent: "center",
        margin: embedded ? 0 : "6px auto 10px",
        maxWidth: embedded ? "100%" : 620,
        padding: embedded ? 0 : "0 10px",
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "8px 13px",
          borderRadius: 14,
          border: `1px solid ${
            renewedInSession
              ? `${colors.accentEmerald}66`
              : rewardCount > 0
              ? `${colors.accentGold}80`
              : colors.cardBorder
          }`,
          background: renewedInSession
            ? colors.isDark
              ? "rgba(16, 185, 129, 0.12)"
              : "rgba(16, 185, 129, 0.08)"
            : colors.cardSurface,
          color: colors.textPrimary,
          cursor: "pointer",
          boxShadow: colors.isDark
            ? "0 3px 12px rgba(0, 0, 0, 0.22)"
            : "0 2px 8px rgba(0, 0, 0, 0.05)",
          textAlign: isAr ? "right" : "left",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
            flexWrap: "wrap",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 24,
              height: 24,
              borderRadius: 999,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: renewedInSession
                ? colors.accentEmerald
                : `${colors.accentGold}24`,
              color: renewedInSession ? "#FFFFFF" : colors.accentGold,
              fontSize: 13,
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {renewedInSession ? <UiIcon name="check" size={12} /> : <RubElHizbIcon size={13} />}
          </span>

          <span
            style={{
              fontSize: 12.8,
              fontWeight: 700,
              color: colors.textPrimary,
            }}
          >
            {renewedInSession
              ? isAr
                ? "تم استحضار نوايا التلاوة والتدبر"
                : "Recitation Intentions Renewed"
              : isAr
              ? "جدّد نيتك وضاعف أجور القراءة"
              : "Renew Intentions & Recitation Rewards"}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexShrink: 0,
          }}
        >
          {rewardCount > 0 && (
            <span
              style={{
                padding: "3px 9px",
                borderRadius: 999,
                fontSize: 11.2,
                fontWeight: 700,
                background: colors.isDark
                  ? "rgba(217, 164, 65, 0.2)"
                  : "rgba(217, 164, 65, 0.16)",
                border: `1px solid ${colors.accentGold}88`,
                color: colors.accentGold,
                whiteSpace: "nowrap",
              }}
            >
              {isAr
                ? `${strings.formatNumber(rewardCount)} فضائل ثابتة`
                : `${strings.formatNumber(rewardCount)} authentic reward${
                    rewardCount > 1 ? "s" : ""
                  }`}
            </span>
          )}
          <span
            aria-hidden="true"
            style={{ fontSize: 12, color: colors.textSubtle }}
          >
            {isAr ? "◂" : "▸"}
          </span>
        </div>
      </button>
    </div>
  );
};

export interface NiyyahRewardsModalProps {
  isOpen: boolean;
  docked?: boolean;
  surahId: number;
  currentPage: number;
  activePages: number[];
  strings: AppStrings;
  colors: ThemeColors;
  onClose: () => void;
  onConfirmed: (selectedCount: number) => void;
  onJumpToVerse: (surahId: number, ayah: number) => void;
}

export const NiyyahRewardsModal: React.FC<NiyyahRewardsModalProps> = ({
  isOpen,
  docked = false,
  surahId,
  currentPage,
  activePages,
  strings,
  colors,
  onClose,
  onConfirmed,
  onJumpToVerse,
}) => {
  const isAr = strings.isArabic;
  const [activeTab, setActiveTab] = useState<"intentions" | "rewards">(
    "intentions"
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    getSavedNiyyahIds()
  );
  const [autoShowOnWird, setAutoShowOnWird] = useState<boolean>(() =>
    studyRepo.getAutoShowNiyyahOnWird()
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(getSavedNiyyahIds());
      setAutoShowOnWird(studyRepo.getAutoShowNiyyahOnWird());
    }
  }, [isOpen]);

  const { matchedRewards, otherRewards } = useMemo(
    () =>
      detectContextualRewards({
        surahId,
        activePages,
        currentPage,
      }),
    [surahId, activePages, currentPage]
  );

  if (!isOpen) return null;

  const selectedSet = new Set(selectedIds);

  const toggleIntention = (id: string) => {
    setSelectedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      const normalized =
        next.length > 0 ? next : NIYYAH_INTENTIONS.map((item) => item.id);
      saveNiyyahIds(normalized);
      return normalized;
    });
  };

  const selectAllIntentions = () => {
    const all = NIYYAH_INTENTIONS.map((i) => i.id);
    setSelectedIds(all);
    saveNiyyahIds(all);
  };

  const handleToggleAutoShow = () => {
    const next = !autoShowOnWird;
    setAutoShowOnWird(next);
    studyRepo.saveAutoShowNiyyahOnWird(next);
  };

  const handleConfirm = () => {
    saveNiyyahIds(selectedIds);
    markNiyyahRenewedToday();
    onConfirmed(selectedIds.length);
    onClose();
  };

  const renderRewardCard = (
    reward: SpecialQuranReward,
    isMatchedHere: boolean
  ) => (
    <div
      key={reward.id}
      style={{
        padding: "13px 14px",
        borderRadius: 13,
        border: `1.5px solid ${
          isMatchedHere ? colors.accentGold : colors.cardBorder
        }`,
        background: isMatchedHere
          ? colors.isDark
            ? "rgba(217, 164, 65, 0.11)"
            : "rgba(217, 164, 65, 0.08)"
          : colors.cardSurface,
        marginBottom: 10,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 6,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontWeight: FONT_WEIGHT.semibold, fontSize: 14, color: colors.textPrimary }}>
          {isAr ? reward.titleAr : reward.titleEn}
        </div>
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 700,
            background: `${colors.accentEmerald}20`,
            border: `1px solid ${colors.accentEmerald}66`,
            color: colors.accentEmerald,
            whiteSpace: "nowrap",
          }}
        >
          {isAr ? reward.gradingAr : reward.gradingEn}
        </span>
      </div>

      <p
        style={{
          margin: "0 0 8px",
          fontSize: 13.2,
          lineHeight: 1.65,
          color: colors.textPrimary,
        }}
      >
        {isAr ? reward.rewardAr : reward.rewardEn}
      </p>

      <div
        style={{
          padding: "9px 11px",
          borderRadius: 10,
          background: colors.isDark
            ? "rgba(255, 255, 255, 0.035)"
            : "rgba(0, 0, 0, 0.025)",
          border: `1px solid ${colors.cardBorder}`,
          fontSize: 12.4,
          lineHeight: 1.72,
          color: colors.textSubtle,
          marginBottom: 9,
        }}
      >
        <div>{isAr ? reward.hadithAr : reward.hadithEn}</div>
        <div
          style={{
            marginTop: 5,
            fontSize: 11.2,
            fontWeight: 700,
            color: colors.accentEmerald,
          }}
        >
          {isAr ? reward.citationAr : reward.citationEn}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span style={{ fontSize: 11.2, color: colors.textSubtle }}>
          {isAr
            ? `صفحة ${strings.formatNumber(reward.pages[0])}${
                reward.pages.length > 1
                  ? `–${strings.formatNumber(
                      reward.pages[reward.pages.length - 1]
                    )}`
                  : ""
              }`
            : `Mushaf p. ${reward.pages[0]}${
                reward.pages.length > 1
                  ? `–${reward.pages[reward.pages.length - 1]}`
                  : ""
              }`}
        </span>
        <button
          type="button"
          onClick={() => {
            onJumpToVerse(reward.targetSurahId, reward.targetAyah);
            onClose();
          }}
          style={{
            padding: "5px 12px",
            borderRadius: 999,
            border: `1px solid ${colors.accentEmerald}`,
            background: `${colors.accentEmerald}18`,
            color: colors.accentEmerald,
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {isAr ? "اقرأ الآيات ←" : "Read Passage →"}
        </button>
      </div>
    </div>
  );

  const modalBody = (
      <div
        onClick={(e) => e.stopPropagation()}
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
                maxWidth: 660,
                maxHeight: "88vh",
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
        {/* Header */}
        <div
          style={{
            padding: "14px 16px 12px",
            borderBottom: `1px solid ${colors.cardBorder}`,
            background: colors.cardSurface,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 8,
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: 16,
                color: colors.textPrimary,
              }}
            >
              {isAr ? "تجديد النية وفضائل التلاوة" : "Intentions & authentic virtues"}
            </div>
            <button
              type="button"
              className="qt-tap-btn"
              onClick={onClose}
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

          {/* Foundation Hadith Box */}
          <div
            style={{
              padding: "8px 11px",
              borderRadius: 11,
              background: colors.isDark
                ? "rgba(16, 185, 129, 0.1)"
                : "rgba(16, 185, 129, 0.07)",
              border: `1px solid ${colors.accentEmerald}44`,
              fontSize: 12.2,
              lineHeight: 1.55,
              color: colors.textPrimary,
              marginBottom: 10,
            }}
          >
            <div style={{ fontWeight: 700 }}>
              {isAr
                ? NIYYAH_FOUNDATION_HADITH.arabic
                : NIYYAH_FOUNDATION_HADITH.english}
            </div>
            <div
              style={{
                fontSize: 11,
                color: colors.accentEmerald,
                marginTop: 2,
                fontWeight: 600,
              }}
            >
              {isAr
                ? NIYYAH_FOUNDATION_HADITH.sourceAr
                : NIYYAH_FOUNDATION_HADITH.sourceEn}
            </div>
          </div>

          {/* Auto-open on new Wird toggle */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 10,
            }}
          >
            <span style={{ fontSize: 12.2, color: colors.textSubtle }}>
              {isAr
                ? "تذكير تلقائي عند فتح ورد جديد"
                : "Auto-remind when starting a new Wird"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoShowOnWird}
              onClick={handleToggleAutoShow}
              style={{
                padding: "4px 11px",
                borderRadius: 999,
                border: `1px solid ${
                  autoShowOnWird ? colors.accentEmerald : colors.pillBorder
                }`,
                background: autoShowOnWird
                  ? colors.accentEmerald
                  : colors.pillBackground,
                color: autoShowOnWird ? "#FFFFFF" : colors.textSubtle,
                fontSize: 11.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {autoShowOnWird
                ? isAr
                  ? "مفعل"
                  : "Enabled"
                : isAr
                ? "يدوي"
                : "Manual"}
            </button>
          </div>

          {/* Two Tabs */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("intentions")}
              style={{
                padding: "8px 10px",
                borderRadius: 10,
                border: `1px solid ${
                  activeTab === "intentions"
                    ? colors.accentEmerald
                    : colors.pillBorder
                }`,
                background:
                  activeTab === "intentions"
                    ? colors.accentEmerald
                    : colors.pillBackground,
                color:
                  activeTab === "intentions" ? "#FFFFFF" : colors.textPrimary,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {isAr
                ? `نوايا التلاوة (${strings.formatNumber(selectedIds.length)}/${strings.formatNumber(NIYYAH_INTENTIONS.length)})`
                : `Intentions (${selectedIds.length}/${NIYYAH_INTENTIONS.length})`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("rewards")}
              style={{
                padding: "8px 10px",
                borderRadius: 10,
                border: `1px solid ${
                  activeTab === "rewards"
                    ? colors.accentGold
                    : colors.pillBorder
                }`,
                background:
                  activeTab === "rewards"
                    ? colors.accentGold
                    : colors.pillBackground,
                color:
                  activeTab === "rewards" ? "#1A1A1A" : colors.textPrimary,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {isAr
                ? `فضائل السور والآيات${
                    matchedRewards.length > 0
                      ? ` (${strings.formatNumber(matchedRewards.length)})`
                      : ""
                  }`
                : `Surah & verse virtues${
                    matchedRewards.length > 0
                      ? ` (${matchedRewards.length})`
                      : ""
                  }`}
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "12px 16px 16px",
          }}
        >
          {activeTab === "intentions" ? (
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 10,
                }}
              >
                <span style={{ fontSize: 12, color: colors.textSubtle }}>
                  {isAr
                    ? "تتعدد الأجور بتعدد النوايا الصالحة في العمل الواحد:"
                    : "Multiple sincere intentions multiply the reward of a single recitation:"}
                </span>
                {selectedIds.length < NIYYAH_INTENTIONS.length && (
                  <button
                    type="button"
                    onClick={selectAllIntentions}
                    style={{
                      padding: "3px 9px",
                      borderRadius: 999,
                      border: `1px solid ${colors.accentEmerald}`,
                      background: "transparent",
                      color: colors.accentEmerald,
                      fontSize: 11.2,
                      fontWeight: 700,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {isAr ? "تحديد الكل (8)" : "Select All 8"}
                  </button>
                )}
              </div>

              {NIYYAH_INTENTIONS.map((item) => {
                const checked = selectedSet.has(item.id);
                return (
                  <div
                    key={item.id}
                    onClick={() => toggleIntention(item.id)}
                    style={{
                      padding: "11px 13px",
                      borderRadius: 12,
                      border: `1.5px solid ${
                        checked ? `${item.accentColor}88` : colors.cardBorder
                      }`,
                      background: checked
                        ? colors.isDark
                          ? "rgba(16, 185, 129, 0.08)"
                          : "rgba(16, 185, 129, 0.045)"
                        : colors.cardSurface,
                      marginBottom: 9,
                      cursor: "pointer",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 9,
                        marginBottom: 4,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 21,
                          height: 21,
                          borderRadius: 6,
                          border: `1.5px solid ${
                            checked ? item.accentColor : colors.pillBorder
                          }`,
                          background: checked ? item.accentColor : "transparent",
                          color: "#FFFFFF",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {checked && <UiIcon name="check" size={12} strokeWidth={2.2} />}
                      </span>
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: 13.8,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr ? item.titleAr : item.titleEn}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: "0 0 7px",
                        fontSize: 12.6,
                        lineHeight: 1.58,
                        color: colors.textSubtle,
                      }}
                    >
                      {isAr ? item.descAr : item.descEn}
                    </p>

                    <div
                      style={{
                        padding: "6px 9px",
                        borderRadius: 8,
                        background: colors.isDark
                          ? "rgba(255, 255, 255, 0.03)"
                          : "rgba(0, 0, 0, 0.02)",
                        fontSize: 11.6,
                        lineHeight: 1.62,
                        color: colors.textPrimary,
                      }}
                    >
                      <div>{isAr ? item.evidenceAr : item.evidenceEn}</div>
                      <div
                        style={{
                          marginTop: 3,
                          fontSize: 10.8,
                          fontWeight: 700,
                          color: colors.accentEmerald,
                        }}
                      >
                        {isAr ? item.sourceAr : item.sourceEn}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div>
              {matchedRewards.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 800,
                      color: colors.accentGold,
                      marginBottom: 8,
                    }}
                  >
                    {isAr
                      ? "فضائل ثابتة في هذه السورة أو صفحات الورد"
                      : "Authenticated virtues on your current pages"}
                  </div>
                  {matchedRewards.map((r) => renderRewardCard(r, true))}
                </div>
              )}

              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: colors.textSubtle,
                  marginBottom: 8,
                }}
              >
                {isAr
                  ? "سائر الفضائل القرآنية الثابتة في الصحيح"
                  : "All Strictly Authenticated Qur'anic Virtues"}
              </div>
              {otherRewards.map((r) => renderRewardCard(r, false))}

              <div
                style={{
                  marginTop: 10,
                  padding: "9px 11px",
                  borderRadius: 10,
                  background: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  fontSize: 11.3,
                  lineHeight: 1.6,
                  color: colors.textSubtle,
                }}
              >
                {isAr
                  ? "تقتصر الفضائل المعروضة هنا على الأحاديث الصحيحة والحسنة الثابتة في الصحيحين والسنن."
                  : "Only authenticated Sahih and Hasan hadiths from Sahih al-Bukhari, Sahih Muslim, and the Sunan are included."}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Affirm CTA Footer */}
        <div
          style={{
            padding: "11px 16px 14px",
            borderTop: `1px solid ${colors.cardBorder}`,
            background: colors.cardSurface,
          }}
        >
          <button
            type="button"
            onClick={handleConfirm}
            style={{
              width: "100%",
              padding: "11px 16px",
              borderRadius: 12,
              border: "none",
              background: colors.accentEmerald,
              color: "#FFFFFF",
              fontSize: 14,
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            {isAr
              ? `استحضار النوايا (${strings.formatNumber(selectedIds.length)}) ومتابعة القراءة`
              : `Confirm intentions (${selectedIds.length}) & continue`}
          </button>
        </div>
      </div>
  );

  if (docked) {
    return (
      <div
        dir={isAr ? "rtl" : "ltr"}
        style={{ width: "100%", height: "100%", overflow: "hidden" }}
      >
        {modalBody}
      </div>
    );
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      className="qt-bottom-sheet-backdrop"
      style={{ zIndex: 75 }}
    >
      {modalBody}
    </div>
  );
};
