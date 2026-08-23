# サマリのスタイルガイド

成果物は `local/papers.csv` の `summary_en` / `summary_ja` 列。作業中は 1 論文 1 JSON (`title`, `summary_en`, `summary_ja`) で扱い、title は bib ファイルの title をそのまま使う (追記スクリプトが bib の値で上書きする)。以下の規則はサブエージェントへのプロンプトにそのまま貼って使えるよう英語で書いてある。2本とも同じ規則を 97 本すべてに適用済みなので、新しい論文もこれに合わせると既存エントリと揃う。

## STYLE RULES (paste into prompts verbatim)

```
STYLE RULES (these are the rules the summaries must obey)

Structure, 8 sentences each, in this order: background or problem (1), purpose or contribution of the paper (1), method or system (1 to 2), experimental design: participants, conditions, tasks, measures, evaluation protocol (1 to 2), key numerical results: the headline result plus a few supporting numbers, usually three or four at most, chosen for importance rather than completeness (1 to 2), implications, applications, or limitations stated by the authors (1). Compress comparisons, for example: the best of four CNNs, MobileNetV2, reached an F1 of 0.923. Papers without an experiment (position papers, lab descriptions, book chapters, reviews, demos, system descriptions) fill the experiment and result slots with concrete substitutes: scope and number of papers reviewed, components of the proposed framework or lab, described prototypes, case studies, stated goals, or preliminary observations.

Hard limits (checked automatically):
- summary_en: exactly 8 sentences, 200 to 250 words in total, no sentence longer than 40 words.
- summary_ja: exactly 8 sentences, 600 to 750 characters in total (every character including punctuation counts), no sentence longer than 110 characters.
An English sentence ends with a period; a Japanese sentence ends with the ideographic full stop. Do not use abbreviations that contain periods: write "for example" not "e.g.", "and colleagues" not "et al.", "versus" not "vs.", "Figure" not "Fig.". Decimal numbers such as 0.895 are fine. Do not use quotation marks in either summary.

English style: third person, objective. Past tense for what the authors did, present tense for general claims. The paper is called "this paper" or "this study", except for a chapter of an edited book, which is called "this chapter" consistently throughout. No em dashes, en dashes, or double hyphens anywhere (use commas, colons, or parentheses). No markdown, no bold, no bullet points, no line breaks. Plain ASCII apostrophes.

Japanese style: だ・である調. The paper is called 本論文 or 本研究, except for a chapter of an edited book, which is called 本章 consistently throughout (never mixing 本章 with 本論文 in the same summary). It does not have to be the subject of the second sentence; placing it later in a sentence is often more natural. Half-width digits and Latin letters. Enumerate with ・ (中黒), also inside parentheses, for example 参加者21名 (男性20名・女性1名・平均21.9歳). Parentheses are half-width with one space before the opening parenthesis and one space after the closing parenthesis unless punctuation follows. Express ranges with から (85%から99%), never with dashes or tildes. Keep model names, dataset names, device names, and metric names in English when the paper uses English (MobileNetV2, F1スコア, Empatica E4, Tobii, OpenFace). Translate ordinary technical terms into Japanese (交差検証, 決定木, 視線計測, 特徴量). Self-report labeling in a machine learning context is アノテーション, not 注釈. No line breaks, no markdown.

Consistency: summary_ja is not a literal translation, but it must present the same facts and the same numbers as summary_en, in the same order. Every number in either summary must appear in the paper. Never add facts, numbers, or interpretations that are not in the paper.
```

## 分量をそろえる考え方

元論文の長さ (2 ページのポスターから 36 ページの書籍章まで) によらず同じ分量にするために、文数だけでなく「1 文あたりの上限」と「数値は最重要の 3〜4 個まで」を課している。これがないとジャーナル論文だけ 1 文が 60 語を超えて読みにくくなる。短い論文では手法や実験設定をやや丁寧に書いて同じ分量にし、文を水増ししない。実験のない論文は、レビュー対象の文献数・提案フレームワークの構成要素・試作システムの機能など具体的な内容で結果の枠を埋める。

## 模範例

### 例 1 (短い会議論文: ishimaru2014blink)

summary_en:

