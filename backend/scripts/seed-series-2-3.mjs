/**
 * 保留第 1 彈圖鑑（85 張）與 batch_id=1（既有訂單依賴），
 * 重建第 2／3 彈假卡面，並把批次收斂成三筆（每彈一筆）。
 *
 *   npm run seed:series-2-3
 */
import postgres from 'postgres'

const url =
  process.env.DATABASE_URL ??
  'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
const parsed = new URL(url)
if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
  throw new Error('此腳本僅允許本機資料庫')
}

const PARTS = ['上衣', '裙子', '鞋子', '飾品']
const RARITIES = ['PR', 'R', 'R', 'N', 'N', 'N']
const ATTRIBUTES = ['cute', 'cool', 'sexy', 'pop']

/** @type {Array<{ seriesNo: string, seriesId: number, description: string, active: boolean, characters: string[], outfitPrefix: string, cardPrefix: string, count: number }>} */
const SERIES_DEFS = [
  {
    seriesNo: '1',
    seriesId: 1,
    description: '第 1 彈｜星光收藏',
    active: true,
    // 第 1 彈卡面不重產，只校正 series／batch
    characters: [],
    outfitPrefix: '',
    cardPrefix: 'E1',
    count: 0,
  },
  {
    seriesNo: '2',
    seriesId: 2,
    description: '第 2 彈｜夢幻舞台',
    active: true,
    characters: ['霧矢葵', '紫吹蘭', '有栖川乙女', '藤堂百合香', '一之瀨楓'],
    outfitPrefix: '夢幻舞台',
    cardPrefix: 'E2',
    count: 20,
  },
  {
    seriesNo: '3',
    seriesId: 3,
    description: '第 3 彈｜彩虹之約',
    active: true,
    characters: ['星宮莓', '大空明', '冰上堇', '夏樹美夜', '紅羽鳥麗'],
    outfitPrefix: '彩虹之約',
    cardPrefix: 'E3',
    count: 20,
  },
]

const BATCHES = [
  {
    batchId: 1,
    seriesId: 1,
    name: '第 1 彈｜星光收藏',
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
    name: '第 2 彈｜夢幻舞台',
    openAt: '2026-11-01T00:00:00+08:00',
    closeAt: '2026-12-15T23:59:59+08:00',
    exchangeStart: '2026-11-20T10:00:00+08:00',
    exchangeEnd: '2026-12-10T23:59:59+08:00',
    status: 'Open',
    unitPrice: 350,
  },
  {
    batchId: 3,
    seriesId: 3,
    name: '第 3 彈｜彩虹之約',
    openAt: '2026-09-01T00:00:00+08:00',
    closeAt: '2026-09-30T23:59:59+08:00',
    exchangeStart: '2026-09-15T10:00:00+08:00',
    exchangeEnd: '2026-09-25T23:59:59+08:00',
    status: 'Closed',
    unitPrice: 320,
  },
]

function fakeCards(def) {
  const cards = []
  for (let i = 1; i <= def.count; i++) {
    const character = def.characters[(i - 1) % def.characters.length]
    const rarity = RARITIES[(i - 1) % RARITIES.length]
    const part = PARTS[(i - 1) % PARTS.length]
    const setNo = Math.floor((i - 1) / PARTS.length) + 1
    const cardCode = `${def.cardPrefix}-${String(i).padStart(2, '0')}_${rarity}`
    const outfit = `${def.outfitPrefix}${setNo}`
    cards.push({
      cardCode,
      character,
      rarity,
      outfit,
      part,
      attribute: ATTRIBUTES[(i - 1) % ATTRIBUTES.length],
      brand: '無品牌',
      // 可重現的假圖（非官方）；僅供本機 UI 預覽
      imageUrl: `https://picsum.photos/seed/${encodeURIComponent(cardCode)}/300/420`,
      sourceUrl: null,
    })
  }
  return cards
}

const sql = postgres(url, { max: 1, prepare: false })

