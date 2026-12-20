import { quranRepo, type SurahInfo, type VerseData } from "../data/quranRepository";
import { ENGLISH_SURAH_NAMES, toWesternNumerals } from "../data/strings";
import { getTajweedColor, type AppThemeId } from "../data/themes";
import type { WbwSurahData, WbwWordEntry } from "../data/studyRepository";
import {
  buildCenteredSurahLines,
  drawAyahEndMedallion,
  MUSHAF_BASELINE_RATIO,
  type CenteredLineToken,
  type CenteredSurahLine,
} from "../components/TajweedCanvasRenderer";
import {
  lookupShortsCueAtTime,
  sampleVoiceEnergyAtTime,
  type PreparedShortsAudio,
} from "./shortsAudioEngine";
import {
  cleanScholarlySnippet,
  getShortsPalette,
  isGrammaticalParticleNote,
  type ShortsCalligraphyMode,
  type ShortsPaletteDef,
  type ShortsPatternId,
  type ShortsScholarlyItem,
  type ShortsStudioConfig,
} from "./shortsTypes";

export const SHORTS_CANVAS_W = 1080;
export const SHORTS_CANVAS_H = 1920;

export interface ShortsRenderContextData {
  surah: SurahInfo;
  verses: VerseData[];
  scholarlyItems: ShortsScholarlyItem[];
  wbwData: WbwSurahData | null;
  audio: PreparedShortsAudio | null;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
}

const DETERMINISTIC_MOTES: ReadonlyArray<DustMote> = (() => {
  const arr: DustMote[] = [];
  let seed = 0x9e3779b9;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 34; i++) {
    arr.push({
      x: 70 + rand() * 940,
      y: 120 + rand() * 1680,
      r: 1.6 + rand() * 3.4,
      speedY: 14 + rand() * 26,
      driftX: 12 + rand() * 24,
      phase: rand() * Math.PI * 2,
    });
  }
  return arr;
})();

