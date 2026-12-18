import { afterEach, describe, expect, it, vi } from "vitest";
import { quranRepo, type VerseData } from "../data/quranRepository";
import {
  buildCenteredSurahLines,
  getMushafLineHeightPx,
  MUSHAF_BASELINE_RATIO,
  MUSHAF_LINE_HEIGHT_RATIO,
} from "../components/TajweedCanvasRenderer";

function makeVerse(
  surahId: number,
  verseNumber: number,
  page: number,
  words: string[],
  endGlyph: string
): VerseData {
  return {
    surahId,
    verseNumber,
    page,
    juz: 1,
    hizb: 1,
    words,
    endGlyph,
    uthmaniText: words.join(" "),
    normalizedText: words.join(" "),
    verseKey: `${surahId}:${verseNumber}`,
  };
}

describe("TajweedCanvasRenderer clipping & width-cache guards", () => {
  const originalDoc = globalThis.document;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalDoc === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      globalThis.document = originalDoc;
    }
  });

  it("provides sufficient vertical clearance above and below baseline for all 604 QCF fonts", () => {
    const fontSize = 28;
    const lineHeight = getMushafLineHeightPx(fontSize);
    const baselineY = lineHeight * MUSHAF_BASELINE_RATIO;
    const aboveRatio = baselineY / fontSize;
    const belowRatio = (lineHeight - baselineY) / fontSize;

    // Max across all 604 QCF fonts: 3940/2500 = 1.576 above, 2536/2500 = 1.0144 below
    expect(MUSHAF_LINE_HEIGHT_RATIO).toBeGreaterThanOrEqual(2.6);
    expect(aboveRatio).toBeGreaterThan(1.576);
    expect(belowRatio).toBeGreaterThan(1.0144);
  });

  it("never caches fallback widths when page font is not yet loaded", () => {
    let fontLoaded = false;
    vi.spyOn(quranRepo, "isFontLoaded").mockImplementation(() => fontLoaded);

    const fakeCtx = {
      font: "",
      measureText: (ch: string) => ({
        width: fontLoaded ? 140 : ch ? 2 : 0,
      }),
    };
    globalThis.document = {
      createElement: () => ({
        getContext: () => fakeCtx,
      }),
    } as unknown as Document;

    const verses = [
      makeVerse(2, 20, 6, ["\uFC41", "\uFC42", "\uFC43"], "\uFC44"),
      makeVerse(2, 21, 6, ["\uFC45", "\uFC46", "\uFC47"], "\uFC48"),
    ];

    // Before font loads (e.g., transient peek render): should NOT poison cache
    const unloadedLines = buildCenteredSurahLines(verses, 28, 300);
    expect(unloadedLines).toHaveLength(1);
    expect(unloadedLines[0].tokens[1].widthPx).toBeCloseTo((2 / 100) * 28, 4);

    // Once font finishes loading: must measure real glyph widths & wrap across lines
    fontLoaded = true;
    const loadedLines = buildCenteredSurahLines(verses, 28, 300);
    expect(loadedLines.length).toBeGreaterThan(1);
    expect(loadedLines[0].tokens[0].widthPx).toBeCloseTo((140 / 100) * 28, 4);
  });
});
