import type { DrawBatch, ExchangeAction, ExchangeRequest, NotificationMenu } from '@yuto-aikatsu/shared'
import { isDrawBatchOrderOpen } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { withDb } from '../db/client.js'
import { listDrawBatches } from '../repositories/draw-batch-repository.js'
import {
  insertNotices,
  listAdminIds,
  listNotifications,
  markNotificationsRead,
  type NoticeDraft,
} from '../repositories/notification-repository.js'

const DAY = 24 * 60 * 60 * 1000
const RECENT_OPEN = 14 * DAY

async function safeInsert(env: DbEnv, notices: NoticeDraft[]) {
  if (!notices.length) return
  try {
    await insertNotices(env, notices)
  } catch (error) {
    console.error(error)
  }
}

async function forAdmins(env: DbEnv, notice: Omit<NoticeDraft, 'memberId'>): Promise<NoticeDraft[]> {
  const ids = await listAdminIds(env)
  return ids.map((memberId) => ({ ...notice, memberId }))
}

function exchangeHref() {
  return '/exchange/requests'
}

export async function notifyIncomingExchange(env: DbEnv, recipientId: string, requestId: string) {
  await safeInsert(env, [{
    memberId: recipientId,
    kind: 'exchange-incoming',
    title: '有交換申請需要回覆',
    body: '有會員向你提出交換，請到交換申請回覆。',
    href: exchangeHref(),
    menu: 'exchange-requests',
    dedupeKey: `exchange-incoming:${requestId}`,
  }])
}

export async function notifyExchangeAction(
  env: DbEnv,
  actor: string,
  admin: boolean,
  action: ExchangeAction,
  request: ExchangeRequest,
) {
  const initiator = request.initiator.id
  const recipient = request.recipient.id
  const others = [initiator, recipient].filter((id) => id !== actor)
  const notices: NoticeDraft[] = []
  const both = (title: string, body: string, menu: NotificationMenu | null) => {
    for (const memberId of others) {
      notices.push({ memberId, kind: `exchange-${action}`, title, body, href: exchangeHref(), menu })
    }
  }
  if (action === 'reply') {
    notices.push({
      memberId: initiator,
      kind: 'exchange-agreed',
      title: '對方同意這筆交換',
      body: '對方已回覆卡片，請到交換申請確認。',
      href: exchangeHref(),
      menu: null,
    })
  } else if (action === 'confirm') {
    notices.push({
      memberId: recipient,
      kind: 'exchange-agreed',
      title: '對方已確認交換',
      body: '這筆交換已送出，正在等管理員審核。',
      href: exchangeHref(),
      menu: null,
    })
    notices.push(...await forAdmins(env, {
      kind: 'exchange-pending-admin',
      title: '有交換等你審核',
      body: '雙方都確認了一筆交換，請到待辦審核。',
      href: '/admin/approvals',
      menu: 'admin-approvals',
      dedupeKey: `exchange-admin:${request.id}`,
    }))
  } else if (action === 'renegotiate') {
    notices.push({
      memberId: recipient,
      kind: 'exchange-renegotiate',
      title: '對方希望重新商量',
      body: '發起人想調整這筆交換，請到交換申請再回覆。',
      href: exchangeHref(),
      menu: 'exchange-requests',
    })
  } else if (action === 'reject' && !admin) {
    both('對方拒絕了交換', '這筆交換沒有成立。', 'exchange-requests')
  } else if (action === 'reject' && admin) {
    both('管理員拒絕了交換', '這筆交換沒有通過審核。', 'exchange-requests')
  } else if (action === 'cancel' && !admin) {
    both('對方取消了交換', '這筆交換已取消。', 'exchange-requests')
  } else if (action === 'cancel' && admin) {
    both('管理員取消了交換', '這筆交換已由管理員取消。', 'exchange-requests')
  } else if (action === 'approve') {
    both('管理員已同意交換', '卡片已經完成交換，可以到我的卡片查看。', 'exchange-requests')
  }
  await safeInsert(env, notices.filter((notice) => notice.memberId !== actor))
}

