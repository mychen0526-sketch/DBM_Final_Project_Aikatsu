import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

// 編譯實際共用 TS 模組，維持 Node 20+ 的測試相容性，不複製解析邏輯。
const compile = async path => ts.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const moduleUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const constantsUrl = moduleUrl(await compile('../../shared/src/draw-results.ts'))
const csvCode = (await compile('../../shared/src/draw-result-csv.ts')).replace(/(['"])\.\/draw-results\.js\1/, JSON.stringify(constantsUrl))
const { parseDrawResultCsv } = await import(moduleUrl(csvCode))
const catalog = [
  { catalog_id: 'C105', card_code: 'E1-01_PR' },
  { catalog_id: 'C206', card_code: 'E1-02_R' },
  { catalog_id: 'C307', card_code: null },
]
const parse = (text, order = 'O001', cards = catalog) => parseDrawResultCsv(text, order, cards)
const header = 'order_id,card_code,quantity\n'

test('BOM, CRLF, whitespace and duplicate card rows are handled together', () => {
  assert.deepEqual(parse('\uFEFForder_id,card_code,quantity\r\n O1, e1-01_pr, 2\r\nO001,E1-01PR,1\r\n'), [{ catalog_id: 'C105', quantity: 3 }])
  assert.deepEqual(parse(header + 'O001,Ｅ１－０２＿Ｒ,1'), [{ catalog_id: 'C206', quantity: 1 }])
})
test('a different order cannot be silently imported', () => {
  assert.throws(() => parse(header + 'O001,E1-01_PR,1\nO002,E1-02_R,1'), /訂單不同/)
})
test('extra columns and missing headers are rejected', () => {
  assert.throws(() => parse(header + 'O001,E1-01_PR,1,extra'), /三欄/)
  assert.throws(() => parse('O001,E1-01_PR,1'), /第一行/)
  assert.throws(() => parse('order_id,catalog_id,quantity\nO001,C105,1'), /card_code/)
})
test('invalid, fractional, negative and exponent quantities are rejected', () => {
  for (const quantity of ['0', '-1', '1.5', '1e2', 'NaN', '']) assert.throws(() => parse(header + `O001,E1-01_PR,${quantity}`))
})
test('total cards, file size and bigint IDs are bounded', () => {
  assert.throws(() => parse(header + 'O001,E1-01_PR,1000\nO001,E1-02_R,1'), /1,000/)
  assert.deepEqual(parse(header + 'O001,E1-01_PR,1000'), [{ catalog_id: 'C105', quantity: 1000 }])
  assert.throws(() => parse('x'.repeat(65537)), /64 KiB/)
  assert.throws(() => parse(header + 'O9223372036854775808,E1-01_PR,1'), /超出範圍/)
  assert.throws(() => parse(header + 'O001,E1-01_PR,1\n'.repeat(1001)), /1,000/)
})

test('unknown, partial, internal and other-series codes cannot resolve to a card', () => {
  for (const code of ['E9-01_N', 'E1-01', 'C105', 'C307', '']) assert.throws(() => parse(header + `O001,${code},1`), /官方卡號/)
  assert.throws(() => parse(header + 'O001,E1-01_PR,1', 'O001', []), /不屬於此訂單系列/)
  assert.throws(() => parse(header + 'O001,,1', 'O001', [{ catalog_id: 'C999', card_code: ' ' }]), /官方卡號/)
})

test('ambiguous official codes fail instead of choosing a card silently', () => {
  assert.throws(() => parse(header + 'O001,E1-01_PR,1', 'O001', [...catalog, { catalog_id: 'C999', card_code: 'E1-01PR' }]), /對應多張/)
})
