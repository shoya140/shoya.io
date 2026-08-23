export const meta = {
  name: 'paper-summaries',
  description: 'Draft, adversarially review, fix, verify, and persist bilingual paper summaries',
  phases: [
    { title: 'Draft', detail: 'one agent per paper reads the full text and writes EN/JA summaries' },
    { title: 'Review', detail: 'an independent agent checks every number and claim against the paper' },
    { title: 'Fix', detail: 'apply verified findings and repair limit violations' },
    { title: 'Verify', detail: 'second adversarial fact check after factual corrections' },
    { title: 'Write', detail: 'persist final/<id>.json per paper' },
  ],
}

// args: { base: '<absolute work dir containing text/ draft/ final/>', papers: [{ id, title, lines, hasDraft }] }
// hasDraft: true means draft/<id>.json already exists on disk and drafting is skipped.
const BASE = args.base
const papers = args.papers

const STYLE = `STYLE RULES (these are the rules the summaries must obey)

Structure, 8 sentences each, in this order: background or problem (1), purpose or contribution of the paper (1), method or system (1 to 2), experimental design: participants, conditions, tasks, measures, evaluation protocol (1 to 2), key numerical results: the headline result plus a few supporting numbers, usually three or four at most, chosen for importance rather than completeness (1 to 2), implications, applications, or limitations stated by the authors (1). Compress comparisons, for example: the best of four CNNs, MobileNetV2, reached an F1 of 0.923. Papers without an experiment (position papers, lab descriptions, book chapters, reviews, demos, system descriptions) fill the experiment and result slots with concrete substitutes: scope and number of papers reviewed, components of the proposed framework or lab, described prototypes, case studies, stated goals, or preliminary observations.

Hard limits (checked automatically):
- summary_en: exactly 8 sentences, 200 to 250 words in total, no sentence longer than 40 words.
- summary_ja: exactly 8 sentences, 600 to 750 characters in total (every character including punctuation counts), no sentence longer than 110 characters.
An English sentence ends with a period; a Japanese sentence ends with the ideographic full stop. Do not use abbreviations that contain periods: write "for example" not "e.g.", "and colleagues" not "et al.", "versus" not "vs.", "Figure" not "Fig.". Decimal numbers such as 0.895 are fine. Do not use quotation marks in either summary.

English style: third person, objective. Past tense for what the authors did, present tense for general claims. The paper is called "this paper" or "this study", except for a chapter of an edited book, which is called "this chapter" consistently throughout. No em dashes, en dashes, or double hyphens anywhere (use commas, colons, or parentheses). No markdown, no bold, no bullet points, no line breaks. Plain ASCII apostrophes.

Japanese style: だ・である調. The paper is called 本論文 or 本研究, except for a chapter of an edited book, which is called 本章 consistently throughout (never mixing 本章 with 本論文 in the same summary). It does not have to be the subject of the second sentence; placing it later in a sentence is often more natural. Half-width digits and Latin letters. Enumerate with ・ (中黒), also inside parentheses, for example 参加者21名 (男性20名・女性1名・平均21.9歳). Parentheses are half-width with one space before the opening parenthesis and one space after the closing parenthesis unless punctuation follows. Express ranges with から (85%から99%), never with dashes or tildes. Keep model names, dataset names, device names, and metric names in English when the paper uses English (MobileNetV2, F1スコア, Empatica E4, Tobii, OpenFace). Translate ordinary technical terms into Japanese (交差検証, 決定木, 視線計測, 特徴量). Self-report labeling in a machine learning context is アノテーション, not 注釈. No line breaks, no markdown.

Consistency: summary_ja is not a literal translation, but it must present the same facts and the same numbers as summary_en, in the same order. Every number in either summary must appear in the paper. Never add facts, numbers, or interpretations that are not in the paper.`

