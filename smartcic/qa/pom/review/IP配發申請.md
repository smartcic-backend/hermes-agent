# IP配發申請 Page Object 審核單

產生時間：2026-11-25T02:13:37.607Z　頁面：`/assetsmanager/#/assetsManager/userIpAllotment/apply`

來源：錄製腳本 `tests/_docs-capture/資產管理/IP資產使用者功能/IP配發申請.spec.ts`、`tests/資產管理/03_IP資產使用者功能/查詢資料/01_IP配發申請.spec.ts`、`tests/資產管理/03_IP資產使用者功能/編輯資料/01_IP配發申請許可編輯資料.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`；實測 有

## 要你確認的項目

（沒有需要確認的項目）

## 沒有產生的項目

- 「申請時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜
- 「配發時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 分頁「申請中」→ `allotment`
- 分頁「已配發」→ `approve`
- 分頁「已抽單」→ `draw`
- 分頁「已退回」→ `cancel`
- 篩選欄位「申請序號」→ API 參數 `ApplyCode__icontains`
- 篩選欄位「申請說明」→ API 參數 `ApplyReason__icontains`
- 篩選欄位「退回說明」→ API 參數 `CancelReason__icontains`
- 篩選欄位「SW Port申請原因」→ API 參數 `detail__SwitchPortDesc__icontains`
- 篩選欄位「SW Port管理者說明」→ API 參數 `detail__SwitchPortAdminDesc__icontains`
- 篩選欄位「申請人員」→ API 參數 `ApplyName__icontains`
- 篩選欄位「配發人員」→ API 參數 `AllocateName__icontains`
- 分頁「申請中」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「編輯IP配發申請表 - A20261110-00016」
- 分頁「申請中」列操作「抽單」（`icon-recycle`）→ 探索時開出 el-message-box「提醒」
- 分頁「申請中」列操作「PDF」（`el-icon-download`）→ 探索時開出 el-dialog「IP配發申請表單-A20261110-00016」
- 分頁「已配發」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP配發申請表 - A20261110-00015」
- 分頁「已抽單」列操作「重新申請」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增IP配發申請表」
- 分頁「已抽單」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP配發申請表 - A20261110-00016」
- 分頁「已退回」列操作「重新申請」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增IP配發申請表」
- 分頁「已退回」列操作「檢視」（`el-icon-view`）

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「新增IP配發申請表」（新增）：欄位 申請人員〔text〕、申請說明〔textarea〕、檔案上傳〔upload〕、圖片上傳〔upload〕、請輸入關鍵字〔text〕、Select all rows〔checkbox〕、同步寄出email〔checkbox〕、Select this row〔checkbox〕；按鈕 、、 將檔案拖到此處，或點擊上傳、 將圖片拖到此處，或點擊上傳、取消、下一步、匯入、 新增、上一步、送出申請、、、、 刪除已選；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「（無標題）｜新增」（新增 → 下一步 → 新增）：欄位 一級維運〔select、必填〕、二級維運〔select〕、設計人員〔select、必填〕、Hostname〔text、必填〕、作業系統〔select、必填〕、系統名稱〔text、必填〕、機房位置〔select、必填〕、設備類型〔radio、必填〕、IP〔switch〕、SwitchPort〔switch〕、系統用途〔textarea、必填〕、說明〔textarea〕、實體設備〔radio〕、虛擬機〔radio〕、Switch Port使用說明〔textarea〕；按鈕 取消、網段申請、新增多筆、新增單筆；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「IP配發申請表單-<單號>」（新增 → 下一步 → 送出申請，送出過）：欄位 （沒有抓到欄位）；按鈕 關閉、下載 PDF、寄送email；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「編輯IP配發申請表」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、申請說明〔textarea〕、檔案上傳〔upload〕、圖片上傳〔upload〕、請輸入關鍵字〔text〕、Select all rows〔checkbox〕、Select this row〔checkbox〕、同步寄出email〔checkbox〕；按鈕 、、 將檔案拖到此處，或點擊上傳、 將圖片拖到此處，或點擊上傳、取消、下一步、匯入、 新增、、、、上一步、送出申請、 刪除已選；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「提醒｜刪除已選」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → Select all rows → 刪除已選）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「（無標題）｜複製」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → row:(圖示 el-icon-document-copy el-button--warning.is-circle.el-tooltip__trigger)）：欄位 一級維運〔select、必填〕、二級維運〔select〕、設計人員〔select、必填〕、Hostname〔text、必填〕、作業系統〔select、必填〕、系統名稱〔text、必填〕、機房位置〔select、必填〕、設備類型〔radio、必填〕、IP〔switch〕、SwitchPort〔switch〕、系統用途〔textarea、必填〕、說明〔textarea〕、實體設備〔radio〕、虛擬機〔radio〕、Switch Port使用說明〔textarea〕；按鈕 取消、網段申請、新增多筆、新增單筆；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「（無標題）｜編輯」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger) → 下一步 → row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 一級維運〔select、必填〕、二級維運〔select〕、設計人員〔select、必填〕、Hostname〔text、必填〕、作業系統〔select、必填〕、系統名稱〔text、必填〕、機房位置〔select、必填〕、設備類型〔radio、必填〕、IP〔switch〕、SwitchPort〔switch〕、系統用途〔textarea、必填〕、說明〔textarea〕、實體設備〔radio〕、虛擬機〔radio〕、Switch Port使用說明〔textarea〕；按鈕 取消、網段申請、確定；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「提醒｜回收」（row:(圖示 icon-recycle el-button--warning.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「查看IP配發申請表」（已配發 → row:(圖示 el-icon-view el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、申請說明〔textarea〕、檔案上傳〔other〕、圖片上傳〔other〕、請輸入關鍵字〔text〕、退回原因〔textarea〕、核可說明〔textbox〕；按鈕 、、取消、下一步、上一步；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`
- 「提醒｜編輯」（row:(圖示 el-icon-edit)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-10-30\_deep\assetsmanager___assetsManager_userIpAllotment_apply.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP配發申請.smoke.spec.ts --workers=1
```
