---
name: paper-summaries
description: shoya.io の論文一覧 local/papers.csv (bibキーごとに書誌情報と summary_en / summary_ja、英語・日本語とも8文) に、新しい論文のサマリを PDF 本文から「下書き → 敵対的レビュー → 修正 → 再検証 → CSV へ追記」の手順で追加・更新する。public/bibtex に bib を追加したとき、public/preprint や local/preprint に PDF を置いたとき、papers.csv や論文サマリ・要約の作成/追加/更新/修正に触れたとき、特定の論文のサマリを直したいと言われたときは、ユーザが「スキル」や「サマリ」と明示しなくても必ずこのスキルを使うこと。
---

# 論文サマリの作成と papers.csv の更新

## 前提

- 論文の正本は `public/bibtex/<key>.bib`。キー (例: `garg2021stress`) が行の id になる。
- PDF は `public/preprint/`, `local/preprint/`, `local/preprint_in_press/` のいずれかに `<key>.pdf` として置かれている。`local/` はグローバル gitignore で除外されているので、そこに置いた PDF と成果物はコミットされない。
- 成果物は `local/papers.csv` (UTF-8、1 行 1 論文)。カラムは `id, type, year, status, title, authors, venue, pages, summary_en, summary_ja`。書誌情報の列は bib から導出し (type は `journal` / `conference` / `book_chapter` / `preprint`、venue は論文誌名か `series` を展開した短い会議名)、サマリの列はこのスキルが書く。ユーザはこの CSV を直接編集して保守するので、既存行の内容と並び順は壊さない。
- 旧形式の `local/paper_summaries.json` はもう使わない。
- 分量の基準 (ユーザ承認済み): 英語 200〜250 語、日本語 600〜750 字、各 8 文、1 文は英語 40 語・日本語 110 字以内。構成は 背景 1・目的 1・手法 1〜2・実験デザイン 1〜2・数値結果 1〜2・示唆 1。詳細と模範例は `references/style-guide.md`。
- 作業ファイルは `local/paper_summaries_work/<YYYYMMDD>/` に置く (`text/`, `draft/`, `reviews/`, `final/`)。1 論文 1 JSON (`title`, `summary_en`, `summary_ja`) で進め、最後に CSV へ追記する。セッションの一時領域ではなくここに置くのは、途中で止まっても次のセッションで続きから再開できるようにするため。
- スクリプトは `python3 .claude/skills/paper-summaries/scripts/<name>.py` で実行する (pypdf が必要。`pdftotext` は入っていない)。
- テストなどで本番 CSV に触れたくないときは、`find_targets.py`, `extract_text.py`, `assemble.py` に `--csv <別のCSVパス>` を付ける。

## 手順

### 1. 対象を決める

```bash
python3 .claude/skills/paper-summaries/scripts/find_targets.py
```

CSV に行がない、またはサマリ列が空の bib キーと、PDF の場所が出る。ユーザが論文を指定したときは `--ids key1 key2` を付ける (既にサマリがあっても作り直し対象になる)。`missing_pdf` が出たら、PDF の配置は人間側の作業なので手を止めてユーザに依頼する。bib 自体がない論文は bib を先に用意してもらう。

### 2. 本文を抽出する

```bash
python3 .claude/skills/paper-summaries/scripts/extract_text.py --out local/paper_summaries_work/<date>/text [--ids ...]
```

`<--` 付きの警告 (本文が極端に少ない、タイトル語が冒頭にない) が出たら、そのテキストの先頭を見て、スキャン画像の PDF や別論文の PDF でないか確認する。別論文ならユーザに報告して止める。

### 3. 下書きを作る

`references/style-guide.md` (規則、模範例、用語表) を読んでから書く。

- 論文が 2 本以下: 抽出テキストを全文読み、自分で書く。
- 3 本以上: 論文ごとに 1 つのサブエージェント (Agent ツール、並列) に `references/prompts.md` の DRAFT を渡す。返ってきた JSON をオーケストレータが `draft/<key>.json` (`title`, `summary_en`, `summary_ja` のみ) に保存する。サブエージェントにファイルを書かせないのは、過去にヒアドキュメントで別論文のファイルや共有スクリプトを上書きされたため。

書いたら必ず検査する。

```bash
python3 .claude/skills/paper-summaries/scripts/check_limits.py local/paper_summaries_work/<date>/draft/*.json
```

範囲外があれば、違反内容を添えて書き直させる (最大 3 回)。数値や事実はそのままに、副次的な数値や修飾を削って縮める。文を水増しして伸ばさない。

### 4. 敵対的レビューにかける

論文ごとに、下書きを書いたのとは別のサブエージェントに `references/prompts.md` の REVIEW を渡す (並列可)。レビュー担当には論文全文を読ませ、指摘ごとに論文からの根拠の引用を返させる。結果の JSON は `reviews/<key>.review.json` に保存する。

