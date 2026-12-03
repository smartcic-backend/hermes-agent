// Notion 觸發：定時查 Notion，狀態一變就把工作排進 AI 收件匣（接單在 scripts/flow/intake.mjs）。
// 只讀 Notion、不改任何資料；查 Notion 不叫 AI、不花 AI 費用。
//
//   node scripts/notion_watch.mjs --once [--wake]          查一次就結束（給工作排程器用）
//   node scripts/notion_watch.mjs [--interval=300] [--wake] 常駐，每 interval 秒查一次
//
// 觸發：Bug Tracker 狀態變「已修」→ 缺陷員；變「已核對」→ 缺陷員（寫重現測試）；問題卡變「已回答」→ 提出角色（接單在 scripts/flow/intake.mjs：問題已回答不開工單、已核對開補重現測試工單）；
//       工單「待接單」→ 總管（人、CI、外部 AI 都從工單派工）。第一次看到某張表只記現況、不觸發（工單除外）。
//       工單叫過總管之後還是「待接單」，超過 NOTION_REDISPATCH_MIN 分鐘（預設 30）再叫一次：總管被叫醒卻沒接單（中斷、當掉）時，工單不會永遠卡著（11-10 自測）。
// 輸出：state/ai_inbox.jsonl（一行一件工作）；狀態存 state/notion_watch.json。
// --wake：這次有新工作且有設 AI_WAKE_CMD（伺服器寫在 server.env：node scripts/flow/intake.mjs；還寫舊的 wake_chief.mjs 也改走 intake），就執行一次，AI_JOBS_FILE 指向這次的工作清單。沒設＝只排進收件匣、不開工單。
// 需要 .env 的 NOTION_TOKEN（整合要先加進 Bug Tracker、問題卡、工單三張表的連線）。NOTION_WATCH_STATE 換狀態資料夾、NOTION_API_BASE 換 API 位址（測試用）。
// 結束碼：0 成功；1 有表查詢失敗或其他錯誤（--once 才有意義）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { queueMode } from './runner/kanban.mjs';

dotenv.config({ quiet: true });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOKEN = process.env.NOTION_TOKEN;
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const STATE_DIR = process.env.NOTION_WATCH_STATE || path.join(ROOT, 'state');
const STATE_FILE = path.join(STATE_DIR, 'notion_watch.json');
const INBOX = path.join(STATE_DIR, 'ai_inbox.jsonl');
const RETRY_MS = Number(process.env.NOTION_RETRY_MS || 1000);
const REDISPATCH_MS = Number(process.env.NOTION_REDISPATCH_MIN ?? 30) * 60e3;

const DB = {
  bug: process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785',
  card: process.env.QUESTION_CARD_DB || '3c91a32d25ac462ca72960ed967cc0fa',
  job: process.env.JOB_DB || 'eabc7f55e45948c2861d2d35c09735ab',
};

const args = process.argv.slice(2);
const flag = (k) => args.includes(`--${k}`);
const arg = (k, d) => {
  const hit = args.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};

// 429 一律重試；5xx 只有查詢會到這裡，也重試
async function api(method, p, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + p, {
      method,
      headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;
    if ((res.status !== 429 && res.status < 500) || attempt >= 3) throw new Error(`Notion ${method} ${p} 回 ${res.status}：${json.message || ''}`);
    const wait = Number(res.headers.get('retry-after')) * 1000 || RETRY_MS * 2 ** attempt;
    await new Promise((r) => setTimeout(r, wait));
  }
}

