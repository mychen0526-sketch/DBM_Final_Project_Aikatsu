import assert from 'node:assert/strict'
import { randomBytes, pbkdf2Sync, randomUUID } from 'node:crypto'
import postgres from 'postgres'
const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) if (!['localhost','127.0.0.1','[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
const sql = postgres(url, {max:1})
const tag = `posttest_${randomBytes(6).toString('hex')}`
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const passwordHash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password,salt,600000,32,'sha256').toString('hex')}`
const members=[]
const fixtureOrders=[]
async function request(path, {method='GET',body,cookie,headers={}}={}) {
 const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json','X-Requested-With':'YutoApp',...(cookie?{Cookie:cookie}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)})
 return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]}
}
const api='/api/exchange-posts'
try {
 for(const [index,role] of ['User','User','Admin'].entries()) {
  const name=`${tag}_${index}`
  const [member]=await sql`INSERT INTO members (name,nickname,phone,role,approval_status) VALUES (${name},${name},${name.slice(-20)},${role},'Approved') RETURNING member_id::text`
  members.push(member.member_id)
  await sql`INSERT INTO member_credentials (member_id,username,password_hash) VALUES (${member.member_id},${name},${passwordHash})`
 }
 const cookies=[]
 for(let i=0;i<3;i++) {
  const signedIn=await request('/api/auth/login',{method:'POST',body:{username:`${tag}_${i}`,password}})
  assert.equal(signedIn.status,200);cookies.push(signedIn.cookie)
 }
 const cards=await sql`SELECT c.catalog_id::text, s.series_no FROM card_catalog c JOIN card_series s ON s.series_id=c.series_id ORDER BY c.catalog_id LIMIT 3`
 assert.ok(cards.length>=3,'先匯入圖鑑')
 const ids=cards.map(c=>`C${c.catalog_id.padStart(3,'0')}`)
 const [batch]=await sql`SELECT batch_id FROM draw_batches ORDER BY batch_id LIMIT 1`
 const [order]=await sql`INSERT INTO orders (member_id,batch_id,draw_cnt,status,unit_price_snapshot,total_price)
   VALUES (${members[0]},${batch.batch_id},10,'Completed',300,300) RETURNING order_id`
 fixtureOrders.push(order.order_id)
 const [result]=await sql`INSERT INTO draw_results (order_id,drawn_at,published_at,status,card_count,draft_items,submission_key,request_hash,created_by_admin_id)
   VALUES (${order.order_id},NOW(),NOW(),'Published',10,NULL,${randomUUID()},${'0'.repeat(64)},${members[2]}) RETURNING result_id`
 for (const [catalogId,count,status,original] of [[cards[0].catalog_id,5,'Available',members[0]],[cards[2].catalog_id,3,'Available',members[0]],
   [cards[1].catalog_id,1,'Locked',members[0]],[cards[1].catalog_id,1,'Available',members[1]]]) {
   for(let i=0;i<count;i++) await sql`INSERT INTO card_instances (catalog_id,result_id,current_owner_id,original_owner_id,exchange_status)
     VALUES (${catalogId},${result.result_id},${members[0]},${original},${status})`
 }

 const snapshot=await sql`SELECT instance_id::text,current_owner_id::text,original_owner_id::text,exchange_status FROM card_instances ORDER BY instance_id`
 const input={title:tag,description:'想交換喜歡的款式',contact_mode:'request',offer:[{catalog_id:ids[0],quantity:2}],want:[{catalog_id:ids[1],quantity:1}]}
 assert.equal((await request(api)).status,401)
 assert.equal((await request(api,{method:'POST',body:input,headers:{'X-Demo-Role':'admin'}})).status,401)
 const created=await request(api,{method:'POST',cookie:cookies[0],body:{...input,member_id:members[1]}})
 assert.equal(created.status,201,JSON.stringify(created.body))
 const post=created.body.data.post
 // Pending and shipped cards must not contribute to offer quantities; cancelled shipments release them.
 const shipmentCards=await sql`SELECT instance_id FROM card_instances WHERE result_id=${result.result_id}
   AND catalog_id IN (${cards[0].catalog_id},${cards[2].catalog_id}) ORDER BY catalog_id,instance_id`
 const reserved=[shipmentCards[0],...shipmentCards.slice(5)]
 const [shipment]=await sql`INSERT INTO shipments(member_id,status,international_shipping_fee,created_by_admin_id)
   VALUES (${members[0]},'Pending',0,${members[2]}) RETURNING shipment_id`
 for(const card of reserved)await sql`INSERT INTO shipment_items(shipment_id,card_instance_id) VALUES (${shipment.shipment_id},${card.instance_id})`
 for(const status of ['Pending','Shipped']) {
   await sql`UPDATE shipments SET status=${status} WHERE shipment_id=${shipment.shipment_id}`
   const mine=(await request('/api/me/cards',{cookie:cookies[0]})).body.data.cards
   assert.equal(mine.filter(c=>c.in_active_shipment).length,4)
   for(const offer of [[{catalog_id:ids[0],quantity:5}],[{catalog_id:ids[2],quantity:1}]]) {
     assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:{...input,offer}})).status,409)
     assert.equal((await request(`${api}/${post.id}`,{method:'PATCH',cookie:cookies[0],body:{...input,offer}})).status,409)
   }
   assert.equal((await request(`${api}/${post.id}`,{cookie:cookies[0]})).body.data.post.offer[0].quantity,2)
 }
 await sql`UPDATE shipments SET status='Cancelled',cancelled_at=NOW() WHERE shipment_id=${shipment.shipment_id}`
 assert.ok((await request('/api/me/cards',{cookie:cookies[0]})).body.data.cards.every(c=>!c.in_active_shipment))
 const released=await request(api,{method:'POST',cookie:cookies[0],body:{...input,offer:[{catalog_id:ids[0],quantity:5},{catalog_id:ids[2],quantity:3}]}})
 assert.equal(released.status,201)
 assert.equal((await request(`${api}/${released.body.data.post.id}`,{method:'DELETE',cookie:cookies[0]})).status,200)
 assert.equal(post.member_id,members[0]);assert.equal(post.offer[0].quantity,2)
 assert.equal(post.contact_mode,'request');assert.equal(post.contact_url,null)
 assert.equal(post.offer[0].card.catalog_id,ids[0])
 const stats=(await request(`${api}/stats`,{cookie:cookies[0]})).body.data
 assert.equal(stats.my_posts,1)
 assert.equal((await request(`${api}/stats`,{cookie:cookies[1]})).body.data.my_posts,0)
 for (const invalidOffer of [
   {offer:[{catalog_id:ids[0],quantity:6}]},
   {offer:[{catalog_id:ids[1],quantity:1}]},
 ]) {
   assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:{...input,...invalidOffer}})).status,409)
   assert.equal((await request(`${api}/${post.id}`,{method:'PATCH',cookie:cookies[0],body:{...input,...invalidOffer}})).status,409)
 }
 assert.equal((await request(api,{method:'POST',cookie:cookies[1],body:input})).status,409)

 const path=`${api}/${post.id}`
 assert.equal((await request(path,{cookie:cookies[1]})).status,200)
 assert.equal((await request(`${api}?mine=true`,{cookie:cookies[1]})).body.data.posts.length,0)
 assert.ok((await request(`${api}?q=${tag}&series=${cards[0].series_no}`,{cookie:cookies[1]})).body.data.posts.some(p=>p.id===post.id))
 for(const cookie of [cookies[1],cookies[2]]) {
  assert.equal((await request(path,{method:'PATCH',cookie,body:input})).status,403)
  assert.equal((await request(path,{method:'DELETE',cookie})).status,403)
 }
 for(const invalid of [{...input,title:'  '},{...input,want:[{catalog_id:ids[1],quantity:0}]},
  {...input,offer:[{catalog_id:ids[0],quantity:1.5}]},{...input,offer:[...input.offer,...input.offer]},
  {...input,offer:[{catalog_id:'C../../1',quantity:1}]},{...input,offer:Array.from({length:21},()=>input.offer[0])}]) {
  assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:invalid})).status,400)
 }
 const before=await sql`SELECT COUNT(*)::int AS n FROM exchange_posts WHERE member_id=${members[0]}`
 const missing={...input,title:'should roll back',want:[{catalog_id:'C999999999999999999',quantity:1}]}
 assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:missing})).status,400)
 assert.equal((await request(path,{method:'PATCH',cookie:cookies[0],body:missing})).status,400)
 const after=await sql`SELECT COUNT(*)::int AS n FROM exchange_posts WHERE member_id=${members[0]}`
 assert.equal(after[0].n,before[0].n)
 const preserved=(await request(path,{cookie:cookies[0]})).body.data.post
 assert.equal(preserved.title,input.title);assert.equal(preserved.offer[0].quantity,2)
 const updated=await request(path,{method:'PATCH',cookie:cookies[0],body:{...input,title:`${tag}_edited`,contact_mode:'link',contact_url:'facebook.com/yuto.test/card',offer:[{catalog_id:ids[2],quantity:3}],want:[{catalog_id:ids[0],quantity:5}]}})
 assert.equal(updated.status,200);assert.equal(updated.body.data.post.offer[0].catalog_id,ids[2]);assert.equal(updated.body.data.post.offer[0].quantity,3)
 assert.equal(updated.body.data.post.contact_mode,'link');assert.equal(updated.body.data.post.contact_url,'https://facebook.com/yuto.test/card')
 assert.equal((await sql`SELECT contact_url FROM members WHERE member_id=${members[0]}`)[0].contact_url,'https://facebook.com/yuto.test/card')
 assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:{...input,contact_mode:'link',contact_url:'javascript:alert(1)'}})).status,400)
 for(let i=0;i<3;i++) assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:{...input,title:`${tag}_${i}`}})).status,201)
 const first=await request(`${api}?mine=true&limit=2`,{cookie:cookies[0]})
 const second=await request(`${api}?mine=true&limit=2&offset=2`,{cookie:cookies[0]})
 assert.equal(first.body.data.has_more,true);assert.equal(second.body.data.has_more,false)
 assert.equal(new Set([...first.body.data.posts,...second.body.data.posts].map(p=>p.id)).size,4)
 // Only approved exchanges originating from this post count as exchanged offers.
 const trackedPost=first.body.data.posts.find(p=>p.offer[0].catalog_id===ids[0])
 const held=await sql`SELECT instance_id FROM card_instances WHERE result_id=${result.result_id} AND catalog_id=${cards[0].catalog_id} ORDER BY instance_id LIMIT 2`
 const [exchange]=await sql`INSERT INTO exchange_requests (initiator_id,recipient_id,submission_key,request_hash,source_post_id,status,reply_deadline_at)
   VALUES (${members[1]},${members[0]},${randomUUID()},${'0'.repeat(64)},${trackedPost.id},'Pending_Admin',NOW()+INTERVAL '1 day') RETURNING request_id`
 await sql`INSERT INTO exchange_request_items (request_id,card_instance_id) VALUES (${exchange.request_id},${held[0].instance_id})`
 const exchanged=async()=> (await request(`${api}/${trackedPost.id}`,{cookie:cookies[1]})).body.data.post
 assert.equal((await exchanged()).offer[0].exchanged_quantity,0)
 await sql`UPDATE exchange_requests SET status='Rejected' WHERE request_id=${exchange.request_id}`
 assert.equal((await exchanged()).offer[0].exchanged_quantity,0)
 await sql`UPDATE exchange_requests SET status='Approved',approved_at=NOW() WHERE request_id=${exchange.request_id}`
 assert.equal((await exchanged()).offer[0].exchanged_quantity,1)
 assert.equal((await exchanged()).want[0].exchanged_quantity,0)
 assert.equal((await request(path,{cookie:cookies[1]})).body.data.post.offer[0].exchanged_quantity,0)
 await sql`INSERT INTO exchange_request_items (request_id,card_instance_id) VALUES (${exchange.request_id},${held[1].instance_id})`
 assert.equal((await exchanged()).offer[0].exchanged_quantity,2)
 const listed=(await request(`${api}?mine=true`,{cookie:cookies[0]})).body.data.posts.find(p=>p.id===trackedPost.id)
 assert.equal(listed.offer[0].exchanged_quantity,2)
 await sql`DELETE FROM exchange_requests WHERE request_id=${exchange.request_id}`
 const textOnly=await request(api,{method:'POST',cookie:cookies[1],body:{...input,title:`${tag}_text`,description:'只寫條件',offer:[],want:[]}})
 assert.equal(textOnly.status,201,JSON.stringify(textOnly.body))
 assert.deepEqual(textOnly.body.data.post.offer,[])
 assert.deepEqual(textOnly.body.data.post.want,[])
 const commented=await request(`${path}/comments`,{method:'POST',cookie:cookies[1],body:{body:'  想換小莓  '}})
 assert.equal(commented.status,201,JSON.stringify(commented.body))
 assert.equal(commented.body.data.comment.body,'想換小莓')
 assert.equal(commented.body.data.comment.member_id,members[1])
 const thread=await request(`${path}/comments`,{cookie:cookies[0]})
 assert.equal(thread.status,200)
 assert.equal(thread.body.data.comments.length,1)
 assert.equal(thread.body.data.comment_count,1)
 assert.equal((await request(`${path}/comments`,{method:'POST',cookie:cookies[0],body:{body:'   '}})).status,400)
 assert.equal((await request(`${path}/comments/${commented.body.data.comment.id}`,{method:'DELETE',cookie:cookies[2]})).status,403)
 assert.equal((await request(`${path}/comments/${commented.body.data.comment.id}`,{method:'DELETE',cookie:cookies[0]})).status,200)
 assert.equal((await request(`${path}/comments`,{cookie:cookies[0]})).body.data.comment_count,0)
 for(const query of ['limit=999','offset=-1','series=bad','mine=bad']) assert.equal((await request(`${api}?${query}`,{cookie:cookies[0]})).status,400)
 assert.equal((await request(`${api}/not-an-id`,{cookie:cookies[0]})).status,400)
 assert.equal((await request(`${api}/999999999999999999`,{cookie:cookies[0]})).status,404)
 await sql`UPDATE members SET account_status='Suspended' WHERE member_id=${members[0]}`
 assert.equal((await request(path,{cookie:cookies[1]})).status,404)
 assert.equal((await request(api,{method:'POST',cookie:cookies[0],body:input})).status,403)
 await sql`UPDATE members SET account_status='Active' WHERE member_id=${members[0]}`
 assert.equal((await request(`${path}/comments`,{method:'POST',cookie:cookies[1],body:{body:'刪貼文時一起消失'}})).status,201)
 assert.equal((await request(path,{method:'DELETE',cookie:cookies[0]})).status,200)
 assert.equal((await request(path,{cookie:cookies[0]})).status,404)
 const items=await sql`SELECT COUNT(*)::int AS n FROM exchange_post_items WHERE post_id=${post.id}`
 assert.equal(items[0].n,0)
 const commentsLeft=await sql`SELECT COUNT(*)::int AS n FROM exchange_post_comments WHERE post_id=${post.id}`
 assert.equal(commentsLeft[0].n,0)
 const unchanged=await sql`SELECT instance_id::text,current_owner_id::text,original_owner_id::text,exchange_status FROM card_instances ORDER BY instance_id`
 assert.deepEqual([...unchanged],[...snapshot])
 console.log('PASS: CRUD, author/session enforcement, owned/available/original card quantities, rejection of unowned/locked/transferred offers, stats, rollback, search, pagination, no card locks or ownership changes')
} finally {
 await sql`DELETE FROM shipment_items WHERE shipment_id IN (SELECT shipment_id FROM shipments WHERE member_id IN ${sql(members)})`
 await sql`DELETE FROM shipments WHERE member_id IN ${sql(members)}`
 await sql`DELETE FROM exchange_requests WHERE initiator_id IN ${sql(members)} OR recipient_id IN ${sql(members)}`
 for(const id of fixtureOrders) {
   await sql`DELETE FROM draw_results WHERE order_id=${id}`
   await sql`DELETE FROM orders WHERE order_id=${id}`
 }
 for (const id of members) {
   await sql.begin(async tx => {
     await tx`DELETE FROM member_notifications WHERE member_id = ${id}`
     await tx`DELETE FROM members WHERE member_id = ${id}`
   })
 }
 await sql.end()
}
