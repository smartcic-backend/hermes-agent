// 點擊覆蓋率：把 state/click-coverage/<名字>/*.jsonl（tests/click-coverage.cjs 記的）整理成「哪些點過、哪些還沒」。只讀，不開瀏覽器。
//
//   node scripts/explore/click_coverage.mjs --run=<名字>[,<名字>…] --module=assetsmanager [--out=<檔.md>] [--json=<檔.json>]
//
// 分母以頁面 metadata 為主（頁面按鈕、頁籤、列上按鈕、篩選欄位、視窗裡的按鈕和欄位），畫面上實際出現、metadata 沒記的再補進來；同一頁同一個東西只算一次。
// 分子分兩種，不混在一起：測試點過（有斷言在看結果）／只有探索點過（只看有沒有壞掉）。
// 從頭到尾都是灰的（停用）另外列，不算進分母：不是漏點，是沒有那個前置狀態。
// metadata 有、這次連看都沒看到的（沒打開過的視窗、改名或拿掉的按鈕）算「沒看到」，也在分母裡。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, paths } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { today } from '../lib/clock.mjs';

const arg = (k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;

const 圖示名 = {
  '圖形 M389.44 768a': '搜尋條件（漏斗）', '圖形 M764.288 214': '清除條件（叉叉）', 'el-icon-refresh': '重新整理', 'el-icon-search': '查詢', 'el-icon-menu': '圖卡檢視', 'icon-list': '列表檢視',
  'el-icon-edit': '編輯', 'el-icon-delete': '刪除', 'el-icon-view': '檢視', 'el-icon-document-copy': '複製／重新申請', 'el-icon-download': '下載', 'icon-log': '紀錄',
  'el-icon-video-play': '啟動', 'el-icon-video-pause': '暫停', 'icon-stamp': '審核', 'icon-recycle': '抽單／回收', 'icon-clear-use': '清除使用', 'el-icon-s-check': '變更負責人', 'el-icon-message': '寄送明細',
};

/** 圖示 class → 名稱：先看這一頁 metadata 實測過的滑鼠提示，沒有才用共用的 */
export function 元素名(name, 提示 = {}) {
  const icon = name.replace(/^圖示 /, '');
  return 提示[icon] || 圖示名[icon] || 圖示名[name] || (name === 'Expand this row' ? '展開這一列' : name);
}

const 淨 = (s) => String(s ?? '').replace(/[\ue000-\uf8ff]/g, '').replace(/^\[(表頭|placeholder)\]/, '').replace(/\s+/g, '').trim();
// IP、單號、日期、數字是資料：跟記錄器（tests/click-coverage.cjs 的 norm）一樣收成一個，不然掃描排程的 1300 多個網段勾選項會變成 1300 個功能
const 去資料 = (s) => String(s ?? '').replace(/[A-Z]?\d{8}-\d+/g, '<單號>').replace(/\d{1,3}(\.\d{1,3}){3}(\/\d+)?/g, '<IP>').replace(/\d{4}[-/]\d{1,2}[-/]\d{1,2}([ T]\d{1,2}:\d{2}(:\d{2})?)?/g, '<日期>').replace(/\d+/g, '#').slice(0, 40);
const 同名 = (a, b) => 淨(b) !== '' && String(a).split('／').some((x) => 淨(x) === 淨(b));
const 像 = (a, b) => { const x = 淨(a), y = 淨(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x)))); };

