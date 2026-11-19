// Requires a running local API and migrations 001-003. Creates disposable local members only.
import assert from 'node:assert/strict'
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import postgres from 'postgres'

const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) {
    throw new Error('此 smoke test 僅允許連線至本機 API 與資料庫')
  }
}

const sql = postgres(url, { max: 1 })
const suffix = randomBytes(6).toString('hex')
const password = randomBytes(24).toString('hex')
const salt = randomBytes(16).toString('hex')
const passwordHash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password, salt, 600000, 32, 'sha256').toString('hex')}`
const testMembers = []

async function request(path, { cookie, body, method } = {}) {
  const response = await fetch(`${base}${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'YutoApp',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie')?.split(';')[0],
  }
}

try {
  const accounts = {}
  for (const role of ['User', 'Admin']) {
    const username = `smoke-members-${role.toLowerCase()}-${suffix}`
    const [member] = await sql`
      INSERT INTO members (
        name, nickname, line_user_id, phone, approval_status, account_status, role
      ) VALUES (
        ${username}, ${username}, ${`${username}-line`}, ${`p-${role}-${suffix}`},
        'Approved', 'Active', ${role}
      )
      RETURNING member_id
    `
    const memberId = String(member.member_id)
    testMembers.push(memberId)
    await sql`
      INSERT INTO member_credentials (member_id, username, password_hash)
      VALUES (${memberId}, ${username}, ${passwordHash})
    `
    accounts[role] = { id: memberId, username }
  }

  assert.equal((await request('/api/admin/members')).status, 401)

  const userLogin = await request('/api/auth/login', {
    body: { username: accounts.User.username, password },
  })
  assert.equal(userLogin.status, 200)
  assert.equal((await request('/api/admin/members', { cookie: userLogin.cookie })).status, 403)

  const adminLogin = await request('/api/auth/login', {
    body: { username: accounts.Admin.username, password },
  })
  assert.equal(adminLogin.status, 200)

  const result = await request('/api/admin/members', { cookie: adminLogin.cookie })
  assert.equal(result.status, 200)
  assert.equal(result.body.success, true)
  assert.ok(Array.isArray(result.body.data.members))

  const user = result.body.data.members.find((member) => member.id === accounts.User.id)
  assert.ok(user, '會員列表應包含剛建立的一般會員')
  assert.deepEqual(
    {
      id: user.id,
      name: user.name,
      nickname: user.nickname,
      phone: user.phone,
      username: user.username,
      approval_status: user.approval_status,
      account_status: user.account_status,
      role: user.role,
    },
    {
      id: accounts.User.id,
      name: accounts.User.username,
      nickname: accounts.User.username,
      phone: `p-User-${suffix}`,
      username: accounts.User.username,
      approval_status: 'Approved',
      account_status: 'Active',
      role: 'User',
    },
  )
  assert.equal('line_user_id' in user, false)
  assert.equal('password_hash' in user, false)

  console.log('PASS: admin member list response, persisted member fields, unauthenticated denial, non-admin denial, sensitive fields excluded')
} finally {
  for (const id of testMembers) {
    await sql`DELETE FROM members WHERE member_id = ${id}`
  }
  await sql.end()
}