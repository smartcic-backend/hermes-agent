# QA 自動化測試平台

共用 Hermes 容器上的 QA 測試自動化系統。

## 快速開始

### 1️⃣ 機器上（.112）：拉取代碼
```bash
cd /opt/data
git pull origin feat/smartcic-qa
ls qa/setup.sh
```

### 2️⃣ 容器內：執行自動安裝
```bash
docker exec -it hermes bash /opt/data/qa/setup.sh
```

**自動完成：**
- npm ci、Playwright Chromium、中文字型、Claude Code CLI
- 建立 `qa` profile、裝外掛（qa-map、Claude 訂閱）
- 建立 4 個 cron 排程（runner、notion、chores、backup）

### 3️⃣ Hermes 網頁後台：填入機密
訪問 `http://10.11.233.112:8120`，左上角選 `qa` profile，到 **Keys** 頁填入：
- `TEST_USERNAME`、`TEST_PASSWORD` — .89 測試系統帳號密碼
- `QA_PASSWORD` — qa_ 帳號密碼
- `NOTION_TOKEN` — Bug Tracker token
- `CLAUDE_CODE_OAUTH_TOKEN` — Claude 訂閱 token（`claude setup-token` 產生）

## 目錄結構

```
smartcic/qa/
├── setup.sh                    # 自動安裝腳本（一次執行）
├── server.env                  # 不機密的設定（進 git）
├── package.json                # npm 套件
├── hermes/
│   ├── setup.mjs              # 建 qa profile、裝外掛
│   ├── plugins/qa-map/        # 辦公室外掛（看板）
│   └── profile.json           # qa profile 預設設定
├── scripts/
│   ├── lib/paths.cjs          # 檔案放哪：全專案唯一決定的地方（.mjs 是 ESM 出口）
│   ├── lib/env.cjs            # 讀設定檔：server.env → .env → qa profile .env
│   ├── check_layout.mjs       # 護欄：擋寫死路徑、自己讀 .env（見下方「寫程式的規矩」）
│   ├── cron/qa-cron.sh        # 4 個排程的主邏輯
│   ├── trace_store.mjs        # Trace 上傳 GitHub、下載備份
│   └── ...
├── skills/                     # Hermes AI skills（flow 指南）
├── pom/                        # Page Object Model（測試頁面操作）
├── tests/                      # Playwright 測試程式
├── state/                      # 執行時狀態（trace、快照、流程紀錄…）；位置可用 QA_STATE_DIR 換
├── reports/                    # 每輪報告；位置可用 QA_REPORTS_DIR 換
└── 系統知識/、文件草稿/       # 知識庫、自動產出的資料

git 管理：code、skills、scripts；state、reports 不入 git。
```

## 主要命令

| 用途 | 命令 |
|---|---|
| **安裝（一次）** | `docker exec -it hermes bash /opt/data/qa/setup.sh` |
| **看排程** | `hermes -p qa cron list` |
| **手動跑一次排程** | `hermes -p qa cron run <id>` |
| **看 Trace** | Hermes UI 點工單的 Trace → 自動打開 `http://10.11.233.112:9323` |
| **看報告** | Hermes UI → 看板卡片 → 報告按鈕 |
| **開發測試** | `npx playwright test` |
| **單元測試**（程式本身） | `npm run test:unit` |
| **檢查路徑／設定寫法** | `npm run check:layout` |

## 寫程式的規矩（路徑、設定）

以前每支腳本自己算專案根目錄、寫死 `state/xxx`、自己 `dotenv.config()`，換個資料夾執行或搬到伺服器就找不到檔、讀不到機密。現在一律這樣寫：

```js
// ESM（scripts/ 底下的 .mjs）
import { ROOT, paths } from './lib/paths.mjs';   // scripts/flow/ 底下是 '../lib/paths.mjs'
import { loadEnv, need } from './lib/env.mjs';
loadEnv();                                        // 程式一開頭叫一次

const dir  = paths.state('deep-explore', mod);    // 不要寫 path.join(ROOT, 'state', ...) 或 'state/...'
const out  = paths.reports(day, '更版比對');
const base = need('TEST_BASE_URL');               // 必填：沒設會直接講缺哪個
const forAi = paths.rel(dir);                     // 寫進給 AI 的提示文字：相對專案根、用 /
```

```ts
// playwright.config.ts、tests/、pom/（Playwright 會轉成 CommonJS，不能載 .mjs）
import { ROOT, paths } from '../scripts/lib/paths.cjs';
```

| 要什麼 | 用 |
|---|---|
| 專案根目錄 | `ROOT`、`paths.root(...)` |
| state／flows／cache | `paths.state(...)`、`paths.flows(...)`、`paths.cache(...)` |
| 報告 | `paths.reports(day, ...)` |
| 其他專案內資料夾 | `paths.pom()`、`paths.tests()`、`paths.knowledge()`（系統知識）、`paths.results()`、`paths.scripts()` |

- **設定檔讀的順序**（後面蓋前面）：`server.env`（只有 Linux）→ `.env`（本機）→ qa profile 的 `.env`（伺服器機密）。呼叫端已經放進環境變數的（cron、外掛、單元測試）不會被蓋掉。
- **換位置的環境變數**：`QA_STATE_DIR`、`QA_REPORTS_DIR`（單元測試指到暫存資料夾、伺服器可指到 volume）。舊的 `QA_STATE_ROOT`、`FLOW_STATE_DIR`、`QA_CACHE_DIR` 還認，新程式不要再用。
- **護欄**：`scripts/check_layout.test.mjs`（`npm run test:unit` 會跑）擋新寫的違規：自己算根目錄、寫死 `state/`／`reports/`、自己讀 `.env`、靠 `process.cwd()`、寫死某台機器的路徑。還沒改完的舊檔記在 `scripts/check_layout.baseline.json`，只能變少；改好一支就跑 `node scripts/check_layout.mjs --update`。
- 真的需要例外（例：使用者在命令列給的相對路徑，要照目前資料夾解）：在那行後面加 `// layout-ok: 原因`。

## Trace Viewer

點工單的 **Trace** 按鈕自動打開 Playwright Trace Viewer：
- **原理：** 後端自動在 port 9323 啟動 `show-trace` 伺服器
- **位置：** trace.zip 存在 `/opt/data/qa/state/traces/`
- **訪問：** `http://10.11.233.112:9323`（.112 內網可訪問）

## 相關文檔

- `hermes/profile.json` — qa profile 模型和工具設定
- `hermes/plugins/qa-map/` — 看板外掛（前後端）
- `scripts/flow/` — LangGraph 自動化流程
- `scripts/lib/paths.cjs`、`scripts/lib/env.cjs` — 路徑、設定檔（見「寫程式的規矩」）
- `skills/` — AI 決策指南

## 故障排除

**Setup.sh 失敗：**
- 檢查網路（npm install 需要網路）
- 檢查 GitHub CLI（`gh` 命令）
- 看日誌：`docker logs hermes`

**Trace 打不開：**
- 確認 `/opt/data/qa/state/traces/` 有 zip 檔
- 試 `npx playwright show-trace state/traces/xxx.zip`
- 確認 port 9323 沒被佔用

**排程沒跑：**
- `hermes -p qa cron list` 看排程狀態
- `hermes -p qa cron resume` 重啟排程系統
- 看 Hermes 日誌
