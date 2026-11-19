import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import postgres from 'postgres'

const base = process.env.CATALOG_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
}
const sql = postgres(url, { max: 1 })
const tag = randomBytes(4).toString('hex')
const suffix = BigInt(`0x${tag}`).toString()
const ids = []
try {
  for (const [index, seriesNo] of [`70${suffix}`, `9${suffix}`, `8${suffix}`].entries()) {
    const [row] = await sql`INSERT INTO card_series(series_no,is_active,description)
      VALUES(${seriesNo},${index !== 1},${index === 2 ? null : `series_test_${tag}`})
      RETURNING series_id::text`
    ids.push(row.series_id)
  }
  for (let n = 0; n < 2; n++) {
    await sql`INSERT INTO card_catalog(series_id,character_name,rarity,outfit_name,part,brand)
      VALUES(${ids[1]},${`series_test_${tag}`},'N','測試服裝','上衣','無品牌')`
  }
  const response = await fetch(`${base}/api/card-series`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('cache-control'), /no-store/)
  const { success, data } = await response.json()
  assert.equal(success, true)
  const series = data.series
  assert.deepEqual(series.map(item => item.series_number), series.map(item => item.series_number).sort((a, b) => a - b))
  const byId = new Map(series.map(item => [item.id, item]))
  const get = index => byId.get(`S${ids[index].padStart(3, '0')}`)
  assert.equal(get(0).card_count, 0, '包含尚無卡面的系列')
  assert.equal(get(1).card_count, 2, '款式數不因停用而隱藏')
  assert.equal(get(1).is_active, false)
  assert.equal(get(2).description, null)
  assert.ok(series.indexOf(get(1)) < series.indexOf(get(0)), '以彈數數值排序而不是文字或建立順序')
  console.log('Card series: public access, numeric ordering, empty/inactive series, counts and nullable description passed.')
} finally {
  if (ids.length) {
    await sql`DELETE FROM card_catalog WHERE series_id IN ${sql(ids)}`
    await sql`DELETE FROM card_series WHERE series_id IN ${sql(ids)}`
  }
  await sql.end()
}
