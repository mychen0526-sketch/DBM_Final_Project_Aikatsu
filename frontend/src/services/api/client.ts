import type { ApiResponse, DemoRole } from '@yuto-aikatsu/shared'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

export class ApiError extends Error {
  code: string
  status: number

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

let currentDemoRole: DemoRole = 'user'

export type DemoAccount = 'sakura' | 'aoi' | 'admin'
let currentDemoAccount: DemoAccount = 'sakura'

export function setApiDemoAccount(account: DemoAccount) {
  currentDemoAccount = account
  currentDemoRole = account === 'admin' ? 'admin' : 'user'
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  headers.set('X-Demo-Role', currentDemoRole)
  if (!headers.has('X-Demo-Account')) headers.set('X-Demo-Account', currentDemoAccount)

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  })

  let payload: ApiResponse<T> | null = null
  try {
    payload = (await response.json()) as ApiResponse<T>
  } catch {
    throw new ApiError(response.status, 'INVALID_JSON', '無法解析伺服器回應')
  }

  if (!payload.success) {
    throw new ApiError(
      response.status,
      payload.error.code,
      payload.error.message,
    )
  }

  return payload.data
}
