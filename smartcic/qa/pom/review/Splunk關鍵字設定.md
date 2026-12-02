# Splunk關鍵字設定 Page Object 審核單

產生時間：2026-10-07T10:56:41.563Z　頁面：`/vpnaudit/#/splunkpersearch`

來源：錄製腳本 （無）；探索 `state\deep-explore\vpnaudit___splunkpersearch.json`；實測 有

## ⚠️ 產生時的問題

- 錄製推不出列表 API，開頁時自己看到的：GET /fwauditapi/vpntoken/splunk_presearch/
- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 篩選欄位「描述」→ API 參數 `descript__icontains`
- 篩選欄位「搜尋參數」→ API 參數 `search_field__icontains`
- 篩選欄位「搜尋值」→ API 參數 `search_value__icontains`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/Splunk關鍵字設定.smoke.spec.ts --workers=1
```
