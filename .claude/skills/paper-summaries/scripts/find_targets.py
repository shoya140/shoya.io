import argparse
import json
import sys

import common


def targets(ids=None, csv_path=common.CSV_PATH):
    done = {r["id"]: r for r in common.load_csv(csv_path)}
    rows = []
    for key in (ids or common.bib_keys()):
        pdf = common.find_pdf(key)
        if pdf is None:
            status = "missing_pdf"
        elif common.has_summary(done.get(key)) and not ids:
            status = "done"
        else:
            status = "todo"
        rows.append({"id": key, "status": status, "title": common.bib_title(key), "pdf": str(pdf) if pdf else None})
    return rows


def main():
    ap = argparse.ArgumentParser(description="List bibtex keys whose row in papers.csv has no summary yet, and locate their PDFs.")
    ap.add_argument("--ids", nargs="*", help="restrict to these bibtex keys (they are listed even if already summarized)")
    ap.add_argument("--all", action="store_true", help="include keys that already have a summary")
    ap.add_argument("--csv", default=str(common.CSV_PATH), help="papers.csv to check (default: local/papers.csv)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    unknown = [k for k in (a.ids or []) if k not in common.bib_keys()]
    if unknown:
        sys.exit(f"unknown bibtex keys: {unknown}")
    rows = targets(a.ids, a.csv)
    if not a.all:
        rows = [r for r in rows if r["status"] != "done"]
    if a.json:
        print(json.dumps(rows, ensure_ascii=False, indent=1))
        return
    if not rows:
        print("nothing to do: every bibtex key with a PDF already has a summary in the CSV")
        return
    for r in rows:
        print(f"{r['status']:12s} {r['id']:34s} {r['pdf'] or '(no PDF in public/preprint, local/preprint, local/preprint_in_press)'}")
    print(f"\ntodo: {sum(r['status'] == 'todo' for r in rows)}, missing_pdf: {sum(r['status'] == 'missing_pdf' for r in rows)}")


if __name__ == "__main__":
    main()
