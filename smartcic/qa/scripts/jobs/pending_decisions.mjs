// 哪些工單「真的在等人決定」：同一個測試只看最新那張，較早的等人決定已經被後來重跑蓋過，不算。
// 12-17 #12：工單頁照標題合併算 7，待處理頁逐張算 12，對不起來；#18：重跑「（API＋畫面版）」通過了，
// 較早那張「（畫面版）」還在待決策。工單頁、待處理頁都用這支，數字才會一樣。
//   jobs：job.mjs list --status=all 的陣列

// 「業務流程：資產管理網段：新增 → 刪除（API＋畫面版）」→ 測哪條＝去掉結尾的（…版）；版本＝{API, 畫面}
export function testKey(title = '') {
  const m = String(title).match(/^(.*?)（([^（）]*版)）\s*$/);
  if (!m) return { base: String(title), vers: null };
  return { base: m[1].trim(), vers: new Set(m[2].replace(/版$/, '').split(/[＋+、]/).map((v) => v.trim()).filter(Boolean)) };
}
// newer 有沒有蓋過 older：同一條，而且 newer 測的版本包含 older 的（沒寫版本＝同標題才算）
const covers = (newer, older) => {
  const a = testKey(newer.工單), b = testKey(older.工單);
  if (a.base !== b.base) return false;
  if (!a.vers || !b.vers) return newer.工單 === older.工單;
  return [...b.vers].every((v) => a.vers.has(v));
};

export function pendingDecisions(jobs = []) {
  const at = (j) => Date.parse(j.建立 || '') || 0; // 比時間不比字串：有的帶時區、有的沒帶
  return jobs.filter((j) => j.狀態 === '等人決定' && !jobs.some((n) => n !== j && at(n) > at(j) && covers(n, j)));
}
