import { useCallback, useEffect, useState } from 'react'
import type { RegistrationItem } from '@yuto-aikatsu/shared'
import { getPendingRegistrations, reviewRegistration } from '../../services/api/registration'
import { Mark } from '../common/Mark'
import { AdminActionDialog } from './AdminActionDialog'

export function MemberRegistrationReview() {
  const [members, setMembers] = useState<RegistrationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [dialog, setDialog] = useState<{ member: RegistrationItem; action: 'approve' | 'reject' } | null>(null)
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try { setMembers((await getPendingRegistrations()).members) }
    catch (err) { setError(err instanceof Error ? err.message : '讀取失敗') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  async function review(member: RegistrationItem, action: 'approve' | 'reject') {
    setBusy(member.id)
    setError('')
    setMessage('')
    try {
      await reviewRegistration(member.id, action)
      setMembers((prev) => prev.filter((item) => item.id !== member.id))
      setMessage(`${member.nickname} 已${action === 'approve' ? '通過審核，可以登入' : '被拒絕註冊'}`)
    } finally { setBusy(null) }
  }
  return <section className="admin-panel" aria-labelledby="member-review-title">
    <h3 id="member-review-title"><Mark name="c" /> 會員加入審核</h3>
    <p>新會員須通過審核後才能登入。</p>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    <button type="button" className="adm-button alt" onClick={load} disabled={loading || busy !== null}>重新整理</button>
    {loading ? <p role="status">載入中…</p> : <>
      {!error && members.length === 0 && <p>目前沒有待審核的註冊。</p>}
      <div className="admin-table-scroll">
        <table className="admin-table">
          <thead><tr><th>帳號</th><th>本名</th><th>暱稱</th><th>電話</th><th>聯絡連結</th><th>操作</th></tr></thead>
          <tbody>{members.map((member) => <tr key={member.id}>
            <td>{member.username}</td><td>{member.name}</td><td>{member.nickname}</td><td>{member.phone}</td>
            <td>{member.contact_url ? <a className="admin-contact-link" href={member.contact_url} target="_blank" rel="noopener noreferrer">{member.contact_url}</a> : '—'}</td>
            <td><div className="adm-actions"><button type="button" disabled={busy !== null} onClick={() => setDialog({ member, action: 'approve' })}>核准</button>{' '}
              <button type="button" className="secondary" disabled={busy !== null} onClick={() => setDialog({ member, action: 'reject' })}>拒絕</button></div></td>
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    {dialog && (
      <AdminActionDialog
        title={dialog.action === 'approve' ? '核准會員註冊' : '拒絕會員註冊'}
        description={dialog.action === 'approve'
          ? `核准後，「${dialog.member.nickname}」可以登入。`
          : `拒絕「${dialog.member.nickname}」的申請後，這組手機、暱稱與帳號可用於重新註冊。`}
        confirmLabel={dialog.action === 'approve' ? '確認核准' : '確認拒絕'}
        busy={busy !== null}
        onClose={() => setDialog(null)}
        onConfirm={() => review(dialog.member, dialog.action)}
      />
    )}
  </section>
}
