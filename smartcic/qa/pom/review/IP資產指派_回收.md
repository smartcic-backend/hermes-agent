# IP資產指派/回收 Page Object 審核單

產生時間：2026-11-25T02:12:42.868Z　頁面：`/assetsmanager/#/twmadmin/illegal`

來源：錄製腳本 `tests/資產管理/04_IP資產管理者功能/查詢資料/04_IP資產指派回收查詢資料.spec.ts`、`tests/資產管理/04_IP資產管理者功能/編輯資料/02_IP資產指派回收編輯資料.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`；實測 有

## 要你確認的項目

- 分頁「本頁」列操作「清除使用」（圖示 `icon-clear-use`）：名稱來自圖示對照表（待確認）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「（預設選了「已配發」的下拉）」：一進來就帶了值，提示字被值蓋掉，又沒有標籤，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「（預設選了「ALL」的下拉）」：一進來就帶了值，提示字被值蓋掉，又沒有標籤，無法用名稱定位；要測的話請人確認它是什麼欄位

## 已實測、高可信度（不用逐條看）

- 篩選欄位「請輸入 IP」→ API 參數 `ip = '%{v}'`
- 篩選欄位「請輸入 Hostname」→ API 參數 `hostname = '%{v}'`
- 篩選欄位「請輸入作業系統」→ API 參數 `os = '%{v}'`
- 篩選欄位「一級維運」→ API 參數 `firstipuserlink__username__username = '%{v}'`
- 篩選欄位「二級維運」→ API 參數 `secondipuserlink__username__username = '%{v}'`
- 分頁「本頁」列操作「變更負責人」（`el-icon-s-check`）→ 探索時開出 el-dialog「」
- 分頁「本頁」列操作「回收」（`icon-recycle`）→ 探索時開出 el-message-box「提醒」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「資產指派」（匯入資料 → 資產指派）：欄位 （沒有抓到欄位）；按鈕 下載資產指派匯入範本、上傳資產指派資料；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「資產變更」（匯入資料 → 資產變更）：欄位 （沒有抓到欄位）；按鈕 下載資產變更匯入範本、上傳資產變更資料；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「（無標題）｜變更」（row:(圖示 el-icon-s-check el-button--primary.is-circle.el-tooltip__trigger)）：欄位 一級維運〔select、必填〕、二級維運〔select〕、變更原因〔textarea、必填〕；按鈕 取消、送出；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「IP」（row:(圖示 el-icon el-button--danger.el-button--small.is-plain.el-tooltip__trigger)）：欄位 id〔other〕、ip_address〔other〕、raw〔other〕、os〔other〕、hostname〔other〕、created_at〔other〕、ip〔other〕、update_at〔other〕；按鈕 、、取消；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「提醒｜icon-clear-use」（row:(圖示 icon-clear-use el-button--danger.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「提醒｜回收」（row:(圖示 icon-recycle el-button--danger.is-circle.el-tooltip__trigger)）：欄位 回收原因〔textarea〕、此動作會將一級維運/二級維運與相關資料都清除，IP將回復未配發/未使用狀態?〔textbox〕；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「（無標題）｜批量變更一級維運」（(勾選第一列) → 批量變更一級維運）：欄位 一級維運〔select、必填〕、二級維運〔select〕、變更原因〔textarea、必填〕；按鈕 取消、送出；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「提醒｜回收已選」（(勾選第一列) → 回收已選）：欄位 回收原因〔textarea〕、此動作會將一級維運/二級維運與相關資料都清除，IP將回復未配發/未使用狀態?〔textbox〕；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_illegal.json`
- 「（無標題）｜icon-clear-use」（row:(圖示 icon-clear-use)）：欄位 一級維運〔combobox〕、二級維運〔combobox〕、變更原因〔textbox〕；按鈕 取消、送出；來源 `state\materials\2026-10-28\_deep\assetsmanager___twmadmin_illegal.json`
- 「（無標題）｜匯入資料 批量變更一級維運 回收已選」（(勾選第一列) → 匯入資料 批量變更一級維運 回收已選）：欄位 一級維運〔combobox〕、二級維運〔combobox〕、變更原因〔textbox〕；按鈕 取消、送出；來源 `state\materials\2026-10-28\_deep\assetsmanager___twmadmin_illegal.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP資產指派_回收.smoke.spec.ts --workers=1
```
