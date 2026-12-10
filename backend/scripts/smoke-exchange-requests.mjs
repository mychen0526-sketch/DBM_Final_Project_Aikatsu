import assert from 'node:assert/strict'
import {randomBytes,randomUUID,pbkdf2Sync} from 'node:crypto'
import postgres from 'postgres'
const base=process.env.AUTH_TEST_BASE??'http://127.0.0.1:8787',url=process.env.DATABASE_URL??'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for(const v of [base,url])if(!['localhost','127.0.0.1','[::1]'].includes(new URL(v).hostname))throw new Error('僅限本機')
const sql=postgres(url,{max:1}),tag='exreq_'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),salt=randomBytes(16).toString('hex')
const hash=`pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password,salt,600000,32,'sha256').toString('hex')}`
const members=[],orders=[],cards=[],cookies=[];let batch
const api='/api/exchange-requests'
async function req(path,{method='GET',body,cookie}={}){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json','X-Requested-With':'YutoApp',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
async function check(result,status){assert.equal(result.status,status,JSON.stringify(result.body));return result.body.data}
const fmt=id=>'I'+String(id).padStart(3,'0')
async function create(i=0,recipient=1,key=randomUUID()){return req(api,{method:'POST',cookie:cookies[0],body:{recipient_id:members[recipient],card_ids:[fmt(cards[0][i])],submission_key:key}})}
async function action(id,name,actor=0,body={},admin=false){return req(`/api/${admin?'admin/':''}exchange-requests/${id}/${name}`,{method:'POST',cookie:cookies[actor],body})}
async function state(id){return (await check(await req(`${api}/${id}`,{cookie:cookies[0]}),200)).request}
async function card(id){return (await sql`SELECT current_owner_id::text,original_owner_id::text,exchange_status FROM card_instances WHERE instance_id=${id}`)[0]}
try{
 for(let i=0;i<4;i++){
  const name=`${tag}_${i}`;const [m]=await sql`INSERT INTO members(name,nickname,phone,role,approval_status)VALUES(${name},${name},${name.slice(-20)},${i===3?'Admin':'User'},'Approved')RETURNING member_id::text`
  members.push(m.member_id);await sql`INSERT INTO member_credentials(member_id,username,password_hash)VALUES(${m.member_id},${name},${hash})`
  const login=await req('/api/auth/login',{method:'POST',body:{username:name,password}});await check(login,200);cookies.push(login.cookie)
 }
 const settings = await check(await req('/api/admin/shipping/settings', { cookie: cookies[3] }), 200)
 const dashboard = () => req('/api/admin/dashboard', { cookie: cookies[3] }).then(result => check(result, 200))
 const pendingBefore = (await dashboard()).pending_exchange_review
 const [catalog]=await sql`SELECT catalog_id,series_id FROM card_catalog ORDER BY catalog_id LIMIT 1`
 const [b]=await sql`INSERT INTO draw_batches(batch_name,series_id,open_at,close_at,exchange_start_at,exchange_end_at,status,unit_price,unit_draw_cnt)
 VALUES(${tag},${catalog.series_id},NOW()-INTERVAL '1 day',NOW()+INTERVAL '7 days',NOW()-INTERVAL '1 day',NOW()+INTERVAL '7 days','Open',300,10)RETURNING batch_id`
 batch=b.batch_id
 for(let i=0;i<3;i++){
  const [o]=await sql`INSERT INTO orders(member_id,batch_id,draw_cnt,status,unit_price_snapshot,total_price)VALUES(${members[i]},${batch},30,'Completed',300,900)RETURNING order_id`
  orders.push(o.order_id)
  const [r]=await sql`INSERT INTO draw_results(order_id,drawn_at,published_at,status,card_count,draft_items,submission_key,request_hash,created_by_admin_id)
  VALUES(${o.order_id},NOW(),NOW(),'Published',30,NULL,${randomUUID()},${'0'.repeat(64)},${members[3]})RETURNING result_id`
  const ids=[];for(let n=0;n<30;n++){const [c]=await sql`INSERT INTO card_instances(catalog_id,result_id,current_owner_id,original_owner_id)VALUES(${catalog.catalog_id},${r.result_id},${members[i]},${members[i]})RETURNING instance_id::text`;ids.push(c.instance_id)}cards.push(ids)
 }
 await check(await req(api),401)
 await check(await req('/api/admin/exchange-requests',{cookie:cookies[0]}),403)
 for (const body of [
  {recipient_id:members[1],card_ids:[],submission_key:randomUUID()},
  {recipient_id:members[1],card_ids:[fmt(cards[0][0]),fmt(cards[0][0])],submission_key:randomUUID()},
  {recipient_id:members[1],card_ids:[fmt(cards[0][0])],submission_key:'bad'},
 ])await check(await req(api,{method:'POST',cookie:cookies[0],body}),400)

 const publicMembers=(await check(await req(`${api}/members?q=${tag}`,{cookie:cookies[0]}),200)).members
 assert.ok(publicMembers.some(m=>m.id===members[1]));assert.ok(publicMembers.every(m=>Object.keys(m).sort().join(',')==='id,nickname'))
 await check(await req(api,{method:'POST',cookie:cookies[0],body:{recipient_id:members[0],card_ids:[fmt(cards[0][0])],submission_key:randomUUID()}}),400)
 await check(await req(api,{method:'POST',cookie:cookies[0],body:{recipient_id:members[1],card_ids:[fmt(cards[1][0])],submission_key:randomUUID()}}),409)
 const first=(await check(await create(0),201)).request;assert.equal((await card(cards[0][0])).exchange_status,'Locked')
 assert.equal((await dashboard()).pending_exchange_review, pendingBefore)
 await check(await req(`${api}/${first.id}`,{cookie:cookies[2]}),404)
 await check(await action(first.id,'confirm'),403)
 await check(await action(first.id,'reply',0,{card_ids:[fmt(cards[0][1])]}),403)
 await check(await action(first.id,'reply',1,{card_ids:[fmt(cards[1][0])]}),200)
 assert.equal((await state(first.id)).status,'Pending_Initiator')
 assert.equal((await dashboard()).pending_exchange_review, pendingBefore)
 await check(await action(first.id,'cancel'),403)
 await check(await action(first.id,'confirm'),200)
 assert.equal((await dashboard()).pending_exchange_review, pendingBefore + 1)
 const approvals=await Promise.all([action(first.id,'approve',3,{},true),action(first.id,'approve',3,{},true)])
 assert.deepEqual(approvals.map(r=>r.status).sort(),[200,409])
 assert.equal((await dashboard()).pending_exchange_review, pendingBefore)
 assert.equal((await card(cards[0][0])).current_owner_id,members[1]);assert.equal((await card(cards[1][0])).current_owner_id,members[0])
 assert.equal((await card(cards[0][0])).original_owner_id,members[0]);assert.equal((await card(cards[0][0])).exchange_status,'Exchanged')
 await check(await create(0),409)
 const cancelled=(await check(await create(1),201)).request;await check(await action(cancelled.id,'cancel'),200);assert.equal((await card(cards[0][1])).exchange_status,'Available')
 const rejected=(await check(await create(2),201)).request;await check(await action(rejected.id,'reject',1,{reason:'暫時不交換'}),200);assert.equal((await card(cards[0][2])).exchange_status,'Available')
 const negotiation=(await check(await create(3),201)).request;await check(await action(negotiation.id,'reply',1,{card_ids:[fmt(cards[1][3])]}),200)
 await check(await action(negotiation.id,'renegotiate'),200);assert.equal((await state(negotiation.id)).status,'Renegotiating');assert.equal((await card(cards[1][3])).exchange_status,'Available');assert.equal((await card(cards[0][3])).exchange_status,'Locked')
 await check(await action(negotiation.id,'cancel'),403)
 await check(await action(negotiation.id,'reply',1,{card_ids:[fmt(cards[1][4])]}),200)
 await check(await action(negotiation.id,'cancel',3,{reason:'雙方要求取消'},true),200);assert.equal((await card(cards[1][4])).exchange_status,'Available')
 const suspended=(await check(await create(5),201)).request;await check(await action(suspended.id,'reply',1,{card_ids:[fmt(cards[1][5])]}),200);await check(await action(suspended.id,'confirm'),200)
 assert.equal((await dashboard()).pending_exchange_review, pendingBefore + 1)
 await sql`UPDATE members SET account_status='Suspended' WHERE member_id=${members[1]}`
 await check(await action(suspended.id,'approve',3,{},true),409);assert.equal((await card(cards[0][5])).exchange_status,'Locked')
 await check(await action(suspended.id,'reject',3,{reason:'會員已停權'},true),200);assert.equal((await card(cards[0][5])).exchange_status,'Available')
 assert.equal((await dashboard()).pending_exchange_review, pendingBefore)
 await sql`UPDATE members SET account_status='Active' WHERE member_id=${members[1]}`
 const pendingExpiry=(await check(await create(15),201)).request
 await check(await action(pendingExpiry.id,'reply',1,{card_ids:[fmt(cards[1][15])]}),200)
 await sql`UPDATE exchange_requests SET reply_deadline_at=NOW()-INTERVAL '1 second' WHERE request_id=${pendingExpiry.id}`
 await req(api,{cookie:cookies[0]});assert.equal((await state(pendingExpiry.id)).status,'Expired')
 assert.equal((await card(cards[0][15])).exchange_status,'Available');assert.equal((await card(cards[1][15])).exchange_status,'Available')
 const expiry=(await check(await create(6),201)).request;await sql`UPDATE exchange_requests SET reply_deadline_at=NOW()-INTERVAL '1 minute' WHERE request_id=${expiry.id}`
 await req(api,{cookie:cookies[0]});assert.equal((await state(expiry.id)).status,'Expired');assert.equal((await card(cards[0][6])).exchange_status,'Available')
 const windowExpiry=(await check(await create(7),201)).request;await check(await action(windowExpiry.id,'reply',1,{card_ids:[fmt(cards[1][7])]}),200);await sql`UPDATE draw_batches SET exchange_end_at=NOW()-INTERVAL '1 second' WHERE batch_id=${batch}`
 await req(api,{cookie:cookies[0]});assert.equal((await state(windowExpiry.id)).status,'Pending_Initiator');await check(await create(16),409)
 const closedCards=await check(await req(api+'/eligible-cards',{cookie:cookies[0]}),200);assert.equal(closedCards.cards.length,0);assert.match(closedCards.empty_message,/交換期間/)
 await check(await action(windowExpiry.id,'confirm'),200)
 await sql`UPDATE exchange_requests SET reply_deadline_at=NOW()-INTERVAL '1 day' WHERE request_id=${windowExpiry.id}`
 await req(api,{cookie:cookies[0]});assert.equal((await state(windowExpiry.id)).status,'Pending_Admin')
 await check(await action(windowExpiry.id,'approve',3,{},true),200)
 await sql`UPDATE draw_batches SET exchange_end_at=NOW()+INTERVAL '7 days' WHERE batch_id=${batch}`
 await sql`UPDATE draw_batches SET exchange_start_at=NOW()+INTERVAL '1 day' WHERE batch_id=${batch}`
 await check(await create(16),409)
 await sql`UPDATE draw_batches SET exchange_start_at=NOW()-INTERVAL '1 day' WHERE batch_id=${batch}`
 // Exchanged cards are not exchangeable again, but may still be shipped by their new owner.
 await check(await req('/api/admin/shipping/shipments',{method:'POST',cookie:cookies[3],body:{member_id:members[1],card_instance_ids:[fmt(cards[0][0])],expected_fee_per_card:settings.fee_per_card}}),201)
 const ship=await check(await req('/api/admin/shipping/shipments',{method:'POST',cookie:cookies[3],body:{member_id:members[0],card_instance_ids:[fmt(cards[0][8])],expected_fee_per_card:settings.fee_per_card}}),201)
 await check(await create(8),409)
 const eligible=await check(await req(`${api}/eligible-cards`,{cookie:cookies[0]}),200);assert.ok(!eligible.cards.some(c=>c.id===fmt(cards[0][8])))
 const concurrent=await Promise.all([create(10),create(10,2)])
 assert.deepEqual(concurrent.map(r=>r.status).sort(),[201,409]);await check(await action(concurrent.find(r=>r.status===201).body.data.request.id,'cancel'),200)
 const key=randomUUID(),duplicates=await Promise.all([create(11,1,key),create(11,1,key)])
 assert.deepEqual(duplicates.map(r=>r.status).sort(),[200,201]);assert.equal(duplicates[0].body.data.request.id,duplicates[1].body.data.request.id)
 const beforeConflict=await card(cards[0][12])
 const conflict=await create(12,1,key)
 await check(conflict,409)
 assert.equal(conflict.body.error.code,'SUBMISSION_CONFLICT')
 assert.match(conflict.body.error.message,/請重新整理頁面/)
 assert.deepEqual(await card(cards[0][12]),beforeConflict)
 const conflictRows=await sql`SELECT COUNT(*)::int AS n FROM exchange_requests WHERE initiator_id=${members[0]} AND submission_key=${key}`
 assert.equal(conflictRows[0].n,1)
 await check(await action(duplicates[0].body.data.request.id,'cancel'),200)
 const failedReply=(await check(await create(12),201)).request
 await check(await action(failedReply.id,'reply',1,{card_ids:[fmt(cards[1][12]),fmt(cards[0][13])]}),409)
 assert.equal((await card(cards[1][12])).exchange_status,'Available');assert.equal((await state(failedReply.id)).reply.length,0)
 await check(await action(failedReply.id,'cancel'),200)
 const race=await Promise.all([create(14),req('/api/admin/shipping/shipments',{method:'POST',cookie:cookies[3],body:{member_id:members[0],card_instance_ids:[fmt(cards[0][14])],expected_fee_per_card:settings.fee_per_card}})])
 assert.deepEqual(race.map(r=>r.status).sort(),[201,409])
 if(race[0].status===201)await check(await action(race[0].body.data.request.id,'cancel'),200)
 for(let i=0;i<10;i++){const r=(await check(await create(29),201)).request;await check(await action(r.id,'cancel'),200)}
 const page1=await check(await req(api+'?status=all',{cookie:cookies[0]}),200)
 const page2=await check(await req(api+'?status=all&offset=20',{cookie:cookies[0]}),200)
 assert.equal(page1.requests.length,20);assert.equal(page1.has_more,true)
 assert.ok(page2.requests.length>0);assert.equal(page2.has_more,false)
 assert.equal(new Set([...page1.requests,...page2.requests].map(r=>r.id)).size,page1.requests.length+page2.requests.length)
 const history=await check(await req(api+'?status=history&scope=outgoing',{cookie:cookies[0]}),200)
 assert.ok(history.requests.every(r=>['Approved','Rejected','Cancelled','Expired'].includes(r.status)))
 const [post]=await sql`INSERT INTO exchange_posts(member_id,title)VALUES(${members[1]},${tag})RETURNING post_id::text`
 const fromPost=await check(await req(api,{method:'POST',cookie:cookies[0],body:{recipient_id:members[1],card_ids:[fmt(cards[0][28])],submission_key:randomUUID(),source_post_id:post.post_id}}),201)
 assert.equal(fromPost.request.source_post_title,tag)
 await sql`DELETE FROM exchange_posts WHERE post_id=${post.post_id}`
 assert.equal((await state(fromPost.request.id)).source_post_title,tag)
 await check(await action(fromPost.request.id,'cancel'),200)
 const note='想用這張換你的鞋子。\n<script>請當作一般文字顯示</script>'
 const noteKey=randomUUID(),noteInput={recipient_id:members[1],card_ids:[fmt(cards[0][25])],submission_key:noteKey,message:'  '+note+'  '}
 const withNote=await check(await req(api,{method:'POST',cookie:cookies[0],body:{...noteInput,recipient_message:'不能冒充對方留言'}}),201)
 assert.equal(withNote.request.initiator_message,note);assert.equal(withNote.request.recipient_message,'')
 assert.equal((await check(await req(api,{method:'POST',cookie:cookies[0],body:noteInput}),200)).request.id,withNote.request.id)
 await check(await req(api,{method:'POST',cookie:cookies[0],body:{...noteInput,message:'不同留言'}}),409)
 for(const message of ['a'.repeat(1001),null,{}]) {
  await check(await req(api,{method:'POST',cookie:cookies[0],body:{...noteInput,submission_key:randomUUID(),message}}),400)
  await check(await action(withNote.request.id,'reply',1,{card_ids:[fmt(cards[1][25])],message}),400)
 }
 assert.equal((await card(cards[1][25])).exchange_status,'Available')
 const incomingNotes=await check(await req(api+'?scope=incoming',{cookie:cookies[1]}),200)
 assert.equal(incomingNotes.requests.find(r=>r.id===withNote.request.id).initiator_message,note)
 const replyNote='我可以提供鞋子，也想討論其他搭配。\n下一行留言'
 await check(await action(withNote.request.id,'reply',1,{card_ids:[fmt(cards[1][25])],message:replyNote,initiator_message:'不能修改對方留言'}),200)
 const noted=await state(withNote.request.id);assert.equal(noted.initiator_message,note);assert.equal(noted.recipient_message,replyNote)
 await check(await req(`${api}/${withNote.request.id}`,{cookie:cookies[2]}),404)
 await check(await action(withNote.request.id,'renegotiate'),200)
 assert.equal((await state(withNote.request.id)).recipient_message,replyNote)
 await check(await action(withNote.request.id,'reply',1,{card_ids:[fmt(cards[1][26])],message:'改提供另一張'}),200)
 assert.equal((await state(withNote.request.id)).recipient_message,'改提供另一張')
 assert.equal((await state(withNote.request.id)).initiator_message,note)
 await check(await action(withNote.request.id,'confirm'),200)
 const reviewNote=await check(await req(`/api/admin/exchange-requests/${withNote.request.id}`,{cookie:cookies[3]}),200)
 assert.equal(reviewNote.request.initiator_message,note)
 await check(await action(withNote.request.id,'approve',3,{},true),200)
 assert.equal((await state(withNote.request.id)).recipient_message,'改提供另一張')
 console.log('PASS: dashboard review counts, create/reply/confirm/approve, privacy/roles, original ownership, cancellation/rejection, renegotiation unlocks, suspended members, reply expiry, window closure with existing requests, no admin expiry, exchanged-card shipping, shipment eligibility, concurrent double-lock prevention, idempotency, approval once, atomic reply rollback, shipping race, pagination, post snapshot after deletion, bilateral messages, validation, message idempotency, privacy, renegotiation retention, approval history')
}finally{
 if(members.length){
  await sql`DELETE FROM exchange_requests WHERE initiator_id IN ${sql(members)} OR recipient_id IN ${sql(members)}`
  await sql`DELETE FROM shipment_items WHERE shipment_id IN (SELECT shipment_id FROM shipments WHERE member_id IN ${sql(members)})`
  await sql`DELETE FROM shipments WHERE member_id IN ${sql(members)}`
 }
 for(const id of orders){await sql`DELETE FROM draw_results WHERE order_id=${id}`;await sql`DELETE FROM orders WHERE order_id=${id}`}
 if(batch)await sql`DELETE FROM draw_batches WHERE batch_id=${batch}`
 for (const id of members) {
   await sql.begin(async tx => {
     await tx`DELETE FROM member_notifications WHERE member_id = ${id}`
     await tx`DELETE FROM members WHERE member_id = ${id}`
   })
 }
 await sql.end()
}
