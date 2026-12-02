# IPAM固網系統設定 Page Object 審核單

產生時間：2026-10-14T04:36:02.663Z　頁面：`/ipamFixed/#/fixedSetting`

來源：錄製腳本 （無）；探索 `state\deep-explore\ipamFixed___fixedSetting.json`；實測 有

## ⚠️ 產生時的問題

- 有前端關鍵字框「搜尋關鍵字」，但第一列每一欄的值都搜不到自己：（表格沒有資料）

## 要你確認的項目

- 找不到進階篩選的開啟按鈕

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）


## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM固網系統設定.smoke.spec.ts --workers=1
```
