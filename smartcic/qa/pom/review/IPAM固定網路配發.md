# IPAM固定網路配發 Page Object 審核單

產生時間：2026-10-14T04:33:53.714Z　頁面：`/ipamFixed/#/allocate`

來源：錄製腳本 （無）；探索 `state\deep-explore\ipamFixed___allocate.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「業務類型」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「固定網路」：allocation_target_type=fixed，只等列表 API 不比對參數）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「建立日期」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「Email、配對對象或備註」→ API 參數 `search`
- 篩選欄位「TWNIC Pool」→ API 參數 `root_subnet`
- 篩選欄位「區域」→ API 參數 `region`
- 篩選欄位「子類別」→ API 參數 `sub_type`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM固定網路配發.smoke.spec.ts --workers=1
```
