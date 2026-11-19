import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

function text(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new Error(`${label} 必須為 1–${maxLength} 字的文字`)
  }
  return value.trim()
}

function httpsBase(value, label) {
  const url = new URL(text(value, label, 450))
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/')) {
    throw new Error(`${label} 必須是以 / 結尾的 HTTPS 目錄網址`)
  }
  return url
}

/** 先驗證整份資料，通過後才允許開始資料庫交易。 */
export function parseCatalogData(input) {
  if (!input || typeof input !== 'object' || !input.series || !input.source || !Array.isArray(input.cards) || !input.cards.length) {
    throw new Error('卡面資料須包含 source、series 和非空的 cards 陣列')
  }
  const seriesNo = text(input.series.series_no, 'series_no', 20)
  if (!/^[1-9][0-9]*$/.test(seriesNo) || !Number.isSafeInteger(Number(seriesNo))) {
    throw new Error('series_no 必須為正整數字串')
  }
  if (input.source.included_cards !== input.cards.length ||
      !Number.isSafeInteger(input.source.total_cards_in_source) || input.source.total_cards_in_source < input.cards.length) {
    throw new Error('來源的收錄筆數與 cards 陣列不一致')
  }
  const sourcePage = new URL(text(input.source.url, 'source.url', 500))
  if (sourcePage.protocol !== 'https:' || sourcePage.username || sourcePage.password) {
    throw new Error('來源頁面須使用 HTTPS')
  }
  const imageBase = httpsBase(input.image_base_url, 'image_base_url')
  const sourceBase = httpsBase(input.source_image_base_url, 'source_image_base_url')
  const seen = new Set()
  const cards = input.cards.map((card, index) => {
    if (!card || typeof card !== 'object') throw new Error(`第 ${index + 1} 筆卡面格式不正確`)
    const code = text(card.card_code, 'card_code', 50)
    const rarity = text(card.rarity, 'rarity', 5)
    if (!/^[A-Z0-9]+-[0-9]+_[A-Z0-9]{1,5}$/.test(code) || !/^[A-Z0-9]{1,5}$/.test(rarity) || !code.endsWith(`_${rarity}`)) {
      throw new Error(`卡號與稀有度不一致或格式不正確：${code}`)
    }
    if (seen.has(code)) throw new Error(`資料檔內卡號重複：${code}`)
    seen.add(code)
    const imageUrl = new URL(`${code}.webp`, imageBase).href
    const sourceUrl = new URL(`${code}_b.webp`, sourceBase).href
    if (imageUrl.length > 500 || sourceUrl.length > 500) throw new Error(`圖片網址過長：${code}`)
    const attribute = text(card.attribute, 'attribute', 10).toLowerCase()
    if (!['cute', 'cool', 'sexy', 'pop'].includes(attribute)) {
      throw new Error(`屬性必須為 cute/cool/sexy/pop：${code}`)
    }
    return {
      card_code: code,
      character_name: text(card.character_name, 'character_name', 100),
      rarity,
      outfit_name: text(card.outfit_name, 'outfit_name', 100),
      outfit_name_original: text(card.outfit_name_original, 'outfit_name_original', 100),
      part: text(card.part, 'part', 50),
      attribute,
      brand: text(card.brand, 'brand', 50),
      image_url: imageUrl,
      source_url: sourceUrl,
    }
  })
  return {
    seriesNo,
    description: text(input.series.description, 'series.description', 500),
    demoDescription: input.series.demo_description ?? null,
    sourcePage: sourcePage.href,
    cards,
  }
}

async function checkImages(cards) {
  const urls = [...new Set(cards.flatMap(card => [card.image_url, card.source_url]))]
  for (let index = 0; index < urls.length; index += 4) {
    await Promise.all(urls.slice(index, index + 4).map(async url => {
      const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15000) })
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
        throw new Error(`圖片無法讀取：${url}（HTTP ${response.status}）`)
      }
    }))
  }
  return urls.length
}

// 只辨識原 seed_catalog.sql 的四種無圖示範款式，不清空整張表。
const demoCards = [
  ['1', '星宮莓', 'PR', '夢幻', '上衣'],
  ['1', '霧矢葵', 'R', '天空', '鞋子'],
  ['1', '星宮莓', 'R', '星光', '鞋子'],
  ['2', '有栖川乙女', 'R', '甜心', '裙子'],
]

