// 辦公室「工單進度」（/jobs-progress）與「固定流程看板」（/flow-board）的資料。
// 12-01 從 hermes/plugins/qa-map/dashboard/plugin_api.py 搬來：外掛後端只在 gateway 重啟時載入，
// 搬到共用 Hermes 後重開 gateway＝其他團隊一起斷；這裡改了只要下次被呼叫就生效。外掛只 spawn 這支、轉送 JSON。
//
//   node scripts/flow/office_view.mjs jobs    → { jobs: [...] }   處理中的工單＋每張底下的步驟／卡片
//   node scripts/flow/office_view.mjs board   → { graph, jobs, ai } 每種固定流程的步驟圖、最近 30 張、最近 30 次 AI 判斷
//
// 輸出一行 JSON。Notion 工單清單快取 30 秒、看板卡片快取 20 秒（state/cache/，hermes kanban list 一次要 ~8 秒）。
// 環境變數：HERMES_BIN（hermes 執行檔）、HERMES_HOME（hermes 資料夾，讀 profile 的 agent.log）、FLOW_STATE_DIR（見 flow_dir.mjs）、
// QA_CACHE_DIR（快取放哪，預設 state/cache；單元測試換暫存資料夾）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobFromStdout } from '../jobs/job_schema.mjs';
import { flowDir, flowPath } from './flow_dir.mjs';
import { FLOWS } from './flow_steps.mjs';
import { liveness, procImage, readPidFile } from '../lib/proc_id.mjs';
import { hermesBin, hermesHome } from '../lib/hermes_paths.mjs';
import { liveLine, progressText } from '../lib/live_line.mjs';
import { queueMode } from '../runner/kanban.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

const HERMES_HOME = () => hermesHome(); // 根資料夾：在 profile 底下跑時 HERMES_HOME 是 profiles/<名字>，hermesHome 會往上找
const HERMES_BIN = () => hermesBin();
const now = () => Date.now() / 1000;

// ---- 每種固定流程的步驟：[key, 誰, 做什麼]（改步驟只改 flow_steps.json）----
// 步驟表只有一份：scripts/flow/flow_steps.json（11-27 使用者：只留一份；JS 流程也讀它）。這裡照舊匯出三個名字給辦公室用
// 工單進度寫「固定流程（<規則>）」照規則挑步驟；「比對文件」看進度有沒有這四個字；其他＝重測／業務流程
const STEP_FLOWS = Object.fromEntries(Object.entries(FLOWS).filter(([k]) => !k.startsWith('_')));
export const FLOW_STEPS = STEP_FLOWS['重測／業務流程'];
export const DOC_FLOW_STEPS = STEP_FLOWS.比對文件;
export const BATCH2_FLOW_STEPS = Object.fromEntries(Object.entries(STEP_FLOWS).filter(([k]) => !['重測／業務流程', '比對文件'].includes(k)));
const AI_STEPS = new Set(['judge', 'aiLook', 'aiJudge', 'write', 'fix']);
// 看板狀態 → 中文（11-12：只顯示「· triage」看不出誰在做什麼）
export const STATUS_TEXT = { todo: '等前面', ready: '排隊中', running: '正在做', blocked: '卡住', done: '做完', triage: '等人分派', archived: '已收起', skipped: '不用做' };
// 12-02：沒有員工，看板卡只分「AI」（指派給 QA 的 AI profile）和「腳本」
const AI_PROFILES = new Set([process.env.QA_PROFILE || 'qa', 'qaflow', 'qadefect', 'qadocs']); // 後三個是 12-02 前的舊卡

// run_round.mjs／各流程每步開頭印「[1F] 重產頁面物件 開始 17:56」
const STEP_RE = /^\[([\p{L}\p{N}_.]+)\]\s+(.+?)\s+開始\s+(\d{1,2}:\d{2})/u;
const ROUND_DIR_RE = /(reports[\\/]\d{4}-\d{2}-\d{2}[\\/]round[^\\/\s：（]*)/;
const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;

