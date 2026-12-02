# IP清除使用 Page Object 審核單

產生時間：2026-11-25T02:11:53.066Z　頁面：`/assetsmanager/#/twmadmin/TwmRevoke`

來源：錄製腳本 `tests/資產管理/04_IP資產管理者功能/查詢資料/03_IP清除使用.spec.ts`、`tests/資產管理/04_IP資產管理者功能/編輯資料/01_IP清除使用.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_TwmRevoke.json`；實測 有

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「（沒有名稱的輸入框）」：沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位

## 已實測、高可信度（不用逐條看）

- 篩選欄位「請輸入 IP」→ API 參數 `ip = '%{v}'`
- 篩選欄位「請輸入 Hostname」→ API 參數 `hostname = '%{v}'`
- 篩選欄位「請輸入作業系統」→ API 參數 `os = '%{v}'`
- 分頁「本頁」列操作「清除使用」（`icon-clear-use`）→ 探索時開出 el-message-box「提醒」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「IP」（row:(圖示 el-icon el-button--danger.el-button--small.is-plain.el-tooltip__trigger)）：欄位 id〔other〕、ip_address〔other〕、raw〔other〕、os〔other〕、hostname〔other〕、created_at〔other〕、ip〔other〕、update_at〔other〕；按鈕 、、取消；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_TwmRevoke.json`
- 「提醒｜icon-clear-use」（row:(圖示 icon-clear-use el-button--danger.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_TwmRevoke.json`
- 「提醒｜已選清除使用」（(勾選第一列) → 已選清除使用）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___twmadmin_TwmRevoke.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP清除使用.smoke.spec.ts --workers=1
```
