/**
 * 匯入交換廣場示範貼文與留言。
 *
 * 需要已有：
 * - migration 016、020、021
 * - 第 1 彈 card_catalog（卡號 E1-**）
 * - npm run seed:yuto-batch1 建立的會員 m02–m10
 *
 * 只刪除本腳本這 9 則標題的貼文後重寫，不 TRUNCATE、不清會員／訂單／其他貼文。
 *
 *   npm run db:up
 *   npm run seed:exchange-posts
 */
import postgres from 'postgres'

const url =
  process.env.DATABASE_URL ??
  'postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu'
const parsed = new URL(url)
if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
  throw new Error('此腳本僅允許本機資料庫')
}

const POSTS = [
  {
    username: 'm09',
    title: '想換藍葵或小蘭，卡可再談',
    description: '手上有粉紅花綻和極光之吻的鞋子。想換霧矢葵或紫吹蘭，不一定要同一套，可以私訊慢慢對。',
    contactMode: 'request',
    contactUrl: null,
    createdAt: '2026-11-20T21:10:00+08:00',
    offer: [],
    want: [],
    comments: [],
  },
  {
    username: 'm02',
    title: '冰藍小莓裙換天川葵',
    description: '兩件星宮莓冰藍荷葉邊裙子，外加一件粉紅舞台裙。想換霧矢葵天之川宇宙的上衣和裙子，比例可以再談。',
    contactMode: 'comment',
    contactUrl: null,
    createdAt: '2026-11-20T18:40:00+08:00',
    offer: [
      { code: 'E1-06_R', quantity: 2 },
      { code: 'E1-22_N', quantity: 1 },
    ],
    want: [
      { code: 'E1-33_PR', quantity: 1 },
      { code: 'E1-34_PR', quantity: 1 },
    ],
    comments: [
      { username: 'm03', body: '天川上衣我有，裙子還在找。可以先從上衣開始談嗎？', createdAt: '2026-11-20T19:05:00+08:00' },
      { username: 'm04', body: '想先確認卡況，方便再補一句有沒有白邊嗎？', createdAt: '2026-11-20T19:40:00+08:00' },
    ],
  },
  {
    username: 'm08',
    title: '小莓裙配天川上衣一起出',
    description: '星宮莓冰藍裙兩件，加上霧矢葵天之川宇宙上衣、裙子各一。想收極光之吻上衣裙子，或大空明里的奧黛特天鵝。',
    contactMode: 'comment',
    contactUrl: null,
    createdAt: '2026-11-19T16:05:00+08:00',
    offer: [
      { code: 'E1-06_R', quantity: 2 },
      { code: 'E1-33_PR', quantity: 1 },
      { code: 'E1-34_PR', quantity: 1 },
    ],
    want: [
      { code: 'E1-01_PR', quantity: 1 },
      { code: 'E1-02_PR', quantity: 1 },
      { code: 'E1-30_ER', quantity: 1 },
    ],
    comments: [
      { username: 'm06', body: '極光上衣可以出，想優先對你的天川裙子。', createdAt: '2026-11-19T17:20:00+08:00' },
    ],
  },
  {
    username: 'm06',
    title: '小莓上衣和海天使出',
    description: '極光之吻上衣、黃色海天使裙子、粉紅舞台裙、黃色花綻上衣都可以出。想換天之川宇宙整組配件，缺哪一件再留言。',
    contactMode: 'request',
    contactUrl: null,
    createdAt: '2026-11-19T11:20:00+08:00',
    offer: [
      { code: 'E1-01_PR', quantity: 1 },
      { code: 'E1-18_R', quantity: 1 },
      { code: 'E1-22_N', quantity: 1 },
      { code: 'E1-83_N', quantity: 1 },
    ],
    want: [
      { code: 'E1-33_PR', quantity: 1 },
      { code: 'E1-34_PR', quantity: 1 },
      { code: 'E1-35_PR', quantity: 1 },
      { code: 'E1-36_PR', quantity: 1 },
    ],
    comments: [
      { username: 'm08', body: '天川上衣我有，但想優先換小莓裙，這則先排後面。', createdAt: '2026-11-19T12:10:00+08:00' },
      { username: 'm02', body: '粉紅舞台裙子我也可以換，想要的話直接留言。', createdAt: '2026-11-19T15:00:00+08:00' },
    ],
  },
  {
    username: 'm03',
    title: '陽光星途上衣鞋子可換',
    description: '星宮莓陽光星途的上衣兩件、鞋子和髮箍各一。想補極光之吻的上衣和裙子，湊成一套。',
    contactMode: 'link',
    contactUrl: 'https://example.com/yuto/m03',
    createdAt: '2026-11-18T20:15:00+08:00',
    offer: [
      { code: 'E1-71_PR', quantity: 2 },
      { code: 'E1-73_PR', quantity: 1 },
      { code: 'E1-74_PR', quantity: 1 },
    ],
    want: [
      { code: 'E1-01_PR', quantity: 1 },
      { code: 'E1-02_PR', quantity: 1 },
    ],
    comments: [],
  },
  {
    username: 'm10',
    title: '夢境華貴換天鵝或莉露',
    description: '音城諾艾爾夢境華貴全套可出。想換大空明里奧黛特天鵝，或姬石來希莉露緞帶物語。',
    contactMode: 'link',
    contactUrl: 'https://example.com/yuto/m10',
    createdAt: '2026-11-18T14:00:00+08:00',
    offer: [{ code: 'E1-50_ER', quantity: 1 }],
    want: [
      { code: 'E1-30_ER', quantity: 1 },
      { code: 'E1-31_ER', quantity: 1 },
    ],
    comments: [],
  },
  {
    username: 'm05',
    title: '極光裙子換一雙鞋',
    description: '星宮莓極光之吻裙子可出一件。想換紫吹蘭鳳蝶紅穆勒鞋，或同等的 PR 鞋子。',
    contactMode: 'comment',
    contactUrl: null,
    createdAt: '2026-11-17T19:30:00+08:00',
    offer: [{ code: 'E1-02_PR', quantity: 1 }],
    want: [{ code: 'E1-54_R', quantity: 1 }],
    comments: [],
  },
  {
    username: 'm07',
    title: '日昇星途裙子兩件',
    description: '霧矢葵日昇星途裙子有兩件，兩件都可出。想收的卡還沒決定，先放上來，有興趣再留言。',
    contactMode: 'link',
    contactUrl: 'https://example.com/yuto/m07',
    createdAt: '2026-11-16T13:10:00+08:00',
    offer: [{ code: 'E1-76_PR', quantity: 2 }],
    want: [],
    comments: [],
  },
  {
    username: 'm04',
    title: '收奧黛特與傳奇緋紅',
    description: '這則先不指定想出。想收大空明里奧黛特天鵝，或橋本環奈傳奇緋紅禮服，有重複的再私訊。',
    contactMode: 'request',
    contactUrl: null,
    createdAt: '2026-11-15T09:40:00+08:00',
    offer: [],
    want: [
      { code: 'E1-30_ER', quantity: 1 },
      { code: 'E1-51_PR', quantity: 1 },
    ],
    comments: [],
  },
]

