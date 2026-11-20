import type { SiteSettings } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function getSiteSettings(signal?: AbortSignal) {
  return apiRequest<SiteSettings>('/api/site-settings', { signal })
}

export function getAdminSiteSettings(signal?: AbortSignal) {
  return apiRequest<SiteSettings>('/api/admin/settings', { signal })
}

export function updateAdminSiteSettings(body: SiteSettings) {
  return apiRequest<SiteSettings>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}
