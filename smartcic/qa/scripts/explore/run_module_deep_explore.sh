#!/bin/bash
# 資產管理模組全跑：依序（不平行，同一個帳號操作同一系統）對每一頁呼叫 deep_explore.mjs。
# 用法：bash scripts/explore/run_module_deep_explore.sh state/deep-explore/_module_page_list.txt [從第幾頁開始]
#   第二個參數給了就是「接著跑」：跳過前面的頁、日誌接在後面不清空（整個模組要跑 4 小時以上，
#   中途被中斷時不用從頭來）。
set -u
LIST_FILE="${1:?用法: bash scripts/explore/run_module_deep_explore.sh <頁面清單檔> [從第幾頁開始]}"
START="${2:-1}"
OUT_LOG="${OUT_LOG:-state/deep-explore/_module_run.log}"
[ "$START" -le 1 ] && : > "$OUT_LOG"
TOTAL=$(grep -c . "$LIST_FILE")
N=0
while IFS= read -r p || [ -n "$p" ]; do  # 最後一行沒有換行也要讀到（2026-10-01 漏跑過最後一頁）
  [ -z "$p" ] && continue
  N=$((N+1))
  [ "$N" -lt "$START" ] && continue
  echo "=== [$N/$TOTAL] $p ===" | tee -a "$OUT_LOG"
  MSYS_NO_PATHCONV=1 node scripts/explore/deep_explore.mjs --page="$p" --depth=3 --rows=3 --max=80 >> "$OUT_LOG" 2>&1
  echo "" >> "$OUT_LOG"
done < "$LIST_FILE"
echo "=== 全模組跑完，共 $N 頁 ===" | tee -a "$OUT_LOG"
