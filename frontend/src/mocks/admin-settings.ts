/**
 * 系統設定 Mock（收款資訊、運費、交換回覆時限）
 * 示範版存 localStorage；正式版改由後端 Admin Settings API。
 */

const STORAGE_KEY = 'yuto-aikatsu.admin-settings'

export interface AdminSettingsMock {
  bank: string
  bank_code: string
  account: string
  recipient: string
  /** 每張卡片國際運費 NT$ */
  fee_per_card: number
  /** 預設交換回覆時限（小時） */
  default_reply_hours: number
}

export const DEFAULT_ADMIN_SETTINGS: AdminSettingsMock = {
  bank: '示範銀行（不可匯款）',
  bank_code: '000',
  account: '000-0000-0000-0000',
  recipient: '展示帳戶',
  fee_per_card: 5,
  default_reply_hours: 48,
}

export function loadAdminSettings(): AdminSettingsMock {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_ADMIN_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<AdminSettingsMock> & {
      /** 舊版：每公斤運費 */
      weight_rate?: number
    }
    // 舊版 weight_rate（每公斤）不直接沿用數字，避免誤當每張運費
    const feePerCard = Number(
      parsed.fee_per_card ?? DEFAULT_ADMIN_SETTINGS.fee_per_card,
    )
    return {
      ...DEFAULT_ADMIN_SETTINGS,
      bank: parsed.bank ?? DEFAULT_ADMIN_SETTINGS.bank,
      bank_code: parsed.bank_code ?? DEFAULT_ADMIN_SETTINGS.bank_code,
      account: parsed.account ?? DEFAULT_ADMIN_SETTINGS.account,
      recipient: parsed.recipient ?? DEFAULT_ADMIN_SETTINGS.recipient,
      fee_per_card: Number.isSafeInteger(feePerCard) && feePerCard >= 0
        ? feePerCard
        : DEFAULT_ADMIN_SETTINGS.fee_per_card,
      default_reply_hours: Number(
        parsed.default_reply_hours ?? DEFAULT_ADMIN_SETTINGS.default_reply_hours,
      ),
    }
  } catch {
    return { ...DEFAULT_ADMIN_SETTINGS }
  }
}

export function saveAdminSettings(settings: AdminSettingsMock) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

export function resetAdminSettings() {
  localStorage.removeItem(STORAGE_KEY)
  return { ...DEFAULT_ADMIN_SETTINGS }
}
