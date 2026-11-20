export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  logged_in: true
}

export interface LogoutResponse {
  logged_out: true
}

export interface RegisterRequest extends LoginRequest {
  name: string
  nickname: string
  phone: string
  contact_url?: string | null
}

export interface RegisterResponse {
  approval_status: 'Pending'
}

export interface RegistrationItem {
  id: string
  username: string
  name: string
  nickname: string
  phone: string
  contact_url: string | null
}

export interface RegistrationListResponse {
  members: RegistrationItem[]
}
