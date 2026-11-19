import type { CardAttribute, CatalogCard, CatalogCardUpdateRequest } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { updateCatalogCard } from '../repositories/catalog-repository.js'

const ATTRIBUTES = new Set<CardAttribute>(['cute', 'cool', 'sexy', 'pop'])

export class CatalogEditError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'CatalogEditError'
  }
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new CatalogEditError(400, 'VALIDATION_ERROR', `${label}須為 1–${maxLength} 字`)
  }
  return value.trim()
}

export function parseCatalogId(raw: string): number {
  const match = /^C(\d+)$/i.exec(raw.trim())
  const id = match ? Number(match[1]) : NaN
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new CatalogEditError(400, 'VALIDATION_ERROR', '卡面編號格式不正確')
  }
  return id
}

export function parseCatalogUpdate(body: unknown): CatalogCardUpdateRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new CatalogEditError(400, 'VALIDATION_ERROR', '請提供要修正的卡面資料')
  }
  const value = body as Record<string, unknown>
  if (!Number.isSafeInteger(value.series_number) || Number(value.series_number) <= 0) {
    throw new CatalogEditError(400, 'VALIDATION_ERROR', '彈數必須是正整數')
  }
  const attribute = value.attribute
  if (attribute !== null && attribute !== '' && (typeof attribute !== 'string' || !ATTRIBUTES.has(attribute as CardAttribute))) {
    throw new CatalogEditError(400, 'VALIDATION_ERROR', '屬性須為 cute、cool、sexy、pop，或留空')
  }
  return {
    series_number: Number(value.series_number),
    character_name: requiredText(value.character_name, '角色', 100),
    rarity: requiredText(value.rarity, '稀有度', 5),
    outfit_name: requiredText(value.outfit_name, '服裝', 100),
    part: requiredText(value.part, '部位', 50),
    attribute: attribute ? attribute as CardAttribute : null,
    brand: requiredText(value.brand, '品牌', 50),
  }
}

export async function saveCatalogCard(
  env: DbEnv,
  catalogId: number,
  input: CatalogCardUpdateRequest,
): Promise<CatalogCard> {
  try {
    const saved = await updateCatalogCard(env, catalogId, input)
    if (saved === 'missing-series') {
      throw new CatalogEditError(400, 'VALIDATION_ERROR', '找不到這個彈數，請先建立系列')
    }
    if (!saved) throw new CatalogEditError(404, 'NOT_FOUND', '找不到這張卡面')
    return saved
  } catch (err) {
    if (err instanceof CatalogEditError) throw err
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
    if (code === '23505') {
      throw new CatalogEditError(409, 'CATALOG_CONFLICT', '目標彈數已經有相同官方卡號')
    }
    throw err
  }
}
