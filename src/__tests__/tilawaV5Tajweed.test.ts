import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  createChecker,
  createTracker,
  trackerInput,
  type PhonemeEvidence,
  type ReferenceIndex,
} from "../engine/tilawa-core/engine/index";
import {
  loadReferenceIndex,
  MODEL_REGISTRY,
  SDK_VERSION,
  type CheckerEvent,
  type EngineEvent,
  type PositionEvent,
} from "../engine/tilawa-core/index";
import { RecitationGuard } from "../engine/recitation-guard";
import {
  getVerseRefWordCount,
  mushafGlyphWordRange,
  refWordToMushafGlyphIndex,
} from "../engine/mushafWordMapper";
import {
  ALL_V5_ERROR_CLASSES,
  classifyTilawaMistake,
  describeTilawaMistake,
  getMistakeHighlightPriority,
  isTajweedOrPronunciationMistake,
} from "../engine/tilawaMistakeGuide";
import {
  DEFAULT_TILAWA_MODEL_TIER,
  TilawaWebEngine,
} from "../engine/tilawaWebEngine";
import { DEFAULT_STATE, sanitizeState } from "../lib/storage";

let cachedRefIndex: ReferenceIndex | null = null;
function getRefIndex(): ReferenceIndex {
  if (cachedRefIndex) return cachedRefIndex;
  const refBin = fs.readFileSync(
    path.join(process.cwd(), "public/assets/tilawa/ref-v3.bin")
  );
  const refJson = JSON.parse(zlib.gunzipSync(refBin).toString("utf-8"));
  cachedRefIndex = loadReferenceIndex(refJson);
  return cachedRefIndex;
}

function makeWordChunk(
  index: ReferenceIndex,
  phones: string,
  startFrame: number
): { evidence: PhonemeEvidence; nextFrame: number } {
  let frame = startFrame;
  const phonemes = [...phones].map((p) => {
    const ph = { p, start: frame, end: frame, conf: 0.96 };
    frame += 2;
    return ph;
  });
  return {
    evidence: {
      inventory: index.inventoryId,
      frameMs: 40,
      phonemes,
    },
    nextFrame: frame + 1,
  };
}

