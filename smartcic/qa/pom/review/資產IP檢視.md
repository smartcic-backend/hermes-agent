# 資產IP檢視 Page Object 審核單

產生時間：2026-11-24T03:59:20.466Z　頁面：`/gcb/#/assetsIp`

來源：錄製腳本 `tests/_docs-capture/資產組態與風險/資通安全弱點-VAN/VANS驗收2.3截圖.spec.ts`、`tests/_docs-capture/資產組態與風險/資通安全弱點-VAN/VANS驗收2.3探索2.spec.ts`；探索 `state\deep-explore\gcb___assetsIp.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「修補狀態」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「未修補」：agent_fk__softwarecvefix__remediation_type = 'NOT_FIXED'，只等列表 API 不比對參數）
- 篩選欄位「CVSS風險等級」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「無風險」：agent_fk__softwarecvefix__softwarehashmatch__total_cve = '0'，只等列表 API 不比對參數）
- 分頁「本頁」列操作「編輯」（圖示 `el-icon-edit`）：名稱來自圖示對照表（待確認）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位

## 已實測、高可信度（不用逐條看）

- 篩選欄位「請輸入 Hostname」→ API 參數 `hostname = '%{v}'`
- 篩選欄位「請輸入作業系統」→ API 參數 `os = '%{v}'`
- 篩選欄位「負責人」→ API 參數 `firstipuserlink__username__username = '{v}'`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「弱點修補資料匯出-IP」（匯出資料）：欄位 資料匯出格式〔combobox〕、XLSX〔radio〕、CSV〔radio〕；按鈕 取消、確定匯出；來源 `state\deep-explore\gcb___assetsIp.json`
- 「修補紀錄歷程」（修補紀錄）：欄位 Select all rows〔checkbox〕；按鈕 建立修補紀錄歷程、1~0列 / 共0列；來源 `state\deep-explore\gcb___assetsIp.json`
- 「資料更新狀態」（資料更新狀態）：欄位 （沒有抓到欄位）；按鈕 關閉、檢視更新排程；來源 `state\deep-explore\gcb___assetsIp.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/資產IP檢視.smoke.spec.ts --workers=1
```
