# ゆうとアイカツ（Yuto Aikatsu）

日本偶像卡片遊戲的**代抽、收藏、交換與出貨**管理系統。  
大學資料庫管理課程期末專案。

## 目前進度

已完成前後端骨架與下列實際資料流程：

- React + TypeScript + Vite 前端（User／Admin 獨立 Layout）
- Cloudflare Workers + Hono 後端
- 帳號密碼登入、會員註冊審核與管理員權限
- 代抽批次、卡片系列與卡面圖鑑查詢（第 1 彈 85 種卡面）
- 代抽申請、付款審核與正式訂單；管理員亦可手動建單
- 匯款資料補正與重新審核，保留歷次付款回報
- 抽卡草稿、CSV 匯入、發布結果與個人卡片收藏
- 後台出貨管理，包含選卡、運費、出貨及取消紀錄
- 會員查詢自己的出貨紀錄與卡片明細
- 營運總覽顯示會員、待審付款、訂單、抽卡進度與待出貨統計
- 會員首頁顯示真實申請、訂單進度及收藏摘要
- Monorepo、共用型別、開發文件
- **本機暫時 PostgreSQL**（Docker；先不用 Neon）

交換目前保留前端雛型；Neon／R2／LINE Login 尚未串接。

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

網站現在會先進入登入頁。首次使用請完成
[會員與登入初始化](docs/development-guide.md#會員登入與權限)（migration 002–004 與本機測試帳號）。
本機會員：`sakura / Sakura2026!`、`aoi / Aoi2026!`；管理員：`admin / Admin2026!`。
這些帳號僅供本機測試，勿用於公開部署。
也可從 `/register` 註冊一般會員；管理員在 `/admin/approvals` 核准後即可登入。

登入後首頁會顯示自己的訂單與收藏摘要、目前開放的批次。完整代抽與抽卡流程
需依 [本機 DB 說明](database/README.md) 依序執行 migration 005–018 並匯入卡面，
已執行過的環境不需要重建或清空資料庫。
營運總覽與出貨功能另需套用 migration 012–013，步驟見 [出貨與運費初始化](database/README.md#出貨與運費初始化)。

交換申請已提供會員發起、回覆、確認、重新協商，以及管理員審核／取消。
套用 migration 017–018 後可至 `/exchange/requests` 操作，設定與測試見 [本機 DB 說明](database/README.md#正式交換申請初始化)。

## 本機資料庫操作（給組員）

我們先用 **Docker 本機 Postgres** 當暫時資料庫，**暫時不用 Neon**。  
Schema 放在 `database/migrations/`，之後接正式庫時盡量只換連線字串。

### 你需要先有

1. 安裝 [Docker Desktop](https://www.docker.com/products/docker-desktop/)
2. 開啟 Docker Desktop，等狀態變成 Ready／綠色
3. 已在專案根目錄執行過 `npm install`

### 啟動資料庫

```bash
npm run db:up
```

第一次啟動會自動：

- 建立資料庫 `yuto_aikatsu`
- 執行 `database/migrations/001_init_core.sql`（建表）
- 匯入 `database/seed.sql`（示範資料）

Docker 第一次啟動只會建立 `card_series`、`draw_batches`（示範 3 筆批次）；
會員、訂單與抽卡等後續資料表需依文件明確執行 migration 002–011。

### 查看資料庫裡有什麼

**方法 A：終端機（最快）**

```bash
# 進入 psql
npm run db:psql
```

進去後常用指令：

```sql
\dt                          -- 列出所有資料表
\d draw_batches              -- 看某張表的欄位
SELECT * FROM card_series;
SELECT batch_id, batch_name, status FROM draw_batches;
\q                           -- 離開
```

不想進互動模式、一次查完：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -c "\dt"
docker compose exec -T db psql -U yuto -d yuto_aikatsu -c "SELECT * FROM draw_batches;"
```

**方法 B：圖形介面（DBeaver / VS Code 擴充）**

| 項目 | 值 |
|---|---|
| Host | `127.0.0.1` |
| Port | `5433`（避開本機其他 Postgres 的 5432） |
| Database | `yuto_aikatsu` |
| User | `yuto` |
| Password | `yuto_dev` |

### 常用指令

| 指令 | 做什麼 |
|---|---|
| `npm run db:up` | 啟動 Postgres 容器 |
| `npm run db:down` | 停止容器（資料還在） |
| `npm run db:psql` | 進入 SQL 命令列 |
| `npm run db:seed` | 重跑種子資料（會清空再匯入示範列） |
| `npm run db:migrate` | 再跑一次核心 Schema（已存在的表會跳過／依 SQL 內容） |
| `npm run db:reset` | **刪除 volume 後重建**（全部資料清空，慎用） |

### （可選）讓後端讀到連線字串

複製：

```bash
# Windows PowerShell 範例
Copy-Item backend\.dev.vars.example backend\.dev.vars
```

內容預設為：

```text
DATABASE_URL=postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu
```

> 注意：`backend/.dev.vars` 不要 commit。  
> 會員、圖鑑、訂單與抽卡等已實作功能使用這個連線；請先完成對應 migration。

### 開發時請遵守

1. **改表結構**：新增 `database/migrations/002_xxx.sql`，不要只在自己電腦手改。  
2. **示範資料**：更新 `database/seed.sql`，方便大家重跑 `db:seed`。  
3. **API 契約**：維持 `docs/api-spec.md` 與 `shared/`；換庫不應逼前端大改。  
4. **以後 Neon**：同一套 migration，只換 `DATABASE_URL`。

更細說明：[database/README.md](database/README.md)、[backend/src/db/README.md](backend/src/db/README.md)

## 目錄

```text
frontend/    React 前端
backend/     Workers API
shared/      共用 TypeScript 型別
database/    migrations / seed（本機 Postgres）
docs/        架構與 API 文件
reference/   HTML 前端原型（參考用）
docker-compose.yml   本機 Postgres
```

## 文件

- [架構說明](docs/architecture.md)
- [API 規格](docs/api-spec.md)
- [開發指南](docs/development-guide.md)
- [資料庫規劃](docs/database.md)
- [本機 DB 說明](database/README.md)

## 技術決策（Phase 1 已確認）

| 項目 | 選擇 |
|---|---|
| Monorepo | npm workspaces |
| 本機 API | wrangler dev |
| 暫時 DB | Docker PostgreSQL（先不用 Neon） |
| DB 存取（規劃） | postgres.js |
| 登入身分 | 帳號密碼＋HttpOnly session cookie |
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
2. 登入：帳號密碼＋session，角色由資料庫判斷；舊示範標頭已停用。
3. 目錄邊界：盡量只改自己模組的 `pages/` 與對應 `backend` routes／services／repositories。  
4. 更細的架構邊界見 [架構說明](docs/architecture.md)。
