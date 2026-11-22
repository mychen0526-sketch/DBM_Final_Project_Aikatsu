import { useMemo, useRef, useState, type FormEvent } from 'react'
import { calculateManualOrderTotal, drawBatchOrderAvailabilityLabel, type AdminMember, type AdminOrder, type DrawBatch, type ManualOrderCreateRequest } from '@yuto-aikatsu/shared'
import { getAdminMembers } from '../../services/api/admin-members'
import { fetchAdminDrawBatches } from '../../services/api/admin-draw-batches'
import { createManualOrder } from '../../services/api/orders'
import { ApiError } from '../../services/api/client'
import { Modal } from '../common/Modal'
import { filterAdminMembers, MEMBER_SEARCH_PLACEHOLDER } from '../../pages/admin/member-search'

const money = (amount: number) => `NT$ ${amount.toLocaleString('zh-TW')}`

export function ManualOrderCreate({ onCreated }: { onCreated: (order: AdminOrder, existing: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const [members, setMembers] = useState<AdminMember[]>([])
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [memberId, setMemberId] = useState('')
  const [memberQuery, setMemberQuery] = useState('')
  const [batchId, setBatchId] = useState('')
  const [drawCount, setDrawCount] = useState('1')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [pending, setPending] = useState<ManualOrderCreateRequest | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const selected = batches.find(batch => batch.id === batchId)
  const selectedMember = members.find(member => member.id === memberId)
  const matchingMembers = useMemo(
    () => filterAdminMembers(members, memberQuery),
    [members, memberQuery],
  )
  let total: number | null = null
  let pricingError = ''
  if (selected && drawCount !== '') {
    try { total = calculateManualOrderTotal(selected.unit_price, selected.unit_draw_count, Number(drawCount)) }
    catch (err) { pricingError = err instanceof Error ? err.message : '抽數或金額不正確' }
  }

  async function loadOptions(reset: boolean) {
    setLoading(true); setLoadError('')
    try {
      const [memberData, batchData] = await Promise.all([getAdminMembers(), fetchAdminDrawBatches()])
      const eligibleMembers = memberData.members.filter(member => member.approval_status === 'Approved' && member.account_status === 'Active')
      const eligibleBatches = batchData.batches.filter(batch => batch.status !== 'Cancelled')
      setMembers(eligibleMembers); setBatches(eligibleBatches)
      setMemberId(current => reset ? eligibleMembers[0]?.id ?? '' : eligibleMembers.some(member => member.id === current) ? current : '')
      setBatchId(current => reset ? eligibleBatches[0]?.id ?? '' : eligibleBatches.some(batch => batch.id === current) ? current : '')
      if (reset) setDrawCount(String(eligibleBatches[0]?.unit_draw_count ?? 1))
    } catch (err) { setLoadError(err instanceof Error ? err.message : '無法載入會員與批次') }
    finally { setLoading(false) }
  }

  function begin() {
    setOpen(true)
    if (pending) { setError('上次建立結果尚未確認，請重試同一筆資料，或關閉後重新整理訂單列表確認。'); return }
    setError(''); setMemberQuery(''); setKey(crypto.randomUUID()); void loadOptions(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current || !selected || !memberId || total === null) return
    const input = pending ?? { submission_key: key, member_id: memberId, batch_id: batchId, draw_count: Number(drawCount),
      expected_unit_price: selected.unit_price, expected_unit_draw_count: selected.unit_draw_count }
    setPending(input); busyRef.current = true; setBusy(true); setError('')
    try {
      const response = await createManualOrder(input)
      setPending(null); setOpen(false); setKey(crypto.randomUUID())
      onCreated(response.order, response.already_created)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.code !== 'SUBMISSION_CONFLICT') {
        setPending(null); setKey(crypto.randomUUID())
        if (['BATCH_PRICE_CHANGED', 'BATCH_CANCELLED', 'BATCH_NOT_FOUND', 'MEMBER_NOT_FOUND', 'MEMBER_UNAVAILABLE'].includes(err.code)) await loadOptions(false)
      }
      setError(err instanceof ApiError ? err.message : '無法確認建立結果，請重試相同資料，或關閉後重新整理訂單列表確認。')
    } finally { busyRef.current = false; setBusy(false) }
  }

  return <>
    <button type="button" className="adm-button" onClick={begin}>{pending ? '繼續確認建單' : '＋ 管理員新增訂單'}</button>
    <Modal open={open} onClose={() => { if (!busyRef.current) setOpen(false) }}>
      <form onSubmit={submit}>
        <div className="modalhead"><h2>手動建立正式訂單</h2>
          <button type="button" className="close" aria-label="關閉" disabled={busy} onClick={() => setOpen(false)}>×</button></div>
        <p>直接替指定會員建立待抽訂單，不經會員申請與付款審核；可補登已截止批次。</p>
        {loading ? <p role="status">載入會員與批次中…</p> : loadError ? <p role="alert">{loadError}</p> : <>
          <fieldset className="manual-order-fields" disabled={busy || !!pending}>
            <fieldset className="shipping-member-picker">
              <legend className="adm-mini">會員</legend>
              <input id="manual-order-member" type="search" className="adm-input" placeholder={MEMBER_SEARCH_PLACEHOLDER}
                value={memberQuery} onChange={event => setMemberQuery(event.target.value)} />
              {matchingMembers.length === 0 ? <p className="adm-mini" role="status">沒有符合的會員</p> : (
                <div className="shipping-member-results">
                  {matchingMembers.map(member => (
                    <label key={member.id} className="admin-card-select">
                      <input type="radio" name="manual-order-member" checked={memberId === member.id} onChange={() => setMemberId(member.id)} />
                      <span>
                        <b>{member.nickname}</b>
                        <small>{[member.username, member.name, member.id, member.phone].filter(Boolean).join(' · ')}</small>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            {selectedMember && <p className="adm-mini" role="status">這筆訂單的會員：{selectedMember.nickname}（{selectedMember.id}）</p>}
            <label htmlFor="manual-order-batch">代抽批次
              <select id="manual-order-batch" className="adm-input" required value={batchId} onChange={event => {
                setBatchId(event.target.value)
                const batch = batches.find(item => item.id === event.target.value)
                setDrawCount(String(batch?.unit_draw_count ?? 1))
              }}>
                <option value="">請選擇批次</option>
                {batches.map(batch => <option key={batch.id} value={batch.id}>{batch.name}（{drawBatchOrderAvailabilityLabel(batch)}）</option>)}
              </select>
            </label>
            <label htmlFor="manual-order-draw-count">抽數
              <input id="manual-order-draw-count" className="adm-input" type="number" required min={1} max={2147483647} step={1}
                value={drawCount} onChange={event => setDrawCount(event.target.value)} />
            </label>
          </fieldset>
          {selected && <div className="manual-order-quote">
            <p>目前單價：{money(selected.unit_price)} / {selected.unit_draw_count} 抽</p>
            <p>訂單總額（試算）：<strong>{total === null ? '—' : money(total)}</strong></p>
            <small>依抽數比例計價，四捨五入至元；建立後保留此次單價。</small>
          </div>}
          {pricingError && <p role="alert">{pricingError}</p>}
          {!members.length && <p>目前沒有已核准且帳號正常的會員。</p>}
          {!batches.length && <p>目前沒有可用批次。</p>}
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="adm-actions" style={{ marginTop: 18 }}>
          <button type="button" className="adm-button alt" disabled={busy} onClick={() => setOpen(false)}>取消</button>
          <button type="button" className="adm-button alt" disabled={busy || loading || !!pending} onClick={() => void loadOptions(false)}>重新讀取名單與價格</button>
          <button type="submit" className="adm-button" disabled={busy || loading || !!loadError || !memberId || !selected || total === null}>
            {busy ? '建立中…' : pending ? '重試建立相同訂單' : '確認建立正式訂單'}
          </button>
        </div>
      </form>
    </Modal>
  </>
}
