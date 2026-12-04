// AI 即時進度：AI 做事時主動回報「在做什麼、第幾步、還要多久」，平台讀 show 顯示（契約_AI即時進度.md）。
// 自動記錄（每次用工具）由 scripts/office/ai_heartbeat.mjs 負責，寫在另一個檔，這支 show 時合併。
//
//   node scripts/office/ai_status.mjs start --role=業務流程員 --task="寫 IP配發流程" [--total=5] [--eta=20]
//   node scripts/office/ai_status.mjs step  --role=業務流程員 --n=3 [--name="跑第一次驗證"] [--total=5] [--eta=10]
//   （start／step 可加 --log=<檔案>：背景在跑的 log，狀態列 mod 讀它最後一行、改檔時間當「最後動作」）
//   node scripts/office/ai_status.mjs wait  --role=業務流程員 --for="唯讀批跑完"
//   node scripts/office/ai_status.mjs ask   --role=業務流程員 --for="QC-12 規格沒寫申請中能不能撤回"
//   node scripts/office/ai_status.mjs done  --role=業務流程員 [--note="3 支流程測試寫好，等你確認"]
//   node scripts/office/ai_status.mjs show  [--json]
//
// 交接與臨時支援（會議室畫面讀這些）：
//   node scripts/office/ai_status.mjs handoff --from=探索員 --to=缺陷員 --say="IP 回收送出 500，交你分類" [--ticket=W-231]
//   node scripts/office/ai_status.mjs helper  --role=探索員 --task="IPAM 第 21-40 頁唯讀探索" [--ticket=W-231]   → 印出臨時員工代號（臨時1）
//   node scripts/office/ai_status.mjs helper-done --id=臨時1 [--note="20 頁探索完，交回探索員檢查"]
//   node scripts/office/ai_status.mjs handoffs [--limit=20] [--json]
//
// 角色：總管、探索員、業務流程員、缺陷員、文件員。--eta 單位分鐘。
// 檔案：state/ai_status.json（角色狀態、臨時支援）、state/ai_activity.json（自動記錄）、state/ai_events.jsonl（做完／等你回覆，給平台鈴鐺）、
//       state/ai_handoffs.jsonl（交接紀錄，含叫出／收回臨時支援；不進鈴鐺）。
// AI_STATUS_DIR 換資料夾、AI_STUCK_MS 換「可能卡住」門檻（預設 5 分鐘，測試用）、AI_HELPER_MAX 換臨時支援上限（預設 3）；平台設定頁改的值存在 state/ai_settings.json 的 helperMax，優先於預設。
// 結束碼：0 成功；2 參數不對；3 臨時支援已滿。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, paths } from '../lib/paths.mjs';

export const DIR = process.env.AI_STATUS_DIR || paths.state();
export const STATUS = path.join(DIR, 'ai_status.json');
export const ACTIVITY = path.join(DIR, 'ai_activity.json');
const EVENTS = path.join(DIR, 'ai_events.jsonl');
const HANDOFFS = path.join(DIR, 'ai_handoffs.jsonl');
const STUCK_MS = Number(process.env.AI_STUCK_MS || 5 * 60 * 1000);
const SETTINGS = path.join(DIR, 'ai_settings.json');
// 設定頁改的上限（0–3）優先；環境變數給測試用
const helperMax = () => {
  const v = readJson(SETTINGS, {}).helperMax;
  return Number.isInteger(v) ? v : Number(process.env.AI_HELPER_MAX || 3);
};
export const ROLES = ['總管', '探索員', '業務流程員', '缺陷員', '文件員'];

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
export function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

class UserError extends Error {}
class FullError extends Error {}
const [cmd, ...rest] = process.argv.slice(2);
const flag = (k) => rest.includes(`--${k}`);
const arg = (k, d) => {
  const hit = rest.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.slice(k.length + 3) : d;
};
const num = (k) => {
  const v = arg(k);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new UserError(`--${k} 要是數字：${v}`);
  return n;
};

function event(role, type, text) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.appendFileSync(EVENTS, JSON.stringify({ at: new Date().toISOString(), role, type, text }) + '\n');
}

