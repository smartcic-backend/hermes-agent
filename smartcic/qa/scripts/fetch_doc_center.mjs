// 只讀（2026-11-04）：從 .89 文件中心抓操作說明 md（GET），照原本的資料夾結構存到 state/doc-center-live/<日期>/。不改文件中心。
// 12-03（契約_清理舊做法與改名 第 1 步）：比對文件、已更版、doc_check 都直接抓 .89 最新的，不再用 9 月的本機副本；抓不到就讓那張單失敗、寫原因。
//   API：樹 GET /authcoreapi/markdown/md/、單頁 GET /authcoreapi/markdown/md/<id>/；authorization 標頭從登入的瀏覽器請求拿。
//   樹的路徑結構跟舊的本機副本相同（<模組>/<子資料夾>/<頁>.md），系統知識/索引.md 的連結照這個相對路徑對。
// 用法：node scripts/fetch_doc_center.mjs   （全部抓；登入狀態用 DOC_AUTH，預設 playwright/.auth/agents-admin.json）
//   import { openDocCenter, docFiles, fetchPageDoc, ensureAllDocs } from './fetch_doc_center.mjs'
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
export const liveDir = (day = today()) => path.join(ROOT, 'state', 'doc-center-live', day);

async function baseUrl() {
  if (!process.env.TEST_BASE_URL) (await import('dotenv')).config({ path: path.join(ROOT, '.env'), quiet: true });
  const B = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
  if (!B) throw new Error('沒設 TEST_BASE_URL（.env），不知道 .89 在哪');
  return B;
}

/** 開文件中心（唯讀）：用登入狀態開 /markdown/#/，拿樹和 authorization。回 { tree, fetchDoc(id), close() } */
export async function openDocCenter({ storage = process.env.DOC_AUTH || path.join(ROOT, 'playwright/.auth/agents-admin.json') } = {}) {
  const B = await baseUrl();
  if (!fs.existsSync(storage)) throw new Error(`沒有登入狀態檔 ${path.relative(ROOT, storage)}（先跑一次 agents-trial 的 auth.setup）`);
  const { chromium } = await import('@playwright/test');
  const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ storageState: storage })).newPage();
    let auth = {};
    p.on('request', (r) => { if (r.url().includes('/authcoreapi/markdown/md/') && !Object.keys(auth).length) auth = Object.fromEntries(Object.entries(r.headers()).filter(([k]) => /^authorization$/i.test(k))); });
    const treeResp = p.waitForResponse((r) => r.url().endsWith('/authcoreapi/markdown/md/'), { timeout: 60000 });
    await p.goto(B + '/markdown/#/');
    const resp = await treeResp;
    if (!resp.ok()) throw new Error(`文件樹回 ${resp.status()}（登入狀態可能過期）`);
    const tree = await resp.json();
    return {
      tree,
      async fetchDoc(id) {
        const r = await fetch(`${B}/authcoreapi/markdown/md/${id}/`, { headers: auth });
        if (!r.ok) throw new Error(`文件 ${id} 回 ${r.status}`);
        return (await r.json()).content ?? '';
      },
      close: () => b.close(),
    };
  } catch (e) { await b.close(); throw e; }
}

/** 樹 → [{ id, rel }]，rel 是 / 分隔、一定以 .md 結尾（跟舊副本的相對路徑相同） */
export function docFiles(tree) {
  const all = [];
  const walk = (n, pre) => { for (const c of n?.children || []) { const p = pre ? `${pre}/${c.filename}` : c.filename; if (c.type === 'file') all.push({ id: c.id, rel: p.endsWith('.md') ? p : `${p}.md` }); else walk(c, p); } };
  walk(tree, '');
  return all;
}

/**
 * 比對文件用：只抓這一頁對應的那份。回 { mod, name, page, rel, src }（src＝存好的絕對路徑）；這頁在 .89 沒有文件 → undefined。
 * 文件中心開不了、抓不到 → 丟錯（訊息寫原因），呼叫端讓單子失敗；不會退回本機副本。
 * deps：open（換假的文件中心）、outDir（存哪，預設 state/doc-center-live/<今天>）
 */
export async function fetchPageDoc(page, { open = openDocCenter, outDir = liveDir() } = {}) {
  let center;
  try { center = await open(); } catch (e) { throw new Error(`抓不到 .89 文件中心：${e.message}`); }
  try {
    const files = docFiles(center.tree);
    const { docOfPage } = await import('./doc_pages.mjs');
    const row = await docOfPage(page, { files: files.map((f) => f.rel) });
    if (!row) return undefined;
    const f = files.find((x) => x.rel === row.rel);
    let content;
    try { content = await center.fetchDoc(f.id); } catch (e) { throw new Error(`抓不到 .89 文件「${row.rel}」：${e.message}`); }
    const src = path.join(outDir, row.rel);
    fs.mkdirSync(path.dirname(src), { recursive: true });
    fs.writeFileSync(src, content);
    return { ...row, src };
  } finally { await center.close?.(); }
}

/** 全部抓到 outDir（今天抓過、有 _清單.json 就直接用）；回資料夾（相對 ROOT）。抓不到丟錯。 */
export async function ensureAllDocs({ open = openDocCenter, outDir = liveDir(), force = false, log = () => {} } = {}) {
  const listFile = path.join(outDir, '_清單.json');
  if (!force && fs.existsSync(listFile)) return path.relative(ROOT, outDir).replace(/\\/g, '/');
  let center;
  try { center = await open(); } catch (e) { throw new Error(`抓不到 .89 文件中心：${e.message}`); }
  try {
    const list = [], bad = [];
    for (const f of docFiles(center.tree)) {
      let content;
      try { content = await center.fetchDoc(f.id); } catch (e) { bad.push(`${f.rel}：${e.message}`); continue; }
      const file = path.join(outDir, f.rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      list.push({ id: f.id, path: f.rel, chars: content.length });
    }
    if (!list.length) throw new Error(`.89 文件中心一份都沒抓到${bad.length ? `（${bad[0]}）` : ''}`);
    for (const b of bad) log(`抓不到 ${b}`);
    fs.writeFileSync(listFile, JSON.stringify(list, null, 2));
    log(`抓了 ${list.length} 份 → ${path.relative(ROOT, outDir)}；頂層資料夾：${(center.tree.children || []).map((c) => c.filename).join('、')}`);
    return path.relative(ROOT, outDir).replace(/\\/g, '/');
  } finally { await center.close?.(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  ensureAllDocs({ force: true, log: (m) => console.log(m) }).catch((e) => { console.error(e.message); process.exit(1); });
}
