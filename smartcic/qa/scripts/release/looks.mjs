// 辦公室「更版」頁的卡片（12-29）：issue、改到的頁，AI 看過的結果、兩張截圖、開始看、人確認。都只動本機檔案，不寫 Notion、不動 GitHub。
//   node scripts/release/looks.mjs list                    { items: 看板 Done 的 issue, pages: { 網址: 看過的頁 } }，都帶最近一次的結果
//   node scripts/release/looks.mjs shots --t=742              { 原本, 現在 }（data URL；沒有就空字串）
//   node scripts/release/looks.mjs start --t=742,/gcb/#/CPE   背景開始看（一次一批，同時 3 張；上一批還在跑就不開）
//   node scripts/release/looks.mjs confirm --t=742 --ok=yes|no 人看過圖：AI 對／不對（重看會清掉）
//   （內部）run --t=742,740
// t：純數字＝issue；/<模組>/#/<頁>＝改到的頁
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { holder, tryLock } from '../lib/file_lock.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { keyOf } from '../explore/ai_change.mjs';
import { DONE, readJson, testOf, watchFile } from '../github/issue_watch.mjs';

const LOCK = 'issue-look', AT_ONCE = 3;
const isIssue = (t) => /^\d+$/.test(t);
const dirOf = (t) => (isIssue(t) ? paths.reports('issue', String(t)) : paths.reports('change', keyOf(t)));
const resultFile = (n) => path.join(dirOf(n), '結果.json');
const write = (n, r) => { fs.mkdirSync(dirOf(n), { recursive: true }); fs.writeFileSync(resultFile(n), JSON.stringify(r, null, 1)); };

/** 正在跑的那一批裡，哪幾張還沒好（結果比開始時間新＝好了） */
export function stillRunning(held, resultAt) {
  if (!held) return [];
  return String(held.purpose || '').split(',').filter(Boolean).filter((n) => !((resultAt(n) || '') > held.since));
}

export function list() {
  const w = readJson(watchFile(), {}), held = holder(LOCK);
  const running = stillRunning(held, (n) => readJson(resultFile(n), {}).at);
  const show = (r) => (r ? { 答案: r.答案, 看到: r.看到, 步驟: r.步驟 || [], 其他: r.其他 || [], changed: r.changed || [], at: r.at, 版本: r.版本 || '', 模組: String(r.page || '').split('/')[1] || '', 確認: r.確認 || '', 有圖: !!r.截圖 } : {});
  // 一張 issue 對兩筆缺陷時看板追蹤各一列；這裡是一張 issue 一張卡（AI 照 issue 看、結果也照 issue 存），同號只留第一列
  // （12-30 使用者：#742、#740 各出現好幾次——同號當 React key，畫面每次更新就多疊一張）
  const seen = new Set();
  // 有重現測試的交給 Issue 重測跑（12-30 使用者：驗證只留一條）；這裡只放沒有重現測試、要 AI 去 .89 看畫面的
  const items = (w.items || []).filter((x) => x.board === DONE && !testOf(x.bug || {}) && !seen.has(x.number) && seen.add(x.number)).map((x) => {
    const r = readJson(resultFile(x.number), null);
    return { n: x.number, 標題: x.issueTitle || x.bug?.標題 || '', url: `https://github.com/${w.repo}/issues/${x.number}`, t: String(x.number), 在跑: running.includes(String(x.number)),
      ...show(r) };
  });
  const pages = Object.fromEntries((fs.existsSync(paths.reports('change')) ? fs.readdirSync(paths.reports('change')) : []).map((d) => readJson(path.join(paths.reports('change'), d, '結果.json'), null)).filter((r) => r?.page).map((r) => [r.page, show(r)]));
  for (const t of running.filter((x) => !isIssue(x))) pages[t] = { ...pages[t], 在跑: true };
  return { ok: true, items, pages, busy: !!held, 更新: w.updated || '' };
}

function shots(n) {
  const url = (f) => (f && fs.existsSync(path.join(dirOf(n), f)) ? `data:image/png;base64,${fs.readFileSync(path.join(dirOf(n), f)).toString('base64')}` : '');
  return { ok: true, 原本: url('original-1.png'), 現在: url(path.basename(readJson(resultFile(n), {}).截圖 || '')) };
}

function start(ns) {
  if (holder(LOCK)) return { ok: false, error: '上一批還在看，等它好再按' };
  const log = fs.openSync(paths.state('issue_look.log'), 'a');
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 'run', `--t=${ns.join(',')}`], { cwd: ROOT, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  tryLock(LOCK, { pid: p.pid, purpose: ns.join(',') }); // 鎖跟著那個程序：它結束就自動放
  p.unref(); fs.closeSync(log);
  return { ok: true, started: ns.length };
}

async function run(ns) {
  const queue = [...ns];
  const one = (n) => new Promise((done) => {
    let last = '';
    const p = spawn(process.execPath, [paths.root('scripts', 'explore', isIssue(n) ? 'ai_issue.mjs' : 'ai_change.mjs'), isIssue(n) ? `--issue=${n}` : `--page=${n}`], { cwd: ROOT, windowsHide: true, stdio: ['ignore', 'inherit', 'pipe'] });
    p.stderr.on('data', (d) => { process.stderr.write(d); last = String(d).trim().split('\n').pop() || last; });
    p.on('close', (code) => { if (code) write(n, { ...(isIssue(n) ? { number: Number(n) } : { page: n }), 答案: '沒看成', 看到: last.replace(/^沒看成：/, '') || `結束碼 ${code}`, at: new Date().toISOString() }); done(); });
  });
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (queue.length) await one(queue.shift()); }));
}

function confirm(n, ok) {
  const r = readJson(resultFile(n), null);
  if (!r) return { ok: false, error: `${n} 還沒有結果` };
  write(n, { ...r, 確認: ok ? '對' : '不對', 確認時間: new Date().toISOString() });
  return { ok: true };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  loadEnv();
  const cmd = process.argv[2], arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
  const ns = arg('t').split(',').filter((x) => /^(\d+|\/\w+\/#\/[\w/-]+)$/.test(x));
  if (cmd !== 'list' && !ns.length) console.log(JSON.stringify({ ok: false, error: '要給 --t=<issue 號碼或頁面>' }));
  else if (cmd === 'run') await run(ns);
  else console.log(JSON.stringify(cmd === 'list' ? list() : cmd === 'shots' ? shots(ns[0]) : cmd === 'start' ? start(ns) : cmd === 'confirm' ? confirm(ns[0], arg('ok') === 'yes') : { ok: false, error: `不認得 ${cmd}` }));
}
