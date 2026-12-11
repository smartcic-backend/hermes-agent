// 每頁對哪份操作說明（從 doc_check.mjs 抽出來，11-24；doc_check --all 與比對文件流程共用）。
// 12-03：不讀 9 月的本機副本。文件一律用「文件中心相對路徑」rel 表示（例 資產管理/IP資產使用者功能/IP配發申請.md），
//   跟 .89 文件樹的路徑相同；哪些文件存在由呼叫端給 files（.89 樹，或抓下來的資料夾 filesIn(dir)）。
//   import { docRows, docOfPage, filesIn } from './doc_pages.mjs'
//   docRows({ files, extra }) → [{ mod, name, page, rel }]
//   docOfPage(page, { files }) → 那一頁的 { mod, name, page, rel } 或 undefined（files 有給時，rel 不在 files 裡也算沒有）
//   filesIn(dir) → dir 底下所有 .md 的 rel
import fs from 'node:fs';
import path from 'node:path';
import { paths } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';

// 舊連結（文件中心_Markdown文件/<rel>、state/doc-center-live/<日期>/<rel>）切出 rel（文件中心裡的相對路徑），extra 舊格式用
const posix = (p) => p.split(path.sep).join('/');
export const relOfLink = (p) => posix(path.normalize(p)).replace(/^(\.\.\/)*(文件中心_Markdown文件|state\/doc-center-live\/[^/]+)\//, '');

export function filesIn(dir) {
  const out = [];
  const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (n.endsWith('.md')) out.push(posix(path.relative(dir, p))); } };
  walk(dir);
  return out;
}

// 文件中心檔名對頁名（忽略空白、&、IPAM固網／IPAM行網 前綴）；12-11 起頁面清單讀 metadata（不再讀 系統知識/索引.md）
const norm = (s) => String(s).replace(/\.md$/, '').replace(/^IPAM(固網|行網)?/, '').replace(/[\s&＆]/g, '');
// 畫面改了頁名、文件中心還是舊名（12-11 對 10-02 索引查到）：網址 → 文件檔名。文件改名後這裡就對不到、要刪那一列
const DOC_OLD_NAME = {
  '/gcb/#/gcbSchedule': '資產組態排程管理', // 畫面：組態模組排程管理
  '/gcb/#/assetRiskSearch': '資產CVE弱點查詢', // 畫面：CVE弱點資產查詢
  '/gcb/#/offlineUpload': 'CPE暨CVE離線更新', // 畫面：組態暨弱點離線更新
};
// 沒給 files：用最近一次抓完整的文件中心（state/doc-center-live/<日期>/ 有 _清單.json 的；只抓單頁的那天不算）
function latestFiles() {
  const live = paths.state('doc-center-live');
  try { const d = fs.readdirSync(live).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x) && fs.existsSync(path.join(live, x, '_清單.json'))).sort().pop(); return d ? filesIn(path.join(live, d)) : []; } catch { return []; }
}

export async function docRows({ files = [], extra } = {}) {
  const docs = files.length ? files : latestFiles();
  const rows = [];
  const { catalog } = await import('../flow/catalog.mjs');
  // 頁：metadata 的全部頁＋工單目錄補的（IPAM 人寫頁面物件的頁，帶 doc＝檔名對不上時的路徑）
  const pages = metaPages().map((p) => ({ mod: p.module, name: p.name, page: p.url }));
  for (const m of catalog()) for (const p of m.pages || []) if (!pages.some((x) => x.page === p.url)) pages.push({ mod: m.module, name: p.name, page: p.url, doc: p.doc });
  for (const p of pages) {
    const inMod = docs.filter((f) => f.startsWith(`${p.mod}/`));
    const hit = p.doc ? inMod.find((f) => f === `${p.mod}/${p.doc}`) : inMod.filter((f) => norm(f.split('/').pop()) === norm(DOC_OLD_NAME[p.page] || p.name));
    const rel = Array.isArray(hit) ? (hit.length === 1 ? hit[0] : undefined) : hit;
    if (rel) rows.push({ mod: p.mod, name: p.name, page: p.page, rel });
  }
  // extra：[{ mod, name, page, rel }]（舊格式寫 doc＝文件中心_Markdown文件/... 也認）
  if (extra) for (const x of JSON.parse(fs.readFileSync(extra, 'utf8'))) rows.push({ mod: x.mod, name: x.name, page: x.page, rel: x.rel || relOfLink(x.doc) });
  return rows;
}

export async function docOfPage(page, { files } = {}) {
  const has = files ? new Set(files) : null;
  return (await docRows({ files: files || [] })).find((x) => x.page.toLowerCase() === String(page).toLowerCase() && (!has || has.has(x.rel)));
}
