# IPAM固定網路配發 Page Object 審核單

產生時間：2026-12-09T09:17:01.241Z　頁面：`/ipamFixed/#/allocate`

來源：錄製腳本 （無）；探索 （無）；實測 有

## 要你確認的項目

- 找不到進階篩選的開啟按鈕

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）


## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

（探索沒走到任何有標題的視窗）

## 驗收

```
npx playwright test --project=agents-trial tests/specs/_pom_smoke/IPAM固定網路配發.smoke.spec.ts --workers=1
```
