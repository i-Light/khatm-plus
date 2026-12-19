import React, { useId, useMemo, useState } from "react";
import type { ThemeColors } from "../data/themes";
import { getCairoDateParts } from "../lib/prayers";
import type { ComputedDaySchedule, PrayerId } from "../types";

export type PrayerSkyPhase =
  | "sahar"
  | "fajr"
  | "dhuhr"
  | "asr"
  | "maghrib"
  | "isha";

export function resolvePrayerSkyPhase(
  slotId?: PrayerId | "extra" | null
): PrayerSkyPhase {
  switch (slotId) {
    case "extra":
      return "sahar";
    case "fajr":
      return "fajr";
    case "dhuhr":
      return "dhuhr";
    case "asr":
      return "asr";
    case "maghrib":
      return "maghrib";
    case "isha":
    default:
      return "isha";
  }
}

function dateToCairoMinutes(d: Date): number {
  const p = getCairoDateParts(d);
  return p.hour * 60 + p.minute + d.getUTCSeconds() / 60;
}

/**
 * Computes the true astronomical Cairo sky phase for `now` against today's
 * prayer & sunrise timestamps (including the Islamic Last Third of the Night / Sahar),
 * preventing post-Isha night hours from prematurely showing tomorrow's Fajr dawn sky.
 */
export function resolveAstronomicalSkyPhase(
  now: Date,
  schedule?: ComputedDaySchedule | null,
  fallbackSlotId?: PrayerId | "extra" | null
): PrayerSkyPhase {
  if (!schedule || schedule.slots.length < 5) {
    return resolvePrayerSkyPhase(fallbackSlotId);
  }
  const minNow = dateToCairoMinutes(now);
  const byId = new Map(schedule.slots.map((s) => [s.id, dateToCairoMinutes(s.prayerTime)]));
  const fajrM = byId.get("fajr") ?? 313;
  const sunriseM = dateToCairoMinutes(schedule.sunrise);
  const asrM = byId.get("asr") ?? 880;
  const maghribM = byId.get("maghrib") ?? 1019;
  const ishaM = byId.get("isha") ?? 1102;

  // Night spans from Maghrib to Fajr; Last Third of Night (Sahar) begins 1/3 before Fajr
  const nightLen = 1440 - maghribM + fajrM;
  const saharStartM = Math.max(0, fajrM - nightLen / 3);

  if (minNow >= ishaM || minNow < saharStartM) return "isha";
  if (minNow < fajrM - 12) return "sahar";
  if (minNow < sunriseM + 42) return "fajr";
  if (minNow < asrM - 18) return "dhuhr";
  if (minNow < maghribM - 18) return "asr";
  return "maghrib";
}

interface SkyPalette {
  skyDeep: string;
  skyMid: string;
  skyVista: string;
  quietScrim: string;
  quietScrimMid: string;
  horizonCore: string;
  horizonAmber: string;
  wallCobaltDark: string;
  wallCobaltMid: string;
  wallCobaltLight: string;
  litGoldBright: string;
  litGoldMid: string;
  litGoldShadow: string;
  duneFar: string;
  duneNear: string;
  tileDark: string;
  tileMid: string;
  tileLineCool: string;
  tileLineWarm: string;
  beamStart: string;
  beamEnd: string;
  celestialGold: string;
  showStars: boolean;
  starOpacity: number;
  showCrescent: boolean;
  showSunOrb: boolean;
  sunCy: number;
  labelAr: string;
  labelEn: string;
}

