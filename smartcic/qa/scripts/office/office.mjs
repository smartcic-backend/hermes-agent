// 辦公室後端的邏輯（12-03：從 plugin_api.py 搬來）。plugin_api.py 只剩白名單轉送：改這裡馬上生效，不用重開 gateway。
// 每個指令印一行 JSON（最後一行），格式跟搬過來之前 plugin_api.py 回的一樣（ui.js 不用改解析）。
//
//   node scripts/office/office.mjs catalog
//   node scripts/office/office.mjs write-image            （stdin：{"name","b64"}）
//   node scripts/office/office.mjs issue-adopt --n=123
//   node scripts/office/office.mjs issue-link --n=123 --bug=<缺陷 id>
//   node scripts/office/office.mjs bug-detail --id=<缺陷 id>
//   node scripts/office/office.mjs bug-traces --id=<缺陷 id>   → { traces: [...] }，plugin_api 再交付（開視窗／下載）
//   node scripts/office/office.mjs flow-log --id=<工單 id>
//   node scripts/office/office.mjs recent-jobs
//   node scripts/office/office.mjs env-target [--url=...]
//   node scripts/office/office.mjs env-cred [--user=... --password=...]
//   node scripts/office/office.mjs health
//   node scripts/office/office.mjs ready [--modules=資產管理|弱點管理]
//   node scripts/office/office.mjs nav-status | nav-refresh    .89 選單上次讀的結果／馬上重讀（背景）
import { spawn, spawnSync } from 'node:child_process';
import { hms } from '../lib/clock.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { catalog } from '../flow/catalog.mjs';
import { tail, flowLogs, cached, withStale, jobsChangedAt } from '../flow/office_view.mjs';
import { flowPath } from '../flow/flow_dir.mjs';
import { hermesBin, qaProfileEnvPath } from '../lib/hermes_paths.mjs';
import { 模組代碼表 } from '../lib/modules.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { 讀快照, 環境名, 主機 } from '../lib/live_menu.mjs';
import { loadEnv } from '../lib/env.mjs';
import { AI_LAST_CALL } from '../flow/ask_ai.mjs';
import { pendingDecisions } from '../jobs/pending_decisions.mjs';

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

