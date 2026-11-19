import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
const source = await readFile(new URL('../../shared/src/manual-order.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const { calculateManualOrderTotal: total } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)

test('partial units round to whole dollars, including exactly half a dollar', () => {
  assert.equal(total(333, 10, 1), 33)
  assert.equal(total(333, 10, 2), 67)
  assert.equal(total(333, 10, 15), 500)
  assert.equal(total(1, 2, 1), 1)
  assert.equal(total(1, 3, 2), 1)
})
test('zero prices are supported', () => { assert.equal(total(0, 10, 15), 0) })
test('large products remain accurate when the final total fits PostgreSQL integer', () => {
  assert.equal(total(2147483647, 2147483647, 2147483647), 2147483647)
})
test('invalid quantities and amounts beyond PostgreSQL integer are rejected', () => {
  for (const value of [0, -1, 1.5, Number.NaN, 2147483648]) assert.throws(() => total(300, 10, value))
  assert.throws(() => total(300, 0, 10))
  assert.throws(() => total(-1, 10, 10))
  assert.throws(() => total(2147483647, 1, 2))
})
