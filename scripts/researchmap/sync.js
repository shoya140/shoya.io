const fs = require('fs')
const path = require('path')
const config = require('./config')
const {
  loadPublications,
  loadCareer,
  loadGrants,
  loadDegreesEn,
  loadProfile,
} = require('./local')
const { loadRemote } = require('./remote')
const {
  hasJapanese,
  stripTags,
  softNormalize,
  similarity,
  normalizeName,
  normalizeKey,
  yearOf,
  compact,
} = require('./util')

const PUBLICATION_TYPES = [
  'published_papers',
  'misc',
  'books_etc',
  'presentations',
]
const TYPE_LABELS = {
  researchers: '基本情報',
  research_experience: '経歴',
  research_projects: '研究課題',
  published_papers: '論文',
  misc: 'MISC',
  books_etc: '書籍等出版物',
  presentations: '講演・口頭発表等',
}
const CREATOR_LABELS = {
  myself: '本人',
  coauthor: '共著者',
  ai: 'AI',
  assistant: '代理人',
  institution: '機関',
  trusted_institution: '機関',
  system: 'システム',
}
const MATCH_THRESHOLD = 0.85
const CAREER_THRESHOLD = 0.75

function textOf(obj) {
  return obj?.en || obj?.ja || ''
}

function langKey(item) {
  return item.lang === 'jpn' ? 'ja' : 'en'
}

function remoteTitleOf(type, r) {
  if (type === 'books_etc')
    return textOf(r.book_owner_range) || textOf(r.book_title)
  return textOf(r.paper_title) || textOf(r.presentation_title)
}

function remoteDateOf(r) {
  return (
    r.publication_date || r.publication_event_date || r.from_event_date || ''
  )
}

function isPreprintRecord(r) {
  const venue = textOf(r.publication_name).trim()
  const dois = r.identifiers?.doi || []
  return (
    /^corr$/i.test(venue) ||
    /arxiv/i.test(venue) ||
    dois.some((d) => /^10\.48550\/arxiv/i.test(d)) ||
    Boolean(r.identifiers?.arxiv_id?.length)
  )
}

function titleSimilarity(a, b) {
  // CiNii appends the IEICE technical group to titles, e.g. "... (パターン認識・メディア理解)"
  const strip = (s) =>
    (s || '').replace(/\s*[(（][^()（）]*[぀-ヿ㐀-鿿][^()（）]*[)）]\s*$/, '')
  return similarity(strip(a), strip(b))
}

function scorePublication(item, { type, r }) {
  const dois = (r.identifiers?.doi || []).map((d) => d.toLowerCase())
  if (item.doi && dois.includes(item.doi.toLowerCase())) return 1.1
  const titles =
    type === 'books_etc'
      ? [r.book_owner_range, r.book_title]
      : [r.paper_title, r.presentation_title]
  let best = 0
  for (const t of titles) {
    for (const v of Object.values(t || {}))
      best = Math.max(best, titleSimilarity(item.title, v))
  }
  const ry = yearOf(remoteDateOf(r))
  if (ry && item.year && Math.abs(Number(ry) - Number(item.year)) > 1)
    best -= 0.2
  return best
}

function greedyAssign(pairs, leftId, rightId) {
  pairs.sort((a, b) => b.score - a.score)
  const usedLeft = new Set()
  const usedRight = new Set()
  const result = new Map()
  for (const p of pairs) {
    const l = leftId(p)
    const r = rightId(p)
    if (usedLeft.has(l) || usedRight.has(r)) continue
    usedLeft.add(l)
    usedRight.add(r)
    result.set(l, p)
  }
  return { result, usedRight }
}

