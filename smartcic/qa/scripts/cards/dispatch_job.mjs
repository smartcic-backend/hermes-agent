// 總管：把一張工單派成一串看板卡，一個指令做完（契約_員工skill腳本化.md）。
// 總管只決定「誰、做什麼、什麼順序」；卡片格式（工單 id、專案資料夾、測試路徑、先後、掛 skill）由這支保證。
//
//   node .claude/skills/dispatch-job/run.mjs --job=<工單 id> \
//     --step="探索員|只探索 IPAM固網 1 頁、只做唯讀" \
//     --step="業務流程員|跑 API 測試|tests/_agents_trial/_api/IPAM/01_固網.api.spec.ts"
//
// --step 照順序寫，後一步等前一步做完（parent）；同一步要多人同時做，用「+」接在同一個 --step 裡（例「業務流程員|…|tests/a + 業務流程員|…|tests/b」）。
// 測試路徑可多個，用空白分開；有測試路徑的業務流程員卡自動掛 run-flow-card skill。
// 重複執行不會開出重複的卡（同一張工單、同一步、同一人用同一把 idempotency key）。
// 收尾不用總管：scripts/job_closer.mjs 看到這張工單的卡全做完，會自己彙整結果回寫工單。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hermesBin } from '../hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HERMES = hermesBin();
// 12-02 起 QA 的 AI 只有一個 Hermes profile（跟 flow/ask_ai.mjs 的 QA_PROFILE 同一個），每個角色都指派給它
const QA_PROFILE = process.env.QA_PROFILE || 'qa';
const PROFILE = Object.fromEntries(['總管', '探索員', '業務流程員', '缺陷員', '文件員'].map((r) => [r, QA_PROFILE]));
const SCOPE_OF = { 資產管理: 'assetsmanager', IPAM: 'ipamFixed', 系統設定: 'basicsetting', FW規則檢視: 'fwaudit', 資產組態與風險: 'gcb', 弱點管理: 'vms', RAS連線查閱: 'vpnaudit' };

const argv = process.argv.slice(2);
const arg = (k) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const steps = argv.filter((a) => a.startsWith('--step=')).map((a) => a.slice(7));
const fail = (msg) => { console.error(`[dispatch-job] ${msg}`); process.exit(2); };

const job = (arg('job') || '').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
if (!job) fail('要帶 --job=<工單 id>（32 碼）');
if (!steps.length) fail('至少一個 --step="<角色>|<要做什麼>[|<測試路徑…>]"');

const jobInfo = spawnSync(process.execPath, ['scripts/job.mjs', 'show', `--id=${job}`], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
if (jobInfo.status) fail(`讀不到工單 ${job}：${(jobInfo.stderr || jobInfo.stdout).trim()}`);
const jobTitle = (jobInfo.stdout.split('\n')[0] || '').replace(/［.*$/, '').trim();
// 工單類型（第一行「［狀態］類型｜…」）：已更版的探索員、文件員卡掛 update-card skill（d0 11-11 A4：qwen 讀規則 8 分鐘，腳本本身 10 秒）
const jobKind = (jobInfo.stdout.split('\n')[0] || '').match(/］([^｜]+)｜/)?.[1]?.trim() || '';
// 卡片標題用的短名：拿掉工單標題自己的【…】，免得變成【【…】】
const shortTitle = jobTitle.replace(/【[^】]*】/g, '').trim().slice(0, 20) || jobTitle.slice(0, 20);
// 工單背景原文放進每張卡：總管寫的「要做什麼」常把細節簡化掉（11-11 自測 B1：回寫 Notion 的指令只在背景裡，缺陷員沒看到）
const jobBackground = (jobInfo.stdout.match(/^\s*背景：(.*)$/m) || [])[1]?.trim() || '';

// 先全部檢查過再開卡，格式錯不留下半串卡
const plan = steps.map((s, i) => s.split(/\s*\+\s*(?=[^|]+\|)/).map((part) => {
  const [who, todo, testsRaw = ''] = part.split('|').map((x) => x.trim());
  if (!PROFILE[who]) fail(`第 ${i + 1} 步：不認得的角色「${who}」（可用：${Object.keys(PROFILE).join('、')}）`);
  if (!todo) fail(`第 ${i + 1} 步：「${who}」沒寫要做什麼`);
  const tests = testsRaw.split(/\s+/).filter(Boolean);
  for (const t of tests) {
    if (t.startsWith('tests/') && fs.existsSync(path.join(ROOT, t))) continue;
    // 路徑不存在：列出同資料夾有的檔、給照抄的問題卡＋工單指令（11-12 自測S16：總管試了 4 次 --help 才學會開問題卡）
    const dir = path.join(ROOT, path.dirname(t));
    const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.spec\.[jt]s$/.test(f)) : [];
    fail(`第 ${i + 1} 步：測試路徑不存在「${t}」（還沒開卡）
${have.length ? `同資料夾有：${have.join('、')}` : '這個資料夾不存在'}
不要自己猜改跑哪支。照抄兩行（<…> 換掉）：
node.exe scripts/question_card.mjs open --type=判斷 --who=使用者 --question="工單指定的測試檔不存在：${t}，要改跑哪支？" --why="測試路徑不存在，沒派工" --blocks="工單 ${job}" --fallback="先不跑，等回覆" --options="${[...have.slice(0, 3), '取消工單'].join('|')}"
node.exe scripts/job.mjs update --id=${job} --status=等人決定 --result="等人回覆：<問題卡網址或 QC 編號>"`);
  }
  const folder = tests.map((t) => t.split('/').find((seg) => SCOPE_OF[seg] || seg.startsWith('IPAM'))).find(Boolean);
  // IPAM 行網的測試標 ipamMobile（缺陷員回寫 Notion 照這個選模組頁籤；鎖是同一把 ipam，env_lock 會歸一）
  const scope = !folder ? undefined : folder.startsWith('IPAM') ? (tests.every((t) => /行網/.test(t) && !/跨/.test(t)) ? 'ipamMobile' : 'ipamFixed') : SCOPE_OF[folder];
  return { who, todo, tests, scope };
}));

