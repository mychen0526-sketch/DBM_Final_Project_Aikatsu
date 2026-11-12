import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import { mockMyCards } from '../../mocks/cards'
import {
  EXCHANGE_REQUEST_STATUS_LABEL,
  mockExchangeRequests,
  mockMemberDirectory,
  type ExchangeRequestMock,
  type ExchangeRequestStatus,
  type MemberDirectoryMock,
} from '../../mocks/exchange-requests'
import './exchange.css'
import './exchange-requests.css'

function statusClass(status: ExchangeRequestStatus) {
  if (status === 'Approved') return 'rstatus done'
  if (
    status === 'Rejected' ||
    status === 'Cancelled' ||
    status === 'Expired'
  ) {
    return 'rstatus wait'
  }
  return 'rstatus wait'
}

export function ExchangeRequestsPage() {
  const [requests, setRequests] =
    useState<ExchangeRequestMock[]>(mockExchangeRequests)
  const [memberQuery, setMemberQuery] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const [directMember, setDirectMember] = useState<MemberDirectoryMock | null>(
    null,
  )
  const [step, setStep] = useState<1 | 2>(1)
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([])

  const availableCards = useMemo(
    () => mockMyCards.filter((c) => c.exchange_status === 'Available'),
    [],
  )

  const members = useMemo(() => {
    const q = memberQuery.trim().toLowerCase()
    return mockMemberDirectory.filter(
      (m) =>
        m.nickname.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q),
    )
  }, [memberQuery])

  function openDirect(member: MemberDirectoryMock) {
    setDirectMember(member)
    setStep(1)
    setSelectedCardIds([])
  }

  function toggleCard(id: string) {
    setSelectedCardIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function goConfirm() {
    if (!selectedCardIds.length) {
      setToast('請至少勾選一張可交換卡片')
      return
    }
    setStep(2)
  }

  function sendDirect() {
    if (!directMember) return
    const chosen = availableCards.filter((c) => selectedCardIds.includes(c.id))
    const newId = `R${String(requests.length + 1).padStart(3, '0')}`
    setRequests((prev) => [
      {
        id: newId,
        counterpart_nickname: directMember.nickname,
        status: 'Pending_Recipient',
        description: `你提供：${chosen.map((c) => c.name).join('、')}`,
        reply_deadline: '由管理員設定',
      },
      ...prev,
    ])
    setDirectMember(null)
    setToast('示範申請已建立！卡片已鎖定，等待對方回覆。')
  }

  function demoReply(id: string) {
    setRequests((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'Pending_Initiator',
              description: `${r.description} ↔ 對方示範提供：霧矢葵・天空鞋 ×1`,
            }
          : r,
      ),
    )
    setToast('示範：對方已選卡，現在等待你確認')
  }

  function approveMyRequest(id: string) {
    setRequests((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, status: 'Pending_Admin' } : r,
      ),
    )
    setToast('雙方已確認！正在等待管理員審核')
  }

  function adminApprove(id: string) {
    setRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'Approved' } : r)),
    )
    setToast('示範：管理員核准（正式版需後端 Transaction 更新所有權）')
  }

  return (
    <section className="page-shell">
      <Link
        className="guide-jump"
        to="/help#exchange-flow"
        aria-label="查看交換流程說明"
      >
        <div className="guide-jump-text">
          <strong>🪄 不確定怎麼交換？</strong>
          <span>點這裡查看完整交換流程說明（發起 → 對方回覆 → 確認 → 審核）</span>
        </div>
        <span className="guide-jump-cta">看說明 →</span>
      </Link>

      <div className="sectiontop">
        <div>
          <h2>我的交換申請</h2>
          <p>隨時查看進度；正式交換需雙方確認及管理員審核。</p>
        </div>
        <Link className="btn soft" to="/exchange">
          去交換廣場 ↗
        </Link>
      </div>

      <div className="member-finder">
        <div className="finder-head">
          <div>
            <h3>💌 直接發起交換申請</h3>
            <p>
              不用先尋找交換貼文；輸入會員暱稱，選擇對象即可開始選卡。
            </p>
          </div>
          <span className="tag">新功能</span>
        </div>
        <div className="exchange-toolbar" style={{ margin: '13px 0 7px' }}>
          <input
            className="field search"
            value={memberQuery}
            onChange={(e) => setMemberQuery(e.target.value)}
            placeholder="🔎 輸入會員暱稱搜尋，例如：小葵、蘭蘭"
          />
        </div>
        <div className="member-results">
          {members.length === 0 ? (
            <div className="empty" style={{ gridColumn: '1 / -1' }}>
              找不到符合的會員，請嘗試其他暱稱。
            </div>
          ) : (
            members.map((m) => (
              <div key={m.id} className="member-card">
                <div className="avatar">{m.avatar}</div>
                <div className="member-meta">
                  <strong>{m.nickname}</strong>
                  <small>
                    會員 {m.id} · {m.note}
                  </small>
                </div>
                <button
                  type="button"
                  className="btn soft"
                  onClick={() => openDirect(m)}
                >
                  選擇會員 →
                </button>
              </div>
            ))
          )}
        </div>
        <p className="micro-note">
          僅顯示會員暱稱，不公開真實姓名、LINE ID 或私人卡片庫。
        </p>
      </div>

      <div className="sectiontop">
        <div>
          <h2>📨 我的交換申請紀錄</h2>
          <p>包含從交換廣場和直接指定會員發起的申請。</p>
        </div>
      </div>

      <div className="requests">
        {requests.length === 0 ? (
          <div className="empty">目前還沒有交換申請 ♡</div>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="request">
              <div>
                <small>
                  交換申請 {r.id} · 對象：{r.counterpart_nickname}
                </small>
                <strong>{r.description}</strong>
                <small>回覆期限：{r.reply_deadline}</small>
              </div>
              <div className="request-actions">
                <span className={statusClass(r.status)}>
                  {EXCHANGE_REQUEST_STATUS_LABEL[r.status]}
                </span>
                {r.status === 'Pending_Recipient' ? (
                  <button
                    type="button"
                    className="btn outline"
                    onClick={() => demoReply(r.id)}
                  >
                    模擬對方回覆
                  </button>
                ) : null}
                {r.status === 'Pending_Initiator' ? (
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => approveMyRequest(r.id)}
                  >
                    確認提案
                  </button>
                ) : null}
                {r.status === 'Pending_Admin' ? (
                  <button
                    type="button"
                    className="btn outline"
                    onClick={() => adminApprove(r.id)}
                  >
                    模擬管理員核准
                  </button>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="sectiontop">
        <h2>注意事項</h2>
      </div>
      <div className="info">
        🔒 發起交換時會先鎖定發起人提供的卡片。
        <br />
        🤝 接受人選卡後，需由發起人進行最後確認。
        <br />
        🛡️ 雙方確認後交由管理員審核，通過才變更卡片擁有者。
        <br />
        ⏳
        有回覆期限的申請逾期會自動取消並解除鎖定；等待管理員審核不因管理員延遲而逾期。
        <br />
        📩 對方未回覆前，發起人可取消；對方已回覆或進入審核後，須請管理員協助。
        <br />
        <span className="note">
          目前為前端 Mock（
          <code>mocks/exchange-requests.ts</code>
          ）。正式鎖卡與所有權更新需後端 Transaction。
        </span>
      </div>

      <Modal open={!!directMember} onClose={() => setDirectMember(null)}>
        {directMember && step === 1 ? (
          <>
            <div className="modalhead">
              <h2>💌 發起正式交換</h2>
              <button
                type="button"
                className="close"
                onClick={() => setDirectMember(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="step">STEP 1 / 2　選擇你要提供的實體卡片</div>
            <p className="sub">
              交換對象：<b>{directMember.nickname}</b>
              <br />
              直接指定會員：無需公開交換貼文。由對方收到申請後再選擇自己的卡片。
            </p>
            <div className="checklist">
              {availableCards.map((card) => (
                <label key={card.id} className="check">
                  <input
                    type="checkbox"
                    checked={selectedCardIds.includes(card.id)}
                    onChange={() => toggleCard(card.id)}
                  />
                  <span style={{ fontSize: 27 }}>{card.emoji}</span>
                  <span>
                    <strong>{card.name}</strong>
                    <br />
                    <small>
                      {card.id} · {card.rarity}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            <div className="note">
              只能選擇自己原始抽得、尚未出貨且未被鎖定的卡片。
            </div>
            <div className="actions">
              <button
                type="button"
                className="btn outline"
                onClick={() => setDirectMember(null)}
              >
                取消
              </button>
              <button type="button" className="btn primary" onClick={goConfirm}>
                下一步 →
              </button>
            </div>
          </>
        ) : null}

        {directMember && step === 2 ? (
          <>
            <div className="modalhead">
              <h2>確認交換申請</h2>
              <button
                type="button"
                className="close"
                onClick={() => setDirectMember(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="step">STEP 2 / 2　確認發起內容</div>
            <p className="sub">
              對象：<b>{directMember.nickname}</b>
            </p>
            <div className="info">
              {availableCards
                .filter((c) => selectedCardIds.includes(c.id))
                .map((c) => (
                  <div key={c.id}>
                    🃏 {c.name}{' '}
                    <small style={{ color: '#958599' }}>({c.id})</small>
                  </div>
                ))}
            </div>
            <div className="actions">
              <button
                type="button"
                className="btn outline"
                onClick={() => setStep(1)}
              >
                ← 返回
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={sendDirect}
              >
                送出交換申請
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
