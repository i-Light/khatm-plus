import React, { useId } from "react";
import type { PrayerId } from "../types";

export interface OnboardingIllustrationProps {
  step: 0 | 1 | 2 | 3;
  isDark: boolean;
  cardSurface: string;
  prayerPages?: Record<PrayerId, number>;
}

const PRAYER_ORDER: readonly PrayerId[] = [
  "fajr",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
];

function buildCuspedArchRtoL(
  xL: number,
  yL: number,
  xR: number,
  yR: number,
  yApex: number
): string {
  const xM = (xL + xR) / 2;
  const w = xR - xL;
  const pinch = Math.min(3.4, w * 0.045);
  const swell = Math.min(2.8, w * 0.036);
  const yLobeR = yR - w * 0.125;
  const yLobeL = yL - w * 0.125;
  const yHaunchR = yR - w * 0.39;
  const yHaunchL = yL - w * 0.39;
  return [
    `C ${xR - pinch} ${yR - 3}, ${xR - pinch} ${yLobeR + 3}, ${xR} ${yLobeR}`,
    `C ${xR + swell} ${yHaunchR + 7}, ${xM + w * 0.23} ${yApex + 8}, ${xM} ${yApex}`,
    `C ${xM - w * 0.23} ${yApex + 8}, ${xL - swell} ${yHaunchL + 7}, ${xL} ${yLobeL}`,
    `C ${xL + pinch} ${yLobeL + 3}, ${xL + pinch} ${yL - 3}, ${xL} ${yL}`,
  ].join(" ");
}

function buildClosedArchVault(
  xL: number,
  yImpost: number,
  xR: number,
  yApex: number
): string {
  return [
    `M ${xR} ${yImpost}`,
    buildCuspedArchRtoL(xL, yImpost, xR, yImpost, yApex),
    `L ${xR} ${yImpost}`,
    "Z",
  ].join(" ");
}

export const OnboardingSacredIllustration: React.FC<
  OnboardingIllustrationProps
