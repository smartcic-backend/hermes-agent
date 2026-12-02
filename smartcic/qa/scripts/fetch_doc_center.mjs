// 只讀（2026-11-04）：從 .89 文件中心抓「所有」操作說明 md（GET），照原本的資料夾結構存到 state/doc-center-live/<日期>/。不改文件中心。
// 用途：本機的 文件中心_Markdown文件/ 是 9 月的副本，之後文件中心上改過、新發佈過很多頁；跟畫面比對前先抓最新的。
// 用法：node scripts/fetch_doc_center.mjs   （登入狀態用 DOC_AUTH，預設 playwright/.auth/agents-admin.json）
import { chromium } from '@playwright/test'; import dotenv from 'dotenv'; import fs from 'node:fs'; import path from 'node:path';
dotenv.config({ quiet: true });
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const OUT = path.join('state/doc-center-live', new Date().toISOString().slice(0, 10));
const b = await chromium.launch(); const p = await (await b.newContext({ storageState: process.env.DOC_AUTH || 'playwright/.auth/agents-admin.json' })).newPage();
let auth = {};
p.on('request', (r) => { if (r.url().includes('/authcoreapi/markdown/md/') && !Object.keys(auth).length) auth = Object.fromEntries(Object.entries(r.headers()).filter(([k]) => /^authorization$/i.test(k))); });
const treeResp = p.waitForResponse((r) => r.url().endsWith('/authcoreapi/markdown/md/'), { timeout: 60000 });
await p.goto(B + '/markdown/#/');
const tree = await (await treeResp).json();
const all = [];
const walk = (n, pre) => { for (const c of n.children || []) { const pth = pre ? `${pre}/${c.filename}` : c.filename; if (c.type === 'file') all.push({ id: c.id, path: pth }); else walk(c, pth); } };
walk(tree, '');
const list = [];
for (const f of all) {
  const r = await fetch(`${B}/authcoreapi/markdown/md/${f.id}/`, { headers: auth });
  if (!r.ok) { console.error(`抓不到 ${f.path}：${r.status}`); continue; }
  const j = await r.json();
  const file = path.join(OUT, f.path.endsWith('.md') ? f.path : f.path + '.md');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, j.content ?? '');
  list.push({ id: f.id, path: f.path, chars: (j.content || '').length });
}
fs.writeFileSync(path.join(OUT, '_清單.json'), JSON.stringify(list, null, 2));
console.log(`抓了 ${list.length} 份 → ${OUT}`);
console.log('頂層資料夾：', (tree.children || []).map((c) => c.filename).join('、'));
await b.close();
