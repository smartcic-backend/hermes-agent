# 契約：材料包 → 頁面 metadata

> 2026-12-10 從舊專案 PlaywrightAgent/專案管理/ 搬過來；程式路徑已改成 hermes-agent 的位置（scripts/round/、scripts/explore/、tests/specs/）。同資料夾的其他契約還沒搬。

> 2026-10-28 起草。依 `契約範本.md`。設計見 `專案管理/設計_頁面metadata.md`（格式 Q1～Q4、範圍與資料、連結 10-28 全部照建議定案）。10-28 用新材料包做的預覽（scratchpad `build_metadata_preview.mjs`，資產管理 44 頁）使用者看過，同意照這個方向做正式版。

> **2026-12-11 改（第一件：頁面知識）**，以下跟原文衝突的以這段為準：
> - 正本只在 .112：`系統知識/頁面/` 不進程式碼 git（.gitignore）；它自己是一個 git repo（不 push），程式每次寫入自動 commit（`scripts/lib/knowledge_store.mjs`；.112 上第一次跑 `node scripts/knowledge/init_store.mjs`）。本機用 `node scripts/knowledge/sync.mjs` 從 .112 scp 下來（.env 設 KNOWLEDGE_REMOTE），本機不改知識。
> - 每頁 metadata 多一欄「頁面物件」＝頁面物件模型（實測篩選參數、列操作、視窗欄位、pageButtons…）。`pom/models`、`pom/pages`、`pom/review`、`tests/specs/_pom_smoke` 改成產出物（不進 git），`node scripts/pom-gen/build_pom.mjs` 從 metadata 產，不開瀏覽器；手寫的（儀表板、卡片頁）照舊進 git。
> - build_metadata 只加不刪：這輪沒探索到的頁不刪檔；舊檔的「頁面物件」、這輪沒走到的視窗照舊帶著。
> - 確認畫面（跑測試前）跟 metadata 比：不一樣就開「改版還是缺陷」問題卡、受影響的測試先不跑；答改版才改 metadata（`scripts/lib/meta_diff.mjs`、`scripts/flow/update_doc.mjs`）。

> **2026-12-15 改（頁面物件走到哪、對到哪）**，跟上一段衝突的以這段為準：
> - 業務流程、篩選、探索、跑一輪開跑前**不再**確認畫面、也不重產頁面物件（拿掉 retest 的 fresh 步驟、探索的背景重產、run_round 的 1F）。比對文件的確認畫面只拍快照（`update_page_check.mjs --no-pom`）。
> - 測試走到哪頁就對哪頁：`pom/lib/ListPage.ts` 在「容器（頁面、視窗）看得到、頁面物件記的東西不在（或畫面有、頁面物件沒記）」時，把現場（視窗欄位與按鈕；頁面分頁與上方按鈕）寫到 `state/pom-mismatch/<id>.json`，丟「【頁面物件不符】<id>」中斷這支測試（`pom/lib/對不上.ts`）。容器沒出現照一般錯誤（可能只是慢）。
> - 工單看到它就開「改版還是缺陷」問題卡（同一個地方一張），工單等人決定。辦公室回答後背景處理（`scripts/pom-gen/pom_mismatch.mjs`）：改版＝視窗用現場直接改、頁面上方重新實測這一頁只換上方那些 → 寫進 metadata「頁面物件」→ commit → build_pom；測試要的東西修完還在就重跑工單，已經沒了（改名、拿掉）就開改測試單。缺陷＝開待核對缺陷，頁面物件不動。
> - 「已更版」單（`update_doc.mjs`）照舊：重拍、重產候選、換上。

