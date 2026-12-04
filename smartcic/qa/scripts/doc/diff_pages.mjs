// 更版後「哪幾頁的文件要改」清單：把四種比較合成一份，雜訊另外放。
//   1. 整頁快照（page_snapshot.mjs）：表格欄位、輸入框／下拉、按鈕、頁籤、選單裡多了／少了哪些頁
//   2. 自動探索打開的視窗（deep_explore）：新增／編輯視窗裡的欄位、必填
//   3. 自動探索第一層按鈕（同 diff_explore.mjs）
//   4. POM 的篩選參數（pom/models 跟 git 裡的版本比；要先重新跑 gen_pom 才有意義）
// 用法：node scripts/doc/diff_pages.mjs [--snap-old=前一次 state/page-snapshots/*] [--snap-new=最新的 state/page-snapshots/*]
//        [--explore-old=最新的 state/deep-explore-snapshot-*] [--explore-new=state/deep-explore] [--git=HEAD] > 報告.md
// 結果是線索不是結論：按鈕跟資料狀態有關（某列能不能編輯）、探索有時點不到，所以這類放「大概不用改」，要改文件前看截圖確認。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { structure, diffItems } from '../lib/aria_structure.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
// 預設：最近兩次 page_snapshot 互比；只有一次時，跟 2026-09-29 crawl_all_aria 那份（更版前）比
// 預設值用絕對路徑（從哪裡執行都一樣）；報告上印相對專案根（show）
const snaps = fs.existsSync(paths.state('page-snapshots')) ? fs.readdirSync(paths.state('page-snapshots')).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort().map((f) => paths.state('page-snapshots', f)) : [];
// （以前寫死的 state/aria-snapshots、state/deep-explore 印 / 分隔，其他用 path.join 的印系統分隔，照舊）
const show = (p) => ([paths.state('aria-snapshots'), paths.state('deep-explore')].includes(p) ? paths.rel(p)
  : p && path.isAbsolute(p) && !path.relative(ROOT, p).startsWith('..') ? path.relative(ROOT, p) : p);
const SNAP_NEW = arg('snap-new', snaps.at(-1));
// 新快照不在 state/page-snapshots（run_round 只跑幾個模組時拍在這輪的資料夾，11-27）：舊的用最近一次全站的
const newIsDated = path.resolve(SNAP_NEW ?? '') === path.resolve(snaps.at(-1) ?? '-');
const SNAP_OLD = arg('snap-old', newIsDated ? (snaps.length > 1 ? snaps.at(-2) : paths.state('aria-snapshots')) : (snaps.at(-1) ?? paths.state('aria-snapshots')));
// --only=/vms/,/fwaudit/：只報這些網址開頭的頁（run_round -Modules；11-27 以前只跑一個模組也列全站的探索／POM 差異）
const ONLY = (arg('only', '') || '').split(',').map((x) => x.trim()).filter(Boolean);
const inScope = (p) => !ONLY.length || ONLY.some((o) => String(p ?? '').startsWith(o));
// 預設：最近一次的探索備份（run_round 自動備份的 deep-explore-before-*，或手動的 deep-explore-snapshot-*），以修改時間排
const expBackups = fs.readdirSync(paths.state()).filter((f) => /^deep-explore-(before|snapshot)-/.test(f)).map((f) => paths.state(f)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs);
const EXP_OLD = arg('explore-old', expBackups.at(-1));
const EXP_NEW = arg('explore-new', paths.state('deep-explore'));
const GIT_REF = arg('git', 'HEAD');

