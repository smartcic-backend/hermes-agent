// git 共用（D3，12-01）：找 git 執行檔、拉 GitHub main。會動 git 的地方都經過 git 鎖（scripts/file_lock.mjs）。
//
//   git(args, opts)        → spawnSync 結果（找不到 git 時 .error 有值、stdout 是 null）
//   syncMain({ except })   → 拉 main（只快轉）；回一句說明（'' ＝拉好了或本來就是最新）
//
// 以前每張工單開跑前各拉一次（run_job.mjs）：別張單跑到一半，測試檔被換掉；兩張同時拉／commit 會撞。
// 改成開工單（scripts/flow/start.mjs startFlow）時拉，而且只在「沒有別的固定流程在跑」時拉——有在跑的就先不拉，用本機現有的跑。
// FLOW_NO_PULL=1 不拉（單元測試、離線）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withLockSync } from './file_lock.mjs';
import { liveness, readPidFile } from './proc_id.mjs';
import { flowDir } from './flow/flow_dir.mjs';
import { gitOff } from './host_role.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 用 git 的完整路徑：Hermes 環境照 PATH 找到的 git 會 EPERM（11-20 實測，可能是排在前面、不能執行的 git 殼）。GIT_EXE 可指定
export function gitExe() {
  if (process.env.GIT_EXE) return process.env.GIT_EXE;
  if (process.platform !== 'win32') return 'git';
  return ['C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\Program Files\\Git\\bin\\git.exe'].find((f) => fs.existsSync(f)) || 'git';
}
export const git = (args, { timeout = 120_000, cwd = ROOT } = {}) => spawnSync(gitExe(), args, { cwd, encoding: 'utf8', windowsHide: true, timeout });

/** 還活著的固定流程（工單 id）；except：不算這張 */
export function runningFlows({ except = '' } = {}) {
  let files;
  try { files = fs.readdirSync(flowDir()).filter((f) => f.endsWith('.pid')); } catch { return []; }
  return files.map((f) => f.slice(0, -4)).filter((id) => id !== except && liveness(readPidFile(path.join(flowDir(), `${id}.pid`)), { image: 'node' }) !== 'dead');
}

export function syncMain({ except = '', cwd = ROOT } = {}) {
  if (process.env.FLOW_NO_PULL === '1') return '設了 FLOW_NO_PULL，沒拉 GitHub';
  if (gitOff()) return '設了 QA_GIT=off，沒拉 GitHub';
  const busy = runningFlows({ except });
  if (busy.length) return `還有 ${busy.length} 張工單的固定流程在跑，先不拉 GitHub（跑到一半換掉測試檔會亂），用本機現有的跑`;
  const head = git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, timeout: 60_000 });
  if (head.error) return `執行不了 git（${head.error.code || head.error.message}，試的是 ${gitExe()}），沒拉 GitHub，用本機現有的跑`;
  const br = String(head.stdout || '').trim();
  if (br !== 'main') return `目前在 ${br}、不是 main，沒拉 GitHub`;
  try {
    const r = withLockSync('git', () => git(['pull', '--ff-only', '-q', 'origin', 'main'], { cwd, timeout: 60_000 }), { waitMs: 120_000, purpose: '拉 main' });
    if (r.error) return `拉 GitHub main 失敗，用本機現有的跑：${r.error.message}`;
    if (r.status) return `拉 GitHub main 失敗，用本機現有的跑：${(r.stderr || '').trim().split('\n').pop()}`;
    return '';
  } catch (e) { return `拉 GitHub main 沒做（${e.message}），用本機現有的跑`; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const msg = syncMain();
  console.log(msg || '已拉到 GitHub main 最新');
}