// ---- 讀檔小工具 ----
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const mtime = (f) => fs.statSync(f).mtimeMs / 1000;
const decoders = { utf8: new TextDecoder('utf-8', { fatal: true }), big5: new TextDecoder('big5'), utf16: new TextDecoder('utf-16le') };
const tryUtf8 = (b) => { try { return decoders.utf8.decode(b); } catch { return null; } };
// 檔尾 n bytes 的非空白行。PowerShell 子程序的輸出是 cp950（Big5）、node 是 UTF-8、有的是 UTF-16；
// 從中間切進來可能切到半個字：去頭 0～3 byte 試 UTF-8；同一檔混兩種編碼（11-17 run_round）就一行一行判斷
export function tail(f, n = 8192) {
  const fd = fs.openSync(f, 'r');
  let b;
  try {
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - n);
    b = Buffer.alloc(size - start);
    fs.readSync(fd, b, 0, b.length, start);
  } finally { fs.closeSync(fd); }
  let t;
  if ((b[0] === 0xff && b[1] === 0xfe) || (b.length > 3 && b[1] === 0)) t = decoders.utf16.decode(b);
  else {
    for (let k = 0; k < 4 && t == null; k++) t = tryUtf8(b.subarray(k));
    if (t == null) {
      const parts = [];
      let s = 0;
      for (let i = 0; i <= b.length; i++) if (i === b.length || b[i] === 0x0a) { const x = b.subarray(s, i); parts.push(tryUtf8(x) ?? decoders.big5.decode(x)); s = i + 1; }
      t = parts.join('\n');
    }
  }
  return t.replace(/\r/g, '\n').replace(/\ufeff/g, '').split('\n').filter((x) => x.trim()).map((x) => x.replace(ANSI, '').trimEnd());
}

// ---- 固定流程（本機檔）----
// 這張工單的輸出檔，新的在前：<id>_work/**/*.log（跑一輪、探索的真正輸出）＋ <id>_run.log、<id>.log 誰新誰前
export function flowLogs(id) {
  const work = flowPath(`${id}_work`);
  const all = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.log')) all.push(p); } };
  try { if (fs.statSync(work).isDirectory()) walk(work); } catch { /* 沒有工作資料夾 */ }
  const byNew = (a, b) => mtime(b) - mtime(a);
  const extra = [flowPath(`${id}_run.log`), flowPath(`${id}.log`)].filter((f) => fs.existsSync(f));
  // 12-15：全部照更新時間排（以前工作資料夾的 log 一律排前面 → 補完種子在跑測試了，log 還停在種子那份）
  return [...all, ...extra].sort(byNew);
}

// 現在在做什麼：最新輸出檔最後一行＋多久沒動；run_round 的「[1F] … 開始」＝在哪一步，再看報告資料夾裡同代號的細 log
export function flowLive(id) {
  try {
    const fsx = flowLogs(id);
    if (!fsx.length) return null;
    const lines = tail(fsx[0], 4096);
    let step = null;
    for (const f of fsx) {
      const body = tail(f, 65536);
      let m = null;
      for (let i = body.length - 1; i >= 0 && !m; i--) m = body[i].match(STEP_RE);
      if (m) {
        step = { name: m[2].trim(), at: m[3] };
        const d = body.map((y) => y.match(ROUND_DIR_RE)).find(Boolean)?.[1];
        const dir = d && path.join(ROOT, d);
        if (dir && fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
          const logs = fs.readdirSync(dir).filter((x) => x.startsWith(`${m[1]}_`) && x.endsWith('.log')).map((x) => path.join(dir, x)).sort((a, b) => mtime(b) - mtime(a));
          if (logs.length) {
            const sub = tail(logs[0], 4096);
            const said = liveLine(sub);
            if (said) { step.detail = said; step.ago = Math.trunc(now() - mtime(logs[0])); }
          }
        }
        break;
      }
    }
    // log 原文翻成人話、跳過內部行（lib/live_line.mjs，12-17 #6／#19／#24）
    return { text: liveLine(lines), ago: Math.trunc(now() - mtime(fsx[0])), file: path.basename(fsx[0]), step };
  } catch { return null; }
}

