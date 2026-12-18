import React, { useMemo, useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { PrayerId } from "../types";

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

interface SkyPalette {
  gradStart: string;
  gradMid: string;
  gradEnd: string;
  horizonGlow: string;
  celestialGold: string;
  archStroke: string;
  showStars: boolean;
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
          gradStart: "#070B1A",
          gradMid: "#0E1A30",
          gradEnd: "#132928",
          horizonGlow: "rgba(226, 176, 74, 0.24)",
          celestialGold: "#F3C969",
          archStroke: "rgba(226, 176, 74, 0.22)",
          showStars: true,
          showCrescent: true,
          showSunOrb: false,
          sunCy: 96,
          labelAr: "ثلث الليل الآخر • وقت السَّحَر",
          labelEn: "Last Third of Night • Sahar",
        };
      case "fajr":
        return {
          gradStart: "#0B1628",
          gradMid: "#153243",
          gradEnd: "#2B3A3B",
          horizonGlow: "rgba(242, 184, 102, 0.30)",
          celestialGold: "#F6C97B",
          archStroke: "rgba(16, 185, 129, 0.28)",
          showStars: true,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 132,
          labelAr: "مطلع الفجر • قرآن الفجر كان مشهودًا",
          labelEn: "Fajr Dawn • Witnessed Recitation",
        };
      case "dhuhr":
        return {
          gradStart: "#0B1F22",
          gradMid: "#113332",
          gradEnd: "#1C3B2F",
          horizonGlow: "rgba(232, 185, 84, 0.32)",
          celestialGold: "#F9D67A",
          archStroke: "rgba(232, 185, 84, 0.26)",
          showStars: false,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 48,
          labelAr: "ظهيرة النور • استراحة القلب بالقرآن",
          labelEn: "Dhuhr Zenith • Midday Sanctuary",
        };
      case "asr":
        return {
          gradStart: "#141D24",
          gradMid: "#242D29",
          gradEnd: "#382F21",
          horizonGlow: "rgba(238, 168, 73, 0.34)",
          celestialGold: "#F4B956",
          archStroke: "rgba(238, 168, 73, 0.26)",
          showStars: false,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 86,
          labelAr: "أصيل العصر • سكينة آخر النهار",
          labelEn: "Asr Golden Hour • Afternoon Calm",
        };
      case "maghrib":
        return {
          gradStart: "#151226",
          gradMid: "#2D1E33",
          gradEnd: "#462729",
          horizonGlow: "rgba(244, 143, 98, 0.34)",
          celestialGold: "#F6AD6D",
          archStroke: "rgba(244, 162, 97, 0.26)",
          showStars: true,
          showCrescent: false,
          showSunOrb: true,
          sunCy: 138,
          labelAr: "شفق المغرب • إقبال الليل بالآيات",
          labelEn: "Maghrib Dusk • Evening Horizon",
        };
      case "isha":
      default:
        return {
          gradStart: "#060B16",
          gradMid: "#0D1A2B",
          gradEnd: "#0E2625",
          horizonGlow: "rgba(16, 185, 129, 0.24)",
          celestialGold: "#E8B954",
          archStroke: "rgba(16, 185, 129, 0.24)",
          showStars: true,
          showCrescent: true,
          showSunOrb: false,
          sunCy: 90,
          labelAr: "سكون العشاء • خلوة التلاوة والتدبر",
          labelEn: "Isha Night • Quiet Reflection",
        };
    }
  }

  // Light / Sepia Illuminated Manuscript Palettes
  switch (phase) {
    case "fajr":
      return {
        gradStart: "#E6F2EE",
        gradMid: "#F3EFE2",
        gradEnd: "#F9E7CB",
        horizonGlow: "rgba(180, 105, 14, 0.16)",
        celestialGold: "#B4690E",
        archStroke: "rgba(13, 122, 95, 0.22)",
        showStars: false,
        showCrescent: false,
        showSunOrb: true,
        sunCy: 126,
        labelAr: "مطلع الفجر • قرآن الفجر كان مشهودًا",
        labelEn: "Fajr Dawn • Witnessed Recitation",
      };
    case "dhuhr":
    case "asr":
      return {
        gradStart: "#EFE6CE",
        gradMid: "#F6EDD9",
        gradEnd: "#E6F0EA",
        horizonGlow: "rgba(163, 106, 10, 0.16)",
        celestialGold: "#A36A0A",
        archStroke: "rgba(13, 122, 95, 0.20)",
        showStars: false,
        showCrescent: false,
        showSunOrb: true,
        sunCy: phase === "dhuhr" ? 48 : 84,
        labelAr:
          phase === "dhuhr"
            ? "ظهيرة النور • استراحة القلب بالقرآن"
            : "أصيل العصر • سكينة آخر النهار",
        labelEn:
          phase === "dhuhr"
            ? "Dhuhr Zenith • Midday Sanctuary"
            : "Asr Golden Hour • Afternoon Calm",
      };
    case "maghrib":
      return {
        gradStart: "#F2E2D4",
        gradMid: "#F5E9D6",
        gradEnd: "#E9DFD5",
        horizonGlow: "rgba(180, 83, 9, 0.16)",
        celestialGold: "#B45309",
        archStroke: "rgba(163, 106, 10, 0.22)",
        showStars: false,
        showCrescent: false,
        showSunOrb: true,
        sunCy: 132,
        labelAr: "شفق المغرب • إقبال الليل بالآيات",
        labelEn: "Maghrib Dusk • Evening Horizon",
      };
    case "sahar":
    case "isha":
    default:
      return {
        gradStart: "#E4ECE9",
        gradMid: "#EFE9D8",
        gradEnd: "#EAE2CC",
        horizonGlow: "rgba(13, 122, 95, 0.14)",
        celestialGold: "#A36A0A",
        archStroke: "rgba(13, 122, 95, 0.20)",
        showStars: true,
        showCrescent: true,
        showSunOrb: false,
        sunCy: 80,
        labelAr:
          phase === "sahar"
            ? "ثلث الليل الآخر • وقت السَّحَر"
            : "سكون العشاء • خلوة التلاوة والتدبر",
        labelEn:
          phase === "sahar"
            ? "Last Third of Night • Sahar"
            : "Isha Night • Quiet Reflection",
      };
  }
}

