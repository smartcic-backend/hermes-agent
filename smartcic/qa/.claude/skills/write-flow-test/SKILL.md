---
name: write-flow-test
description: 寫業務流程測試（API 版＋畫面版）時用：本機 Claude Code，或 Hermes 固定流程「寫測試」（scripts/flow/write_test.mjs，業務流程員用 Claude；流程給的指示優先於這份）。使用者丟來一句需求（「幫我測 XX 申請送出後主管看得到」「補 F31 的測試」）、或規格裡有一條流程還沒有測試，就照這份做：先把需求對到規格、預期結果沒有來源就先問人，再上 .89 實測寫兩版、跑綠、機械檢查。即使使用者只說「寫個測試」「補一下這條流程」也要用。
---

# write-flow-test：寫一條業務流程的測試

一條流程＝**API 版＋畫面版**，兩版都在 .89 跑綠才算完成。「怎麼點」靠上 .89 實測；「什麼才算對」只能來自規格或業務規則，**不從畫面猜**。

## 0. 從 Hermes 工單來的（`/write-flow-test <工單網址>`）

Hermes 在共用伺服器、叫不到 Claude；使用者在辦公室「寫測試」頁籤開單（狀態「等人決定」，總管不會接），把這行貼到自己電腦的 Claude Code。

1. 讀單：`node scripts/job.mjs show --id=<網址>`。背景寫「規格：… F08；缺：畫面版」＝照規格那條補缺的版本；寫「需求（使用者描述的業務流程…）」＝新流程：照第 1 步的表格整理成規格格式（模組 › 頁面、前置、步驟、預期、清理），**在對話裡給使用者看**；缺的、寫「不確定」的當面問（人就在這個 Claude Code 前面，不開問題卡）。使用者說 OK 才寫進 `系統知識/業務流程/<模組>.md`（新代碼接在最後一條後面），再往下寫測試。
2. 開工：`node scripts/job.mjs update --id=<網址> --status=處理中 --owner=業務流程員 --progress="Claude Code 寫測試中"`。
3. 規格已有的流程、第 1 步要開問題卡時：工單 `--status=等人決定 --progress="等問題卡：<卡片連結>"`，停下；使用者回答後再貼同一行指令接著做。
4. 第 5 步做完 → 交件（直接 push main，11-20 使用者）：
   - 只 commit 這張單的檔案（兩支測試、改到的 `pom/lib/`、規格／README 那幾行），訊息 `test(flow): <模組> <代碼> <流程名>`。
   - 現在不在 main 或工作區有別的改動：在 `../PlaywrightAgent-main` 開／更新 main 的 worktree（`git worktree add ../PlaywrightAgent-main main`，有了就 `git -C ../PlaywrightAgent-main pull`），把這幾個檔複製過去在那邊 commit，**不要把目前分支整個推上 main**。
   - `git push origin main`；被拒（別人先推）就 `pull --rebase` 再推一次，還不行停下回報。
   - 回寫：`node scripts/job.mjs update --id=<網址> --status=完成 --result="<模組 › 頁面>｜<兩個檔名>｜通過 x／失敗 y｜commit <短 hash>"`；沒跑綠就 `--status=失敗` 寫原因，不 push。

## 1. 收需求：先對到規格（擋模糊）

1. 在 `系統知識/業務流程/<模組>.md` 找這條流程（關鍵字 grep）；也 grep 既有測試的檔頭註解、`_lib.ts`、`pom/lib/`，可能已經有人寫過。
2. 寫程式前，這 5 項都要有來源（規格、`系統知識/業務規則/<模組>.md`、文件中心操作說明、使用者確認過的答案）：

   | 項目 | 例 |
   |---|---|
   | 模組 › 頁面（跨頁要寫每一頁）→ 規格那條寫一行 `- 頁面：IP配發申請 › IP配發許可`（頁名照導覽列；已更版時靠這行算哪些測試受影響） | 資產管理 › IP配發申請 → IP配發許可 |
   | 前置資料 | 一顆未配發 IP、一個有核可權限的帳號 |
   | 操作步驟 | 申請 → 送出 → 主管核可 |
   | 預期結果：誰、在哪、看到什麼 | 申請人「個人IP資產查詢」看到這顆 IP，狀態「已配發」 |
   | 清理 | 回收這顆 IP |

3. 規格裡沒有、或「檢查」有〔問〕：
   - **不寫程式**。把這條流程照規格格式補進 `業務流程/<模組>.md`，不確定的地方標〔問〕。
   - 開問題卡（`scripts/question_card.mjs`）問使用者，題目要單獨看得懂（白話寫是哪件事，附建議答案）。
   - 回覆後把答案寫進規格那條的「檢查」和業務規則檔，拿掉〔問〕，才往下做。
   - 能在 .89 實測確認的事自己確認，不問人；但「業務上應該怎樣」只問人。

## 1.5 開工前檢查（11-20）

