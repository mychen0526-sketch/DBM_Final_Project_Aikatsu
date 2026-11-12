# Database

Phase 1 **尚未建立真實資料庫或 migration**。

規劃：

- 引擎：PostgreSQL（Neon）
- 核心約 16 張表（見專案需求與後續貼上的 Schema 文件）
- 交換開放時間放在 `DRAW_BATCHES`，不另建 `EXCHANGE_WINDOWS`
- 卡片鎖定使用 `CARD_INSTANCES.exchange_status` + `locked_by_request_id`

待組長提供確定版 Schema 文件後，會整理至：

- `docs/database.md`
- `database/migrations/`（正式 SQL）
- `database/seed.sql`

細部欄位可能持續調整；實作前若與業務規則衝突，會先提出建議再改。
