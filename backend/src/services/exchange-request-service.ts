import type {ExchangeAction} from '@yuto-aikatsu/shared'
import type {DbEnv} from '../db/client.js'
import {hashToken} from '../auth/password.js'
import {createExchangeRequest,actOnExchangeRequest,getExchangeRequest,listExchangeRequests,expireExchangeRequests as expireStoredExchangeRequests} from '../repositories/exchange-request-repository.js'
import {ExchangeRequestError as E,exchangeId,exchangeCardIds,exchangeReason,exchangeBody,exchangeMessage} from '../utils/exchange-request-validation.js'
import {notifyExchangeAction,notifyExchangeExpired,notifyIncomingExchange} from './notification-service.js'
export {eligibleExchangeCards,searchExchangeMembers} from '../repositories/exchange-request-repository.js'
export {ExchangeRequestError} from '../utils/exchange-request-validation.js'
export function getRequest(env:DbEnv,actor:string,admin:boolean,id:string){return getExchangeRequest(env,actor,admin,exchangeId(id))}
export function listRequests(env:DbEnv,actor:string,admin:boolean,q:Record<string,string>){
 const scope=q.scope??'all',status=q.status??'all',offset=Number(q.offset??0)
 const statuses=['all','active','history','Pending_Recipient','Pending_Initiator','Pending_Admin','Renegotiating','Approved','Rejected','Cancelled','Expired']
 if(!['all','incoming','outgoing'].includes(scope)||!statuses.includes(status)||!Number.isInteger(offset)||offset<0||offset>100000)throw new E(400,'VALIDATION_ERROR','搜尋條件不正確')
 return listExchangeRequests(env,actor,admin,scope,status,offset)
}
export async function createRequest(env:DbEnv,actor:string,body:unknown){
 const data=exchangeBody(body),recipient=exchangeId(data.recipient_id),ids=exchangeCardIds(data.card_ids)
 if(recipient===actor)throw new E(400,'SELF_EXCHANGE','不能與自己交換')
 if(typeof data.submission_key!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.submission_key))throw new E(400,'VALIDATION_ERROR','送出識別碼不正確')
 const post=data.source_post_id===undefined?undefined:exchangeId(data.source_post_id)
 const message=exchangeMessage(data.message)
 // Keep the hash for an empty message compatible with pre-migration requests.
 const hash=await hashToken(JSON.stringify({recipient,ids,post:post??null,...(message?{message}:{})}))
 const result=await createExchangeRequest(env,actor,recipient,ids,data.submission_key.toLowerCase(),hash,post,message)
 if(!result.already_created)await notifyIncomingExchange(env,recipient,result.id)
 return {request:await getExchangeRequest(env,actor,false,result.id),already_created:result.already_created}
}
export async function expireExchangeRequests(env:DbEnv){
 const rows=await expireStoredExchangeRequests(env)
 if(rows.length)await notifyExchangeExpired(env,rows)
 return rows.length
}
export async function actOnRequest(env:DbEnv,actor:string,admin:boolean,id:string,action:ExchangeAction,body:unknown){
 const data=exchangeBody(body),requestId=exchangeId(id)
 const ids=action==='reply'?exchangeCardIds(data.card_ids):[]
 const reason=action==='reject'||(admin&&action==='cancel')?exchangeReason(data.reason):null
 const message=action==='reply'?exchangeMessage(data.message):''
 const result=await actOnExchangeRequest(env,actor,admin,requestId,action,ids,reason,message)
 if(result.expired && result.initiator && result.recipient){
  await notifyExchangeExpired(env,[{id:requestId,initiator:result.initiator,recipient:result.recipient}])
  throw new E(409,'REQUEST_EXPIRED','申請已逾期，卡片已解除鎖定')
 }
 if(result.expired)throw new E(409,'REQUEST_EXPIRED','申請已逾期，卡片已解除鎖定')
 const request=await getExchangeRequest(env,actor,admin,requestId)
 await notifyExchangeAction(env,actor,admin,action,request)
 return {request}
}
