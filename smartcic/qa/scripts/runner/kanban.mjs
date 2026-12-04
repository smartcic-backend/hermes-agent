// node 這邊碰 Hermes 看板只走這支 → scripts/runner/kanban_adapter.py（契約_統一用Hermes看板.md）。
//   kanban('enqueue', { job, title }) → adapter 印的 JSON（失敗回 { ok:false, why }）
//   queueMode()                       → QA_QUEUE=kanban 才走看板；預設 direct（舊做法：start.mjs 直接開 run_job）
//   hermesPython()                    → 跑 adapter 用的 Python：HERMES_PYTHON → Windows 上 Hermes 安裝的 venv → python3
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { paths } from '../lib/paths.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ADAPTER = path.join(HERE, 'kanban_adapter.py');
// 環境變數沒設就讀專案根目錄 .env 的 QA_QUEUE（辦公室按鈕、接單（flow/intake.mjs）、job_closer 都走同一個開關）
function fromDotenv(key) {
  try {
    const line = fs.readFileSync(paths.root('.env'), 'utf8').split(/\r?\n/).find((l) => l.trim().startsWith(`${key}=`));
    return line ? line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '') : '';
  } catch { return ''; }
}
// 單元測試（node --test 會設 NODE_TEST_CONTEXT，測試叫起的子程序也帶著）沒明確設 QA_QUEUE＝舊模式、不讀 .env：
// 12-01 切換後，舊模式的測試讀到 .env 的 kanban，把假工單、假問題卡寫進真的看板（假工單還被 qa_runner 接去跑）
export const queueMode = () => (process.env.QA_QUEUE ?? (process.env.NODE_TEST_CONTEXT ? 'direct' : fromDotenv('QA_QUEUE')) ?? 'direct').toLowerCase() || 'direct';

let cached;
export function hermesPython() {
  if (process.env.HERMES_PYTHON) return process.env.HERMES_PYTHON;
  if (cached) return cached;
  if (process.platform === 'win32') {
    // %LOCALAPPDATA%\hermes\installs\<id>\environments\<id>\venv\Scripts\python.exe，有好幾份取最新的
    const base = path.join(process.env.LOCALAPPDATA || '', 'hermes', 'installs');
    const found = [];
    for (const a of fs.existsSync(base) ? fs.readdirSync(base) : []) {
      const envs = path.join(base, a, 'environments');
      for (const b of fs.existsSync(envs) ? fs.readdirSync(envs) : []) {
        const py = path.join(envs, b, 'venv', 'Scripts', 'python.exe');
        if (fs.existsSync(py)) found.push([fs.statSync(py).mtimeMs, py]);
      }
    }
    cached = found.sort((x, y) => y[0] - x[0])[0]?.[1];
  }
  return (cached ||= 'python3');
}

const flags = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `--${k}=${v}`);

export function kanban(cmd, opts = {}, { timeout = 60_000 } = {}) {
  const r = spawnSync(hermesPython(), ['-I', ADAPTER, cmd, ...flags(opts)], { encoding: 'utf8', windowsHide: true, timeout, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.error) return { ok: false, why: `叫不到 Hermes 的 Python（${hermesPython()}）：${r.error.message}` };
  const line = String(r.stdout || '').trim().split('\n').pop();
  try { return JSON.parse(line); } catch { return { ok: false, why: (r.stderr || r.stdout || `結束碼 ${r.status}`).trim().split('\n').pop() }; }
}

// run_job 開跑時叫：另開一支陪跑程序（每分鐘心跳；認領沒了就砍 run_job 整棵程序樹）。
// 不 detached：run_job 被砍時它跟著走。用另一支程序是因為流程步驟多半是 spawnSync，node 的計時器會被卡住。
export function startKeepalive({ card, lock, pid = process.pid, ttl, every = 60 }) {
  const p = spawn(hermesPython(), ['-I', ADAPTER, 'keepalive', ...flags({ card, lock, pid, ttl, every })], { stdio: 'ignore', windowsHide: true });
  p.unref();
  return p;
}