function getSkyPalette(phase: PrayerSkyPhase, isDark: boolean): SkyPalette {
  if (isDark) {
    switch (phase) {
      case "sahar":
        return {
          skyDeep: "#03091C",
          skyMid: "#071B46",
          skyVista: "#0E3678",
          quietScrim: "rgba(3, 9, 28, 0.92)",
          quietScrimMid: "rgba(5, 16, 44, 0.68)",
          horizonCore: "#FFF1BE",
          horizonAmber: "#F2BC52",
          wallCobaltDark: "#051436",
          wallCobaltMid: "#0A2864",
          wallCobaltLight: "#134594",
          litGoldBright: "#FFF2C2",
          litGoldMid: "#F5C458",
          litGoldShadow: "#D6932A",
          duneFar: "#103A7C",
          duneNear: "#092354",
          tileDark: "#030B22",
          tileMid: "#0A2760",
          tileLineCool: "rgba(96, 165, 250, 0.22)",
          tileLineWarm: "rgba(255, 232, 163, 0.44)",
          beamStart: "rgba(247, 200, 96, 0.56)",
          beamEnd: "rgba(247, 200, 96, 0.03)",
          celestialGold: "#FCE29A",
          showStars: true,
          starOpacity: 0.95,
          showCrescent: true,
          showSunOrb: false,
          sunCy: 176,
          labelAr: "وقت السَّحَر",
          labelEn: "Sahar • Last Third",
        };
      case "fajr":
        return {
          skyDeep: "#05122C",
          skyMid: "#0C2B5E",
          skyVista: "#1B538A",
          quietScrim: "rgba(5, 17, 42, 0.90)",
          quietScrimMid: "rgba(9, 30, 66, 0.66)",
          horizonCore: "#FFF0CA",
          horizonAmber: "#F5A864",
          wallCobaltDark: "#071B44",
          wallCobaltMid: "#0F3472",
          wallCobaltLight: "#1B549C",
          litGoldBright: "#FFF1CE",
          litGoldMid: "#F7C06D",
          litGoldShadow: "#D98A3C",
          duneFar: "#1A4C82",
          duneNear: "#0D2D60",
          tileDark: "#05132E",
          tileMid: "#0D316B",
          tileLineCool: "rgba(125, 185, 252, 0.22)",
          tileLineWarm: "rgba(255, 226, 168, 0.45)",
          beamStart: "rgba(248, 193, 110, 0.56)",
          beamEnd: "rgba(248, 193, 110, 0.04)",
          celestialGold: "#FDE0A6",
          showStars: true,
          starOpacity: 0.55,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 204,
          labelAr: "مطلع الفجر",
          labelEn: "Fajr Dawn",
        };
      case "dhuhr":
        return {
          skyDeep: "#051A3B",
          skyMid: "#0B376E",
          skyVista: "#16629E",
          quietScrim: "rgba(5, 24, 54, 0.90)",
          quietScrimMid: "rgba(9, 41, 84, 0.64)",
          horizonCore: "#FFF9DC",
          horizonAmber: "#F7CC65",
          wallCobaltDark: "#07224C",
          wallCobaltMid: "#0E3F82",
          wallCobaltLight: "#1A61AB",
          litGoldBright: "#FFF8DA",
          litGoldMid: "#F8CE67",
          litGoldShadow: "#DDA032",
          duneFar: "#175894",
          duneNear: "#0D3970",
          tileDark: "#051A3C",
          tileMid: "#0E3C7A",
          tileLineCool: "rgba(125, 200, 255, 0.24)",
          tileLineWarm: "rgba(255, 241, 184, 0.48)",
          beamStart: "rgba(250, 212, 108, 0.62)",
          beamEnd: "rgba(250, 212, 108, 0.05)",
          celestialGold: "#FFF0B3",
          showStars: false,
          starOpacity: 0,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 138,
          labelAr: "ظهيرة النور",
          labelEn: "Dhuhr Zenith",
        };
      case "asr":
        return {
          skyDeep: "#071633",
          skyMid: "#103164",
          skyVista: "#1E5588",
          quietScrim: "rgba(7, 21, 49, 0.90)",
          quietScrimMid: "rgba(13, 37, 76, 0.66)",
          horizonCore: "#FFF0BD",
          horizonAmber: "#F3AC42",
          wallCobaltDark: "#081E46",
          wallCobaltMid: "#113875",
          wallCobaltLight: "#1D569A",
          litGoldBright: "#FFF0BE",
          litGoldMid: "#F5B94C",
          litGoldShadow: "#D48422",
          duneFar: "#1B4B80",
          duneNear: "#0E2F62",
          tileDark: "#061634",
          tileMid: "#0F3570",
          tileLineCool: "rgba(116, 178, 248, 0.22)",
          tileLineWarm: "rgba(255, 224, 150, 0.48)",
          beamStart: "rgba(246, 185, 78, 0.62)",
          beamEnd: "rgba(246, 185, 78, 0.05)",
          celestialGold: "#FCD782",
          showStars: false,
          starOpacity: 0,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 168,
          labelAr: "أصيل العصر",
          labelEn: "Asr Golden Hour",
        };
      case "maghrib":
        return {
          skyDeep: "#060E29",
          skyMid: "#10245B",
          skyVista: "#224386",
          quietScrim: "rgba(6, 14, 41, 0.91)",
          quietScrimMid: "rgba(12, 26, 68, 0.68)",
          horizonCore: "#FFEAB8",
          horizonAmber: "#F49446",
          wallCobaltDark: "#07163E",
          wallCobaltMid: "#102D6E",
          wallCobaltLight: "#1C4996",
          litGoldBright: "#FFEEC2",
          litGoldMid: "#F7B552",
          litGoldShadow: "#D67B29",
          duneFar: "#1B3D7A",
          duneNear: "#0D2458",
          tileDark: "#050F2B",
          tileMid: "#0E2B68",
          tileLineCool: "rgba(110, 168, 250, 0.23)",
          tileLineWarm: "rgba(255, 220, 148, 0.48)",
          beamStart: "rgba(247, 176, 82, 0.60)",
          beamEnd: "rgba(247, 176, 82, 0.04)",
          celestialGold: "#FCD283",
          showStars: true,
          starOpacity: 0.72,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 208,
          labelAr: "شفق المغرب",
          labelEn: "Maghrib Dusk",
        };
      case "isha":
      default:
        return {
          skyDeep: "#030A20",
          skyMid: "#081E50",
          skyVista: "#113D84",
          quietScrim: "rgba(3, 10, 32, 0.92)",
          quietScrimMid: "rgba(6, 20, 54, 0.68)",
          horizonCore: "#FFF2C2",
          horizonAmber: "#F3B948",
          wallCobaltDark: "#05143A",
          wallCobaltMid: "#0B2A6B",
          wallCobaltLight: "#14499B",
          litGoldBright: "#FFF3C6",
          litGoldMid: "#F6C354",
          litGoldShadow: "#D69028",
          duneFar: "#113D82",
          duneNear: "#09255A",
          tileDark: "#030B24",
          tileMid: "#0B2966",
          tileLineCool: "rgba(99, 170, 255, 0.23)",
          tileLineWarm: "rgba(255, 232, 164, 0.46)",
          beamStart: "rgba(246, 195, 84, 0.58)",
          beamEnd: "rgba(246, 195, 84, 0.03)",
          celestialGold: "#FCE397",
          showStars: true,
          starOpacity: 0.95,
          showCrescent: true,
          showSunOrb: false,
          sunCy: 170,
          labelAr: "سكون العشاء",
          labelEn: "Isha Sanctuary",
        };
    }
  }

  // Light / Sepia Daylight & Illuminated Gouache Palettes:
  // Preserves crisp dark-ink readability in the quiet reading zone while rendering
  // cobalt-lapis and warm ochre-gold gouache architecture in the open scenic vista.
  const labelMap: Record<
    PrayerSkyPhase,
    { ar: string; en: string; sunCy: number; crescent: boolean; stars: boolean }
  > = {
    sahar: {
      ar: "وقت السَّحَر",
      en: "Sahar • Last Third",
      sunCy: 174,
      crescent: true,
      stars: true,
    },
    fajr: {
      ar: "مطلع الفجر",
      en: "Fajr Dawn",
      sunCy: 202,
      crescent: false,
      stars: false,
    },
    dhuhr: {
      ar: "ظهيرة النور",
      en: "Dhuhr Zenith",
      sunCy: 138,
      crescent: false,
      stars: false,
    },
    asr: {
      ar: "أصيل العصر",
      en: "Asr Golden Hour",
      sunCy: 168,
      crescent: false,
      stars: false,
    },
    maghrib: {
      ar: "شفق المغرب",
      en: "Maghrib Dusk",
      sunCy: 206,
      crescent: false,
      stars: true,
    },
    isha: {
      ar: "سكون العشاء",
      en: "Isha Sanctuary",
      sunCy: 170,
      crescent: true,
      stars: true,
    },
  };
  const meta = labelMap[phase];

  const lightPhaseOverrides: Record<
    PrayerSkyPhase,
    Partial<SkyPalette>
  > = {
    sahar: {
      skyDeep: "#E6ECF5",
      skyMid: "#BACCE4",
      skyVista: "#5175A8",
      horizonCore: "#FFF3C4",
      horizonAmber: "#E5B454",
      wallCobaltDark: "#142F59",
      wallCobaltMid: "#1E457E",
      wallCobaltLight: "#2E60A1",
      tileMid: "#1D437A",
    },
    fajr: {
      skyDeep: "#EEF2F7",
      skyMid: "#D4E1F0",
      skyVista: "#8FB2D8",
      horizonCore: "#FFF0CE",
      horizonAmber: "#F2A566",
      wallCobaltDark: "#1A3E70",
      wallCobaltMid: "#265591",
      wallCobaltLight: "#3972B2",
      tileMid: "#26548F",
    },
    dhuhr: {
      skyDeep: "#EFF5FA",
      skyMid: "#D6E8F7",
      skyVista: "#89BBE6",
      horizonCore: "#FFFBE2",
      horizonAmber: "#F6CE6B",
      wallCobaltDark: "#1B467B",
      wallCobaltMid: "#2861A1",
      wallCobaltLight: "#3D7EC0",
      tileMid: "#2A5F9E",
    },
    asr: {
      skyDeep: "#F2EFE8",
      skyMid: "#DCE3EE",
      skyVista: "#94B3D6",
      horizonCore: "#FFF1C2",
      horizonAmber: "#F0AE49",
      wallCobaltDark: "#1D3F6E",
      wallCobaltMid: "#29568F",
      wallCobaltLight: "#3B70AD",
      tileMid: "#28538B",
    },
    maghrib: {
      skyDeep: "#EFECE9",
      skyMid: "#D5D9EA",
      skyVista: "#7C93C4",
      horizonCore: "#FFECC2",
      horizonAmber: "#F0924D",
      wallCobaltDark: "#193463",
      wallCobaltMid: "#254984",
      wallCobaltLight: "#3763A3",
      tileMid: "#224680",
    },
    isha: {
      skyDeep: "#E7EDF5",
      skyMid: "#BCCDE3",
      skyVista: "#4C6FA3",
      horizonCore: "#FFF3C6",
      horizonAmber: "#E6B552",
      wallCobaltDark: "#132D57",
      wallCobaltMid: "#1D437B",
      wallCobaltLight: "#2C5C9E",
      tileMid: "#1C4177",
    },
  };

  return {
    skyDeep: "#EEF3F8",
    skyMid: "#D8E6F3",
    skyVista: "#9CC0E3",
    quietScrim: "rgba(247, 244, 235, 0.95)",
    quietScrimMid: "rgba(245, 241, 230, 0.78)",
    horizonCore: "#FFF8DE",
    horizonAmber: "#F5C663",
    wallCobaltDark: "#1B4275",
    wallCobaltMid: "#275996",
    wallCobaltLight: "#3B75B5",
    litGoldBright: "#FFF7DA",
    litGoldMid: "#F5C65D",
    litGoldShadow: "#D49632",
    duneFar: "#5889BE",
    duneNear: "#37679E",
    tileDark: "#DCE7F2",
    tileMid: "#2A5B96",
    tileLineCool: "rgba(255, 255, 255, 0.34)",
    tileLineWarm: "rgba(255, 245, 205, 0.65)",
    beamStart: "rgba(248, 204, 102, 0.64)",
    beamEnd: "rgba(248, 204, 102, 0.06)",
    celestialGold: "#D9921E",
    showStars: meta.stars,
    starOpacity: meta.stars ? 0.78 : 0,
    showCrescent: meta.crescent,
    showSunOrb: !meta.crescent,
    sunCy: meta.sunCy,
    labelAr: meta.ar,
    labelEn: meta.en,
    ...lightPhaseOverrides[phase],
  };
}

function parseCssColor(input: string): [number, number, number, number] {
  const s = input.trim();
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        1,
      ];
    }
  }
  const m = s.match(
    /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/
  );
  if (m) {
    return [
      Number(m[1]),
      Number(m[2]),
      Number(m[3]),
      m[4] !== undefined ? Number(m[4]) : 1,
    ];
  }
  return [8, 24, 64, 1];
}

