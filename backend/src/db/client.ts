import postgres from 'postgres'

export type Sql = postgres.Sql

export type DbEnv = {
  DATABASE_URL?: string
}

export function hasDatabaseUrl(env: DbEnv | undefined): boolean {
  return Boolean(env?.DATABASE_URL?.trim())
}

/**
 * 本機 Docker Postgres → 之後換 Neon 只改 DATABASE_URL。
 * Workers 需 compatibility_flags = ["nodejs_compat"]。
 */
export async function withDb<T>(
  env: DbEnv,
  fn: (sql: Sql) => Promise<T>,
): Promise<T> {
  const url = env.DATABASE_URL?.trim()
  if (!url) {
    throw new Error('DATABASE_URL 未設定')
  }

  const sql = postgres(url, {
    prepare: false,
    max: 1,
    idle_timeout: 5,
    connect_timeout: 10,
  })

  try {
    return await fn(sql)
  } finally {
    await sql.end({ timeout: 5 })
  }
}
