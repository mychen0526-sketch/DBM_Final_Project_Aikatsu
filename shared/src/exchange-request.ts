import type { CardInstance } from './draw-results.js'
export type ExchangeRequestStatus = 'Pending_Recipient' | 'Pending_Initiator' | 'Pending_Admin' | 'Renegotiating' | 'Approved' | 'Rejected' | 'Cancelled' | 'Expired'
export const EXCHANGE_REQUEST_STATUS_LABEL: Record<ExchangeRequestStatus, string> = {
 Pending_Recipient:'等待對方回覆', Pending_Initiator:'等待發起人確認', Pending_Admin:'等待管理員審核',
 Renegotiating:'重新協商中', Approved:'交換完成', Rejected:'已拒絕', Cancelled:'已取消', Expired:'已逾期',
}
export interface ExchangeMember { id:string; nickname:string }
export interface ExchangeRequestCard { id:string; catalog_id:string; name:string; image_url:string|null; batch_id:string; original_owner_id:string }
export interface ExchangeRequest {
 id:string; initiator:ExchangeMember; recipient:ExchangeMember; status:ExchangeRequestStatus;
 created_at:string; updated_at:string; reply_deadline_at:string; approved_at:string|null; rejection_reason:string|null;
 source_post_title:string|null; initiator_message:string; recipient_message:string;
 offer:ExchangeRequestCard[]; reply:ExchangeRequestCard[];
}
export interface ExchangeRequestInput { recipient_id:string; card_ids:string[]; submission_key:string; source_post_id?:string; message?:string }
export interface ExchangeRequestResponse { request:ExchangeRequest; already_created?:boolean }
export interface ExchangeRequestListResponse { requests:ExchangeRequest[]; has_more:boolean }
export interface ExchangeEligibleCardsResponse { cards:CardInstance[]; empty_message?:string }
export type ExchangeAction = 'reply'|'confirm'|'renegotiate'|'reject'|'cancel'|'approve'
