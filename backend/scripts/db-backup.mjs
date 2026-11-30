// Local PostgreSQL backup. Uses pg_dump in Docker, so no host PostgreSQL install is needed.
import {spawn} from 'node:child_process'
import {open,mkdir,readFile,writeFile,unlink} from 'node:fs/promises'
import {createHash,randomBytes} from 'node:crypto'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import postgres from 'postgres'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const directory=path.join(root,'.local-backups')
const url='postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
const sql=postgres(url,{max:1,connect_timeout:10,prepare:false})
const args=process.argv.slice(2),mode=args[0]
function docker(argv,input,output){return new Promise((resolve,reject)=>{
 const child=spawn('docker',['compose','exec','-T','db',...argv],{cwd:root,stdio:[input??'ignore',output??'ignore','pipe']})
 let error='';child.stderr.on('data',chunk=>{error+=chunk.toString()})
 child.once('error',reject);child.once('close',code=>code===0?resolve():reject(new Error(error||`docker exit ${code}`)))
})}
async function fingerprint(db){
 const tables=await db`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`
 const result={}
 for(const {tablename} of tables){
  const [row]=await db`SELECT count(*)::text AS count,md5(COALESCE(string_agg(digest,'' ORDER BY digest),'')) AS digest
   FROM (SELECT md5(to_jsonb(t)::text) AS digest FROM ${db('public.'+tablename)} t) rows`
  result[tablename]=row
 }
 return result
}
async function schemaObjects(db){
 const [row]=await db`SELECT
  (SELECT count(*)::int FROM pg_constraint WHERE connamespace='public'::regnamespace) constraints,
  (SELECT count(*)::int FROM pg_indexes WHERE schemaname='public') indexes,
  (SELECT count(*)::int FROM pg_proc WHERE pronamespace='public'::regnamespace) functions,
  (SELECT count(*)::int FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND NOT t.tgisinternal) triggers`
 const sequences=await db`SELECT sequencename,last_value::text,increment_by::text FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename`
 return {...row,sequences:[...sequences]}
}
async function fileHash(file){const fd=await open(file,'r');try{const hash=createHash('sha256');for await(const chunk of fd.createReadStream({autoClose:false}))hash.update(chunk);return hash.digest('hex')}finally{await fd.close()}}
async function backup(){
 if(args.length!==1)throw new Error('用法：npm run db:backup')
 await mkdir(directory,{recursive:true,mode:0o700})
 const name='yuto_aikatsu_'+new Date().toISOString().replace(/[:.]/g,'-')+'_'+randomBytes(3).toString('hex')+'.dump'
 const file=path.join(directory,name),fd=await open(file,'wx',0o600)
 let manifest
 try{
  // The row fingerprints and pg_dump share the exact same exported snapshot.
  await sql.begin('isolation level repeatable read read only',async tx=>{
   const [snapshot]=await tx`SELECT pg_export_snapshot() AS id`
   const [version]=await tx`SHOW server_version`
   await docker(['pg_dump','-U','yuto','-d','yuto_aikatsu','--format=custom','--no-owner','--no-privileges','--snapshot='+snapshot.id],undefined,fd.fd)
   manifest={format_version:1,created_at:new Date().toISOString(),database:'yuto_aikatsu',server_version:version.server_version,tables:await fingerprint(tx),schema_objects:await schemaObjects(tx)}
  })
 }catch(error){await fd.close();await unlink(file).catch(()=>{});throw error}
 await fd.close()
 manifest.sha256=await fileHash(file)
 await writeFile(file+'.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600})
 console.log('備份完成：'+path.relative(root,file))
 console.log('快照涵蓋 '+Object.keys(manifest.tables).length+' 張資料表；SHA-256：'+manifest.sha256)
}
async function verify(){
 if(args.length!==3||args[1]!=='--file')throw new Error('用法：npm run db:verify-backup -- --file .local-backups/檔名.dump')
 const file=path.resolve(root,args[2]),manifest=JSON.parse(await readFile(file+'.json','utf8'))
 if(manifest.format_version!==1||manifest.database!=='yuto_aikatsu')throw new Error('備份清單格式或來源資料庫不符')
 if(await fileHash(file)!==manifest.sha256)throw new Error('備份SHA-256不符，停止還原')
 const target='yuto_restore_check_'+Date.now()+'_'+randomBytes(4).toString('hex')
 let created=false,restored
 try{
  await docker(['createdb','-U','yuto',target]);created=true
  const fd=await open(file,'r')
  try{await docker(['pg_restore','-U','yuto','-d',target,'--exit-on-error','--no-owner','--no-privileges'],fd.fd)}finally{await fd.close()}
  restored=postgres('postgresql://yuto:yuto_dev@127.0.0.1:5433/'+target,{max:1,prepare:false})
  const actual=await fingerprint(restored)
  const names=[...new Set([...Object.keys(manifest.tables),...Object.keys(actual)])].sort()
  const mismatches=names.filter(name=>JSON.stringify(manifest.tables[name])!==JSON.stringify(actual[name]))
  if(mismatches.length)throw new Error('還原比對不符：'+mismatches.join(', '))
  const objects=await schemaObjects(restored)
  if(JSON.stringify(objects)!==JSON.stringify(manifest.schema_objects))throw new Error('還原的索引、約束、函式、觸發器或sequence狀態與備份清單不符')
  const report={verified_at:new Date().toISOString(),backup:path.basename(file),sha256:manifest.sha256,table_count:names.length,matched:true,tables:actual,schema_objects:objects,test_database:target}
  await writeFile(file+'.verified.json',JSON.stringify(report,null,2)+'\n',{mode:0o600})
  console.log('還原驗證通過：'+names.length+' 張表的筆數與完整內容指紋相同。')
  console.log('驗證紀錄：'+path.relative(root,file+'.verified.json'))
 }finally{
  if(restored)await restored.end({timeout:5})
  if(created){await docker(['dropdb','-U','yuto',target]);console.log('已刪除獨立還原測試庫；原資料庫未覆寫。')}
 }
}
try{if(mode==='backup')await backup();else if(mode==='verify')await verify();else throw new Error('請使用 npm run db:backup 或 npm run db:verify-backup')}catch(error){console.error(error.message);process.exitCode=1}finally{await sql.end({timeout:5})}
