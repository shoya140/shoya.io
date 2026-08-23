import argparse
import json
import os
import re
import sys
import warnings
from pathlib import Path

import common
from find_targets import targets


def extract(pdf_path):
    from pypdf import PdfReader
    warnings.filterwarnings("ignore")
    reader = PdfReader(str(pdf_path))
    parts = []
    for i, page in enumerate(reader.pages):
        try:
            text = page.extract_text() or ""
        except Exception as e:
            text = f"[[page {i + 1} extract error: {e}]]"
        parts.append(f"\n\n===== PAGE {i + 1} =====\n{text}")
    return len(reader.pages), "".join(parts)


def title_match(title, text):
    norm = lambda s: re.sub(r"[^a-z0-9 ]", " ", s.lower())
    head = re.sub(r"\s+", " ", norm(text[:6000]))
    words = [w for w in norm(title).split() if len(w) > 3]
    return sum(w in head for w in words) / max(1, len(words))


def main():
    ap = argparse.ArgumentParser(description="Extract PDF text (with page markers) for papers that need a summary.")
    ap.add_argument("--out", required=True, help="directory for <key>.txt files")
    ap.add_argument("--ids", nargs="*")
    ap.add_argument("--csv", default=str(common.CSV_PATH), help="papers.csv to check (default: local/papers.csv)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    rows = [r for r in targets(a.ids, a.csv) if r["status"] == "todo"]
    missing = [r["id"] for r in targets(a.ids, a.csv) if r["status"] == "missing_pdf"]
    report = []
    for r in rows:
        pages, text = extract(r["pdf"])
        path = out / f"{r['id']}.txt"
        if path.exists():
            os.chmod(path, 0o644)
        path.write_text(text)
        os.chmod(path, 0o444)
        ratio = title_match(r["title"], text)
        flags = []
        if len(text) < 1000 * max(1, pages) * 0.3:
            flags.append("little text, maybe a scanned PDF")
        if ratio < 0.6:
            flags.append(f"title words found in first page: {ratio:.0%}, check that the PDF is the right paper")
        report.append({"id": r["id"], "title": r["title"], "path": str(path), "pages": pages,
                       "chars": len(text), "lines": len(text.splitlines()), "flags": flags})
    if a.json:
        print(json.dumps({"extracted": report, "missing_pdf": missing}, ensure_ascii=False, indent=1))
        return
    for e in report:
        flag = ("  <-- " + "; ".join(e["flags"])) if e["flags"] else ""
        print(f"{e['id']:34s} pages={e['pages']:3d} chars={e['chars']:6d} lines={e['lines']:5d}{flag}")
    if missing:
        print(f"\nno PDF found for: {missing}")
    print(f"\nextracted {len(report)} files into {out}")


if __name__ == "__main__":
    main()
