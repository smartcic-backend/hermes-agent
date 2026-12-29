#!/usr/bin/env bash
# QA 自動化測試平台裝進共用 Hermes（可重複執行）。這個資料夾在 fork 裡是 smartcic/qa/，容器裡掛在 /opt/data/qa（可寫）。
#   1. npm ci：QA 自己的 node_modules（裝在這個資料夾，不碰 Hermes 的）
#   2. Playwright 的 Chromium：裝到 $HERMES_HOME/pw-browsers（跟 @playwright/test 版本對得上；映像檔內建那顆是 Hermes 自己用的）
#   3. 中文字型：Noto Sans CJK TC 放到 $HOME/.local/share/fonts（截圖、文件比對要看得到中文）
#   4. node hermes/setup.mjs：建 QA 的 profile（qa）、寫 SOUL.md、設定、裝辦公室外掛（都只裝在 qa）；不碰模型設定，模型在 Hermes 自己設
#   5. 檢查 4 個機密有沒有設（只看有沒有，不印值）：放 qa profile 的 .env（Hermes 網頁 Keys 頁選 qa 設），舊的 <qa>/.env 也認；不機密的設定在 server.env（進 git）
#   6. Hermes cron（no-agent，不叫 AI），建在 qa profile：qa-runner 每 1 分、qa-notion 每 1 分、qa-chores 每 5 分、qa-backup 每天 3:30
#      Hermes 規定 cron 腳本要在 profile 的 scripts/ 裡，所以那裡只放 4 支一行小殼，直接叫這個資料夾（git）的 scripts/cron/qa-cron.sh：
#      git pull 後排程馬上跑新版，不用重跑這支。排程已經有就跳過
#
# 手動在容器裡跑 QA 指令時，先載入設定：cd /opt/data/qa && set -a && . ./server.env && { [ -f .env ] && . ./.env; . $HERMES_HOME/profiles/qa/.env; } && set +a
#
# 用法（在 fork 根目錄）：
#   docker compose -f docker-compose.local.yml up -d        （套用 compose 的新掛載；不用 --build，映像檔沒改）
#   docker exec -it hermes bash /opt/data/qa/setup.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
cd "$here"
: "${HERMES_HOME:?請先設定 HERMES_HOME（容器裡是 /opt/data）}"
export HOME="${HOME:-$HERMES_HOME}"
# 瀏覽器裝在哪：照 server.env（排程、外掛、程式都讀它，只有這一個來源）；檔裡沒寫才用預設
pw_from_env="$(grep -E '^PLAYWRIGHT_BROWSERS_PATH=' server.env 2>/dev/null | tail -1 | cut -d= -f2-)"
export PLAYWRIGHT_BROWSERS_PATH="${QA_PW_BROWSERS:-${pw_from_env:-$HERMES_HOME/pw-browsers}}"

echo "── 1. npm ci"
npm ci --no-audit --no-fund
# npm 12 預設擋套件的安裝步驟，SQLite 會少執行檔、每張工單一開就失敗（12-29 .112：用 root 跑，讀不到 hermes 帳號的 .npmrc）
# → 准它安裝寫在 package.json 的 allowScripts；這裡實際載入一次，壞的話當場講
node -e 'new (require("better-sqlite3"))(":memory:").close()' || { echo "  ✗ SQLite 沒裝好，工單會全部跑不起來：cd $here/node_modules/better-sqlite3 && node ../prebuild-install/bin.js"; exit 1; }

echo "── 2. Playwright Chromium → $PLAYWRIGHT_BROWSERS_PATH"
npx playwright install chromium

echo "── 3. 中文字型"
fonts="$HOME/.local/share/fonts"
mkdir -p "$fonts"
base="https://github.com/notofonts/noto-cjk/raw/main/Sans/OTF/TraditionalChinese"
for f in NotoSansCJKtc-Regular.otf NotoSansCJKtc-Bold.otf; do
  if [ -s "$fonts/$f" ]; then echo "  $f 已有，略過"; continue; fi
  curl -fsSL --retry 3 --connect-timeout 20 -o "$fonts/$f.part" "$base/$f" && mv "$fonts/$f.part" "$fonts/$f" && echo "  已下載 $f"
