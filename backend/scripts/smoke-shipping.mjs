// Requires a running local API and migrations 001-012. Creates disposable local records only.
import assert from 'node:assert/strict'
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto'
import postgres from 'postgres'

const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) {
    throw new Error('此 smoke test 僅允許連線至本機 API 與資料庫')
  }
}

const sql = postgres(url, { max: 1 })
const suffix = randomBytes(6).toString('hex')
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const passwordHash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const insertedMemberIds = []
let seriesId
let batchId
let catalogId
let orderId
let drawResultId
let shipmentIds = []

async function request(path, { cookie, body, method } = {}) {
  const response = await fetch(`${base}${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'YutoApp',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie')?.split(';')[0],
  }
}

try {
  const [admin] = await sql`
    INSERT INTO members (name, nickname, line_user_id, phone, approval_status, role)
    VALUES (${`ship-admin-${suffix}`}, ${`ship-admin-${suffix}`}, ${`ship-admin-line-${suffix}`}, ${`sa-${suffix}`}, 'Approved', 'Admin')
    RETURNING member_id
  `
  const [member] = await sql`
    INSERT INTO members (name, nickname, line_user_id, phone, approval_status, role)
    VALUES (${`ship-user-${suffix}`}, ${`ship-user-${suffix}`}, ${`ship-user-line-${suffix}`}, ${`su-${suffix}`}, 'Approved', 'User')
    RETURNING member_id
  `
  insertedMemberIds.push(admin.member_id, member.member_id)
  for (const [memberId, username] of [[admin.member_id, `ship-admin-${suffix}`], [member.member_id, `ship-user-${suffix}`]]) {
    await sql`INSERT INTO member_credentials (member_id, username, password_hash) VALUES (${memberId}, ${username}, ${passwordHash})`
  }

  const [series] = await sql`
    INSERT INTO card_series (series_no, is_active, description)
    VALUES (${`S${suffix}`}, TRUE, 'shipping smoke test')
    RETURNING series_id
  `
  seriesId = series.series_id
  const [batch] = await sql`
    INSERT INTO draw_batches (
      batch_name, series_id, open_at, close_at, exchange_start_at,
      exchange_end_at, status, unit_price, unit_draw_cnt
    ) VALUES (
      ${`shipping-${suffix}`}, ${seriesId}, NOW(), NOW() + INTERVAL '1 day',
      NOW(), NOW() + INTERVAL '2 days', 'Closed', 300, 3
    ) RETURNING batch_id
  `
  batchId = batch.batch_id
  const [catalog] = await sql`
    INSERT INTO card_catalog (series_id, character_name, rarity, outfit_name, part)
    VALUES (${seriesId}, 'Shipping Test', 'PR', 'Test Outfit', 'top')
    RETURNING catalog_id
  `
  catalogId = catalog.catalog_id

  const adminLogin = await request('/api/auth/login', {
    body: { username: `ship-admin-${suffix}`, password },
  })
  assert.equal(adminLogin.status, 200)
  const adminCookie = adminLogin.cookie
  const memberLogin = await request('/api/auth/login', {
    body: { username: `ship-user-${suffix}`, password },
  })
  assert.equal(memberLogin.status, 200)

  const createdOrder = await request('/api/admin/orders', {
    cookie: adminCookie,
    body: {
      submission_key: randomUUID(),
      member_id: String(member.member_id),
      batch_id: `B${String(batchId).padStart(3, '0')}`,
      draw_count: 3,
      expected_unit_price: 300,
      expected_unit_draw_count: 3,
    },
  })
  assert.equal(createdOrder.status, 201)
  orderId = createdOrder.body.data.order.id

  const recorded = await request('/api/admin/draw-results', {
    cookie: adminCookie,
    body: {
      submission_key: randomUUID(),
      order_id: orderId,
      drawn_at: new Date().toISOString(),
      items: [{ catalog_id: `C${String(catalogId).padStart(3, '0')}`, quantity: 2 }],
    },
  })
  assert.equal(recorded.status, 201)
  assert.equal(recorded.body.data.result.card_count, 2)
  assert.equal(recorded.body.data.result.status, 'Draft')
  drawResultId = recorded.body.data.result.id

  const availableBeforePublish = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(availableBeforePublish.status, 200)
  assert.equal(availableBeforePublish.body.data.cards.length, 0)

  const published = await request(`/api/admin/draw-results/${drawResultId}/publish`, {
    cookie: adminCookie,
    body: {},
  })
  assert.equal(published.status, 200)
  assert.equal(published.body.data.created_cards, 2)

  const available = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(available.body.data.cards.length, 2)
  assert.equal(available.body.data.cards[0].name, 'Shipping Test・Test Outfit')

  const createShipment = (cards, fee) => request('/api/admin/shipping/shipments', {
    cookie: adminCookie,
    body: {
      member_id: String(member.member_id),
      card_instance_ids: cards,
      international_shipping_fee: fee,
    },
  })
  const shipment = await createShipment(available.body.data.cards.map((card) => card.id), 125)
  assert.equal(shipment.status, 201)
  shipmentIds.push(shipment.body.data.id)

  const noAvailableCards = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(noAvailableCards.body.data.cards.length, 0)
  assert.equal((await createShipment(available.body.data.cards.map((card) => card.id), 125)).status, 409)

  const cancelled = await request(`/api/admin/shipping/shipments/${shipment.body.data.id}/cancel`, {
    cookie: adminCookie,
    body: { cancellation_reason: 'smoke test cancel' },
  })
  assert.equal(cancelled.status, 200)
  const historyAfterCancel = await request('/api/admin/shipping/shipments', { cookie: adminCookie })
  const cancelledRecord = historyAfterCancel.body.data.shipments.find((item) => item.id === shipment.body.data.id)
  assert.equal(cancelledRecord.status, 'Cancelled')
  assert.equal(cancelledRecord.cancellation_reason, 'smoke test cancel')
  assert.equal(cancelledRecord.fee, 125)

  const availableAgain = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(availableAgain.body.data.cards.length, 2)
  const secondShipment = await createShipment([availableAgain.body.data.cards[0].id], 90)
  assert.equal(secondShipment.status, 201)
  shipmentIds.push(secondShipment.body.data.id)

  const shipped = await request(`/api/admin/shipping/shipments/${secondShipment.body.data.id}/status`, {
    cookie: adminCookie,
    method: 'PATCH',
    body: { status: 'Shipped' },
  })
  assert.equal(shipped.status, 200)
  assert.equal((await request(`/api/admin/shipping/shipments/${secondShipment.body.data.id}/cancel`, {
    cookie: adminCookie,
    body: { cancellation_reason: 'too late' },
  })).status, 409)

  const history = await request('/api/admin/shipping/shipments', { cookie: adminCookie })
  assert.equal(history.body.data.shipments.find((item) => item.id === secondShipment.body.data.id).status, 'Shipped')
  assert.equal((await request('/api/admin/shipping/shipments')).status, 401)
  assert.equal((await request('/api/admin/shipping/available-cards?member_id=1', { cookie: memberLogin.cookie })).status, 403)

  console.log('PASS: published-card availability, order/draw persistence, shipment transaction, duplicate prevention, fee/history persistence, cancellation release, shipped lock, admin authorization')
} finally {
  await sql.begin(async (tx) => {
    for (const id of shipmentIds) {
      const shipmentId = Number(String(id).replace(/^S/i, ''))
      await tx`DELETE FROM shipment_items WHERE shipment_id = ${shipmentId}`
      await tx`DELETE FROM shipments WHERE shipment_id = ${shipmentId}`
    }
    if (orderId) {
      const numericOrderId = Number(String(orderId).replace(/^O/i, ''))
      await tx`DELETE FROM shipment_items WHERE card_instance_id IN (SELECT ci.instance_id FROM card_instances ci JOIN draw_results dr ON dr.result_id = ci.result_id WHERE dr.order_id = ${numericOrderId})`
      await tx`DELETE FROM card_instances WHERE result_id IN (SELECT result_id FROM draw_results WHERE order_id = ${numericOrderId})`
      await tx`DELETE FROM draw_results WHERE order_id = ${numericOrderId}`
      await tx`DELETE FROM orders WHERE order_id = ${numericOrderId}`
    }
    if (catalogId) await tx`DELETE FROM card_catalog WHERE catalog_id = ${catalogId}`
    if (batchId) await tx`DELETE FROM draw_batches WHERE batch_id = ${batchId}`
    if (seriesId) await tx`DELETE FROM card_series WHERE series_id = ${seriesId}`
    for (const id of insertedMemberIds) await tx`DELETE FROM members WHERE member_id = ${id}`
  })
  await sql.end()
}
