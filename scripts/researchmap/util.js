const ACCENTS = {
  '"': '̈',
  "'": '́',
  '`': '̀',
  '^': '̂',
  '~': '̃',
  '=': '̄',
  '.': '̇',
  c: '̧',
  v: '̌',
  u: '̆',
  H: '̋',
}

function decodeLatex(str) {
  if (!str) return ''
  return str
    .replace(/\\ss/g, 'ß')
    .replace(/\\([cvuH])\s+([A-Za-z])/g, (_, a, ch) => ch + ACCENTS[a])
    .replace(/\\(["'`^~=.])\s*\{?([A-Za-z])\}?/g, (_, a, ch) => ch + ACCENTS[a])
    .replace(/\\o\b/g, 'ø')
    .replace(/\\O\b/g, 'Ø')
    .replace(/\\aa\b/g, 'å')
    .replace(/\\AA\b/g, 'Å')
    .replace(/\\([&%_$#])/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/(?<!-)--(?!-)/g, '–')
    .replace(/\s+/g, ' ')
    .normalize('NFC')
    .trim()
}

function hasJapanese(str) {
  return /[぀-ヿ㐀-鿿]/.test(str || '')
}

function stripTags(html) {
  return (html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[​‌‍﻿]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeKey(str) {
  return (str || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function softNormalize(str) {
  return (str || '')
    .normalize('NFKC')
    .replace(/[​‌‍﻿]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.。]\s*$/, '')
    .trim()
}

function bigrams(str) {
  const map = new Map()
  for (let i = 0; i < str.length - 1; i++) {
    const gram = str.slice(i, i + 2)
    map.set(gram, (map.get(gram) || 0) + 1)
  }
  return map
}

function similarity(a, b) {
  const x = normalizeKey(a)
  const y = normalizeKey(b)
  if (!x || !y) return 0
  if (x === y) return 1
  if (x.length < 2 || y.length < 2) return 0
  const bx = bigrams(x)
  const by = bigrams(y)
  let shared = 0
  for (const [gram, count] of bx) shared += Math.min(count, by.get(gram) || 0)
  let score = (2 * shared) / (x.length - 1 + (y.length - 1))
  const [shorter, longer] = x.length <= y.length ? [x, y] : [y, x]
  if (shorter.length >= 12 && longer.includes(shorter)) {
    score = Math.max(score, 0.9)
  } else if (shorter.length >= 12 && shared / (shorter.length - 1) >= 0.9) {
    score = Math.max(score, 0.88)
  }
  return score
}

function bibNameToDisplay(name) {
  // bibtex-parse turns {\"o} into "o, so a quote before a letter in a name is an umlaut
  const umlauts = name.replace(
    /(?<!\\)"([A-Za-z])/g,
    (_, ch) => ch + ACCENTS['"']
  )
  const cleaned = decodeLatex(umlauts).replace(/\*/g, '').trim()
  const parts = cleaned.split(',').map((p) => p.trim())
  if (parts.length === 2) return `${parts[1]} ${parts[0]}`.trim()
  if (parts.length === 3) return `${parts[2]} ${parts[0]}, ${parts[1]}`.trim()
  return cleaned
}

function normalizeName(name) {
  return normalizeKey((name || '').replace(/\s+\d{4}$/, ''))
}

function yearOf(date) {
  const m = String(date || '').match(/^(\d{4})/)
  return m ? m[1] : ''
}

function compact(obj) {
  if (Array.isArray(obj)) {
    const arr = obj.map(compact).filter((v) => v !== undefined)
    return arr.length ? arr : undefined
  }
  if (obj && typeof obj === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(obj)) {
      const c = compact(v)
      if (c !== undefined) out[k] = c
    }
    return Object.keys(out).length ? out : undefined
  }
  if (obj === null || obj === '' || obj === undefined) return undefined
  return obj
}

module.exports = {
  decodeLatex,
  hasJapanese,
  stripTags,
  normalizeKey,
  softNormalize,
  similarity,
  bibNameToDisplay,
  normalizeName,
  yearOf,
  compact,
}
