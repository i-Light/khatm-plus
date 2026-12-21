import React from "react";
import type { PrayerId } from "../types";

export interface SquircleBadgeProps {
  color: string;
  size?: number;
  radius?: number;
  children: React.ReactNode;
  glow?: boolean;
}

export const SquircleBadge: React.FC<SquircleBadgeProps> = ({
  color,
  size = 44,
  radius = 14,
  children,
  glow = false,
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: radius,
      background: `linear-gradient(145deg, ${color}29, ${color}12)`,
      border: `1px solid ${color}55`,
      color,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      boxShadow: glow ? `0 6px 18px ${color}2e` : "none",
    }}
  >
    {children}
  </div>
);

export const PRAYER_VISUALS: Record<
  PrayerId | "extra",
  { accent: string; renderIcon: (size?: number) => React.ReactNode }
> = {
  extra: {
    accent: "#A78BFA",
    renderIcon: (s = 22) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path
          d="M20.2 14.6A8.5 8.5 0 0 1 9.4 3.8a8.5 8.5 0 1 0 10.8 10.8Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M17.5 4.5v3M16 6h3M14 9.5v2M13 10.5h2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  fajr: {
    accent: "#2DD4BF",
    renderIcon: (s = 22) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path
          d="M17 17a5 5 0 0 0-10 0"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
        <path
          d="M12 5v3M5.6 9.6l2.1 2.1M18.4 9.6l-2.1 2.1M3 17h18M6 20h12"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  dhuhr: {
    accent: "#F59E0B",
    renderIcon: (s = 22) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <circle
          cx="12"
          cy="12"
          r="4.3"
          fill="currentColor"
          fillOpacity="0.26"
          stroke="currentColor"
          strokeWidth="1.85"
        />
        <path
          d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  asr: {
    accent: "#FB923C",
    renderIcon: (s = 22) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <circle
          cx="10"
          cy="10"
          r="3.8"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M10 3.2v1.8M3.2 10H5M5.2 5.2l1.3 1.3M14.8 5.2l-1.3 1.3"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M11 18.5h7.2a2.8 2.8 0 0 0 .3-5.6 4.2 4.2 0 0 0-8.1-1.1A3.2 3.2 0 0 0 11 18.5Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  maghrib: {
    accent: "#FB7185",
    renderIcon: (s = 22) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path
          d="M17 16a5 5 0 0 0-10 0"
          fill="currentColor"
          fillOpacity="0.26"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
        />
        <path
          d="M12 4.5v4.5m0 0-2.2-2.2M12 9l2.2-2.2M3 16h18M5.5 19.5h13"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  isha: {
    accent: "#818CF8",
    renderIcon: (s = 22) => (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none">
        <path
          d="M19.8 15.2A7.8 7.8 0 0 1 8.8 4.2a7.8 7.8 0 1 0 11 11Z"
          fill="currentColor"
          fillOpacity="0.25"
          stroke="currentColor"
          strokeWidth="1.85"
          strokeLinejoin="round"
        />
        <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" />
        <circle cx="14.5" cy="9.5" r="0.85" fill="currentColor" />
      </svg>
    ),
  },
};

export const RubElHizbIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect
      x="5"
      y="5"
      width="14"
      height="14"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.75"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <rect
      x="5"
      y="5"
      width="14"
      height="14"
      rx="2"
      transform="rotate(45 12 12)"
      stroke="currentColor"
      strokeWidth="1.75"
      fill="currentColor"
      fillOpacity="0.14"
    />
    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
  </svg>
);

export const MosqueArchIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12 3c-2.8 2.5-5 4.8-5 7.6V20h10v-9.4C17 7.8 14.8 5.5 12 3Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M4 20V11l3-2M20 20V11l-3-2M2.5 20h19M10 20v-4a2 2 0 1 1 4 0v4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const OpenMushafIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12 6.2C9.8 4.7 6.5 4.3 3.5 5.2v12.6c3-.9 6.3-.5 8.5 1 2.2-1.5 5.5-1.9 8.5-1V5.2c-3-.9-6.3-.5-8.5 1Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M12 6.2V18.8"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

export const VoiceWaveIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect
      x="9"
      y="3"
      width="6"
      height="11"
      rx="3"
      fill="currentColor"
      fillOpacity="0.25"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path
      d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

export const SystemAudioIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect
      x="2.5"
      y="4"
      width="19"
      height="12.5"
      rx="2.6"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path
      d="M8.5 20h7M12 16.5V20M8 10.2v.1M10.7 8.4v3.7M13.4 9.1v2.3M16 10.2v.1"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

export const GroupMicSystemIcon: React.FC<{ size?: number }> = ({
  size = 20,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M14.5 15.5H4.8A2.3 2.3 0 0 1 2.5 13.2V5.8A2.3 2.3 0 0 1 4.8 3.5h12.4a2.3 2.3 0 0 1 2.3 2.3v2.4"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M6.5 19h5.5M9.5 15.5V19"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <rect
      x="15.5"
      y="10.2"
      width="4.4"
      height="7.2"
      rx="2.2"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.75"
    />
    <path
      d="M13.7 15.5a4 4 0 0 0 8 0M17.7 19.6v2"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const BellAlarmIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M18 9.5a6 6 0 1 0-12 0c0 5.2-2.2 6.8-2.2 6.8h16.4S18 14.7 18 9.5Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <path
      d="M10 19.5a2.2 2.2 0 0 0 4 0"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

export const CalendarPlanIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <rect
      x="3.5"
      y="5"
      width="17"
      height="15.5"
      rx="3.5"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path
      d="M8 3v3.5M16 3v3.5M3.5 9.8h17M8 14h2.5M13.5 14H16M8 17.2h2.5"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

export const PaletteSwatchIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12 3a9 9 0 0 0 0 18 2 2 0 0 0 2-2v-.6a1.8 1.8 0 0 1 1.8-1.8H17a4 4 0 0 0 4-4C21 7.1 16.9 3 12 3Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <circle cx="8" cy="10" r="1.25" fill="currentColor" />
    <circle cx="11.5" cy="7.5" r="1.25" fill="currentColor" />
    <circle cx="15.5" cy="9.5" r="1.25" fill="currentColor" />
  </svg>
);

export const SlidersGearIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h16"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <circle
      cx="16"
      cy="7"
      r="2.2"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.8"
    />
    <circle
      cx="10"
      cy="17"
      r="2.2"
      fill="currentColor"
      fillOpacity="0.3"
      stroke="currentColor"
      strokeWidth="1.8"
    />
  </svg>
);

export const FlameStreakIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12.5 2.8c.4 3.4-2 5.4-2 8.1 0 1.6 1.1 2.7 2.5 2.7 1.7 0 2.7-1.4 2.8-3.3 2.3 1.7 3.7 4.1 3.7 6.7a7.5 7.5 0 1 1-15 0c0-4.4 3.4-8.5 8-14.2Z"
      fill="currentColor"
      fillOpacity="0.26"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
  </svg>
);

export const PinLocationIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="M12 21s7-5.8 7-11.5A7 7 0 1 0 5 9.5C5 15.2 12 21 12 21Z"
      fill="currentColor"
      fillOpacity="0.2"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="9.5" r="2.4" fill="currentColor" />
  </svg>
);

