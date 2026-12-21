import React, { useEffect, useMemo, useState } from "react";
import { toWesternNumerals, type AppStrings } from "../data/strings";
import type { ThemeColors } from "../data/themes";
import { formatCairoTime, getCairoDateParts } from "../lib/prayers";
import { resolveSafeTimeZone } from "../lib/worldLocations";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import type { ComputedDaySchedule } from "../types";
import { UiIcon } from "./UiIcons";
import {
  getPrayerAtmosphereCaption,
  type PrayerSkyPhase,
} from "./SacredIllustrationsAndVfx";

export interface TimeSimulatorSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  effectiveNow: Date;
  timeZone?: string;
  isSimulating: boolean;
  isPlaying: boolean;
  speed: number;
  skyPhase: PrayerSkyPhase;
  todaySchedule: ComputedDaySchedule;
  strings: AppStrings;
  colors: ThemeColors;
  onSetSimulatedTime: (nextInstant: Date) => void;
  onTogglePlay: () => void;
  onSetSpeed: (speed: number) => void;
  onResetLive: () => void;
  onReplayOnboarding?: () => void;
  onOpenShortsStudio?: () => void;
}

const SPEED_OPTIONS: readonly number[] = [1, 60, 300, 900, 1800, 3600];

function dateToCairoMinutesExact(d: Date, tz = "Africa/Cairo"): number {
  const p = getCairoDateParts(d, tz);
  return p.hour * 60 + p.minute + d.getUTCSeconds() / 60;
}

/**
 * Shifts `baseInstant` to `targetMinutesOfDay` (0..1439.98) within the same
 * local calendar day in `tz`, handling any UTC/DST offset cleanly.
 */
export function setCairoMinutesOnSameDay(
  baseInstant: Date,
  targetMinutesOfDay: number,
  tz = "Africa/Cairo"
): Date {
  const clampedMin = Math.max(0, Math.min(1439.95, targetMinutesOfDay));
  const curMin = dateToCairoMinutesExact(baseInstant, tz);
  const deltaMs = Math.round((clampedMin - curMin) * 60_000);
  const candidate = new Date(baseInstant.getTime() + deltaMs);

  // Guard against rare midnight/DST boundary drift so we stay on the intended calendar date
  const baseParts = getCairoDateParts(baseInstant, tz);
  const candParts = getCairoDateParts(candidate, tz);
  if (candParts.dateKey !== baseParts.dateKey) {
    const wantMinFloor = Math.floor(clampedMin);
    const candMinFloor = candParts.hour * 60 + candParts.minute;
    const fixMin = wantMinFloor - candMinFloor;
    return new Date(candidate.getTime() + fixMin * 60_000);
  }
  return candidate;
}

function formatCairoClockWithSeconds(d: Date, tz = "Africa/Cairo"): string {
  const safeTz = resolveSafeTimeZone(tz);
  return toWesternNumerals(
    new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(d)
  );
}

interface TimelineMilestone {
  id: string;
  labelAr: string;
  labelEn: string;
  kindLabelAr: string;
  kindLabelEn: string;
  instant: Date;
  minutesOfDay: number;
  accent: string;
}

