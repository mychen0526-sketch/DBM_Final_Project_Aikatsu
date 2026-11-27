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
角色不接受前端指定，從資料庫取得。帳號或密碼錯誤回傳 401，未通過審核或停用帳號回傳 403。

### `POST /api/auth/register`

不需登入，JSON body：

```json
{
  "username": "new_member",
  "password": "a-long-password-2026",
  "name": "王小明",
  "nickname": "星光收藏家",
  "phone": "0912345678",
  "contact_url": "https://facebook.com/example"
}
```

帳號正規化為小寫，限 3–32 個英文、數字或底線；密碼限 8–128 字元。
本名／暱稱 trim 後限 1–100 字元；手機須為 09 開頭的 10 碼數字。註冊遭拒後，手機、暱稱與帳號可再次使用。
`contact_url` 可省略。有填時接受 http／https 網址，沒有協定會補上 `https://`，最多 500 字元，寫入 `members.contact_url`。
成功回傳 201：`data: { "approval_status": "Pending" }`，不建立 session。
會員固定為 User / Pending / Active；LINE 識別碼暫為 NULL。
重複帳號、暱稱或電話回傳 409；格式不符回傳 400。
會員與密碼資料在同一個 Transaction 建立，失敗不留下半筆會員。

### `GET /api/admin/registrations`

需有效管理員 session。回傳 `data.members`，包含待審核一般會員的
`id`、`username`、`name`、`nickname`、`phone`、`contact_url`，不回傳密碼雜湊。
`contact_url` 沒有填寫時為 null。

### `GET /api/admin/members/stats`

需管理員登入。回傳 `data.total_members`（包含管理員與所有審核狀態）與
`data.pending_registrations`（有帳密、角色 User、審核 Pending）。
待審人數條件與會員加入審核列表相同。營運總覽使用此資料，不使用 Mock。

### `GET /api/admin/members`

需管理員登入。回傳 `data.members`，包含會員摘要、`name`、`phone`、`contact_url`、
`username`（未設定時為 null）、`approval_status`、`account_status`。
不回傳密碼雜湊或 LINE 識別碼。`contact_url` 只出現在會員自己的 session 與管理員名單。

### `PATCH /api/admin/members/:id/account-status`

需管理員登入。JSON body：`{ "account_status": "Suspended" }` 或 `Active`。
僅允許操作一般會員，且現有狀態為 Active 或 Suspended。
停權與刪除該會員全部 session 在同一個 Transaction 完成。
恢復後必須重新登入，不復活舊 session。不可透過此端點變更角色或審核結果。

### `GET /api/admin/shipping/available-cards?member_id=:id`

需管理員登入。只回傳指定會員目前持有、已發布抽卡結果中的卡片。可出貨卡片的交換狀態為 `Available` 或 `Exchanged`，且尚未加入有效出貨單。每張含 `image_url`，沒有圖片時為 `null`。

### `GET /api/admin/dashboard`

需管理員登入。回傳 `total_members`、`pending_registrations`、`total_orders`、`pending_payment_review`、`pending_exchange_review`、`incomplete_orders`、`pending_shipments`，以及最近 10 筆訂單的 `recent_orders`。
待審付款計入已有匯款回報的 `Pending` 申請。抽卡進度只計入已發布結果。待出貨單計入 `Pending` 出貨單。
待審交換只計入雙方已確認且等待管理員審查的 `Pending_Admin` 申請。

### `GET /api/admin/shipping/settings`、`PATCH /api/admin/shipping/settings`

需管理員登入。查詢或儲存共用的 `fee_per_card`，以非負整數新台幣表示。修改費率後，出貨頁重新載入時會使用新費率試算，已建立的出貨單保留原運費。

### `GET /api/admin/settings`、`PATCH /api/admin/settings`

需管理員登入。讀寫全站唯一一列系統設定：`bank`、`bank_code`、`account`、`recipient`、`reply_hours`。
文字欄位去空白後不可空白，長度上限分別為 50、20、40、50。`reply_hours` 為 1 到 720 的整數小時。
會員代抽下單會顯示這組收款帳戶。新的交換申請、對方回覆與重新協商會用目前的 `reply_hours` 計算截止時間；已存在的申請不改期。

### `GET /api/site-settings`

需已通過審核的登入會員。回傳與管理員設定相同的收款帳戶與 `reply_hours`，不含其他管理資料。

### `GET /api/me/shipments`

需登入。依 session 中的會員編號回傳自己的 `data.shipments`，由新到舊排序。
每筆含狀態、建立與出貨／取消時間、取消原因、實際國際運費及卡片明細。包含已取消紀錄，無資料時回傳空陣列。

### `GET /api/admin/shipping/shipments`

需管理員登入。回傳所有狀態的出貨單及保留的卡片明細歷史。

### `POST /api/admin/shipping/shipments`

需管理員登入。建立出貨單需提供 `member_id`、`card_instance_ids`、`expected_fee_per_card`。
後端在交易中驗證會員、卡片持有權、交換鎖定及有效出貨重複，再以資料庫的每張費率乘以卡片張數，儲存國際運費。
如果目前費率與 `expected_fee_per_card` 不同，回傳 `409 SHIPPING_FEE_CHANGED`，需重新確認試算後送出。