// 這次從什麼時候開始跑（秒）：start.mjs 啟動時寫的 pid 檔時間
export function flowSince(id) { try { return mtime(flowPath(`${id}.pid`)); } catch { return null; } }

// 流程自己印的「[步驟] 名稱 開始 HH:MM」最後一行＝現在真的在跑的步驟（有分支的流程不能拿「做完的下一格」猜，11-26）
function flowCurrent(id, keys, done) {
  let body;
  try { body = tail(flowPath(`${id}.log`), 65536); } catch { return null; }
  let cur = null;
  for (const x of body) { const m = x.match(STEP_RE); if (m) cur = m[1]; }
  return cur && keys.includes(cur) && !done.includes(cur) ? cur : null;
}

const stepsFor = (progress) => (progress.includes('比對文件') ? DOC_FLOW_STEPS
  : Object.entries(BATCH2_FLOW_STEPS).find(([k]) => progress.includes(`固定流程（${k}）`))?.[1] || FLOW_STEPS);

// 每一步的狀態：做完／正在做／不用做（後面的做完了＝被跳過）／等前面
export function flowSteps(id, progress = '') {
  const FLOW = stepsFor(progress || '');
  let done = [];
  try {
    for (const line of fs.readFileSync(flowPath(`${id}.jsonl`), 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const step = JSON.parse(line).step ?? null;
        if (step === 'readJob') done = []; // 同一張重跑（--fresh）接著寫同一個檔：只看最後一輪
        done.push(step);
      } catch { /* 壞行跳過 */ }
    }
  } catch { /* 還沒有紀錄 */ }
  const keys = FLOW.map(([k]) => k);
  let last = Math.max(-1, ...keys.map((k, i) => (done.includes(k) ? i : -1)));
  const cur = flowCurrent(id, keys, done);
  const ci = keys.indexOf(cur);
  last = Math.max(last, ci);
  const rows = [];
  let running = false;
  FLOW.forEach(([key, who, what], i) => {
    let raw;
    if (done.includes(key)) raw = 'done';
    else if (i === ci) { raw = 'running'; running = true; }
    else if (i < last) { rows.push({ who, what, status: STATUS_TEXT.skipped, raw: 'skipped' }); return; }
    else if (!running) { raw = 'running'; running = true; }
    else raw = 'todo';
    let status = STATUS_TEXT[raw];
    // 跑測試前要先拿環境鎖：env_lock 把「等環境鎖：誰拿著」寫進業務流程員的 ai_status（11-13）
    if (raw === 'running' && key === 'runTests') {
      const r = readJson(paths.state('ai_status.json')).roles?.['業務流程員'] || {};
      if (r.state === '排隊中' && (r.waitingFor || '').includes('等環境鎖')) status = r.waitingFor;
    }
    rows.push({ who, what, status, raw });
  });
  return rows;
}

// 探索的頁數進度（11-17：要看到「唯讀 7/7、點進去送出 3/6」）：今天的 state/materials/<日期>/即時進度.md，只回標題提到的模組
export function exploreProgress(title) {
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const f = paths.state('materials', day, '即時進度.md');
  let text, age;
  try { text = fs.readFileSync(f, 'utf8'); age = Math.trunc(now() - mtime(f)); } catch { return null; }
  const mods = [];
  let cur = null, last = '';
  for (const line of text.split(/\r?\n/)) {
    let m = line.match(/^\s*■\s*(.+?)（([\p{L}\p{N}_]+)）/u);
    if (m) { cur = { module: m[1], code: m[2], parts: [] }; mods.push(cur); continue; }
    m = line.match(/^\s*(\S+?)\s+[█░▓▒ ]+\s*(\d+)\/(\d+)/);
    if (m && cur) cur.parts.push({ label: m[1], done: Number(m[2]), total: Number(m[3]) });
    m = line.match(/^\s*最後做完[：:]\s*(.+)/);
    if (m) last = m[1].trim();
  }
  const mine = mods.filter((x) => (title || '').includes(x.module) && x.parts.length);
  return mine.length ? { modules: mine, last, ago: age } : null;
}

