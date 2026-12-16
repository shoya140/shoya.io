# shoya.io

My portfolio and weblog using [Next.js](https://nextjs.org/)

## Getting Started

Compile and hot-reload this project

```
$ yarn dev
```

Run a web server with a production build

```
$ yarn build && yarn start
```

## Paper Summaries

`local/papers.csv` holds one row per publication: bibliographic data derived from `public/bibtex/<key>.bib` (`id, type, year, status, title, authors, venue, pages`) plus an English and a Japanese summary (`summary_en, summary_ja`, eight sentences each). The CSV is maintained by hand, and new rows are generated with the Claude Code skill in `.claude/skills/paper-summaries/`. Everything under `local/` is ignored by git.

To add a paper:

1. Put `<key>.bib` in `public/bibtex/` and `<key>.pdf` in `public/preprint/` (public) or `local/preprint/` (private).
2. Ask Claude Code in this repository to update the summaries. The skill triggers automatically on requests such as "papers.csv にサマリを追加して" or "garg2021stress のサマリを論文と突き合わせて直して". To invoke it explicitly, type `/paper-summaries`, optionally followed by instructions (for example `/paper-summaries bhatt2027xxx を追加して`).

The skill extracts the PDF text with pypdf, drafts both summaries, has a separate agent check every number and claim against the paper, applies the verified corrections, re-verifies when facts changed, and appends the row to `local/papers.csv` without touching existing rows or their order. It reports the numbers it verified, the issues found, and the final word and character counts for each paper. If a PDF is missing it stops and asks for the file.

Useful commands from the repository root:

```
$ python3 .claude/skills/paper-summaries/scripts/find_targets.py     # keys without a summary
$ python3 .claude/skills/paper-summaries/scripts/check_limits.py local/papers.csv
$ python3 .claude/skills/paper-summaries/scripts/assemble.py --final-dir <work>/final --refresh-bib --sort
```

`--refresh-bib` rebuilds the bibliographic columns of every row from the bib files (it overwrites manual edits to those columns), and `--sort` orders rows by key. The style rules, exemplars, and Japanese glossary used for the summaries are in `.claude/skills/paper-summaries/references/`.

## researchmap Sync

`scripts/researchmap/` keeps [researchmap](https://researchmap.jp/shoya) in line with this site. The site is the source of truth: `public/bibtex/*.bib` and the sections of `contents/publications.ja.md` for publications, the 職歴 tables of `contents/index.{ja,en}.md` for career, the 競争的資金・研究助成 table of `contents/index.ja.md` for research projects, and the bio paragraph for the profile.

```
$ yarn researchmap              # fetch researchmap through its public API, compare, and write import files and a report
$ yarn researchmap --offline    # same, reusing the last fetched data
$ yarn researchmap:dois         # find missing DOIs on Crossref; add --write to store them in the bib files
```

The outputs go to `local/researchmap/`:

* `import/all.jsonl` (and one file per achievement type) in researchmap's JSON import format. New records are inserted, matched records are updated by their researchmap ID, and nothing is deleted.
* `report.md` lists every addition and update, and the records that need a decision: preprint versions, records filed under a different achievement type, and records that exist only on researchmap.

To apply the changes, sign in to researchmap, open 設定 > 研究者・業績インポート, upload `import/all.jsonl`, run 整合性チェック without importing immediately, review the result, and then import. The script does not change the main affiliation in 基本情報, because researchmap requires private fields (所属区分, 職階) for it; edit it on the 基本情報 page.

How the publication sections map to researchmap is set in `scripts/researchmap/config.js`: 論文誌 and 国際会議の予稿 become 論文, 書籍 (分担著) becomes 書籍等出版物 (分担執筆), and その他 (査読なし) and 国内会議の予稿 become MISC. The career tables show years only; to send exact months to researchmap, add them to `careerDates` in the same file. The grant table does not show project titles, so each row also needs an entry in `scripts/researchmap/grants.js`, keyed by the link of the row; rows without an entry are listed in the report.

## Archived Repositories

* [shoya140/v4.shoya.io](https://github.com/shoya140/v4.shoya.io): Hugo implementation
* [shoya140/v3.shoya.io](https://github.com/shoya140/v3.shoya.io): Jekyll implementation
* [shoya140/mrk1869.com](https://github.com/shoya140/mrk1869.com): Jekyll implementation