// 辦公室「儀表板」（/dashboard）、「一輪測試進度」（/round-progress）的資料。
// 12-01 從 hermes/plugins/qa-map/dashboard/plugin_api.py 搬來（D12：外掛後端只在 gateway 重啟時載入，共用 Hermes 重開 gateway＝其他團隊一起斷）。
// 外掛只 spawn 這支、轉送 JSON；搬家時跟舊版逐項比對過（見 office_panels.test.mjs 開頭）。
//
//   node scripts/flow/office_panels.mjs dashboard       → { health, todo, env, kanbanError }
//   node scripts/flow/office_panels.mjs round-progress  → 今天最近一輪跑到哪一步、預計幾點完成（不管誰開跑）
//
// 環境變數：QA_REPORTS_DIR／QA_STATE_DIR（round-progress 讀哪裡，見 lib/paths.mjs）。12-02：員工欄位（/office、儀表板的 staff）拿掉——沒有員工了。
import { spawnSync } from 'node:child_process';
import { failSummary } from '../lib/fail_reason.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cached, withStale, kanbanCards } from './office_view.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

const nowSec = () => Date.now() / 1000;

// Python 的 str(x)：None→None、True→True（f-string 裡也是）
const pyStr = (x) => (x === null || x === undefined ? 'None' : x === true ? 'True' : x === false ? 'False' : String(x));

// ---- 共用資料 ----
function data(...args) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'office', 'dashboard_data.mjs'), ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 90_000, maxBuffer: 1 << 26 });
  try { const o = JSON.parse(String(r.stdout || '').trim().split('\n').pop()); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch { /* 下面回錯 */ }
  return { error: failSummary(`${r.stdout || ''}\n${r.stderr || ''}`) };
}
// 看板：hermes kanban list 一次要 ~8 秒，跟工單進度共用 20 秒快取；讀不到回 { error, cards: [] }
function kanban() {
  try { return { cards: cached('kanban', 20, kanbanCards) }; } catch (e) { return { error: e.message, cards: [] }; }
}
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

// ---- 儀表板 ----
export async function dashboard() {
  const res = data('dashboard');
  const kb = kanban();
  if (res.error && !('map' in res)) return { error: `儀表板資料讀不到：${res.error}` };
  const m = isObj(res.map) ? res.map : {};
  const known = isObj(res.known) ? res.known : {};
  const scope = (m.round || {}).scope;
  const pick = (b, ks) => Object.fromEntries(ks.map((k) => [k, b[k] ?? null]));
  const health = {
    round: m.round ?? null, prev: m.prev ?? null,
    // 趨勢：同範圍的輪次，由舊到新，最多 10 輪
    trend: [...(m.rounds || []).filter((r) => r.scope === scope)].reverse().slice(-10),
    byGroup: Object.fromEntries(['human', 'auto', 'skip'].map((g) => [g, (m.items || []).filter((x) => x.group === g).length])),
    // cells：一格一頁，state＝still 已知錯還在／fail 最後一次沒過／pass 最後一次通過／fixed 以前的錯修好了／none 還沒測過；test＝最後一次測試 { verdict, at }
    modules: (known.modules || []).map((x) => ({ module: x.module, still: x.still, fixed: x.fixed, pass: x.pass ?? 0, fail: x.fail ?? 0, cells: (x.cells || []).map((c) => ({ page: c.page ?? null, state: c.state ?? null, test: c.test ?? null })) })),
    known: (known.list || []).map((b) => pick(b, ['url', 'module', 'page', 'title', 'status', 'last', 'lastDate'])).slice(0, 80),
    knownDate: known.lastDate ?? null,
    testedAt: known.testedAt ?? null,
    error: m.error || known.error || null,
  };
  const qs = Array.isArray(res.questions) ? res.questions : [];
  const bugs = Array.isArray(res.bugs) ? res.bugs : [];
  const todo = {
    // 問題卡只算問使用者的（問開發的不是你要回的）
    questions: qs.filter((q) => q.who === '使用者').map((q) => ({ id: q.id, url: q.url, module: q.module, page: q.page, question: q.question })),
    questionsToDev: qs.filter((q) => q.who !== '使用者').length,
    // 狀態是多選（11-12）
    toCheck: bugs.filter((b) => (b.statuses?.length ? b.statuses : pyStr(b.status || '').split('、')).includes('待核對'))
      .map((b) => ({ url: b.url, module: b.module, page: b.page, name: String(b.name).split('_').pop() })),
    error: (isObj(res.questions) ? res.questions.error : null) || (isObj(res.bugs) ? res.bugs.error : null) || null,
  };
  return { health, todo, env: isObj(res.env) ? res.env : {}, kanbanError: kb.error ?? null };
}

