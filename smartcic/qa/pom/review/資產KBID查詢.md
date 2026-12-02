# 資產KBID查詢 Page Object 審核單

產生時間：2026-11-24T04:00:52.275Z　頁面：`/gcb/#/KBID`

來源：錄製腳本 `tests/_docs-capture/資產組態與風險/資通安全弱點-VAN/VANS驗收2.3截圖.spec.ts`、`tests/_docs-capture/資產組態與風險/資通安全弱點-VAN/VANS驗收2.3探索2.spec.ts`；探索 `state\materials\2026-11-05\_deep\gcb___KBID.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「請輸入 IP」：low（面板上有，但錄製沒用過，只等列表 API 不比對參數）
- 篩選欄位「請輸入 Hostname」：low（面板上有，但錄製沒用過，只等列表 API 不比對參數）
- 篩選欄位「請輸入作業系統」：low（面板上有，但錄製沒用過，只等列表 API 不比對參數）
- 篩選欄位「KBID」：low（面板上有，但錄製沒用過，只等列表 API 不比對參數）
- 篩選欄位「安裝說明」：low（面板上有，但錄製沒用過，只等列表 API 不比對參數）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位

## 已實測、高可信度（不用逐條看）


## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「資產 KBID 資料匯出」（匯出資料）：欄位 資料匯出格式〔select〕、匯出檔案格式〔radio〕、XLSX〔radio〕、CSV〔radio〕；按鈕 取消、確定匯出；來源 `state\materials\2026-11-05\_deep\gcb___KBID.json`
- 「安裝紀錄總覽」（row:(圖示 el-icon el-button--primary.is-circle)，送出過）：欄位 請輸入欲搜尋的KBID〔text〕；按鈕 、、1~20列 / 共20列、關閉、1~0列 / 共0列；來源 `state\materials\2026-11-05\_deep\gcb___KBID.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/資產KBID查詢.smoke.spec.ts --workers=1
```
