import React, { useMemo, useState } from "react";
import type { ThemeColors } from "../data/themes";
import type { AppState } from "../types";
import {
  isValidTimeZone,
  localizeWorldLocationLabel,
  PRAYER_CALC_METHODS,
  resolveConcreteCalcMethod,
  resolveNearestWorldCity,
  resolveSafeTimeZone,
  reverseGeocodeLocationOnline,
  searchWorldCities,
  type AsrMadhabId,
  type PrayerCalcMethodId,
  type WorldRegionId,
} from "../lib/worldLocations";
import { FONT_WEIGHT, RADIUS } from "../styles/tokens";
import { CheckCircleIcon, PinLocationIcon } from "./AppIcons";
import { UiIcon } from "./UiIcons";

interface WorldLocationModalProps {
  isOpen: boolean;
  location: AppState["location"];
  isArabic: boolean;
  colors: ThemeColors;
  onUpdateLocation: (next: AppState["location"]) => void;
  onClose: () => void;
}

const REGION_TABS: ReadonlyArray<{
  id: "all" | WorldRegionId;
  labelEn: string;
  labelAr: string;
}> = [
  { id: "all", labelEn: "All World", labelAr: "كل العالم" },
  { id: "gulf", labelEn: "Makkah & Gulf", labelAr: "الحرمين والخليج" },
  { id: "mena", labelEn: "MENA", labelAr: "الشرق الأوسط وشمال أفريقيا" },
  { id: "europe", labelEn: "Europe & UK", labelAr: "أوروبا وبريطانيا" },
  { id: "americas", labelEn: "Americas", labelAr: "الأمريكتان" },
  { id: "south_asia", labelEn: "South Asia", labelAr: "جنوب آسيا" },
  { id: "se_east_asia", labelEn: "SE & East Asia", labelAr: "شرق آسيا" },
  { id: "africa", labelEn: "Africa", labelAr: "أفريقيا" },
  { id: "oceania", labelEn: "Oceania", labelAr: "أستراليا وأوقيانوسيا" },
];

