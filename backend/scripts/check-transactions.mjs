import {spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..')
const target='yuto_tx_check_'+Date.now()+'_'+randomBytes(4).toString('hex')
function run(command,args,options={}){const r=spawnSync(command,args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024,...options});if(r.error)throw r.error;if(r.status!==0)throw new Error(r.stderr||r.stdout||'Command failed');return r.stdout}
function docker(args,options={}){return run('docker',['compose','exec','-T','db',...args],options)}
let created=false
try{
 docker(['createdb','-U','yuto',target]);created=true
 const schema=docker(['pg_dump','-U','yuto','-d','yuto_aikatsu','--schema-only','--no-owner','--no-privileges'])
 docker(['psql','-X','-v','ON_ERROR_STOP=1','-U','yuto','-d',target],{input:schema})
 await mkdir(path.join(root,'.cache/transaction-check'),{recursive:true})
 const outfile=path.join(root,'.cache/transaction-check/scenarios.mjs')
 await build({entryPoints:[path.join(root,'backend/scripts/transaction-scenarios.ts')],outfile,bundle:true,platform:'node',format:'esm',packages:'external',tsconfig:path.join(root,'backend/tsconfig.json')})
 const output=run(process.execPath,[outfile],{env:{...process.env,D_TRANSACTION_TEST_DATABASE:target}})
 console.log(output)
 const marker=output.split('\n').find(x=>x.startsWith('TRANSACTION_RESULTS '))
 if(!marker)throw new Error('Missing test report')
 const report={source_revision:run('git',['rev-parse','HEAD']).trim(),tested_at:new Date().toISOString(),scope:'Current repository functions, isolated PostgreSQL DB; excludes HTTP auth and UI',...JSON.parse(marker.slice('TRANSACTION_RESULTS '.length))}
 await mkdir(path.join(root,'docs/test-results'),{recursive:true})
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(new Date())
 await writeFile(path.join(root,`docs/test-results/member-d-transactions-${date}.json`),JSON.stringify(report,null,2)+'\n')
}catch(error){console.error(error.message);process.exitCode=1}finally{if(created){docker(['dropdb','-U','yuto',target]);console.log('已刪除獨立交易測試庫，原資料庫未寫入。')}}
