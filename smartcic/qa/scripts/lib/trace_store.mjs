// 缺陷的 trace 存在這台：state/traces/<缺陷 id>/（12-30 使用者；以前 11-25～12-30 傳 GitHub Release，換 repo／帳號就拿不到）。
//
//   import { storeTrace } from './trace_store.mjs'
//   storeTrace('<trace.zip 或含 trace.zip 的資料夾，可多個用換行分隔>', '<缺陷頁 32 碼>')
//     → 回存到哪：存好＝<state>/traces/<id> 絕對路徑；找不到 trace.zip 或沒給 id＝原文照回（不寫 Notion，位置看 id 就知道）
//   node scripts/lib/trace_store.mjs <trace.zip> <缺陷 id>    手動補存，印出路徑
// 環境變數：TRACE_STORE=off 關掉（單元測試）。
// 舊的 trace（Notion「trace 資料夾」欄的 GitHub 網址／test-results 路徑）不再讀：畫面寫「舊的拿不到，重測會產生新的」。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ROOT, paths } from './paths.mjs';

const MAX = 5; // 一筆最多存 5 個 trace
// 系統裝的程式：跳過 Hermes 自帶的 tools（桌面版外掛的 PATH 會先找到 C:\Program Files\WindowsApps\NousResearchInc.HermesAgent…\tools\gh-*，
// 那裡的 exe 從套件外面執行一律存取被拒 → 11-25 辦公室按 Trace「spawnSync gh EPERM」，重開 Hermes 也沒用）。同 plugin_api.py 的 _system_node
export function systemBin(name, envPath = process.env.PATH || '') {
  const exts = process.platform === 'win32' ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean) : [''];
  for (const d of envPath.split(path.delimiter)) {
    const low = d.toLowerCase();
    if (!d || (low.includes('hermes') && low.includes('tools'))) continue;
    for (const e of exts) { const f = path.join(d, name + e.toLowerCase()); if (fs.existsSync(f) && fs.statSync(f).isFile()) return f; }
  }
  return name;
}

// 路徑 → trace.zip 清單（資料夾就往下找）
export function findTraces(text, root = ROOT, max = MAX) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
    if (/^https?:\/\//.test(raw)) continue;
    const p = path.isAbsolute(raw) ? raw : path.join(root, raw);
    if (!fs.existsSync(p)) continue;
    if (fs.statSync(p).isFile()) { if (p.endsWith('.zip')) out.push(p); continue; }
    for (const f of fs.readdirSync(p, { recursive: true }).map(String)) if (path.basename(f) === 'trace.zip') out.push(path.join(p, f));
  }
  return [...new Set(out)].slice(0, max);
}

// 12-30 使用者：不再傳 GitHub Release（換 repo／帳號就拿不到、容器裡找不到 git origin 傳不上去），也不放 Notion（太大）。
// 複製到這台的 state/traces/<缺陷 id>/<n>/trace.zip（test-results/ 7 天就清），回「trace 資料夾」欄要寫的相對路徑。
// 同一筆再存一次＝換成這次的（舊的刪掉）；缺陷結案由 scripts/jobs/prune_files.mjs 刪。發 issue 時 bug_issue 從這裡附進草稿。
export const traceHome = () => paths.state('traces');
// root：text 裡相對路徑的起點；dir：trace 存哪（單元測試換暫存資料夾）
export function storeTrace(text, bugId = '', { root = ROOT, dir: home = traceHome() } = {}) {
  if (process.env.TRACE_STORE === 'off' || process.env.NOTION_API_BASE) return text; // 單元測試（假 Notion）不存
  const id = String(bugId).replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  const files = findTraces(text, root);
  if (!files.length || !id) return text;
  const dir = path.join(home, id);
  if (files.every((f) => path.resolve(f).startsWith(path.resolve(dir) + path.sep))) return dir; // 本來就存在這裡
  const tmp = `${dir}.tmp`;
  fs.rmSync(tmp, { recursive: true, force: true });
  files.forEach((f, i) => { fs.mkdirSync(path.join(tmp, String(i + 1)), { recursive: true }); fs.copyFileSync(f, path.join(tmp, String(i + 1), 'trace.zip')); });
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(tmp, dir);
  return dir;
}

// 這筆缺陷存在這台的 trace（新到舊）；沒有回 []
export function bugTraceFiles(bugId, home = traceHome()) {
  const id = String(bugId).replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  return id ? findTraces(path.join(home, id)).sort((a, b) => traceTime(b) - traceTime(a)) : [];
}

// trace.zip 是哪個時間跑的：讀裡面第一個 *.trace 的第一個 wallTime（毫秒）；讀不到回 0。
// 只用內建 zlib 解 zip（adm-zip 只是間接相依，不保證在）
export function traceTime(file) {
  try {
    const b = fs.readFileSync(file);
    let e = b.length - 22;
    while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) return 0;
    let p = b.readUInt32LE(e + 16);
    for (let i = 0, n = b.readUInt16LE(e + 10); i < n; i++) {
      if (b.readUInt32LE(p) !== 0x02014b50) return 0;
      const method = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20);
      const nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
      const name = b.toString('utf8', p + 46, p + 46 + nl);
      p += 46 + nl + xl + cl;
      if (!name.endsWith('.trace')) continue;
      const start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28);
      const raw = b.subarray(start, start + size);
      const txt = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8', 0, 200000);
      const m = txt.match(/"wallTime":(\d+)/);
      return m ? Number(m[1]) : 0;
    }
  } catch { /* 壞檔當 0 */ }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [p, id] = process.argv.slice(2);
  if (!p || !id) { console.log('用法：node scripts/lib/trace_store.mjs <trace.zip 或資料夾> <缺陷 id>'); process.exit(2); }
  console.log(storeTrace(p, id));
}
