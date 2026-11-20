import type { ExchangePostCommentDeleteResponse, ExchangePostCommentListResponse, ExchangePostCommentResponse, ExchangePostInput, ExchangePostListResponse, ExchangePostResponse, ExchangePostStatsResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export interface PostFilters { q?: string; series?: string; mine?: boolean; offset?: number }
export function fetchExchangePostStats(signal?: AbortSignal) {
  return apiRequest<ExchangePostStatsResponse>('/api/exchange-posts/stats', { signal })
}
export function fetchExchangePosts(filters: PostFilters = {}, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.series) params.set('series', filters.series)
  if (filters.mine) params.set('mine', 'true')
  params.set('offset', String(filters.offset ?? 0))
  return apiRequest<ExchangePostListResponse>(`/api/exchange-posts?${params}`, { signal })
}
export function fetchExchangePost(id: string) {
  return apiRequest<ExchangePostResponse>(`/api/exchange-posts/${encodeURIComponent(id)}`)
}
export function saveExchangePost(input: ExchangePostInput, id?: string) {
  return apiRequest<ExchangePostResponse>(`/api/exchange-posts${id ? `/${encodeURIComponent(id)}` : ''}`, {
    method: id ? 'PATCH' : 'POST', body: JSON.stringify(input),
  })
}
export function deleteExchangePost(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/exchange-posts/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
export function fetchExchangePostComments(postId: string, signal?: AbortSignal) {
  return apiRequest<ExchangePostCommentListResponse>(`/api/exchange-posts/${encodeURIComponent(postId)}/comments`, { signal })
}
export function createExchangePostComment(postId: string, body: string) {
  return apiRequest<ExchangePostCommentResponse>(`/api/exchange-posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST', body: JSON.stringify({ body }),
  })
}
export function deleteExchangePostComment(postId: string, commentId: string) {
  return apiRequest<ExchangePostCommentDeleteResponse>(`/api/exchange-posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' })
}
