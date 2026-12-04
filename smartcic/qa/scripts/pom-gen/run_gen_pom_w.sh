#!/bin/bash
# W 類（一次載入全部、前端分頁篩選）批次產生頁面模型：pom/_w_pages.tsv 每列「網址<TAB>頁名<TAB>列表 API」。
# 列表 API 不帶 page/size，錄製資料推不出來，所以表裡直接寫（來源：scripts/pom-gen/classify_list_pages.mjs 的分類表＋實測）。
# 一次一頁、不平行（gen_pom 會開瀏覽器用同一個帳號實測頁面）。
set -u
LIST_FILE="pom/_w_pages.tsv"
OUT_LOG="state/gen-pom-w.log"
: > "$OUT_LOG"
TOTAL=$(grep -c . "$LIST_FILE")
N=0
while IFS=$'\t' read -r page name api || [ -n "$page" ]; do
  [ -z "$page" ] && continue
  N=$((N+1))
  echo "=== [$N/$TOTAL] $name  $page ===" | tee -a "$OUT_LOG"
  MSYS_NO_PATHCONV=1 node scripts/pom-gen/gen_pom.mjs --page="$page" --name="$name" --list-api="$api" >> "$OUT_LOG" 2>&1 \
    || echo "  ❌ gen_pom 失敗（exit $?），看上面的訊息" | tee -a "$OUT_LOG"
  echo "" >> "$OUT_LOG"
done < "$LIST_FILE"
echo "=== W 類跑完，共 $N 頁 ===" | tee -a "$OUT_LOG"
