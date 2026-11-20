import type {ExchangeMember,ExchangeRequestInput,ExchangeRequestResponse,ExchangeRequestListResponse,ExchangeEligibleCardsResponse,ExchangeAction} from '@yuto-aikatsu/shared'
import {apiRequest} from './client'
export function fetchExchangeMembers(q='',id?:string,signal?:AbortSignal){
 const query=new URLSearchParams({q});if(id)query.set('id',id)
 return apiRequest<{members:ExchangeMember[]}>(`/api/exchange-requests/members?${query}`,{signal})
}
export function fetchExchangeEligibleCards(signal?:AbortSignal){return apiRequest<ExchangeEligibleCardsResponse>('/api/exchange-requests/eligible-cards',{signal})}
export function fetchExchangeRequests(admin:boolean,scope:string,status:string,offset:number,signal?:AbortSignal){
 return apiRequest<ExchangeRequestListResponse>(`/api/${admin?'admin/':''}exchange-requests?${new URLSearchParams({scope,status,offset:String(offset)})}`,{signal})
}
export function fetchExchangeRequest(id:string,admin=false){return apiRequest<ExchangeRequestResponse>(`/api/${admin?'admin/':''}exchange-requests/${encodeURIComponent(id)}`)}
export function createExchangeRequest(input:ExchangeRequestInput){return apiRequest<ExchangeRequestResponse>('/api/exchange-requests',{method:'POST',body:JSON.stringify(input)})}
export function actOnExchangeRequest(id:string,action:ExchangeAction,admin=false,body:object={}){
 return apiRequest<ExchangeRequestResponse>(`/api/${admin?'admin/':''}exchange-requests/${encodeURIComponent(id)}/${action}`,{method:'POST',body:JSON.stringify(body)})
}
