import React, { useState } from 'react';
import {
  Award,
  Calendar,
  Flame,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { AppState, ComputedDaySchedule } from '../types';
import {
  addCairoDays,
  formatCairoTime,
  formatPageRange,
  getCairoDateParts,
} from '../lib/prayers';

interface Props {
  state: AppState;
  sevenDays: ComputedDaySchedule[];
  pagesReadToday: number;
  streakDays: number;
  projectedFinishDateLabel: string;
  daysRemainingForKhatma: number;
  onJumpToPage: (page: number) => void;
}

export const PreviewStreakScreen: React.FC<Props> = ({
  state,
  sevenDays,
  pagesReadToday,
  streakDays,
  projectedFinishDateLabel,
  daysRemainingForKhatma,
  onJumpToPage,
}) => {
  const [tableMode, setTableMode] = useState<'reading' | 'adhan'>('reading');

  const mushafPct = Math.min(
    100,
    Math.round(((state.cursorPage - 1) / 604) * 100)
  );
  const currentJuz = Math.min(30, Math.floor((state.cursorPage - 1) / 20) + 1);

  // Build last 7 days heatmap (nice-to-have)
  const now = new Date();
  const last7Heatmap = Array.from({ length: 7 }, (_, i) => {
    const d = addCairoDays(now, i - 6);
    const parts = getCairoDateParts(d);
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      weekday: 'narrow',
    }).format(d);
    const count = state.completedSlots[parts.dateKey]?.length ?? 0;
    const extra = Boolean(state.completedExtra[parts.dateKey]);
    return {
      dateKey: parts.dateKey,
      dayNum: parts.day,
      weekday,
      count,
      extra,
      isToday: i === 6,
    };
  });

  return (
    <>
      {/* Top KPI Cards */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '10px',
        }}
        aria-label="Streak and Khatma summary"
      >
        <div className="card" style={{ padding: '14px' }}>
          <div className="badge gold" style={{ marginBottom: '8px' }}>
            <Flame size={13} /> Daily Streak
          </div>
          <div
            className="tnum"
            style={{ fontSize: '26px', fontWeight: 800, lineHeight: 1.1 }}
          >
            {streakDays} {streakDays === 1 ? 'day' : 'days'}
          </div>
          <div
            style={{
              fontSize: '12px',
              color: 'var(--ink-muted)',
              marginTop: '4px',
            }}
          >
            Today: <strong className="tnum">{pagesReadToday}</strong> /{' '}
            {state.dailyPagesGoal} pages
          </div>
        </div>

        <div className="card" style={{ padding: '14px' }}>
          <div className="badge accent" style={{ marginBottom: '8px' }}>
            <Sparkles size={13} /> Khatma Finish
          </div>
          <div
            className="tnum"
            style={{ fontSize: '18px', fontWeight: 800, lineHeight: 1.25 }}
          >
            {projectedFinishDateLabel}
          </div>
          <div
            style={{
              fontSize: '12px',
              color: 'var(--ink-muted)',
              marginTop: '4px',
            }}
          >
            ~{daysRemainingForKhatma}d left at {state.dailyPagesGoal}p/day
          </div>
        </div>
      </section>

      {/* 604-Page Mushaf Completion Bar */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: '8px' }}>
          <span
            style={{
              fontSize: '14.5px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Award size={16} color="var(--accent)" /> Madani Mushaf Progress
          </span>
          <span className="badge accent tnum">
            Page {state.cursorPage} / 604 ({mushafPct}%)
          </span>
        </div>

        <div className="progress-track" style={{ height: '12px' }}>
          <div
            className="progress-bar"
            style={{ width: `${Math.max(2, mushafPct)}%` }}
          />
        </div>

        <div
          className="row-between"
          style={{
            marginTop: '8px',
            fontSize: '12px',
            color: 'var(--ink-muted)',
          }}
        >
          <span>Approx. Juz {currentJuz} of 30</span>
          <button
            type="button"
            onClick={() => onJumpToPage(state.cursorPage)}
            style={{
              border: 0,
              background: 'transparent',
              color: 'var(--accent)',
              fontWeight: 700,
              padding: 0,
            }}
          >
            Open Cursor Page →
          </button>
        </div>
      </section>

      {/* Nice-to-have: 7-Day Activity Heatmap */}
      <section className="card">
        <div className="row-between" style={{ marginBottom: '10px' }}>
          <span
            style={{
              fontSize: '14px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <TrendingUp size={15} color="var(--gold)" /> Last 7 Days Consistency
          </span>
          <span style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
            5 dots = 20 pages
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: '6px',
          }}
        >
          {last7Heatmap.map((cell) => (
            <div
              key={cell.dateKey}
              style={{
                background: cell.isToday
                  ? 'var(--accent-soft)'
                  : 'var(--bg-subtle)',
                border: cell.isToday
                  ? '1px solid var(--accent)'
                  : '1px solid transparent',
                borderRadius: '14px',
                padding: '8px 4px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: 'var(--ink-muted)',
                }}
              >
                {cell.weekday}
              </span>
              <span className="tnum" style={{ fontSize: '13px', fontWeight: 750 }}>
                {cell.dayNum}
              </span>
              <div style={{ display: 'flex', gap: '2px' }}>
                {[0, 1, 2, 3, 4].map((dotIdx) => (
                  <span
                    key={dotIdx}
                    style={{
                      width: '5px',
                      height: '5px',
                      borderRadius: '50%',
                      background:
                        dotIdx < cell.count
                          ? 'var(--accent)'
                          : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Computed 7-Day Prayer & Reading Schedule Table */}
      <section className="card">
        <div
          className="row-between"
          style={{ marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}
        >
          <span
            style={{
              fontSize: '14.5px',
              fontWeight: 750,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Calendar size={16} color="var(--accent)" /> 7-Day Imbaba Schedule
          </span>

          <div className="preset-row">
            <button
              type="button"
              className={`preset-chip ${
                tableMode === 'reading' ? 'active' : ''
              }`}
              onClick={() => setTableMode('reading')}
            >
              Reading Start
            </button>
            <button
              type="button"
              className={`preset-chip ${tableMode === 'adhan' ? 'active' : ''}`}
              onClick={() => setTableMode('adhan')}
            >
              Adhan Times
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="schedule-table">
            <thead>
              <tr>
                <th>Day</th>
                {state.extraSlot.enabled && <th>Extra</th>}
                <th>Fajr</th>
                <th>Dhuhr</th>
                <th>Asr</th>
                <th>Maghrib</th>
                <th>Isha</th>
                <th>Projected Pages</th>
              </tr>
            </thead>
            <tbody>
              {sevenDays.map((day, idx) => {
                const dayPages = [
                  day.slots[0].assignedPages[0],
                  day.slots[4].assignedPages[3],
                ];
                return (
                  <tr key={day.dateKey}>
                    <td style={{ fontWeight: 700 }}>
                      {idx === 0 ? 'Today' : day.weekdayShort}{' '}
                      <span
                        style={{
                          color: 'var(--ink-muted)',
                          fontWeight: 500,
                        }}
                      >
                        {day.dateLabel}
                      </span>
                    </td>
                    {state.extraSlot.enabled && (
                      <td style={{ color: 'var(--gold)' }}>
                        {formatCairoTime(day.extraSlot.readingTime)}
                      </td>
                    )}
                    {day.slots.map((s) => (
                      <td key={s.id}>
                        {formatCairoTime(
                          tableMode === 'reading' ? s.readingTime : s.prayerTime
                        )}
                      </td>
                    ))}
                    <td>
                      <button
                        type="button"
                        onClick={() => onJumpToPage(dayPages[0])}
                        style={{
                          border: 0,
                          background: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          borderRadius: '8px',
                          padding: '3px 8px',
                          fontWeight: 700,
                          fontSize: '11.5px',
                        }}
                      >
                        {formatPageRange(dayPages)}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};
