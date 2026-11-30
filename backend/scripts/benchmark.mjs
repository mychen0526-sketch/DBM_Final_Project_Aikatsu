// Isolated benchmark database only. Never generates data or drops indexes in the demo database.
import {spawnSync} from 'node:child_process'
import {mkdir,readdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import postgres from 'postgres'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const database='yuto_aikatsu_bench'
const mode=process.argv[2]
if(process.argv.length!==3||!['setup','measure'].includes(mode))throw new Error('使用 npm run db:bench-setup 或 npm run db:bench-measure')
function docker(args){const r=spawnSync('docker',['compose','exec','-T','db',...args],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});if(r.error)throw r.error;if(r.status!==0)throw new Error(r.stderr||r.stdout);return r.stdout}
function psql(db,query){return docker(['psql','-X','-v','ON_ERROR_STOP=1','-U','yuto','-d',db,'-At','-c',query]).trim()}
function execute(db,input){const r=spawnSync('docker',['compose','exec','-T','db','psql','-X','-v','ON_ERROR_STOP=1','-U','yuto','-d',db],{cwd:root,input,encoding:'utf8',maxBuffer:16*1024*1024});if(r.error)throw r.error;if(r.status!==0)throw new Error(r.stderr||r.stdout)}
const indexNames=['idx_orders_member','idx_card_instances_current_owner','idx_exchange_posts_newest','idx_exchange_post_items_catalog','member_notifications_member_created']
const queries=[
 ['orders','我的訂單',indexNames[0],'SELECT order_id,batch_id,status,created_at FROM orders WHERE member_id=$1 ORDER BY created_at DESC,order_id DESC LIMIT 50','member'],
 ['cards','我的卡片',indexNames[1],'SELECT instance_id,catalog_id,acquired_at FROM card_instances WHERE current_owner_id=$1 ORDER BY acquired_at DESC,instance_id DESC LIMIT 50','member'],
 ['posts','交換廣場最新',indexNames[2],'SELECT post_id,member_id,created_at FROM exchange_posts ORDER BY created_at DESC,post_id DESC LIMIT 20'],
 ['catalog_posts','卡面找貼文',indexNames[3],'SELECT post_id,item_type FROM exchange_post_items WHERE catalog_id=$1','catalog'],
 ['notifications','通知列表',indexNames[4],'SELECT notification_id,title,created_at FROM member_notifications WHERE member_id=$1 ORDER BY created_at DESC,notification_id DESC LIMIT 40','member'],
 ['low_selectivity','低選擇性對照',null,"SELECT instance_id FROM card_instances WHERE exchange_status='Available'"],
]
async function setup(){
 if(psql('postgres',"SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname='yuto_aikatsu_bench')")==='t')throw new Error('測試庫已存在，未覆寫；可直接量測。若要重建請先確認並自行刪除這個測試庫。')
 docker(['createdb','-U','yuto',database])
 console.log('建立獨立測試庫 '+database)
 // Apply the same migrations as a new installation, without demo business data.
 for(const f of (await readdir(path.join(root,'database/migrations'))).filter(f=>/^\d{3}_.+\.sql$/.test(f)).sort()){
  docker(['psql','-X','-v','ON_ERROR_STOP=1','-U','yuto','-d',database,'-f','/database/migrations/'+f])
 }
 const reference=docker(['pg_dump','-U','yuto','-d','yuto_aikatsu','--data-only','--column-inserts','--no-owner','--no-privileges','-t','card_series','-t','card_catalog','-t','draw_batches','-t','site_settings','-t','shipping_settings'])
 // Migrations create singleton defaults; replace just those defaults inside the isolated target.
 execute(database,'BEGIN; DELETE FROM site_settings; DELETE FROM shipping_settings;\n'+reference+'\nCOMMIT;')
 console.log('已複製圖鑑、批次及共用設定；不複製會員、訂單或登入資料。')
 console.log(docker(['psql','-X','-v','ON_ERROR_STOP=1','-U','yuto','-d',database,'-f','/database/bench/generate.sql']))
}
const median=values=>{const x=[...values].sort((a,b)=>a-b);return (x[1]+x[2])/2}
async function measure(){
 const sql=postgres('postgresql://yuto:yuto_dev@127.0.0.1:5433/'+database,{max:1,prepare:false,connect_timeout:10})
 try{
  const [db]=await sql`SELECT current_database() AS name,version() AS version`
  if(db.name!==database)throw new Error('測試庫名稱不符')
  const before=await sql`SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY indexname`
  for(const name of indexNames)if(!before.some(i=>i.indexname===name))throw new Error('缺少比較索引 '+name)
  const [member]=await sql`SELECT member_id FROM members WHERE role='User' ORDER BY member_id OFFSET (SELECT GREATEST(count(*)/2-1,0) FROM members WHERE role='User') LIMIT 1`
  const [catalog]=await sql`SELECT catalog_id FROM card_catalog ORDER BY catalog_id OFFSET (SELECT count(*)/2 FROM card_catalog) LIMIT 1`
  if(!member||!catalog)throw new Error('請先產生效能測試資料')
  const dataCounts={}
  for(const table of ['members','orders','card_instances','exchange_posts','exchange_post_items','exchange_requests','shipments','member_notifications']){const [r]=await sql`SELECT count(*)::int n FROM ${sql(table)}`;dataCounts[table]=r.n}
  const rows=[]
  async function round(db,label){
   for(const [id,name,index,query,param] of queries){
    const runs=[]
    for(let i=0;i<5;i++){
     const result=await db.unsafe('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '+query,param?[param==='member'?member.member_id:catalog.catalog_id]:[])
     runs.push(result[0]['QUERY PLAN'][0])
    }
    const medianMs=median(runs.slice(1).map(r=>r['Execution Time']))
    rows.push({id,name,index,condition:label,sql:query,parameters:param?[param==='member'?member.member_id:catalog.catalog_id]:[],median_ms:medianMs,runs})
    console.log(label+' '+name+': '+medianMs.toFixed(3)+' ms')
   }
  }
  await round(sql,'with_indexes')
  const rollback=new Error('benchmark rollback')
  try{await sql.begin(async tx=>{for(const name of indexNames)await tx`DROP INDEX ${tx(name)}`;await round(tx,'without_selected_indexes');throw rollback})}catch(error){if(error!==rollback)throw error}
  const after=await sql`SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY indexname`
  if(JSON.stringify(before)!==JSON.stringify(after))throw new Error('測試後索引未還原')
  const output=path.join(root,'docs/bench-results');await mkdir(output,{recursive:true})
  const file=path.join(output,'indexes-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json')
  const report={created_at:new Date().toISOString(),database,postgres_version:db.version,counts:dataCounts,method:'Each query 5 runs per condition; discard first; median of remaining 4. Warm cache. Default planner, other indexes retained. Selected index drops rolled back.',selected_indexes:indexNames,indexes_restored:true,rows}
  await writeFile(file,JSON.stringify(report,null,2)+'\n')
  console.log('原始執行計畫：'+path.relative(root,file))
 }finally{await sql.end({timeout:5})}
}
try{if(mode==='setup')await setup();else await measure()}catch(error){console.error(error.message);process.exitCode=1}
