import type { NotificationListResponse, NotificationMenu } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchNotifications() {
  return apiRequest<NotificationListResponse>('/api/notifications')
}

export function markNotificationsRead(input: { ids?: string[]; menu?: NotificationMenu }) {
  return apiRequest<NotificationListResponse>('/api/notifications/read', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
