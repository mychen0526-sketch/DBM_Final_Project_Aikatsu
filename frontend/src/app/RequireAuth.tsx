import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { HomeUnavailablePage } from '../pages/user/HomeUnavailablePage'

export function RequireAuth({ admin = false }: { admin?: boolean }) {
  const { member, loading, error, serviceUnavailable, retry } = useAuth()
  const location = useLocation()
  if (loading) return <main className="login-shell"><p role="status">正在確認登入狀態…</p></main>
  if (error) {
    // Keep authentication blocked. This fallback contains only generic errors, no member data or protected outlet.
    if (serviceUnavailable && !admin && location.pathname === '/') return <HomeUnavailablePage onRetry={retry} />
    return <main className="login-shell"><div role="alert">{error} <button onClick={retry}>重試</button></div></main>
  }
  if (!member) return <Navigate to="/login" replace />
  if (admin && member.role !== 'Admin') return <Navigate to="/" replace />
  return <Outlet />
}
