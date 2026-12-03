// 每頁對哪份操作說明（從 doc_check.mjs 抽出來，11-24；doc_check --all 與比對文件流程共用）。
// 12-03：不讀 9 月的本機副本。文件一律用「文件中心相對路徑」rel 表示（例 資產管理/IP資產使用者功能/IP配發申請.md），
//   跟 .89 文件樹的路徑相同；哪些文件存在由呼叫端給 files（.89 樹，或抓下來的資料夾 filesIn(dir)）。
//   import { docRows, docOfPage, filesIn } from './doc_pages.mjs'
//   docRows({ files, extra }) → [{ mod, name, page, rel }]
//   docOfPage(page, { files }) → 那一頁的 { mod, name, page, rel } 或 undefined（files 有給時，rel 不在 files 裡也算沒有）
//   filesIn(dir) → dir 底下所有 .md 的 rel
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 系統知識/索引.md 的「說明」連結：舊的寫 9 月本機副本（文件中心_Markdown文件/<rel>，12-03 刪了），重產後寫 state/doc-center-live/<日期>/<rel>。
// 只拿來切出 rel（文件中心裡的相對路徑），不讀那個資料夾
const posix = (p) => p.split(path.sep).join('/');
export const relOfLink = (p) => posix(path.normalize(p)).replace(/^(\.\.\/)*(文件中心_Markdown文件|state\/doc-center-live\/[^/]+)\//, '');

export function filesIn(dir) {
  const out = [];
  const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else if (n.endsWith('.md')) out.push(posix(path.relative(dir, p))); } };
  walk(dir);
  return out;
}

export async function docRows({ files = [], extra } = {}) {
  const rows = [];
  let app, mod;
  // 從系統知識/索引.md 找每頁的操作說明
  for (const l of fs.readFileSync(path.join(ROOT, '系統知識', '索引.md'), 'utf8').split(/\r?\n/)) {
    const h = l.match(/^## (.+?)（`(\w+)`）/);
    if (h) { [, mod, app] = h; continue; }
    const r = l.match(/^\| ([^|]+?) \| `(#\/[^`]*)` \| \[說明\]\(([^)]+)\)/);
    if (r && app) rows.push({ mod, name: r[1], page: `/${app}/${r[2]}`, rel: relOfLink(path.join('系統知識', decodeURIComponent(r[3]))) });
  }
  // extra：[{ mod, name, page, rel }]（舊格式寫 doc＝文件中心_Markdown文件/... 也認）
  if (extra) for (const x of JSON.parse(fs.readFileSync(extra, 'utf8'))) rows.push({ mod: x.mod, name: x.name, page: x.page, rel: x.rel || relOfLink(x.doc) });
  // IPAM 不在索引（索引 10-02 產、IPAM 文件 10-16 才發佈）：從工單目錄的頁名對文件中心的檔名（去掉「IPAM固網／IPAM行網」前綴、比對時忽略空白和 &）
  // 11-18 使用者：比對文件選 IPAM 回「沒東西可比」
  const { catalog } = await import('./flow/catalog.mjs');
  const { MODULE_CODE } = await import('./module_pages.mjs');
  const norm = (s) => s.replace(/[\s&＆]/g, '');
  for (const m of catalog().filter((x) => x.module.startsWith('IPAM'))) {
    const inMod = files.filter((f) => f.startsWith(`${m.module}/`)).map((f) => f.slice(m.module.length + 1));
    const top = inMod.filter((f) => !f.includes('/'));
    for (const p of m.pages || []) {
      const page = `/${MODULE_CODE[m.module]}/${p.url.split('/').slice(2).join('/')}`;
      if (rows.some((r) => r.page === page)) continue;
      const want = norm(p.name.replace(/^IPAM(固網|行網)?/, ''));
      const f = p.doc || top.find((x) => norm(x.replace(/\.md$/, '')) === want);
      if (f && inMod.includes(f)) rows.push({ mod: m.module, name: p.name, page, rel: `${m.module}/${f}` });
      else if (files.length) console.error(`[doc_pages] IPAM ${p.name}（${page}）在文件中心找不到同名文件`);
    }
  }
  return rows;
}

export async function docOfPage(page, { files } = {}) {
  const has = files ? new Set(files) : null;
  return (await docRows({ files: files || [] })).find((x) => x.page.toLowerCase() === String(page).toLowerCase() && (!has || has.has(x.rel)));
}