// 還活著的 node 程序 PID（PID 會被重複分配，11-17 實測舊流程的 PID 變成 chrome-headless-shell：還要是 node 才算）
function nodePids() {
  if (process.platform === 'win32') {
    const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH', '/FI', 'IMAGENAME eq node.exe'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    return new Set((r.stdout || '').split(/\r?\n/).map((l) => l.split('","')[1]).filter(Boolean).map(Number));
  }
  const out = new Set();
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    if (procImage(d) === 'node') out.add(Number(d)); // 不看 comm：Node 26 起是「node-MainThread」（12-08）
  }
  return out;
}

const lastStep = (id) => {
  try {
    const lines = fs.readFileSync(flowPath(`${id}.jsonl`), 'utf8').trim().split(/\r?\n/);
    return lines.length && lines[0] ? JSON.parse(lines.at(-1)).step : null;
  } catch { return null; }
};

// 本機在跑的固定流程：<id>.pid 的程序還活著＝在跑。titles：Notion 清單（id → 工單），補還沒有 meta 的舊單標題
function localFlows(titles = {}) {
  let pids;
  try { pids = fs.readdirSync(flowDir()).filter((f) => f.endsWith('.pid')); } catch { return []; }
  if (!pids.length) return [];
  const alive = nodePids();
  const rows = [];
  for (const pf of pids) {
    const id = pf.slice(0, -4);
    // 程序要是 node、而且是當初那支（開機識別、啟動時間對得上，見 scripts/lib/proc_id.mjs）
    const rec = readPidFile(flowPath(pf));
    if (!rec || liveness(rec, { alive: (p) => alive.has(p), imageOf: () => null }) !== 'alive') continue;
    const meta = readJson(flowPath(`${id}.meta.json`)), st = readJson(flowPath(`${id}.status.json`));
    // 流程已經走到最後一步（close）或狀態已結束＝不算在跑
    if (['完成', '失敗', '等人決定', '退回', '不收'].includes(st.status) || lastStep(id) === 'close' || fs.existsSync(flowPath(`${id}.stopped`))) continue;
    const prog = st.progress || titles[id]?.進度 || '';
    const title = meta.title || titles[id]?.工單 || '';
    rows.push({
      // 連結跟著 job.mjs 給的（看板模式是 hermes://kanban/qa/<卡>，辦公室按了切到看板頁）；讀不到才退回 Notion 頁
      id, title: title || `工單 ${id.slice(0, 8)}`, url: titles[id]?.url || `https://app.notion.com/p/${id}`,
      progress: prog, said: progressText(prog), eta: st.eta ?? null, flow: true, since: flowSince(id),
      cards: flowSteps(id, prog), live: flowLive(id), explore: exploreProgress(title),
    });
  }
  return rows;
}

// ---- 外部：Notion 工單、Hermes 看板（慢，檔案快取）----
// 工單最後一次被改的時間（秒）：看板資料庫的修改時間。誰改工單（job.mjs、run_job 收尾、回答問題、停掉…）都會寫它，
// 不用每個寫的地方各自通知；工單相關的快取用 cached(…, { since: jobsChangedAt() })
export function jobsChangedAt() {
  const db = path.join(hermesHome(), 'kanban', 'boards', process.env.QA_BOARD || 'qa', 'kanban.db');
  return Math.max(0, ...[db, `${db}-wal`].map((f) => { try { return fs.statSync(f).mtimeMs / 1000; } catch { return 0; } }));
}

