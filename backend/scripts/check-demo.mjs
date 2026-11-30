// Readiness check for local classroom demo. No approve/create/cancel business actions.
import {spawnSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const base='http://127.0.0.1:5173',report={checked_at:new Date().toISOString(),node:process.version,base,checks:[],sessions_cleaned:true}
const cookies=[]
async function check(name,fn){try{const detail=await fn();report.checks.push({name,passed:true,detail});console.log('PASS '+name)}catch(error){report.checks.push({name,passed:false,detail:error.message});console.error('FAIL '+name+': '+error.message);process.exitCode=1}}
async function api(url,cookie,method='GET',body){const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json','X-Requested-With':'YutoApp',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const json=await response.json();return {response,json}}
function assert(value,message){if(!value)throw new Error(message)}
try{
 await check('Docker資料庫健康',async()=>{const result=spawnSync('docker',['compose','ps','--format','json'],{cwd:root,encoding:'utf8'});assert(result.status===0,'Docker未啟動或容器無法查詢');let rows;try{const parsed=JSON.parse(result.stdout);rows=Array.isArray(parsed)?parsed:[parsed]}catch{rows=result.stdout.trim().split('\n').filter(Boolean).map(x=>JSON.parse(x))}const db=rows.find(x=>x.Service==='db');assert(db?.State==='running'&&db?.Health==='healthy','db尚未healthy');return {state:db.State,health:db.Health}})
 await check('前端與API代理',async()=>{const r=await fetch(base,{signal:AbortSignal.timeout(10000)});assert(r.ok,'前端無法開啟');const {response,json}=await api('/api/health');assert(response.ok&&json.success&&json.data.database==='configured','API未配置資料庫');return {frontend:r.status,api:response.status,note:'health只檢查有無設定；登入與讀取API另驗證實際資料庫連線'}})
 let a,b,admin
 for(const [username,password,role] of [['sakura','Sakura2026!','User'],['aoi','Aoi2026!','User'],['admin','Admin2026!','Admin']]){
  await check(username+'登入、session及身分',async()=>{const r=await api('/api/auth/login',undefined,'POST',{username,password});assert(r.response.ok&&r.json.success,'登入失敗（請先確認展示帳號未改密碼）');const cookie=r.response.headers.get('set-cookie')?.split(';')[0];assert(cookie,'缺少session cookie');cookies.push(cookie);const me=await api('/api/me',cookie);assert(me.response.ok&&me.json.data.member.role===role,'session或身分不符');const session={cookie,id:me.json.data.member.id};if(username==='sakura')a=session;else if(username==='aoi')b=session;else admin=session;return {http:me.response.status,role,member_id:session.id}})
 }
 await check('兩位會員session互不覆蓋',async()=>{assert(a&&b,'會員登入未通過');assert(a.id!==b.id,'兩個session不應是同一會員');const [ra,rb]=await Promise.all([api('/api/me',a.cookie),api('/api/me',b.cookie)]);assert(ra.json.data.member.id===a.id&&rb.json.data.member.id===b.id,'並行session身分錯誤');return {distinct_accounts:true}})
 if(a){for(const endpoint of ['/api/catalog','/api/me/cards','/api/me/orders','/api/me/shipments','/api/exchange-posts','/api/site-settings'])await check('會員讀取 '+endpoint,async()=>{const r=await api(endpoint,a.cookie);assert(r.response.ok&&r.json.success,'讀取失敗 HTTP '+r.response.status);return {http:r.response.status}})}
 if(admin){for(const endpoint of ['/api/admin/dashboard','/api/admin/order-applications','/api/admin/exchange-requests','/api/admin/shipping/shipments','/api/admin/settings'])await check('管理員讀取 '+endpoint,async()=>{const r=await api(endpoint,admin.cookie);assert(r.response.ok&&r.json.success,'讀取失敗 HTTP '+r.response.status);return {http:r.response.status}})}
 await check('甲乙有可新發起交換的卡片',async()=>{
  const query=`SELECT cr.username,count(ci.instance_id) FILTER(WHERE dr.status='Published' AND ci.exchange_status='Available' AND ci.current_owner_id=ci.original_owner_id AND b.status<>'Cancelled' AND b.exchange_start_at<=clock_timestamp() AND b.exchange_end_at>clock_timestamp() AND NOT EXISTS(SELECT 1 FROM shipment_items si JOIN shipments sh ON sh.shipment_id=si.shipment_id WHERE si.card_instance_id=ci.instance_id AND sh.status<>'Cancelled')) AS eligible_cards FROM member_credentials cr LEFT JOIN card_instances ci ON ci.current_owner_id=cr.member_id LEFT JOIN draw_results dr ON dr.result_id=ci.result_id LEFT JOIN orders o ON o.order_id=dr.order_id LEFT JOIN draw_batches b ON b.batch_id=o.batch_id WHERE cr.username IN ('sakura','aoi') GROUP BY cr.username ORDER BY cr.username`
  const result=spawnSync('docker',['compose','exec','-T','db','psql','-X','-U','yuto','-d','yuto_aikatsu','-At','-c',query],{cwd:root,encoding:'utf8'})
  assert(result.status===0,'無法查詢交換展示資格')
  const rows=result.stdout.trim().split('\n').filter(Boolean).map(line=>{const [username,count]=line.split('|');return {username,eligible_cards:Number(count)}})
  assert(rows.length===2&&rows.every(r=>r.eligible_cards>0),'展示資料未就緒：'+rows.map(r=>r.username+'可交換'+r.eligible_cards+'張').join('、')+'；請確認持卡批次窗口、鎖定及出貨狀態。')
  return rows
 })
 if(a)await check('會員不可取得管理員資料',async()=>{const r=await api('/api/admin/dashboard',a.cookie);assert(r.response.status===403,'預期403');return {http:403}})
}finally{
 for(const cookie of cookies){try{const r=await api('/api/auth/logout',cookie,'POST',{});if(!r.response.ok)throw new Error('logout failed')}catch{report.sessions_cleaned=false;process.exitCode=1}}
 const directory=path.join(root,'docs/test-results');await mkdir(directory,{recursive:true})
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(new Date())
 await writeFile(path.join(directory,`member-d-demo-readiness-${date}.json`),JSON.stringify(report,null,2)+'\n')
 console.log(`檢查完成：${report.checks.filter(x=>x.passed).length}/${report.checks.length}；本次session已${report.sessions_cleaned?'登出':'有清理失敗，請檢查'}。`)
}
