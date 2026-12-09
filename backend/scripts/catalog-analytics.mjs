import { createServer } from 'node:http'
import { MongoClient } from 'mongodb'

// 本機開發時，Vite 會將圖鑑篩選事件轉發至此服務，再由服務寫入 MongoDB。
const port = Number(process.env.CATALOG_ANALYTICS_PORT ?? 8788)
const mongo = new MongoClient(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/yuto_analytics', {
  serverSelectionTimeoutMS: 3000,
})
const events = mongo.db().collection('catalog_filter_events')
const textFilters = ['character', 'rarity', 'clothingType', 'attribute', 'brand']

function validFilters(filters) {
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) return false
  const entries = Object.entries(filters)
  return entries.length > 0 && entries.every(([key, value]) => {
    if (key === 'seriesNumber') return Number.isSafeInteger(value) && value > 0
    return textFilters.includes(key) && typeof value === 'string' && value.trim() !== '' && value.length <= 200
  })
}

await mongo.connect()

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/api/analytics/catalog-filters') {
    response.writeHead(404).end()
    return
  }

  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    response.writeHead(415).end()
    return
  }

  const chunks = []
  let bytes = 0
  let payload
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length
      if (bytes > 4096) {
        request.resume()
        response.writeHead(413).end()
        return
      }
      chunks.push(chunk)
    }
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    response.writeHead(400).end()
    return
  }

  const { filters, resultCount } = payload ?? {}
  if (!validFilters(filters) || !Number.isSafeInteger(resultCount) || resultCount < 0) {
    response.writeHead(400).end()
    return
  }

  try {
    await events.insertOne({ occurredAt: new Date(), filters, resultCount })
    response.writeHead(201).end()
  } catch (error) {
    console.error('圖鑑篩選事件寫入失敗', error)
    response.writeHead(503).end()
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`圖鑑分析 API 已啟動 http://127.0.0.1:${port}`)
})
