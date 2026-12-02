/**
 * 操作說明的功能清單 vs. deep_explore 實際點到的東西：找出巡檢漏掉的功能
 *
 * 「說明有寫、探索沒點到」＝巡檢的漏洞。這是回答「怎麼確定抓到全部」的量化方式：
 * 操作說明是人寫的「這頁應該有什麼」，拿它當標準答案對照自動探索的結果。
 *
 * 比對的難點：探索記到的列操作多半是沒有文字的圖示按鈕，所以判定分三級，不一律算找到：
 *   ✅ 找到   分頁名／按鈕文字直接對上，或點了之後開出的彈窗標題對上（例如開出「查看…」→ 檢視）
 *   🟡 可能有 只靠圖示 class 推測（el-icon-view 應該是檢視）——要再確認（gen_pom 實測滑鼠提示文字可以確認）
 *   ❌ 沒點到 都對不上
 *
 * 輸入：系統知識/功能清單/<模組>.json、系統知識/索引.md（頁名→網址）、state/deep-explore/*.json
 * 輸出：系統知識/功能清單/_比對_<模組>.md
 * 用法：node scripts/compare_features_vs_explore.mjs [模組，預設 資產管理]
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MODULE = process.argv[2] || '資產管理';
const norm = (s) => String(s || '').replace(/[\s()（）／/、&＆]/g, '').toLowerCase();

// 頁名 → 網址：從索引表格讀（索引是從選單產生的）
const routeByName = {};
let moduleCode = null;
for (const line of fs.readFileSync(path.join(ROOT, '系統知識', '索引.md'), 'utf8').split('\n')) {
  const h = /^## (.+?)（`([^`]+)`）/.exec(line);
  if (h) moduleCode = h[1] === MODULE ? h[2] : null;
  const m = /^\| ([^|]+?) \| `(#[^`]+)` \|/.exec(line);
  if (m && moduleCode) routeByName[norm(m[1])] = `/${moduleCode}/${m[2]}`;
}

// 文字證據 → 功能名的同義詞（彈窗標題、按鈕文字常用的說法不一樣）
const SYNONYM = {
  檢視: ['檢視', '查看'],
  編輯: ['編輯', '修改'],
  新增: ['新增', '建立'],
  複製: ['複製', '新增'], // 複製會開「新增…」表單
  重新申請: ['重新申請', '新增'],
  審核: ['審核', '申請', '核可'],
  下載pdf: ['pdf', '表單', '下載'],
  pdf: ['pdf', '表單'],
  匯出excel: ['匯出'],
  // 進階搜尋：有的頁是文字按鈕「搜尋條件」，有的是沒有文字的漏斗圖示（見下面圖示判斷）
  進階搜尋: ['進階搜尋', '搜尋條件'],
  // 說明寫「立即清除」，畫面按鈕寫「立刻清除」
  立即清除: ['立即清除', '立刻清除'],
  匯出: ['匯出'],
  刪除: ['刪除', '提醒'],
  紀錄: ['紀錄', 'log'],
};
// 圖示 class → 可能的功能名（只能當「可能有」）
const ICON = {
  'el-icon-view': ['檢視', '查看'],
  'el-icon-edit': ['編輯'],
  'el-icon-delete': ['刪除'],
  'el-icon-document-copy': ['複製', '重新申請'],
  'el-icon-download': ['下載', 'pdf'],
  'icon-recycle': ['抽單', '回收', '清除'],
  'icon-stamp': ['審核'],
  'el-icon-refresh': ['重新整理'],
  'el-icon-video-play': ['暫停', '啟動'],
  'icon-log': ['紀錄'],
  'el-icon-message': ['通知', '寄送', '郵件'],
  'el-icon-s-check': ['指派'],
  'el-icon-plus': ['新增'],
  // 沒有其他 class 的純 el-icon 圖示按鈕，在這套系統的工具列幾乎都是「進階搜尋」的漏斗圖示
  'el-icon': ['進階搜尋', '搜尋'],
};

const features = JSON.parse(fs.readFileSync(path.join(ROOT, '系統知識', '功能清單', `${MODULE}.json`), 'utf8'));
const out = [`# ${MODULE}：操作說明 vs. 自動探索`, '', `> 由 \`scripts/compare_features_vs_explore.mjs\` 產生（${new Date().toISOString().slice(0, 10)}）。✅ 找到、🟡 可能有（只靠圖示推測）、❌ 沒點到。`, ''];
const stat = { total: 0, found: 0, probable: 0, missing: 0 };
const missingWhy = {};
const pageRows = [];
const noExplore = [];
const missingList = [];

for (const pg of features.pages) {
  const route = routeByName[norm(pg.page)];
  const safe = route ? route.replace(/^\//, '').replace(/[^a-zA-Z0-9_一-鿿-]/g, '_') : null;
  const file = safe && path.join(ROOT, 'state', 'deep-explore', `${safe}.json`);
  if (!file || !fs.existsSync(file)) {
    noExplore.push(`${pg.page}${route ? `（${route}）` : '（索引裡對不到網址）'}`);
    continue;
  }
  const ex = JSON.parse(fs.readFileSync(file, 'utf8'));
  const labels = new Set();
  const results = [];
  const icons = new Set();
  const tabs = new Set();
  for (const s of ex.screens) {
    (s.path || []).forEach((p, i) => {
      if (i === 0 && !/^(row|button):/.test(p) && (s.path.length > 1)) tabs.add(norm(p));
      const ic = /\(圖示 ([^)]+)\)/.exec(p);
      if (ic) icons.add(ic[1].trim());
      else labels.add(norm(p));
    });
    if (s.result) results.push(norm(s.result));
  }
  const hasText = (words) => words.some((w) => w.length >= 2 && ([...labels].some((l) => l.includes(w) || (l.length >= 2 && w.includes(l))) || results.some((r) => r.includes(w))));
  const rows = [];
  let pf = 0, pp = 0, pm = 0;
  for (const s of pg.sections.filter((x) => x.kind !== 'category')) {
    const t = norm(s.title);
    let status = '❌', how = '';
    // 預設分頁（第一個）不用切換就在畫面上，探索路徑上不會出現它的名字：只要這頁有探索紀錄就算有
    const firstTab = pg.sections.find((x) => x.kind === 'tab');
    if (s.kind === 'tab' && (tabs.has(t) || (firstTab === s && ex.screens.length))) { status = '✅'; how = tabs.has(t) ? '分頁' : '預設分頁'; }
    else if (hasText(SYNONYM[t] || [t])) { status = '✅'; how = '文字／彈窗標題'; }
    else if ([...icons].some((ic) => (ICON[ic] || []).some((w) => t.includes(norm(w))))) { status = '🟡'; how = '圖示推測'; }
    stat.total++;
    if (status === '✅') { stat.found++; pf++; }
    else if (status === '🟡') { stat.probable++; pp++; }
    else {
      stat.missing++; pm++;
      const why = s.preconditions.length ? '有前置條件（要先勾選／選擇）' : s.kind === 'toolbar' ? '工具列' : s.level >= 3 ? '彈窗或子功能內的項目' : '其他';
      missingWhy[why] = (missingWhy[why] || 0) + 1;
      missingList.push({ page: pg.page, title: s.title, why, marks: `${s.writesData ? '✏️' : ''}${s.preconditions.length ? '🔒' : ''}${s.hover ? '🖱️' : ''}` });
    }
    rows.push(`${'  '.repeat(Math.max(0, s.level - 2))}- ${status} ${s.title}${how ? `（${how}）` : ''}`);
  }
  pageRows.push(`| ${pg.page} | ${pf + pp + pm} | ${pf} | ${pp} | ${pm} |`);
  out.push(`## ${pg.page}`, '', `探索結果：\`${path.relative(ROOT, file).split(path.sep).join('/')}\``, '', ...rows, '');
}

const pct = (n) => (stat.total ? `${Math.round((n / stat.total) * 100)}%` : '-');
const head = [
  '## 總覽', '',
  `功能項共 ${stat.total} 個：✅ 找到 ${stat.found}（${pct(stat.found)}）、🟡 可能有 ${stat.probable}（${pct(stat.probable)}）、❌ 沒點到 ${stat.missing}（${pct(stat.missing)}）`, '',
  '沒點到的原因分布：', '', ...Object.entries(missingWhy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}：${v}`), '',
  '| 頁面 | 功能項 | ✅ | 🟡 | ❌ |', '|---|---|---|---|---|', ...pageRows, '',
  ...(noExplore.length ? ['沒有探索結果、無法比對的頁面：', '', ...noExplore.map((x) => `- ${x}`), ''] : []),
];
out.splice(3, 0, ...head);
fs.writeFileSync(path.join(ROOT, '系統知識', '功能清單', `_比對_${MODULE}.md`), out.join('\n'), 'utf8');
console.log(head.slice(2, 4 + Object.keys(missingWhy).length + 2).join('\n'));
console.log(`沒有探索結果：${noExplore.length} 頁`);