// 這次請求裡有哪些快取是拿舊的頂（cached() 記、withStale() 掛到回傳）：辦公室每個指令輸出都經過 withStale，
// 不用每個函式各自加欄位（12-18 單一入口）
const staleNow = new Map();
// since（秒）：資料來源在這之後改過，快取就算舊（12-18 #33：回答完待決策，數字 20 秒沒變——外掛清了自己的快取，這裡沒清）
export function cached(name, ttlSec, fn, { since = 0 } = {}) {
  const f = paths.cache(`office_view_${name}.json`);
  const hit = readJson(f);
  if (hit.at && now() - hit.at < ttlSec && !(since > hit.at)) return hit.data;
  try {
    const data = fn();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ at: now(), data }));
    return data;
  } catch (e) {
    if (!hit.at) throw e;
    // 讀不到就用舊的，但要記下來：以前悄悄給舊資料，剛跑完的工單在工單頁「不見了」也看不出是清單舊了（12-18）。
    // 呼叫端用 cacheStale(name) 問，畫面寫「清單停在幾點」
    try { fs.writeFileSync(f, JSON.stringify({ ...hit, failedAt: now(), error: String(e.message || e).slice(0, 200) })); } catch { /* 記不下來不影響回舊資料 */ }
    staleNow.set(name, { since: hit.at, why: String(e.message || e).slice(0, 200) });
    return hit.data;
  }
}
// 指令要輸出的物件掛上 stale：{ since: 最舊那份是幾點的（秒）, why }；沒拿舊的就不掛。畫面看到 stale 就寫「停在幾點」
export function withStale(out) {
  if (!staleNow.size || !out || typeof out !== 'object' || Array.isArray(out)) return out;
  const old = [...staleNow.values()].sort((a, b) => a.since - b.since)[0];
  return { ...out, stale: old };
}

function notionRunning() {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'jobs', 'job.mjs'), 'list', '--status=處理中', '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 25000 });
  if (r.status) throw new Error((r.stderr || r.stdout || '').trim().slice(0, 200));
  const rows = JSON.parse(r.stdout || '[]');
  rows.forEach((j) => jobFromStdout(JSON.stringify(j))); // 格式不對就丟錯（見 job_schema.mjs）
  return rows;
}

const jobIdIn = (text) => (String(text || '').match(/([0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12})/) || [])[1]?.replace(/-/g, '') || null;
export function kanbanCards() {
  const r = spawnSync(HERMES_BIN(), ['kanban', 'list', '--json'], { encoding: 'utf8', windowsHide: true, timeout: 25000 });
  if (r.error || r.status) throw new Error(String(r.error?.message || r.stderr || r.stdout).slice(0, 200));
  const keep = ['id', 'title', 'assignee', 'status', 'created_by', 'created_at', 'started_at', 'completed_at'];
  // job：卡片內文寫的工單 id（總管派卡時第一行寫「工單：<id>」）；內文本身不往前端送
  return JSON.parse(r.stdout || '[]').map((c) => ({ ...Object.fromEntries(keep.map((k) => [k, c[k] ?? null])), job: jobIdIn(c.body) }));
}

// 卡片標題「【工單】要做什麼」→ AI 還是腳本、做什麼；舊卡標題開頭的角色名（「業務流程員：…」）拿掉、算 AI
export function cardWords(c) {
  const t = String(c.title || '').replace(/^【[^】]*】/, '').trim();
  const m = t.match(/^(總管|探索員|業務流程員|文件員)[：:]\s*([\s\S]*)$/);
  const who = AI_PROFILES.has(c.assignee || '') || m ? 'AI' : '腳本';
  const what = m ? m[2] : t;
  return { who, what: what || '（沒寫）' };
}

// AI 叫模型一直沒回應（11-18：Gemini 503／180 秒沒回，卡片照樣心跳）：agent.log 最近 6 分鐘有 Stream stale／API call failed → 回時間
function aiStalled(profile) {
  if (!profile) return null;
  let lines;
  try { lines = tail(path.join(HERMES_HOME(), 'profiles', profile, 'logs', 'agent.log'), 32768); } catch { return null; }
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d).*(Stream stale for|API call failed)/);
    if (m) return Date.now() - new Date(m[1].replace(' ', 'T')).getTime() < 360e3 ? m[1].slice(11, 16) : null;
  }
  return null;
}

