# 查詢RAS連線紀錄 Page Object 審核單

產生時間：2026-10-07T10:54:37.461Z　頁面：`/vpnaudit/#/vpnlog`

來源：錄製腳本 （無）；探索 `state\deep-explore\vpnaudit___vpnlog.json`；實測 有

## 要你確認的項目

- 找不到進階篩選的開啟按鈕

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）


## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/查詢RAS連線紀錄.smoke.spec.ts --workers=1
```