export const WorldLocationModal: React.FC<WorldLocationModalProps> = ({
  isOpen,
  location,
  isArabic: isAr,
  colors,
  onUpdateLocation,
  onClose,
}) => {
  const [query, setQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<"all" | WorldRegionId>("all");
  const [gpsLoading, setGpsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showCustomCoords, setShowCustomCoords] = useState(false);
  const [customName, setCustomName] = useState(location.label);
  const [customLat, setCustomLat] = useState(String(location.lat));
  const [customLng, setCustomLng] = useState(String(location.lng));
  const [customTz, setCustomTz] = useState(location.tz);

  const filteredCities = useMemo(() => {
    const matches = searchWorldCities(query);
    if (regionFilter === "all") return matches;
    return matches.filter((c) => c.region === regionFilter);
  }, [query, regionFilter]);

  if (!isOpen) return null;

  const activeConcreteMethod = resolveConcreteCalcMethod(
    location.calcMethod,
    location.lat,
    location.lng,
    location.tz
  );
  const activeConcreteOption = PRAYER_CALC_METHODS.find(
    (m) => m.id === activeConcreteMethod
  );

  const handleDetectGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setStatusMsg(
        isAr
          ? "خدمة تحديد الموقع غير مدعومة في هذا المتصفح"
          : "Geolocation is not supported in this browser"
      );
      return;
    }
    setGpsLoading(true);
    setStatusMsg(
      isAr ? "جارٍ تحديد موقعك ومنطقتك الزمنية..." : "Detecting GPS & timezone…"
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
          calcMethod: location.calcMethod ?? "auto",
          asrMadhab: location.asrMadhab ?? "shafi",
        };
        onUpdateLocation(baseLoc);
        setGpsLoading(false);
        setStatusMsg(
          isAr
            ? `تم تحديث الموقع إلى ${localizeWorldLocationLabel(
                baseLoc.label,
                true,
                baseLoc.country
              )} (${baseLoc.tz})`
            : `Updated to ${localizeWorldLocationLabel(
                baseLoc.label,
                false,
                baseLoc.country
              )} (${baseLoc.tz})`
        );

        // Refine city/town name online if internet is available
        void reverseGeocodeLocationOnline(lat, lng, "en").then((geo) => {
          if (!geo) return;
          const updated: AppState["location"] = {
            ...baseLoc,
            label: geo.city,
            country: geo.country ?? baseLoc.country,
          };
          onUpdateLocation(updated);
          setStatusMsg(
            isAr
              ? `تم التحديد: ${geo.city}${geo.country ? `، ${geo.country}` : ""}`
              : `Located: ${geo.city}${geo.country ? `, ${geo.country}` : ""}`
          );
        });
      },
      (err) => {
        setGpsLoading(false);
        setStatusMsg(
          isAr
            ? `تعذر الوصول للموقع (${err.message}) — يمكنك البحث عن مدينتك أدناه`
            : `GPS unavailable (${err.message}) — search any city below`
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="world-location-modal"
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      className="qt-bottom-sheet-backdrop"
      style={{ zIndex: 105 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="qt-responsive-sheet"
        style={{
          width: "100%",
          maxWidth: 660,
          maxHeight: "88dvh",
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          backgroundColor: colors.cardSurface,
          borderTop: `1.5px solid ${colors.cardBorder}`,
          padding:
            "18px 18px calc(20px + env(safe-area-inset-bottom, 0px)) 18px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          overflowY: "auto",
          boxShadow: "0 -16px 40px rgba(0, 0, 0, 0.48)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 11,
                backgroundColor: `${colors.accentEmerald}1f`,
                border: `1px solid ${colors.accentEmerald}55`,
                color: colors.accentEmerald,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <PinLocationIcon size={17} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 15.5,
                  fontWeight: 900,
                  color: colors.textPrimary,
                }}
              >
                {isAr
                  ? "الموقع العالمي وحساب المواقيت"
                  : "Worldwide Location & Prayer Calculation"}
              </div>
              <div
                className="tnum"
                style={{
                  fontSize: 11.4,
                  color: colors.textSubtle,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {localizeWorldLocationLabel(location.label, isAr, location.country)}
                {location.country ? ` • ${location.country}` : ""} • {location.tz}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="qt-tap-btn"
            aria-label={isAr ? "إغلاق" : "Close"}
            style={{
              width: 34,
              height: 34,
              borderRadius: RADIUS.control,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textSecondary,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <UiIcon name="close" size={15} />
          </button>
        </div>

        {/* GPS + Custom Coordinates Action Row */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            data-testid="world-gps-btn"
            disabled={gpsLoading}
            onClick={handleDetectGps}
            className="qt-tap-btn"
            style={{
              flex: 1,
              minHeight: 40,
              padding: "8px 12px",
              borderRadius: 12,
              backgroundColor: `${colors.accentEmerald}1e`,
              border: `1.2px solid ${colors.accentEmerald}66`,
              color: colors.accentEmerald,
              fontSize: 12.4,
              fontWeight: 850,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <UiIcon name="pin" size={15} />
            <span>
              {gpsLoading
                ? isAr
                  ? "جارٍ التحديد..."
                  : "Locating…"
                : isAr
                  ? "تحديد موقعي الحالي"
                  : "Use current location"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomName(location.label);
              setCustomLat(String(location.lat));
              setCustomLng(String(location.lng));
              setCustomTz(location.tz);
              setShowCustomCoords((v) => !v);
            }}
            className="qt-tap-btn"
            style={{
              minHeight: 40,
              padding: "8px 12px",
              borderRadius: 12,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              fontSize: 12,
              fontWeight: 750,
            }}
          >
            {isAr ? "إحداثيات مخصصة" : "Custom Lat/Lng"}
          </button>
        </div>

        {statusMsg && (
          <div
            className="tnum"
            style={{
              fontSize: 11.8,
              fontWeight: 750,
              color: colors.accentEmerald,
              padding: "6px 10px",
              borderRadius: 10,
              backgroundColor: `${colors.accentEmerald}14`,
              border: `1px solid ${colors.accentEmerald}38`,
            }}
          >
            {statusMsg}
          </div>
        )}

        {/* Optional Custom Coordinates & Timezone Form */}
        {showCustomCoords && (
          <div
            className="tnum"
            style={{
              borderRadius: 14,
              padding: 12,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
              }}
            >
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={isAr ? "اسم المدينة" : "City / Town name"}
                style={{
                  height: 38,
                  borderRadius: 10,
                  padding: "0 10px",
                  backgroundColor: colors.background,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12.4,
                }}
              />
              <input
                type="text"
                dir="ltr"
                value={customTz}
                onChange={(e) => setCustomTz(e.target.value)}
                placeholder="IANA Timezone (e.g. Europe/London)"
                style={{
                  height: 38,
                  borderRadius: 10,
                  padding: "0 10px",
                  backgroundColor: colors.background,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12,
                }}
              />
              <input
                type="number"
                step="0.0001"
                dir="ltr"
                value={customLat}
                onChange={(e) => setCustomLat(e.target.value)}
                placeholder="Latitude (e.g. 51.5072)"
                style={{
                  height: 38,
                  borderRadius: 10,
                  padding: "0 10px",
                  backgroundColor: colors.background,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12.4,
                }}
              />
              <input
                type="number"
                step="0.0001"
                dir="ltr"
                value={customLng}
                onChange={(e) => setCustomLng(e.target.value)}
                placeholder="Longitude (e.g. -0.1276)"
                style={{
                  height: 38,
                  borderRadius: 10,
                  padding: "0 10px",
                  backgroundColor: colors.background,
                  border: `1px solid ${colors.cardBorder}`,
                  color: colors.textPrimary,
                  fontSize: 12.4,
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const lat = parseFloat(customLat);
                const lng = parseFloat(customLng);
                if (
                  Number.isNaN(lat) ||
                  Number.isNaN(lng) ||
                  lat < -89.9 ||
                  lat > 89.9 ||
                  lng < -180 ||
                  lng > 180
                ) {
                  setStatusMsg(
                    isAr
                      ? "يرجى إدخال خطوط طول وعرض صحيحة"
                      : "Please enter valid latitude and longitude"
                  );
                  return;
                }
                const tz = isValidTimeZone(customTz)
                  ? customTz.trim()
                  : resolveSafeTimeZone();
                onUpdateLocation({
                  ...location,
                  lat: Number(lat.toFixed(4)),
                  lng: Number(lng.toFixed(4)),
                  tz,
                  label: customName.trim() || "Custom Location",
                  country: undefined,
                });
                setShowCustomCoords(false);
                setStatusMsg(
                  isAr ? "تم حفظ الإحداثيات والمنطقة الزمنية" : "Saved custom coordinates & timezone"
                );
              }}
              className="qt-tap-btn"
              style={{
                height: 36,
                borderRadius: 10,
                backgroundColor: colors.accentEmerald,
                color: "#FFFFFF",
                fontSize: 12.4,
                fontWeight: 850,
              }}
            >
              {isAr ? "تطبيق الإحداثيات" : "Apply Coordinates"}
            </button>
          </div>
        )}

        {/* Search Input + Region Filter Chips */}
        <input
          type="search"
          data-testid="world-city-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isAr
              ? "ابحث عن أي مدينة أو دولة حول العالم (مثل: مكة، لندن، نيويورك، جاكرتا)..."
              : "Search any city or country worldwide (e.g. London, New York, Makkah, Jakarta)…"
          }
          style={{
            width: "100%",
            minHeight: 40,
            borderRadius: 12,
            padding: "0 12px",
            backgroundColor: colors.background,
            border: `1.2px solid ${colors.cardBorder}`,
            color: colors.textPrimary,
            fontSize: 12.8,
          }}
        />

        <div
          style={{
            display: "flex",
            gap: 6,
            overflowX: "auto",
            paddingBottom: 2,
          }}
        >
          {REGION_TABS.map((tab) => {
            const active = regionFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRegionFilter(tab.id)}
                className="qt-tap-btn"
                style={{
                  padding: "5px 10px",
                  borderRadius: 999,
                  whiteSpace: "nowrap",
                  backgroundColor: active
                    ? `${colors.accentGold}24`
                    : colors.pillBackground,
                  border: `1px solid ${
                    active ? colors.accentGold : colors.pillBorder
                  }`,
                  color: active ? colors.accentGold : colors.textSubtle,
                  fontSize: 11.3,
                  fontWeight: active ? 850 : 700,
                }}
              >
                {isAr ? tab.labelAr : tab.labelEn}
              </button>
            );
          })}
        </div>

        {/* Scrollable World City List */}
        <div
          style={{
            maxHeight: 215,
            overflowY: "auto",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(156px, 1fr))",
            gap: 6,
            padding: "2px 1px",
          }}
        >
          {filteredCities.map((city) => {
            const isSelected =
              location.label.toLowerCase() === city.labelEn.toLowerCase() &&
              location.tz === city.tz;
            return (
              <button
                key={city.id}
                type="button"
                data-testid={`world-city-option-${city.id}`}
                onClick={() => {
                  onUpdateLocation({
                    lat: city.lat,
                    lng: city.lng,
                    tz: city.tz,
                    label: city.labelEn,
                    country: city.countryEn,
                    calcMethod: location.calcMethod ?? "auto",
                    asrMadhab: location.asrMadhab ?? "shafi",
                  });
                  onClose();
                }}
                className="qt-tap-btn"
                style={{
                  padding: "8px 10px",
                  borderRadius: 12,
                  backgroundColor: isSelected
                    ? `${colors.accentEmerald}22`
                    : colors.pillBackground,
                  border: `1.2px solid ${
                    isSelected ? colors.accentEmerald : colors.pillBorder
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
                      fontSize: 12.4,
                      fontWeight: isSelected ? 850 : 750,
                      color: isSelected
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
                      fontSize: 10.6,
                      color: colors.textSubtle,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {isAr ? city.countryAr : city.countryEn}
                  </div>
                </div>
                {isSelected && (
                  <span style={{ color: colors.accentEmerald, flexShrink: 0 }}>
                    <CheckCircleIcon size={14} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Calculation Method & Asr Juristic School */}
        <div
          style={{
            borderRadius: 14,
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
            <span style={{ fontSize: 12, fontWeight: 800, color: colors.textPrimary }}>
              {isAr ? "جهة حساب المواقيت" : "Prayer Calculation Method"}
            </span>
            {(location.calcMethod ?? "auto") === "auto" && activeConcreteOption && (
              <span
                style={{
                  fontSize: 10.8,
                  fontWeight: 800,
                  color: colors.accentEmerald,
                }}
              >
                {isAr
                  ? `المعتمد لمنطقتك: ${activeConcreteOption.shortAr}`
                  : `Active: ${activeConcreteOption.shortEn}`}
              </span>
            )}
          </div>

          <select
            data-testid="world-calc-method-select"
            value={location.calcMethod ?? "auto"}
            onChange={(e) =>
              onUpdateLocation({
                ...location,
                calcMethod: e.target.value as PrayerCalcMethodId,
              })
            }
            style={{
              width: "100%",
              height: 38,
              borderRadius: 10,
              padding: "0 10px",
              backgroundColor: colors.background,
              border: `1px solid ${colors.cardBorder}`,
              color: colors.textPrimary,
              fontSize: 12.2,
              fontWeight: 700,
            }}
          >
            {PRAYER_CALC_METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {isAr ? m.labelAr : m.labelEn}
              </option>
            ))}
          </select>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span style={{ fontSize: 11.8, fontWeight: 750, color: colors.textSubtle }}>
              {isAr ? "مذهب حساب العصر" : "Asr Calculation"}
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              {(
                [
                  ["shafi", isAr ? "الجمهور (شافعي/مالكي/حنبلي)" : "Standard (Shafi'i)"],
                  ["hanafi", isAr ? "حنفي" : "Hanafi"],
                ] as [AsrMadhabId, string][]
              ).map(([madhabId, mLabel]) => {
                const active = (location.asrMadhab ?? "shafi") === madhabId;
                return (
                  <button
                    key={madhabId}
                    type="button"
                    data-testid={`world-asr-${madhabId}`}
                    onClick={() =>
                      onUpdateLocation({
                        ...location,
                        asrMadhab: madhabId,
                      })
                    }
                    className="qt-tap-btn"
                    style={{
                      padding: "4px 9px",
                      borderRadius: 8,
                      fontSize: 11.2,
                      fontWeight: active ? 850 : 700,
                      backgroundColor: active
                        ? `${colors.accentEmerald}22`
                        : colors.background,
                      border: `1px solid ${
                        active ? colors.accentEmerald : colors.cardBorder
                      }`,
                      color: active ? colors.accentEmerald : colors.textPrimary,
                    }}
                  >
                    {mLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
