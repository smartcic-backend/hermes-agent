# 個人IP資產查詢 Page Object 審核單

產生時間：2026-11-25T02:16:45.466Z　頁面：`/assetsmanager/#/dcnquery/ipstatusquery`

來源：錄製腳本 `tests/資產管理/05_IP資產查詢/01_個人IP資產查詢.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___dcnquery_ipstatusquery.json`；實測 有

## 要你確認的項目

- 篩選欄位「使用狀態」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「已使用」：used = 'True'，只等列表 API 不比對參數）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「（預設選了「admin(danielhtlin)」的下拉）」：一進來就帶了值，提示字被值蓋掉，又沒有標籤，無法用名稱定位；要測的話請人確認它是什麼欄位

## 已實測、高可信度（不用逐條看）

- 篩選欄位「請輸入 IP」→ API 參數 `ip = '%{v}'`
- 篩選欄位「請輸入 Hostname」→ API 參數 `hostname = '%{v}'`
- 篩選欄位「請輸入作業系統」→ API 參數 `os = '%{v}'`
- 篩選欄位「請選擇二級維運」→ API 參數 `secondipuserlink__username__username = '%{v}'`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

（探索沒走到任何有標題的視窗）

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/個人IP資產查詢.smoke.spec.ts --workers=1
```
