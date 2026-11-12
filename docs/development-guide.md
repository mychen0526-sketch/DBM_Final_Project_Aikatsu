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

參考根目錄 `.env.example`。Phase 1 通常不需設定即可本機開發。

請勿把真實金鑰、資料庫密碼 commit 進 Git。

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

## 常見問題

### 前端顯示無法連線後端

先確認 `wrangler dev` 已啟動，且瀏覽器請求的是同網域 `/api`（走 Vite proxy）。

### 修改 shared 型別後前端沒更新

Vite 透過 alias 指向 `shared/src`；若異常可重啟 `dev:frontend`。
