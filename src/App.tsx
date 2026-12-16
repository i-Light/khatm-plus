import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Clock,
  Cpu,
  Moon,
  SlidersHorizontal,
  Sun,
  Sunset,
  X,
} from 'lucide-react';
import type {
  AppState,
  MushafDataset,
  PrayerId,
  QueuedAlarmItem,
  ReaderTheme,
  TabId,
} from './types';
import {
  loadPersistedState,
  loadSyncFallbackState,
  savePersistedState,
} from './lib/storage';
import {
  buildSevenDayPreview,
  computeStreakAndTodayStats,
  getCairoDateParts,
  getNextSlotCountdown,
  wrapMushafPage,
} from './lib/prayers';
import {
  getNotificationPermissionStatus,
  reschedule48HourNotifications,
} from './lib/notifications';
import { loadMushafDataset } from './lib/mushaf';
import { inspectTilawaCache } from './lib/tilawaClient';
import { TodayScreen } from './components/TodayScreen';
import { ReaderScreen } from './components/ReaderScreen';
import { PreviewStreakScreen } from './components/PreviewStreakScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { ModelSetupModal } from './components/ModelSetupModal';

const THEME_ORDER: ReaderTheme[] = ['sepia', 'light', 'dark'];

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => loadSyncFallbackState());
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [dataset, setDataset] = useState<MushafDataset | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [modelModalOpen, setModelModalOpen] = useState<boolean>(false);
  const [activeSlotId, setActiveSlotId] = useState<PrayerId | 'extra' | null>(
    null
  );
  const [queuedAlarms, setQueuedAlarms] = useState<QueuedAlarmItem[]>([]);
  const [notifPermission, setNotifPermission] = useState<
    'granted' | 'denied' | 'prompt' | 'unsupported'
  >('prompt');
  const [toast, setToast] = useState<{ title: string; body: string } | null>(
    null
  );

  const lastCairoDateRef = useRef<string>(getCairoDateParts(new Date()).dateKey);

  // Sync persisted Capacitor Preferences + load 604-page Mushaf + inspect Tilawa Cache API
  useEffect(() => {
    let mounted = true;

    void loadPersistedState().then((persisted) => {
      if (!mounted) return;
      setState(persisted);
      if (!persisted.tilawa.firstRunDismissed && !persisted.tilawa.modelReady) {
        setModelModalOpen(true);
      }
    });

    void loadMushafDataset()
      .then((d) => {
        if (mounted) setDataset(d);
      })
      .catch((err) => {
        console.error('Mushaf load failed:', err);
      });

    void inspectTilawaCache().then((cacheInfo) => {
      if (!mounted || !cacheInfo.hasCachedModel) return;
      setState((prev) => ({
        ...prev,
        tilawa: {
          ...prev.tilawa,
          modelReady: true,
          cachedTier: cacheInfo.cachedTier,
        },
      }));
    });

    void getNotificationPermissionStatus().then((perm) => {
      if (mounted) setNotifPermission(perm);
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Sync data-theme attribute on documentElement
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.reader.theme);
  }, [state.reader.theme]);

  // Persist every state change
  useEffect(() => {
    void savePersistedState(state);
  }, [state]);

  // Live 1-second clock + 00:01 Africa/Cairo midnight rollover recalculation & reschedule trigger
  useEffect(() => {
    const interval = setInterval(() => {
      const tick = new Date();
      setNow(tick);
      const cairo = getCairoDateParts(tick);
      if (cairo.dateKey !== lastCairoDateRef.current) {
        lastCairoDateRef.current = cairo.dateKey;
        void reschedule48HourNotifications(
          state,
          (title, body) => setToast({ title, body }),
          tick
        ).then(setQueuedAlarms);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [state]);

  // Reschedule 48-hour alarm queue whenever spacing, extraSlot, location, or completions change
  useEffect(() => {
    void reschedule48HourNotifications(state, (title, body) =>
      setToast({ title, body })
    ).then(setQueuedAlarms);
  }, [
    state.spacingMin,
    state.extraSlot,
    state.location,
    state.completedSlots,
    state.completedExtra,
    state.cursorPage,
  ]);

  const sevenDays = useMemo(
    () => buildSevenDayPreview(state, now),
    [state, now]
  );
  const todaySchedule = sevenDays[0];
  const tomorrowSchedule = sevenDays[1];

  const countdown = useMemo(
    () => getNextSlotCountdown(todaySchedule, tomorrowSchedule, now),
    [todaySchedule, tomorrowSchedule, now]
  );

  const stats = useMemo(
    () => computeStreakAndTodayStats(state, now),
    [state, now]
  );

  const handleToggleSlotDone = useCallback((slotId: PrayerId) => {
    const todayKey = getCairoDateParts(new Date()).dateKey;
    setState((prev) => {
      const currentDone = prev.completedSlots[todayKey] ?? [];
      const alreadyDone = currentDone.includes(slotId);
      const nextDone = alreadyDone
        ? currentDone.filter((id) => id !== slotId)
        : [...currentDone, slotId];
      const nextCursor = alreadyDone
        ? wrapMushafPage(prev.cursorPage - 4)
        : wrapMushafPage(prev.cursorPage + 4);

      return {
        ...prev,
        cursorPage: nextCursor,
        completedSlots: {
          ...prev.completedSlots,
          [todayKey]: nextDone,
        },
        reader: {
          ...prev.reader,
          activeViewPage: alreadyDone
            ? prev.reader.activeViewPage
            : nextCursor,
        },
      };
    });
  }, []);

  const handleToggleExtraDone = useCallback(() => {
    const todayKey = getCairoDateParts(new Date()).dateKey;
    setState((prev) => {
      const wasDone = Boolean(prev.completedExtra[todayKey]);
      const shouldShiftCursor = !prev.extraSlot.locked;
      const nextCursor = shouldShiftCursor
        ? wrapMushafPage(prev.cursorPage + (wasDone ? -4 : 4))
        : prev.cursorPage;

      return {
        ...prev,
        cursorPage: nextCursor,
        completedExtra: {
          ...prev.completedExtra,
          [todayKey]: !wasDone,
        },
      };
    });
  }, []);

  const handleOpenReaderForSlot = useCallback(
    (pages: number[], slotId?: PrayerId | 'extra') => {
      const firstPage = wrapMushafPage(pages[0] ?? state.cursorPage);
      setActiveSlotId(slotId ?? null);
      setState((prev) => ({
        ...prev,
        reader: {
          ...prev.reader,
          activeViewPage: firstPage,
        },
      }));
      setActiveTab('reader');
    },
    [state.cursorPage]
  );

  const handleJumpToPage = useCallback((page: number) => {
    const valid = wrapMushafPage(page);
    setActiveSlotId(null);
    setState((prev) => ({
      ...prev,
      reader: {
        ...prev.reader,
        activeViewPage: valid,
      },
    }));
    setActiveTab('reader');
  }, []);

  const handleAdvanceCatchUp = useCallback((pagesCount: number) => {
    setState((prev) => {
      const nextCursor = wrapMushafPage(prev.cursorPage + pagesCount);
      return {
        ...prev,
        cursorPage: nextCursor,
        reader: {
          ...prev.reader,
          activeViewPage: nextCursor,
        },
      };
    });
  }, []);

  const handleUpdateReader = useCallback(
    (patch: Partial<AppState['reader']>) => {
      setState((prev) => ({
        ...prev,
        reader: { ...prev.reader, ...patch },
      }));
    },
    []
  );

  const handleUpdateTilawa = useCallback(
    (patch: Partial<AppState['tilawa']>) => {
      setState((prev) => ({
        ...prev,
        tilawa: { ...prev.tilawa, ...patch },
      }));
    },
    []
  );

  const handleCycleTheme = () => {
    const idx = THEME_ORDER.indexOf(state.reader.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    handleUpdateReader({ theme: next });
  };

  const activeSlotContext = useMemo(() => {
    if (!activeSlotId) return null;
    if (activeSlotId === 'extra') {
      return {
        slotId: 'extra' as const,
        label: 'Extra Pre-Fajr Wird',
        pages: todaySchedule.slots[0]?.assignedPages ?? [state.cursorPage],
        done: todaySchedule.extraSlot.done,
      };
    }
    const found = todaySchedule.slots.find((s) => s.id === activeSlotId);
    if (!found) return null;
    return {
      slotId: found.id,
      label: `${found.nameEn} Wird`,
      pages: found.assignedPages,
      done: found.done,
    };
  }, [activeSlotId, todaySchedule, state.cursorPage]);

  const ThemeIcon =
    state.reader.theme === 'dark'
      ? Moon
      : state.reader.theme === 'light'
      ? Sun
      : Sunset;

  return (
    <div className="app-outer">
      <div
        className={`phone-shell ${
          activeTab === 'reader' && state.reader.dualPage
            ? 'is-wide-spread'
            : ''
        }`}
      >
        {/* Top Mobile Bar */}
        <header className="top-bar">
          <div className="brand-cluster">
            <div className="brand-emblem" aria-hidden="true">
              و
            </div>
            <div className="brand-titles">
              <span className="brand-title">Wird &amp; Tilawa</span>
              <span className="brand-sub tnum">
                {state.location.label} • p. {state.cursorPage}/604
              </span>
            </div>
          </div>

          <div className="top-actions">
            <button
              type="button"
              className="ai-pill-btn"
              onClick={() => setModelModalOpen(true)}
              title="Manage Offline Tilawa ONNX Model"
            >
              <span
                className={`status-dot ${
                  state.tilawa.modelReady ? 'ready' : ''
                }`}
              />
              <Cpu size={13} />
              <span>
                {state.tilawa.modelReady
                  ? `AI ${(state.tilawa.cachedTier ?? 'lite').toUpperCase()}`
                  : '25 MB AI'}
              </span>
            </button>

            <button
              type="button"
              className="theme-cycle-btn"
              onClick={handleCycleTheme}
              title={`Theme: ${state.reader.theme} (tap to cycle)`}
              aria-label={`Switch theme (current: ${state.reader.theme})`}
            >
              <ThemeIcon size={16} />
            </button>
          </div>
        </header>

        {/* Live In-App Reading Alarm Toast */}
        {toast && (
          <div className="toast-banner" role="alert">
            <div>
              <strong>{toast.title}</strong>
              <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                {toast.body}
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setToast(null)}
              aria-label="Dismiss reminder"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Active Screen */}
        <main className="screen-body">
          {activeTab === 'today' && (
            <TodayScreen
              state={state}
              dataset={dataset}
              todaySchedule={todaySchedule}
              countdown={countdown}
              pagesReadToday={stats.pagesReadToday}
              slotsDoneToday={stats.slotsDoneToday}
              streakDays={stats.streakDays}
              yesterdayMissedSlots={stats.yesterdayMissedSlots}
              onOpenReaderForSlot={handleOpenReaderForSlot}
              onToggleSlotDone={handleToggleSlotDone}
              onToggleExtraDone={handleToggleExtraDone}
              onAdvanceCatchUp={handleAdvanceCatchUp}
            />
          )}

          {activeTab === 'reader' && (
            <ReaderScreen
              state={state}
              dataset={dataset}
              activeSlotContext={activeSlotContext}
              onUpdateReader={handleUpdateReader}
              onUpdateTilawa={handleUpdateTilawa}
              onCompleteActiveSlot={(id) =>
                id === 'extra'
                  ? handleToggleExtraDone()
                  : handleToggleSlotDone(id)
              }
              onOpenModelModal={() => setModelModalOpen(true)}
            />
          )}

          {activeTab === 'preview' && (
            <PreviewStreakScreen
              state={state}
              sevenDays={sevenDays}
              pagesReadToday={stats.pagesReadToday}
              streakDays={stats.streakDays}
              projectedFinishDateLabel={stats.projectedFinishDateLabel}
              daysRemainingForKhatma={stats.daysRemainingForKhatma}
              onJumpToPage={handleJumpToPage}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsScreen
              state={state}
              todaySchedule={todaySchedule}
              queuedAlarms={queuedAlarms}
              notifPermission={notifPermission}
              onUpdateSpacing={(prayer, minutes) =>
                setState((prev) => ({
                  ...prev,
                  spacingMin: { ...prev.spacingMin, [prayer]: minutes },
                }))
              }
              onApplySpacingToAll={(minutes) =>
                setState((prev) => ({
                  ...prev,
                  spacingMin: {
                    fajr: minutes,
                    dhuhr: minutes,
                    asr: minutes,
                    maghrib: minutes,
                    isha: minutes,
                  },
                }))
              }
              onUpdateExtraSlot={(patch) =>
                setState((prev) => ({
                  ...prev,
                  extraSlot: { ...prev.extraSlot, ...patch },
                }))
              }
              onUpdateTilawa={handleUpdateTilawa}
              onUpdateLocation={(location) =>
                setState((prev) => ({ ...prev, location }))
              }
              onRefreshNotifPermission={setNotifPermission}
              onOpenModelModal={() => setModelModalOpen(true)}
            />
          )}
        </main>

        {/* Bottom Thumb Navigation */}
        <nav className="bottom-nav" aria-label="Primary sections">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'today' ? 'active' : ''}`}
            onClick={() => setActiveTab('today')}
          >
            <Clock size={19} />
            <span>Today</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'reader' ? 'active' : ''}`}
            onClick={() => setActiveTab('reader')}
          >
            <BookOpen size={19} />
            <span>Mushaf</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => setActiveTab('preview')}
          >
            <CalendarDays size={19} />
            <span>7-Day</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <SlidersHorizontal size={19} />
            <span>Settings</span>
          </button>
        </nav>

        {/* Screen 5: First-Run / Offline Model Download Sheet */}
        <ModelSetupModal
          open={modelModalOpen}
          state={state}
          onUpdateTilawa={handleUpdateTilawa}
          onClose={() => setModelModalOpen(false)}
        />
      </div>
    </div>
  );
};
