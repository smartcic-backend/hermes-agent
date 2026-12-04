// 比兩包材料包（scripts/explore/explore.mjs 的輸出），列出「系統哪裡變了」：大改版前後用。依據：專案管理/契約_材料包.md
// 用法：node scripts/round/compare_materials.mjs <舊包資料夾> <新包資料夾> [> 報告.md]
//   不給參數：拿 state/materials/ 底下最新的兩包比
// 比什麼：
//   頁面   新增／消失／打不開
//   每頁   ARIA 結構（欄位、輸入、按鈕、頁籤）、hover 提示文字、篩選欄位（種類、日期型態、標籤層數）、
//          彈窗（標題、欄位、必填）、開頁時的 API 錯誤、點進去送出找到的 500
//   API 文件  每支 API 新增／消失、查詢參數新增／消失
// 結果是線索不是結論：按鈕跟資料狀態有關，比出來的差異要看材料包裡的截圖確認。
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { structure, diffItems } from '../lib/aria_structure.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

const root = paths.state('materials');
let [OLD, NEW] = process.argv.slice(2);
let show = (d) => d; // 報告上印的路徑：使用者給的照印；自己找的印相對專案根（跟以前一樣）
if (!OLD || !NEW) {
  const packs = fs.existsSync(root) ? fs.readdirSync(root).filter((f) => /^\d{4}-\d{2}-\d{2}/.test(f)).sort() : [];
  if (packs.length < 2) {
    console.error('要兩包材料包才能比：node scripts/round/compare_materials.mjs <舊包> <新包>');
    process.exit(1);
  }
  [OLD, NEW] = packs.slice(-2).map((f) => path.join(root, f));
  show = (d) => path.relative(ROOT, d);
}

const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
function loadPack(dir) {
  const pages = new Map(); // '/模組/#/路由' → 頁面材料
  const unreachable = new Map();
  for (const m of fs.readdirSync(dir).filter((f) => !f.startsWith('_') && fs.statSync(path.join(dir, f)).isDirectory())) {
    for (const f of fs.readdirSync(path.join(dir, m)).filter((x) => x.endsWith('.json') && x !== 'summary.json' && x !== 'progress.json')) {
      const rec = readJson(path.join(dir, m, f));
      if (rec?.page) pages.set(rec.page, rec);
    }
    for (const u of readJson(path.join(dir, m, 'summary.json'))?.unreachable || []) unreachable.set(u.page, u.why);
  }
  return { pages, unreachable };
}
const A = loadPack(OLD);
const B = loadPack(NEW);

const out = [];
const w = (s = '') => out.push(s);
const list = (xs, f = (x) => x) => xs.map((x) => `  - ${f(x)}`).join('\n');

w(`# 材料包比較`);
w();
w(`- 舊：\`${show(OLD)}\``);
w(`- 新：\`${show(NEW)}\``);
w(`- 結果是線索，不是結論：按鈕跟資料狀態有關，要看材料包裡的截圖確認。`);
w();

// ── 頁面 ──
const gonePages = [...A.pages.keys()].filter((p) => !B.pages.has(p) && !B.unreachable.has(p));
const newPages = [...B.pages.keys()].filter((p) => !A.pages.has(p) && !A.unreachable.has(p));
const nowBad = [...B.unreachable.keys()].filter((p) => A.pages.has(p));
w(`## 頁面`);
w();
w(`- 新增 ${newPages.length} 頁${newPages.length ? '\n' + list(newPages) : ''}`);
w(`- 消失 ${gonePages.length} 頁${gonePages.length ? '\n' + list(gonePages) : ''}`);
w(`- 原本打得開、現在打不開 ${nowBad.length} 頁${nowBad.length ? '\n' + list(nowBad, (p) => `${p}（${B.unreachable.get(p)}）`) : ''}`);
w();

