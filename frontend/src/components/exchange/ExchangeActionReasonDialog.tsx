import {useState,type FormEvent} from 'react'
import type {ExchangeRequest} from '@yuto-aikatsu/shared'
import {Modal} from '../common/Modal'

export function ExchangeActionReasonDialog({request,action,busy,showId=false,onConfirm,onClose}:{
 request:ExchangeRequest;action:'reject'|'cancel';busy:boolean;showId?:boolean;onConfirm:(reason:string)=>Promise<void>;onClose:()=>void
}){
 const [reason,setReason]=useState(''),[error,setError]=useState('')
 const rejecting=action==='reject'
 const title=rejecting?'拒絕交換申請':'協助取消交換申請'
 async function submit(event:FormEvent){
  event.preventDefault()
  if(busy)return
  const value=reason.trim()
  if(!value){setError('請填寫原因');return}
  if(value.length>500){setError('原因最多 500 個字元');return}
  setError('')
  try{await onConfirm(value)}catch(err){setError(err instanceof Error?err.message:'操作失敗，請重試')}
 }
 return <Modal open onClose={()=>{if(!busy)onClose()}}>
  <form className="exchange-action-reason" aria-label={title} onSubmit={submit}
   onKeyDown={event=>{if(event.key==='Escape'&&!busy){event.preventDefault();onClose()}}}>
   <div className="modalhead"><h2>{title}</h2><button className="close" type="button" aria-label="關閉原因視窗" disabled={busy} onClick={onClose}>×</button></div>
   <p className="note">{showId ? `交換申請 #${request.id} · ` : ''}{request.initiator.nickname} ↔ {request.recipient.nickname}</p>
   <p className="info">{rejecting?'拒絕後申請會結束，雙方卡片將解除鎖定。':'取消後申請會結束，雙方卡片將解除鎖定。'}原因會顯示在會員的申請紀錄中。</p>
   <label className="exchange-message-field">{rejecting?'拒絕原因':'取消原因'}
    <textarea className="field" aria-label={rejecting?'拒絕原因':'取消原因'} autoFocus rows={4} required maxLength={500}
     value={reason} disabled={busy} placeholder="請說明原因，方便雙方了解處理結果。" onChange={event=>setReason(event.target.value)}/>
    <small>{reason.length}／500</small>
   </label>
   {error&&<p className="exchange-error" role="alert">{error}</p>}
   <div className="actions"><button className="btn outline" type="button" disabled={busy} onClick={onClose}>返回</button>
    <button className="btn primary" type="submit" disabled={busy}>{busy?'處理中…':rejecting?'確認拒絕':'確認取消'}</button></div>
  </form>
 </Modal>
}
