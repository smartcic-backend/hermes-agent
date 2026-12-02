# 資產CVE弱點查詢 Page Object 審核單

產生時間：2026-11-24T03:59:17.826Z　頁面：`/gcb/#/assetRiskSearch`

來源：錄製腳本 `tests/_docs-capture/_缺陷截圖/缺陷截圖.spec.ts`；探索 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「CVSS風險等級」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「無風險」：agent_fk__software__softwarematch__total_cve = '0'，只等列表 API 不比對參數）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「發佈時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「請輸入 IP」→ API 參數 `ip = '%{v}'`
- 篩選欄位「請輸入 Hostname」→ API 參數 `hostname = '%{v}'`
- 篩選欄位「請輸入作業系統」→ API 參數 `os = '%{v}'`
- 篩選欄位「CVE-ID」→ API 參數 `agent_fk__software__softwarematch__cve_details__cve_id = '%{v}'`
- 篩選欄位「CPE 2.3」→ API 參數 `agent_fk__software__softwarematch__cpe_name = '%{v}'`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「CVE項目詳細資訊 / CVE-2026-9998」（CVE-2026-9998）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「資產清單」（1，送出過）：欄位 請輸入關鍵字〔text〕；按鈕 、、Expand this row、1~1列 / 共1列、關閉、Collapse this row；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「編輯標籤」（1 → Expand this row → row:(圖示 el-icon el-button--primary.is-link)）：欄位 IP〔text〕、Hostname〔text〕、標籤〔cascader、必填〕；按鈕 、、關閉、儲存；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CPE項目資訊」（1，送出過）：欄位 請輸入關鍵字〔text〕；按鈕 、、1~1列 / 共1列、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9997」（CVE-2026-9997）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9995」（CVE-2026-9995）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9994」（CVE-2026-9994）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9993」（CVE-2026-9993）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9992」（CVE-2026-9992）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9988」（CVE-2026-9988）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9987」（CVE-2026-9987）：欄位 說明〔other〕、發佈時間〔other〕、更新時間〔other〕；按鈕 、、關閉；來源 `state\materials\2026-11-13\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9986」（CVE-2026-9986）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9984」（CVE-2026-9984）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9983」（CVE-2026-9983）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9978」（CVE-2026-9978）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9976」（CVE-2026-9976）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9973」（CVE-2026-9973）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9968」（CVE-2026-9968）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9966」（CVE-2026-9966）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9965」（CVE-2026-9965）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9964」（CVE-2026-9964）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9963」（CVE-2026-9963）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9962」（CVE-2026-9962）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9961」（CVE-2026-9961）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9960」（CVE-2026-9960）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9959」（CVE-2026-9959）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9957」（CVE-2026-9957）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9956」（CVE-2026-9956）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9952」（CVE-2026-9952）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9951」（CVE-2026-9951）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9949」（CVE-2026-9949）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9947」（CVE-2026-9947）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「CVE項目詳細資訊 / CVE-2026-9946」（CVE-2026-9946）：欄位 （沒有抓到欄位）；按鈕 、、關閉；來源 `state\materials\2026-11-05\_deep\gcb___assetRiskSearch.json`
- 「資產風險查詢_20261008匯出」（匯出資料）：欄位 資料匯出格式〔combobox〕、XLSX〔radio〕、CSV〔radio〕；按鈕 取消、確定匯出；來源 `state\deep-explore\gcb___assetRiskSearch.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/資產CVE弱點查詢.smoke.spec.ts --workers=1
```