> **2026-12-17 改（模組清單就是 metadata）**，跟上面衝突的以這段為準：
> - 有哪些模組＝`系統知識/頁面/` 裡有哪些模組（`scripts/lib/modules.mjs`：名稱＝頁的「模組」，代碼＝網址第一段）。程式不再各自寫死模組名單（以前 `round/module_pages.mjs` 的 MODULE_CODE、explore 的 MODULE_ENTRIES、build_metadata 的 MODULE_NAME 等約 10 份）。
> - 模組首頁（`/<代碼>/#/`）的「選單順序」＝系統上方模組切換選單由左到右第幾個，模組照它排。
> - 系統選單（上方模組切換選單＋每個模組的左邊選單）從選單 API 讀（`scripts/explore/menu_api.mjs`，`/authcoreapi/role-menu/role-perms/access-rights/`），不開瀏覽器，幾秒讀完；12-17 在 .89、.81 跟畫面比過一頁不差。帳號沒授權的模組（.81 中龍戰情）不建。
> - 辦公室「② 模組」旁的重讀圖示、打開選單時（`nav_order.mjs`）讀模組切換選單：metadata 沒有的模組建首頁 metadata（標「新頁面」，名稱＝選單上的字），接著讀它的左邊選單建頁；整個模組不在選單上＝首頁標「選單沒有」、開卡問人。`config/explore_exclude.txt` 整個模組 exclude 的（TGIPWEB管理者、文件中心）不建。探索開頭也做同一件事（只補新模組）。
> - 探索用舊的頁面清單（`state/materials/pages.json`）時，metadata 有、清單沒有的頁併進清單一起做（以前辦公室選「新頁面」去探索會什麼都沒做）。
> - 種子：沒有 `scripts/seed/seed_<代碼>.mjs` 的模組不跑種子，記「沒有種子程式，只用系統原有的資料」。

1. **角色**：Actor，只做本契約的事。

2. **背景（動工前必讀）**：
   - `專案管理/設計_頁面metadata.md`（格式、每頁區塊、誰讀它）
   - `專案管理/契約_材料包.md`、`scripts/explore/explore.mjs` 檔頭（材料包每頁 JSON 長什麼樣：links、aria、hover、filters、dialogs、load、deep）
   - `scripts/lib/aria_structure.mjs`（ARIA → 頁籤、欄位、按鈕，已排除資料列）
   - 10-28 預覽看到的問題：版型判不出來 4 頁（CDP 思科拓樸、網通設備拓樸圖、IP資產批次變更、查詢與報表）；作業系統部門分析、部門作業系統分析被判成表單頁（冒煙測試當圖表頁）；材料包只記預設頁籤的列上按鈕。
   - metadata **只記結構、不記資料值**（人名、IP、單號換成 `<單號>`／`<IP>`）。

3. **目標**：`node scripts/round/build_metadata.mjs` 把最新材料包整理成 `系統知識/頁面/<模組>/<頁名>.json`，一頁一份、可以進版控；人工設定放 `系統知識/頁面/<模組>/_人工設定.md`，AI 先填草稿、程式只讀不寫。

4. **允許改的檔案**：
   - `scripts/round/build_metadata.mjs`（新）
   - `系統知識/頁面/**`（新，程式產出＋人工設定草稿）
   - `scripts/explore/explore.mjs`：只改版型判斷（`pageType`），修上面那 6 頁
   - `專案管理/設計_頁面metadata.md`（範例換成正式產出）、本契約、`知識地圖.md`（加一列）

5. **禁區**：
   - 不改產生器（`gen_pom.mjs` 等）、不改測試檔：產生器改讀 metadata 是下一張契約（設計文件 Q4：先並存）。
   - metadata 裡不能有資料值（V3 會掃）。
   - `_人工設定.md` 程式只讀，不覆寫人填過的格子。
   - 不上傳任何 trace／HAR／截圖到 Notion。

6. **做法**：
   1. `build_metadata.mjs`：讀 `state/materials/<最新日期>/`（或 `--pkg=`）＋ `_api-schema/`，每頁產出：身分（模組、頁名、網址、版型）、畫面（頁籤、表格欄位、篩選欄位＋種類＋日期型態、頁面按鈕、只有圖示的按鈕、下拉選單、視窗＋欄位＋必填）、API（開頁打的、開頁錯誤、API 文件的查詢參數）、探索結果（點進去送出：點擊次數、點滿上限、找到的 500、前端錯誤）、來源。
   2. 篩選欄位對應的參數：材料包有就填（deep 那層點篩選面板送出的請求），沒有就寫「還沒有」，不猜。
   3. 列上按鈕依頁籤分：deep 那層有切頁籤的紀錄就用，沒有就只記預設頁籤並註明。
   4. 連結區塊：掃 `系統知識/業務規則/`、`pom/pages/`、`tests/specs/`、Notion 缺陷表（模組＋頁面），名稱對不上的列出來。
   5. `_人工設定.md` 草稿：從 `explore_exclude.txt`、範圍排除、`測試優先度_資產管理.md` 填「要不要測、優先度」，其他格子留「（你填）」。
   6. `explore.mjs` 的 `pageType` 修版型判斷（拓樸、圖表晚畫出來），用 `--only` 重跑那 6 頁唯讀確認。