const STAR_FIELD: ReadonlyArray<{ x: number; y: number; r: number; ph: number }> =
  (() => {
    const arr: Array<{ x: number; y: number; r: number; ph: number }> = [];
    let seed = 0x243f6a88;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return (seed >>> 8) / 0xffffff;
    };
    for (let i = 0; i < 42; i++) {
      arr.push({
        x: 40 + rand() * 1000,
        y: 40 + rand() * 980,
        r: 1.1 + rand() * 2.4,
        ph: rand() * Math.PI * 2,
      });
    }
    return arr;
  })();

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function hexWithAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const c = color.trim();
  if (c.startsWith("#") && c.length === 7) {
    const r = parseInt(c.slice(1, 3), 16);
    const g = parseInt(c.slice(3, 5), 16);
    const b = parseInt(c.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }
  const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
  if (m) {
    return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${a.toFixed(3)})`;
  }
  return c;
}

/**
 * Builds the classic pointed Mamluk Mihrab arch path enclosing `[xL..xR]` from `yApex` down to `yBottom`.
 */
function tracePointedMihrabArch(
  ctx: CanvasRenderingContext2D,
  xL: number,
  xR: number,
  yApex: number,
  ySpring: number,
  yBottom: number,
  bottomRadius = 22
): void {
  const cx = (xL + xR) * 0.5;
  const halfW = (xR - xL) * 0.5;
  const r = Math.min(bottomRadius, halfW * 0.2);

  ctx.beginPath();
  ctx.moveTo(cx, yApex);
  // Right ogee-pointed curve from apex down to right spring point
  ctx.bezierCurveTo(
    cx + halfW * 0.34,
    yApex + (ySpring - yApex) * 0.16,
    xR,
    yApex + (ySpring - yApex) * 0.52,
    xR,
    ySpring
  );
  ctx.lineTo(xR, yBottom - r);
  ctx.quadraticCurveTo(xR, yBottom, xR - r, yBottom);
  ctx.lineTo(xL + r, yBottom);
  ctx.quadraticCurveTo(xL, yBottom, xL, yBottom - r);
  ctx.lineTo(xL, ySpring);
  // Left ogee-pointed curve back up to apex
  ctx.bezierCurveTo(
    xL,
    yApex + (ySpring - yApex) * 0.52,
    cx - halfW * 0.34,
    yApex + (ySpring - yApex) * 0.16,
    cx,
    yApex
  );
  ctx.closePath();
}

/**
 * Draws the geometric background pattern across the 1080x1920 canvas.
 */
function drawGeometricPattern(
  ctx: CanvasRenderingContext2D,
  patternId: ShortsPatternId,
  pal: ShortsPaletteDef,
  opacity: number,
  tSec: number,
  motion: number
): void {
  if (patternId === "none" || opacity <= 0.01) return;

  ctx.save();
  const baseAlpha = (pal.isDark ? 0.11 : 0.13) * opacity;
  ctx.strokeStyle = hexWithAlpha(pal.goldBright, baseAlpha);
  ctx.lineWidth = 1.6;

  const driftY = (tSec * 7 * motion) % 108;

  if (patternId === "square-octagon") {
    // Reference-inspired repeating double-square & chamfered inner tile grid
    const cell = 96;
    for (let y = -cell + driftY; y < SHORTS_CANVAS_H + cell; y += cell) {
      for (let x = 24; x < SHORTS_CANVAS_W; x += cell) {
        const pad = 12;
        const s = cell - pad * 2;
        drawRoundedRectPath(ctx, x + pad, y + pad, s, s, 8);
        ctx.stroke();

        const inPad = 24;
        const inS = cell - inPad * 2;
        drawRoundedRectPath(ctx, x + inPad, y + inPad, inS, inS, 4);
        ctx.stroke();
      }
    }
  } else if (patternId === "eight-star") {
    // 8-pointed Rub el Hizb interlocking squares
    const cell = 120;
    for (let y = -cell + driftY; y < SHORTS_CANVAS_H + cell; y += cell) {
      for (let x = 30; x < SHORTS_CANVAS_W + 60; x += cell) {
        const cx = x + cell * 0.5;
        const cy = y + cell * 0.5;
        const r = 32;
        for (let rot = 0; rot < 2; rot++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((rot * Math.PI) / 4);
          ctx.strokeRect(-r, -r, r * 2, r * 2);
          ctx.restore();
        }
      }
    }
  } else if (patternId === "hex-girih") {
    const stepX = 112;
    const stepY = 97;
    let row = 0;
    for (let y = -stepY + (driftY % stepY); y < SHORTS_CANVAS_H + stepY; y += stepY) {
      const shift = row % 2 === 0 ? 0 : stepX * 0.5;
      for (let x = -stepX + shift; x < SHORTS_CANVAS_W + stepX; x += stepX) {
        const r = 42;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3 + Math.PI / 6;
          const px = x + Math.cos(ang) * r;
          const py = y + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      row++;
    }
  } else if (patternId === "scallop-mihrab") {
    const cellW = 120;
    const cellH = 140;
    for (let y = -cellH + (driftY % cellH); y < SHORTS_CANVAS_H + cellH; y += cellH) {
      for (let x = 0; x < SHORTS_CANVAS_W + cellW; x += cellW) {
        const cx = x + cellW * 0.5;
        ctx.beginPath();
        ctx.moveTo(x + 12, y + cellH);
        ctx.quadraticCurveTo(x + 12, y + 34, cx, y + 12);
        ctx.quadraticCurveTo(x + cellW - 12, y + 34, x + cellW - 12, y + cellH);
        ctx.stroke();
      }
    }
  } else if (patternId === "editorial-grid") {
    const m = 58;
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, baseAlpha * 1.6);
    ctx.strokeRect(m, m, SHORTS_CANVAS_W - m * 2, SHORTS_CANVAS_H - m * 2);
    const cLen = 34;
    ctx.lineWidth = 3;
    const corners: Array<[number, number, number, number]> = [
      [m, m, 1, 1],
      [SHORTS_CANVAS_W - m, m, -1, 1],
      [m, SHORTS_CANVAS_H - m, 1, -1],
      [SHORTS_CANVAS_W - m, SHORTS_CANVAS_H - m, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * cLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * cLen, cy);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawFloatingDustMotes(
  ctx: CanvasRenderingContext2D,
  pal: ShortsPaletteDef,
  tSec: number,
  motion: number,
  voiceEnergy: number,
  count = 26
): void {
  if (motion <= 0.02) return;
  ctx.save();
  for (let i = 0; i < Math.min(count, DETERMINISTIC_MOTES.length); i++) {
    const m = DETERMINISTIC_MOTES[i];
    const y =
      ((m.y - tSec * m.speedY * motion) % SHORTS_CANVAS_H + SHORTS_CANVAS_H) %
      SHORTS_CANVAS_H;
    const x = m.x + Math.sin(tSec * 0.75 * motion + m.phase) * m.driftX;
    const pulse =
      0.38 +
      0.42 * Math.sin(tSec * 1.9 + m.phase) +
      voiceEnergy * 0.22;
    const alpha = Math.max(0.06, Math.min(0.68, pulse * (pal.isDark ? 0.55 : 0.36)));

    const grad = ctx.createRadialGradient(x, y, 0, x, y, m.r * 3.2);
    grad.addColorStop(0, hexWithAlpha(pal.goldBright, alpha));
    grad.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, m.r * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRubElHizbFinial(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  strokeColor: string,
  fillBg: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillBg;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 3.2;

  // Outer rotated diamond
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.rect(-size, -size, size * 2, size * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Subtle upright square ornament
  const s2 = size * 0.72;
  ctx.lineWidth = 2.0;
  ctx.strokeRect(-s2, -s2, s2 * 2, s2 * 2);

  // Inner solid diamond jewel
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = strokeColor;
  const s3 = size * 0.34;
  ctx.fillRect(-s3, -s3, s3 * 2, s3 * 2);
  ctx.restore();

  ctx.restore();
}

function drawShamsaMandala(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angleRad: number,
  strokeColor: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.strokeStyle = hexWithAlpha(strokeColor, alpha);
  ctx.lineWidth = 2.0;

  const folds = 12;
  for (let k = 0; k < folds; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI * 2) / folds);
    const s = radius * 0.56;
    ctx.strokeRect(-s, -s, s * 2, s * 2);

    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(radius * 0.22, -radius * 0.55, 0, -radius * 0.22);
    ctx.quadraticCurveTo(-radius * 0.22, -radius * 0.55, 0, -radius);
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHangingMishkatLantern(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  chainLen: number,
  scale: number,
  swayRad: number,
  pal: ShortsPaletteDef,
  voiceEnergy: number
): void {
  ctx.save();
  ctx.translate(anchorX, 0);
  ctx.rotate(swayRad);

  // Suspension chain
  ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.72);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, chainLen);
  ctx.stroke();

  const ly = chainLen;
  // Volumetric warm cone of light descending from lantern
  const coneH = 740 * scale;
  const coneW = 310 * scale;
  const coneGrad = ctx.createLinearGradient(0, ly + 25 * scale, 0, ly + coneH);
  coneGrad.addColorStop(
    0,
    hexWithAlpha(pal.goldBright, 0.26 + voiceEnergy * 0.14)
  );
  coneGrad.addColorStop(0.5, hexWithAlpha(pal.goldBright, 0.08));
  coneGrad.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(-18 * scale, ly + 32 * scale);
  ctx.lineTo(18 * scale, ly + 32 * scale);
  ctx.lineTo(coneW, ly + coneH);
  ctx.lineTo(-coneW, ly + coneH);
  ctx.closePath();
  ctx.fill();

  // Radial core glow
  const coreR = (95 + voiceEnergy * 34) * scale;
  const radGrad = ctx.createRadialGradient(
    0,
    ly + 48 * scale,
    4,
    0,
    ly + 48 * scale,
    coreR
  );
  radGrad.addColorStop(0, hexWithAlpha("#FFF7D6", 0.85));
  radGrad.addColorStop(0.4, hexWithAlpha(pal.goldBright, 0.36));
  radGrad.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
  ctx.fillStyle = radGrad;
  ctx.beginPath();
  ctx.arc(0, ly + 48 * scale, coreR, 0, Math.PI * 2);
  ctx.fill();

  // Pierced-brass Mamluk lantern body silhouette
  ctx.fillStyle = pal.isDark ? "#1B1610" : "#5A3C10";
  ctx.strokeStyle = pal.archStroke;
  ctx.lineWidth = 2.4 * scale;

  // Dome cap
  ctx.beginPath();
  ctx.moveTo(-22 * scale, ly + 24 * scale);
  ctx.quadraticCurveTo(0, ly + 2 * scale, 22 * scale, ly + 24 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hexagonal glass chamber
  ctx.fillStyle = hexWithAlpha("#FFEAA0", 0.78 + voiceEnergy * 0.2);
  ctx.beginPath();
  ctx.moveTo(-24 * scale, ly + 24 * scale);
  ctx.lineTo(24 * scale, ly + 24 * scale);
  ctx.lineTo(17 * scale, ly + 74 * scale);
  ctx.lineTo(-17 * scale, ly + 74 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Finial drop
  ctx.fillStyle = pal.archStroke;
  ctx.beginPath();
  ctx.moveTo(-14 * scale, ly + 74 * scale);
  ctx.lineTo(14 * scale, ly + 74 * scale);
  ctx.lineTo(0, ly + 94 * scale);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Renders the selected animated vector art scene backdrop onto the 1080x1920 canvas.
 */
function drawAnimatedSceneWorld(
  ctx: CanvasRenderingContext2D,
  config: ShortsStudioConfig,
  pal: ShortsPaletteDef,
  tSec: number,
  voiceEnergy: number
): void {
  const motion = config.motionIntensity;

  // 1. Base Sky / Surface Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, SHORTS_CANVAS_H);
  skyGrad.addColorStop(0, pal.bgTop);
  skyGrad.addColorStop(0.52, pal.bgMid);
  skyGrad.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, SHORTS_CANVAS_W, SHORTS_CANVAS_H);

  // Subtle breathing ambient horizon glow
  const glowY =
    config.sceneStyle === "riwaq-sanctuary" || config.sceneStyle === "desert-dunes"
      ? 1380
      : 780;
  const glowR = 680 + voiceEnergy * 95 + Math.sin(tSec * 0.9 * motion) * 35;
  const ambGrad = ctx.createRadialGradient(540, glowY, 20, 540, glowY, glowR);
  ambGrad.addColorStop(
    0,
    hexWithAlpha(pal.horizonGlow, (pal.isDark ? 0.34 : 0.24) + voiceEnergy * 0.1)
  );
  ambGrad.addColorStop(1, hexWithAlpha(pal.horizonGlow, 0));
  ctx.fillStyle = ambGrad;
  ctx.fillRect(0, 0, SHORTS_CANVAS_W, SHORTS_CANVAS_H);

  // 2. Optional Geometric Pattern
  drawGeometricPattern(
    ctx,
    config.patternId,
    pal,
    config.patternOpacity,
    tSec,
    motion
  );

  // 3. Scene-Specific Procedural Vector Artwork
  if (config.sceneStyle === "mihrab-arch") {
    // Subtle outer border frame
    ctx.save();
    drawRoundedRectPath(ctx, 36, 36, 1008, 1848, 28);
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.26);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner sanctuary fill inside the Mihrab arch
    tracePointedMihrabArch(ctx, 118, 962, 134, 470, 1775, 22);
    const archFill = ctx.createLinearGradient(0, 134, 0, 1775);
    archFill.addColorStop(0, hexWithAlpha(pal.bgTop, 0.55));
    archFill.addColorStop(0.5, hexWithAlpha(pal.bgMid, 0.42));
    archFill.addColorStop(1, hexWithAlpha(pal.bgBottom, 0.68));
    ctx.fillStyle = archFill;
    ctx.fill();

    // Primary golden Mihrab arch stroke
    ctx.strokeStyle = pal.archStroke;
    ctx.lineWidth = 4.2;
    ctx.stroke();

    // Animated golden sheen gliding smoothly around the arch perimeter
    if (motion > 0.05) {
      const sheenY = 140 + ((tSec * 220 * motion) % 1620);
      const sheenGrad = ctx.createRadialGradient(
        540,
        sheenY,
        10,
        540,
        sheenY,
        360
      );
      sheenGrad.addColorStop(0, hexWithAlpha("#FFF8DC", 0.65));
      sheenGrad.addColorStop(1, hexWithAlpha(pal.archStroke, 0));
      ctx.strokeStyle = sheenGrad;
      ctx.lineWidth = 6.2;
      ctx.stroke();
    }

    // Secondary delicate inner hairline arch
    tracePointedMihrabArch(ctx, 138, 942, 158, 480, 1756, 16);
    ctx.strokeStyle = pal.archSecondary;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Crown Apex Finial (Rub el Hizb golden diamond jewel)
    drawRubElHizbFinial(ctx, 540, 128, 22, pal.archStroke, pal.bgMid);
    ctx.restore();

    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 24);
  } else if (config.sceneStyle === "riwaq-sanctuary") {
    // 9:16 Vertical Adaptation of Home Page CelestialMihrabBackdrop (Gouache Mamluk Riwaq Colonnade!)
    ctx.save();
    const yFloor = 1545;

    // Twinkling night/dawn stars in upper vista
    if (pal.isDark) {
      for (const st of STAR_FIELD) {
        if (st.y > yFloor - 80) continue;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(tSec * 1.4 + st.ph));
        ctx.fillStyle = hexWithAlpha("#FFF6DC", tw * 0.78);
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Celestial Crescent Moon or Solar Orb drifting smoothly across central arch vista
    const orbX = 540 + Math.sin(tSec * 0.18 * motion) * 85;
    const orbY = 305 + Math.cos(tSec * 0.14 * motion) * 18;
    const orbHalo = ctx.createRadialGradient(orbX, orbY, 8, orbX, orbY, 170);
    orbHalo.addColorStop(0, hexWithAlpha(pal.goldBright, 0.42 + voiceEnergy * 0.15));
    orbHalo.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
    ctx.fillStyle = orbHalo;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 170, 0, Math.PI * 2);
    ctx.fill();

    if (pal.isDark) {
      // Pure Mathematical Vector Crescent Moon (Zero composite cutout artifacts!)
      ctx.save();
      ctx.translate(orbX, orbY);
      ctx.rotate(-0.38);
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0.52, Math.PI * 2 - 0.52, false);
      ctx.arc(11, -1, 25.5, Math.PI * 2 - 0.72, 0.72, true);
      ctx.closePath();
      ctx.fillStyle = "#FFF5D6";
      ctx.shadowColor = hexWithAlpha(pal.goldBright, 0.65);
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = "#FFF6D1";
      ctx.beginPath();
      ctx.arc(orbX, orbY, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant gouache dunes along horizon yFloor
    ctx.fillStyle = hexWithAlpha(pal.horizonGlow, pal.isDark ? 0.24 : 0.3);
    ctx.beginPath();
    ctx.moveTo(0, yFloor);
    ctx.quadraticCurveTo(280, yFloor - 95, 560, yFloor - 48);
    ctx.quadraticCurveTo(840, yFloor - 110, 1080, yFloor - 38);
    ctx.lineTo(1080, yFloor);
    ctx.closePath();
    ctx.fill();

    // Sculpted Mamluk Spandrel Arch Wall + 2 Flanking 3D Columns framing the central stage
    const colPositions = [104, 976];
    // Spandrel wall above the grand cusped Riwaq arch
    ctx.beginPath();
    ctx.rect(0, 0, SHORTS_CANVAS_W, yFloor);
    // Cut out central grand pointed arch opening
    const archL = 118;
    const archR = 962;
    const archSpringY = 470;
    const archApexY = 126;
    ctx.moveTo(540, archApexY);
    ctx.bezierCurveTo(370, archApexY + 46, archL, archApexY + 190, archL, archSpringY);
    ctx.lineTo(archL, yFloor);
    ctx.lineTo(archR, yFloor);
    ctx.lineTo(archR, archSpringY);
    ctx.bezierCurveTo(archR, archApexY + 190, 710, archApexY + 46, 540, archApexY);
    ctx.closePath();
    const wallGrad = ctx.createLinearGradient(0, 0, 1080, yFloor);
    wallGrad.addColorStop(0, hexWithAlpha(pal.bgTop, 0.94));
    wallGrad.addColorStop(1, hexWithAlpha(pal.bgBottom, 0.97));
    ctx.fillStyle = wallGrad;
    ctx.fill("evenodd");

    // Lit 3D Golden Arch Soffit Bevel
    ctx.beginPath();
    ctx.moveTo(540, archApexY);
    ctx.bezierCurveTo(710, archApexY + 46, archR, archApexY + 190, archR, archSpringY);
    ctx.lineTo(archR, yFloor);
    ctx.moveTo(540, archApexY);
    ctx.bezierCurveTo(370, archApexY + 46, archL, archApexY + 190, archL, archSpringY);
    ctx.lineTo(archL, yFloor);
    ctx.strokeStyle = pal.archStroke;
    ctx.lineWidth = 5;
    ctx.stroke();

    // 3D Cylindrical Columns with Abacus Capitals
    for (const cx of colPositions) {
      const colW = 30;
      const capY = archSpringY - 6;
      const colGrad = ctx.createLinearGradient(cx - colW / 2, 0, cx + colW / 2, 0);
      colGrad.addColorStop(0, pal.bgBottom);
      colGrad.addColorStop(0.42, pal.goldBright);
      colGrad.addColorStop(1, pal.bgTop);
      ctx.fillStyle = colGrad;
      ctx.fillRect(cx - colW / 2, capY + 26, colW, yFloor - (capY + 26));

      // Sculpted Capital & Abacus
      ctx.fillStyle = pal.archStroke;
      drawRoundedRectPath(ctx, cx - 24, capY, 48, 9, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 22, capY + 9);
      ctx.lineTo(cx + 22, capY + 9);
      ctx.lineTo(cx + colW / 2, capY + 26);
      ctx.lineTo(cx - colW / 2, capY + 26);
      ctx.closePath();
      ctx.fill();

      // Column Plinth Base
      drawRoundedRectPath(ctx, cx - 24, yFloor - 14, 48, 14, 3);
      ctx.fill();
    }

    // Perspective Courtyard Tile Floor (`y = yFloor .. 1920`)
    const floorGrad = ctx.createLinearGradient(0, yFloor, 0, SHORTS_CANVAS_H);
    floorGrad.addColorStop(0, pal.bgMid);
    floorGrad.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, yFloor, SHORTS_CANVAS_W, SHORTS_CANVAS_H - yFloor);

    // Perspective tile courses + radial joints
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.22);
    ctx.lineWidth = 1.5;
    const courses = [1575, 1615, 1668, 1736, 1820, 1915];
    for (const cy of courses) {
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(SHORTS_CANVAS_W, cy);
      ctx.stroke();
    }
    for (let k = -5; k <= 5; k++) {
      ctx.beginPath();
      ctx.moveTo(540 + k * 78, yFloor);
      ctx.lineTo(540 + k * 215, SHORTS_CANVAS_H);
      ctx.stroke();
    }

    // Swaying Raycast Sunbeam / Moonbeam across Courtyard Floor!
    const beamShift = Math.sin(tSec * 0.45 * motion) * 65;
    const beamGrad = ctx.createLinearGradient(540, yFloor, 540 + beamShift, SHORTS_CANVAS_H);
    beamGrad.addColorStop(0, hexWithAlpha(pal.goldBright, 0.26 + voiceEnergy * 0.12));
    beamGrad.addColorStop(1, hexWithAlpha(pal.goldBright, 0.01));
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(archL + 18, yFloor);
    ctx.lineTo(archR - 18, yFloor);
    ctx.lineTo(1040 + beamShift, SHORTS_CANVAS_H);
    ctx.lineTo(40 + beamShift, SHORTS_CANVAS_H);
    ctx.closePath();
    ctx.fill();

    drawRubElHizbFinial(ctx, 540, archApexY - 4, 20, pal.archStroke, pal.bgMid);
    ctx.restore();
    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 22);
  } else if (config.sceneStyle === "sahar-lantern") {
    ctx.save();
    if (pal.isDark) {
      for (const st of STAR_FIELD) {
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(tSec * 1.6 + st.ph));
        ctx.fillStyle = hexWithAlpha("#FFF6DC", tw * 0.72);
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    tracePointedMihrabArch(ctx, 96, 984, 92, 430, 1790, 24);
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.55);
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 3 Gently Swaying Hanging Brass Mishkat Lanterns
    const sway1 = Math.sin(tSec * 0.95 * motion + 0.4) * 0.035;
    const sway2 = Math.sin(tSec * 0.82 * motion + 1.9) * 0.025;
    const sway3 = Math.sin(tSec * 1.02 * motion + 3.1) * 0.035;
    drawHangingMishkatLantern(ctx, 196, 175, 0.92, sway1, pal, voiceEnergy);
    drawHangingMishkatLantern(ctx, 884, 175, 0.92, sway3, pal, voiceEnergy);
    drawHangingMishkatLantern(ctx, 540, 88, 0.78, sway2, pal, voiceEnergy);

    ctx.restore();
    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 32);
  } else if (config.sceneStyle === "andalus-mandala") {
    const pulseScale = 1 + voiceEnergy * 0.045;
    drawShamsaMandala(
      ctx,
      540,
      790,
      430 * pulseScale,
      tSec * 0.07 * motion,
      pal.goldBright,
      pal.isDark ? 0.16 : 0.18
    );
    drawShamsaMandala(
      ctx,
      540,
      790,
      275 * pulseScale,
      -tSec * 0.11 * motion,
      pal.archStroke,
      pal.isDark ? 0.22 : 0.24
    );
    // Corner quarter-rosettes
    for (const [cx, cy] of [
      [54, 54],
      [1026, 54],
      [54, 1866],
      [1026, 1866],
    ]) {
      drawShamsaMandala(
        ctx,
        cx,
        cy,
        150,
        tSec * 0.05 * motion,
        pal.archStroke,
        0.24
      );
    }
    drawRoundedRectPath(ctx, 64, 64, 952, 1792, 30);
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.45);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 20);
  } else if (config.sceneStyle === "desert-dunes") {
    ctx.save();
    if (pal.isDark) {
      for (const st of STAR_FIELD) {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(tSec * 1.3 + st.ph));
        ctx.fillStyle = hexWithAlpha("#FFF7DF", tw * 0.8);
        ctx.beginPath();
        ctx.arc(st.x, st.y * 0.82, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Luminous horizon sun/moon halo behind distant mosque silhouette
    const hY = 1490;
    const hGlow = ctx.createRadialGradient(770, hY - 70, 12, 770, hY - 70, 390);
    hGlow.addColorStop(0, hexWithAlpha(pal.goldBright, 0.52 + voiceEnergy * 0.14));
    hGlow.addColorStop(0.5, hexWithAlpha(pal.horizonGlow, 0.28));
    hGlow.addColorStop(1, hexWithAlpha(pal.horizonGlow, 0));
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, hY - 460, 1080, 560);

    // Distant Sanctuary Dome & Slender Minaret Silhouette
    const silColor = hexWithAlpha(pal.bgBottom, 0.92);
    ctx.fillStyle = silColor;
    // Minaret
    ctx.fillRect(808, hY - 178, 16, 130);
    ctx.fillRect(804, hY - 184, 24, 6);
    ctx.fillRect(811, hY - 216, 10, 32);
    ctx.beginPath();
    ctx.moveTo(811, hY - 216);
    ctx.lineTo(816, hY - 238);
    ctx.lineTo(821, hY - 216);
    ctx.fill();
    // Dome
    ctx.beginPath();
    ctx.arc(748, hY - 78, 44, Math.PI, 0);
    ctx.lineTo(798, hY - 40);
    ctx.lineTo(698, hY - 40);
    ctx.closePath();
    ctx.fill();

    // 3 Parallax Gouache Desert Dune Waves
    const dShift1 = Math.sin(tSec * 0.22 * motion) * 26;
    const dShift2 = Math.cos(tSec * 0.18 * motion) * 38;
    ctx.fillStyle = hexWithAlpha(pal.horizonGlow, 0.32);
    ctx.beginPath();
    ctx.moveTo(0, hY - 24);
    ctx.bezierCurveTo(320 + dShift1, hY - 115, 720 + dShift1, hY + 25, 1080, hY - 58);
    ctx.lineTo(1080, 1920);
    ctx.lineTo(0, 1920);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hexWithAlpha(pal.bgBottom, 0.86);
    ctx.beginPath();
    ctx.moveTo(0, hY + 45);
    ctx.bezierCurveTo(380 + dShift2, hY - 35, 760 - dShift2, hY + 115, 1080, hY + 28);
    ctx.lineTo(1080, 1920);
    ctx.lineTo(0, 1920);
    ctx.closePath();
    ctx.fill();

    // Subtle upper arch frame hairline
    tracePointedMihrabArch(ctx, 88, 992, 96, 420, 1810, 24);
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.38);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 20);
  } else if (config.sceneStyle === "madinah-vellum") {
    // Illuminated Royal Mushaf Manuscript Border
    ctx.save();
    drawRoundedRectPath(ctx, 48, 48, 984, 1824, 20);
    ctx.strokeStyle = pal.archStroke;
    ctx.lineWidth = 5.5;
    ctx.stroke();

    drawRoundedRectPath(ctx, 66, 66, 948, 1788, 14);
    ctx.strokeStyle = pal.archSecondary;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    tracePointedMihrabArch(ctx, 104, 976, 126, 455, 1784, 18);
    ctx.strokeStyle = pal.archStroke;
    ctx.lineWidth = 3.4;
    ctx.stroke();

    drawRubElHizbFinial(ctx, 540, 120, 20, pal.archStroke, pal.bgTop);
    for (const [cx, cy] of [
      [88, 88],
      [992, 88],
      [88, 1832],
      [992, 1832],
    ]) {
      drawRubElHizbFinial(ctx, cx, cy, 15, pal.archStroke, pal.bgMid);
    }
    ctx.restore();
  } else if (config.sceneStyle === "celestial-aurora") {
    // Flowing Translucent Noor Silk Waves
    ctx.save();
    for (let band = 0; band < 3; band++) {
      const baseY = 440 + band * 340;
      const amp = (55 + band * 22) * (0.5 + motion * 0.7) + voiceEnergy * 34;
      const ribbonGrad = ctx.createLinearGradient(0, baseY - 160, 1080, baseY + 160);
      ribbonGrad.addColorStop(0, hexWithAlpha(pal.accentHighlight, 0));
      ribbonGrad.addColorStop(
        0.5,
        hexWithAlpha(
          band % 2 === 0 ? pal.horizonGlow : pal.goldBright,
          0.16 + voiceEnergy * 0.09
        )
      );
      ribbonGrad.addColorStop(1, hexWithAlpha(pal.goldBright, 0));

      ctx.fillStyle = ribbonGrad;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= 1080; x += 60) {
        const y =
          baseY +
          Math.sin(x * 0.005 + tSec * (0.8 + band * 0.25) * motion + band) * amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(1080, baseY + 220);
      ctx.lineTo(0, baseY + 220);
      ctx.closePath();
      ctx.fill();
    }
    drawRoundedRectPath(ctx, 76, 76, 928, 1768, 36);
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.34);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 28);
  } else {
    // minimal-cinematic: Editorial Top Spotlight Cone & Frosted Frame
    ctx.save();
    const spotGrad = ctx.createLinearGradient(540, 0, 540, 1460);
    spotGrad.addColorStop(0, hexWithAlpha(pal.goldBright, 0.22 + voiceEnergy * 0.1));
    spotGrad.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
    ctx.fillStyle = spotGrad;
    ctx.beginPath();
    ctx.moveTo(360, 0);
    ctx.lineTo(720, 0);
    ctx.lineTo(1040, 1480);
    ctx.lineTo(40, 1480);
    ctx.closePath();
    ctx.fill();

    drawRoundedRectPath(ctx, 68, 68, 944, 1784, 38);
    ctx.strokeStyle = hexWithAlpha(pal.archStroke, 0.28);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    drawFloatingDustMotes(ctx, pal, tSec, motion, voiceEnergy, 16);
  }
}

/**
 * Draws a single QCF V4 glyph string in Color-Tajweed, Pure Pearl/Ink, or Mamluk Gold mode.
 */
function drawShortsGlyphToken(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  baselineY: number,
  fontId: number,
  fontSizePx: number,
  calligraphyMode: ShortsCalligraphyMode,
  tajweedTheme: AppThemeId,
  solidColor: string
): void {
  const family = quranRepo.getFontFamilyForId(fontId);
  ctx.font = `${fontSizePx}px "${family}"`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  let penX = rightX;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cp = ch.charCodeAt(0);
    const charAdvance = ctx.measureText(ch).width;
    penX -= charAdvance;

    if (calligraphyMode === "tajweed") {
      const layers = quranRepo.getColrLayers(fontId, cp);
      if (layers && layers.length > 0) {
        for (let l = 0; l < layers.length; l++) {
          const packed = layers[l];
          const layerCp = (packed >>> 8) & 0xffff;
          const colorId = packed & 0xff;
          ctx.fillStyle =
            colorId === 0 || colorId === 14
              ? solidColor
              : getTajweedColor(colorId, tajweedTheme);
          ctx.fillText(String.fromCharCode(layerCp), penX, baselineY);
        }
      } else {
        ctx.fillStyle = solidColor;
        ctx.fillText(ch, penX, baselineY);
      }
    } else {
      ctx.fillStyle = solidColor;
      ctx.fillText(ch, penX, baselineY);
    }
  }
}

/**
 * Draws the ornamental Surah Calligraphic Title (`سُورَةُ ...`) in luminous gold + subtle divider rule.
 */
function drawSurahCalligraphicHeader(
  ctx: CanvasRenderingContext2D,
  surah: SurahInfo,
  centerY: number,
  pal: ShortsPaletteDef
): number {
  ctx.save();
  const hasHeaderFont = quranRepo.isFontLoaded(606) && Boolean(surah.headerChar);
  if (hasHeaderFont) {
    const family = quranRepo.getFontFamilyForId(606);
    let sz = 128;
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `${sz}px "${family}"`;
    let m = ctx.measureText(surah.headerChar);
    const maxW = 580;
    if (m.width > maxW && m.width > 0) {
      sz = sz * (maxW / m.width);
      ctx.font = `${sz}px "${family}"`;
      m = ctx.measureText(surah.headerChar);
    }
    const baseY = centerY + sz * 0.28;

    // Subtle soft shadow for royal gold embossing
    ctx.shadowColor = pal.isDark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.12)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = pal.goldBright;

    const cp = surah.headerChar.charCodeAt(0);
    const layers = quranRepo.getColrLayers(606, cp);
    const calligraphyGlyphs: string[] = [];
    if (layers && layers.length > 0) {
      for (let l = 0; l < layers.length; l++) {
        const packed = layers[l];
        const layerCp = (packed >>> 8) & 0xffff;
        const colorId = packed & 0xff;
        if (colorId === 13) {
          calligraphyGlyphs.push(String.fromCharCode(layerCp));
        }
      }
    }
    if (calligraphyGlyphs.length === 0) {
      calligraphyGlyphs.push(surah.headerChar);
    }

    let minInkOffset = Infinity;
    let maxInkOffset = -Infinity;
    for (const gStr of calligraphyGlyphs) {
      const gm = ctx.measureText(gStr);
      if (
        typeof gm.actualBoundingBoxLeft === "number" &&
        typeof gm.actualBoundingBoxRight === "number" &&
        gm.actualBoundingBoxRight + gm.actualBoundingBoxLeft > 2
      ) {
        minInkOffset = Math.min(minInkOffset, -gm.actualBoundingBoxLeft);
        maxInkOffset = Math.max(maxInkOffset, gm.actualBoundingBoxRight);
      }
    }
    const sharedPenX =
      minInkOffset < maxInkOffset
        ? 540 - (minInkOffset + maxInkOffset) * 0.5
        : 540 - m.width * 0.5;
    for (const gStr of calligraphyGlyphs) {
      ctx.fillText(gStr, sharedPenX, baseY);
    }
  } else {
    ctx.font = `700 54px "QuranUthmani", "Amiri Quran", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.goldBright;
    ctx.fillText(`سُورَةُ ${surah.nameArabic}`, 540, centerY);
  }

  // Delicate centered horizontal gold divider rule
  const ruleY = centerY + 66;
  const ruleGrad = ctx.createLinearGradient(355, ruleY, 725, ruleY);
  ruleGrad.addColorStop(0, hexWithAlpha(pal.archStroke, 0));
  ruleGrad.addColorStop(0.2, hexWithAlpha(pal.archStroke, 0.52));
  ruleGrad.addColorStop(0.5, hexWithAlpha(pal.goldBright, 0.85));
  ruleGrad.addColorStop(0.8, hexWithAlpha(pal.archStroke, 0.52));
  ruleGrad.addColorStop(1, hexWithAlpha(pal.archStroke, 0));
  ctx.strokeStyle = ruleGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(355, ruleY);
  ctx.lineTo(725, ruleY);
  ctx.stroke();

  ctx.restore();
  return ruleY + 26;
}

