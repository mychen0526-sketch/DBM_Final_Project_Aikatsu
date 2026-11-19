/**
 * 從 card-search.com 抓取初代アイカツ！指定彈，寫成可匯入的 catalog JSON。
 *
 *   node backend/scripts/build-classic-catalogs.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const SEASONS = [
  {
    productId: '215001',
    seriesNo: '2',
    seriesLabelJa: '第1彈',
    description: '初代アイカツ！｜2012 第1彈',
    demoDescription: '初代アイカツ！｜2012 第1彈',
    expected: 52,
  },
  {
    productId: '215007',
    seriesNo: '3',
    seriesLabelJa: '2014シリーズ第1彈',
    description: '初代アイカツ！｜2014シリーズ第1彈',
    demoDescription: '初代アイカツ！｜2014シリーズ第1彈',
    expected: 64,
  },
  {
    productId: '215019',
    seriesNo: '4',
    seriesLabelJa: '2016シリーズ第1彈',
    description: '初代アイカツ！｜2016シリーズ第1彈',
    demoDescription: '初代アイカツ！｜2016シリーズ第1彈',
    expected: 76,
  },
]

const ATTR = {
  キュート: 'cute',
  クール: 'cool',
  セクシー: 'sexy',
  ポップ: 'pop',
}

const PART = {
  トップス: '上衣',
  ボトムス: '裙子',
  シューズ: '鞋子',
  アクセサリー: '飾品',
  'トップス＆ボトムス': '連身裝',
  フルコーデ: '全套',
}

/** 品牌 → 常見代表偶像（無角色欄時的顯示用近似） */
const BRAND_CHARACTER = {
  'Angely Sugar': '星宮莓',
  'エンジェリーシュガー': '星宮莓',
  'FUTURING GIRL': '霧矢葵',
  'フューチャリングガール': '霧矢葵',
  'SPICY AGEHA': '紫吹蘭',
  'スパイシーアゲハ': '紫吹蘭',
  'Swing ROCK': '一之瀨楓',
  'スイングロック': '一之瀨楓',
  'MAGICAL TOY': '有栖川乙女',
  'マジカルトイ': '有栖川乙女',
  'Dreamy Crown': '姬石來希',
  'ドリーミークラウン': '大空明',
  'LoLi GoThiC': '藤堂百合香',
  'ロリゴシック': '藤堂百合香',
  'ViVid Kiss': '夏樹美夜',
  'ヴィヴィッドキス': '夏樹美夜',
  'HAPPY RAINBOW': '繪理香',
  'Aurora Fantasy': '姬矢菫',
  'Bohemian Sky': '神崎美月',
  'Sangria Rosa': '紅羽鳥麗',
  'Dolly devil': '黑澤凜',
  'LOVE MOONRISE': '神崎美月',
  'Dance Fusion': '冰上堇',
  'Retro Clover': '大地之音',
}

const IMAGE_BASE = 'https://card-search.com/card-img/aikatsu/aikatsu/l/'
const SOURCE_BASE = 'https://card-search.com/aikatsu/cards/'

function decodeHtml(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

function parseSeasonHtml(html) {
  const cards = []
  const re =
    /href="\/aikatsu\/cards\/([^"]+)"[\s\S]*?title="[^"]*">([^<]+)<\/span>\s*<span[^>]*>\1<\/span>\s*<span[^>]*>([^<]+)<\/span>\s*(?:<span[^>]*>([^<]*)<\/span>)?\s*(?:<span[^>]*>([^<]*)<\/span>)?\s*<\/div>\s*<p[^>]*>([^<]+)<\/p>/g
  let match
  while ((match = re.exec(html))) {
    const rawCode = match[1]
    const rarity = match[2].trim()
    const partJa = decodeHtml(match[3].trim())
    const maybeTypeOrBrand = decodeHtml((match[4] || '').trim())
    const maybeBrand = decodeHtml((match[5] || '').trim())
    const outfit = decodeHtml(match[6].trim())

    let attribute = null
    let brand = ''
    if (ATTR[maybeTypeOrBrand]) {
      attribute = ATTR[maybeTypeOrBrand]
      brand = maybeBrand
    } else if (maybeTypeOrBrand) {
      // 飾品等常無タイプ，第二欄可能是品牌
      brand = maybeTypeOrBrand
    }

    const part = PART[partJa] ?? partJa
    // 褲子：名稱含パンツ且部位為裙子時改標
    const finalPart = part === '裙子' && /パンツ/.test(outfit) ? '褲子' : part
    const character = BRAND_CHARACTER[brand] || '未標示'
    const cardCode = `${rawCode}_${rarity}`

    cards.push({
      card_code: cardCode,
      character_name: character,
      rarity,
      outfit_name: outfit,
      outfit_name_original: outfit,
      part: finalPart,
      attribute: attribute ?? inferAccessoryAttribute(outfit, brand),
      brand: brand || '無品牌',
      source_card_id: rawCode,
    })
  }
  return cards
}

