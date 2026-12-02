// 業務流程清單（畫面「業務流程」分頁用，11-17 使用者）：從 系統知識/業務流程/<模組>.md 讀每條流程的「現況」行，
// 找出它的 API 版、畫面版測試檔。畫面只顯示流程名稱（代號 F01／P01 拿掉，使用者看不懂），選了就跑對應的檔。
//   node scripts/flow/flows.mjs            印 JSON：{ 資產管理: [{ name, code, api: [路徑], flow: [路徑] }], ... }
//   import { flowsOf } from './flows.mjs'
// 規格書的寫法（兩種都認）：
//   資產管理：「- 現況：API ✅ `01`；畫面 ✅ `_flow/資產管理/F01_IP配發.flow.spec.ts`」——API 寫編號，對到 _api/資產管理/01_*.spec.ts
//   IPAM：   「- 現況：API ✅（`_api/IPAM/01_固網.api.spec.ts`）；畫面 ✅（`I1建Pool`）」——畫面寫測試標題開頭，對到 _flow/IPAM*流程.spec.ts 的那一行（檔名:行號）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = 'tests/_agents_trial';
// 模組 → 規格書、API 資料夾；IPAM 固網／行網共用一份規格，照「### 固網／### 行網」小節分
const SPEC = {
  資產管理: { file: '資產管理.md', folder: '資產管理' },
  IPAM固網管理: { file: 'IPAM.md', folder: 'IPAM', section: (h) => !/^行網/.test(h) },
  IPAM行動網路管理: { file: 'IPAM.md', folder: 'IPAM', section: (h) => !/^固網$/.test(h) },
  系統設定: { file: '系統設定.md', folder: '系統設定' },
  RAS連線查閱: { file: 'RAS連線查閱.md', folder: 'RAS連線查閱' },
  弱點管理: { file: '弱點管理.md', folder: '弱點管理' },
  FW規則檢視: { file: 'FW規則檢視.md', folder: 'FW規則檢視' },
  資產組態與風險: { file: '資產組態與風險.md', folder: '資產組態與風險' },
};
const CODE = /^([A-Z]{1,2}\d+[a-z]?(?:-[A-Z]{0,2}\d+)?)\s+/;