function paperDoc(item) {
  const L = langKey(item)
  const VL = hasJapanese(item.venue) ? 'ja' : 'en'
  const m = item.mapping
  if (m.type === 'books_etc') {
    return compact({
      book_title: { en: item.bookTitle },
      book_owner_role: m.book_owner_role,
      authors: { en: item.authors.map((name) => ({ name })) },
      book_owner_range: { en: item.title },
      publisher: item.publisher ? { en: item.publisher } : undefined,
      publication_date: item.year,
      rep_page: item.startPage
        ? [item.startPage, item.endPage].filter(Boolean).join('-')
        : undefined,
      languages: [item.lang],
      book_type: m.book_type,
      identifiers: item.doi ? { doi: [item.doi] } : undefined,
    })
  }
  return compact({
    paper_title: { [L]: item.title },
    authors: { [L]: item.authors.map((name) => ({ name })) },
    published_paper_owner_roles: item.roles,
    publication_name: item.venue ? { [VL]: item.venue } : undefined,
    publisher: item.publisher ? { en: item.publisher } : undefined,
    publication_date: item.year,
    volume: item.volume,
    number: item.number,
    starting_page: item.startPage,
    ending_page: item.endPage,
    languages: [item.lang],
    referee: m.referee,
    published_paper_type: m.published_paper_type,
    misc_type: m.misc_type,
    is_international_journal:
      m.published_paper_type === 'scientific_journal' && item.lang !== 'jpn'
        ? true
        : undefined,
    identifiers: item.doi ? { doi: [item.doi] } : undefined,
  })
}

function isLatinOnly(value) {
  if (Array.isArray(value)) return value.every((v) => !hasJapanese(v?.name))
  return typeof value === 'string' && !hasJapanese(value)
}

function withLanguage(current, lang, value) {
  const next = { ...(current || {}), [lang]: value }
  if (lang === 'en' && current?.ja !== undefined && isLatinOnly(current.ja))
    next.ja = value
  return next
}

function sameNames(a, b) {
  return (
    a.length === b.length &&
    a.every((n, i) => normalizeName(n) === normalizeName(b[i]))
  )
}

function diffPaper(item, r) {
  const doc = {}
  const changes = []
  const L = langKey(item)
  const m = item.mapping
  const change = (label, from, to) =>
    changes.push({ label, from: from ?? '', to: to ?? '' })

  const curTitle =
    r.paper_title?.[L] ?? (L === 'en' ? r.paper_title?.ja : undefined)
  if (softNormalize(curTitle) !== softNormalize(item.title)) {
    doc.paper_title = withLanguage(r.paper_title, L, item.title)
    change('タイトル', curTitle, item.title)
  }

  const curAuthors = (
    r.authors?.[L] ||
    (L === 'en' ? r.authors?.ja : undefined) ||
    []
  ).map((a) => a.name)
  if (!sameNames(curAuthors, item.authors)) {
    doc.authors = withLanguage(
      r.authors,
      L,
      item.authors.map((name) => ({ name }))
    )
    change('著者', curAuthors.join(', '), item.authors.join(', '))
  }

  if (item.venue) {
    const VL = hasJapanese(item.venue) ? 'ja' : 'en'
    const curVenue =
      r.publication_name?.[VL] ??
      (VL === 'en' ? r.publication_name?.ja : undefined)
    if (softNormalize(curVenue) !== softNormalize(item.venue)) {
      doc.publication_name = withLanguage(r.publication_name, VL, item.venue)
      change('誌名', curVenue, item.venue)
    }
  }

  if (item.year && yearOf(r.publication_date) !== item.year) {
    doc.publication_date = item.year
    change('出版年', r.publication_date, item.year)
  }

  for (const [field, label, value] of [
    ['volume', '巻', item.volume],
    ['number', '号', item.number],
    ['starting_page', '開始ページ', item.startPage],
    ['ending_page', '終了ページ', item.endPage],
  ]) {
    if (value && String(r[field] ?? '') !== String(value)) {
      doc[field] = value
      change(label, r[field], value)
    }
  }

  const typeField = m.type === 'misc' ? 'misc_type' : 'published_paper_type'
  if (m[typeField] && r[typeField] !== m[typeField]) {
    doc[typeField] = m[typeField]
    change('掲載種別', r[typeField], m[typeField])
  }
  if (m.referee !== undefined && r.referee !== m.referee) {
    doc.referee = m.referee
    change('査読', r.referee, m.referee)
  }
  if (!r.languages?.length) {
    doc.languages = [item.lang]
    change('記述言語', '', item.lang)
  }
  if (item.roles.length && !r.published_paper_owner_roles?.length) {
    doc.published_paper_owner_roles = item.roles
    change('担当区分', '', item.roles.join(', '))
  }
  if (
    m.published_paper_type === 'scientific_journal' &&
    item.lang !== 'jpn' &&
    r.is_international_journal !== true
  ) {
    doc.is_international_journal = true
    change('国際誌', r.is_international_journal, true)
  }
  if (item.publisher && !textOf(r.publisher)) {
    doc.publisher = { en: item.publisher }
    change('出版者', '', item.publisher)
  }
  const dois = r.identifiers?.doi || []
  if (
    item.doi &&
    !dois.some((d) => d.toLowerCase() === item.doi.toLowerCase())
  ) {
    doc.identifiers = compact({
      doi: [...dois, item.doi],
      issn: r.identifiers?.issn,
      e_issn: r.identifiers?.e_issn,
      isbn: r.identifiers?.isbn,
    })
    change('DOI', dois.join(', '), item.doi)
  }
  return { doc, changes }
}