async function queryAll(db) {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${db}/query`, { start_cursor: cursor, page_size: 100 });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}

const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text ?? t.text?.content ?? '').join('');
// 狀態欄可能是 status（單一）或 multi_select（多個標籤，11-11 Bug Tracker 改成多選）；多選時排序後用「、」接起來比
const status = (page, prop) => {
  const p = page.properties[prop];
  if (p?.type === 'multi_select') return (p.multi_select || []).map((o) => o.name).sort().join('、');
  return p?.status?.name || p?.select?.name || '';
};
// 這次新出現的標籤（單一狀態時就是「變成這個」）
const added = (prev, cur, tag) => cur.split('、').includes(tag) && !prev.split('、').includes(tag);
const select = (page, prop) => page.properties[prop]?.select?.name || '';
const multi = (page, prop) => (page.properties[prop]?.multi_select || []).map((o) => o.name);

// 每張表：用哪個欄位比狀態、怎麼從「前一個狀態 → 現在」決定要不要排工作
const SOURCES = [
  {
    name: 'bug', label: 'Bug Tracker', prop: '狀態',
    job(page, prev, cur) {
      if (prev === cur) return null;
      const base = { title: plain(page.properties['名稱']), module: select(page, '模組'), page: plain(page.properties['頁面']), test: plain(page.properties['重測方式']) };
      if (added(prev, cur, '已修')) return { role: '缺陷員', kind: '跑重現測試', ...base };
      if (added(prev, cur, '已核對')) return { role: '缺陷員', kind: '寫重現測試', ...base };
      return null;
    },
  },
  {
    name: 'card', label: '問題卡', prop: '狀態',
    job(page, prev, cur) {
      if (prev === cur || cur !== '已回答') return null;
      return { role: select(page, '提出角色') || '總管', kind: '照答案繼續', title: plain(page.properties['問題']), answer: plain(page.properties['答案']), blocks: plain(page.properties['卡住哪件事']) };
    },
  },
  {
    name: 'job', label: '工單', prop: '狀態', alwaysFire: true,
    job(page, prev, cur, dispatched) {
      // dispatched 是上次叫總管的時間；舊版狀態檔存 true（沒有時間），當成很久以前
      if (cur !== '待接單' || (dispatched && Date.now() - Date.parse(dispatched) < REDISPATCH_MS)) return null;
      const p = page.properties;
      return { role: '總管', kind: select(page, '要做什麼') || '其他', title: plain(p['工單']), modules: multi(page, '模組'), page: plain(p['頁面']),
        context: plain(p['背景']), from: select(page, '派工來源'), by: plain(p['派工者']) };
    },
  },
];

function load() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return { seen: {}, status: {}, dispatched: {} }; }
}

async function pollOnce(state) {
  const jobs = [];
  const errors = [];
  const next = { seen: { ...state.seen }, status: { ...state.status }, dispatched: { ...state.dispatched } };
  // QA_QUEUE=kanban（契約_只用Hermes看板.md）：工單、問題卡都在 Hermes 看板，這裡只看 Bug Tracker
  for (const src of SOURCES.filter((x) => queueMode() !== 'kanban' || x.name === 'bug')) {
    let pages;
    try { pages = await queryAll(DB[src.name]); } catch (e) { errors.push(`${src.label}：${e.message}`); continue; }
    const first = !state.seen[src.name];
    for (const page of pages) {
      const key = `${src.name}:${page.id}`;
      const cur = status(page, src.prop);
      const prev = state.status[key] ?? '';
      if (!first || src.alwaysFire) {
        const j = src.job(page, prev, cur, state.dispatched[key]);
        if (j) {
          jobs.push({ at: new Date().toISOString(), source: src.label, pageId: page.id, url: page.url, ...j });
          if (src.alwaysFire) next.dispatched[key] = new Date().toISOString();
        }
      }
      next.status[key] = cur;
    }
    next.seen[src.name] = true;
  }
  return { jobs, errors, next };
}

function save(jobs, next) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  // 先寫收件匣再存狀態：中途當掉寧可下次重複排，不會漏
  if (jobs.length) fs.appendFileSync(INBOX, jobs.map((j) => JSON.stringify(j)).join('\n') + '\n');
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, STATE_FILE);
}

// 接單：scripts/flow/intake.mjs（12-03 從 wake_chief.mjs 搬來）。AI_WAKE_CMD 還寫舊的 wake_chief.mjs（.112 的 .env）也改走 intake；寫別的指令就照跑
const INTAKE_CMD = `"${process.execPath}" scripts/flow/intake.mjs`;
function wake(jobs) {
  const raw = process.env.AI_WAKE_CMD;
  const cmd = raw && /wake_chief/.test(raw) ? INTAKE_CMD : raw;
  if (!cmd) { console.warn('[Notion 觸發] 有新工作但 .env 沒設 AI_WAKE_CMD，只排進收件匣'); return Promise.resolve(); }
  const file = path.join(STATE_DIR, `ai_jobs_${Date.now()}.json`);
  fs.writeFileSync(file, JSON.stringify(jobs, null, 2));
  return new Promise((resolve) => {
    const child = spawn(cmd, { windowsHide: true, shell: true, stdio: 'inherit', cwd: ROOT, env: { ...process.env, AI_JOBS_FILE: file } });
    child.on('exit', (code) => { if (code) console.warn(`[Notion 觸發] AI_WAKE_CMD 結束碼 ${code}`); resolve(); });
    child.on('error', (e) => { console.warn(`[Notion 觸發] AI_WAKE_CMD 執行失敗：${e.message}`); resolve(); });
  });
}

async function cycle() {
  const { jobs, errors, next } = await pollOnce(load());
  save(jobs, next);
  const stamp = new Date().toLocaleString('zh-TW', { hour12: false });
  for (const j of jobs) console.log(`[${stamp}] ${j.role}：${j.kind} ← ${j.source}「${j.title}」`);
  if (!jobs.length) console.log(`[${stamp}] 沒有新工作`);
  for (const e of errors) console.error(`[Notion 觸發] 查詢失敗，下次補抓：${e}`);
  if (jobs.length && flag('wake')) await wake(jobs);
  return errors.length ? 1 : 0;
}

async function main() {
  if (!TOKEN) throw new Error('.env 沒有 NOTION_TOKEN，連不到 Notion');
  if (flag('once')) return cycle();
  const ms = Number(arg('interval', 300)) * 1000;
  for (;;) {
    await cycle().catch((e) => console.error(`[Notion 觸發] ${e.message}`));
    await new Promise((r) => setTimeout(r, ms));
  }
}

// 不呼叫 process.exit()：fetch 剛用完就強制結束，Windows 上的 Node 24 會當掉（libuv UV_HANDLE_CLOSING）
main().then((c) => { process.exitCode = c; }, (e) => {
  console.error(`[Notion 觸發] ${e.message}`);
  process.exitCode = 1;
});
