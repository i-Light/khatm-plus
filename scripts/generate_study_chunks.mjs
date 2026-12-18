import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const STUDY_DIR = path.join(ROOT, "public", "assets", "study");

function pad3(n) {
  return String(n).padStart(3, "0");
}

function normalizeDigits(str) {
  return str.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const cp = ch.charCodeAt(0);
    return String(cp >= 0x06f0 ? cp - 0x06f0 : cp - 0x0660);
  });
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function generateSurahIntros() {
  const enrichedPath = path.join(STUDY_DIR, "surah-intros.json");
  const basePath = path.join(STUDY_DIR, "surah-intros-base.json");
  const srcPath = fs.existsSync(enrichedPath) ? enrichedPath : basePath;
  const doc = JSON.parse(fs.readFileSync(srcPath, "utf8"));
  const surahs = doc.surahs ?? [];

  const map = new Map();
  for (const entry of surahs) {
    map.set(entry.surahId, entry);
  }

  for (const entry of map.values()) {
    for (const tLink of entry.thematicLinks ?? []) {
      const targetEntry = map.get(tLink.surahId);
      for (const anc of tLink.anchors ?? []) {
        if (!anc.myTopicAr && Array.isArray(entry.roadmap)) {
          anc.myTopicAr = entry.roadmap.find((r) => r.from === anc.myFrom)?.topicAr;
        }
        if (!anc.targetTopicAr && targetEntry && Array.isArray(targetEntry.roadmap)) {
          anc.targetTopicAr = targetEntry.roadmap.find(
            (r) => r.from === anc.targetFrom
          )?.topicAr;
        }
      }
    }
  }

  const outDir = path.join(STUDY_DIR, "intros");
  ensureDir(outDir);

  let totalBytes = 0;
  for (const entry of surahs) {
    const outPath = path.join(outDir, `s${pad3(entry.surahId)}.json`);
    const payload = normalizeDigits(JSON.stringify(entry));
    fs.writeFileSync(outPath, payload, "utf8");
    totalBytes += Buffer.byteLength(payload, "utf8");
  }
  return { count: surahs.length, totalBytes };
}

function generateInsightsMeta() {
  const inDir = path.join(STUDY_DIR, "insights");
  const outDir = path.join(STUDY_DIR, "insights-meta");
  ensureDir(outDir);

  let count = 0;
  let totalBytes = 0;

  for (let sid = 1; sid <= 114; sid++) {
    const inPath = path.join(inDir, `s${pad3(sid)}.json`);
    if (!fs.existsSync(inPath)) continue;
    const doc = JSON.parse(fs.readFileSync(inPath, "utf8"));
    const versesOut = {};
    for (const [k, entry] of Object.entries(doc.verses ?? {})) {
      const lt = entry?.lifeToday;
      const tc =
        (lt?.reflectionsAr?.length ?? 0) +
        (lt?.directivesAr?.length ?? 0) +
        (lt?.actionsAr?.length ?? 0);
      versesOut[k] = {
        t: entry?.topic?.topicAr ?? "",
        c: entry?.topic?.color ?? "",
        cc: entry?.connections?.length ?? 0,
        s: entry?.prophetic?.hasSabab ? 1 : 0,
        tc,
      };
    }
    const payload = normalizeDigits(
      JSON.stringify({ surah: doc.surah ?? sid, verses: versesOut })
    );
    const outPath = path.join(outDir, `s${pad3(sid)}.json`);
    fs.writeFileSync(outPath, payload, "utf8");
    count++;
    totalBytes += Buffer.byteLength(payload, "utf8");
  }
  return { count, totalBytes };
}

function generateSaadiOpt() {
  const inDir = path.join(STUDY_DIR, "tafsir", "ar-saadi");
  const outDir = path.join(STUDY_DIR, "tafsir-opt", "ar-saadi");
  ensureDir(outDir);

  let count = 0;
  let totalBytes = 0;

  for (let sid = 1; sid <= 114; sid++) {
    const inPath = path.join(inDir, `s${pad3(sid)}.json`);
    if (!fs.existsSync(inPath)) continue;
    const doc = JSON.parse(fs.readFileSync(inPath, "utf8"));
    const texts = [];
    const idxMap = new Map();
    const mapping = {};

    for (const [k, rawVal] of Object.entries(doc.ayahs ?? {})) {
      const val = normalizeDigits(String(rawVal ?? ""));
      let idx = idxMap.get(val);
      if (idx === undefined) {
        idx = texts.length;
        idxMap.set(val, idx);
        texts.push(val);
      }
      mapping[k] = idx;
    }

    const payload = normalizeDigits(JSON.stringify({ t: texts, m: mapping }));
    const outPath = path.join(outDir, `s${pad3(sid)}.json`);
    fs.writeFileSync(outPath, payload, "utf8");
    count++;
    totalBytes += Buffer.byteLength(payload, "utf8");
  }
  return { count, totalBytes };
}

const intros = generateSurahIntros();
const meta = generateInsightsMeta();
const saadi = generateSaadiOpt();

console.log(
  JSON.stringify(
    {
      intros: { count: intros.count, mb: +(intros.totalBytes / 1e6).toFixed(2) },
      insightsMeta: { count: meta.count, mb: +(meta.totalBytes / 1e6).toFixed(2) },
      saadiOpt: { count: saadi.count, mb: +(saadi.totalBytes / 1e6).toFixed(2) },
      totalMB: +(
        (intros.totalBytes + meta.totalBytes + saadi.totalBytes) /
        1e6
      ).toFixed(2),
    },
    null,
    2
  )
);
