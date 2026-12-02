# IPAM固網LoopbackWAN服務 Page Object 審核單

產生時間：2026-10-14T04:35:01.071Z　頁面：`/ipamFixed/#/serviceFixed`

來源：錄製腳本 （無）；探索 `state\deep-explore\ipamFixed___serviceFixed.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「（預設選了「已配發」的下拉）」：一進來就帶了值，提示字被值蓋掉，又沒有標籤，無法用名稱定位；要測的話請人確認它是什麼欄位

## 已實測、高可信度（不用逐條看）

- 篩選欄位「來源網段」→ API 參數 `source_allocation_subnet`
- 篩選欄位「說明」→ API 參數 `keyword`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM固網LoopbackWAN服務.smoke.spec.ts --workers=1
```
