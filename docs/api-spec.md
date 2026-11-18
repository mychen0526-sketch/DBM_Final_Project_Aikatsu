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

### `POST /api/auth/register`

不需登入，JSON body：

```json
{
  "username": "new_member",
  "password": "a-long-password-2026",
  "name": "王小明",
  "nickname": "星光收藏家",
  "phone": "0912345678"
}
```

帳號正規化為小寫，限 3–32 個英文、數字或底線；密碼限 12–128 字元。
本名／暱稱 trim 後限 1–100 字元；電話限 8–15 碼數字，可加前置 +。
成功回傳 201：`data: { "approval_status": "Pending" }`，不建立 session。
會員固定為 User / Pending / Active；LINE 識別碼暫為 NULL。
重複帳號、暱稱或電話回傳 409；格式不符回傳 400。
會員與密碼資料在同一個 Transaction 建立，失敗不留下半筆會員。

### `GET /api/admin/registrations`

需有效管理員 session。回傳 `data.members`，包含待審核一般會員的
`id`、`username`、`name`、`nickname`、`phone`，不回傳密碼雜湊。

### `GET /api/admin/members/stats`

需管理員登入。回傳 `data.total_members`（包含管理員與所有審核狀態）與
`data.pending_registrations`（有帳密、角色 User、審核 Pending）。
待審人數條件與會員加入審核列表相同。營運總覽使用此資料，不使用 Mock。

### `GET /api/admin/members`

需管理員登入。回傳 `data.members`，包含會員摘要、`name`、`phone`、
`username`（未設定時為 null）、`approval_status`、`account_status`。
不回傳密碼雜湊或 LINE 識別碼。

### `PATCH /api/admin/members/:id/account-status`

需管理員登入。JSON body：`{ "account_status": "Suspended" }` 或 `Active`。
僅允許操作一般會員，且現有狀態為 Active 或 Suspended。
停權與刪除該會員全部 session 在同一個 Transaction 完成。
恢復後必須重新登入，不復活舊 session。不可透過此端點變更角色或審核結果。

### `GET /api/admin/shipping/available-cards?member_id=:id`

需管理員登入。只回傳指定會員已發布抽卡結果中的卡片，且目前持有、交換狀態為 `Available`、未加入有效出貨單。

### `GET /api/admin/shipping/shipments`

需管理員登入。回傳所有狀態的出貨單及保留的卡片明細歷史。

### `POST /api/admin/shipping/shipments`

需管理員登入。建立出貨單；`member_id`、`card_instance_ids`、`international_shipping_fee` 為必填。運費是管理員確認後輸入的非負整數新台幣，交易會重新驗證會員、卡片持有權、交換鎖定及有效出貨重複。

### `POST /api/admin/shipping/shipments/:id/cancel`

需管理員登入。Body 為 `{ "cancellation_reason": "..." }`。只允許取消 Pending 出貨單，保留原明細，取消後卡片可再次分配。

### `PATCH /api/admin/shipping/shipments/:id/status`

需管理員登入。只接受 `{ "status": "Shipped" }`，記錄實際出貨時間；已出貨單不可取消。

### 管理員訂單與抽卡前置 API

`GET/POST /api/admin/orders` 查詢／建立手動訂單；`POST /api/admin/orders/:id/draw-results` 登錄抽卡並建立實體卡；`GET /api/admin/draw-results` 查詢結果；`POST /api/admin/draw-results/:id/publish` 發布結果。只有已發布結果的實體卡可出貨。

### `POST /api/admin/registrations/:id/approve`
### `POST /api/admin/registrations/:id/reject`

需有效管理員 session。僅可將 Pending 的 User 改為 Approved 或 Rejected。
成功回傳 `data: { "reviewed": true }`；不存在或已審核回傳 409。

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

### `GET /api/catalog`

取得卡面圖鑑列表，依 `catalog_id` 由小到大排序。資料來自 PostgreSQL 的
`card_catalog` JOIN `card_series`；須先設定 `DATABASE_URL` 並執行
`database/migrations/005_create_card_catalog.sql` 與 `006_catalog_sources.sql`。

共用型別：`CatalogCard`、`CatalogListResponse`（`shared/src/catalog.ts`）。
`catalog_id` 由資料庫的數字編號轉成 `C001` 這類字串；`series_number` 為系列的彈數，
對應 `card_series.series_no`。圖片網址尚未設定時為 `null`。
`card_code` 為官方卡號，`source_url` 為查核來源；未設定時均為 `null`。
匯入資料時以「系列 + 官方卡號」識別同一款式，`catalog_id` 仍為資料庫內部編號。

**回應 `data` 範例**

```json
{
  "cards": [
    {
      "catalog_id": "C005",
      "card_code": "E1-01_PR",
      "series_number": 1,
      "character_name": "星宮莓",
      "rarity": "PR",
      "outfit_name": "極光之吻",
      "part": "上衣",
      "image_url": "https://dcd.aikatsu.com/encore/images/cardlist/card/E1-01_PR.webp",
      "source_url": "https://dcd.aikatsu.com/encore/images/cardlist/card/E1-01_PR_b.webp"
    }
  ]
}
```

尚無卡面資料時回傳 `{ "cards": [] }`。

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 500 | `DB_NOT_CONFIGURED` | 未設定 `DATABASE_URL` |
| 500 | `DB_CONNECTION_ERROR` | 資料庫連線失敗 |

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
