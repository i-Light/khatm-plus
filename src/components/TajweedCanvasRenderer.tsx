import React, { useEffect, useRef, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import type { SurahInfo, VerseData } from "../data/quranRepository";
import {
  getNormalTextColor,
  getSurahHeaderLayerColor,
  getTajweedColor,
  type AppThemeId,
} from "../data/themes";
import {
  classifyTilawaMistake,
  getMistakeCategoryPalette,
  getMistakeHighlightPriority,
} from "../engine/tilawaMistakeGuide";
import { mushafGlyphWordRange } from "../engine/mushafWordMapper";

export interface CenteredLineToken {
  verse: VerseData;
  text: string;
  isAyahEnd: boolean;
  offsetFromLineRight: number;
  widthPx: number;
  wordIndex: number; // 1-based canonical reference word index in verse, 0 for ayah end marker
  endWordIndex: number; // 1-based end reference word index (equals wordIndex except on 4 merged QCF compounds)
  wordKey: string;
  extraWordKey?: string;
}

export interface CenteredSurahLine {
  lineIndex: number;
  surahId: number;
  page: number;
  juz: number;
  hizb: number;
  firstVerseNumber: number;
  lineHeightPx: number;
  contentWidth: number;
  tokens: CenteredLineToken[];
  wordKeySet: ReadonlySet<string>;
  verseKeySet: ReadonlySet<string>;
}

let measureCanvas: HTMLCanvasElement | null = null;
let measureCtx: CanvasRenderingContext2D | null = null;

export const MUSHAF_LINE_HEIGHT_RATIO = 2.62;
export const MUSHAF_BASELINE_RATIO = 0.605;

export function getMushafLineHeightPx(fontSizePx: number): number {
  return Math.ceil(fontSizePx * MUSHAF_LINE_HEIGHT_RATIO);
}

// Cache normalized glyph advance widths (width at 100px / 100) keyed by "page:text"
// so font-size changes never re-run expensive canvas measureText calls!
const BASE_MEASURE_PX = 100;
const tokenUnitWidthCache = new Map<string, number>();

function getMeasureCtx(): CanvasRenderingContext2D {
  if (!measureCtx) {
    measureCanvas = document.createElement("canvas");
    measureCtx = measureCanvas.getContext("2d")!;
  }
  return measureCtx;
}

function getTokenWidthPx(
  ctx: CanvasRenderingContext2D,
  page: number,
  text: string,
  fontSizePx: number,
  currentFontPageRef: { page: number }
): number {
  const fontLoaded = quranRepo.isFontLoaded(page);
  const key = `${page}:${text}`;
  if (fontLoaded) {
    const cached = tokenUnitWidthCache.get(key);
    if (cached !== undefined) {
      return cached * fontSizePx;
    }
  }
  if (currentFontPageRef.page !== page) {
    currentFontPageRef.page = page;
    const family = quranRepo.getFontFamilyForId(page);
    ctx.font = `${BASE_MEASURE_PX}px "${family}"`;
  }
  let tw = 0;
  for (let i = 0; i < text.length; i++) {
    tw += ctx.measureText(text[i]).width;
  }
  const unitW = tw / BASE_MEASURE_PX;
  // Never cache fallback-font widths before the page's QCF font has finished loading
  if (fontLoaded && unitW > 0) {
    tokenUnitWidthCache.set(key, unitW);
  }
  return unitW * fontSizePx;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawColoredGlyphString(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  baselineY: number,
  fontId: number,
  textSizePx: number,
  themeOrIsDark: AppThemeId | boolean = true,
  isTajweedEnabled = true
): void {
  const family = quranRepo.getFontFamilyForId(fontId);
  ctx.font = `${textSizePx}px "${family}"`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const normalTextColor = getNormalTextColor(themeOrIsDark);
  let penX = rightX;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cp = ch.charCodeAt(0);
    const charAdvance = ctx.measureText(ch).width;
    penX -= charAdvance;

    if (isTajweedEnabled) {
      const layers = quranRepo.getColrLayers(fontId, cp);
      if (layers && layers.length > 0) {
        for (let l = 0; l < layers.length; l++) {
          const packed = layers[l];
          const layerCp = (packed >>> 8) & 0xffff;
          const colorId = packed & 0xff;
          ctx.fillStyle =
            fontId === 606
              ? getSurahHeaderLayerColor(colorId, themeOrIsDark)
              : getTajweedColor(colorId, themeOrIsDark);
          ctx.fillText(String.fromCharCode(layerCp), penX, baselineY);
        }
      } else {
        ctx.fillStyle = normalTextColor;
        ctx.fillText(ch, penX, baselineY);
      }
    } else {
      ctx.fillStyle = normalTextColor;
      ctx.fillText(ch, penX, baselineY);
    }
  }
}

/**
 * Encodes a 1-based verse number into the `text_qpc_hafs` codepoint sequence
 * (`U+0660..U+0669`) that Quran.com's `UthmanicHafs1Ver18.woff2` (`GlyphWord` / `TextWord`)
 * shapes via OpenType GSUB ligatures into the authentic KFGQPC end-of-ayah rosette
 * while a page's QCF V4 font (`p001.ttf..p604.ttf`) is loading.
 */
export function encodeUthmanicHafsEndLigature(verseNumber: number): string {
  const digits = String(Math.max(1, Math.floor(verseNumber)));
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    const d = digits.charCodeAt(i) - 48;
    if (d >= 0 && d <= 9) {
      out += String.fromCharCode(0x0660 + d);
    }
  }
  return out;
}

