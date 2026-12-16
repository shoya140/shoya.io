const path = require('path')

const root = path.join(__dirname, '..', '..')

module.exports = {
  permalink: 'shoya',
  apiBase: 'https://api.researchmap.jp',
  userAgent: 'researchmap-sync/0.1',
  ownerNames: ['Shoya Ishimaru', '石丸 翔也', '石丸翔也'],
  paths: {
    bibtex: path.join(root, 'public', 'bibtex'),
    publications: path.join(root, 'contents', 'publications.ja.md'),
    indexJa: path.join(root, 'contents', 'index.ja.md'),
    indexEn: path.join(root, 'contents', 'index.en.md'),
    out: path.join(root, 'local', 'researchmap'),
  },
  publicationSections: {
    論文誌: {
      type: 'published_papers',
      published_paper_type: 'scientific_journal',
      referee: true,
    },
    '書籍 (分担著)': {
      type: 'books_etc',
      book_owner_role: 'contributor',
      book_type: 'scholarly_book',
    },
    国際会議の予稿: {
      type: 'published_papers',
      published_paper_type: 'international_conference_proceedings',
      referee: true,
    },
    'その他 (査読なし)': {
      type: 'misc',
      misc_type: 'technical_report',
      referee: false,
    },
    国内会議の予稿: {
      type: 'misc',
      misc_type: 'summary_national_conference',
    },
  },
  educationSection: 'Education',
  careerSections: [
    { ja: '職歴 (大学)', en: 'Academic Work Experience' },
    { ja: '職歴 (企業)', en: 'Industrial Work Experience' },
  ],
  grantSection: '競争的資金・研究助成',
  grantRoles: {
    研究代表者: 'principal_investigator',
    研究分担者: 'coinvestigator',
    研究参加者: 'others',
    'Key Researcher': 'coinvestigator',
    クリエータ: 'principal_investigator',
  },
  // Months that the site's career tables do not show, keyed by "<organization> <job>" as written in index.ja.md.
  // An entry is ignored when its years no longer match the table.
  careerDates: {
    // 2022年度e-Rad研究者情報登録シートの着任日と、2022年9月1日付の客員准教授への切り替え（終了報告書を提出）による
    '大阪府立大学 客員研究員': { from: '2016-06', to: '2022-08' },
    'ドイツ人工知能研究センター (DFKI) 客員教授': {
      from: '2025-07',
      to: '2025-12',
    },
  },
}
