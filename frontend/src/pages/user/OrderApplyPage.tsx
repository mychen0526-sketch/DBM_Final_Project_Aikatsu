import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { DrawBatch, OrderApplication, OrderApplicationCreateRequest, SiteSettings } from '@yuto-aikatsu/shared'
import { isDrawBatchOrderOpen, drawBatchOrderAvailabilityLabel } from '@yuto-aikatsu/shared'
import { ApiError } from '../../services/api/client'
import { fetchDrawBatches } from '../../services/api/draw-batches'
import { submitOrderApplication } from '../../services/api/order-applications'
import { getSiteSettings } from '../../services/api/site-settings'
import { BannerArt } from '../../components/common/BannerArt'
import './order.css'

const money = (value: number) => `NT$ ${value.toLocaleString('zh-TW')}`
function localDateTime() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function OrderApplyPage() {
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [units, setUnits] = useState(1)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [lastFive, setLastFive] = useState('')
  const [transferAmount, setTransferAmount] = useState('')
  const [transferAt, setTransferAt] = useState(localDateTime)
  const [submissionKey, setSubmissionKey] = useState(() => crypto.randomUUID())
  const [pendingRequest, setPendingRequest] = useState<OrderApplicationCreateRequest | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<OrderApplication | null>(null)
  const [payment, setPayment] = useState<SiteSettings | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    Promise.all([fetchDrawBatches(), getSiteSettings()]).then(([data, settings]) => {
      if (cancelled) return
      setBatches(data.batches)
      setPayment(settings)
      setSelectedId(data.batches.find(batch => isDrawBatchOrderOpen(batch))?.id ?? data.batches[0]?.id ?? null)
      setUnits(1)
    }).catch((err: unknown) => {
      if (!cancelled) setLoadError(err instanceof ApiError ? err.message : '無法載入批次，請稍後重試。')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [loadAttempt])

  const selected = useMemo(() => batches.find(b => b.id === selectedId) ?? null, [batches, selectedId])
  const selectedOpen = selected ? isDrawBatchOrderOpen(selected) : false
  const total = selected ? selected.unit_price * units : 0

  function openPaymentStep() {
    if (!selected || !isDrawBatchOrderOpen(selected)) return
    setTransferAmount(String(total))
    setTransferAt(localDateTime())
    setSubmitError(null)
    setStep(2)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submittingRef.current || !selected) return
    const date = new Date(transferAt)
    if (!pendingRequest && !Number.isFinite(date.getTime())) {
      setSubmitError('請填寫有效的匯款時間。')
      return
    }
    // 未確認送出結果時，重試沿用同一份資料與 UUID。
    const input = pendingRequest ?? {
      submission_key: submissionKey, batch_id: selected.id, units,
      transfer_last_five: lastFive, transfer_amount: Number(transferAmount), transfer_at: date.toISOString(),
    }
    setPendingRequest(input)
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)
    try {
      const data = await submitOrderApplication(input)
      setReceipt(data.application)
      setStep(3)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.code !== 'SUBMISSION_CONFLICT') {
        setPendingRequest(null)
        setSubmissionKey(crypto.randomUUID())
        setSubmitError(err.message)
      } else {
        setSubmitError(err instanceof ApiError ? err.message : '尚未確認送出結果，請重試相同資料，或先到「我的訂單」確認申請。')
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div><h2 className="page-banner-title"><BannerArt index={1} />日本偶像卡片代抽</h2><p>選擇批次與抽數，填寫匯款資訊後送交審核。</p></div>
        <span className="tag">代抽申請</span>
      </div>
      <div className="order-steps" aria-label="下單進度">
        {(['選擇抽數', '填寫匯款資訊', '申請完成'] as const).map((label, index) => (
          <div key={label} className={`order-step ${step === index + 1 ? 'current' : step > index + 1 ? 'completed' : ''}`}
            aria-current={step === index + 1 ? 'step' : undefined}>
            <span className="num">{index + 1}</span><span>{label}</span>
          </div>
        ))}
      </div>

      {step === 1 && (loading ? <div className="empty" role="status">載入代抽批次中…</div> : loadError ? (
        <div className="info" role="alert"><p>{loadError}</p>
          <button type="button" className="btn soft" onClick={() => setLoadAttempt(n => n + 1)}>重新載入</button>
        </div>
      ) : !batches.length ? <div className="empty">目前沒有代抽批次</div> : (
        <div className="order-panel">
          <h3>① 選擇代抽批次與抽數</h3>
          <p className="subtitle">每次可申請 1～10 個計價單位；金額會於送出時重新確認。</p>
          <div className="order-cols">
            <div>
              <div className="order-batches">
                {batches.map(batch => {
                  const open = isDrawBatchOrderOpen(batch)
                  return <label key={batch.id} className={`order-batch ${selectedId === batch.id ? 'selected' : ''} ${open ? '' : 'unavailable'}`}>
                    <input type="radio" name="orderbatch" value={batch.id} checked={selectedId === batch.id} disabled={!open}
                      onChange={() => { setSelectedId(batch.id); setUnits(1) }} />
                    <span><span className="batch-title">{batch.name}</span>
                      <span className="subtitle order-batch-details">每 {batch.unit_draw_count} 抽 {money(batch.unit_price)}</span>
                      {!open && <span className="subtitle">{drawBatchOrderAvailabilityLabel(batch)}</span>}
                    </span>
                  </label>
                })}
              </div>
              {selected && selectedOpen && <>
                <h4>選擇抽數</h4>
                <div className="order-control">
                  <button type="button" aria-label="減少" disabled={units <= 1} onClick={() => setUnits(n => Math.max(1, n - 1))}>－</button>
                  <input className="field" readOnly value={`${selected.unit_draw_count * units} 抽`} aria-label="抽數" />
                  <button type="button" aria-label="增加" disabled={units >= 10} onClick={() => setUnits(n => Math.min(10, n + 1))}>＋</button>
                </div>
                <p className="order-count-label">每次增減 {selected.unit_draw_count} 抽，最多 {selected.unit_draw_count * 10} 抽。</p>
              </>}
            </div>
            {selected && <div className="order-summary">
              <h3>本次申請明細</h3>
              <dl className="order-dl">
                <dt>代抽批次</dt><dd>{selected.name}</dd>
                <dt>申請抽數</dt><dd>{selectedOpen ? `${selected.unit_draw_count * units} 抽` : '—'}</dd>
                <dt>計價方式</dt><dd>{money(selected.unit_price)} / {selected.unit_draw_count} 抽</dd>
              </dl>
              <div>應付總金額（試算）</div><div className="price">{money(selectedOpen ? total : 0)}</div>
            </div>}
          </div>
          <div className="order-foot">
            <button type="button" className="btn soft" onClick={() => setLoadAttempt(n => n + 1)}>重新整理批次</button>
            <button type="button" className="btn primary" disabled={!selectedOpen} onClick={openPaymentStep}>下一步：匯款資訊 →</button>
          </div>
          {!batches.some(batch => isDrawBatchOrderOpen(batch)) && <p className="note">目前沒有開放申請的批次，請稍後再查看。</p>}
        </div>
      ))}

      {step === 2 && selected && <form className="order-panel" onSubmit={submit}>
        <h3>② 填寫匯款資訊</h3>
        <p className="subtitle">{selected.name} · {selected.unit_draw_count * units} 抽 · 應付試算 {money(total)}</p>
        <p className="note">請先匯入下方帳戶，再填寫你的匯款紀錄。送出申請不會自動扣款。</p>
        {payment && <dl className="order-dl">
          <dt>銀行</dt><dd>{payment.bank}（{payment.bank_code}）</dd>
          <dt>帳號</dt><dd>{payment.account}</dd>
          <dt>戶名</dt><dd>{payment.recipient}</dd>
        </dl>}
        <fieldset className="order-payment-fields" disabled={submitting || !!pendingRequest}>
          <label htmlFor="transfer-last-five">匯款帳號後五碼
            <input id="transfer-last-five" className="field" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5}
              autoComplete="off" value={lastFive} onChange={e => setLastFive(e.target.value)} aria-describedby="last-five-help" />
            <small id="last-five-help">請填寫 5 位數字，包含開頭的 0。</small>
          </label>
          <label htmlFor="transfer-amount">實際匯款金額（NT$）
            <input id="transfer-amount" className="field" type="number" required min={0} max={2147483647} step={1}
              value={transferAmount} onChange={e => setTransferAmount(e.target.value)} />
          </label>
          <label htmlFor="transfer-at">匯款時間
            <input id="transfer-at" className="field" type="datetime-local" required value={transferAt} onChange={e => setTransferAt(e.target.value)} />
          </label>
        </fieldset>
        {transferAmount !== '' && Number(transferAmount) !== total && <p className="note">匯款金額與應付試算不同，請確認填寫內容；管理員會依實際紀錄審核。</p>}
        {submitError && <div className="info" role="alert"><p>{submitError}</p><Link to="/orders">查看我的訂單 →</Link></div>}
        <div className="order-foot">
          <button type="button" className="btn soft" disabled={submitting || !!pendingRequest} onClick={() => {
            setStep(1); setSubmitError(null); setLoadAttempt(n => n + 1)
          }}>← 返回選擇</button>
          <button type="submit" className="btn primary" disabled={submitting}>
            {submitting ? '送出中…' : pendingRequest ? '重試送出相同資料' : '確認送出申請'}
          </button>
        </div>
      </form>}

      {step === 3 && receipt && <div className="order-panel order-success" role="status">
        <h3>③ 申請已送出，等待審核</h3>
        <p>申請編號：<strong>{receipt.id}</strong></p>
        <dl className="order-dl">
          <dt>代抽批次</dt><dd>{receipt.batch_name}</dd>
          <dt>申請抽數</dt><dd>{receipt.draw_count} 抽</dd>
          <dt>應付總額</dt><dd>{money(receipt.amount)}</dd>
          <dt>匯款申報</dt><dd>{money(receipt.actual_amount)}</dd>
          <dt>帳號後五碼</dt><dd>{receipt.transfer_last_five}</dd>
        </dl>
        <p className="note">管理員核對匯款並核准後，才會成立正式訂單。</p>
        <div className="order-foot">
          <button type="button" className="btn soft" onClick={() => {
            setStep(1); setReceipt(null); setPendingRequest(null); setSubmissionKey(crypto.randomUUID())
            setLastFive(''); setSubmitError(null); setLoadAttempt(n => n + 1)
          }}>新增另一筆申請</button>
          <Link className="btn primary" to="/orders">查看我的訂單 →</Link>
        </div>
      </div>}
    </section>
  )
}