export const CheckCircleIcon: React.FC<{ size?: number }> = ({ size = 17 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path
      d="m5 12.5 4.4 4.4L19 7.3"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const SearchLensIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <circle
      cx="11"
      cy="11"
      r="6.8"
      stroke="currentColor"
      strokeWidth="1.9"
    />
    <path
      d="m16.2 16.2 4.3 4.3"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

export const OctagonalVerseMedallion: React.FC<{
  label: string;
  accent: string;
  bg: string;
}> = ({ label, accent, bg }) => (
  <div
    style={{
      width: 40,
      height: 40,
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
      <rect
        x="7"
        y="7"
        width="26"
        height="26"
        rx="4"
        fill={bg}
        stroke={accent}
        strokeOpacity="0.55"
        strokeWidth="1.3"
      />
      <rect
        x="7"
        y="7"
        width="26"
        height="26"
        rx="4"
        transform="rotate(45 20 20)"
        fill={bg}
        stroke={accent}
        strokeOpacity="0.55"
        strokeWidth="1.3"
      />
    </svg>
    <span
      style={{
        position: "absolute",
        fontSize: 12,
        fontWeight: 800,
        color: accent,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {label}
    </span>
  </div>
);

/** A clock with a looping arrow: the "reading history" icon. */
export const HistoryIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </svg>
);
