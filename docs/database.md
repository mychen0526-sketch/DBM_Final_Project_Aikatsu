# 資料庫規劃

來源：課程期末提案 `DB_proposal.pdf`（偶像卡片代購交換系統，Group 3）。

> 展示環境使用 Docker PostgreSQL 16。首次初始化依序套用 migration 001～025，完成後共有 22 張資料表。完整欄位與約束以 [migration](../database/migrations/) 為準。

## 技術選擇

| 項目 | 選擇 |
|---|---|
| 資料庫 | 本機 Docker PostgreSQL 16 |
| Workers 存取 | `postgres.js` |
| 資料存取 | Repository 內執行 SQL |
| 正規化 | 期末報告分析至 4NF，並說明保留的冗餘與草稿 JSONB |

## 資料表

`CARD_SERIES`、`CARD_CATALOG`、`CARD_INSTANCES`、`MEMBERS`、`ORDER_APPLICATIONS`、`PAYMENTS`、`ORDERS`、`DRAW_BATCHES`、`DRAW_RESULTS`、`DRAW_RESULT_PHOTOS`、`EXCHANGE_POSTS`、`EXCHANGE_POST_ITEMS`、`EXCHANGE_REQUESTS`、`EXCHANGE_REQUEST_ITEMS`、`SHIPMENTS`、`SHIPMENT_ITEMS`、`MEMBER_CREDENTIALS`、`MEMBER_SESSIONS`、`SHIPPING_SETTINGS`、`SITE_SETTINGS`、`EXCHANGE_POST_COMMENTS`、`MEMBER_NOTIFICATIONS`

### 刻意不建立

| 不建 | 原因 |
|---|---|
| `DRAW_RESULT_ITEMS` | 抽中款式數量由 `CARD_INSTANCES` 依 `result_id` + `catalog_id` 統計 |
| `EXCHANGE_CARD_LOCKS` | 鎖定狀態放在 `CARD_INSTANCES.exchange_status` |
| `EXCHANGE_WINDOWS` | 交換期間在 `DRAW_BATCHES` |
| `SHIPPING_BATCHES` | 出貨單直接依會員與卡片建立 |

---

## 核心關係摘要

```text
CARD_SERIES ──1:N──> CARD_CATALOG ──1:N──> CARD_INSTANCES
CARD_SERIES ──1:N──> DRAW_BATCHES

MEMBERS ──SUBMITS──> ORDER_APPLICATIONS ──1:N──> PAYMENTS
ORDER_APPLICATIONS ──0..1──> ORDERS   （application_id Unique, 可 NULL＝管理員直接建單）
DRAW_BATCHES ──> ORDER_APPLICATIONS / ORDERS

ORDERS ──1:N──> DRAW_RESULTS ──1:N──> DRAW_RESULT_PHOTOS
DRAW_RESULTS ──1:N──> CARD_INSTANCES
CARD_INSTANCES.original_owner_id / current_owner_id → MEMBERS

MEMBERS ──> EXCHANGE_POSTS ──1:N──> EXCHANGE_POST_ITEMS → CARD_CATALOG
MEMBERS ──initiator/recipient──> EXCHANGE_REQUESTS
EXCHANGE_REQUESTS ←M:N→ CARD_INSTANCES（經 EXCHANGE_REQUEST_ITEMS）

MEMBERS ←SHIP_TO─ SHIPMENTS ──CONTAINS──> SHIPMENT_ITEMS → CARD_INSTANCES
```

---

## Data Dictionary（依提案）

實作時建議：**資料庫狀態碼用英文**，介面顯示繁中（見下方「實作建議」）。下表 Domain 先保留提案原文語意。

### 1. CARD_SERIES

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| series_id | 卡片系列編號 | bigint | PK, NOT NULL |
| series_no | 彈數 | varchar(20) | NOT NULL |
| is_active | 是否仍在販售 | boolean | NOT NULL |
| description | 補充說明 | varchar(500) | |

