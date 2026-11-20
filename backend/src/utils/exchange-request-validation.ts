export class ExchangeRequestError extends Error {
 constructor(public status:400|403|404|409,public code:string,message:string){super(message)}
}
export const ACTIVE_EXCHANGE_STATUSES=['Pending_Recipient','Pending_Initiator','Pending_Admin','Renegotiating']
export function exchangeId(value:unknown,prefix=''):string {
 if(typeof value!=='string'||!(prefix ? new RegExp(`^${prefix}[0-9]{1,18}$`) : /^[1-9][0-9]{0,17}$/).test(value)) throw new ExchangeRequestError(400,'VALIDATION_ERROR','編號格式不正確')
 const n=BigInt(prefix?value.slice(prefix.length):value)
 if(n<=0n||n>999999999999999999n) throw new ExchangeRequestError(400,'VALIDATION_ERROR','編號格式不正確')
 return n.toString()
}
export function exchangeCardIds(value:unknown):string[] {
 if(!Array.isArray(value)||value.length<1||value.length>100) throw new ExchangeRequestError(400,'VALIDATION_ERROR','請選擇 1–100 張卡片')
 const ids=value.map(v=>exchangeId(v,'I')).sort((a,b)=>BigInt(a)<BigInt(b)?-1:1)
 if(new Set(ids).size!==ids.length) throw new ExchangeRequestError(400,'VALIDATION_ERROR','不能重複選擇同一張實體卡')
 return ids
}
export function exchangeReason(value:unknown):string {
 if(typeof value!=='string'||!value.trim()||value.trim().length>500) throw new ExchangeRequestError(400,'VALIDATION_ERROR','請填寫 1–500 字的原因')
 return value.trim()
}
export function exchangeMessage(value:unknown):string {
 if(value===undefined)return ''
 if(typeof value!=='string'||value.length>1000)throw new ExchangeRequestError(400,'VALIDATION_ERROR','留言最多 1,000 個字元')
 return value.trim()
}
export function exchangeBody(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)) throw new ExchangeRequestError(400,'VALIDATION_ERROR','資料格式不正確')
 return value as Record<string,unknown>
}