// ---- 一輪測試進度 ----
// 讀 run_round 留在 reports/<今天>/round* 的檔案推出跑到哪一步。代號、名稱、開始的記號檔、這步沒有實際進度時的預估分鐘
export const ROUND_STEPS = [
  ['0.5', '種子資料', '0.5_種子_系統設定.log', 2],
  ['1E', '開跑前準備', '1E_準備.log', 2],
  ['1E', '探索即測試', '1E_探索即測試.log', 50],
  ['3', '專門測試', '3_專門測試.log', 3],
  ['3b', '業務流程', '3b_業務流程.log', 30],
];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (sec) => { const d = new Date(sec * 1000); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// ps1 版 run_round 的 *> 寫成 UTF-16LE，Node 版是 UTF-8
function readLog(f) {
  const b = fs.readFileSync(f);
  if ((b[0] === 0xff && b[1] === 0xfe) || (b.length > 1 && b[1] === 0)) return b.toString('utf16le').replace(/^﻿/, '');
  return b.toString('utf8');
}

/** 「這步第一次看到」的時間：舊版放在外掛程序記憶體裡，這支是一次性程序 → 存檔（state/cache/round_first_seen.json） */
function firstSeen(key, t) {
  const f = paths.cache('round_first_seen.json');
  let m = {};
  try { m = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* 沒有 */ }
  if (m[key] == null) {
    m = Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith(key.split('|')[0]))); // 只留今天的
    m[key] = t;
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(m)); } catch { /* 寫不了就每次重算 */ }
  }
  return m[key];
}

