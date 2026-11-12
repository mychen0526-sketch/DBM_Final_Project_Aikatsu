import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { DemoRole, MemberSummary } from '@yuto-aikatsu/shared'

interface DemoAuthValue {
  role: DemoRole
  setRole: (role: DemoRole) => void
  member: MemberSummary
}

const DemoAuthContext = createContext<DemoAuthValue | null>(null)

const DEMO_MEMBERS: Record<DemoRole, MemberSummary> = {
  user: {
    id: 'M001',
    nickname: '小櫻（示範帳號）',
    role: 'User',
    avatar_emoji: '🌸',
  },
  admin: {
    id: 'M001',
    nickname: '小櫻（管理員示範）',
    role: 'Admin',
    avatar_emoji: '🛠️',
  },
}

export function DemoAuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<DemoRole>('user')
  const value = useMemo(
    () => ({
      role,
      setRole,
      member: DEMO_MEMBERS[role],
    }),
    [role],
  )

  return (
    <DemoAuthContext.Provider value={value}>{children}</DemoAuthContext.Provider>
  )
}

export function useDemoAuth() {
  const ctx = useContext(DemoAuthContext)
  if (!ctx) throw new Error('useDemoAuth 必須在 DemoAuthProvider 內使用')
  return ctx
}
