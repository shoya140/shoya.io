const fs = require('fs')
const path = require('path')
const bibtexParse = require('bibtex-parse')
const config = require('./config')
const grantDetails = require('./grants')
const {
  decodeLatex,
  hasJapanese,
  stripTags,
  normalizeKey,
  bibNameToDisplay,
  yearOf,
} = require('./util')

const ownerKeys = config.ownerNames.map(normalizeKey)

function isOwner(name) {
  return ownerKeys.includes(normalizeKey(name))
}

function ownerRoles(names, starred = []) {
  const idx = names.findIndex(isOwner)
  if (idx < 0) return []
  const roles = []
  if (idx === 0 || (starred[idx] && starred[0])) roles.push('lead')
  if (idx === names.length - 1 && names.length > 1) roles.push('last')
  return roles
}

function detectLanguage(text) {
  if (hasJapanese(text)) return 'jpn'
  if (
    /\b(das|der|die|und|zur|ein|eine)\b/i.test(text) &&
    !/\b(the|of|and)\b/i.test(text)
  ) {
    return 'deu'
  }
  return 'eng'
}

function splitSections(md) {
  const sections = {}
  let current = null
  for (const line of md.split('\n')) {
    const heading = line.match(/^##\s+(.+?)\s*$/)
    if (heading) {
      current = heading[1]
      sections[current] = []
    } else if (current) {
      sections[current].push(line)
    }
  }
  return sections
}

function loadBibEntries() {
  const entries = {}
  for (const file of fs.readdirSync(config.paths.bibtex)) {
    if (!file.endsWith('.bib')) continue
    const text = fs.readFileSync(path.join(config.paths.bibtex, file), 'utf8')
    const entry = bibtexParse.entries(text)[0]
    if (!entry) throw new Error(`Cannot parse ${file}`)
    entries[entry.key] = { ...entry, file }
  }
  return entries
}

function parsePages(pages) {
  if (!pages) return {}
  const [start, end] = String(pages).split(/-+|–/)
  return { startPage: start?.trim(), endPage: end?.trim() }
}

function bibToItem(entry, sectionName, mapping) {
  const rawAuthors = (entry.AUTHOR || '').split(/\s+and\s+/).filter(Boolean)
  const authors = rawAuthors.map(bibNameToDisplay)
  const starred = rawAuthors.map((a) => a.includes('*'))
  const title = decodeLatex(entry.TITLE)
  const year = (entry.YEAR || '').match(/\d{4}/)?.[0]
  const isArxiv = /arxiv/i.test(entry.ARCHIVEPREFIX || '')
  let doi = entry.DOI || (entry.URL || '').match(/doi\.org\/(10\.\S+)/)?.[1]
  if (!doi && isArxiv && entry.EPRINT) doi = `10.48550/arXiv.${entry.EPRINT}`
  let venue = decodeLatex(entry.JOURNAL || entry.BOOKTITLE || '')
  if (entry.BOOKTITLE && entry.SERIES && mapping.type !== 'books_etc') {
    venue += ` (${decodeLatex(entry.SERIES)})`
  }
  if (!venue && isArxiv) venue = 'arXiv'
  return {
    id: entry.key,
    source: `public/bibtex/${entry.file}`,
    section: sectionName,
    mapping,
    lang: detectLanguage(title),
    title,
    authors,
    roles: ownerRoles(authors, starred),
    venue,
    bookTitle: mapping.type === 'books_etc' ? decodeLatex(entry.BOOKTITLE) : '',
    publisher: decodeLatex(entry.PUBLISHER || entry.ORGANIZATION || ''),
    year,
    inPress: /in press|to appear/i.test(entry.YEAR || ''),
    volume: entry.VOLUME,
    number: entry.NUMBER,
    ...parsePages(entry.PAGES),
    doi: doi ? doi.trim() : '',
    isArxiv,
  }
}

function parseDomesticEntry(line, index, sectionName, mapping) {
  const m = line.match(/^\d+\.\s+(.+?)\.\s+<b>(.+?)<\/b>\.?\s*(.*)$/)
  if (!m) throw new Error(`Cannot parse domestic entry: ${line}`)
  const authors = stripTags(m[1])
    .split(/,\s*|\s+and\s+/)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((a) =>
      isOwner(a)
        ? config.ownerNames.find((n) => hasJapanese(n) === hasJapanese(a))
        : a
    )
  const title = stripTags(m[2])
    .replace(/^["“](.*)["”]$/, '$1')
    .trim()
  let rest = stripTags(m[3]).replace(/\.$/, '')
  const yearMatch = rest.match(/,?\s*(\d{4})$/)
  const year = yearMatch?.[1]
  if (yearMatch) rest = rest.slice(0, yearMatch.index)
  const [venue, ...parts] = rest.split(/,\s*/)
  const item = {
    id: `domestic-${String(index + 1).padStart(2, '0')}`,
    source: 'contents/publications.ja.md',
    section: sectionName,
    mapping,
    lang: detectLanguage(title),
    title,
    authors,
    roles: ownerRoles(authors),
    venue: venue.trim(),
    publisher: '',
    year,
    inPress: false,
    doi: '',
    isArxiv: false,
    extra: [],
  }
  for (const part of parts) {
    const vol = part.match(/^vol\.\s*(.+)$/)
    const no = part.match(/^no\.\s*(.+)$/)
    const pp = part.match(/^pp\.\s*(\d+)\s*[-–]+\s*(\d+)$/)
    if (vol) item.volume = vol[1]
    else if (no) item.number = no[1]
    else if (pp) Object.assign(item, { startPage: pp[1], endPage: pp[2] })
    else if (part.trim()) item.extra.push(part.trim())
  }
  return item
}

function loadPublications() {
  const md = fs.readFileSync(config.paths.publications, 'utf8')
  const sections = splitSections(md)
  const bib = loadBibEntries()
  const items = []
  const usedKeys = new Set()
  for (const [name, mapping] of Object.entries(config.publicationSections)) {
    const lines = sections[name]
    if (!lines)
      throw new Error(
        `Section "${name}" not found in ${config.paths.publications}`
      )
    const refs = lines.join('\n').match(/@\[references\]\(([^)]*)\)/)
    if (refs) {
      for (const key of refs[1].split(/\s+/).filter(Boolean)) {
        if (!bib[key]) throw new Error(`Missing bib file for ${key}`)
        usedKeys.add(key)
        items.push(bibToItem(bib[key], name, mapping))
      }
    } else {
      lines
        .filter((l) => /^\d+\.\s/.test(l))
        .forEach((l, i) => items.push(parseDomesticEntry(l, i, name, mapping)))
    }
  }
  const unlisted = Object.keys(bib).filter((k) => !usedKeys.has(k))
  return { items, unlisted }
}

