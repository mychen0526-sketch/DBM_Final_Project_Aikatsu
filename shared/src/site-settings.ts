export const SITE_SETTING_LIMITS = {
  bank: 50,
  bank_code: 20,
  account: 40,
  recipient: 50,
} as const

export const MIN_REPLY_HOURS = 1
export const MAX_REPLY_HOURS = 720

export interface SiteSettings {
  bank: string
  bank_code: string
  account: string
  recipient: string
  reply_hours: number
}

export type SiteSettingsUpdateRequest = SiteSettings
