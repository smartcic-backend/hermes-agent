#!/usr/bin/env bash
# 裝 Claude Code 命令列：AI 看 issue、AI 探索用（scripts/flow/ask_claude.mjs 叫 claude -p）。setup.sh 會叫；可重複跑。
# 裝在 $HERMES_HOME/.npm-global：容器重建還在。登入要人做一次（登入資料在 $HERMES_HOME/.claude）。
set -euo pipefail
: "${HERMES_HOME:?請先設定 HERMES_HOME}"
pre="$HERMES_HOME/.npm-global"; bin="$pre/bin/claude"; pkg="$pre/lib/node_modules/@anthropic-ai/claude-code"
if ! "$bin" --version >/dev/null 2>&1; then
  [ -d "$pkg" ] || npm install -g --prefix "$pre" --no-audit --no-fund @anthropic-ai/claude-code >/dev/null
  # 安裝後那步沒跑到時指令開不起來（12-29 本機容器）：補跑
  "$bin" --version >/dev/null 2>&1 || node "$pkg/install.cjs" >/dev/null
fi
echo "  claude $("$bin" --version)"
if ! HOME="$HERMES_HOME" "$bin" auth status 2>/dev/null | grep -q '"loggedIn": true'; then
  echo "  ✗ Claude 還沒登入，在這台主機的終端機跑一次（照畫面開網址）："
  echo "    docker exec -it -u hermes -e HOME=$HERMES_HOME hermes $bin auth login"
fi