/**
 * Draws the ornamental Bismillah banner (`بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ`).
 */
function drawBismillahCalligraphy(
  ctx: CanvasRenderingContext2D,
  surahId: number,
  topY: number,
  pal: ShortsPaletteDef,
  isGlowing: boolean,
  voiceEnergy: number
): number {
  ctx.save();
  const bisText = quranRepo.getBismillahText(surahId);
  if (quranRepo.isFontLoaded(605)) {
    const family = quranRepo.getFontFamilyForId(605);
    const maxW = 470;
    let sz = 44;
    ctx.font = `${sz}px "${family}"`;
    let totalW = 0;
    for (let i = 0; i < bisText.length; i++) {
      totalW += ctx.measureText(bisText[i]).width;
    }
    if (totalW > 0) {
      sz = sz * (maxW / totalW);
      ctx.font = `${sz}px "${family}"`;
      totalW = 0;
      for (let i = 0; i < bisText.length; i++) {
        totalW += ctx.measureText(bisText[i]).width;
      }
    }

    const rightX = 540 + totalW * 0.5;
    const baselineY = topY + sz * 1.32;

    if (isGlowing) {
      const halo = ctx.createRadialGradient(
        540,
        baselineY - sz * 0.3,
        10,
        540,
        baselineY - sz * 0.3,
        260
      );
      halo.addColorStop(
        0,
        hexWithAlpha(pal.goldBright, 0.32 + voiceEnergy * 0.18)
      );
      halo.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(240, topY - 20, 600, sz * 2.2);
    }

    drawShortsGlyphToken(
      ctx,
      bisText,
      rightX,
      baselineY,
      605,
      sz,
      "gold",
      pal.tajweedTheme,
      isGlowing ? "#FFF7D6" : pal.goldBright
    );
    ctx.restore();
    return topY + sz * 1.95;
  }

  ctx.font = `600 44px "QuranUthmani", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = isGlowing ? "#FFF7D6" : pal.goldBright;
  ctx.fillText("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", 540, topY);
  ctx.restore();
  return topY + 76;
}

/**
 * Wraps Arabic or English paragraph text cleanly into lines fitting `maxWidthPx`,
 * enforcing Western numerals (`0-9`) on every output line.
 */
function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidthPx: number,
  maxLines = 4
): string[] {
  const clean = toWesternNumerals(rawText.replace(/\s+/g, " ").trim());
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const cand = current ? `${current} ${w}` : w;
    if (ctx.measureText(cand).width <= maxWidthPx || !current) {
      current = cand;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        const lastIdx = lines.length - 1;
        lines[lastIdx] = `${lines[lastIdx].replace(/[،.,;:]$/, "")}…`;
        return lines;
      }
      current = w;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function compareWordKeys(aKey: string, bKey: string): number {
  const pa = aKey.split(":").map(Number);
  const pb = bKey.split(":").map(Number);
  if (pa[0] !== pb[0]) return pa[0] - pb[0];
  if (pa[1] !== pb[1]) return pa[1] - pb[1];
  return pa[2] - pb[2];
}

/**
 * Fits QCF V4 Mushaf lines inside `[maxWidth, maxHeight]` by picking the largest crisp font size
 * (`minFontPx..maxFontPx`), and paginating into multi-line slides when needed.
 */
function layoutVersesWithPagination(params: {
  verses: VerseData[];
  boxWidthPx: number;
  boxHeightPx: number;
  fontScale: number;
  minFontPx: number;
  maxFontPx: number;
}): {
  fontSizePx: number;
  slides: CenteredSurahLine[][];
} {
  const {
    verses,
    boxWidthPx,
    boxHeightPx,
    fontScale,
    minFontPx,
    maxFontPx,
  } = params;

  const targetMax = Math.round(maxFontPx * fontScale);
  const targetMin = Math.round(minFontPx * Math.min(1, fontScale));
  const compactLineStepRatio = 2.08;

  // Try descending font sizes to fit on a single slide first!
  for (let sz = targetMax; sz >= targetMin; sz -= 4) {
    const lines = buildCenteredSurahLines(verses, sz, boxWidthPx);
    const neededH = lines.length * sz * compactLineStepRatio;
    if (neededH <= boxHeightPx) {
      return { fontSizePx: sz, slides: [lines] };
    }
  }

  // Passage is long: choose a comfortable readable font size and paginate cleanly into slides!
  const pagedFontPx = Math.max(targetMin, Math.round(56 * fontScale));
  const allLines = buildCenteredSurahLines(verses, pagedFontPx, boxWidthPx);
  const lineStep = pagedFontPx * compactLineStepRatio;
  const maxLinesPerSlide = Math.max(2, Math.floor(boxHeightPx / lineStep));

  const slides: CenteredSurahLine[][] = [];
  for (let i = 0; i < allLines.length; i += maxLinesPerSlide) {
    slides.push(allLines.slice(i, i + maxLinesPerSlide));
  }
  return {
    fontSizePx: pagedFontPx,
    slides: slides.length > 0 ? slides : [[]],
  };
}

function drawMushafSlideLines(params: {
  ctx: CanvasRenderingContext2D;
  slideLines: CenteredSurahLine[];
  fontSizePx: number;
  stageCenterX: number;
  stageTopY: number;
  stageHeight: number;
  config: ShortsStudioConfig;
  pal: ShortsPaletteDef;
  activeAyah: number;
  activeWordKey: string | null;
  voiceEnergy: number;
}): void {
  const {
    ctx,
    slideLines,
    fontSizePx,
    stageCenterX,
    stageTopY,
    stageHeight,
    config,
    pal,
    activeAyah,
    activeWordKey,
    voiceEnergy,
  } = params;

  if (slideLines.length === 0) return;

  const lineStep = fontSizePx * 2.1;
  const totalBlockH = slideLines.length * lineStep;
  const startY = stageTopY + Math.max(0, (stageHeight - totalBlockH) * 0.45);

  const baseSolidColor =
    config.calligraphyMode === "gold" ? pal.goldBright : pal.textPrimary;

  for (let lIdx = 0; lIdx < slideLines.length; lIdx++) {
    const line = slideLines[lIdx];
    const rowTopY = startY + lIdx * lineStep;
    const baselineY = rowTopY + fontSizePx * (MUSHAF_BASELINE_RATIO * 2.15);
    const lineRightX = stageCenterX + line.contentWidth * 0.5;

    for (const tok of line.tokens) {
      const tokRightX = lineRightX - tok.offsetFromLineRight;
      const tokCenterX = tokRightX - tok.widthPx * 0.5;
      const tokCenterY = baselineY - fontSizePx * 0.27;

      const isCurrentWord =
        !tok.isAyahEnd &&
        activeWordKey !== null &&
        !activeWordKey.startsWith("bismillah:") &&
        tok.wordKey === activeWordKey;

      const isAlreadyRecited =
        activeWordKey !== null &&
        !activeWordKey.startsWith("bismillah:") &&
        (tok.isAyahEnd
          ? tok.verse.verseNumber < activeAyah
          : compareWordKeys(tok.wordKey, activeWordKey) <= 0);

      // Draw active word highlight VFX
      if (isCurrentWord && config.wordHighlightStyle !== "off") {
        ctx.save();
        if (
          config.wordHighlightStyle === "gold-halo" ||
          config.wordHighlightStyle === "karaoke-fill"
        ) {
          const haloR = Math.max(tok.widthPx * 0.9, fontSizePx * 1.15) * (1 + voiceEnergy * 0.14);
          const halo = ctx.createRadialGradient(
            tokCenterX,
            tokCenterY,
            4,
            tokCenterX,
            tokCenterY,
            haloR
          );
          halo.addColorStop(
            0,
            hexWithAlpha(pal.goldBright, 0.34 + voiceEnergy * 0.18)
          );
          halo.addColorStop(0.55, hexWithAlpha(pal.goldBright, 0.12));
          halo.addColorStop(1, hexWithAlpha(pal.goldBright, 0));
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tokCenterX, tokCenterY, haloR, 0, Math.PI * 2);
          ctx.fill();

          // Subtle rounded glass pill
          const padX = 11;
          const boxH = fontSizePx * 1.32;
          drawRoundedRectPath(
            ctx,
            tokRightX - tok.widthPx - padX,
            tokCenterY - boxH * 0.52,
            tok.widthPx + padX * 2,
            boxH,
            16
          );
          ctx.fillStyle = hexWithAlpha(pal.goldBright, 0.13);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(pal.goldBright, 0.45);
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else if (config.wordHighlightStyle === "emerald-pill") {
          const padX = 13;
          const boxH = fontSizePx * 1.5;
          drawRoundedRectPath(
            ctx,
            tokRightX - tok.widthPx - padX,
            tokCenterY - boxH * 0.52,
            tok.widthPx + padX * 2,
            boxH,
            16
          );
          ctx.fillStyle = hexWithAlpha(pal.accentHighlight, 0.22);
          ctx.fill();
          ctx.strokeStyle = hexWithAlpha(pal.accentHighlight, 0.78);
          ctx.lineWidth = 2.2;
          ctx.stroke();
        } else if (config.wordHighlightStyle === "subtle") {
          ctx.strokeStyle = pal.goldBright;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(tokRightX - tok.widthPx + 4, baselineY + fontSizePx * 0.34);
          ctx.lineTo(tokRightX - 4, baselineY + fontSizePx * 0.34);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Opacity treatment for Karaoke progressive fill
      ctx.save();
      if (
        config.wordHighlightStyle === "karaoke-fill" &&
        activeWordKey !== null &&
        !activeWordKey.startsWith("bismillah:") &&
        !isAlreadyRecited
      ) {
        ctx.globalAlpha = 0.44;
      }

      if (tok.isAyahEnd) {
        const fontReady = quranRepo.isFontLoaded(tok.verse.page);
        if (fontReady) {
          drawAyahEndMedallion(
            ctx,
            tok.text,
            tok.verse.verseNumber,
            tokRightX,
            baselineY,
            tok.verse.page,
            fontSizePx,
            pal.tajweedTheme,
            config.calligraphyMode === "tajweed"
          );
        } else {
          // Western numeral medallion fallback while QCF font finishes loading
          const r = fontSizePx * 0.38;
          ctx.beginPath();
          ctx.arc(tokCenterX, tokCenterY, r, 0, Math.PI * 2);
          ctx.fillStyle = hexWithAlpha(pal.archStroke, 0.2);
          ctx.fill();
          ctx.strokeStyle = pal.archStroke;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = `800 ${Math.round(fontSizePx * 0.36)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = pal.textPrimary;
          ctx.fillText(
            toWesternNumerals(String(tok.verse.verseNumber)),
            tokCenterX,
            tokCenterY + 1
          );
        }
      } else if (quranRepo.isFontLoaded(tok.verse.page)) {
        drawShortsGlyphToken(
          ctx,
          tok.text,
          tokRightX,
          baselineY,
          tok.verse.page,
          fontSizePx,
          config.calligraphyMode,
          pal.tajweedTheme,
          isCurrentWord && pal.isDark ? "#FFFFFF" : baseSolidColor
        );
      } else {
        // Uthmani text fallback
        const uthWords = tok.verse.uthmaniText.trim().split(/\s+/);
        const uw = uthWords[Math.max(0, tok.wordIndex - 1)] ?? "";
        ctx.font = `${Math.round(fontSizePx * 0.88)}px "QuranUthmani", serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = baseSolidColor;
        ctx.fillText(uw, tokRightX, baselineY);
      }
      ctx.restore();
    }
  }
}

/**
 * Draws the Frosted Scholarly Companion Card (`معاني المفردات` / `التفسير` / `Translation`)
 * styled after the reference card in `image_579d48.jpg`.
 */
function drawScholarlyCompanionCard(params: {
  ctx: CanvasRenderingContext2D;
  config: ShortsStudioConfig;
  pal: ShortsPaletteDef;
  items: ShortsScholarlyItem[];
  activeAyah: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  singleAyahFocus: boolean;
}): void {
  const {
    ctx,
    config,
    pal,
    items,
    activeAyah,
    cardX,
    cardY,
    cardW,
    cardH,
    singleAyahFocus,
  } = params;

  const enabledItems = items.filter((it) => it.enabled);
  if (enabledItems.length === 0 || config.companionMode === "none") return;

  const displayItems = singleAyahFocus
    ? enabledItems.filter((it) => it.ayah === activeAyah)
    : enabledItems;
  const effectiveList =
    displayItems.length > 0 ? displayItems : enabledItems.slice(0, 2);

  // If multi-ayah poster has > 3 items, keep a sliding window of 3 centered around activeAyah
  let visibleItems = effectiveList;
  if (!singleAyahFocus && effectiveList.length > 3) {
    const activeIdx = Math.max(
      0,
      effectiveList.findIndex((it) => it.ayah >= activeAyah)
    );
    const start = Math.max(
      0,
      Math.min(effectiveList.length - 3, activeIdx - 1)
    );
    visibleItems = effectiveList.slice(start, start + 3);
  }

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 26);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  const isEnOnly = config.companionMode === "en-translation";
  const headerTitle =
    config.companionMode === "mufradat"
      ? "معاني المفردات"
      : config.companionMode === "mufradat-and-en"
        ? "معاني المفردات • Word Meanings"
        : config.companionMode === "tafsir-mukhtasar"
          ? "التفسير المختصر"
          : config.companionMode === "tafsir-muyassar"
            ? "التفسير الميسر"
            : config.companionMode === "tafsir-saadi"
              ? "تفسير السعدي"
              : "Translation of Meanings";

  const padX = 36;
  let cursorY = cardY + 34;

  // Card section header with golden diamond icon (`♦ معاني المفردات`)
  ctx.fillStyle = pal.goldBright;
  ctx.font = `800 25px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
  if (isEnOnly) {
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillText(`◆  ${headerTitle}`, cardX + padX, cursorY + 8);
  } else {
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    ctx.fillText(`◆  ${headerTitle}`, cardX + cardW - padX, cursorY + 8);
  }
  cursorY += 40;

  const availH = cardY + cardH - 20 - cursorY;
  const bodyFontPx =
    visibleItems.length >= 3 ? 23 : visibleItems.length === 2 ? 26 : 30;
  const lineH = Math.round(bodyFontPx * 1.42);
  const maxLinesPerItem =
    visibleItems.length >= 3 ? 2 : visibleItems.length === 2 ? 3 : 5;

  for (let idx = 0; idx < visibleItems.length; idx++) {
    const item = visibleItems[idx];
    if (cursorY + lineH > cardY + cardH - 18) break;

    const isItemActive = item.ayah === activeAyah;

    // Ayah sub-header (`الآية 2` — always standard Western digits 0-9!)
    const ayahLabel = isEnOnly
      ? toWesternNumerals(`Ayah ${item.ayah}`)
      : toWesternNumerals(`الآية ${item.ayah}`);

    ctx.font = `800 ${Math.round(bodyFontPx * 0.84)}px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
    ctx.fillStyle = isItemActive
      ? pal.goldBright
      : hexWithAlpha(pal.goldBright, 0.78);

    if (isEnOnly) {
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      ctx.fillText(ayahLabel, cardX + padX, cursorY + bodyFontPx * 0.72);
    } else {
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      ctx.fillText(
        ayahLabel,
        cardX + cardW - padX,
        cursorY + bodyFontPx * 0.72
      );
    }
    cursorY += Math.round(bodyFontPx * 1.12);

    // Body lines
    ctx.font = `600 ${bodyFontPx}px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
    ctx.fillStyle = isItemActive
      ? pal.textPrimary
      : hexWithAlpha(pal.textPrimary, 0.88);
    const wrapped = wrapTextLines(
      ctx,
      item.textAr,
      cardW - padX * 2,
      maxLinesPerItem
    );

    for (const ln of wrapped) {
      if (cursorY + lineH > cardY + cardH - 14) break;
      if (isEnOnly) {
        ctx.direction = "ltr";
        ctx.textAlign = "left";
        ctx.fillText(ln, cardX + padX, cursorY + bodyFontPx * 0.8);
      } else {
        ctx.direction = "rtl";
        ctx.textAlign = "right";
        ctx.fillText(ln, cardX + cardW - padX, cursorY + bodyFontPx * 0.8);
      }
      cursorY += lineH;
    }

    if (item.textEn && !isEnOnly && availH > 190) {
      ctx.font = `500 ${Math.round(bodyFontPx * 0.78)}px system-ui, sans-serif`;
      ctx.fillStyle = pal.textSubtle;
      ctx.direction = "ltr";
      ctx.textAlign = "left";
      const enLines = wrapTextLines(ctx, item.textEn, cardW - padX * 2, 2);
      for (const eln of enLines) {
        if (cursorY + lineH * 0.85 > cardY + cardH - 12) break;
        ctx.fillText(eln, cardX + padX, cursorY + bodyFontPx * 0.72);
        cursorY += Math.round(lineH * 0.84);
      }
    }

    cursorY += 14;
  }

  ctx.restore();
}

