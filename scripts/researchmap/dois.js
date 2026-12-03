const fs = require('fs')
const path = require('path')
const config = require('./config')
const { loadPublications } = require('./local')
const { similarity, normalizeKey } = require('./util')

const CACHE_FILE = path.join(config.paths.out, 'doi-cache.json')
const REMOTE_FILE = path.join(config.paths.out, 'current', 'researchmap.json')
const REPORT_FILE = path.join(config.paths.out, 'dois.md')
const EXPECTED_TYPES = {
  published_papers: ['journal-article', 'proceedings-article', 'book-chapter'],
  books_etc: ['book-chapter', 'book'],
  misc: ['journal-article', 'proceedings-article', 'report'],
}
const CSL_TYPES = {
  'article-journal': 'journal-article',
  'paper-conference': 'proceedings-article',
  chapter: 'book-chapter',
  book: 'book',
  report: 'report',
}
const ownerFamily = normalizeKey(config.ownerNames[0].split(' ').pop())

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function familyNames(item) {
  return item.authors.map((name) => normalizeKey(name.split(' ').pop()))
}

async function getJson(url, accept = 'application/json') {
  const res = await fetch(url, {
    headers: { 'User-Agent': config.userAgent, Accept: accept },
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${url} returned ${res.status}`)
  return res.json()
}

async function searchCrossref(item, { withVenue }) {
  const params = new URLSearchParams({
    'query.bibliographic': [
      item.title,
      withVenue && (item.bookTitle || item.venue),
    ]
      .filter(Boolean)
      .join(' '),
    'query.author': withVenue
      ? item.authors
          .map((n) => n.split(' ').pop())
          .slice(0, 3)
          .join(' ')
      : config.ownerNames[0],
    rows: '5',
    select: 'DOI,title,subtitle,author,issued,container-title,type',
  })
  const data = await getJson(`https://api.crossref.org/works?${params}`)
  return data?.message?.items || []
}

async function resolveDoi(doi) {
  const csl = await getJson(
    `https://doi.org/${encodeURIComponent(doi)}`,
    'application/vnd.citationstyles.csl+json'
  )
  if (!csl) return null
  return {
    DOI: csl.DOI || doi,
    title: [].concat(csl.title || []),
    subtitle: [].concat(csl.subtitle || []),
    author: csl.author || [],
    issued: csl.issued,
    'container-title': [].concat(csl['container-title'] || []),
    type: CSL_TYPES[csl.type] || csl.type,
  }
}

function fullTitle(cand) {
  const title = cand.title?.[0] || ''
  const subtitle = cand.subtitle?.[0] || ''
  return subtitle && !title.toLowerCase().includes(subtitle.toLowerCase())
    ? `${title}: ${subtitle}`
    : title
}

function evaluate(item, cand, source) {
  const title = fullTitle(cand)
  const titleScore = similarity(item.title, title)
  const year = cand.issued?.['date-parts']?.[0]?.[0]
  const families = (cand.author || []).map((a) =>
    normalizeKey(a.family || a.literal || a.name || '')
  )
  const local = familyNames(item)
  const overlap =
    local.filter((f) => families.includes(f)).length / Math.max(1, local.length)
  const reasons = []
  if (titleScore < 0.95) reasons.push(`title ${titleScore.toFixed(2)}`)
  if (year && item.year && Math.abs(year - Number(item.year)) > 1)
    reasons.push(`year ${year}`)
  if (!families.includes(ownerFamily) && overlap < 0.5)
    reasons.push(`authors ${overlap.toFixed(2)}`)
  if (cand.type === 'posted-content' || /^10\.48550\//.test(cand.DOI))
    reasons.push('preprint')
  if (!(EXPECTED_TYPES[item.mapping.type] || []).includes(cand.type))
    reasons.push(`type ${cand.type}`)
  return {
    doi: cand.DOI.toLowerCase(),
    title,
    year,
    type: cand.type,
    container: cand['container-title']?.[0] || '',
    titleScore,
    source,
    accepted: reasons.length === 0,
    reasons,
  }
}

function remoteDoiCandidates(item, remote) {
  if (!remote) return []
  const dois = new Set()
  for (const type of ['published_papers', 'misc', 'books_etc']) {
    for (const r of remote.achievements[type] || []) {
      const titles = Object.values(r.paper_title || r.book_owner_range || {})
      if (!titles.some((t) => similarity(item.title, t) >= 0.9)) continue
      for (const doi of r.identifiers?.doi || []) {
        if (!/^10\.48550\//i.test(doi)) dois.add(doi.toLowerCase())
      }
    }
  }
  return [...dois]
}

function pickBest(item, evaluated) {
  return (
    evaluated
      .filter((e) => e.accepted)
      .sort(
        (a, b) =>
          b.titleScore - a.titleScore ||
          Math.abs(a.year - item.year) - Math.abs(b.year - item.year)
      )[0] || null
  )
}

async function cached(cache, key, fn) {
  if (!(key in cache)) {
    cache[key] = await fn()
    await sleep(1000)
  }
  return cache[key]
}

function insertDoi(file, doi) {
  const text = fs.readFileSync(file, 'utf8')
  if (/^\s*doi\s*=/im.test(text)) return false
  const close = text.lastIndexOf('}')
  const fieldLines = text.split('\n').filter((l) => /^\s+\w+\s*=/.test(l))
  const indent = (fieldLines[0] || '  ').match(/^\s+/)[0]
  const columns = new Set(fieldLines.map((l) => l.indexOf('=')))
  const aligned = columns.size === 1 && fieldLines.length > 1
  const pad = aligned
    ? ' '.repeat(Math.max(1, [...columns][0] - indent.length - 3))
    : ' '
  const before = text.slice(0, close).replace(/\s*$/, '')
  const comma = before.endsWith(',') ? '' : ','
  fs.writeFileSync(
    file,
    `${before}${comma}\n${indent}doi${pad}= {${doi}}\n${text.slice(close)}`
  )
  return true
}

async function main() {
  const write = process.argv.includes('--write')
  const refresh = process.argv.includes('--refresh')
  const cache =
    !refresh && fs.existsSync(CACHE_FILE)
      ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
      : {}
  const remote = fs.existsSync(REMOTE_FILE)
    ? JSON.parse(fs.readFileSync(REMOTE_FILE, 'utf8'))
    : null
  const { items } = loadPublications()
  const targets = items.filter(
    (item) => item.source.startsWith('public/bibtex/') && !item.doi
  )
  const results = []
  try {
    for (const item of targets) {
      const evaluated = []
      const strategies = [
        [
          'crossref',
          () =>
            cached(cache, `search:${item.id}`, () =>
              searchCrossref(item, { withVenue: true })
            ),
        ],
        [
          'crossref',
          () =>
            cached(cache, `title:${item.id}`, () =>
              searchCrossref(item, { withVenue: false })
            ),
        ],
      ]
      for (const doi of remoteDoiCandidates(item, remote)) {
        strategies.push([
          'researchmap',
          async () =>
            [await cached(cache, `doi:${doi}`, () => resolveDoi(doi))].filter(
              Boolean
            ),
        ])
      }
      let best = null
      for (const [source, run] of strategies) {
        evaluated.push(...(await run()).map((c) => evaluate(item, c, source)))
        best = pickBest(item, evaluated)
        if (best) break
      }
      const top = [...evaluated].sort((a, b) => b.titleScore - a.titleScore)[0]
      results.push({ item, best, top })
    }
  } finally {
    fs.mkdirSync(config.paths.out, { recursive: true })
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2))
  }

  let written = 0
  const found = results.filter((r) => r.best)
  const missing = results.filter((r) => !r.best)
  const lines = [
    '# DOI候補',
    '',
    `- 対象（DOIなしのbib）: ${targets.length}`,
    `- 採用: ${found.length}`,
    `- 見つからず: ${missing.length}`,
    '',
    '## 採用',
    '',
  ]
  for (const { item, best } of found) {
    if (
      write &&
      insertDoi(path.join(config.paths.bibtex, `${item.id}.bib`), best.doi)
    )
      written++
    lines.push(
      `- ${item.id}: ${best.doi}（${best.type}, ${best.year}, ${best.container}、出典: ${best.source}）`
    )
  }
  lines.push('', '## 見つからず（最有力候補と不採用の理由）', '')
  for (const { item, top } of missing) {
    lines.push(
      top
        ? `- ${item.id}: ${top.doi} 「${top.title}」（${top.reasons.join(
            ', '
          )}）`
        : `- ${item.id}: 候補なし`
    )
  }
  fs.writeFileSync(REPORT_FILE, lines.join('\n') + '\n')
  console.log(
    `DOIなし ${targets.length} 件中 ${found.length} 件でDOIを特定しました${
      write
        ? `（bibに ${written} 件書き込み）`
        : '（--write でbibに書き込みます）'
    }`
  )
  console.log(`レポート: ${path.relative(process.cwd(), REPORT_FILE)}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