// ── 頁面 → 模組、頁名（從系統知識/索引.md）──
const pageInfo = {};
{
  let app, mod;
  for (const l of fs.readFileSync(paths.knowledge('索引.md'), 'utf8').split(/\r?\n/)) {
    const h = l.match(/^## (.+?)（`(\w+)`）/);
    if (h) { [, mod, app] = h; continue; }
    const r = l.match(/^\| ([^|]+?) \| `(#\/[^`]*)` \|/);
    if (r && app) pageInfo[`/${app}/${r[2]}`] = { name: r[1], mod };
  }
}
const appOf = (p) => p.split('/')[1];
const modOfApp = (a) => Object.entries(pageInfo).find(([k]) => appOf(k) === a)?.[1].mod ?? a;
const fileOf = (p) => {
  const [pathname, hash = ''] = p.split('#');
  return `${pathname.split('/').filter(Boolean)[0] || 'root'}__${hash.replace(/^\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'index'}`;
};

const fmt = (xs) => {
  const by = {};
  for (const x of xs) (by[x.kind] ??= []).push(`「${x.name}」${x.required ? '*' : ''}`);
  return Object.entries(by).map(([k, v]) => `${k} ${v.join('')}`).join('；');
};

const report = {}; // page → { strong: [], weak: [] }
const note = (p, level, text) => { if (inScope(p)) ((report[p] ??= { strong: [], weak: [] })[level]).push(text); };
const menus = { old: {}, new: {} };

// ── 1. 整頁快照 ──
const snapPages = SNAP_NEW && fs.existsSync(path.join(SNAP_NEW, 'index.json'))
  ? JSON.parse(fs.readFileSync(path.join(SNAP_NEW, 'index.json'), 'utf8')).pages.filter((x) => x.ok).map((x) => x.page) : [];
let snapCompared = 0;
for (const p of snapPages) {
  const fo = path.join(SNAP_OLD, fileOf(p) + '.yaml');
  const fn = path.join(SNAP_NEW, fileOf(p) + '.yaml');
  const nw = structure(fs.readFileSync(fn, 'utf8'));
  for (const [r, n] of nw.menu) (menus.new[appOf(p)] ??= new Map()).set(r, n);
  if (!fs.existsSync(fo)) { note(p, 'weak', '舊快照沒有這頁，整頁結構沒得比'); continue; }
  const old = structure(fs.readFileSync(fo, 'utf8'));
  if (old.items.size < 3) { note(p, 'weak', '舊快照幾乎是空的（當時頁面沒載完），整頁結構沒得比'); continue; }
  for (const [r, n] of old.menu) (menus.old[appOf(p)] ??= new Map()).set(r, n);
  snapCompared++;
  const d = diffItems(old.items, nw.items);
  // 欄位、輸入、頁籤、開關的變化算改版；只有按鈕變化可能是資料狀態（勾選後才出現、列操作）
  const strongKinds = (xs) => xs.filter((x) => x.kind !== '按鈕' && x.kind !== '標題');
  const sg = strongKinds(d.gone), sa = strongKinds(d.added);
  if (sg.length) note(p, 'strong', `畫面上不見了：${fmt(sg)}`);
  if (sa.length) note(p, 'strong', `畫面上多出來：${fmt(sa)}`);
  if (d.req.length) note(p, 'strong', `畫面上：${d.req.join('、')}`);
  const bg = d.gone.filter((x) => x.kind === '按鈕'), ba = d.added.filter((x) => x.kind === '按鈕');
  if (bg.length || ba.length) note(p, sg.length || sa.length ? 'strong' : 'weak',
    `按鈕${bg.length ? ` 不見了 ${bg.map((x) => `「${x.name}」`).join('')}` : ''}${ba.length ? ` 多出來 ${ba.map((x) => `「${x.name}」`).join('')}` : ''}`);
}

// ── 2、3. 自動探索 ──
function loadExplore(dir) {
  const out = {};
  if (!dir || !fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    let j;
    try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
    if (!j.page || !Array.isArray(j.screens)) continue;
    const first = new Set();
    const dialogs = {};
    for (const s of j.screens.filter((s) => s.path?.length === 1)) {
      const n = s.path[0].replace(/\s*#\d+$/, '');
      if (!/^(請輸入|請選擇)/.test(n)) first.add(n);
      const title = s.result?.match(/^(el-dialog|div\.panel|el-drawer)「(.*)」/)?.[2];
      if (!title || !s.aria) continue;
      const key = title.replace(/\d+/g, '#').slice(0, 30);
      // 同名視窗只取一張：優先工具列按鈕打開的（新增），沒有才用第一列打開的（編輯）。
      // 不能把每列的合在一起——某列剛好開了「排程通知」就多出「收信人」，那是資料不是改版
      const fromRow = /^row/.test(n);
      if (dialogs[key] && (fromRow || !dialogs[key].fromRow)) continue;
      dialogs[key] = { items: structure(s.aria).items, shot: s.screenshot, fromRow };
    }
    out[j.page] = { first, dialogs, at: j.exploredAt };
  }
  return out;
}
const EA = loadExplore(EXP_OLD), EB = loadExplore(EXP_NEW);
for (const p of Object.keys(EB)) {
  const a = EA[p], b = EB[p];
  if (!a) continue;
  for (const key of Object.keys(b.dialogs)) {
    if (!a.dialogs[key]) continue;
    const d = diffItems(a.dialogs[key].items, b.dialogs[key].items);
    const parts = [];
    if (d.gone.length) parts.push(`不見了 ${fmt(d.gone)}`);
    if (d.added.length) parts.push(`多出來 ${fmt(d.added)}`);
    if (d.req.length) parts.push(d.req.join('、'));
    if (parts.length) note(p, b.dialogs[key].fromRow ? 'weak' : 'strong', `「${key}」視窗${b.dialogs[key].fromRow ? '（從某一列打開，內容可能跟那列資料有關）' : ''}：${parts.join('｜')}（截圖 \`${b.dialogs[key].shot}\`）`);
  }
  const gone = [...a.first].filter((n) => !b.first.has(n));
  const added = [...b.first].filter((n) => !a.first.has(n));
  // 列操作圖示、點列、帶數字的名字跟資料狀態有關；工具列按鈕不見了才算改版
  const dataish = (n) => /^(row|rowclick):/.test(n) || /\d{2,}/.test(n) || /^(Expand this row|Select all rows)$/.test(n);
  // 整頁快照裡（含表格列）還找得到同名按鈕的，代表按鈕還在、只是探索當下那列不能按
  const nowYaml = SNAP_NEW && fs.existsSync(path.join(SNAP_NEW, fileOf(p) + '.yaml')) ? fs.readFileSync(path.join(SNAP_NEW, fileOf(p) + '.yaml'), 'utf8') : '';
  const stillThere = (n) => nowYaml.includes(`button "${n}"`);
  const sg = gone.filter((n) => !dataish(n) && !stillThere(n));
  const st = gone.filter((n) => !dataish(n) && stillThere(n));
  if (sg.length) note(p, 'strong', `探索：按鈕不見了 ${sg.map((n) => `「${n}」`).join('')}（可能是列上的按鈕跟資料狀態有關，看截圖確認）`);
  if (st.length) note(p, 'weak', `探索沒點到 ${st.map((n) => `「${n}」`).join('')}，但整頁快照裡還在`);
  const wk = [...gone.filter(dataish).map((n) => `少「${n}」`), ...added.map((n) => `多「${n}」`)];
  if (wk.length) note(p, 'weak', `探索第一層：${wk.join('、')}`);
  const goneDialogs = Object.keys(a.dialogs).filter((k) => !b.dialogs[k]);
  if (goneDialogs.length) note(p, 'weak', `探索這次沒打開的視窗：${goneDialogs.map((k) => `「${k}」`).join('')}（按鈕不見了，或這次沒點到）`);
}

