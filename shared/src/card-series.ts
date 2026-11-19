/** 卡片系列；停用系列仍可供查閱歷史圖鑑。 */
export interface CardSeries {
  id: string
  series_number: number
  is_active: boolean
  description: string | null
  card_count: number
}

export interface CardSeriesListResponse {
  series: CardSeries[]
}
