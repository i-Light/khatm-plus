import React, { useEffect, useMemo, useState } from "react";
import { useViewportTier } from "../lib/useViewportTier";
import {
  offlineManager,
  useOfflineState,
} from "../data/offlineManager";
import { toWesternNumerals, type AppLanguageCode, type AppStrings } from "../data/strings";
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
import type { AppState, ComputedDaySchedule, PrayerId } from "../types";
import { CheckCircleIcon, PinLocationIcon } from "./AppIcons";
import { OnboardingSacredIllustration } from "./OnboardingIllustrations";
import { AuthenticBasmalahPreview } from "./QuranComTajweedGuideChips";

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

  // Reset to Step 0 whenever opened freshly
  useEffect(() => {
    if (isOpen) {
      setStep(0);
      setCityQuery("");
      setLocationFeedback(null);
      setDownloadPhaseNote(null);
      void offlineManager.refreshStatus();
    }
  }, [isOpen]);

  // Keep default Tafsir pre-selection aligned if user switches language on Step 1 before touching Step 4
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
          ? "تحديد الموقع غير مدعوم في هذا المتصفح — اختر مدينتك من القائمة أدناه"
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
            ? "تعذر الوصول لـ GPS — ابحث عن مدينتك بالأسفل"
            : "Could not access GPS — search your city below"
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

    // Enter the sanctuary immediately with zero blocking wall while caching runs in background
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
        backgroundColor: colors.isDark
          ? "rgba(2, 6, 18, 0.82)"
          : "rgba(15, 28, 46, 0.56)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding:
          "max(10px, env(safe-area-inset-top, 0px)) 12px max(10px, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: isWideOnboarding ? 940 : 492,
          minHeight: isWideOnboarding ? 540 : undefined,
          maxHeight: isWideOnboarding ? "min(88dvh, 700px)" : "min(92dvh, 736px)",
          borderRadius: 26,
          backgroundColor: colors.cardSurface,
          border: `1.3px solid ${
            colors.isDark
              ? "rgba(246, 195, 84, 0.34)"
              : "rgba(39, 89, 150, 0.22)"
          }`,
          boxShadow: colors.isDark
            ? "0 24px 60px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 246, 214, 0.12)"
            : "0 20px 48px rgba(15, 30, 56, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.9)",
          display: "flex",
          flexDirection: isWideOnboarding ? "row" : "column",
          overflow: "hidden",
        }}
      >
        {/* 1. Scenic Gouache Visual Stage + Desktop 4-Step Roadmap Rail */}
        <div
          style={{
            position: "relative",
            flexShrink: 0,
            width: isWideOnboarding ? 376 : "100%",
            borderInlineEnd: isWideOnboarding
              ? `1px solid ${colors.cardBorder}`
              : undefined,
            backgroundColor: isWideOnboarding
              ? colors.isDark
                ? "rgba(4, 10, 22, 0.45)"
                : "rgba(245, 248, 252, 0.65)"
              : undefined,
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
              left: 14,
              right: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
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
                padding: "5px 10px",
                borderRadius: 999,
                backgroundColor: colors.isDark
                  ? "rgba(4, 11, 26, 0.72)"
                  : "rgba(255, 253, 248, 0.88)",
                border: `1px solid ${
                  colors.isDark
                    ? "rgba(255, 255, 255, 0.14)"
                    : "rgba(27, 66, 117, 0.15)"
                }`,
              }}
            >
              <span
                style={{
                  fontSize: 10.8,
                  fontWeight: 850,
                  color: colors.accentGold,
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
                      width: active ? 22 : 8,
                      height: 7,
                      padding: 0,
                      borderRadius: 999,
                      border: "none",
                      cursor: "pointer",
                      transition: "all 0.22s ease",
                      backgroundColor: active
                        ? colors.accentGold
                        : done
                          ? colors.accentEmerald
                          : colors.isDark
                            ? "rgba(255,255,255,0.28)"
                            : "rgba(15,28,46,0.22)",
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
                padding: "5px 12px",
                borderRadius: 999,
                backgroundColor: colors.isDark
                  ? "rgba(4, 11, 26, 0.72)"
                  : "rgba(255, 253, 248, 0.88)",
                border: `1px solid ${
                  colors.isDark
                    ? "rgba(255, 255, 255, 0.16)"
                    : "rgba(27, 66, 117, 0.16)"
                }`,
                color: colors.textPrimary,
                fontSize: 11.4,
                fontWeight: 800,
              }}
            >
              {isAr ? "تخطي" : "Skip"}
            </button>
          </div>
          </div>

          {/* Desktop 4-Step Vertical Sanctuary Roadmap */}
          {isWideOnboarding && (
            <div
              style={{
                flex: 1,
                padding: "14px 18px 18px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {([
                  {
                    idx: 0 as const,
                    ar: "اللغة وحجم خط المصحف",
                    en: "Language & Mushaf Typography",
                    subAr: "واجهة عربية أو إنجليزية وخط مريح",
                    subEn: "Bilingual UI & comfortable reading scale",
                  },
                  {
                    idx: 1 as const,
                    ar: "السمة ومواقيت مدينتك",
                    en: "Reading Theme & Local Prayer Times",
                    subAr: "4 سمات هادئة وحساب فلكي عالمي",
                    subEn: "4 eye-comfort surfaces & worldwide calculation",
                  },
                  {
                    idx: 2 as const,
                    ar: "وتيرة وردك اليومي",
                    en: "Daily Prayer Wird Pace",
                    subAr: "توزيع الصفحات على الصلوات الخمس",
                    subEn: "Balanced pages across your 5 daily prayers",
                  },
                  {
                    idx: 3 as const,
                    ar: "الحفظ الأوفلاين والانطلاق",
                    en: "Offline Packs & Launch",
                    subAr: "المصحف والتفاسير المعتمدة بدون إنترنت",
                    subEn: "Verified Tafsirs & Mushaf fonts offline",
                  },
                ]).map((item) => {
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
                        padding: "9px 11px",
                        borderRadius: 13,
                        backgroundColor: active
                          ? `${colors.accentEmerald}1e`
                          : "transparent",
                        border: `1px solid ${
                          active
                            ? `${colors.accentEmerald}77`
                            : done
                              ? `${colors.accentGold}44`
                              : "transparent"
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
                          borderRadius: "50%",
                          backgroundColor: done
                            ? colors.accentEmerald
                            : active
                              ? `${colors.accentGold}28`
                              : colors.pillBackground,
                          border: `1px solid ${
                            done
                              ? colors.accentEmerald
                              : active
                                ? colors.accentGold
                                : colors.pillBorder
                          }`,
                          color: done
                            ? "#FFFFFF"
                            : active
                              ? colors.accentGold
                              : colors.textSubtle,
                          fontSize: 11.4,
                          fontWeight: 900,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {done ? "✓" : item.idx + 1}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 12.6,
                            fontWeight: active ? 850 : 750,
                            color: active
                              ? colors.accentEmerald
                              : colors.textPrimary,
                          }}
                        >
                          {isAr ? item.ar : item.en}
                        </div>
                        <div
                          style={{
                            fontSize: 10.8,
                            color: colors.textSubtle,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {isAr ? item.subAr : item.subEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                style={{
                  fontSize: 11,
                  color: colors.textSubtle,
                  padding: "8px 10px",
                  borderRadius: 11,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  lineHeight: 1.4,
                }}
              >
                {isAr
                  ? "🔒 يعمل التطبيق محلياً 100% على جهازك — بيانات ختمتك وموقعك لا تغادر متصفحك."
                  : "🔒 100% local-first privacy — your Khatm progress & location stay on your device."}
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
          style={{
            flex: 1,
            overflowY: "auto",
            padding: isWideOnboarding ? "22px 26px 18px" : "4px 20px 16px",
            display: "flex",
            flexDirection: "column",
            gap: isWideOnboarding ? 15 : 13,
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
                    fontWeight: 900,
                    color: colors.textPrimary,
                    lineHeight: 1.25,
                  }}
                >
                  {isAr
                    ? "أهلاً بك في محراب الورد"
                    : "Welcome to Your Quran Sanctuary"}
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: 12.6,
                    color: colors.textSubtle,
                    lineHeight: 1.45,
                  }}
                >
                  {isAr
                    ? "اختر لغتك المفضلة واضبط حجم خط المصحف المريح لعينيك."
                    : "Pick your preferred language and a comfortable Mushaf text size."}
                </p>
              </div>

              {/* Language Choice */}
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span
                  style={{
                    fontSize: 11.8,
                    fontWeight: 800,
                    color: colors.textSubtle,
                  }}
                >
                  {isAr ? "لغة الواجهة" : "App Language"}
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
                        sub: "واجهة عربية كاملة",
                        active:
                          currentLanguage === "ar" ||
                          (currentLanguage === "system" && isAr),
                      },
                      {
                        code: "en" as const,
                        label: "English",
                        sub: "Full English UI",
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
                        padding: "10px 12px",
                        borderRadius: 14,
                        backgroundColor: opt.active
                          ? `${colors.accentEmerald}20`
                          : colors.pillBackground,
                        border: `${opt.active ? "1.6px" : "1px"} solid ${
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
                            fontWeight: 850,
                            color: opt.active
                              ? colors.accentEmerald
                              : colors.textPrimary,
                          }}
                        >
                          {opt.label}
                        </div>
                        <div
                          style={{
                            fontSize: 10.8,
                            color: colors.textSubtle,
                            marginTop: 1,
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

              {/* Mushaf Text Size + Live Authentic QCF V4 Tajweed Preview + 4 Reading Surfaces */}
              <div
                style={{
                  borderRadius: 16,
                  padding: "12px 13px",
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
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                    <span
                      style={{
                        fontSize: 12.6,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr ? "حجم خط المصحف" : "Quran Text Size"}
                    </span>
                    <span
                      className="tnum"
                      style={{
                        fontSize: 11.4,
                        fontWeight: 850,
                        padding: "2px 8px",
                        borderRadius: 999,
                        backgroundColor: `${colors.accentEmerald}22`,
                        color: colors.accentEmerald,
                      }}
                    >
                      {Math.round(fontSizeSp)}
                    </span>
                  </div>

                  {/* Subtle 4-dot Reading Surface Switcher */}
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
                            borderRadius: "50%",
                            padding: 0,
                            backgroundColor: tc.background,
                            border: `2px solid ${
                              sel ? colors.accentEmerald : tc.accentGold
                            }`,
                            boxShadow: sel
                              ? `0 0 0 2px ${colors.accentEmerald}44`
                              : "none",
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
                      borderRadius: 10,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      color: colors.textPrimary,
                      fontSize: 16,
                      fontWeight: 850,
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
                      borderRadius: 10,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      color: colors.textPrimary,
                      fontSize: 16,
                      fontWeight: 850,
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
                    gap: 6,
                  }}
                >
                  {[
                    { sz: 24, ar: "هادئ", en: "Compact" },
                    { sz: 30, ar: "متوازن", en: "Balanced" },
                    { sz: 38, ar: "كبير", en: "Large" },
                    { sz: 46, ar: "واضح جداً", en: "X-Large" },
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
                          padding: "5px 4px",
                          borderRadius: 9,
                          backgroundColor: active
                            ? `${colors.accentEmerald}24`
                            : colors.cardSurface,
                          border: `1px solid ${
                            active ? colors.accentEmerald : colors.cardBorder
                          }`,
                          color: active
                            ? colors.accentEmerald
                            : colors.textSubtle,
                          fontSize: 11,
                          fontWeight: active ? 850 : 700,
                        }}
                      >
                        {isAr ? p.ar : p.en}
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
                    fontWeight: 900,
                    color: colors.textPrimary,
                    lineHeight: 1.25,
                  }}
                >
                  {isAr
                    ? "مواقيت صلاتك أينما كنت"
                    : "Your Local Prayer Schedule"}
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: 12.6,
                    color: colors.textSubtle,
                    lineHeight: 1.45,
                  }}
                >
                  {isAr
                    ? "نحسب مواقيت الصلوات الخمس فلكياً على جهازك بدون إنترنت ليرتبط وردك بصلاتك."
                    : "Prayer times are computed locally on your device so each daily Wird aligns with your prayers."}
                </p>
              </div>

              {/* Active City + Live 5-Prayer Preview Card */}
              <div
                style={{
                  borderRadius: 16,
                  padding: "11px 13px",
                  backgroundColor: `${colors.accentEmerald}14`,
                  border: `1.2px solid ${colors.accentEmerald}55`,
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
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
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
                        fontWeight: 900,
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
                          fontSize: 11.4,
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
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: "2px 8px",
                        borderRadius: 999,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.accentEmerald,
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
                    gap: 5,
                  }}
                >
                  {todaySchedule.slots.map((sl) => (
                    <div
                      key={sl.id}
                      style={{
                        borderRadius: 10,
                        padding: "5px 4px",
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        textAlign: "center",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10.2,
                          fontWeight: 800,
                          color: colors.textSubtle,
                        }}
                      >
                        {isAr ? sl.nameAr : sl.nameEn}
                      </div>
                      <div
                        style={{
                          fontSize: 10.8,
                          fontWeight: 850,
                          color: colors.textPrimary,
                          marginTop: 1,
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
                  borderRadius: 12,
                  backgroundColor: colors.pillBackground,
                  border: `1.2px solid ${colors.accentEmerald}66`,
                  color: colors.accentEmerald,
                  fontSize: 12.6,
                  fontWeight: 850,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <span>📍</span>
                <span>
                  {gpsLoading
                    ? isAr
                      ? "جارٍ التحديد..."
                      : "Locating..."
                    : isAr
                      ? "تحديد موقعي تلقائياً (GPS)"
                      : "Use My Current Location (GPS)"}
                </span>
              </button>

              {locationFeedback && (
                <div
                  style={{
                    fontSize: 11.4,
                    fontWeight: 750,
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
                    ? "أو ابحث عن أي مدينة (مكة، القاهرة، الرياض، لندن، نيويورك...)"
                    : "Or search any city (Makkah, Cairo, London, New York, Dubai...)"
                }
                style={{
                  width: "100%",
                  minHeight: 38,
                  borderRadius: 11,
                  padding: "0 12px",
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12.4,
                }}
              />

              <div
                style={{
                  maxHeight: 132,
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
                        padding: "7px 10px",
                        borderRadius: 11,
                        backgroundColor: selected
                          ? `${colors.accentEmerald}22`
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
                            fontSize: 12,
                            fontWeight: selected ? 850 : 750,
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
                            fontSize: 10.2,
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
                          <CheckCircleIcon size={13} />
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
                    fontWeight: 900,
                    color: colors.textPrimary,
                    lineHeight: 1.25,
                  }}
                >
                  {isAr
                    ? "وردك اليومي ومدة ختمتك"
                    : "Your Daily Pace & Khatm Timeline"}
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: 12.6,
                    color: colors.textSubtle,
                    lineHeight: 1.45,
                  }}
                >
                  {isAr
                    ? "اختر عدداً يسيراً بعد كل صلاة أو لليوم كله، وانظر كيف يثمر ختمةً كاملة بهدوء."
                    : "Choose how much you want to read per prayer or per day and see how quickly your Khatm completes."}
                </p>
              </div>

              {/* 4 Quick Per-Prayer Presets */}
              <div
                className="tnum"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 7,
                }}
              >
                {[
                  {
                    perPrayer: 1,
                    titleAr: "1 صفحة / صلاة",
                    titleEn: "1 page / prayer",
                    subAr: "5 ص يومياً • ختمة كل 4 أشهر",
                    subEn: "5 p/day • Khatm in 4 mos",
                  },
                  {
                    perPrayer: 2,
                    titleAr: "2 صفحتان / صلاة",
                    titleEn: "2 pages / prayer",
                    subAr: "10 ص يومياً • ختمة كل شهرين",
                    subEn: "10 p/day • Khatm in 2 mos",
                  },
                  {
                    perPrayer: 4,
                    titleAr: "4 صفحات / صلاة",
                    titleEn: "4 pages / prayer",
                    subAr: "20 ص (جزء/يوم) • ختمة شهرياً",
                    subEn: "20 p/day (1 Juz) • 1 month",
                  },
                  {
                    perPrayer: 8,
                    titleAr: "8 صفحات / صلاة",
                    titleEn: "8 pages / prayer",
                    subAr: "40 ص (جزآن/يوم) • كل أسبوعين",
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
                        padding: "9px 11px",
                        borderRadius: 13,
                        backgroundColor: active
                          ? `${colors.accentEmerald}22`
                          : colors.pillBackground,
                        border: `${active ? "1.6px" : "1px"} solid ${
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
                          fontSize: 13,
                          fontWeight: 850,
                          color: active
                            ? colors.accentEmerald
                            : colors.textPrimary,
                        }}
                      >
                        {isAr ? preset.titleAr : preset.titleEn}
                      </span>
                      <span
                        style={{
                          fontSize: 10.8,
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
                  borderRadius: 14,
                  padding: "9px 12px",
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
                  <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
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
                        width: 30,
                        height: 30,
                        borderRadius: 9,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.textPrimary,
                        fontWeight: 850,
                      }}
                    >
                      −
                    </button>
                    <span
                      style={{
                        fontSize: 12.6,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? `${paceReflection.dailyPages} صفحة / يوم`
                        : `${paceReflection.dailyPages} pages / day`}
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
                        width: 30,
                        height: 30,
                        borderRadius: 9,
                        backgroundColor: colors.cardSurface,
                        border: `1px solid ${colors.cardBorder}`,
                        color: colors.textPrimary,
                        fontWeight: 850,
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
                      padding: "4px 9px",
                      borderRadius: 999,
                      backgroundColor: colors.cardSurface,
                      border: `1px solid ${colors.cardBorder}`,
                      color: colors.accentGold,
                      fontSize: 11.2,
                      fontWeight: 800,
                    }}
                  >
                    {isAr
                      ? `تخصيص لكل صلاة ${showPerPrayerCustom ? "▴" : "▾"}`
                      : `Per prayer ${showPerPrayerCustom ? "▴" : "▾"}`}
                  </button>
                </div>

                {showPerPrayerCustom && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(5, 1fr)",
                      gap: 5,
                      paddingTop: 4,
                      borderTop: `1px solid ${colors.cardBorder}`,
                    }}
                  >
                    {PRAYER_META.map((pm) => {
                      const val = prayerVolumes[pm.id];
                      return (
                        <div
                          key={pm.id}
                          style={{
                            borderRadius: 10,
                            padding: "5px 3px",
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
                              fontSize: 10.6,
                              fontWeight: 800,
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
                              onClick={() =>
                                onUpdatePrayerVolume(
                                  pm.id,
                                  Math.max(0, val - 1)
                                )
                              }
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: 6,
                                backgroundColor: colors.pillBackground,
                                color: colors.textPrimary,
                                fontSize: 12,
                                fontWeight: 850,
                                padding: 0,
                              }}
                            >
                              −
                            </button>
                            <span
                              style={{
                                minWidth: 16,
                                textAlign: "center",
                                fontSize: 12,
                                fontWeight: 900,
                                color:
                                  val > 0
                                    ? colors.accentEmerald
                                    : colors.textSubtle,
                              }}
                            >
                              {val}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePrayerVolume(
                                  pm.id,
                                  Math.min(25, val + 1)
                                )
                              }
                              style={{
                                width: 20,
                                height: 20,
                                borderRadius: 6,
                                backgroundColor: colors.pillBackground,
                                color: colors.textPrimary,
                                fontSize: 12,
                                fontWeight: 850,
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
                )}
              </div>

              {/* Clear Khatm Timeframe Reflection Card */}
              <div
                data-testid="onboarding-khatm-reflection"
                className="tnum"
                style={{
                  borderRadius: 16,
                  padding: "12px 14px",
                  background: colors.isDark
                    ? "linear-gradient(135deg, rgba(16, 185, 129, 0.14), rgba(232, 185, 84, 0.12))"
                    : "linear-gradient(135deg, rgba(5, 150, 105, 0.10), rgba(180, 105, 14, 0.10))",
                  border: `1.2px solid ${colors.accentGold}66`,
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
                      fontWeight: 900,
                      color: colors.accentGold,
                    }}
                  >
                    {isAr
                      ? `✨ ختمة كاملة كل ${paceReflection.timeframeHeadline}`
                      : `✨ Full Khatm every ${paceReflection.timeframeHeadline}`}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: 999,
                      backgroundColor: colors.cardSurface,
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
                    fontSize: 12.1,
                    lineHeight: 1.5,
                    color: colors.textPrimary,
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
                    fontWeight: 900,
                    color: colors.textPrimary,
                    lineHeight: 1.25,
                  }}
                >
                  {isAr
                    ? "مصحفك وتفسيرك بدون إنترنت"
                    : "Ready Anytime, Even Offline"}
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: 12.4,
                    color: colors.textSubtle,
                    lineHeight: 1.45,
                  }}
                >
                  {isAr
                    ? "اختر ما تودّ حفظه الآن لتقرأ وتتدبر في أي مكان بلا اتصال."
                    : "Choose what to save on your device for a smooth offline reading & study experience."}
                </p>
              </div>

              {/* 1 & 2: Quran Text + 604 Mushaf Page Fonts */}
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {[
                  {
                    id: "quran-text",
                    checked: wantQuranText || offlineState.isQuranTextCached,
                    cached: offlineState.isQuranTextCached,
                    onToggle: () => setWantQuranText((v) => !v),
                    titleAr: "نصوص القرآن ومعاني الكلمات",
                    titleEn: "Quran Text & Word Meanings",
                    subAr: "النص العثماني وجذور ومعاني الكلمات • ~31 MB",
                    subEn: "Uthmani text, roots & word-by-word meanings • ~31 MB",
                  },
                  {
                    id: "mushaf-fonts",
                    checked: wantMushafFonts || offlineState.isDownloaded,
                    cached: offlineState.isDownloaded,
                    onToggle: () => setWantMushafFonts((v) => !v),
                    titleAr: "خطوط صفحات المصحف وتجويده (604 صفحة)",
                    titleEn: "Mushaf Calligraphy & Tajweed Fonts (604 Pages)",
                    subAr: "تُحمَّل الصفحات تلقائياً عند القراءة — فعّل لحفظ الـ 604 صفحات مسبقاً • ~158 MB",
                    subEn: "Pages load automatically as you read — enable to pre-save all 604 pages • ~158 MB",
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
                      padding: "9px 12px",
                      borderRadius: 13,
                      backgroundColor: item.checked
                        ? `${colors.accentEmerald}18`
                        : colors.pillBackground,
                      border: `1.2px solid ${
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
                          fontSize: 12.8,
                          fontWeight: 850,
                          color: colors.textPrimary,
                        }}
                      >
                        {isAr ? item.titleAr : item.titleEn}
                      </div>
                      <div
                        style={{
                          fontSize: 10.9,
                          color: colors.textSubtle,
                          marginTop: 1,
                        }}
                      >
                        {isAr ? item.subAr : item.subEn}
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: 11.2,
                        fontWeight: 850,
                        color: item.checked
                          ? colors.accentEmerald
                          : colors.textSubtle,
                        flexShrink: 0,
                      }}
                    >
                      {item.cached
                        ? isAr
                          ? "✓ محفوظ"
                          : "✓ Saved"
                        : item.checked
                          ? "☑"
                          : "☐"}
                    </span>
                  </button>
                ))}
              </div>

              {/* 3: Multi-Select Tafsir Editions */}
              <div
                style={{
                  borderRadius: 14,
                  padding: "10px 12px",
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 7,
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
                      fontSize: 12.4,
                      fontWeight: 850,
                      color: colors.textPrimary,
                    }}
                  >
                    {isAr
                      ? "التفسير والترجمة (اختر واحداً أو أكثر)"
                      : "Tafsir & Translation (Multi-select)"}
                  </span>
                  <span
                    style={{
                      fontSize: 10.8,
                      fontWeight: 800,
                      color: colors.accentGold,
                    }}
                  >
                    {isAr
                      ? `${selectedTafsirIds.length} مختار`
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
                          padding: "5px 9px",
                          borderRadius: 999,
                          backgroundColor: isSelected
                            ? `${colors.accentGold}24`
                            : colors.cardSurface,
                          border: `1px solid ${
                            isSelected ? colors.accentGold : colors.cardBorder
                          }`,
                          color: isSelected
                            ? colors.accentGold
                            : colors.textPrimary,
                          fontSize: 11.2,
                          fontWeight: isSelected ? 850 : 700,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <span>
                          {isSelected ? "✓ " : ""}
                          {isAr ? ed.shortAr : ed.shortEn}
                        </span>
                        <span
                          style={{
                            fontSize: 9.8,
                            opacity: 0.78,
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

              {/* 4: Quran.com Word-by-Word Pronunciation Audio */}
              <div
                className="tnum"
                style={{
                  borderRadius: 14,
                  padding: "10px 12px",
                  backgroundColor: wantWordAudio
                    ? `${colors.accentEmerald}16`
                    : colors.pillBackground,
                  border: `1.2px solid ${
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
                        fontSize: 12.6,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {isAr
                        ? "نطق كلمات القرآن عند اللمس (Quran.com)"
                        : "Word-by-Word Pronunciation Audio (Quran.com)"}
                    </div>
                    <div
                      style={{
                        fontSize: 10.9,
                        color: colors.textSubtle,
                        marginTop: 1,
                      }}
                    >
                      {isAr
                        ? "سماع النطق الصحيح لأي كلمة عند الضغط عليها أوفلاين"
                        : "Hear authentic word pronunciation offline when tapping any word"}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 850,
                      color: wantWordAudio
                        ? colors.accentEmerald
                        : colors.textSubtle,
                      flexShrink: 0,
                    }}
                  >
                    {wantWordAudio ? "☑" : "☐"}
                  </span>
                </button>

                {wantWordAudio && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                      gap: 5,
                    }}
                  >
                    {(
                      [
                        {
                          id: "upcoming20" as const,
                          ar: "أول 20 صفحة (~14 MB)",
                          en: "Next 20 Pages (~14 MB)",
                        },
                        {
                          id: "juz_amma" as const,
                          ar: "جزء عمّ (~13 MB)",
                          en: "Juz 'Amma (~13 MB)",
                        },
                        {
                          id: "all" as const,
                          ar: "المصحف (بالخلفية)",
                          en: "Full Quran (Bg)",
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
                            padding: "5px 6px",
                            borderRadius: 9,
                            backgroundColor: active
                              ? `${colors.accentEmerald}26`
                              : colors.cardSurface,
                            border: `1px solid ${
                              active ? colors.accentEmerald : colors.cardBorder
                            }`,
                            color: active
                              ? colors.accentEmerald
                              : colors.textSubtle,
                            fontSize: 10.4,
                            fontWeight: active ? 850 : 700,
                          }}
                        >
                          {isAr ? sc.ar : sc.en}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Active Download Progress Bar */}
              {isAnyDownloading && (
                <div
                  className="tnum"
                  style={{
                    borderRadius: 12,
                    padding: "9px 12px",
                    backgroundColor: colors.pillBackground,
                    border: `1px solid ${colors.accentGold}66`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 11.4,
                      fontWeight: 800,
                      color: colors.textPrimary,
                    }}
                  >
                    <span>
                      {downloadPhaseNote ??
                        (isAr ? "جارٍ الحفظ أوفلاين..." : "Saving offline...")}
                    </span>
                    <span style={{ color: colors.accentGold }}>
                      {combinedProgressPct}%
                    </span>
                  </div>
                  <div
                    style={{
                      height: 7,
                      borderRadius: 999,
                      backgroundColor: colors.cardSurface,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${combinedProgressPct}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: `linear-gradient(90deg, ${colors.accentEmerald}, ${colors.accentGold})`,
                        transition: "width 0.2s ease",
                      }}
                    />
                  </div>
                </div>
              )}

              {(offlineState.error || wordAudioState.audioError) && (
                <div
                  style={{
                    fontSize: 11.4,
                    fontWeight: 750,
                    color: "#F87171",
                  }}
                >
                  {isAr
                    ? "تعذر إكمال التحميل حالياً — يمكنك البدء الآن والتحميل لاحقاً من الإعدادات."
                    : "Could not complete download right now — you can start now and download anytime in Settings."}
                </div>
              )}

              <div
                style={{
                  fontSize: 10.9,
                  color: colors.textSubtle,
                  lineHeight: 1.4,
                }}
              >
                {isAr
                  ? "💡 يبقى التطبيق خفيفاً: نموذج التسميع الصوتي وتلاوات القراء لا تُحمَّل هنا، بل عند ضغطك على زر الميكروفون أو القراء فقط."
                  : "💡 Kept light & fast: Voice AI and full Sheikh recitations aren't downloaded here — only on demand when you tap Mic or Reciters."}
              </div>
            </>
          )}
        </div>

        {/* 3. Sticky Bottom Navigation Footer */}
        <div
          style={{
            padding: "12px 20px 15px",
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
                minHeight: 42,
                padding: "0 15px",
                borderRadius: 13,
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                fontSize: 13,
                fontWeight: 800,
              }}
            >
              {isAr ? "السابق" : "Back"}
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
                minWidth: 148,
                minHeight: 42,
                padding: "0 20px",
                borderRadius: 13,
                background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 850,
                boxShadow: `0 8px 20px ${colors.accentEmerald}38`,
              }}
            >
              {isAr ? "التالي ←" : "Continue →"}
            </button>
          ) : isAnyDownloading ? (
            <div style={{ display: "flex", gap: 7, flex: 1, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => {
                  offlineManager.cancelDownload();
                  wordAudioService.cancelPrecache();
                }}
                className="qt-tap-btn"
                style={{
                  minHeight: 42,
                  padding: "0 12px",
                  borderRadius: 13,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSubtle,
                  fontSize: 12,
                  fontWeight: 800,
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
                  minHeight: 42,
                  padding: "0 16px",
                  borderRadius: 13,
                  background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                  color: "#FFFFFF",
                  fontSize: 12.6,
                  fontWeight: 850,
                }}
              >
                {isAr ? "متابعة بالخلفية والبدء" : "Continue in Background"}
              </button>
            </div>
          ) : hasUncachedSelection ? (
            <div style={{ display: "flex", gap: 7, flex: 1, justifyContent: "flex-end" }}>
              <button
                type="button"
                data-testid="onboarding-skip-download-btn"
                onClick={() => {
                  syncPreferredTafsirFromSelection(selectedTafsirIds);
                  onComplete();
                }}
                className="qt-tap-btn"
                style={{
                  minHeight: 42,
                  padding: "0 12px",
                  borderRadius: 13,
                  backgroundColor: colors.pillBackground,
                  border: `1px solid ${colors.pillBorder}`,
                  color: colors.textSubtle,
                  fontSize: 12,
                  fontWeight: 750,
                }}
              >
                {isAr ? "البدء بدون تحميل" : "Skip Download"}
              </button>
              <button
                type="button"
                data-testid="onboarding-download-start-btn"
                onClick={handleDownloadAndFinish}
                className="qt-tap-btn"
                style={{
                  minHeight: 42,
                  padding: "0 17px",
                  borderRadius: 13,
                  background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                  color: "#FFFFFF",
                  fontSize: 13,
                  fontWeight: 850,
                  boxShadow: `0 8px 20px ${colors.accentEmerald}38`,
                }}
              >
                {isAr ? "⬇ تحميل والبدء" : "⬇ Download & Start"}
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
                minWidth: 156,
                minHeight: 42,
                padding: "0 20px",
                borderRadius: 13,
                background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 850,
                boxShadow: `0 8px 20px ${colors.accentEmerald}38`,
              }}
            >
              {isAr ? "ابدأ رحلة ختمتك ✨" : "Start Your Khatm ✨"}
            </button>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};
