import { useMemo, useState } from 'react'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import {
  ACCOUNT_LABEL,
  APPROVAL_LABEL,
  cloneAdminMembers,
  cloneAdminOrders,
  type AdminMemberMock,
  type AdminRole,
} from '../../mocks/admin'
import './admin.css'

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function badgeTone(status: string): 'ok' | 'wait' | 'fail' {
  if (['Approved', 'Active'].includes(status)) return 'ok'
  if (['Rejected', 'Suspended', 'Blacklisted'].includes(status)) return 'fail'
  return 'wait'
}

export function AdminMembersPage() {
  const [members, setMembers] = useState(cloneAdminMembers)
  const [orders] = useState(cloneAdminOrders)
  const [query, setQuery] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [newName, setNewName] = useState('')
  const [newNick, setNewNick] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newRole, setNewRole] = useState<AdminRole>('User')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter((m) =>
      [m.id, m.name, m.nickname, m.phone].join(' ').toLowerCase().includes(q),
    )
  }, [members, query])

  const detail = detailId
    ? members.find((m) => m.id === detailId) ?? null
    : null
  const detailOrders = detail
    ? orders.filter((o) => o.member_id === detail.id)
    : []

  function toggleSuspension(id: string) {
    const m = members.find((x) => x.id === id)
    if (!m) return
    if (m.role === 'Admin') {
      setToast('示範版不允許停權管理員')
      return
    }
    setMembers((prev) =>
      prev.map((x) =>
        x.id === id
          ? {
              ...x,
              account: x.account === 'Active' ? 'Suspended' : 'Active',
            }
          : x,
      ),
    )
    setToast('已更新會員帳號狀態')
  }

  function openCreate() {
    setNewName('')
    setNewNick('')
    setNewPhone('')
    setNewRole('User')
    setCreating(true)
  }

  function saveNewMember() {
    const name = newName.trim()
    const nickname = newNick.trim()
    if (!name || !nickname) {
      setToast('請填寫本名與暱稱')
      return
    }
    const id = `M${String(100 + members.length)}`
    const next: AdminMemberMock = {
      id,
      name,
      nickname,
      phone: newPhone.trim(),
      contact: '',
      approval: 'Approved',
      account: 'Active',
      role: newRole,
    }
    setMembers((prev) => [...prev, next])
    setCreating(false)
    setToast('已新增示範會員')
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>會員管理</h2>
          <p>查詢會員基本資料、帳號審核與使用限制。</p>
        </div>
      </div>

      <div className="admin-panel">
        <div className="adm-filters">
          <input
            className="adm-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋暱稱、本名、會員編號、電話"
          />
          <button type="button" className="adm-button alt" onClick={openCreate}>
            ＋ 新增示範會員
          </button>
        </div>

        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>會員</th>
                <th>電話</th>
                <th>註冊審核</th>
                <th>帳號狀態</th>
                <th>身分</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>沒有符合的會員</td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <b>{m.nickname}</b>
                      <small className="small">
                        {m.name} · {m.id}
                      </small>
                    </td>
                    <td>{m.phone || '—'}</td>
                    <td>
                      <span className={`adm-badge ${badgeTone(m.approval)}`}>
                        {APPROVAL_LABEL[m.approval]}
                      </span>
                    </td>
                    <td>
                      <span className={`adm-badge ${badgeTone(m.account)}`}>
                        {ACCOUNT_LABEL[m.account]}
                      </span>
                    </td>
                    <td>{m.role}</td>
                    <td>
                      <div className="adm-actions">
                        <button
                          type="button"
                          onClick={() => setDetailId(m.id)}
                        >
                          檢視
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => toggleSuspension(m.id)}
                        >
                          {m.account === 'Active' ? '停權' : '恢復'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!detail} onClose={() => setDetailId(null)}>
        {detail ? (
          <>
            <div className="modalhead">
              <h2>👤 {detail.nickname} 的會員資訊</h2>
              <button
                type="button"
                className="close"
                onClick={() => setDetailId(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="admin-profile">
              <div>
                <small>會員編號</small>
                <b>{detail.id}</b>
              </div>
              <div>
                <small>本名</small>
                <b>{detail.name}</b>
              </div>
              <div>
                <small>電話</small>
                <b>{detail.phone || '—'}</b>
              </div>
              <div>
                <small>帳號狀態</small>
                <b>
                  <span className={`adm-badge ${badgeTone(detail.account)}`}>
                    {ACCOUNT_LABEL[detail.account]}
                  </span>
                </b>
              </div>
              <div>
                <small>審核狀態</small>
                <b>
                  <span className={`adm-badge ${badgeTone(detail.approval)}`}>
                    {APPROVAL_LABEL[detail.approval]}
                  </span>
                </b>
              </div>
              <div>
                <small>正式訂單</small>
                <b>{detailOrders.length} 筆</b>
              </div>
            </div>
            <h3 style={{ marginTop: 18, fontSize: 16 }}>歷史訂單</h3>
            {detailOrders.length === 0 ? (
              <p className="note">目前沒有正式訂單</p>
            ) : (
              detailOrders.map((o) => (
                <p key={o.id} className="note" style={{ margin: '8px 0' }}>
                  {o.id} · {o.draw_count} 抽 · {money(o.total_price)} ·{' '}
                  {o.drawn_count} 抽已登錄
                </p>
              ))
            )}
          </>
        ) : null}
      </Modal>

      <Modal open={creating} onClose={() => setCreating(false)}>
        <div className="modalhead">
          <h2>＋ 新增示範會員</h2>
          <button
            type="button"
            className="close"
            onClick={() => setCreating(false)}
            aria-label="關閉"
          >
            ×
          </button>
        </div>
        <div className="adm-form">
          <label>
            本名
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="請輸入本名"
            />
          </label>
          <label>
            暱稱
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={newNick}
              onChange={(e) => setNewNick(e.target.value)}
              placeholder="請輸入暱稱"
            />
          </label>
          <label>
            電話
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="09xxxxxxxx"
            />
          </label>
          <label>
            身分
            <select
              className="adm-input"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AdminRole)}
            >
              <option value="User">User</option>
              <option value="Admin">Admin</option>
            </select>
          </label>
          <div className="wide">
            <button type="button" className="adm-button" onClick={saveNewMember}>
              新增會員
            </button>
          </div>
        </div>
      </Modal>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
