import assert from 'node:assert/strict'
import { randomBytes, randomUUID, pbkdf2Sync } from 'node:crypto'
import postgres from 'postgres'
const base = process.env.ORDER_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
const sql = postgres(url, { max: 1 })
const tag = randomBytes(5).toString('hex'), password = randomBytes(24).toString('hex'), salt = randomBytes(16).toString('hex')
const hash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const members = [], catalogs = []
let batchId, triggerCreated = false
const trigger = `draw_test_${tag}`
async function req(path, body, cookie, method) {
  const response = await fetch(`${base}${path}`, { method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
try {
  for (const role of ['User', 'User', 'Admin']) {
    const username = `draw_${tag}_${members.length}`
    const [member] = await sql`INSERT INTO members(name,nickname,phone,role,approval_status)
      VALUES(${username},${username},${`09${BigInt('0x'+tag).toString()}${members.length}`},${role},'Approved') RETURNING member_id::text`
    members.push({ id: member.member_id })
    await sql`INSERT INTO member_credentials(member_id,username,password_hash) VALUES(${member.member_id},${username},${hash})`
    const login = await req('/api/auth/login', { username, password }); assert.equal(login.status, 200)
    members.at(-1).cookie = login.cookie
  }
  const [a,b,admin] = members
  const series = await sql`SELECT series_id::text, series_no FROM card_series ORDER BY series_id LIMIT 2`
  assert.equal(series.length, 2)
  for (const seriesId of [series[0].series_id, series[0].series_id, series[1].series_id]) {
    const [card] = await sql`INSERT INTO card_catalog(series_id,character_name,rarity,outfit_name,part,brand)
      VALUES(${seriesId},${`draw_test_${tag}`},'N','測試服裝','上衣','無品牌') RETURNING catalog_id::text`
    catalogs.push(card.catalog_id)
  }
  const officialCode = `TEST-${tag}-01_N`
  await sql`UPDATE card_catalog SET card_code=${officialCode} WHERE catalog_id=${catalogs[0]}`
  const [batch] = await sql`INSERT INTO draw_batches(batch_name,series_id,open_at,close_at,exchange_start_at,exchange_end_at,status,unit_price,unit_draw_cnt)
    VALUES(${`draw_test_${tag}`},${series[0].series_id},NOW()-INTERVAL '1 day',NOW()+INTERVAL '2 days',NOW(),NOW()+INTERVAL '5 days','Open',100,1) RETURNING batch_id::text`
  batchId = batch.batch_id
  async function order(member, count) {
    const [row] = await sql`INSERT INTO orders(member_id,batch_id,draw_cnt,unit_price_snapshot,total_price)
      VALUES(${member.id},${batchId},${count},100,${count*100}) RETURNING order_id::text`
    return `O${row.order_id.padStart(3,'0')}`
  }
  const oid = await order(a,5), bid = await order(b,3)
  const cid = index => `C${catalogs[index].padStart(3,'0')}`
  const input = (orderId, items) => ({ submission_key: randomUUID(), order_id: orderId, drawn_at: new Date(Date.now()-60000).toISOString(), items })
  const post = (body, cookie = admin.cookie) => req('/api/admin/draw-results',body,cookie)
  const publish = (id, cookie = admin.cookie) => req(`/api/admin/draw-results/${id}/publish`,{},cookie)
  const remove = id => req(`/api/admin/draw-results/${id}`,undefined,admin.cookie,'DELETE')
  const mine = member => req('/api/me/orders',undefined,member.cookie)
  const cards = member => req('/api/me/cards',undefined,member.cookie)
  const original = input(oid,[{catalog_id:cid(0),quantity:2},{catalog_id:cid(1),quantity:1}])
  assert.equal((await req('/api/me/cards')).status,401)
  assert.equal((await req('/api/admin/draw-results')).status,401)
  assert.equal((await req('/api/admin/draw-results',undefined,a.cookie)).status,403)
  assert.equal((await post(original,a.cookie)).status,403)
  for (const body of [null,[],{}, {...original,items:[]}, {...original,drawn_at:'2026-02-30T00:00:00Z'},
    {...original,drawn_at:new Date(Date.now()+3600000).toISOString()}, {...original,submission_key:'bad'}]) assert.equal((await post(body)).status,400)
  for (const quantity of [0,-1,1.5,'1',1001]) assert.equal((await post(input(oid,[{catalog_id:cid(0),quantity}]))).status,400)
  assert.equal((await post(input(oid,[{catalog_id:'C9223372036854775807',quantity:1}]))).status,400)
  assert.equal((await post(input(oid,[{catalog_id:cid(2),quantity:1}]))).body.error.code,'SERIES_MISMATCH')
  assert.equal((await post(input('O9223372036854775807',[{catalog_id:cid(0),quantity:1}]))).status,404)
  assert.equal((await post({...original,extra:'x'.repeat(65536)})).status,400)
  const parallel = await Promise.all([post(original),post(original),post(original)])
  parallel.forEach(response => assert.equal(response.status,201,JSON.stringify(response.body)))
  const draft = parallel[0].body.data.result
  parallel.forEach(response => assert.equal(response.body.data.result.id,draft.id))
  assert.equal(draft.card_count,3)
  assert.equal(draft.status,'Draft')
  assert.equal(draft.items.find(item => item.catalog_id === cid(0)).card_code, officialCode)
  assert.equal(draft.items.find(item => item.catalog_id === cid(1)).card_code, null)
  assert.equal((await post({...original,items:[{catalog_id:cid(0),quantity:1}]})).status,409)
  const second = await post(input(oid,[{catalog_id:cid(0),quantity:2}]))
  assert.equal(second.status,201)
  assert.equal((await post(input(oid,[{catalog_id:cid(0),quantity:1}]))).body.error.code,'DRAW_LIMIT_EXCEEDED')
  const hidden = (await mine(a)).body.data.orders.find(item => item.id===oid)
  assert.equal(hidden.drawn_count,0); assert.deepEqual(hidden.results,[]); assert.equal(hidden.recorded_count,undefined)
  assert.equal(hidden.status,'Pending_Draw')
  assert.deepEqual((await cards(a)).body.data.cards,[])
  assert.deepEqual((await cards(b)).body.data.cards,[])
  assert.equal((await remove(second.body.data.result.id)).status,200)
  assert.equal((await remove(second.body.data.result.id)).status,404)
  assert.equal((await publish(draft.id,a.cookie)).status,403)
  const publications = await Promise.all([publish(draft.id),publish(draft.id)])
  publications.forEach(response => assert.equal(response.status,200,JSON.stringify(response.body)))
  assert.deepEqual(publications.map(response=>response.body.data.created_cards).sort(),[0,3])
  const owned = (await cards(a)).body.data.cards
  assert.equal(owned.length,3); assert.equal(new Set(owned.map(card=>card.id)).size,3)
  assert.ok(owned.every(card=>card.current_owner_id===a.id&&card.original_owner_id===a.id&&card.exchange_status==='Available'))
  assert.equal(owned.find(card => card.catalog_id === cid(0)).card_code, officialCode)
  assert.deepEqual((await cards(b)).body.data.cards,[])
  assert.deepEqual((await req(`/api/me/cards?member_id=${a.id}`,undefined,b.cookie)).body.data.cards,[])
  assert.equal((await req('/api/me/cards?exchange_status=Available',undefined,a.cookie)).body.data.cards.length,3)
  assert.deepEqual((await req('/api/me/cards?exchange_status=Locked',undefined,a.cookie)).body.data.cards,[])
  assert.equal((await req('/api/me/cards?exchange_status=bad',undefined,a.cookie)).status,400)
  const partial = (await mine(a)).body.data.orders.find(item=>item.id===oid)
  assert.equal(partial.drawn_count,3); assert.equal(partial.status,'Drawing'); assert.equal(partial.results.length,1)
  assert.equal(partial.results[0].items.reduce((sum,item)=>sum+item.quantity,0),3)
  assert.equal(partial.results[0].items.find(item => item.catalog_id === cid(0)).card_code, officialCode)
  assert.equal(partial.results[0].items.find(item => item.catalog_id === cid(1)).card_code, null)
  assert.equal((await remove(draft.id)).body.error.code,'RESULT_PUBLISHED')
  const replay = await post(original)
  assert.equal(replay.body.data.result.id,draft.id); assert.equal(replay.body.data.result.status,'Published')
  const finish = await post(input(oid,[{catalog_id:cid(0),quantity:2}]))
  assert.equal((await publish(finish.body.data.result.id)).body.data.created_cards,2)
  const completed = (await mine(a)).body.data.orders.find(item=>item.id===oid)
  assert.equal(completed.drawn_count,5); assert.equal(completed.status,'Completed')
  assert.equal((await cards(a)).body.data.cards.length,5)
  assert.equal((await post(input(oid,[{catalog_id:cid(0),quantity:1}]))).status,409)

  const capacity = await Promise.all([post(input(bid,[{catalog_id:cid(0),quantity:2}])),post(input(bid,[{catalog_id:cid(1),quantity:2}]))])
  assert.deepEqual(capacity.map(response=>response.status).sort(),[201,409])
  assert.equal((await remove(capacity.find(response=>response.status===201).body.data.result.id)).status,200)
  const released = await post(input(bid,[{catalog_id:cid(0),quantity:1},{catalog_id:cid(0),quantity:2}]))
  assert.equal(released.status,201); assert.equal(released.body.data.result.items.length,1)
  assert.equal(released.body.data.result.items[0].quantity,3)
  await sql`UPDATE card_catalog SET series_id=${series[1].series_id} WHERE catalog_id=${catalogs[0]}`
  assert.equal((await publish(released.body.data.result.id)).body.error.code,'SERIES_MISMATCH')
  await sql`UPDATE card_catalog SET series_id=${series[0].series_id} WHERE catalog_id=${catalogs[0]}`
  assert.equal((await publish(released.body.data.result.id)).body.data.created_cards,3)
  assert.equal((await cards(b)).body.data.cards.length,3)
  const frozen = await req(`/api/admin/draw-batches/B${batchId.padStart(3,'0')}`,{series_number:Number(series[1].series_no)},admin.cookie,'PATCH')
  assert.equal(frozen.status,400)

  const failOrder = await order(a,2)
  const failDraft = (await post(input(failOrder,[{catalog_id:cid(1),quantity:2}]))).body.data.result
  const rawOrder = failOrder.slice(1); assert.match(rawOrder,/^\d+$/)
  await sql.unsafe(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.order_id=${rawOrder} AND NEW.status='Completed' THEN RAISE EXCEPTION 'intentional draw rollback test'; END IF; RETURN NEW; END $$`)
  triggerCreated = true
  await sql.unsafe(`CREATE TRIGGER ${trigger} BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION ${trigger}()`)
  assert.equal((await publish(failDraft.id)).status,500)
  const [rolledBack] = await sql`SELECT status,draft_items,(SELECT count(*)::int FROM card_instances WHERE result_id=draw_results.result_id) AS count FROM draw_results WHERE result_id=${failDraft.id.slice(2)}`
  assert.equal(rolledBack.status,'Draft'); assert.ok(rolledBack.draft_items); assert.equal(rolledBack.count,0)
  await sql.unsafe(`DROP TRIGGER ${trigger} ON orders`); await sql.unsafe(`DROP FUNCTION ${trigger}()`); triggerCreated=false
  assert.equal((await publish(failDraft.id)).body.data.created_cards,2)
  assert.equal((await publish('DR9223372036854775807')).status,404)
  console.log('PASS: admin permissions, draft privacy, series validation, quota reservation, duplicate/concurrent creation, draft deletion, idempotent publication, unique card instances, partial/completed progress, snapshot-consistent results, member isolation and publish transaction rollback')
} finally {
  if (triggerCreated) { await sql.unsafe(`DROP TRIGGER IF EXISTS ${trigger} ON orders`); await sql.unsafe(`DROP FUNCTION IF EXISTS ${trigger}()`) }
  for (const member of members) {
    await sql`DELETE FROM card_instances i USING draw_results r, orders o WHERE i.result_id=r.result_id AND r.order_id=o.order_id AND o.member_id=${member.id}`
    await sql`DELETE FROM draw_results r USING orders o WHERE r.order_id=o.order_id AND o.member_id=${member.id}`
    await sql`DELETE FROM orders WHERE member_id=${member.id}`
  }
  if (batchId) await sql`DELETE FROM draw_batches WHERE batch_id=${batchId}`
  for (const id of catalogs) await sql`DELETE FROM card_catalog WHERE catalog_id=${id}`
  for (const member of members) {
    await sql.begin(async tx => {
      await tx`DELETE FROM member_notifications WHERE member_id = ${member.id}`
      await tx`DELETE FROM members WHERE member_id = ${member.id}`
    })
  }
  await sql.end()
}