function inferAccessoryAttribute(outfit, brand) {
  if (BRAND_CHARACTER[brand]) {
    // 以品牌常見屬性粗分（僅飾品缺タイプ時）
    const brandAttr = {
      'Angely Sugar': 'cute',
      'エンジェリーシュガー': 'cute',
      'FUTURING GIRL': 'cool',
      'フューチャリングガール': 'cool',
      'SPICY AGEHA': 'sexy',
      'スパイシーアゲハ': 'sexy',
      'Swing ROCK': 'cool',
      'MAGICAL TOY': 'pop',
      'Dreamy Crown': 'cute',
      'ViVid Kiss': 'pop',
      'HAPPY RAINBOW': 'pop',
      'LoLi GoThiC': 'cool',
      'Aurora Fantasy': 'cute',
      'Bohemian Sky': 'sexy',
      'Sangria Rosa': 'sexy',
      'Dolly devil': 'sexy',
      'LOVE MOONRISE': 'sexy',
      'Dance Fusion': 'cool',
      'Retro Clover': 'pop',
    }
    if (brandAttr[brand]) return brandAttr[brand]
  }
  if (/キス|エンジェル|リボン|ピンク|オーロラ/.test(outfit)) return 'cute'
  if (/コズミック|ブラック|ブルー|ゴス/.test(outfit)) return 'cool'
  if (/アゲハ|パープル|セクシー|ローズ/.test(outfit)) return 'sexy'
  if (/レインボー|イエロー|ポップ|ピエロ/.test(outfit)) return 'pop'
  return 'cute'
}

async function buildOne(season) {
  const url = `https://card-search.com/aikatsu/seasons/${season.productId}`
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 YutoCatalogBuilder/0.1' } })
  if (!res.ok) throw new Error(`無法讀取 ${url}（HTTP ${res.status}）`)
  const html = await res.text()
  const cards = parseSeasonHtml(html)
  if (cards.length !== season.expected) {
    throw new Error(`${season.seriesLabelJa} 預期 ${season.expected} 張，實際解析 ${cards.length} 張`)
  }
  // 抽樣確認圖片可連
  for (const sample of cards.slice(0, 3)) {
    const imageUrl = `${IMAGE_BASE}${sample.source_card_id}.webp`
    const head = await fetch(imageUrl, { method: 'HEAD', signal: AbortSignal.timeout(15000) })
    if (!head.ok) throw new Error(`圖片無法讀取：${imageUrl}`)
  }

  const payload = {
    source: {
      name: `これまでのアイカツ！ ${season.seriesLabelJa}（非公式整理／卡圖來自公式リスト縮小圖）`,
      url,
      verified_at: new Date().toISOString().slice(0, 10),
      total_cards_in_source: cards.length,
      included_cards: cards.length,
      product_id: season.productId,
      note: '初代機台卡面佔位資料；角色依品牌常見偶像近似標示，無品牌者為「未標示」。屬性來自列表タイプ，飾品缺タイプ時為推斷。',
    },
    series: {
      series_no: season.seriesNo,
      description: season.description,
      demo_description: season.demoDescription,
    },
    image_base_url: IMAGE_BASE,
    source_image_base_url: IMAGE_BASE,
    cards: cards.map(({ source_card_id, brand, ...card }) => ({
      ...card,
      // import 腳本用 card_code + image_base 組圖；這裡保留 original id 供組檔名
      _image_file: `${source_card_id}.webp`,
      _source_path: source_card_id,
      brand,
    })),
  }
  return payload
}

async function main() {
  const outDir = resolve('database/catalog')
  await mkdir(outDir, { recursive: true })
  const summary = []
  for (const season of SEASONS) {
    const payload = await buildOne(season)
    // import-catalog 用 image_base + card_code.webp；改成用 source id 的檔名
    // 因此把 image_base 設成完整可由 card_code 對應的方式：改寫 import 或把 card_code 設成檔名相容。
    // 這裡改為：image 網址直接寫進每張卡，並讓後續 seed 腳本走專用匯入。
    const file = resolve(outDir, `classic-${season.productId}.json`)
    await writeFile(file, JSON.stringify(payload, null, 2) + '\n', 'utf8')
    summary.push({
      file,
      seriesNo: season.seriesNo,
      description: season.description,
      cards: payload.cards.length,
      attributes: payload.cards.reduce((acc, c) => {
        acc[c.attribute] = (acc[c.attribute] || 0) + 1
        return acc
      }, {}),
    })
  }
  console.log(JSON.stringify({ ok: true, summary }, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
