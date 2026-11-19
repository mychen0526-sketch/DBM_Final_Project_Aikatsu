/**
 * 匯入第一彈測試會員／匯款／訂單／抽卡實體卡。
 * 對齊 database/migrations/007～011 正式 schema。
 *
 * - member_id=1 固定為 Admin
 * - CSV 原 1～32 號會員改為 2～33
 * - 多數申請：已核准＋已匯款＋正式訂單
 * - 一部分訂單：已發布抽卡結果並持有第 1 彈卡面（85 張範圍內）
 *
 *   npm run db:up
 *   # 需已執行 002～011、有 batch_id=1 與 card_catalog 第 1 彈
 *   npm run seed:yuto-batch1
 */
import { createHash, pbkdf2Sync, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
const seedDir = path.join(root, 'yuto_seed_members_orders')

const url =
  process.env.DATABASE_URL ??
  'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
const parsed = new URL(url)
if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
  throw new Error('此腳本僅允許本機資料庫')
}

const UNIT_DRAWS = 10
const DEFAULT_PASSWORD = 'Seed2026!'
const ADMIN_PASSWORD = 'Admin2026!'
const APPROVED_COUNT = 28
const COMPLETED_COUNT = 10
const DRAWING_COUNT = 3

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/)
  const headers = lines[0].split(',')
  return lines.slice(1).map((line) => {
    const cols = line.split(',')
    const row = {}
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? ''
    })
    return row
  })
}

function hashPassword(password, saltHex = randomBytes(16).toString('hex')) {
  const hash = pbkdf2Sync(password, saltHex, 600000, 32, 'sha256').toString(
    'hex',
  )
  return `pbkdf2-sha256$600000$${saltHex}$${hash}`
}

