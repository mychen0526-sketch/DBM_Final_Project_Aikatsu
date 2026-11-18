# Database（本機暫時 PostgreSQL）

目前**先不用 Neon**。開發期用 Docker 起本機 Postgres；Schema 與之後正式庫共用。

## 快速開始

1. 安裝並啟動 [Docker Desktop](https://www.docker.com/products/docker-desktop/)
2. 在專案根目錄：

```bash
npm run db:up
```

3. （可選）建立 `backend/.dev.vars`：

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

## 目前已建表

- `card_series`
- `draw_batches`
- `members`（執行 `002_members.sql` 後建立）
- `member_credentials`、`member_sessions`（執行 `003_auth.sql` 後建立）
- `card_catalog`（005 建表；006 加入官方卡號及來源欄位）
- `orders`、`draw_results`、`card_instances`、`shipments`、`shipment_items`（007 出貨流程）

交換與代抽申請／付款等其餘表會用後續 migration 陸續加入。
會員登入初始化方式見 [開發指南](../docs/development-guide.md#會員登入與權限)。
帳密註冊另需執行 `004_password_registration.sql`，允許未綁定 LINE 的會員註冊。

出貨功能需要先依序套用 005、006 與 007 migration。007 建立管理員手動訂單、抽卡結果、實體卡及出貨表；卡片須在抽卡結果發布後才會出現在可出貨清單。測試：`npm run smoke:shipping --workspace=backend`。

```bash
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/007_orders_cards_shipments.sql
```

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