// 已更版：探索員、文件員那兩步不叫 AI，開成「腳本卡」由 scripts/script_card_runner.mjs 跑 update-card（16 號 11-11 實測：探索 1.5 分、文件 28 秒，AI 做要 4～10 分）
const isUpdateJob = jobKind === '已更版';
const scriptCard = (s) => (isUpdateJob || s.todo.includes('已更版')) && ['探索員', '文件員'].includes(s.who) && !s.todo.startsWith('補種子');
// 已更版的業務流程員（沒指定測試路徑＝評估影響、重產）：先由腳本看頁面物件有沒有變，沒變就不叫 AI（scripts/flow_impact_card.mjs）
const impactCard = (s) => isUpdateJob && s.who === '業務流程員' && !s.tests.length;
// 缺陷重測、重測方式有測試路徑：開成 retest 腳本卡（scripts/retest_card.mjs 跑測試＋回寫，失敗才交 AI 分類）
const retestCard = (s) => s.who === '缺陷員' && /重測方式[：:]\s*tests\//.test(jobBackground) && /跑重現測試/.test(jobTitle);
// 探索幾頁、唯讀（不是完整一輪／種子）：開成 explore-page 腳本卡（scripts/explore_page_card.mjs，11-12 自測S7：AI 316 秒、腳本約 1 分）
const pagesOf = (s) => new Set(`${s.todo}\n${jobBackground}`.match(/\/[A-Za-z]+\/#\/[A-Za-z0-9_\-/]+/g) || []).size;
const exploreCard = (s) => s.who === '探索員' && !scriptCard(s) && (jobKind === '探索' || /探索/.test(s.todo))
  && /唯讀/.test(`${s.todo}${jobBackground}`) && !/完整一輪|種子|點進去送出/.test(s.todo) && pagesOf(s) >= 1 && pagesOf(s) <= 3;
// 業務流程員有測試路徑（跑寫入回歸）：開成 flow-run 腳本卡，script_card_runner 跑 run-flow-card，沒有 AI 終端機 600 秒上限
// （11-12 自測S22：資產管理 145 支約 20 分，AI 跑被砍兩次、從頭重跑；契約_長步驟改腳本卡.md A1）
const flowRunCard = (s) => s.who === '業務流程員' && s.tests.length > 0;
// 完整一輪／重置後某模組重測：開 round 腳本卡，直接跑 run_round.ps1（D33：用 Claude Code 測過的，不拆步驟）
const CODE_OF = { 資產管理: 'assetsmanager', IPAM固網管理: 'ipamFixed', IPAM行動網路管理: 'ipamMobile', 系統設定: 'basicsetting', 弱點管理: 'vms', FW規則檢視: 'fwaudit', RAS連線查閱: 'vpnaudit', 資產組態與風險: 'gcb' };
const jobModules = ((jobInfo.stdout.split('\n')[0] || '').split('｜')[1] || '').split(/[、,，]/).map((x) => CODE_OF[x.trim()]).filter(Boolean);
const roundCard = (s) => s.who === '探索員' && /完整一輪|重置後/.test(`${s.todo}\n${jobTitle}\n${jobBackground}`);
if (plan.flat().some(roundCard) && !/已重置/.test(`${jobBackground}\n${plan.flat().map((s) => s.todo).join('\n')}`))
  fail(`完整一輪會灌種子、寫資料，工單沒寫「.89 已重置」就不派（探索員.md 第 1 步）。照抄兩行（<…> 換掉）：
node.exe scripts/question_card.mjs open --type=環境 --who=使用者 --question=".89 重置了嗎？可以跑完整一輪（會灌種子、寫資料）嗎？" --why="工單要跑完整一輪，但沒寫已重置" --blocks="工單 ${job}" --fallback="先不跑，等回覆" --options="已重置，可以跑|還沒，等我重置|取消工單"
node.exe scripts/job.mjs update --id=${job} --status=等人決定 --result="等人回覆：<問題卡網址或 QC 編號>"`);
// 已更版：文件員緊接在業務流程員後面時併成同一步（兩人都只讀探索員結果），探索員 →（業務流程員＋文件員）
if (isUpdateJob) {
  for (let i = plan.length - 1; i > 0; i--) {
    if (plan[i].every((s) => s.who === '文件員') && plan[i - 1].some((s) => s.who === '業務流程員')) plan.splice(i - 1, 2, [...plan[i - 1], ...plan[i]]);
  }
}

// 同一步裡、同一個模組鎖的業務流程員寫入測試併成一張卡：共用鎖本來就得排隊，分開開只是多叫幾個員工、多幾段模型對話（11-11 自測S2：3 張卡實際串成一排）
const lockOf = (sc) => (/^ipam/i.test(sc || '') ? 'ipam' : sc);
for (const group of plan) {
  for (let i = 0; i < group.length; i++) {
    const a = group[i];
    // 沒有模組代碼的不併：lockOf(undefined)===lockOf(undefined)，對不到模組的測試會被併成一張、以沒 scope 的狀態跑（11-12 Critic）
    if (a.who !== '業務流程員' || !a.tests.length || !a.scope) continue;
    for (let k = group.length - 1; k > i; k--) {
      const b = group[k];
      if (b.who === '業務流程員' && b.tests.length && b.scope && lockOf(b.scope) === lockOf(a.scope)) {
        a.tests = [...new Set([...a.tests, ...b.tests])];
        a.todo = `${a.todo}；${b.todo}`;
        if (a.scope !== b.scope) a.scope = 'ipamFixed';
        group.splice(k, 1);
      }
    }
  }
}

// 業務流程員跑測試有失敗會自己開卡給缺陷員（run-flow-card）；後面再排缺陷員就變兩張一樣的卡（11-11 自測11）
const runIdx = plan.findIndex((g) => g.some((s) => s.who === '業務流程員' && s.tests.length));
if (runIdx >= 0 && plan.slice(runIdx + 1).some((g) => g.some((s) => s.who === '缺陷員')))
  fail('業務流程員跑測試後面不要排缺陷員：有失敗業務流程員會自己開卡給缺陷員，沒失敗就不用。把那一步拿掉再跑一次');

// 開跑前檢查（原本總管第 3 步自己跑全部模組的 env_check，11-11 自測G1 花 2 分 24 秒）：
// 只查這次要跑測試的模組；30 分鐘內查過、這些模組都「可以做」就沿用。不能跑就不開卡（結束碼 2）。
// 11-12 自測S1：wake_chief 叫醒總管前已在背景預跑（scripts/env_check_cache.mjs），這裡看到正在跑就等它，不重跑（省約 30～50 秒）。
const { expandScopes, ensureEnv } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'env_check_cache.mjs')).href);
const checkMods = expandScopes(plan.flat().filter((s) => s.tests.length && s.scope).map((s) => s.scope));
if (checkMods.length) {
  const okFor = (rep) => rep && checkMods.every((m) => rep.modules?.some((r) => r.module === m && r.verdict === '可以做'));
  const got = await ensureEnv(checkMods, okFor);
  let rep = got.rep;
  if (got.how === '沿用') console.log(`開跑前檢查：沿用 ${new Date(rep.at).toLocaleTimeString('zh-TW', { hour12: false })} 的結果（${checkMods.join('、')} 可以做）`);
  else {
    if ((got.how === '自己跑' && got.status) || !rep || Date.now() - Date.parse(rep.at) > 5 * 60_000) fail(`開跑前檢查跑不起來（還沒開卡）：${(got.out || '').slice(-400)}`);
    if (got.how === '等預跑') console.log(`開跑前檢查：等叫醒時預跑的結果 ${Math.round(got.waitedMs / 1000)} 秒`);
    if (!okFor(rep)) {
      const bad = checkMods.map((m) => rep.modules?.find((x) => x.module === m) || { module: m, verdict: '沒查到', why: '', fix: '' }).filter((x) => x.verdict !== '可以做');
      // 只缺種子（IPAM／gcb 空環境，修法就是跑 seed_*.mjs）→ AI 做、不問人：前面插一步探索員補種子，後面照原計畫（11-12 監督：問題卡只留給環境壞了）
      const seeds = [...new Set(bad.map((x) => x.fix))];
      if (bad.every((x) => x.verdict === '資料不夠' && /^node scripts\/seed_\w+\.mjs/.test(x.fix || ''))) {
        plan.unshift([{ who: '探索員', tests: [], scope: undefined,
          todo: `補種子（開跑前檢查：${bad.map((x) => `${x.module} ${x.why}`).join('；')}）：照抄 ${seeds.map((f) => f.replace(/^node /, 'node.exe ')).join('、')}；跑完 node.exe scripts/env_check.mjs --module=${bad.map((x) => x.module).join(',')} 要「可以做」，不是就照實寫進 summary` }]);
        console.log(`開跑前檢查：${bad.map((x) => x.module).join('、')} 缺種子 → 前面加一步探索員補種子（${seeds.join('、')}）`);
      } else fail(`開跑前檢查沒過，還沒開卡：\n${bad.map((x) => `  ⛔ ${x.module} ${x.verdict}：${x.why}${x.fix ? ` → ${x.fix}` : ''}`).join('\n')}\n不要自己修環境、不要改派別的。照抄兩行（<…> 換掉）：
node.exe scripts/question_card.mjs open --type=環境 --who=使用者 --module=${bad[0]?.module || ''} --question="開跑前檢查沒過：${bad.map((x) => `${x.module} ${x.verdict}`).join('、')}，要怎麼處理？" --why="${bad.map((x) => x.why).join('；').replace(/"/g, "'")}" --blocks="工單 ${job}" --fallback="先不跑，等回覆" --options="補好資料後重跑|先跳過這個模組|取消工單"
node.exe scripts/job.mjs update --id=${job} --status=等人決定 --result="開跑前檢查沒過（${bad.map((x) => `${x.module} ${x.verdict}`).join('、')}），等人回覆：<問題卡網址或 QC 編號>"`);
    } else console.log(`開跑前檢查：${checkMods.join('、')} 可以做`);
  }
}

