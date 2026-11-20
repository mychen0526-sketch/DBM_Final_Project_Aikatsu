import { useEffect, useState, type FormEvent } from 'react'
import { MAX_REPLY_HOURS, MAX_SHIPPING_FEE, MIN_REPLY_HOURS, SITE_SETTING_LIMITS, type SiteSettings } from '@yuto-aikatsu/shared'
import { Toast } from '../../components/common/Toast'
import { ApiError } from '../../services/api/client'
import { getShippingSettings, updateShippingSettings } from '../../services/api/admin-shipping'
import { getAdminSiteSettings, updateAdminSiteSettings } from '../../services/api/site-settings'
import './admin.css'

const EMPTY_SETTINGS: SiteSettings = {
  bank: '',
  bank_code: '',
  account: '',
  recipient: '',
  reply_hours: 48,
}

export function AdminSettingsPage() {
  const [form, setForm] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [toast, setToast] = useState<string | null>(null)
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [settingsAttempt, setSettingsAttempt] = useState(0)
  const [shippingFee, setShippingFee] = useState('')
  const [savedFee, setSavedFee] = useState<number | null>(null)
  const [loadingFee, setLoadingFee] = useState(true)
  const [savingFee, setSavingFee] = useState(false)
  const [feeError, setFeeError] = useState('')
  const [feeAttempt, setFeeAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoadingSettings(true)
    setSettingsError('')
    getAdminSiteSettings(controller.signal).then((settings) => {
      if (!controller.signal.aborted) setForm(settings)
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setSettingsError(err instanceof Error ? err.message : '無法讀取系統設定')
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingSettings(false)
    })
    return () => controller.abort()
  }, [settingsAttempt])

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

  function update<K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSave() {
    if (savingSettings || loadingSettings || settingsError) return
    const replyHours = Number(form.reply_hours)
    if (!Number.isInteger(replyHours) || replyHours < MIN_REPLY_HOURS || replyHours > MAX_REPLY_HOURS) {
      setToast(`回覆時限須為 ${MIN_REPLY_HOURS} 到 ${MAX_REPLY_HOURS} 的整數小時`)
      return
    }
    const next: SiteSettings = {
      bank: form.bank.trim(),
      bank_code: form.bank_code.trim(),
      account: form.account.trim(),
      recipient: form.recipient.trim(),
      reply_hours: replyHours,
    }
    if (!next.bank || !next.bank_code || !next.account || !next.recipient) {
      setToast('請填寫銀行名稱、代碼、帳號與收款名稱')
      return
    }
    setSavingSettings(true)
    try {
      const saved = await updateAdminSiteSettings(next)
      setForm(saved)
      setToast('系統設定已儲存')
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : '無法儲存系統設定')
    } finally {
      setSavingSettings(false)
    }
  }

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

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>系統設定</h2>
          <p>設定代抽收款帳戶、交換回覆時限與國際運費。</p>
        </div>
      </div>

      <div className="admin-panel">
        <h3>代抽收款資訊</h3>
        <p className="micro-note">會員在代抽下單時會看到這組帳戶。交換回覆與重新協商會依這裡的時限重新計時，已送出的申請不會改期。</p>
        {loadingSettings && <p role="status">載入系統設定中…</p>}
        {settingsError && <p role="alert">{settingsError}</p>}
        {settingsError && (
          <button type="button" className="adm-button alt" onClick={() => setSettingsAttempt((n) => n + 1)}>重新載入設定</button>
        )}
        {!loadingSettings && !settingsError && (
          <div className="adm-form">
            <label>
              銀行名稱
              <input className="adm-input" style={{ maxWidth: 'none' }} maxLength={SITE_SETTING_LIMITS.bank} value={form.bank} disabled={savingSettings} onChange={(e) => update('bank', e.target.value)} />
            </label>
            <label>
              銀行代碼
              <input className="adm-input" style={{ maxWidth: 'none' }} maxLength={SITE_SETTING_LIMITS.bank_code} value={form.bank_code} disabled={savingSettings} onChange={(e) => update('bank_code', e.target.value)} />
            </label>
            <label>
              匯款帳號
              <input className="adm-input" style={{ maxWidth: 'none' }} maxLength={SITE_SETTING_LIMITS.account} value={form.account} disabled={savingSettings} onChange={(e) => update('account', e.target.value)} />
            </label>
            <label>
              收款名稱
              <input className="adm-input" style={{ maxWidth: 'none' }} maxLength={SITE_SETTING_LIMITS.recipient} value={form.recipient} disabled={savingSettings} onChange={(e) => update('recipient', e.target.value)} />
            </label>
            <label>
              交換回覆時限（小時）
              <input className="adm-input" style={{ maxWidth: 'none' }} type="number" min={MIN_REPLY_HOURS} max={MAX_REPLY_HOURS} value={form.reply_hours} disabled={savingSettings} onChange={(e) => update('reply_hours', Number(e.target.value))} />
            </label>
            <div className="wide settings-actions">
              <button type="button" className="adm-button" disabled={savingSettings} onClick={handleSave}>
                {savingSettings ? '儲存中…' : '儲存設定'}
              </button>
            </div>
          </div>
        )}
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
        <h3>目前生效預覽</h3>
        <div className="settings-preview">
          <div>
            <small>匯款資訊</small>
            <b>{form.bank ? `${form.bank}（${form.bank_code}）` : '—'}</b>
            <span>{form.account ? `${form.account} · ${form.recipient}` : '尚未載入'}</span>
          </div>
          <div>
            <small>國際運費</small>
            <b>{savedFee === null ? '—' : `NT$ ${savedFee.toLocaleString('zh-TW')}／張`}</b>
            <span>出貨單依張數試算運費時使用</span>
          </div>
          <div>
            <small>交換回覆時限</small>
            <b>{form.reply_hours || '—'} 小時</b>
            <span>新的回覆與重新協商會依這個時限計時</span>
          </div>
        </div>
      </div>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
