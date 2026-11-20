import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import type { RegisterRequest } from '@yuto-aikatsu/shared'
import { useAuth } from '../../app/AuthContext'
import { registerMember } from '../../services/api/registration'
import { Mark } from '../../components/common/Mark'
import './login.css'

export function RegisterPage() {
  const { member, loading } = useAuth()
  const [fields, setFields] = useState<RegisterRequest>({ username: '', password: '', name: '', nickname: '', phone: '' })
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')
  function change(key: keyof RegisterRequest, value: string) {
    setFields((prev) => ({ ...prev, [key]: value }))
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (fields.password !== confirm) { setError('兩次輸入的密碼不一致'); return }
    setBusy(true)
    try {
      await registerMember(fields)
      setFields({ username: '', password: '', name: '', nickname: '', phone: '' })
      setConfirm('')
      setSuccess(true)
    } catch (err) { setError(err instanceof Error ? err.message : '註冊失敗，請重試') }
    finally { setBusy(false) }
  }
  if (loading) return <main className="login-shell"><p role="status">正在確認登入狀態…</p></main>
  if (member) return <Navigate to={member.role === 'Admin' ? '/admin' : '/'} replace />
  return <main className="login-shell">
    <section className="login-card" aria-labelledby="register-title">
      <div className="login-mark" aria-hidden="true"><Mark name="a" /></div>
      <p className="login-eyebrow">YUTO AIKATSU</p>
      <h1 id="register-title">建立會員帳號</h1>
      {success ? <>
        <p role="status">註冊成功！請等待管理員審核，通過後即可使用帳號密碼登入。</p>
        <Link className="login-link" to="/login">返回登入</Link>
      </> : <>
        <p className="login-description">加入卡片收藏與交換。註冊後須經管理員審核。</p>
        <form onSubmit={submit}>
          <label htmlFor="register-name">本名</label>
          <input id="register-name" autoComplete="name" required maxLength={100} value={fields.name}
            disabled={busy} onChange={(e) => change('name', e.target.value)} />
          <label htmlFor="register-nickname">暱稱</label>
          <input id="register-nickname" autoComplete="nickname" required maxLength={100} value={fields.nickname}
            disabled={busy} onChange={(e) => change('nickname', e.target.value)} />
          <label htmlFor="register-phone">電話</label>
          <input id="register-phone" type="tel" autoComplete="tel" required pattern="\+?[0-9]{8,15}" maxLength={16}
            aria-describedby="phone-hint" value={fields.phone} disabled={busy} onChange={(e) => change('phone', e.target.value)} />
          <small id="phone-hint">8–15 碼數字，可加國碼 +，不含空白或連字號。</small>
          <label htmlFor="register-contact">聯絡方式連結（選填）</label>
          <input id="register-contact" type="text" inputMode="url" autoComplete="url" maxLength={500}
            placeholder="例如 Facebook 個人頁網址" aria-describedby="contact-hint" value={fields.contact_url ?? ''}
            disabled={busy} onChange={(e) => change('contact_url', e.target.value)} />
          <small id="contact-hint">Facebook 或其他可聯絡的社群連結。刊登交換貼文時可以選擇要不要公開。</small>
          <label htmlFor="register-username">帳號</label>
          <input id="register-username" autoComplete="username" autoCapitalize="none" required pattern="[A-Za-z0-9_]{3,32}"
            minLength={3} maxLength={32} aria-describedby="username-hint" value={fields.username}
            disabled={busy} onChange={(e) => change('username', e.target.value)} />
          <small id="username-hint">3–32 個英文字母、數字或底線，不區分大小寫。</small>
          <label htmlFor="register-password">密碼</label>
          <input id="register-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128}
            aria-describedby="password-hint" value={fields.password} disabled={busy} onChange={(e) => change('password', e.target.value)} />
          <small id="password-hint">12–128 個字元，建議使用不易猜測的長密碼。</small>
          <label htmlFor="register-confirm">確認密碼</label>
          <input id="register-confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={128}
            value={confirm} disabled={busy} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="login-submit" disabled={busy} type="submit">{busy ? '註冊中…' : '建立帳號'}</button>
        </form>
        <p className="login-note">已經有帳號？ <Link className="login-link" to="/login">前往登入</Link></p>
      </>}
    </section>
  </main>
}
