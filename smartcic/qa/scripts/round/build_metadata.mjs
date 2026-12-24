/**
 * 頁面 metadata：把材料包整理成每頁一份 系統知識/頁面/<模組>/<頁名>.json。只記結構、不記資料值。
 * 契約：專案管理/契約_頁面metadata.md；格式：專案管理/設計_頁面metadata.md
 *
 * 用法（專案根目錄）：
 *   node scripts/round/build_metadata.mjs [--module=assetsmanager,vms] [--pkg=state/materials/2026-10-28] [--out=系統知識/頁面]
 *   node scripts/round/build_metadata.mjs --check-no-data [--out=…]   掃產出有沒有資料值（IP、單號、email），有就結束碼 1
 * 不給 --pkg 就用 state/materials/ 底下最新的日期。每次整份重產；產出不帶執行時間，內容沒變 git 就看不到差異。
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { structure } from '../lib/aria_structure.mjs';
import { paths } from '../lib/paths.mjs';
import { commitKnowledge, KNOWLEDGE_DIR } from '../lib/knowledge_store.mjs';
import { 保留非材料區塊 } from '../lib/page_store.mjs';
import { 模組名稱of } from '../lib/modules.mjs';

const args = process.argv.slice(2);
const PARTIAL = process.argv.includes('--partial'); // 12-11 起一律不刪舊檔，這個參數沒作用了，留著相容（explore.mjs 會帶）
const getArg = (name, fallback) => (args.find((a) => a.startsWith(`--${name}=`)) || '').slice(name.length + 3) || fallback;
const OUT = getArg('out', path.join('系統知識', '頁面'));
// 模組代碼 → 名稱：讀頁面 metadata（模組首頁，nav_order 讀模組切換選單時建的；12-17 以前寫死 8 個，換到別台多出來的模組會讓這裡停掉）。
//   metadata 還沒有的模組先用代碼當名稱，辦公室打開選單（nav_order）後就有中文名
const moduleNameCache = {};
const MODULE_NAME = (mod) => (moduleNameCache[mod] ??= 模組名稱of(mod, { dir: path.resolve(OUT) }) || 模組名稱of(mod) || mod);
const KIND = { text: '文字', select: '下拉', date: '日期', tag: '標籤', other: '其他' };
// 資料值：IP、單號（A20261028-00004）、email、弱點編號（CVE、VMSA）
const DATA_RE = [/\b\d{1,3}(\.\d{1,3}){3}\b/g, /[A-Z]\d{8}-\d{5}/g, /[\w.+-]+@[\w-]+\.[\w.]+/g, /\b(cve|vmsa)-\d{4}-\d+/gi];
const mask = (s) => String(s ?? '').replace(DATA_RE[0], '<IP>').replace(DATA_RE[1], '<單號>').replace(DATA_RE[2], '<email>').replace(DATA_RE[3], '<弱點編號>');
// 列上按鈕開的視窗，標題常是「動作 - 那一列的名稱」（編輯弱點描述 - vmsa-2022-0030-cve-…，2026-10-29）：後半段是資料
const maskTitle = (d) => mask(d.inRow ? String(d.opened.title || '').replace(/\s+-\s+.+$/, ' - <那一列>') : d.opened.title);
const uniq = (a) => [...new Set(a)];
const safeName = (s) => s.replace(/[\\/:*?"<>|]/g, '_');

// ───────── --check-no-data ─────────
if (args.includes('--check-no-data')) {
  let hits = 0;
  const walk = (d) => {
    for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { walk(p); continue; }
      if (!f.endsWith('.json')) continue;
      const text = fs.readFileSync(p, 'utf8');
      for (const re of DATA_RE) for (const m of text.match(re) || []) { hits++; console.log(`  ${p}：${m}`); }
    }
  };
  walk(OUT);
  console.log(hits ? `⛔ 有 ${hits} 個資料值` : '✅ 沒有資料值');
  process.exit(hits ? 1 : 0);
}

const MATERIALS = paths.state('materials');
const PKG = getArg('pkg', path.join(MATERIALS, fs.readdirSync(MATERIALS).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort().at(-1)));
const pkgDate = path.basename(PKG);
const modules = getArg('module', '').split(',').filter(Boolean);
// 沒指定＝材料包裡有的每個模組（一個模組一個資料夾，資料夾名＝代碼；_deep 這類底線開頭的不是模組）
const targets = modules.length ? modules.filter((m) => fs.existsSync(path.join(PKG, m)))
  : fs.readdirSync(PKG, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[A-Za-z][\w-]*$/.test(d.name)).map((d) => d.name);

// API 文件：路徑 → 查詢參數名稱
const schemaParams = {};
const schemaDir = path.join(PKG, '_api-schema');
for (const f of fs.existsSync(schemaDir) ? fs.readdirSync(schemaDir).filter((x) => x.endsWith('.yaml')) : []) {
  const doc = YAML.parse(fs.readFileSync(path.join(schemaDir, f), 'utf8'));
  for (const [p, ops] of Object.entries(doc.paths || {})) schemaParams[`/${f.replace(/\.yaml$/, '')}${p}`] = (ops.get?.parameters || []).filter((x) => x.in === 'query').map((x) => x.name);
}
// API 路徑裡的資料值換成占位：數字 id、單號、IP（ip-filter/<IP>/ 這種一頁打幾十次）
const idPath = (p) => p.replace(/\/\d{1,3}(\.\d{1,3}){3}\//g, '/{ip}/').replace(/\/\d+\//g, '/{id}/').replace(/\/[A-Z]\d{8}-\d{5}\//g, '/{code}/');
// 每頁都會打的外框 API（版面、權限、常用、意見回饋、使用者）不算這一頁的。不能整個 /authcoreapi/ 濾掉：
// 系統設定 的資料 API（action-audit、access-logs）也在這底下，濾掉就變成「開頁沒打 API」（2026-10-29）
const SHARED_APIS = ['/authcoreapi/role-menu/', '/authcoreapi/common_use/', '/authcoreapi/sys/mail-feedback/', '/authcoreapi/user/'];
const notShared = (a) => !SHARED_APIS.some((p) => a.path.startsWith(p));

// 連結：掃專案裡提到這一頁的檔案
const testFiles = [];
(function walk(d) {
  for (const f of fs.existsSync(d) ? fs.readdirSync(d) : []) {
    const p = path.join(d, f);
    if (f === '舊版' || f === 'node_modules') continue;
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.ts')) testFiles.push([p.split(path.sep).join('/'), f, fs.readFileSync(p, 'utf8')]);
  }
})(path.join('tests', 'specs'));

function build(mod, r) {
  const items = [...structure(r.aria || '').items.values()];
  const of = (k) => uniq(items.filter((x) => x.kind === k).map((x) => x.name));
  const apis = uniq(r.load.apis.filter(notShared).map((a) => `${a.method} ${idPath(a.path)}`));
  const deep = r.deep;
  const deepApis = deep ? (deep.screens || []).flatMap((s) => (s.apis || []).filter(notShared)) : [];
  const pom = path.join('pom', 'pages', `${safeName(r.name)}頁.ts`);
  return {
    id: `${mod}/${r.name}`,
    模組: MODULE_NAME(mod),
    頁名: r.name,
    網址: r.page,
    版型: r.layout?.type ?? '看不出來',
    畫面: {
      頁籤: of('頁籤'),
      表格欄位: of('欄位'),
      篩選面板: r.filters?.fields ? '有' : (r.filters?.note || r.filters?.error || '沒有'),
      篩選欄位: (r.filters?.fields || []).map((x) => ({
        名稱: x.name,
        種類: KIND[x.kind] || x.kind,
        ...(x.kind === 'date' ? { 型態: x.shape, 含時間: !!x.withTime } : {}),
        ...(x.kind === 'tag' && x.levels ? { 層數: x.levels, 可複選: !!x.multiple } : {}),
        ...(x.kind === 'select' && x.preset ? { 預設值: mask(x.preset) } : {}),
        ...(x.kind === 'select' && x.multiple ? { 可複選: true } : {}),
      })),
      頁面按鈕: of('按鈕'),
      // 只有圖示、沒有文字的按鈕：名字取 hover 提示；表格內容本身的提示是資料，不收
      只有圖示的按鈕: uniq((r.hover?.items || []).filter((h) => h.icon && !h.text && h.tooltip).map((h) => `${mask(h.tooltip)}（${h.where.startsWith('表格') ? '列上' : '頁面'}）`)),
      下拉選單: (r.hover?.items || []).filter((h) => h.kind === '下拉選單' && h.items?.length).map((h) => ({ 按鈕: mask(h.text), 選項: h.items.map(mask) })),
      視窗: (r.dialogs || []).filter((d) => d.opened).map((d) => ({
        標題: maskTitle(d),
        從哪開: mask(d.trigger),
        欄位: d.opened.fields.filter((x) => x.label).map((x) => ({ 名稱: x.label, 種類: x.kind, ...(x.required ? { 必填: true } : {}) })),
      })),
      上傳按鈕: uniq((r.dialogs || []).filter((d) => d.upload).map((d) => mask(d.trigger))),
      列上按鈕: '（材料包只記預設頁籤的第一列）',
    },
    API: {
      開頁打的: apis,
      // 開頁第一個分頁的 POST 查詢的請求內容（filter_syntax 那類）：頁面物件沒錄到 listBody 時用這個（12-15）
      ...((() => { const q = r.load.apis.find((a) => a.body && /[?&]page=/.test(a.query || '')) || r.load.apis.find((a) => a.body); return q ? { 列表查詢條件: { API: q.path, 內容: JSON.parse(mask(JSON.stringify(q.body))) } } : {}; })()),
      開頁錯誤: uniq(r.load.errors.map((e) => mask(idPath(e)))),
      API文件的查詢參數: Object.fromEntries(apis.filter((a) => a.startsWith('GET ')).map((a) => [a.slice(4), schemaParams[a.slice(4)] ?? '（API 文件沒有這支）'])),
      篩選欄位對應的參數: '（還沒有：材料包不記查詢字串，要產生器實測後填）',
    },
    探索結果: deep ? {
      點擊次數: deep.actions,
      點滿上限: !!deep.hitActionLimit,
      寫入的API: uniq(deepApis.filter((a) => !['GET', 'HEAD', 'OPTIONS'].includes(a.method)).map((a) => `${a.method} ${idPath(a.path)} ${a.status}`)).sort(),
      找到的500: uniq(deepApis.filter((a) => a.status >= 500).map((a) => `${a.method} ${idPath(a.path)}`)).sort(),
      缺陷線索: (deep.findings || []).length,
    } : (r.status === 'list' ? '（點進去送出還沒跑）' : `（這頁不做點進去送出：${r.status === 'new' ? '新頁' : '只做唯讀'}）`),
    連結: {
      頁面物件: fs.existsSync(pom) ? pom.split(path.sep).join('/') : null,
      測試: testFiles.filter(([, f, text]) => f.startsWith(`${r.name}.`) || text.includes(`'${r.name}'`) || text.includes(`"${r.name}"`) || text.includes(`${r.name}頁`)).map(([p]) => p).sort(),
      已知缺陷: '（Notion 缺陷表還沒接）',
    },
    來源: { 材料包: pkgDate, 檔案: `${mod}/${path.basename(r.__file)}` },
  };
}

let total = 0;
for (const mod of targets) {
  const dir = path.join(PKG, mod);
  const outDir = path.join(OUT, MODULE_NAME(mod));
  fs.mkdirSync(outDir, { recursive: true });
  // 12-11 只加不刪：這一輪沒看到的頁不刪檔（可能只是這次沒探索到；真的消失要問人，見 scripts/lib/meta_diff.mjs 那套）。
  // 先讀舊檔：這一輪沒走到的視窗（資料被刪、表單送不出去）要從舊檔補回來，不能被洗掉（11-03）；
  const old = new Map();
  for (const f of fs.readdirSync(outDir).filter((x) => x.endsWith('.json'))) {
    try { old.set(f, JSON.parse(fs.readFileSync(path.join(outDir, f), 'utf8'))); } catch {}
  }
  const oldByUrl = (url) => [...old.values()].find((m) => String(m.網址 || '').toLowerCase() === String(url).toLowerCase());
  const keepDialogs = (meta, prev) => {
    if (!prev) return;
    for (const k of Object.keys(meta)) {
      const now = meta[k]?.視窗;
      const was = prev[k]?.視窗;
      if (!Array.isArray(now) || !Array.isArray(was)) continue;
      for (const d of was) if (!now.some((x) => x.標題 === d.標題)) now.push({ ...d, 這輪沒走到: true, 最後看到: d.最後看到 || prev.來源?.材料包 });
    }
  };
  // 12-15 使用者：這次畫面資料少（列表空、沒權限、沒點到）不能把以前看到的洗掉 → 畫面、API 兩段只加不減：
  //   字串清單取聯集；物件清單（篩選欄位、下拉選單…）舊的這次沒看到就補回、標「這輪沒看到」；物件（參數對照）舊的鍵補回；
  //   「開頁錯誤」是這次的狀況、不合併。視窗沿用 keepDialogs（標「這輪沒走到」）
  const NO_MERGE = new Set(['開頁錯誤', '視窗']);
  const keyOf = (x) => x?.名稱 ?? x?.標題 ?? x?.按鈕 ?? JSON.stringify(x);
  const mergeSection = (now, was) => {
    if (!now || !was || typeof now !== 'object' || typeof was !== 'object') return;
    for (const [k, w] of Object.entries(was)) {
      if (NO_MERGE.has(k)) continue;
      const n = now[k];
      if (n === undefined || (typeof n === 'string' && /^（/.test(n) && typeof w !== 'string')) { now[k] = w; continue; } // 這次沒有這項／只剩說明字 → 用舊的
      if (Array.isArray(n) && Array.isArray(w)) {
        for (const x of w) {
          if (typeof x === 'string') { if (!n.includes(x)) n.push(x); continue; }
          if (!n.some((y) => keyOf(y) === keyOf(x))) n.push({ ...x, 這輪沒看到: true });
        }
      } else if (n && w && typeof n === 'object' && typeof w === 'object' && !Array.isArray(n) && !Array.isArray(w)) now[k] = { ...w, ...n };
    }
  };
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'summary.json' && f !== 'progress.json');
  const seen = new Map();
  for (const f of files.sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    r.__file = f;
    if (!r.name) r.name = f.replace(/\.json$/, '');
    // 同名頁（選單上兩個連結文字一樣）用網址區分
    const name = seen.has(r.name) ? `${r.name}_${f.replace(/\.json$/, '')}` : r.name;
    seen.set(r.name, true);
    const meta = build(mod, r);
    const prev = old.get(`${safeName(name)}.json`) || oldByUrl(meta.網址);
    keepDialogs(meta, prev);
    if (prev) { mergeSection(meta.畫面, prev.畫面); mergeSection(meta.API, prev.API); }
    // 不是材料包的區塊（頁面物件、畫面篩選…）原樣帶著（scripts/page_blocks/材料包.mjs 以外的外掛）
    保留非材料區塊(meta, prev);
    fs.writeFileSync(path.join(outDir, `${safeName(name)}.json`), `${JSON.stringify(meta, null, 2)}\n`);
    total++;
  }
  console.log(`${MODULE_NAME(mod)}：${files.length} 頁 → ${outDir}`);
}
console.log(`共 ${total} 頁（材料包 ${pkgDate}）`);
// .112 的知識庫自動 commit（本機不是 repo，不做事）
if (path.resolve(OUT) === path.resolve(KNOWLEDGE_DIR())) { const c = commitKnowledge(`材料更新：材料包 ${pkgDate}（${targets.join('、')}）`); if (c) console.log(`知識庫 commit ${c}`); }
