import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_STATE,
  hasEstablishedUserActivity,
  sanitizeState,
  shouldAutoOpenOnboarding,
} from "../lib/storage";
import {
  computeKhatmPaceReflection,
  distributeDailyPagesToPrayers,
  resolveWordAudioPagesForScope,
} from "../lib/onboarding";
import {
  buildBundledTafsirUrls,
  buildMushafPageFontUrls,
  buildQuranTextAssetUrls,
} from "../data/offlineManager";
import { isLoopbackHost, sha256PureJs } from "../engine/tilawaWebEngine";
import {
  addCairoDays,
  applySlotPagesMutation,
  applyStopKhatmAtPosition,
  buildDaySchedule,
  buildSevenDayPreview,
  computeEgyptianPrayerTimesForCairoDay,
  computeStreakAndTodayStats,
  formatCairoTime,
  getCairoDateParts,
  getFourPageRange,
  getNextSlotCountdown,
  projectStateForTrack,
  resolveEffectiveTodayGoal,
  resolvePrayerVolumes,
  sumPrayerVolumes,
  wrapMushafPage,
} from "../lib/prayers";
import {
  detectInitialWorldLocation,
  inferAutoCalcMethod,
  resolveNearestWorldCity,
  searchWorldCities,
} from "../lib/worldLocations";
import {
  buildEligibleHeaderMessages,
  pickNextHeaderMessage,
  type HeaderMessageContext,
} from "../data/headerMessages";
import { formatFineRate } from "../components/SheikhRecitationSheet";
import { RecitationGuard } from "../engine/recitation-guard";
import {
  clampMonotonicSheikhWord,
  formatChapterStorageKey,
  formatMegabytes,
  lookupActiveWordAtMs,
  normalizeChapterTimings,
  POPULAR_SHEIKH_RECITERS,
} from "../engine/sheikhRecitationService";
import { build48HourAlarmPlan } from "../lib/notifications";
import {
  DEFAULT_TAFSIR_EDITIONS,
  getQuranComWordAudioUrl,
  type SurahInsightsData,
  type SurahIntroEntry,
  type WbwSurahData,
} from "../data/studyRepository";
import {
  formatWordAudioKey,
  formatWordCacheId,
} from "../engine/wordAudioService";
import {
  AUTHENTIC_SPECIAL_REWARDS,
  detectContextualRewards,
  NIYYAH_INTENTIONS,
} from "../data/niyyahRewardsData";
import { ArabicStrings, resolveIsArabic, toArabicDigits } from "../data/strings";
import { quranRepo } from "../data/quranRepository";
import {
  getQuranComRuleColor,
  parseQuranComTajweedMarkup,
  QURAN_COM_TAJWEED_RULES,
  QURAN_COM_UTHMANI_TAJWEED_CLASS_MAP,
  resolveSegmentColor,
} from "../data/quranComTajweed";
import {
  getNormalTextColor,
  getSurahHeaderLayerColor,
  getTajweedColor,
  getTajweedRuleSwatches,
} from "../data/themes";
import { encodeUthmanicHafsEndLigature } from "../components/TajweedCanvasRenderer";

