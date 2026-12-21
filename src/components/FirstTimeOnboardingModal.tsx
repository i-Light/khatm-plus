import React, { useEffect, useMemo, useState } from "react";
import { useViewportTier } from "../lib/useViewportTier";
import {
  offlineManager,
  useOfflineState,
} from "../data/offlineManager";
import {
  toWesternNumerals,
  type AppLanguageCode,
  type AppStrings,
} from "../data/strings";
import {
  DEFAULT_TAFSIR_EDITIONS,
  studyRepo,
} from "../data/studyRepository";
import {
  APP_THEMES,
  getThemeColors,
  type AppThemeId,
  type ThemeColors,
} from "../data/themes";
import {
  useWordAudioState,
  wordAudioService,
} from "../engine/wordAudioService";
import {
  computeKhatmPaceReflection,
  distributeDailyPagesToPrayers,
  resolveWordAudioPagesForScope,
  TAFSIR_EDITION_SIZE_LABELS,
  type WordAudioOfflineScope,
} from "../lib/onboarding";
import {
  formatCairoTime,
  PRAYER_META,
  resolvePrayerVolumes,
} from "../lib/prayers";
import {
  localizeWorldLocationLabel,
  PRAYER_CALC_METHODS,
  resolveConcreteCalcMethod,
  resolveNearestWorldCity,
  reverseGeocodeLocationOnline,
  searchWorldCities,
  WORLD_CITY_PRESETS,
} from "../lib/worldLocations";
import { FONT_WEIGHT, MOTION, RADIUS } from "../styles/tokens";
import type { AppState, ComputedDaySchedule, PrayerId } from "../types";
import { CheckCircleIcon, PinLocationIcon } from "./AppIcons";
import { AnimatedCollapse, RollingNumber } from "./MotionPrimitives";
import { OnboardingSacredIllustration } from "./OnboardingIllustrations";
import { AuthenticBasmalahPreview } from "./QuranComTajweedGuideChips";
import { UiIcon } from "./UiIcons";

export interface FirstTimeOnboardingModalProps {
  isOpen: boolean;
  state: AppState;
  todaySchedule: ComputedDaySchedule;
  effectiveNow: Date;
  currentLanguage: AppLanguageCode;
  currentTheme: AppThemeId;
  isTajweedEnabled: boolean;
  fontSizeSp: number;
  maxFontSize: number;
  strings: AppStrings;
  colors: ThemeColors;
  onLanguageSelect: (lang: AppLanguageCode) => void;
  onThemeSelect: (theme: AppThemeId) => void;
  onFontSizeChange: (size: number) => void;
  onUpdateLocation: (location: AppState["location"]) => void;
  onUpdatePrayerVolume: (prayer: PrayerId, pages: number) => void;
  onApplyVolumeToAllPrayers: (pagesEach: number) => void;
  onApplyPrayerMap: (map: Record<PrayerId, number>) => void;
  onComplete: () => void;
}

const TOTAL_STEPS = 4;

const CheckboxIndicator: React.FC<{
  checked: boolean;
  colors: ThemeColors;
}> = ({ checked, colors }) => (
  <span
    aria-hidden="true"
    style={{
      width: 18,
      height: 18,
      borderRadius: RADIUS.tag,
      backgroundColor: checked ? colors.accentEmerald : "transparent",
      border: `1.5px solid ${checked ? colors.accentEmerald : colors.pillBorder}`,
      color: checked ? colors.onAccent : "transparent",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      transition: MOTION.transitionColors,
    }}
  >
    {checked && <UiIcon name="check" size={12} strokeWidth={2.2} />}
  </span>
);

export const FirstTimeOnboardingModal: React.FC<
  FirstTimeOnboardingModalProps
