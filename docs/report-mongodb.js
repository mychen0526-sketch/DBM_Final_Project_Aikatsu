// 期末報告第 10 題：分析容易查無卡面的圖鑑篩選組合。
// 本檔為唯讀查詢。從專案根目錄執行 npm run demo:analytics，可匯入展示事件並產生報表。
// 若已透過 npm run dev:analytics 收集事件，請用 mongosh 選取該資料庫後載入本檔。
// 以下是 catalog_filter_events 的文件範例。occurredAt 為日期，filters 為物件，resultCount 為筆數。
// { occurredAt: ISODate("2026-11-29T04:00:00Z"),
//   filters: { seriesNumber: 1, rarity: "R", attribute: "pop" }, resultCount: 0 }
// 開發模式下，使用者變更篩選且仍有至少一個條件時，前端送出所選條件與符合的卡面筆數。
// 結果為零也會記錄。首次載入、清除全部條件或僅重新渲染時，不會送出事件。

const events = db.getCollection("catalog_filter_events");
const end = new Date();
const start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

// 統計近 30 天使用至少 3 次、且曾查無結果的篩選組合。
// 依查無結果次數、比例及使用次數排序，最多列出 10 組。缺少的欄位代表未設定該條件。
const results = events.aggregate([
  { $match: { occurredAt: { $gte: start, $lt: end }, resultCount: { $gte: 0 } } },
  { $group: {
    _id: {
      seriesNumber: { $ifNull: ["$filters.seriesNumber", null] },
      character: { $ifNull: ["$filters.character", null] },
      rarity: { $ifNull: ["$filters.rarity", null] },
      clothingType: { $ifNull: ["$filters.clothingType", null] },
      attribute: { $ifNull: ["$filters.attribute", null] },
      brand: { $ifNull: ["$filters.brand", null] },
    },
    attempts: { $sum: 1 },
    zeroResults: { $sum: { $cond: [{ $eq: ["$resultCount", 0] }, 1, 0] } },
  } },
  { $match: { attempts: { $gte: 3 }, zeroResults: { $gt: 0 } } },
  { $project: {
    _id: 0,
    filters: "$_id",
    attempts: 1,
    zeroResults: 1,
    zeroResultPct: { $round: [{ $multiply: [{ $divide: ["$zeroResults", "$attempts"] }, 100] }, 1] },
  } },
  { $sort: { zeroResults: -1, zeroResultPct: -1, attempts: -1, filters: 1 } },
  { $limit: 10 },
]).toArray();

printjson(results);

// 另列集合的全期總筆數，以及近 30 天查無結果的事件數。
printjson({
  collection: "catalog_filter_events",
  documents: events.countDocuments({}),
  zeroResultEventsInWindow: events.countDocuments({ occurredAt: { $gte: start, $lt: end }, resultCount: 0 }),
});