function planPublications(items, remote, userId) {
  const pool = []
  for (const type of PUBLICATION_TYPES) {
    for (const r of remote.achievements[type] || []) pool.push({ type, r })
  }
  const pairs = []
  for (const item of items) {
    for (const cand of pool) {
      const score = scorePublication(item, cand)
      if (score >= MATCH_THRESHOLD) pairs.push({ item, cand, score })
    }
  }
  const { result: matches, usedRight } = greedyAssign(
    pairs,
    (p) => p.item.id,
    (p) => p.cand.r['rm:id']
  )

  const plan = {
    inserts: [],
    updates: [],
    unchanged: [],
    reviews: [],
    remoteOnly: [],
  }
  for (const item of items) {
    const type = item.mapping.type
    const match = matches.get(item.id)
    if (!match) {
      plan.inserts.push({
        item,
        action: { insert: { type, user_id: userId }, merge: paperDoc(item) },
      })
      continue
    }
    const { cand, score } = match
    if (cand.type !== type) {
      plan.reviews.push({
        item,
        cand,
        score,
        reason: `種別が異なる（researchmap: ${
          TYPE_LABELS[cand.type]
        }、サイト: ${
          TYPE_LABELS[type]
        }）。researchmapの画面で業績を移動してください`,
      })
      continue
    }
    if (isPreprintRecord(cand.r) && !item.isArxiv) {
      plan.reviews.push({
        item,
        cand,
        score,
        reason:
          'researchmap側はプレプリント（arXiv/CoRR）版。出版版に書き換えるか、別業績として残すかを決めてください',
      })
      continue
    }
    if (type === 'books_etc' || type === 'presentations') {
      plan.unchanged.push({ item, cand, score })
      continue
    }
    const { doc, changes } = diffPaper(item, cand.r)
    if (!changes.length) {
      plan.unchanged.push({ item, cand, score })
      continue
    }
    plan.updates.push({
      item,
      cand,
      score,
      changes,
      action: { update: { type, id: cand.r['rm:id'] }, doc },
    })
  }

  const allRemote = pool
  for (const cand of pool) {
    if (usedRight.has(cand.r['rm:id'])) continue
    const title = remoteTitleOf(cand.type, cand.r)
    const flags = []
    if (isPreprintRecord(cand.r)) flags.push('プレプリント')
    if (/^proceedings of/i.test(title)) flags.push('予稿集そのもの')
    const twin = allRemote.find(
      (o) =>
        o.r['rm:id'] !== cand.r['rm:id'] &&
        titleSimilarity(title, remoteTitleOf(o.type, o.r)) >= MATCH_THRESHOLD
    )
    if (twin) flags.push(`重複の可能性（rm:id ${twin.r['rm:id']}）`)
    const near = items
      .map((item) => ({ item, score: scorePublication(item, cand) }))
      .sort((a, b) => b.score - a.score)[0]
    if (near && near.score >= 0.7) flags.push(`近いサイト業績: ${near.item.id}`)
    plan.remoteOnly.push({ cand, flags })
  }
  return plan
}

function orgText(obj, lang) {
  return [obj?.affiliation?.[lang], obj?.section?.[lang]]
    .filter(Boolean)
    .join(' ')
}