const EXEMPLARS = `EXEMPLAR 1 (target length and tone; this is a different paper)
summary_en: Head-mounted sensors were long considered too obtrusive for everyday activity recognition, but Google Glass made all-day wearable sensing realistic. This paper investigates whether eye blink frequency captured by the infrared proximity sensor built into Google Glass, combined with head motion from its accelerometer, can distinguish high-level activities that involve cognitive as well as physical components. Blinks are detected as peaks in the proximity signal with a sliding window and a per-user threshold, and each 60-second window yields three blink features (mean frequency and the centers of mass of a blink-frequency histogram) plus the accelerometer variance. Eight male participants performed five activities (watching a video, reading, solving math problems, sawing cardboard, and talking) for five minutes each while wearing Glass with its display off, and video recordings served as ground truth. Blink detection reached an average accuracy of 93% (85% to 99% across participants) against manually labeled blinks. A user-dependent J48 decision tree evaluated with 10-fold cross-validation achieved 67% activity recognition accuracy with blink features alone, 63% with head motion alone, and 82% when the two were fused. Blink patterns separated talking and watching well, while head motion helped disambiguate reading, solving, and sawing, and extending recordings to ten minutes improved accuracy by a further 7 to 9 points. The results show that even a simple, non-dedicated blink sensor on commercial eyewear carries useful information about user activity and can complement conventional sound, vision, and motion sensing.
summary_ja: 頭部装着型センサは日常生活での行動認識には煩わしすぎると考えられてきたが、Google Glassの登場により終日装着するウェアラブルセンシングが現実的になった。本論文は、Google Glassに内蔵された赤外線近接センサから得られる瞬目頻度と、加速度センサから得られる頭部の動きを組み合わせることで、認知的要素を含む高次の行動を識別できるかを検証した。近接センサ信号のピークをスライディングウィンドウとユーザごとの閾値で検出して瞬目とし、60秒窓ごとに平均瞬目頻度と瞬目頻度ヒストグラムの重心 (x, y) の3特徴量、および加速度の分散を算出した。男性8名がディスプレイをオフにしたGlassを装着し、動画視聴・読書・数学の問題解答・段ボールののこぎり切り・会話の5種類の行動を各5分間行い、同時に撮影した映像を正解データとした。瞬目検出は手動ラベルに対して平均93% (参加者ごとに85%から99%) の精度を達成した。ユーザ依存のJ48決定木を10分割交差検証で評価した結果、行動認識精度は瞬目特徴のみで67%、頭部動作のみで63%、両者を統合すると82%に達した。瞬目パターンは会話と動画視聴の識別に有効で、頭部動作は読書・問題解答・のこぎり切りの区別に寄与し、記録時間を10分に延ばすとさらに7から9ポイント精度が向上した。市販アイウェアに搭載された専用ではない簡易な瞬目センサでもユーザの行動に関する有用な情報が得られ、音・映像・動きといった従来のセンシングを補完しうることが示された。

EXEMPLAR 2 (a long journal paper compressed to the same length; this is a different paper)
summary_en: Engagement strongly shapes learning, yet the shift to online meetings during the COVID-19 pandemic removed many of the nonverbal cues that teachers and facilitators rely on. This study proposes estimating the engagement level of online meeting participants using only the built-in web camera and nonverbal facial information, with no audio recorded for privacy reasons. Ground truth came from role acting rather than self-reports: in three-person Google Meet sessions, participants rotated through high (answering questions), middle (moderating and taking notes), and low (reading a paper while listening) engagement roles. Data from 24 participants yielded about 265,000 face images, on which a feature-based baseline (OpenFace landmarks with Random Forest) and four transfer-learned CNNs were compared. The feature-based approach reached an F1 score of only 0.467, whereas MobileNetV2 was the best CNN with an F1 of 0.923 in leave-one-group-out and 0.895 in leave-one-participant-out cross-validation, exceeding previous work. Grad-CAM visualizations showed that the mouth region was especially informative for distinguishing engagement levels. The model powers EnGauge, an application showing a 0 to 100 engagement gauge, and a pilot study with three participants revealed synchronized engagement rises between interacting pairs and a match between engagement ranking and the number of ideas generated. The work shows that role-acting data collection yields clean and balanced labels and that a lightweight CPU-runnable model can support real-time engagement feedback, while in-the-wild behaviors and cultural diversity remain open challenges.
summary_ja: エンゲージメントは学習効果を左右する重要な要因だが、COVID-19禍でオンライン会議へ移行したことで、教師や進行役が頼りにしてきた非言語的な手がかりの多くが失われた。本研究は、プライバシーに配慮して音声を記録せず、PC内蔵のWebカメラから得られる顔の非言語情報のみでオンライン会議参加者のエンゲージメント水準を推定する手法を提案した。正解ラベルは自己申告ではなくロールアクティングで収集し、Google Meet上の3人1組のセッションで高 (質問に答える)・中 (司会とメモ取り)・低 (会話を聞きながら論文を読む) の役割を参加者が順に担当した。24名から得た約26.5万枚の顔画像を用い、OpenFaceの顔特徴点とRandom Forestによる特徴量ベース手法と、転移学習した4種類のCNNを比較した。特徴量ベース手法のF1スコアは0.467にとどまった一方、MobileNetV2はグループ単位の交差検証で0.923、参加者単位の交差検証で0.895と最も高く、従来研究を上回った。Grad-CAMによる可視化から、エンゲージメントの識別には口周辺の情報が特に重要であることが示された。このモデルを0から100のゲージで表示するアプリケーションEnGaugeに実装し、3名によるパイロット実験では対話する2者間でエンゲージメントが同期して上昇し、その高さの順位が発想数の順位と一致した。ロールアクティングによるデータ収集が均衡の取れたラベルをもたらし、CPUで動作する軽量モデルで即時のフィードバックが可能なことを示す一方、実環境での振る舞いや文化差への対応は今後の課題である。`

const DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    pdf_title: { type: 'string' },
    title_matches_bib: { type: 'boolean' },
    has_experiment: { type: 'boolean' },
    key_facts: { type: 'array', items: { type: 'string' } },
    summary_en: { type: 'string' },
    summary_ja: { type: 'string' },
  },
  required: ['pdf_title', 'title_matches_bib', 'has_experiment', 'key_facts', 'summary_en', 'summary_ja'],
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    checked_numbers: { type: 'integer' },
    headline_result: { type: 'string' },
    current_en: { type: 'string', description: 'summary_en copied verbatim from the file under review (only when the summary was read from a file)' },
    current_ja: { type: 'string', description: 'summary_ja copied verbatim from the file under review (only when the summary was read from a file)' },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['critical', 'major', 'minor'] },
          kind: { type: 'string', enum: ['fact', 'consistency', 'completeness', 'style', 'language'] },
          target: { type: 'string', enum: ['en', 'ja', 'both'] },
          quote: { type: 'string' },
          problem: { type: 'string' },
          correction: { type: 'string' },
          evidence: { type: 'string' },
        },
        required: ['severity', 'kind', 'target', 'quote', 'problem', 'correction'],
      },
    },
    verdict: { type: 'string', enum: ['pass', 'needs_fix'] },
  },
  required: ['issues', 'verdict', 'checked_numbers', 'headline_result'],
}

