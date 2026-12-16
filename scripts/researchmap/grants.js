const JSPS = {
  organization: {
    ja: '日本学術振興会',
    en: 'Japan Society for the Promotion of Science',
  },
  system: {
    ja: '科学研究費助成事業',
    en: 'Grants-in-Aid for Scientific Research',
  },
  fundType: 'competitive_research_funding',
}

const JST = {
  organization: {
    ja: '科学技術振興機構',
    en: 'Japan Science and Technology Agency',
  },
  fundType: 'competitive_research_funding',
}

const kaken = (number) =>
  `https://kaken.nii.ac.jp/ja/grant/KAKENHI-PROJECT-${number}/`

// Fields that researchmap needs but the grant tables do not show, keyed by the link in index.ja.md
module.exports = {
  'https://www.jst.go.jp/pr/info/info1892/index.html': {
    ...JST,
    title: { ja: '視線に基づく「理解の証明」の基盤創出' },
    system: {
      ja: '国家戦略分野の若手研究者及び博士後期課程学生の育成事業 (BOOST)',
      en: 'BOOST',
    },
    category: {
      ja: '次世代AI人材育成プログラム (若手研究者支援)',
      en: 'Fostering Researchers in Emerging AI Program (Support for Young Researchers)',
    },
    from: '2027-04',
    to: '2032-03',
    investigators: ['石丸 翔也'],
  },
  [kaken('25K13761')]: {
    ...JSPS,
    number: '25K13761',
    title: {
      ja: 'SECIモデルを基盤とした暗黙知の伝達学習システムの開発～エキスパートの知の伝達～',
    },
    category: {
      ja: '基盤研究(C)',
      en: 'Grant-in-Aid for Scientific Research (C)',
    },
    from: '2025-04',
    to: '2028-03',
    investigators: [
      '井上 奈々',
      '石丸 翔也',
      '林田 裕美',
      '佐竹 陽子',
      '徳岡 良恵',
      '山口 舞子',
    ],
  },
  'https://www.tateisi-f.org/': {
    title: { ja: 'AIセンサ融合基盤が拓く次世代の日常行動認識' },
    organization: {
      ja: '公益財団法人 立石科学技術振興財団',
      en: 'Tateisi Science and Technology Foundation',
    },
    system: { ja: '2025年度 研究助成(A)', en: 'Research Grant (A) 2025' },
    fundType: 'others',
    from: '2025-04',
    to: '2026-03',
    investigators: ['石丸 翔也'],
  },
  'https://www.okawa-foundation.or.jp/grant-list.php': {
    number: '24-04',
    title: { ja: '認知機能の常時観察を目指した鏡型視線計測装置の開発' },
    organization: {
      ja: '公益財団法人 大川情報通信基金',
      en: 'The Okawa Foundation for Information and Telecommunications',
    },
    system: { ja: '2024年度 研究助成', en: 'Research Grant 2024' },
    fundType: 'others',
    from: '2025-03',
    to: '2026-03',
    investigators: ['石丸 翔也'],
  },
  'https://www.jst.go.jp/aspire/program/assignment/r6_2024top_ai_kise.pdf': {
    ...JST,
    title: { ja: '医療×AIの日独重層型研究開発ネットワーク形成と産業創出' },
    system: {
      ja: '先端国際共同研究推進事業 (ASPIRE)',
      en: 'Adopting Sustainable Partnerships for Innovative Research Ecosystem (ASPIRE)',
    },
    category: { ja: 'Top のための ASPIRE' },
    from: '2024-12',
    to: '2030-03',
    investigators: ['黄瀬 浩一', '石丸 翔也'],
    international: true,
  },
  [kaken('24K02962')]: {
    ...JSPS,
    number: '24K02962',
    title: {
      ja: '「読み」を読み，読まれて知る：センシングと生成AIを用いた対話する読書の創出',
      en: 'Reading and Knowing by Reading: Creating Interactive Reading with Sensing and Generative AI',
    },
    category: {
      ja: '基盤研究(B)',
      en: 'Grant-in-Aid for Scientific Research (B)',
    },
    from: '2024-04',
    to: '2027-03',
    investigators: ['黄瀬 浩一', '石丸 翔也', '岩田 基'],
  },
  [kaken('23KK0188')]: {
    ...JSPS,
    number: '23KK0188',
    title: {
      ja: '知性を繋ぐ人間中心の方法：生成系AIによる人間学習強化と含意への日独仏アプローチ',
      en: 'Human-centered ways to connect intelligence: Japanese-German-French approach to human learning enhancement and implications through generative AI',
    },
    category: {
      ja: '国際共同研究加速基金(海外連携研究)',
      en: 'Fund for the Promotion of Joint International Research (International Collaborative Research)',
    },
    from: '2023-09',
    to: '2026-03',
    investigators: ['黄瀬 浩一', '石丸 翔也', 'Vargo Andrew', '岩田 基'],
    international: true,
  },
  'https://idw-online.de/en/news756007': {
    title: { ja: '学習サイクロトロン (LeCycl)', en: 'Learning Cyclotron' },
    organization: {
      ja: 'ドイツ研究振興協会 (DFG)・フランス国立研究機構 (ANR)・科学技術振興機構 (JST)',
      en: 'DFG, ANR, and JST',
    },
    system: {
      ja: '日独仏AI研究',
      en: 'DFG ANR JST International Call on Artificial Intelligence',
    },
    fundType: 'competitive_research_funding',
    from: '2020',
    to: '2023',
    investigators: [
      'Andreas Dengel',
      '黄瀬 浩一',
      'Laurence Devillers',
      '石丸 翔也',
    ],
    international: true,
  },
  [kaken('20KK0235')]: {
    ...JSPS,
    number: '20KK0235',
    title: {
      ja: '人の学習を対象とした知能増強に関する国際共同研究',
      en: 'International Collaborative Research on Intelligence Augmentation of Human Learning',
    },
    category: {
      ja: '国際共同研究加速基金(国際共同研究強化(B))',
      en: 'Fund for the Promotion of Joint International Research (Fostering Joint International Research (B))',
    },
    from: '2020-10',
    to: '2024-03',
    investigators: ['黄瀬 浩一', '石丸 翔也', '岩田 基'],
    international: true,
  },
  [kaken('20H04213')]: {
    ...JSPS,
    number: '20H04213',
    title: {
      ja: '人の知識I/Oを加速するセンシングとアクチュエーション',
      en: 'Sensing and Actuation for Accelerating Knowledge I/O by Humans',
    },
    category: {
      ja: '基盤研究(B)',
      en: 'Grant-in-Aid for Scientific Research (B)',
    },
    from: '2020-04',
    to: '2023-03',
    investigators: ['黄瀬 浩一', '石丸 翔也', '岩田 基'],
  },
  [kaken('17K00276')]: {
    ...JSPS,
    number: '17K00276',
    title: {
      en: 'Generating artificial eye movements on a document for an objective readability measurement',
    },
    category: {
      ja: '基盤研究(C)',
      en: 'Grant-in-Aid for Scientific Research (C)',
    },
    from: '2017-04',
    to: '2020-03',
    investigators: ['Andreas Dengel', '石丸 翔也', '黄瀬 浩一'],
  },
  [kaken('17K12728')]: {
    ...JSPS,
    number: '17K12728',
    title: {
      ja: 'Eyetifact：アイウェアデータ変換基盤の開発と実世界行動認識への応用',
      en: 'Eyetifact: Development of a Platform for Eyewear Data Conversion and Its Application to Activity Recognition in the Wild',
    },
    category: {
      ja: '若手研究(B)',
      en: 'Grant-in-Aid for Young Scientists (B)',
    },
    from: '2017-04',
    to: '2020-03',
    investigators: ['石丸 翔也'],
  },
  'https://www.ipa.go.jp/jinzai/mitou/2015/gaiyou_s-4.html': {
    title: {
      ja: '心の状態を可視化するシステムの開発',
      en: 'Development of a System for Visualizing the Mental State',
    },
    organization: {
      ja: '情報処理推進機構',
      en: 'Information-technology Promotion Agency, Japan',
    },
    system: {
      ja: '未踏IT人材発掘・育成事業',
      en: 'MITOU Exploratory IT Human Resources Project',
    },
    fundType: 'others',
    from: '2015',
    to: '2015',
    investigators: ['石丸 翔也'],
  },
}