export async function notifyExchangeExpired(
  env: DbEnv,
  rows: { id: string; initiator: string; recipient: string }[],
) {
  const notices: NoticeDraft[] = []
  for (const row of rows) {
    for (const memberId of [row.initiator, row.recipient]) {
      notices.push({
        memberId,
        kind: 'exchange-expired',
        title: '交換申請已逾期',
        body: '回覆時間已過，這筆交換已解除鎖定。',
        href: exchangeHref(),
        menu: 'exchange-requests',
        dedupeKey: `exchange-expired:${row.id}:${memberId}`,
      })
    }
  }
  await safeInsert(env, notices)
}

export async function notifyPostComment(env: DbEnv, commenterId: string, postId: string) {
  try {
    const [post] = await withDb(env, (sql) => sql<{ member_id: string; title: string }[]>`
      SELECT member_id::text, title FROM exchange_posts WHERE post_id = ${postId}
    `)
    if (!post || post.member_id === commenterId) return
    await safeInsert(env, [{
      memberId: post.member_id,
      kind: 'post-comment',
      title: '貼文有新留言',
      body: `「${post.title}」有人留言。`,
      href: `/exchange/${postId}`,
      menu: 'exchange',
    }])
  } catch (error) {
    console.error(error)
  }
}

export async function notifyOrderApplication(env: DbEnv, batchName: string, revised: boolean, dedupeKey: string) {
  await safeInsert(env, await forAdmins(env, {
    kind: revised ? 'application-revised' : 'application-new',
    title: revised ? '有代抽申請補正後重送' : '有新的代抽申請',
    body: revised ? `${batchName} 的匯款已重新送審。` : `${batchName} 有新的匯款申請。`,
    href: '/admin/approvals',
    menu: 'admin-approvals',
    dedupeKey,
  }))
}

export async function notifyOrderReview(
  env: DbEnv,
  applicationId: string,
  status: 'Approved' | 'Rejected' | 'Revision_Required',
) {
  try {
    const numeric = applicationId.replace(/^APP/i, '').replace(/^0+(?=\d)/, '')
    const [row] = await withDb(env, (sql) => sql<{ member_id: string; batch_name: string }[]>`
      SELECT a.member_id::text, b.batch_name
      FROM order_applications a JOIN draw_batches b ON b.batch_id = a.batch_id
      WHERE a.application_id = ${numeric}
    `)
    if (!row) return
    const approved = status === 'Approved'
    const revision = status === 'Revision_Required'
    await safeInsert(env, [{
      memberId: row.member_id,
      kind: approved ? 'order-approved' : revision ? 'order-revision' : 'order-rejected',
      title: approved ? '管理員已確認訂單' : revision ? '管理員請你補正匯款' : '管理員拒絕了訂單',
      body: approved
        ? `${row.batch_name} 已成立正式訂單。`
        : revision
          ? `${row.batch_name} 需要再補一筆匯款資料。`
          : `${row.batch_name} 的代抽申請沒有通過。`,
      href: '/orders',
      menu: 'orders',
      dedupeKey: `order-review:${applicationId}:${status}`,
    }])
  } catch (error) {
    console.error(error)
  }
}

export async function notifyManualOrder(env: DbEnv, memberId: string, orderId: string, batchName: string) {
  await safeInsert(env, [{
    memberId,
    kind: 'manual-order',
    title: '管理員為你建立了訂單',
    body: `${batchName} 已有一筆正式訂單。`,
    href: '/orders',
    menu: 'orders',
    dedupeKey: `manual-order:${orderId}`,
  }])
}

