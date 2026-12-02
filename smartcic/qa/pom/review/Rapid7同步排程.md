# Rapid7同步排程 Page Object 審核單

產生時間：2026-11-26T04:17:33.136Z　頁面：`/vms/#/grpcrapid7`

來源：錄製腳本 （無）；探索 `state\materials\2026-11-05\_deep\vms___grpcrapid7.json`；實測 有

## 要你確認的項目

- 找不到進階篩選的開啟按鈕

## 沒有產生的項目

（無）

## 已實測、高可信度（不用逐條看）

- 分頁「本頁」列操作「紀錄」（`icon-log`）→ 探索時開出 div「」
- 分頁「本頁」列操作「啟動」（`el-icon-video-play`）
- 分頁「本頁」列操作「複製」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增 rapid7」
- 分頁「本頁」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「編輯 rapid7」
- 分頁「本頁」列操作「刪除」（`el-icon-delete`）→ 探索時開出 el-message-box「提醒」
- 分頁「本頁」列操作「暫停」（`el-icon-video-pause`）→ 探索時開出 內容變更（同一容器換頁/更新內容）

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「新增 rapid7」（新增）：欄位 標題〔text、必填〕、描述〔text〕、Rapid7 主機〔text〕、port〔text〕、API 版本〔text〕、API 帳號〔text〕、API 密碼〔text〕、同步條件〔select、必填〕、是否啟動〔switch〕、排程〔select、必填〕、排程通知〔switch〕、保留期限〔select、必填〕、強制掃描〔switch〕、是否覆寫〔switch〕、排程通知 〔switch〕、收信人〔select、必填〕、執行成功〔checkbox〕；按鈕 、、取消、儲存、關閉此標籤；來源 `state\materials\2026-11-05\_deep\vms___grpcrapid7.json`
- 「提醒｜el-icon-close」（新增 → 排程通知 → button:(圖示 el-icon-close el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vms___grpcrapid7.json`
- 「編輯 rapid7」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 標題〔text、必填〕、描述〔text〕、Rapid7 主機〔text〕、port〔text〕、API 版本〔text〕、API 帳號〔text〕、API 密碼〔text〕、同步條件〔select、必填〕、是否啟動〔switch〕、排程〔select、必填〕、排程通知〔switch〕、收信人〔select、必填〕、保留期限〔select、必填〕、強制掃描〔switch〕、是否覆寫〔switch〕、排程通知 〔switch〕、執行成功〔checkbox〕；按鈕 、、關閉此標籤、取消、儲存；來源 `state\materials\2026-11-05\_deep\vms___grpcrapid7.json`
- 「提醒｜刪除」（row:(圖示 el-icon-delete el-button--danger.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vms___grpcrapid7.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/Rapid7同步排程.smoke.spec.ts --workers=1
```
