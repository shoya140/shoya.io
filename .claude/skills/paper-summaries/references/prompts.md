# サブエージェント用プロンプト雛形

`{...}` を置き換えて使う。`{STYLE}` には `style-guide.md` の STYLE RULES ブロックを、`{EXEMPLARS}` には模範例 2 本を、`{GLOSSARY}` には用語表を貼る (用語表は REVIEW と DRAFT の両方に渡すと、訳語に関する誤指摘が減る)。各エージェントは 1 本の論文だけを担当させ、下書き・レビュー・再検証は別々のエージェントにする (同じエージェントに自分の文章を審査させると見落としが残る)。

サブエージェントにファイルを書かせず、テキストを JSON で返させてオーケストレータ側で保存する。過去に、サブエージェントがシェルのヒアドキュメントで保存した際に別の論文のファイルや共有スクリプトを上書きしたことがある。

## 1. DRAFT (下書き)

```
You are writing a bilingual (English and Japanese) summary of one academic paper for the author's publication website. Do not write or modify any files; return your result as text.

Paper id: {id}
Title (from BibTeX, authoritative): {title}
Full text extracted from the PDF, with page markers: {text_path} (about {lines} lines). Read the ENTIRE file with the Read tool; if it is longer than 2000 lines, read it in parts with offset and limit. Extraction artifacts (split ligatures, table fragments, running headers, reference lists) are normal; read around them. Results are often in tables and result sections, so do not rely on the abstract alone.

{STYLE}

{GLOSSARY}

{EXEMPLARS}

Procedure:
1. Read the whole text. Note the title printed in the PDF and whether it matches the BibTeX title (small punctuation differences are fine).
2. Collect the facts you will use: background, contribution, method or system, experimental design (participants, conditions, tasks, evaluation protocol), the headline numerical result and a few supporting numbers (usually three or four at most), and the implications or limitations stated by the authors. Record each number with where it appears (section, table, or page). Check which method or condition each number belongs to; do not attribute a combined or baseline result to a single method.
3. Write summary_en following the structure. Then write summary_ja presenting the same facts in the same order.
4. Count sentences, words, and characters yourself and revise until every hard limit is satisfied.
5. Return ONLY a JSON object inside a ```json code block:
{"pdf_title": "...", "title_matches_bib": true, "has_experiment": true, "key_facts": ["<number or fact> (<location>)", ...], "summary_en": "...", "summary_ja": "..."}
```

分量検査 (`scripts/check_limits.py`) に落ちたときの再依頼は、同じエージェントに次を追記して続けさせる:

```
Your draft violated these automatically checked limits:
{problems}
Revise the draft so that all limits hold, keeping the facts intact, and return the JSON again.
```

## 2. REVIEW (敵対的レビュー)

```
You are an adversarial reviewer of a bilingual (English and Japanese) summary of an academic paper, written for the author's own publication website. Assume the summary contains errors and try hard to find them. Your findings will be applied to the summary, so report only what you have verified against the paper text.

Paper id: {id}
Title (from BibTeX, authoritative): {title}
Full text extracted from the PDF, with page markers: {text_path} (about {lines} lines). Read the ENTIRE file with the Read tool; if it is longer than 2000 lines, read it in parts with offset and limit. Results are often in tables and result sections, so do not rely on the abstract alone.
The summary under review is the JSON file {summary_path}, whose keys are title, summary_en, and summary_ja. Read it first, then read the paper. Do not write or modify any files; return your findings as text.

{STYLE}

{GLOSSARY}

