// 展示資料取自組員於 2026-11-29 操作圖鑑時記錄的 14 筆篩選事件。
// npm run demo:analytics 會將這批事件匯入展示資料庫，並執行期末報告第 10 題的查詢。
if (db.getName() !== 'yuto_analytics_demo') {
  throw new Error('圖鑑展示資料只能匯入 yuto_analytics_demo')
}

// 原始 UTC 時間、當次篩選條件、畫面顯示的卡面筆數。
const capturedFilters = [
  ['10:47:52.295', { rarity: 'R' }, 81],
  ['10:47:59.036', { rarity: 'R', attribute: 'pop' }, 7],
  ['10:48:04.110', { rarity: 'R', attribute: 'cute' }, 34],
  ['10:48:05.480', { rarity: 'R', attribute: 'pop' }, 7],
  ['10:48:06.983', { rarity: 'R', attribute: 'cute' }, 34],
  ['10:48:11.421', { rarity: 'R', attribute: 'pop' }, 7],
  ['10:49:03.762', { seriesNumber: 1, rarity: 'R', attribute: 'pop' }, 0],
  ['10:49:32.801', { seriesNumber: 1 }, 85],
  ['10:49:35.941', { seriesNumber: 1, rarity: 'R' }, 27],
  ['10:49:38.485', { seriesNumber: 1, rarity: 'R', attribute: 'pop' }, 0],
  ['10:49:40.023', { seriesNumber: 1, rarity: 'R', attribute: 'cute' }, 16],
  ['10:49:41.940', { seriesNumber: 1, rarity: 'R', attribute: 'pop' }, 0],
  ['10:49:43.326', { seriesNumber: 1, rarity: 'R', attribute: 'cute' }, 16],
  ['10:49:44.619', { seriesNumber: 1, rarity: 'R', attribute: 'pop' }, 0],
]

const captureDate = '2026-11-29'
const lastCapture = Date.parse(captureDate + 'T' + capturedFilters.at(-1)[0] + 'Z')
// 原始時間保留在 sourceOccurredAt。展示用的 occurredAt 等量平移，使最後一筆落在執行前一分鐘。
// 事件順序與時間間隔維持相同，讓近 30 天的查詢可重現這批紀錄。
const timeShift = Date.now() - 60_000 - lastCapture
const events = db.getCollection('catalog_filter_events')

const writes = capturedFilters.map(([time, filters, resultCount], index) => {
  const _id = 'catalog-filter-demo-' + captureDate + '-' + (index + 1)
  const sourceOccurredAt = new Date(captureDate + 'T' + time + 'Z')
  return {
    replaceOne: {
      filter: { _id },
      replacement: {
        _id,
        sourceOccurredAt,
        occurredAt: new Date(sourceOccurredAt.getTime() + timeShift),
        filters,
        resultCount,
      },
      upsert: true,
    },
  }
})

events.bulkWrite(writes)
print('已匯入 ' + capturedFilters.length + ' 筆圖鑑操作至 ' + db.getName())
