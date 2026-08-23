import csv
import json
import re
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
REPO = SKILL_DIR.parent.parent.parent
BIB_DIR = REPO / "public" / "bibtex"
PDF_DIRS = [
    REPO / "public" / "preprint",
    REPO / "local" / "preprint",
    REPO / "local" / "preprint_in_press",
]
CSV_PATH = REPO / "local" / "papers.csv"
WORK_ROOT = REPO / "local" / "paper_summaries_work"
COLUMNS = ["id", "type", "year", "status", "title", "authors", "venue", "pages", "summary_en", "summary_ja"]

EN_WORDS = (200, 250)
EN_SENT_WORDS = 40
JA_CHARS = (600, 750)
JA_SENT_CHARS = 110
SENTENCES = 8


def bib_keys():
    return sorted(p.stem for p in BIB_DIR.glob("*.bib"))


def bib_title(key):
    s = (BIB_DIR / f"{key}.bib").read_text()
    m = re.search(r"^\s*title\s*=\s*", s, re.M | re.I)
    i = m.end()
    if s[i] == "{":
        depth, j = 0, i
        while True:
            if s[j] == "{":
                depth += 1
            elif s[j] == "}":
                depth -= 1
                if depth == 0:
                    break
            j += 1
        t = s[i + 1:j]
    else:
        t = s[i + 1:s.index('"', i + 1)]
    t = t.replace("{\\&}", "&").replace("\\&", "&")
    t = re.sub(r"[{}]", "", t)
    t = t.replace(" -- ", " – ").replace("--", "–")
    return re.sub(r"\s+", " ", t).strip()


def find_pdf(key):
    for d in PDF_DIRS:
        p = d / f"{key}.pdf"
        if p.exists():
            return p
    return None


def load_csv(path=CSV_PATH):
    path = Path(path)
    if not path.exists():
        return []
    with open(path, newline="", encoding="utf-8-sig") as fh:
        rows = list(csv.DictReader(fh))
    missing = [c for c in COLUMNS if rows and c not in rows[0]]
    if missing:
        raise SystemExit(f"{path} lacks columns {missing}; expected {COLUMNS}")
    return [{c: (r.get(c) or "") for c in COLUMNS} for r in rows]


def save_csv(rows, path=CSV_PATH, bom=False):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8-sig" if bom else "utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=COLUMNS, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def has_summary(row):
    return bool(row and row.get("summary_en", "").strip() and row.get("summary_ja", "").strip())


def en_sentences(text):
    return [s for s in re.sub(r"([.!?])\s+", r"\1\n", text.strip()).split("\n") if s.strip()]


def ja_sentences(text):
    return [s for s in text.split("。") if s.strip()]


def check(en, ja):
    problems = []
    sents = en_sentences(en)
    words = [len(s.split()) for s in sents]
    total_words = sum(words)
    max_words = max(words) if words else 0
    if len(sents) != SENTENCES:
        problems.append(f"summary_en has {len(sents)} sentences (need {SENTENCES})")
    if not EN_WORDS[0] <= total_words <= EN_WORDS[1]:
        problems.append(f"summary_en has {total_words} words (need {EN_WORDS[0]} to {EN_WORDS[1]})")
    if max_words > EN_SENT_WORDS:
        problems.append(f"summary_en longest sentence has {max_words} words (max {EN_SENT_WORDS})")
    if re.search(r"[—–]|--", en):
        problems.append("summary_en contains an em dash, en dash, or double hyphen")
    if re.search(r'\*\*|__|\n|"', en):
        problems.append("summary_en contains markdown, a line break, or a quotation mark")
    if re.search(r"\b(e\.g\.|i\.e\.|et al\.|vs\.|Fig\.|etc\.)", en):
        problems.append("summary_en contains an abbreviation with periods")
    if re.search(r"&(lt|gt|amp|quot|#\d+);", en + ja):
        problems.append("summary contains an HTML entity")
    js = ja_sentences(ja)
    lens = [len(s) + 1 for s in js]
    total_chars = len(ja)
    max_chars = max(lens) if lens else 0
    if len(js) != SENTENCES:
        problems.append(f"summary_ja has {len(js)} sentences (need {SENTENCES})")
    if not JA_CHARS[0] <= total_chars <= JA_CHARS[1]:
        problems.append(f"summary_ja has {total_chars} characters (need {JA_CHARS[0]} to {JA_CHARS[1]})")
    if max_chars > JA_SENT_CHARS:
        problems.append(f"summary_ja longest sentence has {max_chars} characters (max {JA_SENT_CHARS})")
    if re.search(r"[—–]|--", ja):
        problems.append("summary_ja contains an em dash, en dash, or double hyphen")
    if re.search(r"\*\*|__|\n", ja):
        problems.append("summary_ja contains markdown or a line break")
    if re.search(r"[　０-９Ａ-Ｚａ-ｚ〜～]", ja):
        problems.append("summary_ja contains a full-width space, full-width alphanumerics, or a tilde")
    if not ja.endswith("。"):
        problems.append("summary_ja does not end with 。")
    stats = {
        "en_sentences": len(sents), "en_words": total_words, "en_max_sentence_words": max_words,
        "ja_sentences": len(js), "ja_chars": total_chars, "ja_max_sentence_chars": max_chars,
    }
    return problems, stats


