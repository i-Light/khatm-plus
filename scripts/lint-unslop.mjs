#!/usr/bin/env node
/**
 * Automated Unslop & Zero-Hardcode Design System Linter for Khatm Plus.
 * Runs automatically before `npm run build` and via `npm run lint:unslop`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const EMOJI_OR_DINGBAT_RE =
  /[\p{Extended_Pictographic}\u2726\u2728\u2605\u2606\u2699\u23F1\u26A1\u2715\u2713]/u;

const TRANSITION_ALL_RE = /transition\s*:\s*["'`]?all\b/;
const ITALIC_STYLE_RE = /fontStyle\s*:\s*["']italic["']|font-style\s*:\s*italic/;

const BANNED_SLOP_COPY = [
  "أوفلاين",
  "الأوفلاين",
  "الشورتس",
  "محراب الورد",
  "محراب التلاوة",
  "مساحات العمل",
  "سكون العشاء",
  "سكون آخر الليل",
  "ظهيرة النور",
  "أصيل العصر",
  "صدى المحراب",
  "Scroll-Stopping",
  "Scroll-Stopper",
  "High-Retention",
  "Classic Viral",
];

function walkFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tilawa-core" || entry.name === "__tests__") continue;
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const violations = [];

const uiFiles = [
  ...walkFiles(path.join(ROOT, "src", "components"), [".ts", ".tsx"]),
  path.join(ROOT, "src", "App.tsx"),
  path.join(ROOT, "src", "data", "strings.ts"),
  path.join(ROOT, "src", "data", "themes.ts"),
  path.join(ROOT, "src", "lib", "onboarding.ts"),
  path.join(ROOT, "src", "engine", "wordAudioService.ts"),
  path.join(ROOT, "src", "studio", "shortsTypes.ts"),
];

for (const file of uiFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const raw = fs.readFileSync(file, "utf8");
  const code = stripComments(raw);
  const lines = code.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (EMOJI_OR_DINGBAT_RE.test(line)) {
      violations.push(`${rel}:${lineNo} -> Disallowed emoji/dingbat icon in UI code: ${line.trim()}`);
    }
    if (TRANSITION_ALL_RE.test(line)) {
      violations.push(`${rel}:${lineNo} -> Disallowed 'transition: all' (animate explicit properties only): ${line.trim()}`);
    }
    if (ITALIC_STYLE_RE.test(line)) {
      violations.push(`${rel}:${lineNo} -> Disallowed italic style in RTL/bilingual UI: ${line.trim()}`);
    }
    for (const banned of BANNED_SLOP_COPY) {
      if (line.includes(banned)) {
        violations.push(`${rel}:${lineNo} -> Banned unnatural/slop copy "${banned}": ${line.trim()}`);
      }
    }
  });
}

// Check CSS rules
const cssPath = path.join(ROOT, "src", "index.css");
const cssCode = stripComments(fs.readFileSync(cssPath, "utf8"));
if (/transition\s*:\s*all\b/.test(cssCode)) {
  violations.push("src/index.css -> Disallowed 'transition: all' in stylesheet");
}
if (!cssCode.includes("letter-spacing: 0 !important")) {
  violations.push("src/index.css -> Missing mandatory RTL zero letter-spacing guard");
}

// Check default clean audio (no synthetic convolution reverb by default)
const shortsTypesCode = fs.readFileSync(
  path.join(ROOT, "src", "studio", "shortsTypes.ts"),
  "utf8"
);
if (!/acousticMode:\s*"clean"/.test(shortsTypesCode)) {
  violations.push('src/studio/shortsTypes.ts -> DEFAULT_SHORTS_CONFIG.acousticMode must remain "clean"');
}

if (violations.length > 0) {
  console.error(`\n[lint:unslop] Found ${violations.length} design/copy violation(s):\n`);
  for (const v of violations.slice(0, 40)) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`[lint:unslop] Passed across ${uiFiles.length + 1} UI/token files (0 violations).`);
