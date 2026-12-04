---
name: write-flow-test
description: 寫業務流程測試（API 版＋畫面版）時用：Hermes 固定流程「寫測試」（scripts/flow/write_test.mjs 叫 AI；流程給的指示優先於這份），或人在 Claude Code 裡直接要求。使用者丟來一句需求（「幫我測 XX 申請送出後主管看得到」「補 F31 的測試」）、或辦公室「寫測試」挑了一條還缺一版的流程，就照這份做：先找預期結果的來源（.89 操作說明、已回答的問題），沒有就先問人，再上 .89 實測寫兩版、跑綠、機械檢查。即使使用者只說「寫個測試」「補一下這條流程」也要用。
---

# write-flow-test：寫一條業務流程的測試

一條流程＝**API 版＋畫面版**，兩版都在 .89 跑綠才算完成。「怎麼點」靠上 .89 實測；「什麼才算對」只能來自 .89 文件中心操作說明、已回答的問題、既有測試，**不從畫面猜**。

## 0. 從 Hermes 工單來的

辦公室「寫測試」頁籤開的單由 Hermes 固定流程 `scripts/flow/write_test.mjs` 叫 AI（Claude 訂閱）寫。

- 流程叫你時，問題前面附的指示優先於這份：讀單、回寫工單、拿鎖跑測試、commit 都由流程程式做，你只照它要的格式回。
- 要問人：照流程給的格式回「要問人」，流程會在工單卡上留問題、停住等回答；不要自己開問題或看板卡。
- 交件：兩版都綠由流程 commit 在本機，**AI 不 push**（12-01 使用者：自動 push 關掉，由人推；`.env` 設 `QA_AUTO_PUSH=1` 才會推）。

## 1. 收需求：先找到預期結果的來源（擋模糊）

1. grep 既有測試的檔頭（`// 流程：`）、`_lib.ts`、`pom/lib/`，可能已經有人寫過；查已回答的問題：`node scripts/jobs/question_card.mjs list --status=已回答 --json`。
2. 寫程式前，這 5 項都要有來源（.89 文件中心操作說明、已回答的問題、既有測試）：

   | 項目 | 例 |
   |---|---|
   | 模組 › 頁面（跨頁要寫每一頁）→ 寫進檔頭 `// 流程：…｜頁面：IP配發申請、IP配發許可`（頁名照導覽列；辦公室和已更版靠這行） | 資產管理 › IP配發申請 → IP配發許可 |
   | 前置資料 | 一顆未配發 IP、一個有核可權限的帳號 |
   | 操作步驟 | 申請 → 送出 → 主管核可 |
   | 預期結果：誰、在哪、看到什麼 | 申請人「個人IP資產查詢」看到這顆 IP，狀態「已配發」 |
   | 清理 | 回收這顆 IP |

3. 預期結果查不到來源：
   - **不寫程式**，也不寫成 md 文件。
   - 開問題（`scripts/jobs/question_card.mjs`，看板模式開在看板上）問使用者，題目要單獨看得懂（白話寫是哪件事，附建議答案）。
   - 回覆後答案直接寫進測試的 `expect()`（檔頭註解寫「問題 <key> 使用者 <日期> 回答」），才往下做。
   - 能在 .89 實測確認的事自己確認，不問人；但「業務上應該怎樣」只問人。

## 1.5 開工前檢查（11-20）

1. **模組第一次寫流程測試**（`tests/_agents_trial/_api/<模組>/` 不存在）：建 `_api/<模組>/`、`_flow/<模組>/`；`_lib.ts` 照最像的模組抄（小模組看 `_api/系統設定/_lib.ts`），只改 API 前綴、App 標頭、這模組要的建／清資料動作；這個模組的檔案放哪、前置清理、限流照 `skills/write-flow-test/產腳本規則.md` 那一節（沒有就照資產管理那節補一節）。
2. **經過的每一頁都要有頁面物件**（`pom/models/<頁名>.json`）：沒有就先 `node scripts/pom-gen/gen_pom.mjs --page="<網址>" --name=<頁名>`（Git Bash 加 `MSYS_NO_PATHCONV=1`），產出的定位器在 .89 實點確認，不憑畫面自己發明。新頁不在 `系統知識/索引.md` 的，跑 `node scripts/doc/build_knowledge_index.mjs` 更新。

## 2. 先看範本與零件

- 同模組最像的既有測試當範本：`tests/_agents_trial/_api/<模組>/`、`tests/_agents_trial/_flow/<模組>/`
- API：`_lib.ts` 的 `Api`、`_endpoints.json`、`node scripts/pom-gen/api_fields.mjs <資源> <模組>`、.89 的 `/<模組>api/schema/`
- 畫面：`pom/pages/`（定位器）、`pom/lib/`（共用動作）
- 規則（都在 `skills/write-flow-test/`）：`AI產生測試規則.md`（產測試的機械規則）、`測試分層策略.md`（五層各測什麼、斷言不綁資料版本）、`產腳本規則.md`、`各模組的坑.md`