export function roundProgress({ now = nowSec() } = {}) {
  const day = ymd(new Date(now * 1000));
  // 指定模組的輪次寫在 round-<模組>_<時分秒>：看最近動過的那個
  const base = paths.reports(day);
  let dirs = [];
  try { dirs = fs.readdirSync(base, { withFileTypes: true }).filter((x) => x.isDirectory() && x.name.startsWith('round')).map((x) => path.join(base, x.name)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs); } catch { /* 今天沒資料夾 */ }
  const d = dirs[0] || path.join(base, 'round');
  if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) return { none: `今天還沒開跑（reports/${day}/round 不存在）` };
  const mtime = Object.fromEntries(fs.readdirSync(d).map((n) => [n, fs.statSync(path.join(d, n)).mtimeMs / 1000]));
  const start = mtime[ROUND_STEPS[0][2]];
  if (start == null) return { none: '今天這輪還沒開始種子資料' };
  // 同一天可能跑過好幾輪：比這輪種子還舊的檔是上一輪留下的
  const fresh = (n) => (mtime[n] || 0) >= start - 5;
  let last = 0;
  ROUND_STEPS.forEach((s, i) => { if (fresh(s[2])) last = i; });
  // 覆蓋率檔要比業務流程 log 新才算做完：補跑業務流程時，舊的覆蓋率檔會被誤判成做完
  const flowDone = fresh('3b_資產管理API覆蓋率.md') && (mtime['3b_資產管理API覆蓋率.md'] || 0) >= (mtime[ROUND_STEPS[4][2]] || 0) - 5;
  const steps = ROUND_STEPS.map(([id, name, log], i) => ({ id, name, state: i < last || (i === ROUND_STEPS.length - 1 && flowDone) ? (fresh(log) ? 'done' : 'skip') : i === last ? 'doing' : 'todo' }));

  // 探索即測試：explore.mjs 每 20 秒寫的即時進度
  let explore = [], lastPage = null;
  const live = paths.state('materials', day, '即時進度.md');
  if (fresh(ROUND_STEPS[2][2]) && fs.existsSync(live) && fs.statSync(live).mtimeMs / 1000 >= start - 5) {
    const text = fs.readFileSync(live, 'utf8');
    const mods = [...text.matchAll(/■ ([^\n（]+)（\w+）\s*\n\s*唯讀[^\d\n]*(\d+)\/(\d+)\s*\n\s*點進去送出[^\d\n]*(\d+)\/(\d+)/g)]
      .map((x) => ({ name: x[1].trim(), done: Number(x[2]) + Number(x[4]), total: Number(x[3]) + Number(x[5]) }));
    explore = mods.filter((x) => x.done > 0);
    if (!explore.length) explore = mods.slice(0, 1);
    lastPage = text.match(/最後做完：(.+)/)?.[1].trim() ?? null;
    steps[2].done = explore.reduce((a, x) => a + x.done, 0);
    steps[2].total = explore.reduce((a, x) => a + x.total, 0);
  }

  // 專門測試、業務流程：跑完看 results.json，跑到一半數 list reporter 的 ok／x
  for (const i of [3, 4]) {
    const log = ROUND_STEPS[i][2];
    if (!fresh(log)) continue;
    const s = steps[i];
    const rj = path.join(d, log.slice(0, -4), 'results.json');
    if (s.state !== 'doing' && fs.existsSync(rj) && fs.statSync(rj).mtimeMs / 1000 >= start - 5) {
      const st = JSON.parse(fs.readFileSync(rj, 'utf8').replace(/^﻿/, '')).stats;
      const n = st.expected + st.unexpected + st.flaky + st.skipped;
      Object.assign(s, { pass: st.expected + st.flaky, fail: st.unexpected, done: n, total: n });
      if (st.flaky) s.note = `不穩 ${st.flaky}`;
    } else {
      const text = readLog(path.join(d, log));
      const p = (text.match(/^\s*(?:ok|✓)\s+\d+ \[/gm) || []).length;
      const f = (text.match(/^\s*(?:x|✘)\s+\d+ \[/gm) || []).length;
      const tot = text.match(/Running (\d+) tests?/);
      Object.assign(s, { pass: p, fail: f, done: p + f, total: tot ? Number(tot[1]) : null });
    }
  }

  // 預計完成：目前這步照實際速度推，後面的步驟用預估分鐘
  let eta = null;
  if (!flowDone) {
    let since = firstSeen(`${day}|${start}|${last}`, now);
    if (last === 2) since = Math.min(since, mtime[ROUND_STEPS[1][2]] ?? since); // 探索的開始時間用準備 log 最後寫入的時間
    const cur = steps[last], elapsed = now - since;
    let remain = Math.max(60, ROUND_STEPS[last][3] * 60 - elapsed);
    if (cur.done && cur.total && elapsed > 120) remain = (cur.total - cur.done) * elapsed / cur.done;
    eta = now + remain + ROUND_STEPS.slice(last + 1).reduce((a, s) => a + s[3], 0) * 60;
  }
  const t = new Date(now * 1000);
  return { dir: paths.rel(paths.reports(day, 'round')), startedAt: hm(start), updatedAt: `${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}`, eta: eta ? hm(eta) : null, steps, explore, lastPage };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cmd = process.argv[2];
  try {
    if (cmd === 'dashboard') console.log(JSON.stringify(withStale(await dashboard())));
    else if (cmd === 'round-progress') console.log(JSON.stringify(withStale(roundProgress())));
    else { console.log(JSON.stringify({ error: '用法：node scripts/flow/office_panels.mjs dashboard|round-progress' })); process.exitCode = 2; }
  } catch (e) { console.log(JSON.stringify({ error: e.message })); process.exitCode = 1; }
}
