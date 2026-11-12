# API 規格（Phase 1）

統一格式：

### 成功

```json
{
  "success": true,
  "data": {}
}
```

### 失敗

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "繁體中文說明"
  }
}
```

開發期可帶標頭：`X-Demo-Role: user` 或 `admin`。

---

## 已實作

### `GET /api/health`

健康檢查。

**回應 `data` 範例**

```json
{
  "status": "ok",
  "service": "yuto-aikatsu-api",
  "phase": 1,
  "message": "Workers API 運作中（目前使用 Mock Data）",
  "timestamp": "2026-11-12T12:00:00.000Z"
}
```

### `GET /api/draw-batches`

取得代抽批次列表。

| Query | 說明 |
|---|---|
| `open_only=true` | 只回傳 `status === "Open"` 的批次 |

**回應 `data`**

```json
{
  "batches": [
    {
      "id": "B001",
      "name": "第 1 彈｜星光收藏",
      "series_number": 1,
      "unit_draw_count": 10,
      "unit_price": 300,
      "status": "Open",
      "order_open_at": "2026-10-01T00:00:00+08:00",
      "order_close_at": "2026-10-31T23:59:59+08:00",
      "exchange_open_at": "2026-10-16T10:00:00+08:00",
      "exchange_close_at": "2026-10-25T23:59:59+08:00",
      "description": "每 10 抽 NT$300 · 示範開放批次"
    }
  ]
}
```

---

## 規劃中（草案，尚未實作）

```text
GET    /api/me
POST   /api/order-applications
GET    /api/me/order-applications
GET    /api/admin/order-applications
POST   /api/admin/order-applications/:id/approve
POST   /api/admin/order-applications/:id/reject
GET    /api/me/orders
GET    /api/admin/orders
POST   /api/admin/orders
GET    /api/card-series
GET    /api/catalog
POST   /api/admin/catalog
GET    /api/me/cards
POST   /api/admin/draw-results
POST   /api/admin/draw-results/:id/publish
GET    /api/exchange-posts
POST   /api/exchange-posts
GET    /api/exchange-requests
POST   /api/exchange-requests
GET    /api/admin/exchange-requests
GET    /api/admin/shipping/available-cards
POST   /api/admin/shipments
POST   /api/admin/shipments/:id/cancel
GET    /api/admin/dashboard/stats
```

新增端點時請：

1. 更新本文件
2. 將 Request／Response 型別放入 `shared/`
3. 前端只透過 `services/api/` 呼叫
