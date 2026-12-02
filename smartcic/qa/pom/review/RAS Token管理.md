# RAS Token管理 Page Object 審核單

產生時間：2026-11-20T06:58:09.495Z　頁面：`/vpnaudit/#/tokenmanager`

來源：錄製腳本 （無）；探索 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`；實測 有

## ⚠️ 產生時的問題

- 錄製推不出列表 API，開頁時自己看到的：GET /fwauditapi/vpntoken/tokenowner/
- 錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板

## 要你確認的項目

- 篩選欄位「保管人」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「qa_ipam_both(QAQA兩邊都管QA兩邊都管)」：userid=695，只等列表 API 不比對參數）
- 篩選欄位「代理人」：low（面板上有，但錄製沒用過；產生器試過：查詢送出了，但新增的條件裡找不到「qa_ipam_both(QAQA兩邊都管QA兩邊都管)」：agent_userid=695，只等列表 API 不比對參數）

## 沒有產生的項目

- 「（預設選了「啟用中」的下拉）」：一進來就帶了值，提示字被值蓋掉，又沒有標籤，無法用名稱定位；要測的話請人確認它是什麼欄位
- 「移除時間」：錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜

## 已實測、高可信度（不用逐條看）

- 分頁「本頁」列操作「複製」（`el-icon-document-copy`）→ 探索時開出 div.panel「新增token」
- 分頁「本頁」列操作「編輯」（`el-icon-edit`）→ 探索時開出 div.panel「編輯token」
- 分頁「本頁」列操作「刪除」（`el-icon-delete`）→ 探索時開出 el-message-box「提醒」

## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）

- 「新增token」（新增）：欄位 名稱〔text、必填〕、狀態〔switch〕、移除時間〔date〕、保管者〔select、必填〕；按鈕 、、取消、儲存；來源 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`
- 「編輯token」（row:(圖示 el-icon-edit el-button--primary.is-circle.el-tooltip__trigger)）：欄位 名稱〔text、必填〕、狀態〔switch〕、移除時間〔date〕、保管者〔select、必填〕；按鈕 、、取消、儲存；來源 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`
- 「提醒｜刪除」（row:(圖示 el-icon-delete el-button--danger.is-circle.el-tooltip__trigger)）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`
- 「請選擇要新增的代理人」（(勾選第一列) → 批次新增代理人）：欄位 （沒有抓到欄位）；按鈕 取消、確定；來源 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`
- 「提醒｜批次刪除Token」（(勾選第一列) → 批次刪除Token）：欄位 （沒有抓到欄位）；按鈕 取消、確認；來源 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`
- 「請選擇要刪除的代理人」（(勾選第一列) → 批次刪除代理人）：欄位 （沒有抓到欄位）；按鈕 取消、確定；來源 `state\materials\2026-11-05\_deep\vpnaudit___tokenmanager.json`

## 驗收

```
npx playwright test --project=agents-trial tests/_agents_trial/_pom_smoke/RAS Token管理.smoke.spec.ts --workers=1
```