async function importCards(data, replaceDemo) {
  const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('此工具目前僅允許匯入本機資料庫')
  }
  const sql = postgres(url, { max: 1, connect_timeout: 5 })
  try {
    return await sql.begin(async tx => {
      await tx`LOCK TABLE card_series, card_catalog IN SHARE ROW EXCLUSIVE MODE`
      const seriesRows = await tx`SELECT series_id, description FROM card_series WHERE series_no = ${data.seriesNo}`
      if (seriesRows.length > 1) throw new Error(`彈數 ${data.seriesNo} 有多筆系列資料，請先確認系列對應`)
      let series = seriesRows[0]
      if (!series) {
        const insertedSeries = await tx`INSERT INTO card_series (series_no, is_active, description)
          VALUES (${data.seriesNo}, TRUE, ${data.description}) RETURNING series_id`
        series = insertedSeries[0]
      } else if (replaceDemo && (!series.description || series.description === data.demoDescription)) {
        await tx`UPDATE card_series SET description = ${data.description} WHERE series_id = ${series.series_id}`
      }
      const removed = []
      if (replaceDemo) {
        for (const [seriesNo, character, rarity, outfit, part] of demoCards) {
          const rows = await tx`
            DELETE FROM card_catalog c USING card_series s
            WHERE s.series_id = c.series_id AND s.series_no = ${seriesNo}
              AND c.character_name = ${character} AND c.rarity = ${rarity}
              AND c.outfit_name = ${outfit} AND c.part = ${part}
              AND c.card_code IS NULL AND c.image_url IS NULL AND c.source_url IS NULL
            RETURNING c.*
          `
          removed.push(...rows)
        }
      }
      let backupPath = null
      if (removed.length) {
        backupPath = resolve('.cache/catalog-backups', `demo-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
        await mkdir(dirname(backupPath), { recursive: true })
        await writeFile(backupPath, JSON.stringify(removed, null, 2), { encoding: 'utf8', flag: 'wx' })
      }
      const existing = await tx`SELECT card_code FROM card_catalog WHERE series_id = ${series.series_id} AND card_code IS NOT NULL`
      const existingCodes = new Set(existing.map(row => row.card_code))
      let inserted = 0
      let updated = 0
      for (const card of data.cards) {
        await tx`
          INSERT INTO card_catalog (series_id, card_code, character_name, rarity, outfit_name, part, attribute, brand, image_url, source_url)
          VALUES (${series.series_id}, ${card.card_code}, ${card.character_name}, ${card.rarity},
            ${card.outfit_name}, ${card.part}, ${card.attribute}, ${card.brand}, ${card.image_url}, ${card.source_url})
          ON CONFLICT (series_id, card_code) WHERE card_code IS NOT NULL
          DO UPDATE SET character_name = EXCLUDED.character_name, rarity = EXCLUDED.rarity,
            outfit_name = EXCLUDED.outfit_name, part = EXCLUDED.part, attribute = EXCLUDED.attribute,
            brand = EXCLUDED.brand, image_url = EXCLUDED.image_url, source_url = EXCLUDED.source_url
        `
        if (existingCodes.has(card.card_code)) updated++
        else inserted++
      }
      const [total] = await tx`SELECT count(*)::int AS count FROM card_catalog`
      return { inserted, updated, replacedDemo: removed.length, totalCards: total.count, backupPath }
    })
  } finally {
    await sql.end({ timeout: 2 })
  }
}

async function main() {
  const args = process.argv.slice(2)
  const supportedFlags = new Set(['--dry-run', '--check-images', '--replace-demo'])
  for (const flag of args.filter(arg => arg.startsWith('--'))) {
    if (!supportedFlags.has(flag)) throw new Error(`不支援的選項：${flag}`)
  }
  const files = args.filter(arg => !arg.startsWith('--'))
  if (files.length > 1) throw new Error('一次只能匯入一份卡面資料檔')
  const file = files[0] ?? fileURLToPath(new URL('../../database/catalog/encore-1-starter.json', import.meta.url))
  const data = parseCatalogData(JSON.parse(await readFile(file, 'utf8')))
  const imagesChecked = args.includes('--check-images') ? await checkImages(data.cards) : 0
  if (args.includes('--dry-run')) {
    console.table(data.cards.map(({ card_code, character_name, rarity, outfit_name, part, attribute, brand }) => ({ card_code, character_name, rarity, outfit_name, part, attribute, brand })))
    console.log(JSON.stringify({ dryRun: true, series: data.seriesNo, cards: data.cards.length, imagesChecked, source: data.sourcePage }))
    return
  }
  const result = await importCards(data, args.includes('--replace-demo'))
  console.log(JSON.stringify({ ...result, imagesChecked }))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => {
    console.error(`卡面匯入失敗：${error.message}`)
    process.exitCode = 1
  })
}