function scoreCareer(row, r) {
  if (yearOf(r.from_date) !== row.from) return 0
  const jobSim = Math.max(
    similarity(row.ja.job, r.job?.ja),
    row.en ? similarity(row.en.job, r.job?.en) : 0
  )
  const remoteOrg = { affiliation: r.affiliation, section: r.section }
  const orgSim = Math.max(
    similarity(
      `${row.ja.affiliation} ${row.ja.section}`,
      orgText(remoteOrg, 'ja')
    ),
    row.en
      ? similarity(
          `${row.en.affiliation} ${row.en.section}`,
          orgText(remoteOrg, 'en')
        )
      : 0
  )
  return 0.5 + 0.3 * jobSim + 0.2 * orgSim
}

function careerDoc(row) {
  return compact({
    from_date: row.fromDate || row.from,
    to_date: row.toDate || row.to,
    affiliation: { ja: row.ja.affiliation, en: row.en?.affiliation },
    section: { ja: row.ja.section, en: row.en?.section },
    job: { ja: row.ja.job, en: row.en?.job },
  })
}

function periodLabel(from, to) {
  return `${from || '?'}〜${to === '9999' ? '現在' : to || ''}`
}

function diffCareer(row, r) {
  const doc = {}
  const changes = []
  const fromDiffers = row.fromDate
    ? r.from_date !== row.fromDate
    : yearOf(r.from_date) !== row.from
  if (fromDiffers) {
    doc.from_date = row.fromDate || row.from
    changes.push({ label: '開始年月', from: r.from_date, to: doc.from_date })
  }
  const curTo = r.to_date === '9999' ? '9999' : yearOf(r.to_date)
  const toDiffers = row.toDate ? r.to_date !== row.toDate : curTo !== row.to
  if (toDiffers) {
    doc.to_date = row.toDate || row.to
    changes.push({
      label: '終了年月',
      from: r.to_date,
      to: doc.to_date === '9999' ? '現在' : doc.to_date,
    })
  }
  for (const field of ['affiliation', 'section', 'job']) {
    const cur = r[field]
    if (!cur) continue
    const next = { ...cur }
    for (const lang of ['ja', 'en']) {
      const value = lang === 'ja' ? row.ja[field] : row.en?.[field]
      const other = lang === 'ja' ? 'en' : 'ja'
      if (!cur[lang] && cur[other] && value) next[lang] = value
    }
    if (JSON.stringify(next) !== JSON.stringify(cur)) {
      doc[field] = next
      changes.push({
        label: `${field}（訳語の補完）`,
        from: JSON.stringify(cur),
        to: JSON.stringify(next),
      })
    }
  }
  return { doc, changes }
}

function planCareer(rows, remoteItems, userId) {
  const pairs = []
  for (const row of rows) {
    for (const r of remoteItems) {
      const score = scoreCareer(row, r)
      if (score >= CAREER_THRESHOLD) pairs.push({ row, r, score })
    }
  }
  const { result: matches, usedRight } = greedyAssign(
    pairs,
    (p) => p.row.id,
    (p) => p.r['rm:id']
  )
  const plan = { inserts: [], updates: [], unchanged: [], remoteOnly: [] }
  for (const row of rows) {
    const match = matches.get(row.id)
    if (!match) {
      plan.inserts.push({
        row,
        action: {
          insert: { type: 'research_experience', user_id: userId },
          merge: careerDoc(row),
        },
      })
      continue
    }
    const { doc, changes } = diffCareer(row, match.r)
    if (!changes.length) {
      plan.unchanged.push({ row, r: match.r })
      continue
    }
    plan.updates.push({
      row,
      r: match.r,
      changes,
      action: {
        update: { type: 'research_experience', id: match.r['rm:id'] },
        doc,
      },
    })
  }
  plan.remoteOnly = remoteItems.filter((r) => !usedRight.has(r['rm:id']))
  return plan
}

function scoreGrant(grant, r) {
  if (grant.number && r.identifiers?.grant_number?.includes(grant.number))
    return 1.1
  const titles = Object.values(r.research_project_title || {})
  return Math.max(
    0,
    ...Object.values(grant.title).flatMap((a) =>
      titles.map((b) => similarity(a, b))
    )
  )
}