const sql = postgres(url, { max: 1 })

function need(tableOk, message) {
  if (!tableOk) throw new Error(message)
}

try {
  const columns = await sql`
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'exchange_posts'
  `
  const names = new Set(columns.map((row) => row.column_name))
  need(names.has('post_id'), '找不到 exchange_posts，請先套用 migration 016')
  need(names.has('contact_mode'), 'exchange_posts 還沒有 contact_mode，請先套用 migration 020')
  const [comments] = await sql`
    SELECT to_regclass('public.exchange_post_comments') AS name
  `
  need(comments.name, '找不到 exchange_post_comments，請先套用 migration 021')

  const usernames = [...new Set(POSTS.flatMap((post) => [post.username, ...post.comments.map((comment) => comment.username)]))]
  const members = await sql`
    SELECT c.username, c.member_id
    FROM member_credentials c
    JOIN members m ON m.member_id = c.member_id
    WHERE c.username = ANY(${usernames})
      AND m.account_status = 'Active'
      AND m.approval_status = 'Approved'
  `
  const memberId = new Map(members.map((row) => [row.username, row.member_id]))
  const missingMembers = usernames.filter((username) => !memberId.has(username))
  if (missingMembers.length > 0) {
    throw new Error(`找不到會員 ${missingMembers.join('、')}。請先匯入第一彈測試會員（npm run seed:yuto-batch1）；該指令會重建會員與訂單，已有正式資料時不要重跑。`)
  }

  const codes = [...new Set(POSTS.flatMap((post) => [...post.offer, ...post.want].map((item) => item.code)))]
  const cards = await sql`
    SELECT c.card_code, c.catalog_id
    FROM card_catalog c
    JOIN card_series s ON s.series_id = c.series_id
    WHERE s.series_no = '1' AND c.card_code = ANY(${codes})
  `
  const catalogId = new Map(cards.map((row) => [row.card_code, row.catalog_id]))
  const missingCodes = codes.filter((code) => !catalogId.has(code))
  if (missingCodes.length > 0) {
    throw new Error(`第 1 彈找不到卡號 ${missingCodes.join('、')}，請先 npm run catalog:import`)
  }

  const titles = POSTS.map((post) => post.title)
  const summary = await sql.begin(async (tx) => {
    const removed = await tx`
      DELETE FROM exchange_posts p
      USING member_credentials c
      WHERE p.member_id = c.member_id
        AND c.username = ANY(${usernames})
        AND p.title = ANY(${titles})
      RETURNING p.post_id
    `
    const inserted = []
    for (const post of POSTS) {
      const [row] = await tx`
        INSERT INTO exchange_posts (
          member_id, title, description, contact_mode, contact_url, created_at, updated_at
        ) VALUES (
          ${memberId.get(post.username)},
          ${post.title},
          ${post.description},
          ${post.contactMode},
          ${post.contactUrl},
          ${post.createdAt},
          ${post.createdAt}
        )
        RETURNING post_id
      `
      for (const item of post.offer) {
        await tx`
          INSERT INTO exchange_post_items (post_id, catalog_id, item_type, quantity)
          VALUES (${row.post_id}, ${catalogId.get(item.code)}, 'Offer', ${item.quantity})
        `
      }
      for (const item of post.want) {
        await tx`
          INSERT INTO exchange_post_items (post_id, catalog_id, item_type, quantity)
          VALUES (${row.post_id}, ${catalogId.get(item.code)}, 'Want', ${item.quantity})
        `
      }
      for (const comment of post.comments) {
        await tx`
          INSERT INTO exchange_post_comments (post_id, member_id, body, created_at)
          VALUES (
            ${row.post_id},
            ${memberId.get(comment.username)},
            ${comment.body},
            ${comment.createdAt}
          )
        `
      }
      inserted.push({ id: row.post_id, username: post.username, title: post.title, comments: post.comments.length })
    }
    return { removed: removed.length, inserted }
  })

  console.log(`已替換示範貼文 ${summary.removed} 則，寫入 ${summary.inserted.length} 則：`)
  for (const post of summary.inserted) {
    console.log(`  #${post.id} ${post.username} ${post.title}（留言 ${post.comments}）`)
  }
} finally {
  await sql.end()
}
