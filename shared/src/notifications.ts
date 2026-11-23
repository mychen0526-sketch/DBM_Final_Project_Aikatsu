export type NotificationMenu =
  | 'order'
  | 'orders'
  | 'exchange'
  | 'exchange-requests'
  | 'shipments'
  | 'admin-approvals'

export interface AppNotification {
  id: string
  kind: string
  title: string
  body: string
  href: string
  menu: NotificationMenu | null
  read: boolean
  created_at: string
}

export interface NotificationListResponse {
  notifications: AppNotification[]
  dots: Partial<Record<NotificationMenu, number>>
}

export interface NotificationReadRequest {
  ids?: string[]
  menu?: NotificationMenu
}
