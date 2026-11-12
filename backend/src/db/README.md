# 資料庫連線層（規劃）

Phase 1 **尚未連接** Neon PostgreSQL。

## 規劃方向

- 執行環境：Cloudflare Workers
- 建議驅動：`postgres.js`（Neon serverless 友善）
- 存取方式：`repositories/` 內撰寫 SQL；涉及交換鎖卡、出貨等多筆寫入時使用 Transaction

## 後續接入步驟（概要）

1. 在 Wrangler secrets / `.dev.vars` 設定 `DATABASE_URL`
2. 於 `src/db/client.ts` 建立連線工廠
3. 將 `repositories/*` 從 Mock 改為 SQL
4. 於 `database/migrations/` 放入正式 Schema

目前 Mock 資料位於 `src/data/mocks/`，格式需與正式 API 一致。
