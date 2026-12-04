// 常駐程式管家（12-01 使用者選「照常駐跑」）：notion_watch、job_closer 一直開著，掛了自動重開。
// Windows 本機要常駐也跑這支（12-03 起不提供工作排程器安裝腳本）；伺服器（.112）改用 Hermes cron（setup.sh 建 qa-runner／qa-notion／qa-chores／qa-backup）。
// 搬到 Linux 伺服器沒有工作排程器，由 docker compose 開這一支（restart: unless-stopped 顧管家本身）。
// 不改成 hermes cron：hermes cron 是叫 AI 做事；這幾支是不用 AI 的小程式，用常駐比較單純。
//
//   node scripts/jobs/daemons.mjs            開兩支、掛了重開；輸出各寫 state/<名稱>.log（跟 Windows 排程同一份）
//   node scripts/jobs/daemons.mjs --stdout   輸出改印在終端機（docker logs 看得到）
//
// 參數跟 Windows 排程一樣：notion_watch --interval=60 --wake、job_closer --interval=30；
// QA_QUEUE=kanban 時再加 qa_runner.py（見 daemonList）。Linux 上 Hermes 的 Python 不在 python3 的話設 HERMES_PYTHON。
// 這台接不接單（QA_ACCEPT_JOBS，D1）由兩支程式自己看，管家不管。
// 重開間隔：剛開不到 60 秒就掛＝連續失敗，等待 5→10→20…最多 300 秒；跑超過 60 秒才掛＝馬上重開（5 秒）。
// 收到 SIGTERM／SIGINT（docker stop）：把兩支一起關掉再結束，不留孤兒程序。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesPython, queueMode } from '../runner/kanban.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

const SELF = fileURLToPath(import.meta.url);

export const DAEMONS = [
  { name: 'notion_watch', args: ['scripts/notion/notion_watch.mjs', '--interval=60', '--wake'] },
  { name: 'job_closer', args: ['scripts/jobs/job_closer.mjs', '--interval=30'] },
];

// 看板模式（QA_QUEUE=kanban，D48／D49）多顧 qa_runner.py：工單的唯一啟動者，用 Hermes 的 Python 跑
// （-I、QA_NODE 指這支 node、PYTHONIOENCODING=utf-8）。
// 這時 notion_watch 只看 Bug Tracker（它自己看 QA_QUEUE），照樣要開。
export function daemonList({ mode = queueMode(), python = hermesPython } = {}) {
  if (mode !== 'kanban') return DAEMONS;
  return [...DAEMONS, {
    name: 'qa_runner',
    cmd: python(),
    args: ['-I', 'scripts/runner/qa_runner.py'],
    env: { QA_NODE: process.execPath, PYTHONIOENCODING: 'utf-8' },
  }, {
    // 看板 db 每天線上備份一次（12-02）：工單全在看板，db 掉了＝工單全沒了。沒設 QA_BACKUP_DIR 就只睡著、不備份
    name: 'kanban_backup',
    cmd: python(),
    args: ['-I', 'scripts/runner/kanban_backup.py', '--every=86400'],
    env: { PYTHONIOENCODING: 'utf-8' },
  }];
}

const stamp = () => new Date().toLocaleString('zh-TW', { hour12: false });

// 下一次重開要等多久（毫秒）。uptimeMs：這次跑了多久；fails：連續「剛開就掛」的次數（含這次）
export function nextDelay(uptimeMs, fails, { minUptime = 60000, base = 5000, max = 300000 } = {}) {
  if (uptimeMs >= minUptime) return base;
  return Math.min(max, base * 2 ** Math.max(0, fails - 1));
}

// 顧一支程式。回傳 { stop() }：停掉、不再重開，回傳 Promise 等它真的結束
// out='log' 時輸出寫 <logDir>/<名稱>.log（預設 state/）
export function supervise(d, { cwd = ROOT, out = 'log', logDir = paths.state(), log = console.log, opts = {} } = {}) {
  let child = null;
  let stopped = false;
  let fails = 0;
  let timer = null;
  let onExit = null;

  const start = () => {
    if (stopped) return;
    const startedAt = Date.now();
    let stdio = 'inherit';
    let fd = null;
    if (out === 'log') {
      fs.mkdirSync(logDir, { recursive: true });
      fd = fs.openSync(path.join(logDir, `${d.name}.log`), 'a');
      stdio = ['ignore', fd, fd];
    } else if (out === 'ignore') stdio = 'ignore';
    child = spawn(d.cmd || process.execPath, d.args, { cwd, stdio, windowsHide: true, env: { ...process.env, ...d.env } });
    if (fd != null) fs.closeSync(fd);
    log(`[${stamp()}] 管家：${d.name} 開了（pid ${child.pid}）`);
    let done = false; // 開不起來時 error 和 exit 可能都來，只處理一次
    const finish = (code, signal) => {
      if (done) return;
      done = true;
      child = null;
      if (onExit) { onExit(); onExit = null; }
      if (stopped) return;
      const up = Date.now() - startedAt;
      fails = up >= (opts.minUptime ?? 60000) ? 0 : fails + 1;
      const wait = nextDelay(up, fails, opts);
      log(`[${stamp()}] 管家：${d.name} 結束（${signal || `結束碼 ${code}`}，跑了 ${Math.round(up / 1000)} 秒），${Math.round(wait / 1000)} 秒後重開`);
      timer = setTimeout(start, wait);
    };
    child.on('exit', finish);
    child.on('error', (e) => { log(`[${stamp()}] 管家：${d.name} 開不起來：${e.message}`); finish(1, null); });
  };

  start();
  return {
    get pid() { return child?.pid ?? null; },
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (!child) return Promise.resolve();
      return new Promise((resolve) => { onExit = resolve; child.kill('SIGTERM'); });
    },
  };
}

const isMain = path.resolve(process.argv[1] || '').toLowerCase() === SELF.toLowerCase();
if (isMain) {
  const out = process.argv.includes('--stdout') ? 'inherit' : 'log';
  const kids = daemonList().map((d) => supervise(d, { out }));
  let closing = false;
  const shutdown = async (sig) => {
    if (closing) return;
    closing = true;
    console.log(`[${stamp()}] 管家：收到 ${sig}，關掉全部`);
    await Promise.all(kids.map((k) => k.stop()));
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