### 2. CARD_CATALOG

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| catalog_id | 卡面編號 | bigint | PK |
| series_id | 所屬系列 | bigint | FK → CARD_SERIES, NOT NULL, ON DELETE Restrict |
| character_name | 角色 | varchar(100) | NOT NULL |
| rarity | 稀有度 | varchar(5) | NOT NULL |
| outfit_name | 服裝名稱 | varchar(100) | NOT NULL |
| part | 部位 | varchar(50) | NOT NULL |
| attribute | 屬性（cute/cool/sexy/pop） | varchar(10) | 可 NULL；CHECK 限制四值 |
| brand | 品牌 | varchar(50) | NOT NULL；空白不允許。沒有官方品牌時為「無品牌」 |
| image_url | 圖片連結 | varchar(500) | |
| card_code | 官方卡號 | varchar(50) | 可 NULL；與 series_id 組合唯一（有卡號時） |
| source_url | 原始資料查核來源 | varchar(500) | 可 NULL |

`card_code`、`source_url` 由 `006_catalog_sources.sql` 加入，用於正式資料對照與可重複匯入。
`attribute` 由 `014_catalog_attribute.sql` 加入，對應官方カードタイプ。
`brand` 由 `015_catalog_brand.sql` 加入，對應公開卡表的品牌；沒有官方品牌的卡寫「無品牌」。
官方卡號與內部 `catalog_id` 分開保存；重跑匯入時更新同一卡號，保留既有內部編號。

### 3. CARD_INSTANCES

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| instance_id | 實體卡編號 | bigint | PK |
| catalog_id | 卡面 | bigint | FK → CARD_CATALOG, Restrict |
| result_id | 所屬抽卡結果 | bigint | FK → DRAW_RESULTS, Cascade |
| current_owner_id | 目前持有者 | bigint | FK → MEMBERS, Restrict |
| original_owner_id | 原始抽得者 | bigint | FK → MEMBERS, Restrict |
| exchange_status | 交換狀態 | varchar(20) | NOT NULL；語意：可交換／鎖定／已交換 |
| acquired_at | 登錄時間 | timestamp | |

交換完成後只更新 `current_owner_id`，不改 `original_owner_id`。

鎖定：**不**另存 `locked_by_request_id`。是否鎖定看 `exchange_status`；被哪筆申請鎖定，由 `EXCHANGE_REQUEST_ITEMS` JOIN 有效中的 `EXCHANGE_REQUESTS` 推導。

### 4. MEMBERS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| member_id | 會員編號 | bigint | PK |
| name | 本名 | varchar(100) | NOT NULL |
| nickname | 暱稱 | varchar(100) | NOT NULL, **Unique** |
| phone | 電話 | varchar(20) | NOT NULL, **Unique** |
| contact_url | 其他聯絡連結 | varchar(500) | 選填；註冊與貼文公開連結時寫入 |
| approval_status | 註冊審核 | varchar(20) | 審核中／通過／拒絕 |
| account_status | 帳號狀態 | varchar(20) | 正常／違規停權／黑名單 |
| role | 身分 | varchar(10) | User / Admin |

一般會員與管理員共用此表。帳密註冊先建立 Pending / Active / User，經管理員核准後才可登入。
帳號與密碼雜湊另存 `member_credentials`，登入 session 雜湊存 `member_sessions`（migration 003）。
會員以帳號密碼登入；migration 024 已移除未使用的 LINE 登入識別欄位。
`member_id` 為 bigint 主鍵，由 PostgreSQL sequence 自動配發，允許交易失敗造成缺號。migration 025 已移除舊的計數器表與 `assign_member_id` Trigger，既有會員編號保持不變。

### 5. DRAW_BATCHES

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| batch_id | 批次編號 | bigint | PK |
| batch_name | 名稱 | varchar(100) | |
| series_id | 系列 | bigint | FK → CARD_SERIES, Restrict |
| open_at | 開放開始（＝可下單開始） | timestamp | NOT NULL |
| close_at | 開放截止（＝可下單截止） | timestamp | |
| exchange_start_at | 交換開始 | timestamp | NOT NULL |
| exchange_end_at | 交換截止 | timestamp | NOT NULL |
| status | 由開放期間推導（Scheduled／Open／Closed）；Cancelled 為手動取消 | varchar(20) | 未開始／進行中／截止／取消 |
| unit_price | 單位價格 | int | NOT NULL, ≥ 0 |
| unit_draw_cnt | 單位抽數 | int | NOT NULL, > 0 |