### `POST /api/admin/shipping/shipments/:id/cancel`

需管理員登入。Body 為 `{ "cancellation_reason": "..." }`。可取消待出貨或已出貨的單據，保留原明細及出貨時間，取消後卡片可再次分配。

### `PATCH /api/admin/shipping/shipments/:id/status`

需管理員登入。只接受 `{ "status": "Shipped" }`，只允許將待出貨單標記為已出貨，並記錄實際出貨時間。

### 管理員訂單與抽卡前置 API

`GET/POST /api/admin/orders` 查詢／建立手動訂單；`POST /api/admin/draw-results` 儲存草稿；`GET /api/admin/draw-results` 查詢結果；`POST /api/admin/draw-results/:id/publish` 發布結果。只有已發布結果的實體卡可出貨。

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
| `open_only=true` | 只回傳目前可下單的批次。未加這個參數時，仍會列出尚未開始與已截止的批次。已取消的批次一律不回傳。 |

**回應 `data`**

```json
{
  "batches": [
    {
      "id": "B001",
      "name": "2012第一彈第一次",
      "series_id": "S001",
      "series_number": 1,
      "unit_draw_count": 10,
      "unit_price": 300,
      "status": "Open",
      "order_open_at": "2026-10-01T00:00:00.000Z",
      "order_close_at": "2026-10-31T15:59:59.000Z",
      "exchange_open_at": "2026-10-16T02:00:00.000Z",
      "exchange_close_at": "2026-10-25T15:59:59.000Z",
      "description": "初代アイカツ！｜2012 第1彈"
    }
  ]
}
```

`name` 是這一輪代抽的名字。`series_id` 指向已存在的 `card_series`，`description` 是該系列名稱，不是批次說明。建立或修改批次不會改系列名稱，也不會新建系列。

### `GET /api/card-series`

公開查詢所有卡片系列，依彈數數值排序；包含停用與尚未匯入卡面的系列。
資料來自 `card_series` LEFT JOIN `card_catalog`，需設定 `DATABASE_URL` 並執行 migration 001、005。
共用型別：`CardSeries`、`CardSeriesListResponse`（`shared/src/card-series.ts`）。

```json
{
  "series": [
    {
      "id": "S001",
      "series_number": 1,
      "is_active": true,
      "description": "第 1 彈｜星光收藏",
      "card_count": 85
    }
  ]
}
```

`id` 為資料庫系列編號加上 S 前綴，`series_number` 對應 `series_no` 的數值。
`card_count` 計算圖鑑款式數，不是會員持有張數；沒有卡面時為 0。
`is_active` 不代表目前可下單，代抽開放期間仍以 `/api/draw-batches` 為準。
尚無系列時回傳 `{ "series": [] }`；未設定 DB 回傳 500 `DB_NOT_CONFIGURED`，連線失敗為 `DB_CONNECTION_ERROR`。

### `GET /api/catalog`

取得卡面圖鑑列表，依系列編號、官方卡號排序，無官方卡號的卡面以內部編號排序。資料來自 PostgreSQL 的
`card_catalog` JOIN `card_series`；須先設定 `DATABASE_URL` 並執行
`database/migrations/005_create_card_catalog.sql`、`006_catalog_sources.sql`
與 `014_catalog_attribute.sql`、`015_catalog_brand.sql`。

共用型別：`CatalogCard`、`CatalogListResponse`、`CardAttribute`（`shared/src/catalog.ts`）。
`catalog_id` 由資料庫的數字編號轉成 `C001` 這類字串；`series_number` 為系列的彈數，
對應 `card_series.series_no`。圖片網址尚未設定時為 `null`。
`card_code` 為官方卡號，`source_url` 為查核來源；未設定時均為 `null`。
`attribute` 為 `cute` / `cool` / `sexy` / `pop`；尚未回填時為 `null`。
`brand` 為品牌名稱，NOT NULL；沒有官方品牌時為「無品牌」。
匯入資料時以「系列 + 官方卡號」識別同一款式，`catalog_id` 仍為資料庫內部編號。
圖鑑、收藏與抽卡畫面以 `card_code` 作為使用者看到的卡號；內部關聯不變。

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
      "attribute": "cute",
      "brand": "Angely Sugar",
      "image_url": "https://dcd.aikatsu.com/encore/images/cardlist/card/E1-01_PR.webp",
      "source_url": "https://dcd.aikatsu.com/encore/images/cardlist/card/E1-01_PR_b.webp"
    }
  ]
}
```

尚無卡面資料時回傳 `{ "cards": [] }`。

### `PATCH /api/admin/catalog/:id`

臨時卡面校正。需已登入且資料庫角色為 `Admin`。`:id` 為 `C001` 這類圖鑑編號。
只更新顯示用欄位，不改官方卡號、圖片與來源網址。`attribute` 可為 `null`。
`brand` 不可空白；沒有官方品牌時請寫「無品牌」。`series_number` 必須是已存在的彈數。

**Request body**

```json
{
  "series_number": 1,
  "character_name": "星宮莓",
  "rarity": "PR",
  "outfit_name": "極光之吻",
  "part": "上衣",
  "attribute": "cute",
  "brand": "Angely Sugar"
}
```

成功時 `data.card` 為更新後的 `CatalogCard`。

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | 欄位、彈數或屬性不正確 |
| 401／403 | `LOGIN_REQUIRED`／`FORBIDDEN` | 未登入或非管理員 |
| 404 | `NOT_FOUND` | 找不到卡面 |
| 409 | `CATALOG_CONFLICT` | 目標彈數已有相同官方卡號 |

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
  "name": "2012第一彈第一次",
  "series_id": "S002",
  "series_number": 2,
  "unit_draw_count": 10,
  "unit_price": 300,
  "status": "Open",
  "order_open_at": "2026-11-01T00:00:00.000Z",
  "order_close_at": "2026-11-30T23:59:59.000Z",
  "exchange_open_at": null,
  "exchange_close_at": null
}
```