/** 一頁 metadata 記的可操作元素：[{ 區: 頁面|頁籤|篩選|列上|視窗, 位置, 種類, 名稱, 頁籤?, 視窗? }] */
export function metadata項目(meta) {
  const s = meta?.畫面 || {}, m = meta?.頁面物件 || {}, out = new Map();
  const add = (x0) => {
    const x = { ...x0, 名稱: 去資料(x0.名稱) };
    if (淨(x.名稱) && !/^圖[示形] |^el-icon/.test(x.名稱)) out.set([x.位置, x.種類, 淨(x.名稱)].join('|'), x); };
  for (const b of [...(s.頁面按鈕 || []), ...(m.pageButtons || []).map((b) => b.name || b)]) add({ 區: '頁面', 位置: '頁面上', 種類: '按鈕', 名稱: 淨(b) });
  for (const t of [...(s.頁籤 || []), ...Object.keys(m.tabs || {})]) add({ 區: '頁面', 位置: '頁面上', 種類: '頁籤', 名稱: t });
  for (const f of [...(s.篩選欄位 || []).map((f) => f.名稱), ...Object.keys(m.textFields || {}), ...Object.keys(m.selectFields || {})]) add({ 區: '篩選', 位置: '篩選面板', 種類: '欄位', 名稱: f });
  for (const [tab, acts] of Object.entries(m.rowActions || {})) for (const n of Object.keys(acts)) add({ 區: '列上', 位置: tab === '本頁' ? '列上' : `${tab} 頁籤 › 列上`, 種類: '按鈕', 名稱: n, 頁籤: tab === '本頁' ? '' : tab });
  for (const [title, d] of Object.entries(m.dialogs || {})) {
    for (const b of d.buttons || []) add({ 區: '視窗', 位置: title, 種類: '按鈕', 名稱: b.name || b, 視窗: title });
    for (const f of d.fields || []) add({ 區: '視窗', 位置: title, 種類: '欄位', 名稱: f.name, 視窗: title });
  }
  return [...out.values()];
}
/** metadata 的這一項，畫面記錄裡有沒有看過 */
const 看過 = (x, items) => items.some((i) => (x.區 === '篩選' ? 像(i.名稱, x.名稱) : 同名(i.名稱, x.名稱))
  && (x.區 === '列上' ? i.位置.endsWith('列上') && i.位置.startsWith(x.頁籤 || '') : x.區 === '視窗' ? 像(i.位置, 去資料(x.視窗).replace(/^（無標題）｜/, '').replace(/[｜<].*$/, '')) : true));

/** rows：記錄；pages：metadata 頁 [{ name, url, meta }]。回每頁 { 頁, 網址, 項目: [{ 位置, 種類, 名稱, 狀態, 誰 }], 沒開過的視窗 } */
export function 彙整(rows, pages) {
  const of = new Map(pages.map((p) => [p.url.toLowerCase(), { 頁: p.name, 網址: p.url, meta: p.meta, items: new Map() }]));
  const 其他 = new Map();
  for (const r of rows) {
    const pg = of.get(r.page.toLowerCase());
    if (!pg) { 其他.set(r.page, (其他.get(r.page) || 0) + 1); continue; }
    const 提示 = {};
    for (const [tab, acts] of Object.entries(pg.meta?.頁面物件?.rowActions || {})) for (const [n, v] of Object.entries(acts)) if (!r.tab || tab === r.tab || tab === '本頁') if (v.icon && n !== v.icon) 提示[v.icon] = n;
    const 名稱 = 元素名(r.name, r.where ? 提示 : {});
    // 視窗名稱裡的圖示也換成看得懂的
    const 視窗 = r.box.replace(/「(圖[示形] [^」]+)」/, (_, n) => `「${元素名(n, 提示)}」`);
    const 位置 = [r.tab && `${r.tab} 頁籤`, 視窗, r.where].filter(Boolean).join(' › ') || '頁面上';
    const k = [位置, r.kind, 名稱].join('|');
    const it = pg.items.get(k) || { 位置, 種類: r.kind, 名稱, 能按: false, 測試: new Set(), 探索: false };
    if (!r.off) it.能按 = true;
    if (r.type === 'used') { if (r.by === '探索') it.探索 = true; else it.測試.add(r.by); it.能按 = true; }
    pg.items.set(k, it);
  }
  return {
    其他: [...其他.keys()],
    頁: [...of.values()].map((p) => ({
      頁: p.頁, 網址: p.網址,
      項目: [...p.items.values(), ...metadata項目(p.meta).filter((x) => !看過(x, [...p.items.values()])).map((x) => ({ ...x, 能按: true, 測試: new Set(), 探索: false, 沒看到: true }))].map((i) => ({ 位置: i.位置, 種類: i.種類, 名稱: i.名稱, 誰: [...i.測試], 狀態: i.測試.size ? '測試' : i.探索 ? '探索' : i.沒看到 ? '沒看到' : i.能按 ? '沒點過' : '灰的' }))
        .sort((a, b) => a.位置.localeCompare(b.位置, 'zh-Hant') || a.名稱.localeCompare(b.名稱, 'zh-Hant')),
    })),
  };
}

