import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseCatalogData } from './import-catalog.mjs'

const source = JSON.parse(await readFile(new URL('../../database/catalog/encore-1-starter.json', import.meta.url), 'utf8'))

test('validated card data resolves to official front and back image URLs', () => {
  const result = parseCatalogData(source)
  assert.equal(result.cards.length, 85)
  assert.deepEqual(result.cards.map(card => Number(card.card_code.match(/^E1-(\d+)_/)[1])),
    Array.from({ length: 85 }, (_, index) => index + 1))
  assert.equal(result.cards[0].image_url, 'https://dcd.aikatsu.com/encore/images/cardlist/card/E1-01_PR.webp')
  assert.equal(result.cards[0].source_url, 'https://dcd.aikatsu.com/encore/images/cardlist/card/E1-01_PR_b.webp')
  assert.equal(result.cards[0].attribute, 'cute')
  assert.equal(result.cards[0].brand, 'Angely Sugar')
  assert.equal(result.cards[7].brand, '無品牌')
  assert.equal(result.cards[32].attribute, 'cool')
  assert.equal(result.cards[50].attribute, 'sexy')
  assert.equal(result.cards[70].attribute, 'pop')
})

test('blank brand values are rejected', () => {
  const input = structuredClone(source)
  input.cards[0].brand = ' '
  assert.throws(() => parseCatalogData(input), /brand/)
})

test('invalid attribute values are rejected', () => {
  const input = structuredClone(source)
  input.cards[0].attribute = 'encore'
  assert.throws(() => parseCatalogData(input), /屬性必須為/)
})

test('duplicate source card codes are rejected before database writes', () => {
  const input = structuredClone(source)
  input.cards[1].card_code = input.cards[0].card_code
  assert.throws(() => parseCatalogData(input), /卡號重複/)
})

test('path traversal in a card code is rejected', () => {
  const input = structuredClone(source)
  input.cards[0].card_code = '../E1-01_PR'
  assert.throws(() => parseCatalogData(input), /格式不正確/)
})

test('mismatched rarity and card code are rejected', () => {
  const input = structuredClone(source)
  input.cards[0].rarity = 'R'
  assert.throws(() => parseCatalogData(input), /稀有度不一致/)
})

test('non-HTTPS image bases are rejected', () => {
  const input = structuredClone(source)
  input.image_base_url = 'http://example.com/cards/'
  assert.throws(() => parseCatalogData(input), /HTTPS/)
})

test('empty required card fields and inconsistent coverage are rejected', () => {
  const input = structuredClone(source)
  input.cards[0].part = ' '
  assert.throws(() => parseCatalogData(input), /part/)
  input.cards[0].part = '上衣'
  input.source.included_cards = 84
  assert.throws(() => parseCatalogData(input), /筆數/)
})