function mulberry32(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function totalPrice(drawCnt, unitPrice) {
  return (drawCnt / UNIT_DRAWS) * unitPrice
}

function phoneFor(memberId) {
  return `09${String(10000000 + Number(memberId)).slice(-8)}`
}

function transferLastFive(applicationId) {
  return String(10000 + Number(applicationId)).slice(-5)
}

/** 由字串產生穩定 UUID（v4 形態），重跑結果一致 */
function uuidFrom(seed) {
  const h = createHash('sha256').update(String(seed)).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex')
}

const memberRows = parseCsv(
  readFileSync(path.join(seedDir, 'yuto_members_seed.csv'), 'utf8'),
)
const appRows = parseCsv(
  readFileSync(path.join(seedDir, 'yuto_order_applications_seed.csv'), 'utf8'),
)

const sql = postgres(url, { max: 1, prepare: false })

try {
  await sql.begin(async (tx) => {
    const cols = await tx`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'order_applications'
        AND column_name = 'submission_key'
    `
    if (cols.length === 0) {
      throw new Error(
        'order_applications 缺少 submission_key。請先依序執行 migrations 007～011（若本機仍是舊版表，需先 DROP 訂單相關表再建）。',
      )
    }

    const drawCols = await tx`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'draw_results'
        AND column_name = 'card_count'
    `
    if (drawCols.length === 0) {
      throw new Error('draw_results 缺少 card_count，請先執行 009_draw_results.sql')
    }

    const [series] = await tx`
      SELECT series_id FROM card_series WHERE series_id = 1 OR series_no = '1'
      ORDER BY series_id LIMIT 1
    `
    if (!series) throw new Error('找不到第 1 彈 card_series')

    const [batch] = await tx`
      SELECT batch_id, unit_price, series_id
      FROM draw_batches WHERE batch_id = 1
    `
    if (!batch) throw new Error('找不到 draw_batches.batch_id = 1')
    if (Number(batch.series_id) !== Number(series.series_id)) {
      throw new Error('batch_id=1 必須屬於第 1 彈 series')
    }

    const catalog = await tx`
      SELECT catalog_id FROM card_catalog
      WHERE series_id = ${series.series_id}
      ORDER BY catalog_id
    `
    if (catalog.length < 1) {
      throw new Error('第 1 彈 card_catalog 為空，請先 npm run catalog:import')
    }
    const catalogIds = catalog.map((r) => Number(r.catalog_id))

    await tx`
      TRUNCATE TABLE
        draw_result_photos,
        card_instances,
        draw_results,
        payments,
        orders,
        order_applications,
        member_sessions,
        member_credentials,
        members
      RESTART IDENTITY CASCADE
    `

    await tx`
      INSERT INTO members (
        member_id, name, nickname, line_user_id, phone, contact_url,
        approval_status, account_status, role
      ) VALUES (
        1, '示範管理員', '管理員', 'demo:admin', ${phoneFor(1)}, NULL,
        'Approved', 'Active', 'Admin'
      )
    `

    for (const row of memberRows) {
      const memberId = Number(row.member_id) + 1
      await tx`
        INSERT INTO members (
          member_id, name, nickname, line_user_id, phone, contact_url,
          approval_status, account_status, role
        ) VALUES (
          ${memberId},
          ${row.name},
          ${row.nickname},
          ${row.line_user_id},
          ${phoneFor(memberId)},
          NULL,
          'Approved',
          'Active',
          'User'
        )
      `
    }

    await tx`SELECT setval(pg_get_serial_sequence('members','member_id'), (SELECT MAX(member_id) FROM members))`

    const adminHash = hashPassword(
      ADMIN_PASSWORD,
      createHash('sha256').update('admin-salt').digest('hex').slice(0, 32),
    )
    await tx`
      INSERT INTO member_credentials (member_id, username, password_hash)
      VALUES (1, 'admin', ${adminHash})
    `

    for (const row of memberRows) {
      const memberId = Number(row.member_id) + 1
      const username = `m${String(memberId).padStart(2, '0')}`
      const salt = createHash('sha256')
        .update(`seed-salt-${username}`)
        .digest('hex')
        .slice(0, 32)
      await tx`
        INSERT INTO member_credentials (member_id, username, password_hash)
        VALUES (${memberId}, ${username}, ${hashPassword(DEFAULT_PASSWORD, salt)})
      `
    }

    const unitPrice = Number(batch.unit_price)
    const sortedApps = [...appRows].sort(
      (a, b) => Number(a.application_id) - Number(b.application_id),
    )

    const approvedApps = []
    for (const row of sortedApps) {
      const applicationId = Number(row.application_id)
      const memberId = Number(row.member_id) + 1
      const drawCnt = Number(row.draw_cnt)
      const appliedAt = `${row.applied_at.replace(' ', 'T')}+08:00`
      const approved = applicationId <= APPROVED_COUNT
      const approvedAt = approved
        ? new Date(new Date(appliedAt).getTime() + 36e5 * 20).toISOString()
        : null
      const submissionKey = uuidFrom(`app-submission-${applicationId}`)

      await tx`
        INSERT INTO order_applications (
          application_id, member_id, batch_id, submission_key, draw_cnt,
          unit_price_snapshot, status, applied_at, approved_at,
          last_admin_response_at, rejected_at, rejection_reason, reviewed_by_admin_id
        ) VALUES (
          ${applicationId},
          ${memberId},
          1,
          ${submissionKey},
          ${drawCnt},
          ${unitPrice},
          ${approved ? 'Approved' : 'Pending'},
          ${appliedAt},
          ${approvedAt},
          ${approvedAt},
          NULL,
          NULL,
          ${approved ? 1 : null}
        )
      `

      if (approved) {
        approvedApps.push({
          applicationId,
          memberId,
          drawCnt,
          approvedAt,
          unitPrice,
          amount: totalPrice(drawCnt, unitPrice),
        })
      }
    }

    await tx`SELECT setval(pg_get_serial_sequence('order_applications','application_id'), (SELECT MAX(application_id) FROM order_applications))`

    const ordersMeta = []
    for (let i = 0; i < approvedApps.length; i++) {
      const app = approvedApps[i]
      const transferAt = new Date(
        new Date(app.approvedAt).getTime() + 36e5 * 6,
      ).toISOString()
      const createdAt = new Date(
        new Date(transferAt).getTime() + 36e5 * 2,
      ).toISOString()
      const paymentKey = uuidFrom(`pay-submission-${app.applicationId}`)

      await tx`
        INSERT INTO payments (
          application_id, transfer_last_five, transfer_amount, transfer_at,
          submission_key
        ) VALUES (
          ${app.applicationId},
          ${transferLastFive(app.applicationId)},
          ${app.amount},
          ${transferAt},
          ${paymentKey}
        )
      `

      let status = 'Pending_Draw'
      if (i < COMPLETED_COUNT) status = 'Completed'
      else if (i < COMPLETED_COUNT + DRAWING_COUNT) status = 'Drawing'

      const [order] = await tx`
        INSERT INTO orders (
          member_id, batch_id, application_id, draw_cnt, status,
          unit_price_snapshot, created_at, total_price
        ) VALUES (
          ${app.memberId},
          1,
          ${app.applicationId},
          ${app.drawCnt},
          ${status},
          ${app.unitPrice},
          ${createdAt},
          ${app.amount}
        )
        RETURNING order_id
      `

      ordersMeta.push({
        orderId: Number(order.order_id),
        memberId: app.memberId,
        drawCnt: app.drawCnt,
        status,
        createdAt,
        index: i,
      })
    }

    const rand = mulberry32(20261001)
    let instanceCount = 0

    for (const order of ordersMeta) {
      if (order.status === 'Pending_Draw') continue

      // Drawing：部分已發布持卡；Completed：全數發布（皆寫入 card_instances）
      const drawnCount =
        order.status === 'Completed'
          ? order.drawCnt
          : Math.max(
              UNIT_DRAWS,
              Math.floor(order.drawCnt / 2 / UNIT_DRAWS) * UNIT_DRAWS,
            )

      const drawnAt = new Date(
        new Date(order.createdAt).getTime() + 864e5 * (3 + order.index),
      ).toISOString()
      const submissionKey = uuidFrom(`draw-result-${order.orderId}`)
      const requestHash = sha256Hex(
        `seed-draw|${order.orderId}|${drawnCount}|${submissionKey}`,
      )

      const [result] = await tx`
        INSERT INTO draw_results (
          order_id, drawn_at, published_at, status, card_count,
          draft_items, submission_key, request_hash, created_by_admin_id
        ) VALUES (
          ${order.orderId},
          ${drawnAt},
          ${drawnAt},
          'Published',
          ${drawnCount},
          NULL,
          ${submissionKey},
          ${requestHash},
          1
        )
        RETURNING result_id
      `

      for (let n = 0; n < drawnCount; n++) {
        const catalogId =
          catalogIds[Math.floor(rand() * catalogIds.length)]
        await tx`
          INSERT INTO card_instances (
            catalog_id, result_id, current_owner_id, original_owner_id,
            exchange_status, acquired_at
          ) VALUES (
            ${catalogId},
            ${result.result_id},
            ${order.memberId},
            ${order.memberId},
            'Available',
            ${drawnAt}
          )
        `
        instanceCount += 1
      }
    }

    await tx`SELECT setval(pg_get_serial_sequence('payments','payment_id'), COALESCE((SELECT MAX(payment_id) FROM payments), 1))`
    await tx`SELECT setval(pg_get_serial_sequence('orders','order_id'), COALESCE((SELECT MAX(order_id) FROM orders), 1))`
    await tx`SELECT setval(pg_get_serial_sequence('draw_results','result_id'), COALESCE((SELECT MAX(result_id) FROM draw_results), 1))`
    await tx`SELECT setval(pg_get_serial_sequence('card_instances','instance_id'), COALESCE((SELECT MAX(instance_id) FROM card_instances), 1))`

    const summary = await tx`
      SELECT
        (SELECT count(*)::int FROM members) AS members,
        (SELECT count(*)::int FROM members WHERE role = 'Admin') AS admins,
        (SELECT count(*)::int FROM order_applications) AS applications,
        (SELECT count(*)::int FROM order_applications WHERE status = 'Approved') AS approved_apps,
        (SELECT count(*)::int FROM order_applications WHERE status = 'Pending') AS pending_apps,
        (SELECT count(*)::int FROM payments) AS payments,
        (SELECT count(*)::int FROM orders) AS orders,
        (SELECT count(*)::int FROM orders WHERE status = 'Completed') AS completed_orders,
        (SELECT count(*)::int FROM orders WHERE status = 'Drawing') AS drawing_orders,
        (SELECT count(*)::int FROM orders WHERE status = 'Pending_Draw') AS pending_draw_orders,
        (SELECT coalesce(sum(draw_cnt),0)::int FROM order_applications) AS total_draws,
        (SELECT count(*)::int FROM card_instances) AS card_instances
    `

    console.log(JSON.stringify({ ok: true, ...summary[0], instanceCount }, null, 2))
    console.log('\n登入帳號（本機測試）：')
    console.log('  admin / Admin2026!  （member_id=1）')
    console.log('  m02…m33 / Seed2026!（對應 CSV 原 1～32 號會員，ID 已 +1）')
  })
} finally {
  await sql.end({ timeout: 5 })
}
