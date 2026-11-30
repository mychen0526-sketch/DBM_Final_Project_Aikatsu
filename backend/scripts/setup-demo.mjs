// Fresh local installation only. Never replaces an existing member/catalog dataset.
import {spawnSync} from 'node:child_process'
import {readdir} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const args=process.argv.slice(2)
if(args.length && !(args.length===2&&args[0]==='--database'))throw new Error('用法：npm run db:setup-demo [-- --database 本機資料庫名]')
const database=args[1]??'yuto_aikatsu'
if(!/^[a-z][a-z0-9_]{0,62}$/.test(database))throw new Error('資料庫名稱格式不正確')
const docker=['compose','exec','-T','db','psql','-X','-v','ON_ERROR_STOP=1','-U','yuto','-d',database]
function run(command,argv,options={}){
 const result=spawnSync(command,argv,{cwd:root,encoding:'utf8',...options})
 if(result.error)throw result.error
 if(result.status!==0)throw new Error(`${command} 執行失敗\n${result.stderr??''}${result.stdout??''}`)
 return result.stdout
}
function query(text){return run('docker',[...docker,'-At','-c',text]).trim()}
function sqlFile(file,extra=[]){console.log('SQL '+file);run('docker',[...docker,...extra,'-f',file],{stdio:'inherit'})}
// Require a database with no business/catalog data before any write.
for(const table of ['members','card_catalog','orders','exchange_requests','shipments','member_notifications']){
 if(query(`SELECT to_regclass('public.${table}') IS NOT NULL`)==='t'&&Number(query(`SELECT COUNT(*) FROM ${table}`))>0){
  throw new Error(`${database}.${table} 已有資料，停止初始化，未寫入。既有環境請只套用尚未執行的 migration，不要重建展示資料。`)
 }
}
sqlFile('/database/migrations/001_init_core.sql')
sqlFile('/database/seed.sql')
const migrations=(await readdir(path.join(root,'database/migrations'))).filter(f=>/^\d{3}_.+\.sql$/.test(f)&&!f.startsWith('001_')).sort()
for(const file of migrations)sqlFile('/database/migrations/'+file)
const env={...process.env,DATABASE_URL:`postgresql://yuto:yuto_dev@127.0.0.1:5433/${database}`}
for(const argv of [
 ['backend/scripts/import-catalog.mjs','database/catalog/encore-1-starter.json'],
 ['backend/scripts/seed-classic-series.mjs'],
])run(process.execPath,argv,{env,stdio:'inherit'})
// The formal generator intentionally requires this exact name; isolate verification
// by invoking a copy with only its current_database guard changed, in the test workflow.
if(database!=='yuto_aikatsu'){
 console.log(`Schema與277張圖鑑完成：${database}；正式腳本只允許yuto_aikatsu，因此未生成業務資料。`)
}else{
 sqlFile('/database/formal/generate.sql',['-v','confirm_formal=yes'])
 console.log('完成：191位會員、277張圖鑑、12600張實體卡、7個批次。')
}