> = ({
  isOpen,
  state,
  todaySchedule,
  effectiveNow,
  currentLanguage,
  currentTheme,
  isTajweedEnabled,
  fontSizeSp,
  maxFontSize,
  strings,
  colors,
  onLanguageSelect,
  onThemeSelect,
  onFontSizeChange,
  onUpdateLocation,
  onUpdatePrayerVolume,
  onApplyVolumeToAllPrayers,
  onApplyPrayerMap,
  onComplete,
}) => {
  const isAr = strings.isArabic;
  const { width: viewportWidth } = useViewportTier();
  const isWideOnboarding = viewportWidth >= 880;
  const offlineState = useOfflineState();
  const wordAudioState = useWordAudioState();

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);

  // Step 2: Location search & GPS state
  const [cityQuery, setCityQuery] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);
  const [locationFeedback, setLocationFeedback] = useState<string | null>(null);

  // Step 3: Per-prayer customization drawer toggle
  const [showPerPrayerCustom, setShowPerPrayerCustom] = useState(false);

  // Step 4: Offline modular pack selection
  const [wantQuranText, setWantQuranText] = useState(true);
  const [wantMushafFonts, setWantMushafFonts] = useState(false);
  const [selectedTafsirIds, setSelectedTafsirIds] = useState<string[]>(() => {
    const cached = offlineManager.getState().cachedTafsirIds;
    if (cached.length > 0) return cached;
    return isAr ? ["ar-mukhtasar"] : ["en-mukhtasar", "en-saheeh"];
  });
  const [hasEditedTafsirSelection, setHasEditedTafsirSelection] =
    useState(false);
  const [wantWordAudio, setWantWordAudio] = useState(false);
  const [wordAudioScope, setWordAudioScope] =
    useState<WordAudioOfflineScope>("upcoming20");
  const [downloadPhaseNote, setDownloadPhaseNote] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (isOpen) {
      setStep(0);
      setCityQuery("");
      setLocationFeedback(null);
      setDownloadPhaseNote(null);
      void offlineManager.refreshStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (hasEditedTafsirSelection) return;
    if (offlineState.cachedTafsirIds.length > 0) return;
    setSelectedTafsirIds(
      isAr ? ["ar-mukhtasar"] : ["en-mukhtasar", "en-saheeh"]
    );
  }, [isAr, hasEditedTafsirSelection, offlineState.cachedTafsirIds.length]);

  const prayerVolumes = useMemo(() => resolvePrayerVolumes(state), [state]);

  const paceReflection = useMemo(
    () =>
      computeKhatmPaceReflection(
        prayerVolumes,
        effectiveNow,
        state.location.tz,
        isAr
      ),
    [prayerVolumes, effectiveNow, state.location.tz, isAr]
  );

  const matchingCities = useMemo(
    () => searchWorldCities(cityQuery).slice(0, 12),
    [cityQuery]
  );

  const orderedTafsirEditions = useMemo(() => {
    const primaryLang = isAr ? "ar" : "en";
    return [
      ...DEFAULT_TAFSIR_EDITIONS.filter((e) => e.lang === primaryLang),
      ...DEFAULT_TAFSIR_EDITIONS.filter((e) => e.lang !== primaryLang),
    ];
  }, [isAr]);

  const activeCalcMethod = useMemo(() => {
    const concrete = resolveConcreteCalcMethod(
      state.location.calcMethod,
      state.location.lat,
      state.location.lng,
      state.location.tz
    );
    return PRAYER_CALC_METHODS.find((m) => m.id === concrete);
  }, [state.location]);

  if (!isOpen) return null;

  const isAnyDownloading =
    offlineState.isDownloading || wordAudioState.isPrecaching;

  const syncPreferredTafsirFromSelection = (ids: string[]) => {
    if (ids.length === 0) return;
    const arPick = ids.find(
      (id) => DEFAULT_TAFSIR_EDITIONS.find((e) => e.id === id)?.lang === "ar"
    );
    const enPick = ids.find(
      (id) => DEFAULT_TAFSIR_EDITIONS.find((e) => e.id === id)?.lang === "en"
    );
    if (arPick) studyRepo.savePreferredTafsirEdition(arPick, true);
    if (enPick) studyRepo.savePreferredTafsirEdition(enPick, false);
    if (arPick && enPick) {
      studyRepo.saveTafsirLangFilter("all");
    } else if (arPick) {
      studyRepo.saveTafsirLangFilter("ar");
    } else if (enPick) {
      studyRepo.saveTafsirLangFilter("en");
    }
  };

  const toggleTafsirEdition = (id: string) => {
    setHasEditedTafsirSelection(true);
    setSelectedTafsirIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      syncPreferredTafsirFromSelection(next);
      return next;
    });
  };

  const handleDetectGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationFeedback(
        isAr
          ? "تحديد الموقع غير متاح في هذا المتصفح — اختر مدينتك من القائمة"
          : "Geolocation is unavailable in this browser — pick your city below"
      );
      return;
    }
    setGpsLoading(true);
    setLocationFeedback(
      isAr ? "جارٍ تحديد موقعك..." : "Detecting your location..."
    );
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
        setGpsLoading(false);
        setLocationFeedback(
          isAr
            ? `تم التحديد: ${localizeWorldLocationLabel(
                baseLoc.label,
                true,
                baseLoc.country
              )}`
            : `Located: ${localizeWorldLocationLabel(
                baseLoc.label,
                false,
                baseLoc.country
              )}`
        );

        void reverseGeocodeLocationOnline(lat, lng, "en").then((geo) => {
          if (!geo) return;
          onUpdateLocation({
            ...baseLoc,
            label: geo.city,
            country: geo.country ?? baseLoc.country,
          });
          setLocationFeedback(
            isAr
              ? `تم التحديد: ${geo.city}${geo.country ? `، ${geo.country}` : ""}`
              : `Located: ${geo.city}${geo.country ? `, ${geo.country}` : ""}`
          );
        });
      },
      () => {
        setGpsLoading(false);
        setLocationFeedback(
          isAr
            ? "تعذر تحديد الموقع تلقائياً — اختر مدينتك من القائمة"
            : "Could not detect location — select your city below"
        );
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 300_000 }
    );
  };

  const uncachedTafsirIds = selectedTafsirIds.filter(
    (id) => !offlineState.cachedTafsirIds.includes(id)
  );
  const needTextPack = wantQuranText && !offlineState.isQuranTextCached;
  const needFontPack = wantMushafFonts && !offlineState.isDownloaded;
  const hasUncachedSelection =
    needTextPack ||
    needFontPack ||
    uncachedTafsirIds.length > 0 ||
    wantWordAudio;

  const handleDownloadAndFinish = () => {
    syncPreferredTafsirFromSelection(selectedTafsirIds);
    const runPacks = needTextPack || needFontPack || uncachedTafsirIds.length > 0;
    const runAudio = wantWordAudio;
    const audioPages = runAudio
      ? resolveWordAudioPagesForScope(wordAudioScope, state.cursorPage)
      : [];

    onComplete();

    void (async () => {
      let ok = true;
      if (runPacks) {
        ok = await offlineManager.downloadSelectedPacks({
          includeQuranText: needTextPack,
          includeMushafFonts: needFontPack,
          tafsirEditionIds: uncachedTafsirIds,
        });
      }
      if (ok && runAudio && audioPages.length > 0) {
        await wordAudioService.precachePagesWordAudio(audioPages);
      }
    })();
  };

  const combinedProgressPct = (() => {
    if (offlineState.isDownloading) {
      return Math.round(offlineState.progress * 100);
    }
    if (wordAudioState.isPrecaching) {
      return Math.round(wordAudioState.precacheProgress * 100);
    }
    return 0;
  })();

  const roadmapSteps = [
    {
      idx: 0 as const,
      title: strings.ui.onboardingStep1Title,
      sub: strings.ui.onboardingStep1Sub,
    },
    {
      idx: 1 as const,
      title: strings.ui.onboardingStep2Title,
      sub: strings.ui.onboardingStep2Sub,
    },
    {
      idx: 2 as const,
      title: strings.ui.onboardingStep3Title,
      sub: strings.ui.onboardingStep3Sub,
    },
    {
      idx: 3 as const,
      title: strings.ui.onboardingStep4Title,
      sub: strings.ui.onboardingStep4Sub,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="first-time-onboarding-modal"
      dir={isAr ? "rtl" : "ltr"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 130,
        backgroundColor: colors.scrimBackdrop,
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding:
          "max(12px, env(safe-area-inset-top, 0px)) 12px max(12px, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div
        className="qt-sheet-animate"
        style={{
          width: "100%",
          maxWidth: isWideOnboarding ? 940 : 492,
          minHeight: isWideOnboarding ? 540 : undefined,
          maxHeight: isWideOnboarding ? "min(88dvh, 700px)" : "min(92dvh, 736px)",
          borderRadius: RADIUS.panel,
          backgroundColor: colors.cardSurface,
          border: `1px solid ${colors.cardBorder}`,
          boxShadow: colors.isDark
            ? "0 24px 60px rgba(0, 0, 0, 0.72)"
            : "0 20px 48px rgba(24, 21, 18, 0.18)",
          display: "flex",
          flexDirection: isWideOnboarding ? "row" : "column",
          overflow: "hidden",
        }}
      >
        {/* 1. Scenic Visual Stage + Desktop 4-Step Roadmap Rail */}
        <div
          style={{
            position: "relative",
            flexShrink: 0,
            width: isWideOnboarding ? 360 : "100%",
            borderInlineEnd: isWideOnboarding
              ? `1px solid ${colors.cardBorder}`
              : undefined,
            backgroundColor: isWideOnboarding ? colors.deepSurface : undefined,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ position: "relative", flexShrink: 0 }}>
            <OnboardingSacredIllustration
              step={step}
              isDark={colors.isDark}
              cardSurface={colors.cardSurface}
              prayerPages={prayerVolumes}
            />

            <div
              style={{
                position: "absolute",
                top: 12,
                left: 12,
                right: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                zIndex: 2,
              }}
            >
              {/* 4 Tappable Progress Capsules */}
              <div
                className="tnum"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 10px",
                  borderRadius: RADIUS.round,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: FONT_WEIGHT.semibold,
                    color: colors.textSecondary,
                    marginInlineEnd: 2,
                  }}
                >
                  {step + 1}/{TOTAL_STEPS}
                </span>
                {([0, 1, 2, 3] as const).map((idx) => {
                  const active = idx === step;
                  const done = idx < step;
                  return (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`onboarding-step-dot-${idx}`}
                      aria-label={`Step ${idx + 1}`}
                      onClick={() => setStep(idx)}
                      style={{
                        width: active ? 20 : 8,
                        height: 6,
                        padding: 0,
                        borderRadius: RADIUS.round,
                        border: "none",
                        cursor: "pointer",
                        transition: `width 180ms ${MOTION.easeOut}, background-color 180ms ${MOTION.easeOut}`,
                        backgroundColor: active
                          ? colors.accentEmerald
                          : done
                            ? colors.accentGold
                            : colors.pillBorder,
                      }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="onboarding-skip-top-btn"
                onClick={() => {
                  syncPreferredTafsirFromSelection(selectedTafsirIds);
                  onComplete();
                }}
                className="qt-tap-btn"
                style={{
                  padding: "4px 12px",
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textSecondary,
                  fontSize: 12,
                  fontWeight: FONT_WEIGHT.medium,
                }}
              >
                {isAr ? "تخطي" : "Skip"}
              </button>
            </div>
          </div>

          {/* Desktop 4-Step Vertical Roadmap */}
          {isWideOnboarding && (
            <div
              style={{
                flex: 1,
                padding: "16px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {roadmapSteps.map((item) => {
                  const active = step === item.idx;
                  const done = step > item.idx;
                  return (
                    <button
                      key={item.idx}
                      type="button"
                      onClick={() => setStep(item.idx)}
                      className="qt-tap-btn tnum"
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: RADIUS.control,
                        backgroundColor: active
                          ? colors.pillBackground
                          : "transparent",
                        border: `1px solid ${
                          active ? colors.pillBorder : "transparent"
                        }`,
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        textAlign: "start",
                      }}
                    >
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: RADIUS.round,
                          backgroundColor: done
                            ? colors.accentEmerald
                            : active
                              ? colors.cardSurface
                              : colors.pillBackground,
                          border: `1px solid ${
                            done || active
                              ? colors.accentEmerald
                              : colors.pillBorder
                          }`,
                          color: done
                            ? colors.onAccent
                            : active
                              ? colors.accentEmerald
                              : colors.textSubtle,
                          fontSize: 12,
                          fontWeight: FONT_WEIGHT.semibold,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          transition: MOTION.transitionColors,
                        }}
                      >
                        {done ? (
                          <UiIcon name="check" size={13} strokeWidth={2} />
                        ) : (
                          item.idx + 1
                        )}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: active
                              ? FONT_WEIGHT.semibold
                              : FONT_WEIGHT.medium,
                            color: active
                              ? colors.textPrimary
                              : colors.textSecondary,
                          }}
                        >
                          {item.title}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: colors.textSubtle,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                style={{
                  fontSize: 12,
                  color: colors.textSubtle,
                  padding: "8px 12px",
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.cardSurface,
                  border: `1px solid ${colors.cardBorder}`,
                  lineHeight: 1.5,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <UiIcon
                  name="lock"
                  size={15}
                  style={{ color: colors.textSecondary, flexShrink: 0 }}
                />
                <span>
                  {isAr
                    ? "تُحفظ بيانات ختمتك وموقعك على جهازك فقط."
                    : "Your Khatm progress and location stay on your device."}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right / Bottom Interactive Setup Column */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* 2. Scrollable Focused Step Content */}
          <div
            key={step}
            className="qt-view-enter"
            style={{
              flex: 1,
              overflowY: "auto",
              padding: isWideOnboarding ? "24px" : "12px 20px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            {/* ==================== PAGE 1: LANGUAGE & TEXT SIZE ==================== */}
            {step === 0 && (
              <>
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 20,
                      fontWeight: FONT_WEIGHT.semibold,
                      color: colors.textPrimary,
                      lineHeight: 1.35,
                    }}
                  >
                    {strings.ui.onboardingTitle}
                  </h2>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: 14,
                      color: colors.textSecondary,
                      lineHeight: 1.55,
                    }}
                  >
                    {strings.ui.onboardingSubtitle}
                  </p>
                </div>

                {/* Language Choice */}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: FONT_WEIGHT.medium,
                      color: colors.textSecondary,
                    }}
                  >
                    {isAr ? "لغة الواجهة" : "Interface language"}
                  </span>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 8,
                    }}
                  >
                    {(
                      [
                        {
                          code: "ar" as const,
                          label: "العربية",
                          sub: "واجهة عربية",
                          active:
                            currentLanguage === "ar" ||
                            (currentLanguage === "system" && isAr),
                        },
                        {
                          code: "en" as const,
                          label: "English",
                          sub: "English interface",
                          active:
                            currentLanguage === "en" ||
                            (currentLanguage === "system" && !isAr),
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        data-testid={`onboarding-lang-${opt.code}`}
                        onClick={() => onLanguageSelect(opt.code)}
                        className="qt-tap-btn"
                        style={{
                          padding: "12px",
                          borderRadius: RADIUS.card,
                          backgroundColor: opt.active
                            ? `${colors.accentEmerald}14`
                            : colors.pillBackground,
                          border: `1px solid ${
                            opt.active ? colors.accentEmerald : colors.pillBorder
                          }`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          textAlign: "start",
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: FONT_WEIGHT.semibold,
                              color: opt.active
                                ? colors.accentEmerald
                                : colors.textPrimary,
                            }}
                          >
                            {opt.label}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: colors.textSubtle,
                              marginTop: 2,
                            }}
                          >
                            {opt.sub}
                          </div>
                        </div>
                        {opt.active && (
                          <span style={{ color: colors.accentEmerald }}>
                            <CheckCircleIcon size={16} />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mushaf Text Size + Live QCF V4 Tajweed Preview + 4 Reading Surfaces */}
                <div
                  style={{
                    borderRadius: RADIUS.card,
                    padding: "12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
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
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: FONT_WEIGHT.medium,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr ? "حجم خط المصحف" : "Quran text size"}
                      </span>
                      <span
                        className="tnum"
                        style={{
                          fontSize: 12,
                          fontWeight: FONT_WEIGHT.semibold,
                          padding: "2px 8px",
                          borderRadius: RADIUS.tag,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          color: colors.accentEmerald,
                        }}
                      >
                        <RollingNumber value={Math.round(fontSizeSp)} />
                      </span>
                    </div>

                    {/* 4-dot Reading Surface Switcher */}
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      {APP_THEMES.map((t) => {
                        const tc = getThemeColors(t.id);
                        const sel = t.id === currentTheme;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            data-testid={`onboarding-theme-${t.id}`}
                            title={isAr ? t.titleArabic : t.titleEnglish}
                            aria-label={isAr ? t.titleArabic : t.titleEnglish}
                            onClick={() => onThemeSelect(t.id)}
                            className="qt-tap-btn"
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: RADIUS.round,
                              padding: 0,
                              backgroundColor: tc.background,
                              border: `1.5px solid ${
                                sel ? colors.accentEmerald : tc.pillBorder
                              }`,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <AuthenticBasmalahPreview
                    fontSizePx={Math.max(
                      18,
                      Math.min(44, Math.round(fontSizeSp * 0.72))
                    )}
                    isTajweedEnabled={isTajweedEnabled}
                    colors={colors}
                    surfaceColor={colors.background}
                  />

                  {/* Slider + Step Buttons */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button
                      type="button"
                      data-testid="onboarding-font-dec"
                      onClick={() =>
                        onFontSizeChange(Math.max(18, Math.round(fontSizeSp) - 2))
                      }
                      className="qt-tap-btn"
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: RADIUS.control,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.textPrimary,
                        fontSize: 16,
                        fontWeight: FONT_WEIGHT.semibold,
                        flexShrink: 0,
                      }}
                    >
                      −
                    </button>
                    <input
                      type="range"
                      dir="ltr"
                      data-testid="onboarding-font-slider"
                      className="qt-slider"
                      min={18}
                      max={Math.min(maxFontSize, 56)}
                      step={1}
                      value={Math.min(Math.round(fontSizeSp), 56)}
                      onChange={(e) => onFontSizeChange(Number(e.target.value))}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      data-testid="onboarding-font-inc"
                      onClick={() =>
                        onFontSizeChange(
                          Math.min(maxFontSize, Math.round(fontSizeSp) + 2)
                        )
                      }
                      className="qt-tap-btn"
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: RADIUS.control,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.textPrimary,
                        fontSize: 16,
                        fontWeight: FONT_WEIGHT.semibold,
                        flexShrink: 0,
                      }}
                    >
                      +
                    </button>
                  </div>

                  {/* Quick Preset Size Chips */}
                  <div
                    className="tnum"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4, 1fr)",
                      gap: 8,
                    }}
                  >
                    {[
                      { sz: 24, label: strings.ui.fontSmall },
                      { sz: 30, label: strings.ui.fontMedium },
                      { sz: 38, label: strings.ui.fontLarge },
                      { sz: 46, label: strings.ui.fontXLarge },
                    ].map((p) => {
                      const active = Math.abs(Math.round(fontSizeSp) - p.sz) <= 2;
                      return (
                        <button
                          key={p.sz}
                          type="button"
                          onClick={() =>
                            onFontSizeChange(Math.min(maxFontSize, p.sz))
                          }
                          className="qt-tap-btn"
                          style={{
                            padding: "6px 4px",
                            borderRadius: RADIUS.control,
                            backgroundColor: active
                              ? `${colors.accentEmerald}14`
                              : colors.cardSurface,
                            border: `1px solid ${
                              active ? colors.accentEmerald : colors.cardBorder
                            }`,
                            color: active
                              ? colors.accentEmerald
                              : colors.textSecondary,
                            fontSize: 12,
                            fontWeight: active
                              ? FONT_WEIGHT.semibold
                              : FONT_WEIGHT.regular,
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* ==================== PAGE 2: LOCATION & PRAYER SCHEDULE ==================== */}
            {step === 1 && (
              <>
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 20,
                      fontWeight: FONT_WEIGHT.semibold,
                      color: colors.textPrimary,
                      lineHeight: 1.35,
                    }}
                  >
                    {isAr ? "مواقيت الصلاة لمدينتك" : "Local prayer times"}
                  </h2>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: 14,
                      color: colors.textSecondary,
                      lineHeight: 1.55,
                    }}
                  >
                    {isAr
                      ? "تُحسب مواقيت الصلاة محلياً على جهازك ليرتبط كل ورد بصلاته."
                      : "Prayer times are calculated on your device to match your daily Wird."}
                  </p>
                </div>

                {/* Active City + Live 5-Prayer Preview Card */}
                <div
                  style={{
                    borderRadius: RADIUS.card,
                    padding: "12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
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
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          color: colors.accentEmerald,
                          display: "inline-flex",
                        }}
                      >
                        <PinLocationIcon size={16} />
                      </span>
                      <strong
                        data-testid="onboarding-active-city"
                        style={{
                          fontSize: 14,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.textPrimary,
                        }}
                      >
                        {localizeWorldLocationLabel(
                          state.location.label,
                          isAr,
                          state.location.country
                        )}
                      </strong>
                      {state.location.country && (
                        <span
                          style={{
                            fontSize: 12,
                            color: colors.textSubtle,
                          }}
                        >
                          •{" "}
                          {isAr
                            ? (WORLD_CITY_PRESETS.find(
                                (c) =>
                                  c.countryEn.toLowerCase() ===
                                  state.location.country?.toLowerCase()
                              )?.countryAr ?? state.location.country)
                            : state.location.country}
                        </span>
                      )}
                    </div>

                    {activeCalcMethod && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: FONT_WEIGHT.medium,
                          padding: "2px 8px",
                          borderRadius: RADIUS.tag,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          color: colors.textSecondary,
                        }}
                      >
                        {isAr
                          ? activeCalcMethod.shortAr
                          : activeCalcMethod.shortEn}
                      </span>
                    )}
                  </div>

                  {/* Today's 5 Prayer Times Mini Strip */}
                  <div
                    className="tnum"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(5, 1fr)",
                      gap: 6,
                    }}
                  >
                    {todaySchedule.slots.map((sl) => (
                      <div
                        key={sl.id}
                        style={{
                          borderRadius: RADIUS.control,
                          padding: "6px 4px",
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: FONT_WEIGHT.regular,
                            color: colors.textSubtle,
                          }}
                        >
                          {isAr ? sl.nameAr : sl.nameEn}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            fontWeight: FONT_WEIGHT.semibold,
                            color: colors.textPrimary,
                            marginTop: 2,
                          }}
                        >
                          {toWesternNumerals(
                            formatCairoTime(
                              sl.prayerTime,
                              false,
                              state.location.tz
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* GPS Button + Quick City Search */}
                <button
                  type="button"
                  data-testid="onboarding-gps-btn"
                  disabled={gpsLoading}
                  onClick={handleDetectGps}
                  className="qt-tap-btn"
                  style={{
                    minHeight: 40,
                    borderRadius: RADIUS.control,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.accentEmerald,
                    fontSize: 13,
                    fontWeight: FONT_WEIGHT.medium,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  <UiIcon name="pin" size={16} />
                  <span>
                    {gpsLoading
                      ? isAr
                        ? "جارٍ التحديد..."
                        : "Locating..."
                      : isAr
                        ? "تحديد موقعي الحالي"
                        : "Use current location"}
                  </span>
                </button>

                {locationFeedback && (
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: FONT_WEIGHT.medium,
                      color: colors.accentEmerald,
                    }}
                  >
                    {locationFeedback}
                  </div>
                )}

                <input
                  type="search"
                  data-testid="onboarding-city-search"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? "ابحث عن مدينة (القاهرة، مكة، الرياض...)"
                      : "Search city (Cairo, Makkah, London...)"
                  }
                  style={{
                    width: "100%",
                    minHeight: 38,
                    borderRadius: RADIUS.control,
                    padding: "0 12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textPrimary,
                    fontSize: 13,
                  }}
                />

                <div
                  style={{
                    maxHeight: 136,
                    overflowY: "auto",
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 6,
                  }}
                >
                  {matchingCities.map((city) => {
                    const selected =
                      state.location.label.toLowerCase() ===
                        city.labelEn.toLowerCase() &&
                      state.location.tz === city.tz;
                    return (
                      <button
                        key={city.id}
                        type="button"
                        data-testid={`onboarding-city-${city.id}`}
                        onClick={() => {
                          onUpdateLocation({
                            lat: city.lat,
                            lng: city.lng,
                            tz: city.tz,
                            label: city.labelEn,
                            country: city.countryEn,
                            calcMethod: "auto",
                            asrMadhab: state.location.asrMadhab ?? "shafi",
                          });
                          setLocationFeedback(null);
                        }}
                        className="qt-tap-btn"
                        style={{
                          padding: "8px 10px",
                          borderRadius: RADIUS.control,
                          backgroundColor: selected
                            ? `${colors.accentEmerald}14`
                            : colors.pillBackground,
                          border: `1px solid ${
                            selected ? colors.accentEmerald : colors.pillBorder
                          }`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 6,
                          textAlign: "start",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 12.5,
                              fontWeight: selected
                                ? FONT_WEIGHT.semibold
                                : FONT_WEIGHT.regular,
                              color: selected
                                ? colors.accentEmerald
                                : colors.textPrimary,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {isAr ? city.labelAr : city.labelEn}
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: colors.textSubtle,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {isAr ? city.countryAr : city.countryEn}
                          </div>
                        </div>
                        {selected && (
                          <span
                            style={{ color: colors.accentEmerald, flexShrink: 0 }}
                          >
                            <CheckCircleIcon size={14} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* ==================== PAGE 3: DAILY / PER-PRAYER KHATM PACE ==================== */}
            {step === 2 && (
              <>
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 20,
                      fontWeight: FONT_WEIGHT.semibold,
                      color: colors.textPrimary,
                      lineHeight: 1.35,
                    }}
                  >
                    {strings.ui.onboardingStep3Title}
                  </h2>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: 14,
                      color: colors.textSecondary,
                      lineHeight: 1.55,
                    }}
                  >
                    {isAr
                      ? "حدد عدد الصفحات بعد كل صلاة أو لليوم كله لحساب موعد الختم."
                      : "Set pages per prayer or per day to calculate your completion date."}
                  </p>
                </div>

                {/* 4 Quick Per-Prayer Presets */}
                <div
                  className="tnum"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 8,
                  }}
                >
                  {[
                    {
                      perPrayer: 1,
                      titleAr: "1 صفحة / صلاة",
                      titleEn: "1 page / prayer",
                      subAr: "5 صفحات يومياً • كل 4 أشهر",
                      subEn: "5 p/day • 4 months",
                    },
                    {
                      perPrayer: 2,
                      titleAr: "2 صفحتان / صلاة",
                      titleEn: "2 pages / prayer",
                      subAr: "10 صفحات يومياً • كل شهرين",
                      subEn: "10 p/day • 2 months",
                    },
                    {
                      perPrayer: 4,
                      titleAr: "4 صفحات / صلاة",
                      titleEn: "4 pages / prayer",
                      subAr: "20 صفحة (جزء) • كل شهر",
                      subEn: "20 p/day (1 Juz) • 1 month",
                    },
                    {
                      perPrayer: 8,
                      titleAr: "8 صفحات / صلاة",
                      titleEn: "8 pages / prayer",
                      subAr: "40 صفحة (جزآن) • كل أسبوعين",
                      subEn: "40 p/day (2 Juz) • 2 weeks",
                    },
                  ].map((preset) => {
                    const active =
                      paceReflection.uniformPagesPerPrayer === preset.perPrayer;
                    return (
                      <button
                        key={preset.perPrayer}
                        type="button"
                        data-testid={`onboarding-pace-preset-${preset.perPrayer}`}
                        onClick={() =>
                          onApplyVolumeToAllPrayers(preset.perPrayer)
                        }
                        className="qt-tap-btn"
                        style={{
                          padding: "10px 12px",
                          borderRadius: RADIUS.card,
                          backgroundColor: active
                            ? `${colors.accentEmerald}14`
                            : colors.pillBackground,
                          border: `1px solid ${
                            active ? colors.accentEmerald : colors.pillBorder
                          }`,
                          textAlign: "start",
                          display: "flex",
                          flexDirection: "column",
                          gap: 2,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13.5,
                            fontWeight: FONT_WEIGHT.semibold,
                            color: active
                              ? colors.accentEmerald
                              : colors.textPrimary,
                          }}
                        >
                          {isAr ? preset.titleAr : preset.titleEn}
                        </span>
                        <span
                          style={{
                            fontSize: 11.5,
                            color: colors.textSubtle,
                          }}
                        >
                          {isAr ? preset.subAr : preset.subEn}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Daily Total Fine Stepper + Expandable Per-Prayer Customizer */}
                <div
                  className="tnum"
                  style={{
                    borderRadius: RADIUS.card,
                    padding: "10px 12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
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
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <button
                        type="button"
                        data-testid="onboarding-daily-dec"
                        onClick={() =>
                          onApplyPrayerMap(
                            distributeDailyPagesToPrayers(
                              Math.max(1, paceReflection.dailyPages - 1)
                            )
                          )
                        }
                        className="qt-tap-btn"
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: RADIUS.control,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          color: colors.textPrimary,
                          fontWeight: FONT_WEIGHT.semibold,
                        }}
                      >
                        −
                      </button>
                      <span
                        style={{
                          fontSize: 13.5,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.textPrimary,
                        }}
                      >
                        <RollingNumber value={paceReflection.dailyPages} />{" "}
                        {isAr ? "صفحة / يوم" : "pages / day"}
                      </span>
                      <button
                        type="button"
                        data-testid="onboarding-daily-inc"
                        onClick={() =>
                          onApplyPrayerMap(
                            distributeDailyPagesToPrayers(
                              Math.min(125, paceReflection.dailyPages + 1)
                            )
                          )
                        }
                        className="qt-tap-btn"
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: RADIUS.control,
                          backgroundColor: colors.cardSurface,
                          border: `1px solid ${colors.cardBorder}`,
                          color: colors.textPrimary,
                          fontWeight: FONT_WEIGHT.semibold,
                        }}
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      data-testid="onboarding-toggle-per-prayer"
                      onClick={() => setShowPerPrayerCustom((v) => !v)}
                      className="qt-tap-btn"
                      style={{
                        padding: "5px 10px",
                        borderRadius: RADIUS.control,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.textSecondary,
                        fontSize: 12,
                        fontWeight: FONT_WEIGHT.medium,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <span>{isAr ? "تخصيص لكل صلاة" : "Per prayer"}</span>
                      <UiIcon
                        name={
                          showPerPrayerCustom ? "chevron-up" : "chevron-down"
                        }
                        size={14}
                      />
                    </button>
                  </div>

                  <AnimatedCollapse open={showPerPrayerCustom}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(5, 1fr)",
                        gap: 6,
                        paddingTop: 8,
                        borderTop: `1px solid ${colors.cardBorder}`,
                      }}
                    >
                      {PRAYER_META.map((pm) => {
                        const val = prayerVolumes[pm.id];
                        return (
                          <div
                            key={pm.id}
                            style={{
                              borderRadius: RADIUS.control,
                              padding: "6px 4px",
                              backgroundColor: colors.cardSurface,
                              border: `1px solid ${colors.cardBorder}`,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: FONT_WEIGHT.medium,
                                color: colors.textSubtle,
                              }}
                            >
                              {isAr ? pm.nameAr : pm.nameEn}
                            </span>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <button
                                type="button"
                                className="qt-tap-btn"
                                onClick={() =>
                                  onUpdatePrayerVolume(
                                    pm.id,
                                    Math.max(0, val - 1)
                                  )
                                }
                                style={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: RADIUS.tag,
                                  backgroundColor: colors.pillBackground,
                                  border: `1px solid ${colors.pillBorder}`,
                                  color: colors.textPrimary,
                                  fontSize: 12,
                                  fontWeight: FONT_WEIGHT.semibold,
                                  padding: 0,
                                }}
                              >
                                −
                              </button>
                              <span
                                style={{
                                  minWidth: 16,
                                  textAlign: "center",
                                  fontSize: 12.5,
                                  fontWeight: FONT_WEIGHT.semibold,
                                  color:
                                    val > 0
                                      ? colors.accentEmerald
                                      : colors.textSubtle,
                                }}
                              >
                                <RollingNumber value={val} />
                              </span>
                              <button
                                type="button"
                                className="qt-tap-btn"
                                onClick={() =>
                                  onUpdatePrayerVolume(
                                    pm.id,
                                    Math.min(25, val + 1)
                                  )
                                }
                                style={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: RADIUS.tag,
                                  backgroundColor: colors.pillBackground,
                                  border: `1px solid ${colors.pillBorder}`,
                                  color: colors.textPrimary,
                                  fontSize: 12,
                                  fontWeight: FONT_WEIGHT.semibold,
                                  padding: 0,
                                }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </AnimatedCollapse>
                </div>

                {/* Clear Khatm Timeframe Summary Card */}
                <div
                  data-testid="onboarding-khatm-reflection"
                  className="tnum"
                  style={{
                    borderRadius: RADIUS.card,
                    padding: "12px 14px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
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
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: FONT_WEIGHT.semibold,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? `ختمة كاملة كل ${paceReflection.timeframeHeadline}`
                        : `Full Khatm every ${paceReflection.timeframeHeadline}`}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: FONT_WEIGHT.medium,
                        padding: "2px 8px",
                        borderRadius: RADIUS.tag,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.accentEmerald,
                      }}
                    >
                      {isAr
                        ? `الختم: ${paceReflection.finishDateLabel}`
                        : `Finish: ${paceReflection.finishDateLabel}`}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      lineHeight: 1.55,
                      color: colors.textSecondary,
                    }}
                  >
                    {paceReflection.reflectionSentence}
                  </p>
                </div>
              </>
            )}

            {/* ==================== PAGE 4: OFFLINE DOWNLOADS ==================== */}
            {step === 3 && (
              <>
                <div>
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 20,
                      fontWeight: FONT_WEIGHT.semibold,
                      color: colors.textPrimary,
                      lineHeight: 1.35,
                    }}
                  >
                    {strings.ui.onboardingStep4Title}
                  </h2>
                  <p
                    style={{
                      margin: "4px 0 0",
                      fontSize: 14,
                      color: colors.textSecondary,
                      lineHeight: 1.55,
                    }}
                  >
                    {isAr
                      ? "اختر الملفات التي تريد حفظها على جهازك للقراءة دون اتصال."
                      : "Select which files to store on your device for offline reading."}
                  </p>
                </div>

                {/* 1 & 2: Quran Text + 604 Mushaf Page Fonts */}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {[
                    {
                      id: "quran-text",
                      checked: wantQuranText || offlineState.isQuranTextCached,
                      cached: offlineState.isQuranTextCached,
                      onToggle: () => setWantQuranText((v) => !v),
                      titleAr: "نصوص القرآن ومعاني الكلمات",
                      titleEn: "Quran text & word meanings",
                      subAr: "النص العثماني وجذور الكلمات ومعانيها • ~31 MB",
                      subEn: "Uthmani text, roots & word meanings • ~31 MB",
                    },
                    {
                      id: "mushaf-fonts",
                      checked: wantMushafFonts || offlineState.isDownloaded,
                      cached: offlineState.isDownloaded,
                      onToggle: () => setWantMushafFonts((v) => !v),
                      titleAr: "خطوط صفحات المصحف وتجويده (604 صفحات)",
                      titleEn: "Mushaf page & Tajweed fonts (604 pages)",
                      subAr:
                        "تُحمّل الصفحات تلقائياً عند فتحها — فعّل لحفظ المصحف كاملاً • ~158 MB",
                      subEn:
                        "Pages cache as you read — enable to save all 604 pages upfront • ~158 MB",
                    },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`onboarding-offline-${item.id}`}
                      disabled={isAnyDownloading || item.cached}
                      onClick={item.onToggle}
                      className="qt-tap-btn tnum"
                      style={{
                        padding: "10px 12px",
                        borderRadius: RADIUS.card,
                        backgroundColor: item.checked
                          ? `${colors.accentEmerald}12`
                          : colors.pillBackground,
                        border: `1px solid ${
                          item.checked ? colors.accentEmerald : colors.pillBorder
                        }`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        textAlign: "start",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13.5,
                            fontWeight: FONT_WEIGHT.semibold,
                            color: colors.textPrimary,
                          }}
                        >
                          {isAr ? item.titleAr : item.titleEn}
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: colors.textSubtle,
                            marginTop: 2,
                          }}
                        >
                          {isAr ? item.subAr : item.subEn}
                        </div>
                      </div>

                      {item.cached ? (
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: FONT_WEIGHT.semibold,
                            color: colors.accentEmerald,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            flexShrink: 0,
                          }}
                        >
                          <UiIcon name="check" size={14} />
                          <span>{isAr ? "محفوظ" : "Saved"}</span>
                        </span>
                      ) : (
                        <CheckboxIndicator
                          checked={item.checked}
                          colors={colors}
                        />
                      )}
                    </button>
                  ))}
                </div>

                {/* 3: Multi-Select Tafsir Editions */}
                <div
                  style={{
                    borderRadius: RADIUS.card,
                    padding: "10px 12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    className="tnum"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: FONT_WEIGHT.semibold,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr ? "التفسير والترجمة" : "Tafsir & translation"}
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: FONT_WEIGHT.medium,
                        color: colors.textSecondary,
                      }}
                    >
                      {isAr
                        ? `${selectedTafsirIds.length} محدد`
                        : `${selectedTafsirIds.length} selected`}
                    </span>
                  </div>

                  <div
                    className="tnum"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                    }}
                  >
                    {orderedTafsirEditions.map((ed) => {
                      const isCached = offlineState.cachedTafsirIds.includes(
                        ed.id
                      );
                      const isSelected =
                        selectedTafsirIds.includes(ed.id) || isCached;
                      const sizeLbl = TAFSIR_EDITION_SIZE_LABELS[ed.id] ?? "";
                      return (
                        <button
                          key={ed.id}
                          type="button"
                          data-testid={`onboarding-tafsir-${ed.id}`}
                          disabled={isAnyDownloading}
                          onClick={() => toggleTafsirEdition(ed.id)}
                          className="qt-tap-btn"
                          style={{
                            padding: "5px 10px",
                            borderRadius: RADIUS.control,
                            backgroundColor: isSelected
                              ? `${colors.accentEmerald}14`
                              : colors.cardSurface,
                            border: `1px solid ${
                              isSelected
                                ? colors.accentEmerald
                                : colors.cardBorder
                            }`,
                            color: isSelected
                              ? colors.accentEmerald
                              : colors.textPrimary,
                            fontSize: 12,
                            fontWeight: isSelected
                              ? FONT_WEIGHT.semibold
                              : FONT_WEIGHT.regular,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          {isSelected && <UiIcon name="check" size={13} />}
                          <span>{isAr ? ed.shortAr : ed.shortEn}</span>
                          <span
                            style={{
                              fontSize: 10.5,
                              color: colors.textSubtle,
                            }}
                          >
                            {isCached
                              ? isAr
                                ? "محفوظ"
                                : "Saved"
                              : sizeLbl}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4: Word-by-Word Pronunciation Audio */}
                <div
                  className="tnum"
                  style={{
                    borderRadius: RADIUS.card,
                    padding: "10px 12px",
                    backgroundColor: wantWordAudio
                      ? `${colors.accentEmerald}12`
                      : colors.pillBackground,
                    border: `1px solid ${
                      wantWordAudio ? colors.accentEmerald : colors.pillBorder
                    }`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    data-testid="onboarding-offline-word-audio"
                    disabled={isAnyDownloading}
                    onClick={() => setWantWordAudio((v) => !v)}
                    style={{
                      width: "100%",
                      padding: 0,
                      background: "transparent",
                      border: "none",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      textAlign: "start",
                      cursor: "pointer",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: FONT_WEIGHT.semibold,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr
                          ? "نطق الكلمات عند اللمس"
                          : "Word-by-word pronunciation"}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: colors.textSubtle,
                          marginTop: 2,
                        }}
                      >
                        {isAr
                          ? "سماع نطق أي كلمة عند لمسها دون اتصال"
                          : "Tap any word to hear its pronunciation offline"}
                      </div>
                    </div>
                    <CheckboxIndicator
                      checked={wantWordAudio}
                      colors={colors}
                    />
                  </button>

                  <AnimatedCollapse open={wantWordAudio}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                        gap: 6,
                        paddingTop: 4,
                      }}
                    >
                      {(
                        [
                          {
                            id: "upcoming20" as const,
                            ar: "أول 20 صفحة (~14 MB)",
                            en: "Next 20 pages (~14 MB)",
                          },
                          {
                            id: "juz_amma" as const,
                            ar: "جزء عمّ (~13 MB)",
                            en: "Juz 'Amma (~13 MB)",
                          },
                          {
                            id: "all" as const,
                            ar: "المصحف كاملاً",
                            en: "Full Quran",
                          },
                        ] as const
                      ).map((sc) => {
                        const active = wordAudioScope === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            data-testid={`onboarding-word-scope-${sc.id}`}
                            disabled={isAnyDownloading}
                            onClick={() => setWordAudioScope(sc.id)}
                            className="qt-tap-btn"
                            style={{
                              padding: "6px",
                              borderRadius: RADIUS.control,
                              backgroundColor: active
                                ? `${colors.accentEmerald}16`
                                : colors.cardSurface,
                              border: `1px solid ${
                                active
                                  ? colors.accentEmerald
                                  : colors.cardBorder
                              }`,
                              color: active
                                ? colors.accentEmerald
                                : colors.textSecondary,
                              fontSize: 11,
                              fontWeight: active
                                ? FONT_WEIGHT.semibold
                                : FONT_WEIGHT.regular,
                            }}
                          >
                            {isAr ? sc.ar : sc.en}
                          </button>
                        );
                      })}
                    </div>
                  </AnimatedCollapse>
                </div>

                {/* Active Download Progress Bar */}
                {isAnyDownloading && (
                  <div
                    className="tnum"
                    style={{
                      borderRadius: RADIUS.card,
                      padding: "10px 12px",
                      backgroundColor: colors.pillBackground,
                      border: `1px solid ${colors.pillBorder}`,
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
                        fontWeight: FONT_WEIGHT.medium,
                        color: colors.textPrimary,
                      }}
                    >
                      <span>
                        {downloadPhaseNote ??
                          (isAr
                            ? "جارٍ الحفظ دون اتصال..."
                            : "Saving for offline use...")}
                      </span>
                      <span style={{ color: colors.accentEmerald }}>
                        {combinedProgressPct}%
                      </span>
                    </div>
                    <div
                      style={{
                        height: 6,
                        borderRadius: RADIUS.round,
                        backgroundColor: colors.cardSurface,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${combinedProgressPct}%`,
                          height: "100%",
                          borderRadius: RADIUS.round,
                          backgroundColor: colors.accentEmerald,
                          transition: `width 180ms ${MOTION.easeOut}`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {(offlineState.error || wordAudioState.audioError) && (
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: FONT_WEIGHT.medium,
                      color: colors.semanticDanger,
                    }}
                  >
                    {isAr
                      ? "تعذر إكمال التحميل حالياً — يمكنك البدء الآن والتحميل لاحقاً من الإعدادات."
                      : "Could not complete download right now — you can start now and download later in Settings."}
                  </div>
                )}

                <div
                  style={{
                    fontSize: 12,
                    color: colors.textSubtle,
                    lineHeight: 1.5,
                  }}
                >
                  {isAr
                    ? "تُحمّل التلاوات الصوتية والمتابعة بالصوت عند فتحها فقط."
                    : "Audio recitations and voice tracking download only when opened."}
                </div>
              </>
            )}
          </div>

          {/* 3. Sticky Bottom Navigation Footer */}
          <div
            style={{
              padding: "12px 20px 16px",
              borderTop: `1px solid ${colors.cardBorder}`,
              backgroundColor: colors.cardSurface,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexShrink: 0,
            }}
          >
            {step > 0 ? (
              <button
                type="button"
                data-testid="onboarding-back-btn"
                onClick={() =>
                  setStep((prev) => Math.max(0, prev - 1) as 0 | 1 | 2 | 3)
                }
                className="qt-tap-btn"
                style={{
                  minHeight: 40,
                  padding: "0 16px",
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 13.5,
                  fontWeight: FONT_WEIGHT.medium,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <UiIcon name="arrow-back" size={15} />
                <span>{isAr ? "السابق" : "Back"}</span>
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                data-testid="onboarding-next-btn"
                onClick={() =>
                  setStep((prev) => Math.min(3, prev + 1) as 0 | 1 | 2 | 3)
                }
                className="qt-tap-btn"
                style={{
                  minWidth: 132,
                  minHeight: 40,
                  padding: "0 18px",
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.accentEmerald,
                  color: colors.onAccent,
                  fontSize: 13.5,
                  fontWeight: FONT_WEIGHT.semibold,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <span>{isAr ? "التالي" : "Next"}</span>
                <UiIcon name="arrow-forward" size={15} />
              </button>
            ) : isAnyDownloading ? (
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flex: 1,
                  justifyContent: "flex-end",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    offlineManager.cancelDownload();
                    wordAudioService.cancelPrecache();
                  }}
                  className="qt-tap-btn"
                  style={{
                    minHeight: 40,
                    padding: "0 14px",
                    borderRadius: RADIUS.control,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textSecondary,
                    fontSize: 13,
                    fontWeight: FONT_WEIGHT.medium,
                  }}
                >
                  {isAr ? "إيقاف" : "Cancel"}
                </button>
                <button
                  type="button"
                  data-testid="onboarding-continue-bg-btn"
                  onClick={onComplete}
                  className="qt-tap-btn"
                  style={{
                    minHeight: 40,
                    padding: "0 16px",
                    borderRadius: RADIUS.control,
                    backgroundColor: colors.accentEmerald,
                    color: colors.onAccent,
                    fontSize: 13,
                    fontWeight: FONT_WEIGHT.semibold,
                  }}
                >
                  {isAr ? "المتابعة في الخلفية" : "Continue in background"}
                </button>
              </div>
            ) : hasUncachedSelection ? (
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flex: 1,
                  justifyContent: "flex-end",
                }}
              >
                <button
                  type="button"
                  data-testid="onboarding-skip-download-btn"
                  onClick={() => {
                    syncPreferredTafsirFromSelection(selectedTafsirIds);
                    onComplete();
                  }}
                  className="qt-tap-btn"
                  style={{
                    minHeight: 40,
                    padding: "0 14px",
                    borderRadius: RADIUS.control,
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.pillBorder}`,
                    color: colors.textSecondary,
                    fontSize: 13,
                    fontWeight: FONT_WEIGHT.medium,
                  }}
                >
                  {isAr ? "البدء دون تحميل" : "Skip download"}
                </button>
                <button
                  type="button"
                  data-testid="onboarding-download-start-btn"
                  onClick={handleDownloadAndFinish}
                  className="qt-tap-btn"
                  style={{
                    minHeight: 40,
                    padding: "0 18px",
                    borderRadius: RADIUS.control,
                    backgroundColor: colors.accentEmerald,
                    color: colors.onAccent,
                    fontSize: 13.5,
                    fontWeight: FONT_WEIGHT.semibold,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <UiIcon name="download" size={15} />
                  <span>{isAr ? "حفظ والبدء" : "Save & start"}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="onboarding-finish-btn"
                onClick={() => {
                  syncPreferredTafsirFromSelection(selectedTafsirIds);
                  onComplete();
                }}
                className="qt-tap-btn"
                style={{
                  minWidth: 148,
                  minHeight: 40,
                  padding: "0 20px",
                  borderRadius: RADIUS.control,
                  backgroundColor: colors.accentEmerald,
                  color: colors.onAccent,
                  fontSize: 13.5,
                  fontWeight: FONT_WEIGHT.semibold,
                }}
              >
                {strings.ui.onboardingStartBtn}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
