# 手動設定 Hermes（QA 用的 `qa` profile）

在 Hermes 畫面上一項一項設定 QA 要用的 profile。每一項後面附「對應指令」：畫面上沒有入口的，只能用指令設。

> **注意**：`setup.sh` 第 4 步（`hermes/setup.mjs`）會照 `hermes/profile.json` 把下面 1～8 項寫回去。
> 手動設定之後，**不要再跑整支 `setup.sh`**，否則會蓋掉你在畫面上改的值。
> 只想同步辦公室外掛時，跑 `node hermes/setup.mjs --plugins-only`（只裝外掛，不動其他設定）。
> `--plugins-only` **不會**更新 skill 路徑（第 86 行那條 `skills.external_dirs`）。12-03 起 skill 搬到 `skills/`，舊的伺服器 pull 之後要跑一次完整的 `node hermes/setup.mjs`，或手動跑第 86 行的指令，不然看板卡上寫的 skill 會載入不到。

- **畫面**：伺服器上的 Hermes 網頁版 `http://10.11.233.112:8120/`（左上角選 profile；網址的 `?profile=` 也會跟著變）。
- **指令**：在容器裡執行：先 `ssh <你的帳號>@10.11.233.112` 連上伺服器，再 `docker exec -it hermes bash` 進容器（權限不夠前面加 `sudo`）。
- **路徑**：QA 資料夾在容器裡是 `/opt/data/qa`。
- 畫面上的字樣以英文介面為準（繁中介面大部分還沒翻譯）。

---

## 1. 建立 profile `qa`

| | |
|---|---|
| 畫面 | 左側 profile 列（彩色方塊）→ **New profile** → 名稱 `qa`，從 `default` 複製（clone），帶入模型和 API key |
| 指令 | `hermes profile create qa --clone --no-alias --description "QA 固定流程的 AI 節點"` |
| 確認 | profile 列出現 `qa` |

**之後的設定都要套在 `qa` 上**：設定頁頂端的 **Applies to** 選 `qa`；Capabilities 頁上方的範圍也選 `qa`。

## 2. 模型：Claude 訂閱

先在 `qa` 裝好 Claude 訂閱外掛（畫面上沒有安裝這個外掛的入口；只裝在 `qa`，`setup.sh` 第 4 步會自動裝）：

```bash
hermes -p qa plugins install claude-subscription-directsdk
hermes -p qa plugins enable claude-subscription-directsdk
```

外掛透過容器裡的 Claude Code 命令列跑 AI，所以還要：

1. **Claude Code 命令列**：`npm install -g --prefix "$HOME/.npm-global" @anthropic-ai/claude-code`（`setup.sh` 第 4 步會自動裝）。
2. **登入**：在有瀏覽器的電腦跑 `claude setup-token`，把印出的 token 設成 `qa` profile 的 `CLAUDE_CODE_OAUTH_TOKEN`（見第 10 節）。
   只有 `qa` 用這個登入；容器裡別的 profile 不受影響。

`claude_config_dir`（指定登入資料夾）是 Windows 本機用的，容器用上面的 token，不用設。

| | |
|---|---|
| 畫面 | **Settings → Model → Main model**：Provider 選 `claude-subscription-directsdk-experimental`、Model 選 `sonnet` → **Apply** |
| 指令 | `hermes -p qa config set model.provider claude-subscription-directsdk-experimental`<br>`hermes -p qa config set model.default sonnet` |

## 3. 危險指令的審核模型

AI 要執行危險指令時，由這個小模型判斷放不放行。需要 Gemini 的 API key。

| | |
|---|---|
| 畫面 | **Settings → Model → Auxiliary models**，`approval` 那一列：Provider `gemini`、Model `gemini-3.1-flash-lite` |
| 指令 | `hermes -p qa config set auxiliary.approval.provider gemini`<br>`hermes -p qa config set auxiliary.approval.model gemini-3.1-flash-lite` |

## 4. 關掉記憶

每次都照 skill 做，不累積「上次學到的」，結果才穩定。

| | |
|---|---|
| 畫面 | **Settings → Memory & Context**（persistent 區）：記憶、使用者側寫兩個都**關** |
| 指令 | `hermes -p qa config set memory.memory_enabled false`<br>`hermes -p qa config set memory.user_profile_enabled false` |

## 5. SOUL.md（這個 profile 的角色說明）

