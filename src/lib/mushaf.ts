import type {
  CompactWord,
  CompactWordSegment,
  MushafDataset,
  MushafPage,
  SurahMeta,
} from '../types';
import { wrapMushafPage } from './prayers';

export interface TajweedRuleInfo {
  code: string;
  nameEn: string;
  nameAr: string;
  category: 'ghunna' | 'idgham' | 'ikhfa' | 'madd' | 'qalqalah' | 'silent';
  description: string;
  cssClass: string;
}

export const TAJWEED_RULES: Record<string, TajweedRuleInfo> = {
  g: {
    code: 'g',
    nameEn: 'Ghunnah (2 counts)',
    nameAr: 'غنّة بمقدار حركتين',
    category: 'ghunna',
    description: 'Nasal resonance held for 2 harakat on Noon or Meem Mushaddadah (نّ / مّ).',
    cssClass: 'tj-g',
  },
  a: {
    code: 'a',
    nameEn: 'Idgham with Ghunnah',
    nameAr: 'إدغام بغنّة',
    category: 'idgham',
    description: 'Merge Noon Sakinah or Tanween into ي ن م و with a 2-count nasal hum.',
    cssClass: 'tj-a',
  },
  w: {
    code: 'w',
    nameEn: 'Idgham Shafawi',
    nameAr: 'إدغام شفوي',
    category: 'idgham',
    description: 'Merge Meem Sakinah into a following Meem (م) with 2 counts of Ghunnah.',
    cssClass: 'tj-w',
  },
  u: {
    code: 'u',
    nameEn: 'Idgham without Ghunnah',
    nameAr: 'إدغام بغير غنّة',
    category: 'idgham',
    description: 'Cleanly assimilate Noon Sakinah or Tanween into ل or ر without nasalization.',
    cssClass: 'tj-u',
  },
  d: {
    code: 'd',
    nameEn: 'Idgham Mutajanisayn',
    nameAr: 'إدغام متجانسين',
    category: 'idgham',
    description: 'Merge two letters sharing the same articulation point (makhraj) into the second.',
    cssClass: 'tj-d',
  },
  b: {
    code: 'b',
    nameEn: 'Idgham Mutaqaribayn',
    nameAr: 'إدغام متقاربين',
    category: 'idgham',
    description: 'Assimilate two closely articulated letters (such as ل into ر or ق into ك).',
    cssClass: 'tj-b',
  },
  i: {
    code: 'i',
    nameEn: 'Iqlab',
    nameAr: 'إقلاب',
    category: 'ikhfa',
    description: 'Convert Noon Sakinah or Tanween before ب into a hidden Meem with Ghunnah.',
    cssClass: 'tj-i',
  },
  f: {
    code: 'f',
    nameEn: 'Ikhfa Haqiqi',
    nameAr: 'إخفاء حقيقي',
    category: 'ikhfa',
    description: 'Light nasal concealment of Noon Sakinah or Tanween for 2 counts before 15 letters.',
    cssClass: 'tj-f',
  },
  c: {
    code: 'c',
    nameEn: 'Ikhfa Shafawi',
    nameAr: 'إخفاء شفوي',
    category: 'ikhfa',
    description: 'Labial concealment of Meem Sakinah before ب with gentle 2-count Ghunnah.',
    cssClass: 'tj-c',
  },
  q: {
    code: 'q',
    nameEn: 'Qalqalah',
    nameAr: 'قلقلة (قطب جد)',
    category: 'qalqalah',
    description: 'Crisp echoing bounce on sukoon for the five letters ق ط ب ج د.',
    cssClass: 'tj-q',
  },
  n: {
    code: 'n',
    nameEn: 'Natural Madd (2 counts)',
    nameAr: 'مد طبيعي (حركتان)',
    category: 'madd',
    description: 'Natural vowel elongation held evenly for 2 harakat.',
    cssClass: 'tj-n',
  },
  p: {
    code: 'p',
    nameEn: 'Permissible Madd (2 / 4 / 6)',
    nameAr: 'مد عارض للسكون / جائز',
    category: 'madd',
    description: 'Elongate for 2, 4, or 6 counts consistently (typically on pause / munfasil).',
    cssClass: 'tj-p',
  },
  o: {
    code: 'o',
    nameEn: 'Obligatory Madd (4–5 counts)',
    nameAr: 'مد واجب متصل (٤–٥ حركات)',
    category: 'madd',
    description: 'Madd letter followed by Hamzah in the same word; hold 4–5 harakat.',
    cssClass: 'tj-o',
  },
  m: {
    code: 'm',
    nameEn: 'Necessary Madd Lazim (6 counts)',
    nameAr: 'مد لازم (٦ حركات)',
    category: 'madd',
    description: 'Full 6-harakat obligatory elongation before permanent sukoon or shaddah.',
    cssClass: 'tj-m',
  },
  h: {
    code: 'h',
    nameEn: 'Hamzat al-Wasl',
    nameAr: 'همزة وصل',
    category: 'silent',
    description: 'Connecting Alef: pronounced only when starting here, dropped in continuous flow.',
    cssClass: 'tj-h',
  },
  l: {
    code: 'l',
    nameEn: 'Lam Shamsiyyah',
    nameAr: 'لام شمسية',
    category: 'silent',
    description: 'Silent definite-article Lam assimilated directly into the following sun letter.',
    cssClass: 'tj-l',
  },
  s: {
    code: 's',
    nameEn: 'Silent Letter',
    nameAr: 'حرف لا يُلفظ',
    category: 'silent',
    description: 'Written in Uthmani orthography (e.g., silent Alef after plural Waw) without sound.',
    cssClass: 'tj-s',
  },
};

