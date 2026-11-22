import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AdminMember } from '@yuto-aikatsu/shared'
import { Modal } from '../../components/common/Modal'
import { AdminActionDialog } from '../../components/admin/AdminActionDialog'
import { Mark } from '../../components/common/Mark'
import {
  getAdminMembers,
  setMemberAccountStatus,
} from '../../services/api/admin-members'
import { filterAdminMembers, MEMBER_SEARCH_PLACEHOLDER } from './member-search'
import './admin.css'

const approvalLabels = {
  Pending: '待審核',
  Approved: '已通過',
  Rejected: '已拒絕',
} as const

const accountLabels = {
  Active: '正常',
  Suspended: '停權',
  Blacklisted: '黑名單',
} as const

function badgeTone(status: string): 'ok' | 'wait' | 'fail' {
  if (['Approved', 'Active'].includes(status)) return 'ok'
  if (['Rejected', 'Suspended', 'Blacklisted'].includes(status)) return 'fail'
  return 'wait'
}

export function AdminMembersPage() {
  const [members, setMembers] = useState<AdminMember[]>([])
  const [query, setQuery] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [statusMember, setStatusMember] = useState<AdminMember | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setMembers((await getAdminMembers()).members)
    } catch (err) {
      setError(err instanceof Error ? err.message : '會員資料讀取失敗')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => filterAdminMembers(members, query), [members, query])

  const detail = members.find((m) => m.id === detailId)

  async function toggle(member: AdminMember) {
    const status = member.account_status === 'Active' ? 'Suspended' : 'Active'
    setBusy(member.id)
    setError('')
    setMessage('')
    try {
      await setMemberAccountStatus(member.id, status)
      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id ? { ...m, account_status: status } : m,
        ),
      )
      setMessage(
        `${member.nickname} 已${status === 'Suspended' ? '停權並撤銷登入狀態' : '恢復使用'}`,
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>會員管理</h2>
          <p>查詢已註冊會員與帳號狀態。</p>
        </div>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}

      <div className="admin-panel">
        <div className="adm-filters">
          <input
            className="adm-input"
            aria-label="搜尋會員"
            placeholder={MEMBER_SEARCH_PLACEHOLDER}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="adm-button alt"
            disabled={loading || busy !== null}
            onClick={() => void load()}
          >
            重新整理
          </button>
          <Link to="/admin/approvals">前往會員加入審核 →</Link>
        </div>

        {loading ? (
          <p role="status">載入中…</p>
        ) : (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>會員／帳號</th>
                  <th>電話</th>
                  <th>註冊審核</th>
                  <th>帳號狀態</th>
                  <th>身分</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {!error && filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6}>沒有符合的會員</td>
                  </tr>
                ) : (
                  filtered.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <b>{m.nickname}</b>
                        <small className="small">
                          {m.name} · {m.id} · {m.username ?? '尚未設定帳號'}
                        </small>
                      </td>
                      <td>{m.phone || '—'}</td>
                      <td>
                        <span
                          className={`adm-badge ${badgeTone(m.approval_status)}`}
                        >
                          {approvalLabels[m.approval_status]}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`adm-badge ${badgeTone(m.account_status)}`}
                        >
                          {accountLabels[m.account_status]}
                        </span>
                      </td>
                      <td>
                        {m.role === 'Admin' ? '管理員' : '一般會員'}
                      </td>
                      <td>
                        <div className="adm-actions">
                          <button
                            type="button"
                            onClick={() => setDetailId(m.id)}
                          >
                            檢視
                          </button>
                          {m.role === 'User' &&
                          m.account_status !== 'Blacklisted' ? (
                            <button
                              type="button"
                              className="secondary"
                              disabled={busy !== null}
                              onClick={() => setStatusMember(m)}
                            >
                              {m.account_status === 'Active' ? '停權' : '恢復'}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {statusMember && (
        <AdminActionDialog
          title={statusMember.account_status === 'Active' ? '停權會員' : '恢復會員'}
          description={statusMember.account_status === 'Active'
            ? `停權「${statusMember.nickname}」後，會員會被登出，且暫時無法登入。`
            : `恢復後，「${statusMember.nickname}」可以重新登入。`}
          confirmLabel={statusMember.account_status === 'Active' ? '確認停權' : '確認恢復'}
          busy={busy !== null}
          onClose={() => setStatusMember(null)}
          onConfirm={() => toggle(statusMember)}
        />
      )}

      <Modal open={!!detail} onClose={() => setDetailId(null)}>
        {detail ? (
          <>
            <div className="modalhead">
              <h2><Mark name="c" /> {detail.nickname} 的會員資訊</h2>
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
                <small>帳號</small>
                <b>{detail.username ?? '尚未設定'}</b>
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
                <small>聯絡連結</small>
                <b>{detail.contact_url ? <a className="admin-contact-link" href={detail.contact_url} target="_blank" rel="noopener noreferrer">{detail.contact_url}</a> : '—'}</b>
              </div>
              <div>
                <small>審核狀態</small>
                <b>
                  <span
                    className={`adm-badge ${badgeTone(detail.approval_status)}`}
                  >
                    {approvalLabels[detail.approval_status]}
                  </span>
                </b>
              </div>
              <div>
                <small>帳號狀態</small>
                <b>
                  <span
                    className={`adm-badge ${badgeTone(detail.account_status)}`}
                  >
                    {accountLabels[detail.account_status]}
                  </span>
                </b>
              </div>
              <div>
                <small>身分</small>
                <b>{detail.role === 'Admin' ? '管理員' : '一般會員'}</b>
              </div>
            </div>
          </>
        ) : null}
      </Modal>
    </section>
  )
}
