# IPAM行動網路配發 Page Object 審核單

產生時間：2026-10-14T04:36:28.123Z　頁面：`/ipamMobile/#/mobileAllocate`

來源：錄製腳本 （無）；探索 `state\deep-explore\ipamMobile___mobileAllocate.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「配發類型」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「一般配發」：mapping_type=standard，只等列表 API 不比對參數）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「建立日期」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「Public IP」→ API 參數 `public_ip_value__icontains`
- 篩選欄位「UE IP」→ API 參數 `private_ip_value__icontains`
- 篩選欄位「Public Pool」→ API 參數 `public_pool`
- 篩選欄位「Private Pool」→ API 參數 `private_pool`
- 篩選欄位「網段群組」→ API 參數 `ip_table_name`
- 篩選欄位「PGW」→ API 參數 `pgw_name`
- 篩選欄位「APN」→ API 參數 `apn_name`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM行動網路配發.smoke.spec.ts --workers=1
```
