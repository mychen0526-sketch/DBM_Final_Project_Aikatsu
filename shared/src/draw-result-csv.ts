import { DRAW_RESULT_MAX_CARDS } from './draw-results.js'
import type { CatalogCard } from './catalog.js'

/** 單一訂單的三欄 CSV；先完整驗證，再交由相同的草稿 API 儲存。 */
export function parseDrawResultCsv(text: string, selectedOrderId: string, catalog: readonly Pick<CatalogCard, 'catalog_id' | 'card_code'>[]) {
  if (new TextEncoder().encode(text).length > 65536) throw new Error('CSV 超過 64 KiB')
  function id(value: string, prefix: string) {
    if (!new RegExp(`^${prefix}[0-9]{1,19}$`, 'i').test(value)) throw new Error(`無效的 ${prefix} 編號：${value}`)
    const n = BigInt(value.slice(prefix.length))
    if (n < 1n || n > 9223372036854775807n) throw new Error('CSV 編號超出範圍')
    return `${prefix}${n.toString().padStart(3, '0')}`
  }
  const orderId = id(selectedOrderId, 'O')
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (lines.shift()?.split(',').map(cell => cell.trim().toLowerCase()).join(',') !== 'order_id,card_code,quantity') {
    throw new Error('CSV 第一行須為 order_id,card_code,quantity，卡面請使用官方卡號')
  }
  if (!lines.length || lines.length > DRAW_RESULT_MAX_CARDS) throw new Error('CSV 須包含 1～1,000 筆資料')
  const normalize = (code: string) => code.normalize('NFKC').trim().toUpperCase().replace(/\s|_/g, '')
  const byCode = new Map<string, Set<string>>()
  for (const card of catalog) {
    if (!card.card_code) continue
    const key = normalize(card.card_code)
    if (!key) continue
    const ids = byCode.get(key) ?? new Set<string>()
    ids.add(card.catalog_id)
    byCode.set(key, ids)
  }
  const items = new Map<string, number>()
  let total = 0
  for (const [index, line] of lines.entries()) {
    const columns = line.split(',').map(cell => cell.trim())
    if (columns.length !== 3) throw new Error(`CSV 第 ${index + 2} 行須有三欄，不使用引號或額外欄位`)
    if (id(columns[0], 'O') !== orderId) throw new Error(`CSV 第 ${index + 2} 行的訂單不同，請一次匯入目前選取的訂單`)
    const matches = byCode.get(normalize(columns[1]))
    if (!matches?.size) throw new Error(`CSV 第 ${index + 2} 行的官方卡號不存在或不屬於此訂單系列，請使用完整卡號`)
    if (matches.size !== 1) throw new Error(`CSV 第 ${index + 2} 行的官方卡號對應多張卡面，請先確認圖鑑資料`)
    const catalogId = [...matches][0]
    if (!/^[0-9]+$/.test(columns[2])) throw new Error(`CSV 第 ${index + 2} 行數量須為正整數`)
    const quantity = Number(columns[2])
    total += quantity
    if (!Number.isSafeInteger(quantity) || quantity < 1 || total > DRAW_RESULT_MAX_CARDS) throw new Error('CSV 數量須為正整數，總數最多 1,000 張')
    items.set(catalogId, (items.get(catalogId) ?? 0) + quantity)
  }
  return [...items].map(([catalog_id, quantity]) => ({ catalog_id, quantity }))
}