| | |
|---|---|
| 畫面 | 左側 profile 列，在 `qa` 上按右鍵 → **Edit SOUL.md…**，貼上下面整段 |
| 檔案位置 | `qa` profile 資料夾裡的 `SOUL.md`（`hermes profile show qa` 會列出 Path） |

```markdown
# QA 固定流程的 AI（qa）

你是 QA 平台固定流程（LangGraph）裡會用到 AI 的那幾步；這個 profile 負責：固定流程的 AI 節點：寫測試（write-flow-test）、寫測試對話（write-chat）、分析失敗（analyze-failure）、Issue 重測判斷（retest-issue）、比對文件／草稿／上 .89 查證（compare-doc）。

工作資料夾：/opt/data/qa

- 流程叫你時，問題開頭會附「這一步的做法（skill：…）」：照那份做，只回問題要的格式。不用另外讀 CLAUDE.md 或其他規則檔。
- 看板卡上寫了 skill（例如 analyze-failure）：用 skills 工具載入那份照做。
- 問題沒給的資料不要猜；拿不定就照 skill 寫的保守做法回，或在看板卡上 block、寫清楚要人決定什麼。
- 不要開新看板卡、不要改工單或缺陷狀態：下一步做什麼由流程程式決定。
- 一律繁體中文。
```

## 6. skill 來源資料夾（畫面上沒有入口）

讓 Hermes 從 QA 的 repo 讀 skill（write-flow-test、analyze-failure…），並且不讓 AI 自己產生新 skill。

```bash
hermes -p qa config set skills.external_dirs '["/opt/data/qa/skills"]'
hermes -p qa config set skills.creation_nudge_interval 0
```

| | |
|---|---|
| 確認 | **Capabilities → Skills**（範圍選 `qa`）看得到 `write-flow-test`、`analyze-failure`、`compare-doc` 等 |

repo 裡的 skill 改了，下次叫 AI 就會用新內容，不用重開。

## 7. 預設工具：只留判斷用的

看板派給 `qa` 的 AI（判斷類步驟）只需要讀資料、回答，所以不給終端機和讀寫檔。寫測試、看圖這兩步由流程程式叫 AI 時臨時多給工具，跟這裡的設定無關。

| | |
|---|---|
| 畫面 | **Capabilities → Tools**（範圍選 `qa`）：只開 `kanban`、`skills`、`clarify`、`todo`，其他全部關 |
| 指令 | `hermes -p qa config set platform_toolsets.cli '["kanban","skills","clarify","todo"]'` |

## 8. Playwright MCP（寫測試用）

寫測試時，AI 用跟測試同一套 Playwright 去 .89 實際點畫面。只有寫測試這一步會啟動它，判斷類步驟不會多等。

| | |
|---|---|
| 畫面 | **Capabilities → Connectors → Add your own**（範圍選 `qa`），照下表填 |

| 欄位 | 填什麼 |
|---|---|
| Name | `playwright-test`（一定要這個名稱，流程程式靠它找到這組工具） |
| Type | `STDIO` |
| Command to launch | `npx` |
| Arguments | `playwright`、`run-test-mcp-server`（分兩列） |
| Environment variables | `NODE_OPTIONS` = `--require ./scripts/alias-fixtures.cjs`<br>`PW_MCP_SESSION` = `1`<br>`PLAYWRIGHT_BROWSERS_PATH` = `/opt/data/pw-browsers` |
| Working directory | `/opt/data/qa` |

畫面上沒有逾時欄位，建好後再補：

```bash
hermes -p qa config set mcp_servers.playwright-test.timeout 900
hermes -p qa config set mcp_servers.playwright-test.connect_timeout 120
```

`PLAYWRIGHT_BROWSERS_PATH` 不能省：Hermes 啟動 MCP 時不會把容器的環境變數傳進去，少了這一行就找不到 QA 裝的 Chromium。

| | |
|---|---|
| 確認 | `hermes -p qa mcp list` 看得到 `playwright-test`；`hermes -p qa mcp test playwright-test` 能連上，並列出 `browser_*` 工具 |

## 9. 辦公室外掛 `qa-map`

外掛檔案要先展開、換路徑才能用，不建議手動複製。用指令只同步外掛：

```bash
cd /opt/data/qa && node hermes/setup.mjs --plugins-only
```

