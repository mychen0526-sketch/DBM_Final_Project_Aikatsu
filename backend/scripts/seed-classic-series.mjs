/**
 * 保留アンコール第 1 彈圖鑑與 batch_id=1，
 * 以初代アイカツ！三彈真實卡表取代／擴充第 2～4 彈。
 *
 *   npm run seed:classic-series
 *
 * 請先執行：node backend/scripts/build-classic-catalogs.mjs
 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import postgres from 'postgres'

const url =
  process.env.DATABASE_URL ??
  'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) {
  throw new Error('此腳本僅允許本機資料庫')
}

const IMAGE_BASE = 'https://card-search.com/card-img/aikatsu/aikatsu/l/'
const SOURCE_PAGE_BASE = 'https://card-search.com/aikatsu/cards/'

const SERIES = [
  {
    seriesId: 1,
    seriesNo: '1',
    description: 'アイカツ！アンコール｜2026シリーズ第1彈',
    active: true,
    catalogFile: null, // 不動第 1 彈正式圖鑑
  },
  {
    seriesId: 2,
    seriesNo: '2',
    description: '初代アイカツ！｜2012 第1彈',
    active: true,
    catalogFile: 'database/catalog/classic-215001.json',
  },
  {
    seriesId: 3,
    seriesNo: '3',
    description: '初代アイカツ！｜2014シリーズ第1彈',
    active: true,
    catalogFile: 'database/catalog/classic-215007.json',
  },
  {
    seriesId: 4,
    seriesNo: '4',
    description: '初代アイカツ！｜2016シリーズ第1彈',
    active: true,
    catalogFile: 'database/catalog/classic-215019.json',
  },
]

const BATCHES = [
  {
    batchId: 1,
    seriesId: 1,
    name: 'アイカツ！アンコール｜第1彈',
    openAt: '2026-10-01T00:00:00+08:00',
    closeAt: '2026-12-31T23:59:59+08:00',
    exchangeStart: '2026-10-16T10:00:00+08:00',
    exchangeEnd: '2026-12-20T23:59:59+08:00',
    status: 'Open',
    unitPrice: 300,
  },
  {
    batchId: 2,
    seriesId: 2,
    name: '初代アイカツ！｜2012 第1彈',
    openAt: '2026-11-01T00:00:00+08:00',
    closeAt: '2026-12-15T23:59:59+08:00',
    exchangeStart: '2026-11-20T10:00:00+08:00',
    exchangeEnd: '2026-12-10T23:59:59+08:00',
    status: 'Open',
    unitPrice: 280,
  },
  {
    batchId: 3,
    seriesId: 3,
    name: '初代アイカツ！｜2014シリーズ第1彈',
    openAt: '2026-09-01T00:00:00+08:00',
    closeAt: '2026-09-30T23:59:59+08:00',
    exchangeStart: '2026-09-15T10:00:00+08:00',
    exchangeEnd: '2026-09-25T23:59:59+08:00',
    status: 'Closed',
    unitPrice: 300,
  },
  {
    batchId: 4,
    seriesId: 4,
    name: '初代アイカツ！｜2016シリーズ第1彈',
    openAt: '2026-08-01T00:00:00+08:00',
    closeAt: '2026-08-31T23:59:59+08:00',
    exchangeStart: '2026-08-10T10:00:00+08:00',
    exchangeEnd: '2026-08-25T23:59:59+08:00',
    status: 'Closed',
    unitPrice: 320,
  },
]

async function loadCatalog(relativePath) {
  const raw = JSON.parse(await readFile(resolve(relativePath), 'utf8'))
  if (!Array.isArray(raw.cards) || !raw.cards.length) {
    throw new Error(`無效的卡面檔：${relativePath}`)
  }
  return raw.cards.map((card) => {
    const sourceId = card._source_path
    if (!sourceId) throw new Error(`缺少 _source_path：${card.card_code}`)
    if (!['cute', 'cool', 'sexy', 'pop'].includes(card.attribute)) {
      throw new Error(`屬性無效：${card.card_code}`)
    }
    if (typeof card.brand !== 'string' || !card.brand.trim() || card.brand.trim().length > 50) {
      throw new Error(`品牌無效：${card.card_code}`)
    }
    return {
      card_code: card.card_code,
      character_name: card.character_name,
      rarity: card.rarity,
      outfit_name: card.outfit_name,
      part: card.part,
      attribute: card.attribute,
      brand: card.brand.trim(),
      image_url: `${IMAGE_BASE}${sourceId}.webp`,
      source_url: `${SOURCE_PAGE_BASE}${sourceId}`,
    }
  })
}

const sql = postgres(url, { max: 1, prepare: false })

try {
  await sql.begin(async (tx) => {
    for (const def of SERIES) {
      const existing = await tx`
        SELECT series_id FROM card_series
        WHERE series_id = ${def.seriesId} OR series_no = ${def.seriesNo}
        ORDER BY series_id LIMIT 1
      `
      if (existing[0]) {
        await tx`
          UPDATE card_series SET
            series_no = ${def.seriesNo},
            is_active = ${def.active},
            description = ${def.description}
          WHERE series_id = ${existing[0].series_id}
        `
        // 若 series_id 不一致，盡量對齊（通常已是目標 id）
        if (Number(existing[0].series_id) !== def.seriesId) {
          await tx`
            UPDATE card_series SET series_id = ${def.seriesId}
            WHERE series_id = ${existing[0].series_id}
          `
        }
      } else {
        await tx`
          INSERT INTO card_series (series_id, series_no, is_active, description)
          VALUES (${def.seriesId}, ${def.seriesNo}, ${def.active}, ${def.description})
        `
      }
    }

    await tx`DELETE FROM draw_batches WHERE batch_id <> 1`

    for (const b of BATCHES) {
      if (b.batchId === 1) {
        const [row] = await tx`SELECT batch_id FROM draw_batches WHERE batch_id = 1`
        if (!row) throw new Error('找不到 batch_id=1，請先建立第一彈批次')
        await tx`
          UPDATE draw_batches SET
            batch_name = ${b.name},
            series_id = ${b.seriesId},
            open_at = ${b.openAt},
            close_at = ${b.closeAt},
            exchange_start_at = ${b.exchangeStart},
            exchange_end_at = ${b.exchangeEnd},
            status = ${b.status},
            unit_price = ${b.unitPrice},
            unit_draw_cnt = 10
          WHERE batch_id = 1
        `
      } else {
        await tx`
          INSERT INTO draw_batches (
            batch_id, batch_name, series_id, open_at, close_at,
            exchange_start_at, exchange_end_at, status, unit_price, unit_draw_cnt
          ) VALUES (
            ${b.batchId}, ${b.name}, ${b.seriesId}, ${b.openAt}, ${b.closeAt},
            ${b.exchangeStart}, ${b.exchangeEnd}, ${b.status}, ${b.unitPrice}, 10
          )
        `
      }
    }

    await tx`SELECT setval(pg_get_serial_sequence('draw_batches','batch_id'), (SELECT MAX(batch_id) FROM draw_batches))`

    for (const def of SERIES) {
      if (!def.catalogFile) continue
      const cards = await loadCatalog(def.catalogFile)
      await tx`DELETE FROM card_catalog WHERE series_id = ${def.seriesId}`
      for (const card of cards) {
        await tx`
          INSERT INTO card_catalog (
            series_id, character_name, rarity, outfit_name, part, attribute, brand,
            image_url, card_code, source_url
          ) VALUES (
            ${def.seriesId}, ${card.character_name}, ${card.rarity}, ${card.outfit_name},
            ${card.part}, ${card.attribute}, ${card.brand}, ${card.image_url}, ${card.card_code}, ${card.source_url}
          )
        `
      }
    }

    // 刪除多餘系列（無圖鑑／批次時）
    const extra = await tx`
      SELECT series_id FROM card_series
      WHERE series_id NOT IN (1, 2, 3, 4)
      ORDER BY series_id
    `
    const removed = []
    for (const row of extra) {
      try {
        await tx`DELETE FROM card_series WHERE series_id = ${row.series_id}`
        removed.push(Number(row.series_id))
      } catch {
        // FK 仍引用則略過
      }
    }

    await tx`SELECT setval(pg_get_serial_sequence('card_series','series_id'), (SELECT MAX(series_id) FROM card_series))`
    await tx`SELECT setval(pg_get_serial_sequence('card_catalog','catalog_id'), (SELECT MAX(catalog_id) FROM card_catalog))`

    const summary = await tx`
      SELECT
        (SELECT json_agg(json_build_object(
          'series_id', series_id, 'series_no', series_no,
          'description', description, 'is_active', is_active
        ) ORDER BY series_id) FROM card_series) AS series,
        (SELECT json_agg(json_build_object(
          'batch_id', batch_id, 'batch_name', batch_name,
          'series_id', series_id, 'status', status, 'unit_price', unit_price
        ) ORDER BY batch_id) FROM draw_batches) AS batches,
        (SELECT json_object_agg(series_id::text, cnt) FROM (
          SELECT series_id, count(*)::int AS cnt FROM card_catalog GROUP BY series_id
        ) t) AS catalog_counts
    `

    console.log(JSON.stringify({
      ok: true,
      removed_extra_series: removed,
      series: summary[0].series,
      batches: summary[0].batches,
      catalog_counts: summary[0].catalog_counts,
    }, null, 2))
  })
} finally {
  await sql.end({ timeout: 5 })
}
