const fs = require('fs')
const path = require('path')
const config = require('./config')

const ACHIEVEMENT_TYPES = [
  'published_papers',
  'misc',
  'books_etc',
  'presentations',
  'research_experience',
  'education',
  'research_projects',
]

async function getJson(url) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/ld+json,application/json',
      'User-Agent': config.userAgent,
    },
  })
  if (!res.ok)
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`)
  return res.json()
}

async function fetchList(type) {
  const items = []
  const limit = 1000
  for (let start = 1; ; start += limit) {
    const url = `${config.apiBase}/${config.permalink}/${type}?limit=${limit}&start=${start}`
    const data = await getJson(url)
    items.push(...(data.items || []))
    if (
      !data.total_items ||
      items.length >= data.total_items ||
      !data.items?.length
    )
      break
  }
  return items
}

async function loadRemote({ offline = false } = {}) {
  const dir = path.join(config.paths.out, 'current')
  const file = path.join(dir, 'researchmap.json')
  if (offline) {
    if (!fs.existsSync(file))
      throw new Error(`No cached data at ${file}; run without --offline first`)
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  const profile = await getJson(`${config.apiBase}/${config.permalink}`)
  delete profile['@graph']
  const achievements = {}
  for (const type of ACHIEVEMENT_TYPES)
    achievements[type] = await fetchList(type)
  const data = { fetchedAt: new Date().toISOString(), profile, achievements }
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data, null, 2))
  return data
}

module.exports = { loadRemote }
