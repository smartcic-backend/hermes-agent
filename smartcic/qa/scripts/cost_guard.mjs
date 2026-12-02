// 花費上限：5 位員工（Hermes profiles）從 --since 起的估計花費加總，超過上限就停掉所有 AI。
// 超過時：還沒做完的看板卡全部 block、`hermes gateway stop`（派卡與員工都停），寫 state/cost_guard.json。
// 花費來源同辦公室外掛：各 profile state.db 的 sessions.estimated_cost_usd（Gemini 估價，非帳單）。
//
//   node scripts/cost_guard.mjs [--limit-twd=1000] [--since=<ISO 或 epoch 秒>] [--interval=60] [--once]
//   不給 --since：沿用 state/cost_guard.json 的 since，沒有就從現在算。
// 結束碼：0 沒超過（--once）；3 已超過並停掉；1 錯誤。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin, hermesHome } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES_DIR = hermesHome();
const HERMES = hermesBin();
const STATE = path.join(ROOT, 'state', 'cost_guard.json');
const USD_TWD = 32;

const argv = process.argv.slice(2);
const arg = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const prev = (() => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return {}; } })();
const sinceRaw = arg('since');
const since = sinceRaw ? (/^\d+(\.\d+)?$/.test(sinceRaw) ? Number(sinceRaw) : Date.parse(sinceRaw) / 1000) : prev.since || Date.now() / 1000;
const limit = Number(arg('limit-twd', prev.limitTwd || 1000));
const interval = Number(arg('interval', 60));

function spend() {
  // 用 python 內建 sqlite3 讀（node 版本不一定有 node:sqlite）；唯讀開
  const py = `
import sqlite3,glob,json,sys
out={}
for p in glob.glob(sys.argv[1]+'/profiles/*/state.db'):
    try:
        db=sqlite3.connect('file:'+p+'?mode=ro',uri=True)
        out[p.replace('\\\\','/').split('/')[-2]]=db.execute('select coalesce(sum(estimated_cost_usd),0) from sessions where started_at>=?',(float(sys.argv[2]),)).fetchone()[0]
    except Exception as e: out[p]=str(e)
print(json.dumps(out))`;
  const r = spawnSync('python', ['-c', py, HERMES_DIR, String(since)], { windowsHide: true, encoding: 'utf8' });
  if (r.status) throw new Error(r.stderr);
  const per = JSON.parse(r.stdout);
  const usd = Object.values(per).filter((v) => typeof v === 'number').reduce((a, b) => a + b, 0);
  return { per, usd, twd: Math.round(usd * USD_TWD) };
}

function stopAll() {
  const list = spawnSync(HERMES, ['kanban', 'list', '--json'], { windowsHide: true, encoding: 'utf8' });
  let open = [];
  try { open = JSON.parse(list.stdout).filter((c) => ['running', 'ready', 'todo'].includes(c.status)).map((c) => c.id); } catch {}
  if (open.length) spawnSync(HERMES, ['kanban', 'block', open[0], ...(open.length > 1 ? ['--ids', ...open.slice(1)] : []), '--', `花費上限 NT$${limit} 到了（cost_guard）`], { windowsHide: true, encoding: 'utf8' });
  const g = spawnSync(HERMES, ['gateway', 'stop'], { windowsHide: true, encoding: 'utf8' });
  return { blocked: open, gateway: (g.stdout + g.stderr).trim().slice(0, 300) };
}

const save = (extra) => fs.writeFileSync(STATE, JSON.stringify({ since, sinceText: new Date(since * 1000).toLocaleString('zh-TW', { hour12: false }), limitTwd: limit, ...extra }, null, 2));

for (;;) {
  const s = spend();
  const at = new Date().toLocaleTimeString('zh-TW', { hour12: false });
  if (s.twd >= limit) {
    const stopped = stopAll();
    save({ at, ...s, over: true, stopped });
    console.log(`[cost_guard] ${at} 已花 NT$${s.twd} ≥ 上限 NT$${limit}：卡 block ${stopped.blocked.length} 張、gateway 已停`);
    process.exit(3);
  }
  save({ at, ...s, over: false });
  if (argv.includes('--once')) { console.log(`[cost_guard] 已花 NT$${s.twd}／上限 NT$${limit}`); process.exit(0); }
  await new Promise((r) => setTimeout(r, interval * 1000));
}
