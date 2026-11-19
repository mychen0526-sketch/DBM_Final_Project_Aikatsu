import type {
  OrderApplicationCreateRequest, OrderApplicationCreateResponse, OrderApplicationListResponse,
  AdminOrderApplicationListResponse, OrderApplicationReviewRequest, OrderApplicationReviewResponse,
  OrderApplicationReviewAction, PaymentCorrectionRequest, PaymentCorrectionResponse,
} from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function submitOrderApplication(input: OrderApplicationCreateRequest) {
  return apiRequest<OrderApplicationCreateResponse>('/api/order-applications', {
    method: 'POST', body: JSON.stringify(input),
  })
}

export function fetchMyOrderApplications(signal?: AbortSignal) {
  return apiRequest<OrderApplicationListResponse>('/api/me/order-applications', { signal })
}

export function fetchAdminOrderApplications(signal?: AbortSignal) {
  return apiRequest<AdminOrderApplicationListResponse>('/api/admin/order-applications', { signal })
}

export function reviewOrderApplication(id: string, action: OrderApplicationReviewAction, input: OrderApplicationReviewRequest) {
  return apiRequest<OrderApplicationReviewResponse>(`/api/admin/order-applications/${encodeURIComponent(id)}/${action}`, {
    method: 'POST', body: JSON.stringify(input),
  })
}

export function correctOrderApplicationPayment(id: string, input: PaymentCorrectionRequest) {
  return apiRequest<PaymentCorrectionResponse>(`/api/order-applications/${encodeURIComponent(id)}/payment-corrections`, {
    method: 'POST', body: JSON.stringify(input),
  })
}
