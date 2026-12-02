# IP資產批次變更 Page Object 審核單

產生時間：2026-11-25T02:11:53.081Z　頁面：`/assetsmanager/#/assetsManager/multiStatusChange`

來源：錄製腳本 `tests/資產管理/03_IP資產使用者功能/查詢資料/08_IP資產批次變更.spec.ts`、`tests/資產管理/03_IP資產使用者功能/編輯資料/05_IP資產批次變更.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_multiStatusChange.json`；實測 有

## 要你確認的項目

- 列表上方「Hostname／作業系統」：low（切換時沒看到列表 API 參數變化）

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 篩選欄位「IP」→ API 參數 `ip__icontains`
- 篩選欄位「Hostname」→ API 參數 `applydetail__Hostname__icontains`
- 篩選欄位「一級維運」→ API 參數 `firstipuserlink__username__username__icontains`
- 篩選欄位「二級維運」→ API 參數 `secondipuserlink__username__username__icontains`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

（探索沒走到任何有標題的視窗）

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP資產批次變更.smoke.spec.ts --workers=1
```
