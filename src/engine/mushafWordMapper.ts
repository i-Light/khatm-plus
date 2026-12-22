/**
 * Canonical 1-to-1 alignment between QCF V4 Mushaf glyph tokens (`VerseData.words`, 1-based)
 * and Tilawa `ref-v3` / Quran.com WBW reference word numbers (1-based) across all 6,236 ayahs.
 *
 * Out of 6,236 ayahs (77,429 reference words), 6,232 ayahs match 1:1.
 * In exactly 4 ayahs, QCF V4 renders a 2-part compound as one glyph token while `ref-v3`
 * and Quran.com WBW number the two components separately:
 *   - 2:181  glyph 3  -> ref words 3..4 (بَعْدَ مَا)
 *   - 8:6    glyph 4  -> ref words 4..5 (بَعْدَ مَا)
 *   - 13:37  glyph 8  -> ref words 8..9 (بَعْدَ مَا)
 *   - 37:130 glyph 3  -> ref words 3..4 (إِلْ يَاسِينَ)
 */

export const MERGED_QCF_GLYPH_AT: Readonly<Record<string, number>> = Object.freeze({
  "2:181": 3,
  "8:6": 4,
  "13:37": 8,
  "37:130": 3,
});

/**
 * Returns the inclusive 1-based `[startRefWord, endRefWord]` range covered by a 1-based QCF V4 Mushaf glyph token.
 */
export function mushafGlyphWordRange(
  surahId: number,
  verseNumber: number,
  glyphIndex1Based: number
): [number, number] {
  if (glyphIndex1Based <= 0) return [0, 0];
  const mergedAt = MERGED_QCF_GLYPH_AT[`${surahId}:${verseNumber}`];
  if (mergedAt === undefined) {
    return [glyphIndex1Based, glyphIndex1Based];
  }
  if (glyphIndex1Based < mergedAt) {
    return [glyphIndex1Based, glyphIndex1Based];
  }
  if (glyphIndex1Based === mergedAt) {
    return [mergedAt, mergedAt + 1];
  }
  return [glyphIndex1Based + 1, glyphIndex1Based + 1];
}

/**
 * Maps a 1-based Tilawa `ref-v3` / Quran.com WBW word number to its 1-based QCF V4 Mushaf glyph index.
 */
export function refWordToMushafGlyphIndex(
  surahId: number,
  verseNumber: number,
  refWord1Based: number
): number {
  if (refWord1Based <= 0) return 0;
  const mergedAt = MERGED_QCF_GLYPH_AT[`${surahId}:${verseNumber}`];
  if (mergedAt !== undefined && refWord1Based > mergedAt) {
    return refWord1Based - 1;
  }
  return refWord1Based;
}

/**
 * Total canonical `ref-v3` words in a verse given its QCF V4 `words.length`.
 */
export function getVerseRefWordCount(
  surahId: number,
  verseNumber: number,
  qcfGlyphCount: number
): number {
  return MERGED_QCF_GLYPH_AT[`${surahId}:${verseNumber}`] !== undefined
    ? qcfGlyphCount + 1
    : qcfGlyphCount;
}
