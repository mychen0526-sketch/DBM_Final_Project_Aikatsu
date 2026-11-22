import assert from 'node:assert/strict'
import postgres from 'postgres'
import { randomBytes, pbkdf2Sync } from 'node:crypto'
const base = process.env.AUTH_TEST_BASE ?? 'http://127.0.0.1:8787'
const url = process.env.DATABASE_URL ?? 'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
for (const value of [base, url]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) throw new Error('僅限本機測試')
}
const sql = postgres(url, { max: 1 })
const tag = randomBytes(5).toString('hex')
const prefix = `regtest_${tag}`
const password = randomBytes(24).toString('hex')
const phone = (offset = 0) => `09${String((parseInt(tag, 16) + offset) % 100000000).padStart(8, '0')}`
let adminId
async function req(path, body, cookie) {
  const response = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'YutoApp', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] }
}
const data = { username: `${prefix}_user`, password, name: '註冊測試', nickname: `${prefix}_nick`,
  phone: phone(), contact_url: 'facebook.com/regtest' }
try {
  const salt = randomBytes(16).toString('hex')
  const hash = `pbkdf2-sha256$600000$${salt}$${pbkdf2Sync(password,salt,600000,32,'sha256').toString('hex')}`
  const [admin] = await sql`INSERT INTO members (name,nickname,phone,role,approval_status)
    VALUES (${prefix}, ${prefix}, ${prefix}, 'Admin','Approved') RETURNING member_id`
  adminId = admin.member_id
  await sql`INSERT INTO member_credentials (member_id,username,password_hash) VALUES (${adminId},${`${prefix}_admin`},${hash})`
  const adminLogin = await req('/api/auth/login', {username:`${prefix}_admin`,password})
  assert.equal(adminLogin.status,200)
  const baseline = (await req('/api/admin/members/stats',undefined,adminLogin.cookie)).body.data
  assert.equal((await req('/api/auth/register',{...data,password:'short'})).status,400)
  assert.equal((await req('/api/auth/register',{...data,password:'1234567'})).status,400)
  const eight = {...data,username:`${prefix}_eight`,nickname:`${prefix}_eight`,phone:phone(1),password:'12345678'}
  assert.equal((await req('/api/auth/register',eight)).status,201)
  await sql`DELETE FROM members WHERE nickname = ${eight.nickname}`
  for (const invalidPhone of ['091234567', '09123456789', '0812345678', '+886912345678', '09123456ab']) {
    assert.equal((await req('/api/auth/register', {...data, phone: invalidPhone})).status, 400)
  }
  assert.equal((await req('/api/auth/register',{...data,contact_url:'notaurl'})).status,400)
  const registered = await req('/api/auth/register',{...data,role:'Admin',approval_status:'Approved',line_user_id:'spoofed'})
  assert.equal(registered.status,201)
  assert.equal(registered.cookie,undefined)
  const [member] = await sql`SELECT * FROM members WHERE nickname = ${data.nickname}`
  assert.equal(member.role,'User')
  assert.equal(member.approval_status,'Pending')
  assert.equal(member.line_user_id,null)
  assert.equal(member.contact_url,'https://facebook.com/regtest')
  const stats = (await req('/api/admin/members/stats',undefined,adminLogin.cookie)).body.data
  assert.equal(stats.total_members, baseline.total_members + 1)
  assert.equal(stats.pending_registrations, baseline.pending_registrations + 1)
  const membersList = (await req('/api/admin/members',undefined,adminLogin.cookie)).body.data.members
  assert.equal(membersList.length, stats.total_members)
  assert.equal(membersList.find(m=>m.id === String(member.member_id)).approval_status, 'Pending')

  const [credentials] = await sql`SELECT * FROM member_credentials WHERE member_id = ${member.member_id}`
  assert.notEqual(credentials.password_hash,password)
  assert.equal((await req('/api/auth/login',data)).status,403)
  assert.equal((await req('/api/admin/registrations')).status,401)
  for (const duplicate of [data,
    {...data,nickname:`${prefix}_other`,phone:phone(1)},
    {...data,username:`${prefix}_other`,phone:phone(1)},
    {...data,username:`${prefix}_other`,nickname:`${prefix}_other`}]) {
    assert.equal((await req('/api/auth/register',duplicate)).status,409)
  }
  const [count] = await sql`SELECT COUNT(*)::int AS n FROM members WHERE nickname LIKE ${`${prefix}%`}`
  assert.equal(count.n,2, 'duplicate credential insert rolls back member creation')
  const list = await req('/api/admin/registrations',undefined,adminLogin.cookie)
  assert.ok(list.body.data.members.some(m=>m.id === String(member.member_id)))
  const reviewPath = `/api/admin/registrations/${member.member_id}/approve`
  assert.equal((await req(reviewPath,{},adminLogin.cookie)).status,200)
  assert.equal((await req('/api/admin/members/stats',undefined,adminLogin.cookie)).body.data.pending_registrations,baseline.pending_registrations)
  assert.equal((await req(reviewPath,{},adminLogin.cookie)).status,409)
  const login = await req('/api/auth/login',data)
  assert.equal(login.status,200)
  assert.equal((await req('/api/me',undefined,login.cookie)).body.data.member.role,'User')
  assert.equal((await req('/api/me',undefined,login.cookie)).body.data.member.contact_url,'https://facebook.com/regtest')
  assert.equal((await req('/api/admin/registrations',undefined,login.cookie)).status,403)
  assert.equal((await req('/api/admin/members',undefined,login.cookie)).status,403)
  assert.equal((await req('/api/admin/members/stats',undefined,login.cookie)).status,403)
  async function statusChange(id, status, cookie = adminLogin.cookie) {
    const response = await fetch(`${base}/api/admin/members/${id}/account-status`, {method:'PATCH',
      headers:{'Content-Type':'application/json','X-Requested-With':'YutoApp',Cookie:cookie},
      body:JSON.stringify({account_status:status})})
    return response.status
  }
  assert.equal(await statusChange(member.member_id,'Suspended',login.cookie),403)
  assert.equal(await statusChange(adminId,'Suspended'),409)
  assert.equal(await statusChange(member.member_id,'Admin'),400)
  assert.equal(await statusChange(member.member_id,'Suspended'),200)
  assert.equal((await req('/api/me',undefined,login.cookie)).status,401)
  assert.equal((await req('/api/auth/login',data)).status,403)
  assert.equal(await statusChange(member.member_id,'Active'),200)
  assert.equal((await req('/api/auth/login',data)).status,200)

  assert.equal((await req(`/api/admin/registrations/${adminId}/approve`,{},adminLogin.cookie)).status,409)
  const second = {...data,username:`${prefix}_reject`,nickname:`${prefix}_reject`,phone:phone(2)}
  assert.equal((await req('/api/auth/register',second)).status,201)
  const [rejected] = await sql`SELECT member_id FROM members WHERE nickname = ${second.nickname}`
  assert.equal(BigInt(rejected.member_id), BigInt(member.member_id) + 1n, 'duplicate attempts must not leave member ID gaps')
  assert.equal((await req(`/api/admin/registrations/${rejected.member_id}/reject`,{},adminLogin.cookie)).status,200)
  assert.equal((await req('/api/auth/login',second)).status,403)
  const retryData = {...second, password: randomBytes(24).toString('hex')}
  assert.equal((await req('/api/auth/register', retryData)).status, 201)
  const [pending] = await sql`SELECT member_id FROM members WHERE nickname = ${second.nickname} AND approval_status = 'Pending'`
  assert.equal(BigInt(pending.member_id), BigInt(rejected.member_id) + 1n)
  assert.equal((await req('/api/auth/login', second)).status, 401)
  assert.equal((await req('/api/auth/login', retryData)).status, 403)
  assert.equal((await req(`/api/admin/registrations/${pending.member_id}/approve`, {}, adminLogin.cookie)).status, 200)
  const accepted = await req('/api/auth/login', retryData)
  assert.equal(accepted.status, 200)
  assert.equal((await req('/api/me', undefined, accepted.cookie)).body.data.member.id, String(pending.member_id))
  console.log('PASS: identifier reuse after rejection, gap-free successful registrations, registration validation, fixed User/Pending role, password hash, uniqueness and rollback, pending login blocked, admin approval/rejection, approved login, accurate dashboard statistics, real member list, suspension/session revocation/recovery, member denied admin access')
} finally {
  await sql`DELETE FROM members WHERE nickname LIKE ${`${prefix}%`}`
  await sql.end()
}