function logHandoff(entry) {
  fs.mkdirSync(DIR, { recursive: true });
  const ticket = arg('ticket');
  fs.appendFileSync(HANDOFFS, JSON.stringify({ at: new Date().toISOString(), ...entry, ...(ticket ? { ticket } : {}) }) + '\n');
}

function handoff() {
  const from = arg('from'), to = arg('to'), say = arg('say');
  if (!ROLES.includes(from) || !ROLES.includes(to)) throw new UserError(`--from、--to 要是 ${ROLES.join('／')}`);
  if (from === to) throw new UserError('--from 和 --to 不能是同一位');
  if (!say) throw new UserError('handoff 要帶 --say');
  logHandoff({ type: '交接', from, to, text: say });
}

// 臨時支援：掛在原負責人底下，代號取最小沒人用的「臨時N」
function helper() {
  const role = arg('role'), task = arg('task');
  if (!ROLES.includes(role)) throw new UserError(`--role 要是 ${ROLES.join('／')}`);
  if (!task) throw new UserError('helper 要帶 --task');
  const s = readJson(STATUS, { roles: {} });
  s.helpers ||= [];
  const max = helperMax();
  if (s.helpers.length >= max) throw new FullError(`臨時支援已滿（同時最多 ${max} 位）`);
  let n = 1;
  while (s.helpers.some((h) => h.id === `臨時${n}`)) n++;
  const h = { id: `臨時${n}`, under: role, task, at: new Date().toISOString(), ...(arg('ticket') ? { ticket: arg('ticket') } : {}) };
  s.helpers.push(h);
  writeJson(STATUS, s);
  logHandoff({ type: '叫出臨時支援', from: '總管', to: h.id, under: role, text: task });
  return h;
}

function helperDone() {
  const id = arg('id');
  const s = readJson(STATUS, { roles: {} });
  const h = (s.helpers || []).find((x) => x.id === id);
  if (!h) throw new UserError(`沒有這位臨時支援：${id}`);
  s.helpers = s.helpers.filter((x) => x.id !== id);
  writeJson(STATUS, s);
  logHandoff({ type: '收回臨時支援', from: h.id, to: h.under, under: h.under, text: arg('note', h.task) });
}

export function readHandoffs(limit = 20) {
  let lines = [];
  try { lines = fs.readFileSync(HANDOFFS, 'utf8').split('\n').filter(Boolean); } catch {}
  return lines.slice(-limit).reverse().flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
}

function update() {
  const role = arg('role');
  if (!ROLES.includes(role)) throw new UserError(`--role 要是 ${ROLES.join('／')}`);
  const s = readJson(STATUS, { roles: {} });
  s.roles ||= {};
  const now = new Date().toISOString();
  const r = s.roles[role] || {};
  const eta = num('eta');
  if (cmd === 'start') {
    const task = arg('task');
    if (!task) throw new UserError('start 要帶 --task');
    s.roles[role] = { state: '正在做', task, step: 0, total: num('total') ?? null, stepName: '', startedAt: now, updatedAt: now,
      etaAt: eta !== undefined ? new Date(Date.now() + eta * 60000).toISOString() : null, etaSetAt: eta !== undefined ? now : null,
      log: arg('log') ?? null };
    s.active = role;
  } else if (cmd === 'step') {
    const n = num('n');
    if (n === undefined) throw new UserError('step 要帶 --n');
    Object.assign(r, { state: '正在做', step: n, stepName: arg('name', r.stepName || ''), updatedAt: now });
    if (num('total') !== undefined) r.total = num('total');
    if (arg('log') !== undefined) r.log = arg('log');
    if (eta !== undefined) Object.assign(r, { etaAt: new Date(Date.now() + eta * 60000).toISOString(), etaSetAt: now });
    r.startedAt ||= now;
    s.roles[role] = r;
    s.active = role;
  } else if (cmd === 'wait' || cmd === 'ask') {
    const why = arg('for');
    if (!why) throw new UserError(`${cmd} 要帶 --for`);
    Object.assign(r, { state: cmd === 'wait' ? '排隊中' : '等你回覆', waitingFor: why, updatedAt: now });
    s.roles[role] = r;
    if (cmd === 'ask') event(role, '等你回覆', `${r.task ? r.task + '：' : ''}${why}`);
  } else {
    const note = arg('note', '');
    s.roles[role] = { state: '閒置', lastDone: { task: r.task || '', note, at: now }, updatedAt: now };
    if (s.active === role) delete s.active;
    event(role, '做完了', `${r.task || ''}${note ? '：' + note : ''}`);
  }
  writeJson(STATUS, s);
  return s.roles[role];
}

