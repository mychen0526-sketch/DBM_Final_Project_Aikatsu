# 資料庫連線層

## 現況

- **暫時庫**：本機 Docker PostgreSQL（**先不用 Neon**）
- **Schema／Seed**：`database/migrations/`、`database/seed.sql`
- **API**：`draw-batches` 已接 SQL；其餘模組仍可走 Mock，接入時只改 repository 層

## 本機啟動資料庫

在專案根目錄（需已安裝 Docker Desktop）：

```bash
npm run db:up
```

預設連線：

```text
postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu
```

寫入 `backend/.dev.vars`（勿 commit）：

```text
DATABASE_URL=postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu
```

常用指令：

```bash
npm run db:psql      # 進入 psql
npm run db:seed      # 重跑種子資料
npm run db:down      # 停止容器
npm run db:reset     # 刪 volume 後重建（會清空資料）
```

## 之後接 Neon（到時候再做）

1. 建立 Neon 專案，取得 `DATABASE_URL`
2. 對 Neon 跑同一套 `database/migrations/*.sql`
3. Wrangler secrets／正式環境改設同一個變數名 `DATABASE_URL`
4. `repositories/*` 與 `client.ts` **不必為了換主機重寫業務 SQL**

## 已完成／下一步

1. ~~`npm i postgres` + `nodejs_compat` + `withDb()`~~
2. ~~`draw-batch-repository` 讀寫 `draw_batches`／`card_series`~~
3. 其餘模組依表陸續加 migration＋repository
