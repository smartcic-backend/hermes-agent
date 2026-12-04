#!/bin/bash
# 批次產生頁面模型：依 pom/_batch_pages.tsv（scripts/pom-gen/classify_list_pages.mjs 產生）一頁一頁跑 gen_pom.mjs。
# 一次一頁、不平行（gen_pom 會開瀏覽器用同一個帳號實測頁面）；已經有模型的頁面跳過，不覆蓋人審過的結果。
# 用法：bash scripts/pom-gen/run_gen_pom_batch.sh [從第幾頁開始] [--force（連已有模型的也重產）]
#   中斷後給第一個參數接著跑，日誌接在後面不清空。
set -u
START="${1:-1}"
FORCE="${2:-}"
LIST_FILE="pom/_batch_pages.tsv"
OUT_LOG="state/gen-pom-batch.log"
[ "$START" -le 1 ] && : > "$OUT_LOG"
TOTAL=$(grep -c . "$LIST_FILE")
N=0
while IFS=$'\t' read -r page name || [ -n "$page" ]; do
  [ -z "$page" ] && continue
  N=$((N+1))
  [ "$N" -lt "$START" ] && continue
  safe="${name//[\\\/:*?\"<>|]/_}"  # 跟 gen_pom.mjs 的檔名規則一樣（「IP資產指派/回收」→ IP資產指派_回收）
  if [ -f "pom/models/${safe}.json" ] && [ "$FORCE" != "--force" ]; then
    echo "=== [$N/$TOTAL] $name：已有模型，跳過 ===" | tee -a "$OUT_LOG"
    continue
  fi
  echo "=== [$N/$TOTAL] $name  $page ===" | tee -a "$OUT_LOG"
  MSYS_NO_PATHCONV=1 node scripts/pom-gen/gen_pom.mjs --page="$page" --name="$name" >> "$OUT_LOG" 2>&1 \
    || echo "  ❌ gen_pom 失敗（exit $?），看上面的訊息" | tee -a "$OUT_LOG"
  echo "" >> "$OUT_LOG"
done < "$LIST_FILE"
echo "=== 批次跑完，共 $N 頁 ===" | tee -a "$OUT_LOG"
