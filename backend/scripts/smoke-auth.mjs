// Requires running local API and migrations 001–003. Uses disposable members only.
import assert from 'node:assert/strict'
import { randomBytes, pbkdf2Sync } from 'node:crypto'
import postgres from 'postgres'
const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
}
const sql = postgres(url, { max: 1 })
const suffix = randomBytes(6).toString('hex')
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const stored = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const ids = []
async function request(path, { cookie, body, headers = {}, method } = {}) {
  const response = await fetch(`${base}${path}`, { method: method ?? (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp',
      ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, body: await response.json(), headers: response.headers }
}
async function login(username, secret = password) {
  return request('/api/auth/login', { body: { username, password: secret } })
}
try {
  for (const role of ['User', 'Admin']) {
    const username = `test-${role.toLowerCase()}-${suffix}`
    const [member] = await sql`INSERT INTO members (name, nickname, line_user_id, phone, approval_status, role)
      VALUES (${username}, ${username}, ${username}, ${username.slice(-20)}, 'Approved', ${role}) RETURNING member_id`
    ids.push(member.member_id)
    await sql`INSERT INTO member_credentials (member_id, username, password_hash) VALUES (${member.member_id}, ${username}, ${stored})`
  }
  const user = `test-user-${suffix}`
  const admin = `test-admin-${suffix}`
  assert.equal((await request('/api/me')).status, 401)
  assert.equal((await request('/api/admin/draw-batches', { headers: { 'X-Demo-Role': 'admin', 'X-Demo-Account': 'admin' } })).status, 401)
  assert.equal((await login(user, 'incorrect')).status, 401)
  assert.equal((await request('/api/auth/login', { body: { username: user, password }, headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal((await request('/api/auth/login', { body: { username: user, password }, headers: { 'X-Requested-With': '' } })).status, 403)
  const signedIn = await login(user)
  assert.equal(signedIn.status, 200)
  assert.match(signedIn.headers.get('set-cookie'), /HttpOnly/)
  assert.match(signedIn.headers.get('set-cookie'), /SameSite=Strict/)
  const cookie = signedIn.headers.get('set-cookie').split(';')[0]
  const me = await request('/api/me', { cookie })
  assert.equal(me.body.data.member.id, String(ids[0]))
  assert.equal('password_hash' in me.body.data.member, false)
  assert.equal((await request('/api/admin/draw-batches', { cookie, headers: { 'X-Demo-Role': 'admin' } })).status, 403)
  const adminLogin = await login(admin)
  assert.equal(adminLogin.status, 200)
  const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0]
  assert.equal((await request('/api/admin/draw-batches', { cookie: adminCookie })).status, 200)
  await sql`UPDATE members SET account_status = 'Suspended' WHERE member_id = ${ids[0]}`
  assert.equal((await request('/api/me', { cookie })).status, 403)
  assert.equal((await login(user)).status, 403)
  await sql`UPDATE members SET account_status = 'Active' WHERE member_id = ${ids[0]}`
  assert.equal((await request('/api/auth/logout', { cookie, method: 'POST' })).status, 200)
  assert.equal((await request('/api/me', { cookie })).status, 401)
  await sql`UPDATE member_sessions SET expires_at = NOW() - INTERVAL '1 minute' WHERE member_id = ${ids[1]}`
  assert.equal((await request('/api/me', { cookie: adminCookie })).status, 401)
  for (let i = 0; i < 6; i++) assert.equal((await login(user, 'wrong')).status, 401)
  assert.equal((await login(user)).status, 200)
  console.log('PASS: login, bad passwords, cookies, role enforcement, forged headers, CSRF, suspended accounts, logout, expiry, valid login after repeated mistakes')
} finally {
  for (const id of ids) await sql`DELETE FROM members WHERE member_id = ${id}`
  await sql.end()
}