done
# qa profile 有自己的 home 資料夾時，Hermes 叫起來的測試（含 Chromium）HOME 會是它，看不到上面那份字型 → 即時畫面中文變方塊。
# 連一份過去；沒有那個資料夾就不建（建了會讓 Hermes 改用它當 HOME）。
prof_home="$HERMES_HOME/profiles/${QA_PROFILE:-qa}/home"
if [ -d "$prof_home" ]; then
  mkdir -p "$prof_home/.local/share"
  ln -sfn "$fonts" "$prof_home/.local/share/fonts" && echo "  已連到 $prof_home/.local/share/fonts"
fi
if command -v fc-cache >/dev/null 2>&1; then fc-cache -f "$fonts" >/dev/null; else echo "  （沒有 fc-cache：Chromium 開的時候會自己掃 ~/.local/share/fonts）"; fi

echo "── 3b. gh（GitHub 命令列）"
bash scripts/cron/install_gh.sh || echo "  ✗ gh 沒裝起來：追 issue、讀前端 commit 會失敗，其他不影響"

echo "── 3c. Claude Code 命令列"
bash scripts/cron/install_claude.sh || echo "  ✗ Claude 沒裝起來：AI 看 issue、AI 探索會失敗，其他不影響"

echo "── 4. Hermes profile、SOUL.md、外掛"
node hermes/setup.mjs --no-health

echo "── 5. 檢查機密（qa profile 的 .env）"
prof_env="$HERMES_HOME/profiles/${QA_PROFILE:-qa}/.env"
missing=0
for k in TEST_USERNAME TEST_PASSWORD QA_PASSWORD NOTION_TOKEN; do
  if grep -qE "^\s*(export\s+)?$k\s*=\s*\S" "$prof_env" .env 2>/dev/null; then continue; fi
  echo "  ✗ 沒設 $k：到 Hermes 網頁 Keys 頁、左上角選 qa，加 $k；或 hermes -p ${QA_PROFILE:-qa} config set $k <值>"
  missing=1
done
[ "$missing" = 0 ] && echo "  機密齊全（$prof_env）"
[ -f server.env ] || { echo "  ✗ 沒有 server.env（不機密的設定，應該在 git 裡）"; missing=1; }
mkdir -p state reports

prof="${QA_PROFILE:-qa}"
echo "── 6. Hermes cron（不叫 AI，建在 profile $prof）"
hermes_cmd="${HERMES_CMD:-hermes}"
cron_dir="$HERMES_HOME/profiles/$prof/scripts"
mkdir -p "$cron_dir"
for t in runner notion chores backup; do
  printf '#!/usr/bin/env bash
# setup.sh 產生：真正的程式在 git 管的 QA 資料夾，git pull 就更新
exec bash "%s/scripts/cron/qa-cron.sh" %s
' "$here" "$t" > "$cron_dir/qa-$t.sh"
done
echo "  已寫 qa-runner／notion／chores／backup.sh → $cron_dir/（叫 $here/scripts/cron/qa-cron.sh）"
existing="$("$hermes_cmd" -p "$prof" cron list 2>/dev/null || true)"
while IFS='|' read -r name sched; do
  if grep -q -- "$name" <<<"$existing"; then echo "  排程 $name 已存在，略過（要改用 hermes -p $prof cron edit）"; continue; fi
  "$hermes_cmd" -p "$prof" cron create "$sched" --no-agent --script "$name.sh" --deliver local --name "$name" >/dev/null     && echo "  已建排程 $name（$sched）" || { echo "  ✗ 建不起來：$name"; missing=1; }
done <<'JOBS'
qa-runner|every 1m
qa-notion|every 1m
qa-chores|every 5m
qa-backup|30 3 * * *
JOBS

echo
echo "完成。確認：$hermes_cmd -p $prof cron list 看得到 qa-runner／qa-notion／qa-chores／qa-backup；$hermes_cmd -p $prof cron run <id> 可以手動跑一次。"
exit "$missing"
