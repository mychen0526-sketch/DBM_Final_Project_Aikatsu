/** 統一 API 錯誤物件 */
export interface ApiErrorBody {
  code: string
  message: string
}

/** 成功回傳格式 */
export interface ApiSuccessResponse<T> {
  success: true
  data: T
}

/** 失敗回傳格式 */
export interface ApiFailResponse {
  success: false
  error: ApiErrorBody
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiFailResponse
