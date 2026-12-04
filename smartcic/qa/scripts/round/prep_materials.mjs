/**
 * 材料包開跑前準備（一個指令）：重新登入 → 補代碼表 → 灌 資產組態與風險、IPAM 種子 → 環境檢查。
 * 每步印結果，任何一步失敗就停並說要做什麼；每一步都可以重複執行（已經有的跳過）。
 * 契約：專案管理/契約_材料包加速.md（10-30 手動做了 5 步，中間還因為登入過期失敗一次）
 *
 * 用法（專案根目錄）：node scripts/round/prep_materials.mjs [--module=assetsmanager,…]（只做這些模組的種子）
 * 做完直接開跑：node scripts/explore/explore.mjs --parallel=7（環境檢查 1 小時內有效，過了 explore 會自己重做）
 * ⚠️ 會寫資料（代碼表、種子）；不要在材料包點進去送出跑的時候執行。
 */
import { spawnSync } from 'node:child_process';

const STEPS = [
  { name: '重新登入', cmd: 'npx', args: ['playwright', 'test', '--project=agents-setup'], fix: '看 .env 的帳密、受測系統開得了嗎' },
  { name: '補代碼表（IPAM、資產組態與風險要用）', cmd: process.execPath, args: ['scripts/seed/seed_syscode.mjs', '--apply'], fix: '看上面的失敗原因；admin 沒有系統層級代碼權限時要請開發跑 load_syscode --sync' },
  { name: '資產組態與風險 種子', cmd: process.execPath, args: ['scripts/seed/seed_gcb.mjs'], fix: '看上面哪一筆建失敗', modules: ['gcb'] },
  { name: 'IPAM 種子', cmd: process.execPath, args: ['scripts/seed/seed_ipam.mjs'], fix: '看上面哪一筆建失敗；代碼表要先補', modules: ['ipamFixed', 'ipamMobile'] },
  { name: '環境檢查', cmd: process.execPath, args: ['scripts/jobs/env_check.mjs'], fix: '照上面「請你手動處理」做', check: true },
];

// --module=assetsmanager,…（run_round -Modules 傳進來）：只做這些模組要用的種子，環境檢查也只看這些模組。
// 11-04 只測資產管理，卻因為 IPAM 種子 auto-split 回 500 整個探索即測試不跑
const MODULES = (process.argv.find((a) => a.startsWith('--module='))?.slice(9) || '').split(',').filter(Boolean);

const started = Date.now();
for (const [i, s] of STEPS.entries()) {
  console.log(`\n━━ ${i + 1}/${STEPS.length} ${s.name} ━━`);
  if (MODULES.length && s.modules && !s.modules.some((m) => MODULES.includes(m))) {
    console.log(`⏭ 跳過（這次只測 ${MODULES.join('、')}）`);
    continue;
  }
  // npx 在 Windows 是 .cmd，要 shell 才叫得起來
  const args = s.check && MODULES.length ? [...s.args, `--module=${MODULES.join(',')}`] : s.args;
  const r = spawnSync(s.cmd, args, { windowsHide: true, encoding: 'utf8', shell: s.cmd === 'npx', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  console.log(out.trim().split(/\r?\n/).slice(-12).join('\n'));
  // 種子程式失敗時有的不改結束碼，只印「失敗 N」：兩種都算失敗
  const failedCount = Number(out.match(/失敗 (\d+)/)?.[1] || 0);
  const notReady = s.check && /⛔/.test(out);
  if (r.status !== 0 || failedCount > 0 || /✗/.test(out) || notReady) {
    console.log(`\n⛔ 停在「${s.name}」${r.status !== 0 ? `（結束碼 ${r.status}）` : ''}。要處理：${s.fix}`);
    console.log('處理完重下 node scripts/round/prep_materials.mjs（做過的步驟會跳過已經有的）');
    setTimeout(() => process.exit(1), 200);
    break;
  }
  console.log(`✅ ${s.name}`);
  if (i === STEPS.length - 1) {
    console.log(`\n準備好了（${Math.round((Date.now() - started) / 1000)} 秒）。開跑：node scripts/explore/explore.mjs --parallel=7`);
    setTimeout(() => process.exit(0), 200);
  }
}
