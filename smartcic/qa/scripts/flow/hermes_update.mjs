// Hermes 是不是正在更新／更新卡在一半（11-26）：辦公室整頁擋（plugin_api.py /hermes-update）和 AI 判斷點（ask_ai.mjs）共用這一份。
//
//   hermesUpdateState() → { state: 'ok' | 'updating' | 'unfinished', detail }
//   node scripts/flow/hermes_update.mjs   → 印一行 JSON
//
// 判斷照 Hermes 自己的檔（hermes-agent/hermes_cli/update_lock.py、venv_sync.py，v0.23）：
//   updating：<hermes>/.hermes-update-in-progress 存在，第 1 行的 pid 還活著（或檔案是空的、剛建 60 秒內）
//   unfinished：沒在更新，但 <hermes>/installs/*/source-completion-pending 還在＝更新做到一半失敗。
//     11-26 實例：HermesDashboard 排程佔住檔案 → 更新 WinError 5 存取被拒 → Hermes 擋掉所有 AI 呼叫（Gateway draining: update_paused），
//     寫測試時才看到「AI 沒回答」。這種不會自己好：暫停 HermesDashboard → 跑一次 hermes → 再開排程。
// Hermes 改了檔名或格式，這裡會一直回 ok（不擋）＝退回原本的行為，不會誤擋。
import fs from 'node:fs';
import { hm } from '../lib/clock.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesHome } from '../lib/hermes_paths.mjs';

// 怎麼修看平台：Windows 本機（桌面版＋HermesDashboard 排程）vs Linux 伺服器容器（12-03：.112 的 hermes 容器沒有工作排程器）
export const FIX_STEPS = process.platform === 'win32'
  ? ['打開「工作排程器」，找到 HermesDashboard，按「結束」', '執行一次任何 hermes 指令（例如在終端機打 hermes --version），等它跑完更新', '回工作排程器對 HermesDashboard 按「執行」']
  : ['連上伺服器，執行 docker exec -it hermes hermes --version，等它跑完更新', '還是一樣：docker restart hermes 重開容器（正在跑的工單會中斷，重開後會再被接起來）'];
export const HOW_TO_FIX = FIX_STEPS.join(' → ');

const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// FLOW_HERMES_HOME：單元測試換假的 Hermes 資料夾
export function hermesUpdateState({ home = process.env.FLOW_HERMES_HOME || hermesHome(), alive = pidAlive, now = Date.now() } = {}) {
  const marker = path.join(home, '.hermes-update-in-progress');
  try {
    const st = fs.statSync(marker);
    const lines = fs.readFileSync(marker, 'utf8').replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim());
    const pid = /^\d+$/.test(lines[0]) ? Number(lines[0]) : 0;
    const started = /^\d+$/.test(lines[1] || '') ? Number(lines[1]) : 0;
    if (st.size === 0 && now - st.mtimeMs < 60_000) return { state: 'updating', detail: 'Hermes 正在更新' };
    if (pid && alive(pid)) {
      const since = started ? new Date(started * 1000) : st.mtime;
      // 正常更新幾分鐘就好；超過 30 分鐘＝卡住（或 pid 被別的程式重用了，Hermes 會比建立時間、這裡不比）
      if (now - since.getTime() > 30 * 60e3) return { state: 'unfinished', detail: `Hermes 更新超過 30 分鐘還沒好，AI 暫時叫不到。${HOW_TO_FIX}`, fix: FIX_STEPS, since: since.toISOString() };
      return { state: 'updating', detail: `Hermes 正在更新（${hm(since)} 開始）`, since: since.toISOString() };
    }
  } catch { /* 沒有標記檔＝沒在更新 */ }
  let installs = [];
  try { installs = fs.readdirSync(path.join(home, 'installs')); } catch { /* 沒有 installs */ }
  for (const d of installs) {
    const f = path.join(home, 'installs', d, 'source-completion-pending');
    if (fs.existsSync(f)) {
      return { state: 'unfinished', detail: `Hermes 更新做到一半沒完成，AI 暫時叫不到。${HOW_TO_FIX}`, fix: FIX_STEPS, since: fs.statSync(f).mtime.toISOString() };
    }
  }
  return { state: 'ok', detail: '' };
}

// 從 hermes 輸出認出「被更新擋住」：判斷點的錯誤訊息要講這個，不要只丟一行看不懂的警告
// 不收「source-update completion failed」：HermesDashboard 排程開著時每次叫 hermes 都會印、AI 照樣能答（11-26 逾時被誤判成更新擋掉）
export const BLOCKED_BY_UPDATE = /update_paused|an update is still running/;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(hermesUpdateState()));
}