function grantDoc(grant) {
  return compact({
    research_project_title: grant.title,
    investigators: { ja: grant.investigators.map((name) => ({ name })) },
    offer_organization: grant.organization,
    system_name: grant.system,
    category: grant.category,
    from_date: grant.from,
    to_date: grant.to,
    research_project_owner_role: grant.role,
    fund_type: grant.fundType,
    is_international_collaboration: grant.international,
    identifiers: grant.number ? { grant_number: [grant.number] } : undefined,
  })
}

function diffGrant(grant, r) {
  const doc = {}
  const changes = []
  for (const [field, label, value] of [
    ['from_date', '開始年月', grant.from],
    ['to_date', '終了年月', grant.to],
  ]) {
    if (r[field] !== value) {
      doc[field] = value
      changes.push({ label, from: r[field] ?? '', to: value })
    }
  }
  if (!r.research_project_owner_role) {
    doc.research_project_owner_role = grant.role
    changes.push({ label: '担当区分', from: '', to: grant.role })
  }
  return { doc, changes }
}

function planGrants({ grants, missing }, remoteItems, userId) {
  const plan = {
    inserts: [],
    updates: [],
    unchanged: [],
    remoteOnly: [],
    missing,
    skipped: !remoteItems,
  }
  if (plan.skipped) return plan
  const pairs = []
  for (const grant of grants) {
    for (const r of remoteItems) {
      const score = scoreGrant(grant, r)
      if (score >= MATCH_THRESHOLD) pairs.push({ grant, r, score })
    }
  }
  const { result: matches, usedRight } = greedyAssign(
    pairs,
    (p) => p.grant.id,
    (p) => p.r['rm:id']
  )
  const type = 'research_projects'
  for (const grant of grants) {
    const match = matches.get(grant.id)
    if (!match) {
      plan.inserts.push({
        grant,
        action: { insert: { type, user_id: userId }, merge: grantDoc(grant) },
      })
      continue
    }
    const { doc, changes } = diffGrant(grant, match.r)
    if (!changes.length) {
      plan.unchanged.push({ grant, r: match.r })
      continue
    }
    plan.updates.push({
      grant,
      r: match.r,
      changes,
      action: { update: { type, id: match.r['rm:id'] }, doc },
    })
  }
  plan.remoteOnly = remoteItems.filter((r) => !usedRight.has(r['rm:id']))
  return plan
}

function planDegrees(remoteDegrees = [], degreesEn) {
  const changes = []
  const unresolved = []
  const degrees = remoteDegrees.map((d) => {
    const site = degreesEn.find((e) => e.year === yearOf(d.degree_date))
    const next = {
      degree: { ...d.degree },
      degree_institution: { ...d.degree_institution },
      degree_date: d.degree_date,
      display_degree: d.display_degree,
    }
    if (site?.degree && !next.degree.en) {
      next.degree.en = site.degree
      changes.push(`${d.degree?.ja}: 学位名（英語）に「${site.degree}」`)
    }
    if (site?.institution && !next.degree_institution.en) {
      next.degree_institution.en = site.institution
      changes.push(`${d.degree?.ja}: 授与機関（英語）に「${site.institution}」`)
    }
    if (next.degree_institution.en && !next.degree.en) {
      unresolved.push(d.degree?.ja || d.degree_date)
    }
    return compact(next)
  })
  return { degrees, changes, unresolved }
}

function planProfile(local, remoteProfile, degreesEn) {
  const current = remoteProfile.profile || {}
  const same = (a, b) =>
    normalizeKey(stripTags(a)) === normalizeKey(stripTags(b))
  const changedLangs = ['ja', 'en'].filter(
    (l) => local[l] && !same(local[l], current[l])
  )
  const degrees = planDegrees(remoteProfile.degrees, degreesEn)
  const result = {
    changedLangs,
    current,
    local,
    degreeChanges: degrees.changes,
    unresolvedDegrees: degrees.unresolved,
  }
  const doc = {}
  if (changedLangs.length) {
    doc.profile = { ja: local.ja || current.ja, en: local.en || current.en }
  }
  // researchmap validates every degree whenever the researcher record is updated,
  // and requires an English degree name once any English field of that degree is filled
  if (degrees.changes.length) doc.degrees = degrees.degrees
  if (Object.keys(doc).length) {
    result.action = {
      update: { type: 'researchers', id: remoteProfile['rm:user_id'] },
      doc,
    }
  }
  return result
}

