// 拿環境鎖 → 跑一個指令 → 放鎖，一個指令做完（契約_環境鎖.md）。寫資料的步驟一律用這支，不要自己分三步拿鎖。
// 鎖綁這支 node 自己的 PID：不用 Git Bash 的 /proc/$$/winpid，PowerShell、Git Bash、Hermes 的終端機都能用；
// 中途被砍，鎖會被當殘留接手。分開下 acquire／release 時，鎖會綁到已經結束的 shell，等於沒鎖（11-05 踩過）。
//
//   node scripts/jobs/run_locked.mjs --scope=assetsmanager --purpose="業務流程 04_網段" -- npx playwright test "tests/specs/_api/資產管理/04_網段.api.spec.ts" --project=agents-trial --workers=1
//   node scripts/jobs/run_locked.mjs --purpose=種子 -- node scripts/seed/seed_asset.mjs        （不帶 --scope＝整台鎖）
//   --env=API_MONITOR_ENABLED=false（可重複）：給指令加環境變數，PowerShell 也能用（不用 bash 的 K=V 前綴寫法）
//
// --scope 用模組代碼（例：assetsmanager），不要填中文。--wait-min 最多等幾分鐘（預設 240）。
// 結束碼：指令本身的結束碼；拿不到鎖時是 env_lock 的結束碼（2＝等太久）。
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';

const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
const opts = sep < 0 ? argv : argv.slice(0, sep);
const cmd = sep < 0 ? [] : argv.slice(sep + 1);
const opt = (k) => opts.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);

if (!cmd.length || !opt('purpose')) {
  console.error('用法：node scripts/jobs/run_locked.mjs [--scope=<模組代碼>] --purpose="…" [--wait-min=240] [--env=K=V] -- <指令…>');
  process.exit(2);
}

const lockArgs = ['scripts/jobs/env_lock.mjs', 'acquire', `--purpose=${opt('purpose')}`, `--pid=${process.pid}`];
if (opt('scope')) lockArgs.push(`--scope=${opt('scope')}`);
if (opt('wait-min')) lockArgs.push(`--wait-min=${opt('wait-min')}`);
const got = spawnSync(process.execPath, lockArgs, { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const lines = (got.stdout || '').trim().split(/\r?\n/);
const token = lines.pop();
lines.forEach((l) => console.log(l));
if (got.status !== 0 || !token) {
  console.error(`[鎖] 沒拿到鎖（結束碼 ${got.status}）；node scripts/jobs/env_lock.mjs status 看誰在用`);
  process.exit(got.status || 1);
}
console.log(`[鎖] 拿到 ${opt('scope') || '整台'}，開始：${cmd.join(' ')}`);

const release = () => spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'release', `--token=${token}`], { windowsHide: true, stdio: 'ignore' });
// 參數有空白或中文路徑時要加引號；shell:true 才找得到 Windows 上的 npx.cmd
const quote = (a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
// QA_ENV_LOCK：fixtures.ts 的 requireLockForWrites 靠它認得「有拿鎖」，沒有就讓 _api／_flow 測試直接失敗
const env = { ...process.env, QA_ENV_LOCK: token };
// 瀏覽器位置以 server.env 為準：Hermes 終端機繼承容器的 PLAYWRIGHT_BROWSERS_PATH（Hermes 自己的舊 Chromium），
// loadEnv 又「已有的不蓋」，不在這裡蓋掉的話 AI 直接測會找不到瀏覽器（12-17 聊天窗直接測踩到；排程、辦公室也是各自蓋）
const fileEnv = loadEnv({ env: {} });
if (fileEnv.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync(fileEnv.PLAYWRIGHT_BROWSERS_PATH)) env.PLAYWRIGHT_BROWSERS_PATH = fileEnv.PLAYWRIGHT_BROWSERS_PATH;
for (const kv of opts.filter((a) => a.startsWith('--env='))) {
  const [k, ...v] = kv.slice(6).split('=');
  env[k] = v.join('=');
}
// npx playwright 直接用目前的 node 跑 node_modules 裡的 cli.js，不經 shell／PATH：Hermes 環境照 PATH 找到的程式會「存取被拒」（11-20 篩選工單連三次沒跑起來）
const pwCli = new URL('../../node_modules/@playwright/test/cli.js', import.meta.url);
const direct = cmd[0] === 'npx' && cmd[1] === 'playwright' && fs.existsSync(pwCli);
const child = direct
  ? spawn(process.execPath, [fileURLToPath(pwCli), ...cmd.slice(2)], { windowsHide: true, stdio: 'inherit', env })
  : spawn(cmd.map(quote).join(' '), { windowsHide: true, shell: true, stdio: 'inherit', env });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code, signal) => {
  release();
  console.log(`[鎖] 已放鎖（指令結束碼 ${code ?? signal}）`);
  process.exit(code ?? 1);
});
