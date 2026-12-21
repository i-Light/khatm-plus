import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ArabicStrings, EnglishStrings } from "../data/strings";
import { APP_THEMES, getThemeColors } from "../data/themes";
import { DEFAULT_SHORTS_CONFIG } from "../studio/shortsTypes";
import {
  FONT_FAMILIES,
  FONT_WEIGHT,
  ICON_METRICS,
  LAYOUT_METRICS,
  MOTION,
  RADIUS,
  SPACING,
} from "../styles/tokens";

const SRC_ROOT = path.resolve(__dirname, "..");

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tilawa-core" || entry.name === "__tests__") continue;
      results.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("Unslop Design System, Motion, Clean Audio & Native Copy Guards", () => {
  it("centralizes 4px spacing, nested radii, 3 weights, and single cubic-bezier easing in tokens.ts", () => {
    expect(SPACING.xs).toBe(4);
    expect(SPACING.sm).toBe(8);
    expect(SPACING.md).toBe(12);
    expect(SPACING.lg).toBe(16);
    expect(SPACING.xxl).toBe(24);

    // Nested radii rule: inner < card < panel
    expect(RADIUS.tag).toBeLessThan(RADIUS.control);
    expect(RADIUS.control).toBeLessThan(RADIUS.card);
    expect(RADIUS.card).toBeLessThan(RADIUS.panel);

    // Strict 3-weight typographic ceiling (400 / 500 / 600)
    expect(Object.values(FONT_WEIGHT)).toEqual([400, 500, 600]);

    // Single crisp deceleration curve across all UI controls
    expect(MOTION.easeOut).toBe("cubic-bezier(0.22, 1, 0.36, 1)");
    expect(ICON_METRICS.strokeWidth).toBe(1.5);
    expect(LAYOUT_METRICS.sidebarWidth).toBeGreaterThanOrEqual(240);
    expect(LAYOUT_METRICS.sidebarWidth).toBeLessThanOrEqual(280);
    expect(FONT_FAMILIES.ui).toContain("IBM Plex Sans Arabic");
  });

  it("provides complete 3-role text hierarchy and surface tokens across all 4 reading themes", () => {
    expect(APP_THEMES.map((t) => t.id)).toEqual(["oled", "dark", "sepia", "light"]);
    for (const theme of APP_THEMES) {
      const c = getThemeColors(theme.id);
      expect(c.deepSurface).toBeTruthy();
      expect(c.background).toBeTruthy();
      expect(c.cardSurface).toBeTruthy();
      expect(c.textPrimary).toBeTruthy();
      expect(c.textSecondary).toBeTruthy();
      expect(c.textSubtle).toBeTruthy();
      expect(c.onAccent).toBeTruthy();
      expect(c.semanticDanger).toBeTruthy();
    }
  });

  it("keeps Sheikh audio pure and untouched by default with zero synthetic reverb", () => {
    expect(DEFAULT_SHORTS_CONFIG.acousticMode).toBe("clean");
  });

  it("provides natural native Arabic and English UI copy in centralized strings.ui", () => {
    expect(ArabicStrings.ui.backHome).toBe("الرئيسية");
    expect(EnglishStrings.ui.backHome).toBe("Home");
    expect(ArabicStrings.ui.brandTitle).toBe("القرآن والورد");
    expect(ArabicStrings.ui.sectionsLabel).toBe("الأقسام");
    expect(ArabicStrings.ui.videoClipsNav).toBe("مقاطع التلاوة");
  });

  it("enforces zero emoji icons, zero 'transition: all', zero italic UI styles, and zero banned slop phrases across components", () => {
    const emojiRe =
      /[\p{Extended_Pictographic}\u2726\u2728\u2605\u2606\u2699\u23F1\u26A1\u2715\u2713]/u;
    const bannedPhrases = [
      "أوفلاين",
      "الأوفلاين",
      "الشورتس",
      "محراب الورد",
      "محراب التلاوة",
      "مساحات العمل",
      "سكون العشاء",
      "سكون آخر الليل",
      "Scroll-Stopping",
      "Classic Viral",
    ];

    const files = [
      ...collectTsFiles(path.join(SRC_ROOT, "components")),
      path.join(SRC_ROOT, "App.tsx"),
      path.join(SRC_ROOT, "data", "strings.ts"),
      path.join(SRC_ROOT, "studio", "shortsTypes.ts"),
    ];

    const issues: string[] = [];
    for (const file of files) {
      const rel = path.relative(SRC_ROOT, file).replace(/\\/g, "/");
      const code = stripComments(fs.readFileSync(file, "utf8"));
      if (emojiRe.test(code)) {
        issues.push(`${rel}: contains emoji/dingbat glyph`);
      }
      if (/transition\s*:\s*["'`]?all\b/.test(code)) {
        issues.push(`${rel}: contains 'transition: all'`);
      }
      if (/fontStyle\s*:\s*["']italic["']/.test(code)) {
        issues.push(`${rel}: contains italic fontStyle`);
      }
      for (const phrase of bannedPhrases) {
        if (code.includes(phrase)) {
          issues.push(`${rel}: contains banned slop phrase "${phrase}"`);
        }
      }
    }

    expect(issues).toEqual([]);
  });
});