function checkAffiliation(rows, remoteProfile) {
  const current = rows.find(
    (r) => r.section === config.careerSections[0].ja && r.to === '9999'
  )
  const main = remoteProfile.affiliations?.[0]
  if (!current || !main) return null
  const site =
    `${current.ja.affiliation} ${current.ja.section} ${current.ja.job}`.trim()
  const rm = [main.affiliation?.ja, main.section?.ja, main.job?.ja]
    .filter(Boolean)
    .join(' ')
  const siteSection = normalizeKey(current.ja.section)
  const rmSection = normalizeKey(main.section?.ja)
  const ok =
    similarity(current.ja.job, main.job?.ja) === 1 &&
    (similarity(current.ja.section, main.section?.ja) >= 0.8 ||
      Boolean(
        rmSection &&
          (siteSection.includes(rmSection) || rmSection.includes(siteSection))
      ))
  return { site, rm, ok }
}

function describeItem(item) {
  return `${item.id}（${item.year || '----'}）${item.title}`
}

function describeRemote(type, r) {
  const creator = CREATOR_LABELS[r['rm:creator_type']] || r['rm:creator_type']
  return `[${TYPE_LABELS[type]}/${creator}] rm:id ${r['rm:id']}（${
    remoteDateOf(r) || '----'
  }）${remoteTitleOf(type, r)}`
}

function renderGrants(plan) {
  const lines = ['', '## 研究課題（共同研究・競争的資金等）', '']
  if (plan.skipped) {
    lines.push(
      '- 保存済みのデータに研究課題が含まれていないため、比較していません。--offline を付けずに実行してください。'
    )
    return lines
  }
  const label = (title, from, to) =>
    `- ${title.ja || title.en}（${periodLabel(from, to)}）`
  const ofGrant = ({ grant }) => label(grant.title, grant.from, grant.to)
  const ofRemote = (r) =>
    `${label(r.research_project_title, r.from_date, r.to_date)} rm:id ${
      r['rm:id']
    }`
  lines.push(`### 追加（${plan.inserts.length}）`, '')
  for (const x of plan.inserts) lines.push(`${ofGrant(x)} ${x.grant.name}`)
  lines.push('', `### 更新（${plan.updates.length}）`, '')
  for (const { r, changes } of plan.updates) {
    lines.push(ofRemote(r))
    for (const c of changes)
      lines.push(`  - ${c.label}: ${c.from || '（空）'} → ${c.to}`)
  }
  lines.push('', `### 変更なし（${plan.unchanged.length}）`, '')
  lines.push(...plan.unchanged.map(ofGrant))
  if (plan.remoteOnly.length) {
    lines.push(
      '',
      `### researchmapにだけある研究課題（${plan.remoteOnly.length}）`,
      '',
      ...plan.remoteOnly.map(ofRemote)
    )
  }
  if (plan.missing.length) {
    lines.push(
      '',
      `### scripts/researchmap/grants.js に詳細がない行（${plan.missing.length}）`,
      '',
      ...plan.missing.map((name) => `- ${name}`)
    )
  }
  return lines
}

