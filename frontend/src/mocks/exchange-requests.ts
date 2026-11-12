/**
 * 交換申請 Mock（EXCHANGE_REQUESTS 精簡版）
 */

export type ExchangeRequestStatus =
  | 'Pending_Recipient'
  | 'Pending_Initiator'
  | 'Pending_Admin'
  | 'Renegotiating'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'Expired'

export interface ExchangeRequestMock {
  id: string
  counterpart_nickname: string
  status: ExchangeRequestStatus
  description: string
  reply_deadline: string
}

export interface MemberDirectoryMock {
  id: string
  nickname: string
  avatar: string
  note: string
}

export const EXCHANGE_REQUEST_STATUS_LABEL: Record<
  ExchangeRequestStatus,
  string
> = {
  Pending_Recipient: '等待對方選卡',
  Pending_Initiator: '等待我確認',
  Pending_Admin: '等待管理員審核',
  Renegotiating: '重新協商中',
  Approved: '交換完成',
  Rejected: '已拒絕',
  Cancelled: '已取消',
  Expired: '已逾期',
}

export const mockExchangeRequests: ExchangeRequestMock[] = [
  {
    id: 'R001',
    counterpart_nickname: '蘭蘭推し',
    status: 'Pending_Recipient',
    description: '你提供：紫吹蘭・流星鞋 ×1',
    reply_deadline: '2026/10/18 23:59',
  },
  {
    id: 'R002',
    counterpart_nickname: '愛心甜點屋',
    status: 'Pending_Admin',
    description: '草莓夢幻上衣 ×1 ↔ 草莓星光鞋 ×1',
    reply_deadline: '—',
  },
]

export const mockMemberDirectory: MemberDirectoryMock[] = [
  {
    id: 'M002',
    nickname: '小葵的星光',
    avatar: '💙',
    note: '喜歡霧矢葵、學園系列',
  },
  {
    id: 'M003',
    nickname: '蘭蘭推し',
    avatar: '🌹',
    note: '第 1、2 彈收藏者',
  },
  {
    id: 'M004',
    nickname: '愛心甜點屋',
    avatar: '🍮',
    note: '尋找星光系列卡片',
  },
  {
    id: 'M005',
    nickname: '晴空交換所',
    avatar: '🌈',
    note: '歡迎互相交流交換',
  },
  {
    id: 'M006',
    nickname: '星空兔兔',
    avatar: '🐰',
    note: '人氣角色卡片收藏',
  },
]
