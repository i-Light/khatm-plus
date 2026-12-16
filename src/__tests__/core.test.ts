import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_STATE, sanitizeState } from '../lib/storage';
import {
  buildDaySchedule,
  buildSevenDayPreview,
  computeEgyptianPrayerTimesForCairoDay,
  computeStreakAndTodayStats,
  getFourPageRange,
  wrapMushafPage,
} from '../lib/prayers';
import { build48HourAlarmPlan } from '../lib/notifications';
import { extractWordRules, resolvePagePassages } from '../lib/mushaf';
import type { MushafDataset } from '../types';

describe('Offline Tajweed & Prayer Reader Core Engine', () => {
  it('computes strictly ordered Egyptian Survey prayer times for Imbaba (30.0763, 31.2089)', () => {
    const sampleDay = new Date('2026-12-16T08:00:00Z');
    const times = computeEgyptianPrayerTimesForCairoDay(
      sampleDay,
      30.0763,
      31.2089
    );
    expect(times.dateKey).toBe('2026-12-16');
    expect(times.fajr.getTime()).toBeLessThan(times.sunrise.getTime());
    expect(times.sunrise.getTime()).toBeLessThan(times.dhuhr.getTime());
    expect(times.dhuhr.getTime()).toBeLessThan(times.asr.getTime());
    expect(times.asr.getTime()).toBeLessThan(times.maghrib.getTime());
    expect(times.maghrib.getTime()).toBeLessThan(times.isha.getTime());
  });

  it('wraps 4-page Mushaf ranges cleanly modulo 604', () => {
    expect(wrapMushafPage(1)).toBe(1);
    expect(wrapMushafPage(604)).toBe(604);
    expect(wrapMushafPage(605)).toBe(1);
    expect(wrapMushafPage(0)).toBe(604);
    expect(getFourPageRange(603)).toEqual([603, 604, 1, 2]);
  });

  it('assigns 20 pages across 5 daily prayers and projects 7 days (140 pages)', () => {
    const state = structuredClone(DEFAULT_STATE);
    state.cursorPage = 1;
    const now = new Date('2026-12-16T04:00:00Z');
    const preview = buildSevenDayPreview(state, now);
    expect(preview).toHaveLength(7);
    expect(preview[0].slots[0].assignedPages).toEqual([1, 2, 3, 4]);
    expect(preview[0].slots[4].assignedPages).toEqual([17, 18, 19, 20]);
    expect(preview[1].slots[0].assignedPages).toEqual([21, 22, 23, 24]);
    expect(preview[6].slots[4].assignedPages).toEqual([137, 138, 139, 140]);
  });

  it('queues future alarms across a 48-hour window (today + tomorrow)', () => {
    const state = structuredClone(DEFAULT_STATE);
    const earlyMorning = new Date('2026-12-16T01:00:00Z'); // 03:00 Cairo (before Extra & Fajr)
    const plan = build48HourAlarmPlan(state, earlyMorning);
    // 2 days * (5 prayers + 1 extra slot) = 12 alarms queued
    expect(plan.length).toBe(12);
    expect(plan[0].slotLabel).toContain('Pre-Fajr');
  });

  it('computes daily streak and Khatma projection accurately', () => {
    const state = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 41,
      completedSlots: {
        '2026-12-14': ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
        '2026-12-15': ['fajr', 'dhuhr', 'asr'],
        '2026-12-16': ['fajr', 'dhuhr'],
      },
    });
    const stats = computeStreakAndTodayStats(
      state,
      new Date('2026-12-16T12:00:00Z')
    );
    expect(stats.pagesReadToday).toBe(8);
    expect(stats.streakDays).toBe(3);
    expect(stats.yesterdayMissedSlots).toBe(2);
    expect(stats.daysRemainingForKhatma).toBe(Math.ceil((604 - 40) / 20));
  });

  it('verifies bundled 604-page Mushaf JSON integrity, Tajweed spans, and passage extraction', () => {
    const mushafPath = path.resolve(
      process.cwd(),
      'public/data/mushaf-604.json'
    );
    const raw = fs.readFileSync(mushafPath, 'utf-8');
    const dataset = JSON.parse(raw) as MushafDataset;

    expect(dataset.surahs).toHaveLength(114);
    expect(dataset.pages).toHaveLength(604);

    // Page 1 is Al-Fatihah 1:1..7
    const p1 = dataset.pages[0];
    expect(resolvePagePassages(p1)).toEqual([
      { surah: 1, fromAyah: 1, toAyah: 7 },
    ]);

    // Page 604 contains Surahs 112, 113, 114
    const p604 = dataset.pages[603];
    expect(resolvePagePassages(p604)).toEqual([
      { surah: 112, fromAyah: 1, toAyah: 4 },
      { surah: 113, fromAyah: 1, toAyah: 5 },
      { surah: 114, fromAyah: 1, toAyah: 6 },
    ]);

    // Extract Tajweed rules on Al-Fatihah 1:1 word 3 (ٱلرَّحْمَـٰنِ)
    const rules = extractWordRules(p1.a[0].w[2]);
    expect(rules.length).toBeGreaterThan(0);
  });

  it(' ensures Today schedule preserves completed slot page ranges after advancing cursor +4', () => {
    const now = new Date('2026-12-16T08:00:00Z');
    const state = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 5, // advanced from 1 -> 5 after completing Fajr
      completedSlots: {
        '2026-12-16': ['fajr'],
      },
    });
    const { schedule } = buildDaySchedule(state, now, state.cursorPage);
    expect(schedule.slots[0].done).toBe(true);
    expect(schedule.slots[0].assignedPages).toEqual([1, 2, 3, 4]);
    expect(schedule.slots[1].done).toBe(false);
    expect(schedule.slots[1].assignedPages).toEqual([5, 6, 7, 8]);
  });
});