export const TAJWEED_LEGEND_GROUPS: ReadonlyArray<{
  key: string;
  label: string;
  sampleCode: string;
  detail: string;
}> = [
  {
    key: 'madd-long',
    label: 'Obligatory Madd (4–6)',
    sampleCode: 'm',
    detail: 'Madd Lazim (6) & Muttasil (4–5)',
  },
  {
    key: 'madd-perm',
    label: 'Permissible / Normal Madd',
    sampleCode: 'p',
    detail: 'Munfasil / Arid (2–6) & Natural (2)',
  },
  {
    key: 'ghunna',
    label: 'Ghunnah & Idgham w/ Ghunnah',
    sampleCode: 'g',
    detail: '2-count nasalization (نّ مّ / ينمو)',
  },
  {
    key: 'ikhfa',
    label: 'Ikhfa & Iqlab',
    sampleCode: 'f',
    detail: 'Concealed Noon/Meem & Labial Iqlab',
  },
  {
    key: 'qalqalah',
    label: 'Qalqalah Echo',
    sampleCode: 'q',
    detail: 'Bounced sukoon on ق ط ب ج د',
  },
  {
    key: 'silent',
    label: 'Silent / Wasl / No-Ghunnah',
    sampleCode: 'h',
    detail: 'Hamzat Wasl, Lam Shamsiyyah & silent marks',
  },
];

let cachedDataset: MushafDataset | null = null;
let inflightPromise: Promise<MushafDataset> | null = null;

export async function loadMushafDataset(): Promise<MushafDataset> {
  if (cachedDataset) return cachedDataset;
  if (inflightPromise) return inflightPromise;
  inflightPromise = fetch('/data/mushaf-604.json')
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load mushaf-604.json (${res.status})`);
      return res.json() as Promise<MushafDataset>;
    })
    .then((data) => {
      cachedDataset = data;
      return data;
    });
  return inflightPromise;
}

export function normalizeWordSegments(word: CompactWord): CompactWordSegment[] {
  if (typeof word === 'string') return [[word, '']];
  return word;
}

export function wordPlainText(word: CompactWord): string {
  if (typeof word === 'string') return word;
  return word.map((s) => s[0]).join('');
}

export function extractWordRules(word: CompactWord): TajweedRuleInfo[] {
  if (typeof word === 'string') return [];
  const seen = new Set<string>();
  const out: TajweedRuleInfo[] = [];
  for (const [, code] of word) {
    if (code && !seen.has(code) && TAJWEED_RULES[code]) {
      seen.add(code);
      out.push(TAJWEED_RULES[code]);
    }
  }
  return out;
}

export function toArabicIndicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? digits[Number(ch)] : ch))
    .join('');
}

export interface PageSurahPassage {
  surah: number;
  fromAyah: number;
  toAyah: number;
}

/**
 * Resolves exact contiguous surah/ayah passages for a Madani Mushaf page (1..604).
 * Most pages contain 1 passage; pages in Juz 'Amma may span 2–3 short surahs.
 */
export function resolvePagePassages(pageData: MushafPage): PageSurahPassage[] {
  const passages: PageSurahPassage[] = [];
  for (const ayah of pageData.a) {
    const last = passages[passages.length - 1];
    if (last && last.surah === ayah.s) {
      last.fromAyah = Math.min(last.fromAyah, ayah.a);
      last.toAyah = Math.max(last.toAyah, ayah.a);
    } else {
      passages.push({
        surah: ayah.s,
        fromAyah: ayah.a,
        toAyah: ayah.a,
      });
    }
  }
  return passages;
}

export function describePageRangeContext(
  dataset: MushafDataset | null,
  pages: number[]
): string {
  if (!dataset || pages.length === 0) return 'Madani Mushaf';
  const surahMap = new Map<number, SurahMeta>();
  for (const s of dataset.surahs) surahMap.set(s.number, s);

  const firstPage = dataset.pages[wrapMushafPage(pages[0]) - 1];
  const lastPage = dataset.pages[wrapMushafPage(pages[pages.length - 1]) - 1];
  if (!firstPage || !lastPage) return 'Madani Mushaf';

  const firstSurah = surahMap.get(firstPage.a[0]?.s ?? 1);
  const lastAyah = lastPage.a[lastPage.a.length - 1];
  const lastSurah = surahMap.get(lastAyah?.s ?? 1);

  if (!firstSurah) return `Juz ${firstPage.j}`;
  if (!lastSurah || firstSurah.number === lastSurah.number) {
    return `${firstSurah.englishName} • Juz ${firstPage.j}`;
  }
  return `${firstSurah.englishName} → ${lastSurah.englishName} • Juz ${firstPage.j}`;
}
