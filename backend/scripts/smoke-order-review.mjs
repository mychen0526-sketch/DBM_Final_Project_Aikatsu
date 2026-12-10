import assert from 'node:assert/strict'
import { randomBytes, randomUUID, pbkdf2Sync } from 'node:crypto'
import postgres from 'postgres'

const base = process.env.ORDER_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
}
const sql = postgres(url, { max: 1 })
const tag = randomBytes(6).toString('hex')
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const hash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const memberIds = []
const trigger = `review_test_${tag}`
let triggerCreated = false
let batchId
let price = 300

async function request(path, body, cookie, method) {
  const response = await fetch(`${base}${path}`, { method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
async function member(suffix, role = 'User') {
  const username = `review_${tag}_${suffix}`
  const [row] = await sql`INSERT INTO members (name, nickname, phone, approval_status, role)
    VALUES (${username}, ${username}, ${`09${BigInt('0x' + tag).toString()}${memberIds.length}`}, 'Approved', ${role}) RETURNING member_id::text`
  memberIds.push(row.member_id)
  await sql`INSERT INTO member_credentials (member_id, username, password_hash) VALUES (${row.member_id}, ${username}, ${hash})`
  const login = await request('/api/auth/login', { username, password })
  assert.equal(login.status, 200)
  return { id: row.member_id, cookie: login.cookie }
}

try {
  const a = await member('a'), b = await member('b')
  const admin = await member('admin', 'Admin'), admin2 = await member('admin2', 'Admin')
  const [batch] = await sql`INSERT INTO draw_batches
    (batch_name, series_id, open_at, close_at, exchange_start_at, exchange_end_at, status, unit_price, unit_draw_cnt)
    SELECT ${`review_test_${tag}`}, series_id, NOW() - INTERVAL '1 day', NOW() + INTERVAL '2 days',
      NOW(), NOW() + INTERVAL '5 days', 'Open', ${price}, 10
    FROM card_series ORDER BY series_id LIMIT 1 RETURNING batch_id::text`
  batchId = batch.batch_id
  const batchCode = `B${batchId.padStart(3, '0')}`
  async function application(overrides = {}, cookie = a.cookie) {
    const units = overrides.units ?? 2
    const response = await request('/api/order-applications', { submission_key: randomUUID(), batch_id: batchCode, units,
      transfer_last_five: '00123', transfer_amount: price * units, transfer_at: new Date(Date.now() - 60000).toISOString(), ...overrides }, cookie)
    assert.equal(response.status, 201, JSON.stringify(response.body))
    const app = response.body.data.application
    const list = await request('/api/admin/order-applications', undefined, admin.cookie)
    assert.equal(list.status, 200)
    return list.body.data.applications.find(item => item.id === app.id)
  }
  const review = (app, action = 'approve', body = { payment_id: app.payment_id }, cookie = admin.cookie) =>
    request(`/api/admin/order-applications/${app.id}/${action}`, body, cookie)
  const mine = cookie => request('/api/me/orders', undefined, cookie)
  const orderCount = async app => (await sql`SELECT count(*)::int AS n FROM orders WHERE application_id = ${app.id.slice(3)}`)[0].n

  for (const path of ['/api/admin/order-applications', '/api/admin/orders', '/api/me/orders']) {
    assert.equal((await request(path)).status, 401)
  }
  for (const path of ['/api/admin/order-applications', '/api/admin/orders']) assert.equal((await request(path, undefined, a.cookie)).status, 403)
  const main = await application()
  assert.equal((await review(main, 'approve', { payment_id: main.payment_id, role: 'Admin' }, a.cookie)).status, 403)
  for (const body of [null, [], {}, { payment_id: 'bad' }]) assert.equal((await review(main, 'approve', body)).status, 400)
  for (const reason of [undefined, '', '  ', 'x'.repeat(501)]) {
    assert.equal((await review(main, 'reject', { payment_id: main.payment_id, reason })).status, 400)
  }
  assert.equal((await request('/api/admin/order-applications/APP0/approve', { payment_id: main.payment_id }, admin.cookie)).status, 400)
  assert.equal((await request('/api/admin/order-applications/APP9223372036854775807/approve', { payment_id: main.payment_id }, admin.cookie)).status, 404)
  assert.equal((await review(main, 'approve', { payment_id: '9223372036854775807' })).status, 409)

  const patchPrice = await request(`/api/admin/draw-batches/${batchCode}`, { unit_price: 999 }, admin.cookie, 'PATCH')
  assert.equal(patchPrice.status, 200)
  price = 999
  const forged = { payment_id: main.payment_id, member_id: b.id, total_price: 1, draw_count: 999, status: 'Completed', reviewed_by_admin_id: b.id }
  const approvals = await Promise.all([review(main, 'approve', forged), review(main, 'approve', forged, admin2.cookie)])
  assert.deepEqual(approvals.map(result => result.status).sort(), [200, 409])
  assert.equal(await orderCount(main), 1)
  const created = approvals.find(result => result.status === 200).body.data
  const mineA = (await mine(a.cookie)).body.data.orders
  assert.equal(mineA.length, 1)
  assert.equal(mineA[0].id, created.order_id)
  assert.equal(mineA[0].total_price, 600)
  assert.equal(mineA[0].unit_price_snapshot, 300)
  assert.equal(mineA[0].draw_count, 20)
  assert.equal(mineA[0].status, 'Pending_Draw')
  assert.equal(mineA[0].drawn_count, 0)
  assert.deepEqual(mineA[0].results, [])
  assert.equal(mineA[0].member_id, undefined)
  assert.deepEqual((await mine(b.cookie)).body.data.orders, [])
  assert.deepEqual((await request(`/api/me/orders?member_id=${a.id}`, undefined, b.cookie)).body.data.orders, [])
  const [audit] = await sql`SELECT * FROM order_applications WHERE application_id = ${main.id.slice(3)}`
  assert.equal(audit.status, 'Approved')
  assert.ok(audit.approved_at && audit.last_admin_response_at)
  assert.ok([admin.id, admin2.id].includes(String(audit.reviewed_by_admin_id)))
  assert.equal((await review(main)).status, 409)
  assert.equal((await review(main, 'reject', { payment_id: main.payment_id, reason: 'late rejection' })).status, 409)

  const mismatch = await application({ transfer_amount: 1 })
  const mismatchResult = await review(mismatch)
  assert.equal(mismatchResult.status, 200, '回報金額與應付不同仍可依實際對帳成立訂單')
  assert.equal(await orderCount(mismatch), 1)
  const [mismatchOrder] = await sql`SELECT total_price FROM orders WHERE application_id = ${mismatch.id.slice(3)}`
  assert.equal(mismatchOrder.total_price, 1998)
  const rejectedApp = await application()
  const rejected = await review(rejectedApp, 'reject', { payment_id: rejectedApp.payment_id, reason: '  匯款金額不符，請重新確認  ' })
  assert.equal(rejected.status, 200)
  assert.equal(rejected.body.data.order_id, null)
  assert.equal((await review(rejectedApp)).status, 409)
  const myApplications = (await request('/api/me/order-applications', undefined, a.cookie)).body.data.applications
  assert.equal(myApplications.find(item => item.id === rejectedApp.id).rejection_reason, '匯款金額不符，請重新確認')

  const changed = await application()
  await sql`INSERT INTO payments (application_id, transfer_last_five, transfer_amount, transfer_at)
    VALUES (${changed.id.slice(3)}, '00999', ${price * 2}, NOW())`
  for (const action of ['approve', 'reject']) {
    const result = await review(changed, action, { payment_id: changed.payment_id, reason: 'stale review' })
    assert.equal(result.status, 409)
    assert.equal(result.body.error.code, 'PAYMENT_CHANGED')
  }
  assert.equal(await orderCount(changed), 0)

  const unavailable = await application()
  await sql`UPDATE members SET account_status = 'Suspended' WHERE member_id = ${a.id}`
  assert.equal((await review(unavailable)).body.error.code, 'MEMBER_UNAVAILABLE')
  await sql`UPDATE members SET account_status = 'Active' WHERE member_id = ${a.id}`
  await sql`UPDATE draw_batches SET status = 'Cancelled' WHERE batch_id = ${batchId}`
  assert.equal((await review(unavailable)).body.error.code, 'BATCH_CANCELLED')
  await sql`UPDATE draw_batches SET status = 'Open', close_at = NOW() - INTERVAL '1 minute' WHERE batch_id = ${batchId}`
  assert.equal((await review(unavailable)).status, 200, 'a submitted application can be reviewed after its ordering period closes')
  await sql`UPDATE draw_batches SET close_at = NOW() + INTERVAL '2 days' WHERE batch_id = ${batchId}`

  const race = await application()
  const competition = await Promise.all([review(race), review(race, 'reject', { payment_id: race.payment_id, reason: 'race rejection' }, admin2.cookie)])
  assert.deepEqual(competition.map(result => result.status).sort(), [200, 409])
  const [raceState] = await sql`SELECT status FROM order_applications WHERE application_id = ${race.id.slice(3)}`
  assert.equal(await orderCount(race), raceState.status === 'Approved' ? 1 : 0)

  const rollback = await application()
  const rollbackId = rollback.id.slice(3)
  assert.match(rollbackId, /^\d+$/)
  await sql.unsafe(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.application_id = ${rollbackId} AND NEW.status = 'Approved' THEN
      RAISE EXCEPTION 'intentional review rollback test'; END IF; RETURN NEW; END $$`)
  triggerCreated = true
  await sql.unsafe(`CREATE TRIGGER ${trigger} BEFORE UPDATE ON order_applications FOR EACH ROW EXECUTE FUNCTION ${trigger}()`)
  assert.equal((await review(rollback)).status, 500)
  assert.equal(await orderCount(rollback), 0, 'order insert rolls back when updating approval fails')
  const [rolledBack] = await sql`SELECT status, reviewed_by_admin_id FROM order_applications WHERE application_id = ${rollbackId}`
  assert.equal(rolledBack.status, 'Pending')
  assert.equal(rolledBack.reviewed_by_admin_id, null)
  await sql.unsafe(`DROP TRIGGER ${trigger} ON order_applications`)
  await sql.unsafe(`DROP FUNCTION ${trigger}()`)
  triggerCreated = false
  assert.equal((await review(rollback)).status, 200)

  await sql`UPDATE draw_batches SET unit_price = 0 WHERE batch_id = ${batchId}`
  price = 0
  const free = await application({}, b.cookie)
  const freeOrder = await review(free)
  assert.equal(freeOrder.status, 200)
  const ownB = (await mine(b.cookie)).body.data.orders
  assert.equal(ownB.length, 1)
  assert.equal(ownB[0].total_price, 0)
  assert.ok(!(await mine(a.cookie)).body.data.orders.some(order => order.id === ownB[0].id))
  const adminOrders = (await request('/api/admin/orders', undefined, admin.cookie)).body.data.orders
  assert.ok(adminOrders.some(order => order.id === created.order_id && order.member_id === a.id))
  assert.ok(adminOrders.some(order => order.id === freeOrder.body.data.order_id && order.member_id === b.id))
  console.log('PASS: admin permissions, review validation, stale payment protection, payment matching, snapshot pricing, duplicate/concurrent reviews, approve/reject races, audit fields, rollback after order insert, closed/cancelled batches, zero-price orders and member order isolation')
} finally {
  if (triggerCreated) {
    await sql.unsafe(`DROP TRIGGER IF EXISTS ${trigger} ON order_applications`)
    await sql.unsafe(`DROP FUNCTION IF EXISTS ${trigger}()`)
  }
  for (const id of memberIds) {
    await sql`DELETE FROM orders WHERE member_id = ${id}`
    await sql`DELETE FROM payments p USING order_applications a WHERE p.application_id = a.application_id AND a.member_id = ${id}`
    await sql`DELETE FROM order_applications WHERE member_id = ${id}`
  }
  if (batchId) await sql`DELETE FROM draw_batches WHERE batch_id = ${batchId}`
  for (const id of memberIds) {
    await sql.begin(async tx => {
      await tx`DELETE FROM member_notifications WHERE member_id = ${id}`
      await tx`DELETE FROM members WHERE member_id = ${id}`
    })
  }
  await sql.end()
}