規則：批次**已有申請或正式訂單後不得改** `unit_draw_cnt`；改價不影響既有申請／訂單的 snapshot。

### 6. ORDER_APPLICATIONS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| application_id | 申請編號 | bigint | PK |
| member_id | 申請會員 | bigint | FK → MEMBERS, Restrict |
| batch_id | 批次 | bigint | FK → DRAW_BATCHES, Restrict |
| draw_cnt | 申請抽數 | int | NOT NULL, > 0 |
| submission_key | 送出識別碼 | uuid | NOT NULL；與 member_id 組成 Unique，避免重試重複建單 |
| status | 狀態 | varchar(20) | 申請中／通過／補正／拒絕 |
| applied_at | 送出時間 | timestamp | NOT NULL |
| approved_at | 核准時間 | timestamp | |
| last_admin_response_at | 管理員最近回覆 | timestamp | |
| rejected_at | 拒絕時間 | timestamp | |
| rejection_reason | 拒絕／補正原因 | varchar(500) | |
| unit_price_snapshot | 申請時單位價 | int | NOT NULL, ≥ 0 |
| reviewed_by_admin_id | 審核管理員 | bigint | FK → MEMBERS, Set Null；須為 Admin |

### 7. PAYMENTS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| payment_id | 付款編號 | bigint | PK |
| application_id | 申請 | bigint | FK → ORDER_APPLICATIONS, Restrict |
| transfer_last_five | 匯款帳號後五碼 | varchar(5) | NOT NULL |
| transfer_amount | 回報金額 | int | NOT NULL, ≥ 0；支援零元批次 |
| transfer_at | 匯款時間 | timestamp | NOT NULL |
| submission_key | 補正送出識別碼 | uuid | 可 NULL；與 application_id 組合唯一（011） |
| supersedes_payment_id | 這筆新匯款接在哪一筆之後 | bigint | FK → PAYMENTS, Restrict；非 NULL 時唯一（011）。不覆寫前一筆 |
| revision_reason | 管理員要求此筆回報補正的說明 | varchar(500) | 可 NULL（011） |
| revision_requested_by_id | 要求補正的管理員 | bigint | FK → MEMBERS, Set Null（011） |
| revision_requested_at | 要求補正時間 | timestamptz | 可 NULL（011） |

同一申請可有多筆付款。會員被要求補正時是再匯一次，新增一筆，不修改前面的匯款。
申請與第一筆付款回報在同一 Transaction 建立（migration 007）；回報不代表已確認收款。
補正由 migration 011 支援：鎖定原申請，新增匯款與改回 Pending 同時完成；原匯款與補正稽核資料保留。
同一送出識別碼可安全重試，舊重試不覆蓋後續審核狀態；補正沿用原申請的抽數與單價快照。回報合計不阻止核准。

### 8. ORDERS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| order_id | 訂單編號 | bigint | PK |
| member_id | 所屬會員 | bigint | FK → MEMBERS, Restrict |
| batch_id | 批次 | bigint | FK → DRAW_BATCHES, Restrict |
| application_id | 來源申請 | bigint | FK → ORDER_APPLICATIONS, **Unique**, **可 NULL** |
| draw_cnt | 總抽數 | int | NOT NULL, > 0 |
| status | 抽卡進度 | varchar(20) | 待抽／抽取中／抽取完成 |
| unit_price_snapshot | 申請時單位價，或手動建單時的批次單位價 | int | NOT NULL, ≥ 0 |
| created_at | 成立時間 | timestamp | NOT NULL |
| total_price | 應付總額 | int | NOT NULL, ≥ 0 |
| manual_submission_key | 手動建單送出識別碼 | uuid | 可 NULL；與 created_by_admin_id 組合唯一 |
| created_by_admin_id | 手動建單管理員 | bigint | FK → MEMBERS, Set Null；可 NULL |

