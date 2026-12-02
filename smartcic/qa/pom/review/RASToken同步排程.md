# RASToken同步排程 Page Object 審核單

產生時間：2026-11-20T07:01:05.798Z　頁面：`/vpnaudit/#/vpnTokenSchedule`

來源：錄製腳本 （無）；探索 `state\materials\2026-11-05\_deep\vpnaudit___vpnTokenSchedule.json`；實測 有

## ⚠️ 產生時的問題

- 錄製推不出列表 API，開頁時自己看到的：GET /fwauditapi/celery/syncidmvpntoken-scheduler/

## 要你確認的項目

- 找不到進階篩選的開啟按鈕

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 分頁「本頁」列操作「紀錄」（`icon-log`）→ 探索時開出 div「」
- 分頁「本頁」列操作「暫停」（`el-icon-video-pause`）→ 探索時開出 內容變更（同一容器換頁/更新內容）
- 分頁「本頁」列操作「複製」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增排程」
- 分頁「本頁」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「編輯排程」
- 分頁「本頁」列操作「刪除」（`el-icon-delete`）→ 探索時開出 el-message-box「提醒」
- 分頁「本頁」列操作「啟動」（`el-icon-video-play`）

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「新增排程」（新增）：欄位 標題〔text、必填〕、描述〔text〕、保留天數〔text〕、是否啟動〔switch〕、排程〔select、必填〕、排程通知〔switch〕、排程通知 〔switch〕、收信人〔select、必填〕、執行成功〔checkbox〕；按鈕 、、減少數值、增加數值、取消、儲存；來源 `state\materials\2026-11-05\_deep\vpnaudit___vpnTokenSchedule.json`
- 「提醒｜el-icon-close」（新增 → 排程通知 → button:(圖示 el-icon-close el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vpnaudit___vpnTokenSchedule.json`
- 「編輯排程」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 標題〔text、必填〕、描述〔text〕、保留天數〔text〕、是否啟動〔switch〕、排程〔select、必填〕、排程通知〔switch〕、排程通知 〔switch〕、收信人〔select、必填〕、執行成功〔checkbox〕；按鈕 、、減少數值、增加數值、取消、儲存；來源 `state\materials\2026-11-05\_deep\vpnaudit___vpnTokenSchedule.json`
- 「提醒｜刪除」（row:(圖示 el-icon-delete el-button--danger.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vpnaudit___vpnTokenSchedule.json`
- 「提醒｜刪除已選」（(勾選第一列) → 刪除已選）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vpnaudit___vpnTokenSchedule.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/RASToken同步排程.smoke.spec.ts --workers=1
```
