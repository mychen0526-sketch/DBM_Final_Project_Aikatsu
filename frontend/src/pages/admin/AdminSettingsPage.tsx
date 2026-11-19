import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { MAX_SHIPPING_FEE } from '@yuto-aikatsu/shared'
import { Toast } from '../../components/common/Toast'
import { getShippingSettings, updateShippingSettings } from '../../services/api/admin-shipping'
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
  const [shippingFee, setShippingFee] = useState('')
  const [savedFee, setSavedFee] = useState<number | null>(null)
  const [loadingFee, setLoadingFee] = useState(true)
  const [savingFee, setSavingFee] = useState(false)
  const [feeError, setFeeError] = useState('')
  const [feeAttempt, setFeeAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoadingFee(true)
    setFeeError('')
    getShippingSettings(controller.signal).then(({ fee_per_card }) => {
      if (controller.signal.aborted) return
      setShippingFee(String(fee_per_card))
      setSavedFee(fee_per_card)
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setFeeError(err instanceof Error ? err.message : '無法讀取每張運費')
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingFee(false)
    })
    return () => controller.abort()
  }, [feeAttempt])

  async function saveShippingFee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingFee || loadingFee || savedFee === null) return
    const fee = Number(shippingFee)
    if (!shippingFee.trim() || !Number.isInteger(fee) || fee < 0 || fee > MAX_SHIPPING_FEE) {
      setFeeError('每張運費須為有效範圍內的非負整數')
      return
    }
    setSavingFee(true)
    setFeeError('')
    try {
      const settings = await updateShippingSettings(fee)
      setSavedFee(settings.fee_per_card)
      setShippingFee(String(settings.fee_per_card))
      setToast('國際運費已儲存')
    } catch (err) {
      setFeeError(err instanceof Error ? err.message : '無法儲存每張運費')
    } finally {
      setSavingFee(false)
    }
  }

  function update<K extends keyof AdminSettingsMock>(
    key: K,
    value: AdminSettingsMock[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleSave() {
    if (!(form.default_reply_hours > 0)) {
      setToast('回覆時間不正確')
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
          <p>設定國際運費與示範付款資訊、交換回覆時間。</p>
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
        <h3>國際運費</h3>
        <form className="adm-filters" onSubmit={saveShippingFee}>
          <label htmlFor="shipping-fee">每張卡片國際運費 NT$</label>
          <input
            id="shipping-fee"
            className="adm-input"
            type="number"
            min={0}
            max={MAX_SHIPPING_FEE}
            required
            disabled={loadingFee || savingFee || savedFee === null}
            value={shippingFee}
            onChange={(e) => setShippingFee(e.target.value)}
          />
          <button type="submit" className="adm-button" disabled={loadingFee || savingFee || savedFee === null}>
            {savingFee ? '儲存中…' : '儲存運費'}
          </button>
        </form>
        {loadingFee && <p role="status">載入運費中…</p>}
        {feeError && <p role="alert">{feeError}</p>}
        {feeError && savedFee === null && (
          <button type="button" className="adm-button alt" onClick={() => setFeeAttempt((n) => n + 1)}>重新載入運費</button>
        )}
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
              {savedFee === null ? '—' : `NT$ ${savedFee.toLocaleString('zh-TW')}／張`}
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