const FIX_SCHEMA = {
  type: 'object',
  properties: {
    summary_en: { type: 'string' },
    summary_ja: { type: 'string' },
    changes_made: { type: 'array', items: { type: 'string' } },
    rejected_findings: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary_en', 'summary_ja', 'changes_made', 'rejected_findings'],
}

const WRITE_SCHEMA = {
  type: 'object',
  properties: { written: { type: 'boolean' }, path: { type: 'string' } },
  required: ['written', 'path'],
}

function enSentences(s) {
  return s.trim().replace(/([.!?])\s+/g, '$1\n').split('\n').filter(x => x.trim())
}

function check(en, ja) {
  const p = []
  en = en || ''
  ja = ja || ''
  const sents = enSentences(en)
  const words = sents.map(x => x.split(/\s+/).filter(Boolean).length)
  const totalWords = words.reduce((a, b) => a + b, 0)
  const maxWords = words.length ? Math.max(...words) : 0
  if (sents.length !== 8) p.push('summary_en has ' + sents.length + ' sentences (need exactly 8)')
  if (totalWords < 200 || totalWords > 250) p.push('summary_en has ' + totalWords + ' words (need 200 to 250)')
  if (maxWords > 40) p.push('summary_en longest sentence has ' + maxWords + ' words (max 40)')
  if (/[—–]|--/.test(en)) p.push('summary_en contains an em dash, en dash, or double hyphen')
  if (/\*\*|__|\n|"/.test(en)) p.push('summary_en contains markdown, a line break, or a quotation mark')
  if (/\b(e\.g\.|i\.e\.|et al\.|vs\.|Fig\.|etc\.)/.test(en)) p.push('summary_en contains an abbreviation with periods')
  const js = ja.split('。').filter(x => x.trim())
  const lens = js.map(x => Array.from(x).length + 1)
  const totalChars = Array.from(ja).length
  const maxChars = lens.length ? Math.max(...lens) : 0
  if (js.length !== 8) p.push('summary_ja has ' + js.length + ' sentences (need exactly 8)')
  if (totalChars < 600 || totalChars > 750) p.push('summary_ja has ' + totalChars + ' characters (need 600 to 750)')
  if (maxChars > 110) p.push('summary_ja longest sentence has ' + maxChars + ' characters (max 110)')
  if (/[—–]|--/.test(ja)) p.push('summary_ja contains an em dash, en dash, or double hyphen')
  if (/\*\*|__|\n/.test(ja)) p.push('summary_ja contains markdown or a line break')
  if (/[　０-９Ａ-Ｚａ-ｚ〜～]/.test(ja)) p.push('summary_ja contains a full-width space, full-width alphanumerics, or a tilde')
  return p
}

function textPath(p) { return BASE + '/text/' + p.id + '.txt' }
function draftPath(p) { return BASE + '/draft/' + p.id + '.json' }
function finalPath(p) { return BASE + '/final/' + p.id + '.json' }

function readInstr(p) {
  return 'Full text extracted from the PDF, with page markers: ' + textPath(p) + ' (about ' + p.lines + ' lines). Read the ENTIRE file with the Read tool; if it is longer than 2000 lines, read it in parts with offset and limit. Extraction artifacts (split ligatures, table fragments, running headers, reference lists) are normal; read around them. Results are often in tables and result sections, so do not rely on the abstract alone.'
}

function draftPrompt(p, feedback, attempt, prev) {
  let s = 'You are writing a bilingual (English and Japanese) summary of one academic paper for the author\'s publication website. Return your final text through the StructuredOutput tool; do not write any files.\n\n'
  s += 'Paper id: ' + p.id + '\nTitle (from BibTeX, authoritative): ' + p.title + '\n' + readInstr(p) + '\n\n'
  s += STYLE + '\n\n' + EXEMPLARS + '\n\n'
  s += 'Procedure:\n1. Read the whole text. Note the title printed in the PDF and whether it matches the BibTeX title (small punctuation differences are fine).\n2. Collect the facts you will use: background, contribution, method or system, experimental design (participants, conditions, tasks, evaluation protocol), the headline numerical result and a few supporting numbers (usually three or four at most), and the implications or limitations stated by the authors. Record each number with where it appears (section, table, or page). Check which method or condition each number belongs to; do not attribute a combined or baseline result to a single method.\n3. Write summary_en following the structure. Then write summary_ja presenting the same facts in the same order.\n4. Count sentences, words, and characters yourself and revise until every hard limit is satisfied.\n5. Return pdf_title, title_matches_bib, has_experiment, key_facts, summary_en, summary_ja.\n'
  if (feedback) {
    s += '\nThis is attempt ' + attempt + '. Your previous attempt violated these automatically checked limits:\n' + feedback + '\nRevise the previous summaries below so that all limits hold, keeping the facts intact.\nPrevious summary_en:\n' + prev.summary_en + '\nPrevious summary_ja:\n' + prev.summary_ja + '\n'
  }
  return s
}

function reviewPrompt(p, cur, round) {
  let s = 'You are an adversarial reviewer of a bilingual (English and Japanese) summary of an academic paper, written for the author\'s own publication website. Assume the summary contains errors and try hard to find them. Your findings will be applied automatically, so report only what you have verified against the paper text.\n\n'
  s += 'Paper id: ' + p.id + '\nTitle (from BibTeX, authoritative): ' + p.title + '\n' + readInstr(p) + '\n\n'
  if (cur) {
    s += 'summary_en:\n' + cur.en + '\n\nsummary_ja:\n' + cur.ja + '\n\n'
  } else {
    s += 'The summary under review is the JSON file ' + draftPath(p) + ', whose keys are title, summary_en, and summary_ja. Read it first, then read the paper. Do NOT modify it. Return current_en and current_ja copied verbatim from that file, character for character, with no edits of any kind: they are used to apply your corrections.\n\n'
  }
  s += STYLE + '\n\n'
  s += 'Read the whole paper first, then check, in this order of importance:\n' +
    '1. FACTS. Every number in both summaries (accuracies, F1 scores, errors, correlations, participant counts and demographics, durations, numbers of conditions or classes, sample sizes, effect sizes, p values), every name (methods, models, sensors, devices, datasets, tools, tasks), and every study design detail (within or between subjects, cross-validation scheme, baselines, what was compared with what). A number that does not appear in the paper, or that belongs to a different method or condition than the summary says, is critical.\n' +
    '2. ATTRIBUTION. A baseline number must not be presented as the proposed method\'s result, a combined-modality result must not be presented as a single-modality result, and claims must not be stronger than what the authors conclude. Check superlatives such as best or highest against the tables.\n' +
    '3. HEADLINE. The single most important result of the paper must be present and correctly stated. Report its absence as major, and state the correct headline result in the headline_result field regardless.\n' +
    '4. CONSISTENCY. The Japanese and English must present the same facts and numbers in the same order. Any number, condition, or claim present in one and absent or different in the other is critical.\n' +
    '5. COMPLETENESS. Background, purpose, method, experimental design, results (or the concrete substitute for papers without experiments), and implications must all be covered.\n' +
    '6. STYLE AND LANGUAGE per the rules above, including unnatural or translationese Japanese, wrong particles, inconsistent terminology, and awkward English.\n\n' +
    'For each issue give severity, kind, target, the exact quote from the summary, the problem, the exact corrected wording, and the evidence from the paper (a quote plus section or page). Severity: critical for a wrong number, wrong attribution, or a claim the paper does not make; major for a misleading statement or a missing headline element; minor for imprecision or style. Quote the summary exactly so the correction can be applied. If after checking everything you find nothing wrong, return an empty issues list and verdict pass. Set checked_numbers to the number of distinct numbers you verified.'
  if (round > 1) s += '\n\nThis summary was already corrected once (round ' + round + '). Be especially careful to confirm that the corrections did not introduce new errors.'
  return s
}

function verifyPrompt(p, cur) {
  return 'You are an adversarial fact checker performing a final check on a bilingual summary of an academic paper that was just corrected. Your job is to catch errors that the correction introduced or missed. Assume something is still wrong.\n\n' +
    'Paper id: ' + p.id + '\nTitle: ' + p.title + '\n' + readInstr(p) + '\n\n' +
    'summary_en:\n' + cur.en + '\n\nsummary_ja:\n' + cur.ja + '\n\n' +
    'Verify every number, name, attribution, and design detail in both summaries against the paper, and verify that the English and Japanese state the same facts and numbers. Report only factual and consistency problems that you can prove with a quote from the paper; ignore style and wording preferences. Give severity, kind, target, the exact quote, the problem, the exact correction, and the evidence. Report the paper\'s true headline result in headline_result. If everything checks out, return an empty issues list and verdict pass.'
}

function fixPrompt(p, cur, issues, mech, round) {
  let s = 'You are revising a bilingual summary of an academic paper by applying review findings. Return the revised text through the StructuredOutput tool; do not write any files.\n\n' +
    'Paper id: ' + p.id + '\nTitle: ' + p.title + '\nThe full extracted paper text is at ' + textPath(p) + ' (about ' + p.lines + ' lines).\n\n' +
    'Current summary_en:\n' + cur.en + '\n\nCurrent summary_ja:\n' + cur.ja + '\n\n' +
    'Review findings (JSON, each with evidence from the paper):\n' + JSON.stringify(issues, null, 1) + '\n\n' +
    'Automatically detected limit violations:\n' + (mech.length ? mech.join('\n') : 'none') + '\n\n' + STYLE + '\n\n' +
    'Procedure:\n' +
    '1. For each finding, confirm it against the paper before applying it. The evidence field tells you where to look, so use Grep or a targeted Read with offset and limit rather than reading the whole file; read more widely only when a finding is unclear or looks wrong.\n' +
    '2. Apply the findings that are correct. If a finding is itself wrong or unsupported by the paper, do not apply it and list it in rejected_findings with your reason.\n' +
    '3. Fix every automatically detected limit violation.\n' +
    '4. Change nothing else. Keep summary_en and summary_ja consistent with each other: a fact corrected in one must be corrected in the other.\n' +
    '5. Count sentences, words, and characters and revise until every hard limit holds.\n' +
    '6. Return summary_en, summary_ja, changes_made, rejected_findings.'
  if (round > 1) s += '\n\nThis is fix round ' + round + '. The findings above come from a second adversarial check made after the first round of fixes.'
  return s
}

function tightenPrompt(p, cur, mech) {
  return 'You are editing a bilingual summary of an academic paper so that it satisfies automatically checked length and style limits. Do not change any fact or number. Return the revised text through the StructuredOutput tool.\n\n' +
    'Paper id: ' + p.id + '\nTitle: ' + p.title + '\nIf you must decide which detail to drop, consult the paper text at ' + textPath(p) + ' and always keep the headline result.\n\n' +
    'Current summary_en:\n' + cur.en + '\n\nCurrent summary_ja:\n' + cur.ja + '\n\nViolations to fix:\n' + mech.join('\n') + '\n\n' + STYLE + '\n\nCount sentences, words, and characters carefully and revise until all hard limits hold. Return summary_en, summary_ja, changes_made, and an empty rejected_findings list.'
}

function writePrompt(p, cur) {
  const obj = { title: p.title, summary_en: cur.en, summary_ja: cur.ja }
  return 'Use the Write tool to save the following JSON object to the file ' + finalPath(p) + '. Copy the text exactly as given: same characters, same punctuation, no added or removed spaces, no markdown fences, no extra keys, UTF-8, pretty printed. Then return written true and the path.\n\n' + JSON.stringify(obj, null, 2)
}

async function processPaper(p) {
  const trace = { id: p.id }
  let cur = null

  if (!p.hasDraft) {
    let prev = null
    let feedback = ''
    let d = null
    for (let attempt = 1; attempt <= 3; attempt++) {
      const r = await agent(draftPrompt(p, feedback, attempt, prev), { label: 'draft:' + p.id + (attempt > 1 ? ':r' + attempt : ''), phase: 'Draft', schema: DRAFT_SCHEMA })
      if (!r) continue
      d = r
      const probs = check(d.summary_en, d.summary_ja)
      if (!probs.length) break
      feedback = probs.join('\n')
      prev = d
    }
    if (!d) {
      log('draft failed for ' + p.id)
      return { id: p.id, title: p.title, summary_en: null, summary_ja: null, written: false, mechProblems: [], trace: { id: p.id, draftFailed: true } }
    }
    cur = { en: d.summary_en, ja: d.summary_ja }
    trace.draft = { pdf_title: d.pdf_title, title_matches_bib: d.title_matches_bib, has_experiment: d.has_experiment, key_facts: d.key_facts }
  }

  const rev = await agent(reviewPrompt(p, cur, 1), { label: 'review:' + p.id, phase: 'Review', schema: REVIEW_SCHEMA })
  if (!rev || (!cur && !(rev.current_en && rev.current_ja))) {
    trace.reviewFailed = true
    return { id: p.id, title: p.title, summary_en: cur ? cur.en : null, summary_ja: cur ? cur.ja : null, written: false, mechProblems: cur ? check(cur.en, cur.ja) : [], trace }
  }
  if (!cur) cur = { en: rev.current_en, ja: rev.current_ja }
  trace.checkedNumbers = rev.checked_numbers
  trace.headline = rev.headline_result
  trace.issues = rev.issues
  let issues = rev.issues || []
  let mech = check(cur.en, cur.ja)

  let rounds = 0
  while ((issues.length || mech.length) && rounds < 2) {
    rounds++
    const factish = issues.some(i => (i.kind === 'fact' || i.kind === 'consistency') && i.severity !== 'minor')
    const f = await agent(fixPrompt(p, cur, issues, mech, rounds), { label: 'fix:' + p.id + ':r' + rounds, phase: 'Fix', schema: FIX_SCHEMA })
    if (!f) { trace.fixFailed = rounds; break }
    cur = { en: f.summary_en, ja: f.summary_ja }
    trace['fix' + rounds] = { changes: f.changes_made, rejected: f.rejected_findings }
    mech = check(cur.en, cur.ja)
    if (rounds < 2 && factish) {
      const v = await agent(verifyPrompt(p, cur), { label: 'verify:' + p.id, phase: 'Verify', schema: REVIEW_SCHEMA })
      if (!v) { trace.verifyFailed = true; issues = []; break }
      trace.verifyIssues = v.issues
      issues = (v.issues || []).filter(i => i.severity !== 'minor')
    } else {
      issues = []
    }
  }

  if (mech.length) {
    const t = await agent(tightenPrompt(p, cur, mech), { label: 'tighten:' + p.id, phase: 'Fix', schema: FIX_SCHEMA })
    if (t) {
      cur = { en: t.summary_en, ja: t.summary_ja }
      mech = check(cur.en, cur.ja)
      trace.tighten = t.changes_made
    }
  }

  const w = await agent(writePrompt(p, cur), { label: 'write:' + p.id, phase: 'Write', schema: WRITE_SCHEMA, effort: 'low' })
  return { id: p.id, title: p.title, summary_en: cur.en, summary_ja: cur.ja, written: !!(w && w.written), mechProblems: mech, openIssues: issues, trace }
}

log('Processing ' + papers.length + ' papers (' + papers.filter(p => p.hasDraft).length + ' with existing drafts)')
const results = await pipeline(papers, processPaper)
const ok = results.filter(Boolean)
const failed = papers.filter((p, i) => !results[i]).map(p => p.id)
const totalIssues = ok.reduce((a, r) => a + ((r.trace && r.trace.issues) ? r.trace.issues.length : 0), 0)
const critical = ok.reduce((a, r) => a + ((r.trace && r.trace.issues) ? r.trace.issues.filter(i => i.severity === 'critical').length : 0), 0)
log('done: ' + ok.length + ' processed, ' + failed.length + ' failed, ' + totalIssues + ' issues found (' + critical + ' critical)')
return {
  count: ok.length,
  failed,
  notWritten: ok.filter(r => !r.written).map(r => r.id),
  mechFail: ok.filter(r => r.mechProblems.length).map(r => r.id),
  titleMismatch: ok.filter(r => r.trace && r.trace.draft && r.trace.draft.title_matches_bib === false).map(r => ({ id: r.id, pdf_title: r.trace.draft.pdf_title })),
  noExperiment: ok.filter(r => r.trace && r.trace.draft && r.trace.draft.has_experiment === false).map(r => r.id),
  openIssues: ok.filter(r => r.openIssues && r.openIssues.length).map(r => r.id),
  totalIssues,
  critical,
  results: ok,
}
