#!/usr/bin/env python3
"""
Builds strictly authenticated, 100%-offline per-Surah scholarly study bundles for the Offline Tajweed & Prayer Reader.

STRICT AUTHENTICITY POLICY (Ahlus-Sunnah Vetted Sources Only):
  - Tafsirs (Bundled Offline):
      1. ar-mukhtasar : المختصر في تفسير القرآن الكريم (مركز تفسير للدراسات القرآنية)
      2. ar-muyassar  : التفسير الميسر (مجمع الملك فهد لطباعة المصحف الشريف)
      3. ar-saadi     : تيسير الكريم الرحمن — تفسير السعدي (الشيخ عبد الرحمن بن ناصر السعدي)
      4. en-mukhtasar : Abridged Explanation of the Qur'an — Al-Mukhtasar (Tafsir Center)
      5. en-saheeh    : Sahih International Translation of Meanings (Noor International)
    Tafsirs (Classical Tafsir bi-l-Ma'thur — On-Demand + IndexedDB Offline Cache):
      6. ar-ibn-kathir: تفسير القرآن العظيم (الحافظ ابن كثير)
      7. ar-baghawi   : معالم التنزيل — تفسير البغوي (الإمام محيي السنة البغوي)
      8. ar-tabari    : جامع البيان — تفسير الطبري (الإمام ابن جرير الطبري)
      9. en-ibn-kathir: Tafsir Ibn Kathir — Abridged Authenticated Edition (Darussalam)
    (EXCLUDED: Jalalayn, Tazkirul Quran, Maududi chapter_info, ungraded Al-Wahidi)
  - Asbab al-Nuzul (Prophet's ﷺ Era):
      * ONLY Hadith-authenticated narrations from «صحيح أسباب النزول — دراسة حديثية» (Shaykh Ibrahim Muhammad al-Ali).
      * Verses without an authenticated specific Sabab are explicitly badged as having no specific single-incident Sabab narration and paired with verified Meccan/Medinan revelation stage & passage theme from Al-Mukhtasar & Al-Tafsir al-Mawdu'i.
  - Word Meanings:
      * Arabic: «السراج في بيان غريب القرآن» (Dr. Muhammad al-Khudayri — Tafsir Center) + معاني الكلمات + الراغب الأصفهاني «المفردات».
      * English: Official Quran.com Word-by-Word glosses & transliteration + official Quran.com WBW audio paths.
  - Tadabbur & Real Life Today:
      * «القرآن تدبر وعمل» (Markaz al-Khibrat committee of Tafsir & Qira'at professors) + «المختصر في التفسير» (Tafsir Center).
"""

from __future__ import annotations
import concurrent.futures
import html
import json
import math
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = Path(r"C:\programming\_quran_corpora_cache")
STUDY_DIR = ROOT / "public" / "assets" / "study"

QBQ_RAW = "https://raw.githubusercontent.com/R3GENESI5/quran-bil-quran/master/app/data"
QDJ_RAW = "https://raw.githubusercontent.com/meibassam/Quran-Data-JSON/main"
TAFSIR_CDN = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@v1.2.3/tafsir"
ASBAB_SAHIH_URL = "https://raw.githubusercontent.com/mostafaahmed97/asbab-al-nuzul-dataset/main/data/structured/json/all.json"

AR_DIACRITICS_RE = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640﴿﴾()\[\]«»\"'،؛:.؟!]")
HTML_TAG_RE = re.compile(r"<[^>]+>")
ARABIC_DIGITS = str.maketrans("0123456789", "0123456789")


def normalize_ar(s: str) -> str:
    s = AR_DIACRITICS_RE.sub("", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ٱ", "ا")
    s = s.replace("ؤ", "و").replace("ئ", "ي").replace("ى", "ي").replace("ة", "ه")
    return re.sub(r"\s+", " ", s).strip()


def clean_html(s: str) -> str:
    if not s:
        return ""
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"</(p|div|h[1-6]|li)>", "\n", s, flags=re.I)
    s = HTML_TAG_RE.sub("", s)
    s = html.unescape(s)
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def fetch_cached_json(rel_cache_key: str, url: str, retries: int = 3):
    cache_path = CACHE_DIR / rel_cache_key
    if cache_path.exists() and cache_path.stat().st_size >= 4:
        try:
            return json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            pass
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    last_err = None
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (OfflineTajweedBuilder/1.0)"})
            with urllib.request.urlopen(req, timeout=25) as resp:
                raw = resp.read().decode("utf-8")
                data = json.loads(raw)
                cache_path.write_text(raw, encoding="utf-8")
                return data
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                cache_path.write_text("null", encoding="utf-8")
                return None
            last_err = e
            time.sleep(0.5 * attempt)
        except Exception as e:
            last_err = e
            time.sleep(0.6 * attempt)
    print(f"  [WARN] Failed {url}: {last_err}", file=sys.stderr)
    return None


