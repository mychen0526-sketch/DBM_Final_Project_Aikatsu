# 開發指南

## 環境需求

- Node.js 20+
- npm 10+（本專案使用 npm workspaces）

## 安裝

在專案根目錄：

```bash
npm install
```

## 啟動（兩個終端機）

### 1. 後端（Cloudflare Workers）

```bash
npm run dev:backend
```

預設：`http://127.0.0.1:8787`

驗證：

```bash
curl http://127.0.0.1:8787/api/health
curl http://127.0.0.1:8787/api/draw-batches
```

### 2. 前端（Vite）

```bash
npm run dev:frontend
```

預設：`http://127.0.0.1:5173`

Vite 已將 `/api` proxy 到 `8787`，前端可直接呼叫 `/api/...`。

## Windows 注意

根目錄的 `dev:all` 使用 `&`，在 PowerShell 可能不如預期。建議分開開兩個終端機執行 `dev:backend` 與 `dev:frontend`。

## 環境變數

參考根目錄 `.env.example`。目前前後端用 Mock／本機 API 時，可不設變數。

請勿把真實金鑰、資料庫密碼 commit 進 Git。

## 本機暫時資料庫（Docker Postgres，先不用 Neon）

需要練習 SQL／Transaction、又不想先申請 Neon 時：

```bash
npm run db:up
```

- 連線：`postgresql://yuto:yuto_dev@127.0.0.1:5433/yuto_aikatsu`（主機埠 5433）
- Schema：`database/migrations/`
- 種子：`npm run db:seed`
- 說明：`database/README.md`、`backend/src/db/README.md`

API 預設仍可走 Mock；之後 repositories 改查 SQL 時，只換資料來源，不改前端契約。

## 新增功能建議流程

1. 若有新 API：先在 `docs/api-spec.md` 與 `shared/` 定義型別
2. 後端：`routes` → `services` → `repositories`（可先 Mock）
3. 前端：在 `services/api/` 加函式，再於對應 `pages/` 使用
4. **不要**在 React 元件裡寫 SQL 或散落硬編碼假資料

## 會員登入與權限

先啟動資料庫，再在根目錄執行一次：

```bash
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/002_members.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/003_auth.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/004_password_registration.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/022_member_registration_identifiers.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/024_remove_member_line_user_id.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/025_remove_member_id_counter.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/seeds/members.sql
node backend/scripts/setup-local-auth.mjs
```

不會清空既有資料，也不會重設已存在的密碼。`db:migrate` 目前只跑 001，
Docker 第一次初始化也只跑 001 與原有 seed，後續 migration 需明確執行。

本機測試帳號（僅供開發，勿用於公開部署）：

| 帳號 | 密碼 | 角色 |
|---|---|---|
| sakura | Sakura2026! | 會員甲 |
| aoi | Aoi2026! | 會員乙 |
| admin | Admin2026! | 管理員 |

### 第一彈喊單測試集（組員共用）

載入截圖整理的 32 位會員＋匯款／訂單／部分實體卡（`member_id=1` 為 Admin，其餘 +1）。  
需已執行正式 migration **007～011** 與第 1 彈圖鑑：

```powershell
npm run seed:yuto-batch1
```

詳見 `yuto_seed_members_orders/yuto_seed_readme.md`。  
腳本會清空並重建 `members` 與訂單相關表；匯入後用 `admin`／`m02`…`m33`（密碼見該 README）。  
此 seed **取代**上方 sakura／aoi 示範帳，但 `admin`／`Admin2026!` 仍可用。

開啟 `/login` 輸入帳號密碼，角色由資料庫決定，沒有角色切換選單。
會員直接輸入 `/admin` 會返回前台；管理員 API 也會在後端再次驗證。
舊的 `X-Demo-Role` 與 `X-Demo-Account` 不再提供任何身分或權限。

密碼使用隨機 salt + PBKDF2-SHA256（600,000 次）儲存。
登入後使用 HttpOnly、SameSite=Strict cookie；HTTPS／非開發環境加 Secure。
資料庫只保存 session token 的 SHA-256 雜湊，有效期 8 小時，登出立即撤銷。
每次受保護請求重新查詢會員角色、審核與停權狀態。
變更資料的 API 要帶 `X-Requested-With: YutoApp`，前端 client 自動加入。