## 3. 上 .89 實測

- 實點畫面用 Playwright MCP（`playwright-test` 的 `browser_*` 工具），不用其他瀏覽器工具：探路時的定位方式和等待就是測試裡會用的那一套。
- 看前端實際送什麼（API 版的請求內容照前端，不自己發明欄位）。
- 畫面動作頁面物件沒有的：自己實點，寫成 `pom/lib/` 小工具；不手改 `pom/pages/`。
- 要看畫面實際長怎樣：寫暫用的 `tests/_agents_trial/_flow/<模組>/_probe_*.flow.spec.ts`，用完刪掉（獨立 node 腳本進資產管理會被導到 #/404）。

## 4. 寫兩版

| | API 版 | 畫面版 |
|---|---|---|
| 檔案 | `tests/_agents_trial/_api/<模組>/NN_<流程>.api.spec.ts` | `tests/_agents_trial/_flow/<模組>/F<編號>_<流程>.flow.spec.ts` |
| 驗什麼 | 每個寫入都**讀回來確認業務結果**，不能只看回 200 | 使用者點得完，畫面上看得到第 1 步的預期結果 |

兩版都要：
- 第一行寫流程檔頭 `// 流程：<名稱>｜代號：<F01/P01，沒有寫 —>｜頁面：<頁名>、<頁名>`（兩版名稱、代號一樣；IPAM 合檔寫在那個 `test(` 上一行；IPAM 的檔、或不在 `_api/<模組>/`、`_flow/<模組>/` 底下的檔，一定要加 `｜模組：<模組全名>`（例：`｜模組：IPAM固網管理、IPAM行動網路管理`），不然辦公室清單看不到；格式見 `scripts/flow/flows.mjs`），下面註解寫預期結果的來源（.89 哪頁哪段、哪個問題）。
- 自己建資料、自己清（`finally`），資料名稱用 `mark()` 前綴；不用種子資料以外的既有資料。
- 不綁資料版本：不寫死筆數、ID、名稱。
- 在既有測試上補步驟時，**原本的步驟、斷言一個都不能拿掉**；要拿掉得先問使用者。

## 5. 跑、檢查、記錄（Done gate）

1. 跑：`node scripts/cards/run_flow_card.mjs --tests="<API 版> <畫面版>"`（自己拿鎖；不要自己組 run_locked／playwright 指令，也不要用 `-g`／路徑片段篩選：中文路徑和括號會被當正規表示式、對不到）。試驗用的檔不要留在 `tests/`、`pom/`、`scripts/`，用完刪掉——固定流程會用 git status 擋「新增了沒列在檔案的檔」，並對這張單的測試＋新增的 spec 跑 `--list`，語法錯就不推。固定流程裡跑要加 `--handoff-out=<流程給的路徑>`：最後一版兩支一起跑綠（不用 `--grep`），流程就沿用這份結果、不重跑。紅了先看 trace（`npx playwright trace`），再判斷是測試寫錯還是系統問題；系統問題交缺陷員，不改斷言去配合。
2. 機械檢查：`node scripts/pom-gen/check_generated_tests.mjs <API 版> <畫面版>`（帶這次的檔名；不帶會掃整個 tests/_agents_trial，89 秒 vs 1 秒），沒有 [錯]。
3. 確認沒刪斷言：`git diff` 看既有測試檔，原有的 `expect` 都還在。
4. 記錄：檔頭有寫就好，辦公室「業務流程」分頁從檔頭算，不用另外改文件。
5. 交回給使用者：一行一項——模組 › 頁面、兩個檔名、通過／失敗數、問過哪些〔問〕。

## 6. 補重現測試（缺陷那種單：「補重現測試：…」）

一筆 Notion 缺陷配一支重現測試，不是兩版：
- 檔案：`tests/_agents_trial/_缺陷重現/<模組>_<頁面>_<問題>.spec.ts`。
- 斷言寫**正確行為**，標 `test.fail()`，註解寫 Notion 缺陷標題：缺陷還在＝綠（如預期失敗）、修好＝紅（提示結案、拿掉標記）。
- 重現步驟照缺陷內容（`node scripts/jobs/todo_actions.mjs bug --id=<缺陷>`）走，不要自己猜情境。
- 只查詢的優先；要寫資料用 `QA-` 標記、測完清掉。打 API 用 `_api/<模組>/_lib.ts`；畫面動作用 `pom/lib/`，沒有就補。
- 照 `skills/write-flow-test/AI產生測試規則.md`：不寫死 IP、不自己登入、不用 `nth()`；`node scripts/pom-gen/check_generated_tests.mjs <檔>` 要過。
- `--project=agents-trial --workers=1` 在 .89 跑。