// 合併主動回報與自動記錄，算還要多久、可能卡住
export function snapshot(now = Date.now()) {
  const s = readJson(STATUS, { roles: {} });
  const act = readJson(ACTIVITY, { roles: {} });
  return ROLES.map((role) => {
    const r = { state: '閒置', ...(s.roles?.[role] || {}) };
    const a = act.roles?.[role];
    const last = Math.max(Date.parse(r.updatedAt || 0) || 0, Date.parse(a?.at || 0) || 0);
    let etaMin = null;
    if (r.state === '正在做') {
      if (r.etaAt) etaMin = Math.max(0, Math.round((Date.parse(r.etaAt) - now) / 60000));
      else if (r.total && r.step > 0 && r.startedAt) {
        const per = (now - Date.parse(r.startedAt)) / r.step;
        etaMin = Math.max(0, Math.round((per * (r.total - r.step)) / 60000));
      }
    }
    return {
      role, state: r.state, task: r.task || '', step: r.step ?? null, total: r.total ?? null, stepName: r.stepName || '',
      waitingFor: r.waitingFor || '', etaMin, lastDone: r.lastDone || null,
      lastAction: a?.action || '', lastActivityAt: last ? new Date(last).toISOString() : null,
      idleSec: last ? Math.round((now - last) / 1000) : null,
      maybeStuck: r.state === '正在做' && last > 0 && now - last > STUCK_MS,
      helpers: (s.helpers || []).filter((h) => h.under === role),
    };
  });
}

function show() {
  const rows = snapshot();
  if (flag('json')) return console.log(JSON.stringify(rows));
  for (const r of rows) {
    const prog = r.total ? ` 第 ${r.step}/${r.total} 步${r.stepName ? '：' + r.stepName : ''}` : '';
    const eta = r.etaMin !== null ? ` · 約 ${r.etaMin} 分鐘` : '';
    const last = r.idleSec !== null ? ` · 最後動作 ${r.idleSec} 秒前${r.lastAction ? '（' + r.lastAction + '）' : ''}` : '';
    const what = r.state === '正在做' ? r.task + prog + eta : r.waitingFor || (r.lastDone ? `上次做完：${r.lastDone.task}` : '');
    console.log(`${r.role}｜${r.maybeStuck ? '可能卡住' : r.state}｜${what}${last}`);
    for (const h of r.helpers) console.log(`  └ ${h.id}｜臨時支援｜${h.task}`);
  }
}

function showHandoffs() {
  const rows = readHandoffs(num('limit') ?? 20);
  if (flag('json')) return console.log(JSON.stringify(rows));
  for (const h of rows) console.log(`${h.at.slice(5, 16).replace('T', ' ')}｜${h.type}｜${h.from} → ${h.to}｜${h.text}${h.ticket ? `（${h.ticket}）` : ''}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (cmd === 'show') show();
    else if (cmd === 'handoffs') showHandoffs();
    else if (cmd === 'handoff') handoff();
    else if (cmd === 'helper') console.log(flag('json') ? JSON.stringify(helper()) : helper().id);
    else if (cmd === 'helper-done') helperDone();
    else if (['start', 'step', 'wait', 'ask', 'done'].includes(cmd)) {
      const r = update();
      if (flag('json')) console.log(JSON.stringify(r));
    } else throw new UserError('用法：start｜step｜wait｜ask｜done｜show｜handoff｜helper｜helper-done｜handoffs（說明在檔案開頭）');
  } catch (e) {
    console.error(`[AI 即時進度] ${e.message}`);
    process.exitCode = e instanceof UserError ? 2 : e instanceof FullError ? 3 : 1;
  }
}
