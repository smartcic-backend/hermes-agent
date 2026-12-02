// 開跑前檢查（env_check）的快取與預跑，wake_chief 和 dispatch-job 共用（11-12 自測S1：dispatch-job 重跑檢查 49 秒卡在總管開卡前）。
//   - wake_chief 叫醒總管前：prewarm(modules) 在背景跑 env_check，跑時寫 state/env-check.running
//   - dispatch-job：ensureEnv(mods) → 快取 30 分內有效就用；預跑正在跑、涵蓋要的模組 → 等它（上限 120 秒）；否則自己跑
//
//   node scripts/env_check_cache.mjs --run --module=ipamFixed,ipamMobile   （prewarm 背景叫的就是這行；也可手動）
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ENV_FILE = path.join(ROOT, 'state', 'env-check.json');
export const MARK = path.join(ROOT, 'state', 'env-check.running');
export const FRESH_MIN = 30;
const WAIT_MAX_MS = 120_000;
const MARK_MAX_AGE_MS = 180_000;

const SCOPE_OF = { 資產管理: 'assetsmanager', 系統設定: 'basicsetting', FW規則檢視: 'fwaudit', 資產組態與風險: 'gcb', 弱點管理: 'vms', RAS連線查閱: 'vpnaudit' };
// 測試的模組代碼 → 要查哪些模組（IPAM 固網／行網一起查，同 dispatch-job 原本的規則）
export const expandScopes = (scopes) => [...new Set(scopes.filter(Boolean).flatMap((s) => (/^ipam/i.test(s) ? ['ipamFixed', 'ipamMobile'] : [s])))];
// 工單的「模組」欄（Notion 名稱）→ 模組代碼；對不到的不預跑
export const scopesOfModuleNames = (names) => expandScopes((names || []).map((n) => (/^IPAM/.test(n) ? 'ipamFixed' : SCOPE_OF[n] || null)));

// 工單背景裡的測試路徑 → 模組代碼（規則同 dispatch-job／retest_card 的 SCOPE_OF：路徑某一段是「資產管理」或 IPAM 開頭；11-12 自測S11 工單模組欄只寫 IPAM，資產管理沒預跑到）
export const scopesOfTestPaths = (text) => expandScopes((String(text || '').match(/tests\/[^\s；;（(｜。，、"'`]+/g) || [])
  .map((t) => t.split('/').find((seg) => SCOPE_OF[seg] || seg.startsWith('IPAM')))
  .map((seg) => (!seg ? null : SCOPE_OF[seg] || 'ipamFixed')));

export const readEnv = () => { try { return JSON.parse(fs.readFileSync(ENV_FILE, 'utf8')); } catch { return null; } };
const readMark = () => { try { return JSON.parse(fs.readFileSync(MARK, 'utf8')); } catch { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 背景預跑（不等）；已有活著的預跑就不再開
export function prewarm(mods) {
  const rep = readEnv();
  mods = mods.filter((x) => !(modAt(rep, x) >= Date.now() - FRESH_MIN * 60_000)); // 快取裡夠新的不預跑
  if (!mods.length) return null;
  const m = readMark();
  if (m && alive(m.pid) && Date.now() - m.startedAt < MARK_MAX_AGE_MS) return null;
  const child = spawn(process.execPath, [path.join('scripts', 'env_check_cache.mjs'), '--run', `--module=${mods.join(',')}`],
    { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  return child.pid;
}

// 某模組在快取裡查過的時間（env_check 現在每個模組各帶 checkedAt；舊快取沒有就用整份的 at）
const modAt = (rep, mod) => { const r = rep?.modules?.find((x) => x.module === mod); return r ? Date.parse(r.checkedAt || rep.at) : NaN; };

// 取得能用的檢查結果：{ rep, how: '沿用'|'等預跑'|'自己跑', status, out, waitedMs }
// 快取以模組為單位看新舊：要的模組都在 30 分內就沿用；預跑正在跑、跟要的模組有重疊 → 先等它；
// 等完（或沒預跑）只補跑還缺的模組，env_check 以模組為單位合併寫回快取（11-12 自測S11：預跑 IPAM、要 IPAM＋資產管理 → 原本不等、整組重跑 167 秒）
export async function ensureEnv(mods, okFor) {
  let rep = readEnv();
  const freshMod = (r, x, since = Date.now() - FRESH_MIN * 60_000) => modAt(r, x) >= since;
  if (mods.every((x) => freshMod(rep, x)) && okFor(rep)) return { rep, how: '沿用' };
  let waitedMs = 0;
  let since = Date.now() - FRESH_MIN * 60_000;
  const m = readMark();
  if (m && alive(m.pid) && Date.now() - m.startedAt < MARK_MAX_AGE_MS && mods.some((x) => m.modules.includes(x))) {
    const t0 = Date.now();
    while (fs.existsSync(MARK) && Date.now() - t0 < WAIT_MAX_MS && alive(m.pid)) await sleep(1000);
    waitedMs = Date.now() - t0;
    rep = readEnv();
    // 預跑查到的模組要比預跑開始時新才算（不拿預跑之前的舊結果充數）
    const missing = mods.filter((x) => !(m.modules.includes(x) ? freshMod(rep, x, m.startedAt - 1000) : freshMod(rep, x)));
    if (!missing.length) return { rep, how: '等預跑', waitedMs };
    since = m.startedAt - 1000;
  }
  // 只補跑缺的（快取裡已有、夠新的模組不重跑）
  const todo = mods.filter((x) => !freshMod(rep, x, Math.max(since, Date.now() - FRESH_MIN * 60_000)));
  const r = spawnSync(process.execPath, ['scripts/env_check.mjs', `--module=${(todo.length ? todo : mods).join(',')}`], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
  return { rep: readEnv(), how: '自己跑', status: r.status, out: (r.stderr || r.stdout || '').trim(), waitedMs, ran: todo.length ? todo : mods };
}

// CLI：寫標記 → 跑 env_check → 刪標記
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv.includes('--run')) {
  const mods = (process.argv.find((a) => a.startsWith('--module=')) || '').slice(9).split(',').filter(Boolean);
  if (!mods.length) { console.error('要給 --module=a,b'); process.exit(1); }
  fs.mkdirSync(path.dirname(MARK), { recursive: true });
  fs.writeFileSync(MARK, JSON.stringify({ pid: process.pid, modules: mods, startedAt: Date.now() }));
  let code = 1;
  try {
    code = spawnSync(process.execPath, ['scripts/env_check.mjs', `--module=${mods.join(',')}`], { windowsHide: true, cwd: ROOT, stdio: 'ignore' }).status ?? 1;
  } finally {
    const m = readMark();
    if (m && m.pid === process.pid) fs.rmSync(MARK, { force: true });
  }
  process.exit(code);
}
