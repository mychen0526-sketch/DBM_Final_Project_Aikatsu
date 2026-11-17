# 正式卡面資料

`encore-1-starter.json` 收錄已人工核對的第 1 彈全部 85 張通常卡，
來源為[アイカツ！アンコール官方圖鑑](https://dcd.aikatsu.com/encore/cardlist/?search=true&series=629001&display=1&sort=1)。
2026-11-18 核對時，該清單共 85 張，卡號為 `E1-01_PR`～`E1-85_N`。
不含平行卡與促銷卡；保留原檔名，既有匯入指令可繼續使用。

收錄範圍：

- 稀有度：PR 22 張、R 27 張、N 32 張、ER 4 張。
- 角色：星宮莓、霧矢葵、紫吹蘭、大空明、姬石來希、音城諾艾爾、橋本環奈，
  以及ハナ、姫乃みえる、真未夢メエ、凛堂たいむ、和央パリン，共 12 位。
- 部位：上衣 22 張、裙子 20 張、褲子 2 張、鞋子 23 張、飾品 9 張、連身裝 5 張、全套 4 張。

角色沿用專案既有中文譯名，未確認中文譯名的角色保留日文；部位使用繁體中文。
中文服裝名稱為本專案譯名，不宣稱官方翻譯。
`character_name_original`、`outfit_name_original` 在資料檔保留逐筆核對的日文原名；
資料庫及 API 使用顯示用的 `character_name`、`outfit_name`。
角色、稀有度、服裝及部位依官方正反面圖片確認，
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

新增其他系列或來源卡面時，請逐張核對資料，並同步更新來源網址、核對日期與收錄筆數。
