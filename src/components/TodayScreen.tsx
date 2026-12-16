import React from 'react';
import {
  Bell,
  BookOpen,
  Check,
  Clock,
  Flame,
  Lock,
  MapPin,
  RotateCcw,
  Sparkles,
  Sunrise,
} from 'lucide-react';
import type {
  AppState,
  ComputedDaySchedule,
  MushafDataset,
  PrayerId,
} from '../types';
import {
  describePageRangeContext,
} from '../lib/mushaf';
import {
  formatCairoTime,
  formatPageRange,
  type NextSlotCountdown,
} from '../lib/prayers';

interface Props {
  state: AppState;
  dataset: MushafDataset | null;
  todaySchedule: ComputedDaySchedule;
  countdown: NextSlotCountdown;
  pagesReadToday: number;
  slotsDoneToday: number;
  streakDays: number;
  yesterdayMissedSlots: number;
  onOpenReaderForSlot: (pages: number[], slotId?: PrayerId | 'extra') => void;
  onToggleSlotDone: (slotId: PrayerId) => void;
  onToggleExtraDone: () => void;
  onAdvanceCatchUp: (pagesCount: number) => void;
}

function formatDurationClock(totalSec: number): string {
  if (totalSec <= 0) return 'Window Open Now';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export const TodayScreen: React.FC<Props> = ({
  state,
  dataset,
  todaySchedule,
  countdown,
  pagesReadToday,
  slotsDoneToday,
  streakDays,
  yesterdayMissedSlots,
  onOpenReaderForSlot,
  onToggleSlotDone,
  onToggleExtraDone,
  onAdvanceCatchUp,
}) => {
  const [dismissedCatchup, setDismissedCatchup] = React.useState(false);

  const goalPages = state.dailyPagesGoal || 20;
  const ringRadius = 35;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dailyFrac = Math.min(1, pagesReadToday / goalPages);
  const strokeDashoffset = ringCircumference * (1 - dailyFrac);

  return (
    <>
      {/* Hero Countdown & Daily 20-Page Ring */}
      <section className="hero-card" aria-label="Today progress and next slot">
        <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
          <span className="badge accent">
            <MapPin size={12} /> {state.location.label} • Egyptian Survey
          </span>
          <span className="badge gold tnum">
            <Flame size={12} /> {streakDays}d streak • Cursor p.{' '}
            {state.cursorPage}
          </span>
        </div>

        <div className="hero-grid">
          <div className="ring-wrap" aria-label="Daily page goal ring">
            <svg width="84" height="84" viewBox="0 0 84 84">
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke="var(--border)"
                strokeWidth="7"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 42 42)"
                style={{ transition: 'stroke-dashoffset 280ms ease' }}
              />
            </svg>
            <div className="ring-center tnum">
              <span className="ring-pages">
                {pagesReadToday}/{goalPages}
              </span>
              <span className="ring-sub">pages</span>
            </div>
          </div>

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '11.5px',
                fontWeight: 700,
                color: 'var(--ink-muted)',
                marginBottom: '2px',
              }}
            >
              {todaySchedule.weekdayShort}, {todaySchedule.dateLabel}
              {todaySchedule.hijriLabel ? ` • ${todaySchedule.hijriLabel}` : ''}
            </div>
            <h1 className="countdown-title">{countdown.label}</h1>
            <div className="countdown-clock tnum">
              {formatDurationClock(countdown.remainingSec)}
            </div>
            <div
              style={{
                fontSize: '12px',
                color: 'var(--ink-muted)',
                marginTop: '2px',
              }}
            >
              {countdown.sublabel} →{' '}
              <strong className="tnum">
                {formatCairoTime(countdown.targetTime)}
              </strong>
            </div>
          </div>
        </div>

        <div className="hero-cta-row">
          <button
            type="button"
            className="btn-primary"
            style={{ flex: 1 }}
            onClick={() =>
              onOpenReaderForSlot(countdown.pages, countdown.slotId)
            }
          >
            <BookOpen size={16} />
            Read {formatPageRange(countdown.pages)} Now
          </button>
          <div
            className="badge"
            style={{
              padding: '0 12px',
              borderRadius: '14px',
              fontSize: '12px',
            }}
            title="Sunrise in Imbaba (Shuruq)"
          >
            <Sunrise size={14} />{' '}
            <span className="tnum">
              {formatCairoTime(todaySchedule.sunrise)}
            </span>
          </div>
        </div>
      </section>

      {/* Nice-to-have: Manual one-day catch-up nudge */}
      {yesterdayMissedSlots > 0 && !dismissedCatchup && (
        <section className="callout-box warn" aria-label="One-day catch-up">
          <div className="row-between">
            <strong>
              Yesterday had {yesterdayMissedSlots} unfinished slot
              {yesterdayMissedSlots > 1 ? 's' : ''} ({yesterdayMissedSlots * 4}{' '}
              pages)
            </strong>
            <button
              type="button"
              onClick={() => setDismissedCatchup(true)}
              style={{
                border: 0,
                background: 'transparent',
                fontSize: '11.5px',
                color: 'var(--ink-muted)',
              }}
            >
              Dismiss
            </button>
          </div>
          <span>
            Your cursor automatically stayed at{' '}
            <strong>p. {state.cursorPage}</strong> so nothing was skipped. Read
            from where you are, or jump ahead if you read offline on paper.
          </span>
          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
            <button
              type="button"
              className="btn-chip"
              onClick={() => {
                onAdvanceCatchUp(4);
                setDismissedCatchup(true);
              }}
            >
              <RotateCcw size={13} /> Advance +4p read on paper
            </button>
          </div>
        </section>
      )}

      {/* Section Header */}
      <div className="row-between" style={{ padding: '0 2px' }}>
        <h2 style={{ margin: 0, fontSize: '15.5px', fontWeight: 750 }}>
          Today&rsquo;s Prayer &amp; Wird Timeline
        </h2>
        <span
          className="tnum"
          style={{ fontSize: '12px', color: 'var(--ink-muted)' }}
        >
          {slotsDoneToday}/5 slots done
        </span>
      </div>

      <section className="timeline-list" aria-label="Prayer slots">
        {/* Optional Locked Extra Reading Slot (Pre-Fajr) */}
        {todaySchedule.extraSlot.enabled && (
          <article
            className={`slot-card is-extra ${
              todaySchedule.extraSlot.done ? 'is-done' : ''
            }`}
          >
            <div className="slot-top">
              <div>
                <div className="slot-prayer-name">
                  <span className="slot-name-en">Extra Reading</span>
                  <span className="slot-name-ar">ورد السحر</span>
                </div>
                <div className="slot-times tnum">
                  <span>
                    Fajr {todaySchedule.extraSlot.offsetMin} min anchor
                  </span>
                  <span>→</span>
                  <span className="reading-pill">
                    <Clock size={11} style={{ verticalAlign: '-1px' }} />{' '}
                    {formatCairoTime(todaySchedule.extraSlot.readingTime)}
                  </span>
                </div>
              </div>
              <span className="badge gold">
                {todaySchedule.extraSlot.locked ? (
                  <>
                    <Lock size={11} /> Locked
                  </>
                ) : (
                  <>
                    <Sparkles size={11} /> Bonus
                  </>
                )}
              </span>
            </div>

            <div className="slot-bottom">
              <div className="pages-meta">
                <span className="pages-range">
                  Bonus Review / Tahajjud Wird
                </span>
                <span className="pages-surah">
                  Opens current cursor p. {state.cursorPage} without shifting
                  prayer slots
                </span>
              </div>
              <div className="slot-actions">
                <button
                  type="button"
                  className="btn-chip"
                  onClick={() =>
                    onOpenReaderForSlot(
                      todaySchedule.slots[0]?.assignedPages ?? [
                        state.cursorPage,
                      ],
                      'extra'
                    )
                  }
                >
                  <BookOpen size={14} /> Read
                </button>
                <button
                  type="button"
                  className={`btn-done-toggle ${
                    todaySchedule.extraSlot.done ? 'done' : ''
                  }`}
                  onClick={onToggleExtraDone}
                >
                  <Check size={14} />
                  {todaySchedule.extraSlot.done ? 'Done' : 'Mark'}
                </button>
              </div>
            </div>
          </article>
        )}

        {/* 5 Read-Only Fajr–Isha Slots */}
        {todaySchedule.slots.map((slot) => {
          const isNext = countdown.slotId === slot.id && !slot.done;
          const contextText = describePageRangeContext(
            dataset,
            slot.assignedPages
          );

          return (
            <article
              key={slot.id}
              className={`slot-card ${slot.done ? 'is-done' : ''} ${
                isNext ? 'is-next' : ''
              }`}
            >
              <div className="slot-top">
                <div>
                  <div className="slot-prayer-name">
                    <span className="slot-name-en">{slot.nameEn}</span>
                    <span className="slot-name-ar">{slot.nameAr}</span>
                    {isNext && <span className="badge accent">Next</span>}
                  </div>
                  <div className="slot-times tnum">
                    <span title="Read-only Egyptian Survey Adhan time">
                      Adhan <strong>{formatCairoTime(slot.prayerTime)}</strong>
                    </span>
                    <span>•</span>
                    <span className="reading-pill">
                      <Bell size={11} style={{ verticalAlign: '-1px' }} /> Read{' '}
                      {formatCairoTime(slot.readingTime)} (+{slot.spacingMin}m)
                    </span>
                  </div>
                </div>

                <span
                  className="badge tnum"
                  title="Read-only computed prayer time"
                >
                  4 pages
                </span>
              </div>

              <div className="slot-bottom">
                <div className="pages-meta">
                  <span className="pages-range tnum">
                    {formatPageRange(slot.assignedPages)}
                  </span>
                  <span className="pages-surah">{contextText}</span>
                </div>

                <div className="slot-actions">
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() =>
                      onOpenReaderForSlot(slot.assignedPages, slot.id)
                    }
                  >
                    <BookOpen size={14} /> Open
                  </button>
                  <button
                    type="button"
                    className={`btn-done-toggle ${slot.done ? 'done' : ''}`}
                    onClick={() => onToggleSlotDone(slot.id)}
                    aria-pressed={slot.done}
                  >
                    <Check size={14} />
                    {slot.done ? 'Done' : 'Done +4p'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
};
