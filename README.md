# ゆうとアイカツ（Yuto Aikatsu）

日本偶像卡片遊戲的**代抽、收藏、交換與出貨**管理系統。  
大學資料庫管理課程期末專案。

## 目前進度：Phase 1

已完成可擴充的前後端骨架：

- React + TypeScript + Vite 前端（User／Admin 獨立 Layout）
- Cloudflare Workers + Hono 後端
- `GET /api/health`、`GET /api/draw-batches`（Mock）
- 前端實際呼叫後端並顯示代抽批次
- Monorepo、共用型別、開發文件

尚未連接 Neon／R2／LINE Login；完整業務功能分階段實作。

## 快速開始

```bash
npm install
```

開兩個終端機：

```bash
npm run dev:backend
npm run dev:frontend
```

- 前端：http://127.0.0.1:5173
- API：http://127.0.0.1:8787/api/health

進入首頁或「代抽下單」可看到由 API 回傳的批次資料。

## 目錄

```text
frontend/    React 前端
backend/     Workers API
shared/      共用 TypeScript 型別
database/    Schema / migrations（後續）
docs/        架構與 API 文件
reference/   HTML 前端原型（參考用）
```

## 文件

- [架構說明](docs/architecture.md)
- [API 規格](docs/api-spec.md)
- [開發指南](docs/development-guide.md)
- [資料庫規劃](docs/database.md)

## 技術決策（Phase 1 已確認）

| 項目 | 選擇 |
|---|---|
| Monorepo | npm workspaces |
| 本機 API | wrangler dev |
| DB 存取（規劃） | postgres.js |
| 開發期身分 | `X-Demo-Role` 標頭 |
| 前後台 | 同一 React app、不同 Layout |
| 交換開放時間 | 放在 `DRAW_BATCHES` |

## 團隊

四人分工見 `docs/architecture.md`。請先讀 `docs/development-guide.md` 再開發自己的模組。