export const 數 = (項目) => {
  const n = (s) => 項目.filter((i) => i.狀態 === s).length;
  const 分母 = 項目.length - n('灰的');
  const 沒 = n('沒點過') + n('沒看到');
  return { 分母, 測試: n('測試'), 探索: n('探索'), 沒點過: n('沒點過'), 沒看到: n('沒看到'), 灰的: n('灰的'), 率: 分母 ? Math.round(((分母 - 沒) / 分母) * 100) : 0, 測試率: 分母 ? Math.round((n('測試') / 分母) * 100) : 0 };
};

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'scripts', 'explore', 'click_coverage.mjs')) {
  const runs = arg('run').split(',').filter(Boolean), code = arg('module', 'assetsmanager');
  if (!runs.length) { console.error('用法：node scripts/explore/click_coverage.mjs --run=<名字> --module=<模組代碼>'); process.exit(2); }
  const rows = [];
  for (const run of runs) {
    const dir = paths.state('click-coverage', run);
    if (!fs.existsSync(dir)) { console.error(`沒有這次的紀錄：${dir}`); process.exit(2); }
    for (const f of fs.readdirSync(dir)) for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) { if (l) try { rows.push(JSON.parse(l)); } catch { /* 被中斷的半行 */ } }
  }
  const pages = metaPages().filter((p) => p.url.startsWith(`/${code}/`)).map((p) => ({ ...p, meta: JSON.parse(fs.readFileSync(p.file, 'utf8')) }));
  const r = 彙整(rows.filter((x) => x.page.startsWith(`/${code}/`)), pages);
  const all = 數(r.頁.flatMap((p) => p.項目));
  const L = [`# 點擊覆蓋率：${pages[0]?.module || code}（${today()}）`, '',
    `${r.頁.length} 頁共有 ${all.分母} 個可以操作的東西（metadata 為主、畫面補漏），點過 ${all.測試 + all.探索} 個（${all.率}%）：測試點過 ${all.測試}、只有探索點過 ${all.探索}、看到但沒點 ${all.沒點過}、這次沒看到 ${all.沒看到}。另有 ${all.灰的} 個一直是灰的。`, '',
    '「點過」只表示碰過，不表示驗過對不對。', '', '| 頁 | 全部 | 測試點過 | 只有探索點過 | 看到但沒點 | 這次沒看到 | 一直灰的 | 點過 |', '|---|---|---|---|---|---|---|---|'];
  const sorted = r.頁.map((p) => ({ ...p, n: 數(p.項目) })).sort((a, b) => b.n.沒點過 + b.n.沒看到 - a.n.沒點過 - a.n.沒看到);
  for (const p of sorted) L.push(`| ${p.頁} | ${p.n.分母} | ${p.n.測試} | ${p.n.探索} | ${p.n.沒點過} | ${p.n.沒看到} | ${p.n.灰的} | ${p.n.分母 ? `${p.n.率}%` : '沒有可點的'} |`);
  for (const [t, s] of [['看到但沒點', '沒點過'], ['metadata 有、這次沒看到（視窗沒打開過，或改名、拿掉了）', '沒看到'], ['一直是灰的', '灰的']]) {
    L.push('', `## ${t}`);
    for (const p of sorted) { const xs = p.項目.filter((i) => i.狀態 === s); if (xs.length) { L.push('', `### ${p.頁}`, ''); for (const i of xs) L.push(`- ${i.位置}：${i.種類}「${i.名稱}」`); } }
  }
  if (r.其他.length) L.push('', '## metadata 沒有的網址', '', ...r.其他.map((x) => `- ${x}`));
  if (arg('out')) { fs.mkdirSync(path.dirname(path.resolve(arg('out'))), { recursive: true }); fs.writeFileSync(arg('out'), `${L.join('\n')}\n`); }
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(r, null, 1));
  console.log(arg('out') ? L.slice(0, 7 + 2 + sorted.length).join('\n') : L.join('\n'));
}