// ── 每頁 ──
const keyOfHover = (h) => `${h.where}｜${h.icon || ''}｜${h.text || ''}`;
const fieldKey = (f) => f.name || `(第 ${f.i + 1} 個欄位)`;
const fieldDesc = (f) => [f.kind, f.shape, f.withTime ? '含時間' : '', f.levels ? `${f.levels} 層` : '', f.multiple ? '可多選' : ''].filter(Boolean).join('、');
const deep5xx = (rec) => new Set((rec?.deep?.findings || []).filter((x) => x.kind === 'api-5xx').map((x) => `${x.path.join(' → ')}：${x.detail}`));

w(`## 每頁的變化`);
w();
let changedPages = 0;
for (const p of [...B.pages.keys()].filter((x) => A.pages.has(x)).sort()) {
  const a = A.pages.get(p);
  const b = B.pages.get(p);
  const lines = [];

  const sd = diffItems(structure(a.aria || '').items, structure(b.aria || '').items);
  if (sd.added.length) lines.push(`畫面多了：${sd.added.map((x) => `${x.kind}「${x.name}」`).join('、')}`);
  if (sd.gone.length) lines.push(`畫面少了：${sd.gone.map((x) => `${x.kind}「${x.name}」`).join('、')}`);
  if (sd.req.length) lines.push(`必填變了：${sd.req.join('、')}`);

  const ha = new Map((a.hover?.items || []).map((h) => [keyOfHover(h), h.tooltip || (h.items || []).join('／')]));
  const hb = new Map((b.hover?.items || []).map((h) => [keyOfHover(h), h.tooltip || (h.items || []).join('／')]));
  const hChanged = [...hb.keys()].filter((k) => ha.has(k) && ha.get(k) && hb.get(k) && ha.get(k) !== hb.get(k));
  const hAdded = [...hb.keys()].filter((k) => !ha.has(k) && hb.get(k));
  const hGone = [...ha.keys()].filter((k) => !hb.has(k) && ha.get(k));
  if (hAdded.length) lines.push(`提示多了：${hAdded.map((k) => `「${hb.get(k)}」`).join('、')}`);
  if (hGone.length) lines.push(`提示少了：${hGone.map((k) => `「${ha.get(k)}」`).join('、')}`);
  if (hChanged.length) lines.push(`提示改了：${hChanged.map((k) => `「${ha.get(k)}」→「${hb.get(k)}」`).join('、')}`);

  const fa = new Map((a.filters?.fields || []).map((f) => [fieldKey(f), f]));
  const fb = new Map((b.filters?.fields || []).map((f) => [fieldKey(f), f]));
  for (const [k, f] of fb) if (!fa.has(k)) lines.push(`篩選多了「${k}」（${fieldDesc(f)}）`);
  for (const [k, f] of fa) if (!fb.has(k)) lines.push(`篩選少了「${k}」（${fieldDesc(f)}）`);
  for (const [k, f] of fb) if (fa.has(k) && fieldDesc(fa.get(k)) !== fieldDesc(f)) lines.push(`篩選「${k}」：${fieldDesc(fa.get(k))} → ${fieldDesc(f)}`);
  if (!!a.filters?.opener !== !!b.filters?.opener) lines.push(b.filters?.opener ? '多了篩選面板' : '篩選面板不見了');

  const da = new Map((a.dialogs || []).filter((d) => d.trigger).map((d) => [d.trigger, d]));
  const db = new Map((b.dialogs || []).filter((d) => d.trigger).map((d) => [d.trigger, d]));
  for (const [t, d] of db) if (!da.has(t)) lines.push(`多了按鈕「${t}」${d.opened ? `（開出「${d.opened.title}」）` : ''}`);
  for (const [t] of da) if (!db.has(t)) lines.push(`少了按鈕「${t}」`);
  for (const [t, d] of db) {
    const o = da.get(t);
    if (!o?.opened || !d.opened) continue;
    if (o.opened.title !== d.opened.title) lines.push(`「${t}」開出的視窗標題：「${o.opened.title}」→「${d.opened.title}」`);
    const fo = new Map(o.opened.fields.map((f) => [f.label, f]));
    const fn = new Map(d.opened.fields.map((f) => [f.label, f]));
    const add = [...fn.keys()].filter((k) => k && !fo.has(k));
    const gone = [...fo.keys()].filter((k) => k && !fn.has(k));
    const req = [...fn.keys()].filter((k) => fo.has(k) && fo.get(k).required !== fn.get(k).required).map((k) => `「${k}」${fn.get(k).required ? '改成必填' : '改成不必填'}`);
    if (add.length) lines.push(`「${t}」視窗多了欄位：${add.join('、')}`);
    if (gone.length) lines.push(`「${t}」視窗少了欄位：${gone.join('、')}`);
    if (req.length) lines.push(`「${t}」視窗：${req.join('、')}`);
  }

  const ea = new Set(a.load?.errors || []);
  const newErr = (b.load?.errors || []).filter((e) => !ea.has(e));
  if (newErr.length) lines.push(`開頁 API 新出現的錯誤：${newErr.join('、')}`);
  const xa = deep5xx(a);
  const new5xx = [...deep5xx(b)].filter((x) => !xa.has(x));
  if (new5xx.length) lines.push(`點進去新出現的 500：${new5xx.join('；')}`);

  if (lines.length) {
    changedPages++;
    w(`### ${p}`);
    w();
    w(lines.map((l) => `- ${l}`).join('\n'));
    w();
  }
}
if (!changedPages) w('（沒有頁面有變化）\n');

