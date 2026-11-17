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

以 HttpOnly session cookie 驗證身分；舊 `X-Demo-*` 標頭不再生效。
所有 POST／PATCH／PUT／DELETE 需帶 `X-Requested-With: YutoApp`。

---

## 已實作

### `GET /api/me`

取得目前會員，回應 `data.member` 含 `id`（bigint 字串）、`nickname`、
`role`、`avatar_emoji`、`approval_status`、`account_status`。
不回傳電話、本名或 LINE 識別碼。

需登入；未登入／過期回傳 401，未核准或停用會員回傳 403。

### `POST /api/auth/login`

JSON body：`{ "username": "sakura", "password": "..." }`。
成功回傳 `data: { "logged_in": true }` 並設定 HttpOnly session cookie，有效期 8 小時。
角色不接受前端指定，從資料庫取得。錯誤密碼／鎖定回傳 401，停用帳號回傳 403。
帳號連續五次密碼錯誤後鎖定 15 分鐘。

### `POST /api/auth/logout`

撤銷目前 session 並清除 cookie，成功回傳 `data: { "logged_out": true }`。

### `GET /api/auth/session`

與 `/api/me` 相同，取得目前有效 session 的會員資料。

### `GET /api/health`

健康檢查。

**回應 `data` 範例**

```json
{
  "status": "ok",
  "service": "yuto-aikatsu-api",
  "phase": 1,
  "database": "configured",
  "message": "Workers API 運作中（已設定 DATABASE_URL）",
  "timestamp": "2026-11-12T12:00:00.000Z"
}
```

### `GET /api/draw-batches`

取得代抽批次列表（有 `DATABASE_URL` 時讀 Postgres，否則 Mock）。

| Query | 說明 |
|---|---|
| `open_only=true` | 只回傳「目前落在開放期間內」且未取消的批次（可下單＝開放期間） |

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
      "order_open_at": "2026-10-01T00:00:00.000Z",
      "order_close_at": "2026-10-31T15:59:59.000Z",
      "exchange_open_at": "2026-10-16T02:00:00.000Z",
      "exchange_close_at": "2026-10-25T15:59:59.000Z",
      "description": "第 1 彈｜星光收藏"
    }
  ]
}
```

### `GET /api/admin/draw-batches`

管理員取得全部批次。需已登入且資料庫角色為 `Admin`。

### `POST /api/admin/draw-batches`

新增批次。需已登入且資料庫角色為 `Admin`。

**Request body**

```json
{
  "name": "第 4 彈｜測試",
  "series_number": 4,
  "unit_draw_count": 10,
  "unit_price": 300,
  "status": "Open",
  "order_open_at": "2026-11-01T00:00:00.000Z",
  "order_close_at": "2026-11-30T23:59:59.000Z",
  "exchange_open_at": null,
  "exchange_close_at": null,
  "description": "第 4 彈｜測試"
}
```

未帶交換期間時，後端會以申請期間推預設值（DB 欄位 NOT NULL）。

### `PATCH /api/admin/draw-batches/:id`

更新批次（部分欄位）。`:id` 如 `B001`。需 admin。

### `PATCH /api/admin/draw-batches/:id/status`

只更新狀態。

```json
{ "status": "Closed" }
```

---

## 規劃中（草案，尚未實作）

```text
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