const ls = (root, dir) => { try { return fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.spec.ts')); } catch { return []; } };

function resolveApi(root, folder, tok) {
  if (tok.includes('/')) { const p = `${T}/${tok.replace(/^\/?(tests\/_agents_trial\/)?/, '')}`; return fs.existsSync(path.join(root, p)) ? [p] : []; }
  const pre = tok.replace(/\.api\.spec\.ts$/, '');
  return ls(root, `${T}/_api/${folder}`).filter((f) => f === `${pre}.api.spec.ts` || f.startsWith(`${pre}_`) || f.startsWith(`${pre}.`)).map((f) => `${T}/_api/${folder}/${f}`);
}

function resolveFlow(root, tok) {
  if (tok.endsWith('.spec.ts')) { const p = `${T}/${tok.replace(/^\/?(tests\/_agents_trial\/)?/, '')}`; return fs.existsSync(path.join(root, p)) ? [p] : []; }
  // 測試標題開頭（I1建Pool、I1+I2、M1）：在 _flow 底下 IPAM*流程.spec.ts 找 test('<tok>：…') 那一行
  for (const f of ls(root, `${T}/_flow`).filter((x) => x.startsWith('IPAM'))) {
    const lines = fs.readFileSync(path.join(root, T, '_flow', f), 'utf8').split('\n');
    const i = lines.findIndex((l) => new RegExp(`test(\\.\\w+)?\\(['\`"]${tok.replace(/[+.*?()[\]]/g, '\\$&')}[：:]`).test(l));
    if (i >= 0) return [`${T}/_flow/${f}:${i + 1}`];
  }
  return [];
}

// names：這個模組的頁名（catalog 給）。pages＝這條流程操作到的頁，辦公室「業務流程」依頁面分組用（11-18 使用者）：
// 步驟／畫面／前置那幾行寫了「<頁> ›」的算；都沒有就看流程名稱、整段內文有沒有提到頁名
export function flowsOf(module, root = ROOT, names = [], opts = {}) {
  const sp = SPEC[module];
  if (!sp) return [];
  let md = '';
  try { md = fs.readFileSync(path.join(root, '系統知識', '業務流程', sp.file), 'utf8'); } catch { return []; }
  const out = [];
  let section = '';
  let head = null;
  let body = [];
  // 規格書用短名（IPAM：「固定網路配發」「TWNIC Pool 管理」「Loopback&WAN服務」），頁名是「IPAM固定網路配發」「IPAM固網LoopbackWAN服務」：
  // 兩邊都去掉 IPAM／固網／行網 前綴、空白、&，再比
  const norm = (s) => s.replace(/IPAM(固網|行網)?/g, '').replace(/[\s&＆]/g, '');
  const byLen = [...names].map((n) => ({ n, k: norm(n) })).filter((x) => x.k).sort((a, b) => b.k.length - a.k.length);
  const esc = (n) => n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const take = (txt, re) => { const hit = []; let t = norm(txt); for (const { n, k } of byLen) if (re(k).test(t)) { hit.push(n); t = t.split(k).join(''); } return hit; };
  const pagesOf = (title, lines) => {
    const ops = lines.filter((l) => /^\s*(- (頁面|步驟|畫面|前置)[：:]|\d+\.)/.test(l)).join('\n');
    let hit = take(ops, (k) => new RegExp(`${esc(k)}›`));
    if (!hit.length) hit = take(`${title}\n${lines.join('\n')}`, (k) => new RegExp(esc(k)));
    // 還是沒有：沿用同一組前一條（「IP回收：退回、抽單」跟「IP回收：申請 → 核可」同頁）
    if (!hit.length) { const pre = title.replace(CODE, '').split(/[：:]/)[0]; hit = [...out].reverse().find((f) => f.name.split(/[：:]/)[0] === pre)?.pages || []; }
    return names.filter((n) => hit.includes(n)); // 照導覽列順序
  };
  for (const line of md.split(/\r?\n/)) {
    const h3 = line.match(/^###\s+(.+)/);
    const h4 = line.match(/^####\s+(.+)/);
    if (h3 && !CODE.test(h3[1].trim())) { section = h3[1].trim(); head = null; continue; }
    if (h3 || h4) { head = (h3 || h4)[1].trim(); body = []; continue; }
    if (head) body.push(line);
    const now = line.match(/^- 現況[：:](.*)/);
    if (!now || !head) continue;
    if (sp.section && !sp.section(section)) { head = null; continue; }
    // 「API <狀態>」「畫面 <狀態>」兩個標記各自找，順序不定（F10b 畫面在前）；說明裡的「；畫面請求帶…」不是標記（F08，11-20 誤判）
    // 狀態：✅⚠❌🔴／已寫＝有測試檔；—＝還沒寫，但「—（…`別的測試`…）」＝別處已涵蓋或不需要（F16 匯出沒有 API、IPAM 直接配發是 `M1`）
    const txt = now[1];
    const MARK = { api: /API\s*(✅|⚠|❌|🔴|—|－|已寫)/, flow: /畫面\s*(✅|⚠|❌|🔴|—|－|已寫)/ };
    const at = { api: txt.search(MARK.api), flow: txt.search(MARK.flow) };
    const seg = (k) => { if (at[k] < 0) return ''; const o = k === 'api' ? at.flow : at.api; return txt.slice(at[k], o > at[k] ? o : undefined); };
    const na = (k) => /^(API|畫面)\s*(—|－)\s*（[^）]*`/.test(seg(k));
    const toks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((t) => !t.startsWith('pom/'));
    const api = at.api >= 0 && !na('api') ? [...new Set(toks(seg('api')).flatMap((t) => resolveApi(root, sp.folder, t)))] : [];
    const flow = at.flow >= 0 && !na('flow') ? [...new Set(toks(seg('flow')).flatMap((t) => resolveFlow(root, t)))] : [];
    if (opts.all) { const need = [!api.length && !na('api') && 'API', !flow.length && !na('flow') && '畫面'].filter(Boolean); if (need.length || api.length || flow.length) out.push({ name: head.replace(CODE, '').trim(), code: head.match(CODE)?.[1] || '', api, flow, need, pages: [] }); head = null; continue; }
    const code = head.match(CODE)?.[1] || '';
    const name = head.replace(CODE, '').trim();
    if (api.length || flow.length || opts.all) out.push({ name, code, api, flow, pages: pagesOf(head, body) });
    head = null;
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log(JSON.stringify(Object.fromEntries(Object.keys(SPEC).map((m) => [m, flowsOf(m)])), null, 2));
}
