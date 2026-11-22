import {useEffect,useState} from 'react'
import type {ExchangeRequest,ExchangeAction,ExchangeRequestCard} from '@yuto-aikatsu/shared'
import {EXCHANGE_REQUEST_STATUS_LABEL} from '@yuto-aikatsu/shared'
import {useAuth} from '../../app/AuthContext'
import {AdminActionDialog} from '../admin/AdminActionDialog'
import {Modal} from '../common/Modal'
import {ExchangeActionReasonDialog} from './ExchangeActionReasonDialog'
import {ExchangeRequestComposer} from './ExchangeRequestComposer'
import {fetchExchangeRequests,fetchExchangeRequest,actOnExchangeRequest} from '../../services/api/exchange-requests'
import {Mark} from '../common/Mark'

const active=['Pending_Recipient','Pending_Initiator','Pending_Admin','Renegotiating']
function Cards({title,cards,showIds}:{title:string;cards:ExchangeRequestCard[];showIds:boolean}){
 return <div className="exchange-request-side"><h4>{title} · {cards.length} 張</h4>{cards.length?cards.map(card=><div className="exchange-request-card" key={card.id}>
  {card.image_url&&<img src={card.image_url} alt="" loading="lazy"/>}<span><b>{card.name}</b>{showIds&&<small>{card.id} · {card.batch_id}</small>}</span>
 </div>):<p className="note">尚未選擇卡片</p>}</div>
}
function Messages({request}:{request:ExchangeRequest}){
 if(!request.initiator_message&&!request.recipient_message)return null
 return <div className="exchange-message-list">
  {request.initiator_message&&<section className="exchange-message"><h4>{request.initiator.nickname} 的留言</h4><p>{request.initiator_message}</p></section>}
  {request.recipient_message&&<section className="exchange-message"><h4>{request.recipient.nickname}{request.status==='Renegotiating'?' 上次回覆的留言':' 的留言'}</h4><p>{request.recipient_message}</p></section>}
 </div>
}
export function ExchangeRequestPanel({admin=false,refresh=0,highlightId,initialScope='all',initialStatus}:{admin?:boolean;refresh?:number;highlightId?:string;initialScope?:string;initialStatus?:string}){
 const {member}=useAuth()
 const [requests,setRequests]=useState<ExchangeRequest[]>([]),[scope,setScope]=useState(initialScope),[status,setStatus]=useState(initialStatus??(admin?'Pending_Admin':'active'))
 const [offset,setOffset]=useState(0),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('')
 const [reasonAction,setReasonAction]=useState<{request:ExchangeRequest;action:'reject'|'cancel'}|null>(null)
 const [adminAction,setAdminAction]=useState<{request:ExchangeRequest;action:'approve'|'reject'|'cancel'}|null>(null)
 const [version,setVersion]=useState(0),[busy,setBusy]=useState(false),[detail,setDetail]=useState<ExchangeRequest|null>(null),[reply,setReply]=useState<ExchangeRequest|null>(null)
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('');setRequests([])
  fetchExchangeRequests(admin,scope,status,offset,controller.signal).then(data=>{if(!controller.signal.aborted){setRequests(data.requests);setHasMore(data.has_more)}},(err:unknown)=>{
   if(!controller.signal.aborted)setError(err instanceof Error?err.message:'讀取交換申請失敗')
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[admin,scope,status,offset,version,refresh])
 useEffect(()=>{
  if(loading||!highlightId)return
  const entry=document.getElementById(`exchange-request-${highlightId}`)
  if(entry){entry.scrollIntoView({behavior:'smooth',block:'center'});entry.focus({preventScroll:true})}
 },[loading,highlightId,requests])
 async function show(request:ExchangeRequest){
  setBusy(true);setError('')
  try{setDetail((await fetchExchangeRequest(request.id,admin)).request)}catch(err){setError(err instanceof Error?err.message:'讀取失敗')}finally{setBusy(false)}
 }
 async function performAction(request:ExchangeRequest,action:ExchangeAction,reason?:string){
  setBusy(true);setError('');setMessage('')
  try{
   await actOnExchangeRequest(request.id,action,admin,reason?{reason}:{})
   setDetail(null);setReasonAction(null);setMessage(action==='approve'?'交換已核准，卡片所有權已移轉':action==='confirm'?'已送交管理員審核':action==='renegotiate'?'已請對方重新選卡':action==='reject'?'申請已拒絕，卡片已解鎖':'申請已取消，卡片已解鎖')
   setVersion(n=>n+1)
  }finally{setBusy(false)}
 }
 async function act(request:ExchangeRequest,action:ExchangeAction){
  if(busy)return
  if(admin&&(action==='approve'||action==='reject'||action==='cancel')){
   setAdminAction({request,action});return
  }
  if(action==='reject'){
   setReasonAction({request,action});return
  }
  if(!window.confirm(action==='confirm'?'確認雙方卡片並送交管理員審核？':action==='renegotiate'?'重新協商將解除對方卡片的鎖定，請對方重新選卡。確定繼續？':'確定取消申請並解除卡片鎖定？'))return
  try{await performAction(request,action)}catch(err){setError(err instanceof Error?err.message:'操作失敗，請重新整理')}
 }
 function actions(request:ExchangeRequest){
  if(!active.includes(request.status))return null
  const mine=request.initiator.id===member?.id,theirs=request.recipient.id===member?.id
  return <div className="request-actions">
   <button className="btn outline" type="button" disabled={busy} onClick={()=>show(request)}>查看詳情</button>
   {!admin&&theirs&&['Pending_Recipient','Renegotiating'].includes(request.status)&&<>
    <button className="btn primary" type="button" disabled={busy} onClick={()=>setReply(request)}>回覆並選卡</button>
    <button className="btn outline" type="button" disabled={busy} onClick={()=>act(request,'reject')}>拒絕申請</button>
   </>}
   {!admin&&mine&&request.status==='Pending_Recipient'&&<button className="btn outline" type="button" disabled={busy} onClick={()=>act(request,'cancel')}>取消申請</button>}
   {!admin&&mine&&request.status==='Pending_Initiator'&&<>
    <button className="btn primary" type="button" disabled={busy} onClick={()=>act(request,'confirm')}>確認交換</button>
    <button className="btn soft" type="button" disabled={busy} onClick={()=>act(request,'renegotiate')}>重新協商</button>
   </>}
   {admin&&<>{request.status==='Pending_Admin'&&<button className="btn primary" type="button" disabled={busy} onClick={()=>act(request,'approve')}>核准交換</button>}
    <button className="btn outline" type="button" disabled={busy} onClick={()=>act(request,'reject')}>拒絕申請</button>
    <button className="btn outline" type="button" disabled={busy} onClick={()=>act(request,'cancel')}>協助取消</button></>}
  </div>
 }
 return <section className={admin?'admin-panel exchange-request-panel':'exchange-request-panel'} aria-label={admin?'管理員交換審核':'我的交換申請紀錄'}>
  <div className="sectiontop"><div><h2>{admin?<><Mark name="c" /> 交換審核</>:<><Mark name="d" /> 我的交換申請紀錄</>}</h2><p>{admin?'核對雙方實體卡後核准，或協助取消進行中的申請。':'查看你發起或收到的交換申請與進度。'}</p></div>
   <button type="button" className="btn soft" disabled={loading||busy} onClick={()=>setVersion(n=>n+1)}>重新整理</button></div>
  <div className="exchange-toolbar">
   {!admin&&<select className="field" aria-label="申請方向" value={scope} onChange={e=>{setScope(e.target.value);setOffset(0)}}><option value="all">全部方向</option><option value="incoming">我收到的</option><option value="outgoing">我發起的</option></select>}
   <select className="field" aria-label="申請狀態" value={status} onChange={e=>{setStatus(e.target.value);setOffset(0)}}>
    {admin&&<option value="Pending_Admin">等待管理員審核</option>}<option value="active">進行中</option><option value="history">歷史紀錄</option><option value="all">全部狀態</option>
   </select>
  </div>
  {message&&<p role="status" className="info">{message}</p>}{error&&<div role="alert" className="exchange-error">{error} <button className="btn soft" type="button" onClick={()=>setVersion(n=>n+1)}>重新載入</button></div>}
  {loading?<div className="empty" role="status">交換申請載入中…</div>:!error&&requests.length===0?<div className="empty">目前還沒有符合條件的交換申請 ♡</div>:null}
  <div className="requests">{requests.map(request=><article className={`request exchange-request-entry${highlightId===request.id?' exchange-request-new':''}`} key={request.id} id={`exchange-request-${request.id}`} tabIndex={-1}>
   <div className="exchange-request-heading"><div>{admin&&<small>交換申請 #{request.id}</small>}<strong>{request.initiator.nickname} ↔ {request.recipient.nickname}</strong></div>
    <span className={`rstatus ${request.status==='Approved'?'done':'wait'}`}>{EXCHANGE_REQUEST_STATUS_LABEL[request.status]}</span></div>
   {request.source_post_title&&<p className="note">來自貼文：{request.source_post_title}</p>}
   <Messages request={request}/>
   <div className="exchange-request-sides"><Cards title={request.initiator.nickname+' 提供'} cards={request.offer} showIds={admin}/><Cards title={request.recipient.nickname+' 提供'} cards={request.reply} showIds={admin}/></div>
   {active.includes(request.status)&&request.status!=='Pending_Admin'&&<p className="note">回覆期限：{new Date(request.reply_deadline_at).toLocaleString('zh-TW')}</p>}
   {request.status==='Pending_Admin'&&<p className="note">雙方已確認，等待管理員審核。</p>}
   {request.rejection_reason&&<p className="note">原因：{request.rejection_reason}</p>}
   {request.status==='Approved'&&<p className="note">已完成卡片移轉，交換取得的卡片不能再次交換。</p>}
   {actions(request)}{!active.includes(request.status)&&<button type="button" className="btn outline" disabled={busy} onClick={()=>show(request)}>查看詳情</button>}
  </article>)}</div>
  {!loading&&!error&&<nav className="exchange-pagination" aria-label="交換申請分頁"><button type="button" className="btn outline" disabled={offset===0} onClick={()=>setOffset(n=>Math.max(0,n-20))}>上一頁</button><span>第 {offset/20+1} 頁</span><button type="button" className="btn outline" disabled={!hasMore} onClick={()=>setOffset(n=>n+20)}>下一頁</button></nav>}
  {reply&&<ExchangeRequestComposer recipient={reply.initiator} request={reply} onClose={()=>setReply(null)} onSaved={()=>{setReply(null);setVersion(n=>n+1);setMessage('已回覆並鎖定選中的卡片，等待發起人確認')}}/>}
  {reasonAction&&<ExchangeActionReasonDialog key={`${reasonAction.request.id}-${reasonAction.action}`} request={reasonAction.request} action={reasonAction.action}
   busy={busy} showId={admin} onClose={()=>setReasonAction(null)} onConfirm={reason=>performAction(reasonAction.request,reasonAction.action,reason)}/>}
  {adminAction&&<AdminActionDialog
   title={adminAction.action==='approve'?'核准交換':adminAction.action==='reject'?'拒絕交換申請':'協助取消交換申請'}
   description={`交換申請 #${adminAction.request.id} · ${adminAction.request.initiator.nickname} ↔ ${adminAction.request.recipient.nickname}。${adminAction.action==='approve'?'核准後會移轉雙方卡片的所有權。':'申請結束後會解除卡片鎖定，原因會顯示在會員的申請紀錄。'}`}
   confirmLabel={adminAction.action==='approve'?'確認核准':adminAction.action==='reject'?'確認拒絕':'確認取消申請'}
   defaultReason={adminAction.action==='approve'?undefined:''}
   reasonLabel={adminAction.action==='reject'?'拒絕原因':'取消原因'}
   busy={busy}
   onClose={()=>setAdminAction(null)}
   onConfirm={reason=>performAction(adminAction.request,adminAction.action,reason)}
  />}
  <Modal open={!!detail} onClose={()=>setDetail(null)}>{detail&&<><div className="modalhead"><h2>{admin?`交換申請 #${detail.id}`:'交換申請'}</h2><button type="button" className="close" aria-label="關閉申請詳情" onClick={()=>setDetail(null)}>×</button></div>
   <p>{EXCHANGE_REQUEST_STATUS_LABEL[detail.status]} · 建立於 {new Date(detail.created_at).toLocaleString('zh-TW')}</p>
   <Messages request={detail}/>
   <div className="exchange-request-sides"><Cards title={detail.initiator.nickname+' 提供'} cards={detail.offer} showIds={admin}/><Cards title={detail.recipient.nickname+' 提供'} cards={detail.reply} showIds={admin}/></div>
   {detail.rejection_reason&&<p>原因：{detail.rejection_reason}</p>}
  </>}</Modal>
 </section>
}
