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

function dateToCairoMinutes(d: Date, tz?: string): number {
  const p = getCairoDateParts(d, tz);
  return p.hour * 60 + p.minute + d.getUTCSeconds() / 60;
}

/**
 * Computes the true astronomical local sky phase for `now` against today's
 * prayer & sunrise timestamps (including the Islamic Last Third of the Night / Sahar),
 * preventing post-Isha night hours from prematurely showing tomorrow's Fajr dawn sky.
 */
export function resolveAstronomicalSkyPhase(
  now: Date,
  schedule?: ComputedDaySchedule | null,
  fallbackSlotId?: PrayerId | "extra" | null,
  tz?: string
): PrayerSkyPhase {
  if (!schedule || schedule.slots.length < 5) {
    return resolvePrayerSkyPhase(fallbackSlotId);
  }
  const minNow = dateToCairoMinutes(now, tz);
  const byId = new Map(
    schedule.slots.map((s) => [s.id, dateToCairoMinutes(s.prayerTime, tz)])
  );
  const fajrM = byId.get("fajr") ?? 313;
  const sunriseM = dateToCairoMinutes(schedule.sunrise, tz);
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
          skyDeep: "#020819",
          skyMid: "#071940",
          skyVista: "#0E316D",
          quietScrim: "rgba(2, 8, 25, 0.93)",
          quietScrimMid: "rgba(5, 16, 44, 0.70)",
          horizonCore: "#9AC2F8",
          horizonAmber: "#1A488E",
          wallCobaltDark: "#04112E",
          wallCobaltMid: "#092358",
          wallCobaltLight: "#123D88",
          litGoldBright: "#EBF3FF",
          litGoldMid: "#A8C8F8",
          litGoldShadow: "#416CAE",
          duneFar: "#0B2963",
          duneNear: "#061A44",
          tileDark: "#02081C",
          tileMid: "#082154",
          tileLineCool: "rgba(120, 178, 255, 0.22)",
          tileLineWarm: "rgba(206, 230, 255, 0.38)",
          beamStart: "rgba(204, 228, 255, 0.50)",
          beamEnd: "rgba(204, 228, 255, 0.03)",
          celestialGold: "#EEF5FF",
          showStars: true,
          starOpacity: 0.96,
          showCrescent: true,
          showSunOrb: false,
          sunCy: 176,
          labelAr: "وقت السَّحَر",
          labelEn: "Sahar • Last Third",
        };
      case "fajr":
        return {
          skyDeep: "#05122C",
          skyMid: "#0D2C5E",
          skyVista: "#245A8E",
          quietScrim: "rgba(5, 17, 42, 0.90)",
          quietScrimMid: "rgba(9, 30, 66, 0.66)",
          horizonCore: "#FFECC8",
          horizonAmber: "#F29D64",
          wallCobaltDark: "#071B44",
          wallCobaltMid: "#103472",
          wallCobaltLight: "#1C559E",
          litGoldBright: "#FFF1CE",
          litGoldMid: "#F7BE6D",
          litGoldShadow: "#D4843B",
          duneFar: "#1A4C82",
          duneNear: "#0D2D60",
          tileDark: "#05132E",
          tileMid: "#0D316B",
          tileLineCool: "rgba(125, 185, 252, 0.22)",
          tileLineWarm: "rgba(255, 226, 168, 0.44)",
          beamStart: "rgba(248, 193, 110, 0.54)",
          beamEnd: "rgba(248, 193, 110, 0.03)",
          celestialGold: "#FDE0A6",
          showStars: true,
          starOpacity: 0.48,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 204,
          labelAr: "مطلع الفجر",
          labelEn: "Fajr Dawn",
        };
      case "dhuhr":
        return {
          skyDeep: "#051B3D",
          skyMid: "#0C3B75",
          skyVista: "#196DAE",
          quietScrim: "rgba(5, 24, 54, 0.90)",
          quietScrimMid: "rgba(9, 41, 84, 0.64)",
          horizonCore: "#FFF9DC",
          horizonAmber: "#F7CE68",
          wallCobaltDark: "#07224C",
          wallCobaltMid: "#0E3F82",
          wallCobaltLight: "#1A61AB",
          litGoldBright: "#FFF9DF",
          litGoldMid: "#F8CE67",
          litGoldShadow: "#DDA032",
          duneFar: "#175894",
          duneNear: "#0D3970",
          tileDark: "#051A3C",
          tileMid: "#0E3C7A",
          tileLineCool: "rgba(125, 200, 255, 0.24)",
          tileLineWarm: "rgba(255, 241, 184, 0.48)",
          beamStart: "rgba(250, 214, 112, 0.62)",
          beamEnd: "rgba(250, 214, 112, 0.04)",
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
          skyVista: "#1F568A",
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
          beamStart: "rgba(246, 185, 78, 0.60)",
          beamEnd: "rgba(246, 185, 78, 0.04)",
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
          skyMid: "#11245B",
          skyVista: "#264488",
          quietScrim: "rgba(6, 14, 41, 0.91)",
          quietScrimMid: "rgba(12, 26, 68, 0.68)",
          horizonCore: "#FFE7B3",
          horizonAmber: "#F28B44",
          wallCobaltDark: "#07163E",
          wallCobaltMid: "#102D6E",
          wallCobaltLight: "#1C4996",
          litGoldBright: "#FFECC0",
          litGoldMid: "#F6B04E",
          litGoldShadow: "#CF7326",
          duneFar: "#1B3D7A",
          duneNear: "#0D2458",
          tileDark: "#050F2B",
          tileMid: "#0E2B68",
          tileLineCool: "rgba(110, 168, 250, 0.23)",
          tileLineWarm: "rgba(255, 220, 148, 0.46)",
          beamStart: "rgba(247, 172, 78, 0.56)",
          beamEnd: "rgba(247, 172, 78, 0.03)",
          celestialGold: "#FCD283",
          showStars: true,
          starOpacity: 0.68,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 208,
          labelAr: "شفق المغرب",
          labelEn: "Maghrib Dusk",
        };
      case "isha":
      default:
        return {
          skyDeep: "#020716",
          skyMid: "#06163B",
          skyVista: "#0C2B66",
          quietScrim: "rgba(2, 7, 22, 0.93)",
          quietScrimMid: "rgba(5, 15, 42, 0.70)",
          horizonCore: "#82B0F2",
          horizonAmber: "#153F82",
          wallCobaltDark: "#04102B",
          wallCobaltMid: "#082052",
          wallCobaltLight: "#103980",
          litGoldBright: "#E4EEFF",
          litGoldMid: "#9CC0F4",
          litGoldShadow: "#3A64A6",
          duneFar: "#0A265E",
          duneNear: "#05183F",
          tileDark: "#020719",
          tileMid: "#071E4E",
          tileLineCool: "rgba(110, 172, 255, 0.22)",
          tileLineWarm: "rgba(198, 224, 255, 0.36)",
          beamStart: "rgba(196, 224, 255, 0.48)",
          beamEnd: "rgba(196, 224, 255, 0.03)",
          celestialGold: "#ECF3FF",
          showStars: true,
          starOpacity: 0.96,
          showCrescent: true,
          showSunOrb: false,
          sunCy: 170,
          labelAr: "سكون العشاء",
          labelEn: "Isha Sanctuary",
        };
    }
  }

  // Light / Sepia Daylight & Nocturnal Gouache Palettes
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

  const lightPhaseOverrides: Record<PrayerSkyPhase, Partial<SkyPalette>> = {
    sahar: {
      skyDeep: "#DFE8F5",
      skyMid: "#99B5DC",
      skyVista: "#3A6098",
      horizonCore: "#CFE2FF",
      horizonAmber: "#5D87C2",
      wallCobaltDark: "#10284E",
      wallCobaltMid: "#193D73",
      wallCobaltLight: "#285696",
      litGoldBright: "#EEF5FF",
      litGoldMid: "#B6D0F7",
      litGoldShadow: "#5B83BD",
      beamStart: "rgba(205, 226, 255, 0.44)",
      tileMid: "#193C70",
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
      skyDeep: "#DCE6F4",
      skyMid: "#92AFD8",
      skyVista: "#335890",
      horizonCore: "#C4DCFF",
      horizonAmber: "#527CB8",
      wallCobaltDark: "#0E2448",
      wallCobaltMid: "#17396D",
      wallCobaltLight: "#255290",
      litGoldBright: "#EAF2FF",
      litGoldMid: "#ADC9F5",
      litGoldShadow: "#547CB6",
      beamStart: "rgba(198, 222, 255, 0.42)",
      tileMid: "#17386B",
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

// Sparse, organic celestial starlight pinpoints across BOTH upper sky AND open arch vista
const SCENIC_STARS: ReadonlyArray<{
  cx: number;
  cy: number;
  r: number;
  delay: string;
}> = [
  { cx: 268, cy: 86, r: 0.85, delay: "0.9s" },
  { cx: 304, cy: 78, r: 1.05, delay: "0.2s" },
  { cx: 336, cy: 96, r: 0.85, delay: "1.4s" },
  { cx: 364, cy: 82, r: 1.25, delay: "0.7s" },
  { cx: 396, cy: 108, r: 0.95, delay: "2.0s" },
  { cx: 426, cy: 88, r: 1.3, delay: "0.1s" },
  { cx: 458, cy: 102, r: 0.95, delay: "1.8s" },
  { cx: 492, cy: 84, r: 1.2, delay: "1.1s" },
  { cx: 526, cy: 96, r: 1.15, delay: "0.5s" },
  { cx: 352, cy: 124, r: 0.85, delay: "2.3s" },
  { cx: 318, cy: 116, r: 0.78, delay: "1.6s" },
  { cx: 368, cy: 154, r: 0.85, delay: "1.2s" },
  // Nocturnal stars visible directly through the open Mamluk arches at night
  { cx: 412, cy: 174, r: 0.95, delay: "0.6s" },
  { cx: 424, cy: 204, r: 0.8, delay: "1.9s" },
  { cx: 466, cy: 162, r: 1.1, delay: "1.7s" },
  { cx: 486, cy: 194, r: 0.85, delay: "0.3s" },
  { cx: 534, cy: 152, r: 1.15, delay: "1.3s" },
  { cx: 558, cy: 184, r: 0.95, delay: "2.1s" },
  { cx: 530, cy: 208, r: 0.82, delay: "0.8s" },
];

/**
 * 1. Editorial Gouache & Risograph Sanctuary Riwaq Illustration (`CelestialMihrabBackdrop`)
 *
 * Zero-cutoff 3D architectural geometry + continuous 24-hour Day AND Night lighting physics:
 * - One seamless sky/horizon canvas behind the colonnade (zero rectangular clip boxes above the roof).
 * - Spandrel arches spring flush from the exact top abacus of each sculpted 3D column (zero capital notches
 *   or double-column wall stripes), with arch-clipped 3D soffits that shift smoothly with light direction.
 * - Full 24h Day + Night directional shadow & beam engine: the Sun drives warm golden soffits, cylindrical
 *   column highlights, and raycast courtyard sunbeams from Fajr -> Dhuhr -> Maghrib; the Crescent Moon drives
 *   cool silver-pearl moonlit soffits, column highlights, and raycast courtyard moonbeams all night from
 *   Maghrib/Isha -> Midnight -> Sahar -> Fajr.
 */
export const CelestialMihrabBackdrop: React.FC<{
  phase: PrayerSkyPhase;
  isDark: boolean;
  isArabic?: boolean;
  currentTime?: Date;
  schedule?: ComputedDaySchedule | null;
  timeZone?: string;
}> = ({ phase, isDark, isArabic = true, currentTime, schedule, timeZone }) => {
  const reactId = useId().replace(/:/g, "");
  const uid = `sacred-${reactId}`;
  const yFloor = 244;

  // Continuous 24-hour Day + Night astronomical lighting & shadow engine
  const celestial = useMemo(() => {
    const baseSky = getSkyPalette(phase, isDark);
    if (!currentTime) {
      const isNight = phase === "isha" || phase === "sahar";
      return {
        sky: baseSky,
        sunCx: 476,
        sunCy: Math.min(Math.max(baseSky.sunCy, 152), 224),
        sunAlpha: baseSky.showSunOrb ? 1 : 0,
        moonX: 476,
        moonY: 166,
        moonAlpha: baseSky.showCrescent ? (isDark ? 0.96 : 0.84) : 0,
        starAlpha: baseSky.showStars ? baseSky.starOpacity : 0,
        lightDirX: isNight ? 0.42 : -0.45,
        lightSourceX: 476,
        lightSourceY: isNight ? 174 : 184,
        beamIntensity: isNight ? 0.84 : 0.94,
      };
    }

    const minNow = dateToCairoMinutes(currentTime, timeZone);
    const byId = new Map(
      (schedule?.slots ?? []).map((s) => [
        s.id,
        dateToCairoMinutes(s.prayerTime, timeZone),
      ])
    );
    const fajrM = byId.get("fajr") ?? 313;
    const sunriseM = schedule
      ? dateToCairoMinutes(schedule.sunrise, timeZone)
      : 406;
    const dhuhrM = byId.get("dhuhr") ?? 713;
    const asrM = byId.get("asr") ?? 880;
    const maghribM = byId.get("maghrib") ?? 1019;
    const ishaM = byId.get("isha") ?? 1102;
    const nightLen = 1440 - maghribM + fajrM;
    const saharM = Math.max(25, fajrM - nightLen / 3);

    // Ordered 24-hour palette keyframes for seamless day/twilight/night gouache crossfading
    const stops: Array<{ m: number; p: SkyPalette }> = [
      { m: 0, p: getSkyPalette("isha", isDark) },
      { m: saharM + 15, p: getSkyPalette("sahar", isDark) },
      { m: fajrM - 18, p: getSkyPalette("sahar", isDark) },
      { m: fajrM + 14, p: getSkyPalette("fajr", isDark) },
      { m: sunriseM + 48, p: getSkyPalette("dhuhr", isDark) },
      { m: dhuhrM + 25, p: getSkyPalette("dhuhr", isDark) },
      { m: asrM + 15, p: getSkyPalette("asr", isDark) },
      { m: maghribM - 4, p: getSkyPalette("maghrib", isDark) },
      { m: ishaM + 10, p: getSkyPalette("isha", isDark) },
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

    // 1. Solar Trajectory: Dawn (fajr - 10m) -> Solar Noon (dhuhr) -> Dusk (maghrib + 24m)
    const sunStart = fajrM - 10;
    const sunEnd = maghribM + 24;
    let sunAlpha = 0;
    let sunU = 0.5;
    let sunCx = 480;
    let sunCy = 230;
    if (minNow >= sunStart && minNow <= sunEnd) {
      sunU = (minNow - sunStart) / Math.max(1, sunEnd - sunStart);
      sunCx = 406 + sunU * 154; // Traverses smoothly from Bay 1 (406) across Bay 2 (483) to Bay 3 (560)
      sunCy = 234 - Math.sin(sunU * Math.PI) * 80; // Rises from horizon (234) to zenith (154) and sets (234)
      const fadeIn = Math.min(1, (minNow - sunStart) / 26);
      const fadeOut = Math.min(1, (sunEnd - minNow) / 26);
      sunAlpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
    }
    const sunDirX = -0.92 + sunU * 1.84; // -0.92 (morning) -> 0 (noon) -> +0.92 (sunset)

    // 2. Lunar Trajectory: Evening Moonrise (maghrib + 8m) -> Midnight Zenith -> Pre-Fajr Moonset (fajr + 10m)
    // Arcs directly through the three open Mamluk arches (y = 212 -> 156 -> 212) so the Moon is always
    // unmistakably visible on every viewport aspect ratio without colliding with top UI badges!
    const moonStart = maghribM + 8;
    const moonTotal = 1440 - moonStart + (fajrM + 10);
    let moonElapsed = -1;
    if (minNow >= moonStart) {
      moonElapsed = minNow - moonStart;
    } else if (minNow <= fajrM + 10) {
      moonElapsed = 1440 - moonStart + minNow;
    }
    let moonAlpha = 0;
    let moonV = 0.5;
    let moonX = 476;
    let moonY = 166;
    if (moonElapsed >= 0 && moonElapsed <= moonTotal) {
      moonV = moonElapsed / Math.max(1, moonTotal);
      moonX = 556 - moonV * 150; // Traverses Bay 3 (556) -> Bay 2 (481) -> Bay 1 (406)
      moonY = 214 - Math.sin(moonV * Math.PI) * 58; // Rises (214) -> Midnight Crown inside Bay 2 (156) -> Sets (214)
      const mIn = Math.min(1, moonElapsed / 28);
      const mOut = Math.min(1, (moonTotal - moonElapsed) / 28);
      moonAlpha =
        Math.max(0, Math.min(1, Math.min(mIn, mOut))) * (isDark ? 0.98 : 0.88);
    }
    const moonDirX = 0.90 - moonV * 1.80; // +0.90 (early night) -> 0 (midnight) -> -0.90 (pre-dawn Sahar)

    // 3. Unified 24h Light Direction & Source Blend (smooth handoff between Sun & Moon at Dawn/Dusk!)
    const totalWeight = sunAlpha + moonAlpha;
    const sunShare =
      totalWeight > 0.001 ? sunAlpha / totalWeight : minNow > 360 && minNow < 1050 ? 1 : 0;
    const lightDirX = sunDirX * sunShare + moonDirX * (1 - sunShare);
    const lightSourceX = sunCx * sunShare + moonX * (1 - sunShare);
    const lightSourceY =
      (sunCy + 12) * sunShare + (moonY + 14) * (1 - sunShare);
    const beamIntensity =
      sunAlpha * 0.95 + moonAlpha * (isDark ? 0.86 : 0.68) + 0.08;

    return {
      sky: interpSky,
      sunCx,
      sunCy,
      sunAlpha,
      moonX,
      moonY,
      moonAlpha,
      starAlpha: interpSky.starOpacity,
      lightDirX,
      lightSourceX,
      lightSourceY,
      beamIntensity: Math.min(1, beamIntensity),
    };
  }, [phase, isDark, currentTime, schedule]);

  const sky = celestial.sky;

  // Four unclipped freestanding perspective columns supporting the Mamluk spandrel wall directly on their abaci
  const columns = [
    { cx: 388, w: 9.0, yCap: 192, capH: 9.5, abacusPad: 3.1 },
    { cx: 442, w: 10.4, yCap: 185, capH: 10.5, abacusPad: 3.5 },
    { cx: 506, w: 11.8, yCap: 176, capH: 11.5, abacusPad: 3.9 },
    { cx: 582, w: 13.4, yCap: 165, capH: 12.5, abacusPad: 4.3 },
  ] as const;

  // Cusped Mamluk pointed-ogee arch curve springing from right impost (xR, yR) over (xM, yApex) to left impost (xL, yL)
  const buildArchCurveRtoL = (
    xL: number,
    yL: number,
    xR: number,
    yR: number,
    yApex: number
  ): string => {
    const xM = (xL + xR) / 2;
    const w = xR - xL;
    const pinch = Math.min(3.2, w * 0.048);
    const swell = Math.min(2.6, w * 0.038);
    const yLobeR = yR - w * 0.13;
    const yLobeL = yL - w * 0.13;
    const yHaunchR = yR - w * 0.40;
    const yHaunchL = yL - w * 0.40;
    return [
      `C ${xR - pinch} ${yR - 3}, ${xR - pinch} ${yLobeR + 3}, ${xR} ${yLobeR}`,
      `C ${xR + swell} ${yHaunchR + 7}, ${xM + w * 0.23} ${yApex + 8}, ${xM} ${yApex}`,
      `C ${xM - w * 0.23} ${yApex + 8}, ${xL - swell} ${yHaunchL + 7}, ${xL} ${yLobeL}`,
      `C ${xL + pinch} ${yLobeL + 3}, ${xL + pinch} ${yL - 3}, ${xL} ${yL}`,
    ].join(" ");
  };

  // 3 complete scenic bays + 4th continuing outer arch past x=600 so columns[3] (cx=582) is 100% unclipped!
  const bays = [
    { xL: 393.0, yL: 192, xR: 436.2, yR: 185, yApex: 158 },
    { xL: 447.8, yL: 185, xR: 499.5, yR: 176, yApex: 147 },
    { xL: 512.5, yL: 176, xR: 574.5, yR: 165, yApex: 136 },
    { xL: 589.5, yL: 165, xR: 662.0, yR: 153, yApex: 123 },
  ] as const;

  // Closed spandrel masonry wall resting cleanly ON TOP of the 4 column abaci (zero legs below capitals!)
  const spandrelWallPath = [
    "M 382 192",
    "L 382 146",
    "L 668 103",
    "L 668 153",
    `L ${bays[3].xR} ${bays[3].yR}`,
    buildArchCurveRtoL(bays[3].xL, bays[3].yL, bays[3].xR, bays[3].yR, bays[3].yApex),
    `L ${bays[2].xR} ${bays[2].yR}`,
    buildArchCurveRtoL(bays[2].xL, bays[2].yL, bays[2].xR, bays[2].yR, bays[2].yApex),
    `L ${bays[1].xR} ${bays[1].yR}`,
    buildArchCurveRtoL(bays[1].xL, bays[1].yL, bays[1].xR, bays[1].yR, bays[1].yApex),
    `L ${bays[0].xR} ${bays[0].yR}`,
    buildArchCurveRtoL(bays[0].xL, bays[0].yL, bays[0].xR, bays[0].yR, bays[0].yApex),
    "L 382 192",
    "Z",
  ].join(" ");

  // Exact closed arch-vault clip paths (strictly above the capital abacus chord so soffits NEVER bleed out!)
  const archVaultClips = bays.map((b) =>
    [
      `M ${b.xR} ${b.yR}`,
      buildArchCurveRtoL(b.xL, b.yL, b.xR, b.yR, b.yApex),
      `L ${b.xR} ${b.yR}`,
      "Z",
    ].join(" ")
  );

  // Stepped Mamluk roofline crenellations (shurfat) along lowered diagonal cornice (382,146) -> (668,103)
  // Tallest merlon at mx=582 peaks at y=103, staying completely clear below the top Streak pill on ALL viewports!
  const roofSlope = (103 - 146) / (668 - 382);
  const corniceYAt = (x: number) => 146 + (x - 382) * roofSlope;
  const merlonCenters = [402, 434, 468, 504, 542, 582];

  // Dynamic 3D soffit offset & cylindrical column highlight position driven by 24h lightDirX (-1..+1)
  const soffitDx = (-celestial.lightDirX * 8.6).toFixed(2);
  const soffitDy = (2.6 + (1 - Math.abs(celestial.lightDirX)) * 1.4).toFixed(2);
  const colHighlightPct = Math.round(
    Math.max(10, Math.min(90, 50 + celestial.lightDirX * 36))
  );
  const colLeftEdgeColor =
    celestial.lightDirX <= 0 ? sky.litGoldBright : sky.litGoldShadow;
  const colRightEdgeColor =
    celestial.lightDirX >= 0 ? sky.litGoldBright : sky.litGoldShadow;

  // Raycast courtyard light beams anchored 1-to-1 to the exact floor openings between column plinths
  const floorOpenings = [
    {
      x1: columns[0].cx + columns[0].w / 2 + 2.6,
      x2: columns[1].cx - columns[1].w / 2 - 2.6,
    },
    {
      x1: columns[1].cx + columns[1].w / 2 + 2.8,
      x2: columns[2].cx - columns[2].w / 2 - 2.8,
    },
    {
      x1: columns[2].cx + columns[2].w / 2 + 3.0,
      x2: columns[3].cx - columns[3].w / 2 - 3.0,
    },
    {
      x1: columns[3].cx + columns[3].w / 2 + 3.2,
      x2: 654,
    },
  ];

  const projectFloorX = (xAtFloor: number): string => {
    const dirSweep = -celestial.lightDirX * 88;
    const radialFan = (xAtFloor - celestial.lightSourceX) * 0.28;
    return (xAtFloor + dirSweep + radialFan).toFixed(1);
  };

  // Perspective courtyard tile courses & radial joints fanning across y = 244..340
  const tileCoursesY = [253, 264, 278, 295, 315, 338];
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
          {/* 1. Unified Continuous Sky-to-Horizon Gouache Canvas (Zero Seams or Protruding Boxes!) */}
          <linearGradient id={`${uid}-sky`} x1="0.2" y1="0" x2="0.65" y2="1">
            <stop offset="0%" stopColor={sky.skyDeep} />
            <stop offset="44%" stopColor={sky.skyMid} />
            <stop offset="76%" stopColor={sky.skyVista} />
            <stop offset="93%" stopColor={sky.horizonAmber} />
            <stop offset="100%" stopColor={sky.horizonCore} />
          </linearGradient>

          {/* 2. Radial Celestial Glow Tracking Active Sun (Day) or Crescent Moon (Night) */}
          <radialGradient
            id={`${uid}-horizon-glow`}
            cx={celestial.lightSourceX.toFixed(1)}
            cy={Math.max(166, celestial.lightSourceY).toFixed(1)}
            r="168"
            gradientUnits="userSpaceOnUse"
          >
            <stop
              offset="0%"
              stopColor={sky.horizonCore}
              stopOpacity={celestial.sunAlpha > 0.05 ? "0.92" : "0.60"}
            />
            <stop
              offset="46%"
              stopColor={sky.horizonAmber}
              stopOpacity={celestial.sunAlpha > 0.05 ? "0.56" : "0.30"}
            />
            <stop offset="100%" stopColor={sky.skyMid} stopOpacity="0" />
          </radialGradient>

          {/* 3. 3D Inner Arch Soffit Gradient (Warm Butter-Gold by Day, Cool Silver-Pearl Moonlight by Night) */}
          <linearGradient id={`${uid}-lit-gold`} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor={sky.litGoldBright} />
            <stop offset="56%" stopColor={sky.litGoldMid} />
            <stop offset="100%" stopColor={sky.litGoldShadow} />
          </linearGradient>

          {/* 4. Dynamic Cylindrical Column Shading (Highlight Rotates Smoothly Across 24h!) */}
          <linearGradient id={`${uid}-col-shaft`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={colLeftEdgeColor} />
            <stop
              offset={`${colHighlightPct}%`}
              stopColor={sky.litGoldBright}
            />
            <stop offset="100%" stopColor={colRightEdgeColor} />
          </linearGradient>

          {/* 5. Velvety Royal Cobalt Perspective Spandrel Wall */}
          <linearGradient id={`${uid}-cobalt-wall`} x1="0" y1="0" x2="0.9" y2="1">
            <stop offset="0%" stopColor={sky.wallCobaltLight} />
            <stop offset="52%" stopColor={sky.wallCobaltMid} />
            <stop offset="100%" stopColor={sky.wallCobaltDark} />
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
            <rect
              x="0"
              y={yFloor}
              width="600"
              height="104"
              fill={`url(#${uid}-tile-fade)`}
            />
          </mask>

          {/* 8. Raycast Courtyard Sunbeams (Day) & Moonbeams (Night) */}
          <linearGradient id={`${uid}-light-beam`} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop
              offset="0%"
              stopColor={sky.beamStart}
              stopOpacity={(0.92 * celestial.beamIntensity).toFixed(3)}
            />
            <stop
              offset="52%"
              stopColor={sky.beamStart}
              stopOpacity={(0.52 * celestial.beamIntensity).toFixed(3)}
            />
            <stop offset="100%" stopColor={sky.beamEnd} />
          </linearGradient>

          {/* 9. Copy-Safe Directional Sanctuary Scrim (Protects Typography While Leaving Scenic Arches 100% Open) */}
          <linearGradient id={`${uid}-copy-scrim`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={sky.quietScrim} stopOpacity="0.92" />
            <stop offset="38%" stopColor={sky.quietScrim} stopOpacity="0.74" />
            <stop offset="58%" stopColor={sky.quietScrimMid} stopOpacity="0.28" />
            <stop offset="68%" stopColor={sky.quietScrimMid} stopOpacity="0" />
          </linearGradient>

          {/* 10. Fine Gouache Paper Chalk Grain (Smooth, Non-Static) */}
          <filter id={`${uid}-paper-grain`} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="2"
              seed="5"
              stitchTiles="stitch"
              result="paper"
            />
            <feColorMatrix
              in="paper"
              type="matrix"
              values="0 0 0 0 1
                      0 0 0 0 0.97
                      0 0 0 0 0.90
                      0 0 0 0.055 0"
            />
          </filter>

          {/* Exact Mathematical Clips: Courtyard Plane & Arch Vault Interiors */}
          <clipPath id={`${uid}-courtyard-clip`}>
            <rect x="0" y={yFloor} width="600" height="104" />
          </clipPath>
          <clipPath id={`${uid}-sky-clip`}>
            <rect x="0" y="0" width="600" height={yFloor} />
          </clipPath>
          <clipPath id={`${uid}-arch-vaults-clip`}>
            {archVaultClips.map((d, idx) => (
              <path key={idx} d={d} />
            ))}
          </clipPath>
        </defs>

        {/* LAYER 1: Seamless Continuous Sky, Horizon Mist, Stars, Sun & Moon (Clipped Only at Horizon yFloor) */}
        <g clipPath={`url(#${uid}-sky-clip)`}>
          <rect x="0" y="0" width="600" height={yFloor + 2} fill={`url(#${uid}-sky)`} />
          <ellipse
            cx={celestial.lightSourceX.toFixed(1)}
            cy={Math.max(166, celestial.lightSourceY).toFixed(1)}
            rx="195"
            ry="135"
            fill={`url(#${uid}-horizon-glow)`}
          />

          {/* Sparse Twinkling Stars (Visible Above Roofline AND Through Open Arches at Night) */}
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

          {/* Continuous Solar Orb (Rises at Fajr, Peaks at Dhuhr, Sets at Maghrib Behind Actual Masonry) */}
          {celestial.sunAlpha > 0.01 && (
            <g opacity={celestial.sunAlpha.toFixed(3)}>
              <circle
                cx={celestial.sunCx.toFixed(1)}
                cy={celestial.sunCy.toFixed(1)}
                r="28"
                fill={sky.horizonCore}
                opacity="0.38"
              />
              <circle
                cx={celestial.sunCx.toFixed(1)}
                cy={celestial.sunCy.toFixed(1)}
                r="12.5"
                fill="#FFFDF4"
                opacity="0.95"
              />
            </g>
          )}

          {/* Continuous Lunar Crescent + Luminous Moonlight Aura Gliding Across the Open Arches All Night */}
          {celestial.moonAlpha > 0.02 && (
            <g
              transform={`translate(${celestial.moonX.toFixed(1)}, ${celestial.moonY.toFixed(1)})`}
              opacity={celestial.moonAlpha.toFixed(3)}
            >
              <circle cx="0" cy="0" r="28" fill={sky.litGoldBright} opacity="0.16" />
              <circle cx="0" cy="0" r="15.5" fill={sky.litGoldBright} opacity="0.26" />
              <path
                d="M 3.5 -7.5 A 11 11 0 1 0 13.4 9.8 A 8.8 8.8 0 1 1 3.5 -7.5 Z"
                fill={sky.litGoldBright}
              />
            </g>
          )}

          {/* Subtle Distant Horizon Ridge */}
          <path
            d={`M 295 ${yFloor + 1} Q 382 ${yFloor - 11} 468 ${yFloor - 7} Q 542 ${yFloor - 4} 608 ${yFloor - 12} L 608 ${yFloor + 1} Z`}
            fill={sky.duneNear}
            opacity={isDark ? 0.52 : 0.34}
          />
        </g>

        {/* LAYER 2: 3D Volumetric Perspective Mamluk Riwaq Arcade */}
        {/* 2A. Stepped Mamluk Roofline Merlons (Shurfat) with Directional Day/Night Light Bevels */}
        {merlonCenters.map((mx, idx) => {
          const scale = 0.68 + idx * 0.052;
          const baseW = 12.2 * scale;
          const stepW = 7.2 * scale;
          const topW = 3.4 * scale;
          const h1 = 5.4 * scale;
          const h2 = 9.8 * scale;
          const h3 = 13.2 * scale;
          const yL = corniceYAt(mx - baseW / 2);
          const yR = corniceYAt(mx + baseW / 2);
          const yMid = corniceYAt(mx);
          const merlonPts = [
            `${mx - baseW / 2},${yL + 3}`,
            `${mx - baseW / 2},${yL - h1}`,
            `${mx - stepW / 2},${yMid - h1}`,
            `${mx - stepW / 2},${yMid - h2}`,
            `${mx - topW / 2},${yMid - h2}`,
            `${mx},${yMid - h3}`,
            `${mx + topW / 2},${yMid - h2}`,
            `${mx + stepW / 2},${yMid - h2}`,
            `${mx + stepW / 2},${yMid - h1}`,
            `${mx + baseW / 2},${yR - h1}`,
            `${mx + baseW / 2},${yR + 3}`,
          ].join(" ");
          return (
            <g key={mx}>
              <polygon
                points={merlonPts}
                transform={`translate(${(-celestial.lightDirX * 2.3).toFixed(2)}, 0.4)`}
                fill={sky.litGoldBright}
              />
              <polygon points={merlonPts} fill={sky.wallCobaltMid} />
            </g>
          );
        })}

        {/* 2B. Exact Arch-Clipped 3D Inner Arch Soffits (Shifts Smoothly With Day Sun & Night Moon!) */}
        <g clipPath={`url(#${uid}-arch-vaults-clip)`}>
          <path
            d={spandrelWallPath}
            transform={`translate(${soffitDx}, ${soffitDy})`}
            fill={`url(#${uid}-lit-gold)`}
          />
        </g>

        {/* 2C. Outer Corner Depth Bevel on Freestanding End Spandrel (Resting Strictly on Col 0 Abacus) */}
        {celestial.lightDirX < -0.05 && (
          <polygon
            points="378.6,192 378.6,146.5 382.4,146 382.4,192"
            fill={`url(#${uid}-lit-gold)`}
            opacity={Math.min(1, -celestial.lightDirX * 1.15).toFixed(3)}
          />
        )}

        {/* 2D. Primary Royal Cobalt Shaded Spandrel Wall (Continues Seamlessly Past x=600) */}
        <path d={spandrelWallPath} fill={`url(#${uid}-cobalt-wall)`} />

        {/* 2E. Clean Perspective Cornice Moulding & Frieze Band */}
        <polygon
          points="380,145 668,101.7 668,105.8 380,149.1"
          fill={sky.litGoldBright}
        />
        <polygon
          points="382,151.5 668,108.5 668,111.7 382,154.7"
          fill={sky.litGoldMid}
          opacity="0.58"
        />

        {/* 2F. Four Sculpted 3D Perspective Columns Supporting the Arch Springings Flush on Their Abaci */}
        {columns.map((col, idx) => {
          const half = col.w / 2;
          const abacusHalf = half + col.abacusPad;
          const shaftTop = col.yCap + col.capH + 2.2;
          const shaftH = Math.max(10, yFloor - 6.5 - shaftTop);
          const leftCapLit = celestial.lightDirX <= 0;
          return (
            <g key={idx}>
              {/* Abacus Top Plate (Exact Plane Where Arches Spring Flush!) */}
              <rect
                x={col.cx - abacusHalf}
                y={col.yCap - 1.4}
                width={abacusHalf * 2}
                height={2.2}
                rx={0.7}
                fill={sky.litGoldBright}
              />
              {/* Flared Muqarnas Bell Capital — Left & Right Facets Respond to 24h Light Direction */}
              <polygon
                points={`${col.cx - abacusHalf},${col.yCap + 0.6} ${col.cx},${col.yCap + 0.6} ${col.cx},${col.yCap + col.capH} ${col.cx - half},${col.yCap + col.capH}`}
                fill={leftCapLit ? sky.litGoldBright : sky.litGoldShadow}
              />
              <polygon
                points={`${col.cx},${col.yCap + 0.6} ${col.cx + abacusHalf},${col.yCap + 0.6} ${col.cx + half},${col.yCap + col.capH} ${col.cx},${col.yCap + col.capH}`}
                fill={!leftCapLit ? sky.litGoldBright : sky.litGoldShadow}
              />
              {/* Astragal Necking Ring */}
              <rect
                x={col.cx - half - 0.9}
                y={col.yCap + col.capH}
                width={col.w + 1.8}
                height={2.2}
                rx={1}
                fill={sky.litGoldMid}
              />
              {/* Cylindrical Column Shaft — Dynamic 24h Rotating Highlight */}
              <rect
                x={col.cx - half}
                y={shaftTop}
                width={col.w}
                height={shaftH}
                fill={`url(#${uid}-col-shaft)`}
              />
              {/* Stepped Stone Plinth Base Anchored Flush to Courtyard Floor */}
              <rect
                x={col.cx - half - 1.8}
                y={yFloor - 6.6}
                width={col.w + 3.6}
                height={3.2}
                rx={0.8}
                fill={`url(#${uid}-col-shaft)`}
              />
              <rect
                x={col.cx - half - 3.2}
                y={yFloor - 3.4}
                width={col.w + 6.4}
                height={3.6}
                rx={0.8}
                fill={sky.litGoldMid}
              />
            </g>
          );
        })}

        {/* LAYER 3: Perspective Cobalt Courtyard Tile Floor & Continuous 24h Raycast Light/Moon Beams */}
        <g clipPath={`url(#${uid}-courtyard-clip)`}>
          <rect
            x="0"
            y={yFloor}
            width="600"
            height="104"
            fill={`url(#${uid}-courtyard)`}
          />

          {/* Three Raycast Light/Moon Shafts (Exact Plinth-to-Plinth Openings, Rotating Day & Night!) */}
          {floorOpenings.map((op, idx) => (
            <polygon
              key={idx}
              points={`${op.x1.toFixed(1)},${yFloor} ${op.x2.toFixed(1)},${yFloor} ${projectFloorX(op.x2)},342 ${projectFloorX(op.x1)},342`}
              fill={`url(#${uid}-light-beam)`}
            />
          ))}

          {/* Perspective Courtyard Tile Grid (Fades Smoothly Before the Copy Zone) */}
          <g mask={`url(#${uid}-tile-mask)`}>
            {tileCoursesY.map((ty) => (
              <line
                key={ty}
                x1="180"
                y1={ty}
                x2="608"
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
                opacity="0.54"
              />
            ))}
          </g>

          {/* Subtle Threshold Lip Along the Colonnade Floor */}
          <line
            x1="382"
            y1={yFloor + 0.5}
            x2="608"
            y2={yFloor + 0.5}
            stroke={sky.litGoldBright}
            strokeWidth="1.1"
            opacity="0.55"
          />
        </g>

        {/* LAYER 4: Localized Copy-Side Gradient Scrim (Scenic Riwaq & Sky Stay 100% Vibrant) */}
        <rect
          x="0"
          y="0"
          width="600"
          height="340"
          fill={`url(#${uid}-copy-scrim)`}
        />

        {/* LAYER 5: Subtle Velvety Gouache Paper Texture */}
        <rect
          x="0"
          y="0"
          width="600"
          height="340"
          filter={`url(#${uid}-paper-grain)`}
          opacity={isDark ? 0.82 : 0.42}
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
  onClick?: () => void;
  ariaLabel?: string;
  testId?: string;
}> = ({
  completedPrayers,
  activePrayerId,
  pagesReadToday,
  dailyPagesGoal,
  colors,
  size = 86,
  onClick,
  ariaLabel,
  testId,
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

  const WrapperTag = onClick ? "button" : "div";

  return (
    <WrapperTag
      {...(onClick
        ? {
            type: "button" as const,
            onClick,
            "aria-label": ariaLabel,
            title: ariaLabel,
            className: "qt-tap-btn",
          }
        : {})}
      data-testid={testId}
      style={{
        position: "relative",
        width: size,
        height: size,
        padding: 0,
        margin: 0,
        border: "none",
        background: "transparent",
        borderRadius: "50%",
        cursor: onClick ? "pointer" : undefined,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={cx}
          cy={cy}
          r={r - 6.5}
          fill={colors.isDark ? "rgba(4, 11, 28, 0.52)" : "rgba(255, 255, 255, 0.72)"}
        />

        {order.map((pid, idx) => {
          const startAngle = idx * 72 + 7;
          const endAngle = (idx + 1) * 72 - 7;
          const isDone = Boolean(completedPrayers[pid]);
          const isCurrent = activePrayerId === pid && !isDone;
          const stroke = isDone
            ? colors.accentEmerald
            : isCurrent
              ? colors.accentGold
              : colors.isDark
                ? "rgba(255, 255, 255, 0.18)"
                : "rgba(15, 28, 23, 0.16)";

          const arcD = buildArcPath(startAngle, endAngle);
          return (
            <path
              key={pid}
              d={arcD}
              fill="none"
              stroke={stroke}
              strokeWidth={isDone || isCurrent ? 5 : 4.2}
              strokeLinecap="round"
              style={{
                transition: "stroke 0.3s ease, stroke-width 0.25s ease",
              }}
            />
          );
        })}
      </svg>

      {/* Center Readout: Counter Big & Alone Inside the Ring (Strictly 0-9 Western Arabic Digits, LTR slash) */}
      <div
        dir="ltr"
        className="tnum"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 1,
          gap: 1,
        }}
      >
        <span
          style={{
            fontSize: size <= 72 ? 19.5 : 22,
            fontWeight: 900,
            color: colors.textPrimary,
            letterSpacing: "-0.02em",
          }}
        >
          {String(pagesReadToday)}
        </span>
        <span
          style={{
            fontSize: size <= 72 ? 9.8 : 10.8,
            fontWeight: 750,
            color: colors.textSubtle,
          }}
        >
          /{String(dailyPagesGoal)}
        </span>
      </div>
    </WrapperTag>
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
