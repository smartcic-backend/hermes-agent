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
- npm ci、Playwright Chromium、中文字型
- 建立 `qa` profile、裝外掛（qa-map）
- 建立 4 個 cron 排程（runner、notion、chores、backup）

### 3️⃣ Hermes 網頁後台：填入機密
訪問 `http://10.11.233.112:8120`，左上角選 `qa` profile，到 **Keys** 頁填入：
- `TEST_USERNAME`、`TEST_PASSWORD` — .89 測試系統帳號密碼
- `QA_PASSWORD` — qa_ 帳號密碼
- `NOTION_TOKEN` — Bug Tracker token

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
├── config/                     # 不機密的資料檔（探索清單、已知缺陷、種子答案、selector-rules…），用 paths.config() 拿
├── scripts/
│   ├── lib/                   # 共用底層：paths.cjs（檔案放哪，唯一決定處）、env.cjs（讀設定檔）、檔案鎖、登入、費用控管…
│   ├── jobs/                  # 工單、問題卡、缺陷卡、環境鎖、常駐程式（daemons）
│   ├── flow/                  # 固定流程（LangGraph）：開單、跑測、重測、文件比對…
│   ├── runner/                # 看板 runner（qa_runner.py、kanban adapter／備份）
│   ├── cron/qa-cron.sh        # 4 個排程的主邏輯
│   ├── cards/                 # 流程卡執行
│   ├── round/                 # 每輪測試：跑輪、彙總、比對、報告
│   ├── explore/               # 頁面探索、快照、爬 aria／對話框
│   ├── pom-gen/               # 產生 POM、filter 測試、覆蓋率檢查
│   ├── seed/                  # 造測試資料（各模組 seed）
│   ├── doc/                   # 操作手冊：截圖、比對、發佈、文件中心
│   ├── notion/                # Notion Bug Tracker 同步、回寫
│   ├── github/                # Issue、git 同步（發 issue 時 trace 附進草稿）
│   ├── office/                # 辦公室看板資料、AI 狀態、健康檢查
│   ├── debug/                 # 一次性除錯工具
│   ├── legacy/                # 舊錄製工具（不再維護）
│   ├── check_layout.mjs       # 護欄：擋寫死路徑、自己讀 .env（見下方「寫程式的規矩」）
│   └── check_refs.mjs         # 引用檢查：程式、skills、文件寫到的檔案路徑要存在
├── skills/                     # Hermes AI skills（flow 指南）
├── pom/                        # Page Object Model（測試頁面操作）
├── tests/                      # Playwright 測試程式
│   ├── specs/                 # 正式測試（_api、_flow、_data、_pom_smoke、_缺陷重現…）；12-04 以前叫 _agents_trial
│   ├── _docs-capture/         # 文件截圖
│   └── _共用附件/             # 上傳用的檔案
├── state/                      # 執行時狀態（缺陷 trace 在 traces/<缺陷 id>/、快照、流程紀錄…）；位置可用 QA_STATE_DIR 換
├── reports/                    # 每輪報告；位置可用 QA_REPORTS_DIR 換
└── 系統知識/、文件草稿/       # 知識庫、自動產出的資料

git 管理：code、skills、scripts、config；state、reports 不入 git。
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
| **引用檢查**（搬檔、改名後） | `node scripts/check_refs.mjs` |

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
| 不機密的資料檔（config/） | `paths.config('known_defects.txt')` |
| 其他專案內資料夾 | `paths.pom()`、`paths.tests()`、`paths.knowledge()`（系統知識）、`paths.results()`、`paths.scripts()` |

- **設定檔讀的順序**（後面蓋前面）：`server.env`（只有 Linux）→ `.env`（本機）→ qa profile 的 `.env`（伺服器機密）。呼叫端已經放進環境變數的（cron、外掛、單元測試）不會被蓋掉。
- **換位置的環境變數**：`QA_STATE_DIR`、`QA_REPORTS_DIR`（單元測試指到暫存資料夾、伺服器可指到 volume）。舊的 `QA_STATE_ROOT`、`FLOW_STATE_DIR`、`QA_CACHE_DIR` 還認，新程式不要再用。
- **護欄**：`scripts/check_layout.test.mjs`（`npm run test:unit` 會跑）擋新寫的違規：自己算根目錄、寫死 `state/`／`reports/`、自己讀 `.env`、靠 `process.cwd()`、寫死某台機器的路徑。還沒改完的舊檔記在 `scripts/check_layout.baseline.json`，只能變少；改好一支就跑 `node scripts/check_layout.mjs --update`。
- 真的需要例外（例：使用者在命令列給的相對路徑，要照目前資料夾解）：在那行後面加 `// layout-ok: 原因`。