7. **驗證（Done gate）**：

   | # | 指令 | 預期 |
   |---|---|---|
   | V1 | `node scripts/round/build_metadata.mjs --module=assetsmanager` | `系統知識/頁面/資產管理/` 44 份；每份都有身分、畫面、API、來源四個區塊 |
   | V2 | 抽查：`資產管理/IP配發申請.json` 對照設計文件範例 | 頁籤 4 個、篩選 9 個（申請時間／配發時間＝起訖、含時間）、視窗 2 個、只有圖示的按鈕 3 個；資產管理點進去送出跑完的話，探索結果有數字 |
   | V3 | `node scripts/round/build_metadata.mjs --check-no-data`（掃產出有沒有 IP、單號、email、人名欄位的值） | 0 筆 |
   | V4 | `node scripts/explore/explore.mjs --module=assetsmanager --only=<那 6 頁各自片段> --readonly --force --out=<scratchpad>` | 4 頁拓樸／批次變更不再是「看不出來」；兩頁分析是圖表頁 |
   | V5 | 跑兩次 V1，`git diff 系統知識/頁面` | 第二次沒有任何差異（產出穩定，不帶時間戳以外的隨機內容） |
   | V6 | 有資料的另外四個模組（弱點管理、系統設定、FW規則檢視、RAS連線查閱）各跑一次 | 每模組頁數＝材料包頁數，沒有錯誤 |
   | V7 | `git diff --stat` | 只動第 4 點列的檔案 |

   **門檻**：V1～V7 全部符合。

8. **受測系統協調**：只有 V4 連 .89，而且是只看不點，可以跟別人同時跑。其他都讀本機材料包。

9. **Critic**：做完把 diff 和兩份抽查的 metadata 交另一隻 AI 審，重點：有沒有漏資料值、版型修改會不會讓其他頁改判、人工設定會不會被覆寫。

10. **版本控制**：`feature/ai-fuzz-testing`，驗證通過、使用者同意才 commit。

## 進度

- ✅ `scripts/round/build_metadata.mjs` 第一版（10-28）：資產管理 44、弱點管理 7、系統設定 4、FW規則檢視 7、RAS連線查閱 9，共 71 頁。
  - V3 ✅：第一次掃到 30 個 IP（「資產管理 › IP資產批次變更」開頁打 `ip-filter/<IP>/`），API 路徑的 IP 改成 `{ip}` 後 0 筆。
  - V5 ✅：重產兩次 `diff -r` 無差異。
  - V2 部分：IP配發申請 頁籤 4、篩選 9（日期起訖含時間）、視窗 2、圖示按鈕 3 ✅；探索結果要等資產管理點進去送出跑完重產。機房地點管理（已跑完）有點擊次數、寫入 API。
- ✅ 版型修正（V4）：`pageType` 認 vue-flow（拓樸圖）、自訂 `.tr` 列、沒有表單欄位的 `.tableSection`（查詢與報表），dashboard 路由沒表格／iframe 當圖表頁。資產管理 44 頁重跑唯讀比對：只有那 6 頁改變。第一版把 `.tableSection` 一律當列表，害「申請逾期通知設定」（表單頁也用這個外框）變列表頁，已修。
  - 今天的材料包還是舊版型：等資產管理點進去送出跑完，把 `scratchpad/am_layout3` 的版型補回材料包與 `state/materials/pages.json`，再重產 metadata。
- ✅ `_人工設定.md` 草稿：檔案不存在才產；資產管理 43/44 頁照測試優先度填高／中／低；人改過後重產不會被覆寫（實測）。
- ⬜ Notion 已知缺陷連結、V6（vms 等只有唯讀，探索結果等點進去送出）、V7、Critic。
