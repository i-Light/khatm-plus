import React, { useEffect, useState } from "react";
import {
  getQuranComRuleColor,
  QURAN_COM_SAMPLE_FONT_PAGES,
  QURAN_COM_TAJWEED_RULES,
  type AuthenticMushafWordRef,
} from "../data/quranComTajweed";
import { quranRepo } from "../data/quranRepository";
import type { ThemeColors } from "../data/themes";
import { TajweedWordGlyph } from "./TajweedCanvasRenderer";

function lookupAuthenticWord(ref: AuthenticMushafWordRef): {
  glyphText: string | undefined;
  uthmaniWord: string;
} {
  const verse = quranRepo
    .getVersesForSurah(ref.surahId)
    .find((v) => v.verseNumber === ref.verseNumber);
  if (!verse) {
    return { glyphText: undefined, uthmaniWord: "" };
  }
  const uTokens = verse.uthmaniText.split(/\s+/).filter(Boolean);
  return {
    glyphText: verse.words[ref.wordIndex],
    uthmaniWord: uTokens[ref.wordIndex] ?? "",
  };
}

export const QuranComTajweedGuideChips: React.FC<{
  variant: "compact" | "detailed";
  isArabic: boolean;
  colors: ThemeColors;
}> = React.memo(({ variant, isArabic: isAr, colors }) => {
  const [fontsReady, setFontsReady] = useState<boolean>(() =>
    QURAN_COM_SAMPLE_FONT_PAGES.every((p) => quranRepo.isFontLoaded(p)) &&
    quranRepo.readerAssetsLoaded
  );

  useEffect(() => {
    if (fontsReady) return;
    let cancelled = false;
    void Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontsForPages([...QURAN_COM_SAMPLE_FONT_PAGES]),
    ]).then(() => {
      if (!cancelled) setFontsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fontsReady]);

  if (variant === "compact") {
    return (
      <div
        data-testid="quran-com-tajweed-chips-compact"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 6,
        }}
      >
        {QURAN_COM_TAJWEED_RULES.map((rule) => {
          const ruleColor = getQuranComRuleColor(rule, colors.themeId);
          const { glyphText, uthmaniWord } = lookupAuthenticWord(
            rule.sampleWordRef
          );
          return (
            <div
              key={rule.id}
              data-tajweed-rule={rule.id}
              style={{
                borderRadius: 10,
                backgroundColor: colors.cardSurface,
                border: `1px solid ${colors.cardBorder}`,
                padding: "6px 8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 5,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  minWidth: 0,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    backgroundColor: ruleColor,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 750,
                    color: colors.textPrimary,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {isAr ? rule.arShort : rule.enShort}
                </span>
              </div>

              <span
                dir="rtl"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  flexShrink: 0,
                }}
              >
                <TajweedWordGlyph
                  page={rule.sampleWordRef.page}
                  glyphText={glyphText}
                  fallbackUthmani={uthmaniWord}
                  fontSizePx={16.5}
                  isDarkTheme={colors.isDark}
                  themeId={colors.themeId}
                  isTajweedEnabled={true}
                  fontLoaded={fontsReady}
                  fallbackColor={ruleColor}
                />
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      data-testid="quran-com-tajweed-chips-detailed"
      style={{ display: "flex", flexDirection: "column", gap: 10 }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
          gap: 8,
        }}
      >
        {QURAN_COM_TAJWEED_RULES.map((rule) => {
          const ruleColor = getQuranComRuleColor(rule, colors.themeId);
          const { glyphText, uthmaniWord } = lookupAuthenticWord(
            rule.sampleWordRef
          );
          return (
            <div
              key={rule.id}
              data-tajweed-rule={rule.id}
              style={{
                borderRadius: 14,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                padding: "10px 12px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                  minWidth: 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      backgroundColor: ruleColor,
                      flexShrink: 0,
                    }}
                  />
                  <strong
                    style={{
                      fontSize: 12.6,
                      color: colors.textPrimary,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {isAr ? rule.arTitle : rule.enTitle}
                  </strong>
                </div>
                <span
                  style={{
                    fontSize: 10.8,
                    fontWeight: 750,
                    color: ruleColor,
                    paddingInlineStart: 16,
                  }}
                >
                  {isAr ? rule.badgeAr : rule.badgeEn}
                </span>
              </div>

              <span
                dir="rtl"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  flexShrink: 0,
                }}
              >
                <TajweedWordGlyph
                  page={rule.sampleWordRef.page}
                  glyphText={glyphText}
                  fallbackUthmani={uthmaniWord}
                  fontSizePx={21}
                  isDarkTheme={colors.isDark}
                  themeId={colors.themeId}
                  isTajweedEnabled={true}
                  fontLoaded={fontsReady}
                  fallbackColor={ruleColor}
                />
              </span>
            </div>
          );
        })}
      </div>

      <div
        style={{
          fontSize: 11,
          color: colors.textSubtle,
          textAlign: "center",
          paddingTop: 2,
        }}
      >
        {isAr
          ? "خطوط المصحف ونظام ألوان التجويد المعتمد مقدمة من مؤسسة القرآن (Quran Foundation / Quran.com)."
          : "Quran fonts & official 8-rule Tajweed color system provided by Quran Foundation (Quran.com)."}
      </div>
    </div>
  );
});

export const AuthenticBasmalahPreview: React.FC<{
  fontSizePx: number;
  isTajweedEnabled: boolean;
  colors: ThemeColors;
  surfaceColor?: string;
}> = React.memo(({ fontSizePx, isTajweedEnabled, colors, surfaceColor }) => {
  const [fontReady, setFontReady] = useState<boolean>(
    () => quranRepo.isFontLoaded(1) && quranRepo.readerAssetsLoaded
  );

  useEffect(() => {
    if (fontReady) return;
    let cancelled = false;
    void Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontLoaded(1),
    ]).then(() => {
      if (!cancelled) setFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fontReady]);

  const v1 = quranRepo.getVersesForSurah(1)[0];
  if (!v1) return null;
  const uTokens = v1.uthmaniText.split(/\s+/).filter(Boolean);

  return (
    <div
      dir="rtl"
      data-testid="authentic-basmalah-preview"
      style={{
        borderRadius: 14,
        backgroundColor: surfaceColor ?? colors.pillBackground,
        border: `1px solid ${colors.cardBorder}`,
        padding: "12px 10px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: "4px 7px",
      }}
    >
      {v1.words.map((gw, idx) => (
        <TajweedWordGlyph
          key={idx}
          page={1}
          glyphText={gw}
          fallbackUthmani={uTokens[idx] ?? ""}
          fontSizePx={fontSizePx}
          isDarkTheme={colors.isDark}
          themeId={colors.themeId}
          isTajweedEnabled={isTajweedEnabled}
          fontLoaded={fontReady}
          fallbackColor={colors.textPrimary}
        />
      ))}
    </div>
  );
});