/**
 * 1. Dynamic 6-Phase Celestial Mihrab & Islamic Girih Horizon SVG Illustration
 */
export const CelestialMihrabBackdrop: React.FC<{
  phase: PrayerSkyPhase;
  isDark: boolean;
}> = ({ phase, isDark }) => {
  const sky = getSkyPalette(phase, isDark);

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        backgroundImage: `radial-gradient(circle at 18% 72%, ${sky.horizonGlow} 0%, transparent 66%), linear-gradient(170deg, ${sky.gradStart} 0%, ${sky.gradMid} 56%, ${sky.gradEnd} 100%)`,
      }}
    >
      <svg
        viewBox="0 0 420 175"
        preserveAspectRatio="xMidYMid meet"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
        }}
      >
        {/* Subtle Mamluk 8-Fold Girih Rosette Watermark on Left Horizon */}
        <g
          transform="translate(74, 88)"
          stroke={sky.archStroke}
          strokeWidth="0.9"
          fill="none"
          opacity={isDark ? 0.65 : 0.55}
        >
          <circle r="68" strokeDasharray="3 4" />
          <circle r="48" />
          <rect x="-34" y="-34" width="68" height="68" />
          <rect
            x="-34"
            y="-34"
            width="68"
            height="68"
            transform="rotate(45)"
          />
          <circle r="18" />
        </g>

        {/* Pointed Mosque Mihrab Arch Silhouette */}
        <path
          d="M 18 175 L 18 98 Q 18 42 74 22 Q 130 42 130 98 L 130 175"
          fill="none"
          stroke={sky.archStroke}
          strokeWidth="1.25"
          opacity="0.72"
        />
        <path
          d="M 28 175 L 28 102 Q 28 52 74 34 Q 120 52 120 102 L 120 175"
          fill="none"
          stroke={sky.archStroke}
          strokeWidth="0.75"
          strokeDasharray="2.5 3.5"
          opacity="0.55"
        />

        {/* Sun / Dawn Horizon Orb */}
        {sky.showSunOrb && (
          <g opacity={isDark ? 0.55 : 0.35}>
            <circle cx="74" cy={sky.sunCy} r="28" fill={sky.horizonGlow} />
            <circle cx="74" cy={sky.sunCy} r="13" fill={sky.celestialGold} />
          </g>
        )}

        {/* Crescent Moon */}
        {sky.showCrescent && (
          <g transform="translate(66, 46)" opacity={isDark ? 0.85 : 0.45}>
            <path
              d="M 10 -11 A 13 13 0 1 0 21 9 A 10.5 10.5 0 1 1 10 -11 Z"
              fill={sky.celestialGold}
            />
          </g>
        )}

        {/* Twinkling 8-Pointed Stars */}
        {sky.showStars && (
          <g fill={sky.celestialGold}>
            <circle
              cx="38"
              cy="34"
              r="1.4"
              className="qt-star-twinkle"
              style={{ animationDelay: "0s" }}
            />
            <circle
              cx="116"
              cy="28"
              r="1.6"
              className="qt-star-twinkle"
              style={{ animationDelay: "0.9s" }}
            />
            <circle
              cx="162"
              cy="42"
              r="1.2"
              className="qt-star-twinkle"
              style={{ animationDelay: "1.7s" }}
            />
            <circle
              cx="236"
              cy="24"
              r="1.5"
              className="qt-star-twinkle"
              style={{ animationDelay: "0.4s" }}
            />
            <circle
              cx="310"
              cy="36"
              r="1.2"
              className="qt-star-twinkle"
              style={{ animationDelay: "2.1s" }}
            />
            <path
              d="M 145 20 L 146.5 23.5 L 150 25 L 146.5 26.5 L 145 30 L 143.5 26.5 L 140 25 L 143.5 23.5 Z"
              opacity="0.7"
              className="qt-star-twinkle"
              style={{ animationDelay: "1.2s" }}
            />
          </g>
        )}
      </svg>

      {/* Distant Mosque Horizon Skyline Strip anchored cleanly to card bottom */}
      <svg
        viewBox="0 0 420 28"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: 28,
        }}
      >
        <path
          d="M 0 28 L 0 15 Q 35 11 56 15 Q 74 0 92 15 Q 150 19 220 17 Q 310 13 420 19 L 420 28 Z"
          fill={isDark ? "rgba(0,0,0,0.28)" : "rgba(13, 122, 95, 0.06)"}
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
          lineHeight: 1.08,
        }}
      >
        <span
          style={{
            fontSize: 9.5,
            color: colors.accentGold,
            marginBottom: 1,
          }}
        >
          ۞
        </span>
        <span
          style={{
            fontSize: 17,
            fontWeight: 900,
            color: colors.textPrimary,
          }}
        >
          {String(pagesReadToday)}
        </span>
        <span
          style={{
            fontSize: 10,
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
