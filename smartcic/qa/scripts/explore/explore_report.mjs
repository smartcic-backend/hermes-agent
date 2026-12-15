// 探索報告「每頁做了什麼」（12-15 使用者：結果.md 只有「通過 1」，點了什麼、結果怎樣只在 log 裡，看不懂）
//   pageDetail(verdict, { rec＝只看不點的頁檔, deep＝_deep/<頁>.json, clues＝這頁的缺陷線索 }) → markdown 行

// 路徑上每一步的名字：去掉「button:(圖示 …)」這種內部描述、括號說明
const ICON = '（圖示按鈕）';
const short = (t) => {
  const x = String(t || '').replace(/（.*$/, '').trim();
  if (/^rowclick:/.test(x)) return `點${x.slice(9)}`;
  if (/^\w+:\(圖示 /.test(x)) return ICON; // button:(圖示 el-icon …)、radio:(圖示 icon-list …)：只有圖示、沒有字
  return x || ICON;
};
// 多步的路徑把「圖示按鈕」那步拿掉（後面那步才看得出是什麼：「請輸入 IP」）；只有一步就留著
const pathText = (p) => { const xs = p.map(short); const named = xs.filter((x) => x !== ICON); return (named.length ? named : xs).join(' → '); };
const kind = (r) => /^點擊失敗/.test(r) ? '點不到' : /無明顯變化/.test(r) ? '點了沒變化' : /^(skip|close-button|disabled|protected|跟「)/.test(r) ? '跳過' : '畫面有變';

export function pageDetail(v, { rec = {}, deep = null, clues = [] } = {}) {
  const icon = v.verdict === '通過' ? '✅' : v.verdict === '失敗' ? '❌' : '⏸';
  const lines = [`### ${icon} ${v.name}`, ''];
  const ff = rec.filters?.fields || [];
  if (rec.load) {
    const names = ff.map((y) => y.label || y.name).filter(Boolean);
    lines.push(`- 只看不點：滑過提示 ${rec.hover?.items?.length || 0} 個、篩選欄位 ${ff.length} 個${names.length ? `（${names.slice(0, 8).join('、')}${names.length > 8 ? '…' : ''}）` : ''}、視窗打開 ${(rec.dialogs || []).filter((d) => d.opened).length}/${(rec.dialogs || []).length}、開頁 API 錯誤 ${rec.load.errors?.length || 0}`);
  }
  // 「(自動填必填)」這類是補充說明，不是一次點擊
  const sc = (deep?.screens || []).filter((x) => !/^\(/.test(x.path?.at(-1) || ''));
  if (sc.length) {
    const by = {};
    for (const x of sc) (by[kind(x.result || '')] ||= []).push(x);
    const order = ['畫面有變', '點了沒變化', '點不到', '跳過'].filter((k) => by[k]);
    lines.push(`- 點進去送出：點了 ${sc.length} 下（${order.map((k) => `${k} ${by[k].length}`).join('、')}）${deep.hitActionLimit ? '，到點擊上限、沒點完' : ''}`);
    const list = (k, max = 10) => [...new Set(by[k].map((x) => pathText(x.path)))].slice(0, max).join('、') + (by[k].length > max ? ` 等 ${by[k].length} 個` : '');
    if (by['點不到']) lines.push(`- ⚠ 點不到：${list('點不到')}`);
    if (by['點了沒變化']) lines.push(`- 點了看不出變化：${list('點了沒變化')}`);
  } else if (v.rules) lines.push('- 點進去送出：這次沒做');
  for (const c of deep?.checks || []) lines.push(`- 查核「${c.rule}」：${c.ok ? '✓' : c.level === 'warn' ? '⚠' : '✗'} ${c.detail}`);
  lines.push(`- 缺陷線索：${clues.length ? clues.map((c) => [c.kind, c.method, c.api, c.status].filter(Boolean).join(' ')).join('；') : '0 筆'}`, '');
  return lines;
}
