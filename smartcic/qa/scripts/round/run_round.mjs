// 一輪重測（不需要 AI）：檢查系統 → 種子 → 業務流程 →（探索即測試）→ 冒煙 → 篩選檢查 → 專門測試 →（探索）→ 快照、文件比對、回寫。
// 12-01 從舊的 PowerShell 版改寫成 Node（D8：搬到 Linux 伺服器也能跑）；舊的 PowerShell 殼 12-03 刪了。
// 步驟、log 檔名、印出來的字都跟 ps1 版一樣：辦公室靠「[0] 報告資料夾 …」「[1F] … 開始 17:56」和 <步驟代號>_*.log 判斷跑到哪。
//
// 用法（專案根目錄）：
//   node scripts/round/run_round.mjs                           # 第 0～3b 步＋第 5、6 步（第 0.5 步先建種子資料：環境一律從空的開始）
//   node scripts/round/run_round.mjs --explore                 # 再加第 4 步：重新探索（89 頁估約 3 小時，會點新增／編輯／刪除）
//   node scripts/round/run_round.mjs --workers=1               # 一次只跑一支（預設 5 支平行，10-07 實測 5 組同時跑系統撐得住）
//   --modules=assetsmanager,ipamFixed  只做這些模組（網址第一段）    --explore-test   探索即測試（設計_探索即測試.md），開跑前 .89 要先重置
//   --skip-old      不跑舊的冒煙、篩選檢查、專門測試               --no-writeback   跑完不回寫 Notion Bug Tracker「最後驗證」
//   --only-explore-test  只跑到探索即測試＋重產頁面物件           --no-docs        業務流程跑完就結束（不跑快照、文件比對、跟上一輪比、回寫）
//   --dry           只印看懂的參數、不跑
//   --fresh         探索即測試整個重跑（--redo=all）               --out-dir=<資料夾>  結果放這（round_result_card.mjs 指定，它才知道結果在哪）
// PowerShell 寫法（-Modules a,b -ExploreTest -OutDir x）也認得。
// 結果在 reports/<日期>/round[-<模組>]_<時分秒>/（11-27 起每輪一個，不互蓋）。報告、trace 含登入 token 和客戶資料，只走內部管道，不要 commit。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv, need } from '../lib/env.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

// 業務流程測試路徑裡的模組名稱（--modules 時挑業務流程測試用）；有沒有測試由 scripts/round/flow_modules.mjs 判斷
export const FLOW_NAME = { assetsmanager: '資產管理', ipamFixed: 'IPAM固網', ipamMobile: 'IPAM行網', vpnaudit: 'RAS連線查閱', basicsetting: '系統設定', vms: '弱點管理', fwaudit: 'FW規則檢視', gcb: '資產組態與風險' };