`series_id` 與 `series_number` 至少要有一個，而且必須對到已經存在的系列。有 `series_id` 時以它為準。找不到系列回 400。若改帶 `new_series_name`，後端會新建一個尚未匯入卡面的系列，名稱用這個欄位，彈數自動接在現有最大值之後，批次指向該系列。空白名稱不會建系列。`description` 若有送出也不會改到既有系列。

管理畫面新增批次時必填交換開始與截止。API 若沒帶 `exchange_open_at`，開始時間會沿用可下單開始；沒帶 `exchange_close_at` 時，結束時間沿用可下單截止，若可下單截止也沒有，則為開始時間加 14 天。這兩個欄位在資料庫不可為空。

### `PATCH /api/admin/draw-batches/:id`

更新批次（部分欄位）。`:id` 如 `B001`。需 admin。

### `PATCH /api/admin/draw-batches/:id/status`

只更新狀態。

```json
{ "status": "Cancelled" }
```

`Cancelled` 會取消批次。傳其他狀態時不會照字面寫入，而是依可下單期間重新推導，因此已取消的批次可以這樣恢復。

---

## 代抽申請（已實作）

須先執行 `database/migrations/007_order_applications.sql`。以下端點都需要有效會員 session。
目前只建立待審申請與匯款回報，不會自動核准、扣款或建立正式訂單。

### `POST /api/order-applications`

```json
{
  "submission_key": "3c3b975d-0b80-4c14-8fe6-968ec3fe5bdd",
  "batch_id": "B001",
  "units": 2,
  "transfer_last_five": "00123",
  "transfer_amount": 600,
  "transfer_at": "2026-11-18T12:00:00+08:00"
}
```

`units` 為 1～10 的整數；後端鎖定批次並確認開放期間、非取消，再依當時的
`unit_draw_cnt * units` 計算抽數，`unit_price * units` 計算應付金額。
會員從 session 取得；請求中的會員、狀態、單價、抽數或總額不作為可信資料。
後五碼保留開頭的零，匯款金額為非負整數（零元批次也可回報），
匯款時間須含時區，不可超過目前時間五分鐘。回報金額不同於應付金額時仍為 Pending，交由後續審核核對。
Body 上限 4 KiB。

申請與付款在同一 Transaction 建立；任何一步失敗都回滾。
`submission_key` 為 UUID v4，同一會員同一份資料重試須沿用相同識別碼；
並行重試也只建立一次。識別碼相同但內容不同回傳 409。
已有申請後，不允許管理員修改該批次每單位抽數；改價不影響已保存的單價快照及應付金額。

成功回傳 201（重試成功也回傳 201），`data.application`：

```json
{
  "id": "APP001",
  "payment_id": "1",
  "batch_id": "B001",
  "batch_name": "第 1 彈｜星光收藏",
  "draw_count": 20,
  "unit_draw_count": 10,
  "unit_price_snapshot": 300,
  "amount": 600,
  "actual_amount": 600,
  "transfer_last_five": "00123",
  "transfer_at": "2026-11-18T04:00:00.000Z",
  "status": "Pending",
  "applied_at": "2026-11-18T04:05:00.000Z",
  "rejection_reason": null
}
```

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | JSON、欄位、整數範圍或時間無效 |
| 401／403 | `LOGIN_REQUIRED`／`MEMBER_UNAVAILABLE` | 未登入，或會員未核准／已停用 |
| 404 | `BATCH_NOT_FOUND` | 批次不存在 |
| 409 | `BATCH_NOT_OPEN` | 尚未開始、已截止或已取消 |
| 409 | `SUBMISSION_CONFLICT` | 相同送出識別碼卻使用不同內容 |

### `GET /api/me/order-applications`

回傳 `data.applications` 陣列，欄位同上，依送出時間及申請編號由新到舊排序。
SQL 固定限制為登入會員自己的申請，不接受用 query 指定另一位會員。
無申請時回傳空陣列；查詢失敗仍回傳錯誤，前端顯示重試狀態。
有多筆匯款時，`payments` 由舊到新列出每一筆；`actual_amount` 是全部匯款金額的合計。
`payment_id`、`transfer_last_five`、`transfer_at` 仍是最後一筆，用來避免審核或再回報時用到過期資料。