MACRO_GROUPS = {
    "creation": ("Theology", "الإلهيات", "Creation & Origination", "الخلق والإيجاد"),
    "knowledge": ("Theology", "الإلهيات", "Divine & Human Knowledge", "العلم والحكمة"),
    "guidance": ("Theology", "الإلهيات", "Guidance & Straight Path", "الهداية والضلال"),
    "revelation": ("Theology", "الإلهيات", "Revelation & Scripture", "الوحي والكتاب"),
    "prophets": ("Theology", "الإلهيات", "Prophets & Messengers", "الأنبياء والرسل"),
    "covenant": ("Theology", "الإلهيات", "Covenant & Promise", "العهد والميثاق"),
    "divine_names": ("Theology", "الإلهيات", "Divine Names & Attributes", "الأسماء والصفات"),
    "lordship": ("Theology", "الإلهيات", "Lordship & Sovereignty", "الربوبية والملك"),
    "worship": ("Theology", "الإلهيات", "Worship & Devotion", "العبادة والدعاء"),
    "mercy": ("Theology", "الإلهيات", "Mercy & Forgiveness", "الرحمة والمغفرة"),
    "patience": ("Ethics", "الأخلاق", "Patience & Steadfastness", "الصبر والثبات"),
    "gratitude": ("Ethics", "الأخلاق", "Gratitude & Praise", "الشكر والحمد"),
    "repentance": ("Ethics", "الأخلاق", "Repentance & Return", "التوبة والإنابة"),
    "righteousness": ("Ethics", "الأخلاق", "Righteousness & Taqwa", "البر والتقوى"),
    "corruption": ("Ethics", "الأخلاق", "Corruption & Transgression", "الفساد والطغيان"),
    "justice": ("Ethics", "الأخلاق", "Justice & Truth", "العدل والحق"),
    "charity": ("Ethics", "الأخلاق", "Charity & Spending", "الإنفاق والزكاة"),
    "afterlife": ("Eschatology", "الآخرة", "Hereafter & Resurrection", "البعث والآخرة"),
    "reward_punishment": ("Eschatology", "الآخرة", "Reward & Recompense", "الجزاء والحساب"),
    "punishment": ("Eschatology", "الآخرة", "Warning & Punishment", "الوعيد والعذاب"),
    "time": ("Eschatology", "الآخرة", "Time & Ages", "الزمن والأجل"),
    "end_of_times": ("Eschatology", "الآخرة", "The Hour & Judgment", "الساعة والقيامة"),
    "earth_sky": ("Nature", "الطبيعة", "Heavens & Earth", "السماوات والأرض"),
    "water_rain": ("Nature", "الطبيعة", "Water, Rain & Life", "الماء والإحياء"),
    "light_dark": ("Nature", "الطبيعة", "Light & Darkness", "النور والظلمات"),
    "animals": ("Nature", "الطبيعة", "Living Creatures & Signs", "الدواب والمخلوقات"),
    "body": ("Human", "الإنسان", "Human Creation & Self", "خلق الإنسان والنفس"),
    "speech": ("Human", "الإنسان", "Speech, Heart & Tongue", "القول واللسان"),
    "emotion": ("Human", "الإنسان", "Heart States: Fear, Hope & Love", "أحوال القلوب"),
    "seeing_hearing": ("Human", "الإنسان", "Hearing, Sight & Intellect", "السمع والبصر والعقل"),
    "provision": ("Human", "الإنسان", "Provision & Sustenance", "الرزق والمعاش"),
    "community": ("Society", "المجتمع", "Community & Brotherhood", "الأمة والجماعة"),
    "warfare": ("Society", "المجتمع", "Struggle & Defense", "القتال والدفاع"),
    "jihad": ("Society", "المجتمع", "Striving in Allah's Cause", "الجهاد والمجاهدة"),
    "family": ("Society", "المجتمع", "Family, Marriage & Kinship", "الأسرة والأرحام"),
    "trade": ("Society", "المجتمع", "Wealth, Contracts & Fair Dealing", "المال والمعاملات"),
    "authority": ("Society", "المجتمع", "Leadership & Governance", "الحكم والسلطان"),
    "travel": ("Society", "المجتمع", "Journeying & Reflection on History", "السير في الأرض والاعتبار"),
}