/**
 * Renders Quran.com's authentic Ayah end medallion (`CharType.End`) directly from the
 * page's QCF V4 font (`v.endGlyph` / `code_v2`) and its COLRv1 vector layers + official
 * CPAL palettes (or monochrome `code_v2` outline when Tajweed is disabled), falling back
 * to Quran.com's `UthmanicHafs` (`UthmanicHafs1Ver18.woff2`) OpenType GSUB end-of-ayah
 * ligature only before the page font finishes loading.
 */
export function drawAyahEndMedallion(
  ctx: CanvasRenderingContext2D,
  text: string,
  verseNumber: number,
  rightX: number,
  baselineY: number,
  fontId: number,
  textSizePx: number,
  themeOrIsDark: AppThemeId | boolean = true,
  isTajweedEnabled = true
): void {
  if (text.length > 0 && quranRepo.isFontLoaded(fontId)) {
    drawColoredGlyphString(
      ctx,
      text,
      rightX,
      baselineY,
      fontId,
      textSizePx,
      themeOrIsDark,
      isTajweedEnabled
    );
    return;
  }

  const ligature = encodeUthmanicHafsEndLigature(verseNumber);
  ctx.save();
  ctx.font = `${textSizePx}px "UthmanicHafs", "QuranUthmani", serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const adv = ctx.measureText(ligature).width;
  ctx.fillStyle = getNormalTextColor(themeOrIsDark);
  ctx.fillText(ligature, rightX - adv, baselineY);
  ctx.restore();
}

export function buildCenteredSurahLines(
  verses: VerseData[],
  fontSizePx: number,
  availableWidthPx: number
): CenteredSurahLine[] {
  if (verses.length === 0) return [];

  const textSizePx = fontSizePx;
  const horizontalMargin = Math.max(12, Math.ceil(textSizePx * 0.4));
  const maxLineWidth = Math.max(120, availableWidthPx - horizontalMargin * 2);
  const wordGap = Math.max(5, textSizePx * 0.16);
  const lineHeightPx = textSizePx * MUSHAF_LINE_HEIGHT_RATIO;

  const ctx = getMeasureCtx();

  interface RawToken {
    verse: VerseData;
    text: string;
    isAyahEnd: boolean;
    widthPx: number;
    wordIndex: number;
    endWordIndex: number;
  }

  const rawTokens: RawToken[] = [];
  const fontPageRef = { page: -1 };

  for (const v of verses) {
    for (let wIdx = 0; wIdx < v.words.length; wIdx++) {
      const w = v.words[wIdx];
      const tw = getTokenWidthPx(ctx, v.page, w, textSizePx, fontPageRef);
      const [wStart, wEnd] = mushafGlyphWordRange(v.surahId, v.verseNumber, wIdx + 1);
      rawTokens.push({
        verse: v,
        text: w,
        isAyahEnd: false,
        widthPx: tw,
        wordIndex: wStart,
        endWordIndex: wEnd,
      });
    }
    if (v.endGlyph.length > 0) {
      const ew = getTokenWidthPx(ctx, v.page, v.endGlyph, textSizePx, fontPageRef);
      rawTokens.push({
        verse: v,
        text: v.endGlyph,
        isAyahEnd: true,
        widthPx: ew,
        wordIndex: 0,
        endWordIndex: 0,
      });
    }
  }

  if (rawTokens.length === 0) return [];

  const resultLines: CenteredSurahLine[] = [];
  let lineStart = 0;
  let currentSpan = 0;

  const emitCenteredLine = (firstIdx: number, lastIdx: number) => {
    if (firstIdx > lastIdx || firstIdx < 0 || lastIdx >= rawTokens.length) return;
    let totalWordsWidth = 0;
    for (let i = firstIdx; i <= lastIdx; i++) {
      totalWordsWidth += rawTokens[i].widthPx;
    }
    const count = lastIdx - firstIdx + 1;

    let effectiveWordGap = 0;
    if (count > 1) {
      const idealTotal = totalWordsWidth + wordGap * (count - 1);
      if (idealTotal > maxLineWidth) {
        effectiveWordGap = Math.max(
          wordGap * 0.45,
          Math.min(wordGap, (maxLineWidth - totalWordsWidth) / (count - 1))
        );
      } else {
        effectiveWordGap = wordGap;
      }
    }

    const lineContentWidth = Math.min(
      maxLineWidth,
      totalWordsWidth + effectiveWordGap * Math.max(0, count - 1)
    );

    const placedTokens: CenteredLineToken[] = [];
    const wordKeySet = new Set<string>();
    const verseKeySet = new Set<string>();
    let currentOffset = 0;
    for (let i = firstIdx; i <= lastIdx; i++) {
      const rt = rawTokens[i];
      const wordKey = `${rt.verse.surahId}:${rt.verse.verseNumber}:${rt.wordIndex}`;
      const extraWordKey =
        rt.endWordIndex > rt.wordIndex
          ? `${rt.verse.surahId}:${rt.verse.verseNumber}:${rt.endWordIndex}`
          : undefined;
      verseKeySet.add(rt.verse.verseKey);
      if (!rt.isAyahEnd && rt.wordIndex > 0) {
        wordKeySet.add(wordKey);
        if (extraWordKey) wordKeySet.add(extraWordKey);
      }
      placedTokens.push({
        verse: rt.verse,
        text: rt.text,
        isAyahEnd: rt.isAyahEnd,
        offsetFromLineRight: currentOffset,
        widthPx: rt.widthPx,
        wordIndex: rt.wordIndex,
        endWordIndex: rt.endWordIndex,
        wordKey,
        ...(extraWordKey ? { extraWordKey } : {}),
      });
      currentOffset += rt.widthPx + effectiveWordGap;
    }

    const firstVerse = rawTokens[firstIdx].verse;
    resultLines.push({
      lineIndex: resultLines.length,
      surahId: firstVerse.surahId,
      page: firstVerse.page,
      juz: firstVerse.juz,
      hizb: firstVerse.hizb,
      firstVerseNumber: firstVerse.verseNumber,
      lineHeightPx,
      contentWidth: lineContentWidth,
      tokens: placedTokens,
      wordKeySet,
      verseKeySet,
    });
  };

  let i = 0;
  while (i < rawTokens.length) {
    const rt = rawTokens[i];

    // Never mix two Madinah Mushaf pages or two Surahs on the same line
    if (
      i > lineStart &&
      (rt.verse.page !== rawTokens[lineStart].verse.page ||
        rt.verse.surahId !== rawTokens[lineStart].verse.surahId)
    ) {
      emitCenteredLine(lineStart, i - 1);
      lineStart = i;
      currentSpan = rt.widthPx;
      i++;
      continue;
    }

    const w = rt.widthPx;
    const needed = i === lineStart ? w : currentSpan + wordGap + w;

    if (i > lineStart && needed > maxLineWidth) {
      const countWithThis = i - lineStart + 1;
      let sumW = 0;
      for (let k = lineStart; k <= i; k++) sumW += rawTokens[k].widthPx;
      const minNeeded = sumW + wordGap * 0.5 * (countWithThis - 1);

      if (rt.isAyahEnd && minNeeded <= maxLineWidth) {
        currentSpan = minNeeded;
        i++;
        continue;
      }

      const breakBefore = rt.isAyahEnd && i > lineStart + 1 ? i - 1 : i;
      emitCenteredLine(lineStart, breakBefore - 1);
      lineStart = breakBefore;
      currentSpan = rawTokens[breakBefore].widthPx;
      i = breakBefore + 1;
    } else {
      currentSpan = needed;
      i++;
    }
  }
  if (lineStart < rawTokens.length) {
    emitCenteredLine(lineStart, rawTokens.length - 1);
  }

  return resultLines;
}

interface TajweedCenteredLineRowProps {
  line: CenteredSurahLine;
  widthPx: number;
  fontSizePx: number;
  selectedVerseKey: string | null;
  bookmarkedVerseNums: Set<number>;
  bookmarkedVerseKeys?: Set<string>;
  isDarkTheme: boolean;
  themeId?: AppThemeId;
  isTajweedEnabled: boolean;
  activeVoiceWordKey: string | null;
  activeInspectedWordKey?: string | null;
  mistakeWordKeys: Record<string, string>;
  voiceHighlightOpacity: number;
  onSingleTapEmptyOrWord: () => void;
  onWordTap?: (token: CenteredLineToken) => void;
  onAyahNumberTap: (verse: VerseData) => void;
  onLongPressVerse: (verse: VerseData) => void;
}

export const TajweedCenteredLineRow: React.FC<TajweedCenteredLineRowProps> = React.memo(
  ({
    line,
    widthPx,
    fontSizePx,
    selectedVerseKey,
    bookmarkedVerseNums,
    bookmarkedVerseKeys,
    isDarkTheme,
    themeId,
    isTajweedEnabled,
    activeVoiceWordKey,
    activeInspectedWordKey = null,
    mistakeWordKeys,
    voiceHighlightOpacity,
    onSingleTapEmptyOrWord,
    onWordTap,
    onAyahNumberTap,
    onLongPressVerse,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const longPressTimerRef = useRef<number | null>(null);
    const longPressedRef = useRef(false);
    const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

    const rowHeight = Math.ceil(line.lineHeightPx);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || widthPx <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(widthPx * dpr);
      const targetH = Math.round(rowHeight * dpr);
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, widthPx, rowHeight);

      const rowW = widthPx;
      const edgePad = Math.max(8, Math.ceil(fontSizePx * 0.35));
      const minRightX = Math.min(rowW - 2, line.contentWidth + edgePad);
      const maxRightX = Math.max(minRightX, rowW - edgePad);
      const lineRightX = Math.max(
        minRightX,
        Math.min(maxRightX, (rowW + line.contentWidth) * 0.5)
      );
      const baselineY = line.lineHeightPx * MUSHAF_BASELINE_RATIO;
      const boxTop = Math.max(2, Math.round(baselineY - fontSizePx * 1.32));
      const boxBottom = Math.min(
        rowHeight - 2,
        Math.round(baselineY + fontSizePx * 0.78)
      );
      const boxHeight = Math.max(12, boxBottom - boxTop);

      // Selected verse highlight
      if (selectedVerseKey) {
        let i = 0;
        while (i < line.tokens.length) {
          const tok = line.tokens[i];
          if (tok.verse.verseKey === selectedVerseKey) {
            const spanRight = lineRightX - tok.offsetFromLineRight + 6;
            let j = i;
            while (j + 1 < line.tokens.length && line.tokens[j + 1].verse.verseKey === selectedVerseKey) {
              j++;
            }
            const lastTok = line.tokens[j];
            const spanLeft = lineRightX - lastTok.offsetFromLineRight - lastTok.widthPx - 6;

            drawRoundedRect(ctx, spanLeft, boxTop, spanRight - spanLeft, boxHeight, 12);
            ctx.fillStyle = "rgba(16, 185, 129, 0.19)";
            ctx.fill();
            ctx.strokeStyle = "rgba(16, 185, 129, 0.75)";
            ctx.lineWidth = 1.8;
            ctx.stroke();

            i = j + 1;
          } else {
            i++;
          }
        }
      }

      // Draw each token
      for (const t of line.tokens) {
        const tRight = lineRightX - t.offsetFromLineRight;
        const tLeft = tRight - t.widthPx;

        // Voice highlights (green reading / yellow skipped / red mistake)
        if (!t.isAyahEnd && t.wordIndex > 0) {
          let mistakeClass = mistakeWordKeys[t.wordKey];
          if (t.extraWordKey) {
            const extraCls = mistakeWordKeys[t.extraWordKey];
            if (
              extraCls &&
              (!mistakeClass ||
                getMistakeHighlightPriority(extraCls) >
                  getMistakeHighlightPriority(mistakeClass))
            ) {
              mistakeClass = extraCls;
            }
          }
          const isVoiceMatch =
            activeVoiceWordKey === t.wordKey ||
            (t.extraWordKey !== undefined && activeVoiceWordKey === t.extraWordKey);
          const isInspectedMatch =
            activeInspectedWordKey === t.wordKey ||
            (t.extraWordKey !== undefined && activeInspectedWordKey === t.extraWordKey);
          const opacity = Math.max(0.15, Math.min(1.0, voiceHighlightOpacity));
          const fillAlpha = Math.max(0.1, Math.min(0.92, 0.82 * opacity));
          const strokeAlpha = Math.max(0.24, Math.min(1.0, opacity + 0.25));

          if (mistakeClass) {
            const cat = classifyTilawaMistake(mistakeClass);
            const { accentRgb: rgb } = getMistakeCategoryPalette(cat);
            const isTajweedOrPron = cat === "tajweed" || cat === "pronunciation";
            drawRoundedRect(ctx, tLeft - 5, boxTop + 1, t.widthPx + 10, boxHeight - 2, 9);
            ctx.fillStyle = `rgba(${rgb}, ${isTajweedOrPron ? fillAlpha * 0.78 : fillAlpha})`;
            ctx.fill();
            ctx.save();
            if (isTajweedOrPron) {
              ctx.setLineDash([4, 2.5]);
            }
            ctx.strokeStyle = `rgba(${rgb}, ${strokeAlpha})`;
            ctx.lineWidth = isTajweedOrPron ? 1.85 : 1.6;
            ctx.stroke();
            ctx.restore();
          } else if (isVoiceMatch) {
            drawRoundedRect(ctx, tLeft - 6, boxTop, t.widthPx + 12, boxHeight, 10);
            ctx.fillStyle = `rgba(16, 185, 129, ${fillAlpha})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(16, 185, 129, ${strokeAlpha})`;
            ctx.lineWidth = 2;
            ctx.stroke();
          } else if (isInspectedMatch) {
            drawRoundedRect(ctx, tLeft - 6, boxTop, t.widthPx + 12, boxHeight, 10);
            ctx.fillStyle = "rgba(217, 164, 65, 0.28)";
            ctx.fill();
            ctx.strokeStyle = "rgba(217, 164, 65, 0.92)";
            ctx.lineWidth = 1.9;
            ctx.stroke();
          }
        }

        // Bookmarked ayah glow
        if (
          t.isAyahEnd &&
          (bookmarkedVerseKeys
            ? bookmarkedVerseKeys.has(t.verse.verseKey)
            : bookmarkedVerseNums.has(t.verse.verseNumber))
        ) {
          const cx = (tLeft + tRight) * 0.5;
          const cy = baselineY - fontSizePx * 0.28;
          const r = Math.max(t.widthPx, fontSizePx * 0.85) * 0.56;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(234, 179, 8, 0.26)";
          ctx.fill();
        }

        const paletteTarget = themeId ?? isDarkTheme;
        if (t.isAyahEnd) {
          drawAyahEndMedallion(
            ctx,
            t.text,
            t.verse.verseNumber,
            tRight,
            baselineY,
            t.verse.page,
            fontSizePx,
            paletteTarget,
            isTajweedEnabled
          );
        } else {
          drawColoredGlyphString(
            ctx,
            t.text,
            tRight,
            baselineY,
            t.verse.page,
            fontSizePx,
            paletteTarget,
            isTajweedEnabled
          );
        }
      }
    }, [
      line,
      widthPx,
      rowHeight,
      fontSizePx,
      selectedVerseKey,
      bookmarkedVerseNums,
      bookmarkedVerseKeys,
      isDarkTheme,
      themeId,
      isTajweedEnabled,
      activeVoiceWordKey,
      activeInspectedWordKey,
      mistakeWordKeys,
      voiceHighlightOpacity,
    ]);

    const getHitInfo = (clientX: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect)
        return {
          ayahEnd: null as VerseData | null,
          wordToken: null as CenteredLineToken | null,
          nearest: null as VerseData | null,
        };
      const x = clientX - rect.left;
      const rowW = rect.width;
      const edgePad = Math.max(8, Math.ceil(fontSizePx * 0.35));
      const minRightX = Math.min(rowW - 2, line.contentWidth + edgePad);
      const maxRightX = Math.max(minRightX, rowW - edgePad);
      const lineRightX = Math.max(
        minRightX,
        Math.min(maxRightX, (rowW + line.contentWidth) * 0.5)
      );

      let ayahEnd: VerseData | null = null;
      let hitToken: VerseData | null = null;
      let wordToken: CenteredLineToken | null = null;
      let bestDist = Infinity;
      let nearest: VerseData | null = null;

      for (const t of line.tokens) {
        const tRight = lineRightX - t.offsetFromLineRight;
        const tLeft = tRight - t.widthPx;
        if (t.isAyahEnd && x >= tLeft - 14 && x <= tRight + 14) {
          ayahEnd = t.verse;
        }
        if (!t.isAyahEnd && t.wordIndex > 0 && x >= tLeft - 6 && x <= tRight + 6) {
          wordToken = t;
        }
        if (x >= tLeft - 12 && x <= tRight + 12) {
          hitToken = t.verse;
        }
        const mid = tRight - t.widthPx * 0.5;
        const dist = Math.abs(x - mid);
        if (dist < bestDist) {
          bestDist = dist;
          nearest = t.verse;
        }
      }
      return { ayahEnd, wordToken, nearest: hitToken ?? nearest };
    };

    const clearLongPress = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };

    return (
      <canvas
        ref={canvasRef}
        style={{
          width: `${widthPx}px`,
          maxWidth: "100%",
          height: `${rowHeight}px`,
          display: "block",
          margin: "0 auto",
          cursor: "pointer",
          touchAction: "pan-y",
          userSelect: "none",
        }}
        onPointerDown={(e) => {
          if (e.button === 2) return;
          longPressedRef.current = false;
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
          clearLongPress();
          const cx = e.clientX;
          longPressTimerRef.current = window.setTimeout(() => {
            longPressedRef.current = true;
            const { nearest } = getHitInfo(cx);
            if (nearest) onLongPressVerse(nearest);
          }, 420);
        }}
        onPointerMove={(e) => {
          const start = pointerDownPosRef.current;
          if (start && (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10)) {
            clearLongPress();
          }
        }}
        onPointerUp={(e) => {
          clearLongPress();
          const start = pointerDownPosRef.current;
          pointerDownPosRef.current = null;
          if (longPressedRef.current) {
            longPressedRef.current = false;
            return;
          }
          if (start && (Math.abs(e.clientX - start.x) > 12 || Math.abs(e.clientY - start.y) > 12)) {
            return;
          }
          const { ayahEnd, wordToken } = getHitInfo(e.clientX);
          if (ayahEnd) {
            onAyahNumberTap(ayahEnd);
          } else if (wordToken && onWordTap) {
            onWordTap(wordToken);
          } else {
            onSingleTapEmptyOrWord();
          }
        }}
        onPointerCancel={clearLongPress}
        onContextMenu={(e) => {
          e.preventDefault();
          clearLongPress();
          const { nearest } = getHitInfo(e.clientX);
          if (nearest) onLongPressVerse(nearest);
        }}
      />
    );
  },
  (prev, next) => {
    if (
      prev.line !== next.line ||
      prev.widthPx !== next.widthPx ||
      prev.fontSizePx !== next.fontSizePx ||
      prev.isDarkTheme !== next.isDarkTheme ||
      prev.themeId !== next.themeId ||
      prev.isTajweedEnabled !== next.isTajweedEnabled ||
      prev.mistakeWordKeys !== next.mistakeWordKeys ||
      prev.voiceHighlightOpacity !== next.voiceHighlightOpacity ||
      prev.bookmarkedVerseNums !== next.bookmarkedVerseNums ||
      prev.bookmarkedVerseKeys !== next.bookmarkedVerseKeys
    ) {
      return false;
    }
    if (prev.activeVoiceWordKey !== next.activeVoiceWordKey) {
      const ws = next.line.wordKeySet;
      const prevTouchesLine =
        prev.activeVoiceWordKey !== null && ws.has(prev.activeVoiceWordKey);
      const nextTouchesLine =
        next.activeVoiceWordKey !== null && ws.has(next.activeVoiceWordKey);
      if (prevTouchesLine || nextTouchesLine) return false;
    }
    if (prev.activeInspectedWordKey !== next.activeInspectedWordKey) {
      const ws = next.line.wordKeySet;
      const prevInsp =
        Boolean(prev.activeInspectedWordKey) &&
        ws.has(prev.activeInspectedWordKey!);
      const nextInsp =
        Boolean(next.activeInspectedWordKey) &&
        ws.has(next.activeInspectedWordKey!);
      if (prevInsp || nextInsp) return false;
    }
    if (prev.selectedVerseKey !== next.selectedVerseKey) {
      const vs = next.line.verseKeySet;
      const prevSel =
        prev.selectedVerseKey !== null && vs.has(prev.selectedVerseKey);
      const nextSel =
        next.selectedVerseKey !== null && vs.has(next.selectedVerseKey);
      if (prevSel || nextSel) return false;
    }
    return true;
  }
);

interface SurahOrnamentHeaderBannerProps {
  surah: SurahInfo;
  availableWidthPx: number;
  isDarkTheme: boolean;
  themeId?: AppThemeId;
  onTap: () => void;
}

export const SurahOrnamentHeaderBanner: React.FC<SurahOrnamentHeaderBannerProps> = ({
  surah,
  availableWidthPx,
  isDarkTheme,
  themeId,
  onTap,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [measuredHostW, setMeasuredHostW] = useState<number>(0);
  const [fontReady, setFontReady] = useState<boolean>(
    () => quranRepo.readerAssetsLoaded && quranRepo.isFontLoaded(606)
  );

  useEffect(() => {
    if (fontReady) return;
    let cancelled = false;
    void Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontLoaded(606),
    ]).then(() => {
      if (!cancelled) setFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fontReady]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const sync = () => {
      const w = Math.floor(host.clientWidth);
      if (w > 0) {
        setMeasuredHostW((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
      }
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  const renderW = Math.max(
    180,
    measuredHostW > 0 ? measuredHostW : availableWidthPx
  );
  const maxFrameWidthPx = Math.min(
    renderW >= 720 ? 640 : 490,
    Math.max(172, renderW - 8)
  );
  const targetTextSize = maxFrameWidthPx / (8256 / 2500);
  const frameHeightPx = targetTextSize * (1026 / 2500);
  const topPadPx = 14;
  const bottomPadPx = 14;
  const totalHeight = Math.ceil(frameHeightPx + topPadPx + bottomPadPx);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || renderW <= 0 || !surah.headerChar || !fontReady) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(renderW * dpr);
    canvas.height = Math.round(totalHeight * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, renderW, totalHeight);

    const family = quranRepo.getFontFamilyForId(606);
    let drawTextSize = targetTextSize;
    ctx.font = `${drawTextSize}px "${family}"`;
    let m = ctx.measureText(surah.headerChar);
    if (m.width > maxFrameWidthPx && m.width > 0) {
      drawTextSize = drawTextSize * (maxFrameWidthPx / m.width);
      ctx.font = `${drawTextSize}px "${family}"`;
      m = ctx.measureText(surah.headerChar);
    }

    const actualW = m.width;
    const rightX = (renderW + actualW) * 0.5;
    const hasBox =
      typeof m.actualBoundingBoxAscent === "number" &&
      typeof m.actualBoundingBoxDescent === "number" &&
      m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 2;
    const baselineY = hasBox
      ? (totalHeight + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent)) * 0.5
      : topPadPx + frameHeightPx * 0.5;

    drawColoredGlyphString(
      ctx,
      surah.headerChar,
      rightX,
      baselineY,
      606,
      drawTextSize,
      themeId ?? isDarkTheme,
      true
    );
  }, [surah.headerChar, renderW, maxFrameWidthPx, totalHeight, targetTextSize, frameHeightPx, isDarkTheme, themeId, fontReady]);

  return (
    <div ref={hostRef} style={{ width: "100%" }}>
      <canvas
        ref={canvasRef}
        onClick={onTap}
        style={{
          width: `${renderW}px`,
          height: `${totalHeight}px`,
          display: "block",
          margin: "0 auto",
          cursor: "pointer",
        }}
      />
    </div>
  );
};

interface BismillahOrnamentBannerProps {
  surahId: number;
  availableWidthPx: number;
  isDarkTheme: boolean;
  themeId?: AppThemeId;
  isTajweedEnabled?: boolean;
  onTap: () => void;
}

export const BismillahOrnamentBanner: React.FC<BismillahOrnamentBannerProps> = ({
  surahId,
  availableWidthPx,
  isDarkTheme,
  themeId,
  isTajweedEnabled = true,
  onTap,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [measuredHostW, setMeasuredHostW] = useState<number>(0);
  const [fontReady, setFontReady] = useState<boolean>(
    () => quranRepo.readerAssetsLoaded && quranRepo.isFontLoaded(605)
  );

  useEffect(() => {
    if (fontReady) return;
    let cancelled = false;
    void Promise.all([
      quranRepo.ensureReaderAssetsLoaded(),
      quranRepo.ensureFontLoaded(605),
    ]).then(() => {
      if (!cancelled) setFontReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fontReady]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const sync = () => {
      const w = Math.floor(host.clientWidth);
      if (w > 0) {
        setMeasuredHostW((prev) => (Math.abs(prev - w) >= 1 ? w : prev));
      }
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  const renderW = Math.max(
    180,
    measuredHostW > 0 ? measuredHostW : availableWidthPx
  );
  const maxBismillahWidth = Math.min(
    renderW >= 720 ? 560 : 440,
    renderW * 0.88,
    Math.max(160, renderW - 12)
  );
  const effectiveTextSize = maxBismillahWidth / 11.2056;
  const actualAscentPx = effectiveTextSize * (3174 / 2500);
  const actualDescentPx = effectiveTextSize * (1600 / 2500);
  const actualGlyphHeightPx = actualAscentPx + actualDescentPx;
  const topPadPx = 16;
  const bottomPadPx = 16;
  const totalHeight = Math.ceil(actualGlyphHeightPx + topPadPx + bottomPadPx);
  const bismillahText = quranRepo.getBismillahText(surahId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || renderW <= 0 || !fontReady) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(renderW * dpr);
    canvas.height = Math.round(totalHeight * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, renderW, totalHeight);

    const family = quranRepo.getFontFamilyForId(605);
    let drawTextSize = effectiveTextSize;
    ctx.font = `${drawTextSize}px "${family}"`;
    let finalW = 0;
    for (let i = 0; i < bismillahText.length; i++) {
      finalW += ctx.measureText(bismillahText[i]).width;
    }
    if (finalW > maxBismillahWidth && finalW > 0) {
      drawTextSize = drawTextSize * (maxBismillahWidth / finalW);
      ctx.font = `${drawTextSize}px "${family}"`;
      finalW = 0;
      for (let i = 0; i < bismillahText.length; i++) {
        finalW += ctx.measureText(bismillahText[i]).width;
      }
    }

    const rightX = (renderW + finalW) * 0.5;
    const baselineY = topPadPx + drawTextSize * (3174 / 2500);

    drawColoredGlyphString(
      ctx,
      bismillahText,
      rightX,
      baselineY,
      605,
      drawTextSize,
      themeId ?? isDarkTheme,
      isTajweedEnabled
    );
  }, [bismillahText, renderW, maxBismillahWidth, totalHeight, effectiveTextSize, isDarkTheme, themeId, isTajweedEnabled, fontReady]);

  return (
    <div ref={hostRef} style={{ width: "100%" }}>
      <canvas
        ref={canvasRef}
        onClick={onTap}
        style={{
          width: `${renderW}px`,
          height: `${totalHeight}px`,
          display: "block",
          margin: "0 auto",
          cursor: "pointer",
        }}
      />
    </div>
  );
};

export interface TajweedWordGlyphProps {
  page: number;
  glyphText?: string;
  fallbackUthmani: string;
  fontSizePx: number;
  isDarkTheme: boolean;
  themeId?: AppThemeId;
  isTajweedEnabled: boolean;
  fontLoaded?: boolean;
  fallbackColor?: string;
  monochromeColor?: string;
  fallbackFontFamily?: string;
  ariaLabel?: string;
}

export const TajweedWordGlyph: React.FC<TajweedWordGlyphProps> = React.memo(
  ({
    page,
    glyphText,
    fallbackUthmani,
    fontSizePx,
    isDarkTheme,
    themeId,
    isTajweedEnabled,
    fontLoaded,
    fallbackColor,
    monochromeColor,
    fallbackFontFamily,
    ariaLabel,
  }) => {
    const paletteTarget = themeId ?? isDarkTheme;
    const ready = Boolean(
      glyphText &&
        quranRepo.isFontLoaded(page) &&
        (fontLoaded ?? true)
    );

    if (!ready || !glyphText) {
      return (
        <span
          aria-label={ariaLabel}
          style={{
            fontFamily:
              fallbackFontFamily ??
              '"QuranUthmani", "Amiri Quran", "Traditional Arabic", serif',
            fontSize: fontSizePx,
            lineHeight: 1.9,
            color: fallbackColor ?? getNormalTextColor(paletteTarget),
          }}
        >
          {fallbackUthmani}
        </span>
      );
    }

    const family = quranRepo.getFontFamilyForId(page);
    const normalColor = monochromeColor ?? getNormalTextColor(paletteTarget);
    const bleedY = Math.round(fontSizePx * 0.24);

    if (!isTajweedEnabled) {
      return (
        <span
          aria-label={ariaLabel ?? fallbackUthmani}
          dir="rtl"
          style={{
            display: "inline-flex",
            alignItems: "baseline",
            fontFamily: `"${family}"`,
            fontSize: `${fontSizePx}px`,
            lineHeight: MUSHAF_LINE_HEIGHT_RATIO,
            marginTop: `-${bleedY}px`,
            marginBottom: `-${bleedY}px`,
            color: normalColor,
            whiteSpace: "nowrap",
            pointerEvents: "none",
            userSelect: "none",
          }}
        >
          {glyphText}
        </span>
      );
    }

    const nodes: React.ReactNode[] = [];
    for (let i = 0; i < glyphText.length; i++) {
      const ch = glyphText[i];
      const cp = ch.charCodeAt(0);
      const layers = quranRepo.getColrLayers(page, cp);
      if (!layers || layers.length === 0) {
        nodes.push(
          <span key={i} style={{ color: normalColor }}>
            {ch}
          </span>
        );
      } else if (layers.length === 1) {
        const packed = layers[0];
        const layerCp = (packed >>> 8) & 0xffff;
        const colorId = packed & 0xff;
        nodes.push(
          <span key={i} style={{ color: getTajweedColor(colorId, paletteTarget) }}>
            {String.fromCharCode(layerCp)}
          </span>
        );
      } else {
        const basePacked = layers[0];
        const baseLayerCp = (basePacked >>> 8) & 0xffff;
        const baseColorId = basePacked & 0xff;
        const overlays: React.ReactNode[] = [];
        for (let l = 1; l < layers.length; l++) {
          const packed = layers[l];
          const layerCp = (packed >>> 8) & 0xffff;
          const colorId = packed & 0xff;
          overlays.push(
            <span
              key={l}
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                color: getTajweedColor(colorId, paletteTarget),
                pointerEvents: "none",
              }}
            >
              {String.fromCharCode(layerCp)}
            </span>
          );
        }
        nodes.push(
          <span
            key={i}
            dir="ltr"
            style={{
              position: "relative",
              display: "inline-block",
              color: getTajweedColor(baseColorId, paletteTarget),
            }}
          >
            {String.fromCharCode(baseLayerCp)}
            {overlays}
          </span>
        );
      }
    }

    return (
      <span
        aria-label={ariaLabel ?? fallbackUthmani}
        dir="rtl"
        style={{
          display: "inline-flex",
          alignItems: "baseline",
          fontFamily: `"${family}"`,
          fontSize: `${fontSizePx}px`,
          lineHeight: MUSHAF_LINE_HEIGHT_RATIO,
          marginTop: `-${bleedY}px`,
          marginBottom: `-${bleedY}px`,
          whiteSpace: "nowrap",
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        {nodes}
      </span>
    );
  }
);

export interface QuranAyahEndGlyphProps {
  page: number;
  endGlyph: string;
  verseNumber: number;
  fontSizePx: number;
  isDarkTheme: boolean;
  themeId?: AppThemeId;
  isTajweedEnabled: boolean;
  fontLoaded?: boolean;
  isHighlighted?: boolean;
  highlightColor?: string;
  fallbackColor?: string;
}

/**
 * Authentic Quran.com DOM Ayah End Medallion (`CharType.End` via `GlyphWord`).
 * Renders `v.endGlyph` (`code_v2`) directly from the page's QCF V4 font (`p001.ttf..p604.ttf`)
 * with its native COLRv1 layers + official CPAL palette (or monochrome `code_v2` outline when
 * Tajweed is off), using Quran.com's `UthmanicHafs` (`UthmanicHafs1Ver18.woff2`) OpenType GSUB
 * end-of-ayah ligature while the page font loads.
 */
export const QuranAyahEndGlyph: React.FC<QuranAyahEndGlyphProps> = React.memo(
  ({
    page,
    endGlyph,
    verseNumber,
    fontSizePx,
    isDarkTheme,
    themeId,
    isTajweedEnabled,
    fontLoaded,
    isHighlighted = false,
    highlightColor,
    fallbackColor,
  }) => {
    const paletteTarget = themeId ?? isDarkTheme;
    const monochrome =
      isHighlighted && !isTajweedEnabled && highlightColor
        ? highlightColor
        : getNormalTextColor(paletteTarget);
    const fallbackInk =
      isHighlighted && highlightColor
        ? highlightColor
        : fallbackColor ?? getNormalTextColor(paletteTarget);

    return (
      <TajweedWordGlyph
        page={page}
        glyphText={endGlyph}
        fallbackUthmani={encodeUthmanicHafsEndLigature(verseNumber)}
        fallbackFontFamily='"UthmanicHafs", "QuranUthmani", serif'
        fontSizePx={fontSizePx}
        isDarkTheme={isDarkTheme}
        themeId={themeId}
        isTajweedEnabled={isTajweedEnabled}
        fontLoaded={fontLoaded}
        fallbackColor={fallbackInk}
        monochromeColor={monochrome}
        ariaLabel={`Ayah ${verseNumber}`}
      />
    );
  }
);
