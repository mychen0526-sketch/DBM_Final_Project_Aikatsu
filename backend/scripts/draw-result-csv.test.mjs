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
const { parseDrawResultCsv: parse } = await import(moduleUrl(csvCode))
const header = 'order_id,catalog_id,quantity\n'

test('BOM, CRLF, whitespace and duplicate card rows are handled together', () => {
  assert.deepEqual(parse('\uFEFForder_id,catalog_id,quantity\r\n O1, C5, 2\r\nO001,C005,1\r\n', 'O001'), [{ catalog_id: 'C005', quantity: 3 }])
})
test('a different order cannot be silently imported', () => {
  assert.throws(() => parse(header + 'O001,C005,1\nO002,C006,1', 'O001'), /訂單不同/)
})
test('extra columns and missing headers are rejected', () => {
  assert.throws(() => parse(header + 'O001,C005,1,extra', 'O001'), /三欄/)
  assert.throws(() => parse('O001,C005,1', 'O001'), /第一行/)
})
test('invalid, fractional, negative and exponent quantities are rejected', () => {
  for (const quantity of ['0', '-1', '1.5', '1e2', 'NaN', '']) assert.throws(() => parse(header + `O001,C005,${quantity}`, 'O001'))
})
test('total cards, file size and bigint IDs are bounded', () => {
  assert.throws(() => parse(header + 'O001,C005,1000\nO001,C006,1', 'O001'), /1,000/)
  assert.throws(() => parse('x'.repeat(65537), 'O001'), /64 KiB/)
  assert.throws(() => parse(header + 'O001,C9223372036854775808,1', 'O001'), /超出範圍/)
})
