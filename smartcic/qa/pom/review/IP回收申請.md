# IP回收申請 Page Object 審核單

產生時間：2026-12-10T06:48:37.240Z　頁面：`/assetsmanager/#/assetsManager/userIpRevoke/apply`

來源：錄製腳本 （無）；探索 （無）；實測 有

## ⚠️ 產生時的問題

- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 分頁「申請中」→ 狀態值 `null`：實測時對不到 #pane-null
- 分頁「已核可」→ 狀態值 `null`：實測時對不到 #pane-null
- 分頁「已抽單」→ 狀態值 `null`：實測時對不到 #pane-null
- 分頁「已退回」→ 狀態值 `null`：實測時對不到 #pane-null
- 篩選欄位「查詢申請IP，請輸入完整IP」：low（面板上有，但錄製沒用過；產生器試過：填「zzlearn1」按確認後 20 秒內沒有送出列表查詢（可能被前端擋下），只等列表 API 不比對參數）
- 篩選欄位「是否預回收」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「有預回收」：pre_revoke_mode=true，只等列表 API 不比對參數）

## 沒有產生的項目

- 「申請時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜
- 「預回收時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 篩選欄位「申請序號」→ API 參數 `RevokeCode__icontains`
- 篩選欄位「申請說明」→ API 參數 `RevokeReason__icontains`
- 篩選欄位「退回說明」→ API 參數 `CancelReason__icontains`
- 篩選欄位「申請人員」→ API 參數 `ApplyBy__icontains`
- 篩選欄位「核准人員」→ API 參數 `ApproveBy__icontains`

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

（探索沒走到任何有標題的視窗）

## 驗收

```
npx playwright test --project=agents-trial tests/specs/_pom_smoke/IP回收申請.smoke.spec.ts --workers=1
```