Head-mounted sensors were long considered too obtrusive for everyday activity recognition, but Google Glass made all-day wearable sensing realistic. This paper investigates whether eye blink frequency captured by the infrared proximity sensor built into Google Glass, combined with head motion from its accelerometer, can distinguish high-level activities that involve cognitive as well as physical components. Blinks are detected as peaks in the proximity signal with a sliding window and a per-user threshold, and each 60-second window yields three blink features (mean frequency and the centers of mass of a blink-frequency histogram) plus the accelerometer variance. Eight male participants performed five activities (watching a video, reading, solving math problems, sawing cardboard, and talking) for five minutes each while wearing Glass with its display off, and video recordings served as ground truth. Blink detection reached an average accuracy of 93% (85% to 99% across participants) against manually labeled blinks. A user-dependent J48 decision tree evaluated with 10-fold cross-validation achieved 67% activity recognition accuracy with blink features alone, 63% with head motion alone, and 82% when the two were fused. Blink patterns separated talking and watching well, while head motion helped disambiguate reading, solving, and sawing, and extending recordings to ten minutes improved accuracy by a further 7 to 9 points. The results show that even a simple, non-dedicated blink sensor on commercial eyewear carries useful information about user activity and can complement conventional sound, vision, and motion sensing.

summary_ja:

頭部装着型センサは日常生活での行動認識には煩わしすぎると考えられてきたが、Google Glassの登場により終日装着するウェアラブルセンシングが現実的になった。本論文は、Google Glassに内蔵された赤外線近接センサから得られる瞬目頻度と、加速度センサから得られる頭部の動きを組み合わせることで、認知的要素を含む高次の行動を識別できるかを検証した。近接センサ信号のピークをスライディングウィンドウとユーザごとの閾値で検出して瞬目とし、60秒窓ごとに平均瞬目頻度と瞬目頻度ヒストグラムの重心 (x, y) の3特徴量、および加速度の分散を算出した。男性8名がディスプレイをオフにしたGlassを装着し、動画視聴・読書・数学の問題解答・段ボールののこぎり切り・会話の5種類の行動を各5分間行い、同時に撮影した映像を正解データとした。瞬目検出は手動ラベルに対して平均93% (参加者ごとに85%から99%) の精度を達成した。ユーザ依存のJ48決定木を10分割交差検証で評価した結果、行動認識精度は瞬目特徴のみで67%、頭部動作のみで63%、両者を統合すると82%に達した。瞬目パターンは会話と動画視聴の識別に有効で、頭部動作は読書・問題解答・のこぎり切りの区別に寄与し、記録時間を10分に延ばすとさらに7から9ポイント精度が向上した。市販アイウェアに搭載された専用ではない簡易な瞬目センサでもユーザの行動に関する有用な情報が得られ、音・映像・動きといった従来のセンシングを補完しうることが示された。

### 例 2 (長いジャーナル論文を同じ分量に圧縮: watanabe2023engauge)

summary_en:

Engagement strongly shapes learning, yet the shift to online meetings during the COVID-19 pandemic removed many of the nonverbal cues that teachers and facilitators rely on. This study proposes estimating the engagement level of online meeting participants using only the built-in web camera and nonverbal facial information, with no audio recorded for privacy reasons. Ground truth came from role acting rather than self-reports: in three-person Google Meet sessions, participants rotated through high (answering questions), middle (moderating and taking notes), and low (reading a paper while listening) engagement roles. Data from 24 participants yielded about 265,000 face images, on which a feature-based baseline (OpenFace landmarks with Random Forest) and four transfer-learned CNNs were compared. The feature-based approach reached an F1 score of only 0.467, whereas MobileNetV2 was the best CNN with an F1 of 0.923 in leave-one-group-out and 0.895 in leave-one-participant-out cross-validation, exceeding previous work. Grad-CAM visualizations showed that the mouth region was especially informative for distinguishing engagement levels. The model powers EnGauge, an application showing a 0 to 100 engagement gauge, and a pilot study with three participants revealed synchronized engagement rises between interacting pairs and a match between engagement ranking and the number of ideas generated. The work shows that role-acting data collection yields clean and balanced labels and that a lightweight CPU-runnable model can support real-time engagement feedback, while in-the-wild behaviors and cultural diversity remain open challenges.

summary_ja:

