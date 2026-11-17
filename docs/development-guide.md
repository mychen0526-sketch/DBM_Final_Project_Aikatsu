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

## 示範身分

### 交換開發：會員基礎

資料庫啟動後，在根目錄執行（不會清空既有資料）：

```bash
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/migrations/002_members.sql
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu -f /database/seeds/members.sql
```

這兩個檔案需明確執行；目前 `db:migrate` 只跑 001，Docker 首次初始化也只跑 001 與原有 seed。
示範會員 seed 可重跑，且不覆寫會員狀態。

```bash
curl http://127.0.0.1:8787/api/me
curl -H 'X-Demo-Account: aoi' http://127.0.0.1:8787/api/me
```

兩次應回傳不同會員 ID。前端可呼叫 `services/api/me.ts` 的 `getMe('aoi')`。
前台右上角可切換小櫻、小葵或管理員；DemoAuthContext 會呼叫 `/api/me`，
顯示資料庫中的暱稱與會員 ID，後續 API 自動帶上所選的 `X-Demo-Account`。
切換期間暫停頁面內容，失敗可重試；重新整理預設回小櫻。
進入 `/admin` 時使用管理員示範帳號，返回前台則恢復原先選擇。
其他交換／訂單等 Mock 頁面的資料尚未依會員區分，切換只建立 API 身分基礎。
新的交換路由可套用 `requireMember`，並以 `c.get('member').id` 作為操作會員，
不要使用請求 body 的會員 ID 作為身分。此 middleware 會檢查審核／停權狀態，
且只允許開發環境使用；正式登入仍待實作。

前端 Layout 可切換示範角色；API Client 會帶：

```http
X-Demo-Role: user
X-Demo-Role: admin
```

僅供開發。正式環境改 LINE Login。

## HTML 原型

`reference/系統前端示意v4.html` 是互動與風格參考，不是正式架構。實作時優先沿用其粉紅風格與操作邏輯，但以元件化方式重寫。

## 常見問題

### 前端顯示無法連線後端

先確認 `wrangler dev` 已啟動，且瀏覽器請求的是同網域 `/api`（走 Vite proxy）。

### 修改 shared 型別後前端沒更新

Vite 透過 alias 指向 `shared/src`；若異常可重啟 `dev:frontend`。
