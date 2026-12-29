// 固定流程的「補種子」步驟（11-24 使用者：篩選測試開跑前，種子自動補齊）。照 run_round.mjs 第 0.5 步的對應：
//   共用（basicsetting 模組鎖，11-27 跟 run_round 11-26 同改）：seed_basicsetting（QA 帳號，所有種子都要用）；有 IPAM 時再 seed_syscode --apply（代碼表）
//     兩支都只補缺的、不改不刪（QA 帳號只動 qa_ 開頭；代碼表只新增），不會干擾別的模組。以前拿整台鎖：要等所有模組的寫入都放鎖、
//     排隊時新的模組鎖也被擋（跑篩選＝整台停下來等它）
//   各模組（模組鎖）：assetsmanager → seed_asset；ipamFixed／ipamMobile → seed_ipam（共用一把 ipamFixed 鎖）；
//                    其他模組（模組讀頁面 metadata）→ scripts/seed/seed_<代碼>.mjs；
//                    沒有種子程式的模組（換到別台多出來的）不跑，工單寫「沒有種子，只用系統原有的資料」
// 種子腳本都是「已存在跳過、缺的補」，可以重複跑。每支用 run_locked.mjs 拿鎖（等別人寫完才跑）。
// 種子失敗不擋測試：照跑，結果寫進工單；缺種子的頁篩選測試會失敗，retest.mjs 的已知比對把「找不到種子資料」當環境問題、不交 AI。
//
//   import { seedPlan, ensureSeeds } from './seed_step.mjs'
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { QA_ACCOUNTS } from '../lib/lock_scope.mjs';
import { ROOT } from '../lib/paths.mjs';
import { 模組們 } from '../lib/modules.mjs';

const IPAM = { 名稱: 'IPAM', 檔: 'seed_ipam.mjs', 鎖: 'ipamFixed' }; // 固網、行網共用同一批資料
const 特例 = { assetsmanager: { 名稱: '資產管理', 檔: 'seed_asset.mjs', 鎖: 'assetsmanager' }, ipamFixed: IPAM, ipamMobile: IPAM };
/** 這個模組的種子程式 { 名稱, 檔, 鎖 }；沒有回 null。「哪個模組跑哪支」只寫在這裡（探索 explore.mjs 也用）；檔名是 seed_<代碼>.mjs 的不用登記 */
export const 種子程式 = (code, { root = ROOT, 名稱 = code } = {}) => 特例[code]
  ?? (code !== 'basicsetting' && fs.existsSync(path.join(root, 'scripts', 'seed', `seed_${code}.mjs`)) ? { 名稱, 檔: `seed_${code}.mjs`, 鎖: code } : null);
const s = (name, script, args = [], scope = '') => ({ name, cmd: [`scripts/seed/${script}`, ...args], scope });

/** codes：模組代碼（catalog 的 code）。回要跑的種子清單（照順序）；沒有種子程式的模組是 { name, none: true }，不跑 */
export function seedPlan(codes, { root = ROOT } = {}) {
  const want = new Set(codes.filter(Boolean));
  // QA 帳號每張單都要補，用自己的鎖：只動 qa_ 帳號，跟系統設定頁上的測試、探索互不影響（12-24：用 basicsetting 的話，有人在探索系統設定，其他工單全部要等）
  const plan = [s('系統設定（QA 帳號）', 'seed_basicsetting.mjs', [], QA_ACCOUNTS)];
  if (want.has('ipamFixed') || want.has('ipamMobile')) plan.push(s('代碼表', 'seed_syscode.mjs', ['--apply'], 'basicsetting'));
  const 名稱們 = new Map(模組們({ root }).map((m) => [m.代碼, m.名稱]));
  for (const c of new Set([...Object.keys(特例), ...名稱們.keys()])) {
    if (!want.has(c) || c === 'basicsetting') continue;
    const x = 種子程式(c, { root, 名稱: 名稱們.get(c) });
    if (!x) plan.push({ name: 名稱們.get(c), none: true });
    else if (!plan.some((p) => p.cmd?.[0].endsWith(`/${x.檔}`))) plan.push(s(x.名稱, x.檔, [], x.鎖));
  }
  return plan;
}

/** 跑種子；run(item, logFile) 回結束碼（單元測試換掉）。回 { note, failed: [名稱] } */
export function ensureSeeds(codes, { root = ROOT, logDir, run = defaultRun(root) } = {}) {
  const all = seedPlan(codes, { root });
  const plan = all.filter((x) => !x.none);
  const none = all.filter((x) => x.none).map((x) => x.name);
  const failed = [];
  for (const item of plan) {
    const log = path.join(logDir, `seed_${item.name.replace(/[（）\s]/g, '')}.log`);
    if (run(item, log) !== 0) failed.push(item.name);
  }
  const ok = plan.length - failed.length;
  return { failed, note: `種子補齊 ${ok}／${plan.length}（${plan.map((x) => x.name).join('、')}）${failed.length ? `；失敗：${failed.join('、')}，看 ${path.relative(root, logDir)}/seed_*.log` : ''}${none.length ? `；${none.join('、')}沒有種子程式，只用系統原有的資料` : ''}` };
}

function defaultRun(root) {
  return (item, log) => {
    fs.mkdirSync(path.dirname(log), { recursive: true });
    const fd = fs.openSync(log, 'w');
    try {
      const args = ['scripts/jobs/run_locked.mjs', `--purpose=種子（${item.name}，篩選前補齊）`, ...(item.scope ? [`--scope=${item.scope}`] : []), '--', process.execPath, ...item.cmd];
      const r = spawnSync(process.execPath, args, { cwd: root, windowsHide: true, stdio: ['ignore', fd, fd], timeout: 30 * 60 * 1000 });
      return r.status ?? 1;
    } finally { fs.closeSync(fd); }
  };
}
