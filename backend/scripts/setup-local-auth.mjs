// Local-only bootstrap. No public registration or role-changing endpoint.
import postgres from 'postgres'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
const parsed = new URL(url)
if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
  throw new Error('此腳本僅允許本機資料庫')
}
const accounts = [
  ['sakura', 'demo-phone-sakura', 'Sakura2026!'],
  ['aoi', 'demo-phone-aoi', 'Aoi2026!'],
  ['admin', 'demo-phone-admin', 'Admin2026!'],
]
const sql = postgres(url, { max: 1 })
try {
  await sql.begin(async (tx) => {
    for (const [username, phone, password] of accounts) {
      const [member] = await tx`SELECT member_id FROM members WHERE phone = ${phone}`
      if (!member) throw new Error(`請先匯入示範會員：${username}`)
      const salt = randomBytes(16).toString('hex')
      const hash = pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')
      await tx`
        INSERT INTO member_credentials (member_id, username, password_hash)
        VALUES (${member.member_id}, ${username}, ${`pbkdf2-sha256$600000$${salt}$${hash}`})
        ON CONFLICT (member_id) DO NOTHING
      `
      console.log(`本機帳號已就緒：${username}`)
    }
  })
} finally { await sql.end() }