def normalize(text):
    return re.sub(r"\s+", " ", text).strip()


LATEX = [
    ("{\\&}", "&"), ("\\&", "&"),
    ('{\\"a}', "ä"), ('{\\"o}', "ö"), ('{\\"u}', "ü"), ('{\\"A}', "Ä"), ('{\\"O}', "Ö"), ('{\\"U}', "Ü"),
    ('\\"a', "ä"), ('\\"o', "ö"), ('\\"u', "ü"), ('\\"A', "Ä"), ('\\"O', "Ö"), ('\\"U', "Ü"),
    ("{\\ss}", "ß"), ("\\ss", "ß"),
    ("{\\'e}", "é"), ("\\'e", "é"), ("{\\'a}", "á"), ("\\'a", "á"), ("{\\`e}", "è"), ("{\\c{c}}", "ç"), ("\\c{c}", "ç"),
]


def delatex(text):
    for a, b in LATEX:
        text = text.replace(a, b)
    text = re.sub(r"[{}]", "", text)
    return re.sub(r"\s+", " ", text).strip()


def parse_bib(key):
    s = (BIB_DIR / f"{key}.bib").read_text()
    m = re.match(r"\s*@(\w+)\s*\{\s*([^,\s]+)\s*,", s)
    fields = {"_type": m.group(1).lower()}
    i = m.end()
    while True:
        fm = re.compile(r"\s*(\w+)\s*=\s*").match(s, i)
        if not fm:
            break
        name = fm.group(1).lower()
        j = fm.end()
        if s[j] == "{":
            depth, k = 0, j
            while True:
                if s[k] == "{":
                    depth += 1
                elif s[k] == "}":
                    depth -= 1
                    if depth == 0:
                        break
                k += 1
            val, i = s[j + 1:k], k + 1
        elif s[j] == '"':
            k = s.index('"', j + 1)
            val, i = s[j + 1:k], k + 1
        else:
            k = re.compile(r"[,}\n]").search(s, j).start()
            val, i = s[j:k], k
        fields[name] = re.sub(r"\s+", " ", val).strip()
        cm = re.compile(r"\s*,").match(s, i)
        if cm:
            i = cm.end()
    return fields


VENUE_OVERRIDES = {
    "CHI '20 Asian CHI Symposium 2020": "Asian CHI Symposium 2020",
    "CHI '23 Asian CHI Symposium 2023": "Asian CHI Symposium 2023",
}
BOOKTITLE_OVERRIDES = {
    "watanabe2022how": "IEEE Cybermatics 2022",
    "watanabe2023trackthinkcamera": "AIED 2023 Workshop",
}


def authors(field):
    names = []
    for a in field.split(" and "):
        a = delatex(a)
        if "," in a:
            last, first = [x.strip() for x in a.split(",", 1)]
            a = f"{first} {last}".strip()
        names.append(a)
    return "; ".join(names)


def venue(key, f):
    if "journal" in f:
        return delatex(f["journal"])
    if f["_type"] == "incollection":
        return delatex(f["booktitle"])
    if "booktitle" in f:
        if key in BOOKTITLE_OVERRIDES:
            return BOOKTITLE_OVERRIDES[key]
        series = f.get("series")
        if series:
            if series in VENUE_OVERRIDES:
                return VENUE_OVERRIDES[series]
            return re.sub(r"\s+", " ", re.sub(r"\s*'(\d\d)\b", r" 20\1", series)).strip()
        return delatex(f["booktitle"])
    if "eprint" in f:
        return f"arXiv:{f['eprint']}"
    return ""


def paper_type(f):
    if "journal" in f:
        return "journal"
    if f["_type"] == "incollection":
        return "book_chapter"
    if "booktitle" in f:
        return "conference"
    if "eprint" in f:
        return "preprint"
    return "other"


def pages(f):
    p = f.get("pages", "").replace("--", "–")
    return re.sub(r"(?<=\d)-(?=\d)", "–", p)


def bib_row(key):
    f = parse_bib(key)
    return {
        "id": key,
        "type": paper_type(f),
        "year": re.search(r"\d{4}", f["year"]).group(0),
        "status": "to_appear" if "to appear" in f["year"].lower() else "published",
        "title": bib_title(key),
        "authors": authors(f["author"]),
        "venue": venue(key, f),
        "pages": pages(f),
    }
