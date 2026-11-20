import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/AuthContext'
import { Mark } from '../../components/common/Mark'
import './login.css'

export function LoginPage() {
  const { member, loading, login, error: connectionError, retry } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const current = await login(username.trim(), password)
      setPassword('')
      navigate(current.role === 'Admin' ? '/admin' : '/', { replace: true })
    } catch (err) { setError(err instanceof Error ? err.message : '登入失敗，請重試') }
    finally { setBusy(false) }
  }
  if (loading) return <main className="login-shell"><p role="status">正在確認登入狀態…</p></main>
  if (member) return <Navigate to={member.role === 'Admin' ? '/admin' : '/'} replace />
  return <main className="login-shell">
    <section className="login-card" aria-labelledby="login-title">
      <div className="login-mark" aria-hidden="true"><Mark name="a" /></div>
      <p className="login-eyebrow">YUTO AIKATSU</p>
      <h1 id="login-title">歡迎回來</h1>
      <p className="login-description">登入帳號，開始你的卡片收藏與交換。</p>
      <form onSubmit={submit}>
        <label htmlFor="username">帳號</label>
        <input id="username" name="username" autoComplete="username" required maxLength={100}
          value={username} onChange={(event) => setUsername(event.target.value)} disabled={busy} />
        <label htmlFor="password">密碼</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256}
          value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
        {error && <p role="alert" className="login-error">{error}</p>}
        {connectionError && <p role="alert" className="login-error">{connectionError} <button type="button" className="btn soft" onClick={retry}>重新連線</button></p>}
        <button className="login-submit" type="submit" disabled={busy}>{busy ? '登入中…' : '登入'}</button>
      </form>
      <p className="login-note">還沒有帳號？ <Link className="login-link" to="/register">註冊會員</Link></p>
      <p className="login-note">會員與管理員請使用各自帳號登入。<br />忘記密碼請聯絡管理員。</p>
    </section>
  </main>
}
