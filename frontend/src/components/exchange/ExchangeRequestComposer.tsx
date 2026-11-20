import {useEffect,useState,type FormEvent} from 'react'
import type {CardInstance,ExchangeMember,ExchangeRequest,ExchangeRequestResponse} from '@yuto-aikatsu/shared'
import {Modal} from '../common/Modal'
import {fetchExchangeEligibleCards,createExchangeRequest,actOnExchangeRequest} from '../../services/api/exchange-requests'

export function ExchangeRequestComposer({recipient,request,postId,onClose,onSaved}:{recipient:ExchangeMember;request?:ExchangeRequest;postId?:string;onClose:()=>void;onSaved:(request:ExchangeRequest)=>void}){
 const [cards,setCards]=useState<CardInstance[]>([]),[selected,setSelected]=useState<string[]>([])
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[step,setStep]=useState(1),[version,setVersion]=useState(0)
 const [emptyMessage,setEmptyMessage]=useState('')
 const [key]=useState(()=>crypto.randomUUID())
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError('')
  fetchExchangeEligibleCards(controller.signal).then(({cards,empty_message})=>{if(!controller.signal.aborted){setCards(cards);setEmptyMessage(empty_message??'目前沒有符合交換資格的卡片。卡片須為原始抽得、未鎖定、未列入出貨單，且在交換期間內。');setSelected([]);setStep(1)}},(err:unknown)=>{
   if(!controller.signal.aborted)setError(err instanceof Error?err.message:'卡片載入失敗')
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  return()=>controller.abort()
 },[version])
 async function submit(event:FormEvent){
  event.preventDefault();if(busy)return
  if(!selected.length){setError('請至少選擇一張卡片');return}
  if(step===1){setStep(2);setError('');return}
  setBusy(true);setError('')
  try{
   const result:ExchangeRequestResponse=request
    ?await actOnExchangeRequest(request.id,'reply',false,{card_ids:selected})
    :await createExchangeRequest({recipient_id:recipient.id,card_ids:selected,submission_key:key,...(postId?{source_post_id:postId}:{})})
   onSaved(result.request)
  }catch(err){setError(err instanceof Error?err.message:'送出失敗，請重試')}finally{setBusy(false)}
 }
 const chosen=cards.filter(c=>selected.includes(c.id))
 return <Modal open onClose={()=>{if(!busy)onClose()}}><form className="exchange-request-composer" onSubmit={submit} onKeyDown={event=>{if(event.key==='Escape'&&!busy)onClose()}} aria-label={request?'回覆交換申請':'發起交換申請'}>
  <div className="modalhead"><h2>{request?'回覆交換申請':'發起交換申請'}</h2><button type="button" className="close" aria-label="關閉選卡" disabled={busy} onClick={onClose}>×</button></div>
  <p className="note">步驟 {step}／2 · 交換對象：<b>{recipient.nickname}</b> · {step===1?'選擇你願意提供的實體卡':'確認提供的卡片'}</p>
  <p className="exchange-compose-status" role="status">{request?'確認回覆後才會儲存選卡。':'尚未送出申請；完成選卡並按「送出申請並鎖卡」後才會建立紀錄。'}</p>
  <p className="info">送出後會鎖定選中的卡片，不能再交換或出貨。每次回覆與確認限 48 小時。新選的卡片須在交換期間內；送審後不因管理員延遲而逾期。</p>
  {loading?<p role="status">卡片載入中…</p>:step===1?<>
   {cards.length===0&&!error&&<div className="empty">{emptyMessage}</div>}
   <div className="checklist">{cards.map(card=><label className="check" key={card.id}>
    <input type="checkbox" checked={selected.includes(card.id)} disabled={busy||(!selected.includes(card.id)&&selected.length>=100)}
     onChange={()=>setSelected(prev=>prev.includes(card.id)?prev.filter(id=>id!==card.id):[...prev,card.id])} aria-label={`選擇 ${card.id}`}/>
    {card.image_url&&<img className="exchange-choice-image" src={card.image_url} alt="" loading="lazy"/>}
    <span><strong>{card.name}</strong><small>{card.id} · {card.batch_name}</small></span>
   </label>)}</div>
   <p className="note">已選 {selected.length} 張，每張實體卡有獨立編號。</p>
  </>:<div className="exchange-confirm-cards">{chosen.map(card=><p key={card.id}><b>{card.name}</b><small>{card.id} · {card.batch_name}</small></p>)}</div>}
  {error&&<div role="alert" className="exchange-error">{error}<button type="button" className="btn soft" disabled={busy} onClick={()=>setVersion(n=>n+1)}>重新載入卡片</button></div>}
  <div className="actions"><button type="button" className="btn outline" disabled={busy} onClick={step===2?()=>setStep(1):onClose}>{step===2?'上一步':'取消'}</button>
   <button type="submit" className="btn primary" disabled={loading||busy||!selected.length}>{busy?'送出中…':step===1?'下一步：確認卡片':request?'確認回覆並鎖卡':'送出申請並鎖卡'}</button></div>
 </form></Modal>
}
