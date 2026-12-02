# IP配發許可 Page Object 審核單

產生時間：2026-11-25T02:13:48.634Z　頁面：`/assetsmanager/#/assetsManager/userIpAllotment/approve`

來源：錄製腳本 `tests/資產管理/03_IP資產使用者功能/查詢資料/02_IP配發許可.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`；實測 有

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「申請時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜
- 「配發時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 分頁「配發申請」→ `allotment`
- 分頁「配發完成」→ `approve`
- 分頁「配發退回」→ `cancel`
- 篩選欄位「申請序號」→ API 參數 `ApplyCode__icontains`
- 篩選欄位「申請說明」→ API 參數 `ApplyReason__icontains`
- 篩選欄位「退回說明」→ API 參數 `CancelReason__icontains`
- 篩選欄位「SW Port申請原因」→ API 參數 `detail__SwitchPortDesc__icontains`
- 篩選欄位「SW Port管理者說明」→ API 參數 `detail__SwitchPortAdminDesc__icontains`
- 篩選欄位「申請人員」→ API 參數 `ApplyName__icontains`
- 篩選欄位「配發人員」→ API 參數 `AllocateName__icontains`
- 分頁「配發申請」列操作「審核」（`icon-stamp`）→ 探索時開出 div.panel「IP配發申請 - A20261110-00015」
- 分頁「配發完成」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP配發申請 - A20261110-00015」
- 分頁「配發退回」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP配發申請 - A20261110-00012」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「IP配發申請」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、申請說明〔textarea〕、檔案上傳〔other〕、圖片上傳〔other〕、請輸入關鍵字〔text〕、Select all rows〔checkbox〕、Select this row〔checkbox〕、同步寄出email〔checkbox〕；按鈕 、、取消、下一步、 整批配發、、1~2列 / 共2列、上一步、確認配發、退回、1~0列 / 共0列、清除已選的配發內容、清除全部配發內容；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「（無標題）｜整批配發」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → 整批配發）：欄位 搜尋網段〔text〕、顯示配發使用狀態〔checkbox〕；按鈕 取消、確定；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「（無標題）｜el-icon-position」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → Select all rows → row:(圖示 el-icon-position el-button--warning.is-circle.el-tooltip__trigger)）：欄位 搜尋網段〔text〕、顯示配發使用狀態〔checkbox〕；按鈕 取消、確定；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「提醒｜清除已選的配發內容」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → Select all rows → 清除已選的配發內容）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「提醒｜確認配發」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → 確認配發）：欄位 核可說明〔textarea〕；按鈕 取消、核可；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「ip申請核可-<單號>」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → 確認配發 → 核可，送出過）：欄位 （沒有抓到欄位）；按鈕 關閉、下載 PDF、寄送email；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「提醒｜退回」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → 退回）：欄位 請說明退回原因(此項必填)〔textarea〕；按鈕 取消、退回；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「查看IP配發申請」（配發完成 → row:(圖示 el-icon-view el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、申請說明〔textarea〕、檔案上傳〔other〕、圖片上傳〔other〕、請輸入關鍵字〔text〕、Select all rows〔checkbox〕、Select this row〔checkbox〕、退回原因〔textarea〕、核可說明〔textbox〕；按鈕 、、取消、下一步、清除全部配發內容、、1~2列 / 共2列、上一步、1~0列 / 共0列、1~1列 / 共1列；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`
- 「提醒｜清除全部配發內容」（配發完成 → row:(圖示 el-icon-view el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → 清除全部配發內容）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_approve.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP配發許可.smoke.spec.ts --workers=1
```
