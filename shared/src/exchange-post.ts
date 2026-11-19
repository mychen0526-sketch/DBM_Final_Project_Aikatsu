import type { CatalogCard } from './catalog.js'

export interface ExchangePostInputItem {
  catalog_id: string
  quantity: number
}
export interface ExchangePostInput {
  title: string
  description: string
  offer: ExchangePostInputItem[]
  want: ExchangePostInputItem[]
}
export interface ExchangePostItem extends ExchangePostInputItem {
  card: CatalogCard
}
export interface ExchangePost {
  id: string
  member_id: string
  member_nickname: string
  title: string
  description: string
  created_at: string
  updated_at: string
  offer: ExchangePostItem[]
  want: ExchangePostItem[]
}
export interface ExchangePostListResponse {
  posts: ExchangePost[]
  has_more: boolean
}
export interface ExchangePostResponse { post: ExchangePost }
export interface ExchangePostStatsResponse { public_posts: number; my_posts: number }