function lerpCssColor(a: string, b: string, t: number): string {
  if (t <= 0.001) return a;
  if (t >= 0.999) return b;
  const [r1, g1, b1, a1] = parseCssColor(a);
  const [r2, g2, b2, a2] = parseCssColor(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  const al = a1 + (a2 - a1) * t;
  if (al >= 0.998) {
    return `#${r.toString(16).padStart(2, "0")}${g
      .toString(16)
      .padStart(2, "0")}${bl.toString(16).padStart(2, "0")}`;
  }
  return `rgba(${r}, ${g}, ${bl}, ${al.toFixed(3)})`;
}

function lerpSkyPalettes(p1: SkyPalette, p2: SkyPalette, rawT: number): SkyPalette {
  const c = Math.max(0, Math.min(1, rawT));
  const t = c * c * (3 - 2 * c); // smoothstep easing
  return {
    skyDeep: lerpCssColor(p1.skyDeep, p2.skyDeep, t),
    skyMid: lerpCssColor(p1.skyMid, p2.skyMid, t),
    skyVista: lerpCssColor(p1.skyVista, p2.skyVista, t),
    quietScrim: lerpCssColor(p1.quietScrim, p2.quietScrim, t),
    quietScrimMid: lerpCssColor(p1.quietScrimMid, p2.quietScrimMid, t),
    horizonCore: lerpCssColor(p1.horizonCore, p2.horizonCore, t),
    horizonAmber: lerpCssColor(p1.horizonAmber, p2.horizonAmber, t),
    wallCobaltDark: lerpCssColor(p1.wallCobaltDark, p2.wallCobaltDark, t),
    wallCobaltMid: lerpCssColor(p1.wallCobaltMid, p2.wallCobaltMid, t),
    wallCobaltLight: lerpCssColor(p1.wallCobaltLight, p2.wallCobaltLight, t),
    litGoldBright: lerpCssColor(p1.litGoldBright, p2.litGoldBright, t),
    litGoldMid: lerpCssColor(p1.litGoldMid, p2.litGoldMid, t),
    litGoldShadow: lerpCssColor(p1.litGoldShadow, p2.litGoldShadow, t),
    duneFar: lerpCssColor(p1.duneFar, p2.duneFar, t),
    duneNear: lerpCssColor(p1.duneNear, p2.duneNear, t),
    tileDark: lerpCssColor(p1.tileDark, p2.tileDark, t),
    tileMid: lerpCssColor(p1.tileMid, p2.tileMid, t),
    tileLineCool: lerpCssColor(p1.tileLineCool, p2.tileLineCool, t),
    tileLineWarm: lerpCssColor(p1.tileLineWarm, p2.tileLineWarm, t),
    beamStart: lerpCssColor(p1.beamStart, p2.beamStart, t),
    beamEnd: lerpCssColor(p1.beamEnd, p2.beamEnd, t),
    celestialGold: lerpCssColor(p1.celestialGold, p2.celestialGold, t),
    showStars: p1.starOpacity * (1 - t) + p2.starOpacity * t > 0.04,
    starOpacity: p1.starOpacity + (p2.starOpacity - p1.starOpacity) * t,
    showCrescent: t < 0.5 ? p1.showCrescent : p2.showCrescent,
    showSunOrb: t < 0.5 ? p1.showSunOrb : p2.showSunOrb,
    sunCy: p1.sunCy + (p2.sunCy - p1.sunCy) * t,
    labelAr: t < 0.5 ? p1.labelAr : p2.labelAr,
    labelEn: t < 0.5 ? p1.labelEn : p2.labelEn,
  };
}

// Sparse, organic celestial starlight pinpoints placed in the open upper sky vista
const SCENIC_STARS: ReadonlyArray<{
  cx: number;
  cy: number;
  r: number;
  delay: string;
}> = [
  { cx: 256, cy: 28, r: 0.85, delay: "0.9s" },
  { cx: 298, cy: 20, r: 1.1, delay: "0.2s" },
  { cx: 330, cy: 46, r: 0.8, delay: "1.4s" },
  { cx: 358, cy: 16, r: 1.35, delay: "0.7s" },
  { cx: 386, cy: 36, r: 0.95, delay: "2.0s" },
  { cx: 416, cy: 15, r: 1.45, delay: "0.1s" },
  { cx: 446, cy: 30, r: 0.9, delay: "1.8s" },
  { cx: 478, cy: 14, r: 1.25, delay: "1.1s" },
  { cx: 512, cy: 22, r: 1.35, delay: "0.5s" },
  { cx: 346, cy: 72, r: 0.85, delay: "2.3s" },
  { cx: 310, cy: 62, r: 0.75, delay: "1.6s" },
  { cx: 432, cy: 52, r: 0.9, delay: "1.2s" },
];

/**
 * 1. Editorial Gouache & Risograph Sanctuary Riwaq Illustration (`CelestialMihrabBackdrop`)
 *
 * Composed specifically as an overlay-ready architectural backdrop:
 * - `inline-start` (~58%): Serene, low-frequency celestial negative space for high-contrast UI typography.
 * - `inline-end` (~42%, anchored via `xMaxYMid slice` so arches never clip on narrow screens):
 *   Receding perspective Mamluk courtyard arcade (riwaq) crowned with stepped crenellations in deep royal
 *   cobalt & luminous saffron-gold gouache, 3D sunlit inner arch soffits, stippled halftone light transitions,
 *   continuous 24-hour solar/lunar arc motion, and sweeping diagonal shafts of warm light across cobalt tiles.
 */
export const CelestialMihrabBackdrop: React.FC<{
  phase: PrayerSkyPhase;
  isDark: boolean;
  isArabic?: boolean;
  currentTime?: Date;
  schedule?: ComputedDaySchedule | null;
}> = ({ phase, isDark, isArabic = true, currentTime, schedule }) => {
  const reactId = useId().replace(/:/g, "");
  const uid = `sacred-${reactId}`;

  // Continuous 24-hour astronomical state (smoothly interpolates palette, sun arc, moon arc & courtyard beams)
  const celestial = useMemo(() => {
    const baseSky = getSkyPalette(phase, isDark);
    if (!currentTime) {
      return {
        sky: baseSky,
        sunCx: 480,
        sunCy: Math.min(Math.max(baseSky.sunCy - 6, 146), 212),
        sunAlpha: baseSky.showSunOrb ? 1 : 0,
        moonX: 344,
        moonY: 54,
        moonAlpha: baseSky.showCrescent ? (isDark ? 0.94 : 0.8) : 0,
        starAlpha: baseSky.showStars ? baseSky.starOpacity : 0,
        beamShiftX: -96,
      };
    }

    const minNow = dateToCairoMinutes(currentTime);
    const byId = new Map(
      (schedule?.slots ?? []).map((s) => [s.id, dateToCairoMinutes(s.prayerTime)])
    );
    const fajrM = byId.get("fajr") ?? 313;
    const sunriseM = schedule ? dateToCairoMinutes(schedule.sunrise) : 406;
    const dhuhrM = byId.get("dhuhr") ?? 713;
    const asrM = byId.get("asr") ?? 880;
    const maghribM = byId.get("maghrib") ?? 1019;
    const ishaM = byId.get("isha") ?? 1102;
    const nightLen = 1440 - maghribM + fajrM;
    const saharM = Math.max(25, fajrM - nightLen / 3);

    // Ordered 24-hour palette keyframes for seamless gouache crossfading
    const stops: Array<{ m: number; p: SkyPalette }> = [
      { m: 0, p: getSkyPalette("isha", isDark) },
      { m: saharM + 20, p: getSkyPalette("sahar", isDark) },
      { m: fajrM + 10, p: getSkyPalette("fajr", isDark) },
      { m: sunriseM + 55, p: getSkyPalette("dhuhr", isDark) },
      { m: dhuhrM + 25, p: getSkyPalette("dhuhr", isDark) },
      { m: asrM + 15, p: getSkyPalette("asr", isDark) },
      { m: maghribM, p: getSkyPalette("maghrib", isDark) },
      { m: ishaM + 15, p: getSkyPalette("isha", isDark) },
      { m: 1440, p: getSkyPalette("isha", isDark) },
    ];

    let interpSky = baseSky;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (minNow >= a.m && minNow <= b.m) {
        const span = Math.max(1, b.m - a.m);
        interpSky = lerpSkyPalettes(a.p, b.p, (minNow - a.m) / span);
        break;
      }
    }

    // 1. Continuous Solar Arc from Dawn (fajr - 12m) -> Zenith (dhuhr) -> Dusk (maghrib + 26m)
    const sunStart = fajrM - 12;
    const sunEnd = maghribM + 26;
    let sunAlpha = 0;
    let sunCx = 480;
    let sunCy = 216;
    if (minNow >= sunStart && minNow <= sunEnd) {
      const u = (minNow - sunStart) / Math.max(1, sunEnd - sunStart);
      sunCx = 412 + u * 148;
      sunCy = 222 - Math.sin(u * Math.PI) * 86;
      const fadeIn = Math.min(1, (minNow - sunStart) / 28);
      const fadeOut = Math.min(1, (sunEnd - minNow) / 28);
      sunAlpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
    }

    // 2. Continuous Nocturnal Crescent Arc from Dusk (maghrib + 18m) -> Midnight -> Dawn (fajr + 14m)
    const moonStart = maghribM + 18;
    const moonTotal = 1440 - moonStart + (fajrM + 14);
    let moonElapsed = -1;
    if (minNow >= moonStart) {
      moonElapsed = minNow - moonStart;
    } else if (minNow <= fajrM + 14) {
      moonElapsed = 1440 - moonStart + minNow;
    }
    let moonAlpha = 0;
    let moonX = 344;
    let moonY = 54;
    if (moonElapsed >= 0 && moonElapsed <= moonTotal) {
      const v = moonElapsed / Math.max(1, moonTotal);
      moonX = 486 - v * 172;
      moonY = 74 - Math.sin(v * Math.PI) * 38;
      const mIn = Math.min(1, moonElapsed / 35);
      const mOut = Math.min(1, (moonTotal - moonElapsed) / 35);
      moonAlpha =
        Math.max(0, Math.min(1, Math.min(mIn, mOut))) * (isDark ? 0.94 : 0.8);
    }

    // 3. Courtyard diagonal light-beam sweep angle
    let beamShiftX = -96;
    if (sunAlpha > 0.05) {
      const u = (minNow - sunStart) / Math.max(1, sunEnd - sunStart);
      // Dawn: long -124px slant -> Midday zenith: compact -52px slant -> Sunset: warm -118px slant
      beamShiftX = -124 + Math.sin(u * Math.PI) * 72;
    } else if (moonElapsed >= 0) {
      const v = moonElapsed / Math.max(1, moonTotal);
      beamShiftX = -78 - v * 34;
    }

    return {
      sky: interpSky,
      sunCx,
      sunCy,
      sunAlpha,
      moonX,
      moonY,
      moonAlpha,
      starAlpha: interpSky.starOpacity,
      beamShiftX,
    };
  }, [phase, isDark, currentTime, schedule]);

  const sky = celestial.sky;

  // Sculpted cusped Mamluk / Andalusian pointed ogee arch cutout
  const buildCuspedOgeeArchHole = (
    xL: number,
    xR: number,
    yBase: number,
    yImpost: number,
    yApex: number
  ): string => {
    const xM = (xL + xR) / 2;
    const w = xR - xL;
    const pinch = Math.min(3.8, w * 0.054);
    const swell = Math.min(3.2, w * 0.044);
    const yLobe = yImpost - w * 0.14;
    const yHaunch = yImpost - w * 0.45;
    return [
      `M ${xL} ${yBase}`,
      `L ${xL} ${yImpost}`,
      `C ${xL + pinch} ${yImpost - 3}, ${xL + pinch} ${yLobe + 3}, ${xL} ${yLobe}`,
      `C ${xL - swell} ${yHaunch + 9}, ${xM - w * 0.23} ${yApex + 11}, ${xM} ${yApex}`,
      `C ${xM + w * 0.23} ${yApex + 11}, ${xR + swell} ${yHaunch + 9}, ${xR} ${yLobe}`,
      `C ${xR - pinch} ${yLobe + 3}, ${xR - pinch} ${yImpost - 3}, ${xR} ${yImpost}`,
      `L ${xR} ${yBase}`,
      "Z",
    ].join(" ");
  };

  const yFloor = 236;

  // Three perspective-receding colonnade arch bays anchored to xMax (x = 384..600)
  // Lowered roofline (y = 68..122) keeps y = 0..52 pure starry sky so top pills never collide with merlons!
  const bay1Hole = buildCuspedOgeeArchHole(398, 438, yFloor + 1, 188, 148);
  const bay2Hole = buildCuspedOgeeArchHole(452, 508, yFloor + 1, 178, 126);
  const bay3Hole = buildCuspedOgeeArchHole(526, 590, yFloor + 1, 166, 102);

  // Diagonal perspective colonnade roofline receding from foreground right (606, 68)
  // down to a sculpted freestanding Mamluk corner pier & cornice at (384, 122)
  const colonnadeWall = [
    `M 384 ${yFloor + 1}`,
    "L 384 127",
    "L 379 123",
    "L 379 119",
    "L 606 66",
    `L 606 ${yFloor + 1}`,
    "Z",
  ].join(" ");

  const compoundColonnadePath = `${colonnadeWall} ${bay1Hole} ${bay2Hole} ${bay3Hole}`;

  // Stepped Mamluk roofline crenellations (shurfat) receding along the diagonal cornice (y peaks at 52..106)
  const roofSlope = (66 - 119) / (606 - 379);
  const corniceYAt = (x: number) => 119 + (x - 379) * roofSlope;
  const merlonCenters = [400, 428, 460, 496, 536, 580];

  // Perspective courtyard tile courses & radial joints fanning across y = 236..340
  const tileCoursesY = [246, 258, 273, 291, 313, 337];
  const vpX = 420;
  const vpY = 180;
  const radialTargetsX = [170, 232, 292, 350, 406, 462, 520, 580, 646, 720];

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        backgroundColor: sky.skyDeep,
      }}
    >
      <svg
        viewBox="0 0 600 340"
        preserveAspectRatio="xMaxYMid slice"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          transform: isArabic ? "scaleX(-1)" : undefined,
          transformOrigin: "center",
        }}
      >
        <defs>
          {/* 1. Deep Atmospheric Gouache Sky Vault */}
          <linearGradient id={`${uid}-sky`} x1="0.1" y1="0" x2="0.85" y2="0.95">
            <stop offset="0%" stopColor={sky.skyDeep} />
            <stop offset="52%" stopColor={sky.skyMid} />
            <stop offset="100%" stopColor={sky.skyVista} />
          </linearGradient>

          {/* 2. Radiant Vertical Cerulean-to-Butter-Gold Sky Seen Inside the Open Arches */}
          <linearGradient id={`${uid}-arch-vista`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={sky.wallCobaltLight} />
            <stop offset="44%" stopColor={sky.skyVista} />
            <stop offset="74%" stopColor={sky.horizonAmber} />
            <stop offset="100%" stopColor={sky.horizonCore} />
          </linearGradient>

          {/* Soft ambient golden bloom spreading outward from the arch horizon */}
          <radialGradient
            id={`${uid}-horizon-glow`}
            cx="492"
            cy="226"
            r="175"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={sky.horizonCore} stopOpacity="0.95" />
            <stop offset="42%" stopColor={sky.horizonAmber} stopOpacity="0.62" />
            <stop offset="76%" stopColor={sky.skyVista} stopOpacity="0.18" />
            <stop offset="100%" stopColor={sky.skyMid} stopOpacity="0" />
          </radialGradient>

          {/* 3. Sunlit Butter-Gold Gouache Inner Vaults & Soffits */}
          <linearGradient id={`${uid}-lit-gold`} x1="0" y1="0" x2="0.25" y2="1">
            <stop offset="0%" stopColor={sky.litGoldBright} />
            <stop offset="54%" stopColor={sky.litGoldMid} />
            <stop offset="100%" stopColor={sky.litGoldShadow} />
          </linearGradient>

          {/* 4. Rich Royal Ultramarine / Cobalt Perspective Colonnade Wall */}
          <linearGradient id={`${uid}-cobalt-wall`} x1="0" y1="0" x2="0.92" y2="1">
            <stop offset="0%" stopColor={sky.wallCobaltLight} />
            <stop offset="52%" stopColor={sky.wallCobaltMid} />
            <stop offset="100%" stopColor={sky.wallCobaltDark} />
          </linearGradient>

          {/* Warm Stippled Rim-Light Wash Across Upper Sunward Colonnade Spandrels */}
          <linearGradient id={`${uid}-spandrel-rim`} x1="0" y1="0" x2="0.65" y2="0.85">
            <stop offset="0%" stopColor={sky.litGoldBright} stopOpacity="0.58" />
            <stop offset="38%" stopColor={sky.litGoldMid} stopOpacity="0.26" />
            <stop offset="75%" stopColor={sky.litGoldMid} stopOpacity="0" />
          </linearGradient>

          {/* 6. Perspective Cobalt Courtyard Tile Floor */}
          <linearGradient id={`${uid}-courtyard`} x1="0" y1="0" x2="1" y2="0.25">
            <stop offset="0%" stopColor={sky.tileDark} />
            <stop offset="34%" stopColor={sky.tileDark} />
            <stop offset="68%" stopColor={sky.tileMid} />
            <stop offset="100%" stopColor={sky.wallCobaltDark} />
          </linearGradient>

          {/* 7. Smooth Horizontal Fade Mask for Courtyard Tile Grid */}
          <linearGradient id={`${uid}-tile-fade`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#000000" stopOpacity="0" />
            <stop offset="32%" stopColor="#000000" stopOpacity="0" />
            <stop offset="58%" stopColor="#FFFFFF" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
          </linearGradient>
          <mask id={`${uid}-tile-mask`}>
            <rect x="0" y={yFloor} width="600" height="106" fill={`url(#${uid}-tile-fade)`} />
          </mask>

          {/* 8. Long Warm Diagonal Light Shafts Cast Across the Blue Courtyard Tiles */}
          <linearGradient id={`${uid}-light-beam`} x1="0.75" y1="0" x2="0.15" y2="1">
            <stop
              offset="0%"
              stopColor={sky.litGoldBright}
              stopOpacity={isDark ? "0.88" : "0.80"}
            />
            <stop
              offset="48%"
              stopColor={sky.litGoldMid}
              stopOpacity={isDark ? "0.58" : "0.52"}
            />
            <stop offset="100%" stopColor={sky.beamEnd} />
          </linearGradient>

          {/* 9. Copy-Safe Directional Sanctuary Scrim (Protects Typography on inline-start) */}
          <linearGradient id={`${uid}-copy-scrim`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={sky.quietScrim} />
            <stop offset="44%" stopColor={sky.quietScrimMid} />
            <stop offset="59%" stopColor={sky.quietScrimMid} stopOpacity="0.08" />
            <stop offset="70%" stopColor={sky.quietScrimMid} stopOpacity="0" />
          </linearGradient>

          {/* 10. Discrete Halftone Gouache / Risograph Stipple Filter for Rim Transitions */}
          <filter id={`${uid}-stipple-rim`} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.68"
              numOctaves="3"
              seed="23"
              stitchTiles="stitch"
              result="dots"
            />
            <feComponentTransfer in="dots" result="discreteDots">
              <feFuncA type="discrete" tableValues="0 0 0.35 0.75 1" />
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="discreteDots" operator="in" />
          </filter>

          {/* 11. Subtle Gouache Chalk Texture on Solid Architectural Volumes */}
          <filter id={`${uid}-gouache-grain`} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.76"
              numOctaves="3"
              seed="11"
              stitchTiles="stitch"
              result="noise"
            />
            <feColorMatrix
              in="noise"
              type="matrix"
              values="0 0 0 0 1
                      0 0 0 0 0.88
                      0 0 0 0 0.60
                      0 0 0 0.26 -0.04"
              result="warmDots"
            />
            <feComposite
              in="warmDots"
              in2="SourceGraphic"
              operator="in"
              result="clippedDots"
            />
            <feBlend in="SourceGraphic" in2="clippedDots" mode="soft-light" />
          </filter>

          {/* 12. Fine Full-Card Paper Grain */}
          <filter id={`${uid}-paper-grain`} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.86"
              numOctaves="2"
              seed="5"
              stitchTiles="stitch"
              result="paper"
            />
            <feColorMatrix
              in="paper"
              type="matrix"
              values="0 0 0 0 1
                      0 0 0 0 0.96
                      0 0 0 0 0.88
                      0 0 0 0.05 0"
            />
          </filter>

          <clipPath id={`${uid}-courtyard-clip`}>
            <rect x="0" y={yFloor} width="600" height="106" />
          </clipPath>
          <clipPath id={`${uid}-arch-interior-clip`}>
            <rect x="384" y="70" width="222" height={yFloor - 69} />
          </clipPath>
        </defs>

        {/* LAYER 1: Deep Atmospheric Gouache Sky Vault */}
        <rect x="0" y="0" width="600" height={yFloor + 2} fill={`url(#${uid}-sky)`} />

        {/* Ambient Golden Horizon Bloom Tracking Celestial Position */}
        <ellipse
          cx={celestial.sunAlpha > 0.05 ? celestial.sunCx.toFixed(1) : "492"}
          cy="222"
          rx="178"
          ry="124"
          fill={`url(#${uid}-horizon-glow)`}
        />

        {/* Radiant Cerulean-to-Butter-Gold Sky Window Directly Inside the Three Open Arches */}
        <g clipPath={`url(#${uid}-arch-interior-clip)`}>
          <rect
            x="384"
            y="88"
            width="222"
            height={yFloor - 87}
            fill={`url(#${uid}-arch-vista)`}
          />
          {/* Stippled Gouache Halftone Shimmer Across the Mid-Arch Twilight Band */}
          <rect
            x="384"
            y="128"
            width="222"
            height="86"
            fill={sky.litGoldBright}
            opacity="0.28"
            filter={`url(#${uid}-stipple-rim)`}
          />
          {/* Celestial Sun / Dawn / Dusk Luminous Orb Gliding Smoothly Along Solar Arc */}
          {celestial.sunAlpha > 0.01 && (
            <g opacity={celestial.sunAlpha.toFixed(3)}>
              <circle
                cx={celestial.sunCx.toFixed(1)}
                cy={celestial.sunCy.toFixed(1)}
                r="26"
                fill={sky.horizonCore}
                opacity="0.45"
              />
              <circle
                cx={celestial.sunCx.toFixed(1)}
                cy={celestial.sunCy.toFixed(1)}
                r="12.5"
                fill="#FFFDF2"
                opacity="0.94"
              />
            </g>
          )}
          {/* Subtle Distant Horizon Parapet Line Inside the Arches */}
          <path
            d={`M 384 ${yFloor - 14} Q 456 ${yFloor - 22} 524 ${yFloor - 17} Q 568 ${yFloor - 13} 606 ${yFloor - 20} L 606 ${yFloor + 1} L 384 ${yFloor + 1} Z`}
            fill={sky.horizonAmber}
            opacity="0.34"
          />
        </g>

        {/* LAYER 2: Sparse, Crisp Starlight Pinpoints in the Open Upper Sky */}
        {celestial.starAlpha > 0.02 && (
          <g fill={sky.celestialGold} opacity={celestial.starAlpha.toFixed(3)}>
            {SCENIC_STARS.map((st, idx) => (
              <circle
                key={idx}
                cx={st.cx}
                cy={st.cy}
                r={st.r}
                className="qt-star-twinkle"
                style={{ animationDelay: st.delay }}
              />
            ))}
          </g>
        )}

        {/* Crisp Celestial Crescent Moon Gliding Across the Open Upper Nocturnal Sky */}
        {celestial.moonAlpha > 0.02 && (
          <g
            transform={`translate(${celestial.moonX.toFixed(1)}, ${celestial.moonY.toFixed(1)})`}
            opacity={celestial.moonAlpha.toFixed(3)}
          >
            <path
              d="M 7.5 -8.5 A 10 10 0 1 0 16.5 7.2 A 8 8 0 1 1 7.5 -8.5 Z"
              fill={sky.litGoldBright}
            />
          </g>
        )}

        {/* Subtle Distant Horizon Terrace Extending Gently Past the Corner Column */}
        <path
          d={`M 290 ${yFloor + 1} Q 338 ${yFloor - 9} 386 ${yFloor - 6} L 386 ${yFloor + 1} Z`}
          fill={sky.duneNear}
          opacity={isDark ? 0.72 : 0.45}
        />

        {/* LAYER 4: 3D Volumetric Perspective Mamluk Riwaq Colonnade */}
        {/* 4A. Stepped Mamluk Roofline Merlons (Shurfat) with Sunlit Gold Bevels */}
        {merlonCenters.map((mx, idx) => {
          const scale = 0.74 + idx * 0.065;
          const baseW = 13 * scale;
          const stepW = 7.6 * scale;
          const topW = 3.6 * scale;
          const h1 = 6 * scale;
          const h2 = 11 * scale;
          const h3 = 14.8 * scale;
          const yL = corniceYAt(mx - baseW / 2);
          const yR = corniceYAt(mx + baseW / 2);
          const yMid = corniceYAt(mx);
          const merlonPts = [
            `${mx - baseW / 2},${yL + 2}`,
            `${mx - baseW / 2},${yL - h1}`,
            `${mx - stepW / 2},${yMid - h1}`,
            `${mx - stepW / 2},${yMid - h2}`,
            `${mx - topW / 2},${yMid - h2}`,
            `${mx},${yMid - h3}`,
            `${mx + topW / 2},${yMid - h2}`,
            `${mx + stepW / 2},${yMid - h2}`,
            `${mx + stepW / 2},${yMid - h1}`,
            `${mx + baseW / 2},${yR - h1}`,
            `${mx + baseW / 2},${yR + 2}`,
          ].join(" ");
          return (
            <g key={mx}>
              <polygon
                points={merlonPts}
                transform="translate(-2.4, 0.5)"
                fill={sky.litGoldBright}
              />
              <polygon points={merlonPts} fill={sky.wallCobaltMid} />
            </g>
          );
        })}

        {/* 4B. Deep Sunlit Golden Inner Vaults & 3D Arch Soffit Thickness (Offset Back Plane) */}
        <g transform="translate(-11.5, 2.5)" filter={`url(#${uid}-gouache-grain)`}>
          <path
            d={compoundColonnadePath}
            fill={`url(#${uid}-lit-gold)`}
            fillRule="evenodd"
          />
        </g>

        {/* 4C. Sunlit Outer Corner Reveal of the Freestanding End Pier (x = 376..385) */}
        <polygon
          points={`376,${yFloor + 1} 376,121 385,119 385,${yFloor + 1}`}
          fill={`url(#${uid}-lit-gold)`}
        />

        {/* 4D. Primary Royal Cobalt Shaded Perspective Colonnade Spandrel Wall */}
        <path
          d={compoundColonnadePath}
          fill={`url(#${uid}-cobalt-wall)`}
          fillRule="evenodd"
          filter={`url(#${uid}-gouache-grain)`}
        />

        {/* 4E. Chalky Stippled Golden Rim-Wash Across the Sunward Spandrel Edge */}
        <path
          d={compoundColonnadePath}
          fill={`url(#${uid}-spandrel-rim)`}
          fillRule="evenodd"
          filter={`url(#${uid}-stipple-rim)`}
        />

        {/* 4F. Perspective Diagonal Sunlit Cornice Moulding & Frieze Band */}
        <polygon
          points="376,119 606,64.5 606,70 376,123.5"
          fill={sky.litGoldBright}
        />
        <polygon
          points="384,126.5 606,75 606,79.5 384,130.5"
          fill={sky.litGoldMid}
          opacity="0.62"
        />

        {/* 4G. Sculpted Two-Tone Perspective Columns (Muqarnas Capitals, Tapered Shafts & Plinths) */}
        {[
          { cx: 393, yTop: 188, w: 8.8 },
          { cx: 445, yTop: 178, w: 10.4 },
          { cx: 517, yTop: 166, w: 12.2 },
        ].map((col, idx) => {
          const half = col.w / 2;
          const capH = 10.5 + idx * 1.1;
          return (
            <g key={idx}>
              {/* Flared Muqarnas Bell Capital — Sunlit Facet */}
              <polygon
                points={`${col.cx - half - 3.6},${col.yTop} ${col.cx + half + 3.6},${col.yTop} ${col.cx + half},${col.yTop + capH} ${col.cx - half},${col.yTop + capH}`}
                fill={sky.litGoldBright}
              />
              {/* Capital Shaded Facet */}
              <polygon
                points={`${col.cx + 0.5},${col.yTop} ${col.cx + half + 3.6},${col.yTop} ${col.cx + half},${col.yTop + capH} ${col.cx + 0.5},${col.yTop + capH}`}
                fill={sky.wallCobaltMid}
                opacity="0.46"
              />
              {/* Astragal Necking Ring */}
              <rect
                x={col.cx - half - 0.8}
                y={col.yTop + capH}
                width={col.w + 1.6}
                height={2.2}
                rx={1}
                fill={sky.litGoldShadow}
              />
              {/* Cylindrical Column Shaft — Sunlit Gold-Cream Edge */}
              <rect
                x={col.cx - half}
                y={col.yTop + capH + 2}
                width={col.w * 0.64}
                height={yFloor - (col.yTop + capH + 8.5)}
                fill={sky.litGoldBright}
              />
              {/* Cylindrical Column Shaft — Shaded Core */}
              <rect
                x={col.cx - half + col.w * 0.6}
                y={col.yTop + capH + 2}
                width={col.w * 0.4}
                height={yFloor - (col.yTop + capH + 8.5)}
                fill={sky.litGoldShadow}
              />
              {/* Stepped Stone Plinth Base */}
              <rect
                x={col.cx - half - 2}
                y={yFloor - 6.5}
                width={col.w + 4}
                height={3.2}
                rx={0.8}
                fill={sky.litGoldBright}
              />
              <rect
                x={col.cx - half - 3.6}
                y={yFloor - 3.3}
                width={col.w + 7.2}
                height={3.8}
                rx={0.8}
                fill={sky.litGoldMid}
              />
            </g>
          );
        })}

        {/* LAYER 5: Perspective Royal Cobalt Courtyard Tile Floor & Warm Diagonal Light Beams */}
        <g clipPath={`url(#${uid}-courtyard-clip)`}>
          <rect
            x="0"
            y={yFloor}
            width="600"
            height="106"
            fill={`url(#${uid}-courtyard)`}
          />

          {/* Three Dramatic Diagonal Shafts of Warm Golden Light Sweeping Across the Tiles */}
          <polygon
            points={`398,${yFloor} 438,${yFloor} ${(438 + celestial.beamShiftX).toFixed(1)},342 ${(398 + celestial.beamShiftX * 1.18).toFixed(1)},342`}
            fill={`url(#${uid}-light-beam)`}
          />
          <polygon
            points={`452,${yFloor} 508,${yFloor} ${(508 + celestial.beamShiftX * 0.85).toFixed(1)},342 ${(452 + celestial.beamShiftX * 1.05).toFixed(1)},342`}
            fill={`url(#${uid}-light-beam)`}
          />
          <polygon
            points={`526,${yFloor} 592,${yFloor} ${(592 + celestial.beamShiftX * 0.45).toFixed(1)},342 ${(526 + celestial.beamShiftX * 0.72).toFixed(1)},342`}
            fill={`url(#${uid}-light-beam)`}
          />

          {/* Perspective Courtyard Tile Grid (Fades Smoothly Before the Copy Zone) */}
          <g mask={`url(#${uid}-tile-mask)`}>
            {tileCoursesY.map((ty) => (
              <line
                key={ty}
                x1="180"
                y1={ty}
                x2="606"
                y2={ty}
                stroke={sky.tileLineCool}
                strokeWidth="0.95"
              />
            ))}
            {radialTargetsX.map((tx, i) => (
              <line
                key={i}
                x1={vpX}
                y1={vpY}
                x2={tx}
                y2="342"
                stroke={sky.tileLineWarm}
                strokeWidth="0.9"
                opacity="0.56"
              />
            ))}
          </g>

          {/* Sunlit Threshold Lip Along the Colonnade Floor */}
          <line
            x1="374"
            y1={yFloor + 0.5}
            x2="606"
            y2={yFloor + 0.5}
            stroke={sky.litGoldBright}
            strokeWidth="1.2"
            opacity="0.62"
          />
        </g>

        {/* LAYER 6: Copy-Safe Directional Sanctuary Scrim on inline-start Only */}
        <rect
          x="0"
          y="0"
          width="600"
          height="340"
          fill={`url(#${uid}-copy-scrim)`}
        />

        {/* LAYER 7: Subtle Full-Canvas Gouache / Risograph Paper Chalk Texture */}
        <rect
          x="0"
          y="0"
          width="600"
          height="340"
          filter={`url(#${uid}-paper-grain)`}
          opacity={isDark ? 0.85 : 0.45}
        />
      </svg>
    </div>
  );
};

export function getPrayerAtmosphereCaption(
  phase: PrayerSkyPhase,
  isArabic: boolean
): string {
  const pal = getSkyPalette(phase, true);
  return isArabic ? pal.labelAr : pal.labelEn;
}

/**
 * 2. Illuminated 5-Arc Segmented Prayer Ring (One Arc per Obligatory Salah)
 */
export const FivePrayerSegmentedRing: React.FC<{
  completedPrayers: Record<PrayerId, boolean>;
  activePrayerId: PrayerId | "extra" | null;
  pagesReadToday: number;
  dailyPagesGoal: number;
  colors: ThemeColors;
  size?: number;
}> = ({
  completedPrayers,
  activePrayerId,
  pagesReadToday,
  dailyPagesGoal,
  colors,
  size = 86,
}) => {
  const order: PrayerId[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - 12) / 2;

  // Each of 5 segments spans 60 deg with a 12 deg gap (5 * 72 = 360)
  const buildArcPath = (startDeg: number, endDeg: number) => {
    const toRad = (d: number) => ((d - 90) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(toRad(startDeg));
    const y1 = cy + r * Math.sin(toRad(startDeg));
    const x2 = cx + r * Math.cos(toRad(endDeg));
    const y2 = cy + r * Math.sin(toRad(endDeg));
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Subtle inner decorative ring */}
        <circle
          cx={cx}
          cy={cy}
          r={r - 7}
          fill={colors.isDark ? "rgba(0,0,0,0.34)" : "rgba(255,255,255,0.62)"}
          stroke={`${colors.accentGold}33`}
          strokeWidth="0.9"
        />

        {order.map((pid, idx) => {
          const startAngle = idx * 72 + 6;
          const endAngle = (idx + 1) * 72 - 6;
          const isDone = Boolean(completedPrayers[pid]);
          const isCurrent = activePrayerId === pid && !isDone;
          const stroke = isDone
            ? colors.accentEmerald
            : isCurrent
              ? colors.accentGold
              : colors.isDark
                ? "rgba(255,255,255,0.15)"
                : "rgba(15, 28, 23, 0.14)";

          const arcD = buildArcPath(startAngle, endAngle);
          return (
            <g key={pid}>
              {(isDone || isCurrent) && (
                <path
                  d={arcD}
                  fill="none"
                  stroke={stroke}
                  strokeOpacity={0.28}
                  strokeWidth={8.5}
                  strokeLinecap="round"
                />
              )}
              <path
                d={arcD}
                fill="none"
                stroke={stroke}
                strokeWidth={isDone || isCurrent ? 5.2 : 4}
                strokeLinecap="round"
                style={{
                  transition: "stroke 0.3s ease, stroke-width 0.25s ease",
                }}
              />
            </g>
          );
        })}
      </svg>

      {/* Center Readout (Strictly 0-9 Western Arabic Digits) */}
      <div
        className="tnum"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 1.06,
        }}
      >
        <span
          style={{
            fontSize: size <= 72 ? 8.5 : 9.5,
            color: colors.accentGold,
            marginBottom: 1,
          }}
        >
          ۞
        </span>
        <span
          style={{
            fontSize: size <= 72 ? 14.8 : 17,
            fontWeight: 900,
            color: colors.textPrimary,
          }}
        >
          {String(pagesReadToday)}
        </span>
        <span
          style={{
            fontSize: size <= 72 ? 9.2 : 10,
            fontWeight: 750,
            color: colors.textSubtle,
          }}
        >
          /{String(dailyPagesGoal)}
        </span>
      </div>
    </div>
  );
};

