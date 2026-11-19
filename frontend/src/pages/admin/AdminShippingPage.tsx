import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Toast } from '../../components/common/Toast'
import { MAX_SHIPPING_FEE, SHIPMENT_STATUS_LABEL, type AdminMember, type AdminAvailableCard, type AdminShipment, type ShipmentStatus } from '@yuto-aikatsu/shared'
import { getAdminMembers } from '../../services/api/admin-members'
import { ApiError } from '../../services/api/client'
import {
  cancelAdminShipment,
  createAdminShipment,
  getAdminShipments,
  getAvailableShipmentCards,
  getShippingSettings,
  markAdminShipmentShipped,
} from '../../services/api/admin-shipping'
import { filterAdminMembers, MEMBER_SEARCH_PLACEHOLDER } from './member-search'
import './admin.css'

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function statusTone(status: ShipmentStatus): 'ok' | 'wait' | 'fail' {
  if (status === 'Shipped') return 'ok'
  if (status === 'Cancelled') return 'fail'
  return 'wait'
}

export function AdminShippingPage() {
  const [members, setMembers] = useState<AdminMember[]>([])
  const [cards, setCards] = useState<AdminAvailableCard[]>([])
  const [shipments, setShipments] = useState<AdminShipment[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingCards, setLoadingCards] = useState(false)
  const cardsRequest = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const eligibleMembers = useMemo(
    () => members.filter((m) => m.approval_status === 'Approved' && m.account_status === 'Active' && m.role === 'User'),
    [members],
  )

  const [memberQuery, setMemberQuery] = useState('')
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const member = eligibleMembers.find((m) => m.id === selectedMemberId)
  const memberId = member?.id ?? ''
  const matchingMembers = useMemo(
    () => filterAdminMembers(eligibleMembers, memberQuery),
    [eligibleMembers, memberQuery],
  )
  const [selection, setSelection] = useState<string[]>([])
  const [feePerCard, setFeePerCard] = useState<number | null>(null)
  const fee = feePerCard === null ? null : selection.length * feePerCard
  const feeTooHigh = fee !== null && fee > MAX_SHIPPING_FEE

  const availableCards = useMemo(() => cards.filter((card) => card.member_id === memberId), [cards, memberId])

  const batchIds = useMemo(
    () => [...new Set(availableCards.map((c) => c.batch_id))],
    [availableCards],
  )
  const orderIds = useMemo(
    () => [...new Set(availableCards.map((c) => c.order_id))],
    [availableCards],
  )

  const loadShipments = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [memberData, shipmentData, settings] = await Promise.all([
        getAdminMembers(),
        getAdminShipments(),
        getShippingSettings(),
      ])
      setMembers(memberData.members)
      setShipments(shipmentData.shipments)
      setFeePerCard(settings.fee_per_card)
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法載入出貨資料')
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  const loadCards = useCallback(async (id: string) => {
    if (!id) return
    cardsRequest.current?.abort()
    const controller = new AbortController()
    cardsRequest.current = controller
    const { signal } = controller
    setLoadingCards(true)
    try {
      const data = await getAvailableShipmentCards(id, signal)
      if (!signal.aborted) setCards(data.cards)
    } catch (err) {
      if (!signal.aborted) setError(err instanceof Error ? err.message : '無法載入可出貨卡片')
    } finally {
      if (!signal.aborted) setLoadingCards(false)
    }
  }, [])

  useEffect(() => { void loadShipments() }, [loadShipments])
  useEffect(() => {
    if (!memberId) return
    void loadCards(memberId)
    return () => cardsRequest.current?.abort()
  }, [loadCards, memberId])

  function changeMember(next: string) {
    setSelectedMemberId(next)
    setCards([])
    setSelection([])
  }

  function toggleCard(id: string, checked: boolean) {
    const next = checked
      ? [...new Set([...selection, id])]
      : selection.filter((x) => x !== id)
    setSelection(next)
  }

  function toggleAll(yes: boolean) {
    setSelection(yes ? availableCards.map((c) => c.id) : [])
  }

  function toggleGroup(key: 'batch_id' | 'order_id', value: string) {
    const group = availableCards
      .filter((c) => c[key] === value)
      .map((c) => c.id)
    setSelection([...new Set([...selection, ...group])])
  }

  async function createShipment() {
    if (busy || loading || loadingCards || feePerCard === null || feeTooHigh) return
    const valid = new Set(availableCards.map((c) => c.id))
    if (!memberId || !selection.length || selection.some((id) => !valid.has(id))) {
      setToast('請重新確認可出貨的卡片')
      return
    }
    setBusy(true)
    try {
      await createAdminShipment({
        member_id: memberId,
        card_instance_ids: selection,
        expected_fee_per_card: feePerCard,
      })
      setSelection([])
      await Promise.all([loadShipments(), loadCards(memberId)])
      setToast('已建立出貨單，明細不可再修改')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SHIPPING_FEE_CHANGED') {
        setFeePerCard(null)
        try {
          const settings = await getShippingSettings()
          setFeePerCard(settings.fee_per_card)
        } catch (refreshError) {
          setError(refreshError instanceof Error ? refreshError.message : '無法重新載入每張運費')
        }
      }
      setToast(err instanceof Error ? err.message : '建立出貨單失敗')
    } finally {
      setBusy(false)
    }
  }

  async function cancelShipment(id: string) {
    const s = shipments.find((x) => x.id === id)
    if (!s || s.status !== 'Pending') return
    const reason = window.prompt(
      '請填寫取消原因（取消後保留歷史明細，卡片恢復可分配）',
      '出貨卡片選取有誤',
    )
    if (reason === null || !reason.trim()) return
    setBusy(true)
    try {
      await cancelAdminShipment(id, { cancellation_reason: reason.trim() })
      await Promise.all([loadShipments(), loadCards(memberId)])
      setToast('已取消出貨單，可重新建立')
    } catch (err) {
      setToast(err instanceof Error ? err.message : '取消出貨單失敗')
    } finally {
      setBusy(false)
    }
  }

  async function markShipped(id: string) {
    const s = shipments.find((x) => x.id === id)
    if (!s || s.status !== 'Pending') return
    if (!window.confirm('確定已確認卡片並實際寄出？標記後不可取消。')) return
    setBusy(true)
    try {
      await markAdminShipmentShipped(id)
      await loadShipments()
      setToast('出貨單已標記已出貨')
    } catch (err) {
      setToast(err instanceof Error ? err.message : '更新出貨狀態失敗')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>出貨管理</h2>
          <p>勾選單張、整筆訂單或整個代抽批次，再建立不可修改明細的出貨單。</p>
        </div>
      </div>

      {error ? <div className="adm-note" role="alert">{error} <button type="button" onClick={() => {
        void loadShipments()
        if (memberId) void loadCards(memberId)
      }}>重新載入</button></div> : null}
      <div className="admin-grid">
        <div className="admin-panel">
          <h3>📦 建立出貨單</h3>
          <fieldset className="shipping-member-picker" disabled={busy || loading}>
            <legend className="adm-mini">選擇收件會員</legend>
            <input
              type="search"
              className="adm-input"
              aria-label="搜尋收件會員"
              placeholder={MEMBER_SEARCH_PLACEHOLDER}
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
            />
            {loading ? (
              <p className="adm-mini" role="status">載入會員中…</p>
            ) : matchingMembers.length === 0 ? (
              <p className="adm-mini" role="status">沒有符合的收件會員</p>
            ) : (
              <div className="shipping-member-results">
                {matchingMembers.map((m) => (
                  <label key={m.id} className="admin-card-select">
                    <input
                      type="radio"
                      name="shipping-member"
                      checked={memberId === m.id}
                      onChange={() => changeMember(m.id)}
                    />
                    <span>
                      <b>{m.nickname}</b>
                      <small>{[m.username, m.name, m.id, m.phone].filter(Boolean).join(' · ')}</small>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {member ? <p className="adm-mini" role="status">收件會員：{member.nickname}（{member.id}）</p> : null}

          <div className="adm-filters">
            <button
              type="button"
              className="admin-top-link"
              onClick={() => toggleAll(true)}
              disabled={!availableCards.length || busy}
            >
              全選可出貨
            </button>
            <button
              type="button"
              className="admin-top-link"
              onClick={() => toggleAll(false)}
              disabled={!selection.length || busy}
            >
              清空
            </button>
            {batchIds.map((b) => (
              <button
                key={b}
                type="button"
                className="admin-top-link"
                disabled={busy}
                onClick={() => toggleGroup('batch_id', b)}
              >
                全選 {b}
              </button>
            ))}
            {orderIds.map((o) => (
              <button
                key={o}
                type="button"
                className="admin-top-link"
                disabled={busy}
                onClick={() => toggleGroup('order_id', o)}
              >
                全選 {o}
              </button>
            ))}
          </div>

          <div className="admin-cards">
            {availableCards.length === 0 ? (
              <p className="adm-mini">
                {!memberId ? '請先選擇收件會員' : loadingCards ? '載入可出貨卡片中…' : '該會員目前沒有可出貨卡片'}
              </p>
            ) : (
              availableCards.map((c) => (
                <label key={c.id} className="admin-card-select">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={selection.includes(c.id)}
                    onChange={(e) => toggleCard(c.id, e.target.checked)}
                  />
                  <span className="admin-card-emoji" aria-hidden>
                    {c.rarity}
                  </span>
                  <span>
                    <b>{c.name}</b>
                    <small className="small">
                      {c.id} · {c.batch_id} / {c.order_id}
                    </small>
                  </span>
                </label>
              ))
            )}
          </div>

          <div className="adm-form" style={{ marginTop: 17 }}>
            <div>
              <b id="shipment-fee-label">國際運費</b>{' '}
              <output aria-labelledby="shipment-fee-label">{fee === null ? '—' : money(fee)}</output>
              <p className="micro-note">
                {feePerCard === null ? '尚未取得每張運費' : `${money(feePerCard)}／張 × ${selection.length} 張`}
              </p>
              {feeTooHigh && <p className="adm-mini" role="alert">運費總額超出上限，請減少選取張數。</p>}
            </div>
            <div className="wide">
              <button
                type="button"
                className="adm-button"
                disabled={!memberId || !selection.length || fee === null || feeTooHigh || busy || loading || loadingCards}
                onClick={createShipment}
              >
                建立出貨單（已選 {selection.length} 張）
              </button>
            </div>
          </div>
        </div>

        <div className="admin-panel">
          <h3>📌 出貨注意事項</h3>
          <div className="adm-note">
            建立出貨單後，<b>卡片明細不可修改</b>
            。若選錯卡片，必須取消整張出貨單，重新建立一張新的。已出貨的單據不得直接取消。
          </div>
          <p className="admin-subtitle" style={{ marginTop: 18 }}>
            系統建立出貨單時應確認：卡片現在屬於該會員、未被交換鎖定、沒有加入其他有效出貨單。
          </p>
          <p className="admin-subtitle">
            跨原始訂單或批次選取時，仍以最終擁有者為準。
          </p>
          <p className="admin-subtitle">
            出貨運費依系統設定的每張費率及出貨張數計算。
          </p>
        </div>
      </div>

      <div className="admin-panel">
        <h3>📋 出貨單列表</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>出貨單</th>
                <th>會員</th>
                <th>卡片</th>
                <th>運費</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}>載入出貨紀錄中…</td></tr>
              ) : shipments.length === 0 ? (
                <tr>
                  <td colSpan={6}>尚無出貨單</td>
                </tr>
              ) : (
                shipments.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <b>{s.id}</b>
                      <small className="small">{s.created_at}</small>
                    </td>
                    <td>{s.member_nickname}</td>
                    <td>
                          {s.card_ids.join('、')}
                      {s.status === 'Cancelled' && s.cancellation_reason ? (
                        <small className="small">
                          取消原因：{s.cancellation_reason}
                        </small>
                      ) : null}
                    </td>
                    <td>{money(s.fee)}</td>
                    <td>
                      <span className={`adm-badge ${statusTone(s.status)}`}>
                        {SHIPMENT_STATUS_LABEL[s.status]}
                      </span>
                    </td>
                    <td>
                      {s.status === 'Pending' ? (
                        <div className="adm-actions">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void markShipped(s.id)}
                          >
                            標記已出貨
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => void cancelShipment(s.id)}
                          >
                            取消出貨單
                          </button>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
