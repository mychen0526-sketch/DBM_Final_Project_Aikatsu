# ゆうとアイカツ（Yuto Aikatsu）

日本偶像卡片遊戲的**代抽、收藏、交換與出貨**管理系統。  
大學資料庫管理課程期末專案。

## 目前進度：Phase 1

已完成可擴充的前後端骨架：

- React + TypeScript + Vite 前端（User／Admin 獨立 Layout）
- Cloudflare Workers + Hono 後端
- `GET /api/health`、`GET /api/draw-batches`（Mock）
- 前端實際呼叫後端並顯示代抽批次
- Monorepo、共用型別、開發文件

尚未連接 Neon／R2／LINE Login；完整業務功能分階段實作。

## 快速開始

```bash
npm install
```

開兩個終端機：

```bash
npm run dev:backend
npm run dev:frontend
```

- 前端：http://127.0.0.1:5173
- API：http://127.0.0.1:8787/api/health

進入首頁或「代抽下單」可看到由 API 回傳的批次資料。

## 目錄

```text
frontend/    React 前端
backend/     Workers API
shared/      共用 TypeScript 型別
database/    Schema / migrations（後續）
docs/        架構與 API 文件
reference/   HTML 前端原型（參考用）
```

## 文件

- [架構說明](docs/architecture.md)
- [API 規格](docs/api-spec.md)
- [開發指南](docs/development-guide.md)
- [資料庫規劃](docs/database.md)

## 技術決策（Phase 1 已確認）

| 項目 | 選擇 |
|---|---|
| Monorepo | npm workspaces |
| 本機 API | wrangler dev |
| DB 存取（規劃） | postgres.js |
| 開發期身分 | `X-Demo-Role` 標頭 |
| 前後台 | 同一 React app、不同 Layout |
| 交換開放時間 | 放在 `DRAW_BATCHES` |

## 團隊分工（四人）

前端雛型頁面已大致完成（多數仍用 `frontend/src/mocks/`）。  
接下來請各人負責：**對應 API／共用型別／後端 repository（必要時含 Transaction）**，並把前端改接 `services/api/`。

共通規則請先讀：[開發指南](docs/development-guide.md)、[API 規格](docs/api-spec.md)、[資料庫規劃](docs/database.md)。

---

### 組長

| 項目 | 內容 |
|---|---|
| **負責頁面** | 共用 Layout／元件；後台「批次管理」「系統設定」；跨模組整合與審核中心協調；功能說明頁維護 |
| **主要工作** | Schema／migration 定稿；核心 Transaction（核准代抽、核准交換、出貨約束）；API 回應格式與 `shared/` 規範；協助組員合併與聯調 |
| **注意事項** | 交換窗口放在 `DRAW_BATCHES`，不另建表；鎖卡不加 `locked_by_request_id`；正式環境不可只靠前端隱藏管理員入口；改動共用檔前先跟組員同步 |
| **需要的 API** | `GET/POST/PATCH /api/admin/batches`（含交換期間）；`GET/PUT /api/admin/settings`；協調審核相關端點格式；確保全站 `{ success, data / error }` 一致 |

路徑參考：`/admin/batches`、`/admin/settings`、`/help`；`layouts/*`、`components/*`、`docs/*`、`database/*`

---

### 組員 A（代抽／收藏／抽卡）

| 項目 | 內容 |
|---|---|
| **負責頁面** | 代抽下單、我的訂單、卡面圖鑑、我的卡片；後台「訂單管理」「抽卡結果」 |
| **主要工作** | 代抽申請→付款審核→正式訂單；抽卡結果登錄／CSV／發布後建立 `CARD_INSTANCES`；圖鑑與個人收藏查詢 |
| **注意事項** | 金額以後端重算為準；抽卡不可超過訂單剩餘抽數；卡面須屬於訂單對應系列；發布結果才應對會員可見；前端只透過 `services/api/` 呼叫 |
| **需要的 API** | `POST /api/order-applications`；`GET /api/me/order-applications`；`GET /api/admin/order-applications`；`POST .../approve`、`.../reject`；`GET /api/me/orders`；`GET/POST /api/admin/orders`；`GET /api/card-series`；`GET /api/catalog`；`GET /api/me/cards`；`POST /api/admin/draw-results`；`POST /api/admin/draw-results/:id/publish`（照片可接 R2） |

路徑參考：`/order`、`/orders`、`/catalog`、`/cards`、`/admin/orders`、`/admin/draw-results`  
Mock 參考：`mocks/orders.ts`、`mocks/catalog.ts`、`mocks/cards.ts`

---

### 組員 B（交換）

| 項目 | 內容 |
|---|---|
| **負責頁面** | 交換廣場、交換申請；後台「待辦審核」中的交換審核區塊 |
| **主要工作** | 交換貼文（想出／想求）；發起／回覆／確認交換；鎖卡與解鎖；管理員核准後移轉所有權 |
| **注意事項** | 貼文≠正式交換（貼文不鎖卡）；只能換自己原始抽得且尚未出貨／未鎖定的卡；對方未回覆前發起人可取消，之後需管理員；逾期規則見 `docs/database.md`；核准交換必須用 Transaction |
| **需要的 API** | `GET/POST /api/exchange-posts`；`GET/POST /api/exchange-requests`（含回覆、確認、取消）；`GET /api/admin/exchange-requests`；`POST /api/admin/exchange-requests/:id/approve`、`.../reject`；必要時 `GET /api/me/cards?exchange_status=Available` |

路徑參考：`/exchange`、`/exchange/requests`、`/admin/approvals`（交換區）  
Mock 參考：`mocks/exchange-posts.ts`、`mocks/exchange-requests.ts`

---

### 組員 C（會員／出貨／總覽）

| 項目 | 內容 |
|---|---|
| **負責頁面** | 出貨紀錄（會員）；後台「營運總覽」「會員資料」「出貨管理」；系統設定中的運費欄位可與組長協調 |
| **主要工作** | 會員註冊審核／停權；Dashboard 統計；建立出貨單、標記已出貨、取消出貨；國際運費 |
| **注意事項** | 出貨單建立後**明細不可改**，只能取消再建；已出貨不可當一般待出貨取消；一卡同時只能在一筆有效出貨單；卡片須屬於該會員且未鎖定；取消後保留歷史明細 |
| **需要的 API** | `GET /api/me`；`GET /api/admin/members`（含審核／停權）；`GET /api/admin/dashboard/stats`；`GET /api/admin/shipping/available-cards`；`POST /api/admin/shipments`；`POST /api/admin/shipments/:id/ship`；`POST /api/admin/shipments/:id/cancel`；`GET /api/me/shipments`；運費相關設定可併 `GET/PUT /api/admin/settings` |

路徑參考：`/shipments`、`/admin`、`/admin/members`、`/admin/shipping`  
Mock 參考：`mocks/shipments.ts`、`mocks/admin.ts`

---

### 協作提醒

1. 新增／修改端點：先更新 `docs/api-spec.md`，型別放 `shared/`，前端只走 `services/api/`。  
2. 開發期身分：`X-Demo-Role: user | admin`（非正式驗證）。  
3. 目錄邊界：盡量只改自己模組的 `pages/` 與對應 `backend` routes／services／repositories。  
4. 更細的架構邊界見 [架構說明](docs/architecture.md)。