// 跑專案腳本：回 { code, out, err }（out 已 trim）
export function run(script, args = [], timeout = 60_000, input) {
  const r = spawnSync(process.execPath, [path.join(ROOT, script), ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout, input });
  return { code: r.status ?? 1, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
// 跑會印 JSON 的腳本：最後一行 JSON；不是物件 → { error }
export function runJson(script, args, timeout) {
  const { code, out, err } = run(script, args, timeout);
  let r = null;
  try { r = JSON.parse(out.split('\n').at(-1)); } catch { /* 不是 JSON */ }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { error: (err || out || `結束碼 ${code}`).slice(-300) };
  if (r.ok === false && !r.error) r.error = '失敗';
  return r;
}

export const webMode = (env = process.env) => String(env.QA_OPEN_MODE || '').trim().toLowerCase() === 'web';

// ---- 機密／設定檔（B，12-03）----
// 讀：plugin_api／qa-cron.sh 已經照 server.env → <qa>/.env → qa profile .env 的順序放進環境變數（後面蓋前面），這裡直接讀 process.env。
// 寫：Linux 寫 qa profile 的 .env（經 hermes -p qa config set，格式、權限照 Hermes）；Windows 寫 <qa>/.env。
export function envWriteTarget(env = process.env, platform = process.platform) {
  return qaProfileEnvPath(env, platform) || path.join(ROOT, '.env');
}
export function putEnvFile(file, pairs) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { /* 沒有就新建 */ }
  for (const [k, v] of Object.entries(pairs)) {
    const re = new RegExp(`^(export\\s+)?${k}=.*$`, 'm');
    text = re.test(text) ? text.replace(re, () => `${k}=${v}`) : `${text.replace(/\n*$/, '')}${text ? '\n' : ''}${k}=${v}\n`;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { encoding: 'utf8', mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch { /* Windows */ }
}
export function putEnv(pairs, { env = process.env, platform = process.platform, hermes = hermesBin() } = {}) {
  const prof = qaProfileEnvPath(env, platform);
  if (!prof) return putEnvFile(path.join(ROOT, '.env'), pairs);
  const profile = env.QA_PROFILE || 'qa';
  for (const [k, v] of Object.entries(pairs)) {
    const r = spawnSync(hermes, ['-p', profile, 'config', 'set', k, v], { encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    // hermes 叫不到（測試、或 PATH 上沒有）→ 直接寫檔，格式一樣是 KEY=VALUE
    if (r.error || r.status) putEnvFile(prof, { [k]: v });
  }
}

const locked = () => (runJson('scripts/jobs/env_lock.mjs', ['status', '--json'], 20_000).locks || []).length > 0;
const TARGET_RE = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?\/?$/;

export function envTarget({ url } = {}, deps = {}) {
  const env = deps.env || process.env;
  if (!url) return { url: env.TEST_BASE_URL || '' };
  url = url.trim();
  if (!/^https?:\/\//.test(url)) url = `http://${url}`;
  if (!TARGET_RE.test(url)) return { error: '網址格式不對，例：10.11.233.90 或 http://10.11.233.90/' };
  if (!url.endsWith('/')) url += '/';
  if ((deps.locked || locked)()) return { error: '有測試拿著環境鎖在跑，跑完再改' };
  (deps.putEnv || putEnv)({ TEST_BASE_URL: url });
  return { url };
}

export function envCred({ user, password } = {}, deps = {}) {
  const env = deps.env || process.env;
  if (!user && !password) return { user: env.TEST_USERNAME || '', hasPassword: !!env.TEST_PASSWORD };
  user = String(user || '').trim(); password = String(password || '').trim();
  if (!user) return { error: '帳號不能空白' };
  if (/[\r\n]/.test(user + password)) return { error: '帳密不能有換行' };
  if ((deps.locked || locked)()) return { error: '有測試拿著環境鎖在跑，跑完再改' };
  (deps.putEnv || putEnv)({ TEST_USERNAME: user, ...(password ? { TEST_PASSWORD: password } : {}) }); // 密碼留空＝不改
  return { user, hasPassword: true };
}

// ---- 寫測試貼圖：存 state/write_images/<id>.<ext>，回 id ----
export function writeImage({ name = '', b64 = '' } = {}, dir = paths.state('write_images')) {
  let data;
  try {
    const s = String(b64).split(',').at(-1);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error('bad');
    data = Buffer.from(s, 'base64');
  } catch { return { error: '圖片內容不對' }; }
  if (!data.length || data.length > 5 * 1024 * 1024) return { error: '圖片要小於 5MB' };
  const png = data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (!png && !jpg) return { error: '只收 PNG／JPG' };
  const id = `${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}.${jpg ? 'jpg' : (/\.jpe?g$/i.test(name) ? 'jpg' : 'png')}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, id), data);
  return { id };
}

// ---- 缺陷 ----
export function issueAdopt(n) {
  if (!/^\d+$/.test(String(n || ''))) return { error: 'issue 號碼不對' };
  const r = runJson('scripts/notion/bug_tracker.mjs', ['from-issue', `--issue=${n}`, '--json'], 90_000);
  if (r.ok || r.exists) run('scripts/github/issue_watch.mjs', [], 120_000);
  if (r.exists) r.error = `已經有缺陷連到 #${n}：${r.title}`;
  return r;
}

// 人選了「這張 issue 就是這筆缺陷」→ 記號碼、馬上重讀看板
export function issueLink(n, id) {
  const r = runJson('scripts/notion/bug_tracker.mjs', ['link-issue', `--issue=${n}`, `--id=${id}`, '--json'], 60_000);
  if (r.ok) run('scripts/github/issue_watch.mjs', [], 120_000);
  return r;
}

const absOf = (t) => (path.isAbsolute(t) ? t : path.join(ROOT, t));
export function bugDetail(id) {
  const r = runJson('scripts/jobs/todo_actions.mjs', ['bug', `--id=${id}`], 60_000);
  const t = String(r.trace || '').trim();
  if (t && !r.error) r.traceUri = !/^https?:/.test(t) && fs.existsSync(absOf(t)) ? pathToFileURL(absOf(t)).href : '';
  return r;
}

export function bugTraces(id) {
  const d = bugDetail(id);
  const t = String(d.trace || '').trim();
  if (!t) return { error: d.error || '這筆缺陷沒記 trace' };
  // 11-25 起 trace 存 GitHub Release：先用 gh 抓回 state/trace_cache/ 再開（私人 repo 瀏覽器只能下載）
  if (/^https?:/.test(t)) {
    const r = runJson('scripts/github/trace_store.mjs', ['fetch', t], 300_000);
    if (r.error || !(r.files || []).length) return { error: r.error || 'GitHub 上找不到這筆的 trace' };
    return { traces: r.files };
  }
  const p = absOf(t);
  let traces = [];
  try {
    if (fs.statSync(p).isFile()) traces = [p];
    else {
      const all = [];
      const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const x = path.join(d, e.name); if (e.isDirectory()) walk(x); else if (e.name === 'trace.zip') all.push(x); } };
      walk(p);
      traces = all.sort().slice(0, 5);
    }
  } catch { /* 不在這台 */ }
  if (!traces.length) return { error: `trace 已經不在這台機器上（${t}）；按「再測一次」會產生新的` };
  return { traces };
}

// ---- 進行中工單的 log：最新的輸出檔最後 60 行 ----
export function flowLog(id) {
  const files = flowLogs(id);
  if (!files.length) return { error: '這張工單沒有流程 log（不是固定流程，或還沒開始）' };
  const f = files[0];
  return { lines: [`── ${path.basename(f)}（${hms(fs.statSync(f).mtimeMs)} 更新）`, ...tail(f, 12000).slice(-60)], file: path.basename(f) };
}

// ---- 最近工單（儀表板）：清單快取 30 秒；固定流程本機 status.json 每次都蓋上去（跑完馬上看到「完成」）----
export function recentRows(jobs) {
  return jobs.map((j) => {
    const res = j.結果 || '';
    // 結果的換行會被看板壓成空白：「新失敗 1. P16…」的 1 是編號，不是失敗數（12-29：3 條寫成 4）
    const sum = (re) => [...res.matchAll(re)].reduce((a, m) => a + Number(m[1]), 0);
    const mods = j.模組 || [];
    return {
      id: j.id, flow: /固定流程/.test(j.進度 || ''), title: j.工單, url: j.url, status: j.狀態, kind: j.要做什麼,
      module: Array.isArray(mods) ? mods.join('、') : String(mods), pass: sum(/通過 (\d+)/g), fail: sum(/失敗 (\d+)(?![\d.])/g),
      result: res ? res.split('\n')[0].slice(0, 160) : '', created: j.建立 || '', started: j.開始 || '', updated: j.更新 || '',
      detail: res && (res.split('\n').length > 1 || res.length > 160) ? res : '',
    };
  });
}
export function overlayLocal(rows, statusOf = (id) => readJson(flowPath(`${id}.status.json`))) {
  return rows.map((r) => {
    const st = r.id ? statusOf(String(r.id).replace(/-/g, '')) : {};
    if (['完成', '失敗', '等人決定', '退回'].includes(st.status) && st.status !== r.status && (Date.parse(st.at || '') || 0) > (Date.parse(r.updated || '') || 0)) {
      const res = st.result || r.result || '';
      return { ...r, status: st.status, updated: st.at, result: res ? res.split('\n')[0].slice(0, 160) : '', detail: res.split('\n').length > 1 || res.length > 160 ? res : r.detail || '' };
    }
    // 狀態一樣、但流程真正做完的時間比看板晚：結束時間用流程的（12-18 #21：比對文件停在「等人決定」的看板卡沒有完成時間，
    // 卡片寫 18:20 → 18:20，流程其實 18:24 才做完）
    if (['完成', '失敗', '等人決定', '退回'].includes(st.status) && st.status === r.status && (Date.parse(st.at || '') || 0) > (Date.parse(r.updated || '') || 0)) return { ...r, updated: st.at };
    return r;
  });
}
export function recentJobs() {
  let got;
  try {
    // 快取格式改了（12-18：多了 pending），換名字免得讀到舊的陣列
    got = cached('recent_jobs2', 30, () => {
      const { code, out, err } = run('scripts/jobs/job.mjs', ['list', '--status=all', '--json'], 40_000);
      if (code) throw new Error((err || out).slice(0, 200));
      const all = JSON.parse(out || '[]');
      // 真的在等人決定的：同一個測試只算最新那張（跟待處理頁同一套，12-17 #12／#18）
      return { rows: recentRows(all), pending: pendingDecisions(all).map((j) => j.id) };
    }, { since: jobsChangedAt() });
  } catch (e) { return { error: `讀不到工單：${e.message}` }; }
  const rows = overlayLocal(got.rows);
  return { waiting: rows.filter((r) => got.pending.includes(r.id)), recent: rows.slice(0, 40), pending: got.pending };
}

// ---- 背景檢查（/bg）----
export function health() {
  // 讀 --json，不解析給人看的文字（12-17：❌ 項對不到正規式被丟掉，畫面只剩 ✓ 卻寫「檢查失敗」）。
  // 有逐項結果就只回 items（不帶 error、也不帶 ok）：runJson 和外掛的 _node_json 看到 ok:false 都會補 error「失敗」，
  // 畫面一有 error 就寫「Hermes 檢查失敗」；沒有才寫「N 項不正常」並列出 ❌ 項（12-18 重測）
  const { error, ok, ...r } = runJson('scripts/office/hermes_health.mjs', ['--quick', '--json'], 120_000);
  const at = Date.now() / 1000;
  return Array.isArray(r.items) ? { items: r.items, at } : { error, at };
}
// 開跑前檢查（12-11 使用者：種子、環境的事要在「按開始」那一刻才講，不放在常駐狀態列）。唯讀。
// blockers＝開了單也一定失敗，畫面擋住不讓開；notes＝跑的時候會自動處理，只是先講一聲（run_round 第 0.5 步自己補種子）。
// 檢查本身沒做成（網路、逾時）不是 blockers：畫面照樣讓人開單。
export async function ready({ modules = '' } = {}, deps = {}) {
  const env = deps.env || process.env;
  const fetchFn = deps.fetch || fetch;
  const runSeed = deps.run || run;
  const base = String(env.TEST_BASE_URL || '').trim().replace(/\/+$/, '');
  const blockers = [], notes = [];
  if (!base) return { ok: false, blockers: [{ what: '還沒設受測系統網址', fix: '到最上面「環境」的設定填網址' }], notes };
  try {
    const r = await fetchFn(`${base}/login`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`回 ${r.status}`);
  } catch (e) {
    return { ok: false, blockers: [{ what: `${base} 沒有回應（${e.message}）`, fix: '先確認受測系統正常，再開單' }], notes };
  }
  const login = await fetchFn(`${base}/esmanageapi/auth/login/`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ username: env.TEST_USERNAME, password: env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }),
  }).then(async (r) => {
    if (r.status < 500) return r.json();
    // 受測系統自己壞了（12-15 實測：.89 資料庫少欄位，登入 API 回 500）：不是帳密的問題，別叫人去改密碼
    const t = await r.text().catch(() => '');
    const why = (t.match(/<pre class="exception_value">([^<\n]+)/)?.[1] || '').trim();
    return { serverError: `回 ${r.status}${why ? `：${why}` : ''}` };
  }).catch(() => null);
  if (login?.serverError) return { ok: false, blockers: [{
    what: `.89 的登入壞了，誰都登不進去，開單也只會卡在登入。不是帳密的問題：.89 自己出錯${/does not exist/.test(login.serverError) ? '，多半是更新後資料庫沒升級' : ''}。`,
    fix: '請開發修好 .89 再開單', detail: `錯誤：${login.serverError.replace(/^回 \d+：/, '')}`,
  }], notes };
  if (!login?.access_token) return { ok: false, blockers: [{ what: `用帳號 ${env.TEST_USERNAME || '（沒設）'} 登入 ${base} 失敗`, fix: '到最上面「環境」的設定改帳號密碼' }], notes };
  const MODULE_CODE = 模組代碼表();
  const codes = String(modules).split(/[|,]/).map((m) => m.trim()).filter(Boolean).map((m) => MODULE_CODE[m] || m);
  if (!codes.length || codes.includes('assetsmanager')) {
    const seed = runSeed('scripts/seed/check_seed_state.mjs', [], 90_000);
    if (seed.code === 1) notes.push('資產管理的種子資料被改過（多半是上一輪探索核可或抽單了）。開跑時會先自動補回，比平常多花幾分鐘。');
    else if (seed.code === 2) notes.push('這個環境還沒有資產管理的種子資料。開跑時會先自動建立，比平常多花幾分鐘。');
  }
  return { ok: true, blockers, notes, ai: lastAiCall() };
}
// 最近一次叫 AI 的結果（ask_ai.mjs 記的）：畫面在開「比對文件」「寫測試」這種要用 AI 的單前看（12-17 #20：AI 壞了還照開單）
export function lastAiCall() {
  const last = readJson(AI_LAST_CALL());
  return last.at ? { ok: last.ok, at: last.at, why: last.why || '' } : null;
}

/**
 * 辦公室打開「要測哪幾頁」時，背景讀一次 .89 選單（nav_order：新頁面建 metadata、消失的標出來、更新順序）。
 * 不等它：這次照現有 metadata 回，下次打開就是新的。5 分鐘最多一次（12-17 起讀選單 API、不開瀏覽器，幾秒就好；「② 模組」旁的重讀圖示＝force）。12-16 使用者：選單以 .89 為準、掛在辦公室打開的時候
 */
export function 背景讀選單({ root = ROOT, now = Date.now(), spawn: sp = spawn, force = false } = {}) {
  const f = path.join(root, 'state', 'nav_sync.json');
  const last = readJson(f);
  const 現在 = 主機(); // 換了受測系統：上次讀的是別台，不算數，馬上重讀
  // 正在讀就不再開；按刷新（force）不管 5 分鐘。跑到一半當掉的（running 超過 10 分鐘）當沒在跑
  if (last.running && last.主機 === 現在 && 還活著(last.pid) && now - last.at < 10 * 60e3) return false;
  if (!force && last.主機 === 現在 && now - (last.at || 0) < 5 * 60e3) return false;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const out = fs.openSync(path.join(root, 'state', 'nav_sync.log'), 'w');
  // 瀏覽器位置只有一個來源：server.env（loadEnv 的 FILE_WINS 會蓋掉繼承來的 Hermes 舊 Chromium；12-16 容器實測找不到瀏覽器）
  const env = loadEnv({ env: { ...process.env }, force: true });
  const p = sp(process.execPath, ['scripts/explore/nav_order.mjs'], { cwd: root, detached: true, windowsHide: true, stdio: ['ignore', out, out], env });
  fs.writeFileSync(f, JSON.stringify({ ...last, 主機: 現在, 環境: 環境名(), at: now, running: true, pid: p.pid }));
  p.unref();
  return true;
}
const 還活著 = (pid) => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** 讀選單的狀態。寫著執行中、程式卻已經不在＝當掉了：馬上回失敗＋原因（12-23 .112：畫面一直轉，其實早就停了） */
export function 選單讀取狀態({ root = ROOT, alive = 還活著 } = {}) {
  const s = readJson(path.join(root, 'state', 'nav_sync.json'));
  s.線上時間 = 讀快照(root)?.at || 0; // 畫面上的清單是幾點讀的（這次讀失敗時還是顯示上次的）
  if (!s.running || alive(s.pid)) return s;
  let log = '';
  try { log = fs.readFileSync(path.join(root, 'state', 'nav_sync.log'), 'utf8'); } catch { /* 沒有紀錄 */ }
  const why = log.split('\n').find((l) => /^\s*(\w*Error\b|Error:)/.test(l))?.trim().slice(0, 200) || '程式中途停了，沒留下原因';
  return { ...s, running: false, ok: false, msg: `讀選單失敗：${why}` };
}

// ---- 命令列 ----
const readStdin = () => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } };
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = (k) => rest.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3);
  const CMDS = {
    catalog: () => { 背景讀選單(); return { modules: catalog(), headless: webMode() }; },
    // 環境列的「.89 選單」：上次讀的結果；刷新鈕＝馬上讀一次
    'nav-status': () => 選單讀取狀態(),
    'nav-refresh': () => ({ started: 背景讀選單({ force: true }) }),
    'write-image': () => { let b = {}; try { b = JSON.parse(readStdin() || '{}'); } catch { /* 空 */ } return writeImage(b); },
    'issue-adopt': () => issueAdopt(a('n')),
    'issue-link': () => issueLink(a('n'), a('bug')),
    'bug-detail': () => bugDetail(a('id')),
    'bug-traces': () => bugTraces(a('id')),
    'flow-log': () => flowLog(a('id')),
    'recent-jobs': () => recentJobs(),
    // 換受測系統、換帳號：看得到的選單就不同，存好馬上重讀（這個程序的環境變數還是舊的，先換掉再開）
    'env-target': () => {
      const r = envTarget({ url: a('url') });
      if (a('url') && !r.error) { process.env.TEST_BASE_URL = r.url; 背景讀選單({ force: true }); }
      return r;
    },
    'env-cred': () => {
      const r = envCred({ user: a('user'), password: a('password') });
      if (r.hasPassword && a('user') && !r.error) { process.env.TEST_USERNAME = r.user; if (a('password')) process.env.TEST_PASSWORD = a('password').trim(); 背景讀選單({ force: true }); }
      return r;
    },
    ready: () => ready({ modules: a('modules') }),
    health,
  };
  try {
    const fn = CMDS[cmd];
    console.log(JSON.stringify(fn ? withStale(await fn()) : { error: `不認得的指令：${cmd}` }));
    if (!fn) process.exitCode = 2;
  } catch (e) { console.log(JSON.stringify({ error: String(e.message || e).slice(0, 300) })); process.exitCode = 1; }
}
