// Requires a running local API and migrations 001-013. Creates disposable local records only.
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
  const [otherMember] = await sql`
    INSERT INTO members (name, nickname, line_user_id, phone, approval_status, role)
    VALUES (${`ship-other-${suffix}`}, ${`ship-other-${suffix}`}, ${`ship-other-line-${suffix}`}, ${`so-${suffix}`}, 'Approved', 'User')
    RETURNING member_id
  `
  insertedMemberIds.push(admin.member_id, member.member_id, otherMember.member_id)
  for (const [memberId, username] of [
    [admin.member_id, `ship-admin-${suffix}`], [member.member_id, `ship-user-${suffix}`],
    [otherMember.member_id, `ship-other-${suffix}`],
  ]) {
    await sql`INSERT INTO member_credentials (member_id, username, password_hash) VALUES (${memberId}, ${username}, ${passwordHash})`
  }

  const [series] = await sql`
    INSERT INTO card_series (series_no, is_active, description)
    VALUES (${BigInt(`0x${suffix}`).toString()}, TRUE, 'shipping smoke test')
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
  const imageUrl = 'https://example.test/shipping-card.png'
  const [catalog] = await sql`
    INSERT INTO card_catalog (series_id, character_name, rarity, outfit_name, part, brand, image_url)
    VALUES (${seriesId}, 'Shipping Test', 'PR', 'Test Outfit', 'top', '無品牌', ${imageUrl})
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
  const otherLogin = await request('/api/auth/login', {
    body: { username: `ship-other-${suffix}`, password },
  })
  assert.equal(otherLogin.status, 200)

  const dashboardPath = '/api/admin/dashboard'
  const settingsPath = '/api/admin/shipping/settings'
  const dashboard = async () => {
    const result = await request(dashboardPath, { cookie: adminCookie })
    assert.equal(result.status, 200)
    return result.body.data
  }
  const historyFor = async (cookie, path = '/api/me/shipments') => {
    const result = await request(path, { cookie })
    assert.equal(result.status, 200)
    return result.body.data.shipments
  }
  assert.equal((await request(dashboardPath)).status, 401)
  assert.equal((await request(dashboardPath, { cookie: memberLogin.cookie })).status, 403)
  assert.equal((await request('/api/me/shipments')).status, 401)
  assert.equal((await request(settingsPath)).status, 401)
  assert.equal((await request(settingsPath, { cookie: memberLogin.cookie })).status, 403)
  assert.equal((await request(settingsPath, {
    cookie: memberLogin.cookie, method: 'PATCH', body: { fee_per_card: 1 },
  })).status, 403)
  const settings = await request(settingsPath, { cookie: adminCookie })
  assert.equal(settings.status, 200)
  assert.ok(Number.isInteger(settings.body.data.fee_per_card))
  for (const fee of [-1, 1.5, '5', 2147483648]) {
    assert.equal((await request(settingsPath, {
      cookie: adminCookie, method: 'PATCH', body: { fee_per_card: fee },
    })).status, 400)
  }
  const unchangedSettings = await request(settingsPath, { cookie: adminCookie })
  assert.deepEqual(unchangedSettings.body.data, settings.body.data)
  const baseline = await dashboard()
  const memberStats = await request('/api/admin/members/stats', { cookie: adminCookie })
  assert.equal(memberStats.status, 200)
  assert.equal(baseline.total_members, memberStats.body.data.total_members)
  assert.equal(baseline.pending_registrations, memberStats.body.data.pending_registrations)
  await sql`
    WITH paid_applications AS (
      INSERT INTO order_applications (member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot, status)
      VALUES (${member.member_id}, ${batchId}, ${randomUUID()}, 3, 300, 'Pending'),
        (${member.member_id}, ${batchId}, ${randomUUID()}, 3, 300, 'Revision_Required')
      RETURNING application_id
    )
    INSERT INTO payments (application_id, transfer_last_five, transfer_amount, transfer_at)
    SELECT application_id, '00123', 300, NOW() FROM paid_applications
  `
  await sql`
    INSERT INTO order_applications (member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot, status)
    VALUES (${member.member_id}, ${batchId}, ${randomUUID()}, 3, 300, 'Pending')
  `
  assert.equal((await dashboard()).pending_payment_review, baseline.pending_payment_review + 1)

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
  const draftStats = await dashboard()
  assert.equal(draftStats.total_orders, baseline.total_orders + 1)
  assert.equal(draftStats.incomplete_orders, baseline.incomplete_orders + 1)
  assert.equal(draftStats.recent_orders.find((order) => order.id === orderId)?.drawn_count, 0)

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
  assert.equal((await dashboard()).recent_orders.find((order) => order.id === orderId)?.drawn_count, 2)

  const available = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(available.body.data.cards.length, 2)
  assert.equal(available.body.data.cards[0].name, 'Shipping Test・Test Outfit')

  const feePerCard = settings.body.data.fee_per_card
  const cardIds = available.body.data.cards.map((card) => card.id)
  const createShipment = (cards, amounts = { expected_fee_per_card: feePerCard }) => request('/api/admin/shipping/shipments', {
    cookie: adminCookie,
    body: {
      member_id: String(member.member_id),
      card_instance_ids: cards,
      ...amounts,
    },
  })
  assert.equal((await createShipment(cardIds, { international_shipping_fee: 125 })).status, 400)
  const staleRate = feePerCard === 0 ? 1 : feePerCard - 1
  const staleQuote = await createShipment(cardIds, { expected_fee_per_card: staleRate })
  assert.equal(staleQuote.status, 409)
  assert.equal(staleQuote.body.error.code, 'SHIPPING_FEE_CHANGED')
  assert.deepEqual(await historyFor(memberLogin.cookie), [])
  assert.equal((await createShipment([cardIds[0], cardIds[0]])).status, 409)

  const shipment = await createShipment(cardIds, {
    expected_fee_per_card: feePerCard,
    international_shipping_fee: 1,
  })
  assert.equal(shipment.status, 201)
  shipmentIds.push(shipment.body.data.id)
  assert.equal((await dashboard()).pending_shipments, baseline.pending_shipments + 1)
  const [pendingRecord] = await historyFor(memberLogin.cookie)
  assert.equal(pendingRecord.id, shipment.body.data.id)
  assert.equal(pendingRecord.status, 'Pending')
  assert.equal(pendingRecord.international_shipping_fee, feePerCard * cardIds.length)
  assert.equal(pendingRecord.items[0].image_url, imageUrl)
  assert.equal(pendingRecord.items[0].name, 'Shipping Test・Test Outfittop')
  assert.deepEqual(pendingRecord.items.map((item) => item.card_instance_id), available.body.data.cards.map((card) => card.id))
  assert.ok(Number.isInteger(pendingRecord.items[0].series_number))
  assert.deepEqual(await historyFor(otherLogin.cookie, `/api/me/shipments?member_id=${member.member_id}`), [])

  const noAvailableCards = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(noAvailableCards.body.data.cards.length, 0)
  assert.equal((await createShipment(cardIds)).status, 409)

  const cancelled = await request(`/api/admin/shipping/shipments/${shipment.body.data.id}/cancel`, {
    cookie: adminCookie,
    body: { cancellation_reason: 'smoke test cancel' },
  })
  assert.equal(cancelled.status, 200)
  const historyAfterCancel = await request('/api/admin/shipping/shipments', { cookie: adminCookie })
  const cancelledRecord = historyAfterCancel.body.data.shipments.find((item) => item.id === shipment.body.data.id)
  assert.equal(cancelledRecord.status, 'Cancelled')
  assert.equal(cancelledRecord.cancellation_reason, 'smoke test cancel')
  assert.equal(cancelledRecord.fee, feePerCard * cardIds.length)
  assert.equal((await dashboard()).pending_shipments, baseline.pending_shipments)

  const availableAgain = await request(
    `/api/admin/shipping/available-cards?member_id=${member.member_id}`,
    { cookie: adminCookie },
  )
  assert.equal(availableAgain.body.data.cards.length, 2)
  const secondShipment = await createShipment([availableAgain.body.data.cards[0].id])
  assert.equal(secondShipment.status, 201)
  shipmentIds.push(secondShipment.body.data.id)

  const shipped = await request(`/api/admin/shipping/shipments/${secondShipment.body.data.id}/status`, {
    cookie: adminCookie,
    method: 'PATCH',
    body: { status: 'Shipped' },
  })
  assert.equal(shipped.status, 200)
  const history = await request('/api/admin/shipping/shipments', { cookie: adminCookie })
  assert.equal(history.body.data.shipments.find((item) => item.id === secondShipment.body.data.id).status, 'Shipped')
  assert.equal((await request('/api/admin/shipping/shipments')).status, 401)
  assert.equal((await request('/api/admin/shipping/available-cards?member_id=1', { cookie: memberLogin.cookie })).status, 403)
  const [latest, previous] = await historyFor(memberLogin.cookie)
  assert.equal(latest.id, secondShipment.body.data.id)
  assert.equal(latest.status, 'Shipped')
  assert.equal(latest.international_shipping_fee, feePerCard)
  assert.ok(latest.shipped_at)
  assert.equal(previous.id, shipment.body.data.id)
  assert.equal(previous.status, 'Cancelled')
  assert.equal(previous.cancellation_reason, 'smoke test cancel')
  assert.ok(previous.cancelled_at)
  assert.deepEqual(previous.items, pendingRecord.items)
  assert.equal((await dashboard()).pending_shipments, baseline.pending_shipments)

  const cancelShipped = () => request(`/api/admin/shipping/shipments/${latest.id}/cancel`, {
    cookie: adminCookie,
    body: { cancellation_reason: '卡片已退回' },
  })
  assert.equal((await cancelShipped()).status, 200)
  assert.equal((await cancelShipped()).status, 409)
  const [returned] = await historyFor(memberLogin.cookie)
  assert.equal(returned.status, 'Cancelled')
  assert.equal(returned.shipped_at, latest.shipped_at)
  assert.equal(returned.cancellation_reason, '卡片已退回')
  assert.ok(returned.cancelled_at)
  assert.equal((await request(`/api/admin/shipping/available-cards?member_id=${member.member_id}`, {
    cookie: adminCookie,
  })).body.data.cards.length, 2)

  console.log('PASS: shipped cancellation and card images, dashboard counts, published draw progress, server-calculated fees, stale quote rejection, shipment lifecycle, private member history, admin authorization')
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
    if (batchId) {
      await tx`DELETE FROM payments WHERE application_id IN (SELECT application_id FROM order_applications WHERE batch_id = ${batchId})`
      await tx`DELETE FROM order_applications WHERE batch_id = ${batchId}`
      await tx`DELETE FROM draw_batches WHERE batch_id = ${batchId}`
    }
    if (seriesId) await tx`DELETE FROM card_series WHERE series_id = ${seriesId}`
    for (const id of insertedMemberIds) await tx`DELETE FROM members WHERE member_id = ${id}`
  })
  await sql.end()
}
