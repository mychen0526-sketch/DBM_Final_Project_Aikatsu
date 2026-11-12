# 系統架構

## 總覽

```text
React (Vite) ──HTTPS / JSON──> Cloudflare Workers (Hono)
                                      │
                                      ├─ 驗證角色與業務規則
                                      ├─ repositories（SQL / Mock）
                                      └─ Neon PostgreSQL

圖片檔案 ──> Cloudflare R2（DB 只存路徑／識別碼）
登入（後續）──> LINE Login
```

前端**不可**直接連線 PostgreSQL，也不可暴露資料庫或私密金鑰。

## Monorepo 結構

| 套件 | 說明 |
|---|---|
| `frontend/` | React + TypeScript + Vite + React Router |
| `backend/` | Cloudflare Workers + Hono REST API |
| `shared/` | 共用 API／領域型別 |
| `database/` | migrations、seed（後續） |
| `docs/` | 架構與開發文件 |
| `reference/` | HTML 原型，僅供 UI／流程參考 |

## 前端組織

- `layouts/UserLayout.tsx`：會員側欄 + 手機底欄
- `layouts/AdminLayout.tsx`：管理員選單
- `pages/user/*`、`pages/admin/*`：一頁一檔，方便組員分開開發
- `components/`：共用 UI
- `services/api/`：唯一對外 API 呼叫入口

## 後端分層

```text
routes → services → repositories → (Mock | PostgreSQL)
```

- Phase 1：`repositories` 讀 `src/data/mocks/`
- 之後：改為 `postgres.js` + SQL／Transaction，routes／前端不必大改

## 身分與權限（Phase 1）

開發期使用標頭 `X-Demo-Role: user | admin`。

非正式驗證。正式環境：

1. LINE Login
2. 後端建立 session／token
3. 管理員 API 一律驗證 `Admin`
4. 不可只靠前端隱藏按鈕

## Mock → 本機 Postgres →（之後）Neon

1. 維持 `shared` 與 API 回應格式不變
2. 本機先用 Docker Postgres（`npm run db:up`），Schema 放 `database/migrations/`
3. 替換 repository 實作（SQL）；`DATABASE_URL` 指向本機
4. 之後 Neon：同一套 migration + 只換 `DATABASE_URL`
5. 前端繼續呼叫同一組 `services/api/*`

## 四人分工（目錄邊界）

| 角色 | 主要範圍 |
|---|---|
| 組長 | Layout、共用元件、Schema、核心訂單／交換 Transaction、整合 |
| 組員 A | 下單、我的訂單、圖鑑、我的卡片、抽卡結果 |
| 組員 B | 交換廣場、貼文、交換申請、雙方確認、交換審核 |
| 組員 C | 會員管理、出貨、運費、Dashboard |

盡量在各自 `pages/` 與對應 `routes/` 開發，避免改動其他模組核心檔。
