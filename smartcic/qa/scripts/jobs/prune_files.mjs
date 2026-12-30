// 每天清一次測試留下的檔（12-30 使用者：test-results/ 從沒清過，本機 14 GB；保留 7 天）：
//   test-results/ 底下超過 7 天沒動的（每次執行一個資料夾：<日期>/、card_manual_*/；_ 開頭的是進行中的 MCP，不碰）
//   state/traces/<缺陷 id>/：總表那筆「結案」「不是缺陷」「待優化」或已經刪掉 → 刪（讀不到 Notion 就這次不刪）
//   state/trace_cache/：以前從 GitHub 抓舊 trace 的快取，已經不用，整個刪
//
//   node scripts/jobs/prune_files.mjs            清（job_closer 每 5 分叫，20 小時內清過就跳過）
//   node scripts/jobs/prune_files.mjs --now      不管上次什麼時候，現在清
//   node scripts/jobs/prune_files.mjs --dry-run  只印會刪什麼
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, paths } from '../lib/paths.mjs';
import { traceHome } from '../lib/trace_store.mjs';

export const KEEP_DAYS = 7;
const DAY = 86_400_000;
// 不會再修的：trace 沒用了（待優化：可以更好但不算缺陷，12-30 使用者照建議一起刪）
const DONE = /結案|不是缺陷|待優化/;

/** dir 底下超過 days 天沒動的項目（_ 開頭不算） */
export function oldEntries(dir, { days = KEEP_DAYS, now = Date.now() } = {}) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return []; }
  return names.filter((n) => !n.startsWith('_')).map((n) => path.join(dir, n))
    .filter((p) => { try { return now - fs.statSync(p).mtimeMs > days * DAY; } catch { return false; } });
}

/** state/traces 底下要刪的：pages＝{ 32 碼 id: 狀態陣列 }（總表全部）；不在表上或不會再修 → 刪 */
export function closedTraceDirs(home, pages) {
  let names = [];
  try { names = fs.readdirSync(home); } catch { return []; }
  return names.filter((n) => /^[0-9a-f]{32}$/.test(n) && (!pages[n] || pages[n].some((s) => DONE.test(s))))
    .map((n) => path.join(home, n));
}

/** 總表全部：{ 32 碼 id: 狀態陣列 } */
async function bugStatuses() {
  const { createRequire } = await import('node:module');
  createRequire(import.meta.url)('../lib/env.cjs').loadEnv();
  const { notionDb } = await import('../lib/notion_dbs.mjs');
  const db = await notionDb('BUG_TRACKER_DB');
  const H = { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' };
  const out = {};
  let cursor;
  do {
    const r = await fetch(`https://api.notion.com/v1/databases/${db}/query`, { method: 'POST', headers: H, body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.message || `Notion ${r.status}`);
    for (const p of j.results) out[p.id.replace(/-/g, '')] = (p.properties.狀態?.multi_select || []).map((o) => o.name);
    cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  return out;
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  const stampFile = paths.state('prune_files.last');
  const last = Number(fs.existsSync(stampFile) ? fs.readFileSync(stampFile, 'utf8') : 0);
  if (!process.argv.includes('--now') && !dry && Date.now() - last < 20 * 3_600_000) return;
  const cache = paths.state('trace_cache');
  const gone = [...oldEntries(path.join(ROOT, 'test-results')), ...(fs.existsSync(cache) ? [cache] : [])];
  try { gone.push(...closedTraceDirs(traceHome(), await bugStatuses())); }
  catch (e) { console.log(`[prune_files] 讀不到 Notion 總表，這次不清缺陷的 trace：${e.message}`); }
  const stuck = [];
  for (const p of gone) {
    if (dry) { console.log(`會刪 ${path.relative(ROOT, p)}`); continue; }
    // 測試有時用 root 跑（docker exec 預設），排程是 hermes：刪不掉的記下來、跳過，不擋別的（12-30：一個 EACCES 整支停、每 5 分重試）
    try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { stuck.push(`${path.relative(ROOT, p)}（${e.code || e.message}）`); }
  }
  if (stuck.length) console.log(`[prune_files] ${stuck.length} 個刪不掉（多半是 root 建的檔，排程沒權限）：${stuck.slice(0, 5).join('、')}${stuck.length > 5 ? '…' : ''}`);
  if (!dry) { fs.mkdirSync(path.dirname(stampFile), { recursive: true }); fs.writeFileSync(stampFile, String(Date.now())); }
  if (gone.length) console.log(`[prune_files] ${dry ? '會刪' : '刪了'} ${gone.length - stuck.length} 個`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => { console.error(`[prune_files] ${e.message}`); process.exit(1); });