try {
  await sql.begin(async (tx) => {
    // 1) 校正／建立 series 1～3，刪除多餘系列（無圖鑑／批次時）
    for (const def of SERIES_DEFS) {
      const existing = await tx`
        SELECT series_id FROM card_series
        WHERE series_id = ${def.seriesId} OR series_no = ${def.seriesNo}
        ORDER BY series_id LIMIT 1
      `
      if (existing[0]) {
        await tx`
          UPDATE card_series SET
            series_id = ${def.seriesId},
            series_no = ${def.seriesNo},
            is_active = ${def.active},
            description = ${def.description}
          WHERE series_id = ${existing[0].series_id}
        `
      } else {
        await tx`
          INSERT INTO card_series (series_id, series_no, is_active, description)
          VALUES (${def.seriesId}, ${def.seriesNo}, ${def.active}, ${def.description})
        `
      }
    }

    // 2) 刪除非 1 的批次（batch 1 有訂單／申請，只能更新）
    await tx`DELETE FROM draw_batches WHERE batch_id <> 1`

    // 3) 更新／插入三個批次
    for (const b of BATCHES) {
      if (b.batchId === 1) {
        const [row] = await tx`SELECT batch_id FROM draw_batches WHERE batch_id = 1`
        if (!row) {
          throw new Error(
            '找不到 batch_id=1。請先有第一彈批次（或先跑 seed.sql／手動建立）後再執行。',
          )
        }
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

    // 4) 重產第 2／3 彈假卡面（不動 series_id=1）
    for (const def of SERIES_DEFS) {
      if (def.count <= 0) continue
      await tx`DELETE FROM card_catalog WHERE series_id = ${def.seriesId}`
      for (const card of fakeCards(def)) {
        await tx`
          INSERT INTO card_catalog (
            series_id, character_name, rarity, outfit_name, part, attribute, brand,
            image_url, card_code, source_url
          ) VALUES (
            ${def.seriesId}, ${card.character}, ${card.rarity}, ${card.outfit}, ${card.part}, ${card.attribute}, ${card.brand},
            ${card.imageUrl}, ${card.cardCode}, ${card.sourceUrl}
          )
        `
      }
    }

    // 5) 嘗試刪除多餘系列（例如第 4 彈）；若仍被引用則略過
    const extra = await tx`
      SELECT series_id, series_no FROM card_series
      WHERE series_id NOT IN (1, 2, 3)
      ORDER BY series_id
    `
    const removed = []
    for (const row of extra) {
      try {
        await tx`DELETE FROM card_series WHERE series_id = ${row.series_id}`
        removed.push(Number(row.series_id))
      } catch {
        // 仍有 FK 時保留
      }
    }

    await tx`SELECT setval(pg_get_serial_sequence('card_series','series_id'), (SELECT MAX(series_id) FROM card_series))`
    await tx`SELECT setval(pg_get_serial_sequence('card_catalog','catalog_id'), (SELECT MAX(catalog_id) FROM card_catalog))`

    const summary = await tx`
      SELECT
        (SELECT json_agg(json_build_object('series_id', series_id, 'series_no', series_no, 'description', description, 'is_active', is_active) ORDER BY series_id)
           FROM card_series) AS series,
        (SELECT json_agg(json_build_object('batch_id', batch_id, 'batch_name', batch_name, 'series_id', series_id, 'status', status, 'unit_price', unit_price) ORDER BY batch_id)
           FROM draw_batches) AS batches,
        (SELECT json_object_agg(series_id::text, cnt) FROM (
           SELECT series_id, count(*)::int AS cnt FROM card_catalog GROUP BY series_id
         ) t) AS catalog_counts
    `

    console.log(
      JSON.stringify(
        {
          ok: true,
          removed_extra_series: removed,
          series: summary[0].series,
          batches: summary[0].batches,
          catalog_counts: summary[0].catalog_counts,
        },
        null,
        2,
      ),
    )
  })
} finally {
  await sql.end({ timeout: 5 })
}
