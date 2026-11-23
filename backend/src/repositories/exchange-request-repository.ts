import type { ExchangeRequest, ExchangeRequestListResponse, ExchangeMember, ExchangeAction } from '@yuto-aikatsu/shared'
import {withDb,type Sql,type DbEnv} from '../db/client.js'
import {listMemberCards} from './card-instance-repository.js'
import {ExchangeRequestError as E, ACTIVE_EXCHANGE_STATUSES as ACTIVE} from '../utils/exchange-request-validation.js'
import {nextReplyDeadline} from './site-settings-repository.js'

export async function searchExchangeMembers(env:DbEnv,actor:string,q:string,id?:string):Promise<ExchangeMember[]>{
 return withDb(env,async sql=>{
  const pattern=`%${q.replace(/[\\%_]/g,'\\$&')}%`
  const rows=await sql`SELECT member_id::text AS id,nickname FROM members
   WHERE role='User' AND account_status='Active' AND approval_status='Approved' AND member_id<>${actor}
    AND (${id??null}::bigint IS NULL OR member_id=${id??null}::bigint)
    AND (${q}='' OR nickname ILIKE ${pattern} OR member_id::text=${q}) ORDER BY member_id LIMIT 20`
  return rows.map(r=>({id:r.id,nickname:r.nickname}))
 })
}
export async function eligibleExchangeCards(env:DbEnv,actor:string){
 const all=await listMemberCards(env,actor,'Available')
 const eligible=await withDb(env,sql=>sql`SELECT ci.instance_id::text AS id,
  (b.status<>'Cancelled' AND b.exchange_start_at<=clock_timestamp() AND b.exchange_end_at>clock_timestamp()) AS window_open,
  EXISTS(SELECT 1 FROM shipment_items si JOIN shipments s ON s.shipment_id=si.shipment_id
    WHERE si.card_instance_id=ci.instance_id AND s.status<>'Cancelled') AS in_shipment
  FROM card_instances ci JOIN draw_results r ON r.result_id=ci.result_id
  JOIN orders o ON o.order_id=r.order_id JOIN draw_batches b ON b.batch_id=o.batch_id
  WHERE ci.current_owner_id=${actor} AND ci.original_owner_id=${actor} AND ci.exchange_status='Available' AND r.status='Published'`)
 const ids=new Set(eligible.filter(r=>r.window_open&&!r.in_shipment).map(r=>r.id))
 const empty_message=ids.size?undefined:!eligible.length?'目前沒有原始抽得且未鎖定的卡片，暫時無法發起交換。':
  eligible.every(r=>!r.window_open)?'持有卡片的交換期間尚未開放或已截止，請聯絡管理員調整批次交換期間。目前尚未建立交換申請。':
  eligible.every(r=>r.in_shipment)?'持有卡片已列入出貨單，暫時無法交換。目前尚未建立交換申請。':
  '目前沒有符合交換期間與出貨條件的卡片，尚未建立交換申請。'
 return {cards:all.filter(c=>ids.has(BigInt(c.id.slice(1)).toString())),...(empty_message?{empty_message}:{})}
}
async function participants(sql:Sql,ids:string[]){
 const rows=await sql`SELECT member_id::text FROM members WHERE member_id IN ${sql(ids)} AND role='User'
  AND approval_status='Approved' AND account_status='Active' ORDER BY member_id FOR SHARE`
 if(rows.length!==2) throw new E(409,'MEMBER_UNAVAILABLE','雙方必須是已通過審核且正常使用的一般會員')
}
async function cardsForUpdate(sql:Sql,ids:string[],windowIds=ids){
 const rows=await sql`SELECT ci.instance_id::text AS id,ci.current_owner_id::text,ci.original_owner_id::text,ci.exchange_status,
  r.status AS result_status,b.status AS batch_status,b.exchange_end_at,
  (b.exchange_start_at<=clock_timestamp() AND b.exchange_end_at>clock_timestamp()) AS window_open
  FROM card_instances ci JOIN draw_results r ON r.result_id=ci.result_id JOIN orders o ON o.order_id=r.order_id
  JOIN draw_batches b ON b.batch_id=o.batch_id WHERE ci.instance_id IN ${sql(ids)} ORDER BY ci.instance_id FOR UPDATE OF ci FOR SHARE OF b`
 if(rows.length!==ids.length) throw new E(409,'CARD_UNAVAILABLE','部分卡片不存在或已無法交換，請重新選擇')
 const assigned=await sql`SELECT 1 FROM shipment_items si JOIN shipments s ON s.shipment_id=si.shipment_id
  WHERE si.card_instance_id IN ${sql(ids)} AND s.status<>'Cancelled' LIMIT 1`
 if(assigned.length) throw new E(409,'CARD_IN_SHIPMENT','卡片已列入有效出貨單，無法交換')
 for(const row of rows){
  if(row.current_owner_id!==row.original_owner_id||row.result_status!=='Published') throw new E(409,'CARD_UNAVAILABLE','只能交換自己原始抽得且已發布的卡片')
  if(row.batch_status==='Cancelled'||(windowIds.includes(row.id)&&!row.window_open)) throw new E(409,'EXCHANGE_WINDOW_CLOSED','部分卡片的交換期間尚未開始或已截止')
 }
 return rows
}
async function unlock(sql:Sql,id:string){
 const items=await sql`SELECT ci.instance_id FROM exchange_request_items i JOIN card_instances ci ON ci.instance_id=i.card_instance_id
  WHERE i.request_id=${id} ORDER BY ci.instance_id FOR UPDATE OF ci`
 if(!items.length)return
 await sql`UPDATE card_instances ci SET exchange_status='Available'
  WHERE ci.instance_id IN ${sql(items.map(r=>r.instance_id))} AND ci.exchange_status='Locked'
   AND NOT EXISTS(SELECT 1 FROM exchange_request_items i JOIN exchange_requests r ON r.request_id=i.request_id
    WHERE i.card_instance_id=ci.instance_id AND r.request_id<>${id} AND r.status IN ${sql(ACTIVE)})`
}
export async function expireExchangeRequests(env:DbEnv){
 return withDb(env,sql=>sql.begin(async tx=>{
  const db=tx as unknown as Sql
  const rows=await tx`SELECT request_id::text AS id, initiator_id::text AS initiator, recipient_id::text AS recipient FROM exchange_requests
   WHERE status IN ('Pending_Recipient','Pending_Initiator','Renegotiating')
   AND reply_deadline_at<=clock_timestamp() ORDER BY request_id LIMIT 100 FOR UPDATE SKIP LOCKED`
  for(const row of rows){
   await tx`UPDATE exchange_requests SET status='Expired',updated_at=clock_timestamp() WHERE request_id=${row.id}`
   await unlock(db,row.id)
  }
  return rows.map(row=>({id:String(row.id),initiator:String(row.initiator),recipient:String(row.recipient)}))
 }))
}
async function loadRequests(sql:Sql,actor:string,admin:boolean,id:string|null,scope:string,status:string,offset:number,limit:number){
 const rows=await sql`SELECT r.*,r.request_id::text AS id,r.initiator_id::text AS initiator,r.recipient_id::text AS recipient,
  mi.nickname AS initiator_nickname,mr.nickname AS recipient_nickname,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id','I'||lpad(ci.instance_id::text,GREATEST(3,length(ci.instance_id::text)),'0'),
   'catalog_id','C'||lpad(c.catalog_id::text,GREATEST(3,length(c.catalog_id::text)),'0'),
   'name',c.character_name||'・'||c.outfit_name||' '||c.part,'image_url',c.image_url,
   'batch_id','B'||lpad(o.batch_id::text,GREATEST(3,length(o.batch_id::text)),'0'),'original_owner_id',ci.original_owner_id::text)
   ORDER BY ci.instance_id) FROM exchange_request_items i JOIN card_instances ci ON ci.instance_id=i.card_instance_id
   JOIN card_catalog c ON c.catalog_id=ci.catalog_id JOIN draw_results dr ON dr.result_id=ci.result_id JOIN orders o ON o.order_id=dr.order_id
   WHERE i.request_id=r.request_id),'[]'::jsonb) AS cards
  FROM exchange_requests r JOIN members mi ON mi.member_id=r.initiator_id JOIN members mr ON mr.member_id=r.recipient_id
  WHERE (${admin} OR r.initiator_id=${actor} OR r.recipient_id=${actor})
   AND (${id}::bigint IS NULL OR r.request_id=${id}::bigint)
   AND (${scope}='all' OR (${scope}='incoming' AND r.recipient_id=${actor}) OR (${scope}='outgoing' AND r.initiator_id=${actor}))
   AND (${status}='all' OR (${status}='active' AND r.status IN ${sql(ACTIVE)})
    OR (${status}='history' AND r.status NOT IN ${sql(ACTIVE)}) OR r.status=${status})
  ORDER BY r.created_at DESC,r.request_id DESC LIMIT ${limit+1} OFFSET ${offset}`
 return rows.map((r):ExchangeRequest=>({id:r.id,initiator:{id:r.initiator,nickname:r.initiator_nickname},recipient:{id:r.recipient,nickname:r.recipient_nickname},
  status:r.status,created_at:new Date(r.created_at).toISOString(),updated_at:new Date(r.updated_at).toISOString(),reply_deadline_at:new Date(r.reply_deadline_at).toISOString(),
  approved_at:r.approved_at?new Date(r.approved_at).toISOString():null,rejection_reason:r.rejection_reason,source_post_title:r.source_post_title,
  initiator_message:r.initiator_message,recipient_message:r.recipient_message,
  offer:r.cards.filter((c:{original_owner_id:string})=>c.original_owner_id===r.initiator),reply:r.cards.filter((c:{original_owner_id:string})=>c.original_owner_id===r.recipient)}))
}
export async function listExchangeRequests(env:DbEnv,actor:string,admin:boolean,scope:string,status:string,offset:number):Promise<ExchangeRequestListResponse>{
 return withDb(env,async sql=>{
  const requests=await loadRequests(sql,actor,admin,null,scope,status,offset,20)
  return {requests:requests.slice(0,20),has_more:requests.length>20}
 })
}
export async function getExchangeRequest(env:DbEnv,actor:string,admin:boolean,id:string){
 return withDb(env,async sql=>{
  const [request]=await loadRequests(sql,actor,admin,id,'all','all',0,1)
  if(!request)throw new E(404,'REQUEST_NOT_FOUND','找不到交換申請')
  return request
 })
}
export async function createExchangeRequest(env:DbEnv,actor:string,recipient:string,ids:string[],key:string,hash:string,postId?:string,message=''){
 return withDb(env,sql=>sql.begin(async tx=>{
  const db=tx as unknown as Sql
  await tx`SELECT pg_advisory_xact_lock(hashtextextended(${actor+':'+key},0))`
  const [existing]=await tx`SELECT request_id::text AS id,request_hash FROM exchange_requests WHERE initiator_id=${actor} AND submission_key=${key}`
  if(existing){if(existing.request_hash!==hash)throw new E(409,'SUBMISSION_CONFLICT','這次送出已建立交換申請，不能改用其他卡片或留言重試。請重新整理頁面確認既有申請；若要另發申請，請重新開啟選卡。');return {id:existing.id,already_created:true}}
  await participants(db,[actor,recipient])
  let title:string|null=null
  if(postId){const [post]=await tx`SELECT title FROM exchange_posts WHERE post_id=${postId} AND member_id=${recipient} FOR SHARE`
   if(!post)throw new E(409,'POST_UNAVAILABLE','來源貼文已不存在或不是此會員的貼文');title=post.title}
  const rows=await cardsForUpdate(db,ids)
  if(rows.some(r=>r.current_owner_id!==actor||r.exchange_status!=='Available'))throw new E(409,'CARD_UNAVAILABLE','只能選擇自己未鎖定的卡片')
  const deadline=await nextReplyDeadline(db)
  const [r]=await tx`INSERT INTO exchange_requests(initiator_id,recipient_id,submission_key,request_hash,source_post_id,source_post_title,reply_deadline_at,initiator_message)
   VALUES(${actor},${recipient},${key},${hash},${postId??null},${title},${deadline},${message}) RETURNING request_id::text AS id`
  for(const id of ids)await tx`INSERT INTO exchange_request_items(request_id,card_instance_id)VALUES(${r.id},${id})`
  await tx`UPDATE card_instances SET exchange_status='Locked' WHERE instance_id IN ${tx(ids)}`
  return {id:r.id,already_created:false}
 }))
}
export async function actOnExchangeRequest(env:DbEnv,actor:string,admin:boolean,id:string,action:ExchangeAction,replyIds:string[],reason:string|null,message=''){
 return withDb(env,sql=>sql.begin(async tx=>{
  const db=tx as unknown as Sql
  const [r]=await tx`SELECT *,initiator_id::text AS initiator,recipient_id::text AS recipient FROM exchange_requests WHERE request_id=${id} FOR UPDATE`
  if(!r||(!admin&&r.initiator!==actor&&r.recipient!==actor))throw new E(404,'REQUEST_NOT_FOUND','找不到交換申請')
  if(!ACTIVE.includes(r.status))throw new E(409,'INVALID_STATE','申請狀態已變更，請重新載入')
  if(r.status!=='Pending_Admin'&&new Date(r.reply_deadline_at).getTime()<=Date.now()){
   await tx`UPDATE exchange_requests SET status='Expired',updated_at=clock_timestamp() WHERE request_id=${id}`
   await unlock(db,id);return {expired:true as const,initiator:String(r.initiator),recipient:String(r.recipient)}
  }
  const initiator=actor===r.initiator,recipient=actor===r.recipient
  const allowed=admin ? (action==='approve'?r.status==='Pending_Admin':['reject','cancel'].includes(action)) :
   action==='reply'?recipient&&['Pending_Recipient','Renegotiating'].includes(r.status):
   action==='confirm'||action==='renegotiate'?initiator&&r.status==='Pending_Initiator':
   action==='cancel'?initiator&&r.status==='Pending_Recipient':
   action==='reject'?recipient&&['Pending_Recipient','Renegotiating'].includes(r.status):false
  if(!allowed)throw new E(403,'ACTION_FORBIDDEN','目前身分或申請階段不能進行此操作')
  if(['reject','cancel'].includes(action)){
   await tx`UPDATE exchange_requests SET status=${action==='reject'?'Rejected':'Cancelled'},rejection_reason=${reason},
    rejected_at=CASE WHEN ${action}='reject' THEN clock_timestamp() ELSE rejected_at END,
    reviewed_by_admin_id=${admin?actor:null},updated_at=clock_timestamp() WHERE request_id=${id}`
   await unlock(db,id);return {expired:false}
  }
  await participants(db,[r.initiator,r.recipient])
  const items=await tx`SELECT card_instance_id::text AS id FROM exchange_request_items WHERE request_id=${id}`
  const oldIds=items.map(i=>i.id)
  const allIds=[...new Set([...oldIds,...replyIds])].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1)
  const rows=await cardsForUpdate(db,allIds,replyIds)
  const existing=rows.filter(c=>oldIds.includes(c.id))
  if(existing.some(c=>!([r.initiator,r.recipient].includes(c.original_owner_id))||c.exchange_status!=='Locked'))throw new E(409,'CARD_UNAVAILABLE','申請中的卡片狀態已改變')
  if(action==='reply'){
   const added=rows.filter(c=>replyIds.includes(c.id))
   if(added.some(c=>c.current_owner_id!==actor||c.exchange_status!=='Available')||replyIds.some(card=>oldIds.includes(card)))throw new E(409,'CARD_UNAVAILABLE','只能選擇自己未鎖定的卡片')
   for(const card of replyIds)await tx`INSERT INTO exchange_request_items(request_id,card_instance_id)VALUES(${id},${card})`
   await tx`UPDATE card_instances SET exchange_status='Locked' WHERE instance_id IN ${tx(replyIds)}`
   await tx`UPDATE exchange_requests SET status='Pending_Initiator',recipient_message=${message},reply_deadline_at=${await nextReplyDeadline(db)},updated_at=clock_timestamp() WHERE request_id=${id}`
  }else if(action==='renegotiate'){
   const remove=existing.filter(c=>c.original_owner_id===r.recipient).map(c=>c.id)
   if(remove.length){await tx`DELETE FROM exchange_request_items WHERE request_id=${id} AND card_instance_id IN ${tx(remove)}`
    await tx`UPDATE card_instances SET exchange_status='Available' WHERE instance_id IN ${tx(remove)}`}
   await tx`UPDATE exchange_requests SET status='Renegotiating',reply_deadline_at=${await nextReplyDeadline(db)},updated_at=clock_timestamp() WHERE request_id=${id}`
  }else{
   if(!existing.some(c=>c.original_owner_id===r.initiator)||!existing.some(c=>c.original_owner_id===r.recipient))throw new E(409,'MISSING_CARDS','雙方都必須提供至少一張卡片')
   if(action==='confirm')await tx`UPDATE exchange_requests SET status='Pending_Admin',updated_at=clock_timestamp() WHERE request_id=${id}`
   if(action==='approve'){
    await tx`UPDATE card_instances SET current_owner_id=CASE WHEN original_owner_id=${r.initiator} THEN ${r.recipient}::bigint ELSE ${r.initiator}::bigint END,
     exchange_status='Exchanged',acquired_at=clock_timestamp() WHERE instance_id IN ${tx(oldIds)}`
    await tx`UPDATE exchange_requests SET status='Approved',approved_at=clock_timestamp(),reviewed_by_admin_id=${actor},updated_at=clock_timestamp() WHERE request_id=${id}`
   }
  }
  return {expired:false}
 }))
}
