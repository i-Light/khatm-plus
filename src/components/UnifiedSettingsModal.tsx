import React, { useEffect, useState } from "react";
import { quranRepo } from "../data/quranRepository";
import type { AppLanguageCode, AppStrings } from "../data/strings";
import {
  APP_THEMES,
  getTajweedRuleSwatches,
  getThemeColors,
  type AppThemeId,
  type ThemeColors,
} from "../data/themes";
import {
  AuthenticBasmalahPreview,
  QuranComTajweedGuideChips,
} from "./QuranComTajweedGuideChips";
import { offlineManager } from "../data/offlineManager";
import {
  formatMegabytes,
  sheikhRecitationService,
  useSheikhRecitationState,
} from "../engine/sheikhRecitationService";
import {
  tilawaEngine,
  useTilawaState,
  type TilawaModelTierId,
} from "../engine/tilawaWebEngine";
import type {
  AppState,
  ComputedDaySchedule,
  KhatmTrackId,
  PrayerId,
  QueuedAlarmItem,
} from "../types";
import type { DualKhatmOverview } from "./UnifiedHomeScreen";
import { localizeLocationLabel } from "../lib/storage";
import {
  PRAYER_CALC_METHODS,
  resolveConcreteCalcMethod,
  resolveNearestWorldCity,
  reverseGeocodeLocationOnline,
  WORLD_CITY_PRESETS,
  type AsrMadhabId,
  type PrayerCalcMethodId,
} from "../lib/worldLocations";
import {
  crossCheckAlAdhanMethod5,
  formatCairoTime,
  PRAYER_META,
  resolvePrayerVolumes,
} from "../lib/prayers";
import { requestNotificationPermissions } from "../lib/notifications";
import { WorldLocationModal } from "./WorldLocationModal";
import {
  BellAlarmIcon,
  CheckCircleIcon,
  OpenMushafIcon,
  PRAYER_VISUALS,
  PaletteSwatchIcon,
  PinLocationIcon,
  SquircleBadge,
  VoiceWaveIcon,
} from "./AppIcons";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { UiIcon, type UiIconName } from "./UiIcons";

interface UnifiedSettingsModalProps {
  state: AppState;
  dualKhatm: DualKhatmOverview;
  onSelectKhatmTrack: (track: KhatmTrackId) => void;
  onUpdatePrayerVolume: (
    track: KhatmTrackId,
    slot: PrayerId | "extra",
    pages: number
  ) => void;
  onApplyVolumeToAllPrayers: (track: KhatmTrackId, pagesEach: number) => void;
  todaySchedule: ComputedDaySchedule;
  queuedAlarms: QueuedAlarmItem[];
  notifPermission: "granted" | "denied" | "prompt" | "unsupported";
  currentTheme: AppThemeId;
  currentLanguage: AppLanguageCode;
  isTajweedEnabled: boolean;
  fontSizeSp: number;
  maxFontSize: number;
  autoScrollSpeed: number;
  voiceFollowEnabled: boolean;
  voiceMistakesEnabled: boolean;
  voiceHighlightOpacity: number;
  voiceVibrateEnabled: boolean;
  voiceVibrateStrength: number;
  strings: AppStrings;
  colors: ThemeColors;
  onThemeSelect: (theme: AppThemeId) => void;
  onLanguageSelect: (lang: AppLanguageCode) => void;
  onTajweedEnabledChange: (enabled: boolean) => void;
  onFontSizeChange: (size: number) => void;
  onAutoScrollSpeedChange: (speed: number) => void;
  onVoiceFollowChange: (enabled: boolean) => void;
  onVoiceMistakesChange: (enabled: boolean) => void;
  onVoiceHighlightOpacityChange: (opacity: number) => void;
  onVoiceVibrateChange: (enabled: boolean) => void;
  onVoiceVibrateStrengthChange: (strength: number) => void;
  onPreviewVibration: (strength: number) => void;
  onUpdateSpacing: (prayer: PrayerId, minutes: number) => void;
  onApplySpacingToAll: (minutes: number) => void;
  onUpdateExtraSlot: (patch: Partial<AppState["extraSlot"]>) => void;
  onUpdateLocation: (loc: AppState["location"]) => void;
  onRefreshNotifPermission: (
    next: "granted" | "denied" | "prompt" | "unsupported"
  ) => void;
  onExportBackupXml: () => void;
  onImportBackupXml: () => void;
  onDismiss: () => void;
}

const SPACING_PRESETS = [15, 20, 25, 30] as const;
const EXTRA_PRESETS = [-90, -60, -45, -30] as const;

// Official 8-rule Quran.com QCF V4 Tajweed Guide is rendered via <QuranComTajweedGuideChips />

const SwitchControl: React.FC<{
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, disabled, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    disabled={disabled}
    onClick={() => !disabled && onChange(!checked)}
    className={`qt-switch ${checked ? "checked" : ""} ${
      disabled ? "disabled" : ""
    }`}
  >
    <span className="qt-switch-thumb" />
  </button>
);

