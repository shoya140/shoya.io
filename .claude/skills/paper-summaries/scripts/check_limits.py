import argparse
import json
import sys

import common


def entries(path):
    if path.endswith(".csv"):
        return {r["id"]: r for r in common.load_csv(path) if common.has_summary(r)}
    data = json.load(open(path))
    if "summary_en" in data:
        return {path: data}
    return data


def main():
    ap = argparse.ArgumentParser(description="Check summaries against the length and style limits. Exit code 1 if any problem.")
    ap.add_argument("files", nargs="+", help="papers.csv, or JSON files holding one entry (title, summary_en, summary_ja) or a dict of entries")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    results = {}
    for f in a.files:
        for key, entry in entries(f).items():
            problems, stats = common.check(entry["summary_en"], entry["summary_ja"])
            results[key] = {"problems": problems, **stats}
    if a.json:
        print(json.dumps(results, ensure_ascii=False, indent=1))
    else:
        for key, r in results.items():
            line = (f"{key}: EN {r['en_sentences']} sent / {r['en_words']} words / max {r['en_max_sentence_words']}; "
                    f"JA {r['ja_sentences']} sent / {r['ja_chars']} chars / max {r['ja_max_sentence_chars']}")
            print(line + (" OK" if not r["problems"] else ""))
            for p in r["problems"]:
                print(f"    - {p}")
    sys.exit(1 if any(r["problems"] for r in results.values()) else 0)


if __name__ == "__main__":
    main()
