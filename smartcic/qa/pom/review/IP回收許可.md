# IP回收許可 Page Object 審核單

產生時間：2026-11-25T02:11:53.082Z　頁面：`/assetsmanager/#/assetsManager/userIpRevoke/approve`

來源：錄製腳本 `tests/資產管理/03_IP資產使用者功能/查詢資料/06_IP回收許可.spec.ts`、`tests/資產管理/03_IP資產使用者功能/編輯資料/03_IP回收申請許可編輯資料.spec.ts`；探索 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_approve.json`；實測 有

## 要你確認的項目

- 篩選欄位「查詢申請IP，請輸入完整IP」：low（面板上有，但錄製沒用過；產生器試過：填「zzlearn1」按確認後 20 秒內沒有送出列表查詢（可能被前端擋下），只等列表 API 不比對參數）
- 篩選欄位「是否預回收」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「有預回收」：pre_revoke_mode=true，只等列表 API 不比對參數）

## 沒有產生的項目

- 「申請時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜
- 「預回收時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 分頁「回收申請」→ `apply`
- 分頁「回收完成」→ `approve`
- 分頁「申請退回」→ `cancel`
- 篩選欄位「申請序號」→ API 參數 `RevokeCode__icontains`
- 篩選欄位「申請說明」→ API 參數 `RevokeReason__icontains`
- 篩選欄位「退回說明」→ API 參數 `CancelReason__icontains`
- 篩選欄位「申請人員」→ API 參數 `ApplyBy__icontains`
- 篩選欄位「核准人員」→ API 參數 `ApproveBy__icontains`
- 分頁「回收申請」列操作「審核」（`icon-stamp`）→ 探索時開出 div.panel「回收IP申請 - R20261110-00001」
- 分頁「回收完成」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP回收表單 - R20261110-00006」
- 分頁「申請退回」列操作「檢視」（`el-icon-view`）→ 探索時開出 div.panel「查看IP回收表單 - R20261110-00004」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「回收IP申請」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、預回收〔switch〕、申請說明〔textarea、必填〕、選擇回收IP〔other、必填〕、同步寄出email〔checkbox〕、預回收時間〔combobox〕；按鈕 、、取消、確認回收、退回；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_approve.json`
- 「提醒｜退回」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 退回）：欄位 請說明退回原因(此項必填)〔textarea〕；按鈕 取消、退回；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_approve.json`
- 「IP回收申請-<單號>」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 退回 → 退回，送出過）：欄位 （沒有抓到欄位）；按鈕 （無）；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_approve.json`
- 「查看IP回收表單」（回收完成 → row:(圖示 el-icon-view el-button--primary.is-circle.el-tooltip__trigger)）：欄位 申請人員〔text〕、預回收〔switch〕、申請說明〔textarea、必填〕、選擇回收IP〔other、必填〕、退回原因〔textarea〕、核可說明〔textarea〕、預回收時間〔combobox〕、同步寄出email〔checkbox〕；按鈕 、、取消、退回；來源 `state\materials\2026-11-10\_deep\assetsmanager___assetsManager_userIpRevoke_approve.json`
- 「提醒｜確認回收」（row:(圖示 icon-stamp el-button--primary.is-circle.el-tooltip__trigger) → 確認回收）：欄位 核可說明〔textarea〕；按鈕 取消、核可；來源 `state\materials\2026-11-04\_deep\assetsmanager___assetsManager_userIpRevoke_approve.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/IP回收許可.smoke.spec.ts --workers=1
```