/**
 * 3. Sacred Celebration Burst VFX Overlay (Wird Completed / Bonus Page Unlocked)
 */
export interface CelebrationBurstPayload {
  id: number;
  variant: "wird_complete" | "extra_page";
  title: string;
  subtitle: string;
}

const CELEBRATION_MOTES: ReadonlyArray<{
  tx: string;
  ty: string;
  delay: string;
  gold: boolean;
  size: number;
}> = [
  { tx: "-95px", ty: "-88px", delay: "0ms", gold: true, size: 11 },
  { tx: "92px", ty: "-84px", delay: "40ms", gold: true, size: 12 },
  { tx: "-124px", ty: "-28px", delay: "70ms", gold: false, size: 9 },
  { tx: "126px", ty: "-32px", delay: "60ms", gold: false, size: 10 },
  { tx: "-58px", ty: "-125px", delay: "90ms", gold: true, size: 13 },
  { tx: "60px", ty: "-122px", delay: "110ms", gold: false, size: 11 },
  { tx: "0px", ty: "-140px", delay: "25ms", gold: true, size: 14 },
  { tx: "-82px", ty: "54px", delay: "85ms", gold: false, size: 9 },
  { tx: "84px", ty: "52px", delay: "95ms", gold: true, size: 10 },
  { tx: "-36px", ty: "76px", delay: "120ms", gold: true, size: 8 },
  { tx: "38px", ty: "74px", delay: "130ms", gold: false, size: 9 },
  { tx: "0px", ty: "88px", delay: "140ms", gold: true, size: 10 },
];

