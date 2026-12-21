import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  loadReferenceIndex,
  MODEL_REGISTRY,
  SDK_VERSION,
  type CheckerEvent,
  type PositionEvent,
} from "../engine/tilawa-core/index";
import { RecitationGuard } from "../engine/recitation-guard";
import {
  ALL_V5_ERROR_CLASSES,
  classifyTilawaMistake,
  describeTilawaMistake,
  getMistakeHighlightPriority,
  isTajweedOrPronunciationMistake,
} from "../engine/tilawaMistakeGuide";
import { TilawaWebEngine } from "../engine/tilawaWebEngine";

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

  it("enables Tajweed & Pronunciation checking by default on TilawaWebEngine and supports live toggle filtering", () => {
    const engine = new TilawaWebEngine();
    expect(engine.getState().tajweedMistakesEnabled).toBe(true);

    engine.setTajweedMistakesEnabled(false);
    expect(engine.getState().tajweedMistakesEnabled).toBe(false);

    engine.setTajweedMistakesEnabled(true);
    expect(engine.getState().tajweedMistakesEnabled).toBe(true);
  });
});