### `POST /api/order-applications/:id/payment-corrections`

須先執行 migration 011。需有效會員 session，且申請屬於目前會員。
僅可補正 `Revision_Required` 申請；不可變更批次、抽數、原始單價快照與應付金額。

```json
{
  "submission_key": "b990b714-730f-47ac-88e7-7652481ea068",
  "payment_id": "1",
  "transfer_last_five": "00012",
  "transfer_amount": 600,
  "transfer_at": "2026-11-19T04:00:00.000Z"
}
```

UUID、後五碼、金額與匯款時間沿用新申請的驗證規則；body 上限 4 KiB。
`payment_id` 必須是目前最後一筆回報。批次已截止仍可補正，已取消則拒絕。
在同一 Transaction 鎖定申請、新增一筆匯款（不修改舊回報），再將狀態改回 Pending，清除目前補正提示與審核欄位。
舊匯款、補正說明、管理員與時間都留在原本那一筆；新的一筆是另一次實際匯款。回報合計只供對帳參考，不決定能否核准。

成功回傳 200：`{ "application": { /* 最新會員申請欄位 */ }, "already_submitted": false }`。
同一申請＋UUID＋相同內容重試只建立一次，回傳 `already_submitted: true` 及目前申請資料；
即使後來再次被要求補正、核准或拒絕，舊重試都不會重設狀態。

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | 欄位、編號、日期或格式無效 |
| 401／403 | `LOGIN_REQUIRED`／`MEMBER_UNAVAILABLE` | 未登入或會員不可操作 |
| 404 | `APPLICATION_NOT_FOUND` | 申請不存在或不是自己的申請 |
| 409 | `APPLICATION_NOT_REVISION_REQUIRED` | 目前狀態不是待補正 |
| 409 | `PAYMENT_CHANGED` | 回報編號已過時，須重新整理 |
| 409 | `BATCH_CANCELLED` | 批次已取消 |
| 409 | `SUBMISSION_CONFLICT` | 同一補正 UUID 使用不同內容 |

## 代抽審核與正式訂單（已實作）

須先依序執行 migration 007、008。所有管理員端點皆使用 `requireAdmin`，從 session 驗證身分。
不接受 body 指定管理員、會員、訂單金額或核准後的訂單狀態。

### `GET /api/admin/order-applications`

回傳所有申請的 `data.applications`，依送出時間與編號由新到舊排序。
每筆包含會員端申請欄位，另加 `member_id`、`member_nickname`、`member_approval_status`、
`member_account_status`、`payment_id`（目前最後一筆回報的 bigint 字串）、
`reviewed_by_admin_id`、`reviewed_at`（未審核為 null）。
前端以狀態篩選待審及歷史紀錄；不回傳密碼、電話或 LINE 資料。

### `POST /api/admin/order-applications/:id/approve`
### `POST /api/admin/order-applications/:id/reject`
### `POST /api/admin/order-applications/:id/request-revision`

`:id` 為 `APP001` 這類申請編號。核准 body：`{ "payment_id": "1" }`。
拒絕與請會員補正 body：`{ "payment_id": "1", "reason": "匯款金額不符，請重新確認" }`；原因 trim 後為 1～500 字。
請會員補正另需 migration 011，將狀態改為 `Revision_Required`，保存目前提示與被要求補正的回報稽核資料，不建立訂單。
Body 上限 4 KiB。付款編號必須與目前最後一筆回報相同，防止審核舊資料。

只允許審核 Pending 申請。核准時確認會員為 Approved / Active、批次未取消。
回報合計與應付不同仍可核准，訂單金額沿用申請當時的單價快照，不採用會員回報金額。
訂購期間截止後仍可審核之前送出的申請。
總額依申請的 `draw_cnt / 批次單位抽數 * unit_price_snapshot` 計算，
採申請當時單價，避免批次後續改價影響舊申請。

在同一 Transaction 鎖定申請，建立一筆 Pending_Draw 正式訂單，並保存核准時間、
最近管理員回覆時間與實際審核管理員。拒絕只更新狀態、原因與審核時間，不建立訂單。
申請列鎖與 `orders.application_id` Unique 約束防止重複建單；任何一步失敗都回滾。
並行審核只有一個成功，其他請求回傳 409。回應未確認時，前端應重新整理列表查核結果。

成功回傳 200：

```json
{
  "application_id": "APP001",
  "status": "Approved",
  "order_id": "O001"
}
```

拒絕時 `status` 為 `Rejected`，請會員補正為 `Revision_Required`，兩者 `order_id` 均為 null。

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | JSON、申請／付款編號或拒絕原因無效 |
| 401／403 | `LOGIN_REQUIRED`／`FORBIDDEN` | 未登入或非管理員 |
| 404 | `APPLICATION_NOT_FOUND` | 申請不存在 |
| 409 | `APPLICATION_REVIEWED` | 已審核或目前狀態不允許審核 |
| 409 | `PAYMENT_CHANGED` | 付款回報已更新，須重新整理 |
| 409 | `MEMBER_UNAVAILABLE`／`BATCH_CANCELLED` | 會員已停用／未核准，或批次已取消 |
| 409 | `INVALID_APPLICATION` | 申請抽數或計價資料不一致 |

