import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../app/AuthContext'
import { MemberIcon } from './Mark'
import { NoticeBell, type NoticeState } from './NoticeCenter'

export function AccountBar({ notices }: { notices?: NoticeState }) {
  const { member, logout } = useAuth()
  const onAdmin = useLocation().pathname.startsWith('/admin')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setBusy(true)
    setError('')
    try { await logout() } catch { setError('登出失敗，請重試') }
    finally { setBusy(false) }
  }
  return <div className="account-bar">
    {notices && <NoticeBell notices={notices.notifications} panelOn={notices.panelOn} onOpen={notices.openNotice} />}
    <div className="account"><div className="avatar"><MemberIcon /></div><span className="text">{member?.nickname}</span></div>
    <button type="button" className="admin-switch-btn" onClick={signOut} disabled={busy}>{busy ? '登出中…' : '登出'}</button>
    {member?.role === 'Admin' && !onAdmin && <Link to="/admin" className="admin-switch-btn admin-switch-btn--back">管理員後台</Link>}
    {error && <span role="alert">{error}</span>}
  </div>
}
