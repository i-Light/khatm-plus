import { describe, expect, it } from "vitest";
import type { WbwSurahData } from "../data/studyRepository";
import {
  lookupShortsCueAtTime,
  sampleVoiceEnergyAtTime,
  type PreparedShortsAudio,
} from "../studio/shortsAudioEngine";
import {
  DEFAULT_SHORTS_CONFIG,
  SHORTS_COMPOSITIONS,
  SHORTS_PALETTES,
  SHORTS_PATTERNS,
  SHORTS_SCENE_STYLES,
  SHORTS_VIRAL_PRESETS,
  buildScholarlyCompanionItems,
  cleanScholarlySnippet,
  generateSmartHookSuggestions,
  getShortsPalette,
  isGrammaticalParticleNote,
} from "../studio/shortsTypes";

const EASTERN_INDIC_DIGIT_RE = /[\u0660-\u0669\u06F0-\u06F9]/;

describe("YouTube Shorts Studio — Data, Presets & Timeline", () => {
  it("never emits Eastern Arabic-Indic numerals across all Studio presets, palettes & smart hooks", () => {
    const stringsToInspect: string[] = [
      DEFAULT_SHORTS_CONFIG.hookText,
      DEFAULT_SHORTS_CONFIG.footerWatermarkText,
      ...SHORTS_PALETTES.flatMap((p) => [p.nameAr, p.nameEn]),
      ...SHORTS_SCENE_STYLES.flatMap((s) => [
        s.nameAr,
        s.nameEn,
        s.descAr,
        s.descEn,
        s.badgeAr,
        s.badgeEn,
      ]),
      ...SHORTS_PATTERNS.flatMap((p) => [p.nameAr, p.nameEn]),
      ...SHORTS_COMPOSITIONS.flatMap((c) => [
        c.nameAr,
        c.nameEn,
        c.descAr,
        c.descEn,
        c.retentionTagAr,
        c.retentionTagEn,
      ]),
      ...SHORTS_VIRAL_PRESETS.flatMap((v) => [
        v.titleAr,
        v.titleEn,
        v.hookAr,
        v.hookEn,
      ]),
    ];

    for (const s of stringsToInspect) {
      expect(s).not.toMatch(EASTERN_INDIC_DIGIT_RE);
    }

    const eastern123 = String.fromCharCode(0x0661, 0x0662, 0x0663);
    const eastern456 = String.fromCharCode(0x0664, 0x0665, 0x0666);
    const cleaned = cleanScholarlySnippet(
      `الآية ${eastern123} في صفحة ${eastern456} [2011]`
    );
    expect(cleaned).not.toMatch(EASTERN_INDIC_DIGIT_RE);
    expect(cleaned).toContain("123");
    expect(cleaned).toContain("456");

    const hooksAr = generateSmartHookSuggestions({
      surahNameAr: "الإخلاص",
      surahNameEn: "Al-Ikhlas",
      fromAyah: 1,
      toAyah: 4,
      durationSec: 15.4,
      scholarlyItems: [
        {
          id: "muf:2:s0",
          ayah: 2,
          wordArabic: "الصَّمَدُ",
          textAr: "الصمد: السيد المقصود في الحوائج",
          enabled: true,
        },
      ],
      reciterNameAr: "مشاري راشد العفاسي",
      isArabic: true,
    });
    expect(hooksAr.length).toBeGreaterThanOrEqual(3);
    for (const h of hooksAr) {
      expect(h).not.toMatch(EASTERN_INDIC_DIGIT_RE);
    }
  });

  it("extracts high-value Mufradat gems while skipping grammatical particle notes", () => {
    expect(isGrammaticalParticleNote("ضمير للغائب المفرد المذكر")).toBe(true);
    expect(isGrammaticalParticleNote("حرف لنفي المضارع وقلبه إلى الماضي")).toBe(
      true
    );
    expect(
      isGrammaticalParticleNote(
        "السَّيِّدُ الَّذِي كَمُلَ فِي سُؤْدَدِهِ وَغِنَاهُ"
      )
    ).toBe(false);

    const mockIkhlasWbw: WbwSurahData = {
      surah: 112,
      verses: {
        "1": {
          enTrans: "(1) Say, He is Allah, One",
          translit: "Qul huwa Allahu ahad",
          sirajAr:
            "قُلْ :فعل أمرٍ مِنْ قالَ\n\nهُوَ :ضمير للغائب المفرد المذكر",
          words: [
            {
              i: 1,
              u: "قُلۡ",
              en: "Say",
              ar: "فعل أمرٍ مِنْ قالَ",
              r: "قول",
              aud: "",
            },
            {
              i: 4,
              u: "أَحَدٌ",
              en: "the One",
              ar: "واحدٌ، وأَحَدُ أبلغُ من واحد",
              r: "أحد",
              aud: "",
              fq: "الفرق اللغوي...",
            },
          ],
        },
        "2": {
          enTrans: "(2) Allah, the Eternal Refuge.",
          translit: "Allahu as-samad",
          sirajAr:
            "الصَّمَدُ: السَّيِّدُ الَّذِي كَمُلَ فِي سُؤْدَدِهِ وَغِنَاهُ، وَالَّذِي يُقْصَدُ فيِ قَضَاءِ الحَوَائِجِ.",
          words: [],
        },
        "4": {
          enTrans: "(4) Nor is there to Him any equivalent.",
          translit: "Walam yakun lahu kufuwan ahad",
          sirajAr: "كُفُوًا: مُكَافِئًا، وَمُمَاثِلًا، وَنَظِيرًا.",
          words: [],
        },
      },
    };

    const items = buildScholarlyCompanionItems({
      surahId: 112,
      fromAyah: 1,
      toAyah: 4,
      mode: "mufradat",
      wbwData: mockIkhlasWbw,
      tafsirMap: null,
      enTafsirMap: null,
      overrides: {
        "muf:4:s0": `كُفُوًا: مُكافِئًا ومُمَاثِلاً (${String.fromCharCode(0x0664)})`,
      },
      disabledIds: ["muf:1:w4"],
    });

    expect(items.length).toBe(3);
    expect(items[0].enabled).toBe(false);
    expect(items[1].ayah).toBe(2);
    expect(items[1].textAr).toContain("الصَّمَدُ");
    expect(items[2].ayah).toBe(4);
    // Verifies Eastern digit 0x0664 in user override is automatically sanitized to Western '4'
    expect(items[2].textAr).toContain("(4)");
    expect(items[2].textAr).not.toMatch(EASTERN_INDIC_DIGIT_RE);
  });

  it("applies custom palette overrides when useCustomColors is enabled", () => {
    const customCfg = {
      ...DEFAULT_SHORTS_CONFIG,
      useCustomColors: true,
      customBgTop: "#112233",
      customBgBottom: "#050607",
      customAccentGold: "#FFD700",
    };
    const pal = getShortsPalette(customCfg);
    expect(pal.bgTop).toBe("#112233");
    expect(pal.bgBottom).toBe("#050607");
    expect(pal.goldBright).toBe("#FFD700");
  });

  it("resolves active word cues and smooth voice energy envelope accurately across time", () => {
    const mockAudio = {
      reciter: {
        id: "alafasy",
        qdcId: 7,
        nameAr: "مشاري",
        nameEn: "Mishary",
        styleAr: "مرتل",
        styleEn: "Murattal",
        badgeAr: "",
        badgeEn: "",
        accent: "#10B981",
        hasWordSegments: true,
      },
      surahId: 112,
      fromAyah: 1,
      toAyah: 2,
      sampleRate: 48000,
      durationSec: 6.0,
      audioBuffer: {} as AudioBuffer,
      wavBlobUrl: "blob:test",
      bismillahCue: {
        surahId: 1,
        ayah: 1,
        startSec: 0.06,
        endSec: 1.5,
        words: [
          {
            surahId: 1,
            ayah: 1,
            wordIndex: 1,
            wordKey: "bismillah:1",
            startSec: 0.06,
            endSec: 0.7,
            isBismillah: true,
          },
          {
            surahId: 1,
            ayah: 1,
            wordIndex: 2,
            wordKey: "bismillah:2",
            startSec: 0.7,
            endSec: 1.5,
            isBismillah: true,
          },
        ],
      },
      verseCues: [
        {
          surahId: 112,
          ayah: 1,
          startSec: 1.8,
          endSec: 3.8,
          words: [
            {
              surahId: 112,
              ayah: 1,
              wordIndex: 1,
              wordKey: "112:1:1",
              startSec: 1.8,
              endSec: 2.5,
            },
            {
              surahId: 112,
              ayah: 1,
              wordIndex: 2,
              wordKey: "112:1:2",
              startSec: 2.5,
              endSec: 3.8,
            },
          ],
        },
        {
          surahId: 112,
          ayah: 2,
          startSec: 3.8,
          endSec: 5.8,
          words: [
            {
              surahId: 112,
              ayah: 2,
              wordIndex: 1,
              wordKey: "112:2:1",
              startSec: 3.8,
              endSec: 4.7,
            },
            {
              surahId: 112,
              ayah: 2,
              wordIndex: 2,
              wordKey: "112:2:2",
              startSec: 4.7,
              endSec: 5.8,
            },
          ],
        },
      ],
      allWordCues: [],
      energyEnvelope60Hz: new Float32Array([0.1, 0.5, 0.9]),
    } satisfies PreparedShortsAudio;

    const cBis = lookupShortsCueAtTime(mockAudio, 0.9);
    expect(cBis.isBismillahActive).toBe(true);
    expect(cBis.activeWordKey).toBe("bismillah:2");

    const cV1 = lookupShortsCueAtTime(mockAudio, 2.7);
    expect(cV1.isBismillahActive).toBe(false);
    expect(cV1.activeAyah).toBe(1);
    expect(cV1.activeWordKey).toBe("112:1:2");

    const cV2 = lookupShortsCueAtTime(mockAudio, 4.9);
    expect(cV2.activeAyah).toBe(2);
    expect(cV2.activeWordKey).toBe("112:2:2");

    const energyMid = sampleVoiceEnergyAtTime(
      mockAudio.energyEnvelope60Hz,
      1 / 60
    );
    expect(energyMid).toBeCloseTo(0.5, 4);
  });
});
