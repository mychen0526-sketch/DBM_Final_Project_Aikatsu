import type { ExchangePost, ExchangePostItem } from '@yuto-aikatsu/shared'

export function relativeTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
  if (minutes < 1) return '剛剛'
  if (minutes < 60) return `${minutes} 分鐘前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小時前`
  return `${Math.floor(minutes / 1440)} 天前`
}

export function postSeries(post: ExchangePost) {
  const series = [...new Set([...post.offer, ...post.want].map((item) => item.card.series_number))].sort((a, b) => a - b)
  if (series.length === 0) return '看內文'
  return series.length === 1 ? `第 ${series[0]} 彈` : '跨彈交換'
}

export function cardName(item: ExchangePostItem) {
  return `${item.card.character_name}・${item.card.outfit_name}`
}
