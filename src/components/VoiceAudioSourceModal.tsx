import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ThemeColors } from "../data/themes";
import {
  tilawaEngine,
  useTilawaReaderState,
  type TilawaAudioInputMode,
  type TilawaMicDeviceOption,
} from "../engine/tilawaWebEngine";
import { useViewportTier } from "../lib/useViewportTier";
import {
  CheckCircleIcon,
  GroupMicSystemIcon,
  SystemAudioIcon,
  VoiceWaveIcon,
} from "./AppIcons";

export function VoiceModeIcon({
  mode,
  size = 18,
}: {
  mode: TilawaAudioInputMode;
  size?: number;
}): React.ReactElement {
  if (mode === "mic+system") return <GroupMicSystemIcon size={size} />;
  if (mode === "system") return <SystemAudioIcon size={size} />;
  return <VoiceWaveIcon size={size} />;
}

export function getVoiceModeShortBadge(
  mode: TilawaAudioInputMode,
  isAr: boolean
): string | null {
  if (mode === "mic+system") {
    return isAr ? "مايك + ويندوز" : "Mic + Win";
  }
  if (mode === "system") {
    return isAr ? "صوت الويندوز" : "Win Audio";
  }
  return null;
}

/**
 * Long-press (~420ms) + desktop right-click handler for opening Mic Audio Settings
 * directly from any Mic button without firing accidental regular tap clicks.
 */
export function useMicLongPressHandlers(
  onNormalClick: () => void,
  onOpenSettings: () => void,
  holdMs = 420
) {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const firedLongPressRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      firedLongPressRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        firedLongPressRef.current = true;
        try {
          navigator.vibrate?.(18);
        } catch {
          // ignore
        }
        onOpenSettings();
      }, holdMs);
    },
    [clearTimer, holdMs, onOpenSettings]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!startPosRef.current || timerRef.current === null) return;
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      if (dx * dx + dy * dy > 144) {
        clearTimer();
      }
    },
    [clearTimer]
  );

  const onPointerUpOrCancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (firedLongPressRef.current) {
        e.preventDefault();
        e.stopPropagation();
        firedLongPressRef.current = false;
        return;
      }
      onNormalClick();
    },
    [onNormalClick]
  );

  const onContextMenu = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      clearTimer();
      firedLongPressRef.current = false;
      onOpenSettings();
    },
    [clearTimer, onOpenSettings]
  );

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerUpOrCancel,
    onPointerCancel: onPointerUpOrCancel,
    onPointerLeave: onPointerUpOrCancel,
    onClick,
    onContextMenu,
  };
}

interface VoiceAudioSourceModalProps {
  open: boolean;
  onClose: () => void;
  onStartWithMode: (mode: TilawaAudioInputMode) => void;
  colors: ThemeColors;
  isAr: boolean;
}