def load_local_mushaf():
    surahs = {}
    surah_name_to_id = {}
    with (ROOT / "public" / "assets" / "data" / "surahs.tsv").open("r", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 6:
                continue
            sid = int(parts[0])
            name_ar = parts[1]
            is_meccan = parts[2] == "1"
            v_count = int(parts[3])
            s_page = int(parts[4])
            e_page = int(parts[5])
            surahs[sid] = {
                "id": sid,
                "nameAr": name_ar,
                "isMeccan": is_meccan,
                "versesCount": v_count,
                "startPage": s_page,
                "endPage": e_page,
            }
            surah_name_to_id[normalize_ar(name_ar)] = sid

    verses_by_surah = defaultdict(list)
    verse_lookup = {}
    with (ROOT / "public" / "assets" / "data" / "verses.tsv").open("r", encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 8:
                continue
            sid = int(parts[0])
            vnum = int(parts[1])
            page = int(parts[2])
            juz = int(parts[3])
            hizb = int(parts[4])
            glyph_words = [w for w in parts[5].split("|") if w]
            uthmani = parts[7]
            standalone_marks = {"۞", "۩", "ۛ", "ۖ", "ۗ", "ۘ", "ۙ", "ۚ", "ۜ"}
            uth_words = [w for w in uthmani.split(" ") if w and w not in standalone_marks]
            if len(uth_words) == len(glyph_words) + 1:
                merged = []
                idx_u = 0
                while idx_u < len(uth_words):
                    if (
                        len(merged) + (len(uth_words) - idx_u) > len(glyph_words)
                        and idx_u + 1 < len(uth_words)
                        and (
                            (uth_words[idx_u] == "بَعۡدَ" and uth_words[idx_u + 1].startswith("مَا"))
                            or (uth_words[idx_u] == "إِلۡ" and uth_words[idx_u + 1] == "يَاسِينَ")
                        )
                    ):
                        merged.append(f"{uth_words[idx_u]} {uth_words[idx_u + 1]}")
                        idx_u += 2
                    else:
                        merged.append(uth_words[idx_u])
                        idx_u += 1
                uth_words = merged
            if len(uth_words) != len(glyph_words):
                if len(uth_words) < len(glyph_words):
                    uth_words = uth_words + [""] * (len(glyph_words) - len(uth_words))
                else:
                    uth_words = uth_words[: len(glyph_words)]
            v_obj = {
                "surahId": sid,
                "verseNumber": vnum,
                "page": page,
                "juz": juz,
                "hizb": hizb,
                "wordCount": len(glyph_words),
                "uthmani": uthmani,
                "uthWords": uth_words,
                "verseKey": f"{sid}:{vnum}",
            }
            verses_by_surah[sid].append(v_obj)
            verse_lookup[f"{sid}:{vnum}"] = v_obj
    return surahs, surah_name_to_id, verses_by_surah, verse_lookup


def parse_maani_pairs(text: str) -> list[tuple[str, str]]:
    if not text:
        return []
    pairs = []
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if ":" in line:
            lhs, rhs = line.split(":", 1)
            lhs_clean = normalize_ar(lhs)
            rhs_clean = rhs.strip()
            if lhs_clean and rhs_clean and len(lhs_clean) <= 45:
                pairs.append((lhs_clean, rhs_clean))
    return pairs


def parse_tadabbur_wa_amal(raw_text: str, target_ayah: int, target_uthmani: str):
    if not raw_text:
        return [], [], []
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    section = "reflections"
    reflections_all = []
    actions_all = []
    word_pairs = []

    norm_target = normalize_ar(target_uthmani)
    target_tokens = [t for t in norm_target.split(" ") if len(t) >= 3]

    cur_quote = ""
    cur_body = []
    cur_question = ""

    def flush_reflection():
        nonlocal cur_quote, cur_body, cur_question
        if not cur_body:
            return
        body_str = " ".join(cur_body).strip()
        scholar = ""
        m_sch = re.search(r"\[([^\[\]]{2,45})\]\s*$", body_str)
        if m_sch:
            scholar = m_sch.group(1).strip()
            body_str = body_str[: m_sch.start()].strip()
        norm_q = normalize_ar(cur_quote)
        ayah_nums_in_q = [int(x) for x in re.findall(r"\((\d+)\)", cur_quote.translate(ARABIC_DIGITS))]
        matched = False
        if target_ayah in ayah_nums_in_q:
            matched = True
        elif norm_q and (norm_q in norm_target or any(tok in norm_q for tok in target_tokens[:4] if len(tok) >= 4)):
            matched = True
        reflections_all.append({
            "quote": cur_quote,
            "text": body_str,
            "question": cur_question,
            "scholar": scholar,
            "matched": matched,
        })
        cur_quote = ""
        cur_body = []
        cur_question = ""

    for ln in lines:
        if ln in ("الوقفات التدبرية", "وقفات تدبرية"):
            flush_reflection()
            section = "reflections"
            continue
        if ln in ("التوجيهات", "العمل بالآيات", "التوجيهات والعمل"):
            flush_reflection()
            section = "actions"
            continue
        if ln in ("معاني الكلمات", "الكلمات"):
            flush_reflection()
            section = "words"
            continue

        if section == "reflections":
            m_num = re.match(r"^[0-9\d]+\s*[-–.]\s*(.*)$", ln)
            if m_num:
                flush_reflection()
                rest = m_num.group(1).strip()
                if "﴿" in rest and "﴾" in rest:
                    cur_quote = rest
                else:
                    cur_body.append(rest)
            elif ln.startswith("السؤال:") or ln.startswith("سؤال:"):
                cur_question = re.sub(r"^(السؤال|سؤال)\s*:\s*", "", ln).strip()
            elif "﴿" in ln and "﴾" in ln and not cur_body and not cur_quote:
                cur_quote = ln
            else:
                cur_body.append(ln)
        elif section == "actions":
            cleaned = re.sub(r"^[0-9\d]+\s*[-–.]\s*", "", ln).strip()
            if not cleaned:
                continue
            norm_c = normalize_ar(cleaned)
            is_match = any(tok in norm_c for tok in target_tokens if len(tok) >= 4) or f"({target_ayah})" in cleaned.translate(ARABIC_DIGITS)
            actions_all.append({"text": cleaned, "matched": is_match})
        elif section == "words":
            m_w = re.match(r"^﴿([^﴾]+)﴾\s*(.+)$", ln)
            if m_w:
                word_pairs.append((normalize_ar(m_w.group(1)), m_w.group(2).strip()))

    flush_reflection()

    matched_refs = [r for r in reflections_all if r["matched"]]
    chosen_refs = (matched_refs if matched_refs else reflections_all)[:2]
    out_refs = [
        {
            "text": r["text"],
            "question": r["question"],
            "scholar": r["scholar"],
        }
        for r in chosen_refs
        if r["text"]
    ]

    matched_acts = [a["text"] for a in actions_all if a["matched"]]
    chosen_acts = (matched_acts if matched_acts else [a["text"] for a in actions_all])[:2]

    return out_refs, chosen_acts, word_pairs


def extract_explicit_citations(texts: list[str], surah_name_to_id: dict[str, int], current_sid: int, current_v: int, verse_lookup: dict) -> list[tuple[str, str]]:
    found = []
    seen = set()
    pattern = re.compile(r"\[([^\[\]:]{2,22})\s*:\s*([0-9\d]+)\]")
    for txt in texts:
        if not txt:
            continue
        for m in pattern.finditer(txt):
            s_raw = normalize_ar(m.group(1)).replace("سوره ", "").strip()
            a_raw = m.group(2).translate(ARABIC_DIGITS)
            if not a_raw.isdigit():
                continue
            anum = int(a_raw)
            sid = surah_name_to_id.get(s_raw)
            if not sid:
                for k_name, k_id in surah_name_to_id.items():
                    if k_name == s_raw or k_name.lstrip("ال") == s_raw.lstrip("ال"):
                        sid = k_id
                        break
            if sid and not (sid == current_sid and anum == current_v):
                vk = f"{sid}:{anum}"
                if vk in verse_lookup and vk not in seen:
                    seen.add(vk)
                    found.append((vk, m.group(1).strip()))
    return found


def main():
    t0 = time.time()
    print("=== Step 1 (Strict Authenticity): Building Scholarly Quran Study & Tadabbur Datasets ===")

    # Clean any old study directory first so zero unvetted editions remain on disk
    if STUDY_DIR.exists():
        shutil.rmtree(STUDY_DIR)
    STUDY_DIR.mkdir(parents=True, exist_ok=True)

    surahs, surah_name_to_id, verses_by_surah, verse_lookup = load_local_mushaf()
    print(f"Loaded local Mushaf: {len(surahs)} Surahs, {len(verse_lookup)} Ayahs")

    roots_index = fetch_cached_json("qbq/roots_index.json", f"{QBQ_RAW}/roots_index.json") or {}
    families_raw = fetch_cached_json("qbq/families.json", f"{QBQ_RAW}/families.json") or {}
    mufradat_raw = fetch_cached_json("qbq/mufradat.json", f"{QBQ_RAW}/mufradat.json") or {}
    furuq_raw = fetch_cached_json("qbq/furuq.json", f"{QBQ_RAW}/furuq.json") or []
    wbw_en = fetch_cached_json("qbq/wbw.en.json", f"{QBQ_RAW}/translations/wbw.en.json") or {}
    translit_map = fetch_cached_json("qbq/transliteration.json", f"{QBQ_RAW}/translations/transliteration.json") or {}
    en_saheeh_full = fetch_cached_json("qdj/english_saheeh.json", f"{QDJ_RAW}/translation/en/english_saheeh.json") or {}
    en_saheeh_ayahs = en_saheeh_full.get("ayahs", {})
    asbab_sahih_list = fetch_cached_json("asbab/sahih_all.json", ASBAB_SAHIH_URL) or []
    topics_doc = fetch_cached_json("qdj/topics.json", f"{QDJ_RAW}/topical-division/topics.json") or {}

    # Strictly authenticated per-Surah corpora ONLY
    tasks = []
    for sid in range(1, 115):
        s3 = f"{sid:03d}"
        tasks.append(("morph", sid, f"qbq/surahs/{sid}.json", f"{QBQ_RAW}/surahs/{sid}.json"))
        tasks.append(("ar-mukhtasar", sid, f"qdj/ar-mukhtasar/{s3}.json", f"{QDJ_RAW}/tafsir/ar/ar-tafsir-al-mukhtasar/{s3}.json"))
        tasks.append(("ar-muyassar", sid, f"qdj/ar-muyassar/{s3}.json", f"{QDJ_RAW}/tafsir/ar/ar-tafsir-muyassar/{s3}.json"))
        tasks.append(("ar-saadi", sid, f"qdj/ar-saadi/{s3}.json", f"{QDJ_RAW}/tafsir/ar/ar-tafsir-as-saadi/{s3}.json"))
        tasks.append(("en-mukhtasar", sid, f"qdj/en-mukhtasar/{s3}.json", f"{QDJ_RAW}/tafsir/en/quranhub-en.mukhtasar/{s3}.json"))
        tasks.append(("tadabbur", sid, f"qdj/tadabbur/{s3}.json", f"{QDJ_RAW}/tafsir/ar/tadabbur-wa-amal/{s3}.json"))
        tasks.append(("maani", sid, f"qdj/maani/{s3}.json", f"{QDJ_RAW}/gharib/ar/quranhub-ar.maani/{s3}.json"))
        tasks.append(("siraj", sid, f"qdj/siraj/{s3}.json", f"{QDJ_RAW}/gharib/ar/quranpedia-tafsir-2013/{s3}.json"))

    print(f"Loading {len(tasks)} authenticated per-Surah scholarly JSON files...")
    fetched = defaultdict(dict)
    with concurrent.futures.ThreadPoolExecutor(max_workers=20) as pool:
        fut_map = {
            pool.submit(fetch_cached_json, ckey, url): (kind, sid)
            for (kind, sid, ckey, url) in tasks
        }
        for fut in concurrent.futures.as_completed(fut_map):
            kind, sid = fut_map[fut]
            fetched[kind][sid] = fut.result()

    # Build Root -> Family map
    root_to_family = {}
    for fam_id, fam_obj in families_raw.items():
        if isinstance(fam_obj, dict):
            for r in fam_obj.get("roots", []):
                root_to_family[r] = fam_id
    for r, robj in roots_index.items():
        if isinstance(robj, dict) and robj.get("fam"):
            raw_fam = robj["fam"]
            if isinstance(raw_fam, list):
                raw_fam = raw_fam[0] if raw_fam else ""
            if isinstance(raw_fam, str) and raw_fam:
                root_to_family[r] = raw_fam

    # Index Furuq Lughawiyyah (Abu Hilal al-Askari)
    furuq_by_word = {}
    if isinstance(furuq_raw, list):
        for item in furuq_raw:
            if not isinstance(item, dict):
                continue
            a = item.get("a", "").strip()
            b = item.get("b", "").strip()
            t = item.get("t", "").strip()
            if a and b and t:
                note = f"الفرق اللغوي بين «{a}» و«{b}»: {t[:340]}" + ("…" if len(t) > 340 else "")
                furuq_by_word[normalize_ar(a)] = note
                furuq_by_word[normalize_ar(b)] = note

    # Build roots-lexicon.json (Lane's Lexicon + Raghib al-Isfahani's Mufradat)
    roots_lexicon = {}
    for r_key, r_val in roots_index.items():
        if not isinstance(r_val, dict):
            continue
        fam_id = root_to_family.get(r_key, "")
        mg_en, mg_ar, fam_en, fam_ar = MACRO_GROUPS.get(
            fam_id,
            ("General", "عام", fam_id.replace("_", " ").title() if fam_id else "General", "عام"),
        )
        muf_entry = mufradat_raw.get(r_key)
        muf_text = ""
        if isinstance(muf_entry, dict):
            muf_text = (muf_entry.get("t") or "").strip()
            if len(muf_text) > 520:
                muf_text = muf_text[:520].rsplit(" ", 1)[0] + "…"
        v_list = r_val.get("v") or []
        if len(v_list) <= 24:
            sampled_v = v_list
        else:
            step = max(1, len(v_list) // 24)
            sampled_v = [v_list[i] for i in range(0, len(v_list), step)][:24]

        roots_lexicon[r_key] = {
            "b": r_val.get("b", ""),
            "mEn": (r_val.get("m") or "").strip(),
            "mAr": muf_text,
            "freq": int(r_val.get("f") or len(v_list)),
            "fam": fam_id,
            "famEn": fam_en,
            "famAr": fam_ar,
            "groupEn": mg_en,
            "groupAr": mg_ar,
            "verses": sampled_v,
        }

    (STUDY_DIR / "roots-lexicon.json").write_text(
        json.dumps(roots_lexicon, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote roots-lexicon.json ({len(roots_lexicon)} roots)")

    # Build Verse -> Roots map & Root IDF index
    verse_roots = defaultdict(list)
    word_roots_by_vk = {}
    for sid in range(1, 115):
        m_list = fetched["morph"].get(sid) or []
        for entry in m_list:
            vk = entry.get("k")
            w_arr = entry.get("words") or []
            word_roots_by_vk[vk] = [w.get("r") or "" for w in w_arr]
            unique_r = []
            for w in w_arr:
                rk = w.get("r")
                if rk and rk not in unique_r:
                    unique_r.append(rk)
            verse_roots[vk] = unique_r

    total_verses = 6236.0
    root_idf = {}
    root_to_verses = defaultdict(list)
    for vk, rlist in verse_roots.items():
        for rk in rlist:
            root_to_verses[rk].append(vk)
    for rk, vks in root_to_verses.items():
        df = len(vks)
        root_idf[rk] = math.log((total_verses + 1.0) / (df + 1.0)) + 1.0

    # Index Topical Division (Al-Tafsir al-Mawdu'i — 1,231 topics across 6,236 ayahs)
    ayah_topic_map = {}
    category_passages = defaultdict(list)
    surah_topics_roadmap = defaultdict(list)

    raw_surah_topics = topics_doc.get("surahs") or []
    if isinstance(raw_surah_topics, dict):
        raw_surah_topics = list(raw_surah_topics.values())
    for st in raw_surah_topics:
        sid = int(st.get("number", 0))
        for tp in st.get("topics", []):
            a_from = int(tp.get("from", 1))
            a_to = int(tp.get("to", a_from))
            t_title = (tp.get("topic") or "").strip()
            fam_ar = (tp.get("family") or "").strip()
            cat_ar = (tp.get("category") or fam_ar).strip()
            color = tp.get("category_color") or tp.get("family_color") or "#10B981"
            p_record = {
                "surahId": sid,
                "from": a_from,
                "to": a_to,
                "verseKey": f"{sid}:{a_from}",
                "topicAr": t_title,
                "familyAr": fam_ar,
                "categoryAr": cat_ar,
                "color": color,
            }
            surah_topics_roadmap[sid].append(p_record)
            category_passages[cat_ar].append(p_record)
            for anum in range(a_from, a_to + 1):
                ayah_topic_map[f"{sid}:{anum}"] = p_record

    # Index STRICTLY Hadith-Authenticated Asbab al-Nuzul ONLY (Shaykh Ibrahim Muhammad al-Ali «صحيح أسباب النزول»)
    sahih_asbab_ar = defaultdict(list)
    for item in asbab_sahih_list:
        sid = int(item.get("surah", 0))
        ayahs_cov = item.get("ayahs") or []
        occs = [o.strip() for o in (item.get("occasions") or []) if o and o.strip()]
        if sid and occs:
            joined = "\n\n".join(occs)
            for anum in ayahs_cov:
                sahih_asbab_ar[f"{sid}:{int(anum)}"].append(joined)

    # Strictly Vetted Ahlus-Sunnah Tafsir Editions Manifest
    tafsir_editions_meta = [
        {
            "id": "ar-mukhtasar",
            "lang": "ar",
            "shortAr": "المختصر",
            "shortEn": "Al-Mukhtasar (AR)",
            "titleAr": "المختصر في تفسير القرآن الكريم",
            "titleEn": "Al-Mukhtasar fi Tafsir al-Qur'an (Arabic)",
            "authorAr": "مركز تفسير للدراسات القرآنية",
            "authorEn": "Tafsir Center for Quranic Studies",
            "bundled": True,
        },
        {
            "id": "ar-muyassar",
            "lang": "ar",
            "shortAr": "الميسر",
            "shortEn": "Al-Muyassar (AR)",
            "titleAr": "التفسير الميسر",
            "titleEn": "Al-Tafsir al-Muyassar (King Fahd Complex)",
            "authorAr": "مجمع الملك فهد لطباعة المصحف الشريف",
            "authorEn": "King Fahd Glorious Quran Printing Complex",
            "bundled": True,
        },
        {
            "id": "ar-saadi",
            "lang": "ar",
            "shortAr": "السعدي",
            "shortEn": "Al-Sa'di (AR)",
            "titleAr": "تيسير الكريم الرحمن (تفسير السعدي)",
            "titleEn": "Tafsir As-Sa'di (Arabic)",
            "authorAr": "الشيخ عبد الرحمن بن ناصر السعدي",
            "authorEn": "Shaykh Abdur-Rahman ibn Nasir as-Sa'di",
            "bundled": True,
        },
        {
            "id": "en-mukhtasar",
            "lang": "en",
            "shortAr": "المختصر (EN)",
            "shortEn": "Al-Mukhtasar",
            "titleAr": "المختصر في التفسير (إنجليزي)",
            "titleEn": "Abridged Explanation of the Qur'an (Al-Mukhtasar)",
            "authorAr": "مركز تفسير للدراسات القرآنية",
            "authorEn": "Tafsir Center for Quranic Studies",
            "bundled": True,
        },
        {
            "id": "en-saheeh",
            "lang": "en",
            "shortAr": "ترجمة المعاني",
            "shortEn": "Sahih Intl",
            "titleAr": "ترجمة معاني القرآن (صحيح إنترناشونال)",
            "titleEn": "Sahih International Translation of Meanings",
            "authorAr": "مركز نور الدولي",
            "authorEn": "Saheeh International / Noor International",
            "bundled": True,
        },
        {
            "id": "ar-ibn-kathir",
            "lang": "ar",
            "shortAr": "ابن كثير",
            "shortEn": "Ibn Kathir (AR)",
            "titleAr": "تفسير القرآن العظيم (ابن كثير)",
            "titleEn": "Tafsir Ibn Kathir (Arabic)",
            "authorAr": "الحافظ عماد الدين ابن كثير",
            "authorEn": "Hafiz Ibn Kathir",
            "bundled": False,
            "cdnSlug": "ar-tafsir-ibn-kathir",
        },
        {
            "id": "ar-baghawi",
            "lang": "ar",
            "shortAr": "البغوي",
            "shortEn": "Al-Baghawi (AR)",
            "titleAr": "معالم التنزيل (تفسير البغوي)",
            "titleEn": "Ma'alim al-Tanzil — Tafsir al-Baghawi",
            "authorAr": "الإمام محيي السنة الحسين بن مسعود البغوي",
            "authorEn": "Imam al-Baghawi (Muhyi al-Sunnah)",
            "bundled": False,
            "cdnSlug": "ar-tafsir-al-baghawi",
        },
        {
            "id": "ar-tabari",
            "lang": "ar",
            "shortAr": "الطبري",
            "shortEn": "Al-Tabari (AR)",
            "titleAr": "جامع البيان عن تأويل آي القرآن (تفسير الطبري)",
            "titleEn": "Jami' al-Bayan — Tafsir al-Tabari",
            "authorAr": "الإمام محمد بن جرير الطبري",
            "authorEn": "Imam Ibn Jarir al-Tabari",
            "bundled": False,
            "cdnSlug": "ar-tafsir-al-tabari",
        },
        {
            "id": "en-ibn-kathir",
            "lang": "en",
            "shortAr": "ابن كثير (EN)",
            "shortEn": "Ibn Kathir",
            "titleAr": "مختصر تفسير ابن كثير المحقق (إنجليزي)",
            "titleEn": "Tafsir Ibn Kathir (Darussalam Authenticated Abridgment)",
            "authorAr": "الحافظ ابن كثير (دار السلام)",
            "authorEn": "Hafiz Ibn Kathir (Darussalam)",
            "bundled": False,
            "cdnSlug": "en-tafisr-ibn-kathir",
        },
    ]

    tafsir_root = STUDY_DIR / "tafsir"
    tafsir_root.mkdir(parents=True, exist_ok=True)
    (tafsir_root / "manifest.json").write_text(
        json.dumps({"editions": tafsir_editions_meta, "cdnBase": TAFSIR_CDN}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    bundled_editions = ["ar-mukhtasar", "ar-muyassar", "ar-saadi", "en-mukhtasar", "en-saheeh"]
    for ed in bundled_editions:
        (tafsir_root / ed).mkdir(parents=True, exist_ok=True)

    wbw_dir = STUDY_DIR / "wbw"
    wbw_dir.mkdir(parents=True, exist_ok=True)
    insights_dir = STUDY_DIR / "insights"
    insights_dir.mkdir(parents=True, exist_ok=True)

    surah_intros_base = []

    print("Compiling strictly authenticated per-Surah WBW, 5 Bundled Tafsirs, 3-Lens Insights, and Surah Base Metadata...")
    for sid in range(1, 115):
        s3 = f"{sid:03d}"
        s_meta = surahs[sid]
        s_verses = verses_by_surah[sid]

        # Compute Surah Thematic Fingerprint across 6 macro-groups & 37 semantic families (pure root concordance math)
        group_verse_sets = defaultdict(set)
        fam_counts = defaultdict(int)
        for v in s_verses:
            vk = v["verseKey"]
            for rk in verse_roots.get(vk, []):
                fam_id = root_to_family.get(rk)
                if fam_id and fam_id in MACRO_GROUPS:
                    mg_en, _mg_ar, _fam_en, _fam_ar = MACRO_GROUPS[fam_id]
                    group_verse_sets[mg_en].add(vk)
                    fam_counts[fam_id] += 1

        top_groups = sorted(
            [
                {
                    "groupEn": g_en,
                    "groupAr": next(v[1] for v in MACRO_GROUPS.values() if v[0] == g_en),
                    "coveragePct": round(100.0 * len(vset) / max(1, len(s_verses))),
                }
                for g_en, vset in group_verse_sets.items()
            ],
            key=lambda x: -x["coveragePct"],
        )[:3]

        top_families = [
            {
                "id": fid,
                "nameEn": MACRO_GROUPS[fid][2],
                "nameAr": MACRO_GROUPS[fid][3],
                "count": cnt,
            }
            for fid, cnt in sorted(fam_counts.items(), key=lambda x: -x[1])[:4]
            if fid in MACRO_GROUPS
        ]

        roadmap_items = [
            {
                "from": tp["from"],
                "to": tp["to"],
                "topicAr": tp["topicAr"],
                "categoryAr": tp["categoryAr"],
                "color": tp["color"],
            }
            for tp in surah_topics_roadmap.get(sid, [])[:16]
        ]

        # Synthesize clean authentic baseline summary from Al-Tafsir al-Mawdu'i topics (ZERO Maududi!)
        topic_titles_ar = [r["topicAr"] for r in roadmap_items if r["topicAr"]][:4]
        era_word_ar = "مكية" if s_meta["isMeccan"] else "مدنية"
        era_word_en = "Meccan" if s_meta["isMeccan"] else "Medinan"
        base_short_ar = (
            f"سورة {s_meta['nameAr']} سورة {era_word_ar} عدد آياتها {s_meta['versesCount']} آية "
            + (f"، وتدور أبرز موضوعاتها حول: {'، و'.join(topic_titles_ar)}." if topic_titles_ar else ".")
        )
        lead_fams_str_en = ", ".join(f["nameEn"] for f in top_families[:3])
        base_short_en = (
            f"{era_word_en} Surah of {s_meta['versesCount']} verses (Mushaf pages {s_meta['startPage']}–{s_meta['endPage']})"
            + (f", centering on {lead_fams_str_en}." if lead_fams_str_en else ".")
        )

        surah_intros_base.append({
            "surahId": sid,
            "nameAr": s_meta["nameAr"],
            "isMeccan": s_meta["isMeccan"],
            "versesCount": s_meta["versesCount"],
            "startPage": s_meta["startPage"],
            "endPage": s_meta["endPage"],
            "shortInfoAr": base_short_ar,
            "fullInfoAr": "",
            "shortInfoEn": base_short_en,
            "fullInfoEn": "",
            "topMacroGroups": top_groups,
            "topFamilies": top_families,
            "roadmap": roadmap_items,
        })

        # Write 5 Bundled Offline Vetted Tafsir JSONs for Surah sid
        for ed in bundled_editions:
            ayah_map = {}
            if ed == "en-saheeh":
                for v in s_verses:
                    ayah_map[str(v["verseNumber"])] = clean_html(en_saheeh_ayahs.get(v["verseKey"], ""))
            else:
                src_doc = fetched[ed].get(sid) or {}
                raw_ayahs = src_doc.get("ayahs") or {}
                for v in s_verses:
                    ak = str(v["verseNumber"])
                    ayah_map[ak] = clean_html(raw_ayahs.get(ak) or "")
            (tafsir_root / ed / f"s{s3}.json").write_text(
                json.dumps({"surah": sid, "edition": ed, "ayahs": ayah_map}, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )

        maani_ayahs = (fetched["maani"].get(sid) or {}).get("ayahs") or {}
        siraj_ayahs = (fetched["siraj"].get(sid) or {}).get("ayahs") or {}
        tadabbur_ayahs = (fetched["tadabbur"].get(sid) or {}).get("ayahs") or {}
        mukhtasar_ar_ayahs = (fetched["ar-mukhtasar"].get(sid) or {}).get("ayahs") or {}
        mukhtasar_en_ayahs = (fetched["en-mukhtasar"].get(sid) or {}).get("ayahs") or {}
        saadi_ar_ayahs = (fetched["ar-saadi"].get(sid) or {}).get("ayahs") or {}

        wbw_verses_out = {}
        insights_verses_out = {}

        era_label_ar = (
            "سورة مكية — نزلت قبل الهجرة في العهد المكي لترسيخ التوحيد الخالص واليقين بالبعث والجزاء وتثبيت النبي ﷺ والمؤمنين"
            if s_meta["isMeccan"]
            else "سورة مدنية — نزلت بعد الهجرة في العهد المدني لبناء المجتمع المسلم وبيان الشرائع والأحكام وتزكية النفوس"
        )
        era_label_en = (
            "Meccan Revelation Stage — Revealed prior to the Hijrah in Makkah, establishing pure Tawhid, certainty in Resurrection, and steadfastness of the Prophet ﷺ and early believers."
            if s_meta["isMeccan"]
            else "Medinan Revelation Stage — Revealed after the Hijrah in Madinah, shaping the Muslim community, sacred legislation, covenants, and purification of conduct."
        )

        for v in s_verses:
            vnum = v["verseNumber"]
            ak = str(vnum)
            vk = v["verseKey"]

            twa_refs, twa_acts, twa_words = parse_tadabbur_wa_amal(
                tadabbur_ayahs.get(ak, ""), vnum, v["uthmani"]
            )

            # Prioritize Dr. Muhammad al-Khudayri's Al-Siraj (Tafsir Center) first!
            ar_pairs = (
                parse_maani_pairs(siraj_ayahs.get(ak, ""))
                + twa_words
                + parse_maani_pairs(maani_ayahs.get(ak, ""))
            )

            en_glosses = wbw_en.get(vk) or []
            w_roots = word_roots_by_vk.get(vk) or []
            translit_clean = clean_html(translit_map.get(vk, ""))
            en_trans = clean_html(en_saheeh_ayahs.get(vk, ""))

            words_out = []
            for idx0 in range(v["wordCount"]):
                w_num = idx0 + 1
                uth_w = v["uthWords"][idx0] if idx0 < len(v["uthWords"]) else ""
                norm_w = normalize_ar(uth_w)
                en_w = en_glosses[idx0] if idx0 < len(en_glosses) else ""
                rk = w_roots[idx0] if idx0 < len(w_roots) else ""

                ar_w = ""
                if norm_w:
                    for p_lhs, p_rhs in ar_pairs:
                        if norm_w == p_lhs or (len(norm_w) >= 3 and norm_w in p_lhs.split(" ")):
                            ar_w = p_rhs
                            break
                if not ar_w and rk and rk in roots_lexicon and roots_lexicon[rk]["mAr"]:
                    first_clause = roots_lexicon[rk]["mAr"].split("،")[0].split(".")[0]
                    ar_w = f"من الجذر ({rk}) في مفردات الراغب: {first_clause[:115]}"

                furuq_note = furuq_by_word.get(norm_w, "")
                aud_rel = f"wbw/{sid:03d}_{vnum:03d}_{w_num:03d}.mp3"

                w_entry = {
                    "i": w_num,
                    "u": uth_w,
                    "en": en_w,
                    "ar": ar_w,
                    "r": rk,
                    "aud": aud_rel,
                }
                if furuq_note:
                    w_entry["fq"] = furuq_note
                words_out.append(w_entry)

            wbw_verses_out[ak] = {
                "enTrans": en_trans,
                "translit": translit_clean,
                "sirajAr": clean_html(siraj_ayahs.get(ak, "") or maani_ayahs.get(ak, "")),
                "words": words_out,
            }

            tp_info = ayah_topic_map.get(vk)
            topic_obj = {
                "topicAr": tp_info["topicAr"] if tp_info else s_meta["nameAr"],
                "categoryAr": tp_info["categoryAr"] if tp_info else "",
                "familyAr": tp_info["familyAr"] if tp_info else "",
                "color": tp_info["color"] if tp_info else "#10B981",
                "from": tp_info["from"] if tp_info else vnum,
                "to": tp_info["to"] if tp_info else vnum,
            }

            # Lens 1: Cross-Quran Connections
            connections = []
            seen_conn = {vk}

            explicit_cits = extract_explicit_citations(
                [tadabbur_ayahs.get(ak, ""), saadi_ar_ayahs.get(ak, "")],
                surah_name_to_id,
                sid,
                vnum,
                verse_lookup,
            )
            for cit_vk, _cit_sname in explicit_cits[:2]:
                seen_conn.add(cit_vk)
                cv = verse_lookup[cit_vk]
                connections.append({
                    "verseKey": cit_vk,
                    "surahId": cv["surahId"],
                    "ayah": cv["verseNumber"],
                    "type": "citation",
                    "reasonAr": f"تفسير القرآن بالقرآن — إحالة علمية مع سورة {surahs[cv['surahId']]['nameAr']}",
                    "reasonEn": f"Classical Qur'an-by-Qur'an reference in Surah {cv['surahId']}",
                    "previewAr": cv["uthmani"][:180] + ("…" if len(cv["uthmani"]) > 180 else ""),
                    "previewEn": clean_html(en_saheeh_ayahs.get(cit_vk, ""))[:190],
                })

            if tp_info and len(connections) < 4:
                sisters = [
                    p for p in category_passages.get(tp_info["categoryAr"], [])
                    if p["surahId"] != sid and p["verseKey"] not in seen_conn
                ]
                if sisters:
                    pick = sisters[(sid + vnum) % len(sisters)]
                    seen_conn.add(pick["verseKey"])
                    cv = verse_lookup.get(pick["verseKey"])
                    if cv:
                        connections.append({
                            "verseKey": pick["verseKey"],
                            "surahId": cv["surahId"],
                            "ayah": cv["verseNumber"],
                            "type": "topic",
                            "reasonAr": f"نظير موضوعي في القرآن: «{pick['topicAr'][:70]}»",
                            "reasonEn": f"Parallel Qur'anic Theme in Surah {cv['surahId']} ({pick['verseKey']})",
                            "previewAr": cv["uthmani"][:180] + ("…" if len(cv["uthmani"]) > 180 else ""),
                            "previewEn": clean_html(en_saheeh_ayahs.get(pick["verseKey"], ""))[:190],
                        })

            my_roots = sorted(
                [rk for rk in verse_roots.get(vk, []) if rk in root_idf],
                key=lambda r: -root_idf[r],
            )[:4]
            candidate_scores = defaultdict(lambda: [0.0, []])
            for rk in my_roots:
                peers = root_to_verses.get(rk, [])
                if len(peers) > 380:
                    peers = peers[:: max(1, len(peers) // 120)]
                w_score = root_idf[rk]
                for p_vk in peers:
                    if p_vk in seen_conn:
                        continue
                    p_sid = int(p_vk.split(":")[0])
                    bonus = 1.25 if p_sid != sid else 0.75
                    candidate_scores[p_vk][0] += w_score * bonus
                    candidate_scores[p_vk][1].append(rk)

            for p_vk, (_sc, shared_rks) in sorted(candidate_scores.items(), key=lambda kv: (-kv[1][0], kv[0])):
                if len(connections) >= 4:
                    break
                cv = verse_lookup.get(p_vk)
                if not cv:
                    continue
                seen_conn.add(p_vk)
                lead_rk = shared_rks[0]
                fam_id = root_to_family.get(lead_rk, "")
                fam_en = MACRO_GROUPS[fam_id][2] if fam_id in MACRO_GROUPS else "Shared Concept"
                fam_ar = MACRO_GROUPS[fam_id][3] if fam_id in MACRO_GROUPS else "مفهوم مشترك"
                r_str = "، ".join(shared_rks[:2])
                connections.append({
                    "verseKey": p_vk,
                    "surahId": cv["surahId"],
                    "ayah": cv["verseNumber"],
                    "type": "root",
                    "reasonAr": f"ترابط الجذر القرآني ({r_str} • {fam_ar})",
                    "reasonEn": f"Shared Qur'anic Root ({r_str} • {fam_en})",
                    "previewAr": cv["uthmani"][:180] + ("…" if len(cv["uthmani"]) > 180 else ""),
                    "previewEn": clean_html(en_saheeh_ayahs.get(p_vk, ""))[:190],
                })

            # Lens 2: Strictly Hadith-Authenticated Asbab al-Nuzul ONLY («صحيح أسباب النزول» — إبراهيم العلي)
            sahih_ar_list = sahih_asbab_ar.get(vk) or []
            has_specific_sabab = bool(sahih_ar_list)
            mukh_ar_txt = clean_html(mukhtasar_ar_ayahs.get(ak, ""))
            mukh_en_txt = clean_html(mukhtasar_en_ayahs.get(ak, ""))

            if has_specific_sabab:
                prophetic_ar = sahih_ar_list[0][:1000]
                sabab_source_ar = "صحيح أسباب النزول — دراسة حديثية (إبراهيم محمد العلي)"
                prophetic_en = (
                    "An authenticated occasion of revelation (Sahih Sabab al-Nuzul) is established in canonical Hadith sources for this verse "
                    "(see full authenticated Arabic Hadith text; switch language or view Arabic text). "
                    f"Context in Al-Mukhtasar: {mukh_en_txt[:420]}"
                )
                sabab_source_en = "Sahih Asbab al-Nuzul (Hadith-Authenticated) & Al-Mukhtasar"
            else:
                t_desc = (
                    f" وردت الآية ضمن مقطع «{topic_obj['topicAr']}» (آية {topic_obj['from']}–{topic_obj['to']})."
                    if topic_obj["topicAr"]
                    else ""
                )
                prophetic_ar = (
                    f"لم يثبت لهذه الآية سبب نزول خاص مستقل بإسناد صحيح، وإنما تُفهم في ضوء مرحلة تنزيلها وسياقها القرآني: "
                    f"{era_label_ar}.{t_desc}"
                )
                sabab_source_ar = "مرحلة التنزيل والسياق الموضوعي (لا يثبت سبب نزول خاص)"
                prophetic_en = (
                    "No specific single-incident Sabab al-Nuzul narration is Hadith-authenticated for this verse. "
                    f"{era_label_en}"
                )
                sabab_source_en = "Verified Revelation Stage (No specific Sabab narrated)"

            # Lens 3: Real Life Today (Tadabbur wa 'Amal + Al-Mukhtasar)
            lead_fams_en = []
            for rk in my_roots[:2]:
                fid = root_to_family.get(rk)
                if fid in MACRO_GROUPS and MACRO_GROUPS[fid][2] not in lead_fams_en:
                    lead_fams_en.append(MACRO_GROUPS[fid][2])
            focus_tag_en = " & ".join(lead_fams_en) if lead_fams_en else "Faith & Daily Conduct"

            reflection_en = mukh_en_txt if mukh_en_txt else en_trans
            action_prompt_en = (
                f"Tadabbur & Action ({focus_tag_en} — Al-Mukhtasar): Reflect on the core guidance of Verse {vk} above and "
                f"apply its directive in your worship, character, and dealings today."
            )

            if not twa_refs and mukh_ar_txt:
                twa_refs = [{
                    "text": mukh_ar_txt,
                    "question": "ما الهداية العملية التي أستفيدها من هذه الآية في عبادتي ومعاملاتي اليوم؟",
                    "scholar": "المختصر في التفسير — مركز تفسير",
                }]

            insights_verses_out[ak] = {
                "topic": topic_obj,
                "connections": connections,
                "prophetic": {
                    "hasSabab": has_specific_sabab,
                    "sourceAr": sabab_source_ar,
                    "sourceEn": sabab_source_en,
                    "ar": prophetic_ar,
                    "en": prophetic_en,
                },
                "lifeToday": {
                    "reflectionsAr": twa_refs,
                    "actionsAr": twa_acts,
                    "reflectionEn": reflection_en[:750],
                    "actionPromptEn": action_prompt_en,
                    "focusEn": focus_tag_en,
                },
            }

        (wbw_dir / f"s{s3}.json").write_text(
            json.dumps({"surah": sid, "verses": wbw_verses_out}, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        (insights_dir / f"s{s3}.json").write_text(
            json.dumps({"surah": sid, "verses": insights_verses_out}, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    (STUDY_DIR / "surah-intros-base.json").write_text(
        json.dumps({"surahs": surah_intros_base}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    elapsed = time.time() - t0
    print(f"=== Completed Strictly Authenticated Study Bundle Build in {elapsed:.1f}s! ===")


if __name__ == "__main__":
    main()
