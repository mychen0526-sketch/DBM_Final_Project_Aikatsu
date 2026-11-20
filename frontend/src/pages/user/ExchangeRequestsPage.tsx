import {useEffect,useState,type FormEvent} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import type {ExchangeMember,ExchangeRequest} from '@yuto-aikatsu/shared'
import {useAuth} from '../../app/AuthContext'
import {fetchExchangeMembers} from '../../services/api/exchange-requests'
import {ExchangeRequestPanel} from '../../components/exchange/ExchangeRequestPanel'
import {ExchangeRequestComposer} from '../../components/exchange/ExchangeRequestComposer'
import {BannerArt} from '../../components/common/BannerArt'
import {Mark, MemberIcon} from '../../components/common/Mark'
import './exchange.css'
import './exchange-requests.css'

export function ExchangeRequestsPage(){
 const {member}=useAuth(),[params,setParams]=useSearchParams()
 const [query,setQuery]=useState(''),[members,setMembers]=useState<ExchangeMember[]>([]),[searched,setSearched]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [recipient,setRecipient]=useState<ExchangeMember|null>(null),[refresh,setRefresh]=useState(0),[message,setMessage]=useState(''),[createdRequest,setCreatedRequest]=useState<ExchangeRequest|null>(null)
 const target=params.get('recipient'),post=params.get('post')??undefined
 useEffect(()=>{
  if(!target)return
  const controller=new AbortController();setError('');setBusy(true)
  fetchExchangeMembers('',target,controller.signal).then(data=>{
   if(controller.signal.aborted)return
   if(!data.members[0])setError('找不到可交換的對象，對方可能已停用或無法與自己交換')
   else setRecipient(data.members[0])
  },(err:unknown)=>{if(!controller.signal.aborted)setError(err instanceof Error?err.message:'無法取得會員')}).finally(()=>{if(!controller.signal.aborted)setBusy(false)})
  return()=>controller.abort()
 },[target])
 async function search(event:FormEvent){
  event.preventDefault();setBusy(true);setError('');setSearched(false)
  try{setMembers((await fetchExchangeMembers(query.trim())).members);setSearched(true)}catch(err){setError(err instanceof Error?err.message:'搜尋失敗')}finally{setBusy(false)}
 }
 function close(){setRecipient(null);setParams({}, {replace:true})}
 return <section className="page-shell exchange-page">
  <Link className="guide-jump" to="/help#exchange-flow"><div className="guide-jump-text"><strong><Mark name="c" /> 不確定怎麼交換？</strong><span>發起 → 對方回覆 → 確認 → 管理員審核</span></div><span className="guide-jump-cta">看說明 →</span></Link>
  <div className="sectiontop"><div><h2 className="page-banner-title"><BannerArt index={0} />我的交換申請</h2><p>從持有的實體卡選擇，雙方確認後由管理員完成交換。</p></div><Link className="btn soft" to="/exchange">去交換廣場 ↗</Link></div>
  {member?.role==='User'&&<div className="member-finder"><div className="finder-head"><div><h3><Mark name="d" /> 直接發起交換申請</h3><p>輸入暱稱或會員編號，選擇交換對象。</p></div></div>
   <form className="exchange-toolbar" onSubmit={search}><input className="field search" aria-label="搜尋交換會員" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)} placeholder="輸入會員暱稱或編號"/><button className="btn soft" type="submit" disabled={busy}>搜尋會員</button></form>
   {busy&&<p role="status">讀取中…</p>}
   <div className="member-results">{members.map(m=><div className="member-card" key={m.id}><div className="avatar" aria-hidden><MemberIcon /></div><div className="member-meta"><strong>{m.nickname}</strong><small>會員 {m.id}</small></div><button className="btn soft" type="button" onClick={()=>{setParams({}, {replace:true});setRecipient(m)}}>選擇會員 →</button></div>)}</div>
   {searched&&!members.length&&<div className="empty">找不到符合條件的會員。</div>}
  </div>}
  {error&&<p role="alert" className="exchange-error">{error}</p>}{message&&<p role="status" className="info">{message}</p>}
  <ExchangeRequestPanel key={refresh} highlightId={createdRequest?.id} initialScope={createdRequest?'outgoing':'all'} initialStatus={createdRequest?'all':'active'}/>
  <div className="info">對方尚未回覆前可自行取消；回覆後若需取消，請聯絡管理員。逾期申請會解除卡片鎖定。</div>
  {recipient&&<ExchangeRequestComposer recipient={recipient} postId={post} onClose={close} onSaved={saved=>{close();setCreatedRequest(saved);setRefresh(n=>n+1);setMessage(`交換申請 #${saved.id} 已送出，卡片已鎖定，等待對方回覆。下方已顯示我發起的申請。`)}}/>}
 </section>
}