export async function notifyDrawPublished(env: DbEnv, orderPublicId: string) {
  try {
    const numeric = orderPublicId.replace(/^O/i, '').replace(/^0+(?=\d)/, '')
    const [row] = await withDb(env, (sql) => sql<{ member_id: string; status: string; batch_name: string }[]>`
      SELECT o.member_id::text, o.status, b.batch_name
      FROM orders o JOIN draw_batches b ON b.batch_id = o.batch_id
      WHERE o.order_id = ${numeric}
    `)
    if (!row) return
    const done = row.status === 'Completed'
    await safeInsert(env, [{
      memberId: row.member_id,
      kind: done ? 'draw-completed' : 'draw-published',
      title: done ? '這筆訂單的卡片都公布了' : '管理員發布了抽卡結果',
      body: done
        ? `${row.batch_name} 的抽卡結果已全部發布。`
        : `${row.batch_name} 有新的抽卡結果。`,
      href: '/orders',
      menu: 'orders',
    }])
  } catch (error) {
    console.error(error)
  }
}

export async function notifyShipment(env: DbEnv, shipmentId: number, status: 'Shipped' | 'Cancelled') {
  try {
    const [row] = await withDb(env, (sql) => sql<{ member_id: string }[]>`
      SELECT member_id::text FROM shipments WHERE shipment_id = ${shipmentId}
    `)
    if (!row) return
    const shipped = status === 'Shipped'
    await safeInsert(env, [{
      memberId: row.member_id,
      kind: shipped ? 'shipment-shipped' : 'shipment-cancelled',
      title: shipped ? '管理員已出貨' : '出貨單已取消',
      body: shipped ? '有一張出貨單已寄出，可到出貨紀錄查看。' : '有一張出貨單被取消，可到出貨紀錄查看。',
      href: '/shipments',
      menu: 'shipments',
      dedupeKey: `shipment:${shipmentId}:${status}`,
    }])
  } catch (error) {
    console.error(error)
  }
}

export async function notifyRegistration(env: DbEnv, memberId: string, nickname: string) {
  await safeInsert(env, await forAdmins(env, {
    kind: 'registration-pending',
    title: '有新會員等你核准',
    body: `${nickname} 申請加入。`,
    href: '/admin/approvals',
    menu: 'admin-approvals',
    dedupeKey: `registration:${memberId}`,
  }))
}

function windowOpen(start: string | null, end: string | null, now: number) {
  if (!start) return false
  const open = new Date(start).getTime()
  if (Number.isNaN(open) || now < open) return false
  if (end) {
    const close = new Date(end).getTime()
    if (!Number.isNaN(close) && now > close) return false
  }
  return true
}

async function syncReminders(env: DbEnv, memberId: string) {
  const batches = await listDrawBatches(env)
  const now = Date.now()
  const notices: NoticeDraft[] = []
  for (const batch of batches) {
    if (batch.status === 'Cancelled') continue
    if (
      isDrawBatchOrderOpen(batch) &&
      batch.order_open_at &&
      now - new Date(batch.order_open_at).getTime() <= RECENT_OPEN
    ) {
      notices.push({
        memberId,
        kind: 'batch-order-open',
        title: '有批次可以下單',
        body: `${batch.name} 已開放代抽。`,
        href: '/order',
        menu: 'order',
        dedupeKey: `order-open:${batch.id}:${batch.order_open_at}`,
      })
    }
    if (
      batch.order_close_at &&
      isDrawBatchOrderOpen(batch)
    ) {
      const close = new Date(batch.order_close_at).getTime()
      if (close > now && close - now <= DAY) {
        notices.push({
          memberId,
          kind: 'order-deadline',
          title: '代抽明天截止',
          body: `${batch.name} 的下單時間即將結束。`,
          href: '/order',
          menu: null,
          dedupeKey: `order-deadline:${batch.id}:${batch.order_close_at}`,
        })
      }
    }
    if (windowOpen(batch.exchange_open_at, batch.exchange_close_at, now) && batch.exchange_open_at &&
      now - new Date(batch.exchange_open_at).getTime() <= RECENT_OPEN) {
      notices.push({
        memberId,
        kind: 'exchange-open',
        title: '交換已開放',
        body: `${batch.name} 可以開始交換。`,
        href: '/exchange',
        menu: null,
        dedupeKey: `exchange-open:${batch.id}:${batch.exchange_open_at}`,
      })
    }
    if (batch.exchange_close_at && windowOpen(batch.exchange_open_at, batch.exchange_close_at, now)) {
      const close = new Date(batch.exchange_close_at).getTime()
      if (close > now && close - now <= DAY) {
        notices.push({
          memberId,
          kind: 'exchange-deadline',
          title: '交換明天截止',
          body: `${batch.name} 的交換時間即將結束。`,
          href: '/exchange',
          menu: null,
          dedupeKey: `exchange-deadline:${batch.id}:${batch.exchange_close_at}`,
        })
      }
    }
  }
  await safeInsert(env, notices)
}