新的交換路由使用 `requireMember`，以 `c.get('member').id` 取得操作會員，
不要從請求 body 取得登入身分。前端 `useAuth()` 取得登入會員。
會員端已停止將共用 Mock 當作個人訂單、收藏、交換或出貨紀錄。
代抽申請、正式訂單與收藏已改接 `/api/me/order-applications`、`/api/me/orders`、`/api/me/cards`；首頁摘要也讀取這三個 API。
出貨紀錄讀取 `/api/me/shipments`，由 session 識別收件會員；不再使用示範出貨紀錄。
交換廣場使用真實貼文 API（需 migration 016），不顯示範例貼文。
正式交換申請已接上資料庫（migration 017），不再使用 `useMemberRecords` 的空集合。
後續交換申請 API 必須以 session 限制會員身分及卡片所有權；不能把 API 錯誤當作空資料。
一般會員可從 `/register` 註冊；帳號為 3–32 個英文、數字或底線（不區分大小寫），
密碼 8–128 字元，並填寫本名、暱稱與 09 開頭的 10 碼手機號碼。遭拒的申請會保留歷史，手機、暱稱和帳號可重新使用。
註冊一律建立 User / Pending / Active，不會自動登入，也不接受前端指定角色或審核狀態。
管理員登入後，在 `/admin/approvals` 的「會員加入審核」核准或拒絕；核准後新會員才可登入。
營運總覽的會員總數、待審數，及「會員資料」列表均從資料庫讀取。
會員資料頁支援搜尋、檢視、停權與恢復；註冊核准／拒絕統一在待辦審核處理。
停權會撤銷該會員所有 session，恢復後需重新登入。
營運總覽透過 `/api/admin/dashboard` 讀取正式訂單、待審付款、已發布抽卡進度與待出貨數。
待辦總數加總待審會員、待審付款與 Pending_Admin 交換申請；請會員補正中的付款不計入。
會員使用帳號密碼登入，已移除未使用的 LINE 登入識別欄位；重設密碼與 LINE Login 尚未實作。
會員編號由 PostgreSQL sequence 自動配發，允許跳號；套用 migration 025 後不再使用獨立計數器與配號 Trigger。

後端啟動後可以驗證登入與權限（自動建立並清除臨時會員）：

```bash
node backend/scripts/smoke-auth.mjs
node backend/scripts/smoke-registration.mjs
node backend/scripts/smoke-admin-members.mjs
node backend/scripts/smoke-shipping.mjs
```

一次跑完已實作 API 的情境（需後端與資料庫已啟動，不會清空既有會員或訂單）：

```bash
npm run test:api
```

涵蓋登入、註冊審核、會員、系列、圖鑑校正、系統設定、批次、代抽申請與審核、匯款補正、手動建單、抽卡、出貨、交換貼文與交換申請。各腳本只清除自己建立的暫存資料；系統設定若有改動會在該腳本結束前還原。

