import {Hono} from 'hono'
import {bodyLimit} from 'hono/body-limit'
import type {ExchangeAction} from '@yuto-aikatsu/shared'
import type {AppEnv} from '../types/env.js'
import {requireMember} from '../middleware/require-member.js'
import {requireAdmin} from '../middleware/auth.js'
import {ok,fail} from '../utils/response.js'
import {exchangeId} from '../utils/exchange-request-validation.js'
import {ExchangeRequestError,expireExchangeRequests,eligibleExchangeCards,searchExchangeMembers,createRequest,getRequest,listRequests,actOnRequest} from '../services/exchange-request-service.js'

function routes(admin:boolean){
 const app=new Hono<AppEnv>()
 app.use('*',admin?requireAdmin():requireMember)
 app.use('*',bodyLimit({maxSize:16384,onError:c=>fail(c,400,'VALIDATION_ERROR','資料過長')}))
 app.use('*',async(c,next)=>{await expireExchangeRequests(c.env);await next()})
 app.onError((error,c)=>{if(error instanceof ExchangeRequestError)return fail(c,error.status,error.code,error.message);throw error})
 app.get('/',async c=>ok(c,await listRequests(c.env,c.get('member').id,admin,c.req.query())))
 if(!admin){
  app.get('/eligible-cards',async c=>ok(c,await eligibleExchangeCards(c.env,c.get('member').id)))
  app.get('/members',async c=>{
   const q=(c.req.query('q')??'').trim(),id=c.req.query('id')
   if(q.length>100)return fail(c,400,'VALIDATION_ERROR','搜尋文字過長')
   return ok(c,{members:await searchExchangeMembers(c.env,c.get('member').id,q,id?exchangeId(id):undefined)})
  })
  app.post('/',async c=>{
   let body:unknown;try{body=await c.req.json()}catch{return fail(c,400,'VALIDATION_ERROR','資料格式不正確')}
   const result=await createRequest(c.env,c.get('member').id,body)
   return ok(c,result,result.already_created?200:201)
  })
 }
 app.get('/:id',async c=>ok(c,{request:await getRequest(c.env,c.get('member').id,admin,c.req.param('id'))}))
 const actions:ExchangeAction[]=admin?['approve','reject','cancel']:['reply','confirm','renegotiate','reject','cancel']
 for(const action of actions)app.post(`/:id/${action}`,async c=>{
  let body:unknown;try{body=await c.req.json()}catch{return fail(c,400,'VALIDATION_ERROR','資料格式不正確')}
  return ok(c,await actOnRequest(c.env,c.get('member').id,admin,c.req.param('id'),action,body))
 })
 return app
}
export const exchangeRequestRoutes=routes(false)
export const adminExchangeRequestRoutes=routes(true)
