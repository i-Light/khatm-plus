import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_STATE, sanitizeState } from "../lib/storage";
import { sha256PureJs } from "../engine/tilawaWebEngine";
import {
  buildDaySchedule,
  buildSevenDayPreview,
  computeEgyptianPrayerTimesForCairoDay,
  computeStreakAndTodayStats,
  getFourPageRange,
  wrapMushafPage,
} from "../lib/prayers";
import { build48HourAlarmPlan } from "../lib/notifications";

describe("Offline King Fahd Tajweed & Imbaba Prayer Reader Core", () => {
  it("computes strictly ordered Egyptian Survey prayer times for Imbaba (30.0763, 31.2089)", () => {
    const sampleDay = new Date("2026-12-16T08:00:00Z");
    const times = computeEgyptianPrayerTimesForCairoDay(
      sampleDay,
      30.0763,
      31.2089
    );
    expect(times.dateKey).toBe("2026-12-16");
    expect(times.fajr.getTime()).toBeLessThan(times.sunrise.getTime());
    expect(times.sunrise.getTime()).toBeLessThan(times.dhuhr.getTime());
    expect(times.dhuhr.getTime()).toBeLessThan(times.asr.getTime());
    expect(times.asr.getTime()).toBeLessThan(times.maghrib.getTime());
    expect(times.maghrib.getTime()).toBeLessThan(times.isha.getTime());
  });

  it("wraps 4-page Mushaf ranges cleanly modulo 604", () => {
    expect(wrapMushafPage(1)).toBe(1);
    expect(wrapMushafPage(604)).toBe(604);
    expect(wrapMushafPage(605)).toBe(1);
    expect(wrapMushafPage(0)).toBe(604);
    expect(getFourPageRange(603)).toEqual([603, 604, 1, 2]);
  });

  it("assigns 20 pages across 5 daily prayers and projects 7 days (140 pages)", () => {
    const state = structuredClone(DEFAULT_STATE);
    state.cursorPage = 1;
    const now = new Date("2026-12-16T04:00:00Z");
    const preview = buildSevenDayPreview(state, now);
    expect(preview).toHaveLength(7);
    expect(preview[0].slots[0].assignedPages).toEqual([1, 2, 3, 4]);
    expect(preview[0].slots[4].assignedPages).toEqual([17, 18, 19, 20]);
    expect(preview[1].slots[0].assignedPages).toEqual([21, 22, 23, 24]);
    expect(preview[6].slots[4].assignedPages).toEqual([137, 138, 139, 140]);
  });

  it("queues future alarms across a 48-hour window (today + tomorrow)", () => {
    const state = structuredClone(DEFAULT_STATE);
    const earlyMorning = new Date("2026-12-16T01:00:00Z");
    const plan = build48HourAlarmPlan(state, earlyMorning);
    expect(plan.length).toBe(12);
    expect(plan[0].slotLabel).toContain("Pre-Fajr");
  });

  it("computes daily streak and Khatma projection accurately", () => {
    const state = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 41,
      completedSlots: {
        "2026-12-14": ["fajr", "dhuhr", "asr", "maghrib", "isha"],
        "2026-12-15": ["fajr", "dhuhr", "asr"],
        "2026-12-16": ["fajr", "dhuhr"],
      },
    });
    const stats = computeStreakAndTodayStats(
      state,
      new Date("2026-12-16T12:00:00Z")
    );
    expect(stats.pagesReadToday).toBe(8);
    expect(stats.streakDays).toBe(3);
    expect(stats.yesterdayMissedSlots).toBe(2);
    expect(stats.daysRemainingForKhatma).toBe(Math.ceil((604 - 40) / 20));
  });

  it("verifies King Fahd Complex 604-page fonts, colr_layers.bin, surahs.tsv, verses.tsv, and ref-v3.bin assets", () => {
    const root = process.cwd();
    const surahsLines = fs
      .readFileSync(path.join(root, "public/assets/data/surahs.tsv"), "utf-8")
      .trim()
      .split(/\r?\n/);
    const versesLines = fs
      .readFileSync(path.join(root, "public/assets/data/verses.tsv"), "utf-8")
      .trim()
      .split(/\r?\n/);
    const colrStat = fs.statSync(
      path.join(root, "public/assets/data/colr_layers.bin")
    );
    const refStat = fs.statSync(
      path.join(root, "public/assets/tilawa/ref-v3.bin")
    );
    const pageFonts = fs
      .readdirSync(path.join(root, "public/assets/fonts/pages"))
      .filter((f) => f.endsWith(".ttf"));

    expect(surahsLines).toHaveLength(114);
    expect(versesLines).toHaveLength(6236);
    expect(colrStat.size).toBeGreaterThan(800_000);
    expect(refStat.size).toBeGreaterThan(1_000_000);
    expect(pageFonts).toHaveLength(604);
  });

  it("ensures Today schedule preserves completed slot page ranges after advancing cursor +4", () => {
    const now = new Date("2026-12-16T08:00:00Z");
    const state = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 5,
      completedSlots: {
        "2026-12-16": ["fajr"],
      },
    });
    const { schedule } = buildDaySchedule(state, now, state.cursorPage);
    expect(schedule.slots[0].done).toBe(true);
    expect(schedule.slots[0].assignedPages).toEqual([1, 2, 3, 4]);
    expect(schedule.slots[1].done).toBe(false);
    expect(schedule.slots[1].assignedPages).toEqual([5, 6, 7, 8]);
  });

  it("verifies HTTP-safe pure-JS SHA-256 fallback and bundled local 25 MB Tilawa Lite ONNX model", () => {
    const abcBytes = new TextEncoder().encode("abc");
    expect(sha256PureJs(abcBytes)).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );

    const modelPath = path.join(
      process.cwd(),
      "public/model/tilawa-v2-lite-c16-l128-int8-v1.onnx"
    );
    const stat = fs.statSync(modelPath);
    expect(stat.size).toBe(24_684_101);
    const digest = crypto
      .createHash("sha256")
      .update(fs.readFileSync(modelPath))
      .digest("hex");
    expect(digest).toBe(
      "46a9eb19dd20174dd7236364202f98d6f35027c6aba9e1c550d4ad69f34557af"
    );
  });
});
