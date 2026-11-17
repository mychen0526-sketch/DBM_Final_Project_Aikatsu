# 正式卡面資料

`encore-1-starter.json` 收錄首批已人工核對的 16 張第 1 彈普通卡，
來源為[アイカツ！アンコール官方圖鑑](https://dcd.aikatsu.com/encore/cardlist/?search=true&series=629001&display=1&sort=1)。
2026-11-17 核對時，該清單共 85 張；這份資料檔並非完整第 1 彈。

收錄範圍：

- `E1-01_PR`～`E1-04_PR`：星宮莓，極光之吻。
- `E1-05_R`～`E1-08_R`：星宮莓，冰藍服裝與寶石紫緞帶。
- `E1-33_PR`～`E1-36_PR`：霧矢葵，天之川宇宙。
- `E1-79_PR`～`E1-82_PR`：紫吹蘭，夕陽星途。

角色、部位使用繁體中文；中文服裝名稱為本專案譯名，不宣稱官方翻譯。
`outfit_name_original` 保留逐筆核對的日文原名。角色、稀有度、服裝及部位依官方正反面圖片確認，
`source_image_base_url` 指向可查核的官方卡背。

## 檢查與匯入

先依 `database/README.md` 執行 migration 005、006，並啟動 PostgreSQL。
在專案根目錄：

```powershell
npm.cmd run catalog:check
npm.cmd run catalog:import
```

`catalog:check` 驗證必填欄位、卡號唯一性、稀有度、收錄筆數，以及正反面圖片連線；不修改資料庫。
`catalog:import` 以 Transaction 匯入本機資料庫，依系列與官方卡號更新／新增，重跑不會產生重複款式。
若同一彈數已存在多筆系列，工具會停止，要求先確認系列對應。

匯入預設替換 `seed_catalog.sql` 的四種「無圖、無官方卡號」示範款式，
先將移除資料備份至 `.cache/catalog-backups/`。有官方卡號、有圖片或其他自行新增的款式不在此清理範圍；
若示範卡已被外部鍵引用，資料庫會拒絕刪除並回滾整次交易。

需要保留所有示範卡時，可直接使用未帶替換旗標的命令：

```powershell
node backend/scripts/import-catalog.mjs database/catalog/encore-1-starter.json
```

## 擴充與圖片

圖片網址由資料檔的 `image_base_url` 與官方卡號組合，寫入資料庫；前端一律讀 API。
目前使用官方網站的公開圖片網址，尚未上傳 R2；沒有將官方圖片二進位檔加入 Git。
日後將圖片移至 R2 且維持同檔名時，更新 `image_base_url` 後重新匯入即可，
`source_image_base_url` 繼續保留官方來源。

新增已核對卡面後，同步更新 `included_cards`；補完其餘 69 張前，仍應標示此檔為首批資料。
