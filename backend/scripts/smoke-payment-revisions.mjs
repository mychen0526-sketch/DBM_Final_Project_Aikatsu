import assert from 'node:assert/strict'
import { randomBytes, randomUUID, pbkdf2Sync, createHash } from 'node:crypto'
import postgres from 'postgres'

const base = process.env.ORDER_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
const sql = postgres(url, { max: 1 })
const tag = randomBytes(5).toString('hex'), password = randomBytes(24).toString('hex'), salt = randomBytes(16).toString('hex')
const hash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const members = [], trigger = `revision_test_${tag}`
let batchId, triggerCreated = false
async function snapshot() {
  const data = {}
  for (const table of ['members', 'draw_batches', 'orders', 'order_applications', 'payments', 'draw_results', 'card_instances']) {
    data[table] = await sql`SELECT * FROM ${sql(table)} ORDER BY 1`
  }
  return createHash('sha256').update(JSON.stringify(data)).digest('hex')
}
const before = await snapshot()
async function req(path, body, member) {
  const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', ...(member ? { Cookie: member.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
try {
  for (const role of ['User', 'User', 'Admin', 'Admin']) {
    const username = `revision_${tag}_${members.length}`
    const [row] = await sql`INSERT INTO members(name,nickname,phone,role,approval_status)
      VALUES(${username},${username},${`09${BigInt('0x' + tag).toString()}${members.length}`},${role},'Approved') RETURNING member_id::text`
    members.push({ id: row.member_id })
    await sql`INSERT INTO member_credentials(member_id,username,password_hash) VALUES(${row.member_id},${username},${hash})`
    const login = await req('/api/auth/login', { username, password }); assert.equal(login.status, 200)
    members.at(-1).cookie = login.cookie
  }
  const [a, b, admin, admin2] = members
  const [batch] = await sql`INSERT INTO draw_batches(batch_name,series_id,open_at,close_at,exchange_start_at,exchange_end_at,status,unit_price,unit_draw_cnt)
    SELECT ${`revision_test_${tag}`},series_id,NOW()-INTERVAL '1 day',NOW()+INTERVAL '2 days',NOW(),NOW()+INTERVAL '5 days','Open',300,10
    FROM card_series ORDER BY series_id LIMIT 1 RETURNING batch_id::text`
  batchId = batch.batch_id
  async function application() {
    const response = await req('/api/order-applications', { submission_key: randomUUID(), batch_id: `B${batchId.padStart(3, '0')}`,
      units: 2, transfer_last_five: '00123', transfer_amount: 200, transfer_at: new Date(Date.now() - 60000).toISOString() }, a)
    assert.equal(response.status, 201, JSON.stringify(response.body))
    return response.body.data.application
  }
  const main = await application(), cancelled = await application(), rollback = await application()
  const review = (app, action = 'request-revision', actor = admin, extra = {}) => req(`/api/admin/order-applications/${app.id}/${action}`,
    { payment_id: app.payment_id, reason: '請確認實際匯款金額與後五碼', ...extra }, actor)
  const input = (app, amount = 200) => ({ submission_key: randomUUID(), payment_id: app.payment_id,
    transfer_last_five: '00012', transfer_amount: amount, transfer_at: new Date(Date.now() - 120000).toISOString() })
  const correction = (app, body, actor = a) => req(`/api/order-applications/${app.id}/payment-corrections`, body, actor)
  const paymentRows = app => sql`SELECT * FROM payments WHERE application_id=${app.id.slice(3)} ORDER BY payment_id`
  const body = input(main)
  assert.equal((await correction(main, body, null)).status, 401)
  assert.equal((await review(main, 'request-revision', a)).status, 403)
  assert.equal((await correction(main, { ...body, member_id: a.id }, b)).status, 404)
  assert.equal((await correction(main, body)).status, 409, 'Pending 不接受直接改付款')
  for (const reason of [undefined, '', '  ', 'x'.repeat(501)]) assert.equal((await review(main, 'request-revision', admin, { reason })).status, 400)
  assert.equal((await review(main, 'request-revision', admin, { payment_id: '9223372036854775807' })).body.error.code, 'PAYMENT_CHANGED')
  const reviews = await Promise.all([review(main), review(main, 'request-revision', admin2)])
  assert.deepEqual(reviews.map(item => item.status).sort(), [200, 409])
  assert.equal(reviews.find(item => item.status === 200).body.data.status, 'Revision_Required')
  for (const bad of [null, [], {}, { ...body, submission_key: 'bad' }, { ...body, payment_id: '0' },
    { ...body, transfer_last_five: '1234' }, { ...body, transfer_amount: '600' }, { ...body, transfer_amount: -1 },
    { ...body, transfer_amount: 1.5 }, { ...body, transfer_amount: 2147483648 }, { ...body, transfer_at: '2026-02-30T00:00:00Z' },
    { ...body, transfer_at: new Date(Date.now() + 3600000).toISOString() }, { ...body, extra: 'x'.repeat(4096) }]) {
    assert.equal((await correction(main, bad)).status, 400)
  }
  assert.equal((await correction(main, { ...body, payment_id: '9223372036854775807' })).body.error.code, 'PAYMENT_CHANGED')
  // 已截止仍可補正原申請；改價不改變舊申請的應付金額。
  await sql`UPDATE draw_batches SET close_at=NOW()-INTERVAL '1 minute',status='Closed',unit_price=999 WHERE batch_id=${batchId}`
  const parallel = await Promise.all([correction(main, body), correction(main, body), correction(main, body)])
  parallel.forEach(item => assert.equal(item.status, 200, JSON.stringify(item.body)))
  assert.equal(parallel.filter(item => !item.body.data.already_submitted).length, 1)
  const updated = parallel[0].body.data.application
  assert.equal(updated.amount, 600); assert.equal(updated.draw_count, 20); assert.equal(updated.unit_price_snapshot, 300)
  assert.equal(updated.status, 'Pending'); assert.equal(updated.rejection_reason, null); assert.equal(updated.transfer_last_five, '00012')
  assert.equal(updated.actual_amount, 400)
  assert.equal(updated.payments.length, 2)
  assert.equal(updated.payments[0].transfer_amount, 200)
  assert.equal(updated.payments[1].transfer_amount, 200)
  assert.notEqual(updated.payment_id, main.payment_id)
  const rows = await paymentRows(main)
  assert.equal(rows.length, 2); assert.equal(rows[0].transfer_amount, 200)
  assert.equal(rows[0].revision_reason, '請確認實際匯款金額與後五碼'); assert.ok(rows[0].revision_requested_at)
  assert.ok([admin.id, admin2.id].includes(String(rows[0].revision_requested_by_id)))
  assert.equal(String(rows[1].supersedes_payment_id), main.payment_id)
  assert.equal((await correction(main, { ...body, transfer_amount: 601 })).body.error.code, 'SUBMISSION_CONFLICT')
  assert.equal((await correction(updated, input(updated))).body.error.code, 'APPLICATION_NOT_REVISION_REQUIRED')
  assert.equal((await review(main, 'approve')).body.error.code, 'PAYMENT_CHANGED', '舊畫面不可核准新的付款')
  assert.equal((await review(updated)).status, 200)
  const replay = await correction(main, body)
  assert.equal(replay.body.data.application.status, 'Revision_Required', '重試不得將之後的補正要求改回 Pending')
  const body2 = input(updated)
  const second = await correction(updated, body2); assert.equal(second.status, 200)
  assert.equal(second.body.data.application.actual_amount, 600)
  assert.equal((await paymentRows(main)).length, 3)
  const approved = await review(second.body.data.application, 'approve', admin2)
  assert.equal(approved.status, 200)
  const [order] = await sql`SELECT * FROM orders WHERE application_id=${main.id.slice(3)}`
  assert.equal(order.total_price, 600); assert.equal(order.draw_cnt, 20)
  assert.equal((await correction(main, body)).body.data.application.status, 'Approved')
  assert.equal((await correction(second.body.data.application, input(second.body.data.application))).status, 409)

  assert.equal((await review(cancelled)).status, 200)
  await sql`UPDATE draw_batches SET status='Cancelled' WHERE batch_id=${batchId}`
  assert.equal((await correction(cancelled, input(cancelled))).body.error.code, 'BATCH_CANCELLED')
  assert.equal((await paymentRows(cancelled)).length, 1)
  await sql`UPDATE draw_batches SET status='Closed' WHERE batch_id=${batchId}`
  assert.equal((await review(rollback)).status, 200)
  // 驗證新增回報之後、回到 Pending 之前的失敗會一起回滾。
  await sql.unsafe(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.application_id=${rollback.id.slice(3)} AND NEW.status='Pending' THEN RAISE EXCEPTION 'revision test rollback'; END IF; RETURN NEW; END $$`)
  await sql.unsafe(`CREATE TRIGGER ${trigger} BEFORE UPDATE ON order_applications FOR EACH ROW EXECUTE FUNCTION ${trigger}()`)
  triggerCreated = true
  const rollbackInput = input(rollback)
  assert.equal((await correction(rollback, rollbackInput)).status, 500)
  assert.equal((await paymentRows(rollback)).length, 1)
  const [still] = await sql`SELECT status FROM order_applications WHERE application_id=${rollback.id.slice(3)}`
  assert.equal(still.status, 'Revision_Required')
  await sql.unsafe(`DROP TRIGGER ${trigger} ON order_applications`)
  await sql.unsafe(`DROP FUNCTION ${trigger}()`); triggerCreated = false
  assert.equal((await correction(rollback, rollbackInput)).status, 200)
  assert.deepEqual((await req('/api/me/order-applications', undefined, b)).body.data.applications, [])
  console.log('Payment corrections: permissions, validation, audit history, stale payment guard, parallel retries, multiple rounds, snapshot pricing, cancellation and rollback passed.')
} finally {
  if (triggerCreated) {
    await sql.unsafe(`DROP TRIGGER IF EXISTS ${trigger} ON order_applications`)
    await sql.unsafe(`DROP FUNCTION IF EXISTS ${trigger}()`)
  }
  for (const member of members) {
    await sql`DELETE FROM orders WHERE member_id=${member.id}`
    await sql`DELETE FROM payments WHERE application_id IN (SELECT application_id FROM order_applications WHERE member_id=${member.id})`
    await sql`DELETE FROM order_applications WHERE member_id=${member.id}`
  }
  if (batchId) await sql`DELETE FROM draw_batches WHERE batch_id=${batchId}`
  for (const member of members) {
    await sql.begin(async tx => {
      await tx`DELETE FROM member_notifications WHERE member_id = ${member.id}`
      await tx`DELETE FROM members WHERE member_id = ${member.id}`
    })
  }
  const after = await snapshot()
  await sql.end()
  assert.equal(after, before, '既有業務資料須完全保留')
}
