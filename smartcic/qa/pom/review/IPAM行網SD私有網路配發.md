# IPAM行網SD私有網路配發 Page Object 審核單

產生時間：2026-10-14T04:37:35.787Z　頁面：`/ipamMobile/#/sdAllocate`

來源：錄製腳本 （無）；探索 `state\deep-explore\ipamMobile___sdAllocate.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「建立日期」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「說明」→ API 參數 `remark__icontains`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM行網SD私有網路配發.smoke.spec.ts --workers=1
```
