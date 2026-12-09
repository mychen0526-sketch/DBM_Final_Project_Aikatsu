# 系統架構

## 總覽

```text
React (Vite) ──HTTP / JSON──> Cloudflare Workers (Hono，展示時使用 Wrangler 本機啟動)
                                      │
                                      ├─ 驗證角色與業務規則
                                      └─ repositories / postgres.js ──> Docker PostgreSQL 16

圖鑑頁 ──> Vite 開發代理 ──> 本機 Node.js 分析服務 ──> Docker MongoDB
```

圖鑑篩選事件只在 Vite 開發模式送出，且變更後須保留至少一項篩選條件。
操作紀錄寫入 `yuto_analytics.catalog_filter_events`。報告使用的模擬事件由腳本寫入 `yuto_analytics_simulation.catalog_filter_events`。啟動方式見 [README](../README.md) 的 MongoDB 展示說明。

前端**不可**直接連線 PostgreSQL，也不可暴露資料庫或私密金鑰。

## Monorepo 結構

| 套件 | 說明 |
|---|---|
| `frontend/` | React + TypeScript + Vite + React Router |
| `backend/` | Cloudflare Workers + Hono REST API |
| `shared/` | 共用 API／領域型別 |
| `database/` | migrations、seed、圖鑑與展示資料 |
| `docs/` | 架構與開發文件 |
| `reference/` | HTML 原型，僅供 UI／流程參考 |

## 前端組織

- `layouts/UserLayout.tsx`：會員側欄 + 手機底欄
- `layouts/AdminLayout.tsx`：管理員選單
- `pages/user/*`、`pages/admin/*`：一頁一檔，方便組員分開開發
- `components/`：共用 UI
- `services/api/`：業務 API 呼叫入口。圖鑑分析事件由圖鑑頁送往 Vite 開發代理。

## 後端分層

```text
routes → services → repositories → (Mock | PostgreSQL)
```

- 展示環境透過 `postgres.js` 執行 SQL，相關業務寫入使用資料庫交易。
- 代抽批次 repository 保留無資料庫連線設定時的 Mock 路徑。

## 身分與權限

目前採用帳號密碼登入與資料庫 session，入口為 `/login`。
密碼存於 `member_credentials`，session token 雜湊存於 `member_sessions`。
瀏覽器只持有 HttpOnly cookie，不保存角色 token 到 localStorage。

- `requireMember`：驗證 session、會員審核及停權狀態。
- `requireAdmin`：再檢查資料庫中的 `Admin` 角色。
- 前端路由守衛阻擋未登入及一般會員進入後台；後端獨立驗證權限。
- `X-Demo-Role`、`X-Demo-Account` 已停用；進入後台不會改變登入身分。
- 帳密註冊送出後須由管理員核准，核准且帳號有效後才能登入。

## 本機 PostgreSQL

使用 `npm run db:up` 啟動 Docker PostgreSQL，並將 Workers 的 `DATABASE_URL` 指向本機資料庫。首次展示安裝依 [README](../README.md) 執行 `npm run db:setup-demo`，套用 migration 001～025 並匯入展示資料。

## 四人分工（目錄邊界）

| 角色 | 主要範圍 |
|---|---|
| 組長 | Layout、共用元件、Schema、核心訂單／交換 Transaction、整合 |
| 組員 A | 下單、我的訂單、圖鑑、我的卡片、抽卡結果 |
| 組員 B | 交換廣場、貼文、交換申請、雙方確認、交換審核 |
| 組員 C | 會員管理、出貨、運費、Dashboard |

盡量在各自 `pages/` 與對應 `routes/` 開發，避免改動其他模組核心檔。
