import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cpu,
  Globe,
  Lock,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import type {
  AppState,
  ComputedDaySchedule,
  PrayerId,
  QueuedAlarmItem,
} from '../types';
import { IMBABA_ANCHOR } from '../lib/storage';
import {
  PRAYER_META,
  crossCheckAlAdhanMethod5,
  formatCairoTime,
} from '../lib/prayers';
import { requestNotificationPermissions } from '../lib/notifications';

interface Props {
  state: AppState;
  todaySchedule: ComputedDaySchedule;
  queuedAlarms: QueuedAlarmItem[];
  notifPermission: 'granted' | 'denied' | 'prompt' | 'unsupported';
  onUpdateSpacing: (prayer: PrayerId, minutes: number) => void;
  onApplySpacingToAll: (minutes: number) => void;
  onUpdateExtraSlot: (patch: Partial<AppState['extraSlot']>) => void;
  onUpdateTilawa: (patch: Partial<AppState['tilawa']>) => void;
  onUpdateLocation: (loc: AppState['location']) => void;
  onRefreshNotifPermission: (
    next: 'granted' | 'denied' | 'prompt' | 'unsupported'
  ) => void;
  onOpenModelModal: () => void;
}

const SPACING_PRESETS = [10, 15, 20, 30] as const;
const EXTRA_PRESETS = [-90, -60, -45, -30] as const;

