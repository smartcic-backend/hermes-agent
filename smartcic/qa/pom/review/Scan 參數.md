# Scan 參數 Page Object 審核單

產生時間：2026-11-25T02:14:07.188Z　頁面：`/assetsmanager/#/scan/parameter`

來源：錄製腳本 `tests/資產管理/07_資產掃描/02_Scan參數.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___scan_parameter.json`；實測 有

## 要你確認的項目

- 找不到進階篩選的開啟按鈕

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 分頁「本頁」列操作「複製」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增scanParameter」
- 分頁「本頁」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「編輯scanParameter」
- 分頁「本頁」列操作「刪除」（`el-icon-delete`）→ 探索時開出 el-message-box「提醒」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「新增scanParameter」（新增）：欄位 名稱〔text、必填〕、Nmap〔text、必填〕、描述〔textarea〕；按鈕 、、取消、儲存；來源 `state\materials\2026-11-10\_deep\assetsmanager___scan_parameter.json`
- 「編輯scanParameter」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 名稱〔text、必填〕、Nmap〔text、必填〕、描述〔textarea〕；按鈕 、、取消、儲存；來源 `state\materials\2026-11-10\_deep\assetsmanager___scan_parameter.json`
- 「提醒｜刪除」（row:(圖示 el-icon-delete el-button--danger.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___scan_parameter.json`
- 「提醒｜刪除已選」（(勾選第一列) → 刪除已選）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___scan_parameter.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/Scan 參數.smoke.spec.ts --workers=1
```
