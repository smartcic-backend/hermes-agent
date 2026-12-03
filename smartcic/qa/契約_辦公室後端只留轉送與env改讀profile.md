# 契約：辦公室後端只留一個轉送入口；QA 的機密改放 qa profile 的 .env

> 2026-12-03 起草，使用者同意（「1. 好，改成 plugin_api.py 只剩一個轉送入口／3. 好」）。照 `PlaywrightAgent/專案管理/契約範本.md`。
> **排在 `契約_清理舊做法與改名.md` 全部做完之後**（兩份都改 `setup.sh`、`plugin_api.py`、手動設定文件，同時做會衝突）。路徑以那份做完後的新位置為準（`hermes/`、`skills/`）；那份沒做完就不要開工。
> 分 2 部分，各自 Done gate 過了、commit 了才算。只 commit、不 push。

## 1. 角色

你是這條線的 Actor，只做本契約的事。不改辦公室畫面的行為（每個按鈕按下去結果要跟改之前一樣），不改任何測試。

## 2. 背景（動工前必讀）

- 唯一來源：fork `C:\Users\2600066\Desktop\2600408\hermes-agent\smartcic\qa`，分支 `feat/smartcic-qa`。部署在 .112 的 `hermes` 容器，`/opt/data/qa` 就是這個資料夾。
- 本機沒有 node_modules：用 `契約_清理舊做法與改名.md` 第 2 節的 junction 做法，跑完拿掉。
- **為什麼要改 A**：Hermes 只在 gateway 啟動時載入一次 `plugin_api.py`（`hermes_cli/web_server_dashboard.py` 的熱掛載只管新裝的外掛），所以改 Python 就要重開 gateway＝重開容器、中斷工單。node 腳本每次請求重新執行，改了馬上生效。現在 `plugin_api.py` 847 行、33 個入口，其中 14 個還有 Python 邏輯：`/flow-rerun`、`/flow-stop`、`/flow-items`、`/write-image`、`/write-chat-result`、`/todo-bug-detail`、`/todo-answer`、`/todo-bug`、`/todo-job`、`/flow-log`、`/bg`、`/recent-jobs`、`/round`；其他 19 個已經只是「跑 node、回結果」。另外 `/env-cred`、`/env-target` 會寫 `.env`（`_env_put`）。
- **為什麼要改 B**：使用者要機密在 Hermes 網頁上就能設，不用到機器那層。Hermes 網頁版 Keys 頁（`web/src/pages/EnvPage.tsx` 的自訂 key）照左上角選的 profile 存到 `$HERMES_HOME/profiles/<profile>/.env`；指令 `hermes -p qa config set KEY 值` 也寫同一份。用 **qa profile 自己的 .env**，不是整台的 `/opt/data/.env`（那份有日報的 `NOTION_TOKEN`，不能被 QA 拿到，見 `server.env` 開頭說明）。
- 使用者知道並接受：Hermes 叫 qa 的 AI 時會帶入這份 .env，寫測試那步（有終端機）讀得到這些值。
- 讀 .env 的地方：啟動端 `scripts/cron/qa-cron.sh`（讀 server.env＋.env 再 export）、`plugin_api.py` 的 `_clean_env()`；大約 30 支腳本與 `playwright.config.ts` 自己 `dotenv.config()` 讀 `<qa>/.env`。dotenv **不蓋掉已經有的環境變數**，所以只要啟動端先 export 好，腳本的 dotenv 讀不到檔也沒關係。

## 3. 目標

A：以後改辦公室後端只要 `git pull`（＋改 ui.js 時 `setup.mjs --plugins-only`、重新整理網頁），不用重開 gateway。
B：QA 的 4 個機密在 Hermes 網頁 Keys 頁（選 qa）或 `hermes -p qa config set` 就能設，伺服器上不需要 `/opt/data/qa/.env`。

## 4. 允許改的檔案

`hermes/plugins/qa-map/dashboard/plugin_api.py`、`hermes/plugins/qa-map/ui.js`（只改打的網址）、`scripts/office/**`（新增，放從 Python 搬出來的邏輯；或放 `scripts/flow/` 既有檔旁）、`scripts/cron/qa-cron.sh`、`setup.sh`、`env.example`、`server.env`（只改說明）、`hermes/setup.mjs`（只在需要時）、`scripts/hermes_paths.mjs`、`scripts/check_stale.mjs`、`手動設定Hermes.md`、對應的 `*.test.mjs`、本契約。

## 5. 禁區（違反即退件）

- 每個入口改完回傳的 JSON 欄位要跟改之前一樣（ui.js 只改網址，不改解析）。
- 轉送入口**只准跑白名單裡的腳本**，參數只能照白名單定義傳；不准接受任意路徑、任意指令（這是網頁打得到的入口）。
- Windows 本機（`os.name == "nt"`）的讀法照舊能用：沒有 qa profile .env 時退回讀 `<qa>/.env`。
- 不刪伺服器上既有的 `/opt/data/qa/.env`（人自己決定何時刪）；不印出任何機密值（log、錯誤訊息、健康檢查都只說「有／沒有」）。
- 不重開 gateway、不 push。

## 6. 做法

