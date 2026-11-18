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
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/seeds/members.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/003_auth.sql
node backend/scripts/setup-local-auth.mjs
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/004_password_registration.sql
```

不會清空既有資料，也不會重設已存在的密碼。`db:migrate` 目前只跑 001，
Docker 第一次初始化也只跑 001 與原有 seed，後續 migration 需明確執行。

本機測試帳號（僅供開發，勿用於公開部署）：

| 帳號 | 密碼 | 角色 |
|---|---|---|
| sakura | Sakura2026! | 會員甲 |
| aoi | Aoi2026! | 會員乙 |
| admin | Admin2026! | 管理員 |

開啟 `/login` 輸入帳號密碼，角色由資料庫決定，沒有角色切換選單。
會員直接輸入 `/admin` 會返回前台；管理員 API 也會在後端再次驗證。
舊的 `X-Demo-Role` 與 `X-Demo-Account` 不再提供任何身分或權限。

密碼使用隨機 salt + PBKDF2-SHA256（600,000 次）儲存。
登入後使用 HttpOnly、SameSite=Strict cookie；HTTPS／非開發環境加 Secure。
資料庫只保存 session token 的 SHA-256 雜湊，有效期 8 小時，登出立即撤銷。
每次受保護請求重新查詢會員角色、審核與停權狀態。
同一帳號連續五次密碼錯誤會鎖定 15 分鐘。
變更資料的 API 要帶 `X-Requested-With: YutoApp`，前端 client 自動加入。

新的交換路由使用 `requireMember`，以 `c.get('member').id` 取得操作會員，
不要從請求 body 取得登入身分。前端 `useAuth()` 取得登入會員。
會員端已停止將共用 Mock 當作個人訂單、收藏、交換或出貨紀錄。
這些業務表／API 尚未實作，`useMemberRecords` 目前為各登入會員提供空集合，
不做假資料帳號例外，也不在瀏覽器建立假交易。它是待串接邊界，並非資料庫查詢或完整業務實作。
日後須改為由 session 識別會員的 `/api/me/*` 查詢，並在 SQL 加入會員／卡片所有權條件；
不能把 API 錯誤或未載入狀態當作空資料。
交換廣場僅保留已標示的公開貼文範例，刊登／發起交換暫停，個人卡片與申請數皆為零。
一般會員可從 `/register` 註冊；帳號為 3–32 個英文、數字或底線（不區分大小寫），
密碼 12–128 字元，並填寫本名、唯一暱稱與唯一電話（8–15 碼數字，可加 + 國碼）。
註冊一律建立 User / Pending / Active，不會自動登入，也不接受前端指定角色或審核狀態。
管理員登入後，在 `/admin/approvals` 的「會員加入審核」核准或拒絕；核准後新會員才可登入。
營運總覽的會員總數、待審數，及「會員資料」列表均從資料庫讀取。
會員資料頁支援搜尋、檢視、停權與恢復；註冊核准／拒絕統一在待辦審核處理。
停權會撤銷該會員所有 session，恢復後需重新登入。
總覽的訂單、交換、出貨資料仍為 Mock，畫面已標示；待辦總數含這些示範數字。
帳密會員的 `line_user_id` 為 NULL；重設密碼與 LINE Login 尚未實作。

後端啟動後可以驗證登入與權限（自動建立並清除臨時會員）：

```bash
node backend/scripts/smoke-auth.mjs
node backend/scripts/smoke-registration.mjs
node backend/scripts/smoke-admin-members.mjs
node backend/scripts/smoke-shipping.mjs
```

實作參考：[OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。

## HTML 原型

`reference/系統前端示意v4.html` 是互動與風格參考，不是正式架構。實作時優先沿用其粉紅風格與操作邏輯，但以元件化方式重寫。

## 卡面圖鑑（組員 A）

- 頁面：`frontend/src/pages/user/CatalogPage.tsx`（`/catalog`）。
- API 呼叫：`frontend/src/services/api/catalog.ts`，統一使用 `apiRequest` 呼叫 `GET /api/catalog`。
- 共用型別：`shared/src/catalog.ts`；卡面與系列由後端 JOIN 後回傳。
- 前端依完整回傳資料產生彈數、角色、稀有度與部位選項；四種條件可同時使用，以 AND 比對。
- 篩選目前在前端完成，API 回傳完整圖鑑；選項保持完整，讓使用者可以自由調整條件。
- 「清除篩選」可一次重設四種條件，並即時顯示符合條件的卡面數量／總數。
- 頁面顯示載入、失敗重試、空列表及查無符合條件卡面的狀態。
- 卡片使用 `image_url` 顯示圖片；未設定網址或圖片載入失敗時顯示預留圖示。
- 有官方卡號時顯示 `card_code`，並提供 `source_url` 查核原始資料。
- 本機建表及測試資料匯入方式見 `database/README.md`，API 契約見 `docs/api-spec.md`。

正式資料收錄第 1 彈全部 85 張通常卡（不含平行卡及促銷卡），資料檔為 `database/catalog/encore-1-starter.json`。
執行 `npm run catalog:check` 可預覽並確認圖片連線，`npm run catalog:import` 可重複匯入。
匯入會備份及替換已知無圖示範款式，其他資料保留；中文服裝名為專案譯名，資料檔保留日文原名。
目前使用官方圖片網址，R2 尚未串接。來源、收錄範圍與擴充方式見 `database/catalog/README.md`。

後續整理正式資料時可參考[官方圖鑑](https://dcd.aikatsu.com/encore/cardlist/?search=true&series=629001&display=1&sort=1)，
將系列、角色、稀有度、服裝、部位對應至資料表欄位；匯入後即可出現在相應的篩選選項中。
圖片依 R2 規劃儲存，資料庫保留圖片網址。

## 常見問題

### 前端顯示無法連線後端

先確認 `wrangler dev` 已啟動，且瀏覽器請求的是同網域 `/api`（走 Vite proxy）。

### 修改 shared 型別後前端沒更新

Vite 透過 alias 指向 `shared/src`；若異常可重啟 `dev:frontend`。