export const TimeSimulatorSidebar: React.FC<TimeSimulatorSidebarProps> = ({
  isOpen,
  onClose,
  effectiveNow,
  timeZone = "Africa/Cairo",
  isSimulating,
  isPlaying,
  speed,
  skyPhase,
  todaySchedule,
  strings,
  colors,
  onSetSimulatedTime,
  onTogglePlay,
  onSetSpeed,
  onResetLive,
  onReplayOnboarding,
  onOpenShortsStudio,
}) => {
  const isAr = strings.isArabic;
  const activeTz = resolveSafeTimeZone(timeZone);
  const [isCompact, setIsCompact] = useState(false);
  const [isWideScreen, setIsWideScreen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 980 : true
  );

  useEffect(() => {
    const onResize = () => setIsWideScreen(window.innerWidth >= 980);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const currentMinutes = dateToCairoMinutesExact(effectiveNow, activeTz);
  const cairoParts = getCairoDateParts(effectiveNow, activeTz);

  const milestones = useMemo((): TimelineMilestone[] => {
    const list: TimelineMilestone[] = [];
    const fajrSlot = todaySchedule.slots.find((s) => s.id === "fajr");
    const maghribSlot = todaySchedule.slots.find((s) => s.id === "maghrib");
    const fajrMin = fajrSlot
      ? dateToCairoMinutesExact(fajrSlot.prayerTime, activeTz)
      : 313;
    const maghribMin = maghribSlot
      ? dateToCairoMinutesExact(maghribSlot.prayerTime, activeTz)
      : 1019;
    const nightLen = 1440 - maghribMin + fajrMin;
    const saharMin = Math.max(15, fajrMin - nightLen / 3);

    list.push({
      id: "sahar-start",
      labelAr: "ثلث الليل الآخر (السَّحَر)",
      labelEn: "Last Third • Sahar",
      kindLabelAr: "فلكي",
      kindLabelEn: "Sky",
      instant: setCairoMinutesOnSameDay(effectiveNow, saharMin, activeTz),
      minutesOfDay: saharMin,
      accent: "#818CF8",
    });

    list.push({
      id: "qiyam-extra",
      labelAr: "ورد قيام السَّحَر",
      labelEn: "Pre-Fajr Qiyam Wird",
      kindLabelAr: "نافلة",
      kindLabelEn: "Optional",
      instant: todaySchedule.extraSlot.readingTime,
      minutesOfDay: dateToCairoMinutesExact(
        todaySchedule.extraSlot.readingTime,
        activeTz
      ),
      accent: "#A78BFA",
    });

    const slotAccents: Record<string, string> = {
      fajr: "#38BDF8",
      dhuhr: "#FBBF24",
      asr: "#F59E0B",
      maghrib: "#FB7185",
      isha: "#34D399",
    };

    for (const slot of todaySchedule.slots) {
      const acc = slotAccents[slot.id] ?? colors.accentEmerald;
      list.push({
        id: `${slot.id}-adhan`,
        labelAr: `أذان ${slot.nameAr}`,
        labelEn: `${slot.nameEn} Adhan`,
        kindLabelAr: "أذان",
        kindLabelEn: "Adhan",
        instant: slot.prayerTime,
        minutesOfDay: dateToCairoMinutesExact(slot.prayerTime, activeTz),
        accent: acc,
      });
      list.push({
        id: `${slot.id}-wird`,
        labelAr: `ورد ${slot.nameAr}`,
        labelEn: `${slot.nameEn} Wird`,
        kindLabelAr: "ورد",
        kindLabelEn: "Wird",
        instant: slot.readingTime,
        minutesOfDay: dateToCairoMinutesExact(slot.readingTime, activeTz),
        accent: colors.accentEmerald,
      });
      if (slot.id === "fajr") {
        list.push({
          id: "sunrise",
          labelAr: "شروق الشمس",
          labelEn: "Sunrise",
          kindLabelAr: "شروق",
          kindLabelEn: "Solar",
          instant: todaySchedule.sunrise,
          minutesOfDay: dateToCairoMinutesExact(
            todaySchedule.sunrise,
            activeTz
          ),
          accent: "#FCD34D",
        });
      }
    }

    list.push({
      id: "late-night",
      labelAr: "آخر الليل",
      labelEn: "Late night",
      kindLabelAr: "ليل",
      kindLabelEn: "Night",
      instant: setCairoMinutesOnSameDay(effectiveNow, 23 * 60 + 15, activeTz),
      minutesOfDay: 23 * 60 + 15,
      accent: "#60A5FA",
    });

    return list.sort((a, b) => a.minutesOfDay - b.minutesOfDay);
  }, [todaySchedule, effectiveNow, colors.accentEmerald, activeTz]);

  // Identify current/most-recent milestone along the 24h timeline
  const activeMilestoneId = useMemo(() => {
    let active = milestones[0]?.id ?? "";
    for (const m of milestones) {
      if (currentMinutes + 0.5 >= m.minutesOfDay) {
        active = m.id;
      }
    }
    return active;
  }, [milestones, currentMinutes]);

  if (!isOpen) return null;

  const panelBg = colors.isDark
    ? "rgba(8, 15, 30, 0.90)"
    : "rgba(252, 250, 244, 0.94)";
  const panelBorder = colors.isDark
    ? "rgba(246, 195, 84, 0.36)"
    : "rgba(30, 66, 115, 0.22)";

  const shiftMinutes = (deltaMinutes: number) => {
    onSetSimulatedTime(
      new Date(effectiveNow.getTime() + deltaMinutes * 60_000)
    );
  };

  // Compact Floating Transport HUD (ideal for inspecting small mobile viewports unobstructed)
  if (isCompact) {
    return (
      <aside
        dir={isAr ? "rtl" : "ltr"}
        aria-label={isAr ? "محاكي الوقت المصغر" : "Compact Time Simulator"}
        style={{
          position: "fixed",
          zIndex: 95,
          insetInlineEnd: 12,
          insetInlineStart: isWideScreen ? "auto" : 12,
          width: isWideScreen ? 340 : "auto",
          bottom: "calc(78px + env(safe-area-inset-bottom, 0px))",
          borderRadius: 18,
          backgroundColor: panelBg,
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          border: `1.2px solid ${panelBorder}`,
          boxShadow: colors.isDark
            ? "0 14px 36px rgba(0, 0, 0, 0.62)"
            : "0 12px 28px rgba(15, 28, 46, 0.16)",
          padding: "9px 12px",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <button
          type="button"
          onClick={onTogglePlay}
          className="qt-tap-btn"
          title={isPlaying ? "Pause" : "Play"}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: isPlaying
              ? colors.accentGold
              : colors.accentEmerald,
            color: "#FFFFFF",
            fontWeight: 900,
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <UiIcon name={isPlaying ? "pause" : "play"} size={14} filled />
        </button>

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
          <div
            className="tnum"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 11.2,
              fontWeight: 850,
              color: colors.textPrimary,
            }}
          >
            <span>{formatCairoClockWithSeconds(effectiveNow, activeTz)}</span>
            <span style={{ color: colors.accentGold, fontSize: 10.5 }}>
              {getPrayerAtmosphereCaption(skyPhase, isAr)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1439}
            step={1}
            value={Math.floor(currentMinutes)}
            aria-label={isAr ? "شريط ساعات اليوم" : "Time of day slider"}
            onChange={(e) =>
              onSetSimulatedTime(
                setCairoMinutesOnSameDay(
                  effectiveNow,
                  Number(e.target.value),
                  activeTz
                )
              )
            }
            style={{
              width: "100%",
              accentColor: colors.accentGold,
              cursor: "pointer",
              height: 6,
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            const idx = SPEED_OPTIONS.indexOf(speed);
            onSetSpeed(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
          }}
          className="qt-tap-btn tnum"
          style={{
            padding: "5px 8px",
            borderRadius: 9,
            backgroundColor: `${colors.accentGold}22`,
            border: `1px solid ${colors.accentGold}66`,
            color: colors.accentGold,
            fontSize: 10.8,
            fontWeight: 850,
            flexShrink: 0,
          }}
        >
          {speed}x
        </button>

        {onOpenShortsStudio && (
          <button
            type="button"
            data-testid="sim-open-shorts-studio-compact-btn"
            onClick={onOpenShortsStudio}
            className="qt-tap-btn"
            title={strings.ui.videoClipsNav}
            style={{
              width: 30,
              height: 30,
              borderRadius: RADIUS.control,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <UiIcon name="film" size={14} />
          </button>
        )}

        {onReplayOnboarding && (
          <button
            type="button"
            data-testid="sim-replay-onboarding-compact-btn"
            onClick={onReplayOnboarding}
            className="qt-tap-btn"
            title={isAr ? "إعادة الإعداد الأولي" : "Replay initial setup"}
            style={{
              width: 30,
              height: 30,
              borderRadius: RADIUS.control,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <UiIcon name="refresh" size={14} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsCompact(false)}
          className="qt-tap-btn"
          title={isAr ? "توسيع الشريط الجانبي" : "Expand Timeline Sidebar"}
          style={{
            width: 30,
            height: 30,
            borderRadius: 9,
            backgroundColor: colors.pillBackground,
            border: `1px solid ${colors.pillBorder}`,
            color: colors.textPrimary,
            fontSize: 13,
            fontWeight: 850,
            flexShrink: 0,
          }}
        >
          ⤢
        </button>
      </aside>
    );
  }

  return (
    <aside
      dir={isAr ? "rtl" : "ltr"}
      aria-label={isAr ? "شريط محاكاة الوقت والمواقيت" : "Time of Day Simulator Sidebar"}
      style={{
        position: "fixed",
        zIndex: 95,
        top: isWideScreen
          ? "calc(68px + env(safe-area-inset-top, 0px))"
          : "auto",
        bottom: isWideScreen
          ? 18
          : "calc(78px + env(safe-area-inset-bottom, 0px))",
        insetInlineEnd: 14,
        width: isWideScreen ? 314 : "min(336px, calc(100vw - 28px))",
        maxHeight: isWideScreen ? "calc(100dvh - 90px)" : "60dvh",
        borderRadius: 22,
        backgroundColor: panelBg,
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        border: `1.2px solid ${panelBorder}`,
        boxShadow: colors.isDark
          ? "0 20px 48px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 246, 214, 0.12)"
          : "0 16px 38px rgba(15, 30, 56, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* 1. Floating Sidebar Header */}
      <div
        style={{
          padding: "12px 14px 10px",
          borderBottom: `1px solid ${colors.cardBorder}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              backgroundColor: isSimulating
                ? colors.accentGold
                : colors.accentEmerald,
              boxShadow: `0 0 10px ${
                isSimulating ? colors.accentGold : colors.accentEmerald
              }`,
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: 13.2,
              fontWeight: 850,
              color: colors.textPrimary,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {isAr ? "محاكي الوقت والخط الزمني" : "Day Timeline Simulator"}
          </span>
          <span
            style={{
              fontSize: 9.8,
              fontWeight: 850,
              padding: "2px 6px",
              borderRadius: 999,
              backgroundColor: isSimulating
                ? `${colors.accentGold}26`
                : `${colors.accentEmerald}22`,
              color: isSimulating ? colors.accentGold : colors.accentEmerald,
            }}
          >
            {isSimulating
              ? isAr
                ? "محاكاة"
                : "SIM"
              : isAr
                ? "حي"
                : "LIVE"}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setIsCompact(true)}
            className="qt-tap-btn"
            title={isAr ? "وضع الشريط المصغر" : "Minimize to compact bar"}
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textSubtle,
              fontSize: 12,
              fontWeight: 850,
            }}
          >
            ▁
          </button>
          <button
            type="button"
            onClick={onClose}
            className="qt-tap-btn"
            title={isAr ? "إغلاق اللوحة" : "Close sidebar"}
            style={{
              width: 28,
              height: 28,
              borderRadius: RADIUS.control,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textSecondary,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UiIcon name="close" size={14} />
          </button>
        </div>
      </div>

      {/* 2. Digital Simulated Clock + Sky Phase Readout + Live Reset */}
      <div
        style={{
          padding: "11px 14px 12px",
          borderBottom: `1px solid ${colors.cardBorder}`,
          display: "flex",
          flexDirection: "column",
          gap: 10,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <div>
            <div
              className="tnum"
              style={{
                fontSize: 21,
                fontWeight: FONT_WEIGHT.semibold,
                color: colors.textPrimary,
                lineHeight: 1.1,
              }}
            >
              {formatCairoClockWithSeconds(effectiveNow, activeTz)}
            </div>
            <div
              className="tnum"
              style={{
                fontSize: 11.1,
                fontWeight: 750,
                color: colors.accentGold,
                marginTop: 3,
              }}
            >
              {cairoParts.dateKey} • {getPrayerAtmosphereCaption(skyPhase, isAr)}
            </div>
          </div>

          {isSimulating && (
            <button
              type="button"
              onClick={onResetLive}
              className="qt-tap-btn"
              style={{
                padding: "5px 9px",
                borderRadius: 9,
                backgroundColor: `${colors.accentEmerald}20`,
                border: `1px solid ${colors.accentEmerald}66`,
                color: colors.accentEmerald,
                fontSize: 10.8,
                fontWeight: 850,
                whiteSpace: "nowrap",
              }}
            >
              {isAr ? "↺ الوقت الحقيقي" : "↺ Live Now"}
            </button>
          )}
        </div>

        {/* 24-Hour Day/Night Atmospheric Gradient Scrubber Track */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ position: "relative", paddingTop: 4, paddingBottom: 2 }}>
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 9,
                height: 8,
                borderRadius: 999,
                background:
                  "linear-gradient(90deg, #040E2A 0%, #0D2963 18%, #F5A864 25%, #38BDF8 42%, #FBBF24 54%, #F59E0B 66%, #FB7185 73%, #0B255E 80%, #030A20 100%)",
                border: "1px solid rgba(255,255,255,0.18)",
                pointerEvents: "none",
              }}
            />
            {/* Prayer Milestone Tick Marks on the 24h Track */}
            {todaySchedule.slots.map((sl) => {
              const pct =
                (dateToCairoMinutesExact(sl.prayerTime, activeTz) / 1440) * 100;
              return (
                <span
                  key={sl.id}
                  title={`${sl.nameEn}: ${formatCairoTime(sl.prayerTime, false, activeTz)}`}
                  style={{
                    position: "absolute",
                    left: `${pct}%`,
                    top: 7,
                    width: 2,
                    height: 12,
                    borderRadius: 2,
                    backgroundColor: "#FFFDF5",
                    opacity: 0.85,
                    transform: "translateX(-50%)",
                    pointerEvents: "none",
                  }}
                />
              );
            })}
            <input
              type="range"
              dir="ltr"
              min={0}
              max={1439}
              step={1}
              value={Math.floor(currentMinutes)}
              aria-label={isAr ? "منزلق محاكاة ساعات اليوم" : "24-hour day scrubber"}
              onChange={(e) =>
                onSetSimulatedTime(
                  setCairoMinutesOnSameDay(
                    effectiveNow,
                    Number(e.target.value),
                    activeTz
                  )
                )
              }
              style={{
                position: "relative",
                width: "100%",
                margin: 0,
                background: "transparent",
                accentColor: colors.accentGold,
                cursor: "pointer",
                height: 18,
              }}
            />
          </div>
          <div
            dir="ltr"
            className="tnum"
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 9.8,
              fontWeight: 700,
              color: colors.textSubtle,
            }}
          >
            <span>12 AM</span>
            <span>6 AM</span>
            <span>12 PM</span>
            <span>6 PM</span>
            <span>11:59 PM</span>
          </div>
        </div>

        {/* Play / Pause + Step Nudges */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            onClick={onTogglePlay}
            className="qt-tap-btn"
            style={{
              flex: 1,
              minHeight: 36,
              borderRadius: RADIUS.control,
              backgroundColor: isPlaying ? colors.accentGold : colors.accentEmerald,
              color: colors.onAccent,
              fontSize: 12.5,
              fontWeight: FONT_WEIGHT.semibold,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <UiIcon name={isPlaying ? "pause" : "play"} size={14} filled />
            <span>
              {isPlaying
                ? isAr
                  ? "إيقاف مؤقت"
                  : "Pause"
                : isAr
                  ? "تشغيل اليوم"
                  : "Play Day"}
            </span>
          </button>

          {[
            { label: "-15m", delta: -15 },
            { label: "+15m", delta: 15 },
            { label: "+1d", delta: 1440 },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => shiftMinutes(btn.delta)}
              className="qt-tap-btn tnum"
              style={{
                minHeight: 36,
                padding: "0 8px",
                borderRadius: 10,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {/* Fast-Forward Speed Chips */}
        <div
          className="tnum"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 4,
          }}
        >
          {SPEED_OPTIONS.map((sp) => {
            const active = speed === sp;
            return (
              <button
                key={sp}
                type="button"
                onClick={() => onSetSpeed(sp)}
                className="qt-tap-btn"
                style={{
                  padding: "5px 0",
                  borderRadius: 8,
                  backgroundColor: active
                    ? `${colors.accentGold}29`
                    : colors.pillBackground,
                  border: `1px solid ${
                    active ? colors.accentGold : colors.pillBorder
                  }`,
                  color: active ? colors.accentGold : colors.textSubtle,
                  fontSize: 10.6,
                  fontWeight: active ? 900 : 750,
                  textAlign: "center",
                }}
              >
                {sp}x
              </button>
            );
          })}
        </div>

        {/* YouTube Shorts Studio Quick Launch in Simulation Section */}
        {onOpenShortsStudio && (
          <button
            type="button"
            data-testid="sim-open-shorts-studio-btn"
            onClick={onOpenShortsStudio}
            className="qt-tap-btn"
            style={{
              width: "100%",
              minHeight: 38,
              padding: "8px 11px",
              borderRadius: RADIUS.control,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              fontSize: 12.5,
              fontWeight: FONT_WEIGHT.medium,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
            }}
          >
            <UiIcon name="film" size={15} />
            <span>{strings.ui.videoClipsNav}</span>
          </button>
        )}

        {/* Quick First-Time Onboarding Simulation Trigger */}
        {onReplayOnboarding && (
          <button
            type="button"
            data-testid="sim-replay-onboarding-btn"
            onClick={onReplayOnboarding}
            className="qt-tap-btn"
            style={{
              width: "100%",
              minHeight: 36,
              padding: "7px 11px",
              borderRadius: 11,
              backgroundColor: `${colors.accentEmerald}1C`,
              border: `1.2px solid ${colors.accentEmerald}66`,
              color: colors.accentEmerald,
              fontSize: 11.8,
              fontWeight: 850,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <UiIcon name="refresh" size={14} />
            <span>
              {isAr ? "إعادة الإعداد الأولي" : "Replay initial setup"}
            </span>
          </button>
        )}
      </div>

      {/* 3. Scrollable Vertical Interactive Day Timeline (Jump Directly to Any Milestone) */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "10px 12px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 5,
        }}
      >
        <div
          style={{
            fontSize: 10.6,
            fontWeight: 800,
            color: colors.textSubtle,
            paddingInline: 2,
            marginBottom: 2,
          }}
        >
          {isAr
            ? "الخط الزمني لليوم (اضغط للقفز الفوري):"
            : "Day Milestones (tap to jump immediately):"}
        </div>

        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 5 }}>
          {/* Continuous Vertical Timeline Spine */}
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 12,
              bottom: 12,
              insetInlineStart: 11,
              width: 2,
              backgroundColor: colors.cardBorder,
              pointerEvents: "none",
            }}
          />

          {milestones.map((m) => {
            const isCurrent = m.id === activeMilestoneId;
            const isPassed = currentMinutes >= m.minutesOfDay;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSetSimulatedTime(m.instant)}
                className="qt-tap-btn"
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "7px 10px 7px 10px",
                  paddingInlineStart: 28,
                  borderRadius: 12,
                  backgroundColor: isCurrent
                    ? `${m.accent}1F`
                    : "transparent",
                  border: `1px solid ${
                    isCurrent ? `${m.accent}88` : "transparent"
                  }`,
                  textAlign: "start",
                }}
              >
                {/* Timeline Spine Node Dot */}
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    insetInlineStart: isCurrent ? 6 : 7.5,
                    width: isCurrent ? 12 : 9,
                    height: isCurrent ? 12 : 9,
                    borderRadius: "50%",
                    backgroundColor: isCurrent
                      ? m.accent
                      : isPassed
                        ? colors.accentEmerald
                        : colors.pillBackground,
                    border: `2px solid ${
                      isCurrent
                        ? "#FFFFFF"
                        : isPassed
                          ? colors.accentEmerald
                          : colors.pillBorder
                    }`,
                    boxShadow: isCurrent ? `0 0 10px ${m.accent}` : "none",
                  }}
                />

                <div style={{ minWidth: 0, display: "flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      fontSize: 12.1,
                      fontWeight: isCurrent ? 850 : 700,
                      color: isCurrent ? colors.textPrimary : colors.textPrimary,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {isAr ? m.labelAr : m.labelEn}
                  </span>
                  <span
                    className="tnum"
                    style={{
                      fontSize: 9.6,
                      fontWeight: 800,
                      padding: "1px 6px",
                      borderRadius: 999,
                      backgroundColor: `${m.accent}22`,
                      color: m.accent,
                      flexShrink: 0,
                    }}
                  >
                    {isAr ? m.kindLabelAr : m.kindLabelEn}
                  </span>
                </div>

                <span
                  className="tnum"
                  style={{
                    fontSize: 11.4,
                    fontWeight: 800,
                    color: isCurrent ? m.accent : colors.textSubtle,
                    flexShrink: 0,
                  }}
                >
                  {toWesternNumerals(formatCairoTime(m.instant, false, activeTz))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
