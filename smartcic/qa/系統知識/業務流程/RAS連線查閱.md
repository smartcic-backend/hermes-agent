# RAS連線查閱 › 業務流程（AI 產測試腳本用）

> 規則、檔案位置、跑法同 `資產管理.md` 第 0 節。正確結果來源：`../業務規則/RAS連線查閱.md`。
> 資料：全空環境靠 `node scripts/seed/seed_vpnaudit.mjs`（Token `qa-seed-token-01/02`、停用的 Splunk 關鍵字與排程）；連線紀錄沒資料。
> **這個模組幾乎沒有業務流程**：資料都來自 RAS、Splunk（.89 連不到），其他是單頁的設定。只有下面三條要照規則判斷，其餘交給探索即測試。

**網址**：`/vpnaudit/#` ＋ `/tokenmanager`（RAS Token 管理）、`/vpnTokenSchedule`（RAS Token 同步排程）、`/splunkpersearch`（Splunk 關鍵字設定）。

## 流程

### R01 RAS Token 同步排程：暫停 ↔ 啟動
- 步驟：暫停 → 啟動（`PATCH /fwauditapi/celery/syncidmvpntoken-scheduler/<id>/`）。
- 檢查：狀態跟著變。執行紀錄失敗是環境限制。
- 現況：API ✅ `_api/RAS連線查閱/02_排程暫停啟動.api.spec.ts`；畫面 ✅ `_flow/RAS連線查閱/R01_排程暫停啟動.flow.spec.ts`

### R02 RAS Token 管理：編輯
- 步驟：挑一筆 → 編輯 狀態、移除時間、保管者 → 儲存。
- 檢查：列表顯示新值。清理：改回。
- 現況：API ✅ `_api/RAS連線查閱/03_Token編輯.api.spec.ts`；畫面 ✅ `_flow/RAS連線查閱/R02_Token編輯.flow.spec.ts`

### R03 Splunk 關鍵字設定：新增 → 停用
- 步驟：新增 `QA-FLOW`（`POST /fwauditapi/vpntoken/splunk_presearch/`）→ 停用。
- 檢查：列表出現、狀態跟著變。清理：刪掉。
- 現況：API ✅ `_api/RAS連線查閱/04_Splunk關鍵字.api.spec.ts`；畫面 ✅ `_flow/RAS連線查閱/R03_Splunk關鍵字.flow.spec.ts`

### R04 列表頁批量刪除（勾選 → 刪除已選）
- 頁面：RAS Token 管理、Splunk 關鍵字設定、RASToken同步排程。
- 前置：每頁自己建 3 筆、名稱帶同一個 `mark`（Token 建保管中、掛 qa_ipam_mobile；關鍵字、排程建停用的）。
- 步驟：（有篩選框的先篩 `mark`）勾前 2 筆 →「刪除已選」→ 確認。
- 檢查（〔操作說明〕「可勾選多筆資料後，一次對勾選的項目進行刪除已選操作」）：勾的 2 筆讀回 404、列表不見；沒勾的還在。
- 〔實測 11-13〕前端每筆各送 `DELETE`；`tokenagent/batch_delete` 是批次拿掉代理人，不是刪 Token。
- 清理：`finally` 刪掉剩下的。
- 現況：API ✅ `_api/RAS連線查閱/01_批量刪除.api.spec.ts`；畫面 ✅ `_flow/RAS連線查閱/R04_批量刪除.flow.spec.ts`（11-13，3 頁）

## 固定檢查（使用者 11-04）

- 匯出格式：RAS連線查閱 › 使用者查詢RAS紀錄 的「下載」（11-04 正常，當對照組）。檔名副檔名要跟內容一致（.csv 是文字、不是 xlsx）。寫在 [資產管理.md](資產管理.md) 3.6 節 C1 同一支測試。

## 〔問〕清單

Token 名稱能不能重複；代理人跟保管者差在哪；cron 格式錯誤存檔會不會擋；查詢RAS連線紀錄 正常應該長怎樣。
