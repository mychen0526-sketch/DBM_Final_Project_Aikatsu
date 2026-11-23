import type { AppNotification, NotificationMenu } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

export type NoticeDraft = {
  memberId: string
  kind: string
  title: string
  body: string
  href: string
  menu: NotificationMenu | null
  dedupeKey?: string | null
}

const MENUS = new Set<NotificationMenu>([
  'order', 'orders', 'exchange', 'exchange-requests', 'shipments', 'admin-approvals',
])

function menuOf(value: string | null): NotificationMenu | null {
  return value && MENUS.has(value as NotificationMenu) ? value as NotificationMenu : null
}

export async function insertNotices(env: DbEnv, notices: NoticeDraft[]): Promise<void> {
  const rows = notices.filter((notice) => notice.memberId && notice.title && notice.body)
  if (!rows.length) return
  await withDb(env, async (sql) => {
    for (const notice of rows) {
      const dedupe = notice.dedupeKey ?? null
      if (dedupe) {
        await sql`
          INSERT INTO member_notifications (member_id, kind, title, body, href, menu_key, dedupe_key)
          VALUES (${notice.memberId}, ${notice.kind}, ${notice.title}, ${notice.body}, ${notice.href}, ${notice.menu}, ${dedupe})
          ON CONFLICT (member_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
        `
      } else {
        await sql`
          INSERT INTO member_notifications (member_id, kind, title, body, href, menu_key)
          VALUES (${notice.memberId}, ${notice.kind}, ${notice.title}, ${notice.body}, ${notice.href}, ${notice.menu})
        `
      }
    }
  })
}

export async function listAdminIds(env: DbEnv): Promise<string[]> {
  return withDb(env, async (sql) => {
    const rows = await sql<{ id: string }[]>`
      SELECT member_id::text AS id FROM members
      WHERE role = 'Admin' AND approval_status = 'Approved' AND account_status = 'Active'
    `
    return rows.map((row) => row.id)
  })
}

export async function listNotifications(env: DbEnv, memberId: string): Promise<AppNotification[]> {
  return withDb(env, async (sql) => {
    const rows = await sql<{
      id: string
      kind: string
      title: string
      body: string
      href: string
      menu_key: string | null
      read_at: Date | null
      created_at: Date
    }[]>`
      SELECT notification_id::text AS id, kind, title, body, href, menu_key, read_at, created_at
      FROM member_notifications
      WHERE member_id = ${memberId}
      ORDER BY created_at DESC, notification_id DESC
      LIMIT 40
    `
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      body: row.body,
      href: row.href,
      menu: menuOf(row.menu_key),
      read: row.read_at != null,
      created_at: row.created_at.toISOString(),
    }))
  })
}

export async function markNotificationsRead(
  env: DbEnv,
  memberId: string,
  input: { ids?: string[]; menu?: NotificationMenu },
): Promise<void> {
  const ids = (input.ids ?? []).filter((id) => /^[1-9][0-9]{0,17}$/.test(id))
  await withDb(env, async (sql) => {
    if (input.menu && MENUS.has(input.menu)) {
      await sql`
        UPDATE member_notifications SET read_at = clock_timestamp()
        WHERE member_id = ${memberId} AND menu_key = ${input.menu} AND read_at IS NULL
      `
    }
    if (ids.length) {
      await sql`
        UPDATE member_notifications SET read_at = clock_timestamp()
        WHERE member_id = ${memberId} AND notification_id IN ${sql(ids)} AND read_at IS NULL
      `
    }
  })
}
