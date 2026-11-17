import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function RequireAuth({ admin = false }: { admin?: boolean }) {
  const { member, loading, error, retry } = useAuth()
  if (loading) return <main className="login-shell"><p role="status">正在確認登入狀態…</p></main>
  if (error) return <main className="login-shell"><div role="alert">{error} <button onClick={retry}>重試</button></div></main>
  if (!member) return <Navigate to="/login" replace />
  if (admin && member.role !== 'Admin') return <Navigate to="/" replace />
  return <Outlet />
}