| | |
|---|---|
| 確認 | **Capabilities → Plugins**：`qa-map` 是開的；辦公室畫面有「自動化測試」分頁 |
| 改了 `ui.js` | 重開桌面版／重新整理網頁版 |
| 改了辦公室後端的邏輯（`scripts/office/office.mjs`、`scripts/flow/*.mjs`） | 不用重開：`git pull` 後下一次請求就是新的 |
| 改了 `plugin_api.py`（只有新增入口、改交付方式才會改到） | 要重開 gateway（容器版：`docker restart hermes`） |

## 10. 機密（QA 的 4 個 key）

放在 `qa` profile 自己的 `.env`（`$HERMES_HOME/profiles/qa/.env`），QA 的排程和辦公室都從這裡讀。

| | |
|---|---|
| 畫面 | **Keys** 頁，左上角選 `qa` → 最下面「自訂 key」加：`TEST_USERNAME`、`TEST_PASSWORD`（登入 .89 的帳密）、`QA_PASSWORD`（qa_ 小帳號的密碼）、`NOTION_TOKEN`（Bug Tracker 的 integration token）、`CLAUDE_CODE_OAUTH_TOKEN`（Claude 訂閱登入，見第 2 節） |
| 指令 | `hermes -p qa config set TEST_USERNAME <值>`（其他 3 個同樣寫法） |
| 確認 | `bash /opt/data/qa/setup.sh` 第 5 步印「機密齊全」 |

- 讀的順序：`server.env` → `/opt/data/qa/.env`（舊做法，有的話）→ `qa` profile 的 `.env`，同名的後面蓋前面，所以網頁上設的會贏。
- 不要放在整台 Hermes 的 Keys（不選 profile）：那裡有日報的 `NOTION_TOKEN`，QA 不讀那份。
- Hermes 叫 `qa` 的 AI 時會帶入這份 `.env`，寫測試那步（有終端機）讀得到這些值。
- 辦公室「環境」裡改 .89 網址、帳密，也是寫到這份。

## 11. 看板和排程

**看板**（整台 Hermes 共用，不屬於 `qa` profile）：左側 **Kanban** 要有看板 `qa`。工單卡指派給 `qa-runner`：它不是 AI，是排程撿起來跑的流程程式。

**排程**（12-04 起建在 `qa` profile）：4 個「不叫 AI」的排程，在畫面 **Cron／Scheduled jobs**（範圍選 `qa`）看得到，建立要用指令。
Hermes 規定排程腳本要放在 profile 自己的 `scripts/` 裡，所以那裡只放 4 支一行小殼，直接叫 git 管的 `/opt/data/qa/scripts/cron/qa-cron.sh`：`git pull` 後排程就跑新版，不用重新複製。

```bash
d="$HERMES_HOME/profiles/qa/scripts"; mkdir -p "$d"
for t in runner notion chores backup; do
  printf '#!/usr/bin/env bash
exec bash "/opt/data/qa/scripts/cron/qa-cron.sh" %s
' "$t" > "$d/qa-$t.sh"
done
hermes -p qa cron create "every 1m"   --no-agent --script qa-runner.sh --deliver local --name qa-runner
hermes -p qa cron create "every 1m"   --no-agent --script qa-notion.sh --deliver local --name qa-notion
hermes -p qa cron create "every 5m"   --no-agent --script qa-chores.sh --deliver local --name qa-chores
hermes -p qa cron create "30 3 * * *" --no-agent --script qa-backup.sh --deliver local --name qa-backup
```

| 排程 | 多久一次 | 做什麼 |
|---|---|---|
| qa-runner | 每 1 分 | 撿看板上的工單來跑 |
| qa-notion | 每 1 分 | 看 Notion 缺陷狀態有沒有變 |
| qa-chores | 每 5 分 | 收尾：發 issue、讀 GitHub 看板、輪次結果 |
| qa-backup | 每天 3:30 | 備份看板 |

---

## 設完之後檢查

1. 指令 `hermes -p qa config get model.default` 回 `sonnet`；`bash /opt/data/qa/setup.sh` 第 5 步印「機密齊全」。
2. **Capabilities → Tools**（`qa`）只開 4 個工具；**Connectors** 有 `playwright-test`。
3. 在辦公室開一張「寫測試」工單，看板上看得到 AI 卡；它的過程中出現 `瀏覽器：…`（Playwright MCP 的工具），就代表有用到 MCP。