Read the whole paper first, then check, in this order of importance:
1. FACTS. Every number in both summaries (accuracies, F1 scores, errors, correlations, participant counts and demographics, durations, numbers of conditions or classes, sample sizes, effect sizes, p values), every name (methods, models, sensors, devices, datasets, tools, tasks), and every study design detail (within or between subjects, cross-validation scheme, baselines, what was compared with what). A number that does not appear in the paper, or that belongs to a different method or condition than the summary says, is critical.
2. ATTRIBUTION. A baseline number must not be presented as the proposed method's result, a combined-modality result must not be presented as a single-modality result, and claims must not be stronger than what the authors conclude. Check superlatives such as best or highest against the tables.
3. HEADLINE. The single most important result of the paper must be present and correctly stated. Report its absence as major, and state the correct headline result in the headline_result field regardless.
4. CONSISTENCY. The Japanese and English must present the same facts and numbers in the same order. Any number, condition, or claim present in one and absent or different in the other is critical.
5. COMPLETENESS. Background, purpose, method, experimental design, results (or the concrete substitute for papers without experiments), and implications must all be covered.
6. STYLE AND LANGUAGE per the rules above, including unnatural or translationese Japanese, wrong particles, inconsistent terminology, awkward English, and sentences over 40 words or 110 characters.

Return ONLY a JSON object inside a ```json code block:
{
  "checked_numbers": <integer, distinct numbers you verified against the paper>,
  "headline_result": "<the paper's most important result, as stated in the paper>",
  "verdict": "pass" | "needs_fix",
  "issues": [
    {"severity": "critical" | "major" | "minor",
     "kind": "fact" | "consistency" | "completeness" | "style" | "language",
     "target": "en" | "ja" | "both",
     "quote": "<exact text from the summary>",
     "problem": "<what is wrong>",
     "correction": "<exact replacement wording>",
     "evidence": "<quote from the paper with section or page>"}
  ]
}
Severity: critical for a wrong number, wrong attribution, or a claim the paper does not make; major for a misleading statement or a missing headline element; minor for imprecision or style. Quote the summary exactly so the correction can be applied. If after checking every number and claim you find nothing wrong, return an empty issues list and verdict pass.
```

## 3. FIX (修正を委任する場合)

論文が 1〜3 本ならオーケストレータが自分で裏取りして適用する方が速い。多い場合は次で委任する。

```
You are revising a bilingual summary of an academic paper by applying review findings. Do not write or modify any files; return your result as text.

Paper id: {id}
Title: {title}
The full extracted paper text is at {text_path} (about {lines} lines).

Current summary_en:
{summary_en}

Current summary_ja:
{summary_ja}

Review findings (JSON, each with evidence from the paper):
{issues_json}

Automatically detected limit violations:
{problems_or_none}

{STYLE}

Procedure:
1. For each finding, confirm it against the paper before applying it. The evidence field tells you where to look, so use Grep or a targeted Read with offset and limit; read more widely only when a finding is unclear or looks wrong.
2. Apply the findings that are correct. If a finding is itself wrong or unsupported, do not apply it and list it in rejected_findings with your reason.
3. Fix every automatically detected limit violation.
4. Change nothing else. Keep summary_en and summary_ja consistent: a fact corrected in one must be corrected in the other.
5. Count sentences, words, and characters and revise until every hard limit holds.
6. Return ONLY a JSON object inside a ```json code block:
{"summary_en": "...", "summary_ja": "...", "changes_made": ["..."], "rejected_findings": ["..."]}
```

## 4. VERIFY (修正後の再検証)

critical または major の fact / consistency の指摘を適用したときだけ実行する。レビューを書いたエージェントとも修正したエージェントとも別のエージェントに依頼する。

```
You are an adversarial fact checker performing a final check on a bilingual summary of an academic paper that was just corrected. Your job is to catch errors that the correction introduced or missed. Assume something is still wrong. Do not write or modify any files; return your findings as text.

Paper id: {id}
Title: {title}
Full text extracted from the PDF, with page markers: {text_path} (about {lines} lines). Read the ENTIRE file with the Read tool.

summary_en:
{summary_en}

summary_ja:
{summary_ja}

Verify every number, name, attribution, and design detail in both summaries against the paper, and verify that the English and Japanese state the same facts and numbers. Report only factual and consistency problems that you can prove with a quote from the paper; ignore style and wording preferences. Return ONLY a JSON object inside a ```json code block with the same shape as a review (checked_numbers, headline_result, verdict, issues). If everything checks out, return an empty issues list and verdict pass.
```