エンゲージメントは学習効果を左右する重要な要因だが、COVID-19禍でオンライン会議へ移行したことで、教師や進行役が頼りにしてきた非言語的な手がかりの多くが失われた。本研究は、プライバシーに配慮して音声を記録せず、PC内蔵のWebカメラから得られる顔の非言語情報のみでオンライン会議参加者のエンゲージメント水準を推定する手法を提案した。正解ラベルは自己申告ではなくロールアクティングで収集し、Google Meet上の3人1組のセッションで高 (質問に答える)・中 (司会とメモ取り)・低 (会話を聞きながら論文を読む) の役割を参加者が順に担当した。24名から得た約26.5万枚の顔画像を用い、OpenFaceの顔特徴点とRandom Forestによる特徴量ベース手法と、転移学習した4種類のCNNを比較した。特徴量ベース手法のF1スコアは0.467にとどまった一方、MobileNetV2はグループ単位の交差検証で0.923、参加者単位の交差検証で0.895と最も高く、従来研究を上回った。Grad-CAMによる可視化から、エンゲージメントの識別には口周辺の情報が特に重要であることが示された。このモデルを0から100のゲージで表示するアプリケーションEnGaugeに実装し、3名によるパイロット実験では対話する2者間でエンゲージメントが同期して上昇し、その高さの順位が発想数の順位と一致した。ロールアクティングによるデータ収集が均衡の取れたラベルをもたらし、CPUで動作する軽量モデルで即時のフィードバックが可能なことを示す一方、実環境での振る舞いや文化差への対応は今後の課題である。

## 用語表 (日本語)

既存エントリで多数派の訳語。新しいサマリもこれに合わせ、レビュー担当がこれと異なる訳語を提案してきた場合は、既存エントリとの整合を理由に却下する。

| 英語 | 日本語 |
|---|---|
| participants | 参加者 (被験者は使わない) |
| leave-one-participant-out cross-validation | 参加者単位の交差検証 (略称を添えるなら 参加者単位の交差検証 (LOPO)) |
| leave-one-group-out cross-validation | グループ単位の交差検証 |
| user-dependent / user-independent | ユーザ依存 / ユーザ非依存 (ユーザー ではなく ユーザ) |
| k-fold cross-validation | k分割交差検証 |
| accuracy / precision / recall / F1 score | 精度 / 適合率 / 再現率 / F1スコア |
| ground truth | 正解データ (ラベルそのものを指すなら 正解ラベル) |
| feature | 特徴量 |
| annotation (self-labeling) | アノテーション |
| self-report | 自己申告 |
| eye tracking / eye tracker | 視線計測 / 視線計測装置 |
| gaze | 視線 |
| fixation / saccade | 注視 (固視) / サッカード |
| webcam | Webカメラ |
| electrodermal activity | 皮膚電気活動 (EDA) |
| electrooculography | 眼電位 (EOG) |
| cognitive load / workload | 認知負荷 |
| engagement | エンゲージメント |
| self-confidence | 自信 |
| deep learning / machine learning | 深層学習 / 機械学習 |
| Random Forest, SVM, LSTM, CNN, XGBoost | 英語のまま (ランダムフォレスト とは書かない) |
| k-nearest neighbor / decision tree / linear discriminant analysis | k近傍法 / 決定木 / 線形判別分析 |
| recurrent neural network | 再帰型ニューラルネットワーク |
| smart glasses / smart eyewear | スマートグラス / スマートアイウェア (論文の語に従う) |
| reading / reading comprehension | 読書 / 読解 |
| online lecture | オンライン講義 |

## レビューで実際に見つかった誤りの型

97 本を敵対的レビューにかけた結果、下書きは数値そのものはほぼ正確だった一方、次の型の誤りが繰り返し出た。下書きを書くときも、レビューを読むときも、まずこの型を疑う。

- 結果の帰属違い: 統合モデルの数値を単一モダリティの結果として書く、ベースラインの数値を提案手法のものとして書く。目視では気づけないので、レビュー担当に表と本文の両方で帰属を確認させる。
- 「最高」の誇張: 4 クラス中 3 位の F1 を「最高」と書く。順位の形容詞は表で裏を取る。
- 参加者数: 募集人数と、除外後の解析人数の取り違え (要旨だけに出る数字を信用しない)。
- 検証済みの項目を「未検証」と書く: 補足分析の節を読み落として限界として挙げる。
- 条件の混同: 介入なし条件にも介入があったように読める書き方、実施順が固定だった事実の欠落。
- 日本語の範囲表現: 「35.52%から41.16%に低下した」は上昇と読める。「35.52%から41.16%の範囲に低下した」と書く。
- 日英の不一致: 片方にだけある数値・条件・比較 (対面授業との比較など)。日本語は英語の事実と順序を揃える。
- 装着型でないものを装着型と書く (Web カメラ)、出典の取り違え (医学研究と関連研究)。
- 書籍の章で 本章 と 本論文 が混在する。
