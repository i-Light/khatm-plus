import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  isEditableEventTarget,
  resolveViewportTier,
} from "../lib/useViewportTier";

describe("Desktop viewport tier engine & keyboard target guards", () => {
  it("classifies mobile, tablet, desktop, docked inspector, and wide desktop tiers accurately", () => {
    const mobile = resolveViewportTier(390, 844);
    expect(mobile.isMobile).toBe(true);
    expect(mobile.isTablet).toBe(false);
    expect(mobile.isDesktop).toBe(false);
    expect(mobile.isDesktopInspector).toBe(false);
    expect(mobile.isWideDesktop).toBe(false);

    const mobileBoundary = resolveViewportTier(768, 1024);
    expect(mobileBoundary.isMobile).toBe(true);
    expect(mobileBoundary.isTablet).toBe(false);

    const tablet = resolveViewportTier(900, 1024);
    expect(tablet.isMobile).toBe(false);
    expect(tablet.isTablet).toBe(true);
    expect(tablet.isDesktop).toBe(false);

    const compactDesktop = resolveViewportTier(1060, 800);
    expect(compactDesktop.isMobile).toBe(false);
    expect(compactDesktop.isTablet).toBe(false);
    expect(compactDesktop.isDesktop).toBe(true);
    expect(compactDesktop.isDesktopInspector).toBe(false);
    expect(compactDesktop.isWideDesktop).toBe(false);

    const inspectorDesktop = resolveViewportTier(1280, 800);
    expect(inspectorDesktop.isDesktop).toBe(true);
    expect(inspectorDesktop.isDesktopInspector).toBe(true);
    expect(inspectorDesktop.isWideDesktop).toBe(false);

    const wideDesktop = resolveViewportTier(1440, 900);
    expect(wideDesktop.isDesktop).toBe(true);
    expect(wideDesktop.isDesktopInspector).toBe(true);
    expect(wideDesktop.isWideDesktop).toBe(true);
  });

  it("clamps invalid or zero viewport dimensions safely", () => {
    const fallback = resolveViewportTier(0, 0);
    expect(fallback.width).toBe(1280);
    expect(fallback.height).toBe(800);
    expect(fallback.isDesktop).toBe(true);
  });

  it("detects editable form targets so single-key shortcuts never hijack typing", () => {
    expect(isEditableEventTarget(null)).toBe(false);
    expect(
      isEditableEventTarget({ tagName: "BUTTON" } as unknown as EventTarget)
    ).toBe(false);
    expect(
      isEditableEventTarget({
        tagName: "INPUT",
        type: "text",
      } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({
        tagName: "INPUT",
        type: "search",
      } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({
        tagName: "INPUT",
        type: "checkbox",
      } as unknown as EventTarget)
    ).toBe(false);
    expect(
      isEditableEventTarget({
        tagName: "TEXTAREA",
      } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({
        tagName: "SELECT",
      } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isEditableEventTarget({
        tagName: "DIV",
        isContentEditable: true,
      } as unknown as EventTarget)
    ).toBe(true);
  });

  it("enforces Western Arabic numerals (0-9) with zero Eastern Arabic-Indic numerals across all UI components", () => {
    const easternDigitRegex = /[\u0660-\u0669\u06F0-\u06F9]/;
    const srcRoot = path.resolve(__dirname, "..");
    const targets = [
      "App.tsx",
      "index.css",
      "lib/useViewportTier.ts",
      "components/UnifiedHomeScreen.tsx",
      "components/ContinuousReaderScreen.tsx",
      "components/DesktopReaderNavSidebar.tsx",
      "components/TadabburStudyView.tsx",
      "components/WordInspectorSheet.tsx",
      "components/SurahIntroCard.tsx",
      "components/WirdEndUnlockFooter.tsx",
      "components/FirstTimeOnboardingModal.tsx",
      "components/QuickJumpModal.tsx",
      "components/SheikhRecitationSheet.tsx",
      "components/WorldLocationModal.tsx",
      "components/NiyyahRewardsModal.tsx",
      "components/UnifiedSettingsModal.tsx",
      "components/ReadingHistoryPage.tsx",
      "components/ShortsStudioPage.tsx",
      "components/VoiceAudioSourceModal.tsx",
    ];

    for (const rel of targets) {
      const content = fs.readFileSync(path.join(srcRoot, rel), "utf8");
      expect(
        easternDigitRegex.test(content),
        `Found forbidden Eastern Arabic-Indic numeral in ${rel}`
      ).toBe(false);
    }
  });
});
