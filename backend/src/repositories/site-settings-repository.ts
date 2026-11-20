import type { SiteSettings } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv, type Sql } from '../db/client.js'

function mapSettings(row: SiteSettings): SiteSettings {
  return {
    bank: row.bank,
    bank_code: row.bank_code,
    account: row.account,
    recipient: row.recipient,
    reply_hours: Number(row.reply_hours),
  }
}

export async function readSiteSettings(env: DbEnv): Promise<SiteSettings | null> {
  return withDb(env, async (sql) => {
    const [row] = await sql<SiteSettings[]>`
      SELECT bank, bank_code, account, recipient, reply_hours
      FROM site_settings
      WHERE singleton
    `
    return row ? mapSettings(row) : null
  })
}

export async function writeSiteSettings(env: DbEnv, input: SiteSettings): Promise<SiteSettings | null> {
  return withDb(env, async (sql) => {
    const [row] = await sql<SiteSettings[]>`
      UPDATE site_settings
      SET
        bank = ${input.bank},
        bank_code = ${input.bank_code},
        account = ${input.account},
        recipient = ${input.recipient},
        reply_hours = ${input.reply_hours}
      WHERE singleton
      RETURNING bank, bank_code, account, recipient, reply_hours
    `
    return row ? mapSettings(row) : null
  })
}

/** 在同一個交易內算出下一次回覆截止時間。 */
export async function nextReplyDeadline(sql: Sql): Promise<Date> {
  const [row] = await sql<{ at: Date }[]>`
    SELECT clock_timestamp() + make_interval(hours => COALESCE(
      (SELECT reply_hours FROM site_settings WHERE singleton),
      48
    )) AS at
  `
  return row.at
}