### `GET /api/me/orders`

需有效會員 session，SQL 限制為該會員自己的訂單，不接受 query 指定另一位會員。
回傳 `data.orders`，依建立時間與編號由新到舊排序；空集合為 `[]`，失敗回傳錯誤。
每筆包含 `id`（O001）、`batch_id`、`batch_name`、`series_number`、`draw_count`、`drawn_count`、
`total_price`、`unit_price_snapshot`、`status`、`created_at`、
`source_application_id`（APP001 或 null）與 `results`。
`drawn_count` 與 `results` 只統計已發布的實體卡，不回傳草稿或草稿占用張數。
結果包含 `id`、`drawn_at`、`published: true` 及以實體卡聚合的 `items`（catalog_id、card_code、catalog_name、image_url、quantity）。
共用型別見 `shared/src/orders.ts`。

### `GET /api/admin/orders`

需有效管理員 session，回傳 `data.orders`；欄位同會員端，另加 `member_id`、`member_nickname`、`recorded_count`、`created_by_admin_id`。
`recorded_count` 包含草稿及已發布的總登錄張數，剩餘可登錄張數為 `draw_count - recorded_count`。
手動訂單的 `created_by_admin_id` 為建單管理員，舊資料及會員申請訂單可為 null；此欄不回傳會員端。

### `POST /api/admin/orders`

需有效管理員 session 與 migration 010。Body 上限 4 KiB：

```json
{
  "submission_key": "8f558c48-6a67-419c-9c8c-bdc636607a2d",
  "member_id": "1",
  "batch_id": "B001",
  "draw_count": 15,
  "expected_unit_price": 333,
  "expected_unit_draw_count": 10
}
```

會員須 Approved / Active；批次不可 Cancelled，但可補登已截止或其他非取消批次。
抽數為 1～2,147,483,647 的整數。後端鎖定批次與會員，以實際批次單價按抽數比例計算，
非負金額四捨五入至整數元，總額不得超過 PostgreSQL integer。
例如每 10 抽 333 元，15 抽為 500 元。使用 BigInt 計算避免大數乘法失真。
前端的 expected 欄位僅檢查確認過的報價是否已更新，不作為實際收費資料來源。

建立 Pending_Draw 正式訂單，application_id 為 null，保存單價、總額與實際登入管理員；不建立申請或付款回報。
建立時間為伺服器目前時間；目前不支援自訂歷史單價或回填建立日期。
不採用 body 指定的總額、快照、狀態、來源申請或管理員身分。
同一管理員同一 UUID v4 與相同內容重試，回傳原訂單；不同內容回傳 409。
核對與插入在同一交易，序列化相同 UUID，避免並行重複建單。

新訂單回傳 201 的 `data: { order, already_created: false }`；重試既有訂單回傳 200，already_created 為 true。
order 欄位同管理員查詢。會員查詢仍只回傳自己的訂單，不含管理員稽核欄位與送出識別碼。

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 400 | `VALIDATION_ERROR` | JSON、識別碼、整數欄位或金額範圍無效 |
| 401／403 | `LOGIN_REQUIRED`／`FORBIDDEN` | 未登入或非管理員 |
| 404 | `MEMBER_NOT_FOUND`／`BATCH_NOT_FOUND` | 會員或批次不存在 |
| 409 | `MEMBER_UNAVAILABLE`／`BATCH_CANCELLED` | 會員無效或批次已取消 |
| 409 | `BATCH_PRICE_CHANGED` | 單價或單位抽數已更新，需重讀價格後確認 |
| 409 | `SUBMISSION_CONFLICT` | 同識別碼卻有不同建單內容 |

## 抽卡草稿、發布與收藏（已實作）

先執行 migration 009。管理員寫入端點使用 `requireAdmin`，Body 上限 64 KiB；
草稿、發布、刪除皆鎖定同一訂單，避免並行超抽或重複建立實體卡。

### `POST /api/admin/draw-results`

建立未發布草稿，回傳 201 的 `data.result`。範例：

```json
{
  "submission_key": "a38580b4-1cbf-43d6-b053-2f434ac609cb",
  "order_id": "O001",
  "drawn_at": "2026-11-18T12:00:00+08:00",
  "items": [{ "catalog_id": "C005", "quantity": 2 }]
}
```

時間須含時區且不晚於目前時間五分鐘。數量為正整數，單筆總數最多 1,000 張，
相同卡面先合併。所有卡面須屬於訂單批次系列；總張數不能超過含草稿占用後的剩餘抽數。
同一管理員同一 UUID v4 重試回傳既有結果；同識別碼改內容回傳 409。
新草稿不建立實體卡，不更新會員的抽卡進度；草稿暫存 JSONB，不另建 DRAW_RESULT_ITEMS。

### `GET /api/admin/draw-results`

回傳 `data.results` 陣列，包含 Draft 與 Published，依結果編號由新到舊排序。
每筆有 `id`（DR001）、`order_id`、`member_id`、`member_nickname`、`batch_name`、
`drawn_at`、`published_at`、`status`、`card_count`、`items`。
items 欄位為 catalog_id、card_code、catalog_name、image_url、quantity；card_code 為官方卡號，未設定時為 null，沒有圖片時 image_url 為 null。
草稿讀暫存明細並 JOIN 圖鑑取得卡號，已發布結果由 CARD_INSTANCES 聚合。