export const SacredCelebrationOverlay: React.FC<{
  celebration: CelebrationBurstPayload | null;
  colors: ThemeColors;
  onDismiss: () => void;
}> = ({ celebration, colors, onDismiss }) => {
  if (!celebration) return null;
  const isWird = celebration.variant === "wird_complete";

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onDismiss}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 240,
        pointerEvents: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* Expanding Emerald-Gold Mandala Shockwave */}
        <div
          style={{
            position: "absolute",
            width: 150,
            height: 150,
            borderRadius: "50%",
            border: `2px solid ${
              isWird ? colors.accentEmerald : colors.accentGold
            }`,
            boxShadow: `0 0 36px ${
              isWird ? colors.accentEmerald : colors.accentGold
            }66`,
            animation: "qt-ring-ripple 1.25s cubic-bezier(0.16, 1, 0.3, 1) forwards",
          }}
        />

        {/* Ascending 8-Pointed Rub' el-Hizb Light Motes */}
        {CELEBRATION_MOTES.map((m, idx) => (
          <svg
            key={idx}
            width={m.size}
            height={m.size}
            viewBox="0 0 24 24"
            style={
              {
                position: "absolute",
                "--tx": m.tx,
                "--ty": m.ty,
                animation: `qt-mote-rise 1.35s cubic-bezier(0.16, 1, 0.3, 1) ${m.delay} forwards`,
              } as React.CSSProperties
            }
          >
            <path
              d="M12 1 L14.8 9.2 L23 12 L14.8 14.8 L12 23 L9.2 14.8 L1 12 L9.2 9.2 Z"
              fill={m.gold ? colors.accentGold : colors.accentEmerald}
            />
          </svg>
        ))}

        {/* Illuminated Completion Medallion Card */}
        <div
          onClick={onDismiss}
          style={{
            pointerEvents: "auto",
            cursor: "pointer",
            minWidth: 255,
            maxWidth: 330,
            padding: "16px 22px",
            borderRadius: 24,
            background: colors.isDark
              ? "linear-gradient(145deg, rgba(12, 24, 21, 0.96), rgba(20, 32, 28, 0.96))"
              : "linear-gradient(145deg, rgba(252, 246, 231, 0.98), rgba(241, 229, 200, 0.98))",
            border: `1.5px solid ${colors.accentGold}`,
            boxShadow: colors.isDark
              ? `0 18px 46px rgba(0,0,0,0.68), 0 0 32px ${colors.accentEmerald}38`
              : `0 16px 40px rgba(15, 28, 23, 0.20), 0 0 24px ${colors.accentGold}30`,
            textAlign: "center",
            animation:
              "qt-seal-bloom 2.35s cubic-bezier(0.22, 1, 0.36, 1) forwards",
          }}
        >
          {/* SVG Rub' el-Hizb Rosette Emblem */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              marginBottom: 8,
            }}
          >
            <svg width="38" height="38" viewBox="0 0 40 40">
              <g transform="translate(20,20)">
                <rect
                  x="-11"
                  y="-11"
                  width="22"
                  height="22"
                  fill={`${colors.accentEmerald}26`}
                  stroke={colors.accentGold}
                  strokeWidth="1.6"
                />
                <rect
                  x="-11"
                  y="-11"
                  width="22"
                  height="22"
                  transform="rotate(45)"
                  fill={`${colors.accentGold}24`}
                  stroke={colors.accentGold}
                  strokeWidth="1.6"
                />
                <circle r="4.5" fill={colors.accentEmerald} />
              </g>
            </svg>
          </div>

          <div
            style={{
              fontSize: 15.5,
              fontWeight: 900,
              color: colors.accentGold,
              marginBottom: 4,
            }}
          >
            {celebration.title}
          </div>
          <div
            style={{
              fontSize: 12.4,
              fontWeight: 700,
              color: colors.textPrimary,
              lineHeight: 1.45,
            }}
          >
            {celebration.subtitle}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 4. Interactive 3-Ring SVG Surah Relationship Constellation (`SurahRelationConstellation`)
 */
