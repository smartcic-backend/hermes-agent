# IP資產明細變更 Page Object 審核單

產生時間：2026-11-25T02:13:04.052Z　頁面：`/assetsmanager/#/assetsManager/ipStatusChange`

來源：錄製腳本 `tests/資產管理/03_IP資產使用者功能/查詢資料/07_IP資產明細變更.spec.ts`、`tests/資產管理/03_IP資產使用者功能/編輯資料/04_IP資產明細變更.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_ipStatusChange.json`；實測 有

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 篩選欄位「IP」→ API 參數 `ip`
- 篩選欄位「Hostname」→ API 參數 `applydetail__Hostname__icontains`
- 篩選欄位「一級維運」→ API 參數 `firstipuserlink__username__username__icontains`
- 篩選欄位「二級維運」→ API 參數 `secondipuserlink__username__username__icontains`
- 分頁「本頁」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「更改 Network Ip Status - 10.0.0.1」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「更改 Network Ip Status」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 Hostname〔text〕、作業系統〔select〕、防毒軟體〔switch〕、設備型態〔radio〕、機房位置〔select〕、系統名稱〔text〕、系統用途〔textarea〕、實體設備〔radio〕、虛擬機〔radio〕、請輸入防毒軟體〔textbox〕；按鈕 、、取消、儲存；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_ipStatusChange.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP資產明細變更.smoke.spec.ts --workers=1
```