/**
 * Draws the Kinetic Live Word Meaning Lens Card (`composition === "word-lens"`),
 * spotlighting the currently recited word's meaning, trilateral root, and English gloss!
 */
function drawLiveWordLensCard(params: {
  ctx: CanvasRenderingContext2D;
  pal: ShortsPaletteDef;
  wbwData: WbwSurahData | null;
  activeAyah: number;
  activeWordIndex: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  voiceEnergy: number;
}): void {
  const {
    ctx,
    pal,
    wbwData,
    activeAyah,
    activeWordIndex,
    cardX,
    cardY,
    cardW,
    cardH,
    voiceEnergy,
  } = params;

  const vData = wbwData?.verses?.[String(activeAyah)];
  const words = vData?.words ?? [];
  if (words.length === 0) return;

  // Pick the active word; if it's a pure grammatical particle, keep showing it cleanly or pair with its gloss
  const exactWord: WbwWordEntry =
    words.find((w) => w.i === activeWordIndex) ??
    words[Math.min(words.length - 1, Math.max(0, activeWordIndex - 1))];

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = hexWithAlpha(pal.goldBright, 0.46 + voiceEnergy * 0.25);
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const padX = 40;

  // Top badge row: Ayah badge + Root badge (`الجذر: ص م د`)
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = `800 24px system-ui, sans-serif`;
  ctx.fillStyle = pal.goldBright;
  ctx.fillText(
    toWesternNumerals(`◆ عدسة الكلمة • الآية ${activeAyah}`),
    cardX + cardW - padX,
    cardY + 46
  );

  if (exactWord.r) {
    const spacedRoot = exactWord.r.split("").join(" ");
    ctx.textAlign = "left";
    ctx.fillStyle = pal.accentHighlight;
    ctx.fillText(`الجذر: ${spacedRoot}`, cardX + padX, cardY + 46);
  }

  // Featured Uthmani Word in large luminous calligraphy + English Gloss pill
  ctx.textAlign = "center";
  ctx.font = `700 68px "QuranUthmani", "Amiri Quran", serif`;
  ctx.fillStyle = pal.textPrimary;
  ctx.fillText(exactWord.u, cardX + cardW * 0.5, cardY + 138);

  if (exactWord.en) {
    ctx.direction = "ltr";
    ctx.font = `700 27px system-ui, sans-serif`;
    ctx.fillStyle = pal.goldBright;
    ctx.fillText(
      `“${toWesternNumerals(exactWord.en)}”`,
      cardX + cardW * 0.5,
      cardY + 186
    );
  }

  // Arabic Mufradat Explanation
  const arMeaning = exactWord.ar
    ? cleanScholarlySnippet(exactWord.ar, 165)
    : vData?.sirajAr
      ? cleanScholarlySnippet(vData.sirajAr, 165)
      : "";

  if (arMeaning && !isGrammaticalParticleNote(arMeaning)) {
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.font = `600 29px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
    ctx.fillStyle = pal.textPrimary;
    const lines = wrapTextLines(ctx, arMeaning, cardW - padX * 2, 3);
    let ly = cardY + 242;
    for (const ln of lines) {
      if (ly > cardY + cardH - 24) break;
      ctx.fillText(ln, cardX + cardW * 0.5, ly);
      ly += 43;
    }
  } else if (arMeaning) {
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.font = `600 27px system-ui, sans-serif`;
    ctx.fillStyle = pal.textSubtle;
    const lines = wrapTextLines(ctx, arMeaning, cardW - padX * 2, 2);
    let ly = cardY + 246;
    for (const ln of lines) {
      ctx.fillText(ln, cardX + cardW * 0.5, ly);
      ly += 40;
    }
  }

  ctx.restore();
}

/**
 * Draws a symmetrical Mamluk golden audio wave visualizer reactive to `voiceEnergy`.
 */
function drawSymmetricalAudioVisualizer(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  pal: ShortsPaletteDef,
  tSec: number,
  voiceEnergy: number
): void {
  ctx.save();
  const halfBars = 14;
  const barW = 5;
  const gap = 11;

  for (let i = -halfBars; i <= halfBars; i++) {
    const dist = Math.abs(i) / halfBars;
    const bell = Math.cos(dist * Math.PI * 0.48);
    const shimmer =
      0.55 +
      0.45 * Math.sin(tSec * 9.5 + Math.abs(i) * 0.72) *
        Math.cos(tSec * 5.2 - Math.abs(i) * 0.4);
    const h = Math.max(
      5,
      (6 + voiceEnergy * 44 * shimmer) * bell
    );
    const x = centerX + i * gap - barW * 0.5;
    const y = centerY - h * 0.5;
    drawRoundedRectPath(ctx, x, y, barW, h, barW * 0.5);
    ctx.fillStyle = hexWithAlpha(
      pal.goldBright,
      0.32 + bell * (0.28 + voiceEnergy * 0.36)
    );
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Master Deterministic Frame Renderer:
 * Draws frame at `tSec` for any resolution (`1080x1920`, `720x1280`, or preview DPR canvas).
 */
export function renderShortsStudioFrame(params: {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  tSec: number;
  ambientTimeSec?: number;
  totalDurationSec: number;
  config: ShortsStudioConfig;
  data: ShortsRenderContextData;
}): void {
  const {
    ctx,
    canvasWidth,
    canvasHeight,
    tSec,
    ambientTimeSec,
    totalDurationSec,
    config,
    data,
  } = params;

  const pal = getShortsPalette(config);
  const sceneClock = ambientTimeSec ?? tSec;
  const voiceEnergy = sampleVoiceEnergyAtTime(
    data.audio?.energyEnvelope60Hz,
    tSec
  );
  const cue = lookupShortsCueAtTime(data.audio, tSec);

  ctx.save();
  ctx.scale(canvasWidth / SHORTS_CANVAS_W, canvasHeight / SHORTS_CANVAS_H);

  // 1. Animated Vector Art Background World + Pattern
  drawAnimatedSceneWorld(ctx, config, pal, sceneClock, voiceEnergy);

  // 2. Optional Scroll-Stopping Curiosity Hook Pill (Top)
  let topContentCursorY = 235;
  const cleanHook = toWesternNumerals(config.hookText.trim());
  if (config.hookMode !== "off" && cleanHook) {
    let hookAlpha = 1;
    let hookSlideY = 0;
    if (config.hookMode === "intro-3s") {
      if (tSec > 3.6) {
        hookAlpha = 0;
      } else if (tSec > 2.95) {
        const u = (tSec - 2.95) / 0.65;
        hookAlpha = Math.max(0, 1 - u);
        hookSlideY = -u * 18;
      } else if (tSec < 0.35) {
        const u = tSec / 0.35;
        hookAlpha = u;
        hookSlideY = (1 - u) * -16;
      }
    }

    if (hookAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = hookAlpha;
      const pillW = 810;
      const pillH = 74;
      const pillX = (SHORTS_CANVAS_W - pillW) * 0.5;
      const pillY = 64 + hookSlideY;

      drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 37);
      ctx.fillStyle = pal.isDark
        ? "rgba(8, 20, 28, 0.86)"
        : "rgba(255, 250, 240, 0.92)";
      ctx.fill();
      ctx.strokeStyle = pal.goldBright;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.font = `800 26px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = pal.goldBright;
      const hookLines = wrapTextLines(ctx, `✨ ${cleanHook}`, pillW - 56, 1);
      ctx.fillText(hookLines[0] ?? cleanHook, 540, pillY + pillH * 0.52);
      ctx.restore();
    }

    if (config.hookMode === "persistent") {
      topContentCursorY = 252;
    }
  }

  // 3. Surah Calligraphic Header (`سُورَةُ ...`)
  if (config.showSurahHeader) {
    topContentCursorY = drawSurahCalligraphicHeader(
      ctx,
      data.surah,
      topContentCursorY + 42,
      pal
    );
  } else {
    topContentCursorY += 20;
  }

  // 4. Ornamental Bismillah Banner
  const shouldShowBismillah =
    config.showBismillahBanner === "always" ||
    (config.showBismillahBanner === "auto" &&
      config.fromAyah === 1 &&
      config.surahId !== 1 &&
      config.surahId !== 9);

  if (shouldShowBismillah && config.surahId !== 9) {
    topContentCursorY =
      drawBismillahCalligraphy(
        ctx,
        config.surahId,
        topContentCursorY + 8,
        pal,
        cue.isBismillahActive,
        voiceEnergy
      ) + 14;
  }

  // 5. Determine Stage Bounds for Quranic Calligraphy & Scholarly Companion Card
  const hasCompanion =
    config.composition === "word-lens" ||
    (config.companionMode !== "none" &&
      data.scholarlyItems.some((it) => it.enabled));

  const cardX = 158;
  const cardW = SHORTS_CANVAS_W - cardX * 2; // 764px inside arch
  const bottomFloorY = 1738;

  let cardH = 0;
  if (hasCompanion) {
    if (config.composition === "split-tadabbur") {
      cardH = 480;
    } else if (config.composition === "word-lens") {
      cardH = 385;
    } else {
      const enabledCount = data.scholarlyItems.filter((i) => i.enabled).length;
      cardH = enabledCount >= 3 ? 430 : enabledCount === 2 ? 355 : 265;
    }
  }

  const visualizerReserve = config.showAudioVisualizer ? 58 : 0;
  const cardY = bottomFloorY - cardH;
  const quranStageTopY = topContentCursorY + 10;
  const quranStageBottomY =
    (hasCompanion ? cardY - 26 : bottomFloorY - 20) - visualizerReserve;
  const quranStageH = Math.max(260, quranStageBottomY - quranStageTopY);

  // 6. Render Mushaf QCF V4 Calligraphy Stage According to Composition Mode
  const singleVerseMode =
    config.composition === "cinema-ayah" ||
    config.composition === "word-lens" ||
    config.composition === "split-tadabbur";

  const activeVersesForStage = singleVerseMode
    ? data.verses.filter((v) => v.verseNumber === cue.activeAyah)
    : data.verses;
  const stageVerses =
    activeVersesForStage.length > 0 ? activeVersesForStage : data.verses;

  const { fontSizePx, slides } = layoutVersesWithPagination({
    verses: stageVerses,
    boxWidthPx: 760,
    boxHeightPx: quranStageH,
    fontScale: config.fontScale,
    minFontPx: singleVerseMode ? 48 : 42,
    maxFontPx: singleVerseMode ? 88 : 80,
  });

  // Pick the slide containing `cue.activeWordKey` or `cue.activeAyah`
  let activeSlideIdx = 0;
  if (slides.length > 1) {
    for (let sIdx = 0; sIdx < slides.length; sIdx++) {
      const hasWord = slides[sIdx].some((ln) =>
        ln.tokens.some(
          (tk: CenteredLineToken) =>
            (cue.activeWordKey && tk.wordKey === cue.activeWordKey) ||
            tk.verse.verseNumber === cue.activeAyah
        )
      );
      if (hasWord) {
        activeSlideIdx = sIdx;
        if (
          cue.activeWordKey &&
          slides[sIdx].some((ln) =>
            ln.tokens.some((tk) => tk.wordKey === cue.activeWordKey)
          )
        ) {
          break;
        }
      }
    }
  }

  // Smooth entrance animation on Ayah transition in singleVerseMode
  ctx.save();
  if (singleVerseMode && data.audio) {
    const activeVCue = data.audio.verseCues.find(
      (vc) => vc.ayah === cue.activeAyah
    );
    if (activeVCue) {
      const sinceStart = tSec - activeVCue.startSec;
      if (sinceStart >= 0 && sinceStart < 0.28) {
        const u = sinceStart / 0.28;
        const ease = 1 - Math.pow(1 - u, 3);
        ctx.globalAlpha = 0.25 + 0.75 * ease;
        ctx.translate(0, (1 - ease) * 18);
      }
    }
  }

  drawMushafSlideLines({
    ctx,
    slideLines: slides[activeSlideIdx] ?? [],
    fontSizePx,
    stageCenterX: 540,
    stageTopY: quranStageTopY,
    stageHeight: quranStageH,
    config,
    pal,
    activeAyah: cue.activeAyah,
    activeWordKey: cue.activeWordKey,
    voiceEnergy,
  });
  ctx.restore();

  // Slide indicator pill when multi-slide passage is paginated
  if (slides.length > 1) {
    ctx.save();
    ctx.font = `700 20px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = hexWithAlpha(pal.goldBright, 0.78);
    ctx.fillText(
      toWesternNumerals(`${activeSlideIdx + 1} / ${slides.length}`),
      540,
      quranStageBottomY + 6
    );
    ctx.restore();
  }

  // 7. Optional Symmetrical Audio Wave Visualizer
  if (config.showAudioVisualizer) {
    const waveY = hasCompanion ? cardY - 34 : bottomFloorY - 36;
    drawSymmetricalAudioVisualizer(ctx, 540, waveY, pal, tSec, voiceEnergy);
  }

  // 8. Scholarly Companion Card (Mufradat / Tafsir / Translation OR Live Word Lens)
  if (hasCompanion) {
    if (config.composition === "word-lens") {
      drawLiveWordLensCard({
        ctx,
        pal,
        wbwData: data.wbwData,
        activeAyah: cue.activeAyah,
        activeWordIndex: cue.activeWordIndex,
        cardX,
        cardY,
        cardW,
        cardH,
        voiceEnergy,
      });
    } else {
      drawScholarlyCompanionCard({
        ctx,
        config,
        pal,
        items: data.scholarlyItems,
        activeAyah: cue.activeAyah,
        cardX,
        cardY,
        cardW,
        cardH,
        singleAyahFocus:
          config.composition === "cinema-ayah" ||
          config.composition === "split-tadabbur",
      });
    }
  }

  // 9. Footer Reciter Attribution & Custom Signature Watermark
  const reciterNameAr = data.audio?.reciter.nameAr ?? "";
  const footerY = 1838;
  ctx.save();
  ctx.textBaseline = "middle";

  const footerParts: string[] = [];
  if (config.showFooterWatermark && config.footerWatermarkText.trim()) {
    footerParts.push(toWesternNumerals(config.footerWatermarkText.trim()));
  }
  if (reciterNameAr) {
    footerParts.push(`القارئ ${reciterNameAr}`);
  } else {
    const enName = ENGLISH_SURAH_NAMES[config.surahId - 1] ?? "";
    if (enName) footerParts.push(`Surah ${enName}`);
  }

  if (footerParts.length > 0) {
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.font = `700 23px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`;
    ctx.fillStyle = hexWithAlpha(pal.textSubtle, 0.86);
    ctx.fillText(footerParts.join("  •  "), 540, footerY);
  }
  ctx.restore();

  // 10. Sleek Bottom Retention Progress Bar + Ayah Milestone Ticks
  if (config.showProgressBar && totalDurationSec > 0) {
    const prog = Math.max(0, Math.min(1, tSec / totalDurationSec));
    const barY = SHORTS_CANVAS_H - 12;
    const barH = 12;

    ctx.save();
    ctx.fillStyle = hexWithAlpha(pal.textPrimary, 0.14);
    ctx.fillRect(0, barY, SHORTS_CANVAS_W, barH);

    const barGrad = ctx.createLinearGradient(0, barY, SHORTS_CANVAS_W, barY);
    barGrad.addColorStop(0, pal.accentHighlight);
    barGrad.addColorStop(1, pal.goldBright);
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, barY, SHORTS_CANVAS_W * prog, barH);

    // Subtle ayah transition ticks
    if (data.audio && data.audio.verseCues.length > 1) {
      ctx.fillStyle = hexWithAlpha("#FFFFFF", 0.65);
      for (let i = 1; i < data.audio.verseCues.length; i++) {
        const tickX =
          (data.audio.verseCues[i].startSec / totalDurationSec) *
          SHORTS_CANVAS_W;
        ctx.fillRect(tickX - 1.5, barY, 3, barH);
      }
    }
    ctx.restore();
  }

  ctx.restore();
}
