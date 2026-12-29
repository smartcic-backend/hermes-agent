// 每步 jsonl 的附加欄位（辦公室「AI 判斷」頁讀）：讀工單那步記工單名、AI 那步記判了什麼
//   ai＝給人看的一句（畫面列表直接顯示，不放原始錯誤）；aiWhy＝沒成功時的完整原因（畫面收進「詳細」）。
//   12-18 #16：以前把 AI 的原始錯誤（英文、被截斷）直接接在 ai 後面，畫面最近一筆就是一串英文。
const count = (xs) => Object.entries(xs.reduce((m, x) => ({ ...m, [x]: (m[x] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join('、');
const ok = (ai) => ({ ai });
const no = (ai, why) => ({ ai, ...(why ? { aiWhy: why } : {}) });

// AI 步驟 → 這步的結果怎麼寫（加 AI 步驟只加這張表；寫法統一：成功 ok(一句)、沒成功 no(一句, 完整原因)）
const AI_LOG = {
  // issue_retest 的 judge：results＝每筆缺陷 AI 判的 verdict；retest／batch2 舊版：answers＝每筆失敗的動作
  judge: (o) => o.why ? no('沒判斷到', o.why)
    : o.answers ? ok(count(o.answers.map((a) => a.動作 || a.類型 || '?')))
      : ok(count(Object.values(o.results || {}).map((r) => r.verdict).filter(Boolean)) || '沒判斷到'),
  // retest 的 aiLook：每條新失敗的建議
  aiLook: (o) => { const g = Object.values(o.suggest || {}); return g.length ? ok(`建議：${count(g.map((x) => x.動作))}`) : no('沒有建議', o.suggestNote); },
  // doc_compare：aiDown＝AI 根本沒開起來（環境的事）；verdict＝{結論, 差異}；舊版 ai＝{頁: {判斷}}
  aiJudge: (o) => o.aiDown ? no('AI 沒開起來，這次沒判斷；修好後按「重跑」', o.aiDown)
    : o.ai ? ok(count(Object.values(o.ai).map((a) => a.判斷)) || '沒判斷到')
      : o.verdict ? ok(`${o.verdict.結論}${o.verdict.差異?.length ? ` ${o.verdict.差異.length} 處` : ''}`)
        : no('沒判斷到', o.aiNote),
  // write_test：answer.問題＝AI 要問人；answer.測試＝寫了哪幾支
  write: (o) => o.answer?.問題 ? ok(`要問人：${o.answer.問題}`) : o.answer ? ok(`寫了 ${o.answer.測試.length} 支`) : no('沒寫成', o.why),
};
AI_LOG.fix = AI_LOG.write;

export function logExtra(name, out) {
  if (!out) return {};
  const x = {};
  if (name === 'readJob' && out.job?.工單) { x.title = out.job.工單; if (out.rule) x.rule = out.rule; }
  if (out.aiCalls) x.aiCalls = out.aiCalls;
  // 頁面物件對不上開的問題卡（12-15；以前這裡記開跑前「確認畫面」的結果，那步拿掉了）
  if (name === 'checkKnown' && out.pomCards && Object.keys(out.pomCards).length) x.pom = Object.values(out.pomCards).filter(Boolean).join('、') || '開問題失敗';
  return AI_LOG[name] ? { ...x, ...AI_LOG[name](out) } : x;
}
