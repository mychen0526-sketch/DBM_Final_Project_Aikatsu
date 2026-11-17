import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { MemberProfile, LoginRequest, LoginResponse, LogoutResponse } from '@yuto-aikatsu/shared'
import { apiRequest, ApiError } from '../services/api/client'
import { getMe } from '../services/api/me'

interface AuthValue {
  member: MemberProfile | null
  loading: boolean
  error: string | null
  retry: () => void
  login: (username: string, password: string) => Promise<MemberProfile>
  logout: () => Promise<void>
}
const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [member, setMember] = useState<MemberProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    getMe().then(({ member }) => { if (!cancelled) setMember(member) }, (err: unknown) => {
      if (cancelled) return
      setMember(null)
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : '無法連線，請重試')
      }
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [attempt])
  useEffect(() => {
    const expired = () => setMember(null)
    window.addEventListener('auth:expired', expired)
    return () => window.removeEventListener('auth:expired', expired)
  }, [])
  const login = useCallback(async (username: string, password: string) => {
    const credentials: LoginRequest = { username, password }
    await apiRequest<LoginResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) })
    const { member } = await getMe()
    setError(null)
    setMember(member)
    return member
  }, [])
  const logout = useCallback(async () => {
    await apiRequest<LogoutResponse>('/api/auth/logout', { method: 'POST' })
    setMember(null)
  }, [])
  return <AuthContext.Provider value={{ member, loading, error, retry, login, logout }}>{children}</AuthContext.Provider>
}
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('必須在會員登入 Provider 內使用')
  return value
}