// ---- 兩個畫面 ----
export function jobsProgress() {
  let nj = [];
  try { nj = cached('notion_running', 30, notionRunning, { since: jobsChangedAt() }); } catch { /* Notion 讀不到不擋畫面 */ }
  const titles = Object.fromEntries(nj.map((j) => [String(j.id || '').replace(/-/g, ''), j]));
  const rows = localFlows(titles);
  const seen = new Set(rows.map((r) => r.id));
  // 固定流程以本機為準：程序死了就不算在跑
  const jobs = nj.filter((j) => !seen.has(String(j.id || '').replace(/-/g, '')) && !(j.進度 || '').includes('固定流程'));
  let cards = [];
  if (jobs.length) { try { cards = cached('kanban', 20, kanbanCards, { since: jobsChangedAt() }); } catch { /* 看板讀不到就沒有卡 */ } }
  for (const j of jobs) {
    const mine = cards.filter((c) => c.job === j.id).map((c) => ({
      ...cardWords(c), status: STATUS_TEXT[c.status] || c.status, raw: c.status, created_at: c.created_at || 0,
      ai_stalled: c.status === 'running' ? aiStalled(c.assignee) : null,
    })).sort((a, b) => a.created_at - b.created_at);
    rows.push({ id: j.id, title: j.工單, url: j.url, progress: j.進度, said: progressText(j.進度), eta: j.還要幾分鐘, flow: false, since: mine.length ? mine[0].created_at : null, cards: mine, live: null });
  }
  // queue：畫面用來決定「看工單」連到哪（kanban＝Hermes 看板頁，其他＝Notion 工單表）
  return { jobs: rows, queue: queueMode() };
}

export function flowBoard() {
  const flows = { '重測／業務流程': FLOW_STEPS, 比對文件: DOC_FLOW_STEPS, ...Object.fromEntries(Object.entries(BATCH2_FLOW_STEPS).filter(([k]) => k !== '測試整個模組')) };
  const jobs = [], ai = [];
  const t = now();
  let files = [];
  try { files = fs.readdirSync(flowDir()).filter((f) => f.endsWith('.jsonl')).map((f) => flowPath(f)); } catch { /* 沒有資料夾 */ }
  files = files.map((f) => [f, mtime(f)]).sort((a, b) => b[1] - a[1]).slice(0, 60);
  for (const [f, mt] of files) {
    const id = path.basename(f, '.jsonl');
    let rows = [];
    for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      let r;
      try { r = JSON.parse(line); } catch { continue; }
      if (r.step === 'readJob') rows = [];
      rows.push(r);
    }
    if (!rows.length) continue;
    const head = rows[0];
    let kind = head.flow || (head.rule in flows ? head.rule : '重測／業務流程');
    if (kind === '已更版一頁') kind = '已更版';
    const done = rows.map((r) => r.step ?? null);
    const closed = rows.find((r) => r.step === 'close');
    const steps = (flows[kind] || FLOW_STEPS).map(([k]) => k);
    const last = Math.max(-1, ...steps.map((k, i) => (done.includes(k) ? i : -1)));
    const running = !closed && t - mt < 7200; // 沒收尾、兩小時內還有動靜＝在跑；下一步就是現在這步
    const cur = running ? (flowCurrent(id, steps, done) || (last + 1 < steps.length ? steps[last + 1] : null)) : null;
    const title = head.title || `工單 ${id.slice(0, 8)}`;
    jobs.push({ id, title, flow: kind, running, step: cur, status: closed?.status || (running ? '進行中' : '中斷'), at: rows.at(-1).at ?? null });
    for (const r of rows) {
      if (AI_STEPS.has(r.step) && (r.ai || r.aiCalls)) ai.push({ id, title, flow: kind, step: r.step, ai: r.ai || '', why: r.aiWhy || '', calls: r.aiCalls || 0, ms: r.ms ?? null, at: r.at ?? null });
    }
  }
  const graph = Object.entries(flows).map(([k, v]) => ({ flow: k, steps: v.map(([s, , w]) => ({ key: s, what: w, ai: AI_STEPS.has(s) })) }));
  ai.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  return { graph, jobs: jobs.slice(0, 30), ai: ai.slice(0, 30) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cmd = process.argv[2];
  try {
    if (cmd === 'jobs') console.log(JSON.stringify(withStale(jobsProgress())));
    else if (cmd === 'board') console.log(JSON.stringify(withStale(flowBoard())));
    else { console.log(JSON.stringify({ error: '用法：node scripts/flow/office_view.mjs jobs|board' })); process.exitCode = 2; }
  } catch (e) { console.log(JSON.stringify({ error: e.message })); process.exitCode = 1; }
}
