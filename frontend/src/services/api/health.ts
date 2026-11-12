import { apiRequest } from './client'

export interface HealthData {
  status: string
  service: string
  phase: number
  message: string
  timestamp: string
}

export function fetchHealth() {
  return apiRequest<HealthData>('/api/health')
}
