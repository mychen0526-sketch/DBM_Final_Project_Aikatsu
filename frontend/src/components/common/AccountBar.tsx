import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../app/AuthContext'
import { MemberIcon } from './Mark'
export function AccountBar() {
  const { member, logout } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setBusy(true)
    setError('')
    try { await logout() } catch { setError('登出失敗，請重試') }
    finally { setBusy(false) }
  }
  return <div className="account-bar">
    {member?.role === 'Admin' && <Link to="/admin" className="admin-switch-btn">管理員後台</Link>}
    <div className="account"><div className="avatar"><MemberIcon /></div><span className="text">{member?.nickname}</span></div>
    <button type="button" className="admin-switch-btn" onClick={signOut} disabled={busy}>{busy ? '登出中…' : '登出'}</button>
    {error && <span role="alert">{error}</span>}
  </div>
}
