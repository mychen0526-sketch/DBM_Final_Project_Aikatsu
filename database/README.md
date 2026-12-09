# Database（本機暫時 PostgreSQL）

目前**先不用 Neon**。開發期用 Docker 起本機 Postgres；Schema 與之後正式庫共用。

## 首次安裝展示資料

完整安裝請依根目錄 [README](../README.md#安裝與啟動助教新電腦)。Docker healthy 後執行 `npm run db:setup-demo`，會依序套用 migration 001～025、匯入四彈共 277 張圖鑑並建立正式展示資料。初始化會產生 800 筆會員通知，登入工作階段與後續通知筆數會隨操作變動。
此指令只接受沒有會員／圖鑑／業務資料的新環境；既有環境遇到保護訊息時停止即可，不要清空資料重跑。日常啟動只需 `npm run db:up`。

## 快速開始

1. 安裝並啟動 [Docker Desktop](https://www.docker.com/products/docker-desktop/)
2. 在專案根目錄：

```bash
npm run db:up
```

3. 建立 `backend/.dev.vars`（後端連線必要）：

```text
DATABASE_URL=postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu
```

## 目錄

| 路徑 | 說明 |
|---|---|
| `migrations/` | 正式 SQL Schema（本機與未來 Neon 同一套） |
| `seed.sql` | 示範資料 |
| `../docker-compose.yml` | 本機 Postgres 容器 |

## 設計原則

- 表結構對齊 `docs/database.md`
- 交換窗口在 `DRAW_BATCHES`，不另建表
- 鎖定不加 `locked_by_request_id`
- API／`shared` 型別維持穩定；換庫只換 `DATABASE_URL` + repository 實作

## 目前已建表（22 張）

- `card_series`
- `draw_batches`
- `members`（執行 `002_members.sql` 後建立）
- `member_credentials`、`member_sessions`（執行 `003_auth.sql` 後建立）
- `card_catalog`（005 建表；006 加入官方卡號及來源欄位）
- `order_applications`、`payments`（007 建立代抽申請與匯款回報）
- `orders`（008 建立正式訂單）
- `draw_results`、`card_instances`、`draw_result_photos`（009 建立抽卡結果、實體卡及照片表）
- `shipments`、`shipment_items`（012 建立出貨紀錄與明細）
- `shipping_settings`（013 建立共用的每張運費）
- `exchange_posts`、`exchange_post_items`（016 建立交換貼文及卡面明細）
- `exchange_requests`、`exchange_request_items`（017 建立交換申請及實體卡明細）
- `site_settings`（019 建立收款帳戶與交換回覆時限）
- `exchange_post_comments`（021 建立交換貼文留言）
- `member_notifications`（023 建立會員通知）

會員登入初始化方式見 [開發指南](../docs/development-guide.md#會員登入與權限)。
帳密註冊需依序套用會員相關 migration；`024_remove_member_line_user_id.sql` 移除未使用的 LINE 登入識別欄位。初始化步驟見開發指南。

既有資料庫更新會員欄位時執行：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/024_remove_member_line_user_id.sql
```

此 migration 保留會員編號、帳號密碼、聯絡方式及相關訂單。

## 卡面圖鑑初始化

目前 Docker 自動初始化及 `npm run db:migrate` 只執行 `001_init_core.sql`。
啟動資料庫後，另外執行卡面 migration：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/005_create_card_catalog.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/006_catalog_sources.sql
```

首次練習可匯入 4 筆測試卡面：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/seed_catalog.sql
```

`seed_catalog.sql` 每次執行都會新增資料，首次匯入執行一次即可。
設定後端 `DATABASE_URL` 後，可透過 `GET /api/catalog` 查詢卡面列表。

## 正式卡面與圖片（第 1 彈通常卡 85 張）

完成上述 migration 後，可在根目錄檢查及匯入已核對的官方第 1 彈資料：

```powershell
npm.cmd run catalog:check
npm.cmd run catalog:import
```

檢查指令不會修改資料庫。匯入依「系列 + 官方卡號」更新／新增，可重複執行；
原四種無圖示範卡會先備份至 `.cache/catalog-backups/` 再替換，其他資料保留。
圖片目前使用官方網址；收錄範圍、翻譯標示與 R2 移轉方式見 [正式卡面說明](catalog/README.md)。

`npm run db:seed` 會清空系列與批次，並透過 CASCADE 清空卡面；
更新正式圖鑑請使用 `catalog:import`，避免將圖鑑重設為初始示範狀態。

## 第一彈喊單測試集

完成 007～011 與圖鑑後，可匯入截圖整理的會員／匯款／訂單／部分實體卡：

```powershell
npm run seed:yuto-batch1
```

說明與帳密見 `yuto_seed_members_orders/yuto_seed_readme.md`。

## 第 2／3 彈假卡面與三筆批次

保留第 1 彈 85 張官方圖鑑與 `batch_id=1`（不影響既有第一彈訂單），重建第 2／3 彈各 20 張假卡面，並把批次收斂成三筆：

```powershell
npm run seed:series-2-3
```

假卡面圖片使用 `picsum.photos` 可重現占位圖（非官方）。多餘測試批次／第 4 彈會嘗試刪除。

## 代抽申請初始化

完成會員及批次初始化後，在根目錄執行一次：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/007_order_applications.sql
```

建立申請與付款表，不清空既有會員、批次或圖鑑。`db:migrate` 仍只執行 001，需另跑 007。
開啟 `/order` 選擇開放中的批次、填寫匯款資訊，即可送出待審申請；在 `/orders` 查看自己的紀錄。
原始 seed 的批次期間固定，若已截止，請由管理員在「批次管理」設定適當期間或新增測試批次。
有申請後不能再改該批次每單位抽數，仍可改價；舊申請使用保存的單價快照。
完成 007 後，再執行正式訂單 migration：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/008_orders.sql
```

管理員在 `/admin/approvals` 核對付款後核准，會以同一 Transaction 建立正式訂單與更新申請；
拒絕須填原因。會員可在 `/orders` 查看結果，管理員可在 `/admin/orders` 查詢正式訂單。
既有待審申請保留，不會因執行 migration 自動核准。

## 抽卡結果與實體卡初始化

完成 008 後，執行：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/009_draw_results.sql
```

管理員在 `/admin/draw-results` 選正式訂單，直接調整該系列卡面數量後儲存草稿。
草稿先占用剩餘抽數，會員不可見；確認發布後才建立逐張實體卡並更新訂單進度。
會員可於 `/orders` 看已發布結果，並在 `/cards` 查看獨立實體編號與同款數量。
未發布草稿可刪除重填，已發布結果不可刪除；重複發布不會重複產生卡片。
照片表已預留，R2 上傳介面尚未串接；卡面圖片仍讀取圖鑑網址。

## 管理員手動建單

完成 009 後，執行：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/010_manual_orders.sql
```

在 `/admin/orders` 按「管理員新增訂單」，選擇有效會員、非取消批次與抽數。
後端重新計算比例金額並四捨五入至元，保存目前單價快照；可補登已截止批次。
來源顯示「管理員建立」，不經申請審核，也不產生付款紀錄。
會員可在 `/orders` 查詢，管理員可繼續登錄抽卡結果。
同一份送出資料重試不會重複建單；已有正式訂單的批次不能修改每單位抽數或系列。

## 匯款資料補正

完成 010 後，執行：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/011_payment_revisions.sql
```

這個 migration 只新增 `payments` 欄位與索引，不清空或覆寫既有回報。
管理員在 `/admin/approvals` 請會員補正，會員再從 `/orders` 的原申請回報另一筆匯款。
新的一筆不會改掉先前的匯款；申請改回待審核，原單價、抽數與應付金額不變。回報合計與應付不同時，仍可依實際對帳成立訂單。

## 出貨與運費初始化

依序完成 001 至 011 後，執行：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/012_shipments.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/013_shipping_settings.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/014_catalog_attribute.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/015_catalog_brand.sql
```

若本機曾執行舊版 `007_orders_cards_shipments.sql`，依序套用 `007_order_applications.sql` 至 `015_catalog_brand.sql`。
008 和 009 會升級既有資料表，保留訂單、出貨紀錄及實體卡編號，並回填未發布草稿的卡面與張數。

管理員在 `/admin/shipping` 可選取已發布且尚未分配出貨的卡片，會員可從 `/shipments` 查看自己的紀錄。
013 初始費率為每張 NT$ 5。管理員可在「系統設定」儲存共用費率，建立出貨單時會依費率與卡片張數自動計算。既有出貨單繼續顯示建立時的實際運費。
014 為 `card_catalog.attribute`（cute/cool/sexy/pop）。
015 為 `card_catalog.brand`（NOT NULL；沒有官方品牌寫「無品牌」）。套用後請重跑
`npm run catalog:import`（與需要時 `npm run seed:classic-series`）回填屬性、品牌與初代佔位彈。
初代佔位：`npm run catalog:build-classic` 後 `npm run seed:classic-series`
（2012 第1彈／2014シリーズ第1彈／2016シリーズ第1彈）。
啟動本機 API 後，可執行 `npm run smoke:shipping --workspace=backend` 驗證統計、發布、出貨流程與會員紀錄權限。

## 交換貼文初始化

在完成 001–015 後執行：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/016_exchange_posts.sql
```

建立 `exchange_posts`、`exchange_post_items`，不清空既有資料，也不建立示範貼文。
會員登入後可在 `/exchange` 刊登、搜尋、查看、修改及刪除自己的貼文。
貼文明細引用圖鑑款式，僅表達意願；想出從原始持有且可交換的卡片選擇，數量不得超過持有量；刊登不鎖卡，正式交換流程另行實作。
登入 API 啟動後可執行 `node backend/scripts/smoke-exchange-posts.mjs` 驗證；使用臨時會員並自動清除。

交換貼文 migration 已由 `012_exchange_posts.sql` 改編為 `016_exchange_posts.sql`，避免與出貨編號重複。
若本機曾跑過舊檔，仍可執行新版 016；使用 IF NOT EXISTS，會保留既有貼文與明細。

## 正式交換申請初始化

完成 001–016 後執行（不清空任何既有資料）：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/017_exchange_requests.sql
```

建立 exchange_requests／exchange_request_items。會員在 `/exchange/requests` 搜尋會員發起，
或從交換貼文按「發起交換」。接受人回覆後，由發起人確認，再到 `/admin/approvals` 核准。
若沒有可選卡片，請確認卡片為原始抽得、未鎖定、未列入有效出貨，並且批次交換期間目前開放。
不要為測試重跑 seed／重置資料庫；可由管理員在批次管理設定測試用交換期間。

後端設定了每 5 分鐘 Cron 清理逾期；本機存取交換 API 也會清理逾期申請。
發起申請、接受人回覆及重新協商時，會依當下的系統設定計算下一階段期限，預設為 48 小時。已送管理員審核的申請不會自動逾期。
批次交換窗口只限制新選入的卡片。已選入有效申請的卡片，窗口結束後仍可繼續確認或審核。

```bash
node backend/scripts/smoke-exchange-requests.mjs
```

整合測試會建立並清除臨時會員、批次、訂單與卡片；涵蓋完整流程、鎖卡解鎖、出貨競爭、
期限、重新協商、重複送出、重複核准、權限與交易回滾，不修改既有業務資料。

## 交換申請留言

完成 017 後執行：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/018_exchange_messages.sql
```

新增 initiator_message／recipient_message（各最多 1,000 字元、預設空字串），保留所有既有資料。
發起申請、回覆選卡時可附留言，對方、當事人及管理員可在列表與詳情查看。
留言不影響卡片篩選，不依對方貼文的想求限制選卡。

## 系統設定初始化

完成 001 後執行（不清空既有資料）：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/019_site_settings.sql
```

建立 `site_settings` 一列，預設收款帳戶為展示用文字、交換回覆時限 48 小時。
管理員在 `/admin/settings` 儲存後，會員下單頁會顯示帳戶；之後新建立或重新計時的交換申請會採用新的時限。

## 交換貼文聯絡方式

完成 016 後執行（不清空既有資料）：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/020_exchange_post_contact.sql
```

`exchange_posts` 新增 `contact_mode` 與 `contact_url`。既有貼文變成 `request`，不公開會員的 `members.contact_url`。
會員註冊的聯絡連結沿用 `members.contact_url`，不需要新的會員欄位。

## 交換貼文留言

完成 016 後執行（不清空既有資料）：

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/021_exchange_post_comments.sql
```

建立 `exchange_post_comments`。既有貼文不會產生留言。刪除貼文時留言一併刪除。

## 示範交換貼文

完成 016、020、021，且已匯入第 1 彈圖鑑與第一彈測試會員（`m02`–`m10`）後：

```bash
npm run seed:exchange-posts
```

寫入 9 則交換廣場貼文（含想出、想求、只寫內文，以及留言）。可重複執行：只會刪掉這 9 則同標題的示範貼文再重寫，不會清空會員、訂單或其他人發的貼文。

`npm run seed:yuto-batch1` 會重建會員與訂單。已經有這批會員時，不要為了貼文再跑一次。

## 會員重新註冊與編號

套用 `022_member_registration_identifiers.sql` 後，拒絕的會員申請會保留，原手機、暱稱和帳號可再次註冊。

再套用 `025_remove_member_id_counter.sql`，將會員編號改回 PostgreSQL sequence 自動配發，並移除舊的計數器表及配號 Trigger：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/025_remove_member_id_counter.sql
```

既有會員編號與相關訂單均保留，序列會接續既有最大編號及已配發進度。交易失敗或刪除會員可能留下缺號；會員編號只要求唯一，不要求連續。批次匯入明確指定會員編號後，資料產生腳本會同步更新序列。

## 交件用示範備份

交件檔位於 `database/submission/`。下載 [備份檔](submission/yuto_aikatsu_demo.dump)、[SHA-256 與資料清單](submission/yuto_aikatsu_demo.dump.json) 及 [還原驗證紀錄](submission/yuto_aikatsu_demo.dump.verified.json)。此備份由 migration 001～025、公開圖鑑與專案的正式展示資料產生器在獨立資料庫建立，會員、交易與聯絡欄位為展示用資料，帳密沿用 [展示帳號](../README.md#5-登入與檢查)。

交件備份共有 22 張表、17,740 筆資料。報告表 23 的 1 筆登入工作階段與 801 筆通知是展示期間的筆數。交件備份保留初始化的 0 筆登入工作階段及 800 筆通知，其餘 PostgreSQL 資料表筆數與表 23 一致。

從專案根目錄執行。待 `docker compose ps` 顯示 db 為 healthy 後，執行驗證指令。它會比對 SHA-256，在暫存資料庫還原，核對資料後移除該暫存庫。

```bash
npm ci
npm run db:up
docker compose ps
npm run db:verify-backup -- --file database/submission/yuto_aikatsu_demo.dump
```

若要保留還原結果供網站使用，以下指令會另外建立 `yuto_aikatsu_submission`。如果同名資料庫已存在，`createdb` 會失敗，還原也會停止。可改用另一個新的資料庫名稱。

```bash
docker compose cp database/submission/yuto_aikatsu_demo.dump db:/tmp/yuto_aikatsu_demo.dump
docker compose exec -T db sh -c 'createdb -U yuto yuto_aikatsu_submission && pg_restore -U yuto -d yuto_aikatsu_submission --single-transaction --no-owner --no-privileges /tmp/yuto_aikatsu_demo.dump'
```

要讓網站讀取還原資料，將 `backend/.dev.vars` 的連線改為 `DATABASE_URL=postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu_submission`，重啟後端，再用展示帳號登入。

## 備份與還原

先確認 `docker compose ps` 中 db 為 healthy，並使用專案根目錄的 npm 指令：

```bash
npm run db:backup
npm run db:verify-backup -- --file .local-backups/實際檔名.dump
```

- 備份使用容器中的 PostgreSQL 16 `pg_dump --format=custom`，不需在主機安裝 pg_dump。
- 固定備份本機 `yuto_aikatsu`，不讀取可能指向遠端的 DATABASE_URL。
- pg_dump 與資料指紋使用同一個匯出快照，資料比對不受備份期間新增資料影響；序號值不具MVCC快照保證，建議備份期間暫停寫入。
- 備份範圍是這個 PostgreSQL 資料庫，不包含Docker設定、`.dev.vars`、Git程式碼、外部圖片檔或任何NoSQL服務。
- `.dump` 與 `.dump.json` 需一起保存；`.dump.verified.json` 是本次還原檢查結果。備份已設為僅使用者可讀寫（Windows實際權限仍依檔案系統），且 `.local-backups/` 被Git忽略。
- 還原驗證只建立隨機名稱的 `yuto_restore_check_*` 資料庫，不接受覆寫原庫的目標參數；不論驗證成功或失敗，都會嘗試移除測試庫。
- 若磁碟滿、Docker停止或驗證不符，指令會回傳非0，請保留錯誤訊息，不要把未驗證備份當作已驗證成功。

### 需要復原成可開啟的資料庫時

以下還原到全新的 `yuto_recovered_demo`，保留 `yuto_aikatsu`。若該名稱已存在，請改用另一個新名稱，勿直接清空舊庫。把檔名換成實際備份路徑；三個指令逐一成功後再執行下一個。

```bash
docker compose cp .local-backups/實際檔名.dump db:/tmp/yuto-recovery.dump
docker compose exec -T db createdb -U yuto yuto_recovered_demo
docker compose exec -T db pg_restore -U yuto -d yuto_recovered_demo --exit-on-error --no-owner --no-privileges /tmp/yuto-recovery.dump
```

需要用網站檢查復原資料時，先停止後端，將 `backend/.dev.vars` 的連線資料庫名稱改成 `yuto_recovered_demo`，再重啟後端；確認無誤再決定正式切換。復原的資料包含備份當時的session，公開部署時需另外規劃登入撤銷與密碼管理。

圖鑑篩選分析在本機使用獨立的 MongoDB 容器。[MongoDB 交件備份](submission/yuto_analytics_simulation.archive.gz) 只含模擬事件，指令見 [MongoDB 還原方式](../README.md#還原-mongodb-交件備份)。也可用 `npm run demo:analytics:simulate` 重建模擬資料。實際收集的事件保存在 MongoDB 容器使用的 Docker volume。