### A. `plugin_api.py` 只留轉送入口
1. **先錄基線**：寫 `scripts/office/snapshot_routes.test.mjs`（或 Python 測試）：對 33 個入口各準備一組代表性參數，用假的 node 結果／假資料夾跑舊版，存下回傳 JSON（`state/` 以外的 fixtures 資料夾）。
2. 把 14 個有 Python 邏輯的入口逐一搬成 node（建議 `scripts/office/<入口>.mjs`，或併進現有 `office_view.mjs`／`office_panels.mjs`）。`/write-image` 是 POST 帶 base64：node 端從 stdin 讀。
3. `plugin_api.py` 改成：
   - 一個表 `ROUTES = { "flow-open": ("scripts/flow/open_job.mjs", [允許的參數名], 逾時秒數, 快取秒數), … }`；
   - 一個 `GET/POST /run/{name}`：查表、只把表裡列的參數轉成 `--k=v`、跑 node、回 JSON；name 不在表裡回 404。
   - 舊的 33 個網址先保留成薄別名（一行轉給 `/run/<名>`），ui.js 全部改打 `/run/<名>` 後再刪別名。
   - 留下的 Python 只有：轉送、快取、`_clean_env`、路徑判斷。目標 ≤ 200 行。
4. **白名單本身放 Python**（避免網頁改得到要跑什麼）；新增一個入口才需要改 Python＋重開一次，改既有入口的邏輯不用。在檔頭註解寫清楚這條規則。

### B. 機密改讀 qa profile 的 .env
1. 讀法統一成一個順序（Linux）：`server.env` → `$HERMES_HOME/profiles/${QA_PROFILE:-qa}/.env` → `<qa>/.env`（相容，有就讀，後面蓋前面）。`qa-cron.sh` 和 `_clean_env()` 都照這個順序；Windows 照舊。
2. `/env-cred`、`/env-target` 寫回時：Linux 寫 qa profile 的 .env（照 Hermes 寫法保留其他行、權限 owner-only；能用 `hermes -p qa config set` 就用它，不要自己猜格式），Windows 照舊寫 `<qa>/.env`。
3. `setup.sh` 第 5 步：檢查 4 個 key 在 qa profile .env（或舊的 `<qa>/.env`）有沒有值，缺的印「到 Hermes 網頁 Keys 頁、左上角選 qa，加 <KEY>；或 `hermes -p qa config set <KEY> <值>`」，不印值。
4. `env.example` 改成說明「伺服器上不用這份，機密設在 qa profile；Windows 本機才用」。
5. `手動設定Hermes.md` 新增一節「機密（QA 的 4 個 key）」：網頁 Keys 頁選 qa 加哪 4 個、指令寫法、確認方法。

## 7. 驗證（Done gate）

A：
1. 基線快照測試：33 個入口在新版的回傳 JSON **跟基線完全一樣**（`node --test scripts/office/snapshot_routes.test.mjs` 全綠）。
2. 白名單測試：`/run/不存在` → 404；帶表外參數 → 參數被丟掉、不會出現在 node 指令列；參數值含換行／`--` 開頭 → 拒絕。
3. `python -m py_compile plugin_api.py` 通過；`wc -l plugin_api.py` ≤ 200。
4. `grep -n "/api/plugins/qa-map/[a-z]" ui.js` 打的網址全部是 `/run/…`（或列出還沒改的、原因）。
5. 全套單元測試 fail 數 ≤ 開工前基線、失敗名單是基線子集；`check_stale` 全綠。
6. 若本機有可用的 Hermes（`node scripts/preview_office.mjs --real` 能開）：點「待處理」「工單」「寫測試」各一次截圖，跟改前截圖比，畫面與資料一致。沒有就寫明「沒實機看」。

B：
1. 單元測試：假的 `HERMES_HOME`（暫存資料夾）放 `profiles/qa/.env` 寫 `TEST_USERNAME=a`，`<qa>/.env` 寫 `TEST_USERNAME=b` → `qa-cron.sh` 載入後是 b（後面蓋前面）；拿掉 `<qa>/.env` → 是 a；兩份都沒有 → 腳本照舊報缺。`_clean_env()` 同樣三種情況。
2. `/env-cred` 寫回測試：Linux 模式寫到 `profiles/qa/.env`、其他行保留、檔案權限 600（Windows 跳過權限檢查）；回傳不含密碼。
3. `bash -n scripts/cron/qa-cron.sh`、`bash -n setup.sh` 通過；`grep -rn "TEST_PASSWORD=" --include=*.log state/` 0 筆（沒印出值）。

全部做完：交另一個乾淨 session 當 Critic 讀 diff（重點：白名單有沒有漏洞、有沒有印出機密、回傳格式有沒有變），再回報使用者：commit hash、測試數字、沒實跑的、使用者在 .112 要做的事（`git pull` → `node hermes/setup.mjs --plugins-only` → **最後一次** `docker restart hermes` → 網頁 Keys 頁選 qa 填 4 個 key → `bash /opt/data/qa/setup.sh` 第 5 步全綠）。

## 8. 受測系統協調

不碰 .89。

## 9. 版本控制

`feat/smartcic-qa` 上，A、B 各一個（或幾個）commit，`refactor(smartcic/qa): …`，結尾加 Co-Authored-By。只 commit 這份契約列的檔。不 push。