### `POST /api/admin/draw-results/:id/publish`

發布指定草稿（不需 body），在單一交易中再驗證內容與系列、建立 N 張獨立實體卡、
更新結果為 Published 並清除草稿內容，再更新訂單 Drawing／Completed。
每張新卡的 original_owner_id、current_owner_id 都是訂單會員，exchange_status 為 Available。
任何一步失敗都回滾，重複發布不重建卡片。

回傳 `data: { result_id, order_id, published: true, created_cards, already_published }`。
再次發布同一結果時 created_cards 為 0、already_published 為 true。

### `DELETE /api/admin/draw-results/:id`

僅可刪除 Draft，回傳 `data: { deleted: true }`，並釋出占用抽數；Published 不可刪除。

### `GET /api/me/cards`

需有效會員 session，只查詢 current_owner_id 為當前會員且結果已發布的實體卡。
可帶 `exchange_status=Available|Locked|Exchanged`；其他值回傳 400。不接受 query 指定會員身分。
回傳 `data.cards`，依取得時間與實體卡編號由新到舊排序。
每張包含 `id`（I001）、`catalog_id`、`card_code`、`result_id`、`name`、`character_name`、
`rarity`、`part`、`attribute`（cute/cool/sexy/pop，可 null）、`brand`（NOT NULL，無官方品牌為「無品牌」）、`image_url`、
`series_number`、`series_description`、`batch_id`、`batch_name`、
`exchange_status`、`shipped`、`in_active_shipment`、`original_owner_id`、`current_owner_id`、`acquired_at`。
`shipped` 為 true 代表這張卡有一筆已出貨的出貨單；待出貨與已取消不算。
`in_active_shipment` 表示該實體卡已列入待出貨或已出貨的有效出貨單；取消出貨後為 false。收藏仍保留這些卡，交換貼文的想出選單排除它們。
狀態 Available 並不取代交換 API 的原始所有權、出貨與期間檢查。
共用型別見 `shared/src/draw-results.ts`。

| HTTP | 錯誤碼 | 說明 |
|---|---|---|
| 400 | `VALIDATION_ERROR`／`CATALOG_NOT_FOUND` | 輸入、時間、狀態或卡面編號不正確 |
| 401／403 | `LOGIN_REQUIRED`／`FORBIDDEN` | 未登入或非管理員 |
| 404 | `ORDER_NOT_FOUND`／`RESULT_NOT_FOUND` | 訂單或結果不存在 |
| 409 | `SUBMISSION_CONFLICT` | 相同送出識別碼卻有不同內容 |
| 409 | `SERIES_MISMATCH` | 卡面不屬於訂單系列 |
| 409 | `DRAW_LIMIT_EXCEEDED` | 超過剩餘抽數 |
| 409 | `INVALID_DRAFT` | 草稿內容或張數不一致 |
| 409 | `RESULT_PUBLISHED` | 已發布結果不能刪除 |

照片資料表已預留，R2 上傳端點尚未實作。

## 交換貼文（已實作）

需有效會員 session，且審核 Approved／帳號 Active。只公開暱稱與會員 ID，不公開本名或電話。
公開貼文是交換意願，可以不選卡，只寫標題與說明。有選卡時使用「卡面」ID，不指定實體卡；想出需為自己的原始持有、已發布且 Available 卡片，數量不得超過可提供張數；不鎖卡、不建立交換申請。
選到的卡片只是供給與需求的說明，不代表只能交換這些卡。實際交換時須另行驗證持有、原始抽得、出貨與交換窗口資格。

### `GET /api/exchange-posts`

| Query | 說明 |
|---|---|
| `q` | 搜尋標題、說明、暱稱、角色、服裝或官方卡號；最多 100 字元 |
| `series` | 彈數，任一想出／想求項目符合即納入 |
| `mine=true` | 只看 session 會員自己的貼文 |
| `limit` | 預設 20，限 1–50 |
| `offset` | 預設 0，限 0–100000 |

依建立時間與貼文 ID 新到舊排序。回應 `data: { posts: ExchangePost[], has_more: boolean }`。
停權或未核准作者的貼文不公開。前端提供搜尋、系列與我的貼文篩選、上一頁／下一頁。

### `GET /api/exchange-posts/stats`

需會員登入。回傳 `data: { public_posts: number, my_posts: number }`。
只計算作者為 Active / Approved 的公開貼文；my_posts 由 session 決定，不受列表搜尋／分頁影響。

### `GET /api/exchange-posts/:id`

回傳 `data: { post: ExchangePost }`。貼文 ID 使用 bigint 十進位字串。
不存在或作者已停用時回傳 404。

### `POST /api/exchange-posts`

```json
{
  "title": "想交換星宮莓的卡面",
  "description": "同系列款式優先，歡迎討論。",
  "contact_mode": "link",
  "contact_url": "https://facebook.com/example",
  "offer": [{ "catalog_id": "C001", "quantity": 2 }],
  "want": [{ "catalog_id": "C002", "quantity": 1 }]
}
```

