import type { CatalogCard } from './catalog.js'

export interface ExchangePostInputItem {
  catalog_id: string
  quantity: number
}
export type ExchangeContactMode = 'link' | 'comment' | 'request'

export interface ExchangePostInput {
  title: string
  description: string
  offer: ExchangePostInputItem[]
  want: ExchangePostInputItem[]
  contact_mode: ExchangeContactMode
  contact_url?: string | null
}
export interface ExchangePostItem extends ExchangePostInputItem {
  card: CatalogCard
  exchanged_quantity?: number
}
export interface ExchangePost {
  id: string
  member_id: string
  member_nickname: string
  title: string
  description: string
  contact_mode: ExchangeContactMode
  contact_url: string | null
  created_at: string
  updated_at: string
  offer: ExchangePostItem[]
  want: ExchangePostItem[]
  comment_count: number
}
export interface ExchangePostListResponse {
  posts: ExchangePost[]
  has_more: boolean
}
export interface ExchangePostResponse { post: ExchangePost }
export interface ExchangePostStatsResponse { public_posts: number; my_posts: number }
export interface ExchangePostComment {
  id: string
  post_id: string
  member_id: string
  member_nickname: string
  body: string
  created_at: string
}
export interface ExchangePostCommentListResponse {
  comments: ExchangePostComment[]
  comment_count: number
}
export interface ExchangePostCommentResponse { comment: ExchangePostComment; comment_count: number }
export interface ExchangePostCommentDeleteResponse { deleted: true; comment_count: number }