`application_id` 為 NULL：管理員直接建單。Unique 避免同一申請重複建單。
目前由 migration 008 建表；核准 Pending 申請時，以申請的會員、批次、抽數與單價快照建立 Pending_Draw 訂單。
回報金額須符合應付金額；核准、建單、記錄審核管理員及時間在同一 Transaction 完成。
以申請列鎖序列化並行核准／拒絕；審核需帶當時看到的付款編號，避免審核過期的匯款資料。
拒絕會保留原因與審核紀錄，不建立訂單。
手動建單由 migration 010 加入重試識別碼與管理員欄位；來源 application_id 固定 NULL，不建立申請或付款回報。
手動建單不受會員下單期間限制，但拒絕已取消批次及未核准／停用會員。
總額由後端按當時批次單價 × 抽數 ÷ 每單位抽數計算，四捨五入至元；單價與總額保存後不隨改價回寫。

### 9. DRAW_RESULTS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| result_id | 結果編號 | bigint | PK |
| order_id | 訂單 | bigint | FK → ORDERS, Restrict |
| drawn_at | 實際抽卡時間 | timestamp | NOT NULL |
| published_at | 發布時間 | timestamp | |
| status | 發布狀態 | varchar(20) | 待發布／已發布 |
| card_count | 此次登錄張數 | int | 1～1,000；用於占用訂單抽數 |
| draft_items | 未發布卡面與數量 | jsonb | 僅 Draft 保留；Published 時清空 |
| submission_key | 儲存識別碼 | uuid | 與 created_by_admin_id 組合唯一，防止重試重複登錄 |
| request_hash | 原始登錄內容雜湊 | varchar(64) | 同識別碼重試須為相同內容 |
| created_by_admin_id | 登錄管理員 | bigint | FK → MEMBERS, Set Null |
| created_at | 登錄時間 | timestamptz | NOT NULL |

同一訂單可有多筆結果；累計實體卡數量不得超過 `ORDERS.draw_cnt`；相等時訂單改為抽取完成。卡面須與訂單批次同系列。
實作採「草稿 → 發布」兩階段：草稿暫存 JSONB，不建立 `DRAW_RESULT_ITEMS`，也不提前建立實體卡。
所有草稿與已發布紀錄的 `card_count` 合計占用訂單抽數，刪除草稿後釋出額度。
發布時鎖定訂單與結果、再次驗證系列，建立 N 筆 `CARD_INSTANCES`、清空草稿內容並更新訂單狀態；同一交易失敗一起回滾。
已發布的卡面數量由實體卡依 result_id、catalog_id 聚合，會員進度也只統計已發布結果。
重複發布直接回傳已發布，不重建實體卡；只允許刪除未發布草稿。
為維持歷史訂單的系列一致性，已有正式訂單的批次不能再改系列。

### 10. DRAW_RESULT_PHOTOS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| photo_id | 照片編號 | bigint | PK |
| result_id | 結果 | bigint | FK → DRAW_RESULTS, Cascade |
| photo_url | 連結（R2） | varchar(500) | NOT NULL |
| uploaded_at | 上傳時間 | timestamp | NOT NULL |

### 11. EXCHANGE_POSTS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| post_id | 貼文編號 | bigint | PK |
| member_id | 發布會員 | bigint | FK → MEMBERS, Cascade |
| title | 標題 | varchar(200) | NOT NULL |
| description | 說明 | varchar(1000) | |
| contact_mode | 聯絡方式 | varchar(20) | link／comment／request；既有貼文為 request |
| contact_url | 這則貼文的聯絡連結 | varchar(500) | 只有 link 有值 |
| created_at | 建立時間 | timestamp | NOT NULL |
| updated_at | 更新時間 | timestamp | NOT NULL |

公開貼文只表達意願，**不鎖卡**。

### 12. EXCHANGE_POST_ITEMS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| post_item_id | 項目編號 | bigint | PK |
| post_id | 貼文 | bigint | FK → EXCHANGE_POSTS, Cascade |
| catalog_id | 卡面 | bigint | FK → CARD_CATALOG, Restrict |
| item_type | Offer / Want | varchar(10) | NOT NULL |
| quantity | 數量 | int | NOT NULL, > 0 |

