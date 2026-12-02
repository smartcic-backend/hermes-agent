// 缺陷的 trace 存到 GitHub（11-25 使用者：test-results/ 每跑一次就清空、本機路徑換電腦就打不開 → 上傳 GitHub）。
// 放在 repo 的 Release「traces」當附件（不進 git 歷史、網址不會過期；私人 repo 要登入 GitHub 才下載得到）。
//
//   import { storeTrace } from './trace_store.mjs'
//   storeTrace('<trace.zip 或含 trace.zip 的資料夾，可多個用換行分隔>', '<缺陷頁 32 碼，可空>')
//     → 回「trace 資料夾」欄要寫的文字：上傳成功＝每個一行 GitHub 下載網址；本機找不到 trace.zip＝原文照回（不上傳）；
//       上傳失敗＝原文＋「（上傳 GitHub 失敗：…）」
//   node scripts/trace_store.mjs <路徑> [缺陷 id]    手動補傳，印出網址
// 環境變數：TRACE_STORE=off 關掉（單元測試）；TRACE_REPO 換 repo（預設 git remote origin）；GH_BIN 換 gh。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAG = 'traces';
const MAX = 5; // 一筆最多傳 5 個 trace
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
const gh = (...a) => spawnSync(process.env.GH_BIN || systemBin('gh'), a, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 300000 });

function repo() {
  if (process.env.TRACE_REPO) return process.env.TRACE_REPO;
  const u = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).stdout.trim();
  return (u.match(/github\.com[/:]([^/]+\/[^/.]+)/) || [])[1] || '';
}

// 路徑 → trace.zip 清單（資料夾就往下找）
export function findTraces(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
    if (/^https?:\/\//.test(raw)) continue;
    const p = path.isAbsolute(raw) ? raw : path.join(ROOT, raw);
    if (!fs.existsSync(p)) continue;
    if (fs.statSync(p).isFile()) { if (p.endsWith('.zip')) out.push(p); continue; }
    for (const f of fs.readdirSync(p, { recursive: true }).map(String)) if (path.basename(f) === 'trace.zip') out.push(path.join(p, f));
  }
  return [...new Set(out)].slice(0, MAX);
}

export function storeTrace(text, bugId = '') {
  if (process.env.TRACE_STORE === 'off' || process.env.NOTION_API_BASE) return text; // 單元測試（假 Notion）不上傳
  const files = findTraces(text);
  if (!files.length) return text;
  const r = repo();
  if (!r) return `${text}（上傳 GitHub 失敗：找不到 repo）`;
  if (gh('release', 'view', TAG, '-R', r).status) {
    const c = gh('release', 'create', TAG, '-R', r, '--title', '缺陷 trace', '--notes', '缺陷的 Playwright trace（scripts/trace_store.mjs 上傳）。下載後拖進 https://trace.playwright.dev 或 npx playwright show-trace 開。');
    if (c.status) return `${text}（上傳 GitHub 失敗：${(c.stderr || '').trim().split('\n').pop()}）`;
  }
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  const urls = [];
  for (const [i, f] of files.entries()) {
    const name = `${(bugId || 'bug').replace(/-/g, '')}_${stamp}_${i + 1}.zip`;
    // 每個都叫 trace.zip，同名會互蓋 → 先複製成唯一檔名再傳
    const tmp = path.join(os.tmpdir(), name);
    fs.copyFileSync(f, tmp);
    const up = gh('release', 'upload', TAG, tmp, '-R', r, '--clobber');
    fs.rmSync(tmp, { force: true });
    if (up.status) return `${text}（上傳 GitHub 失敗：${(up.stderr || '').trim().split('\n').pop()}）`;
    urls.push(`https://github.com/${r}/releases/download/${TAG}/${name}`);
  }
  return urls.join('\n');
}

// GitHub 上的 trace 抓回本機快取（state/trace_cache/），給辦公室「Trace」按鈕直接用 Trace Viewer 開（11-25 使用者：要跟以前一樣按了就開）。
// 私人 repo 瀏覽器只能下載，所以用 gh（已登入）抓；已經抓過的不重抓。回本機檔案路徑陣列。
export function fetchTraces(text) {
  const urls = String(text || '').match(/https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/releases\/download\/[^/\s]+\/[^\s]+\.zip/g) || [];
  const dir = path.join(ROOT, 'state', 'trace_cache');
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const u of urls.slice(0, MAX)) {
    const [, r, tag, name] = u.match(/github\.com\/([^/]+\/[^/]+)\/releases\/download\/([^/]+)\/(.+)$/);
    const f = path.join(dir, decodeURIComponent(name));
    if (!fs.existsSync(f)) {
      const d = gh('release', 'download', tag, '-R', r, '-p', decodeURIComponent(name), '-D', dir, '--clobber');
      // gh 根本沒跑起來（存取被拒等）時 status 是 null，要看 error；抓完也要確認檔案真的在
      if (d.error || d.status !== 0 || !fs.existsSync(f))
        throw new Error(`從 GitHub 抓 trace 失敗：${d.error ? d.error.message : (d.stderr || '').trim().split('\n').pop() || '抓完找不到檔案'}`);
    }
    out.push(f);
  }
  return out;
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

// 辦公室 Trace 按鈕只開最新的那個（11-25 使用者：一筆缺陷 5 個 trace 一次開 5 個視窗，要開最新的）
export function newestTrace(files) {
  return [...files].sort((a, b) => traceTime(b) - traceTime(a))[0];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv[2] === 'fetch') {
    // 全部抓回快取（才比得出哪個最新），只回最新那個給畫面開；total 是這筆共幾個
    try { const all = fetchTraces(process.argv.slice(3).join('\n')); console.log(JSON.stringify({ ok: true, files: all.length ? [newestTrace(all)] : [], total: all.length })); } catch (e) { console.log(JSON.stringify({ error: e.message })); }
    process.exit(0);
  }
  const [p, id] = process.argv.slice(2);
  if (!p) { console.log('用法：node scripts/trace_store.mjs <trace.zip 或資料夾> [缺陷 id]'); process.exit(2); }
  console.log(storeTrace(p, id));
}
