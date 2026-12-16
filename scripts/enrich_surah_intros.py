"""Combine SURAH_INTROS_PART1 (1..57) + SURAH_INTROS_PART2 (58..114) with surah-intros-base.json
into public/assets/study/surah-intros.json, verifying strict completeness across all 114 Surahs.
"""

from __future__ import annotations

import json
from pathlib import Path

from surah_intros_part1 import SURAH_INTROS_PART1
from surah_intros_part2 import SURAH_INTROS_PART2

REQUIRED_FIELDS = (
    "maqsadAr",
    "maqsadEn",
    "shortInfoAr",
    "shortInfoEn",
    "keyTakeawaysAr",
    "keyTakeawaysEn",
    "prevConnectionAr",
    "prevConnectionEn",
    "nextConnectionAr",
    "nextConnectionEn",
    "sisterSurahs",
)


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    base_path = repo_root / "public" / "assets" / "study" / "surah-intros-base.json"
    out_path = repo_root / "public" / "assets" / "study" / "surah-intros.json"

    combined: dict[int, dict] = {}
    combined.update(SURAH_INTROS_PART1)
    combined.update(SURAH_INTROS_PART2)

    missing_ids = [sid for sid in range(1, 115) if sid not in combined]
    if missing_ids:
        raise AssertionError(f"Missing scholarly entries for Surahs: {missing_ids}")

    base_doc = json.loads(base_path.read_text(encoding="utf-8"))
    base_surahs: list[dict] = base_doc.get("surahs", [])
    if len(base_surahs) != 114:
        raise AssertionError(f"Expected 114 base surahs, got {len(base_surahs)}")

    enriched_surahs: list[dict] = []
    for base_entry in base_surahs:
        sid = int(base_entry["surahId"])
        meta = combined[sid]
        for field in REQUIRED_FIELDS:
            val = meta.get(field)
            if not val:
                raise AssertionError(f"Surah {sid} missing non-empty field {field}")
        if len(meta["keyTakeawaysAr"]) < 3 or len(meta["keyTakeawaysEn"]) < 3:
            raise AssertionError(f"Surah {sid} must have >= 3 bilingual keyTakeaways")
        if len(meta["sisterSurahs"]) < 2:
            raise AssertionError(f"Surah {sid} must have >= 2 sisterSurahs")

        merged = {
            **base_entry,
            "maqsadAr": meta["maqsadAr"],
            "maqsadEn": meta["maqsadEn"],
            "shortInfoAr": meta["shortInfoAr"],
            "shortInfoEn": meta["shortInfoEn"],
            "fullInfoAr": "\n".join(meta["keyTakeawaysAr"]),
            "fullInfoEn": "\n".join(meta["keyTakeawaysEn"]),
            "keyTakeawaysAr": meta["keyTakeawaysAr"],
            "keyTakeawaysEn": meta["keyTakeawaysEn"],
            "prevConnectionAr": meta["prevConnectionAr"],
            "prevConnectionEn": meta["prevConnectionEn"],
            "nextConnectionAr": meta["nextConnectionAr"],
            "nextConnectionEn": meta["nextConnectionEn"],
            "sisterSurahs": meta["sisterSurahs"],
        }
        enriched_surahs.append(merged)

    out_doc = {
        "version": "1.0.0-authenticated-ahlus-sunnah",
        "sources": [
            "Al-Mukhtasar fi Tafsir al-Qur'an al-Karim & Bitaqat al-Ta'rif (Tafsir Center)",
            "Taysir al-Karim al-Rahman (Shaykh Abdur-Rahman al-Sa'di)",
            "Tafsir al-Qur'an al-'Azim (Hafiz Ibn Kathir)",
            "Al-Tafsir al-Mawdu'i lil-Hafiz al-Mutqin",
        ],
        "surahs": enriched_surahs,
    }
    out_path.write_text(
        json.dumps(out_doc, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Successfully wrote {len(enriched_surahs)} enriched Surahs to {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
