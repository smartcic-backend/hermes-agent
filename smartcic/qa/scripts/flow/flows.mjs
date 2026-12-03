// 業務流程清單（畫面「業務流程」分頁用，11-17 使用者）：每條流程的 API 版、畫面版測試檔。畫面只顯示流程名稱，選了就跑對應的檔。
// 12-03 起從測試檔頭讀（不再讀 系統知識/業務流程/<模組>.md）：
//   // 流程：<名稱>｜代號：<F01/P01>｜頁面：<頁名>、<頁名>[｜模組：<模組>、<模組>][｜不用：API|畫面]
//   - 寫在 tests/_agents_trial/**（_api/ 底下＝API 版，其他＝畫面版）的檔頭；一支檔涵蓋幾條就寫幾行。同一條流程的 API 版、畫面版寫同樣的名稱與代號。
//   - IPAM 合在一支檔的畫面版（_flow/IPAM*流程.spec.ts）：寫在那個 test(...) 的上一行，清單指到「檔名:test 那一行」。
//   - 模組：沒寫就照資料夾（_api/<模組>/、_flow/<模組>/）；IPAM 固網／行網共用的檔、不在這兩個資料夾的檔（例：資產盤點/盤點數字.spec.ts）一定要寫。
//   - 不用：那一版不需要（例：匯出沒有 API），寫測試的待辦就不列它缺。
//   node scripts/flow/flows.mjs            印 JSON：{ 資產管理: [{ name, code, api: [路徑], flow: [路徑], pages }], ... }
//   import { flowsOf, parseHeader } from './flows.mjs'
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = 'tests/_agents_trial';
export const MODULES = ['資產管理', 'IPAM固網管理', 'IPAM行動網路管理', '系統設定', 'RAS連線查閱', '弱點管理', 'FW規則檢視', '資產組態與風險'];

/** 「// 流程：…」一行 → { name, code, pages, mods, skip }；不是這種行回 null */
export function parseHeader(line) {
  const m = String(line).match(/^\s*\/\/\s*流程[：:]\s*(.+)$/);
  if (!m) return null;
  const [name, ...rest] = m[1].split('｜');
  const f = Object.fromEntries(rest.map((s) => s.split(/[：:]/)).map(([k, ...v]) => [k.trim(), v.join('：').trim()]));
  const list = (s) => (!s || s === '—' ? [] : s.split('、').map((x) => x.trim()).filter(Boolean));
  return { name: name.trim(), code: f.代號 && f.代號 !== '—' ? f.代號 : '', pages: list(f.頁面), mods: list(f.模組), skip: list(f.不用) };
}

function specs(root, dir, out = []) {
  let ents = [];
  try { ents = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) specs(root, p, out);
    else if (e.name.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

/** 掃所有檔頭 → [{ name, code, pages, mods, skip, kind: 'api'|'flow', ref }]（ref＝路徑，或 檔名:行號） */
// 掃一次要讀全部測試檔；catalog() 一次會叫 16 次、open_job 每開一張單叫一次 catalog → 同一個 root 5 秒內共用結果
const CACHE = new Map();
export function headers(root = ROOT) {
  const hit = CACHE.get(root);
  if (hit && Date.now() - hit.at < 5000) return hit.out;
  const out = scanHeaders(root);
  CACHE.set(root, { at: Date.now(), out });
  return out;
}

function scanHeaders(root) {
  const out = [];
  {
    for (const file of specs(root, T)) {
      const lines = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
      const m = file.slice(T.length + 1).match(/^_(api|flow)\/(?:([^/]+)\/)?/);
      const kind = m?.[1] === 'api' ? 'api' : 'flow';
      const byFolder = m?.[2] || '';
      let top = true; // 檔頭：開頭連續的註解行
      lines.forEach((l, i) => {
        const h = parseHeader(l);
        if (!h) { if (top && l.trim() && !/^\s*(\/\/|\/\*|\*)/.test(l)) top = false; return; }
        let ref = file;
        if (!top) { // 寫在 test(...) 上一行：指到下一個 test 那一行
          const j = lines.findIndex((x, k) => k > i && /^\s*test(\.\w+)?\(/.test(x));
          if (j < 0) return;
          ref = `${file}:${j + 1}`;
        }
        out.push({ ...h, mods: h.mods.length ? h.mods : [byFolder], kind, ref });
      });
    }
  }
  return out;
}

const codeKey = (c) => String(c).replace(/\d+/g, (d) => d.padStart(4, '0'));

// names：這個模組的頁名（catalog 給，照導覽列順序）；有給就只留這些頁、照這個順序
export function flowsOf(module, root = ROOT, names = [], opts = {}) {
  const by = new Map();
  for (const h of headers(root).filter((x) => x.mods.includes(module))) {
    const k = `${h.code}｜${h.name}`;
    const e = by.get(k) || { name: h.name, code: h.code, api: [], flow: [], pages: [], skip: new Set() };
    if (!e[h.kind].includes(h.ref)) e[h.kind].push(h.ref);
    for (const p of h.pages) if (!e.pages.includes(p)) e.pages.push(p);
    for (const s of h.skip) e.skip.add(s);
    by.set(k, e);
  }
  const out = [...by.values()].sort((a, b) => codeKey(a.code).localeCompare(codeKey(b.code)) || a.name.localeCompare(b.name));
  return out.map(({ skip, ...e }) => {
    const pages = names.length ? names.filter((n) => e.pages.includes(n)) : opts.all ? [] : e.pages;
    const r = { ...e, api: e.api.sort(), flow: e.flow.sort(), pages };
    if (opts.all) r.need = [!e.api.length && !skip.has('API') && 'API', !e.flow.length && !skip.has('畫面') && '畫面'].filter(Boolean);
    return r;
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log(JSON.stringify(Object.fromEntries(MODULES.map((m) => [m, flowsOf(m)])), null, 2));
}