交換貼文已實作於 migration 016。想出與想求各 0–20 種卡面，數量限 1–999，
同一貼文的 `(post_id, item_type, catalog_id)` 唯一。明細保存卡面種類與數量；寫入時檢查想出卡片的持有量、原始持有人、Available 狀態與已發布結果，不鎖卡。
發布／修改主表與明細以 Transaction 完成，作者身分取自 session，只有作者可編輯或刪除。
貼文刪除時連帶刪除意願明細與留言，不影響卡片或其他交易。

### 12.1 EXCHANGE_POST_COMMENTS

已實作於 migration 021。`comment_id`、`post_id`（刪貼文時 Cascade）、`member_id`（刪會員時 Cascade）、`body` varchar(1000)、`created_at`。
留言 1–1000 字，由舊到新顯示。留言者本人與貼文作者可刪除。留言不鎖卡、不建立交換申請。

### 13. EXCHANGE_REQUESTS

已實作於 migration 017。另有 submission_key／request_hash 供冪等送出，
updated_at、source_post_id（刪貼文時 Set Null）及 source_post_title 歷史快照。
Migration 018 新增 initiator_message／recipient_message，各 varchar(1000) NOT NULL DEFAULT 空字串。
發起申請、接受人回覆及重新協商時，依當下的 `site_settings.reply_hours` 計算期限，預設為 48 小時。Pending_Admin 不自動逾期。批次交換窗口只限制新選入的卡片。

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| request_id | 申請編號 | bigint | PK |
| initiator_id | 發起人 | bigint | FK → MEMBERS, Restrict |
| recipient_id | 接受人 | bigint | FK → MEMBERS, Restrict |
| created_at | 建立時間 | timestamp | NOT NULL |
| status | 處理階段 | varchar(25) | 見狀態機 |
| approved_at | 核准時間 | timestamp | |
| rejected_at | 拒絕時間 | timestamp | |
| reply_deadline_at | 回覆期限 | timestamp | NOT NULL |
| rejection_reason | 原因 | varchar(500) | |
| reviewed_by_admin_id | 審核管理員 | bigint | FK → MEMBERS, Set Null |

提案狀態語意：等待接受人回覆、等待發起人確認、等待管理員審核、重新協商中、交換成功、拒絕、取消、逾期取消。

### 14. EXCHANGE_REQUEST_ITEMS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| request_id | 申請 | bigint | PK, FK → EXCHANGE_REQUESTS, Cascade |
| card_instance_id | 實體卡 | bigint | PK, FK → CARD_INSTANCES, Restrict |

複合主鍵；一申請多卡，一卡可有多筆**歷史**交換明細。

### 15. SHIPMENTS

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| shipment_id | 出貨單編號 | bigint | PK |
| member_id | 收件會員 | bigint | FK → MEMBERS, Restrict |
| created_at | 建立時間 | timestamp | NOT NULL |
| shipped_at | 實際出貨 | timestamp | |
| status | 狀態 | varchar(20) | 未出貨／已出貨／取消 |
| cancelled_at | 取消時間 | timestamp | |
| cancellation_reason | 取消原因 | varchar(500) | |
| international_shipping_fee | 國際運費 | int | NOT NULL, ≥ 0 |
| created_by_admin_id | 建立管理員 | bigint | FK → MEMBERS, Restrict |

建立後**不可改卡片明細**；要改只能取消再建。待出貨及已出貨的單據均可取消，原有出貨時間保留。

### 16. SHIPMENT_ITEMS（Weak Entity）

| Column | Meaning | Type | Key / Constraint |
|---|---|---|---|
| shipment_id | 出貨單 | bigint | PK, FK → SHIPMENTS, Cascade |
| card_instance_id | 實體卡 | bigint | PK, FK → CARD_INSTANCES, Restrict |

取消出貨單後明細仍保留歷史；同一時間一張卡只能在一筆**有效**出貨單（需 Transaction／約束保證）。

---

## 狀態碼實作建議（英文存 DB）