// ── 4. POM 篩選參數 ──
let pomCompared = 0;
for (const f of fs.readdirSync(paths.pom('models')).filter((x) => x.endsWith('.json'))) {
  let old;
  try { old = JSON.parse(execFileSync('git', ['show', `${GIT_REF}:./pom/models/${f}`], { cwd: ROOT, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { continue; }
  const nw = JSON.parse(fs.readFileSync(paths.pom('models', f), 'utf8'));
  if (old.generatedAt === nw.generatedAt || !inScope(nw.page)) continue;
  pomCompared++;
  const parts = [];
  if (old.listApi !== nw.listApi) parts.push(`列表 API \`${old.listApi}\` → \`${nw.listApi}\``);
  for (const k of ['tabs', 'textFields', 'selectFields', 'rowActions']) {
    const a = Object.keys(old[k] ?? {}), b = Object.keys(nw[k] ?? {});
    const g = a.filter((x) => !b.includes(x)), ad = b.filter((x) => !a.includes(x));
    if (g.length || ad.length) parts.push(`${k}${g.length ? ` 少 ${g.map((x) => `「${x}」`).join('')}` : ''}${ad.length ? ` 多 ${ad.map((x) => `「${x}」`).join('')}` : ''}`);
  }
  if (parts.length) note(nw.page, 'strong', `POM：${parts.join('；')}`);
}

// ── 選單 ──
const menuLines = [];
for (const app of Object.keys(menus.new).filter((a) => inScope(`/${a}/`))) {
  const o = menus.old[app], n = menus.new[app];
  if (!o) continue;
  const g = [...o.keys()].filter((r) => !n.has(r)), a = [...n.keys()].filter((r) => !o.has(r));
  const ren = [...o.keys()].filter((r) => n.has(r) && o.get(r) !== n.get(r));
  if (g.length) menuLines.push(`- ${modOfApp(app)}：選單**不見了** ${g.map((r) => `「${o.get(r)}」\`${r}\``).join('、')}`);
  if (a.length) menuLines.push(`- ${modOfApp(app)}：選單**多出來** ${a.map((r) => `「${n.get(r)}」\`${r}\``).join('、')}（新頁：要補文件、探索、POM）`);
  if (ren.length) menuLines.push(`- ${modOfApp(app)}：選單**改名** ${ren.map((r) => `「${o.get(r)}」→「${n.get(r)}」`).join('、')}`);
}

// ── 輸出 ──
const title = (p) => {
  const i = pageInfo[p];
  return i ? `${i.mod} › ${i.name}（\`${p}\`）` : `\`${p}\``;
};
const strongPages = Object.keys(report).filter((p) => report[p].strong.length).sort();
const weakPages = Object.keys(report).filter((p) => !report[p].strong.length).sort();
const L = [
  '# 更版後要更新文件的頁面',
  '',
  `- 整頁快照：舊 \`${show(SNAP_OLD)}\` → 新 \`${show(SNAP_NEW) ?? '（沒有，先跑 node scripts/explore/page_snapshot.mjs）'}\`（比到 ${snapCompared} 頁）`,
  `- 自動探索：舊 \`${show(EXP_OLD) ?? '（沒有）'}\` → 新 \`${show(EXP_NEW)}\``,
  `- POM：跟 git \`${GIT_REF}\` 比，重新產生過的 ${pomCompared} 個（沒重產的看不出篩選欄位變化）`,
  ...(ONLY.length ? [`- 範圍：只列 ${ONLY.join('、')} 開頭的頁（這輪只跑這些模組）`] : []),
  '',
  `**要看的：${strongPages.length} 頁**；大概不用改（可能是資料／探索差異）：${weakPages.length} 頁`,
  '',
];
if (menuLines.length) L.push('## 選單', '', ...menuLines, '');
L.push('## 要看的頁（欄位、輸入、視窗內容、工具列按鈕有變）', '');
let mod = '';
for (const p of strongPages.sort((a, b) => (pageInfo[a]?.mod ?? '').localeCompare(pageInfo[b]?.mod ?? '') || a.localeCompare(b))) {
  if ((pageInfo[p]?.mod ?? '') !== mod) { mod = pageInfo[p]?.mod ?? ''; }
  L.push(`### ${title(p)}`, ...report[p].strong.map((x) => `- ${x}`), ...report[p].weak.map((x) => `- （參考）${x}`), '');
}
L.push('## 大概不用改', '', '> 只有列操作圖示、勾選後才出現的按鈕、或探索這次點到／沒點到的差異。跟當下資料狀態有關，有疑問再看截圖。', '');
for (const p of weakPages) L.push(`- ${title(p)}：${report[p].weak.join('；')}`);
console.log(L.join('\n'));