標題 trim 後為 1–200 字元，說明最多 1000 字元（可省略）。
`contact_mode` 必填：`link` 公開這則貼文的聯絡連結，`comment` 顯示「請留言」，`request` 顯示「請直接發起交換申請」。
`link` 時 `contact_url` 必填，規則與註冊相同；成功後同時更新會員自己的預設聯絡連結。另外兩種模式不保存、也不回傳連結。
`comment` 會在貼文顯示「請留言」，會員可在貼文詳情留下討論，見下方貼文留言。
想出／想求可以是空陣列，最多各 20 種卡面，每種數量為 1–999 整數，同一側不能重複同一卡面。
`catalog_id` 使用圖鑑 API 的 `C001` 格式，卡面必須存在。想出數量不得超過 session 會員目前原始持有、已發布、Available 且未列入有效出貨單的張數；待出貨、已出貨不計入，已取消的出貨單不影響可提供張數。不足回傳 409 `OFFER_UNAVAILABLE`，新增與編輯都會重新檢查。
作者一律取自 session，忽略 body 的 member_id。
成功回傳 201：`data: { post: ExchangePost }`。

### `PATCH /api/exchange-posts/:id`

作者限定，非作者（含其他管理員）回傳 403。提交與 POST 相同的完整表單，
必填 title、offer、want；offer 與 want 可以是空陣列。更新時以提交內容取代原明細，不提供增量修改。
更新主表與替換所有明細在同一 Transaction，失敗完整回滾；保留 created_at，更新 updated_at。

### `DELETE /api/exchange-posts/:id`

作者限定。成功回傳 `data: { deleted: true }`，並連帶刪除貼文明細。
不修改實體卡或其他交易紀錄。正式交換申請以 source_post_title 保存標題快照，貼文刪除後 source_post_id 設為 NULL，歷史不受影響。

`ExchangePost` 欄位：id、member_id、member_nickname、title、description、contact_mode、contact_url、created_at、updated_at、offer、want、comment_count。
`contact_url` 只有 `contact_mode` 為 `link` 時是網址，否則為 null。
每個 offer／want 項目含 catalog_id、quantity 與完整 `card: CatalogCard`，格式見 `shared/src/exchange-post.ts`。
錯誤：400（格式／卡面不存在）、401（未登入）、403（帳號停用／非作者）、404（貼文不存在）。
寫入需帶 `X-Requested-With: YutoApp`，沿用全站來源與 session 驗證。

### 貼文留言

`GET /api/exchange-posts/:id/comments` 回傳 `{ comments, comment_count }`，由舊到新，最多 200 則。
`POST` 同一路徑，JSON `{ "body": "想再確認比例" }`，trim 後 1–1000 字，成功 201：`{ comment, comment_count }`。
`DELETE /api/exchange-posts/:id/comments/:commentId` 僅留言者本人或貼文作者可刪，成功 `{ deleted: true, comment_count }`。
貼文不存在或作者已停用回傳 404。其他人刪除回傳 403。留言不鎖卡、不建立交換申請；刪除貼文時一併刪除留言。

## 交換申請（已實作）

需有效會員 session。參與者必須為 Approved / Active 的 User；會員只能存取自己參與的申請，
不接受前端指定發起人。非當事人讀取／操作回傳 404；管理員端另驗證 Admin。
ID 為 bigint 十進位字串，實體卡使用 `/api/me/cards` 的 `I001` 格式。

### 查詢與選卡

| 方法 | 路徑 | 功能 |
|---|---|---|
| GET | `/api/exchange-requests` | 我的申請；scope=all/incoming/outgoing，status=all/active/history 或狀態碼，offset 預設 0 |
| GET | `/api/exchange-requests/:id` | 當事人查看完整雙方卡片及狀態 |
| GET | `/api/exchange-requests/eligible-cards` | 自己原始抽得、已發布、Available、未列入有效出貨，且所屬批次目前開放交換的實體卡 |
| GET | `/api/exchange-requests/members?q=暱稱` | 搜尋有效一般會員；可用 id 精確查詢，排除自己，只回傳 id／nickname，最多 20 筆 |
| GET | `/api/admin/exchange-requests` | 管理員查詢所有申請，支援相同分頁及狀態參數 |
| GET | `/api/admin/exchange-requests/:id` | 管理員查看申請 |

選卡 API 回傳 `{ cards, empty_message? }`；沒有可選卡片時說明是交換期間未開放／截止、已列入出貨，或沒有可用原始卡。
列表每頁 20 筆，依建立時間／ID 新到舊排序；回應 `{ requests, has_more }`。
詳情回應 `{ request }`；完整型別見 `shared/src/exchange-request.ts`。
申請包含 initiator_message、recipient_message；僅當事人與管理員可讀。回覆者在選卡前可看到發起人留言。
重新協商保留上次回覆留言，下一次成功回覆時更新 recipient_message，發起人留言不被覆寫。
留言與本次選卡／申請狀態在同一交易寫入，失敗不留下部分留言或部分鎖卡。

### `POST /api/exchange-requests`

