# IPAM行網PGW管理 Page Object 審核單

產生時間：2026-10-14T04:38:35.836Z　頁面：`/ipamMobile/#/pgw`

來源：錄製腳本 （無）；探索 `state\deep-explore\ipamMobile___pgw.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「配發方式」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「一般配發」：mapping_type=standard，只等列表 API 不比對參數）
- 篩選欄位「啟用狀態」：low（面板上有，但錄製沒用過；產生器試過：試的時候出錯：locator.click: Timeout 30000ms exceeded.，只等列表 API 不比對參數）

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 篩選欄位「AAALoopback」→ API 參數 `aaa_loopback__icontains`
- 篩選欄位「APN」→ API 參數 `apn_name__icontains`
- 篩選欄位「1st RADIUS」→ API 參數 `radius_1st__icontains`
- 篩選欄位「2nd RADIUS」→ API 參數 `radius_2nd__icontains`
- 篩選欄位「VAS-AAA」→ API 參數 `vas_aaa_name__icontains`
- 篩選欄位「VAS-UP」→ API 參數 `vas_up_name__icontains`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IPAM行網PGW管理.smoke.spec.ts --workers=1
```
