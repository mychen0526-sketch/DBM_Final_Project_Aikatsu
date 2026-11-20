# ゆうとアイカツ｜第一彈測試會員／訂單／抽卡資料

依群組喊單截圖整理的模擬資料，補齊匯款、正式訂單與部分抽卡實體卡，供組員本機匯入。  
Schema 使用正式 migration **007～011**（不另建重複的 007）。

## 檔案

| 檔案 | 說明 |
|---|---|
| `yuto_members_seed.csv` | 32 位會員（CSV 內 `member_id` 為原始 1～32；匯入時 **+1**） |
| `yuto_order_applications_seed.csv` | 32 筆第一彈喊單（member 對應同上） |
| `yuto_seed_import.psql` | 僅示意；**請改用 npm 指令** |
| `../backend/scripts/seed-yuto-batch1.mjs` | 正式匯入腳本 |

## 匯入後資料規則

1. **`member_id = 1` 固定為 Admin**（`admin`／`Admin2026!`）。
2. CSV 原會員 1～32 → DB **2～33**；登入 `m02`…`m33`／`Seed2026!`。
3. 全部申請綁 **`batch_id = 1`**；金額依批次 `unit_price`（預設 300／10 抽）。
4. **前 28 筆**：`Approved`＋`payments`＋`orders`（含 `submission_key`）。
5. **後 4 筆**：維持 `Pending`。
6. 已建訂單：
   - 前 **10**：`Completed`＋已發布 `draw_results`＋等量 `card_instances`
   - 接著 **3**：`Drawing`＋部分已發布實體卡
   - 其餘：`Pending_Draw`
7. 實體卡只從第 1 彈 `card_catalog`（固定 RNG 種子）。
8. 腳本會 TRUNCATE 會員與訂單相關表後重建（**保留**系列／批次／圖鑑）。

## 組員本機匯入

```powershell
npm run db:up

# 會員／登入（若尚未）
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/002_members.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/003_auth.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/004_password_registration.sql

# 圖鑑（若尚未）
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/005_create_card_catalog.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/006_catalog_sources.sql
npm run catalog:import

# 訂單／抽卡正式 schema
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/007_order_applications.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/008_orders.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/009_draw_results.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/010_manual_orders.sql
docker compose exec -T db psql -U yuto -d yuto_aikatsu -v ON_ERROR_STOP=1 -f /database/migrations/011_payment_revisions.sql

# 匯入測試集（可重複執行）
npm run seed:yuto-batch1
```

若本機曾跑過舊版簡化表、執行 007 時「表已存在但缺欄位」，請先：

```sql
DROP TABLE IF EXISTS draw_result_photos, card_instances, draw_results, payments, orders, order_applications CASCADE;
```

再重跑 007～011 與 `npm run seed:yuto-batch1`。

連線預設：`postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu`

## 驗證 SQL

```sql
SELECT member_id, nickname, role FROM members ORDER BY member_id LIMIT 5;
SELECT status, count(*) FROM order_applications GROUP BY status;
SELECT status, count(*) FROM orders GROUP BY status;
SELECT count(*) AS cards FROM card_instances;
```

## 擷取原則

- 截圖重複的 LB 30 抽只登錄一次；`name` 為虛構測試姓名。
- `line_user_id` 為 `demo_line_****`；電話由腳本產生唯一 `09xxxxxxxx`。
- 李婉語時間以 `2026-10-04 14:30` 估計；年份 2026 為測試假設。

## 示範交換貼文

會員與第 1 彈圖鑑都在之後，另外匯入交換廣場貼文（不會重建會員或訂單）：

```powershell
npm run seed:exchange-posts
```

需要已套用 migration 016、020、021。可重複執行，只會替換腳本自己的 9 則貼文。
