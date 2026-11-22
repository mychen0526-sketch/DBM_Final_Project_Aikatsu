import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Toast } from '../../components/common/Toast'
import { AdminActionDialog } from '../../components/admin/AdminActionDialog'
import { Mark } from '../../components/common/Mark'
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
  const [shipmentAction, setShipmentAction] = useState<{ shipment: AdminShipment; action: 'cancel' | 'ship' } | null>(null)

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
    setLoadingCards(true)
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

  async function confirmShipmentAction(reason: string) {
    if (!shipmentAction) return
    const { shipment: { id }, action } = shipmentAction
    setBusy(true)
    try {
      if (action === 'cancel') {
        await cancelAdminShipment(id, { cancellation_reason: reason })
        await Promise.all([loadShipments(), loadCards(memberId)])
        setToast('已取消出貨單，可重新建立')
      } else {
        await markAdminShipmentShipped(id)
        await loadShipments()
        setToast('出貨單已標記已出貨')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>出貨管理</h2>
          <p>選擇收件會員後，可按單張卡片、訂單或代抽批次選取。</p>
        </div>
      </div>

      {error ? <div className="adm-note" role="alert">{error} <button type="button" className="adm-button alt" onClick={() => {
        void loadShipments()
        if (memberId) void loadCards(memberId)
      }}>重新載入</button></div> : null}
      <div className="admin-panel">
        <h3><Mark name="d" /> 建立出貨單</h3>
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
        {member && (
          <>
            <p className="adm-mini" role="status">收件會員：{member.nickname}（{member.id}）</p>
            {loadingCards ? (
              <p className="adm-mini" role="status">載入可出貨卡片中…</p>
            ) : availableCards.length === 0 ? (
              <p className="adm-mini" role="status">該會員目前沒有可出貨卡片。</p>
            ) : (
              <>
                <div className="adm-filters">
                  <button
                    type="button"
                    className="admin-top-link"
                    onClick={() => toggleAll(true)}
                    disabled={busy}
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
                  {batchIds.map((batchId) => (
                    <button
                      key={batchId}
                      type="button"
                      className="admin-top-link"
                      disabled={busy}
                      onClick={() => toggleGroup('batch_id', batchId)}
                    >
                      全選 {batchId}
                    </button>
                  ))}
                  {orderIds.map((orderId) => (
                    <button
                      key={orderId}
                      type="button"
                      className="admin-top-link"
                      disabled={busy}
                      onClick={() => toggleGroup('order_id', orderId)}
                    >
                      全選 {orderId}
                    </button>
                  ))}
                </div>

                <div className="admin-cards">
                  {availableCards.map((card) => (
                    <label key={card.id} className="admin-card-select">
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={selection.includes(card.id)}
                        onChange={(e) => toggleCard(card.id, e.target.checked)}
                      />
                      {card.image_url ? (
                        <img className="admin-card-thumb" src={card.image_url} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.visibility = 'hidden' }} />
                      ) : (
                        <span className="admin-card-thumb" aria-hidden="true" />
                      )}
                      <span>
                        <b>{card.name}</b>
                        <small className="small">
                          {card.id} · {card.batch_id} / {card.order_id}
                        </small>
                        <small className="admin-card-rarity">{card.rarity}</small>
                      </span>
                    </label>
                  ))}
                </div>

                <p className="adm-note">
                  <b>建立後不能修改卡片明細。</b> 若選錯，可取消後重建。已寄出的卡片請先確認退回，再取消出貨單。
                </p>
                <div className="shipping-checkout">
                  <div>
                    <b id="shipment-fee-label">國際運費</b>{' '}
                    <output aria-labelledby="shipment-fee-label">{fee === null ? '—' : money(fee)}</output>
                    <p className="micro-note">
                      {feePerCard === null ? '尚未取得每張運費' : `${money(feePerCard)}／張 × ${selection.length} 張`}
                    </p>
                    {feeTooHigh && <p className="adm-mini" role="alert">運費總額超出上限，請減少選取張數。</p>}
                  </div>
                  <button
                    type="button"
                    className="adm-button"
                    disabled={!selection.length || fee === null || feeTooHigh || busy || loading}
                    onClick={createShipment}
                  >
                    建立出貨單（已選 {selection.length} 張）
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div className="admin-panel">
        <h3><Mark name="a" /> 出貨單列表</h3>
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
                      {s.status !== 'Cancelled' ? (
                        <div className="adm-actions">
                          {s.status === 'Pending' && <button
                            type="button"
                            disabled={busy}
                            onClick={() => setShipmentAction({ shipment: s, action: 'ship' })}
                          >
                            標記已出貨
                          </button>}
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => setShipmentAction({ shipment: s, action: 'cancel' })}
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

      {shipmentAction && (
        <AdminActionDialog
          title={shipmentAction.action === 'cancel' ? '取消出貨單' : '標記已出貨'}
          description={shipmentAction.action === 'cancel'
            ? `取消出貨單 ${shipmentAction.shipment.id} 後，卡片可重新分配。${shipmentAction.shipment.status === 'Shipped' ? '這張單已寄出，請先確認卡片已退回。' : ''}`
            : `請確認出貨單 ${shipmentAction.shipment.id} 的卡片已寄出。`}
          confirmLabel={shipmentAction.action === 'cancel' ? '確認取消出貨單' : '確認已出貨'}
          defaultReason={shipmentAction.action === 'cancel' ? '出貨卡片選取有誤' : undefined}
          busy={busy}
          onClose={() => setShipmentAction(null)}
          onConfirm={confirmShipmentAction}
        />
      )}
      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