const CircleStepButton: React.FC<{
  label: string;
  colors: ThemeColors;
  onClick: () => void;
}> = ({ label, colors, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="qt-tap-btn"
    style={{
      minWidth: 36,
      height: 36,
      padding: "0 9px",
      borderRadius: 11,
      backgroundColor: colors.pillBackground,
      border: `1px solid ${colors.pillBorder}`,
      color: colors.textPrimary,
      fontSize: 13.5,
      fontWeight: 800,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {label}
  </button>
);

export const UnifiedSettingsModal: React.FC<UnifiedSettingsModalProps> = ({
  state,
  dualKhatm,
  onSelectKhatmTrack,
  onUpdatePrayerVolume,
  onApplyVolumeToAllPrayers,
  todaySchedule,
  queuedAlarms,
  notifPermission,
  currentTheme,
  currentLanguage,
  isTajweedEnabled,
  fontSizeSp,
  maxFontSize,
  autoScrollSpeed,
  voiceFollowEnabled,
  voiceMistakesEnabled,
  voiceHighlightOpacity,
  voiceVibrateEnabled,
  voiceVibrateStrength,
  strings,
  colors,
  onThemeSelect,
  onLanguageSelect,
  onTajweedEnabledChange,
  onFontSizeChange,
  onAutoScrollSpeedChange,
  onVoiceFollowChange,
  onVoiceMistakesChange,
  onVoiceHighlightOpacityChange,
  onVoiceVibrateChange,
  onVoiceVibrateStrengthChange,
  onPreviewVibration,
  onUpdateSpacing,
  onApplySpacingToAll,
  onUpdateExtraSlot,
  onUpdateLocation,
  onRefreshNotifPermission,
  onExportBackupXml,
  onImportBackupXml,
  onDismiss,
}) => {
  const tilawaState = useTilawaState();
  const sheikhSnap = useSheikhRecitationState();
  const [offlineSnap, setOfflineSnap] = useState(() =>
    offlineManager.getState()
  );
  const [selectedModelTier, setSelectedModelTier] =
    useState<TilawaModelTierId>(() => tilawaState.preferredTier ?? "full");
  const [autoNextSurah, setAutoNextSurah] = useState(() =>
    quranRepo.isAutoNextSurahEnabled()
  );
  const [showTajweedGuide, setShowTajweedGuide] = useState(false);
  const [showAlarmQueue, setShowAlarmQueue] = useState(false);
  const [showWorldLocationPicker, setShowWorldLocationPicker] = useState(false);

  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [crossLoading, setCrossLoading] = useState(false);
  const [crossError, setCrossError] = useState<string | null>(null);
  const [crossRows, setCrossRows] = useState<
    Array<{
      prayer: string;
      localTime: string;
      apiTime: string;
      diffMin: number;
    }> | null
  >(null);

  const isAr = strings.isArabic;

  useEffect(() => {
    void tilawaEngine.refreshModelStatus();
    void offlineManager.refreshStatus();
    return offlineManager.subscribe(() =>
      setOfflineSnap(offlineManager.getState())
    );
  }, []);

  useEffect(() => {
    if (tilawaState.preferredTier) {
      setSelectedModelTier(tilawaState.preferredTier);
    }
  }, [tilawaState.preferredTier]);

  const cardStyle: React.CSSProperties = {
    width: "100%",
    borderRadius: 22,
    backgroundColor: colors.cardSurface,
    border: `1px solid ${colors.cardBorder}`,
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 13,
    boxShadow: colors.isDark
      ? "0 8px 24px rgba(0,0,0,0.28)"
      : "0 4px 16px rgba(15,23,42,0.04)",
  };

  const dividerStyle: React.CSSProperties = {
    width: "100%",
    height: 1,
    backgroundColor: colors.cardBorder,
  };

  const pctOpacity = Math.max(
    15,
    Math.min(100, Math.round(voiceHighlightOpacity * 100))
  );
  const pctVib = Math.max(
    15,
    Math.min(100, Math.round(voiceVibrateStrength * 100))
  );

  const handleEnableNotifs = async () => {
    const res = await requestNotificationPermissions();
    onRefreshNotifPermission(res);
  };

  const activeTz = state.location.tz;

  const handleGpsReanchor = () => {
    if (!navigator.geolocation) {
      setGpsStatus(
        isAr ? "خدمة الموقع غير متوفرة" : "Geolocation API unavailable"
      );
      return;
    }
    setGpsStatus(isAr ? "جارٍ تحديد الإحداثيات والمنطقة الزمنية..." : "Acquiring GPS & timezone…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        const nearest = resolveNearestWorldCity(lat, lng);
        const baseLoc: AppState["location"] = {
          lat,
          lng,
          tz: nearest.tz,
          label: nearest.label,
          country: nearest.country,
          calcMethod: state.location.calcMethod ?? "auto",
          asrMadhab: state.location.asrMadhab ?? "shafi",
        };
        onUpdateLocation(baseLoc);
        setGpsStatus(
          isAr
            ? `تم تحديث الموقع إلى ${localizeLocationLabel(baseLoc.label, true, baseLoc.country)} (${baseLoc.tz})`
            : `Updated location to ${localizeLocationLabel(baseLoc.label, false, baseLoc.country)} (${baseLoc.tz})`
        );
        void reverseGeocodeLocationOnline(lat, lng, "en").then((geo) => {
          if (!geo) return;
          onUpdateLocation({
            ...baseLoc,
            label: geo.city,
            country: geo.country ?? baseLoc.country,
          });
          setGpsStatus(
            isAr
              ? `تم التحديد: ${geo.city}${geo.country ? `، ${geo.country}` : ""} (${baseLoc.tz})`
              : `Located: ${geo.city}${geo.country ? `, ${geo.country}` : ""} (${baseLoc.tz})`
          );
        });
      },
      (err) => {
        setGpsStatus(
          isAr
            ? `تعذر تحديد الموقع (${err.message})`
            : `GPS unavailable (${err.message})`
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleCrossCheck = async () => {
    setCrossLoading(true);
    setCrossError(null);
    try {
      const res = await crossCheckAlAdhanMethod5(
        state.location.lat,
        state.location.lng,
        new Date(),
        state.location.tz,
        state.location.calcMethod ?? "auto",
        state.location.asrMadhab ?? "shafi"
      );
      setCrossRows(res.rows);
    } catch (e) {
      setCrossError(
        isAr
          ? "لا يوجد اتصال بالإنترنت — حساب المواقيت الفلكي المحلي يعمل 100% بدون إنترنت في كل العالم."
          : `Offline (${
              e instanceof Error ? e.message : "unreachable"
            }) — local astronomical calculation works 100% offline worldwide.`
      );
    } finally {
      setCrossLoading(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showTajweedGuide) {
        setShowTajweedGuide(false);
        return;
      }
      if (showWorldLocationPicker) {
        setShowWorldLocationPicker(false);
        return;
      }
      onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showTajweedGuide, showWorldLocationPicker, onDismiss]);

  const scrollToSettingsSection = (secId: string) => {
    const el = document.getElementById(secId);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const settingsNavItems: Array<{
    id: string;
    label: string;
    iconName: UiIconName;
  }> = [
    {
      id: "settings-sec-appearance",
      label: isAr ? "المظهر واللغة" : "Theme & language",
      iconName: "palette",
    },
    {
      id: "settings-sec-khatm",
      label: isAr ? "الختمة والأوراد" : "Khatm & daily wird",
      iconName: "book",
    },
    {
      id: "settings-sec-spacing",
      label: isAr ? "تذكير الصلاة" : "Prayer reminders",
      iconName: "bell",
    },
    {
      id: "settings-sec-mushaf",
      label: isAr ? "المصحف والتجويد" : "Mushaf & Tajweed",
      iconName: "type",
    },
    {
      id: "settings-sec-tilawa",
      label: isAr ? "المتابعة الصوتية" : "Voice tracking",
      iconName: "mic",
    },
    {
      id: "settings-sec-location",
      label: isAr ? "الموقع والحفظ دون اتصال" : "Location & offline storage",
      iconName: "globe",
    },
  ];

  return (
    <>
      <div
        className="qt-settings-page"
        dir={isAr ? "rtl" : "ltr"}
        style={{ backgroundColor: colors.background }}
      >
        {/* Sticky Blurred Header */}
        <header
          style={{
            display: "flex",
            justifyContent: "center",
            flexShrink: 0,
            backgroundColor: `${colors.cardSurface}ee`,
            backdropFilter: "blur(14px)",
            borderBottom: `1px solid ${colors.cardBorder}`,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 1260,
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "calc(12px + env(safe-area-inset-top, 0px)) 20px 12px",
            }}
          >
          <button
            type="button"
            onClick={onDismiss}
            className="qt-tap-btn"
            aria-label={strings.settingsBack}
            style={{
              width: 38,
              height: 38,
              borderRadius: RADIUS.control,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <UiIcon name="arrow-back" size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                color: colors.textPrimary,
                fontSize: 18,
                fontWeight: FONT_WEIGHT.semibold,
              }}
            >
              {strings.settingsTitle}
            </div>
            <div style={{ color: colors.textSecondary, fontSize: 12.5 }}>
              {strings.settingsSubtitle}
            </div>
          </div>
          </div>
        </header>

        <div className="qt-settings-body">
          <div className="qt-settings-shell">
            {/* Sticky Desktop Quick-Jump Section Navigation (>= 1120px) */}
            <nav
              className="qt-settings-nav-rail"
              aria-label={isAr ? "أقسام الإعدادات" : "Settings sections"}
            >
              <div
                style={{
                  borderRadius: 18,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  padding: "12px 10px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                }}
              >
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: FONT_WEIGHT.medium,
                    color: colors.textSubtle,
                    padding: "2px 8px 6px",
                  }}
                >
                  {strings.ui.sectionsLabel}
                </div>
                {settingsNavItems.map((nav) => (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => scrollToSettingsSection(nav.id)}
                    className="qt-tap-btn qt-nav-rail-btn"
                    style={{
                      width: "100%",
                      minHeight: 36,
                      borderRadius: RADIUS.control,
                      padding: "0 10px",
                      backgroundColor: "transparent",
                      border: "1px solid transparent",
                      color: colors.textSecondary,
                      fontSize: 13,
                      fontWeight: FONT_WEIGHT.regular,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      textAlign: "start",
                    }}
                  >
                    <UiIcon
                      name={nav.iconName}
                      size={16}
                      box
                      style={{ color: colors.textSubtle }}
                    />
                    <span>{nav.label}</span>
                  </button>
                ))}
              </div>
            </nav>

          <div className="qt-settings-grid">
            {/* ==================== LEFT COLUMN ==================== */}
            <div className="qt-settings-col">
              {/* CARD 1: APPEARANCE & LANGUAGE */}
              <section id="settings-sec-appearance" style={cardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <SquircleBadge
                    color={colors.accentEmerald}
                    size={40}
                    radius={13}
                  >
                    <PaletteSwatchIcon size={20} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>
                      {isAr ? "المظهر واللغة" : "Theme & Language"}
                    </div>
                    <div style={{ fontSize: 12, color: colors.textSubtle }}>
                      {isAr
                        ? "4 سمات مريحة للعين مع دعم كامل للعربية والإنجليزية"
                        : "4 eye-comfort reading surfaces & bilingual RTL/LTR"}
                    </div>
                  </div>
                </div>

                {/* 2x2 Visual Theme Cards */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                  }}
                >
                  {APP_THEMES.map((t) => {
                    const sel = t.id === currentTheme;
                    const tc = getThemeColors(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onThemeSelect(t.id)}
                        className="qt-tap-btn"
                        style={{
                          borderRadius: 14,
                          backgroundColor: sel
                            ? `${colors.accentEmerald}20`
                            : colors.pillBackground,
                          border: `${sel ? "1.5px" : "1px"} solid ${
                            sel ? colors.accentEmerald : colors.pillBorder
                          }`,
                          padding: "11px 11px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          textAlign: "start",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 9,
                            minWidth: 0,
                          }}
                        >
                          <span
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: "50%",
                              backgroundColor: tc.background,
                              border: `2px solid ${
                                sel ? colors.accentEmerald : tc.accentGold
                              }`,
                              boxShadow: "inset 0 0 0 3px " + tc.cardSurface,
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              color: sel
                                ? colors.accentEmerald
                                : colors.textPrimary,
                              fontSize: 12.5,
                              fontWeight: sel ? 800 : 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {isAr ? t.titleArabic : t.titleEnglish}
                          </span>
                        </div>
                        {sel && (
                          <span style={{ color: colors.accentEmerald }}>
                            <CheckCircleIcon size={15} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div style={dividerStyle} />

                {/* Language Segmented Row */}
                <div style={{ display: "flex", gap: 7 }}>
                  {(
                    [
                      ["ar", strings.langArabic],
                      ["en", strings.langEnglish],
                      ["system", strings.langSystem],
                    ] as [AppLanguageCode, string][]
                  ).map(([code, label]) => {
                    const sel = code === currentLanguage;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onLanguageSelect(code)}
                        className="qt-tap-btn"
                        style={{
                          flex: 1,
                          minHeight: 40,
                          borderRadius: 12,
                          backgroundColor: sel
                            ? `${colors.accentEmerald}24`
                            : colors.pillBackground,
                          border: `${sel ? "1.5px" : "1px"} solid ${
                            sel ? colors.accentEmerald : colors.pillBorder
                          }`,
                          color: sel
                            ? colors.accentEmerald
                            : colors.textPrimary,
                          fontSize: 12.5,
                          fontWeight: sel ? 800 : 600,
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* CARD 1B: DUAL KHATM (TILAWA & TADABBUR) PER-PRAYER VOLUME & TIMELINES */}
              <section id="settings-sec-khatm" style={cardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <SquircleBadge
                    color={
                      dualKhatm.activeTrack === "tadabbur"
                        ? colors.accentGold
                        : colors.accentEmerald
                    }
                    size={40}
                    radius={13}
                  >
                    <OpenMushafIcon size={20} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>
                      {isAr
                        ? "ختمة التلاوة وختمة التدبر (حجم الورد لكل صلاة)"
                        : "Khatm Tilawa & Khatm Tadabbur Volumes"}
                    </div>
                    <div style={{ fontSize: 12, color: colors.textSubtle }}>
                      {isAr
                        ? "جدولان مستقلان ومؤشران منفصلان وحجم صفحات خاص لكل صلاة"
                        : "Independent cursors, timelines & per-prayer page expectations"}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                  }}
                >
                  {([
                    {
                      id: "tilawa" as const,
                      title: strings.ui.trackTilawa,
                      accent: colors.accentEmerald,
                      bundle: dualKhatm.tilawa,
                    },
                    {
                      id: "tadabbur" as const,
                      title: strings.ui.trackTadabbur,
                      accent: colors.accentGold,
                      bundle: dualKhatm.tadabbur,
                    },
                  ]).map((tr) => {
                    const sel = dualKhatm.activeTrack === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSelectKhatmTrack(tr.id)}
                        className="qt-tap-btn tnum"
                        style={{
                          borderRadius: 13,
                          padding: "9px 10px",
                          textAlign: "start",
                          backgroundColor: sel
                            ? `${tr.accent}20`
                            : colors.pillBackground,
                          border: `${sel ? "1.5px" : "1px"} solid ${
                            sel ? tr.accent : colors.pillBorder
                          }`,
                          display: "flex",
                          flexDirection: "column",
                          gap: 3,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12.6,
                            fontWeight: 850,
                            color: sel ? tr.accent : colors.textPrimary,
                          }}
                        >
                          {tr.title}
                        </span>
                        <span
                          style={{
                            fontSize: 11.2,
                            color: colors.textSubtle,
                          }}
                        >
                          {isAr
                            ? `ص ${tr.bundle.state.cursorPage}/604 • ${tr.bundle.state.dailyPagesGoal} ص/يوم (~${tr.bundle.stats.daysRemainingForKhatma} يوم)`
                            : `p. ${tr.bundle.state.cursorPage}/604 • ${tr.bundle.state.dailyPagesGoal}p/d (~${tr.bundle.stats.daysRemainingForKhatma}d)`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const activeTr = dualKhatm.activeTrack;
                  const trBundle = dualKhatm[activeTr];
                  const vols = resolvePrayerVolumes(trBundle.state);
                  const trAccent =
                    activeTr === "tadabbur"
                      ? colors.accentGold
                      : colors.accentEmerald;
                  const presets =
                    activeTr === "tadabbur"
                      ? [1, 2, 3]
                      : [1, 2, 4, 8];
                  return (
                    <>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 750 }}>
                          {isAr
                            ? "تعيين موحّد للصلوات الخمس:"
                            : "Set all 5 prayers:"}
                        </span>
                        <div style={{ display: "flex", gap: 5 }}>
                          {presets.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() =>
                                onApplyVolumeToAllPrayers(activeTr, p)
                              }
                              className="qt-tap-btn tnum"
                              style={{
                                padding: "4px 9px",
                                borderRadius: 999,
                                backgroundColor: `${trAccent}1c`,
                                border: `1px solid ${trAccent}66`,
                                color: trAccent,
                                fontSize: 11.4,
                                fontWeight: 800,
                              }}
                            >
                              {p} {isAr ? "ص" : "p"}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
                        {PRAYER_META.map((pm) => {
                          const v = vols[pm.id] ?? 1;
                          return (
                            <div
                              key={pm.id}
                              className="tnum"
                              style={{
                                borderRadius: 12,
                                padding: "7px 10px",
                                backgroundColor: colors.pillBackground,
                                border: `1px solid ${colors.pillBorder}`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                              }}
                            >
                              <span style={{ fontSize: 13, fontWeight: 800 }}>
                                {isAr ? pm.nameAr : pm.nameEn}
                              </span>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 7,
                                }}
                              >
                                <CircleStepButton
                                  label="−"
                                  colors={colors}
                                  onClick={() =>
                                    onUpdatePrayerVolume(
                                      activeTr,
                                      pm.id,
                                      Math.max(0, v - 1)
                                    )
                                  }
                                />
                                <span
                                  style={{
                                    minWidth: 52,
                                    textAlign: "center",
                                    fontSize: 12.8,
                                    fontWeight: 850,
                                    color: v === 0 ? colors.textSubtle : trAccent,
                                  }}
                                >
                                  {v} {isAr ? "صفحات" : "pages"}
                                </span>
                                <CircleStepButton
                                  label="+"
                                  colors={colors}
                                  onClick={() =>
                                    onUpdatePrayerVolume(
                                      activeTr,
                                      pm.id,
                                      Math.min(25, v + 1)
                                    )
                                  }
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </section>

              {/* CARD 2: POST-PRAYER SPACING & 48H ALARMS */}
              <section id="settings-sec-spacing" style={cardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <SquircleBadge
                    color={colors.accentGold}
                    size={40}
                    radius={13}
                  >
                    <BellAlarmIcon size={20} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>
                      {isAr
                        ? "مواعيد تذكير الورد بعد الصلاة"
                        : "Wird Reminder Times"}
                    </div>
                    <div style={{ fontSize: 12, color: colors.textSubtle }}>
                      {isAr
                        ? "موعد التنبيه لكل صلاة"
                        : "Reminder timing for each prayer"}
                    </div>
                  </div>
                </div>

                {/* Quick Apply-to-All Bar */}
                <div
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    padding: "9px 11px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700 }}>
                    {isAr ? "تطبيق على الصلوات الخمس:" : "Apply to all 5:"}
                  </span>
                  <div style={{ display: "flex", gap: 5 }}>
                    {SPACING_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onApplySpacingToAll(p)}
                        className="qt-tap-btn tnum"
                        style={{
                          padding: "5px 10px",
                          borderRadius: 999,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          fontSize: 11.5,
                          fontWeight: 750,
                          color: colors.accentGold,
                        }}
                      >
                        +{strings.formatNumber(p)}
                        {isAr ? "د" : "m"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5 Prayers Individual Spacing Rows with Colored Icons */}
                {PRAYER_META.map((meta) => {
                  const slot = todaySchedule.slots.find(
                    (s) => s.id === meta.id
                  )!;
                  const vis = PRAYER_VISUALS[meta.id];
                  const minVal = state.spacingMin[meta.id];

                  return (
                    <div
                      key={meta.id}
                      style={{
                        borderRadius: 16,
                        backgroundColor: `${colors.pillBackground}88`,
                        border: `1px solid ${colors.pillBorder}`,
                        padding: "11px 12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 9,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 9,
                          }}
                        >
                          <SquircleBadge
                            color={vis.accent}
                            size={34}
                            radius={10}
                          >
                            {vis.renderIcon(18)}
                          </SquircleBadge>
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 800 }}>
                              {isAr ? meta.nameAr : meta.nameEn}
                            </div>
                            <div
                              className="tnum"
                              style={{
                                fontSize: 11.5,
                                color: colors.textSubtle,
                              }}
                            >
                              {formatCairoTime(slot.prayerTime, false, activeTz)} →{" "}
                              <strong style={{ color: colors.accentEmerald }}>
                                {formatCairoTime(slot.readingTime, false, activeTz)}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <span
                          className="tnum"
                          style={{
                            padding: "4px 10px",
                            borderRadius: 999,
                            backgroundColor: `${vis.accent}20`,
                            color: vis.accent,
                            fontSize: 12,
                            fontWeight: 800,
                          }}
                        >
                          +{strings.formatNumber(minVal)}{" "}
                          {isAr ? "دقيقة" : "min"}
                        </span>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 6,
                        }}
                      >
                        <div style={{ display: "flex", gap: 5 }}>
                          {([-5, -1, 1, 5] as const).map((delta) => (
                            <CircleStepButton
                              key={delta}
                              label={delta > 0 ? `+${delta}` : `${delta}`}
                              colors={colors}
                              onClick={() =>
                                onUpdateSpacing(
                                  meta.id,
                                  Math.min(180, Math.max(0, minVal + delta))
                                )
                              }
                            />
                          ))}
                        </div>

                        <div style={{ display: "flex", gap: 4 }}>
                          {SPACING_PRESETS.map((pr) => {
                            const active = minVal === pr;
                            return (
                              <button
                                key={pr}
                                type="button"
                                onClick={() => onUpdateSpacing(meta.id, pr)}
                                className="tnum"
                                style={{
                                  height: 32,
                                  padding: "0 9px",
                                  borderRadius: 9,
                                  backgroundColor: active
                                    ? colors.accentEmerald
                                    : colors.cardSurface,
                                  border: `1px solid ${
                                    active
                                      ? colors.accentEmerald
                                      : colors.cardBorder
                                  }`,
                                  color: active
                                    ? "#FFFFFF"
                                    : colors.textSubtle,
                                  fontSize: 11.5,
                                  fontWeight: 750,
                                }}
                              >
                                {strings.formatNumber(pr)}
                                {isAr ? "د" : "m"}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div style={dividerStyle} />

                {/* Pre-Fajr Extra Reading Sub-Card */}
                <div
                  style={{
                    borderRadius: 16,
                    backgroundColor: `${PRAYER_VISUALS.extra.accent}12`,
                    border: `1px solid ${PRAYER_VISUALS.extra.accent}44`,
                    padding: "12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 9 }}
                    >
                      <SquircleBadge
                        color={PRAYER_VISUALS.extra.accent}
                        size={34}
                        radius={10}
                      >
                        {PRAYER_VISUALS.extra.renderIcon(18)}
                      </SquircleBadge>
                      <div>
                        <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                          {isAr ? "ورد السحر قبل الفجر" : "Pre-Fajr Extra Wird"}
                        </div>
                        <div
                          className="tnum"
                          style={{ fontSize: 11.5, color: colors.textSubtle }}
                        >
                          {formatCairoTime(todaySchedule.extraSlot.readingTime, false, activeTz)}{" "}
                          ({isAr ? "الفجر" : "Fajr"} {state.extraSlot.offsetMin}
                          {isAr ? " د" : "m"})
                        </div>
                      </div>
                    </div>

                    <SwitchControl
                      checked={state.extraSlot.enabled}
                      onChange={(next) => onUpdateExtraSlot({ enabled: next })}
                      ariaLabel="Toggle Pre-Fajr Extra Wird"
                    />
                  </div>

                  {state.extraSlot.enabled && (
                    <>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 6,
                        }}
                      >
                        <div style={{ display: "flex", gap: 5 }}>
                          {([-5, -1, 1, 5] as const).map((d) => (
                            <CircleStepButton
                              key={d}
                              label={d > 0 ? `+${d}` : `${d}`}
                              colors={colors}
                              onClick={() =>
                                onUpdateExtraSlot({
                                  offsetMin: Math.min(
                                    -5,
                                    Math.max(
                                      -180,
                                      state.extraSlot.offsetMin + d
                                    )
                                  ),
                                })
                              }
                            />
                          ))}
                        </div>
                        <div style={{ display: "flex", gap: 4 }}>
                          {EXTRA_PRESETS.map((p) => {
                            const sel = state.extraSlot.offsetMin === p;
                            return (
                              <button
                                key={p}
                                type="button"
                                onClick={() =>
                                  onUpdateExtraSlot({ offsetMin: p })
                                }
                                className="tnum"
                                style={{
                                  height: 32,
                                  padding: "0 9px",
                                  borderRadius: 9,
                                  backgroundColor: sel
                                    ? PRAYER_VISUALS.extra.accent
                                    : colors.cardSurface,
                                  color: sel ? "#FFFFFF" : colors.textSubtle,
                                  fontSize: 11.5,
                                  fontWeight: 750,
                                }}
                              >
                                {p}
                                {isAr ? "د" : "m"}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: 12.5,
                        }}
                      >
                        <span>
                          {isAr
                            ? "تثبيت مؤشر الختمة (لا يحرك أوراد الصلوات)"
                            : "Lock main 20-page cursor on Extra Wird"}
                        </span>
                        <SwitchControl
                          checked={state.extraSlot.locked}
                          onChange={(next) =>
                            onUpdateExtraSlot({
                              locked: next,
                              cursorLockExplicit: true,
                            })
                          }
                          ariaLabel="Lock extra slot cursor"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* 48-Hour Queued Alarms Inspector */}
                <div
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    padding: "11px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowAlarmQueue((v) => !v)}
                      style={{
                        fontSize: 12.5,
                        fontWeight: 750,
                        color: colors.textPrimary,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span>
                        {isAr
                          ? `تنبيهات الـ 48 ساعة القادمة (${strings.formatNumber(queuedAlarms.length)})`
                          : `48-Hour Alarm Queue (${queuedAlarms.length})`}
                      </span>
                      <UiIcon
                        name={showAlarmQueue ? "chevron-up" : "chevron-down"}
                        size={14}
                      />
                    </button>

                    {notifPermission === "granted" ? (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.accentEmerald,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <UiIcon name="check" size={13} />
                        <span>{isAr ? "مفعّلة" : "Enabled"}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleEnableNotifs}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          backgroundColor: colors.accentEmerald,
                          color: "#FFFFFF",
                          fontSize: 11.5,
                          fontWeight: 750,
                        }}
                      >
                        {isAr ? "تفعيل التنبيهات" : "Allow Alerts"}
                      </button>
                    )}
                  </div>

                  {showAlarmQueue && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                        maxHeight: 160,
                        overflowY: "auto",
                      }}
                    >
                      {queuedAlarms.slice(0, 8).map((a) => (
                        <div
                          key={a.id}
                          className="tnum"
                          style={{
                            fontSize: 11.5,
                            padding: "6px 9px",
                            borderRadius: 9,
                            backgroundColor: colors.cardSurface,
                            display: "flex",
                            justifyContent: "space-between",
                          }}
                        >
                          <span>
                            <strong>{a.slotLabel}</strong> • {a.pagesLabel}
                          </span>
                          <span style={{ color: colors.textSubtle }}>
                            {a.dateKey.slice(5)} {formatCairoTime(a.fireAt, false, activeTz)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* ==================== RIGHT COLUMN ==================== */}
            <div className="qt-settings-col">
              {/* CARD 3: MUSHAF CALLIGRAPHY & 7-RULE TAJWEED */}
              <section id="settings-sec-mushaf" style={cardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <SquircleBadge color="#14B8A6" size={40} radius={13}>
                    <OpenMushafIcon size={20} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>
                      {isAr
                        ? "خط المصحف وأحكام التجويد"
                        : "King Fahd Mushaf & Tajweed"}
                    </div>
                    <div style={{ fontSize: 12, color: colors.textSubtle }}>
                      {isAr
                        ? "604 خطوط مجمع الملك فهد مع تلوين التجويد السباعي"
                        : "604 Madinah Mushaf fonts with 7-rule COLR layers"}
                    </div>
                  </div>
                </div>

                {/* Color-Coded Tajweed vs Standard Monochrome */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                  }}
                >
                  {[
                    {
                      on: true,
                      title: strings.tajweedModeTitle,
                      desc: strings.tajweedModeDesc,
                    },
                    {
                      on: false,
                      title: strings.normalModeTitle,
                      desc: strings.normalModeDesc,
                    },
                  ].map((m) => {
                    const sel = isTajweedEnabled === m.on;
                    return (
                      <button
                        key={String(m.on)}
                        type="button"
                        onClick={() => onTajweedEnabledChange(m.on)}
                        style={{
                          borderRadius: 14,
                          backgroundColor: sel
                            ? `${colors.accentEmerald}20`
                            : colors.pillBackground,
                          border: `${sel ? "1.5px" : "1px"} solid ${
                            sel ? colors.accentEmerald : colors.pillBorder
                          }`,
                          padding: "11px",
                          textAlign: "start",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 800,
                            color: sel
                              ? colors.accentEmerald
                              : colors.textPrimary,
                          }}
                        >
                          {m.title}
                        </span>
                        <span
                          style={{
                            fontSize: 11.5,
                            color: colors.textSubtle,
                            lineHeight: 1.35,
                          }}
                        >
                          {m.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 7-Color Tajweed Guide Trigger */}
                <button
                  type="button"
                  onClick={() => setShowTajweedGuide(true)}
                  className="qt-card-hover"
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.accentEmerald}55`,
                    padding: "11px 13px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      textAlign: "start",
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 750 }}>
                      {strings.tajweedGuideButton}
                    </span>
                    <div style={{ display: "flex", gap: 6 }}>
                      {getTajweedRuleSwatches(currentTheme).map((c, idx) => (
                        <span
                          key={idx}
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            backgroundColor: c,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <span
                    style={{
                      color: colors.accentEmerald,
                      fontSize: 12.5,
                      fontWeight: 800,
                    }}
                  >
                    {strings.viewArrow}
                  </span>
                </button>

                <div style={dividerStyle} />

                {/* Font Size Live Uthmani Preview */}
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 750 }}>
                      {strings.fontSizeTitle}
                    </span>
                    <span
                      className="tnum"
                      style={{
                        fontSize: 13,
                        fontWeight: 800,
                        color: colors.accentEmerald,
                      }}
                    >
                      {strings.fontSizeUnit(Math.round(fontSizeSp))}
                    </span>
                  </div>

                  <AuthenticBasmalahPreview
                    fontSizePx={Math.max(19, Math.min(42, Math.round(fontSizeSp * 0.65)))}
                    isTajweedEnabled={isTajweedEnabled}
                    colors={colors}
                  />

                  <div
                    style={{ display: "flex", alignItems: "center", gap: 10 }}
                  >
                    <CircleStepButton
                      label="−"
                      colors={colors}
                      onClick={() =>
                        onFontSizeChange(Math.max(18, fontSizeSp - 2))
                      }
                    />
                    <input
                      type="range"
                      className="qt-slider"
                      min={18}
                      max={maxFontSize}
                      step={1}
                      value={fontSizeSp}
                      onChange={(e) => onFontSizeChange(Number(e.target.value))}
                    />
                    <CircleStepButton
                      label="+"
                      colors={colors}
                      onClick={() =>
                        onFontSizeChange(Math.min(maxFontSize, fontSizeSp + 2))
                      }
                    />
                  </div>
                </div>

                {/* Auto-Scroll Speed */}
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 750 }}>
                      {strings.autoScrollSpeedTitle}
                    </span>
                    <span
                      className="tnum"
                      style={{
                        fontSize: 13,
                        fontWeight: 800,
                        color: colors.accentEmerald,
                      }}
                    >
                      {autoScrollSpeed}x
                    </span>
                  </div>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 10 }}
                  >
                    <CircleStepButton
                      label="−"
                      colors={colors}
                      onClick={() =>
                        onAutoScrollSpeedChange(
                          Math.max(
                            0.5,
                            Math.round((autoScrollSpeed - 0.25) * 4) / 4
                          )
                        )
                      }
                    />
                    <input
                      type="range"
                      className="qt-slider"
                      min={0.5}
                      max={6.0}
                      step={0.25}
                      value={autoScrollSpeed}
                      onChange={(e) =>
                        onAutoScrollSpeedChange(Number(e.target.value))
                      }
                    />
                    <CircleStepButton
                      label="+"
                      colors={colors}
                      onClick={() =>
                        onAutoScrollSpeedChange(
                          Math.min(
                            6.0,
                            Math.round((autoScrollSpeed + 0.25) * 4) / 4
                          )
                        )
                      }
                    />
                  </div>
                </div>
              </section>

              {/* CARD 4: ON-DEVICE TILAWA AI VOICE RECITATION */}
              <section id="settings-sec-tilawa" style={cardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <SquircleBadge color={colors.accentEmerald} size={40} radius={12}>
                    <VoiceWaveIcon size={18} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: FONT_WEIGHT.semibold }}>
                      {strings.voiceSectionTitle}
                    </div>
                    <div style={{ fontSize: 12.5, color: colors.textSecondary }}>
                      {isAr
                        ? "متابعة القراءة كلمة بكلمة وتنبيهات النطق على جهازك دون اتصال"
                        : "Word-by-word voice tracking and pronunciation notes on your device"}
                    </div>
                  </div>
                </div>

                {/* Audio Source Selector (Solo Mic vs Windows + Mic Discord Halaqah) */}
                <div
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    padding: 11,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: FONT_WEIGHT.semibold,
                      color: colors.textPrimary,
                    }}
                  >
                    {isAr ? "مصدر الصوت" : "Audio source"}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {(
                      [
                        {
                          id: "mic",
                          label: isAr ? "الميكروفون فقط" : "Microphone only",
                          desktopOnly: false,
                        },
                        {
                          id: "mic+system",
                          label: isAr
                            ? "الميكروفون + صوت النظام"
                            : "Mic + system audio",
                          desktopOnly: true,
                        },
                        {
                          id: "system",
                          label: isAr ? "صوت النظام فقط" : "System audio only",
                          desktopOnly: true,
                        },
                      ] as const
                    ).map((srcOpt) => {
                      const disabled =
                        srcOpt.desktopOnly && !tilawaState.systemAudioSupported;
                      const active = tilawaState.audioInputMode === srcOpt.id;
                      return (
                        <button
                          key={srcOpt.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => tilawaEngine.setAudioInputMode(srcOpt.id)}
                          style={{
                            flex: 1,
                            minWidth: 110,
                            padding: "8px 8px",
                            borderRadius: 10,
                            backgroundColor: active
                              ? `${colors.accentEmerald}22`
                              : colors.cardSurface,
                            border: `1px solid ${
                              active ? colors.accentEmerald : colors.cardBorder
                            }`,
                            color: active
                              ? colors.accentEmerald
                              : colors.textSubtle,
                            opacity: disabled ? 0.5 : 1,
                            cursor: disabled ? "not-allowed" : "pointer",
                            fontSize: 11.8,
                            fontWeight: 800,
                          }}
                        >
                          {srcOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Model Tier & Download Box */}
                <div
                  style={{
                    borderRadius: 15,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${
                      tilawaState.isModelDownloaded
                        ? `${colors.accentEmerald}66`
                        : colors.pillBorder
                    }`,
                    padding: 12,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "flex", gap: 6 }}>
                    {(
                      [
                        {
                          id: "full",
                          label: isAr
                            ? "النموذج الكامل • 70 ميجا (أدق)"
                            : "Full model • 70 MB (Higher accuracy)",
                        },
                        {
                          id: "lite",
                          label: isAr
                            ? "النموذج الخفيف • 27 ميجا"
                            : "Compact model • 27 MB",
                        },
                      ] as const
                    ).map((opt) => {
                      const active = selectedModelTier === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={tilawaState.isDownloadingModel}
                          onClick={() => {
                            setSelectedModelTier(opt.id);
                            void tilawaEngine.setPreferredModelTier(opt.id);
                          }}
                          style={{
                            flex: 1,
                            padding: "8px 6px",
                            borderRadius: 10,
                            backgroundColor: active
                              ? `${colors.accentEmerald}22`
                              : colors.cardSurface,
                            border: `1px solid ${
                              active ? colors.accentEmerald : colors.cardBorder
                            }`,
                            color: active
                              ? colors.accentEmerald
                              : colors.textSubtle,
                            fontSize: 12,
                            fontWeight: 750,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {tilawaState.isDownloadingModel ? (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 12,
                          fontWeight: 750,
                        }}
                      >
                        <span>
                          {strings.voiceModelDownloading(
                            Math.round(tilawaState.downloadProgress * 100)
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => tilawaEngine.cancelDownload()}
                          style={{ color: "#EF4444", fontWeight: 800 }}
                        >
                          {isAr ? "إلغاء" : "Cancel"}
                        </button>
                      </div>
                      <div
                        style={{
                          height: 8,
                          borderRadius: 999,
                          backgroundColor: colors.cardSurface,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.round(
                              tilawaState.downloadProgress * 100
                            )}%`,
                            height: "100%",
                            backgroundColor: colors.accentEmerald,
                          }}
                        />
                      </div>
                    </div>
                  ) : tilawaState.cachedTier === selectedModelTier ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.accentEmerald,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <UiIcon name="check" size={14} />
                        <span>
                          {isAr
                            ? `المتابعة الصوتية جاهزة دون اتصال (${
                                tilawaState.cachedTier === "full"
                                  ? "النموذج الكامل"
                                  : "النموذج الخفيف"
                              })`
                            : `Voice tracking ready offline (${
                                tilawaState.cachedTier === "full"
                                  ? "Full"
                                  : "Compact"
                              })`}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => tilawaEngine.deleteModel()}
                        style={{
                          fontSize: 11.5,
                          color: colors.textSubtle,
                          textDecoration: "underline",
                        }}
                      >
                        {isAr ? "إفراغ ذاكرة النموذج" : "Clear Model Cache"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        tilawaEngine.downloadModel(selectedModelTier, (ok) => {
                          if (ok) onVoiceFollowChange(true);
                        })
                      }
                      className="qt-tap-btn"
                      style={{
                        minHeight: 42,
                        borderRadius: 12,
                        backgroundColor: colors.accentEmerald,
                        color: "#FFFFFF",
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    >
                      {selectedModelTier === "lite"
                        ? isAr
                          ? "تحميل النموذج الخفيف (27 ميجا)"
                          : "Download compact model (27 MB)"
                        : isAr
                          ? "تحميل النموذج الكامل (70 ميجا)"
                          : "Download full model (70 MB)"}
                    </button>
                  )}

                  {tilawaState.downloadError && (
                    <div style={{ fontSize: 11.5, color: "#F87171" }}>
                      {tilawaState.downloadError === "NO_INTERNET"
                        ? strings.voiceNoInternetError
                        : tilawaState.downloadError}
                    </div>
                  )}
                </div>

                {/* Voice Follow Toggles */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 750 }}>
                      {strings.voiceFollowTitle}
                    </div>
                    <div style={{ fontSize: 11.5, color: colors.textSubtle }}>
                      {strings.voiceFollowDesc}
                    </div>
                  </div>
                  <SwitchControl
                    checked={voiceFollowEnabled}
                    disabled={!tilawaState.isModelDownloaded && tilawaState.cachedTier === null}
                    onChange={onVoiceFollowChange}
                    ariaLabel={strings.voiceFollowTitle}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 750 }}>
                      {isAr
                        ? "الانتقال التلقائي للسورة التالية"
                        : "Auto-advance to next Surah"}
                    </div>
                    <div style={{ fontSize: 11.5, color: colors.textSubtle }}>
                      {isAr
                        ? "ينتقل بعد 1.5 ثانية من آخر كلمة مع استمرار التتبع"
                        : "Moves to next Surah 1.5s after final word"}
                    </div>
                  </div>
                  <SwitchControl
                    checked={autoNextSurah}
                    onChange={(next) => {
                      setAutoNextSurah(next);
                      quranRepo.saveAutoNextSurahEnabled(next);
                    }}
                    ariaLabel="Auto-advance next surah"
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 750 }}>
                      {strings.voiceMistakesTitle}
                    </div>
                    <div style={{ fontSize: 11.5, color: colors.textSubtle }}>
                      {strings.voiceMistakesDesc}
                    </div>
                  </div>
                  <SwitchControl
                    checked={voiceMistakesEnabled}
                    disabled={
                      !tilawaState.isModelDownloaded || !voiceFollowEnabled
                    }
                    onChange={onVoiceMistakesChange}
                    ariaLabel={strings.voiceMistakesTitle}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: FONT_WEIGHT.semibold,
                      }}
                    >
                      {isAr
                        ? "ملاحظات أحكام التجويد ومخارج الحروف"
                        : "Tajweed & pronunciation notes"}
                    </div>
                    <div style={{ fontSize: 11.5, color: colors.textSubtle }}>
                      {isAr
                        ? "يفحص الحركات والشدّة والمد الواجب والغنّة والتفخيم والقلقلة لكل كلمة"
                        : "Verifies harakat, shadda, obligatory madd, ghunna, tafkheem & qalqalah"}
                    </div>
                  </div>
                  <SwitchControl
                    checked={tilawaState.tajweedMistakesEnabled}
                    disabled={!voiceMistakesEnabled}
                    onChange={(next) => {
                      tilawaEngine.setTajweedMistakesEnabled(next);
                      quranRepo.saveVoiceTajweedEnabled(next);
                    }}
                    ariaLabel={
                      isAr
                        ? "تصحيح أحكام التجويد ومخارج الحروف"
                        : "Tajweed & Pronunciation Detection"
                    }
                  />
                </div>

                {/* Highlight Opacity + Vibration Sliders */}
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 12.5,
                      fontWeight: 700,
                    }}
                  >
                    <span>
                      {isAr
                        ? "وضوح تظليل الكلمة النشطة"
                        : "Active Word Highlight Opacity"}
                    </span>
                    <span
                      className="tnum"
                      style={{ color: colors.accentEmerald }}
                    >
                      {pctOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="qt-slider"
                    min={15}
                    max={100}
                    value={pctOpacity}
                    onChange={(e) =>
                      onVoiceHighlightOpacityChange(Number(e.target.value) / 100)
                    }
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700 }}>
                    {isAr
                      ? `اهتزاز التنبيه عند الخطأ (${pctVib}%)`
                      : `Haptic Mistake Vibration (${pctVib}%)`}
                  </span>
                  <SwitchControl
                    checked={voiceVibrateEnabled}
                    disabled={
                      !tilawaState.isModelDownloaded || !voiceMistakesEnabled
                    }
                    onChange={(next) => {
                      onVoiceVibrateChange(next);
                      if (next) onPreviewVibration(voiceVibrateStrength);
                    }}
                    ariaLabel="Haptic vibration"
                  />
                </div>
                {voiceVibrateEnabled && (
                  <input
                    type="range"
                    className="qt-slider"
                    min={15}
                    max={100}
                    value={pctVib}
                    onChange={(e) => {
                      const s = Number(e.target.value) / 100;
                      onVoiceVibrateStrengthChange(s);
                      onPreviewVibration(s);
                    }}
                  />
                )}
              </section>

              {/* CARD 5: LOCATION, PRAYER TIMING VERIFICATION, OFFLINE CACHE & BACKUP */}
              <section id="settings-sec-location" style={cardStyle}>
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <SquircleBadge color="#38BDF8" size={40} radius={13}>
                    <PinLocationIcon size={19} />
                  </SquircleBadge>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>
                      {isAr
                        ? "الموقع، مواقيت الصلاة، والعمل بدون إنترنت"
                        : "Location, Prayer Timings & Offline Cache"}
                    </div>
                    <div
                      className="tnum"
                      style={{ fontSize: 12, color: colors.textSubtle }}
                    >
                      {localizeLocationLabel(
                        state.location.label,
                        isAr,
                        state.location.country
                      )}
                      {state.location.country
                        ? ` • ${state.location.country}`
                        : ""}{" "}
                      • {state.location.tz}
                    </div>
                  </div>
                </div>

                {/* Featured Global Cities + Full World Search Modal Trigger */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {[
                    "makkah",
                    "madinah",
                    "cairo",
                    "london",
                    "new_york",
                    "istanbul",
                    "dubai",
                    "jakarta",
                    "karachi",
                    "toronto",
                    "paris",
                    "sydney",
                  ].map((cid) => {
                    const city = WORLD_CITY_PRESETS.find((c) => c.id === cid);
                    if (!city) return null;
                    const active =
                      state.location.label.toLowerCase() ===
                        city.labelEn.toLowerCase() &&
                      state.location.tz === city.tz;
                    return (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => {
                          onUpdateLocation({
                            lat: city.lat,
                            lng: city.lng,
                            tz: city.tz,
                            label: city.labelEn,
                            country: city.countryEn,
                            calcMethod: state.location.calcMethod ?? "auto",
                            asrMadhab: state.location.asrMadhab ?? "shafi",
                          });
                          setGpsStatus(
                            isAr
                              ? `تم اختيار ${city.labelAr} (${city.countryAr})`
                              : `Selected ${city.labelEn} (${city.countryEn})`
                          );
                        }}
                        className="qt-tap-btn"
                        style={{
                          padding: "6px 11px",
                          borderRadius: 999,
                          backgroundColor: active
                            ? `${colors.accentEmerald}22`
                            : colors.pillBackground,
                          border: `1px solid ${
                            active ? colors.accentEmerald : colors.pillBorder
                          }`,
                          color: active
                            ? colors.accentEmerald
                            : colors.textPrimary,
                          fontSize: 11.8,
                          fontWeight: active ? 850 : 700,
                        }}
                      >
                        {isAr ? city.labelAr : city.labelEn}
                      </button>
                    );
                  })}
                </div>

                {/* Calculation Method & Asr School Row */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr auto",
                    gap: 7,
                    alignItems: "center",
                  }}
                >
                  <select
                    value={state.location.calcMethod ?? "auto"}
                    onChange={(e) =>
                      onUpdateLocation({
                        ...state.location,
                        calcMethod: e.target.value as PrayerCalcMethodId,
                      })
                    }
                    aria-label={
                      isAr
                        ? "جهة حساب المواقيت"
                        : "Prayer Calculation Method"
                    }
                    style={{
                      width: "100%",
                      height: 36,
                      borderRadius: 10,
                      padding: "0 10px",
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 11.8,
                      fontWeight: 700,
                    }}
                  >
                    {PRAYER_CALC_METHODS.map((m) => {
                      const autoConcrete =
                        m.id === "auto"
                          ? PRAYER_CALC_METHODS.find(
                              (opt) =>
                                opt.id ===
                                resolveConcreteCalcMethod(
                                  "auto",
                                  state.location.lat,
                                  state.location.lng,
                                  state.location.tz
                                )
                            )
                          : null;
                      const suffix = autoConcrete
                        ? ` (${isAr ? autoConcrete.shortAr : autoConcrete.shortEn})`
                        : "";
                      return (
                        <option key={m.id} value={m.id}>
                          {(isAr ? m.labelAr : m.labelEn) + suffix}
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      const nextMadhab: AsrMadhabId =
                        state.location.asrMadhab === "hanafi"
                          ? "shafi"
                          : "hanafi";
                      onUpdateLocation({
                        ...state.location,
                        asrMadhab: nextMadhab,
                      });
                    }}
                    className="qt-tap-btn"
                    style={{
                      height: 36,
                      padding: "0 11px",
                      borderRadius: 10,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 11.4,
                      fontWeight: 750,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {state.location.asrMadhab === "hanafi"
                      ? isAr
                        ? "العصر: حنفي"
                        : "Asr: Hanafi"
                      : isAr
                        ? "العصر: الجمهور"
                        : "Asr: Standard"}
                  </button>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  <button
                    type="button"
                    onClick={() => setShowWorldLocationPicker(true)}
                    className="qt-tap-btn"
                    style={{
                      padding: "8px 12px",
                      borderRadius: RADIUS.control,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 12.5,
                      fontWeight: FONT_WEIGHT.medium,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <UiIcon name="globe" size={14} />
                    <span>{isAr ? "اختيار مدينة" : "Choose city"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGpsReanchor}
                    className="qt-tap-btn"
                    style={{
                      padding: "8px 12px",
                      borderRadius: RADIUS.control,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      color: colors.textPrimary,
                      fontSize: 12.5,
                      fontWeight: FONT_WEIGHT.medium,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <UiIcon name="pin" size={14} />
                    <span>{isAr ? "تحديد الموقع الحالي" : "Use current location"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={crossLoading}
                    onClick={handleCrossCheck}
                    className="qt-tap-btn"
                    style={{
                      padding: "8px 12px",
                      borderRadius: 11,
                      backgroundColor: `${colors.accentEmerald}1c`,
                      border: `1px solid ${colors.accentEmerald}55`,
                      color: colors.accentEmerald,
                      fontSize: 12,
                      fontWeight: 750,
                    }}
                  >
                    {crossLoading
                      ? "…"
                      : isAr
                        ? "مقارنة مع AlAdhan"
                        : "Verify vs AlAdhan"}
                  </button>
                </div>

                {gpsStatus && (
                  <div
                    style={{
                      fontSize: 12,
                      color: colors.accentEmerald,
                      fontWeight: 700,
                    }}
                  >
                    {gpsStatus}
                  </div>
                )}

                {crossError && (
                  <div style={{ fontSize: 12, color: colors.accentGold }}>
                    {crossError}
                  </div>
                )}

                {crossRows && (
                  <table
                    className="tnum"
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 12,
                    }}
                  >
                    <thead>
                      <tr style={{ color: colors.textSubtle }}>
                        <th style={{ textAlign: "start", padding: "5px" }}>
                          Prayer
                        </th>
                        <th style={{ textAlign: "start", padding: "5px" }}>
                          Local
                        </th>
                        <th style={{ textAlign: "start", padding: "5px" }}>
                          AlAdhan
                        </th>
                        <th style={{ textAlign: "start", padding: "5px" }}>
                          Δ
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {crossRows.map((r) => (
                        <tr key={r.prayer}>
                          <td style={{ padding: "5px", fontWeight: 750 }}>
                            {r.prayer}
                          </td>
                          <td style={{ padding: "5px" }}>{r.localTime}</td>
                          <td style={{ padding: "5px" }}>{r.apiTime}</td>
                          <td
                            style={{
                              padding: "5px",
                              color: colors.accentEmerald,
                              fontWeight: 750,
                            }}
                          >
                            {r.diffMin <= 1 ? "±0–1m" : `${r.diffMin}m`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div style={dividerStyle} />

                {/* Offline Sheikh Recitations Audio Storage Manager */}
                <div
                  className="tnum"
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    padding: "11px 12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12.6, fontWeight: 800 }}>
                      {isAr
                        ? "تلاوات القراء المحفوظة بدون إنترنت"
                        : "Downloaded Sheikh Recitations (Offline Audio)"}
                    </div>
                    <div style={{ fontSize: 11.4, color: colors.textSubtle }}>
                      {isAr
                        ? `${Object.keys(sheikhSnap.downloadedChapters).length} سور محفوظة • ${formatMegabytes(sheikhSnap.totalDownloadedBytes, true)}`
                        : `${Object.keys(sheikhSnap.downloadedChapters).length} Surahs saved • ${formatMegabytes(sheikhSnap.totalDownloadedBytes, false)}`}
                    </div>
                  </div>
                  {Object.keys(sheikhSnap.downloadedChapters).length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void sheikhRecitationService.removeAllDownloads()
                      }
                      className="qt-tap-btn"
                      style={{
                        padding: "5px 11px",
                        borderRadius: 999,
                        backgroundColor: "rgba(239, 68, 68, 0.14)",
                        border: "1px solid rgba(239, 68, 68, 0.45)",
                        color: "#F87171",
                        fontSize: 11.4,
                        fontWeight: 800,
                      }}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <UiIcon name="trash" size={13} />
                        <span>{isAr ? "حذف التلاوات" : "Clear audio"}</span>
                      </span>
                    </button>
                  )}
                </div>

                {/* Offline 604 Mushaf Fonts Pre-Cache + XML Backup */}
                <div
                  style={{
                    borderRadius: 14,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    padding: "11px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 750 }}>
                      {isAr
                        ? "تخزين خطوط المصحف الـ 604 بالكامل بدون إنترنت"
                        : "Pre-cache All 604 Mushaf Page Fonts Offline"}
                    </span>
                    {offlineSnap.isDownloaded ? (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.accentEmerald,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <UiIcon name="check" size={13} />
                        <span>{isAr ? "محفوظ" : "Saved"}</span>
                      </span>
                    ) : offlineSnap.isDownloading ? (
                      <span
                        className="tnum"
                        style={{
                          fontSize: 12,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.accentEmerald,
                        }}
                      >
                        {Math.round(offlineSnap.progress * 100)}%
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="qt-tap-btn"
                        onClick={() => offlineManager.downloadAllForOffline()}
                        style={{
                          padding: "6px 12px",
                          borderRadius: RADIUS.control,
                          backgroundColor: colors.accentEmerald,
                          color: colors.onAccent,
                          fontSize: 12,
                          fontWeight: FONT_WEIGHT.semibold,
                        }}
                      >
                        {isAr ? "حفظ دون اتصال" : "Save offline"}
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    onClick={onExportBackupXml}
                    className="qt-tap-btn"
                    style={{
                      flex: 1,
                      minHeight: 40,
                      borderRadius: RADIUS.control,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      fontSize: 12.5,
                      fontWeight: FONT_WEIGHT.medium,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <UiIcon name="download" size={14} />
                    <span>{isAr ? "تصدير نسخة احتياطية" : "Export backup"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onImportBackupXml}
                    className="qt-tap-btn"
                    style={{
                      flex: 1,
                      minHeight: 40,
                      borderRadius: RADIUS.control,
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
                      fontSize: 12.5,
                      fontWeight: FONT_WEIGHT.medium,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                    }}
                  >
                    <UiIcon name="refresh" size={14} />
                    <span>{isAr ? "استعادة نسخة" : "Restore backup"}</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
          </div>
        </div>
      </div>

      <WorldLocationModal
        isOpen={showWorldLocationPicker}
        location={state.location}
        isArabic={isAr}
        colors={colors}
        onUpdateLocation={onUpdateLocation}
        onClose={() => setShowWorldLocationPicker(false)}
      />

      {/* Official 8-Rule Quran.com QCF V4 Tajweed Color Guide Modal */}
      {showTajweedGuide && (
        <div
          className="qt-modal-backdrop"
          onClick={() => setShowTajweedGuide(false)}
        >
          <div
            dir={isAr ? "rtl" : "ltr"}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 500,
              maxHeight: "86dvh",
              overflowY: "auto",
              borderRadius: 24,
              backgroundColor: colors.cardSurface,
              border: `1px solid ${colors.cardBorder}`,
              padding: 18,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div>
                <strong style={{ fontSize: 17 }}>
                  {strings.tajweedGuideButton}
                </strong>
                <div style={{ fontSize: 11.5, color: colors.textSubtle, marginTop: 2 }}>
                  {strings.tajweedGuideSubheader}
                </div>
              </div>
              <button
                type="button"
                className="qt-tap-btn"
                aria-label={strings.closeGuideButton}
                onClick={() => setShowTajweedGuide(false)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSecondary,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <UiIcon name="close" size={15} />
              </button>
            </div>

            <QuranComTajweedGuideChips
              variant="detailed"
              isArabic={isAr}
              colors={colors}
            />
          </div>
        </div>
      )}
    </>
  );
};