describe("Tilawa v5 Pronunciation & Tajweed Upgrade", () => {
  it("bundles SDK 2.5.1, 10-head v3 tracker manifest, v5 word microscope verifier, and ref-v3 tajweed aux annotations", () => {
    expect(SDK_VERSION).toBe("2.5.1");
    expect(MODEL_REGISTRY.verifier).toBeDefined();
    expect(MODEL_REGISTRY.verifier?.id).toBe("tilawa-v5-word-microscope-int8");
    expect(MODEL_REGISTRY.verifier?.bytes).toBe(2_293_351);

    const liteTier = MODEL_REGISTRY.tiers.find((t) => t.tier === "lite");
    const fullTier = MODEL_REGISTRY.tiers.find((t) => t.tier === "full");
    expect(liteTier?.id).toBe("tilawa-v3-lite-c16-l256-int8");
    expect(fullTier?.id).toBe("tilawa-v3-full-c16-l256-int8");
    expect(Object.keys(liteTier?.manifest.heads ?? {})).toEqual(
      expect.arrayContaining([
        "log_probs",
        "inter1_log_probs",
        "timing_log_probs",
        "gem",
        "tafkheem",
        "ghunna",
        "qalqalah",
      ])
    );

    const refBin = fs.readFileSync(
      path.join(process.cwd(), "public/assets/tilawa/ref-v3.bin")
    );
    const refJson = JSON.parse(zlib.gunzipSync(refBin).toString("utf-8"));
    const index = loadReferenceIndex(refJson);
    expect(index.inventoryId).toBe("tilawa-atomic-v3");
    expect(index.words.length).toBeGreaterThan(77_000);
    expect(index.aux).toBeDefined();
    expect(index.aux?.tafkheem.length).toBe(index.phonemes.length);
    expect(index.aux?.ghunna.length).toBe(index.phonemes.length);
    expect(index.aux?.qalqalah.length).toBe(index.phonemes.length);
    expect(index.aux?.gem.length).toBe(index.phonemes.length);
  });

  it("emits confirmed V5 Tajweed & Pronunciation events immediately in RecitationGuard (even on ayah-final words) and clears on self-correction", () => {
    const words = [
      { surah: 1, ayah: 2, word: 1, start: 0, end: 6 }, // الحمد
      { surah: 1, ayah: 2, word: 2, start: 6, end: 9 }, // لله
      { surah: 1, ayah: 2, word: 3, start: 9, end: 11 }, // رب
      { surah: 1, ayah: 2, word: 4, start: 11, end: 18 }, // العالمين
      { surah: 1, ayah: 3, word: 1, start: 18, end: 24 }, // الرحمن
      { surah: 1, ayah: 3, word: 2, start: 24, end: 30 }, // الرحيم
    ];
    const guard = new RecitationGuard(words, { surah: new Set([1]) });

    const lockAt = (ayah: number, word: number, timeMs: number): PositionEvent => ({
      type: "position",
      v: 1,
      timeMs,
      referenceVersion: "ref-v3",
      expected: { surah: 1, ayah, word },
      observed: [
        {
          word: { surah: 1, ayah, word },
          span: {
            start: { surah: 1, ayah: 2, word: 1 },
            end: { surah: 1, ayah, word },
          },
          confidence: 0.96,
          cost: 0,
          per: 0,
        },
      ],
      state: "locked",
    });

    // Lock on 1:2:1..1:2:4 (end of ayah 2)
    guard.push(lockAt(2, 1, 300));
    guard.push(lockAt(2, 2, 700));
    guard.push(lockAt(2, 3, 1100));
    guard.push(lockAt(2, 4, 1600));

    // V5 Word Verifier flags a short_vowel slip on 1:2:1 and missing_shadda on 1:2:3, plus qalqalah/madd on final word 1:2:4
    const harakahEv: CheckerEvent = {
      type: "checker",
      v: 1,
      id: "1:w0",
      timeMs: 1620,
      state: "confirmed",
      errorClass: "short_vowel",
      location: { surah: 1, ayah: 2, word: 1 },
      expected: "الحمدu",
      observed: "الحمدa",
      confidence: 0.92,
    };
    const finalMaddEv: CheckerEvent = {
      type: "checker",
      v: 1,
      id: "1:madd3",
      timeMs: 1650,
      state: "confirmed",
      errorClass: "madd_natural",
      location: { surah: 1, ayah: 2, word: 4 },
      confidence: 0.9,
      madd: {
        held: 1.4,
        expected: { min: 4, max: 5 },
        direction: "short",
        rule: "muttasil",
      },
    };

    const out1 = guard.push(harakahEv);
    expect(out1).toHaveLength(1);
    expect((out1[0] as CheckerEvent).errorClass).toBe("short_vowel");
    expect((out1[0] as CheckerEvent).state).toBe("confirmed");

    // Final word of the ayah emits immediately without waiting for another word!
    const out2 = guard.push(finalMaddEv);
    expect(out2).toHaveLength(1);
    expect((out2[0] as CheckerEvent).errorClass).toBe("madd_natural");

    // Reciter goes back to start of ayah 2 (1:2:1) and re-reads past 1:2:1 cleanly -> resolves 1:w0!
    guard.push(lockAt(2, 1, 2200));
    guard.push(lockAt(2, 2, 2600));
    const resolvedStep = guard.push(lockAt(2, 3, 3000));
    const resolvedEvents = resolvedStep.filter(
      (e): e is CheckerEvent => e.type === "checker" && e.state === "resolved"
    );
    expect(resolvedEvents.map((e) => e.id)).toContain("1:w0");
  });

  it("classifies and formats all 23 memorization, pronunciation, and tajweed error classes with Western digits only", () => {
    expect(ALL_V5_ERROR_CLASSES).toHaveLength(23);
    const easternDigits = /[\u0660-\u0669\u06F0-\u06F9]/;

    for (const cls of ALL_V5_ERROR_CLASSES) {
      const ar = describeTilawaMistake({ errorClass: cls }, true);
      const en = describeTilawaMistake({ errorClass: cls }, false);
      expect(ar.label.length).toBeGreaterThan(1);
      expect(ar.hint.length).toBeGreaterThan(4);
      expect(en.label.length).toBeGreaterThan(1);
      expect(en.hint.length).toBeGreaterThan(4);
      expect(easternDigits.test(ar.hint)).toBe(false);
    }

    // Specific V5 diagnostic formatting checks
    const fathaForDamma = describeTilawaMistake(
      { errorClass: "short_vowel", expected: "الحمدu", observed: "الحمدa" },
      true
    );
    expect(fathaForDamma.category).toBe("pronunciation");
    expect(fathaForDamma.hint).toContain("فتحة");
    expect(fathaForDamma.hint).toContain("الضمة");

    const droppedVowel = describeTilawaMistake(
      { errorClass: "short_vowel", expected: "خلقaكم", observed: "خلقكم" },
      false
    );
    expect(droppedVowel.hint).toContain("dropped");

    const makhrajSwap = describeTilawaMistake(
      { errorClass: "consonant_sad_sin", expected: "صراط", observed: "سراط" },
      true
    );
    expect(makhrajSwap.hint).toContain("(س)");
    expect(makhrajSwap.hint).toContain("(ص)");

    const maddNote = describeTilawaMistake(
      {
        errorClass: "madd_natural",
        madd: {
          held: 1.8,
          expected: { min: 4, max: 5 },
          direction: "short",
          rule: "muttasil",
        },
      },
      true
    );
    expect(maddNote.category).toBe("tajweed");
    expect(maddNote.hint).toContain("1.8");
    expect(maddNote.hint).toContain("4-5");
    expect(easternDigits.test(maddNote.hint)).toBe(false);

    expect(classifyTilawaMistake("ghunna")).toBe("tajweed");
    expect(classifyTilawaMistake("qalqalah")).toBe("tajweed");
    expect(classifyTilawaMistake("tafkheem")).toBe("tajweed");
    expect(classifyTilawaMistake("missing_shadda")).toBe("tajweed");
    expect(isTajweedOrPronunciationMistake("wrong_word")).toBe(false);
    expect(isTajweedOrPronunciationMistake("ghunna")).toBe(true);
    expect(getMistakeHighlightPriority("wrong_word")).toBeGreaterThan(
      getMistakeHighlightPriority("ghunna")
    );
  });

  it("defaults to Studio ('full') tier and completely stops Tajweed/mistake checking on TilawaWebEngine", () => {
    expect(DEFAULT_TILAWA_MODEL_TIER).toBe("full");
    expect(DEFAULT_STATE.tilawa.tier).toBe("full");
    expect(sanitizeState({}).tilawa.tier).toBe("full");

    const engine = new TilawaWebEngine();
    expect(engine.getState().preferredTier).toBe("full");
    expect(engine.getState().tajweedMistakesEnabled).toBe(false);
    expect(engine.getState().isWordVerifierReady).toBe(false);
    expect(engine.getState().mistakes).toEqual([]);
    expect(engine.getState().latestAlert).toBeNull();

    engine.setTajweedMistakesEnabled(true);
    expect(engine.getState().tajweedMistakesEnabled).toBe(false);
    expect(engine.getState().mistakes).toEqual([]);
  });

  it("snaps backward immediately on mid-ayah repeats (even after a stumble/pause) and detects both memorization & V5 Tajweed mistakes on the repeat pass", () => {
    const index = getRefIndex();
    const fatihaWords = index.words.filter((w) => w.surah === 1 && w.end > w.start);
    const wordOf = (ayah: number, word: number) =>
      fatihaWords.find((w) => w.ayah === ayah && w.word === word)!;
    const phonesOf = (ayah: number, word: number) => {
      const w = wordOf(ayah, word);
      return index.phonemes.slice(w.start, w.end);
    };

    const passage = {
      from: { surah: 1, ayah: 2, word: 1 },
      to: { surah: 1, ayah: 7, word: 9 },
    };

    const tracker = createTracker(index, {
      mode: "memorization",
      passage,
      acquireMs: 480,
      prior: { surah: 1, ayah: 2, weight: 1 },
    });
    const checker = createChecker(index, {
      passage,
      mode: "pronunciation",
      externalPronunciationVerifier: true,
      policy: {
        confirm: { after: "next-word" },
        minConfidence: 0.42,
      },
    });
    const guard = new RecitationGuard(index.words, { surah: new Set([1]) });

    let frame = 0;
    const allGuardedEvents: EngineEvent[] = [];
    const feedWord = (phones: string, pauseFramesAfter = 0): EngineEvent[] => {
      const built = makeWordChunk(index, phones, frame);
      frame = built.nextFrame + pauseFramesAfter;
      const posOut = tracker.push(trackerInput(built.evidence));
      const chkOut = checker.push(built.evidence, posOut);
      const guarded = [...posOut, ...chkOut].flatMap((ev) => guard.push(ev));
      allGuardedEvents.push(...guarded);
      return guarded;
    };

    // PASS 1: Read 1:2:1..1:2:4 and 1:3:1..1:3:2 cleanly!
    feedWord(phonesOf(2, 1)); // الحمد
    feedWord(phonesOf(2, 2)); // لله
    feedWord(phonesOf(2, 3)); // رب
    feedWord(phonesOf(2, 4), 4); // العالمين
    feedWord(phonesOf(3, 1)); // الرحمن
    feedWord(phonesOf(3, 2), 10); // الرحيم + pause

    const pass1Queued = checker.drainPronunciationWords();
    expect(pass1Queued.length).toBeGreaterThanOrEqual(4);
    expect(pass1Queued.every((q) => q.occurrence === 1)).toBe(true);

    // Simulate a brief stumble/noise then immediately jump BACKWARD mid-ayah to 1:2:2 (لله) -> 1:2:3 (WRONG WORD: مالك instead of رب!) -> 1:2:4 (العالمين)
    const backwardLandingEvents = feedWord(phonesOf(2, 2)); // لله (mid-ayah backward jump!)
    const lockedBackPositions = backwardLandingEvents.filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    // Guard + Tracker must immediately emit the mid-ayah backward lock on 1:2:2 without waiting 3 words!
    expect(lockedBackPositions.length).toBeGreaterThanOrEqual(1);
    expect(lockedBackPositions.at(-1)?.observed[0]?.word).toEqual({
      surah: 1,
      ayah: 2,
      word: 2,
    });

    // Now make a memorization mistake on 1:2:3 (saying مالك from 1:4:1 instead of رب!) and read 1:2:4 (العالمين) + 1:3:1 (الرحمن)
    feedWord(phonesOf(4, 1)); // WRONG WORD at 1:2:3!
    feedWord(phonesOf(2, 4)); // العالمين (confirms 1:2:3 wrong_word!)
    feedWord(phonesOf(3, 1)); // الرحمن

    const confirmedWrongOnRepeat = allGuardedEvents.filter(
      (e): e is CheckerEvent =>
        e.type === "checker" &&
        e.state === "confirmed" &&
        e.errorClass === "wrong_word" &&
        e.location.surah === 1 &&
        e.location.ayah === 2 &&
        e.location.word === 3
    );
    expect(confirmedWrongOnRepeat.length).toBeGreaterThanOrEqual(1);

    // Also verify V5 Tajweed / Pronunciation words on Pass 2 were re-queued under occurrence 2 (NOT blocked by occurrence 1)!
    const pass2Queued = checker.drainPronunciationWords();
    expect(pass2Queued.some((q) => q.occurrence === 2)).toBe(true);
    const reReadAlamin = pass2Queued.find(
      (q) =>
        index.words[q.wi]?.surah === 1 &&
        index.words[q.wi]?.ayah === 2 &&
        index.words[q.wi]?.word === 4
    );
    expect(reReadAlamin).toBeDefined();
    expect(reReadAlamin?.occurrence).toBe(2);

    // Apply a simulated V5 LocalWordMicroscope Tajweed judgment on Pass 2's re-read word and ensure Guard emits it immediately!
    const pronOut = checker.applyPronunciationJudgments([
      {
        wi: reReadAlamin!.wi,
        occurrence: reReadAlamin!.occurrence,
        siteKey: `w${reReadAlamin!.wi}`,
        judgment: {
          errorClass: "short_vowel",
          state: "confirmed",
          confidence: 0.91,
          score: 7.4,
          expected: phonesOf(2, 4),
          observed: `${phonesOf(2, 4).slice(0, -1)}u`,
        },
      },
    ]);
    const guardedPron = pronOut.flatMap((ev) => guard.push(ev));
    expect(guardedPron).toHaveLength(1);
    expect((guardedPron[0] as CheckerEvent).errorClass).toBe("short_vowel");
    expect((guardedPron[0] as CheckerEvent).state).toBe("confirmed");
  });

  it("supersedes and re-alerts in RecitationGuard when a reciter goes back to fix a mistake and makes a mistake on the same word again", () => {
    const words = [
      { surah: 1, ayah: 2, word: 1, start: 0, end: 6 },
      { surah: 1, ayah: 2, word: 2, start: 6, end: 9 },
      { surah: 1, ayah: 2, word: 3, start: 9, end: 11 },
      { surah: 1, ayah: 2, word: 4, start: 11, end: 18 },
      { surah: 1, ayah: 3, word: 1, start: 18, end: 24 },
    ];
    const guard = new RecitationGuard(words, { surah: new Set([1]) });
    const lock = (
      ayah: number,
      word: number,
      runStartWord: number,
      timeMs: number
    ): PositionEvent => ({
      type: "position",
      v: 1,
      timeMs,
      referenceVersion: "ref-v3",
      expected: { surah: 1, ayah, word },
      observed: [
        {
          word: { surah: 1, ayah, word },
          span: {
            start: { surah: 1, ayah: 2, word: runStartWord },
            end: { surah: 1, ayah, word },
          },
          confidence: 0.95,
          cost: 0,
          per: 0,
        },
      ],
      state: "locked",
    });

    guard.push(lock(2, 1, 1, 200));
    guard.push(lock(2, 2, 1, 500));
    guard.push(lock(2, 3, 1, 800));
    // Mistake #1 on 1:2:2
    const err1 = guard.push({
      type: "checker",
      v: 1,
      id: "1:2:2#1",
      timeMs: 820,
      state: "confirmed",
      errorClass: "ghunna",
      location: { surah: 1, ayah: 2, word: 2 },
      confidence: 0.9,
    });
    expect(err1).toHaveLength(1);

    // Go back mid-ayah to 1:2:2 and make ANOTHER mistake (#2) on 1:2:2!
    const backEv = guard.push(lock(2, 2, 2, 1200));
    expect(backEv).toHaveLength(1); // Immediate mid-ayah backward snap!
    guard.push(lock(2, 3, 2, 1500));
    const err2 = guard.push({
      type: "checker",
      v: 1,
      id: "1:2:2#2",
      timeMs: 1520,
      state: "confirmed",
      errorClass: "missing_shadda",
      location: { surah: 1, ayah: 2, word: 2 },
      confidence: 0.93,
    });
    // Old #1 is resolved/superseded and new #2 is confirmed!
    expect(
      err2.some(
        (e) =>
          e.type === "checker" && e.id === "1:2:2#1" && e.state === "resolved"
      )
    ).toBe(true);
    expect(
      err2.some(
        (e) =>
          e.type === "checker" &&
          e.id === "1:2:2#2" &&
          e.state === "confirmed" &&
          e.errorClass === "missing_shadda"
      )
    ).toBe(true);

    // Advancing to 1:2:4 and 1:3:1 must NOT falsely clear #2!
    const step4 = guard.push(lock(2, 4, 2, 1900));
    const step5 = guard.push(lock(3, 1, 2, 2300));
    expect(
      [...step4, ...step5].some(
        (e) =>
          e.type === "checker" && e.id === "1:2:2#2" && e.state === "resolved"
      )
    ).toBe(false);
  });

  it("detects omitted words on repeat passes and queues ayah-final words live during a waqf pause without needing the next ayah", () => {
    const index = getRefIndex();
    const fatihaWords = index.words.filter((w) => w.surah === 1 && w.end > w.start);
    const phonesOf = (ayah: number, word: number) => {
      const w = fatihaWords.find((x) => x.ayah === ayah && x.word === word)!;
      return index.phonemes.slice(w.start, w.end);
    };

    const passage = {
      from: { surah: 1, ayah: 2, word: 1 },
      to: { surah: 1, ayah: 7, word: 9 },
    };
    const tracker = createTracker(index, {
      mode: "memorization",
      passage,
      acquireMs: 480,
      prior: { surah: 1, ayah: 2, weight: 1 },
    });
    const checker = createChecker(index, {
      passage,
      mode: "pronunciation",
      externalPronunciationVerifier: true,
      policy: {
        confirm: { after: "next-word" },
        minConfidence: 0.42,
      },
    });
    const guard = new RecitationGuard(index.words, { surah: new Set([1]) });

    let frame = 0;
    const guardedAll: EngineEvent[] = [];
    const feed = (phones: string, pauseFrames = 0) => {
      const built = makeWordChunk(index, phones, frame);
      frame = built.nextFrame + pauseFrames;
      const posOut = tracker.push(trackerInput(built.evidence));
      const chkOut = checker.push(built.evidence, posOut);
      guardedAll.push(...[...posOut, ...chkOut].flatMap((ev) => guard.push(ev)));
    };

    // Pass 1: Read 1:2:1..1:2:4 cleanly, then simulate 320 ms of trailing waqf silence frames in posteriors/heads
    feed(phonesOf(2, 1));
    feed(phonesOf(2, 2));
    feed(phonesOf(2, 3));
    feed(phonesOf(2, 4));
    // Push empty-phoneme trailing silence window (8 frames = 320 ms at 40 ms/frame) so `frames.endFrame` advances past 1:2:4
    const silenceFrames = 8;
    const k = 2;
    const ids = new Array(silenceFrames * k).fill(0);
    const probs = new Array(silenceFrames * k).fill(-10);
    for (let f = 0; f < silenceFrames; f++) probs[f * k] = 0; // log(1.0) on blank
    checker.push(
      {
        inventory: index.inventoryId,
        frameMs: 40,
        phonemes: [],
        posteriors: {
          k,
          startFrame: frame,
          nFrames: silenceFrames,
          ids,
          probs,
        },
      },
      []
    );
    frame += silenceFrames;

    const waqfQueued = checker.drainPronunciationWords();
    const alaminWaqf = waqfQueued.find(
      (q) =>
        index.words[q.wi]?.surah === 1 &&
        index.words[q.wi]?.ayah === 2 &&
        index.words[q.wi]?.word === 4
    );
    // Ayah-final word 1:2:4 must be queued live during waqf pause with pausedAfter=true!
    expect(alaminWaqf).toBeDefined();
    expect(alaminWaqf?.boundary.pausedAfter).toBe(true);

    // Pass 2: Go back to 1:2:1 and SKIP 1:2:3 (رب), reading 1:2:1 -> 1:2:2 -> 1:2:4 -> 1:3:1 -> 1:3:2 -> 1:4:1
    feed(phonesOf(2, 1));
    feed(phonesOf(2, 2));
    feed(phonesOf(2, 4)); // skipped 1:2:3!
    feed(phonesOf(3, 1));
    feed(phonesOf(3, 2));
    feed(phonesOf(4, 1));

    const skipAlerts = guardedAll.filter(
      (e): e is CheckerEvent =>
        e.type === "checker" &&
        e.state === "confirmed" &&
        (e.errorClass === "omitted_word" || e.errorClass === "skipped_passage") &&
        e.location.surah === 1 &&
        e.location.ayah === 2 &&
        e.location.word === 3
    );
    expect(skipAlerts.length).toBeGreaterThanOrEqual(1);
  });

  it("aligns QCF V4 Mushaf glyph tokens 1:1 with Tilawa ref-v3 word counts across all 6,236 ayahs", () => {
    const index = getRefIndex();
    const refCountByAyah = new Map<string, number>();
    for (const w of index.words) {
      if (w.end <= w.start) continue;
      const key = `${w.surah}:${w.ayah}`;
      refCountByAyah.set(key, (refCountByAyah.get(key) ?? 0) + 1);
    }

    const versesTsv = fs
      .readFileSync(path.join(process.cwd(), "public/assets/data/verses.tsv"), "utf-8")
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);

    expect(versesTsv.length).toBe(6236);
    for (const line of versesTsv) {
      const parts = line.split("\t");
      const surahId = Number(parts[0]);
      const verseNumber = Number(parts[1]);
      const glyphs = parts[5] ? parts[5].split("|") : [];
      const expectedRefWords = refCountByAyah.get(`${surahId}:${verseNumber}`) ?? 0;
      expect(getVerseRefWordCount(surahId, verseNumber, glyphs.length)).toBe(expectedRefWords);
      const [lastStart, lastEnd] = mushafGlyphWordRange(surahId, verseNumber, glyphs.length);
      expect(lastEnd).toBe(expectedRefWords);
      expect(lastStart).toBeLessThanOrEqual(lastEnd);
      expect(refWordToMushafGlyphIndex(surahId, verseNumber, expectedRefWords)).toBe(glyphs.length);
    }
  });

  it("locks immediately on mid-Surah mutashabihat (2:255 vs 3:2) with zero false missing words above the starting ayah", () => {
    const index = getRefIndex();
    const words255 = index.words.filter(
      (w) => w.surah === 2 && w.ayah === 255 && w.end > w.start
    );

    const tracker = createTracker(index, {
      mode: "free",
      acquireMs: 200,
      prior: { surah: 2, ayah: 255, weight: 1 },
      priorRange: {
        ranges: [{ from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 286 } }],
        weight: 0.92,
      },
    });
    const checker = createChecker(index, {
      mode: "pronunciation",
      externalPronunciationVerifier: true,
      policy: {
        confirm: { after: "next-word" },
        minConfidence: 0.6,
      },
    });
    const guard = new RecitationGuard(index.words, { surah: new Set([2]) });

    let frame = 0;
    const lockedKeys: string[] = [];
    const guardedMistakes: CheckerEvent[] = [];

    // Recite the first 6 words of 2:255 (identical to 3:2: الله لا إله إلا هو الحي)
    for (let i = 0; i < 6; i++) {
      const w = words255[i]!;
      const phones = index.phonemes.slice(w.start, w.end);
      const built = makeWordChunk(index, phones, frame);
      frame = built.nextFrame;
      const posOut = tracker.push(trackerInput(built.evidence));
      const chkOut = checker.push(built.evidence, posOut);
      for (const ev of [...posOut, ...chkOut].flatMap((e) => guard.push(e))) {
        if (ev.type === "position" && ev.state === "locked" && ev.observed[0]?.word) {
          const lw = ev.observed[0].word;
          lockedKeys.push(`${lw.surah}:${lw.ayah}:${lw.word}`);
        } else if (ev.type === "checker" && ev.state === "confirmed") {
          guardedMistakes.push(ev);
        }
      }
    }

    // Must lock inside 2:255 by word 3 without waiting 8 words for 3:2 disambiguation!
    expect(lockedKeys).toContain("2:255:3");
    expect(lockedKeys).toContain("2:255:6");
    // Zero false missing words for 2:1..2:254!
    expect(guardedMistakes).toEqual([]);
  });

  it("never promotes unverified suspected skips or uncertain downgrades into shown mistakes in RecitationGuard", () => {
    const words = [
      { surah: 2, ayah: 255, word: 1, start: 0, end: 5 },
      { surah: 2, ayah: 255, word: 2, start: 5, end: 8 },
      { surah: 2, ayah: 255, word: 3, start: 8, end: 13 },
      { surah: 2, ayah: 255, word: 4, start: 13, end: 17 },
      { surah: 2, ayah: 255, word: 5, start: 17, end: 20 },
      { surah: 2, ayah: 255, word: 6, start: 20, end: 25 },
    ];
    const guard = new RecitationGuard(words, { surah: new Set([2]) });
    const lock = (word: number): PositionEvent => ({
      type: "position",
      v: 1,
      timeMs: word * 300,
      referenceVersion: "ref-v3",
      state: "locked",
      expected: { surah: 2, ayah: 255, word },
      observed: [
        {
          word: { surah: 2, ayah: 255, word },
          span: {
            start: { surah: 2, ayah: 255, word: 1 },
            end: { surah: 2, ayah: 255, word },
          },
          confidence: 0.9,
          cost: 0,
          per: 0,
        },
      ],
    });

    guard.push(lock(1));
    // Raw unverified `suspected` omission (due is undefined/false)
    const rawSuspect: CheckerEvent = {
      type: "checker",
      v: 1,
      id: "2:255:2#1",
      timeMs: 400,
      state: "suspected",
      errorClass: "omitted_word",
      location: { surah: 2, ayah: 255, word: 2 },
      confidence: 0.5,
    };
    expect(guard.push(rawSuspect)).toEqual([]);

    // Even after advancing 4 words past word 2, un-due suspicion must NOT be promoted!
    for (const w of [3, 4, 5, 6]) {
      const emitted = guard.push(lock(w)).filter((e) => e.type === "checker");
      expect(emitted).toEqual([]);
    }

    // Posterior-certified `due: true` omission DOES surface, and immediately resolves if later downgraded to `uncertain`
    const dueSuspect: CheckerEvent = { ...rawSuspect, id: "2:255:3#2", location: { surah: 2, ayah: 255, word: 3 }, due: true };
    const dueOut = guard.push(dueSuspect);
    expect(dueOut).toHaveLength(1);
    expect((dueOut[0] as CheckerEvent).state).toBe("confirmed");

    const uncertainOut = guard.push({ ...dueSuspect, state: "uncertain" });
    expect(uncertainOut).toHaveLength(1);
    expect((uncertainOut[0] as CheckerEvent).state).toBe("resolved");
  });

  it("pure fastFollow mode locks on Word 1, advances on the 1st phoneme via peek(), stays strictly sequential across mutashabihat, disambiguates Ar-Rahman refrains, and suppresses all checker events", () => {
    const index = getRefIndex();
    const tracker = createTracker(index, {
      mode: "free",
      fastFollow: true,
      gatedJumps: true,
      acquireMs: 0,
      allowedSurahs: new Set([2]),
      prior: { surah: 2, ayah: 255, weight: 1 },
      priorRange: {
        ranges: [{ from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 286 } }],
        weight: 0.92,
      },
    });
    const guard = new RecitationGuard(index.words, {
      surah: new Set([2]),
      pureFollowing: true,
      gatedJumps: true,
      viewportAnchor: { surah: 2, ayah: 255 },
    });

    const wordsOfAyah = (surah: number, ayah: number) =>
      index.words.filter((w) => w.surah === surah && w.ayah === ayah && w.end > w.start);

    let frame = 0;
    const toEvidence = (phones: string, startAt = frame): PhonemeEvidence => {
      let f = startAt;
      const phonemes = [...phones].map((p) => {
        const item = { p, start: f, end: f + 1, conf: 0.94 };
        f += 2;
        return item;
      });
      return { inventory: index.inventoryId, frameMs: 40, phonemes };
    };
    const pushEvents = (phones: string): EngineEvent[] => {
      const ev = toEvidence(phones, frame);
      frame += phones.length * 2;
      return tracker.push(ev).flatMap((e) => guard.push(e));
    };
    const pushPhones = (phones: string): PositionEvent[] =>
      pushEvents(phones).filter(
        (e): e is PositionEvent => e.type === "position" && e.state === "locked"
      );

    // 1a. Unique opening word on viewport (`67:1:1` تَبَارَكَ) locks authoritatively right inside Word 1!
    const mulkTracker = createTracker(index, {
      mode: "free",
      fastFollow: true,
      gatedJumps: true,
      acquireMs: 0,
      allowedSurahs: new Set([67]),
      prior: { surah: 67, ayah: 1, weight: 1 },
      priorRange: {
        ranges: [{ from: { surah: 67, ayah: 1 }, to: { surah: 67, ayah: 30 } }],
        weight: 0.92,
      },
    });
    const mulk1 = wordsOfAyah(67, 1);
    const mulkLock1 = mulkTracker
      .push(toEvidence(index.phonemes.slice(mulk1[0]!.start, mulk1[0]!.end), 0))
      .filter((e): e is PositionEvent => e.type === "position" && e.state === "locked");
    expect(mulkLock1.length).toBeGreaterThan(0);
    expect(mulkLock1.at(-1)!.observed[0]!.word).toEqual({ surah: 67, ayah: 1, word: 1 });

    // 1b. Same-page shared Word 1 (`2:255:1` الله vs `2:257:1` الله): ranks 2:255:1 #1 on Word 1 and locks authoritatively on Word 2 (`لا`)!
    const kursi = wordsOfAyah(2, 255);
    const w1Phones = index.phonemes.slice(kursi[0]!.start, kursi[0]!.end);
    const w1Raw = tracker.push(toEvidence(w1Phones, frame));
    frame += w1Phones.length * 2;
    const w1Pos = w1Raw.find((e): e is PositionEvent => e.type === "position");
    expect(w1Pos?.observed[0]?.word).toEqual({ surah: 2, ayah: 255, word: 1 });

    const w2Phones = index.phonemes.slice(kursi[1]!.start, kursi[1]!.end);
    const lock2 = pushPhones(w2Phones);
    expect(lock2.length).toBeGreaterThan(0);
    expect(lock2.at(-1)!.observed[0]!.word).toEqual({ surah: 2, ayah: 255, word: 2 });

    // 2. Sub-window non-mutating `tracker.peek()` advances to Word 3 on its very first phoneme without mutating tracker state!
    const w3Phones = index.phonemes.slice(kursi[2]!.start, kursi[2]!.end);
    const previewEvents = tracker.peek!(toEvidence(w3Phones.slice(0, 1), frame));
    expect(previewEvents).toHaveLength(1);
    expect(previewEvents[0]!.observed[0]!.word).toEqual({ surah: 2, ayah: 255, word: 3 });

    // Pushing full Word 3 still commits cleanly from untouched state
    const lock3 = pushPhones(w3Phones);
    expect(lock3.at(-1)!.observed[0]!.word).toEqual({ surah: 2, ayah: 255, word: 3 });

    // 3. Continuous sequential reading through mutashabihat (2:255 -> 2:256) + mid-ayah self-correction repeat never auto-jumps or pops false proposals!
    const allSequentialEvents: EngineEvent[] = [];
    for (let wi = 3; wi < kursi.length; wi++) {
      const w = kursi[wi]!;
      allSequentialEvents.push(...pushEvents(index.phonemes.slice(w.start, w.end)));
    }
    const a256 = wordsOfAyah(2, 256);
    for (let wi = 0; wi < 6; wi++) {
      const w = a256[wi]!;
      allSequentialEvents.push(...pushEvents(index.phonemes.slice(w.start, w.end)));
    }
    // Immediate 1-word mid-ayah repeat back 4 words inside 2:256 (`2:256:6 -> 2:256:2` إِكْرَاهَ) snaps cleanly
    const repeatWord = a256[1]!;
    const repeatOut = pushPhones(index.phonemes.slice(repeatWord.start, repeatWord.end));
    expect(repeatOut.at(-1)?.observed[0]?.word).toEqual({ surah: 2, ayah: 256, word: 2 });

    // Zero false jump proposals during continuous sequential reading!
    expect(allSequentialEvents.filter((e) => e.type === "jump_proposal")).toEqual([]);

    // 4. Pure following guard drops 100% of checker events
    const suppressed = guard.push({
      type: "checker",
      v: 1,
      id: "2:255:2#99",
      timeMs: 1200,
      state: "confirmed",
      errorClass: "wrong_word",
      location: { surah: 2, ayah: 255, word: 2 },
      confidence: 0.99,
    });
    expect(suppressed).toEqual([]);

    // 5. Same-Surah identical refrain disambiguation (Surah Ar-Rahman 55:55 vs 55:13) locks onto the visible viewport ayah (55:55) and stays sequential across 55:56 -> 55:57!
    const rahmanTracker = createTracker(index, {
      mode: "free",
      fastFollow: true,
      gatedJumps: true,
      acquireMs: 0,
      allowedSurahs: new Set([55]),
      prior: { surah: 55, ayah: 55, weight: 1 },
      priorRange: {
        ranges: [{ from: { surah: 55, ayah: 1 }, to: { surah: 55, ayah: 78 } }],
        weight: 0.92,
      },
    });
    let rFrame = 0;
    const pushRahman = (surah: number, ayah: number) => {
      const ws = wordsOfAyah(surah, ayah);
      const out: EngineEvent[] = [];
      for (const w of ws) {
        const ph = index.phonemes.slice(w.start, w.end);
        const ev = toEvidence(ph, rFrame);
        rFrame += ph.length * 2;
        out.push(...rahmanTracker.push(ev));
      }
      return out;
    };
    const r55Out = pushRahman(55, 55).filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(r55Out.length).toBeGreaterThan(0);
    expect(r55Out.at(-1)!.observed[0]!.word.ayah).toBe(55);

    // Continuing through 55:56 and the identical refrain 55:57 stays strictly at 56 -> 57 (never teleports to 55:13 or 55:77!)
    const r56Out = pushRahman(55, 56).filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(r56Out.at(-1)!.observed[0]!.word.ayah).toBe(56);
    const r57Out = pushRahman(55, 57).filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(r57Out.at(-1)!.observed[0]!.word.ayah).toBe(57);
  });

  it("never auto-jumps once locked in sequential reading: emits jump_proposal popup, auto-clears on continued sequential reading, mutes on dismiss, and jumps live on confirm", () => {
    const index = getRefIndex();
    const wordsOfAyah = (surah: number, ayah: number) =>
      index.words.filter((w) => w.surah === surah && w.ayah === ayah && w.end > w.start);

    let frame = 0;
    const toEvidence = (phones: string): PhonemeEvidence => {
      const phonemes = [...phones].map((p) => {
        const item = { p, start: frame, end: frame + 1, conf: 0.94 };
        frame += 2;
        return item;
      });
      return { inventory: index.inventoryId, frameMs: 40, phonemes };
    };

    const tracker = createTracker(index, {
      mode: "free",
      fastFollow: true,
      gatedJumps: true,
      acquireMs: 0,
      allowedSurahs: new Set([2]),
      prior: { surah: 2, ayah: 2, weight: 1 },
      priorRange: {
        ranges: [{ from: { surah: 2, ayah: 1 }, to: { surah: 2, ayah: 286 } }],
        weight: 0.92,
      },
    });
    const guard = new RecitationGuard(index.words, {
      surah: new Set([2]),
      pureFollowing: true,
      gatedJumps: true,
      viewportAnchor: { surah: 2, ayah: 2 },
    });
    const pushAll = (phones: string): EngineEvent[] =>
      tracker.push(toEvidence(phones)).flatMap((e) => guard.push(e));

    // 1. Lock cleanly at 2:2 and build sequential momentum into 2:3
    const a2 = wordsOfAyah(2, 2);
    const a3 = wordsOfAyah(2, 3);
    const lockA2 = pushAll(index.phonemes.slice(a2[0]!.start, a2.at(-1)!.end)).filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(lockA2.at(-1)?.observed[0]?.word.ayah).toBe(2);

    const lockA3 = pushAll(index.phonemes.slice(a3[0]!.start, a3[3]!.end)).filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(lockA3.at(-1)?.observed[0]?.word).toEqual({ surah: 2, ayah: 3, word: 4 });

    // 2. Passive viewport scroll update (`updateContext` to 2:255) while already locked MUST NOT unlock or derail 2:3!
    tracker.updateContext!({
      allowedSurahs: new Set([2]),
      prior: { surah: 2, ayah: 255, weight: 1 },
    });
    const stayOnA3 = pushAll(index.phonemes.slice(a3[4]!.start, a3[5]!.end)).filter(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(stayOnA3.at(-1)?.observed[0]?.word).toEqual({ surah: 2, ayah: 3, word: 6 });

    // 3. Reciting a distant ayah (`2:285`, +282 ayahs away) MUST NOT auto-jump `locked` position; it must emit `jump_proposal`!
    const a285 = wordsOfAyah(2, 285);
    const distantEvents1: EngineEvent[] = [];
    for (let wi = 0; wi < 6; wi++) {
      distantEvents1.push(
        ...pushAll(index.phonemes.slice(a285[wi]!.start, a285[wi]!.end))
      );
    }
    const lockedDuringUnconfirmed285 = distantEvents1.filter(
      (e): e is PositionEvent =>
        e.type === "position" && e.state === "locked" && e.observed[0]?.word.ayah === 285
    );
    expect(lockedDuringUnconfirmed285).toEqual([]);

    const proposals285 = distantEvents1.filter((e) => e.type === "jump_proposal");
    expect(proposals285.length).toBeGreaterThan(0);
    const latestProp285 = proposals285.at(-1)!;
    expect(latestProp285.type === "jump_proposal" && latestProp285.proposal?.targetAyah).toEqual({
      surah: 2,
      ayah: 285,
    });

    // 4. Resuming sequential reading on current ayah (`2:3:7`, `2:3:8`) auto-clears the popup (`proposal: null`)!
    const resumeOut = [
      ...pushAll(index.phonemes.slice(a3[6]!.start, a3[6]!.end)),
      ...pushAll(index.phonemes.slice(a3[7]!.start, a3[7]!.end)),
    ];
    expect(
      resumeOut.some((e) => e.type === "jump_proposal" && e.proposal === null)
    ).toBe(true);
    expect(
      resumeOut.some(
        (e) =>
          e.type === "position" &&
          e.state === "locked" &&
          e.observed[0]?.word.surah === 2 &&
          e.observed[0]?.word.ayah === 3
      )
    ).toBe(true);

    // 5. Cross-Surah jump while scoped to Surah 2 (`67:1` Surah Al-Mulk): proposes `67:1`, dismiss mutes it, and confirm jumps live to `67:1`!
    const mulk2 = wordsOfAyah(67, 2);
    const mulk1 = wordsOfAyah(67, 1);
    const crossSurahEvents: EngineEvent[] = [];
    for (let wi = 0; wi < 6; wi++) {
      crossSurahEvents.push(
        ...pushAll(index.phonemes.slice(mulk1[wi]!.start, mulk1[wi]!.end))
      );
    }
    // Zero unconfirmed auto-jumps to Surah 67!
    expect(
      crossSurahEvents.some(
        (e) =>
          e.type === "position" &&
          e.state === "locked" &&
          e.observed[0]?.word.surah === 67
      )
    ).toBe(false);
    const mulkProposals = crossSurahEvents.filter((e) => e.type === "jump_proposal");
    expect(mulkProposals.length).toBeGreaterThan(0);
    const activeMulkProp = mulkProposals.at(-1)!;
    expect(
      activeMulkProp.type === "jump_proposal" && activeMulkProp.proposal?.targetAyah
    ).toEqual({ surah: 67, ayah: 1 });

    // User clicks Confirm ("Jump") -> immediately locks onto live word in Surah 67 (`67:1:6`) and follows `67:1:7..9 -> 67:2:1`!
    guard.authorizeConfirmedJump(67);
    const confirmedEvents = tracker.confirmProposedJump!().flatMap((e) => guard.push(e));
    expect(
      confirmedEvents.some((e) => e.type === "jump_proposal" && e.proposal === null)
    ).toBe(true);
    const confirmedLock = confirmedEvents.find(
      (e): e is PositionEvent => e.type === "position" && e.state === "locked"
    );
    expect(confirmedLock?.observed[0]?.word).toEqual({ surah: 67, ayah: 1, word: 6 });

    // Continues sequentially into the rest of 67:1 and 67:2!
    tracker.updateContext!({ allowedSurahs: new Set([67]) });
    for (let wi = 6; wi < mulk1.length; wi++) {
      pushAll(index.phonemes.slice(mulk1[wi]!.start, mulk1[wi]!.end));
    }
    const nextAyahMulk = pushAll(
      index.phonemes.slice(mulk2[0]!.start, mulk2[1]!.end)
    ).filter((e): e is PositionEvent => e.type === "position" && e.state === "locked");
    expect(nextAyahMulk.at(-1)?.observed[0]?.word.surah).toBe(67);
    expect(nextAyahMulk.at(-1)?.observed[0]?.word.ayah).toBe(2);

    // Clicking Dismiss ("Stay here") on a new distant proposal (`2:255`, disambiguated from `3:2` at word 8-9 `لَا تَأْخُذُهُۥ`) clears the proposal and mutes `2:255`!
    const a255 = wordsOfAyah(2, 255);
    const p255Events: EngineEvent[] = [];
    for (let wi = 0; wi < 9; wi++) {
      p255Events.push(
        ...pushAll(index.phonemes.slice(a255[wi]!.start, a255[wi]!.end))
      );
    }
    expect(
      p255Events.some(
        (e) =>
          e.type === "jump_proposal" &&
          e.proposal?.targetAyah.surah === 2 &&
          e.proposal?.targetAyah.ayah === 255
      )
    ).toBe(true);
    const dismissEv = tracker.dismissProposedJump!();
    expect(dismissEv?.proposal).toBeNull();
    // Continuing 2 more words of 2:255 right after Dismiss stays muted (zero re-popup spam)!
    const mutedFollow = [
      ...pushAll(index.phonemes.slice(a255[9]!.start, a255[9]!.end)),
      ...pushAll(index.phonemes.slice(a255[10]!.start, a255[10]!.end)),
    ];
    expect(mutedFollow.filter((e) => e.type === "jump_proposal")).toEqual([]);

    // 6. Short-verse initial acquisition (`26:15` when viewport top is `26:1`) still locks cleanly before first lock!
    const shuaraTracker = createTracker(index, {
      mode: "free",
      fastFollow: true,
      gatedJumps: true,
      acquireMs: 0,
      allowedSurahs: new Set([26]),
      prior: { surah: 26, ayah: 1, weight: 1 },
      priorRange: {
        ranges: [{ from: { surah: 26, ayah: 1 }, to: { surah: 26, ayah: 227 } }],
        weight: 0.92,
      },
    });
    const s26a15 = wordsOfAyah(26, 15);
    const raw15 = index.phonemes.slice(s26a15[0]!.start, s26a15[1]!.end);
    const mid = Math.min(2, raw15.length - 1);
    const slanted15 =
      raw15.slice(0, mid) + (raw15[mid] === "a" ? "u" : "a") + raw15.slice(mid + 1);
    const out15 = shuaraTracker
      .push(toEvidence(slanted15))
      .filter((e): e is PositionEvent => e.type === "position");
    expect(out15.some((e) => e.observed[0]?.word.ayah === 15)).toBe(true);
  });
});
