import type { ApiFailResponse, ApiSuccessResponse } from '@yuto-aikatsu/shared'
import type { Context } from 'hono'

export function ok<T>(c: Context, data: T, status: 200 | 201 = 200) {
  const body: ApiSuccessResponse<T> = { success: true, data }
  return c.json(body, status)
}

export function fail(
  c: Context,
  status: 400 | 401 | 403 | 404 | 409 | 500,
  code: string,
  message: string,
) {
  const body: ApiFailResponse = {
    success: false,
    error: { code, message },
  }
  return c.json(body, status)
}