```json
{
  "recipient_id": "3",
  "card_ids": ["I001", "I002"],
  "submission_key": "84362416-01b0-4df7-87a5-d399491d56cd",
  "source_post_id": "1",
  "message": "希望交換你的鞋子，也可以討論其他搭配。"
}
```

source_post_id 可省略；帶入時貼文作者須為接受人，保存標題快照，貼文刪除不刪申請。
message 為選填字串，最多 1,000 字元，trim 後儲存；省略或全空白時為空字串，超長或非字串回傳 400。
非空留言納入 submission_key 的內容比對，不允許同一識別碼改寫留言。
卡片限 1–100 張，不得重複。驗證會員、卡片、期間、出貨後，鎖卡與寫入申請在同一 Transaction。
成功回傳 201 `{ request, already_created: false }`。同一會員／submission_key 的相同內容重試回傳 200，
不重複建單；不同內容回傳 409。初始為 Pending_Recipient，發起人的卡片變為 Locked。

### 會員操作（POST）

| 路徑尾碼 | 執行人／允許狀態 | Body 與結果 |
|---|---|---|
| `/:id/reply` | 接受人；Pending_Recipient / Renegotiating | `{ card_ids: ["I003"], message?: "留言" }`，留言限制同上；驗證並鎖定接受人的卡，儲存回覆留言後轉 Pending_Initiator |
| `/:id/confirm` | 發起人；Pending_Initiator | `{}`，再次驗證雙方卡片，轉 Pending_Admin |
| `/:id/renegotiate` | 發起人；Pending_Initiator | `{}`，解鎖並移除接受人本次選卡，保留發起人鎖卡，轉 Renegotiating |
| `/:id/reject` | 接受人；Pending_Recipient / Renegotiating | `{ reason: "原因" }`，轉 Rejected，雙方解鎖 |
| `/:id/cancel` | 發起人；Pending_Recipient | `{}`，轉 Cancelled，雙方解鎖 |

以上路徑皆位於 `/api/exchange-requests`。回覆後取消須由管理員協助，發起人不可繞過。

### 管理員操作（POST）

| 路徑 | Body 與結果 |
|---|---|
| `/api/admin/exchange-requests/:id/approve` | `{}`；僅 Pending_Admin。再次驗證資格、鎖定與未出貨，原子移轉 current_owner_id，保留 original_owner_id，標記 Exchanged／Approved |
| `/api/admin/exchange-requests/:id/reject` | `{ reason: "原因" }`；進行中的申請，拒絕並解鎖 |
| `/api/admin/exchange-requests/:id/cancel` | `{ reason: "原因" }`；進行中的申請，管理員協助取消並解鎖 |

原因為 1–500 字元。已 Approved／Rejected／Cancelled／Expired 的申請不能再操作。
交換取得的卡不能再交換，但可由新持有人列入出貨。

### 期間、逾期與並發

- 每次等待接受人回覆或發起人確認的時限讀取 `site_settings.reply_hours`；重新協商後重新計時。已存在的截止時間不會因之後修改設定而改變。
- 交換窗口只限制**新選入**的卡片。已選卡的有效申請可在窗口結束後繼續確認／審核。
- Pending_Admin 不因管理員延遲而逾期；截止時間欄位在此階段不作為逾期依據。
- Cron 每 5 分鐘清理逾期的 Pending_Recipient／Pending_Initiator／Renegotiating，轉 Expired 並解鎖。
  交換 API 存取時也執行清理；本機沒有自動 cron 時仍可透過 API 觸發。
- 卡片按編號排序取得 row lock，與出貨建立共用卡片鎖，防止同卡重複交換／出貨。
- 會員審核、出貨、卡片資格或狀態變更會回傳 409／403，不留下部分鎖卡或部分所有權更新。

錯誤：400（輸入錯誤）、401（未登入）、403（無權操作）、404（不存在／非當事人）、409（資格／狀態／期限已改變）。

### 站內通知

`GET /api/notifications` 需登入。先補上這位會員還沒看過的批次提醒，再回傳最近 40 則。

- `notifications[]`：`id`、`kind`、`title`、`body`、`href`、`menu`、`read`、`created_at`
- `dots`：各選單未讀數。`menu` 為空的通知只出現在通知區，不計入紅點
- 紅點選單：`order` 代抽下單、`orders` 我的訂單、`exchange` 交換廣場、`exchange-requests` 交換申請、`shipments` 出貨紀錄、`admin-approvals` 待辦審核

只進通知區、不亮紅點：對方同意或確認後申請往下走、下單截止前一天、交換截止前一天、交換窗口開放。

`POST /api/notifications/read` body 可帶 `menu`（進入該頁時清掉這一頁的紅點）或 `ids`（點開單則）。回傳與 GET 相同。

## 規劃中（草案，尚未實作）

```text
POST   /api/admin/catalog
GET    /api/admin/shipping/available-cards
POST   /api/admin/shipments
POST   /api/admin/shipments/:id/cancel
GET    /api/admin/dashboard/stats
```

新增端點時請：

1. 更新本文件
2. 將 Request／Response 型別放入 `shared/`
3. 前端只透過 `services/api/` 呼叫