function renderReport({
  remote,
  pubs,
  career,
  grants,
  profile,
  affiliation,
  unlisted,
  files,
}) {
  const lines = []
  const push = (...l) => lines.push(...l)
  const counts = Object.fromEntries(
    Object.entries(remote.achievements).map(([k, v]) => [k, v.length])
  )
  push(
    '# researchmap 同期レポート',
    '',
    `- 生成: ${new Date().toISOString()}`,
    `- researchmap取得: ${remote.fetchedAt}（論文 ${counts.published_papers} / MISC ${counts.misc} / 書籍 ${counts.books_etc} / 講演 ${counts.presentations} / 経歴 ${counts.research_experience}）`,
    `- 出力: ${files
      .map((f) => path.relative(config.paths.out, f))
      .join(', ')}`,
    '',
    '## 基本情報',
    ''
  )
  if (profile.changedLangs.length) {
    push(`- プロフィール文を更新します（${profile.changedLangs.join(', ')}）。`)
    for (const l of profile.changedLangs) {
      push(
        `  - 現在（${l}）: ${stripTags(profile.current[l]) || '（空）'}`,
        `  - 新規（${l}）: ${stripTags(profile.local[l])}`
      )
    }
  } else {
    push('- プロフィール文: 変更なし')
  }
  if (profile.degreeChanges.length) {
    push(
      '- 学位の英語表記を補います（サイトの英語版の学歴から）。',
      ...profile.degreeChanges.map((c) => `  - ${c}`)
    )
  }
  if (profile.unresolvedDegrees.length) {
    push(
      `- 英語の学位名が空の学位があり、基本情報の更新がエラーになります。researchmapの画面で補ってください: ${profile.unresolvedDegrees.join(
        '、'
      )}`
    )
  }
  if (affiliation && !affiliation.ok) {
    push(
      `- 所属（主所属）が異なります。所属区分や職階などの非公開項目も必要なため、researchmapの「基本情報」画面で手動更新してください。`,
      `  - researchmap: ${affiliation.rm}`,
      `  - サイト: ${affiliation.site}`
    )
  }
  push('', '## 経歴', '')
  push(`### 追加（${career.inserts.length}）`, '')
  for (const { row } of career.inserts) {
    push(
      `- ${periodLabel(row.from, row.to)} ${row.ja.affiliation} ${
        row.ja.section
      } ${row.ja.job}`.replace(/\s+/g, ' ')
    )
  }
  push('', `### 更新（${career.updates.length}）`, '')
  for (const { r, changes } of career.updates) {
    push(
      `- ${periodLabel(r.from_date, r.to_date)} ${textOf(
        r.affiliation
      )} ${textOf(r.job)}（rm:id ${r['rm:id']}）`
    )
    for (const c of changes) push(`  - ${c.label}: ${c.from} → ${c.to}`)
  }
  push('', `### 変更なし（${career.unchanged.length}）`, '')
  for (const { r } of career.unchanged) {
    push(
      `- ${periodLabel(r.from_date, r.to_date)} ${textOf(
        r.affiliation
      )} ${textOf(r.job)}`
    )
  }
  if (career.remoteOnly.length) {
    push('', `### researchmapにだけある経歴（${career.remoteOnly.length}）`, '')
    for (const r of career.remoteOnly)
      push(
        `- ${periodLabel(r.from_date, r.to_date)} ${textOf(
          r.affiliation
        )} ${textOf(r.job)}（rm:id ${r['rm:id']}）`
      )
  }

  push(...renderGrants(grants))

  push('', '## 業績（論文・MISC・書籍）', '')
  push(`### 追加（${pubs.inserts.length}）`, '')
  for (const { item } of pubs.inserts) {
    push(
      `- [${TYPE_LABELS[item.mapping.type]}] ${describeItem(item)}${
        item.doi ? `（DOI: ${item.doi}）` : ''
      }`
    )
  }
  push('', `### 更新（${pubs.updates.length}）`, '')
  for (const { item, cand, changes } of pubs.updates) {
    push(`- ${describeItem(item)} → ${describeRemote(cand.type, cand.r)}`)
    for (const c of changes)
      push(`  - ${c.label}: ${c.from === '' ? '（空）' : c.from} → ${c.to}`)
  }
  push('', `### 要確認（${pubs.reviews.length}）`, '')
  for (const { item, cand, reason } of pubs.reviews) {
    push(
      `- ${describeItem(item)}`,
      `  - ${describeRemote(cand.type, cand.r)}`,
      `  - ${reason}`
    )
  }
  push('', `### researchmapにだけある業績（${pubs.remoteOnly.length}）`, '')
  push(
    '削除や移動はこのツールでは行いません。不要なものはresearchmapの画面で削除してください（AIや共著者由来のものは削除理由「自分の業績ではない」にすると再登録されません）。',
    ''
  )
  for (const { cand, flags } of pubs.remoteOnly) {
    push(
      `- ${describeRemote(cand.type, cand.r)}${
        flags.length ? ` ／ ${flags.join('、')}` : ''
      }`
    )
  }
  push('', `### 変更なし（${pubs.unchanged.length}）`, '')
  for (const { item } of pubs.unchanged) push(`- ${describeItem(item)}`)
  if (unlisted.length) {
    push(
      '',
      `### publications.ja.md から参照されていないbib（${unlisted.length}）`,
      '',
      ...unlisted.map((k) => `- ${k}`)
    )
  }
  return lines.join('\n') + '\n'
}

