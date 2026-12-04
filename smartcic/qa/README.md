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
│   ├── cron/qa-cron.sh        # 4 個排程的主邏輯
│   ├── trace_store.mjs        # Trace 上傳 GitHub、下載備份
│   └── ...
├── skills/                     # Hermes AI skills（flow 指南）
├── pom/                        # Page Object Model（測試頁面操作）
├── tests/                      # Playwright 測試程式
├── state/                      # 運行時狀態（trace、報告等）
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

## Trace Viewer

點工單的 **Trace** 按鈕自動打開 Playwright Trace Viewer：
- **原理：** 後端自動在 port 9323 啟動 `show-trace` 伺服器
- **位置：** trace.zip 存在 `/opt/data/qa/state/traces/`
- **訪問：** `http://10.11.233.112:9323`（.112 內網可訪問）

## 相關文檔

- `hermes/profile.json` — qa profile 模型和工具設定
- `hermes/plugins/qa-map/` — 看板外掛（前後端）
- `scripts/flow/` — LangGraph 自動化流程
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
