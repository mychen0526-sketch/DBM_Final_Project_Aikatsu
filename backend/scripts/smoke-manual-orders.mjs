import assert from 'node:assert/strict'
import { randomBytes, randomUUID, pbkdf2Sync } from 'node:crypto'
import postgres from 'postgres'
const base = process.env.ORDER_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
const sql = postgres(url, { max: 1 })
const tag = randomBytes(5).toString('hex'), password = randomBytes(24).toString('hex'), salt = randomBytes(16).toString('hex')
const hash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password,salt,600000,32,'sha256').toString('hex')}`
const members = [], batches = []
async function req(path, body, cookie, method) {
  const response = await fetch(`${base}${path}`, { method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
try {
  for (const role of ['User','User','Admin']) {
    const username = `manual_${tag}_${members.length}`
    const [member] = await sql`INSERT INTO members(name,nickname,phone,role,approval_status)
      VALUES(${username},${username},${`09${BigInt('0x'+tag).toString()}${members.length}`},${role},'Approved') RETURNING member_id::text`
    members.push({ id:member.member_id })
    await sql`INSERT INTO member_credentials(member_id,username,password_hash) VALUES(${member.member_id},${username},${hash})`
    const login = await req('/api/auth/login',{ username,password }); assert.equal(login.status,200)
    members.at(-1).cookie = login.cookie
  }
  const [a,b,admin] = members
  async function batch(price=333, units=10, status='Closed') {
    const [row] = await sql`INSERT INTO draw_batches(batch_name,series_id,open_at,close_at,exchange_start_at,exchange_end_at,status,unit_price,unit_draw_cnt)
      SELECT ${`manual_${tag}`},series_id,NOW()-INTERVAL '5 days',NOW()-INTERVAL '1 day',NOW(),NOW()+INTERVAL '1 day',${status},${price},${units}
      FROM card_series ORDER BY series_id LIMIT 1 RETURNING batch_id::text`
    batches.push(row.batch_id); return `B${row.batch_id.padStart(3,'0')}`
  }
  const bid = await batch()
  const input = { submission_key:randomUUID(),member_id:a.id,batch_id:bid,draw_count:15,expected_unit_price:333,expected_unit_draw_count:10 }
  const post = (body=input,cookie=admin.cookie) => req('/api/admin/orders',body,cookie)
  const mine = member => req('/api/me/orders',undefined,member.cookie)
  assert.equal((await req('/api/admin/orders',input)).status,401)
  assert.equal((await post({...input,role:'Admin'},a.cookie)).status,403)
  for (const body of [null,[],{}, {...input,submission_key:'bad'}, {...input,member_id:'-1'}, {...input,batch_id:'B0'}]) assert.equal((await post(body)).status,400)
  for (const draw_count of [0,-1,1.5,'15',2147483648]) assert.equal((await post({...input,draw_count})).status,400)
  for (const patch of [{expected_unit_draw_count:0},{expected_unit_price:-1},{expected_unit_price:'333'}]) assert.equal((await post({...input,...patch})).status,400)
  assert.equal((await post({...input,extra:'x'.repeat(4096)})).status,400)
  assert.equal((await post({...input,member_id:'9223372036854775807'})).status,404)
  assert.equal((await post({...input,batch_id:'B9223372036854775807'})).status,404)
  const forged = {...input,total_price:1,unit_price_snapshot:1,application_id:'1',source_application_id:'APP001',created_by_admin_id:b.id,status:'Completed'}
  const responses = await Promise.all([post(forged),post(forged),post(forged)])
  assert.deepEqual(responses.map(response=>response.status).sort(),[200,200,201])
  const order = responses[0].body.data.order
  for (const response of responses) assert.equal(response.body.data.order.id,order.id)
  assert.equal(responses.filter(response=>response.body.data.already_created).length,2)
  assert.equal(order.total_price,500)
  assert.equal(order.unit_price_snapshot,333)
  assert.equal(order.draw_count,15)
  assert.equal(order.status,'Pending_Draw')
  assert.equal(order.source_application_id,null)
  assert.equal(order.created_by_admin_id,admin.id)
  const [record] = await sql`SELECT * FROM orders WHERE member_id=${a.id}`
  assert.equal(record.application_id,null)
  assert.equal(String(record.created_by_admin_id),admin.id)
  assert.equal(record.manual_submission_key,input.submission_key)
  const own = (await mine(a)).body.data.orders
  assert.equal(own.length,1); assert.equal(own[0].id,order.id); assert.equal(own[0].created_by_admin_id,undefined)
  assert.deepEqual((await mine(b)).body.data.orders,[])
  assert.deepEqual((await req(`/api/me/orders?member_id=${a.id}`,undefined,b.cookie)).body.data.orders,[])
  assert.equal((await post({...input,draw_count:16})).body.error.code,'SUBMISSION_CONFLICT')
  assert.equal((await req(`/api/admin/draw-batches/${bid}`,{unit_draw_count:11},admin.cookie,'PATCH')).status,400)
  assert.equal((await req(`/api/admin/draw-batches/${bid}`,{unit_price:500},admin.cookie,'PATCH')).status,200)
  assert.equal((await post()).status,200,'existing order replay preserves original quote')
  assert.equal((await post({...input,submission_key:randomUUID()})).body.error.code,'BATCH_PRICE_CHANGED')
  const fresh = await post({...input,submission_key:randomUUID(),expected_unit_price:500})
  assert.equal(fresh.status,201); assert.equal(fresh.body.data.order.total_price,750)
  assert.equal((await mine(a)).body.data.orders.find(row=>row.id===order.id).total_price,500)
  await sql`UPDATE members SET account_status='Suspended' WHERE member_id=${b.id}`
  assert.equal((await post({...input,submission_key:randomUUID(),member_id:b.id,expected_unit_price:500})).body.error.code,'MEMBER_UNAVAILABLE')
  await sql`UPDATE members SET account_status='Active',approval_status='Pending' WHERE member_id=${b.id}`
  assert.equal((await post({...input,submission_key:randomUUID(),member_id:b.id,expected_unit_price:500})).body.error.code,'MEMBER_UNAVAILABLE')
  await sql`UPDATE members SET approval_status='Approved' WHERE member_id=${b.id}`
  await sql`UPDATE draw_batches SET status='Cancelled' WHERE batch_id=${bid.slice(1)}`
  assert.equal((await post({...input,submission_key:randomUUID(),expected_unit_price:500})).body.error.code,'BATCH_CANCELLED')
  assert.equal((await post()).status,200,'retry acknowledges the original order even after cancellation')
  const free = await batch(0)
  const zero = await post({...input,submission_key:randomUUID(),member_id:b.id,batch_id:free,expected_unit_price:0})
  assert.equal(zero.status,201); assert.equal(zero.body.data.order.total_price,0)
  assert.equal((await mine(b)).body.data.orders.length,1)
  const expensive = await batch(2147483647,1)
  assert.equal((await post({...input,submission_key:randomUUID(),batch_id:expensive,draw_count:2,expected_unit_price:2147483647,expected_unit_draw_count:1})).status,400)
  const [otherRecords] = await sql`SELECT (SELECT count(*) FROM order_applications WHERE member_id IN ${sql([a.id,b.id])})::int AS applications,
    (SELECT count(*) FROM orders WHERE member_id IN ${sql([a.id,b.id])})::int AS orders`
  assert.equal(otherRecords.applications,0)
  assert.equal(otherRecords.orders,3)
  console.log('PASS: admin-only creation, validation, rounded server pricing, closed batch support, concurrent retry uniqueness, source/audit fields, stale quotes, frozen batch units, snapshot preservation, inactive members, cancelled batches, zero-price orders, overflow and member isolation')
} finally {
  for (const member of members) await sql`DELETE FROM orders WHERE member_id=${member.id}`
  for (const id of batches) await sql`DELETE FROM draw_batches WHERE batch_id=${id}`
  for (const member of members) {
    await sql.begin(async tx => {
      await tx`DELETE FROM member_notifications WHERE member_id = ${member.id}`
      await tx`DELETE FROM members WHERE member_id = ${member.id}`
    })
  }
  await sql.end()
}