describe("Offline King Fahd Tajweed & Prayer Wird Reader Core", () => {
  it("computes strictly ordered Egyptian Survey prayer times for Cairo (30.0444, 31.2357)", () => {
    const sampleDay = new Date("2026-12-16T08:00:00Z");
    const times = computeEgyptianPrayerTimesForCairoDay(
      sampleDay,
      30.0444,
      31.2357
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

  it("verifies HTTP-safe pure-JS SHA-256 fallback and bundled local Tilawa v3 Lite + v5 Tajweed ONNX models", () => {
    const abcBytes = new TextEncoder().encode("abc");
    expect(sha256PureJs(abcBytes)).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );

    const trackerPath = path.join(
      process.cwd(),
      "public/model/tilawa-v3-lite-c16-l256-int8-v1.onnx"
    );
    const trackerStat = fs.statSync(trackerPath);
    expect(trackerStat.size).toBe(24_869_045);
    const trackerDigest = crypto
      .createHash("sha256")
      .update(fs.readFileSync(trackerPath))
      .digest("hex");
    expect(trackerDigest).toBe(
      "532f6195f75e4801ce4f99797de891debc5dc6bde27d9cfc4d9a8ab87409533a"
    );

    const verifierPath = path.join(
      process.cwd(),
      "public/model/tilawa-v5-word-microscope-int8-v1.onnx"
    );
    const verifierStat = fs.statSync(verifierPath);
    expect(verifierStat.size).toBe(2_293_351);
    const verifierDigest = crypto
      .createHash("sha256")
      .update(fs.readFileSync(verifierPath))
      .digest("hex");
    expect(verifierDigest).toBe(
      "419d9d508b8898e015043e64611961d63cbcee956f963f965b62f63827058013"
    );
  });

  it("certifies strictly authenticated Tafsir editions and 100% absence of unvetted/excluded books", () => {
    const editionIds = DEFAULT_TAFSIR_EDITIONS.map((e) => e.id);
    expect(editionIds).toEqual([
      "ar-mukhtasar",
      "ar-muyassar",
      "ar-saadi",
      "en-mukhtasar",
      "en-saheeh",
      "ar-ibn-kathir",
      "ar-baghawi",
      "ar-tabari",
      "en-ibn-kathir",
    ]);

    const forbiddenPattern = /jalalayn|tazkirul|wahiduddin|maududi|tafhim|qutb/i;
    for (const ed of DEFAULT_TAFSIR_EDITIONS) {
      expect(forbiddenPattern.test(ed.id)).toBe(false);
      expect(forbiddenPattern.test(ed.titleEn)).toBe(false);
      expect(forbiddenPattern.test(ed.authorEn)).toBe(false);
    }

    const tafsirRoot = path.join(process.cwd(), "public/assets/study/tafsir");
    const bundledDirs = fs
      .readdirSync(tafsirRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect(bundledDirs).toEqual([
      "ar-mukhtasar",
      "ar-muyassar",
      "ar-saadi",
      "en-mukhtasar",
      "en-saheeh",
    ]);
    for (const dir of bundledDirs) {
      const files = fs
        .readdirSync(path.join(tafsirRoot, dir))
        .filter((f) => f.endsWith(".json"));
      expect(files).toHaveLength(114);
    }
  });

  it("verifies all 114 Surahs in surah-intros.json carry authenticated Maqasid, Munasabat, and Sister Surahs", () => {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "public/assets/study/surah-intros.json"),
      "utf-8"
    );
    expect(/maududi|tafhim|tazkirul|jalalayn/i.test(raw)).toBe(false);

    const parsed = JSON.parse(raw) as { surahs: SurahIntroEntry[] };
    expect(parsed.surahs).toHaveLength(114);
    for (let sid = 1; sid <= 114; sid++) {
      const s = parsed.surahs[sid - 1];
      expect(s.surahId).toBe(sid);
      expect((s.maqsadAr ?? "").length).toBeGreaterThan(20);
      expect((s.maqsadEn ?? "").length).toBeGreaterThan(25);
      expect(s.shortInfoAr.length).toBeGreaterThan(40);
      expect(s.shortInfoEn.length).toBeGreaterThan(45);
      expect((s.keyTakeawaysAr ?? []).length).toBeGreaterThanOrEqual(3);
      expect((s.keyTakeawaysEn ?? []).length).toBeGreaterThanOrEqual(3);
      expect((s.prevConnectionAr ?? "").length).toBeGreaterThan(20);
      expect((s.nextConnectionEn ?? "").length).toBeGreaterThan(20);
      expect((s.sisterSurahs ?? []).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("verifies 6,236-ayah coverage across 3-Lens Tadabbur insights, Sahih Asbab al-Nuzul, WBW glosses, and root lexicon", () => {
    const studyDir = path.join(process.cwd(), "public/assets/study");
    const roots = JSON.parse(
      fs.readFileSync(path.join(studyDir, "roots-lexicon.json"), "utf-8")
    ) as Record<string, unknown>;
    expect(Object.keys(roots).length).toBeGreaterThan(1600);

    let totalInsightVerses = 0;
    let sahihSababVerses = 0;
    let totalWbwVerses = 0;
    let totalWbwWords = 0;

    for (let sid = 1; sid <= 114; sid++) {
      const sPad = String(sid).padStart(3, "0");
      const ins = JSON.parse(
        fs.readFileSync(
          path.join(studyDir, "insights", `s${sPad}.json`),
          "utf-8"
        )
      ) as SurahInsightsData;
      const wbw = JSON.parse(
        fs.readFileSync(path.join(studyDir, "wbw", `s${sPad}.json`), "utf-8")
      ) as WbwSurahData;

      const insEntries = Object.values(ins.verses);
      const wbwEntries = Object.values(wbw.verses);
      expect(insEntries.length).toBe(wbwEntries.length);

      if (sid === 1) {
        expect(wbw.verses["1"].words).toHaveLength(4);
        expect(wbw.verses["1"].words[0].u).toContain("بِسۡمِ");
        expect(wbw.verses["1"].words[3].aud).toBe("wbw/001_001_004.mp3");
      }

      totalInsightVerses += insEntries.length;
      totalWbwVerses += wbwEntries.length;
      for (const wv of wbwEntries) {
        totalWbwWords += wv.words.length;
        for (const w of wv.words) {
          expect(w.u.length).toBeGreaterThan(0);
          // Must be standard Unicode Uthmani Arabic, never King Fahd PUA glyph codepoints
          expect(/[\uFB50-\uFDFF\uE000-\uF8FF]/.test(w.u)).toBe(false);
        }
      }
      for (const entry of insEntries) {
        if (entry.prophetic.hasSabab) {
          sahihSababVerses += 1;
          expect(entry.prophetic.sourceAr).toContain("صحيح أسباب النزول");
        }
      }
    }

    expect(totalInsightVerses).toBe(6236);
    expect(totalWbwVerses).toBe(6236);
    expect(totalWbwWords).toBe(77429);
    expect(sahihSababVerses).toBe(275);
  });

  it("formats official Quran.com single-word audio URLs and offline cache keys accurately", () => {
    expect(getQuranComWordAudioUrl(1, 1, 1)).toBe(
      "https://audio.qurancdn.com/wbw/001_001_001.mp3"
    );
    expect(getQuranComWordAudioUrl(2, 255, 9)).toBe(
      "https://audio.qurancdn.com/wbw/002_255_009.mp3"
    );
    expect(formatWordCacheId(114, 6, 3)).toBe("114_006_003");
    expect(formatWordAudioKey(114, 6, 3)).toBe("114:6:3");
  });

  it("detects contextual Sahih/Hasan Fada'il rewards accurately by Mushaf page, Surah, and Friday without weak hadiths", () => {
    expect(NIYYAH_INTENTIONS).toHaveLength(8);
    expect(AUTHENTIC_SPECIAL_REWARDS.length).toBe(12);

    // Ensure zero weak surah-virtue claims (e.g., Ya-Sin heart of Quran or Waqi'ah poverty)
    for (const r of AUTHENTIC_SPECIAL_REWARDS) {
      expect(["Sahih", "Hasan Sahih"]).toContain(r.gradingEn);
      expect(r.surahIds).not.toContain(36);
      expect(r.surahIds).not.toContain(56);
    }

    // Page 42 (Ayat al-Kursi in Al-Baqarah)
    const p42 = detectContextualRewards({
      surahId: 2,
      currentPage: 42,
      activePages: [42],
      isFriday: false,
    });
    const p42Ids = p42.matchedRewards.map((r) => r.id);
    expect(p42Ids).toContain("al_zahrawan");
    expect(p42Ids).toContain("ayat_al_kursi");
    expect(p42Ids).not.toContain("baqarah_last_two");

    // Page 49 (Last two verses of Al-Baqarah)
    const p49 = detectContextualRewards({
      surahId: 2,
      currentPage: 49,
      activePages: [49],
      isFriday: false,
    });
    const p49Ids = p49.matchedRewards.map((r) => r.id);
    expect(p49Ids).toContain("al_zahrawan");
    expect(p49Ids).toContain("baqarah_last_two");
    expect(p49Ids).not.toContain("ayat_al_kursi");

    // Friday highlights Al-Kahf
    const fri = detectContextualRewards({
      surahId: 1,
      currentPage: 1,
      activePages: [1],
      isFriday: true,
    });
    expect(fri.matchedRewards.map((r) => r.id)).toContain("al_kahf");
  });

  it("rebalances remaining daily Salah quotas when extra pages are read in an earlier prayer", () => {
    const now = new Date("2026-12-16T08:00:00Z");

    // Case 1: Read 6 pages at Fajr (+2 extra) -> Dhuhr drops to 2 pages (p. 7-8), total day stays 20 pages
    const statePlus2 = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 7,
      completedSlots: { "2026-12-16": ["fajr"] },
      slotPagesRead: {
        "2026-12-16": { fajr: [1, 2, 3, 4, 5, 6] },
      },
    });
    const build1 = buildDaySchedule(statePlus2, now, statePlus2.cursorPage, now);
    expect(build1.schedule.slots[0].assignedPages).toEqual([1, 2, 3, 4, 5, 6]);
    expect(build1.schedule.slots[1].assignedPages).toEqual([7, 8]);
    expect(build1.schedule.slots[1].reducedByExtra).toBe(2);
    expect(build1.schedule.slots[2].assignedPages).toEqual([9, 10, 11, 12]);
    expect(build1.schedule.slots[3].assignedPages).toEqual([13, 14, 15, 16]);
    expect(build1.schedule.slots[4].assignedPages).toEqual([17, 18, 19, 20]);
    expect(build1.nextCursorPage).toBe(21);
    expect(computeStreakAndTodayStats(statePlus2, now).pagesReadToday).toBe(6);

    // Case 2: Read 9 pages at Fajr (+5 extra) -> Dhuhr is 100% covered (0p), Asr drops to 3p (p. 10-12), countdown skips Dhuhr to Asr
    const statePlus5 = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 10,
      completedSlots: { "2026-12-16": ["fajr"] },
      slotPagesRead: {
        "2026-12-16": { fajr: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      },
    });
    const days = buildSevenDayPreview(statePlus5, now);
    expect(days[0].slots[1].assignedPages).toEqual([]);
    expect(days[0].slots[1].coveredByExtra).toBe(true);
    expect(days[0].slots[2].assignedPages).toEqual([10, 11, 12]);
    expect(days[0].slots[2].reducedByExtra).toBe(1);
    const nextCd = getNextSlotCountdown(days[0], days[1], now);
    expect(nextCd.slotId).toBe("asr");
    expect(nextCd.pages).toEqual([10, 11, 12]);
  });

  it("enforces standard Arabic numerals (0-9) everywhere with zero Eastern Indian digits (0x0660-0x0669)", () => {
    expect(ArabicStrings.formatNumber(604)).toBe("604");
    expect(ArabicStrings.formatNumber(0)).toBe("0");
    expect(toArabicDigits(1234567890)).toBe("1234567890");
    expect(toArabicDigits("\u0661\u0662\u0663")).toBe("123");

    const easternDigitRegex = /[\u0660-\u0669\u06F0-\u06F9]/;
    const scanDir = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(full);
        } else if (/\.(ts|tsx|json)$/.test(entry.name)) {
          const content = fs.readFileSync(full, "utf-8");
          expect(
            easternDigitRegex.test(content),
            `Unexpected Eastern Indian digit in ${full}`
          ).toBe(false);
        }
      }
    };

    scanDir(path.join(process.cwd(), "src"));
    scanDir(path.join(process.cwd(), "public/assets/study"));
  });

  it("defaults application language to Arabic ('ar', RTL) out-of-the-box", () => {
    expect(quranRepo.getAppLanguage()).toBe("ar");
    expect(resolveIsArabic(quranRepo.getAppLanguage())).toBe(true);

    const indexHtml = fs.readFileSync(
      path.join(process.cwd(), "index.html"),
      "utf-8"
    );
    expect(indexHtml).toContain('<html lang="ar" dir="rtl">');
  });

  it("provides the full multi-layered authenticated Surah Relationship & Insights Map without artificial truncation", () => {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "public/assets/study/surah-intros.json"),
      "utf-8"
    );
    const parsed = JSON.parse(raw) as { surahs: SurahIntroEntry[] };
    expect(parsed.surahs).toHaveLength(114);

    let totalRoadmapSections = 0;
    let totalCitationBridges = 0;
    let totalSisterLinks = 0;
    let totalClusterMemberships = 0;

    for (const s of parsed.surahs) {
      expect(s.mushafDivision?.nameAr.length).toBeGreaterThan(3);
      expect(s.internalSymmetry?.synthesisAr.length).toBeGreaterThan(25);
      totalRoadmapSections += s.roadmap.length;
      totalCitationBridges += (s.citationLinks ?? []).length;
      totalSisterLinks += (s.sisterSurahs ?? []).length;
      totalClusterMemberships += (s.clusters ?? []).length;
    }

    // Al-Baqarah has all 111 sections from Al-Tafsir al-Mawdu'i (no longer capped at 16)
    const baqarah = parsed.surahs[1];
    expect(baqarah.roadmap.length).toBeGreaterThanOrEqual(100);
    expect((baqarah.citationLinks ?? []).length).toBeGreaterThanOrEqual(30);
    expect((baqarah.clusters ?? []).map((c) => c.id)).toContain("zahrawan");

    // Total roadmap covers all 1,231 topical sections across the Mushaf
    expect(totalRoadmapSections).toBeGreaterThanOrEqual(1200);
    expect(totalCitationBridges).toBeGreaterThanOrEqual(1000);
    expect(totalSisterLinks).toBeGreaterThanOrEqual(320);
    expect(totalClusterMemberships).toBeGreaterThanOrEqual(90);

    // Verify Ayah-level connections and Sahih Asbab al-Nuzul are uncapped
    const baqarahInsights = JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), "public/assets/study/insights/s002.json"),
        "utf-8"
      )
    ) as SurahInsightsData;
    expect(baqarahInsights.verses["37"].connections.length).toBeGreaterThan(4);
    expect(baqarahInsights.verses["89"].prophetic.ar.length).toBeGreaterThan(
      1000
    );
    expect(
      baqarahInsights.verses["255"].lifeToday.reflectionsAr.length
    ).toBeGreaterThanOrEqual(3);
  });

  it("supports independent Khatm Tilawa & Khatm Tadabbur timelines and custom per-prayer page volumes (including 0-page rest slots)", () => {
    const now = new Date("2026-12-16T08:00:00Z");
    const dualState = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 41,
      tilawaPrayerPages: {
        fajr: 6,
        dhuhr: 2,
        asr: 4,
        maghrib: 4,
        isha: 4,
      },
      tadabburKhatm: {
        cursorPage: 11,
        completedKhatmas: 0,
        prayerPages: {
          fajr: 2,
          dhuhr: 0,
          asr: 0,
          maghrib: 1,
          isha: 2,
        },
        extraPages: 1,
        completedSlots: {},
        completedExtra: {},
        slotPagesRead: {},
        bonusPagesByDay: {},
      },
    });

    const tilawaProj = projectStateForTrack(dualState, "tilawa");
    const tadabburProj = projectStateForTrack(dualState, "tadabbur");

    expect(sumPrayerVolumes(tilawaProj.tilawaPrayerPages!)).toBe(20);
    expect(sumPrayerVolumes(tadabburProj.tilawaPrayerPages!)).toBe(5);

    const tilawaStats = computeStreakAndTodayStats(tilawaProj, now);
    const tadabburStats = computeStreakAndTodayStats(tadabburProj, now);

    // Tilawa: (604 - 41 + 1 = 564) / 20p/day = 29 days; Tadabbur: (604 - 11 + 1 = 594) / 5p/day = 119 days
    expect(tilawaStats.daysRemainingForKhatma).toBe(29);
    expect(tadabburStats.daysRemainingForKhatma).toBe(119);

    const tilawaDay = buildDaySchedule(tilawaProj, now, tilawaProj.cursorPage, now);
    expect(tilawaDay.schedule.slots[0].assignedPages).toEqual([41, 42, 43, 44, 45, 46]);
    expect(tilawaDay.schedule.slots[1].assignedPages).toEqual([47, 48]);
    expect(tilawaDay.nextCursorPage).toBe(61);

    const tadabburDay = buildDaySchedule(tadabburProj, now, tadabburProj.cursorPage, now);
    expect(tadabburDay.schedule.slots[0].assignedPages).toEqual([11, 12]);
    expect(tadabburDay.schedule.slots[1].assignedPages).toEqual([]);
    expect(tadabburDay.schedule.slots[1].scheduledRest).toBe(true);
    expect(tadabburDay.schedule.slots[1].coveredByExtra).toBe(false);
    expect(tadabburDay.schedule.slots[2].scheduledRest).toBe(true);
    expect(tadabburDay.schedule.slots[3].assignedPages).toEqual([13]);
    expect(tadabburDay.schedule.slots[4].assignedPages).toEqual([14, 15]);
    expect(tadabburDay.nextCursorPage).toBe(16);
  });

  it("allows multi-Surah RecitationGuard tracking across consecutive Surahs on the same page while blocking unrelated Surahs", () => {
    const sampleWords = [
      { surah: 112, ayah: 4, word: 4, start: 0, end: 1 },
      { surah: 112, ayah: 4, word: 5, start: 1, end: 2 },
      { surah: 113, ayah: 1, word: 1, start: 2, end: 3 },
      { surah: 113, ayah: 1, word: 2, start: 3, end: 4 },
      { surah: 2, ayah: 1, word: 1, start: 4, end: 5 },
    ];
    const guard = new RecitationGuard(sampleWords, {
      surah: new Set([112, 113]),
    });

    const mkPos = (
      surah: number,
      ayah: number,
      word: number,
      timeMs: number
    ) => ({
      type: "position" as const,
      v: 1 as const,
      timeMs,
      referenceVersion: "v3",
      expected: { surah, ayah, word },
      observed: [
        {
          word: { surah, ayah, word },
          span: {
            start: { surah, ayah, word },
            end: { surah, ayah, word },
          },
          confidence: 0.92,
          cost: 0,
          per: 0,
        },
      ],
      state: "locked" as const,
    });

    const ev1 = guard.push(mkPos(112, 4, 5, 100));
    expect(ev1).toHaveLength(1);

    // Seamless transition from end of Surah 112 into Surah 113 word 1
    const ev2 = guard.push(mkPos(113, 1, 1, 300));
    expect(ev2).toHaveLength(1);
    const ev2Pos = ev2[0] as ReturnType<typeof mkPos>;
    expect(ev2Pos.observed[0].word.surah).toBe(113);

    // Out-of-set Surah 2 is rejected cleanly
    const evBlocked = guard.push(mkPos(2, 1, 1, 500));
    expect(evBlocked).toHaveLength(0);
  });

  it("breaks reading log session continuity on accidental/manual page jumps and allows deleting transient sessions", () => {
    quranRepo.clearReadingLog();
    const t0 = 1_700_000_000_000;
    const s1 = quranRepo.recordReading(2, 1, t0, true);
    expect(s1).toBeTruthy();
    const s1Cont = quranRepo.recordReading(2, 2, t0 + 4_000, true);
    expect(s1Cont).toBe(s1);

    // Manual jump / breakReadingSession prevents merging into s1, and deleting s2 leaves only s1
    quranRepo.breakReadingSession();
    const s2 = quranRepo.recordReading(18, 1, t0 + 6_000, false);
    expect(s2).toBeTruthy();
    expect(s2).not.toBe(s1);
    expect(quranRepo.getReadingSessions()).toHaveLength(2);

    quranRepo.deleteReadingSession(s2!);
    const remaining = quranRepo.getReadingSessions();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].surah).toBe(2);
    expect(remaining[0].to).toBe(2);
  });

  it("synchronizes popular Sheikh recitations word-by-word via both studio segments and live Tilawa AI audio tracking", () => {
    expect(POPULAR_SHEIKH_RECITERS.length).toBeGreaterThanOrEqual(12);
    const uniqueIds = new Set(POPULAR_SHEIKH_RECITERS.map((r) => r.id));
    expect(uniqueIds.size).toBe(POPULAR_SHEIKH_RECITERS.length);

    expect(formatChapterStorageKey("alafasy", 112)).toBe("alafasy:112");
    expect(formatMegabytes(2.5 * 1024 * 1024, true)).toBe("2.50 ميجا");
    expect(formatMegabytes(15 * 1024 * 1024, false)).toBe("15.0 MB");

    // 1. Studio word segments lookup (with malformed entry resilience)
    const timingsWithSegs = normalizeChapterTimings(112, [
      {
        verse_key: "112:1",
        timestamp_from: 0,
        timestamp_to: 3000,
        segments: [[1], [1, 0, 430], [2, 430, 700], [3, 700, 1680], [4, 1680, 2950]],
      },
      {
        verse_key: "112:2",
        timestamp_from: 3000,
        timestamp_to: 6000,
        segments: [[1, 3000, 4200], [2, 4200, 5950]],
      },
    ]);
    expect(timingsWithSegs[0].segments).toHaveLength(4);

    const wordCountFn = (_s: number, a: number) => (a === 1 ? 4 : 2);
    const hitSeg = lookupActiveWordAtMs(timingsWithSegs, 112, 950, wordCountFn);
    expect(hitSeg).toEqual({ ayah: 1, word: 3, source: "segments" });

    // 2. Explicit 'Let Tilawa AI Hear Sheikh' mode overrides with live ONNX AI word when fresh
    const freshAiWord = {
      surah: 112,
      ayah: 1,
      word: 4,
      confidence: 0.91,
      timestampMs: Date.now(),
      wordKey: "112:1:4",
    };
    const hitForcedAi = lookupActiveWordAtMs(
      timingsWithSegs,
      112,
      950,
      wordCountFn,
      freshAiWord,
      true
    );
    expect(hitForcedAi).toEqual({ ayah: 1, word: 4, source: "tilawa-ai" });

    // 3. Reciters without word segments (e.g. Maher Al-Muaiqly / Saad Al-Ghamdi): uses live Tilawa AI when locked, or smooth verse interpolation
    const timingsNoSegs = normalizeChapterTimings(112, [
      {
        verse_key: "112:1",
        timestamp_from: 0,
        timestamp_to: 4000,
        segments: [],
      },
    ]);
    const hitAutoAi = lookupActiveWordAtMs(
      timingsNoSegs,
      112,
      1200,
      wordCountFn,
      freshAiWord,
      false
    );
    expect(hitAutoAi).toEqual({ ayah: 1, word: 4, source: "tilawa-ai" });

    const hitInterp = lookupActiveWordAtMs(
      timingsNoSegs,
      112,
      2500,
      wordCountFn,
      null,
      false
    );
    expect(hitInterp).toEqual({ ayah: 1, word: 3, source: "verse-interp" });
  });

  it("restricts host-disk model bridge to loopback hosts so brand-new phones on LAN/HTTPS properly download and cache the ONNX model", () => {
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("[::1]")).toBe(true);
    expect(isLoopbackHost("192.168.1.42")).toBe(false);
    expect(isLoopbackHost("10.0.0.15")).toBe(false);
    expect(isLoopbackHost("khatm-plus.vercel.app")).toBe(false);
    expect(isLoopbackHost("")).toBe(false);
  });

  it("enforces monotonic forward word progression during continuous Sheikh playback while allowing intentional backward seeks", () => {
    const c1 = clampMonotonicSheikhWord(null, 2, 1, 3, 1200);
    expect(c1).toEqual({ surah: 2, ayah: 1, word: 3, timeMs: 1200 });

    // Slight backward segment/AI jitter within continuous playback window is clamped to word 3
    const cJitter = clampMonotonicSheikhWord(c1, 2, 1, 2, 1320);
    expect(cJitter).toEqual({ surah: 2, ayah: 1, word: 3, timeMs: 1320 });

    // Forward word progression advances smoothly
    const cForward = clampMonotonicSheikhWord(cJitter, 2, 1, 4, 1500);
    expect(cForward).toEqual({ surah: 2, ayah: 1, word: 4, timeMs: 1500 });

    // Backward seek (timeMs jumped backward > 60ms) resets cleanly to the seeked word
    const cSeekBack = clampMonotonicSheikhWord(cForward, 2, 1, 1, 200);
    expect(cSeekBack).toEqual({ surah: 2, ayah: 1, word: 1, timeMs: 200 });
  });

  it("migrates legacy extraSlot.locked=true to unlocked by default unless cursorLockExplicit=true", () => {
    expect(DEFAULT_STATE.extraSlot.locked).toBe(false);

    const legacySaved = sanitizeState({
      ...DEFAULT_STATE,
      extraSlot: {
        enabled: true,
        offsetMin: -30,
        locked: true,
      },
    });
    expect(legacySaved.extraSlot.locked).toBe(false);

    const explicitLocked = sanitizeState({
      ...DEFAULT_STATE,
      extraSlot: {
        enabled: true,
        offsetMin: -30,
        locked: true,
        cursorLockExplicit: true,
      },
    });
    expect(explicitLocked.extraSlot.locked).toBe(true);
  });

  it("re-sequences out-of-order prayer completions and logs 17 Pre-Fajr Sahar pages even after Fajr is done", () => {
    const todayKey = "2026-12-16";
    const now = new Date("2026-12-16T08:00:00Z");
    let state = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 1,
    });

    const toTrack = () => ({
      cursorPage: state.cursorPage,
      cursorAyah: state.cursorAyah ?? null,
      completedKhatmas: state.completedKhatmas,
      prayerPages: resolvePrayerVolumes(state),
      extraPages: state.tilawaExtraPages ?? 4,
      completedSlots: state.completedSlots,
      completedExtra: state.completedExtra,
      slotPagesRead: state.slotPagesRead ?? {},
      bonusPagesByDay: state.bonusPagesByDay ?? {},
    });
    const applyPatch = (patch: Partial<ReturnType<typeof toTrack>>) => {
      state = {
        ...state,
        cursorPage: patch.cursorPage ?? state.cursorPage,
        cursorAyah: "cursorAyah" in patch ? (patch.cursorAyah ?? null) : state.cursorAyah,
        completedKhatmas: patch.completedKhatmas ?? state.completedKhatmas,
        completedSlots: patch.completedSlots ?? state.completedSlots,
        completedExtra: patch.completedExtra ?? state.completedExtra,
        slotPagesRead: patch.slotPagesRead ?? state.slotPagesRead,
        bonusPagesByDay: patch.bonusPagesByDay ?? state.bonusPagesByDay,
      };
    };

    // 1. User marks Dhuhr first (p. 1-4), then Fajr second -> Fajr becomes 1-4, Dhuhr becomes 5-8 (never inverted!)
    applyPatch(applySlotPagesMutation(toTrack(), todayKey, "dhuhr", { mode: "toggle", pageCount: 4 }));
    applyPatch(applySlotPagesMutation(toTrack(), todayKey, "fajr", { mode: "toggle", pageCount: 4 }));

    let sched = buildDaySchedule(state, now, state.cursorPage, now).schedule;
    expect(state.cursorPage).toBe(9);
    expect(sched.slots[0].assignedPages).toEqual([1, 2, 3, 4]); // Fajr
    expect(sched.slots[1].assignedPages).toEqual([5, 6, 7, 8]); // Dhuhr
    expect(sched.slots[2].assignedPages).toEqual([9, 10, 11, 12]); // Asr

    // 2. User unmarks Dhuhr, then logs 17 pages in Pre-Fajr Sahar AFTER Fajr was already completed!
    applyPatch(applySlotPagesMutation(toTrack(), todayKey, "dhuhr", { mode: "toggle" }));
    expect(state.cursorPage).toBe(5);
    expect(state.slotPagesRead?.[todayKey]?.fajr).toEqual([1, 2, 3, 4]);

    applyPatch(applySlotPagesMutation(toTrack(), todayKey, "extra", { mode: "set_count", pageCount: 17 }));
    expect(state.cursorPage).toBe(22); // 4 (Fajr) + 17 (Sahar) = 21 pages read -> cursor at 22!

    sched = buildDaySchedule(state, now, state.cursorPage, now).schedule;
    expect(sched.extraSlot.done).toBe(true);
    expect(sched.extraSlot.assignedPages).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
    ]);
    expect(sched.slots[0].assignedPages).toEqual([18, 19, 20, 21]); // Fajr shifted cleanly after Sahar
    // Remaining prayers (Dhuhr, Asr, Maghrib, Isha) immediately react because 21 >= 20 daily goal!
    expect(sched.slots[1].coveredByExtra).toBe(true);
    expect(sched.slots[2].coveredByExtra).toBe(true);
    expect(sched.slots[3].coveredByExtra).toBe(true);
    expect(sched.slots[4].coveredByExtra).toBe(true);
  });

  it("saves exact mid-page Ayah cursor when stopping at a specific verse and records full pages when finishing page 17", () => {
    const todayKey = "2026-12-16";
    const baseTrack = {
      cursorPage: 1,
      cursorAyah: null,
      completedKhatmas: 0,
      prayerPages: { fajr: 4, dhuhr: 4, asr: 4, maghrib: 4, isha: 4 },
      extraPages: 4,
      completedSlots: {},
      completedExtra: {},
      slotPagesRead: {},
      bonusPagesByDay: {},
    };

    // Mid-page stop on Page 3 (Al-Baqarah Ayah 10) after completing pages 1 & 2
    const midStop = applyStopKhatmAtPosition(baseTrack, todayKey, {
      surahId: 2,
      verseNumber: 10,
      page: 3,
      isLastVerseOnPage: false,
      nextVerseOnSamePage: { surahId: 2, verseNumber: 10 },
      activeSlotId: "fajr",
    });
    expect(midStop.pagesRecordedCount).toBe(2); // Pages 1 and 2 completed
    expect(midStop.newCursorPage).toBe(3);
    expect(midStop.newCursorAyah).toEqual({ surahId: 2, verseNumber: 10, page: 3 });

    // End-of-page finish at Page 17 from cursorPage 1 -> records all 17 pages and moves cursor to 18
    const page17Finish = applyStopKhatmAtPosition(baseTrack, todayKey, {
      surahId: 2,
      verseNumber: 112,
      page: 17,
      isLastVerseOnPage: true,
      activeSlotId: "extra",
    });
    expect(page17Finish.pagesRecordedCount).toBe(17);
    expect(page17Finish.newCursorPage).toBe(18);
    expect(page17Finish.newCursorAyah).toBeNull();
    expect(page17Finish.patch.slotPagesRead?.[todayKey]?.extra).toHaveLength(17);
  });

  it("formats fine-grained 0.05x playback rates cleanly with Western numerals", () => {
    expect(formatFineRate(1)).toBe("1.0x");
    expect(formatFineRate(1.05)).toBe("1.05x");
    expect(formatFineRate(0.85)).toBe("0.85x");
    expect(formatFineRate(1.25)).toBe("1.25x");
    expect(/[\u0660-\u0669]/.test(formatFineRate(1.15))).toBe(false);
  });

  it("applies per-prayer reminder defaults (Iqama + prayer duration) and migrates legacy uniform 20m & legacy location cleanly", () => {
    expect(DEFAULT_STATE.spacingMin).toEqual({
      fajr: 25,
      dhuhr: 20,
      asr: 20,
      maghrib: 15,
      isha: 20,
    });
    expect(DEFAULT_STATE.location.label).toBe("Cairo");

    const migrated = sanitizeState({
      ...DEFAULT_STATE,
      spacingMin: { fajr: 20, dhuhr: 20, asr: 20, maghrib: 20, isha: 20 },
      spacingCustomized: false,
    });
    expect(migrated.spacingMin).toEqual({
      fajr: 25,
      dhuhr: 20,
      asr: 20,
      maghrib: 15,
      isha: 20,
    });

    const customPreserved = sanitizeState({
      ...DEFAULT_STATE,
      spacingMin: { fajr: 20, dhuhr: 20, asr: 20, maghrib: 20, isha: 20 },
      spacingCustomized: true,
    });
    expect(customPreserved.spacingMin.fajr).toBe(20);
    expect(customPreserved.spacingMin.maghrib).toBe(20);
    expect(DEFAULT_STATE.reminderPromptDismissed).toBe(false);
    expect(
      sanitizeState({ ...DEFAULT_STATE, reminderPromptDismissed: true })
        .reminderPromptDismissed
    ).toBe(true);
  });

  it("supports worldwide timezones, regional calculation authorities, high latitudes, and UTC-8..UTC+13 date stepping", () => {
    expect(detectInitialWorldLocation("America/New_York").label).toBe("New York");
    expect(detectInitialWorldLocation("Europe/London").label).toBe("London");
    expect(detectInitialWorldLocation("Asia/Riyadh").label).toBe("Riyadh");
    expect(detectInitialWorldLocation("Asia/Jakarta").label).toBe("Jakarta");
    expect(inferAutoCalcMethod(40.7128, -74.006, "America/New_York")).toBe("isna");
    expect(inferAutoCalcMethod(51.5072, -0.1276, "Europe/London")).toBe("moonsighting");
    expect(inferAutoCalcMethod(21.4225, 39.8262, "Asia/Riyadh")).toBe("umm_al_qura");
    expect(inferAutoCalcMethod(41.0082, 28.9784, "Europe/Istanbul")).toBe("turkey");
    expect(inferAutoCalcMethod(-6.2088, 106.8456, "Asia/Jakarta")).toBe("singapore");
    expect(inferAutoCalcMethod(24.8607, 67.0011, "Asia/Karachi")).toBe("karachi");
    expect(searchWorldCities("london").some((c) => c.id === "london")).toBe(true);
    expect(resolveNearestWorldCity(51.51, -0.13, "Europe/London").label).toBe("London");

    // Verify addCairoDays across extreme UTC+13 (Auckland) and UTC-8 (Los Angeles) never skips or duplicates a calendar day
    const anchorUtc = new Date("2026-12-20T02:00:00Z");
    for (const tz of ["Pacific/Auckland", "America/Los_Angeles", "Asia/Tokyo", "Europe/London"]) {
      const d0 = getCairoDateParts(anchorUtc, tz).dateKey;
      const d1 = getCairoDateParts(addCairoDays(anchorUtc, 1, tz), tz).dateKey;
      const d2 = getCairoDateParts(addCairoDays(anchorUtc, 2, tz), tz).dateKey;
      expect(d1 > d0).toBe(true);
      expect(d2 > d1).toBe(true);
    }

    // Summer solstice high-latitude check in Stockholm (59.33N) & New York local afternoon check
    const summerInstant = new Date("2026-06-21T15:00:00Z");
    const stockholmState = sanitizeState({
      ...DEFAULT_STATE,
      location: {
        lat: 59.3293,
        lng: 18.0686,
        tz: "Europe/Stockholm",
        label: "Stockholm",
        country: "Sweden",
        calcMethod: "auto",
        asrMadhab: "shafi",
      },
      locationCustomized: true,
    });
    const stockholmDays = buildSevenDayPreview(stockholmState, summerInstant);
    expect(stockholmDays).toHaveLength(7);
    for (const slot of stockholmDays[0].slots) {
      expect(Number.isNaN(slot.prayerTime.getTime())).toBe(false);
      expect(formatCairoTime(slot.prayerTime, false, "Europe/Stockholm").length).toBeGreaterThan(3);
    }
  });

  it("restores pushed-back remaining prayer wirds and supports increasing today's target without altering tomorrow's plan", () => {
    const now = new Date("2026-12-20T08:00:00Z");
    const todayKey = "2026-12-20";

    // User logged 17 external/manual pages -> cursor moved to p. 18, normal 20p goal leaves only 3p across the entire day
    const pushedState = sanitizeState({
      ...DEFAULT_STATE,
      cursorPage: 18,
      bonusPagesByDay: { [todayKey]: 17 },
    });
    const pushedDays = buildSevenDayPreview(pushedState, now);
    const pushedRemaining = pushedDays[0].slots.reduce(
      (s, sl) => s + sl.assignedPages.length,
      0
    );
    expect(pushedRemaining).toBe(3);
    expect(pushedDays[0].slots[0].coveredByExtra).toBe(true);

    // User clicks Home Circle Counter -> taps 'Restore Full Remaining Prayer Wirds' (17 + 20 = 37p today)
    const restoredState = sanitizeState({
      ...pushedState,
      todayGoalOverrides: { [todayKey]: 37 },
    });
    expect(resolveEffectiveTodayGoal(restoredState, todayKey)).toEqual({
      baseDailyGoal: 20,
      effectiveDailyGoal: 37,
      hasOverride: true,
    });
    const restoredDays = buildSevenDayPreview(restoredState, now);
    expect(restoredDays[0].slots.map((s) => s.assignedPages)).toEqual([
      [18, 19, 20, 21],
      [22, 23, 24, 25],
      [26, 27, 28, 29],
      [30, 31, 32, 33],
      [34, 35, 36, 37],
    ]);
    // Tomorrow (Day 2) seamlessly resumes normal 20p/day starting at p. 38!
    expect(restoredDays[1].slots[0].assignedPages).toEqual([38, 39, 40, 41]);
    expect(restoredDays[1].slots[4].assignedPages).toEqual([54, 55, 56, 57]);

    // User increases today's target even further (+5 extra pages -> 42p today, distributing 25p across 5 prayers = 5p each)
    const boostedState = sanitizeState({
      ...pushedState,
      todayGoalOverrides: { [todayKey]: 42 },
    });
    const boostedDays = buildSevenDayPreview(boostedState, now);
    expect(boostedDays[0].slots.map((s) => s.assignedPages.length)).toEqual([5, 5, 5, 5, 5]);
    expect(computeStreakAndTodayStats(boostedState, now).effectiveTodayGoal).toBe(42);
  });

  it("strictly gates conditional header phrases and rotates eligible phrases with weighted randomness without consecutive repeats", () => {
    const day1Context: HeaderMessageContext = {
      isArabic: false,
      skyPhase: "dhuhr",
      localHour: 13,
      isFriday: false,
      cursorPage: 21,
      daysRemainingForKhatma: 30,
      pagesReadToday: 20,
      effectiveDailyGoal: 20,
      streakDays: 1,
      priorActiveDaysCount: 0, // Brand new user on Day 1!
      priorDaysBeatenCount: 0,
      priorAveragePages: 0,
    };
    const day1Ids = buildEligibleHeaderMessages(day1Context).map((m) => m.id);
    // Must NEVER claim 'did better today than most days' when prior history < 3 days!
    expect(day1Ids).not.toContain("did_better_today");
    // Must NEVER claim 'close to Khatm' at page 21!
    expect(day1Ids).not.toContain("close_to_khatm");
    expect(day1Ids).not.toContain("khatm_around_corner");
    // Must NEVER show morning/night/Friday phrases at Wednesday Dhuhr!
    expect(day1Ids).not.toContain("morning_adhkar");
    expect(day1Ids).not.toContain("night_dhikr");
    expect(day1Ids).not.toContain("friday_kahf_salawat");
    // Today's target IS met (20/20), so today_target_complete IS eligible
    expect(day1Ids).toContain("today_target_complete");

    // Now simulate an established user on Friday morning near end of Mushaf beating 4 of 5 prior days
    const strongContext: HeaderMessageContext = {
      ...day1Context,
      skyPhase: "fajr",
      localHour: 6,
      isFriday: true,
      cursorPage: 560,
      daysRemainingForKhatma: 3,
      pagesReadToday: 18,
      streakDays: 6,
      priorActiveDaysCount: 5,
      priorDaysBeatenCount: 4,
      priorAveragePages: 12,
    };
    const strongIds = buildEligibleHeaderMessages(strongContext).map((m) => m.id);
    expect(strongIds).toContain("did_better_today");
    expect(strongIds).toContain("close_to_khatm");
    expect(strongIds).toContain("morning_adhkar");
    expect(strongIds).toContain("friday_kahf_salawat");
    expect(strongIds).toContain("streak_consistency");

    // Verify weighted-random picker produces varied picks and zero back-to-back duplicates
    let seed = 42;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    let prevId: string | null = null;
    const seen = new Set<string>();
    for (let step = 0; step < 40; step++) {
      const picked = pickNextHeaderMessage(strongContext, prevId, seededRng);
      expect(picked.id).not.toBe(prevId);
      seen.add(picked.id);
      prevId = picked.id;
    }
    expect(seen.size).toBeGreaterThanOrEqual(8);
  });

  it("aligns all 8 Tajweed rules and Light/Dark/Sepia CPAL palettes with Quran.com QCF V4 specification", () => {
    expect(QURAN_COM_TAJWEED_RULES).toHaveLength(8);
    expect(QURAN_COM_TAJWEED_RULES.map((r) => r.id)).toEqual([
      "edgham",
      "mad-2",
      "mad-2-4-6",
      "mad-4-5",
      "mad-6",
      "ekhfa",
      "qalqala",
      "tafkhim",
    ]);

    // Verify all 3 official CPAL palettes (Light = CPAL 0, Dark/OLED = CPAL 1, Sepia = CPAL 2)
    for (const theme of ["light", "dark", "oled", "sepia"] as const) {
      const swatches = getTajweedRuleSwatches(theme);
      expect(swatches).toHaveLength(8);
      QURAN_COM_TAJWEED_RULES.forEach((rule, idx) => {
        const expectedHex = getQuranComRuleColor(rule, theme);
        expect(swatches[idx]).toBe(expectedHex);
        // Representative CPAL index for each rule (1 in Light / 2 in Dark & Sepia for edgham, otherwise cpalColorIds[0])
        const primaryCpal =
          rule.id === "edgham" ? (theme === "light" ? 1 : 2) : rule.cpalColorIds[0];
        expect(getTajweedColor(primaryCpal, theme)).toBe(expectedHex);
      });
    }

    // Spot-check critical swapped/missing colors fixed in Turn 5:
    // colorId 7 is Tafkhim (blue) and colorId 8 is Qalqala (sky/cyan), NOT Iqlab!
    expect(getTajweedColor(7, "light")).toBe("#3F48E6");
    expect(getTajweedColor(7, "dark")).toBe("#3C84D5");
    expect(getTajweedColor(7, "sepia")).toBe("#134FE1");
    expect(getTajweedColor(8, "light")).toBe("#2FADFF");
    expect(getTajweedColor(8, "dark")).toBe("#00DEFF");
    expect(getTajweedColor(8, "sepia")).toBe("#00B4E0");

    // Official Quran.com QCF V4 COLRv1 Ayah End Medallion CPAL entries (10..13) across Light (0), Dark (1), Sepia (2)
    expect([10, 11, 12, 13].map((i) => getTajweedColor(i, "light"))).toEqual([
      "#2CA4AB",
      "#FF0080",
      "#D8E9D8",
      "#000000",
    ]);
    expect([10, 11, 12, 13].map((i) => getTajweedColor(i, "dark"))).toEqual([
      "#009B68",
      "#AA8A1C",
      "#2E544F",
      "#FFFFFF",
    ]);
    expect([10, 11, 12, 13].map((i) => getTajweedColor(i, "sepia"))).toEqual([
      "#D52B5E",
      "#56A977",
      "#FFFFFF",
      "#6C0000",
    ]);

    // Surah Header font (fontId 606) keeps white calligraphy on dark emerald banner across all themes
    expect(getSurahHeaderLayerColor(13, "light")).toBe("#FFFFFF");
    expect(getSurahHeaderLayerColor(13, "sepia")).toBe("#FFFFFF");
    expect(getSurahHeaderLayerColor(13, "dark")).toBe("#FFFFFF");

    // Quran.com UthmanicHafs1Ver18.woff2 pre-load fallback GSUB ligature sequence
    expect(encodeUthmanicHafsEndLigature(1)).toBe("\u0661");
    expect(encodeUthmanicHafsEndLigature(255)).toBe("\u0662\u0665\u0665");
    expect(
      fs.existsSync(
        path.join(process.cwd(), "public/assets/fonts/UthmanicHafs1Ver18.woff2")
      )
    ).toBe(true);
  });

  it("verifies every Tajweed guide example word resolves to authentic single-rule QCF V4 glyphs and every Quranic quote matches QPC Uthmani Hafs", () => {
    const versesRaw = fs.readFileSync(
      path.join(process.cwd(), "public/assets/data/verses.tsv"),
      "utf-8"
    );
    const verseMap = new Map<
      string,
      { page: number; words: string[]; uthmani: string }
    >();
    const allUthmaniJoined: string[] = [];
    for (const line of versesRaw.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parts = line.split("\t");
      if (parts.length < 8) continue;
      const key = `${parseInt(parts[0], 10)}:${parseInt(parts[1], 10)}`;
      const page = parseInt(parts[2], 10);
      const words = parts[5] ? parts[5].split("|") : [];
      const uthmani = parts[7];
      verseMap.set(key, { page, words, uthmani });
      allUthmaniJoined.push(uthmani);
    }
    const fullCorpus = allUthmaniJoined.join(" ");

    // Parse colr_layers.bin to verify pure single-rule CPAL layer indices on every sampleWordRef
    const colrBuf = fs.readFileSync(
      path.join(process.cwd(), "public/assets/data/colr_layers.bin")
    );
    const view = new DataView(
      colrBuf.buffer,
      colrBuf.byteOffset,
      colrBuf.byteLength
    );
    let offset = 0;
    const numFonts = view.getUint16(offset, true);
    offset += 2;
    const colrByFont = new Map<number, Map<number, number[]>>();
    for (let f = 0; f < numFonts; f++) {
      const fontId = view.getUint16(offset, true);
      offset += 2;
      const numGlyphs = view.getUint16(offset, true);
      offset += 2;
      const gMap = new Map<number, number[]>();
      for (let g = 0; g < numGlyphs; g++) {
        const baseCp = view.getUint16(offset, true);
        offset += 2;
        const numLayers = view.getUint8(offset);
        offset += 1;
        const colorIds: number[] = [];
        for (let l = 0; l < numLayers; l++) {
          offset += 2; // layerCp
          const colorId = view.getUint8(offset);
          offset += 1;
          colorIds.push(colorId);
        }
        gMap.set(baseCp, colorIds);
      }
      colrByFont.set(fontId, gMap);
    }

    for (const rule of QURAN_COM_TAJWEED_RULES) {
      const { surahId, verseNumber, page, wordIndex } = rule.sampleWordRef;
      const v = verseMap.get(`${surahId}:${verseNumber}`);
      expect(v, `Missing verse ${surahId}:${verseNumber}`).toBeDefined();
      expect(v!.page).toBe(page);
      const glyphWord = v!.words[wordIndex];
      expect(glyphWord?.length).toBeGreaterThan(0);

      const gMap = colrByFont.get(page)!;
      const nonInkColors = new Set<number>();
      for (let i = 0; i < glyphWord.length; i++) {
        const cp = glyphWord.charCodeAt(i);
        const layers = gMap.get(cp) ?? [];
        for (const cid of layers) {
          if (cid !== 0 && cid !== 14) {
            nonInkColors.add(cid);
          }
        }
      }
      // Must exhibit at least 1 colored layer from this rule and ZERO layers from any other rule!
      expect(nonInkColors.size).toBeGreaterThan(0);
      for (const cid of nonInkColors) {
        expect(
          rule.cpalColorIds.includes(cid),
          `Rule ${rule.id} sample ${surahId}:${verseNumber}[${wordIndex}] had unexpected colorId ${cid}`
        ).toBe(true);
      }
    }

    // Every ﴿...﴾ Quranic citation across src/ must appear verbatim in QPC Uthmani Hafs verses.tsv
    const quoteRegex = /\uFD3F([^\uFD3E]+)\uFD3E/g;
    const textsToCheck: string[] = [
      ...NIYYAH_INTENTIONS.flatMap((n) => [n.evidenceAr, n.evidenceEn]),
      ...AUTHENTIC_SPECIAL_REWARDS.flatMap((r) => [r.hadithAr, r.hadithEn]),
    ];
    let checkedQuotes = 0;
    for (const t of textsToCheck) {
      quoteRegex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = quoteRegex.exec(t)) !== null) {
        checkedQuotes++;
        const quotedAyah = m[1].trim();
        expect(
          fullCorpus.includes(quotedAyah),
          `Unauthentic or non-QPC-Hafs Quranic quote found: ${quotedAyah}`
        ).toBe(true);
      }
    }
    expect(checkedQuotes).toBeGreaterThanOrEqual(6);
  });

  it("parses all 19 official Quran Foundation text_uthmani_tajweed classes including nested custom-alef-maksora tags", () => {
    expect(Object.keys(QURAN_COM_UTHMANI_TAJWEED_CLASS_MAP)).toHaveLength(19);

    // Official nested example from Quran Foundation font-rendering tutorial + Basmalah 1:1 with <span class=end>
    const nestedSample =
      "بِسْمِ <tajweed class=ham_wasl>ٱ</tajweed>للَّهِ <rule class=madda_normal><rule class=custom-alef-maksora>ـٰ</rule></rule>نِ <tajweed class=qalaqah>دْ</tajweed> <span class=end>\u0661</span>";

    const parsedWithEnd = parseQuranComTajweedMarkup(nestedSample);
    const maddaSeg = parsedWithEnd.find((s) => s.ruleClass === "madda_normal");
    expect(maddaSeg?.text).toBe("ـٰ");
    expect(maddaSeg?.ruleId).toBe("mad-2");
    expect(
      resolveSegmentColor(maddaSeg!, "sepia", getNormalTextColor("sepia"))
    ).toBe("#C09725");

    const qalqalaSeg = parsedWithEnd.find((s) => s.ruleClass === "qalaqah");
    expect(qalqalaSeg?.ruleId).toBe("qalqala");
    expect(
      resolveSegmentColor(qalqalaSeg!, "light", getNormalTextColor("light"))
    ).toBe("#2FADFF");

    const endSeg = parsedWithEnd.find((s) => s.isEndMarker);
    expect(endSeg?.text).toBe("\u0661");
    expect(endSeg?.ruleId).toBeNull();

    const parsedWithoutEnd = parseQuranComTajweedMarkup(nestedSample, {
      omitEndMarker: true,
    });
    expect(parsedWithoutEnd.some((s) => s.isEndMarker)).toBe(false);
  });

  it("auto-opens onboarding for brand-new visitors while skipping established active readers", () => {
    const fresh = sanitizeState({});
    expect(fresh.onboardingCompleted).toBe(false);
    expect(hasEstablishedUserActivity(fresh)).toBe(false);
    expect(shouldAutoOpenOnboarding(fresh)).toBe(true);

    const returningReader = sanitizeState({
      cursorPage: 44,
      completedSlots: { "2026-12-19": ["fajr", "dhuhr"] },
    });
    expect(returningReader.onboardingCompleted).toBe(true);
    expect(shouldAutoOpenOnboarding(returningReader)).toBe(false);

    const completedExplicit = sanitizeState({ onboardingCompleted: true });
    expect(completedExplicit.onboardingCompleted).toBe(true);
    expect(shouldAutoOpenOnboarding(completedExplicit)).toBe(false);
  });

  it("computes Khatm timeframe reflections with strictly Western numerals (0-9) for uniform and custom prayer paces", () => {
    const now = new Date("2026-12-20T10:00:00Z");
    const easternDigits = /[\u0660-\u0669\u06F0-\u06F9]/;

    const monthly = computeKhatmPaceReflection(
      distributeDailyPagesToPrayers(20),
      now,
      "Africa/Cairo",
      true
    );
    expect(monthly.dailyPages).toBe(20);
    expect(monthly.uniformPagesPerPrayer).toBe(4);
    expect(monthly.daysForFullKhatm).toBe(31);
    expect(monthly.timeframeHeadline).toContain("شهر واحد");
    expect(easternDigits.test(monthly.reflectionSentence)).toBe(false);
    expect(easternDigits.test(monthly.finishDateLabel)).toBe(false);

    const gentle = computeKhatmPaceReflection(
      distributeDailyPagesToPrayers(5),
      now,
      "Europe/London",
      false
    );
    expect(gentle.dailyPages).toBe(5);
    expect(gentle.daysForFullKhatm).toBe(121);
    expect(gentle.timeframeHeadline).toContain("4 months");

    const customMix = computeKhatmPaceReflection(
      { fajr: 4, dhuhr: 0, asr: 2, maghrib: 2, isha: 2 },
      now,
      "Africa/Cairo",
      true
    );
    expect(customMix.dailyPages).toBe(10);
    expect(customMix.activePrayerCount).toBe(4);
    expect(customMix.uniformPagesPerPrayer).toBeNull();
    expect(customMix.daysForFullKhatm).toBe(61);
    expect(easternDigits.test(customMix.reflectionSentence)).toBe(false);
  });

  it("builds modular offline asset packs (Quran text, 604 Mushaf fonts, multi-select Tafsirs, and WBW audio scopes) with zero AI model or reciter bloat", () => {
    const textUrls = buildQuranTextAssetUrls("/");
    const fontUrls = buildMushafPageFontUrls("/");
    const saadiUrls = buildBundledTafsirUrls("ar-saadi", "/");
    const mukhtasarUrls = buildBundledTafsirUrls("ar-mukhtasar", "/");
    const cdnTafsirUrls = buildBundledTafsirUrls("ar-ibn-kathir", "/");

    expect(fontUrls).toHaveLength(604);
    expect(saadiUrls).toHaveLength(114);
    expect(saadiUrls[0]).toBe("/assets/study/tafsir-opt/ar-saadi/s001.json");
    expect(mukhtasarUrls).toHaveLength(114);
    expect(mukhtasarUrls[0]).toBe("/assets/study/tafsir/ar-mukhtasar/s001.json");
    expect(cdnTafsirUrls).toHaveLength(0);

    const combined = [...textUrls, ...fontUrls, ...saadiUrls, ...mukhtasarUrls];
    expect(combined.some((u) => u.includes("/ort/"))).toBe(false);
    expect(combined.some((u) => u.includes("/model/"))).toBe(false);
    expect(combined.some((u) => u.includes(".onnx"))).toBe(false);
    expect(combined.some((u) => u.includes("/tilawa/"))).toBe(false);

    expect(resolveWordAudioPagesForScope("upcoming20", 595)).toHaveLength(20);
    expect(resolveWordAudioPagesForScope("upcoming20", 595).slice(0, 12)).toEqual([
      595, 596, 597, 598, 599, 600, 601, 602, 603, 604, 1, 2,
    ]);
    expect(resolveWordAudioPagesForScope("juz_amma", 1)).toHaveLength(23);
    expect(resolveWordAudioPagesForScope("all", 1)).toHaveLength(604);
  });
});