export const SettingsScreen: React.FC<Props> = ({
  state,
  todaySchedule,
  queuedAlarms,
  notifPermission,
  onUpdateSpacing,
  onApplySpacingToAll,
  onUpdateExtraSlot,
  onUpdateTilawa,
  onUpdateLocation,
  onRefreshNotifPermission,
  onOpenModelModal,
}) => {
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [crossCheckLoading, setCrossCheckLoading] = useState(false);
  const [crossCheckError, setCrossCheckError] = useState<string | null>(null);
  const [crossCheckRows, setCrossCheckRows] = useState<
    Array<{
      prayer: string;
      localTime: string;
      apiTime: string;
      diffMin: number;
    }> | null
  >(null);

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermissions();
    onRefreshNotifPermission(res);
  };

  const handleGpsReanchor = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation API unavailable on this browser.');
      return;
    }
    setGpsStatus('Acquiring GPS coordinates…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        onUpdateLocation({
          lat,
          lng,
          tz: 'Africa/Cairo',
          label: `GPS (${lat}, ${lng})`,
        });
        setGpsStatus(`Re-anchored to ${lat}, ${lng}`);
      },
      (err) => {
        setGpsStatus(`GPS unavailable (${err.message}). Kept Imbaba anchor.`);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleAlAdhanCrossCheck = async () => {
    setCrossCheckLoading(true);
    setCrossCheckError(null);
    try {
      const res = await crossCheckAlAdhanMethod5(
        state.location.lat,
        state.location.lng
      );
      setCrossCheckRows(res.rows);
    } catch (err) {
      setCrossCheckError(
        `Offline or AlAdhan unreachable (${
          err instanceof Error ? err.message : String(err)
        }). Local adhan-js Egyptian calculation needs no internet.`
      );
    } finally {
      setCrossCheckLoading(false);
    }
  };

  return (
    <>
      {/* 1. Post-Prayer Reading Offsets (-5/-1/+1/+5 steppers + 10/15/20/30 presets) */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: '6px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: '16px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <Sliders size={16} color="var(--accent)" /> Post-Prayer Reading
            Spacing
          </h2>
        </div>
        <p
          style={{
            margin: '0 0 12px',
            fontSize: '12.5px',
            color: 'var(--ink-muted)',
          }}
        >
          Prayer Adhan times are read-only. Adjust each prayer&rsquo;s reading
          reminder offset independently; alarms reschedule 48 hours ahead
          immediately.
        </p>

        {/* Quick apply-to-all preset bar */}
        <div
          className="row-between"
          style={{
            padding: '8px 10px',
            borderRadius: '12px',
            background: 'var(--bg-subtle)',
            marginBottom: '12px',
            flexWrap: 'wrap',
            gap: '6px',
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 650 }}>
            Set all 5 prayers:
          </span>
          <div className="preset-row">
            {SPACING_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                className="preset-chip tnum"
                onClick={() => onApplySpacingToAll(p)}
              >
                +{p}m
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {PRAYER_META.map((meta) => {
            const slot = todaySchedule.slots.find((s) => s.id === meta.id)!;
            const currentMin = state.spacingMin[meta.id];

            return (
              <div
                key={meta.id}
                style={{
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div className="row-between">
                  <div>
                    <strong style={{ fontSize: '14.5px' }}>
                      {meta.nameEn}
                    </strong>{' '}
                    <span
                      style={{
                        fontSize: '12px',
                        color: 'var(--ink-muted)',
                      }}
                      className="tnum"
                    >
                      ({formatCairoTime(slot.prayerTime)} →{' '}
                      <strong>{formatCairoTime(slot.readingTime)}</strong>)
                    </span>
                  </div>
                  <span className="badge accent tnum">+{currentMin} min</span>
                </div>

                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <div className="stepper-group">
                    {([-5, -1, 1, 5] as const).map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        className="step-btn tnum"
                        onClick={() =>
                          onUpdateSpacing(
                            meta.id,
                            Math.min(180, Math.max(0, currentMin + delta))
                          )
                        }
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>

                  <div className="preset-row">
                    {SPACING_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`preset-chip tnum ${
                          currentMin === preset ? 'active' : ''
                        }`}
                        onClick={() => onUpdateSpacing(meta.id, preset)}
                      >
                        {preset}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Extra Reading Slot (Fajr - 60 min default) */}
      <section className="card">
        <div className="row-between">
          <div>
            <h2 style={{ margin: 0, fontSize: '15.5px', fontWeight: 750 }}>
              Pre-Fajr Extra Reading Slot
            </h2>
            <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
              Optional Tahajjud / Sahar wird anchored relative to Fajr
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={state.extraSlot.enabled}
            className={`switch-btn ${state.extraSlot.enabled ? 'on' : ''}`}
            onClick={() =>
              onUpdateExtraSlot({ enabled: !state.extraSlot.enabled })
            }
          >
            <span className="switch-knob" />
          </button>
        </div>

        {state.extraSlot.enabled && (
          <div
            style={{
              marginTop: '12px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div className="row-between">
              <span style={{ fontSize: '13px' }}>
                Offset from Fajr (
                <strong className="tnum">
                  {formatCairoTime(todaySchedule.extraSlot.readingTime)}
                </strong>
                )
              </span>
              <span className="badge gold tnum">
                Fajr {state.extraSlot.offsetMin} min
              </span>
            </div>

            <div className="row-between" style={{ flexWrap: 'wrap' }}>
              <div className="stepper-group">
                {([-5, -1, 1, 5] as const).map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    className="step-btn tnum"
                    onClick={() =>
                      onUpdateExtraSlot({
                        offsetMin: Math.min(
                          -5,
                          Math.max(-180, state.extraSlot.offsetMin + delta)
                        ),
                      })
                    }
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </button>
                ))}
              </div>

              <div className="preset-row">
                {EXTRA_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`preset-chip tnum ${
                      state.extraSlot.offsetMin === p ? 'active' : ''
                    }`}
                    onClick={() => onUpdateExtraSlot({ offsetMin: p })}
                  >
                    {p}m
                  </button>
                ))}
              </div>
            </div>

            <div className="row-between">
              <span
                style={{
                  fontSize: '12.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <Lock size={13} color="var(--gold)" /> Lock slot from shifting
                main 20-page cursor
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={state.extraSlot.locked}
                className={`switch-btn ${state.extraSlot.locked ? 'on' : ''}`}
                onClick={() =>
                  onUpdateExtraSlot({ locked: !state.extraSlot.locked })
                }
              >
                <span className="switch-knob" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3. Tilawa Pronunciation Mode & Strictness */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: '10px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: '15.5px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <Cpu size={16} color="var(--accent)" /> Tilawa AI &amp;
            Pronunciation Rules
          </h2>
          <button
            type="button"
            className="btn-chip"
            onClick={onOpenModelModal}
          >
            {state.tilawa.modelReady ? 'Model Ready' : '25 MB Setup'}
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="row-between">
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: 700 }}>
                Pronunciation Mode (Tajweed Scorer)
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                Checks madd, shaddah, ghunnah, qalqalah, tafkheem &amp; makharij
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.tilawa.pronunciation}
              className={`switch-btn ${
                state.tilawa.pronunciation ? 'on' : ''
              }`}
              onClick={() =>
                onUpdateTilawa({ pronunciation: !state.tilawa.pronunciation })
              }
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div>
            <div className="row-between" style={{ marginBottom: '6px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700 }}>
                Pronunciation Strictness (Min Confidence)
              </span>
              <span className="badge accent tnum">
                {Math.round(state.tilawa.minConfidence * 100)}%
              </span>
            </div>
            <div className="preset-row">
              {(
                [
                  { val: 0.5, label: 'Gentle (50%)' },
                  { val: 0.6, label: 'Balanced (60%)' },
                  { val: 0.75, label: 'Strict (75%)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  className={`preset-chip ${
                    Math.abs(state.tilawa.minConfidence - opt.val) < 0.03
                      ? 'active'
                      : ''
                  }`}
                  onClick={() => onUpdateTilawa({ minConfidence: opt.val })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="row-between">
            <span style={{ fontSize: '13px', fontWeight: 650 }}>
              Confirm mistakes after
            </span>
            <div className="preset-row">
              <button
                type="button"
                className={`preset-chip ${
                  state.tilawa.confirmMode === 'next-word' ? 'active' : ''
                }`}
                onClick={() => onUpdateTilawa({ confirmMode: 'next-word' })}
              >
                Next Word
              </button>
              <button
                type="button"
                className={`preset-chip ${
                  state.tilawa.confirmMode === 'delay' ? 'active' : ''
                }`}
                onClick={() => onUpdateTilawa({ confirmMode: 'delay' })}
              >
                2.5s Delay
              </button>
            </div>
          </div>

          <div className="row-between">
            <span style={{ fontSize: '13px', fontWeight: 650 }}>
              Count self-corrections in mistakes
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={state.tilawa.countSelfCorrections}
              className={`switch-btn ${
                state.tilawa.countSelfCorrections ? 'on' : ''
              }`}
              onClick={() =>
                onUpdateTilawa({
                  countSelfCorrections: !state.tilawa.countSelfCorrections,
                })
              }
            >
              <span className="switch-knob" />
            </button>
          </div>
        </div>
      </section>

      {/* 4. 48-Hour Local Notification Queue & Android Doze Guidance */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: '8px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: '15.5px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <Bell size={16} color="var(--accent)" /> 48-Hour Alarm Queue (
            {queuedAlarms.length})
          </h2>

          {notifPermission === 'granted' ? (
            <span className="badge accent">
              <CheckCircle2 size={12} /> Enabled
            </span>
          ) : (
            <button
              type="button"
              className="btn-chip"
              onClick={handleEnableNotifications}
            >
              Allow Alerts
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
            maxHeight: '150px',
            overflowY: 'auto',
            marginBottom: '10px',
          }}
        >
          {queuedAlarms.slice(0, 6).map((a) => (
            <div
              key={a.id}
              className="row-between tnum"
              style={{
                fontSize: '12px',
                padding: '6px 10px',
                borderRadius: '10px',
                background: 'var(--bg-subtle)',
              }}
            >
              <span>
                <strong>{a.slotLabel}</strong> • {a.pagesLabel}
              </span>
              <span style={{ color: 'var(--ink-muted)' }}>
                {a.dateKey.slice(5)} {formatCairoTime(a.fireAt)}
              </span>
            </div>
          ))}
        </div>

        <div className="callout-box warn">
          <strong
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <ShieldAlert size={14} /> Android 12+ Exact Alarms &amp; Doze
          </strong>
          <span>
            In the Capacitor native build, keep{' '}
            <code>SCHEDULE_EXACT_ALARM</code> enabled and exempt the app from
            battery optimization so Doze never delays post-prayer reading alerts.
          </span>
        </div>
      </section>

      {/* 5. Nice-to-have: Imbaba Coordinates Anchor, GPS Re-anchor & AlAdhan method=5 Cross-Check */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: '8px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: '15.5px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <MapPin size={16} color="var(--accent)" /> Coordinates &amp; Survey
            Verification
          </h2>
          <span className="badge tnum">
            {state.location.lat}, {state.location.lng}
          </span>
        </div>

        <p
          style={{
            margin: '0 0 10px',
            fontSize: '12.5px',
            color: 'var(--ink-muted)',
          }}
        >
          Default anchor: <strong>Imbaba, Giza</strong> (
          <code>30.0763, 31.2089</code>) in <code>Africa/Cairo</code> using{' '}
          <code>CalculationMethod.Egyptian()</code>.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="btn-chip"
            onClick={handleGpsReanchor}
          >
            <Navigation size={13} /> GPS Re-anchor
          </button>

          <button
            type="button"
            className="btn-chip"
            onClick={() => {
              onUpdateLocation({ ...IMBABA_ANCHOR });
              setGpsStatus('Restored Imbaba, Giza (30.0763, 31.2089).');
            }}
          >
            <RefreshCw size={13} /> Reset to Imbaba
          </button>

          <button
            type="button"
            className="btn-chip"
            disabled={crossCheckLoading}
            onClick={handleAlAdhanCrossCheck}
          >
            <Globe size={13} />{' '}
            {crossCheckLoading
              ? 'Checking…'
              : 'Cross-Check AlAdhan (method=5)'}
          </button>
        </div>

        {gpsStatus && (
          <div
            style={{
              marginTop: '8px',
              fontSize: '12px',
              color: 'var(--accent)',
              fontWeight: 650,
            }}
          >
            {gpsStatus}
          </div>
        )}

        {crossCheckError && (
          <div className="callout-box warn" style={{ marginTop: '10px' }}>
            <span>{crossCheckError}</span>
          </div>
        )}

        {crossCheckRows && (
          <div className="table-scroll" style={{ marginTop: '10px' }}>
            <table className="schedule-table">
              <thead>
                <tr>
                  <th>Prayer</th>
                  <th>Local adhan-js</th>
                  <th>AlAdhan method=5</th>
                  <th>Delta</th>
                </tr>
              </thead>
              <tbody>
                {crossCheckRows.map((r) => (
                  <tr key={r.prayer}>
                    <td style={{ fontWeight: 700 }}>{r.prayer}</td>
                    <td>{r.localTime}</td>
                    <td>{r.apiTime}</td>
                    <td>
                      <span className="badge accent">
                        {r.diffMin <= 1 ? 'Exact (±1m)' : `${r.diffMin}m`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
};