const SWITCHES = { explore: 'explore', exploretest: 'exploreTest', skipold: 'skipOld', nowriteback: 'noWriteback', onlyexploretest: 'onlyExploreTest', nodocs: 'noDocs', fresh: 'fresh', dry: 'dry' };
const VALUES = { workers: 'workers', modules: 'modules', outdir: 'outDir' };
/** --explore-test、-ExploreTest、--modules=a,b、-Modules a,b 都認得 */
export function parseArgs(argv) {
  const o = { workers: 5, modules: [] };
  for (let i = 0; i < argv.length; i++) {
    const m = String(argv[i]).match(/^--?([A-Za-z-]+)(?:=(.*))?$/s);
    if (!m) throw new Error(`看不懂的參數：${argv[i]}`);
    const key = m[1].replace(/-/g, '').toLowerCase();
    if (SWITCHES[key]) { o[SWITCHES[key]] = m[2] == null || !/^(0|false)$/i.test(m[2]); continue; }
    if (!VALUES[key]) throw new Error(`不認得的參數：${argv[i]}`);
    let v = m[2];
    if (v == null) { v = argv[++i]; if (v == null) throw new Error(`${argv[i - 1]} 要給值`); }
    if (key === 'workers') { o.workers = Number(v); if (!(o.workers >= 1)) throw new Error(`--workers 要是正整數：${v}`); }
    else if (key === 'modules') o.modules.push(...String(v).split(/[,\s]+/).filter(Boolean));
    else o.outDir = v;
  }
  if (o.onlyExploreTest) o.exploreTest = true;
  return o;
}

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hms = (d) => `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

// 真的去跑：子程序輸出導到檔案（to），stdoutOnly＝只導 stdout（ps1 的 >），其他＝stdout＋stderr（*>）
function spawnTo(cmd, args, { to, append = false, stdoutOnly = false, env } = {}) {
  let fd = null;
  if (to) { fs.mkdirSync(path.dirname(path.resolve(ROOT, to)), { recursive: true }); fd = fs.openSync(path.resolve(ROOT, to), append ? 'a' : 'w'); }
  try {
    const r = spawnSync(cmd, args, { cwd: ROOT, windowsHide: true, env: { ...process.env, ...env }, stdio: ['ignore', fd ?? 'inherit', stdoutOnly || fd == null ? 'inherit' : fd] });
    return r.status ?? 1;
  } finally { if (fd != null) fs.closeSync(fd); }
}

export const realDeps = {
  log: (s) => console.log(s),
  now: () => new Date(),
  // 設定檔在程式進入點由 loadEnv() 載入（server.env、<qa>/.env、qa profile .env）；呼叫端已放好的環境變數優先
  baseUrl: () => need('TEST_BASE_URL').trim().replace(/\/+$/, ''),
  hasNotionToken: () => !!process.env.NOTION_TOKEN,
  async httpCheck(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`遠端伺服器傳回錯誤：(${r.status})`);
    return r.status;
  },
  node: (args, o) => spawnTo(process.execPath, args, o),
  // 不經 npx（Windows 的 npx 是 .cmd，正規式裡的 | 和括號會被 cmd 吃掉，11-03 實測 0 支）
  playwright: (args, o) => spawnTo(process.execPath, [path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js'), ...args], o),
  flowModules() {
    const r = spawnSync(process.execPath, ['scripts/round/flow_modules.mjs'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    return String(r.stdout || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  },
  // 環境鎖（D23）：會改資料的步驟一次只讓一個人跑，別人在跑就排隊（env_lock 預設等 4 小時）。持有者＝這支程序
  lockAcquire(purpose, scope) {
    const r = spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'acquire', `--purpose=${purpose}`, `--pid=${process.pid}`, ...(scope ? [`--scope=${scope}`] : [])], { cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
    return r.status === 0 ? String(r.stdout || '').trim().split(/\r?\n/).pop() : null;
  },
  lockRelease: (token) => spawnSync(process.execPath, ['scripts/jobs/env_lock.mjs', 'release', `--token=${token}`], { cwd: ROOT, windowsHide: true, stdio: 'ignore' }).status,
};

class Stop extends Error { constructor(code) { super(`結束碼 ${code}`); this.code = code; } }

/** 跑一輪；回結束碼。d：外部動作（單元測試換假的） */
export async function runRound(o, d = realDeps) {
  const log = d.log, now = d.now;
  const modules = o.modules || [];
  const modList = modules;
  const workers = o.workers || 5;
  const flowMods = d.flowModules();
  const wants = (m) => !modList.length || modList.includes(m);
  const oneScope = modList.length === 1 ? modList[0] : ''; // 只有一個模組時業務流程、探索準備也用模組鎖；多個或整輪鎖整台
  const hasIpam = !modList.length || modList.some((m) => /^ipam/i.test(m));
  const t0 = now();
  // 指定模組時各寫各的資料夾（11-17）；名稱加開跑時間，同一天第二輪不蓋掉第一輪（11-27）
  const modTag = modList.length ? `-${[...modList].sort().join('+')}` : '';
  const out = o.outDir || path.relative(ROOT, paths.reports(ymd(t0), `round${modTag}_${hms(t0)}`)); // 相對專案根：log 給辦公室認、也當子程序參數
  const at = (...p) => path.join(out, ...p);
  fs.mkdirSync(path.resolve(ROOT, out), { recursive: true });
  // 平台畫面靠這行找到各步驟的細 log；改字要一起改 office_view.mjs／plugin_api.py 的 ROUND_DIR_RE
  log(`[0] 報告資料夾 ${out}`);

  // 第 0 步：系統有沒有回應（不回應就不用跑了，結果都會是逾時）
  // 「[代號] 名稱 開始 時:分」是辦公室「現在：…」認的格式（office_view.mjs STEP_RE）；下面幾處「開始」行都是為了讓畫面看得到這段在做什麼（12-11 使用者）
  log(`[0] 檢查系統 開始 ${hhmm(now())}`);
  let base;
  try { base = d.baseUrl(); } catch (e) { log(`[0] 設定有問題（不是系統掛了）：${e.message}`); return 1; }
  try { log(`[0] 系統回應 ${await d.httpCheck(`${base}/login`)}`); } catch (e) { log(`[0] 系統沒有回應：${e.message}。先確認 .89 正常再跑。`); return 1; }

  const env = {};
  const node = (args, to, opt = {}) => d.node(args, { to, env: { ...env }, ...opt });
  // 一步 Playwright：html、json、allure 報告都放 <out>/<name>/（指令上的 --reporter 會蓋掉 config 的清單，allure 要自己列）
  const runStep = (name, filter, label, w = workers, extra = []) => {
    const dir = at(name);
    log(`[${label}] ${name} 開始 ${hhmm(now())}`);
    d.playwright(['test', '--project=agents-trial', ...filter, ...extra, `--workers=${w}`, `--output=${path.join(dir, 'test-results')}`, '--reporter=list,json,html,allure-playwright'],
      { to: `${dir}.log`, env: { ...env, PLAYWRIGHT_HTML_OUTPUT_DIR: path.join(dir, 'html'), PLAYWRIGHT_JSON_OUTPUT_FILE: path.join(dir, 'results.json'), PLAYWRIGHT_HTML_OPEN: 'never' } });
    let st = {};
    try { st = JSON.parse(fs.readFileSync(path.resolve(ROOT, dir, 'results.json'), 'utf8').replace(/^﻿/, '')).stats || {}; } catch { log(`[${label}] ${name} 沒產出 results.json，看 ${dir}.log`); }
    log(`[${label}] ${name} 結束 ${hhmm(now())}：通過 ${st.expected ?? ''}、失敗 ${st.unexpected ?? ''}、不穩 ${st.flaky ?? ''}、跳過 ${st.skipped ?? ''}`);
    return st;
  };
  // 拿環境鎖才做 body；拿不到整輪退出（不默默跳過寫入步驟）。fixtures.ts 的 requireLockForWrites 靠 QA_ENV_LOCK 認得有拿鎖
  let holding = null;
  const locked = async (purpose, body, scope = '') => {
    // 鎖要是被別人拿著，這裡會等到 4 小時；沒有這行畫面就一直停在上一步
    log(`[鎖] 等環境鎖：${purpose} 開始 ${hhmm(now())}`);
    const token = d.lockAcquire(purpose, scope);
    if (!token) { log(`[鎖] 等不到環境鎖，停止（${purpose}）。node scripts/jobs/env_lock.mjs status 看是誰在用`); throw new Stop(1); }
    holding = token;
    env.QA_ENV_LOCK = token;
    try { return await body(); } finally {
      delete env.QA_ENV_LOCK;
      holding = null;
      if (d.lockRelease(token) !== 0) log(`[鎖] 「${purpose}」執行中鎖被別人接手過，這一步的結果可能受干擾`);
    }
  };
  d.onInterrupt?.(() => holding && d.lockRelease(holding)); // Ctrl+C 也放鎖

  try {
    // 第 0.5 步：種子資料（10-20 起每次都從空環境開始）。可重複跑，已有的跳過。
    // 共用的（QA 帳號、代碼表）只補缺的、不改不刪，用系統設定的模組鎖（11-26：鎖整台會讓同時開的幾輪一張張排）
    await locked('種子（共用）', () => {
      log(`[0.5] 種子資料 開始 ${hhmm(now())}`);
      if (node(['scripts/seed/seed_basicsetting.mjs'], at('0.5_種子_系統設定.log'))) log(`[0.5] 系統設定種子失敗，看 ${at('0.5_種子_系統設定.log')}`);
      // 代碼表：IPAM 種子要用（業務部門），重置後是空的（11-03）
      if (hasIpam && node(['scripts/seed/seed_syscode.mjs', '--apply'], at('0.5_種子_代碼表.log'))) log(`[0.5] 代碼表補不起來，看 ${at('0.5_種子_代碼表.log')}`);
    }, 'basicsetting');
    if (wants('assetsmanager')) await locked('種子（資產管理）', () => {
      log(`[0.5] 補種子：資產管理 開始 ${hhmm(now())}`);
      if (node(['scripts/seed/seed_asset.mjs'], at('0.5_種子_資產管理.log'))) log(`[0.5] 資產管理種子失敗，看 ${at('0.5_種子_資產管理.log')}`);
      // 補種子（11-11）：.89 沒重置、種子單被上一輪探索核可／退回／抽單了，照 state/seed_asset.json 的單號重建
      if (node(['scripts/seed/seed_asset.mjs', '--restore'], at('0.5_種子_資產管理補種子.log'))) log(`[0.5] 資產管理補種子失敗，看 ${at('0.5_種子_資產管理補種子.log')}`);
    }, 'assetsmanager');
    // 弱點管理、FW規則檢視、RAS連線查閱（11-11）：設定類資料，排程一律停用、不寄信
    for (const [code, name] of [['vms', '弱點管理'], ['fwaudit', 'FW規則檢視'], ['vpnaudit', 'RAS連線查閱']]) {
      if (!wants(code)) continue;
      await locked(`種子（${name}）`, () => {
        log(`[0.5] 補種子：${name} 開始 ${hhmm(now())}`);
        if (node([`scripts/seed_${code}.mjs`], at(`0.5_種子_${name}.log`))) log(`[0.5] ${name}種子失敗，看 ${at(`0.5_種子_${name}.log`)}`);
      }, code);
    }
    if (hasIpam) await locked('種子（IPAM）', () => {
      log(`[0.5] 補種子：IPAM 開始 ${hhmm(now())}`);
      if (node(['scripts/seed/seed_ipam.mjs'], at('0.5_種子_IPAM.log'))) log(`[0.5] IPAM 種子失敗，看 ${at('0.5_種子_IPAM.log')}`);
    }, 'ipamFixed');

    // 第 3b 步：業務流程（會建／改／刪資料，固定一次一支）。排在探索即測試前面：探索會核可／抽單種子的待審單（11-10）。
    // 開跑前核對資產管理種子：不一致＝沒重置或被改過，業務流程不跑、標環境不符（設計 §5.3）
    if (!o.onlyExploreTest) await locked('業務流程', () => {
      if (wants('assetsmanager')) log(`[3a] 核對種子 開始 ${hhmm(now())}`);
      // 測試路徑參數是正規式、彼此是「或」：指定模組時改成「_flow 或 _api 底下、路徑含模組名稱」
      const flowFilter = modList.length
        ? modList.filter((m) => flowMods.includes(m) && FLOW_NAME[m]).flatMap((m) => [`_flow[\\\\/].*${FLOW_NAME[m]}`, `_api[\\\\/].*${FLOW_NAME[m]}`])
        : ['_flow', '_api'];
      let seedOk = true;
      if (wants('assetsmanager') && node(['scripts/seed/check_seed_state.mjs'], at('3b_種子核對.log'))) {
        seedOk = false;
        log(`[3b] 環境不符：資產管理種子資料跟種子腳本建的不一樣（.89 沒重置，或被別的測試改過），業務流程不跑。看 ${at('3b_種子核對.log')} 和 0.5_種子_資產管理補種子.log`);
      }
      if (seedOk && flowFilter.length) {
        // API_MONITOR_ENABLED=false：這些測試故意打 4xx，fixtures 的 API 監控會把它當失敗
        env.API_MONITOR_ENABLED = 'false';
        const st = runStep('3b_業務流程', flowFilter, '3b', 1, ['--trace=on']);
        delete env.API_MONITOR_ENABLED;
        // 0 支＝有測試檔編譯失敗、整批沒跑（11-10），不能當成通過
        if (!((st.expected || 0) + (st.unexpected || 0) + (st.flaky || 0) + (st.skipped || 0))) log(`[3b] 業務流程一支都沒跑：看 ${at('3b_業務流程.log')} 開頭（多半是有測試檔編譯失敗）`);
        // 覆蓋率讀每支測試的 trace（所以上面要 --trace=on）；分母是資產管理的 API，這輪有跑資產管理才產（11-26）
        if (wants('assetsmanager')) {
          node(['scripts/pom-gen/api_coverage.mjs', at('3b_業務流程', 'test-results')], at('3b_資產管理API覆蓋率.md'), { stdoutOnly: true });
          log(`[3b] 資產管理 API 覆蓋率：${at('3b_資產管理API覆蓋率.md')}`);
        }
      } else if (seedOk) log(`[3b] ${modules.join(',')} 沒有業務流程測試，跳過`);
    }, oneScope);

    // 第 1E 步：探索即測試（11-03）。開跑前準備拿鎖；完整探索自己拿分模組鎖（explore.mjs），外面不能再包，不然會自己等自己
    if (o.exploreTest) {
      const modArg = modList.length ? [`--module=${modList.join(',')}`] : [];
      const prepOk = await locked('探索即測試準備', () => {
        log(`[1E] 開跑前準備 開始 ${hhmm(now())}`);
        return node(['scripts/round/prep_materials.mjs', ...modArg], at('1E_準備.log')) === 0;
      }, oneScope);
      if (!prepOk) log(`[1E] 開跑前準備沒過，探索即測試不跑；看 ${at('1E_準備.log')}`);
      else {
        log(`[1E] 探索即測試 開始 ${hhmm(now())}`);
        // --round-dir：探索自己把這輪的 結果.md／結果.json、各模組頁面物件清單寫進這輪資料夾（11-27）
        node(['scripts/explore/explore.mjs', '--parallel=7', ...modArg, ...(o.fresh ? ['--redo=all'] : []), `--round-dir=${out}`], at('1E_探索即測試.log'));
        let last = '';
        try { last = fs.readFileSync(path.resolve(ROOT, at('1E_探索即測試.log')), 'utf8').split(/\r?\n/).filter((l) => l.includes('探索即測試：')).pop() || ''; } catch { /* 沒 log */ }
        log(`[1E] 探索即測試 結束 ${hhmm(now())}：${last}`);
        if (fs.existsSync(path.resolve(ROOT, at('1E_探索即測試', '結果.md')))) log(`[1E] 結果：${at('1E_探索即測試', '結果.md')}`);
        else log(`[1E] 探索即測試沒產出結果，看 ${at('1E_探索即測試.log')}`);
        // 第 1F 步：用這輪探索重產頁面物件；只產有業務流程測試的模組（11-18）
        const pomMods = modList.length ? modList.filter((m) => flowMods.includes(m)) : flowMods;
        if (!pomMods.length) log(`[1F] ${modules.join(',')} 沒有業務流程測試，不重產頁面物件`);
        else {
          log(`[1F] 重產頁面物件 開始 ${hhmm(now())}`);
          const only = `--only=${pomMods.map((m) => `/${m}/`).join(',')}`;
          node(['scripts/pom-gen/regen_pom.mjs', '--skip-fresh', only, `--out=${at('1F_頁面物件_補產.md')}`], at('1F_頁面物件.log'));
          const r = node(['scripts/pom-gen/regen_pom.mjs', '--list-only', only, `--out=${at('1F_頁面物件.md')}`], at('1F_頁面物件.log'), { append: true });
          log(`[1F] 重產頁面物件 結束 ${hhmm(now())}${r ? '（有頁失敗，看 1F_頁面物件.log）' : ''}：視窗清單 ${at('1F_頁面物件.md')}`);
        }
      }
    }
    if (o.onlyExploreTest) { log(`完成（-OnlyExploreTest：只跑到探索即測試）。報告在 ${out}`); return 0; }

    if (!o.skipOld && !modList.length) {
      runStep('1_冒煙', ['_pom_smoke'], '1');
      // IPAM 有限流（平行跑一直 429），拆出來用 1 個 worker 跑（11-20）
      env.FILTER_IPAM = 'skip'; runStep('2_篩選檢查', ['_data'], '2');
      env.FILTER_IPAM = 'only'; runStep('2b_篩選檢查_IPAM', ['_data'], '2b', 1);
      delete env.FILTER_IPAM;
    }
    // 專門測試三個資料夾都是資產管理的；要整段資料夾名稱對上（只寫「資產盤點」會連冒煙一起跑，11-03）
    if (!o.skipOld && wants('assetsmanager')) runStep('3_專門測試', ['[\\\\/]_匯入[\\\\/]', '[\\\\/]查詢與報表[\\\\/]', '[\\\\/]資產盤點[\\\\/]'], '3');

    let before = '';
    if (o.explore) await locked('探索', () => {
      // 第 4 步：範圍內、可以探索的頁面（config/explore_pages.txt）
      let pages = fs.readFileSync(path.join(ROOT, 'config', 'explore_pages.txt'), 'utf8').replace(/^﻿/, '').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
      if (modList.length) pages = pages.filter((p) => modList.some((m) => p.toLowerCase().startsWith(`/${m.toLowerCase()}/`)));
      // 探索會覆蓋 state/deep-explore/，先備份成「上一次」，跑完才比得出差異
      const t = now();
      before = path.relative(ROOT, paths.state(`deep-explore-before-${ymd(t).replace(/-/g, '')}-${pad(t.getHours())}${pad(t.getMinutes())}`));
      fs.cpSync(paths.state('deep-explore'), path.resolve(ROOT, before), { recursive: true });
      log(`[4] 探索 ${pages.length} 頁 開始 ${hhmm(now())}（上一次的結果備份在 ${before}）`);
      const failed = pages.filter((p) => node(['scripts/explore/deep_explore.mjs', `--page=${p}`], at('4_探索.log'), { append: true }) !== 0);
      log(`[4] 探索結束 ${hhmm(now())}：成功 ${pages.length - failed.length}、失敗 ${failed.length}`);
      // 失敗的頁留的是舊結果，比較會顯示「沒差異」但其實沒比到（10-07 VPN 斷線）
      if (failed.length) { fs.writeFileSync(path.resolve(ROOT, at('4_探索失敗頁.txt')), failed.join('\n') + '\n'); log(`    失敗頁清單：${at('4_探索失敗頁.txt')}（VPN／系統正常後補跑）`); }
      node(['scripts/explore/diff_explore.mjs', before, path.relative(ROOT, paths.state('deep-explore'))], at('4_探索比較.md'), { stdoutOnly: true });
      log(`[4] 跟上一次的比較：${at('4_探索比較.md')}（「不見了」要看是不是整頁改版或資料造成的）`);
    });

    if (o.noDocs) { log(`完成（-NoDocs：跑到業務流程就結束）。報告在 ${out}`); return 0; }

    // 第 5 步：整頁快照（唯讀，約 3 分）＋「要更新文件的頁面」清單
    log(`[5] 整頁快照 開始 ${hhmm(now())}`);
    const diffArgs = o.explore ? [`--explore-old=${before}`] : [];
    if (modList.length) {
      // 只跑幾個模組（11-27）：只拍這些模組的頁、拍在這輪資料夾——state/page-snapshots/<日期>/ 要留全站的
      const scope = `--only=${modList.map((m) => `/${m}/`).join(',')}`;
      node(['scripts/explore/page_snapshot.mjs', at('5_整頁快照'), scope], at('5_整頁快照.log'));
      node(['scripts/doc/diff_pages.mjs', `--snap-new=${at('5_整頁快照')}`, scope, ...diffArgs], at('5_要更新文件的頁面.md'), { stdoutOnly: true });
    } else {
      node(['scripts/explore/page_snapshot.mjs'], at('5_整頁快照.log'));
      node(['scripts/doc/diff_pages.mjs', ...diffArgs], at('5_要更新文件的頁面.md'), { stdoutOnly: true });
    }
    log(`[5] 要更新文件的頁面：${at('5_要更新文件的頁面.md')}（「要看的」逐頁對截圖改文件；「大概不用改」多半是資料）`);

    // 第 6 步：操作說明 vs 畫面（doc_check 只會比全站，只跑幾個模組時先不跑，11-27）
    if (modList.length) {
      fs.writeFileSync(path.resolve(ROOT, at('6_文件vs畫面.md')), `# 文件 vs 畫面\n\n這輪只跑 ${modList.join('、')}，沒比對任何一份（doc_check 只能比全站）。要比請跑全站輪次，或 node scripts/doc/doc_check.mjs --doc=<文件> --page=<頁>。\n`);
      log('[6] 只跑部分模組，文件 vs 畫面跳過');
    } else {
      node(['scripts/doc/doc_check.mjs', '--all'], at('6_文件vs畫面.md'), { stdoutOnly: true });
      log(`[6] 操作說明要改的：${at('6_文件vs畫面.md')}（「更版造成」那張表就是要改的文件）`);
    }
    // 跟上一輪比（10-28）：「連續失敗」那張表就是腳本待修清單
    node(['scripts/round/compare_rounds.mjs', out], at('跟上一輪比.md'), { stdoutOnly: true });
    log(`跟上一輪比：${at('跟上一輪比.md')}（「連續失敗」每一列都要分類處理）`);
    // Notion Bug Tracker「最後驗證」回寫（契約_Notion最後驗證回寫.md）；.env 沒有 NOTION_TOKEN 就跳過
    if (!o.noWriteback && d.hasNotionToken()) {
      const r = node(['scripts/notion/notion_writeback.mjs', `--round=${out}`, '--apply'], at('Notion回寫.log'));
      log(`Notion 回寫：${r === 0 ? '完成' : `失敗（結束碼 ${r}）`}，看 ${at('Notion回寫.log')}`);
    }
    // 一頁總報告（11-17）：平台「看報告」開這頁
    node(['scripts/round/round_report.mjs', `--dir=${out}`], null, { stdoutOnly: true, quiet: true });
    log(`完成。報告在 ${at('報告.html')}`);
    return 0;
  } catch (e) {
    if (e instanceof Stop) return e.code;
    throw e;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`[run_round] ${e.message}`); process.exit(2); }
  if (o.dry) { console.log(JSON.stringify(o)); process.exit(0); } // --dry：只印看懂的參數（驗參數解析用）
  loadEnv(); // 直接執行也讀得到 server.env／qa profile .env；子程序（Playwright、種子）繼承這份環境
  process.chdir(ROOT);
  let onInt = () => {};
  process.on('SIGINT', () => { try { onInt(); } finally { process.exit(130); } });
  const deps = { ...realDeps, onInterrupt: (fn) => { onInt = fn; },
    // round_report 的輸出不要（ps1 版是 | Out-Null）
    node: (args, opt = {}) => (opt.quiet ? spawnSync(process.execPath, args, { cwd: ROOT, windowsHide: true, stdio: 'ignore', env: { ...process.env, ...opt.env } }).status ?? 1 : realDeps.node(args, opt)) };
  process.exitCode = await runRound(o, deps);
}
