# IP資產明細編輯(Excel) Page Object 審核單

產生時間：2026-11-25T02:12:49.569Z　頁面：`/assetsmanager/#/assetsexcel`

來源：錄製腳本 `tests/資產管理/03_IP資產使用者功能/編輯資料/06_IP資產明細編輯(Excel).spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsexcel.json`；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 篩選欄位「IP」→ API 參數 `ip__icontains`
- 篩選欄位「Hostname」→ API 參數 `applydetail__Hostname`
- 篩選欄位「系統名稱」→ API 參數 `applydetail__FunctionName`
- 篩選欄位「系統用途」→ API 參數 `applydetail__FunctionDescript`
- 篩選欄位「一級維運」→ API 參數 `firstipuserlink__username__username__icontains`
- 篩選欄位「二級維運」→ API 參數 `secondipuserlink__username__username__icontains`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

（探索沒走到任何有標題的視窗）

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP資產明細編輯(Excel).smoke.spec.ts --workers=1
```