export async function getMyNotifications(env: DbEnv, memberId: string) {
  await syncReminders(env, memberId)
  const notifications = await listNotifications(env, memberId)
  const dots: Partial<Record<NotificationMenu, number>> = {}
  for (const notice of notifications) {
    if (!notice.read && notice.menu) dots[notice.menu] = (dots[notice.menu] ?? 0) + 1
  }
  return { notifications, dots }
}

export async function readMyNotifications(
  env: DbEnv,
  memberId: string,
  input: { ids?: string[]; menu?: NotificationMenu },
) {
  await markNotificationsRead(env, memberId, input)
  return getMyNotifications(env, memberId)
}

async function memberIdsForBatch(env: DbEnv, batchId: string): Promise<{ involved: string[]; others: string[] }> {
  return withDb(env, async (sql) => {
    const numeric = batchId.replace(/^B/i, '').replace(/^0+(?=\d)/, '')
    const involvedRows = await sql<{ id: string }[]>`
      SELECT DISTINCT member_id::text AS id FROM (
        SELECT member_id FROM order_applications WHERE batch_id = ${numeric}
        UNION
        SELECT member_id FROM orders WHERE batch_id = ${numeric}
      ) people
    `
    const involved = new Set(involvedRows.map((row) => row.id))
    const others = await sql<{ id: string }[]>`
      SELECT member_id::text AS id FROM members
      WHERE approval_status = 'Approved' AND account_status = 'Active' AND role = 'User'
    `
    return {
      involved: [...involved],
      others: others.map((row) => row.id).filter((id) => !involved.has(id)),
    }
  })
}

export async function notifyBatchChange(env: DbEnv, before: DrawBatch | null, after: DrawBatch) {
  if (!before) return
  const cancelled = before.status !== 'Cancelled' && after.status === 'Cancelled'
  const orderWindowChanged = before.order_open_at !== after.order_open_at || before.order_close_at !== after.order_close_at
  if (!cancelled && !orderWindowChanged) return
  try {
    const { involved, others } = await memberIdsForBatch(env, after.id)
    const notices: NoticeDraft[] = []
    if (cancelled) {
      for (const memberId of involved) {
        notices.push({
          memberId,
          kind: 'batch-cancelled',
          title: '你的批次已取消',
          body: `${after.name} 已取消。`,
          href: '/orders',
          menu: 'orders',
          dedupeKey: `batch-cancelled:${after.id}:${memberId}`,
        })
      }
      for (const memberId of others) {
        notices.push({
          memberId,
          kind: 'batch-cancelled',
          title: '有批次已取消',
          body: `${after.name} 目前不能下單。`,
          href: '/order',
          menu: 'order',
          dedupeKey: `batch-cancelled-public:${after.id}:${memberId}`,
        })
      }
    } else {
      for (const memberId of involved) {
        notices.push({
          memberId,
          kind: 'batch-window-changed',
          title: '批次開放時間已調整',
          body: `${after.name} 的可下單時間有變更。`,
          href: '/orders',
          menu: 'orders',
          dedupeKey: `batch-window:${after.id}:${after.order_open_at ?? ''}:${after.order_close_at ?? ''}:${memberId}`,
        })
      }
    }
    await safeInsert(env, notices)
  } catch (error) {
    console.error(error)
  }
}
