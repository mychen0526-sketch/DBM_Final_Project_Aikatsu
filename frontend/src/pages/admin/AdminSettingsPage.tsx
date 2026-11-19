import { useMemo, useState } from 'react'
import { Toast } from '../../components/common/Toast'
import {
  DEFAULT_ADMIN_SETTINGS,
  loadAdminSettings,
  resetAdminSettings,
  saveAdminSettings,
  type AdminSettingsMock,
} from '../../mocks/admin-settings'
import './admin.css'

export function AdminSettingsPage() {
  const initial = useMemo(() => loadAdminSettings(), [])
  const [form, setForm] = useState<AdminSettingsMock>(initial)
  const [toast, setToast] = useState<string | null>(null)

  function update<K extends keyof AdminSettingsMock>(
    key: K,
    value: AdminSettingsMock[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleSave() {
    if (!Number.isSafeInteger(form.fee_per_card) || form.fee_per_card < 0 || !(form.default_reply_hours > 0)) {
      setToast('運費與回覆時間不正確')
      return
    }
    if (!form.bank.trim() || !form.bank_code.trim() || !form.account.trim()) {
      setToast('請填寫銀行名稱、代碼與帳號')
      return
    }
    const next: AdminSettingsMock = {
      bank: form.bank.trim(),
      bank_code: form.bank_code.trim(),
      account: form.account.trim(),
      recipient: form.recipient.trim() || '展示帳戶',
      fee_per_card: Number(form.fee_per_card),
      default_reply_hours: Number(form.default_reply_hours),
    }
    saveAdminSettings(next)
    setForm(next)
    setToast('展示設定已更新（已存到本機示範儲存）')
  }

  function handleReset() {
    const next = resetAdminSettings()
    setForm(next)
    setToast('已還原為預設示範設定')
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>系統設定</h2>
          <p>調整展示版付款資訊、運費與交換回覆設定。</p>
        </div>
      </div>

      <div className="admin-panel">
        <h3>💳 代抽收款資訊</h3>
        <div className="adm-note" style={{ marginBottom: 14 }}>
          <b>安全提醒：</b>
          此處為示範假資料，勿填真實銀行帳戶或個人敏感資料。正式版管理員設定需後端驗證及操作記錄。
        </div>

        <div className="adm-form">
          <label>
            銀行名稱
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={form.bank}
              onChange={(e) => update('bank', e.target.value)}
              placeholder="例如：示範銀行"
            />
          </label>
          <label>
            銀行代碼
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={form.bank_code}
              onChange={(e) => update('bank_code', e.target.value)}
              placeholder="例如：000"
            />
          </label>
          <label>
            示範匯款帳號
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={form.account}
              onChange={(e) => update('account', e.target.value)}
              placeholder="示範帳號"
            />
          </label>
          <label>
            收款名稱
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={form.recipient}
              onChange={(e) => update('recipient', e.target.value)}
              placeholder="展示帳戶"
            />
          </label>
          <label>
            每張卡片國際運費 NT$
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              type="number"
              min={0}
              value={form.fee_per_card}
              onChange={(e) => update('fee_per_card', Number(e.target.value))}
            />
          </label>
          <label>
            預設交換回覆時間（小時）
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              type="number"
              min={1}
              value={form.default_reply_hours}
              onChange={(e) =>
                update('default_reply_hours', Number(e.target.value))
              }
            />
          </label>
          <div className="wide settings-actions">
            <button type="button" className="adm-button" onClick={handleSave}>
              儲存示範設定
            </button>
            <button
              type="button"
              className="adm-button alt"
              onClick={handleReset}
            >
              還原預設
            </button>
          </div>
        </div>
      </div>

      <div className="admin-panel">
        <h3>📌 目前生效預覽</h3>
        <div className="settings-preview">
          <div>
            <small>匯款資訊</small>
            <b>
              {form.bank}（{form.bank_code}）
            </b>
            <span>
              {form.account} · {form.recipient}
            </span>
          </div>
          <div>
            <small>國際運費</small>
            <b>
              NT$ {Number(form.fee_per_card).toLocaleString('zh-TW')}／張
            </b>
            <span>出貨單依張數試算運費時使用</span>
          </div>
          <div>
            <small>交換回覆時限</small>
            <b>{form.default_reply_hours} 小時</b>
            <span>發起交換後預設回覆期限</span>
          </div>
        </div>
        <p className="micro-note">
          預設值：{DEFAULT_ADMIN_SETTINGS.bank}／
          {DEFAULT_ADMIN_SETTINGS.default_reply_hours} 小時。示範資料存在
          localStorage（
          <code>yuto-aikatsu.admin-settings</code>
          ）。
        </p>
      </div>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