> = React.memo(({ step, isDark, cardSurface, prayerPages }) => {
  const rawId = useId().replace(/:/g, "");
  const uid = `onb-art-${rawId}`;

  // Shared Mamluk Gouache Palettes harmonized 1-to-1 with CelestialMihrabBackdrop on Home
  const pal = (() => {
    if (isDark) {
      if (step === 3) {
        // Nocturnal Sahar Lantern Palette
        return {
          skyTop: "#020819",
          skyMid: "#081E4A",
          skyHorizon: "#163F7A",
          glowCore: "#FFF2C6",
          glowMid: "#F5B449",
          wallDark: "#04112E",
          wallMid: "#0A2458",
          wallLight: "#123C84",
          bevelBright: "#EEF5FF",
          bevelMid: "#F7C978",
          bevelShadow: "#486FAE",
          floorDark: "#02081B",
          floorMid: "#082254",
          tileLine: "rgba(148, 197, 255, 0.20)",
          beamStart: "rgba(252, 206, 118, 0.48)",
          beamEnd: "rgba(252, 206, 118, 0.02)",
          duneFar: "#0B2962",
          duneNear: "#061B45",
        };
      }
      if (step === 1) {
        // Horizon Minaret Golden Dusk/Dawn Palette
        return {
          skyTop: "#05112B",
          skyMid: "#0F2E63",
          skyHorizon: "#2B5E91",
          glowCore: "#FFF0C8",
          glowMid: "#F39C59",
          wallDark: "#071A42",
          wallMid: "#10326E",
          wallLight: "#1C5198",
          bevelBright: "#FFF3D1",
          bevelMid: "#F7BE68",
          bevelShadow: "#CC7E35",
          floorDark: "#05122C",
          floorMid: "#0D2F67",
          tileLine: "rgba(255, 224, 166, 0.24)",
          beamStart: "rgba(248, 190, 102, 0.50)",
          beamEnd: "rgba(248, 190, 102, 0.02)",
          duneFar: "#1A4A80",
          duneNear: "#0C2B5E",
        };
      }
      // Step 0 & Step 2: Fajr/Dhuhr Sanctuary Gouache Palette
      return {
        skyTop: "#04122C",
        skyMid: "#0D3068",
        skyHorizon: "#1E5E98",
        glowCore: "#FFF5D6",
        glowMid: "#F6BE65",
        wallDark: "#061B44",
        wallMid: "#0E3676",
        wallLight: "#1A579E",
        bevelBright: "#FFF6DA",
        bevelMid: "#F7C568",
        bevelShadow: "#D18B34",
        floorDark: "#04132E",
        floorMid: "#0D3370",
        tileLine: "rgba(255, 232, 178, 0.25)",
        beamStart: "rgba(250, 206, 108, 0.52)",
        beamEnd: "rgba(250, 206, 108, 0.02)",
        duneFar: "#174E86",
        duneNear: "#0D3066",
      };
    }

    // Light & Madinah Parchment Sepia Gouache Palettes
    if (step === 3) {
      return {
        skyTop: "#DCE6F4",
        skyMid: "#94B2DA",
        skyHorizon: "#3B629B",
        glowCore: "#FFF6D8",
        glowMid: "#F4BD58",
        wallDark: "#122B54",
        wallMid: "#1B3F76",
        wallLight: "#2B5999",
        bevelBright: "#FFF8E2",
        bevelMid: "#F5C563",
        bevelShadow: "#C9892C",
        floorDark: "#D5E2F1",
        floorMid: "#224A82",
        tileLine: "rgba(255, 255, 255, 0.36)",
        beamStart: "rgba(250, 208, 108, 0.55)",
        beamEnd: "rgba(250, 208, 108, 0.04)",
        duneFar: "#4874AC",
        duneNear: "#2D568C",
      };
    }
    return {
      skyTop: "#EDF3F9",
      skyMid: "#D3E4F4",
      skyHorizon: "#8DB8E2",
      glowCore: "#FFF9E2",
      glowMid: "#F5C462",
      wallDark: "#1A4072",
      wallMid: "#265794",
      wallLight: "#3A73B4",
      bevelBright: "#FFF8DF",
      bevelMid: "#F5C45B",
      bevelShadow: "#D1912E",
      floorDark: "#DCE7F3",
      floorMid: "#295A96",
      tileLine: "rgba(255, 255, 255, 0.42)",
      beamStart: "rgba(248, 202, 98, 0.58)",
      beamEnd: "rgba(248, 202, 98, 0.04)",
      duneFar: "#5A8AC0",
      duneNear: "#39689E",
    };
  })();

  const renderColumn3D = (
    cx: number,
    w: number,
    yCap: number,
    yFloor: number,
    key: number | string
  ) => {
    const half = w / 2;
    const capH = w * 0.92;
    const abacusHalf = half + w * 0.3;
    const shaftTop = yCap + capH + 1.8;
    const shaftH = Math.max(8, yFloor - 5.5 - shaftTop);
    return (
      <g key={key}>
        <rect
          x={cx - abacusHalf}
          y={yCap - 1.3}
          width={abacusHalf * 2}
          height={2.1}
          rx={0.7}
          fill={pal.bevelBright}
        />
        <polygon
          points={`${cx - abacusHalf},${yCap + 0.6} ${cx},${yCap + 0.6} ${cx},${yCap + capH} ${cx - half},${yCap + capH}`}
          fill={pal.bevelBright}
        />
        <polygon
          points={`${cx},${yCap + 0.6} ${cx + abacusHalf},${yCap + 0.6} ${cx + half},${yCap + capH} ${cx},${yCap + capH}`}
          fill={pal.bevelShadow}
        />
        <rect
          x={cx - half - 0.8}
          y={yCap + capH}
          width={w + 1.6}
          height={2}
          rx={0.9}
          fill={pal.bevelMid}
        />
        <rect
          x={cx - half}
          y={shaftTop}
          width={w}
          height={shaftH}
          fill={`url(#${uid}-col-shaft)`}
        />
        <rect
          x={cx - half - 1.6}
          y={yFloor - 5.6}
          width={w + 3.2}
          height={2.8}
          rx={0.7}
          fill={`url(#${uid}-col-shaft)`}
        />
        <rect
          x={cx - half - 2.8}
          y={yFloor - 2.9}
          width={w + 5.6}
          height={3.1}
          rx={0.7}
          fill={pal.bevelMid}
        />
      </g>
    );
  };

  const renderMerlon = (mx: number, yBase: number, scale = 0.82) => {
    const bW = 12 * scale;
    const sW = 7 * scale;
    const tW = 3.2 * scale;
    const h1 = 5 * scale;
    const h2 = 9 * scale;
    const h3 = 12.2 * scale;
    const pts = [
      `${mx - bW / 2},${yBase + 2}`,
      `${mx - bW / 2},${yBase - h1}`,
      `${mx - sW / 2},${yBase - h1}`,
      `${mx - sW / 2},${yBase - h2}`,
      `${mx - tW / 2},${yBase - h2}`,
      `${mx},${yBase - h3}`,
      `${mx + tW / 2},${yBase - h2}`,
      `${mx + sW / 2},${yBase - h2}`,
      `${mx + sW / 2},${yBase - h1}`,
      `${mx + bW / 2},${yBase - h1}`,
      `${mx + bW / 2},${yBase + 2}`,
    ].join(" ");
    return (
      <g key={mx}>
        <polygon
          points={pts}
          transform="translate(1.8, 0.4)"
          fill={pal.bevelBright}
        />
        <polygon points={pts} fill={pal.wallMid} />
      </g>
    );
  };

  return (
    <div
      aria-hidden="true"
      data-testid={`onboarding-illustration-step-${step}`}
      style={{
        position: "relative",
        width: "100%",
        height: 176,
        overflow: "hidden",
        backgroundColor: pal.skyTop,
        flexShrink: 0,
      }}
    >
      <svg
        viewBox="0 0 600 220"
        preserveAspectRatio="xMidYMid slice"
        style={{
          width: "100%",
          height: "100%",
          display: "block",
        }}
      >
        <defs>
          <linearGradient id={`${uid}-sky`} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor={pal.skyTop} />
            <stop offset="48%" stopColor={pal.skyMid} />
            <stop offset="82%" stopColor={pal.skyHorizon} />
            <stop offset="100%" stopColor={pal.glowMid} />
          </linearGradient>

          <radialGradient
            id={`${uid}-glow`}
            cx={step === 1 ? "310" : "300"}
            cy={step === 3 ? "104" : step === 1 ? "96" : "146"}
            r={step === 3 ? "135" : "165"}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={pal.glowCore} stopOpacity="0.92" />
            <stop offset="45%" stopColor={pal.glowMid} stopOpacity="0.46" />
            <stop offset="100%" stopColor={pal.skyMid} stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`${uid}-wall`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pal.wallDark} />
            <stop offset="55%" stopColor={pal.wallMid} />
            <stop offset="100%" stopColor={pal.wallLight} />
          </linearGradient>

          <linearGradient id={`${uid}-bevel`} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor={pal.bevelBright} />
            <stop offset="55%" stopColor={pal.bevelMid} />
            <stop offset="100%" stopColor={pal.bevelShadow} />
          </linearGradient>

          <linearGradient id={`${uid}-col-shaft`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={pal.bevelBright} />
            <stop offset="35%" stopColor={pal.bevelMid} />
            <stop offset="78%" stopColor={pal.wallMid} />
            <stop offset="100%" stopColor={pal.wallDark} />
          </linearGradient>

          <linearGradient id={`${uid}-floor`} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor={pal.floorMid} />
            <stop offset="100%" stopColor={pal.floorDark} />
          </linearGradient>

          <linearGradient id={`${uid}-beam`} x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0%" stopColor={pal.beamStart} />
            <stop offset="100%" stopColor={pal.beamEnd} />
          </linearGradient>

          <linearGradient
            id={`${uid}-bottom-fade`}
            x1="0.5"
            y1="0"
            x2="0.5"
            y2="1"
          >
            <stop offset="0%" stopColor={cardSurface} stopOpacity="0" />
            <stop offset="68%" stopColor={cardSurface} stopOpacity="0.18" />
            <stop offset="100%" stopColor={cardSurface} stopOpacity="1" />
          </linearGradient>

          <filter id={`${uid}-grain`} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.82"
              numOctaves="2"
              stitchTiles="stitch"
              result="noise"
            />
            <feColorMatrix
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.035 0"
            />
          </filter>
        </defs>

        {/* Base Gouache Sky & Radial Horizon/Lantern Glow */}
        <rect x="0" y="0" width="600" height="220" fill={`url(#${uid}-sky)`} />
        <rect x="0" y="0" width="600" height="220" fill={`url(#${uid}-glow)`} />

        {/* Subtle Pinpoint Stars */}
        {(isDark || step === 3) && (
          <g fill="#FFFDF6" opacity={step === 3 ? 0.88 : 0.45}>
            <circle cx="96" cy="44" r="1.2" />
            <circle cx="148" cy="68" r="1.0" />
            <circle cx="230" cy="42" r="1.3" />
            <circle cx="372" cy="40" r="1.1" />
            <circle cx="458" cy="62" r="1.3" />
            <circle cx="514" cy="38" r="1.0" />
            <path d="M 124 30 L 125.2 33.4 L 128.6 34.6 L 125.2 35.8 L 124 39.2 L 122.8 35.8 L 119.4 34.6 L 122.8 33.4 Z" />
            <path d="M 484 46 L 485 48.8 L 487.8 49.8 L 485 50.8 L 484 53.6 L 483 50.8 L 480.2 49.8 L 483 48.8 Z" />
          </g>
        )}

        {/* ==================== STEP 0: ILLUMINATED MUSHAF ON REHAL ==================== */}
        {step === 0 && (() => {
          const yFloor = 166;
          const yImpost = 116;
          const bays = [
            { xL: 66, xR: 164, yApex: 66 },
            { xL: 184, xR: 416, yApex: 30 },
            { xL: 436, xR: 534, yApex: 66 },
          ];
          const spandrel = [
            "M 0 116 L 0 18 L 600 18 L 600 116",
            `L ${bays[2].xR} ${yImpost}`,
            buildCuspedArchRtoL(bays[2].xL, yImpost, bays[2].xR, yImpost, bays[2].yApex),
            `L ${bays[1].xR} ${yImpost}`,
            buildCuspedArchRtoL(bays[1].xL, yImpost, bays[1].xR, yImpost, bays[1].yApex),
            `L ${bays[0].xR} ${yImpost}`,
            buildCuspedArchRtoL(bays[0].xL, yImpost, bays[0].xR, yImpost, bays[0].yApex),
            "L 0 116 Z",
          ].join(" ");

          return (
            <>
              <defs>
                <clipPath id={`${uid}-s0-vaults`}>
                  {bays.map((b, i) => (
                    <path
                      key={i}
                      d={buildClosedArchVault(b.xL, yImpost, b.xR, b.yApex)}
                    />
                  ))}
                </clipPath>
              </defs>

              {/* Distant Gentle Horizon Dunes */}
              <path
                d={`M 0 ${yFloor} Q 180 ${yFloor - 14} 310 ${yFloor - 7} Q 450 ${yFloor - 2} 600 ${yFloor - 15} L 600 ${yFloor} Z`}
                fill={pal.duneNear}
                opacity={isDark ? 0.52 : 0.32}
              />

              {/* Rising Dawn Orb Behind the Open Mushaf */}
              <circle cx="300" cy="138" r="36" fill={pal.glowCore} opacity="0.22" />
              <circle cx="300" cy="138" r="20" fill={pal.glowCore} opacity="0.58" />

              {/* Roofline Merlons */}
              {[86, 134, 198, 248, 352, 402, 466, 514].map((mx) =>
                renderMerlon(mx, 18, 0.76)
              )}

              {/* 3D Inner Gold Arch Soffits */}
              <g clipPath={`url(#${uid}-s0-vaults)`}>
                <path
                  d={spandrel}
                  transform="translate(4.5, 2.8)"
                  fill={`url(#${uid}-bevel)`}
                />
              </g>

              {/* Main Spandrel Masonry & Cornice */}
              <path d={spandrel} fill={`url(#${uid}-wall)`} />
              <rect x="0" y="17" width="600" height="3.2" fill={pal.bevelBright} />
              <rect
                x="0"
                y="22"
                width="600"
                height="2.2"
                fill={pal.bevelMid}
                opacity="0.55"
              />

              {/* 4 Sculpted Mamluk Columns */}
              {[58, 174, 426, 542].map((cx, i) =>
                renderColumn3D(cx, i === 1 || i === 2 ? 11.2 : 9.6, yImpost, yFloor, cx)
              )}

              {/* Perspective Courtyard Floor & Raycast Sanctuary Beams */}
              <rect
                x="0"
                y={yFloor}
                width="600"
                height={220 - yFloor}
                fill={`url(#${uid}-floor)`}
              />
              <polygon
                points={`186,${yFloor} 414,${yFloor} 468,220 132,220`}
                fill={`url(#${uid}-beam)`}
              />
              <polygon
                points={`68,${yFloor} 162,${yFloor} 138,220 20,220`}
                fill={`url(#${uid}-beam)`}
                opacity="0.65"
              />
              <polygon
                points={`438,${yFloor} 532,${yFloor} 580,220 462,220`}
                fill={`url(#${uid}-beam)`}
                opacity="0.65"
              />

              {/* Perspective Tile Lines */}
              {[176, 188, 203].map((ty) => (
                <line
                  key={ty}
                  x1="40"
                  y1={ty}
                  x2="560"
                  y2={ty}
                  stroke={pal.tileLine}
                  strokeWidth="0.9"
                />
              ))}

              {/* Sculpted Rehal (Wooden/Gold X-Stand) & Illuminated Open Mushaf */}
              <g transform="translate(300, 154)">
                {/* Soft Floor Shadow */}
                <ellipse
                  cx="0"
                  cy="24"
                  rx="54"
                  ry="6"
                  fill="#020818"
                  opacity={isDark ? 0.45 : 0.18}
                />
                {/* Crossed Rehal Legs */}
                <polygon
                  points="-34,-2 -27,-2 28,23 20,23"
                  fill={pal.bevelShadow}
                />
                <polygon
                  points="34,-2 27,-2 -20,23 -28,23"
                  fill={pal.bevelMid}
                />
                {/* Outer Emerald/Gold Leather Mushaf Cover */}
                <path
                  d="M -52 -6 Q -26 -14 0 -4 Q 26 -14 52 -6 L 47 3 Q 24 -5 0 4 Q -24 -5 -47 3 Z"
                  fill="#0E8A68"
                />
                {/* Open Ivory-Parchment Left & Right Mushaf Leaves */}
                <path
                  d="M -49 -9 Q -25 -21 0 -7 L 0 2 Q -24 -10 -46 -1 Z"
                  fill="#FFF9E8"
                />
                <path
                  d="M 49 -9 Q 25 -21 0 -7 L 0 2 Q 24 -10 46 -1 Z"
                  fill="#F6E8C6"
                />
                {/* Delicate Gold Calligraphic Verse Lines */}
                <path
                  d="M -39 -11 Q -23 -16 -8 -10 M -37 -7 Q -22 -12 -8 -6"
                  stroke="#C98A28"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M 39 -11 Q 23 -16 8 -10 M 37 -7 Q 22 -12 8 -6"
                  stroke="#B8791E"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Center Spine Jewel */}
                <circle cx="0" cy="-4" r="2.2" fill={pal.bevelBright} />
              </g>
            </>
          );
        })()}

        {/* ==================== STEP 1: HORIZON MINARET & CELESTIAL PRAYER ARC ==================== */}
        {step === 1 && (() => {
          const yHorizon = 166;
          const arcNodes = [
            { x: 112, y: 132, r: 4.2, color: "#93C5FD", halo: 10 }, // Fajr
            { x: 202, y: 81, r: 5.0, color: "#FDE68A", halo: 12 }, // Dhuhr-rise
            { x: 300, y: 58, r: 9.5, color: "#FFF5CE", halo: 24 }, // Solar Zenith
            { x: 396, y: 82, r: 5.2, color: "#FDBA74", halo: 12 }, // Asr/Maghrib
          ];
          return (
            <>
              {/* Layered Distant Horizon Hills */}
              <path
                d="M 0 168 Q 110 138 240 152 Q 375 165 510 138 L 600 144 L 600 174 L 0 174 Z"
                fill={pal.duneFar}
                opacity={isDark ? 0.58 : 0.42}
              />
              <path
                d="M 0 172 Q 155 152 315 160 Q 455 167 600 150 L 600 178 L 0 178 Z"
                fill={pal.duneNear}
                opacity={isDark ? 0.85 : 0.65}
              />

              {/* Sweeping Celestial Prayer Trajectory Arc */}
              <path
                d="M 88 152 Q 300 -24 512 152"
                fill="none"
                stroke={pal.bevelBright}
                strokeWidth="1.4"
                strokeDasharray="4 6"
                opacity="0.58"
              />

              {/* 4 Solar Prayer Nodes Along the Arc */}
              {arcNodes.map((n, idx) => (
                <g key={idx}>
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.halo}
                    fill={n.color}
                    opacity="0.22"
                  />
                  <circle cx={n.x} cy={n.y} r={n.r} fill={n.color} />
                </g>
              ))}

              {/* 5th Node (Isha Crescent Moon on Right Horizon Wing) */}
              <g transform="translate(476, 118)">
                <circle cx="0" cy="0" r="14" fill={pal.bevelBright} opacity="0.18" />
                <path
                  d="M 2.2 -5.8 A 8 8 0 1 0 9.6 6.8 A 6.4 6.4 0 1 1 2.2 -5.8 Z"
                  fill={pal.bevelBright}
                />
              </g>

              {/* Minimalist 3D Mamluk Dome & Minaret Silhouette */}
              <g transform="translate(418, 0)">
                {/* Dome Drum & Pointed Mamluk Dome */}
                <rect
                  x="-54"
                  y="144"
                  width="52"
                  height="24"
                  fill={pal.wallMid}
                />
                <path
                  d="M -52 144 C -52 122, -30 112, -28 106 C -26 112, -4 122, -4 144 Z"
                  transform="translate(-2.2, 0)"
                  fill={pal.bevelBright}
                />
                <path
                  d="M -52 144 C -52 122, -30 112, -28 106 C -26 112, -4 122, -4 144 Z"
                  fill={pal.wallMid}
                />
                <line
                  x1="-28"
                  y1="98"
                  x2="-28"
                  y2="107"
                  stroke={pal.bevelBright}
                  strokeWidth="1.5"
                />

                {/* Slender Tiered Mamluk Minaret with Sunlit Left Bevel */}
                <rect x="6" y="96" width="3" height="72" fill={pal.bevelBright} />
                <rect x="9" y="96" width="15" height="72" fill={pal.wallMid} />
                {/* Muqarnas Balcony 1 */}
                <polygon
                  points="3,96 27,96 24,101 6,101"
                  fill={pal.bevelBright}
                />
                {/* Upper Octagonal Tier */}
                <rect x="9" y="68" width="2.5" height="28" fill={pal.bevelBright} />
                <rect x="11.5" y="68" width="10.5" height="28" fill={pal.wallMid} />
                <polygon
                  points="6,68 25,68 22.5,72 8.5,72"
                  fill={pal.bevelMid}
                />
                {/* Mabkhara Finial Cap & Crescent */}
                <path
                  d="M 10.5 68 C 10.5 55, 15.5 50, 16 46 C 16.5 50, 21.5 55, 21.5 68 Z"
                  fill={pal.bevelBright}
                />
                <line
                  x1="16"
                  y1="38"
                  x2="16"
                  y2="47"
                  stroke={pal.bevelBright}
                  strokeWidth="1.4"
                />
                <circle cx="16" cy="37" r="1.8" fill={pal.bevelBright} />
              </g>

              {/* Foreground Courtyard Parapet & Stepped Merlons */}
              {[48, 92, 136, 180, 224, 268, 312, 512, 556].map((mx) =>
                renderMerlon(mx, yHorizon, 0.68)
              )}
              <rect
                x="0"
                y={yHorizon}
                width="600"
                height="3.2"
                fill={pal.bevelBright}
              />
              <rect
                x="0"
                y={yHorizon + 3}
                width="600"
                height={220 - yHorizon - 3}
                fill={`url(#${uid}-floor)`}
              />
              <polygon
                points={`190,${yHorizon + 3} 390,${yHorizon + 3} 450,220 130,220`}
                fill={`url(#${uid}-beam)`}
              />
            </>
          );
        })()}

        {/* ==================== STEP 2: FIVE PRAYER ARCHES OF THE KHATM ==================== */}
        {step === 2 && (() => {
          const yFloor = 166;
          const yImpost = 118;
          const colXs = [60, 156, 252, 348, 444, 540];
          const fiveBays = [
            { xL: 66, xR: 150, yApex: 66, tint: "#7DD3FC" }, // Fajr
            { xL: 162, xR: 246, yApex: 56, tint: "#FDE68A" }, // Dhuhr
            { xL: 258, xR: 342, yApex: 48, tint: "#FCD34D" }, // Asr (center)
            { xL: 354, xR: 438, yApex: 56, tint: "#FDA4AF" }, // Maghrib
            { xL: 450, xR: 534, yApex: 66, tint: "#A5B4FC" }, // Isha
          ];

          const spandrelParts = ["M 0 118 L 0 20 L 600 20 L 600 118"];
          for (let i = fiveBays.length - 1; i >= 0; i--) {
            const b = fiveBays[i];
            spandrelParts.push(`L ${b.xR} ${yImpost}`);
            spandrelParts.push(
              buildCuspedArchRtoL(b.xL, yImpost, b.xR, yImpost, b.yApex)
            );
          }
          spandrelParts.push("L 0 118 Z");
          const spandrel5 = spandrelParts.join(" ");

          return (
            <>
              <defs>
                <clipPath id={`${uid}-s2-vaults`}>
                  {fiveBays.map((b, i) => (
                    <path
                      key={i}
                      d={buildClosedArchVault(b.xL, yImpost, b.xR, b.yApex)}
                    />
                  ))}
                </clipPath>
              </defs>

              {/* Subtle Time-of-Day Glow Inside Each of the 5 Prayer Arches */}
              {fiveBays.map((b, idx) => {
                const pid = PRAYER_ORDER[idx];
                const pages = prayerPages ? prayerPages[pid] : 4;
                const active = pages > 0;
                const cx = (b.xL + b.xR) / 2;
                return (
                  <circle
                    key={pid}
                    cx={cx}
                    cy={112}
                    r={active ? 44 : 22}
                    fill={b.tint}
                    opacity={active ? (isDark ? 0.28 : 0.36) : 0.08}
                  />
                );
              })}

              {/* Merlons Along the 5-Bay Colonnade Roof */}
              {[82, 132, 180, 228, 276, 324, 372, 420, 468, 518].map((mx) =>
                renderMerlon(mx, 20, 0.7)
              )}

              {/* 3D Inner Gold Arch Soffits */}
              <g clipPath={`url(#${uid}-s2-vaults)`}>
                <path
                  d={spandrel5}
                  transform="translate(3.8, 2.5)"
                  fill={`url(#${uid}-bevel)`}
                />
              </g>

              {/* Spandrel Wall & Cornice */}
              <path d={spandrel5} fill={`url(#${uid}-wall)`} />
              <rect x="0" y="19" width="600" height="3" fill={pal.bevelBright} />

              {/* Central Rub' el-Hizb 8-Pointed Khatm Star Medallion Above Center Arch */}
              <g transform="translate(300, 34)">
                <rect
                  x="-5.5"
                  y="-5.5"
                  width="11"
                  height="11"
                  fill={pal.bevelBright}
                />
                <rect
                  x="-5.5"
                  y="-5.5"
                  width="11"
                  height="11"
                  transform="rotate(45)"
                  fill={pal.bevelMid}
                />
                <circle cx="0" cy="0" r="2.6" fill={pal.wallDark} />
              </g>

              {/* 6 Sculpted Columns Framing the 5 Daily Prayers */}
              {colXs.map((cx) =>
                renderColumn3D(cx, 9.4, yImpost, yFloor, cx)
              )}

              {/* Courtyard Tile Floor & 5 Live Prayer Light Beams */}
              <rect
                x="0"
                y={yFloor}
                width="600"
                height={220 - yFloor}
                fill={`url(#${uid}-floor)`}
              />
              {fiveBays.map((b, idx) => {
                const pid = PRAYER_ORDER[idx];
                const pages = prayerPages ? prayerPages[pid] : 4;
                if (pages <= 0) return null;
                const spread = (idx - 2) * 22;
                return (
                  <polygon
                    key={pid}
                    points={`${b.xL + 4},${yFloor} ${b.xR - 4},${yFloor} ${b.xR + 18 + spread},220 ${b.xL - 18 + spread},220`}
                    fill={`url(#${uid}-beam)`}
                  />
                );
              })}

              {[177, 190, 205].map((ty) => (
                <line
                  key={ty}
                  x1="36"
                  y1={ty}
                  x2="564"
                  y2={ty}
                  stroke={pal.tileLine}
                  strokeWidth="0.9"
                />
              ))}
            </>
          );
        })()}

        {/* ==================== STEP 3: OFFLINE SANCTUARY MISHKAT LANTERN ==================== */}
        {step === 3 && (() => {
          const yFloor = 168;
          const yImpost = 118;
          const bays = [
            { xL: 64, xR: 162, yApex: 66 },
            { xL: 184, xR: 416, yApex: 26 },
            { xL: 438, xR: 536, yApex: 66 },
          ];
          const spandrel = [
            "M 0 118 L 0 16 L 600 16 L 600 118",
            `L ${bays[2].xR} ${yImpost}`,
            buildCuspedArchRtoL(bays[2].xL, yImpost, bays[2].xR, yImpost, bays[2].yApex),
            `L ${bays[1].xR} ${yImpost}`,
            buildCuspedArchRtoL(bays[1].xL, yImpost, bays[1].xR, yImpost, bays[1].yApex),
            `L ${bays[0].xR} ${yImpost}`,
            buildCuspedArchRtoL(bays[0].xL, yImpost, bays[0].xR, yImpost, bays[0].yApex),
            "L 0 118 Z",
          ].join(" ");

          return (
            <>
              <defs>
                <clipPath id={`${uid}-s3-vaults`}>
                  {bays.map((b, i) => (
                    <path
                      key={i}
                      d={buildClosedArchVault(b.xL, yImpost, b.xR, b.yApex)}
                    />
                  ))}
                </clipPath>
              </defs>

              {/* Crescent Moon Through Right Side Bay */}
              <g transform="translate(486, 94)">
                <circle cx="0" cy="0" r="16" fill={pal.bevelBright} opacity="0.16" />
                <path
                  d="M 2.5 -6 A 8.5 8.5 0 1 0 10.4 7.3 A 6.8 6.8 0 1 1 2.5 -6 Z"
                  fill={pal.bevelBright}
                />
              </g>

              {/* Roofline Merlons */}
              {[90, 140, 204, 396, 460, 510].map((mx) =>
                renderMerlon(mx, 16, 0.75)
              )}

              {/* 3D Inner Arch Soffits */}
              <g clipPath={`url(#${uid}-s3-vaults)`}>
                <path
                  d={spandrel}
                  transform="translate(4.2, 2.8)"
                  fill={`url(#${uid}-bevel)`}
                />
              </g>

              <path d={spandrel} fill={`url(#${uid}-wall)`} />
              <rect x="0" y="15" width="600" height="3" fill={pal.bevelBright} />

              {/* 4 Sculpted Columns */}
              {[56, 173, 427, 544].map((cx, i) =>
                renderColumn3D(cx, i === 1 || i === 2 ? 11.2 : 9.6, yImpost, yFloor, cx)
              )}

              {/* Courtyard Floor & Warm Lantern Light Pool */}
              <rect
                x="0"
                y={yFloor}
                width="600"
                height={220 - yFloor}
                fill={`url(#${uid}-floor)`}
              />
              <polygon
                points={`208,${yFloor} 392,${yFloor} 458,220 142,220`}
                fill={`url(#${uid}-beam)`}
              />

              {/* Suspended Mamluk Mishkat Mosque Lantern */}
              <g transform="translate(300, 0)">
                {/* Concentric Warm Sanctuary Halo */}
                <circle cx="0" cy="106" r="48" fill={pal.glowCore} opacity="0.16" />
                <circle cx="0" cy="106" r="27" fill={pal.glowMid} opacity="0.28" />
                {/* Suspension Chain from Arch Keystone */}
                <line
                  x1="0"
                  y1="26"
                  x2="0"
                  y2="74"
                  stroke={pal.bevelBright}
                  strokeWidth="1.6"
                />
                <circle cx="0" cy="52" r="2.2" fill={pal.bevelBright} />
                {/* Top Pierced Brass Dome Cap */}
                <path
                  d="M -11 82 C -11 74, -4 71, 0 68 C 4 71, 11 74, 11 82 Z"
                  fill={pal.bevelMid}
                />
                <rect
                  x="-14"
                  y="82"
                  width="28"
                  height="3.2"
                  rx="1.2"
                  fill={pal.bevelBright}
                />
                {/* Flared Mamluk Enameled Glass Body Glowing from Within */}
                <polygon
                  points="-12,85.2 12,85.2 19,104 11,123 -11,123 -19,104"
                  fill={pal.glowCore}
                  opacity="0.95"
                />
                {/* Brass Filigree Ribs */}
                <polygon
                  points="-12,85.2 -5,85.2 -8,104 -5,123 -11,123 -19,104"
                  fill={pal.bevelMid}
                  opacity="0.45"
                />
                <line
                  x1="-19"
                  y1="104"
                  x2="19"
                  y2="104"
                  stroke={pal.bevelShadow}
                  strokeWidth="1.6"
                />
                {/* Inner Flame Core */}
                <path
                  d="M 0 93 C 4 98, 5 104, 0 110 C -5 104, -4 98, 0 93 Z"
                  fill="#FFFFFF"
                />
                {/* Lower Finial Base & Tassel */}
                <rect
                  x="-12"
                  y="123"
                  width="24"
                  height="3.2"
                  rx="1.2"
                  fill={pal.bevelBright}
                />
                <polygon points="-7,126.2 7,126.2 0,134" fill={pal.bevelMid} />
                <circle cx="0" cy="136.5" r="2.1" fill={pal.bevelBright} />
              </g>
            </>
          );
        })()}

        {/* Seamless Card Surface Bottom Scrim + Velvety Gouache Paper Grain */}
        <rect
          x="0"
          y="148"
          width="600"
          height="72"
          fill={`url(#${uid}-bottom-fade)`}
        />
        <rect
          x="0"
          y="0"
          width="600"
          height="220"
          filter={`url(#${uid}-grain)`}
          opacity={isDark ? 0.78 : 0.4}
        />
      </svg>
    </div>
  );
});
