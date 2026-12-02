// 每頁對哪份操作說明（從 doc_check.mjs 抽出來，11-24；doc_check --all 與比對文件流程共用）。
//   import { docRows, srcOfDocs, docOfPage } from './doc_pages.mjs'
//   docRows({ docs, extra }) → [{ mod, name, page, doc }]；doc 是 文件中心_Markdown文件/... 或 系統知識/... 路徑
//   srcOfDocs(docs)(doc) → 這份文件在 docs 副本裡的實際路徑（沒給 docs 就原路徑）
//   docOfPage(page, { docs }) → 那一頁的 { mod, name, page, doc, src } 或 undefined
import fs from 'node:fs';
import path from 'node:path';

// --docs：讀另一份文件中心副本；截圖資料夾仍照原本的 文件中心_Markdown文件/ 路徑對
export const srcOfDocs = (DOCS) => (doc) => (DOCS ? path.join(DOCS, path.relative('文件中心_Markdown文件', doc)) : doc);

export async function docRows({ docs: DOCS, extra } = {}) {
  const rows = [];
  let app, mod;
  // 從系統知識/索引.md 找每頁的操作說明
  for (const l of fs.readFileSync('系統知識/索引.md', 'utf8').split(/\r?\n/)) {
    const h = l.match(/^## (.+?)（`(\w+)`）/);
    if (h) { [, mod, app] = h; continue; }
    const r = l.match(/^\| ([^|]+?) \| `(#\/[^`]*)` \| \[說明\]\(([^)]+)\)/);
    if (r && app) rows.push({ mod, name: r[1], page: `/${app}/${r[2]}`, doc: path.normalize(path.join('系統知識', decodeURIComponent(r[3]))) });
  }
  if (extra) for (const x of JSON.parse(fs.readFileSync(extra, 'utf8'))) rows.push({ ...x, doc: path.normalize(x.doc) });
  const srcOf = srcOfDocs(DOCS);
  // IPAM 不在索引（索引 10-02 產、IPAM 文件 10-16 才發佈）：從工單目錄的頁名對文件中心副本的檔名（去掉「IPAM固網／IPAM行網」前綴、比對時忽略空白和 &）
  // 11-18 使用者：比對文件選 IPAM 回「沒東西可比」
  const { catalog } = await import('./flow/catalog.mjs');
  const { MODULE_CODE } = await import('./module_pages.mjs');
  const norm = (s) => s.replace(/[\s&＆]/g, '');
  for (const m of catalog().filter((x) => x.module.startsWith('IPAM'))) {
    const dir = path.join('文件中心_Markdown文件', m.module);
    let files = [];
    try { files = fs.readdirSync(srcOf(dir)).filter((f) => f.endsWith('.md')); } catch { continue; }
    for (const p of m.pages || []) {
      const page = `/${MODULE_CODE[m.module]}/${p.url.split('/').slice(2).join('/')}`;
      if (rows.some((r) => r.page === page)) continue;
      const want = norm(p.name.replace(/^IPAM(固網|行網)?/, ''));
      const f = p.doc || files.find((x) => norm(x.replace(/\.md$/, '')) === want);
      if (f) rows.push({ mod: m.module, name: p.name, page, doc: path.join(dir, f) });
      else console.error(`[doc_check] IPAM ${p.name}（${page}）在文件中心副本找不到同名文件`);
    }
  }
  return rows;
}

export async function docOfPage(page, { docs } = {}) {
  const r = (await docRows({ docs })).find((x) => x.page.toLowerCase() === String(page).toLowerCase());
  return r && { ...r, src: srcOfDocs(docs)(r.doc) };
}
