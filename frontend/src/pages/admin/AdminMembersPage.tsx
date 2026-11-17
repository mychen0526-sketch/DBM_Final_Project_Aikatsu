import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AdminMember } from '@yuto-aikatsu/shared'
import { Modal } from '../../components/common/Modal'
import { getAdminMembers, setMemberAccountStatus } from '../../services/api/admin-members'
import './admin.css'

const approvalLabels = { Pending: '待審核', Approved: '已通過', Rejected: '已拒絕' }
const accountLabels = { Active: '正常', Suspended: '停權', Blacklisted: '黑名單' }

export function AdminMembersPage() {
  const [members, setMembers] = useState<AdminMember[]>([])
  const [query, setQuery] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try { setMembers((await getAdminMembers()).members) }
    catch (err) { setError(err instanceof Error ? err.message : '會員資料讀取失敗') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return members.filter((m) => [m.id, m.username, m.name, m.nickname, m.phone].join(' ').toLowerCase().includes(q))
  }, [members, query])
  const detail = members.find((m) => m.id === detailId)
  async function toggle(member: AdminMember) {
    const status = member.account_status === 'Active' ? 'Suspended' : 'Active'
    if (!window.confirm(`確定${status === 'Suspended' ? '停權' : '恢復'} ${member.nickname}？`)) return
    setBusy(member.id)
    setError('')
    setMessage('')
    try {
      await setMemberAccountStatus(member.id, status)
      setMembers((prev) => prev.map((m) => m.id === member.id ? { ...m, account_status: status } : m))
      setMessage(`${member.nickname} 已${status === 'Suspended' ? '停權並撤銷登入狀態' : '恢復使用'}`)
    } catch (err) { setError(err instanceof Error ? err.message : '更新失敗') }
    finally { setBusy(null) }
  }
  return <section className="page-shell">
    <div className="admin-head"><div><h2>會員管理</h2><p>查詢已註冊會員與帳號狀態。</p></div></div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="admin-panel">
      <div className="adm-filters">
        <input className="adm-input" aria-label="搜尋會員" placeholder="搜尋帳號、暱稱、本名、編號、電話"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" disabled={loading || busy !== null} onClick={load}>重新整理</button>
        <Link to="/admin/approvals">前往會員加入審核 →</Link>
      </div>
      {loading ? <p role="status">載入中…</p> : <div className="admin-table-scroll">
        <table className="admin-table"><thead><tr><th>會員／帳號</th><th>電話</th><th>註冊審核</th><th>帳號狀態</th><th>身分</th><th>操作</th></tr></thead>
          <tbody>{!error && filtered.length === 0 ? <tr><td colSpan={6}>沒有符合的會員</td></tr> : filtered.map((m) => <tr key={m.id}>
            <td><b>{m.nickname}</b><small className="small">{m.name} · {m.id} · {m.username ?? '尚未設定帳號'}</small></td>
            <td>{m.phone}</td><td>{approvalLabels[m.approval_status]}</td><td>{accountLabels[m.account_status]}</td><td>{m.role === 'Admin' ? '管理員' : '一般會員'}</td>
            <td><div className="adm-actions"><button type="button" onClick={() => setDetailId(m.id)}>檢視</button>
              {m.role === 'User' && m.account_status !== 'Blacklisted' && <button type="button" disabled={busy !== null} onClick={() => toggle(m)}>{m.account_status === 'Active' ? '停權' : '恢復'}</button>}
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </div>
    <Modal open={!!detail} onClose={() => setDetailId(null)}>{detail && <>
      <div className="modalhead"><h2>{detail.nickname} 的會員資訊</h2><button type="button" aria-label="關閉" onClick={() => setDetailId(null)}>×</button></div>
      <dl><dt>會員編號</dt><dd>{detail.id}</dd><dt>帳號</dt><dd>{detail.username ?? '尚未設定'}</dd>
        <dt>本名</dt><dd>{detail.name}</dd><dt>電話</dt><dd>{detail.phone}</dd>
        <dt>審核狀態</dt><dd>{approvalLabels[detail.approval_status]}</dd><dt>帳號狀態</dt><dd>{accountLabels[detail.account_status]}</dd></dl>
    </>}</Modal>
  </section>
}
