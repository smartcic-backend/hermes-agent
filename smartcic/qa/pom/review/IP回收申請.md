# IP回收申請 Page Object 審核單

產生時間：2026-11-25T02:11:53.115Z　頁面：`/assetsmanager/#/assetsManager/userIpRevoke/apply`

來源：錄製腳本 `tests/seed.spec.ts`、`tests/資產管理/03_IP資產使用者功能/查詢資料/05_IP回收申請.spec.ts`、`tests/資產管理/03_IP資產使用者功能/編輯資料/03_IP回收申請許可編輯資料.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`；實測 有

## 要你確認的項目

- 篩選欄位「查詢申請IP，請輸入完整IP」：low（面板上有，但錄製沒用過；產生器試過：填「zzlearn1」按確認後 20 秒內沒有送出列表查詢（可能被前端擋下），只等列表 API 不比對參數）
- 篩選欄位「是否預回收」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「有預回收」：pre_revoke_mode=true，只等列表 API 不比對參數）

## 沒有產生的項目

- 「申請時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜
- 「預回收時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 分頁「申請中」→ `apply`
- 分頁「已核可」→ `approve`
- 分頁「已抽單」→ `draw`
- 分頁「已退回」→ `cancel`
- 篩選欄位「申請序號」→ API 參數 `RevokeCode__icontains`
- 篩選欄位「申請說明」→ API 參數 `RevokeReason__icontains`
- 篩選欄位「退回說明」→ API 參數 `CancelReason__icontains`
- 篩選欄位「申請人員」→ API 參數 `ApplyBy__icontains`
- 篩選欄位「核准人員」→ API 參數 `ApproveBy__icontains`
- 分頁「申請中」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「編輯IP回收表單 - R20260814-00002」
- 分頁「申請中」列操作「抽單」（`icon-recycle`）→ 探索時開出 el-message-box「提醒」
- 分頁「申請中」列操作「PDF」（`el-icon-download`）→ 探索時開出 el-dialog「IP回收申請-R20260814-00002」
- 分頁「已核可」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP回收表單 - R20261110-00006」
- 分頁「已抽單」列操作「重新申請」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增IP回收表單」
- 分頁「已抽單」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP回收表單 - R20261110-00003」
- 分頁「已退回」列操作「重新申請」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增IP回收表單」
- 分頁「已退回」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP回收表單 - R20261110-00004」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「新增IP回收表單」（新增）：欄位 申請人員〔text〕、預回收〔switch〕、申請說明〔textarea、必填〕、選擇回收IP〔text、必填〕、請輸入 IP〔textbox〕、同步寄出email〔checkbox〕、選擇回收IP 〔textbox〕、預回收時間〔date〕；按鈕 、、、取消、確認送出、退回；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`
- 「編輯IP回收表單」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、預回收〔switch〕、預回收時間〔date〕、申請說明〔textarea、必填〕、選擇回收IP〔text、必填〕、選擇回收IP 〔textbox〕、同步寄出email〔checkbox〕；按鈕 、、、取消、確認送出；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`
- 「IP回收申請-<單號>」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger) → 確認送出，送出過）：欄位 （沒有抓到欄位）；按鈕 關閉、下載 PDF、寄送email；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`
- 「提醒｜回收」（row:(圖示 icon-recycle el-button--warning.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`
- 「提醒｜退回」（已核可 → 新增 → 預回收 → 退回）：欄位 請說明退回原因(此項必填)〔textarea〕；按鈕 取消、退回；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`
- 「查看IP回收表單」（已核可 → row:(圖示 el-icon-view el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、預回收〔switch〕、申請說明〔textarea、必填〕、選擇回收IP〔other、必填〕、退回原因〔textarea〕、核可說明〔textarea〕、預回收時間〔combobox〕；按鈕 、、取消；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_apply.json`
- 「提醒｜編輯」（row:(圖示 el-icon-edit)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\deep-explore\assetsmanager___assetsManager_userIpRevoke_apply.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP回收申請.smoke.spec.ts --workers=1
```
