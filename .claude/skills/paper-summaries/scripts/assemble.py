import argparse
import statistics
import sys
from pathlib import Path

import common


def main():
    ap = argparse.ArgumentParser(description="Append or update rows of local/papers.csv from per-paper final JSON files.")
    ap.add_argument("--final-dir", required=True, help="directory holding <key>.json files with title, summary_en, summary_ja")
    ap.add_argument("--ids", nargs="*", help="merge only these keys")
    ap.add_argument("--csv", default=str(common.CSV_PATH), help="papers.csv to update (default: local/papers.csv)")
    ap.add_argument("--refresh-bib", action="store_true", help="re-derive type, year, status, title, authors, venue, pages from bibtex for every existing row")
    ap.add_argument("--sort", action="store_true", help="sort rows by id instead of keeping the existing order and appending")
    ap.add_argument("--bom", action="store_true", help="write a UTF-8 BOM for Excel")
    ap.add_argument("--strict", action="store_true", help="refuse to write if any merged entry violates the limits")
    a = ap.parse_args()
    import json
    csv_path = Path(a.csv)
    rows = common.load_csv(csv_path)
    index = {r["id"]: i for i, r in enumerate(rows)}
    keys = set(common.bib_keys())
    files = sorted(Path(a.final_dir).glob("*.json"))
    if a.ids:
        files = [f for f in files if f.stem in a.ids]
    added, updated, problems = [], [], {}
    for f in files:
        key = f.stem
        if key not in keys:
            print(f"skip {f.name}: no public/bibtex/{key}.bib")
            continue
        entry = json.load(open(f))
        if set(entry) != {"title", "summary_en", "summary_ja"}:
            print(f"skip {f.name}: keys must be exactly title, summary_en, summary_ja (got {sorted(entry)})")
            continue
        en, ja = common.normalize(entry["summary_en"]), common.normalize(entry["summary_ja"])
        probs, _ = common.check(en, ja)
        if probs:
            problems[key] = probs
        row = {**common.bib_row(key), "summary_en": en, "summary_ja": ja}
        if key in index:
            rows[index[key]] = row
            updated.append(key)
        else:
            index[key] = len(rows)
            rows.append(row)
            added.append(key)
    if a.refresh_bib:
        for r in rows:
            if r["id"] in keys:
                r.update(common.bib_row(r["id"]))
    if a.sort:
        rows.sort(key=lambda r: r["id"])
    if problems:
        print("limit problems:")
        for key, probs in problems.items():
            for p in probs:
                print(f"  {key}: {p}")
        if a.strict:
            sys.exit("not written because of --strict")
    common.save_csv(rows, csv_path, bom=a.bom)
    print(f"wrote {len(rows)} rows to {csv_path} (added {len(added)}, updated {len(updated)}{', bib columns refreshed' if a.refresh_bib else ''})")
    if added:
        print("  added:", ", ".join(added))
    if updated:
        print("  updated:", ", ".join(updated))
    with_summary = [r for r in rows if common.has_summary(r)]
    if with_summary:
        w = [len(r["summary_en"].split()) for r in with_summary]
        c = [len(r["summary_ja"]) for r in with_summary]
        print(f"EN words min {min(w)} max {max(w)} mean {statistics.mean(w):.0f}; JA chars min {min(c)} max {max(c)} mean {statistics.mean(c):.0f}")
    not_in_bib = sorted(r["id"] for r in rows if r["id"] not in keys)
    if not_in_bib:
        print("rows without a bib file:", not_in_bib)
    remaining = [k for k in sorted(keys - {r["id"] for r in with_summary}) if common.find_pdf(k)]
    if remaining:
        print("bib keys with a PDF but no summary yet:", remaining)


if __name__ == "__main__":
    main()
