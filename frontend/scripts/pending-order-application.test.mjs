import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

// Match the repository's Node 20-compatible TypeScript test loading.
const source = await readFile(new URL('../src/services/pending-order-application.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const {
  loadPendingOrderApplication: load,
  savePendingOrderApplication: save,
  clearPendingOrderApplication: clear,
} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)

const input = {
  submission_key: '12345678-1234-4123-8123-123456789abc', batch_id: 'B010', units: 2,
  transfer_last_five: '00123', transfer_amount: 0, transfer_at: '2026-11-23T01:00:00.000Z',
}
const batch = { id: 'B010', name: '測試批次', unit_draw_count: 10, unit_price: 0 }
function storage(data = new Map()) {
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  }
}

test('a newly opened page recovers the exact retry identity, time, leading zeroes and zero amount', () => {
  const persisted = new Map()
  save(storage(persisted), '1', input, batch)
  const restored = load(storage(persisted), '1')
  assert.deepEqual(restored.input, input)
  assert.deepEqual(restored.batch, batch)
  assert.equal(restored.input.transfer_last_five, '00123')
})

test('different accounts cannot load or clear each other’s pending application', () => {
  const store = storage()
  save(store, '1', input, batch)
  assert.equal(load(store, '2'), null)
  clear(store, '2', input.submission_key)
  assert.deepEqual(load(store, '1').input, input)
})

test('an older tab cannot overwrite an unresolved application with a fresh UUID', () => {
  const store = storage()
  save(store, '1', input, batch)
  assert.throws(() => save(store, '1', { ...input, submission_key: '22345678-1234-4123-8123-123456789abc' }, batch), /尚未確認/)
  assert.deepEqual(load(store, '1').input, input)
})

test('the same UUID cannot silently change the amount, account suffix, units or transfer time', () => {
  const store = storage()
  save(store, '1', input, batch)
  for (const changes of [{ transfer_amount: 1 }, { transfer_last_five: '00124' }, { units: 1 }, { transfer_at: '2026-11-23T02:00:00.000Z' }]) {
    assert.throws(() => save(store, '1', { ...input, ...changes }, batch), /尚未確認/)
    assert.deepEqual(load(store, '1').input, input)
  }
})

test('retry preserves the original price preview even when the batch changed afterwards', () => {
  const store = storage()
  save(store, '1', input, batch)
  const retried = save(store, '1', input, { ...batch, unit_price: 400 })
  assert.equal(retried.batch.unit_price, 0)
  assert.deepEqual(retried.input, input)
})

test('a response for another request cannot clear the current pending request', () => {
  const store = storage()
  save(store, '1', input, batch)
  clear(store, '1', '22345678-1234-4123-8123-123456789abc')
  assert.deepEqual(load(store, '1').input, input)
})

test('confirmed completion can clear the record and allow an intentional new application', () => {
  const store = storage()
  save(store, '1', input, batch)
  clear(store, '1', input.submission_key)
  assert.equal(load(store, '1'), null)
  const newInput = { ...input, submission_key: '22345678-1234-4123-8123-123456789abc' }
  save(store, '1', newInput, batch)
  assert.deepEqual(load(store, '1').input, newInput)
})

test('corrupt, incomplete or misattributed records are rejected and left intact', () => {
  const persisted = new Map()
  const store = storage(persisted)
  save(store, '1', input, batch)
  const [key, original] = [...persisted][0]
  for (const broken of ['{', '{}', JSON.stringify({ ...JSON.parse(original), memberId: '2' }), JSON.stringify({ ...JSON.parse(original), input: { ...input, units: 0 } })]) {
    persisted.set(key, broken)
    assert.throws(() => load(store, '1'))
    assert.equal(persisted.get(key), broken)
  }
})

test('storage errors propagate so the caller can stop before sending a request', () => {
  const store = storage()
  store.setItem = () => { throw new Error('quota exceeded') }
  assert.throws(() => save(store, '1', input, batch), /quota exceeded/)
  assert.equal(load(store, '1'), null)
})