export const VoiceAudioSourceModal: React.FC<VoiceAudioSourceModalProps> = ({
  open,
  onClose,
  onStartWithMode,
  colors,
  isAr,
}) => {
  const { isDesktop } = useViewportTier();
  const tilawaState = useTilawaReaderState();

  const [draftMode, setDraftMode] = useState<TilawaAudioInputMode>(
    tilawaState.audioInputMode
  );
  const [micDevices, setMicDevices] = useState<TilawaMicDeviceOption[]>([]);
  const [draftMicId, setDraftMicId] = useState<string>(
    tilawaState.selectedMicDeviceId
  );

  useEffect(() => {
    if (!open) return;
    setDraftMode(tilawaState.audioInputMode);
    setDraftMicId(tilawaState.selectedMicDeviceId);
    void tilawaEngine.listAudioInputDevices().then(setMicDevices);
  }, [open, tilawaState.audioInputMode, tilawaState.selectedMicDeviceId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const systemSupported = tilawaState.systemAudioSupported;
  const usesWindowsAudio =
    draftMode === "mic+system" || draftMode === "system";
  const usesMic = draftMode === "mic" || draftMode === "mic+system";

  const modeCards: Array<{
    id: TilawaAudioInputMode;
    title: string;
    subtitle: string;
    badge?: string;
    accent: string;
    requiresDesktopSystem: boolean;
  }> = [
    {
      id: "mic",
      title: isAr ? "المايك فقط (قراءتي فردياً)" : "Microphone Only (Solo)",
      subtitle: isAr
        ? "يسمع صوتك أنت فقط من الميكروفون — الوضع الافتراضي للجوال والكمبيوتر"
        : "Listens only to your microphone — default for solo reading on mobile & PC",
      accent: colors.accentEmerald,
      requiresDesktopSystem: false,
    },
    {
      id: "mic+system",
      title: isAr
        ? "المايك + صوت الويندوز (حلقة ديسكورد)"
        : "Mic + Windows Audio (Discord Halaqah)",
      subtitle: isAr
        ? "يسمع صوتك في دورك + صوت أصدقائك على الديسكورد أو الزووم لمتابعة الآيات معاً تلقائياً"
        : "Mixes your mic with Discord / Zoom desktop audio so everyone's turn tracks automatically",
      badge: isAr ? "قراءة جماعية" : "Group Sync",
      accent: colors.accentGold,
      requiresDesktopSystem: true,
    },
    {
      id: "system",
      title: isAr
        ? "صوت الويندوز فقط (وضع المستمع)"
        : "Windows Audio Only (Listener)",
      subtitle: isAr
        ? "يتابع تلاوة الآخرين من صوت الجهاز أو الديسكورد بدون فتح المايك الخاص بك"
        : "Tracks others reading on Discord or your PC without opening your own microphone",
      accent: "#60A5FA",
      requiresDesktopSystem: true,
    },
  ];

  const handleSaveOnly = () => {
    tilawaEngine.setSelectedMicDeviceId(draftMicId);
    tilawaEngine.setAudioInputMode(draftMode);
    onClose();
  };

  const handleApplyAndStart = () => {
    tilawaEngine.setSelectedMicDeviceId(draftMicId);
    tilawaEngine.setAudioInputMode(draftMode);
    onClose();
    onStartWithMode(draftMode);
  };

  return (
    <div
      className="qt-bottom-sheet-backdrop"
      dir={isAr ? "rtl" : "ltr"}
      onClick={onClose}
      data-testid="voice-audio-source-modal"
    >
      <div
        className="qt-responsive-sheet qt-sheet-enter"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: isDesktop ? 500 : 480,
          maxHeight: "88vh",
          overflowY: "auto",
          backgroundColor: colors.cardSurface,
          borderTop: `1.5px solid ${colors.cardBorder}`,
          padding: isDesktop
            ? "20px 22px 22px"
            : "12px 16px calc(20px + env(safe-area-inset-bottom, 0px))",
          display: "flex",
          flexDirection: "column",
          gap: 13,
          color: colors.textPrimary,
        }}
      >
        <div
          className="qt-sheet-grabber"
          style={{
            width: 40,
            height: 4,
            borderRadius: 999,
            backgroundColor: colors.cardBorder,
            margin: "0 auto 2px",
          }}
        />

        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 13,
                backgroundColor: `${colors.accentEmerald}1f`,
                border: `1.2px solid ${colors.accentEmerald}66`,
                color: colors.accentEmerald,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <VoiceModeIcon mode={draftMode} size={20} />
            </div>
            <div>
              <div style={{ fontSize: 15.5, fontWeight: 850 }}>
                {isAr
                  ? "مصدر صوت التسميع والمتابعة"
                  : "Recitation Audio Source"}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: colors.textSubtle,
                  marginTop: 2,
                }}
              >
                {isAr
                  ? "اختر المايك فقط أو ادمج صوت الويندوز لمتابعة القراءة الجماعية"
                  : "Solo microphone or Windows + Mic mix for Discord group reading"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Close"}
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              backgroundColor: colors.pillBackground,
              border: `1px solid ${colors.pillBorder}`,
              color: colors.textSubtle,
              fontSize: 14,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Mode Cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {modeCards.map((card) => {
            const disabled = card.requiresDesktopSystem && !systemSupported;
            const selected = draftMode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                disabled={disabled}
                data-testid={`voice-source-option-${card.id}`}
                onClick={() => {
                  if (!disabled) setDraftMode(card.id);
                }}
                className="qt-tap-btn"
                style={{
                  width: "100%",
                  textAlign: isAr ? "right" : "left",
                  borderRadius: 15,
                  padding: "11px 13px",
                  backgroundColor: selected
                    ? `${card.accent}1a`
                    : colors.pillBackground,
                  border: `1.5px solid ${
                    selected ? card.accent : colors.pillBorder
                  }`,
                  opacity: disabled ? 0.52 : 1,
                  cursor: disabled ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 11,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    backgroundColor: selected
                      ? card.accent
                      : `${card.accent}1e`,
                    color: selected ? "#FFFFFF" : card.accent,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    marginTop: 1,
                  }}
                >
                  <VoiceModeIcon mode={card.id} size={18} />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 13.5,
                        fontWeight: 850,
                        color: colors.textPrimary,
                      }}
                    >
                      {card.title}
                    </span>
                    {card.badge && (
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 850,
                          padding: "2px 8px",
                          borderRadius: 999,
                          backgroundColor: `${card.accent}26`,
                          border: `1px solid ${card.accent}66`,
                          color: card.accent,
                        }}
                      >
                        {card.badge}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 11.8,
                      lineHeight: 1.45,
                      color: colors.textSubtle,
                      marginTop: 3,
                    }}
                  >
                    {card.subtitle}
                  </div>
                  {disabled && (
                    <div
                      style={{
                        fontSize: 11.2,
                        fontWeight: 750,
                        color: colors.accentGold,
                        marginTop: 5,
                      }}
                    >
                      {isAr
                        ? "متاح على متصفح الكمبيوتر (Chrome / Edge على ويندوز)"
                        : "Available on desktop browsers (Chrome / Edge on Windows)"}
                    </div>
                  )}
                </div>

                {selected && (
                  <div
                    style={{
                      color: card.accent,
                      flexShrink: 0,
                      marginTop: 4,
                    }}
                  >
                    <CheckCircleIcon size={18} />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Helpful Windows / Discord Step Hint */}
        {usesWindowsAudio && systemSupported && (
          <div
            style={{
              borderRadius: 13,
              backgroundColor: `${colors.accentGold}14`,
              border: `1px solid ${colors.accentGold}55`,
              padding: "10px 12px",
              fontSize: 11.9,
              lineHeight: 1.55,
              color: colors.textPrimary,
            }}
          >
            <div
              style={{
                fontWeight: 850,
                color: colors.accentGold,
                marginBottom: 3,
              }}
            >
              {isAr
                ? "خطوة سريعة لالتقاط صوت الديسكورد / الويندوز:"
                : "Quick tip to capture Discord / Windows audio:"}
            </div>
            <div>
              {isAr
                ? "1. عند ظهور نافذة المشاركة اختر تبويب (الشاشة كاملة / Entire Screen)."
                : "1. In the browser popup, choose the 'Entire Screen' tab."}
            </div>
            <div>
              {isAr
                ? "2. فعّل زر (مشاركة صوت النظام أيضاً / Also share system audio) أسفل النافذة ثم اضغط مشاركة."
                : "2. Toggle ON 'Also share system audio' at the bottom, then click Share."}
            </div>
          </div>
        )}

        {/* Optional Microphone Device Picker */}
        {usesMic && micDevices.length > 1 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 5,
            }}
          >
            <label
              htmlFor="tilawa-mic-device-select"
              style={{
                fontSize: 11.8,
                fontWeight: 800,
                color: colors.textSubtle,
              }}
            >
              {isAr ? "جهاز الميكروفون:" : "Microphone device:"}
            </label>
            <select
              id="tilawa-mic-device-select"
              value={draftMicId}
              onChange={(e) => setDraftMicId(e.target.value)}
              style={{
                height: 38,
                borderRadius: 11,
                padding: "0 10px",
                backgroundColor: colors.pillBackground,
                border: `1px solid ${colors.pillBorder}`,
                color: colors.textPrimary,
                fontSize: 12.4,
                fontWeight: 700,
              }}
            >
              <option value="">
                {isAr ? "الميكروفون الافتراضي للنظام" : "System Default Microphone"}
              </option>
              {micDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Tilawa v5 On-Device Tajweed & Pronunciation Mode Toggle */}
        <div
          style={{
            borderRadius: 13,
            backgroundColor: colors.pillBackground,
            border: `1px solid ${
              tilawaState.tajweedMistakesEnabled
                ? "#A855F788"
                : colors.pillBorder
            }`,
            padding: "10px 12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 12.4,
                fontWeight: 850,
                color: colors.textPrimary,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <span>
                {isAr
                  ? "تصحيح التجويد والحركات (Tilawa v5)"
                  : "Tajweed & Pronunciation Check (v5)"}
              </span>
              <span
                style={{
                  padding: "1px 6px",
                  borderRadius: 999,
                  backgroundColor: "rgba(168, 85, 247, 0.2)",
                  color: "#C084FC",
                  fontSize: 10,
                  fontWeight: 850,
                }}
              >
                v5
              </span>
            </div>
            <div
              style={{
                fontSize: 11.2,
                color: colors.textSubtle,
                marginTop: 2,
              }}
            >
              {isAr
                ? "يكتشف الحركات والشدّة والمد والغنّة والتفخيم والقلقلة بدون إنترنت"
                : "Checks vowels, shadda, madd, ghunna, tafkheem & qalqalah offline"}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            data-testid="voice-modal-tajweed-v5-switch"
            aria-checked={tilawaState.tajweedMistakesEnabled}
            onClick={() =>
              tilawaEngine.setTajweedMistakesEnabled(
                !tilawaState.tajweedMistakesEnabled
              )
            }
            className={`qt-switch ${
              tilawaState.tajweedMistakesEnabled ? "checked" : ""
            }`}
          >
            <span className="qt-switch-thumb" />
          </button>
        </div>

        {/* Action Buttons */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 2,
          }}
        >
          <button
            type="button"
            data-testid="voice-source-start-now-btn"
            onClick={handleApplyAndStart}
            className="qt-tap-btn"
            style={{
              flex: 1.5,
              height: 44,
              borderRadius: 13,
              background: `linear-gradient(135deg, ${colors.accentEmerald}, #059669)`,
              color: "#FFFFFF",
              fontSize: 13.2,
              fontWeight: 850,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              boxShadow: `0 8px 20px ${colors.accentEmerald}3d`,
            }}
          >
            <VoiceModeIcon mode={draftMode} size={17} />
            <span>
              {tilawaState.isListening
                ? isAr
                  ? "تبديل المصدر والمتابعة الآن"
                  : "Switch & Track Now"
                : isAr
                  ? "ابدأ المتابعة الآن"
                  : "Start Tracking Now"}
            </span>
          </button>

          <button
            type="button"
            data-testid="voice-source-save-only-btn"
            onClick={handleSaveOnly}
            className="qt-tap-btn"
            style={{
              flex: 0.85,
              height: 44,
              borderRadius: 13,
              backgroundColor: colors.pillBackground,
              border: `1.2px solid ${colors.pillBorder}`,
              color: colors.textPrimary,
              fontSize: 12.6,
              fontWeight: 800,
            }}
          >
            {isAr ? "حفظ فقط" : "Save Only"}
          </button>
        </div>
      </div>
    </div>
  );
};
