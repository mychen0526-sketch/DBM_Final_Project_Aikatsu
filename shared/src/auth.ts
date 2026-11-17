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
