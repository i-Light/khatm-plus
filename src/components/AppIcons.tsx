import React from "react";
import {
  Bell,
  BookOpen,
  Calendar,
  Check,
  CloudSun,
  Flame,
  History,
  MapPin,
  Mic,
  MonitorSpeaker,
  Moon,
  MoonStar,
  Palette,
  Search,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
} from "lucide-react";
import { FONT_WEIGHT, ICON_METRICS, RADIUS } from "../styles/tokens";
import type { PrayerId } from "../types";

export interface SquircleBadgeProps {
  color?: string;
  size?: number;
  radius?: number;
  children: React.ReactNode;
  glow?: boolean;
  active?: boolean;
}

/**
 * Quiet raised surface icon container (Unslop Pass 2 & Pass 3):
 * Uses a calm neutral surface step + hairline border instead of hue gradients or neon glows.
 */
export const SquircleBadge: React.FC<SquircleBadgeProps> = ({
  color,
  size = 36,
  radius = RADIUS.control,
  children,
  active = false,
}) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: radius,
      backgroundColor: "var(--pill)",
      border: active
        ? "1px solid color-mix(in srgb, var(--emerald) 45%, var(--pill-border))"
        : "1px solid var(--border)",
      color: active ? "var(--emerald)" : color || "var(--text-secondary)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    {children}
  </div>
);

/**
 * Prayer icons use one consistent 1.5px stroke and inherit the active/muted text role
 * instead of 6 competing rainbow colors.
 */
export const PRAYER_VISUALS: Record<
  PrayerId | "extra",
  { accent: string; renderIcon: (size?: number) => React.ReactNode }
> = {
  extra: {
    accent: "var(--gold)",
    renderIcon: (s = ICON_METRICS.md) => (
      <MoonStar
        size={s}
        strokeWidth={ICON_METRICS.strokeWidth}
        aria-hidden="true"
      />
    ),
  },
  fajr: {
    accent: "var(--emerald)",
    renderIcon: (s = ICON_METRICS.md) => (
      <Sunrise
        size={s}
        strokeWidth={ICON_METRICS.strokeWidth}
        aria-hidden="true"
      />
    ),
  },
  dhuhr: {
    accent: "var(--emerald)",
    renderIcon: (s = ICON_METRICS.md) => (
      <Sun size={s} strokeWidth={ICON_METRICS.strokeWidth} aria-hidden="true" />
    ),
  },
  asr: {
    accent: "var(--emerald)",
    renderIcon: (s = ICON_METRICS.md) => (
      <CloudSun
        size={s}
        strokeWidth={ICON_METRICS.strokeWidth}
        aria-hidden="true"
      />
    ),
  },
  maghrib: {
    accent: "var(--emerald)",
    renderIcon: (s = ICON_METRICS.md) => (
      <Sunset
        size={s}
        strokeWidth={ICON_METRICS.strokeWidth}
        aria-hidden="true"
      />
    ),
  },
  isha: {
    accent: "var(--emerald)",
    renderIcon: (s = ICON_METRICS.md) => (
      <Moon
        size={s}
        strokeWidth={ICON_METRICS.strokeWidth}
        aria-hidden="true"
      />
    ),
  },
};

/**
 * Product Signature Detail: Quiet 1.5px line Rub' el-Hizb octagram mark.
 */
export const RubElHizbIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="5.2"
      y="5.2"
      width="13.6"
      height="13.6"
      rx="1.8"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
    />
    <rect
      x="5.2"
      y="5.2"
      width="13.6"
      height="13.6"
      rx="1.8"
      transform="rotate(45 12 12)"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
    />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
  </svg>
);

export const MosqueArchIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M12 3.5c-2.6 2.3-4.8 4.5-4.8 7.3V20h9.6v-9.2c0-2.8-2.2-5-4.8-7.3Z"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
      strokeLinejoin="round"
    />
    <path
      d="M4.2 20v-8.5l3-1.8M19.8 20v-8.5l-3-1.8M3 20h18M10.2 20v-3.8a1.8 1.8 0 0 1 3.6 0V20"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const OpenMushafIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <BookOpen
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const VoiceWaveIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <Mic size={size} strokeWidth={ICON_METRICS.strokeWidth} aria-hidden="true" />
);

export const SystemAudioIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <MonitorSpeaker
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const GroupMicSystemIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M14.5 15.5H4.8A2.3 2.3 0 0 1 2.5 13.2V5.8A2.3 2.3 0 0 1 4.8 3.5h12.4a2.3 2.3 0 0 1 2.3 2.3v2.4"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
      strokeLinecap="round"
    />
    <path
      d="M6.5 19h5.5M9.5 15.5V19"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
      strokeLinecap="round"
    />
    <rect
      x="15.5"
      y="10.2"
      width="4.4"
      height="7.2"
      rx="2.2"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
    />
    <path
      d="M13.7 15.5a4 4 0 0 0 8 0M17.7 19.6v2"
      stroke="currentColor"
      strokeWidth={ICON_METRICS.strokeWidth}
      strokeLinecap="round"
    />
  </svg>
);

export const BellAlarmIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <Bell size={size} strokeWidth={ICON_METRICS.strokeWidth} aria-hidden="true" />
);

export const CalendarPlanIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <Calendar
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const PaletteSwatchIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <Palette
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const SlidersGearIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <SlidersHorizontal
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const FlameStreakIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.sm,
}) => (
  <Flame
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const PinLocationIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.sm,
}) => (
  <MapPin
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const CheckCircleIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.sm,
}) => (
  <Check
    size={size}
    strokeWidth={1.75}
    className="qt-check-icon"
    aria-hidden="true"
  />
);

export const SearchLensIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <Search
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);

export const OctagonalVerseMedallion: React.FC<{
  label: string;
  accent: string;
  bg: string;
}> = ({ label, accent, bg }) => (
  <div
    style={{
      width: 36,
      height: 36,
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none">
      <rect
        x="6.5"
        y="6.5"
        width="23"
        height="23"
        rx="3"
        fill={bg}
        stroke={accent}
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />
      <rect
        x="6.5"
        y="6.5"
        width="23"
        height="23"
        rx="3"
        transform="rotate(45 18 18)"
        fill={bg}
        stroke={accent}
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />
    </svg>
    <span
      className="tnum"
      style={{
        position: "absolute",
        fontSize: 12,
        fontWeight: FONT_WEIGHT.medium,
        color: "var(--text-secondary)",
      }}
    >
      {label}
    </span>
  </div>
);

export const HistoryIcon: React.FC<{ size?: number }> = ({
  size = ICON_METRICS.md,
}) => (
  <History
    size={size}
    strokeWidth={ICON_METRICS.strokeWidth}
    aria-hidden="true"
  />
);
