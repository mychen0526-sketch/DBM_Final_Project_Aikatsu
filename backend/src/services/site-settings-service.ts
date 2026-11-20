import {
  MAX_REPLY_HOURS,
  MIN_REPLY_HOURS,
  SITE_SETTING_LIMITS,
  type SiteSettings,
} from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { readSiteSettings, writeSiteSettings } from '../repositories/site-settings-repository.js'

export class SiteSettingsError extends Error {
  status: 400 | 500
  code: string

  constructor(status: 400 | 500, code: string, message: string) {
    super(message)
    this.name = 'SiteSettingsError'
    this.status = status
    this.code = code
  }
}

function text(value: unknown, max: number, label: string): string {
  if (typeof value !== 'string') throw new SiteSettingsError(400, 'VALIDATION_ERROR', `${label}格式不正確`)
  const trimmed = value.trim()
  if (trimmed.length < 1 || trimmed.length > max) {
    throw new SiteSettingsError(400, 'VALIDATION_ERROR', `${label}須為 1 到 ${max} 個字`)
  }
  return trimmed
}

export function parseSiteSettingsUpdate(body: unknown): SiteSettings {
  if (!body || typeof body !== 'object') {
    throw new SiteSettingsError(400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  const input = body as Record<string, unknown>
  const replyHours = input.reply_hours
  if (typeof replyHours !== 'number' || !Number.isInteger(replyHours) || replyHours < MIN_REPLY_HOURS || replyHours > MAX_REPLY_HOURS) {
    throw new SiteSettingsError(400, 'VALIDATION_ERROR', `交換回覆時限須為 ${MIN_REPLY_HOURS} 到 ${MAX_REPLY_HOURS} 的整數小時`)
  }
  return {
    bank: text(input.bank, SITE_SETTING_LIMITS.bank, '銀行名稱'),
    bank_code: text(input.bank_code, SITE_SETTING_LIMITS.bank_code, '銀行代碼'),
    account: text(input.account, SITE_SETTING_LIMITS.account, '匯款帳號'),
    recipient: text(input.recipient, SITE_SETTING_LIMITS.recipient, '收款名稱'),
    reply_hours: replyHours,
  }
}

export async function getSiteSettings(env: DbEnv): Promise<SiteSettings> {
  const settings = await readSiteSettings(env)
  if (!settings) throw new SiteSettingsError(500, 'SETTINGS_MISSING', '系統設定尚未初始化')
  return settings
}

export async function saveSiteSettings(env: DbEnv, body: unknown): Promise<SiteSettings> {
  const input = parseSiteSettingsUpdate(body)
  const settings = await writeSiteSettings(env, input)
  if (!settings) throw new SiteSettingsError(500, 'SETTINGS_MISSING', '系統設定尚未初始化')
  return settings
}
