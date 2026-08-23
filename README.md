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

## Archived Repositories

* [shoya140/v4.shoya.io](https://github.com/shoya140/v4.shoya.io): Hugo implementation
* [shoya140/v3.shoya.io](https://github.com/shoya140/v3.shoya.io): Jekyll implementation
* [shoya140/mrk1869.com](https://github.com/shoya140/mrk1869.com): Jekyll implementation