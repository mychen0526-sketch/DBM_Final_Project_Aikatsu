import postgres from 'postgres'

const url =
  process.env.DATABASE_URL ??
  'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'

const sql = postgres(url, { max: 1, connect_timeout: 5 })
try {
  const rows = await sql`
    SELECT batch_id, batch_name, status
    FROM draw_batches
    ORDER BY batch_id
  `
  console.log('db ok', rows)
} catch (err) {
  console.error('db fail', err.message)
  process.exitCode = 1
} finally {
  await sql.end({ timeout: 2 })
}
