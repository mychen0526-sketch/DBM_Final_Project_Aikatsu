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
- `card_catalog`（執行 `005_create_card_catalog.sql` 後建立）

其餘表（訂單、交換、出貨…）之後用新的 migration 陸續加。
會員登入初始化方式見 [開發指南](../docs/development-guide.md#會員登入與權限)。
帳密註冊另需執行 `004_password_registration.sql`，允許未綁定 LINE 的會員註冊。

## 卡面圖鑑初始化

目前 Docker 自動初始化及 `npm run db:migrate` 只執行 `001_init_core.sql`。
啟動資料庫後，另外執行卡面 migration：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/005_create_card_catalog.sql
```

首次練習可匯入 4 筆測試卡面：

```powershell
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/seed_catalog.sql
```

`seed_catalog.sql` 每次執行都會新增資料，首次匯入執行一次即可。
設定後端 `DATABASE_URL` 後，可透過 `GET /api/catalog` 查詢卡面列表。