// --after=t_a,t_b：第一步接在這些既有卡之後（同一張工單補派一步時用，11-12 自測S22）
let parents = (arg('after') || '').split(',').map((x) => x.trim()).filter(Boolean);
let prevMade = []; // 上一步開的卡 { id, who }
const made = [];
plan.forEach((group, i) => {
  const ids = group.map((s, k) => {
    const isRetest = retestCard(s);
    const isImpact = impactCard(s);
    const isExplore = exploreCard(s);
    const isFlowRun = flowRunCard(s);
    const isRound = roundCard(s);
    const isScript = scriptCard(s) || isRetest || isImpact || isExplore || isFlowRun || isRound;
    // 寫資料的測試（_api／_flow）才要拿鎖；唯讀的（缺陷重現、匯出檢查…）直接跑（11-11：_缺陷重現 對不到模組代碼，指令變 --scope=undefined）
    const writes = s.tests.some((t) => /\/_(api|flow)\//.test(t));
    const runLine = writes && s.scope
      ? `跑測試照抄這一行（會自己拿鎖、跑完放鎖，不要自己下 env_lock）：node.exe scripts/run_locked.mjs --scope=${s.scope} --purpose="${s.who} ${shortTitle}" --env=API_MONITOR_ENABLED=false -- npx playwright test ${s.tests.join(' ')} --project=agents-trial --workers=1 --trace=retain-on-failure --reporter=list`
      : `跑測試照抄這一行（唯讀，不用拿鎖）：npx playwright test ${s.tests.join(' ')} --project=agents-trial --workers=1 --trace=retain-on-failure --reporter=list`;
    const body = [
      `工單：${job}`,
      ...(isScript ? [`腳本卡：${isRetest ? 'retest' : isImpact ? 'flow-impact' : isExplore ? 'explore-page' : isFlowRun ? 'flow-run' : isRound ? 'round' : 'update-card'}｜角色：${s.who}`] : []),
      ...(isRound && jobModules.length ? [`模組代碼：${jobModules.join(',')}`] : []),
      `來源：工單「${jobTitle}」`,
      `要做什麼：${s.todo}`,
      ...(jobBackground ? [`工單背景：${jobBackground}`] : []),
      ...(s.tests.length ? [`模組代碼：${s.scope}`, `測試：${s.tests.join(' ')}`] : []),
      // 業務流程員有 run-flow-card；其他角色要跑測試就給一行照抄的指令（11-11 自測 B1：缺陷員自己拼拿鎖指令拼錯，卡 10 幾分鐘）
      ...(s.tests.length && s.who !== '業務流程員' ? [runLine] : []),
      i ? '前面的員工做完才會輪到你；他們交回的結果看 parent 卡。' : '',
      '做完照你的角色檔交回（kanban_complete 的 summary 寫結果、報告路徑）。',
    ].filter(Boolean).join('\n');
    const args = ['kanban', 'create', `【${shortTitle}】${s.who}：${s.todo.slice(0, 24)}`,
      // 腳本卡不指派、不掛 skill：沒指派 Hermes 就不會叫 AI，script_card_runner 接手
      ...(isScript ? [] : ['--assignee', PROFILE[s.who]]), '--workspace', `dir:${ROOT}`, '--body', body, '--created-by', 'qachief',
      '--idempotency-key', `job:${job}:${i}:${k}:${PROFILE[s.who]}`, '--json',
      // 文件員只等上一步的探索員（文件比對要的是重拍的畫面，不用等寫入測試；11-12 自測S11 白等 IPAM 測試卡約 3 分鐘）
      ...(s.who === '文件員' && prevMade.some((m) => m.who === '探索員') ? prevMade.filter((m) => m.who === '探索員').map((m) => m.id) : parents).flatMap((p) => ['--parent', p]),
      // 腳本卡（含 flow-run）不掛 skill：不指派、不叫 AI
      ...(s.who === '業務流程員' && s.tests.length && !isScript ? ['--skill', 'run-flow-card'] : [])];
    const r = spawnSync(HERMES, args, { windowsHide: true, encoding: 'utf8' });
    if (r.status) fail(`開卡失敗（${s.who}）：${(r.stderr || r.stdout).trim()}（已開的卡：${made.map((m) => m.id).join('、') || '無'}）`);
    let id;
    try { id = JSON.parse(r.stdout).id || JSON.parse(r.stdout).task_id; } catch { id = r.stdout.match(/t_[0-9a-f]+/)?.[0]; }
    made.push({ id, who: s.who });
    return id;
  });
  parents = ids;
  prevMade = made.slice(-ids.length);
});

const chain = plan.map((g) => g.map((s) => s.who).join('＋')).join(' → ');
spawnSync(process.execPath, ['scripts/job.mjs', 'update', `--id=${job}`, `--progress=已派：${chain}`], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
// 辦公室／平台的總管進度由這裡回報，總管不用自己跑 ai_status（11-11 自測S2：總管 10 次模型呼叫裡 4 次在回報進度）
const st = (args) => spawnSync(process.execPath, ['scripts/ai_status.mjs', ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
st(['step', '--role=總管', '--n=4', `--name=派工：${chain}`]);
for (const m of made) st(['handoff', '--from=總管', `--to=${m.who}`, `--say=${shortTitle}（${m.id}）`]);
st(['wait', '--role=總管', '--for=員工做完（job_closer 收尾）']);
console.log(`已派工單「${jobTitle}」：${chain}`);
for (const m of made) console.log(`  ${m.id}  ${m.who}`);
console.log('進度已回報、工單已寫「已派」。收尾不用你（job_closer 會回寫工單）。**現在直接結束這一輪**：不要再查看板、不要跑 ai_status、不要改進度檔。');
