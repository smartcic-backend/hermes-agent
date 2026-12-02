// 每步 jsonl 的附加欄位（辦公室「AI 判斷」頁讀）：讀工單那步記工單名、AI 那步記判了什麼
const count = (xs) => Object.entries(xs.reduce((m, x) => ({ ...m, [x]: (m[x] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join('、');

export function logExtra(name, out) {
  if (!out) return {};
  const x = {};
  if (name === 'readJob' && out.job?.工單) { x.title = out.job.工單; if (out.rule) x.rule = out.rule; }
  if (out.aiCalls) x.aiCalls = out.aiCalls;
  // 確認畫面（retest 的 fresh）：拍了幾頁／跳過幾頁／失敗幾頁寫在 note 裡（11-27 實測：jsonl 只有耗時看不出來）
  if (name === 'fresh' && out.freshNote) x.fresh = out.freshNote;
  // retest／batch2 的 judge：answers＝每筆失敗的動作
  if (name === 'judge') x.ai = out.answers ? count(out.answers.map((a) => a.動作 || a.類型 || '?')) : `格式不對：${out.why || '—'}`;
  // doc_compare 的 aiJudge：ai＝{頁: {判斷}}
  if (name === 'aiJudge' && out.ai) x.ai = count(Object.values(out.ai).map((a) => a.判斷)) || '沒判斷到';
  // doc_compare 11-24 起一頁一次：verdict＝{結論, 差異}；沒判斷到記原因
  if (name === 'aiJudge' && !out.ai) x.ai = out.verdict ? `${out.verdict.結論}${out.verdict.差異?.length ? ` ${out.verdict.差異.length} 處` : ''}` : `沒判斷到：${out.aiNote || '—'}`;
  return x;
}