function parseTable(lines) {
  return lines
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && !/^\|\s*:?-/.test(l) && l !== '|||')
    .map((l) => l.split('|').slice(1, -1))
}

function parsePeriod(cell) {
  const text = stripTags(cell).replace(/\s+/g, '')
  const m = text.match(/^(\d{4})(?:-(\d{4}|現在|\*))?$/)
  if (!m) return null
  const to = !m[2] ? m[1] : /^\d{4}$/.test(m[2]) ? m[2] : '9999'
  return { from: m[1], to }
}

function splitJaOrg(org) {
  const m = org.match(/^(\S+?大学)\s+(?!\()(.+)$/)
  return m
    ? { affiliation: m[1], section: m[2] }
    : { affiliation: org, section: '' }
}

function splitEnOrg(org) {
  const idx = org.lastIndexOf(', ')
  return idx > 0
    ? { affiliation: org.slice(idx + 2), section: org.slice(0, idx) }
    : { affiliation: org, section: '' }
}

function loadCareer() {
  const ja = splitSections(fs.readFileSync(config.paths.indexJa, 'utf8'))
  const en = splitSections(fs.readFileSync(config.paths.indexEn, 'utf8'))
  const rows = []
  for (const section of config.careerSections) {
    if (!ja[section.ja])
      throw new Error(`Section "${section.ja}" not found in index.ja.md`)
    if (!en[section.en])
      throw new Error(`Section "${section.en}" not found in index.en.md`)
    const jaRows = parseTable(ja[section.ja])
    const enRows = parseTable(en[section.en])
    jaRows.forEach(([periodCell, body], i) => {
      const period = parsePeriod(periodCell)
      if (!period) return
      const orgJa = stripTags(
        body.match(/<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || body
      )
      const jobJa = stripTags(body.replace(/<a[^>]*>[\s\S]*?<\/a>/, ''))
      const row = {
        id: `${section.ja}#${i + 1}`,
        section: section.ja,
        ...period,
        ja: { ...splitJaOrg(orgJa), job: jobJa },
        en: null,
      }
      const exact = config.careerDates?.[`${orgJa} ${jobJa}`]
      if (exact) {
        const toYear = exact.to === '9999' ? '9999' : yearOf(exact.to)
        if (yearOf(exact.from) === period.from && toYear === period.to) {
          Object.assign(row, { fromDate: exact.from, toDate: exact.to })
        } else {
          console.warn(
            `careerDates["${orgJa} ${jobJa}"] is ignored: its years differ from index.ja.md`
          )
        }
      }
      const enRow = enRows[i]
      const enPeriod = enRow && parsePeriod(enRow[0])
      if (
        enPeriod &&
        enPeriod.from === period.from &&
        enPeriod.to === period.to
      ) {
        const orgEn = stripTags(
          enRow[1].match(/<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || ''
        )
        const jobEn = stripTags(enRow[1].split('<')[0]).replace(/,\s*$/, '')
        row.en = { ...splitEnOrg(orgEn), job: jobEn }
      }
      rows.push(row)
    })
  }
  return rows
}

function loadGrants() {
  const sections = splitSections(fs.readFileSync(config.paths.indexJa, 'utf8'))
  const lines = sections[config.grantSection]
  if (!lines)
    throw new Error(`Section "${config.grantSection}" not found in index.ja.md`)
  const grants = []
  const missing = []
  for (const [periodCell, body] of parseTable(lines)) {
    if (!parsePeriod(periodCell)) continue
    const link = body.match(/<a[^>]*href="([^"]+)"/)?.[1]
    const name = stripTags(
      body.match(/<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || body
    ).replace(/\\([()])/g, '$1')
    const roleText = stripTags(body.replace(/<a[^>]*>[\s\S]*?<\/a>/, ''))
    const role = config.grantRoles[roleText.replace(/\s*\(.*\)$/, '')]
    if (!grantDetails[link] || !role) {
      missing.push(`${name} ${roleText}`)
      continue
    }
    grants.push({ id: link, name, role, ...grantDetails[link] })
  }
  return { grants, missing }
}

function loadDegreesEn() {
  const en = splitSections(fs.readFileSync(config.paths.indexEn, 'utf8'))
  const lines = en[config.educationSection]
  if (!lines)
    throw new Error(
      `Section "${config.educationSection}" not found in index.en.md`
    )
  return parseTable(lines)
    .map(([periodCell, body]) => ({ period: parsePeriod(periodCell), body }))
    .filter(({ period, body }) => period && /<a[^>]*>/.test(body))
    .map(({ period, body }) => ({
      year: period.to,
      degree: stripTags(body.split('<')[0]).replace(/,\s*$/, ''),
      institution: splitEnOrg(
        stripTags(body.match(/<a[^>]*>([\s\S]*?)<\/a>/)[1])
      ).affiliation,
    }))
}

function loadProfile() {
  const read = (file) => {
    const html = fs.readFileSync(file, 'utf8')
    const p = html.match(/<div class="bio">[\s\S]*?<p>([\s\S]*?)<\/p>/)
    return p ? `<p>${p[1].replace(/\s+/g, ' ').trim()}</p>` : ''
  }
  return { ja: read(config.paths.indexJa), en: read(config.paths.indexEn) }
}

module.exports = {
  loadPublications,
  loadCareer,
  loadGrants,
  loadDegreesEn,
  loadProfile,
  isOwner,
}
