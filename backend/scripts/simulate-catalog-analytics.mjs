import { readFile } from 'node:fs/promises'
import { MongoClient } from 'mongodb'

const catalogFiles = [
  'encore-1-starter.json',
  'classic-215001.json',
  'classic-215007.json',
  'classic-215019.json',
]
const filterPatterns = [
  ['seriesNumber'],
  ['seriesNumber', 'rarity'],
  ['seriesNumber', 'attribute'],
  ['seriesNumber', 'rarity', 'attribute'],
  ['rarity', 'attribute'],
  ['seriesNumber', 'character'],
  ['seriesNumber', 'brand'],
  ['seriesNumber', 'rarity', 'clothingType'],
  ['attribute', 'brand', 'clothingType'],
]
const eventCount = 10_000
const dayInMs = 24 * 60 * 60 * 1000
const end = Date.now() - 60_000

// 固定亂數種子以重現篩選組合與相對時間。每次執行以當下時間為基準。
let randomState = 20261129
function random() {
  randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0
  return randomState / 2 ** 32
}

function pick(options) {
  return options[Math.floor(random() * options.length)]
}

const catalogs = await Promise.all(catalogFiles.map(async (name) => {
  const path = new URL('../../database/catalog/' + name, import.meta.url)
  return JSON.parse(await readFile(path, 'utf8'))
}))

const cards = catalogs.flatMap(({ series, cards }) => cards.map((card) => ({
  seriesNumber: Number(series.series_no),
  character: card.character_name,
  rarity: card.rarity,
  clothingType: ['裙子', '褲子'].includes(card.part) ? '下身' : card.part,
  attribute: card.attribute,
  brand: card.brand,
})))
const filterNames = [...new Set(filterPatterns.flat())]
const options = Object.fromEntries(filterNames.map((name) => {
  const values = cards.map((card) => card[name]).filter(Boolean)
  return [name, [...new Set(values)]]
}))
const counts = new Map()
const mongo = new MongoClient('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 3000 })
const dbName = 'yuto_analytics_simulation'

try {
  const events = mongo.db(dbName).collection('catalog_filter_events')
  for (let start = 0; start < eventCount; start += 1000) {
    const writes = []
    for (let index = start; index < Math.min(start + 1000, eventCount); index++) {
      const pattern = pick(filterPatterns)
      // 約六成事件以同一張卡面提供篩選值，其餘各自從圖鑑抽選條件值。
      // 若該卡面缺少所需欄位，也從圖鑑補選，讓模擬包含可能查無結果的組合。
      const anchor = random() < 0.6 ? pick(cards) : undefined
      const filters = Object.fromEntries(pattern.map((name) => [name, anchor?.[name] || pick(options[name])]))
      const filterEntries = Object.entries(filters)
      const key = JSON.stringify(filters)

      if (!counts.has(key)) {
        const matches = cards.filter((card) => filterEntries.every(([name, value]) => card[name] === value))
        counts.set(key, matches.length)
      }

      const _id = 'simulated-catalog-filter-' + (index + 1)
      writes.push({
        replaceOne: {
          filter: { _id },
          replacement: {
            _id,
            source: 'simulation',
            occurredAt: new Date(end - Math.floor(random() * 29 * dayInMs)),
            filters,
            resultCount: counts.get(key),
          },
          upsert: true,
        },
      })
    }
    await events.bulkWrite(writes)
  }
  console.log('已使用 ' + cards.length + ' 種卡面產生 ' + eventCount + ' 筆模擬資料至 ' + dbName)
} finally {
  await mongo.close()
}