實作參考：[OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。

## HTML 原型

`reference/系統前端示意v4.html` 是互動與風格參考，不是正式架構。實作時優先沿用其粉紅風格與操作邏輯，但以元件化方式重寫。

## 卡面圖鑑（組員 A）

- 頁面：`frontend/src/pages/user/CatalogPage.tsx`（`/catalog`）。
- API 呼叫：`frontend/src/services/api/catalog.ts` 與 `card-series.ts`，統一使用 `apiRequest` 呼叫 `GET /api/catalog`、`GET /api/card-series`。
- 共用型別：`shared/src/catalog.ts`；卡面與系列由後端 JOIN 後回傳。
- 彈數選項讀取系列 API，顯示各彈已匯入的款式數；尚無卡面與停用的歷史系列也可查閱。系列停用與代抽批次是否開放為不同條件。
- 角色、稀有度與服裝類型選項依完整圖鑑產生；系列、屬性、品牌、角色、稀有度與服裝類型可同時使用，以 AND 比對。
- 卡面圖鑑與我的卡片皆使用「服裝類型」篩選，將「裙子」「褲子」合併為「下身」選項，選取時一併查詢兩者；資料庫與 API 的原始 `part` 欄位保留細項。
- 篩選目前在前端完成，API 回傳完整圖鑑；選項保持完整，讓使用者可以自由調整條件。
- 「清除篩選」可一次重設四種條件，並即時顯示符合條件的卡面數量／總數。
- 頁面顯示載入、失敗重試、空列表及查無符合條件卡面的狀態。
- 卡片使用 `image_url` 顯示圖片；未設定網址或圖片載入失敗時顯示預留圖示。
- 卡面以 `card_code` 官方卡號顯示，不在圖鑑、收藏或選單顯示 C 開頭內部編號；未設定時顯示提示，並提供 `source_url` 查核原始資料。
- 本機建表及測試資料匯入方式見 `database/README.md`，API 契約見 `docs/api-spec.md`。

正式資料收錄第 1 彈全部 85 張通常卡（不含平行卡及促銷卡），資料檔為 `database/catalog/encore-1-starter.json`。
執行 `npm run catalog:check` 可預覽並確認圖片連線，`npm run catalog:import` 可重複匯入。
匯入會備份及替換已知無圖示範款式，其他資料保留；中文服裝名為專案譯名，資料檔保留日文原名。
目前使用官方圖片網址，R2 尚未串接。來源、收錄範圍與擴充方式見 `database/catalog/README.md`。

後續整理正式資料時可參考[官方圖鑑](https://dcd.aikatsu.com/encore/cardlist/?search=true&series=629001&display=1&sort=1)，
將系列、角色、稀有度、服裝、部位對應至資料表欄位；匯入後即可出現在相應的篩選選項中。
圖片依 R2 規劃儲存，資料庫保留圖片網址。

## 代抽申請（組員 A）

先依序執行 migration 007、008，步驟見 `database/README.md`。
會員在 `/order` 選擇批次與 1～10 個計價單位，填寫後五碼、實際金額及匯款時間，再送出申請。
後端從 session 取得會員，以批次資料重新計算抽數及金額，在同一交易建立申請與付款回報。
開放期間與取消狀態由後端再次檢查；申請成立後凍結該批次每單位抽數，改價不回寫舊申請。
不新增 `unit_draw_cnt_snapshot`，沿用資料庫設計決策 Q-DB4。
前端每份申請使用 UUID；連線結果不明時保留相同資料及 UUID 重試，並提供「我的訂單」查核入口。
`/orders` 的申請與正式訂單列表讀真實 API，支援載入、錯誤重試及空列表，並顯示已發布的抽卡結果。
管理員於 `/admin/approvals` 核准、拒絕或請會員補正 Pending 申請；拒絕與補正皆需填原因。
回報合計與應付不同時仍可核准，訂單金額用申請時的單價快照；會員須有效、批次不可已取消。訂購期間已截止仍可處理之前送出的申請。
審核攜帶當時看到的付款編號；付款更新或已被其他管理員審核時回傳 409，應重新整理確認。
申請列鎖與來源申請 Unique 約束避免重複建單；更新審核狀態與建立訂單在同一交易，失敗一起回滾。
正式訂單顯示在 `/admin/orders` 和會員自己的 `/orders`，金額採申請時的單價快照。
手動建單見下節；抽卡模組另見「抽卡結果與收藏」。
首頁個人摘要已串接申請、訂單與收藏，詳見「會員首頁摘要」。

本機後端啟動後可執行 `node backend/scripts/smoke-order-applications.mjs`，
測試會建立並清除專用會員、批次與申請，檢查會員隔離、後端計價、並行重試、交易回滾及批次限制。
審核流程另以 `node backend/scripts/smoke-order-review.mjs` 驗證權限、付款一致性、並行審核、
審核稽核欄位、交易回滾與正式訂單的會員隔離，並清除測試資料。

## 匯款資料補正（組員 A）

先執行 migration 011，新增補正識別碼、回報鏈與補正稽核欄位，既有回報保留。
管理員於 `/admin/approvals` 按「請會員補正」並填寫說明，申請改為 Revision_Required。
會員在 `/orders` 的原申請按「回報另一筆匯款」，填這次新匯出的後五碼、金額與時間；送出後回到 Pending，等待重新審核。
補正不更改申請的批次、抽數、單價與應付金額，也不修改已經回報的匯款；已截止批次可再回報，已取消批次不可。
每次補正新增一筆付款，舊的一筆與補正說明、管理員、時間都保留。回報合計與應付不同時，管理員仍可依實際對帳成立訂單。
申請列鎖、UUID 及回報鏈唯一索引防止並行重複；審核仍須核對最新付款編號。
送出結果不明時保留相同內容及 UUID，可關閉後再按「繼續確認補正」，或重新整理申請查核。
舊 UUID 重試只確認已收到，不會把已核准、拒絕或再次待補正的申請重設為 Pending。
本機測試：`node backend/scripts/smoke-payment-revisions.mjs`，涵蓋權限隔離、稽核、重複／並行送出、多次補正、快照計價及交易回滾。

## 管理員手動建單（組員 A）

先執行 migration 010，會加上手動建單識別碼與管理員欄位，不清空既有訂單。
在 `/admin/orders` 的「管理員新增訂單」選已核准且正常的會員、非取消批次與抽數。
可補登已截止批次，建立時間由伺服器記錄目前時間；目前沒有自訂歷史單價或回填建立日期的欄位。
金額採批次目前單價按抽數比例計算，四捨五入至元；不直接採用前端傳來的總額。
前端附上確認過的單價與單位抽數，若與鎖定批次後讀到的資料不同，回傳 BATCH_PRICE_CHANGED，重新讀價確認。
以同一管理員＋UUID 防止重複建立；回應未確認時保留相同內容重試，關閉表單後仍可繼續確認同一筆。
訂單的 application_id 為 NULL、狀態為 Pending_Draw，created_by_admin_id 為實際登入管理員；不建立申請或付款。
建立後會員可查詢、管理員可登錄抽卡結果，來源顯示「管理員建立」。
已有申請或正式訂單後，不允許修改批次每單位抽數；改價不影響已建立訂單。
測試：`node backend/scripts/smoke-manual-orders.mjs`、`node --test backend/scripts/manual-order-pricing.test.mjs`。

## 抽卡結果與收藏（組員 A）

先依序執行各功能需要的 migration；抽卡功能新增 009，手動建單另需 010，不清空既有訂單。
管理員可從訂單管理的「登錄／查看結果」進入 `/admin/draw-results?order=O001`。
正式訂單欄位可直接打字搜尋訂單編號、會員暱稱與批次名稱，也可點箭頭查看全部訂單。
支援 O032、O32、32 等編號輸入、大小寫與全形字元；上下鍵＋Enter 選取，Esc 或離開欄位可回到原訂單。
搜尋時保留尚未儲存的卡面清單，未確認訂單時暫停登錄；選定不同訂單後才清空清單，依新訂單系列與剩餘抽數重新填寫。
卡面只能選訂單系列，數量不能超過剩餘抽數，單次最多 1,000 張。
卡面使用同一個可輸入的下拉欄位：輸入卡號、角色或服裝可篩選；點右側箭頭可展開目前系列的全部卡面。
支援官方卡號（E1-01_PR、E1-01PR、唯一的 E1-01），不分大小寫並接受全形字元；C 開頭內部編號不再作為選單輸入。
完整卡號唯一對應時自動選中；其他搜尋結果可用滑鼠或上下鍵＋Enter 選取。未選到有效卡面不能加入清單。
Enter 選取後移到張數，不會儲存草稿；Escape 收合選單，切換訂單會重設卡面欄位。
草稿以 JSONB 暫存卡面與數量並占用額度；不新增 `DRAW_RESULT_ITEMS`，也不提前建立卡片。
發布才建立 `CARD_INSTANCES`，原始與目前持有者都為訂單會員，交換狀態為 Available。
發布結果、清空草稿、建立實體卡及更新訂單進度使用同一交易；訂單列鎖避免並行超抽。
重複發布安全；未發布草稿可刪除重填。已有正式訂單的批次不能再改系列。
會員 `/orders`、`/cards` 只讀已發布資料；查詢依 session 與目前卡片所有權篩選，不採 query 傳入的會員。
我的卡片會顯示圖鑑圖片、獨立編號、動態彈數、狀態篩選與同款數量。
出貨管理和會員出貨紀錄使用 migration 012，共用每張費率使用 migration 013。
照片 R2 上傳待串接。

測試：`node backend/scripts/smoke-draw-results.mjs`。
整合測試自建並清除專用會員、訂單、卡面及結果，不改既有會員的結果。

## 會員首頁摘要（組員 A）

首頁 `/` 透過既有會員 API 顯示待處理申請（Pending／Revision_Required）、進行中訂單、已完成訂單、目前持有張數與卡面種類。
最近三筆正式訂單顯示已發布抽數；草稿不計入進度，待發布抽數為各訂單抽數減已發布抽數。
收藏以目前所有權為準，不以原始持有者或歷史抽數替代。
個人資料與開放批次獨立載入，任一部分失敗不影響另一部分，皆提供重新載入。
載入或失敗時不顯示假的零筆摘要；會員改變時立即隱藏舊摘要並取消前次查詢。
此步驟不新增資料表或 migration。系列 API 本機驗證：`node backend/scripts/smoke-card-series.mjs`。

## 常見問題

### 前端顯示無法連線後端

先確認 `wrangler dev` 已啟動，且瀏覽器請求的是同網域 `/api`（走 Vite proxy）。

### 修改 shared 型別後前端沒更新

Vite 透過 alias 指向 `shared/src`；若異常可重啟 `dev:frontend`。

## 交換貼文開發

套用 `database/migrations/016_exchange_posts.sql` 後，開啟 `/exchange`。
資料型別在 `shared/src/exchange-post.ts`，前端 API 入口在 `services/api/exchange-posts.ts`。
新會員初始沒有自己的貼文，但可瀏覽其他有效會員刊登的公開貼文。
刊登與編輯的想出、想求都可以不選。有選想出時，僅可從自己的原始持有且 Available 卡片選擇，數量不超過可提供張數；想求從圖鑑選擇。
兩側各 0–20 種、數量 1–999，同側不可重複卡面。後端再次核對持有量，前端不能繞過。
後端依 session 驗證作者，主表與明細在同一 Transaction 寫入；不鎖實體卡。
貼文留言在 `exchange_post_comments`（migration 021）。詳情視窗可新增留言；留言者與貼文作者可刪除。

```bash
node backend/scripts/smoke-exchange-posts.mjs
```

測試覆蓋 CRUD、跨帳號／管理員不可修改他人貼文、驗證、交易回滾、搜尋、分頁、停權與不鎖卡。
測試只允許本機 API／資料庫，建立的臨時會員及貼文會清除。

## 交換申請開發

型別在 `shared/src/exchange-request.ts`，前端 API 在 `services/api/exchange-requests.ts`。
會員頁沿用交換廣場的粉色卡片、選卡 checklist 和確認步驟；管理員審核統一放在待辦審核。
營運總覽的 pending_exchange_review 使用真實 Pending_Admin 筆數，納入待辦總數。

發起申請、接受人回覆及重新協商時，會依當下的 `site_settings.reply_hours` 計算期限，預設為 48 小時。已送管理員審核的申請不會自動逾期。
新選卡片須在批次交換窗口內，已存在的申請可於窗口結束後繼續處理。
取消僅限對方尚未回覆；之後由管理員協助取消。
重新協商只釋出接受人的卡，發起人原卡持續鎖定。
核准時保留 original_owner_id，移轉 current_owner_id、更新 acquired_at，卡片標記 Exchanged。
交換取得的卡不再進入可交換清單，但可出貨；出貨建立已支援 Available／Exchanged，排除 Locked。

Cron 與交換 API 共用過期清理函式。所有寫入使用 Transaction，卡片按 ID 排序鎖定，
並檢查有效出貨單；不得依賴前端篩選作為權限或資格驗證。

```bash
node backend/scripts/smoke-exchange-requests.mjs
```

### 申請送出與列表顯示

點「發起交換」只開啟選卡；完成第二步「送出申請並鎖卡」才寫入資料庫。
成功訊息使用 API 回傳的申請 ID，列表重設為「我發起的／全部狀態／第一頁」，
並高亮、定位新申請，避免先前的歷史／收到的申請篩選將新紀錄藏起來。
交換窗口未開放或截止時，選卡視窗會顯示原因並保持送出停用，不顯示成功訊息。

### 選卡留言

先套用 migration 018。ExchangeRequestComposer 在選卡下方提供選填留言與確認預覽，
發起申請寫入 initiator_message；接受人選卡時先顯示發起人留言，回覆寫入 recipient_message。
列表、詳情及管理員審核顯示雙方留言；文字以 React 純文字渲染，保留換行，不解析 HTML。
重新協商保留接受人上次留言並標示，下一次回覆更新該欄。初始發起留言不被對方改寫。
API 驗證選填字串與 1,000 字元上限，留言與選卡在同一 Transaction 寫入。
`smoke-exchange-requests.mjs` 覆蓋留言儲存、重讀、長度、型別、權限、冪等與協商後保留。

### 拒絕與管理員協助取消

交換申請的拒絕與管理員協助取消使用頁面內的原因表單，不依賴瀏覽器原生 prompt。
原因限 1–500 字元，確認送出後才呼叫 API；返回／關閉不變更申請。
送出時停用重複操作，失敗保留原因並在表單顯示錯誤，成功才關閉並重新載入列表。
會員拒絕申請共用相同表單，後端的權限、狀態驗證與解鎖交易維持不變。