export interface ConstellationNodeInput {
  surahId: number;
  nameAr: string;
  nameEn: string;
  ring: 1 | 2 | 3; // 1 = Prophetic/Sequential (Gold), 2 = Classical/Citations (Emerald), 3 = Topical (Teal)
  badgeAr: string;
  badgeEn: string;
  detailAr: string;
  detailEn: string;
  targetAyah?: number;
}

export const SurahRelationConstellation: React.FC<{
  centerSurahId: number;
  centerNameAr: string;
  centerNameEn: string;
  totalConnectedCount: number;
  nodes: ConstellationNodeInput[];
  isArabic: boolean;
  colors: ThemeColors;
  onJumpToSurah?: (surahId: number, ayah?: number) => void;
}> = ({
  centerSurahId,
  centerNameAr,
  centerNameEn,
  totalConnectedCount,
  nodes,
  isArabic,
  colors,
  onJumpToSurah,
}) => {
  const [selectedSid, setSelectedSid] = useState<number | null>(() =>
    nodes[0] ? nodes[0].surahId : null
  );

  // Interleaved radial-ray placement across 3 concentric orbits so labels never collide
  const positioned = useMemo(() => {
    const cx = 180;
    const cy = 162;
    const ring1 = nodes.filter((n) => n.ring === 1).slice(0, 4);
    const ring2 = nodes.filter((n) => n.ring === 2).slice(0, 6);
    const ring3 = nodes.filter((n) => n.ring === 3).slice(0, 6);

    const placeRing = (
      items: ConstellationNodeInput[],
      radius: number,
      fixedSlotsDeg: number[]
    ) =>
      items.map((item, idx) => {
        const angleDeg =
          items.length === fixedSlotsDeg.length
            ? fixedSlotsDeg[idx]
            : fixedSlotsDeg[0] + (idx * 360) / Math.max(1, items.length);
        const rad = ((angleDeg - 90) * Math.PI) / 180;
        const x = cx + radius * Math.cos(rad);
        const y = cy + radius * Math.sin(rad);
        const midR = radius * 0.54;
        const ctrlRad = rad + 0.18;
        const qx = cx + midR * Math.cos(ctrlRad);
        const qy = cy + midR * Math.sin(ctrlRad);
        return {
          ...item,
          x,
          y,
          qx,
          qy,
        };
      });

    return [
      ...placeRing(ring1, 64, [45, 135, 225, 315]),
      ...placeRing(ring2, 104, [0, 60, 120, 180, 240, 300]),
      ...placeRing(ring3, 138, [30, 90, 150, 210, 270, 330]),
    ];
  }, [nodes]);

  const activeNode =
    positioned.find((n) => n.surahId === selectedSid) ?? positioned[0] ?? null;

  if (positioned.length === 0) return null;

  const getRingColor = (ring: 1 | 2 | 3) => {
    if (ring === 1) return colors.accentGold;
    if (ring === 2) return colors.accentEmerald;
    return colors.isDark ? "#38BDF8" : "#0284C7";
  };

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      style={{
        marginBottom: 12,
        borderRadius: 16,
        padding: "10px 10px 12px",
        border: `1px solid ${colors.accentGold}44`,
        overflow: "hidden",
        background: colors.isDark
          ? "radial-gradient(circle at 50% 44%, rgba(16, 185, 129, 0.11), rgba(10, 15, 20, 0.88) 72%)"
          : "radial-gradient(circle at 50% 44%, rgba(217, 164, 65, 0.12), rgba(255, 255, 255, 0.72) 75%)",
      }}
    >
      {/* Constellation Header & Legend */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          flexWrap: "wrap",
          marginBottom: 4,
          paddingInline: 4,
        }}
      >
        <span
          style={{
            fontSize: 11.8,
            fontWeight: 850,
            color: colors.accentGold,
          }}
        >
          {isArabic
            ? `۞ فَلَك التناسب القرآني (${totalConnectedCount} سورة موثّقة)`
            : `۞ Authenticated Surah Constellation (${totalConnectedCount} Surahs)`}
        </span>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 10.2,
            fontWeight: 750,
            color: colors.textSubtle,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                backgroundColor: colors.accentGold,
              }}
            />
            {isArabic ? "عنقود/جوار" : "Cluster"}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                backgroundColor: colors.accentEmerald,
              }}
            />
            {isArabic ? "تفسير بالقرآن" : "Tafsir"}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                backgroundColor: colors.isDark ? "#38BDF8" : "#0284C7",
              }}
            />
            {isArabic ? "موضوعي" : "Thematic"}
          </span>
        </div>
      </div>

      {/* Interactive Radial Mandala SVG */}
      <svg
        viewBox="0 0 360 324"
        style={{
          width: "100%",
          maxHeight: 282,
          display: "block",
          margin: "0 auto",
          userSelect: "none",
        }}
      >
        {/* 3 Concentric Orbital Rings */}
        <circle
          cx="180"
          cy="162"
          r="64"
          fill="none"
          stroke={`${colors.accentGold}36`}
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle
          cx="180"
          cy="162"
          r="104"
          fill="none"
          stroke={`${colors.accentEmerald}30`}
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <circle
          cx="180"
          cy="162"
          r="138"
          fill="none"
          stroke={
            colors.isDark
              ? "rgba(56, 189, 248, 0.22)"
              : "rgba(2, 132, 199, 0.20)"
          }
          strokeWidth="1"
          strokeDasharray="2 4"
        />

        {/* Curved Bezier Light-Arcs from Center Surah to Connected Surahs */}
        {positioned.map((node) => {
          const isSelected = activeNode?.surahId === node.surahId;
          const stroke = getRingColor(node.ring);
          return (
            <path
              key={`arc_${node.surahId}`}
              d={`M 180 162 Q ${node.qx.toFixed(1)} ${node.qy.toFixed(1)} ${node.x.toFixed(1)} ${node.y.toFixed(1)}`}
              fill="none"
              stroke={stroke}
              strokeWidth={isSelected ? 2.4 : 1.15}
              strokeOpacity={isSelected ? 0.96 : 0.36}
            />
          );
        })}

        {/* Orbiting Surah Nodes */}
        {positioned.map((node) => {
          const isSelected = activeNode?.surahId === node.surahId;
          const ringColor = getRingColor(node.ring);
          const shortAr = node.nameAr.replace(/^سورة\s+/, "");
          return (
            <g
              key={`node_${node.surahId}`}
              transform={`translate(${node.x.toFixed(1)}, ${node.y.toFixed(1)})`}
              onClick={() => setSelectedSid(node.surahId)}
              style={{ cursor: "pointer" }}
            >
              {isSelected && (
                <circle
                  r="17.5"
                  fill={`${ringColor}24`}
                  stroke={ringColor}
                  strokeWidth="1"
                />
              )}
              <circle
                r={isSelected ? 13 : 11.5}
                fill={colors.cardSurface}
                stroke={ringColor}
                strokeWidth={isSelected ? 2.2 : 1.4}
              />
              <text
                y="1"
                textAnchor="middle"
                dominantBaseline="central"
                fill={colors.textPrimary}
                fontSize="8.8"
                fontWeight="800"
              >
                {String(node.surahId)}
              </text>
              <text
                y={node.y >= 162 ? 21 : -16}
                textAnchor="middle"
                fill={isSelected ? ringColor : colors.textPrimary}
                stroke={colors.cardSurface}
                strokeWidth="3.2"
                strokeLinejoin="round"
                style={{ paintOrder: "stroke" }}
                fontSize="8.6"
                fontWeight={isSelected ? "850" : "750"}
              >
                {isArabic ? shortAr : node.nameEn}
              </text>
            </g>
          );
        })}

        {/* Central Active Surah Rub' el-Hizb Star Hub */}
        <g transform="translate(180, 162)">
          <rect
            x="-21"
            y="-21"
            width="42"
            height="42"
            rx="4"
            fill={colors.cardSurface}
            stroke={colors.accentGold}
            strokeWidth="1.8"
          />
          <rect
            x="-21"
            y="-21"
            width="42"
            height="42"
            rx="4"
            transform="rotate(45)"
            fill={colors.cardSurface}
            stroke={colors.accentGold}
            strokeWidth="1.8"
          />
          <text
            y="-4"
            textAnchor="middle"
            dominantBaseline="central"
            fill={colors.accentGold}
            fontSize="9.5"
            fontWeight="900"
          >
            {String(centerSurahId)}
          </text>
          <text
            y="8"
            textAnchor="middle"
            dominantBaseline="central"
            fill={colors.textPrimary}
            fontSize="8.8"
            fontWeight="800"
          >
            {isArabic
              ? centerNameAr.replace(/^سورة\s+/, "")
              : centerNameEn.slice(0, 9)}
          </text>
        </g>
      </svg>

      {/* Selected Orbiting Node Scholarly Bond Inspector */}
      {activeNode && (
        <div
          style={{
            marginTop: 4,
            padding: "9px 11px",
            borderRadius: 12,
            backgroundColor: colors.cardSurface,
            border: `1px solid ${getRingColor(activeNode.ring)}66`,
            display: "flex",
            flexDirection: "column",
            gap: 5,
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
                  fontSize: 12.4,
                  fontWeight: 850,
                  color: colors.textPrimary,
                }}
              >
                {isArabic
                  ? `${activeNode.surahId}. ${activeNode.nameAr}`
                  : `${activeNode.surahId}. ${activeNode.nameEn}`}
              </span>
              <span
                style={{
                  fontSize: 10.4,
                  fontWeight: 750,
                  padding: "2px 7px",
                  borderRadius: 999,
                  backgroundColor: `${getRingColor(activeNode.ring)}1E`,
                  border: `1px solid ${getRingColor(activeNode.ring)}66`,
                  color: getRingColor(activeNode.ring),
                }}
              >
                {isArabic ? activeNode.badgeAr : activeNode.badgeEn}
              </span>
            </div>

            {onJumpToSurah && (
              <button
                type="button"
                onClick={() =>
                  onJumpToSurah(activeNode.surahId, activeNode.targetAyah ?? 1)
                }
                className="qt-tap-btn"
                style={{
                  fontSize: 11.2,
                  fontWeight: 800,
                  padding: "4px 10px",
                  borderRadius: 999,
                  backgroundColor: `${colors.accentEmerald}20`,
                  border: `1px solid ${colors.accentEmerald}66`,
                  color: colors.accentEmerald,
                  cursor: "pointer",
                }}
              >
                {isArabic ? "فتح السورة ↤" : "Open Surah →"}
              </button>
            )}
          </div>

          <div
            style={{
              fontSize: 12,
              lineHeight: 1.55,
              color: colors.textSubtle,
            }}
          >
            {isArabic ? activeNode.detailAr : activeNode.detailEn}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * 5. Ornate 8-Pointed Rub' el-Hizb Ayah Medallion (0-9 Numerals)
 */
export const OrnateAyahMedallion: React.FC<{
  verseNumber: number;
  colors: ThemeColors;
  isActive?: boolean;
  size?: number;
}> = ({ verseNumber, colors, isActive = false, size = 34 }) => {
  const stroke = isActive ? colors.accentEmerald : colors.accentGold;
  return (
    <span
      className="tnum"
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        verticalAlign: "middle",
        marginInlineStart: 6,
        userSelect: "none",
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        aria-hidden="true"
        style={{ position: "absolute", inset: 0 }}
      >
        <g transform="translate(18,18)">
          <rect
            x="-10.5"
            y="-10.5"
            width="21"
            height="21"
            rx="2.5"
            fill={
              isActive
                ? `${colors.accentEmerald}26`
                : `${colors.accentGold}16`
            }
            stroke={stroke}
            strokeWidth="1.35"
          />
          <rect
            x="-10.5"
            y="-10.5"
            width="21"
            height="21"
            rx="2.5"
            transform="rotate(45)"
            fill={colors.cardSurface}
            stroke={stroke}
            strokeWidth="1.35"
          />
          <circle
            r="9.2"
            fill={colors.cardSurface}
            stroke={`${stroke}66`}
            strokeWidth="0.8"
          />
        </g>
      </svg>
      <span
        style={{
          position: "relative",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: verseNumber >= 100 ? 10.5 : 11.8,
          fontWeight: 850,
          color: isActive ? colors.accentEmerald : colors.accentGold,
          lineHeight: 1,
        }}
      >
        {String(verseNumber)}
      </span>
    </span>
  );
};

/**
 * 6. Living Rub' el-Hizb Radial Pull-Up Portal Gauge (`WirdEndUnlockFooter`)
 */
export const RubElHizbPullGauge: React.FC<{
  progress: number; // 0..1
  armed: boolean;
  colors: ThemeColors;
}> = ({ progress, armed, colors }) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const isReady = clamped >= 1;
  const r = 17;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - clamped);
  const accent = isReady
    ? colors.accentEmerald
    : clamped > 0 || armed
      ? colors.accentGold
      : colors.textSubtle;

  return (
    <div
      aria-hidden="true"
      style={{
        width: 42,
        height: 42,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        transform: isReady ? "scale(1.12)" : "scale(1)",
        transition: "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <svg width="42" height="42" viewBox="0 0 42 42">
        {/* Background track */}
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke={`${colors.cardBorder}`}
          strokeWidth="2.4"
        />
        {/* Liquid Gold/Emerald Progress Ring */}
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          stroke={accent}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 21 21)"
          style={{
            filter:
              clamped > 0
                ? `drop-shadow(0 0 5px ${accent}88)`
                : "none",
          }}
        />
        {/* Rotating 8-Pointed Rub' el-Hizb Inner Seal */}
        <g
          transform={`translate(21,21) rotate(${Math.round(clamped * 135)})`}
        >
          <rect
            x="-7"
            y="-7"
            width="14"
            height="14"
            rx="1.5"
            fill={isReady ? `${colors.accentEmerald}30` : "none"}
            stroke={accent}
            strokeWidth="1.3"
          />
          <rect
            x="-7"
            y="-7"
            width="14"
            height="14"
            rx="1.5"
            transform="rotate(45)"
            fill={isReady ? `${colors.accentEmerald}30` : "none"}
            stroke={accent}
            strokeWidth="1.3"
          />
        </g>
      </svg>
    </div>
  );
};

/**
 * 7. Compact Live Voice Waveform Equalizer (Reader Bottom Dock)
 */
export const LiveVoiceEqualizer: React.FC<{ color: string }> = ({ color }) => (
  <span
    aria-hidden="true"
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 2,
      height: 14,
      paddingInline: 2,
    }}
  >
    <span
      className="qt-eq-bar-1"
      style={{
        width: 2.4,
        height: 12,
        borderRadius: 99,
        backgroundColor: color,
        transformOrigin: "center",
      }}
    />
    <span
      className="qt-eq-bar-2"
      style={{
        width: 2.4,
        height: 14,
        borderRadius: 99,
        backgroundColor: color,
        transformOrigin: "center",
      }}
    />
    <span
      className="qt-eq-bar-3"
      style={{
        width: 2.4,
        height: 11,
        borderRadius: 99,
        backgroundColor: color,
        transformOrigin: "center",
      }}
    />
    <span
      className="qt-eq-bar-4"
      style={{
        width: 2.4,
        height: 13,
        borderRadius: 99,
        backgroundColor: color,
        transformOrigin: "center",
      }}
    />
  </span>
);
