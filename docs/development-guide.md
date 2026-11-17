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

前端 Layout 可切換示範角色；API Client 會帶：

```http
X-Demo-Role: user
X-Demo-Role: admin
```

僅供開發。正式環境改 LINE Login。

## HTML 原型

`reference/系統前端示意v4.html` 是互動與風格參考，不是正式架構。實作時優先沿用其粉紅風格與操作邏輯，但以元件化方式重寫。

## 卡面圖鑑（組員 A）

- 頁面：`frontend/src/pages/user/CatalogPage.tsx`（`/catalog`）。
- API 呼叫：`frontend/src/services/api/catalog.ts`，統一使用 `apiRequest` 呼叫 `GET /api/catalog`。
- 共用型別：`shared/src/catalog.ts`；卡面與系列由後端 JOIN 後回傳。
- 前端依回傳資料產生彈數選項，並顯示載入、失敗重試及空列表狀態。
- 卡片使用 `image_url` 顯示圖片；未設定網址或圖片載入失敗時顯示預留圖示。
- 本機建表及測試資料匯入方式見 `database/README.md`，API 契約見 `docs/api-spec.md`。

後續整理正式資料時可參考[官方圖鑑](https://dcd.aikatsu.com/encore/cardlist/?search=true&series=629001&display=1&sort=1)，
將系列、角色、稀有度、服裝、部位對應至資料表欄位；後續可增加角色、稀有度與部位篩選。
圖片依 R2 規劃儲存，資料庫保留圖片網址。

## 常見問題

### 前端顯示無法連線後端

先確認 `wrangler dev` 已啟動，且瀏覽器請求的是同網域 `/api`（走 Vite proxy）。

### 修改 shared 型別後前端沒更新

Vite 透過 alias 指向 `shared/src`；若異常可重啟 `dev:frontend`。
