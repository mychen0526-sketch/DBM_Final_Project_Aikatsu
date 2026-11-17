import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import type { MemberProfile } from '@yuto-aikatsu/shared'
import { setApiDemoAccount, type DemoAccount } from '../services/api/client'
import { getMe } from '../services/api/me'

interface DemoAuthValue {
  account: DemoAccount
  setAccount: (account: DemoAccount) => void
  member: MemberProfile | null
  loading: boolean
  error: string | null
  retry: () => void
}
const DemoAuthContext = createContext<DemoAuthValue | null>(null)

export function DemoAuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [selectedAccount, setSelectedAccount] = useState<DemoAccount>('sakura')
  const account = pathname === '/admin' || pathname.startsWith('/admin/') ? 'admin' : selectedAccount
  const [result, setResult] = useState<{
    account: DemoAccount; member: MemberProfile | null; error: string | null
  } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    setResult(null)
    setAttempt((value) => value + 1)
  }, [])
  const setAccount = useCallback((next: DemoAccount) => setSelectedAccount(next), [])

  useEffect(() => {
    let cancelled = false
    setApiDemoAccount(account)
    setResult(null)
    getMe(account).then(
      ({ member }) => {
        if (!cancelled) setResult({ account, member, error: null })
      },
      (error: unknown) => {
        if (!cancelled) setResult({ account, member: null,
          error: error instanceof Error ? error.message : '無法取得會員資料' })
      },
    )
    return () => { cancelled = true }
  }, [account, attempt])

  const current = result?.account === account ? result : null
  return (
    <DemoAuthContext.Provider value={{ account, setAccount,
      member: current?.member ?? null, loading: current === null,
      error: current?.error ?? null, retry }}>
      {children}
    </DemoAuthContext.Provider>
  )
}

export function useDemoAuth() {
  const ctx = useContext(DemoAuthContext)
  if (!ctx) throw new Error('useDemoAuth 必須在 DemoAuthProvider 內使用')
  return ctx
}
