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

其餘表（會員、訂單、交換、出貨…）之後用 `002_*.sql` 陸續加。