1. **模組第一次寫流程測試**（`tests/_agents_trial/_api/<模組>/` 不存在）：建 `_api/<模組>/`、`_flow/<模組>/`；`_lib.ts` 照最像的模組抄（小模組看 `_api/系統設定/_lib.ts`），只改 API 前綴、App 標頭、這模組要的建／清資料動作；規格檔沒有第 0 節就照 `資產管理.md` 第 0 節補。
2. **經過的每一頁都要有頁面物件**（`pom/models/<頁名>.json`）：沒有就先 `node scripts/gen_pom.mjs --page="<網址>" --name=<頁名>`（Git Bash 加 `MSYS_NO_PATHCONV=1`），產出的定位器在 .89 實點確認，不憑畫面自己發明。新頁不在 `系統知識/索引.md` 的，跑 `node scripts/build_knowledge_index.mjs` 更新。

## 2. 先看範本與零件

- 同模組最像的既有測試當範本：`tests/_agents_trial/_api/<模組>/`、`tests/_agents_trial/_flow/<模組>/`
- API：`_lib.ts` 的 `Api`、`_endpoints.json`、`node scripts/api_fields.mjs <資源> <模組>`、.89 的 `/<模組>api/schema/`
- 畫面：`pom/pages/`（定位器）、`pom/lib/`（共用動作）
- 規則：`系統知識/AI產生測試規則.md`、`系統知識/測試分層策略.md`

## 3. 上 .89 實測

- 看前端實際送什麼（API 版的請求內容照前端，不自己發明欄位）。
- 畫面動作頁面物件沒有的：自己實點，寫成 `pom/lib/` 小工具；不手改 `pom/pages/`。
- 要看畫面實際長怎樣：寫暫用的 `tests/_agents_trial/_flow/<模組>/_probe_*.flow.spec.ts`，用完刪掉（獨立 node 腳本進資產管理會被導到 #/404）。

## 4. 寫兩版

| | API 版 | 畫面版 |
|---|---|---|
| 檔案 | `tests/_agents_trial/_api/<模組>/NN_<流程>.api.spec.ts` | `tests/_agents_trial/_flow/<模組>/F<編號>_<流程>.flow.spec.ts` |
| 驗什麼 | 每個寫入都**讀回來確認業務結果**，不能只看回 200 | 使用者點得完，畫面上看得到第 1 步的預期結果 |

兩版都要：
- 檔頭註解寫規則來源（規格哪一條、使用者哪天確認）。
- 自己建資料、自己清（`finally`），資料名稱用 `mark()` 前綴；不用種子資料以外的既有資料。
- 不綁資料版本：不寫死筆數、ID、名稱。
- 在既有測試上補步驟時，**原本的步驟、斷言一個都不能拿掉**；要拿掉得先問使用者。

## 5. 跑、檢查、記錄（Done gate）

1. 跑：`node scripts/cards/run_flow_card.mjs --tests="<API 版> <畫面版>"`（自己拿鎖；不要自己組 run_locked／playwright 指令，也不要用 `-g`／路徑片段篩選：中文路徑和括號會被當正規表示式、對不到）。試驗用的檔不要留在 `tests/`、`pom/`、`scripts/`，用完刪掉——固定流程會用 git status 擋「新增了沒列在檔案的檔」，並對這張單的測試＋新增的 spec 跑 `--list`，語法錯就不推。固定流程裡跑要加 `--handoff-out=<流程給的路徑>`：最後一版兩支一起跑綠（不用 `--grep`），流程就沿用這份結果、不重跑。紅了先看 trace（`npx playwright trace`），再判斷是測試寫錯還是系統問題；系統問題交缺陷員，不改斷言去配合。
2. 機械檢查：`node scripts/check_generated_tests.mjs <API 版> <畫面版>`（帶這次的檔名；不帶會掃整個 tests/_agents_trial，89 秒 vs 1 秒），沒有 [錯]。
3. 確認沒刪斷言：`git diff` 看既有測試檔，原有的 `expect` 都還在。
4. 記錄：規格那條「現況」改 ✅＋兩個檔名；`系統知識/業務流程/README.md` 覆蓋表的支數跟著改。
5. 交回給使用者：一行一項——模組 › 頁面、兩個檔名、通過／失敗數、問過哪些〔問〕。

## 6. 補重現測試（缺陷那種單：「補重現測試：…」）

一筆 Notion 缺陷配一支重現測試，不是兩版：
- 檔案：`tests/_agents_trial/_缺陷重現/<模組>_<頁面>_<問題>.spec.ts`。
- 斷言寫**正確行為**，標 `test.fail()`，註解寫 Notion 缺陷標題：缺陷還在＝綠（如預期失敗）、修好＝紅（提示結案、拿掉標記）。
- 重現步驟照缺陷內容（`node scripts/todo_actions.mjs bug --id=<缺陷>`）走，不要自己猜情境。
- 只查詢的優先；要寫資料用 `QA-` 標記、測完清掉。打 API 用 `_api/<模組>/_lib.ts`；畫面動作用 `pom/lib/`，沒有就補。
- 照 `系統知識/AI產生測試規則.md`：不寫死 IP、不自己登入、不用 `nth()`；`node scripts/check_generated_tests.mjs <檔>` 要過。
- `--project=agents-trial --workers=1` 在 .89 跑。
