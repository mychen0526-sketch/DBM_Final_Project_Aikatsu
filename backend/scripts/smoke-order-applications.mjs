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
const prefix = `orders_test_${tag}`
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const hash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const memberIds = []
const batchIds = []
const trigger = `order_test_${tag}`
let triggerCreated = false

async function request(path, { body, cookie, method, headers } = {}) {
  const response = await fetch(`${base}${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}

async function member(suffix, role = 'User') {
  const username = `${prefix}_${suffix}`
  const phone = `09${BigInt(`0x${tag}`).toString()}${memberIds.length}`
  const [row] = await sql`INSERT INTO members (name, nickname, phone, approval_status, role)
    VALUES (${username}, ${username}, ${phone}, 'Approved', ${role}) RETURNING member_id::text`
  memberIds.push(row.member_id)
  await sql`INSERT INTO member_credentials (member_id, username, password_hash) VALUES (${row.member_id}, ${username}, ${hash})`
  const login = await request('/api/auth/login', { body: { username, password } })
  assert.equal(login.status, 200)
  return { id: row.member_id, cookie: login.cookie }
}

async function batch(state, price = 305) {
  const [row] = await sql`
    INSERT INTO draw_batches (batch_name, series_id, open_at, close_at, exchange_start_at, exchange_end_at, status, unit_price, unit_draw_cnt)
    SELECT ${`${prefix}_${state}`}, series_id,
      ${state === 'scheduled' ? new Date(Date.now() + 86400000) : new Date(Date.now() - 86400000)},
      ${state === 'closed' ? new Date(Date.now() - 3600000) : new Date(Date.now() + 172800000)},
      NOW(), NOW() + INTERVAL '10 days', ${state === 'cancelled' ? 'Cancelled' : 'Open'}, ${price}, 7
    FROM card_series ORDER BY series_id LIMIT 1 RETURNING batch_id::text
  `
  batchIds.push(row.batch_id)
  return `B${row.batch_id.padStart(3, '0')}`
}

try {
  const a = await member('a')
  const b = await member('b')
  const admin = await member('admin', 'Admin')
  const open = await batch('open')
  const input = { submission_key: randomUUID(), batch_id: open, units: 2,
    transfer_last_five: '00123', transfer_amount: 600, transfer_at: new Date(Date.now() - 60000).toISOString() }
  const post = (body = input, cookie = a.cookie) => request('/api/order-applications', { body, cookie })
  const mine = cookie => request('/api/me/order-applications', { cookie })
  assert.equal((await request('/api/order-applications', { body: input })).status, 401)
  assert.equal((await mine()).status, 401)
  assert.equal((await request('/api/order-applications', { body: input, cookie: a.cookie, headers: { 'X-Requested-With': '' } })).status, 403)
  for (const value of [0, -1, 1.5, 11, '2']) assert.equal((await post({ ...input, units: value })).status, 400)
  for (const patch of [{ transfer_last_five: '1234' }, { transfer_last_five: 'ABCDE' }, { transfer_amount: -1 },
    { transfer_amount: 1.5 }, { transfer_amount: 2147483648 }, { transfer_at: 'bad' }, { transfer_at: '2026-02-30T00:00:00Z' },
    { transfer_at: new Date(Date.now() + 3600000).toISOString() }, { submission_key: 'bad' }, { batch_id: 'B0' }]) {
    assert.equal((await post({ ...input, ...patch })).status, 400)
  }
  const malformed = await fetch(`${base}/api/order-applications`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', Cookie: a.cookie }, body: '{' })
  assert.equal(malformed.status, 400)
  for (const value of [null, [], 'text']) assert.equal((await post(value)).status, 400)
  assert.equal((await post({ ...input, batch_id: 'B9223372036854775807' })).status, 404)
  for (const state of ['scheduled', 'closed', 'cancelled']) {
    assert.equal((await post({ ...input, batch_id: await batch(state) })).status, 409)
  }
  const closing = await batch('closing')
  await sql`UPDATE draw_batches SET close_at = clock_timestamp() + INTERVAL '1 second' WHERE batch_id = ${closing.slice(1)}`
  let delayed
  await sql.begin(async tx => {
    await tx`SELECT batch_id FROM draw_batches WHERE batch_id = ${closing.slice(1)} FOR UPDATE`
    delayed = post({ ...input, batch_id: closing })
    await new Promise(resolve => setTimeout(resolve, 2000))
  })
  assert.equal((await delayed).status, 409, 'a request waiting for a lock must still respect the deadline')
  const forged = { ...input, member_id: b.id, status: 'Approved', amount: 1, draw_count: 999, unit_price_snapshot: 1 }
  const concurrent = await Promise.all([post(forged), post(forged), post(forged)])
  for (const result of concurrent) assert.equal(result.status, 201, JSON.stringify(result.body))
  const created = concurrent[0].body.data.application
  for (const result of concurrent) assert.equal(result.body.data.application.id, created.id)
  assert.equal(created.draw_count, 14)
  assert.equal(created.amount, 610)
  assert.equal(created.actual_amount, 600)
  assert.equal(created.status, 'Pending')
  assert.equal(created.transfer_last_five, '00123')
  const [stored] = await sql`SELECT a.*, (SELECT count(*)::int FROM payments p WHERE p.application_id = a.application_id) AS payment_count
    FROM order_applications a WHERE member_id = ${a.id}`
  assert.equal(String(stored.member_id), a.id)
  assert.equal(stored.payment_count, 1)
  assert.equal((await post({ ...input, transfer_amount: 17 })).status, 409)
  assert.equal((await mine(a.cookie)).body.data.applications.length, 1)
  assert.deepEqual((await mine(b.cookie)).body.data.applications, [])
  assert.deepEqual((await request(`/api/me/order-applications?member_id=${a.id}`, { cookie: b.cookie })).body.data.applications, [])
  const patch = (body, cookie = admin.cookie) => request(`/api/admin/draw-batches/${open}`, { body, cookie, method: 'PATCH' })
  assert.equal((await patch({ unit_draw_count: 8 }, a.cookie)).status, 403)
  assert.equal((await patch({ unit_draw_count: 8 })).status, 400)
  assert.equal((await patch({ unit_price: 310 })).status, 200)
  const previous = (await mine(a.cookie)).body.data.applications[0]
  assert.equal(previous.unit_price_snapshot, 305)
  assert.equal(previous.amount, 610)
  assert.equal((await post()).body.data.application.id, created.id)
  assert.equal((await patch({ status: 'Cancelled' })).status, 200)
  assert.equal((await post({ ...input, submission_key: randomUUID() })).status, 409)
  assert.equal((await post()).body.data.application.id, created.id, 'retry returns existing application even after batch closes')

  const free = await batch('free', 0)
  const freeInput = { ...input, submission_key: randomUUID(), batch_id: free, units: 1, transfer_amount: 0 }
  const freeResult = await post(freeInput, b.cookie)
  assert.equal(freeResult.status, 201)
  assert.equal(freeResult.body.data.application.amount, 0)
  assert.equal((await mine(b.cookie)).body.data.applications.length, 1)
  assert.equal((await mine(a.cookie)).body.data.applications.length, 1)

  // 只對本次測試會員注入付款寫入失敗，確認不留下半筆申請。
  assert.match(a.id, /^\d+$/)
  await sql.unsafe(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.transfer_last_five = '99999' AND EXISTS
        (SELECT 1 FROM order_applications WHERE application_id = NEW.application_id AND member_id = ${a.id})
      THEN RAISE EXCEPTION 'intentional order smoke test failure'; END IF;
      RETURN NEW;
    END $$`)
  triggerCreated = true
  await sql.unsafe(`CREATE TRIGGER ${trigger} BEFORE INSERT ON payments FOR EACH ROW EXECUTE FUNCTION ${trigger}()`)
  assert.equal((await post({ ...freeInput, submission_key: randomUUID(), transfer_last_five: '99999' })).status, 500)
  const [after] = await sql`SELECT count(*)::int AS count FROM order_applications WHERE member_id = ${a.id}`
  assert.equal(after.count, 1, 'failed payment must roll back its application')
  console.log('PASS: authentication, validation, batch periods, trusted server pricing, member isolation, payment leading zeros, concurrent retry uniqueness, snapshots, frozen batch units, zero-price batches and payment failure rollback')
} finally {
  if (triggerCreated) {
    await sql.unsafe(`DROP TRIGGER IF EXISTS ${trigger} ON payments`)
    await sql.unsafe(`DROP FUNCTION IF EXISTS ${trigger}()`)
  }
  for (const id of memberIds) {
    await sql`DELETE FROM payments p USING order_applications a WHERE p.application_id = a.application_id AND a.member_id = ${id}`
    await sql`DELETE FROM order_applications WHERE member_id = ${id}`
  }
  for (const id of batchIds) await sql`DELETE FROM draw_batches WHERE batch_id = ${id}`
  for (const id of memberIds) {
    await sql.begin(async tx => {
      await tx`DELETE FROM member_notifications WHERE member_id = ${id}`
      await tx`DELETE FROM members WHERE member_id = ${id}`
    })
  }
  await sql.end()
}
