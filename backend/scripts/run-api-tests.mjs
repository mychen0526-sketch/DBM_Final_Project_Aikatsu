// 依序跑完已實作 API 的情境測試。需要本機後端與資料庫，不會清空既有會員或訂單。
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const suites = [
  ['登入、cookie、權限、鎖定', 'backend/scripts/smoke-auth.mjs'],
  ['註冊與審核', 'backend/scripts/smoke-registration.mjs'],
  ['會員名單', 'backend/scripts/smoke-admin-members.mjs'],
  ['卡面系列', 'backend/scripts/smoke-card-series.mjs'],
  ['圖鑑、系統設定、批次', 'backend/scripts/smoke-catalog-settings.mjs'],
  ['代抽申請', 'backend/scripts/smoke-order-applications.mjs'],
  ['代抽審核與正式訂單', 'backend/scripts/smoke-order-review.mjs'],
  ['匯款補正', 'backend/scripts/smoke-payment-revisions.mjs'],
  ['管理員手動建單', 'backend/scripts/smoke-manual-orders.mjs'],
  ['手動建單計價', 'backend/scripts/manual-order-pricing.test.mjs', '--test'],
  ['抽卡草稿與收藏', 'backend/scripts/smoke-draw-results.mjs'],
  ['出貨', 'backend/scripts/smoke-shipping.mjs'],
  ['交換貼文', 'backend/scripts/smoke-exchange-posts.mjs'],
  ['交換申請', 'backend/scripts/smoke-exchange-requests.mjs'],
  ['圖鑑匯入資料', 'backend/scripts/import-catalog.test.mjs', '--test'],
]

function run(script, testFlag) {
  const args = testFlag ? [testFlag, script] : [script]
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' })
    child.on('exit', (code) => resolve(code ?? 1))
  })
}

try {
  const health = await fetch(`${base}/api/health`)
  if (!health.ok) throw new Error(`後端健康檢查失敗：${health.status}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  console.error('請先啟動資料庫與 npm run dev:backend，再執行 npm run test:api')
  process.exit(1)
}

const failed = []
for (const [name, script, testFlag] of suites) {
  console.log(`\n=== ${name} ===`)
  const code = await run(script, testFlag)
  if (code !== 0) failed.push(name)
}

console.log(`\nAPI 測試 ${suites.length - failed.length}/${suites.length} 通過`)
if (failed.length) {
  console.error(`未通過：${failed.join('、')}`)
  process.exit(1)
}
console.log('PASS: 全部 API 情境')
