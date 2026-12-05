// 本機 API：健康檢查、圖鑑讀取與校正、系統設定、公開批次與管理員批次生命週期。
// 只建立並清除自己的會員、系列、卡面與批次；系統設定在結束前還原。
import assert from 'node:assert/strict'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import postgres from 'postgres'

const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
}

const sql = postgres(url, { max: 1 })
const suffix = randomBytes(3).toString('hex')
const seriesNo = Number(`8${BigInt(`0x${suffix}`).toString()}`)
const otherSeriesNo = seriesNo + 1
const cardCode = `T${suffix}`
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const stored = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const memberIds = []
const seriesIds = []
const catalogIds = []
const batchIds = []
let originalSettings = null
let adminCookie = null

function iso(offsetMs) {
  return new Date(Date.now() + offsetMs).toISOString()
}
const hour = 60 * 60 * 1000
const day = 24 * hour

async function request(path, { cookie, body, method, headers = {}, raw } = {}) {
  const response = await fetch(`${base}${path}`, {
    method: method ?? (body !== undefined || raw !== undefined ? 'POST' : 'GET'),
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'YutoApp',
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers }
}

function catalogBody(seriesNumber, overrides = {}) {
  return {
    series_number: seriesNumber,
    character_name: '測試角色',
    rarity: 'N',
    outfit_name: '測試服裝',
    part: '上衣',
    attribute: 'cute',
    brand: '測試品牌',
    ...overrides,
  }
}

async function insertSeries(seriesNumber) {
  const [row] = await sql`
    INSERT INTO card_series (series_no, is_active, description)
    VALUES (${String(seriesNumber)}, TRUE, ${`api_test_${suffix}`})
    RETURNING series_id::text`
  seriesIds.push(row.series_id)
  return row.series_id
}

async function insertCard(seriesId) {
  const [row] = await sql`
    INSERT INTO card_catalog (series_id, card_code, character_name, rarity, outfit_name, part, attribute, brand)
    VALUES (${seriesId}, ${cardCode}, '測試角色', 'N', '測試服裝', '上衣', 'cute', '測試品牌')
    RETURNING catalog_id::text`
  catalogIds.push(row.catalog_id)
  return `C${row.catalog_id.padStart(3, '0')}`
}

try {
  const health = await request('/api/health')
  assert.equal(health.status, 200)
  assert.equal(health.body.success, true)
  assert.equal(health.body.data.status, 'ok')
  assert.equal(health.body.data.service, 'yuto-aikatsu-api')
  assert.equal(health.body.data.database, 'configured')
  assert.match(health.headers.get('cache-control') ?? '', /no-store/)
  const missing = await request('/api/does-not-exist')
  assert.equal(missing.status, 404)
  assert.equal(missing.body.error.code, 'NOT_FOUND')

  const catalog = await request('/api/catalog')
  assert.equal(catalog.status, 200)
  assert.ok(Array.isArray(catalog.body.data.cards))
  for (const card of catalog.body.data.cards) {
    assert.match(card.catalog_id, /^C\d+$/)
    assert.equal('password_hash' in card, false)
  }

  const publicBatches = await request('/api/draw-batches')
  assert.equal(publicBatches.status, 200)
  assert.ok(Array.isArray(publicBatches.body.data.batches))
  assert.ok(publicBatches.body.data.batches.every(batch => batch.status !== 'Cancelled'))
  const openOnly = await request('/api/draw-batches?open_only=true')
  assert.equal(openOnly.status, 200)
  assert.ok(openOnly.body.data.batches.every(batch => batch.status !== 'Cancelled'))

  for (const role of ['User', 'Admin']) {
    const username = `apitest-${role.toLowerCase()}-${suffix}`
    const [member] = await sql`
      INSERT INTO members (name, nickname, phone, approval_status, role)
      VALUES (${username}, ${username}, ${`09${suffix}${role === 'User' ? '1' : '2'}`}, 'Approved', ${role})
      RETURNING member_id`
    memberIds.push(member.member_id)
    await sql`INSERT INTO member_credentials (member_id, username, password_hash) VALUES (${member.member_id}, ${username}, ${stored})`
  }
  const userLogin = await request('/api/auth/login', { body: { username: `apitest-user-${suffix}`, password } })
  const adminLogin = await request('/api/auth/login', { body: { username: `apitest-admin-${suffix}`, password } })
  assert.equal(userLogin.status, 200)
  assert.equal(adminLogin.status, 200)
  const userCookie = userLogin.headers.get('set-cookie').split(';')[0]
  adminCookie = adminLogin.headers.get('set-cookie').split(';')[0]

  assert.equal((await request('/api/admin/catalog/C001', { method: 'PATCH', body: catalogBody(1) })).status, 401)
  assert.equal((await request('/api/admin/catalog/C001', { cookie: userCookie, method: 'PATCH', body: catalogBody(1) })).status, 403)
  assert.equal((await request('/api/admin/settings')).status, 401)
  assert.equal((await request('/api/site-settings')).status, 401)
  assert.equal((await request('/api/admin/settings', { cookie: userCookie, method: 'PATCH', body: {} })).status, 403)
  assert.equal((await request('/api/admin/draw-batches', { method: 'POST', body: {} })).status, 401)
  assert.equal((await request('/api/admin/draw-batches', { cookie: userCookie, method: 'POST', body: {} })).status, 403)

  await sql`UPDATE members SET approval_status = 'Pending' WHERE member_id = ${memberIds[0]}`
  assert.equal((await request('/api/site-settings', { cookie: userCookie })).status, 403)
  await sql`UPDATE members SET approval_status = 'Approved' WHERE member_id = ${memberIds[0]}`
  const memberSettings = await request('/api/site-settings', { cookie: userCookie })
  assert.equal(memberSettings.status, 200)

  const seriesId = await insertSeries(seriesNo)
  const otherSeriesId = await insertSeries(otherSeriesNo)
  const cardId = await insertCard(seriesId)
  const otherCardId = await insertCard(otherSeriesId)
  for (const [id, body] of [
    ['C0', catalogBody(seriesNo)],
    ['nope', catalogBody(seriesNo)],
    [cardId, []],
    [cardId, catalogBody(seriesNo, { attribute: 'pink' })],
    [cardId, catalogBody(seriesNo, { character_name: ' ' })],
    [cardId, catalogBody(seriesNo, { rarity: 'TOO-LONG' })],
    [cardId, catalogBody(2147483646)],
  ]) {
    const result = await request(`/api/admin/catalog/${id}`, { cookie: adminCookie, method: 'PATCH', body })
    assert.equal(result.status, 400, JSON.stringify(result.body))
    assert.equal(result.body.error.code, 'VALIDATION_ERROR')
  }
  assert.equal((await request('/api/admin/catalog/C999999999', {
    cookie: adminCookie, method: 'PATCH', body: catalogBody(seriesNo),
  })).status, 404)

  const saved = await request(`/api/admin/catalog/${cardId}`, {
    cookie: adminCookie, method: 'PATCH', body: catalogBody(seriesNo, { character_name: '  校正角色  ', attribute: '', brand: ' 校正品牌 ' }),
  })
  assert.equal(saved.status, 200, JSON.stringify(saved.body))
  assert.equal(saved.body.data.card.character_name, '校正角色')
  assert.equal(saved.body.data.card.attribute, null)
  assert.equal(saved.body.data.card.brand, '校正品牌')
  assert.equal(saved.body.data.card.card_code, cardCode)
  const listed = await request('/api/catalog')
  assert.ok(listed.body.data.cards.some(card => card.catalog_id === saved.body.data.card.catalog_id && card.character_name === '校正角色'))
  const conflict = await request(`/api/admin/catalog/${cardId}`, {
    cookie: adminCookie, method: 'PATCH', body: catalogBody(otherSeriesNo, { character_name: '不該搬過去' }),
  })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.body.error.code, 'CATALOG_CONFLICT')
  const [unchanged] = await sql`SELECT character_name FROM card_catalog WHERE catalog_id = ${catalogIds[0]}`
  assert.equal(unchanged.character_name, '校正角色')
  assert.equal(otherCardId.startsWith('C'), true)

  const settings = await request('/api/admin/settings', { cookie: adminCookie })
  assert.equal(settings.status, 200)
  originalSettings = settings.body.data
  assert.deepEqual(Object.keys(originalSettings).sort(), ['account', 'bank', 'bank_code', 'recipient', 'reply_hours'])
  assert.deepEqual(memberSettings.body.data, originalSettings)
  const blocked = await fetch(`${base}/api/admin/settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify(originalSettings),
  })
  assert.equal(blocked.status, 403)
  const malformed = await request('/api/admin/settings', { cookie: adminCookie, method: 'PATCH', raw: '{' })
  assert.equal(malformed.status, 400)
  for (const patch of [
    { ...originalSettings, bank: ' ' },
    { ...originalSettings, bank_code: 'x'.repeat(21) },
    { ...originalSettings, reply_hours: 0 },
    { ...originalSettings, reply_hours: 721 },
    { ...originalSettings, reply_hours: 1.5 },
  ]) {
    const result = await request('/api/admin/settings', { cookie: adminCookie, method: 'PATCH', body: patch })
    assert.equal(result.status, 400, JSON.stringify(result.body))
  }
  const nextHours = originalSettings.reply_hours === 720 ? 719 : originalSettings.reply_hours + 1
  const updatedSettings = await request('/api/admin/settings', {
    cookie: adminCookie, method: 'PATCH',
    body: { ...originalSettings, bank: ' 測試銀行 ', reply_hours: nextHours },
  })
  assert.equal(updatedSettings.status, 200, JSON.stringify(updatedSettings.body))
  assert.equal(updatedSettings.body.data.bank, '測試銀行')
  assert.equal(updatedSettings.body.data.reply_hours, nextHours)
  assert.equal((await request('/api/site-settings', { cookie: userCookie })).body.data.reply_hours, nextHours)
  const restored = await request('/api/admin/settings', { cookie: adminCookie, method: 'PATCH', body: originalSettings })
  assert.equal(restored.status, 200)
  assert.deepEqual(restored.body.data, originalSettings)
  originalSettings = null

  const future = {
    name: `api-test-${suffix}`,
    series_number: seriesNo,
    unit_draw_count: 10,
    unit_price: 100,
    order_open_at: iso(2 * day),
    order_close_at: iso(3 * day),
    exchange_open_at: iso(2 * day),
    exchange_close_at: iso(4 * day),
    description: `should-not-rename-${suffix}`,
  }
  const [seriesBefore] = await sql`SELECT COUNT(*)::int AS count FROM card_series`
  for (const body of [
    { ...future, name: ' ' },
    { ...future, order_close_at: future.order_open_at },
    { ...future, unit_price: -1 },
    { ...future, unit_draw_count: 0 },
    { ...future, series_number: 0 },
    { ...future, series_number: seriesNo + 50 },
    { ...future, series_id: 'S999999991' },
  ]) {
    const result = await request('/api/admin/draw-batches', { cookie: adminCookie, method: 'POST', body })
    assert.equal(result.status, 400, JSON.stringify(result.body))
  }
  const created = await request('/api/admin/draw-batches', { cookie: adminCookie, method: 'POST', body: future })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  const [seriesAfter] = await sql`SELECT COUNT(*)::int AS count FROM card_series`
  assert.equal(seriesAfter.count, seriesBefore.count)
  const [keptName] = await sql`SELECT description FROM card_series WHERE series_id = ${seriesId}`
  assert.equal(keptName.description, `api_test_${suffix}`)
  assert.equal(created.body.data.status, 'Scheduled')
  batchIds.push(created.body.data.id)
  const adminList = await request('/api/admin/draw-batches', { cookie: adminCookie })
  assert.ok(adminList.body.data.batches.some(batch => batch.id === created.body.data.id))
  assert.equal((await request('/api/draw-batches?open_only=true')).body.data.batches.some(batch => batch.id === created.body.data.id), false)

  const opened = await request(`/api/admin/draw-batches/${created.body.data.id}`, {
    cookie: adminCookie, method: 'PATCH',
    body: { order_open_at: iso(-hour), order_close_at: iso(day), unit_price: 0 },
  })
  assert.equal(opened.status, 200, JSON.stringify(opened.body))
  assert.equal(opened.body.data.status, 'Open')
  assert.equal(opened.body.data.unit_price, 0)
  assert.ok((await request('/api/draw-batches?open_only=true')).body.data.batches.some(batch => batch.id === created.body.data.id))

  const stillOpen = await request(`/api/admin/draw-batches/${created.body.data.id}/status`, {
    cookie: adminCookie, method: 'PATCH', body: { status: 'Open' },
  })
  assert.equal(stillOpen.status, 200, JSON.stringify(stillOpen.body))
  assert.equal(stillOpen.body.data.status, 'Open')
  const closed = await request(`/api/admin/draw-batches/${created.body.data.id}`, {
    cookie: adminCookie, method: 'PATCH',
    body: { status: 'Open', order_open_at: iso(-2 * day), order_close_at: iso(-day) },
  })
  assert.equal(closed.status, 200, JSON.stringify(closed.body))
  assert.equal(closed.body.data.status, 'Closed')
  assert.equal((await request('/api/draw-batches?open_only=true')).body.data.batches.some(batch => batch.id === created.body.data.id), false)

  const cancelled = await request(`/api/admin/draw-batches/${created.body.data.id}/status`, {
    cookie: adminCookie, method: 'PATCH', body: { status: 'Cancelled' },
  })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.data.status, 'Cancelled')
  assert.equal((await request('/api/draw-batches')).body.data.batches.some(batch => batch.id === created.body.data.id), false)
  assert.equal((await request('/api/admin/draw-batches', { cookie: adminCookie })).body.data.batches.some(batch => batch.id === created.body.data.id), true)
  assert.equal((await request(`/api/admin/draw-batches/${created.body.data.id}/status`, {
    cookie: adminCookie, method: 'PATCH', body: { status: 'Later' },
  })).status, 400)
  assert.equal((await request(`/api/admin/draw-batches/${created.body.data.id}`, {
    cookie: adminCookie, method: 'PATCH', body: { name: ' ' },
  })).status, 400)
  assert.equal((await request('/api/admin/draw-batches/B999999999', {
    cookie: adminCookie, method: 'PATCH', body: { name: '不存在' },
  })).status, 404)
  assert.equal((await request('/api/admin/draw-batches/B999999999/status', {
    cookie: adminCookie, method: 'PATCH', body: { status: 'Cancelled' },
  })).status, 404)

  const namedSeries = `新系列_${suffix}`
  const { series_number: _seriesNumber, ...withoutSeries } = future
  assert.equal((await request('/api/admin/draw-batches', {
    cookie: adminCookie, method: 'POST', body: { ...withoutSeries, new_series_name: ' ' },
  })).status, 400)
  const named = await request('/api/admin/draw-batches', {
    cookie: adminCookie, method: 'POST',
    body: { ...withoutSeries, name: `api-new-series-${suffix}`, new_series_name: `  ${namedSeries}  ` },
  })
  assert.equal(named.status, 201, JSON.stringify(named.body))
  batchIds.push(named.body.data.id)
  const namedSeriesId = Number(String(named.body.data.series_id).replace(/^S0*/i, ''))
  seriesIds.push(namedSeriesId)
  assert.equal(named.body.data.description, namedSeries)
  assert.notEqual(named.body.data.name, namedSeries)
  const [namedRow] = await sql`SELECT description, (SELECT COUNT(*)::int FROM card_catalog c WHERE c.series_id = card_series.series_id) AS cards FROM card_series WHERE series_id = ${namedSeriesId}`
  assert.equal(namedRow.description, namedSeries)
  assert.equal(namedRow.cards, 0)

  console.log('PASS: health, catalog read/edit, site settings, public batches, admin batch lifecycle')
} finally {
  if (originalSettings && adminCookie) {
    await request('/api/admin/settings', { cookie: adminCookie, method: 'PATCH', body: originalSettings }).catch(() => {})
  }
  if (batchIds.length) {
    const ids = batchIds.map(id => Number(id.replace(/^B0*/i, '')))
    await sql`DELETE FROM draw_batches WHERE batch_id IN ${sql(ids)}`
  }
  if (catalogIds.length) await sql`DELETE FROM card_catalog WHERE catalog_id IN ${sql(catalogIds)}`
  if (seriesIds.length) await sql`DELETE FROM card_series WHERE series_id IN ${sql(seriesIds)}`
  if (memberIds.length) {
    await sql`DELETE FROM member_notifications WHERE member_id IN ${sql(memberIds)}`
    await sql`DELETE FROM members WHERE member_id IN ${sql(memberIds)}`
  }
  await sql.end()
}