function writeJsonl(file, actions) {
  fs.writeFileSync(
    file,
    actions.map((a) => JSON.stringify(a)).join('\n') +
      (actions.length ? '\n' : '')
  )
}

async function main() {
  const offline = process.argv.includes('--offline')
  const remote = await loadRemote({ offline })
  const userId = remote.profile['rm:user_id']
  const { items, unlisted } = loadPublications()
  const rows = loadCareer()
  const profile = planProfile(loadProfile(), remote.profile, loadDegreesEn())
  const career = planCareer(
    rows,
    remote.achievements.research_experience,
    userId
  )
  const grants = planGrants(
    loadGrants(),
    remote.achievements.research_projects,
    userId
  )
  const pubs = planPublications(items, remote, userId)
  const affiliation = checkAffiliation(rows, remote.profile)

  const actionsByType = {}
  const add = (type, action) =>
    (actionsByType[type] = actionsByType[type] || []).push(action)
  if (profile.action) add('researchers', profile.action)
  for (const x of [...career.inserts, ...career.updates])
    add('research_experience', x.action)
  for (const x of [...grants.inserts, ...grants.updates])
    add('research_projects', x.action)
  for (const x of [...pubs.updates, ...pubs.inserts]) {
    add(x.item.mapping.type, x.action)
  }

  const importDir = path.join(config.paths.out, 'import')
  fs.rmSync(importDir, { recursive: true, force: true })
  fs.mkdirSync(importDir, { recursive: true })
  const files = []
  const order = [
    'researchers',
    'research_experience',
    'research_projects',
    'published_papers',
    'misc',
    'books_etc',
  ]
  for (const type of order) {
    if (!actionsByType[type]) continue
    const file = path.join(importDir, `${type}.jsonl`)
    writeJsonl(file, actionsByType[type])
    files.push(file)
  }
  const allFile = path.join(importDir, 'all.jsonl')
  writeJsonl(
    allFile,
    order.flatMap((t) => actionsByType[t] || [])
  )
  files.push(allFile)

  const reportFile = path.join(config.paths.out, 'report.md')
  fs.writeFileSync(
    reportFile,
    renderReport({
      remote,
      pubs,
      career,
      grants,
      profile,
      affiliation,
      unlisted,
      files,
    })
  )

  const summary = [
    `基本情報: ${
      profile.action
        ? `更新 1（${Object.keys(profile.action.doc)
            .map((k) => ({ profile: 'プロフィール', degrees: '学位' }[k]))
            .join('、')}）`
        : '変更なし'
    }${affiliation && !affiliation.ok ? '（所属は手動更新が必要）' : ''}`,
    `経歴: 追加 ${career.inserts.length} / 更新 ${career.updates.length} / 変更なし ${career.unchanged.length}`,
    grants.skipped
      ? '研究課題: 保存済みのデータにないため未比較'
      : `研究課題: 追加 ${grants.inserts.length} / 更新 ${grants.updates.length} / 変更なし ${grants.unchanged.length} / 詳細なし ${grants.missing.length}`,
    `業績: 追加 ${pubs.inserts.length} / 更新 ${pubs.updates.length} / 変更なし ${pubs.unchanged.length} / 要確認 ${pubs.reviews.length} / researchmapのみ ${pubs.remoteOnly.length}`,
    `インポート用ファイル: ${path.relative(process.cwd(), allFile)}`,
    `レポート: ${path.relative(process.cwd(), reportFile)}`,
  ]
  console.log(summary.join('\n'))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
