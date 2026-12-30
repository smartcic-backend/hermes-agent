#!/usr/bin/env bash
# QA 的定時工作，給 Hermes cron「no-agent」模式跑（不叫 AI、不花 token）。排程建在 qa profile（12-04）：
# Hermes 規定 cron 腳本要在 profile 的 scripts/ 裡，setup.sh 在那裡寫 4 支一行小殼，直接叫這支（git 管，不複製）：
#
#   qa-runner.sh   每 1 分   看板上的【工單】卡 → 認領、啟動 LangGraph 流程（qa_runner.py --once）
#   qa-notion.sh   每 1 分   Notion 缺陷改「已修」「已核對」→ 開重測／補重現測試工單（notion_watch --once）
#   qa-chores.sh   每 5 分   發 GitHub issue、讀 GitHub 看板、每輪結果小檔、一天一次清舊測試檔（job_closer --once）
#   qa-backup.sh   每天 3:30 看板 db 線上備份（kanban_backup.py）
#
# 正常時什麼都不印（Hermes 就不送通知）；失敗才印一行＋log 最後幾行（Hermes 會送錯誤通知）。
# 每個工作的完整輸出寫 <QA 資料夾>/state/cron-<工作>.log。
#   bash qa-cron.sh runner|notion|chores|backup
#   bash qa-cron.sh runner --card=<卡號>   只認領那一張就跑（scripts/flow/start.mjs：不叫 AI 的工單開單就跑，12-08）
set -uo pipefail

task="${1:-}"
qa="${QA_PROJECT_ROOT:-/opt/data/qa}"
# 排程跑在 qa profile 時 HERMES_HOME 是 <根目錄>/profiles/qa：Chromium、HOME 要用 Hermes 根目錄
hh="${HERMES_HOME:-/opt/data}"; prof="${QA_PROFILE:-qa}"
case "$hh" in */profiles/*) hroot="${hh%/profiles/*}" ;; *) hroot="$hh" ;; esac
export HOME="${HOME:-$hroot}"
export TZ="${TZ:-Asia/Taipei}"
# 不沿用容器的 PLAYWRIGHT_BROWSERS_PATH（那是 Hermes 自己的 Chromium）。真正的值在 server.env（下面讀檔時蓋掉）；
# 這行只是 server.env 沒寫時的預設
export PLAYWRIGHT_BROWSERS_PATH="$hroot/pw-browsers"
export PYTHONIOENCODING=utf-8
py="${HERMES_PYTHON:-/opt/hermes/.venv/bin/python}"

cd "$qa" 2>/dev/null || { echo "QA 排程 $task：找不到 QA 資料夾 $qa"; exit 1; }
# 設定檔順序（同名的後面蓋前面，也蓋過繼承來的環境變數）：
#   server.env（進 git）→ .env（舊做法，相容）→ qa profile 的 .env（12-03 起機密放這：Hermes 網頁 Keys 頁選 qa 設，網頁上改的要贏）
# 共用 Hermes 上別人寫進整台 Hermes .env 的同名值（例如日報的 NOTION_TOKEN）不能被 QA 拿到，所以一律用檔案裡的蓋掉。
prof_env="$hroot/profiles/$prof/.env"
for f in server.env .env "$prof_env"; do
  [ -f "$f" ] || continue
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=[[:space:]]*(.*)$ ]] || continue
    k="${BASH_REMATCH[2]}"; v="${BASH_REMATCH[3]}"
    v="${v%"${v##*[![:space:]]}"}"
    if [[ "$v" =~ ^\"(.*)\"$ || "$v" =~ ^\'(.*)\'$ ]]; then v="${BASH_REMATCH[1]}"; fi
    [ -n "$v" ] && export "$k=$v"
  done < "$f"
done
mkdir -p state
log="state/cron-$task.log"
# log 超過 5 MB 就換一份（留一份舊的）
[ -f "$log" ] && [ "$(stat -c %s "$log" 2>/dev/null || echo 0)" -gt 5242880 ] && mv -f "$log" "$log.1"

case "$task" in
  runner) cmd=(env QA_NODE="$(command -v node)" "$py" -X utf8 -I scripts/runner/qa_runner.py --once "${@:2}") ;;
  notion) cmd=(node scripts/notion/notion_watch.mjs --once --wake) ;;
  chores) cmd=(node scripts/jobs/job_closer.mjs --once) ;;
  backup) cmd=("$py" -X utf8 -I scripts/runner/kanban_backup.py) ;;
  *) echo "QA 排程：不認得的工作「$task」（runner|notion|chores|backup）"; exit 2 ;;
esac

echo "[$(date '+%F %T')] 開始" >>"$log"
"${cmd[@]}" >>"$log" 2>&1
code=$?
echo "[$(date '+%F %T')] 結束碼 $code" >>"$log"
if [ "$code" -ne 0 ]; then
  echo "QA 排程 $task 失敗（結束碼 $code），$qa/$log 最後幾行："
  tail -n 5 "$log"
  exit "$code"
fi