この工程は省略しない。97 本で試したところ、下書きは数値そのものはほぼ正確だったが、統合モデルの結果を単一モダリティの結果として書く、4 クラス中 3 位の F1 を「最高」と書く、除外前の参加者数を書く、検証済みの項目を「未検証」と書く、といった誤りが 7 本に 1 本程度の割合で残っており、これらは論文を読み直す担当がいないと見つからない。レビュー担当は 1 本あたり平均 13 個の数値を照合し、全体で 200 件 (致命的 7・重大 12・軽微 181) を指摘した。

### 5. 修正する

指摘を鵜呑みにせず、1 件ずつ根拠の箇所を抽出テキストで確認 (Grep) してから適用する。282 件の修正のうち 2 件はレビュー側の誤りだったので、誤った指摘は却下して理由を記録する。訳語の変更を求める指摘は `style-guide.md` の用語表と照らし、既存行の表記に反するものは却下する。英語と日本語の一方を直したら他方も揃える。適用後に `check_limits.py` で再検査し、範囲外なら事実を変えずに整える。修正は自分で行ってよい。論文が多いときは `references/prompts.md` の FIX をサブエージェントに委任する。

### 6. 再検証する

critical または major の fact / consistency の指摘を適用した場合は、さらに別のサブエージェントに VERIFY を渡し、修正が新たな誤りを生んでいないか確認する。critical / major が残れば 5 に戻る (最大 2 周)。軽微な文体修正だけなら再検証は不要。

### 7. CSV に追記する

確定した内容を `final/<key>.json` に保存し、CSV へ反映する。

```bash
python3 .claude/skills/paper-summaries/scripts/assemble.py --final-dir local/paper_summaries_work/<date>/final
```

新しいキーは末尾に追記、既にある行はその場で更新される (書誌情報の列は bib から導出し直す)。それ以外の行と並び順には触れないので、ユーザが CSV に加えた編集は残る。出力される統計 (語数・字数の範囲) と警告 (分量違反、bib のない行、サマリ未作成のキー) を確認する。

オプション: bib を直した後に全行の書誌情報を引き直すなら `--refresh-bib` (手で直した venue などは上書きされるので、使う前にユーザに確認する)。id 順に並べ直すなら `--sort`。Excel で開くために BOM を付けるなら `--bom`。`series` のない会議論文の短い名前は `scripts/common.py` の `BOOKTITLE_OVERRIDES` に足す。

### 8. 報告する

論文ごとに、照合した数値の数、指摘の内訳 (critical / major / minor)、適用した修正の要点、却下した指摘、最終的な語数・字数を示す。実験を含まない論文はその旨と、結果の枠を何で埋めたかを書く。PDF とタイトルの不一致など、人間の判断が要るものは最後にまとめて挙げる。

## 判断の目安

- 1〜2 本: 手順 3 は自分で書き、4 と 6 だけサブエージェントに任せる。所要はレビュー 1 本あたり 3〜4 分。
- 3〜10 本: 3, 4, 6 を論文ごとに並列のサブエージェントで行う。
- 10 本以上でユーザがマルチエージェントのワークフローを明示的に求めた場合: `assets/workflow.js` を Workflow ツールで実行する (下書きから `final/<key>.json` の書き出しまでを 1 本ずつ流す)。args は `{"base": "<作業ディレクトリの絶対パス>", "papers": [{"id", "title", "lines", "hasDraft": false}]}`。終わったら手順 7 で CSV に追記する。それ以外は Agent ツールで並列化する。
- 途中で使用制限やエラーで止まったら、`final/` にあるものは完了扱いにし、残りだけを再投入する。作業ファイルがディスクにあるので最初からやり直す必要はない。

## ファイル構成

- `scripts/find_targets.py`: CSV にサマリのない bib キーと PDF の場所を列挙
- `scripts/extract_text.py`: pypdf で本文抽出 (ページ区切り付き、読み取り専用で保存)、タイトル照合の警告
- `scripts/check_limits.py`: 文数・語数・字数・記法の機械検査。`final/*.json` にも `local/papers.csv` にも使える (違反があれば終了コード 1)
- `scripts/assemble.py`: `final/*.json` を `local/papers.csv` に追記・更新
- `scripts/common.py`: bib の解析、CSV の読み書き、書誌情報列の導出 (venue の個別対応表もここ)
- `references/style-guide.md`: STYLE RULES、模範例 2 本、日本語の用語表、レビューで見つかった誤りの型
- `references/prompts.md`: DRAFT / REVIEW / FIX / VERIFY のプロンプト雛形
- `assets/workflow.js`: Workflow ツール用の一括処理スクリプト
