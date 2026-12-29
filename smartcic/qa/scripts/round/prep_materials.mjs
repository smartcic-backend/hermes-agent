/**
 * 環境重置後的準備（一個指令）：重新登入 → 補種子 → 環境檢查。任何一步失敗就停並說要做什麼；可以重複執行（已經有的跳過）。
 * 哪個模組跑哪支種子、拿什麼鎖，跟工單開跑前同一份：scripts/flow/seed_step.mjs。
 *
 * 用法（專案根目錄）：node scripts/round/prep_materials.mjs [--module=assetsmanager,…]（只做這些模組；沒給＝全部模組）
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { ensureSeeds } from '../flow/seed_step.mjs';
import { 模組們 } from '../lib/modules.mjs';
import { paths } from '../lib/paths.mjs';

const only = (process.argv.find((a) => a.startsWith('--module='))?.slice(9) || '').split(',').filter(Boolean);
const run = (cmd, args) => spawnSync(cmd, args, { windowsHide: true, stdio: 'inherit', shell: cmd === 'npx' }).status === 0; // npx 在 Windows 是 .cmd，要 shell 才叫得起來

const STEPS = [
  ['重新登入', () => run('npx', ['playwright', 'test', '--project=agents-setup']), '看 .env 的帳密、受測系統開得了嗎'],
  ['補種子', () => {
    const r = ensureSeeds(only.length ? only : 模組們().map((m) => m.代碼), { logDir: paths.state('prep_seeds') });
    console.log(r.note);
    return !r.failed.length;
  }, '看上面列的 log'],
  ['環境檢查', () => { // 結束碼只代表有沒有查完；能不能開跑看它寫的結果檔
    if (!run(process.execPath, ['scripts/jobs/env_check.mjs', ...(only.length ? [`--module=${only.join(',')}`] : [])])) return false;
    const e = JSON.parse(fs.readFileSync(paths.state('env-check.json'), 'utf8'));
    return e.syscodeLoaded && e.modules.filter((m) => !only.length || only.includes(m.module)).every((m) => m.verdict === '可以做');
  }, '照上面「請你手動處理」做'],
];
for (const [i, [name, go, fix]] of STEPS.entries()) {
  console.log(`\n━━ ${i + 1}/${STEPS.length} ${name} ━━`);
  if (go()) { console.log(`✅ ${name}`); continue; }
  console.log(`\n⛔ 停在「${name}」。要處理：${fix}。處理完重下同一個指令`);
  process.exitCode = 1;
  break;
}