// ── API 文件 ──
w(`## API 文件`);
w();
const schemaOf = (dir, prefix) => {
  const idx = readJson(path.join(dir, '_api-schema', 'index.json')) || {};
  let e = idx[prefix];
  if (e?.sameAs) e = idx[e.sameAs];
  const f = e?.file && path.join(dir, '_api-schema', e.file);
  return f && fs.existsSync(f) ? YAML.parse(fs.readFileSync(f, 'utf8')) : null;
};
const idxA = readJson(path.join(OLD, '_api-schema', 'index.json')) || {};
const idxB = readJson(path.join(NEW, '_api-schema', 'index.json')) || {};
const done = new Set();
for (const prefix of [...new Set([...Object.keys(idxA), ...Object.keys(idxB)])].sort()) {
  const realA = idxA[prefix]?.sameAs || prefix;
  const realB = idxB[prefix]?.sameAs || prefix;
  if (done.has(realB)) continue;
  done.add(realB);
  const sa = schemaOf(OLD, realA);
  const sb = schemaOf(NEW, realB);
  if (!sa && !sb) continue;
  if (!sa || !sb) {
    w(`- \`${prefix}\`：${sa ? '新包沒有 API 文件' : '舊包沒有 API 文件'}`);
    continue;
  }
  const ops = (s) => {
    const m = new Map();
    for (const [p, item] of Object.entries(s.paths || {})) for (const [method, op] of Object.entries(item)) {
      if (!/^(get|post|put|patch|delete)$/.test(method)) continue;
      m.set(`${method.toUpperCase()} ${p}`, new Set((op.parameters || []).filter((x) => x.in === 'query').map((x) => x.name)));
    }
    return m;
  };
  const oa = ops(sa);
  const ob = ops(sb);
  const added = [...ob.keys()].filter((k) => !oa.has(k));
  const gone = [...oa.keys()].filter((k) => !ob.has(k));
  const paramDiff = [...ob.keys()].filter((k) => oa.has(k)).map((k) => {
    const pa = oa.get(k);
    const pb = ob.get(k);
    const add = [...pb].filter((x) => !pa.has(x));
    const rm = [...pa].filter((x) => !pb.has(x));
    return add.length || rm.length ? `${k}：${add.length ? `多了 ${add.join('、')}` : ''}${add.length && rm.length ? '；' : ''}${rm.length ? `少了 ${rm.join('、')}` : ''}` : null;
  }).filter(Boolean);
  w(`### \`${prefix}\`（舊 ${oa.size} 支、新 ${ob.size} 支）`);
  w();
  w(`- 新增 ${added.length} 支${added.length ? '\n' + list(added) : ''}`);
  w(`- 消失 ${gone.length} 支${gone.length ? '\n' + list(gone) : ''}`);
  w(`- 查詢參數變了 ${paramDiff.length} 支${paramDiff.length ? '\n' + list(paramDiff) : ''}`);
  w();
}

console.log(out.join('\n'));
