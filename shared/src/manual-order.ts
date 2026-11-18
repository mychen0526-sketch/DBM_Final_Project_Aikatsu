export interface ManualOrderCreateRequest {
  submission_key: string
  member_id: string
  batch_id: string
  draw_count: number
  /** 畫面確認過的單價及單位抽數，用來檢查報價是否已變更，實際計價仍以 DB 為準。 */
  expected_unit_price: number
  expected_unit_draw_count: number
}

/** 按抽數比例計價，非負金額四捨五入至整數元；避免乘法超出浮點安全範圍。 */
export function calculateManualOrderTotal(unitPrice: number, unitDrawCount: number, drawCount: number): number {
  const max = 2147483647
  if (!Number.isInteger(unitPrice) || unitPrice < 0 || unitPrice > max ||
      !Number.isInteger(unitDrawCount) || unitDrawCount < 1 || unitDrawCount > max ||
      !Number.isInteger(drawCount) || drawCount < 1 || drawCount > max) {
    throw new RangeError('單價與抽數須為有效範圍內的整數')
  }
  const numerator = BigInt(unitPrice) * BigInt(drawCount)
  const denominator = BigInt(unitDrawCount)
  const amount = (2n * numerator + denominator) / (2n * denominator)
  if (amount > BigInt(max)) throw new RangeError('訂單金額超過可處理範圍')
  return Number(amount)
}
