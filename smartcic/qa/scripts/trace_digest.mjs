// 把一支失敗測試的 trace 整理成幾行重點，附進「分類失敗」給 AI 的文字（defect_card.mjs prepare）。
// 11-25 使用者：AI 判斷失敗要看 trace，不能只看一行失敗訊息（例：篩不存在的值還是 477 筆，分不出是沒送參數、畫面沒重畫還是後端沒套用）。
// AI 不用下指令：這裡先跑 npx playwright trace（errors／actions／requests），只留重點。
//
// 用法（單獨）：node scripts/trace_digest.mjs <報告資料夾> "<失敗那一行：標題（檔案:行）>"
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const strip = (s) => String(s || '').replace(/\x1b\[[0-9;]*m/g, '');

/** 失敗那一行「標題（檔案:行）」→ { title, file, line } */
export function parseLine(line) {
  const m = String(line).match(/^(?:【[^】]*】)?\s*(.*?)（([^（）]+\.spec\.ts):(\d+)）\s*$/);
  return m ? { title: m[1].trim(), file: m[2].replace(/\\/g, '/'), line: Number(m[3]) } : null;
}

/**
 * 報告資料夾裡的 JSON 報告（最多往下 3 層）找這支測試最後一次執行的 trace.zip 絕對路徑；找不到回 ''。
 * nth：失敗清單只寫「標題（檔案:行）」，資料驅動的測試會撞名（篩選 帳號管理、滲透測試報告管理 都是「(本頁) × 不存在的值（篩選.ui.spec.ts:364）」），
 * 呼叫端照清單順序傳「這是第幾個同名的」；只算沒通過的，順序跟報告一樣
 */
export function findTrace(dir, failLine, readDir = fs.readdirSync, readFile = (p) => fs.readFileSync(p, 'utf8'), nth = 0) {
  const want = parseLine(failLine);
  if (!want || !dir) return '';
  const base = path.resolve(ROOT, dir);
  const jsons = [];
  const walk = (d, depth) => {
    let ents = [];
    try { ents = readDir(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (e.isFile?.() && e.name.endsWith('.json')) jsons.push(p);
    }
  };
  walk(base, 0);
  for (const j of jsons) {
    let rep;
    try { rep = JSON.parse(readFile(j)); } catch { continue; }
    if (!Array.isArray(rep?.suites)) continue;
    const hits = [];
    const visit = (s) => {
      for (const sp of s.specs || []) {
        const f = String(sp.file || '').replace(/\\/g, '/');
        if (sp.line !== want.line || !(f.endsWith(want.file) || want.file.endsWith(f))) continue;
        if (want.title && sp.title !== want.title && !want.title.endsWith(sp.title)) continue;
        for (const t of sp.tests || []) {
          const last = (t.results || []).at(-1);
          if (!last || ['passed', 'skipped'].includes(last.status)) continue;
          const att = last.attachments?.find((a) => a.name === 'trace' && a.path);
          hits.push(att ? (path.isAbsolute(att.path) ? att.path : path.resolve(path.dirname(j), att.path)) : '');
        }
      }
      (s.suites || []).forEach(visit);
    };
    rep.suites.forEach(visit);
    if (hits.length) return hits[Math.min(nth, hits.length - 1)];
  }
  return '';
}

// 直接用 node 跑 Playwright 的 cli.js（不經 npx／shell：trace 路徑有中文和空白，不用自己加引號）
const PW_CLI = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');
const runTrace = (args) => strip(spawnSync(process.execPath, [PW_CLI, 'trace', ...args], { cwd: ROOT, encoding: 'utf8', timeout: 60_000 }).stdout);

// 請求列表的 Name 欄會被截斷（10.11.233.89?page=1&size=30&code__icontain...），要完整網址得用 trace request <id> 再查一次
const STATIC = /\.(ttf|woff2?|js|css|png|svg|ico|jpe?g|gif|map)(\?|$)/i;
const reqLines = (txt) => strip(txt).split('\n').filter((l) => /^\s*\d+\.\s/.test(l));
const idOf = (l) => l.match(/^\s*(\d+)\./)?.[1];

/** 三段原始輸出 → 精簡文字（純函式，單元測試用）。urlOf(id)：查完整網址（第一行「GET http://…」），查不到回 '' */
export function summarize({ errors, actions, failed, lists }, urlOf = () => '') {
  const full = (l) => { const u = urlOf(idOf(l)); const st = l.match(/^\s*\d+\.\s+\w+\s+(\d{3}|ERR)/)?.[1] || ''; return u ? `${st} ${u}` : l.trim().replace(/\s{2,}/g, ' '); };
  const out = [];
  const err = strip(errors).split('\n').map((l) => l.trimEnd()).filter((l) => l.trim() && !/^\s*at /.test(l)).slice(0, 8);
  if (err.length) out.push('錯誤：', ...err.map((l) => '  ' + l.trim()));
  // 動作：拿掉 Fixture／Close／Worker／Attach 這類框架雜訊，留失敗前最後 8 個
  const acts = strip(actions).split('\n').filter((l) => /^\s*\d+\.\s/.test(l) && !/Fixture|Close context|Worker Cleanup|Attach "|Before Hooks|After Hooks|Launch browser|Create context/.test(l));
  if (acts.length) out.push('失敗前最後幾個動作：', ...acts.slice(-8).map((l) => '  ' + l.trim().replace(/\s{2,}/g, ' ')));
  // 失敗請求：同一個網址只列一次（每次進頁都打一次的 404 會重複十幾行），最多 5 個
  const seen = new Map();
  for (const l of reqLines(failed)) {
    const f = full(l);
    if (STATIC.test(f)) continue;
    const prev = seen.get(f);
    seen.set(f, { f, n: (prev?.n ?? 0) + 1 });
  }
  const bad = [...seen.values()].slice(0, 5);
  if (bad.length) out.push('回 4xx／5xx 的請求：', ...bad.map((b) => `  ${b.f}${b.n > 1 ? `（${b.n} 次）` : ''}`));
  // 帶查詢參數的 GET（篩選類失敗看送了什麼）：最後 3 個，靜態檔不算
  const q = reqLines(lists).filter((l) => /^\s*\d+\.\s+GET\b/.test(l) && /\?/.test(l) && !STATIC.test(l)).slice(-3);
  if (q.length) out.push('最後幾個帶參數的查詢：', ...q.map((l) => '  ' + full(l)));
  return out.join('\n');
}

/** 主函式：找不到 trace 或 CLI 失敗都回一行說明，不丟錯（不能因為整理 trace 讓分類卡失敗） */
export function digest(dir, failLine, deps = {}, nth = 0) {
  const find = deps.findTrace || ((d, l) => findTrace(d, l, undefined, undefined, nth));
  const exec = deps.runTrace || runTrace;
  const zip = find(dir, failLine);
  if (!zip) return '（找不到這支的 trace）';
  try {
    exec(['open', zip]);
    const urlOf = (id) => (id ? strip(exec(['request', id])).match(/^\s*[A-Z]+\s+(https?:\S+)/m)?.[1] || '' : '');
    const text = summarize({
      errors: exec(['errors']),
      actions: exec(['actions']),
      failed: exec(['requests', '--failed']),
      lists: exec(['requests', '--method', 'GET']),
    }, urlOf);
    return text || '（trace 裡沒有可整理的內容）';
  } catch (e) {
    return `（trace 讀取失敗：${String(e).slice(0, 100)}）`;
  } finally {
    try { exec(['close']); } catch { /* 清不掉不影響 */ }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(digest(process.argv[2], process.argv[3]));
}