**新程式放哪個資料夾**：`scripts/` 根目錄不要再放新程式（只留 `check_layout.mjs`、`check_refs.mjs` 兩支護欄），照用途放子資料夾：
- 共用底層（路徑、設定、鎖、登入、費用…）→ `lib/`；工單／問題卡／缺陷卡／環境鎖／常駐程式 → `jobs/`
- 固定流程 → `flow/`；看板 runner → `runner/`；排程 → `cron/`；流程卡 → `cards/`
- 探索 → `explore/`；產 POM → `pom-gen/`；造資料 → `seed/`；每輪測試 → `round/`；操作手冊 → `doc/`；辦公室看板 → `office/`
- 外部服務 → `notion/`、`github/`；一次性除錯 → `debug/`
- 資料檔（清單、規則、答案）放專案根的 `config/`，不要放 `scripts/`。

搬檔或改名後跑 `node scripts/check_refs.mjs`，確認程式、skills、文件裡寫到的路徑都還找得到。

## Trace

- **存哪：** 失敗的 trace 先在 `test-results/`（7 天清）；寫回缺陷時，那條失敗自己的 trace.zip 複製到 `state/traces/<缺陷 id>/`（`scripts/lib/trace_store.mjs`），缺陷結案、不是缺陷、待優化就刪（`scripts/jobs/prune_files.mjs`，一天一次）。Notion 不記路徑、不放檔（太大）。
- **看：** 辦公室缺陷「展開詳細」→「下載 trace」→ 拖進 https://trace.playwright.dev （檔案只在瀏覽器裡開）。
- **給開發：** 發 issue 時 trace.zip 附進草稿（一個 25 MB 以內）；送後端只寫「跟 QA 拿」。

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

**Windows 本機：探索登入逾時（Chromium 放 Docker 原生 volume）：**
- 專案在 Windows 掛載資料夾時，Chromium（約 650MB）讀檔太慢，探索登入會逾時。.112（Linux）沒這問題，不需要。
- 複製範本：`cp docker-compose.override.example.yml docker-compose.override.yml`（該檔已 gitignore，只在本機）
- 在專案根目錄的 `.env` 加一行：`COMPOSE_FILE=docker-compose.local.yml;docker-compose.override.yml`，之後 `docker compose up -d` 會自動疊加；不設的話要自己帶 `-f docker-compose.local.yml -f docker-compose.override.yml`
- 範本同時把 `node_modules` 也放原生 volume：放在掛載資料夾時，載入 `@langchain/langgraph` 要 36 秒（幾千個小檔案），工單認領後辦公室晚 30 秒才顯示「執行中」；放 volume 後約 1 秒
- 範本還把 `TMPDIR`／`TMP`／`TEMP` 設成容器的 `/tmp`：Hermes 預設把暫存放 `<profile>/cache/scratch`，本機那裡是 Windows 掛載，Chromium 的暫存資料夾寫在那裡會被卡住，工單啟動的探索登入逾時（手動跑沒事、只有工單會）；Hermes 看到使用者自己設了這三個就不會再改
- 第一次套用會重建容器；新 volume 是空的，要重裝：Chromium 跑 `bash /opt/data/qa/setup.sh`；node_modules 要先 `docker exec hermes chown hermes:hermes /opt/data/qa/node_modules`（volume 預設 root 擁有），再以 hermes 身分 `npm ci`（setup.sh 第 1 步就是）

**缺陷沒有 trace：**
- 看 `state/traces/<缺陷 id>/` 有沒有 zip；沒有＝這筆還沒在 12-30 以後重測到「還在」，按重測
- 本機看：`npx playwright show-trace state/traces/<缺陷 id>/1/trace.zip`

**排程沒跑：**
- `hermes -p qa cron list` 看排程狀態
- `hermes -p qa cron resume` 重啟排程系統
- 看 Hermes 日誌