| 欄位 | 建議英文碼 | 介面顯示 |
|---|---|---|
| MEMBERS.approval_status | Pending / Approved / Rejected | 註冊審核中／通過／拒絕 |
| MEMBERS.account_status | Active / Suspended / Blacklisted | 正常／違規停權／黑名單 |
| DRAW_BATCHES.status | Scheduled / Open / Closed / Cancelled | 未開始／進行中／截止／取消 |
| ORDER_APPLICATIONS.status | Pending / Approved / Revision_Required / Rejected | 申請中／通過／補正／拒絕 |
| ORDERS.status | Pending_Draw / Drawing / Completed | 待抽／抽取中／抽取完成 |
| DRAW_RESULTS.status | Draft / Published | 待發布／已發布 |
| CARD_INSTANCES.exchange_status | Available / Locked / Exchanged | 可交換／鎖定／已交換 |
| EXCHANGE_REQUESTS.status | Pending_Recipient / Pending_Initiator / Pending_Admin / Renegotiating / Approved / Rejected / Cancelled / Expired | 對應提案語意 |
| SHIPMENTS.status | Pending / Shipped / Cancelled | 未出貨／已出貨／取消 |

---

## 需用 Transaction 的操作（提案重點）

1. **核准代抽申請**：檢查狀態 → 建立 ORDERS（帶 snapshot）→ 更新申請狀態  
2. **登錄抽卡結果**：驗證系列與剩餘抽數 → 建立 DRAW_RESULTS → 建立 N 筆 CARD_INSTANCES → 必要時更新 ORDERS.status  
3. **發起／回覆交換**：檢查資格與交換窗口 → 更新 exchange_status 為 Locked → 寫入 EXCHANGE_REQUEST(_ITEMS)  
4. **核准交換**：檢查鎖定與資格 → 交換 current_owner_id → 更新狀態／解鎖／標記已交換  
5. **建立出貨單**：確認持有、未鎖、未在其他有效出貨 → 寫入 SHIPMENTS + SHIPMENT_ITEMS  
6. **取消出貨單**：待出貨或已出貨 → 更新狀態並保留出貨時間與明細歷史

---

## 設計決策定案（2026-11-12）

| 項目 | 結論 |
|---|---|
| **Q-DB1** `locked_by_request_id` | **不加**。鎖定用 `exchange_status`；鎖定來源用 `EXCHANGE_REQUEST_ITEMS` + 有效申請推導（與提案一致）。 |
| **Q-DB2** 誰提供的卡 | **暫不加** `provided_by`／`side`。目前傾向用 `original_owner_id` 對應 initiator／recipient（因只能換原始抽得、且只能換一次）。**仍觀望**：實作交換／歷史查詢時若發現不足再補欄位。 |
| **Q-DB3** 狀態碼 | **DB 存英文碼**，UI 顯示繁中（見上表）。 |
| **Q-DB4** `unit_draw_cnt_snapshot` | **不加**；有申請或正式訂單後，應用層禁止改批次 `unit_draw_cnt`。 |
| **Q-DB5** 交換取消 | **跟提案**：對方尚未回覆前，發起人可取消並解鎖；對方已回覆或進入管理審核後，須管理員協助。 |

### Q-DB2 觀望備註

- 進行中／歷史：在「僅原始卡可換、僅能換一次」不變的前提下，`original_owner_id` 可穩定代表提供者。  
- 若日後放寬再交換規則，或歷史報表／稽核難寫，再考慮於 `EXCHANGE_REQUEST_ITEMS` 增加 `provided_by_member_id`（或 `side`）。  
- 實作交換模組時請回頭複核本項，不要默認已永久定案。

---

## API 與資料庫欄位

Repository 將資料庫欄位 `unit_draw_cnt`、`exchange_start_at` 轉為 API 欄位 `unit_draw_count`、`exchange_open_at`。API 格式見 [API 規格](api-spec.md)。

## 相關檔案

- `database/migrations/`：正式 Schema
- `database/seed.sql`：基礎資料
- `database/formal/generate.sql`：期末展示資料
- 原始 PDF：`docs/sources/DB_proposal.pdf` 
