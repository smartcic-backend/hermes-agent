// 固定流程：寫測試（辦公室「寫測試」頁籤開的單；11-24 使用者：Claude 已接進 Hermes，不用再貼回本機）
//
//   readJob → write（AI 照 write-flow-test skill 寫兩版）→ check（機械檢查；過了才拿鎖跑）→ 沒過 fix（AI 修一次）→ check
//          → 兩版都綠 commit（QA_AUTO_PUSH=1 才 push main，12-01 起預設不推）→ close
//   AI 說預期結果沒有來源 → askHuman 開問題卡、工單等人決定；人回答後按「重跑」，AI 會讀到答案接著寫
//
// 使用者定（11-24）：綠了自動推（12-01 改：先關掉、人推，見 host_role.autoPush）；一張單 AI 總共最多 30 分；需求太少開問題卡。
// 契約：專案管理/契約_寫測試交AI.md
import { flowDir, flowRel } from './flow_dir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { defaultDeps as base, ROOT } from './retest.mjs';
import { QA_PROFILE, isAiDown, aiDownText } from './ask_ai.mjs';
import { askFor, isClaude, modelOf, nameOf } from './ai_models.mjs';
import { logExtra } from './flow_log.mjs';
import { 模組代碼表 } from '../lib/modules.mjs';
import { withLockSync } from '../lib/file_lock.mjs';
import { git as gitRun } from '../github/git_sync.mjs';
import { isAutoFix } from './fix_test.mjs';
import { askFix, makeRoom } from './fix_ai.mjs';
import { writeInRoom } from './write_ai.mjs';
import { readAgain, saveAgain, startFlow } from './start.mjs';
import { changedStandard, diffLines } from './test_guard.mjs';
import { autoPush, NOT_PUSHED, gitOff, GIT_OFF } from '../lib/host_role.mjs';

export const WRITE_RULES = ['寫測試', '補重現測試'];
// 補重現測試（11-25 使用者：已發 issue 沒有重現測試的，按鈕補一支，之後能「再測一次」）：同一條流程，提示換成補重現測試的，綠了把路徑寫進 Notion「重測方式」
export const isRepro = (s) => s.rule === '補重現測試';
// 補重現測試只回答一件事：這筆缺陷現在還在嗎？（12-30 使用者）斷言寫正確行為＋test.fail()，跑完只有三種結果：
//   重現了（斷言不符）＝還在；照正確行為通過＝已修好——兩種都是答案，測試留下、寫進 Notion；
//   沒走到檢查那步（逾時、找不到元素、環境錯）＝測試自己壞了，只有這種才叫 AI 修。判讀在 known_failures.mjs knownDefectOutcome
export function reproOutcome(run) {
  if (!run || run.skipped || (run.failed || []).length) return '';
  if ((run.knownStill || []).length) return '還在';
  return (run.fixedKnown || []).length ? '已修好' : '';
}
// 改既有測試＋帶圖（11-25 使用者：AI 寫錯的測試要能在辦公室改、能貼圖）：open_job 寫在背景裡
// 11-25 使用者：選一條流程就好，API 版／畫面版要改哪支 AI 自己判斷 → 背景可能列兩支（、分隔），回陣列
export const editOf = (j) => ((String(j?.背景 || '').match(/^要改的測試[：:]\s*(.+)$/m) || [])[1] || '').split('、').map((x) => x.trim()).filter((x) => /^tests\/\S+\.spec\.ts$/.test(x) && !x.includes('..'));
export const imagesOf = (j) => ((String(j?.背景 || '').match(/^圖[：:]\s*(.+)$/m) || [])[1] || '').split('、').map((x) => x.trim()).filter((x) => /^state\/write_images\/[\w-]+\.(png|jpe?g)$/.test(x));
export const bugOf = (j) => (String(j?.背景 || '').match(/缺陷[：:]\s*([0-9a-f]{32})/) || [])[1] || '';
export const AI_BUDGET_MS = 30 * 60 * 1000;
const MAX_FIX = 1;
const MAX_ROOM = 3; // 在複本裡寫的（Claude）自己不能跑測試，第一次跑多半會紅，多給幾次
const MAX_AUTO = 2; // 自動修測試：第一次沒過，再給兩次機會

const keep = (d) => Annotation({ reducer: (_, b) => b, default: () => d });
const State = Annotation.Root({
  jobId: keep(''), job: keep(null), rule: keep(''), module: keep(''),
  status: keep(''), result: keep(''),
  aiCalls: keep(0), aiMs: keep(0), fixes: keep(0),
  answer: keep(null), // AI 最後回的 JSON：{ 檔案: [...], 測試: [...], 說明 } 或 { 問題, 選項, 建議 }
  why: keep(''), lastRun: keep(null), run: keep(null), checkNote: keep(''), card: keep(''), hash: keep(''),
  room: keep(null), // AI 用的那份複本 { dir, session }（自動修測試；寫測試選 Claude）
  before: keep({}), // 自動修測試：開工前那幾支的內容 { 路徑: 內容 }，沒過就還原
  baseline: keep({}), // 開工前每個檔的樣子（fileState）
  hint: keep(''), // 人按「重跑」時補充給 AI 的話（start.mjs --hint 存的）
  then: keep(''), // 寫完要叫回的 Issue 重測工單（Issue 重測按重跑補充時開的，12-31）
});

// 11-25：AI 在流程外留下的檔（例：總管寫的 _probe_丙.flow.spec.ts 有語法錯誤，整批測試跑不起來）
// 只看 AI 新增（untracked）的檔、只看 tests／pom：11-26 同一份 repo 有別的 session 在改 scripts/flow/write_test.mjs，
// 被當成「AI 多改」擋掉兩版都綠的單。改到既有檔（tracked）不擋：commit 只推宣告過的檔，別的 session 改的不會被帶走。
const WATCH = /^(tests|pom)\//;
export function strayFiles(changed, baseline, declared) {
  const skip = new Set([...baseline, ...declared].map((p) => p.replace(/\\/g, '/')));
  return changed.map((p) => p.replace(/\\/g, '/')).filter((p) => WATCH.test(p) && !skip.has(p));
}

// AI 最後一段要回一個 JSON（前面可以有別的字）：取最後一個 {...}
export function parseAnswer(text) {
  const t = String(text || '');
  const end = t.lastIndexOf('}');
  for (let i = t.lastIndexOf('{', end); i >= 0 && end > 0; i = i ? t.lastIndexOf('{', i - 1) : -1) {
    try {
      const o = JSON.parse(t.slice(i, end + 1));
      if (o.問題) return { 問題: String(o.問題), 選項: Array.isArray(o.選項) ? o.選項.map(String) : [], 建議: o.建議 ? String(o.建議) : '' };
      // 只有一支時 AI 常寫成字串（12-31 .112：Haiku 回 "測試": "tests/…spec.ts"，.map 丟錯被吞掉，判成「AI 沒有寫出測試」）→ 字串當一筆
      const list = (v) => [].concat(v || []).map((p) => String(p).replace(/\\/g, '/'));
      const tests = list(o.測試).filter((p) => /^tests\/.+\.spec\.ts$/.test(p));
      if (tests.length) return { 測試: tests, 檔案: list(o.檔案), 說明: String(o.說明 || '') };
    } catch { /* 試下一個 */ }
  }
  return null;
}

// 11-26 使用者：AI 自己跑過、流程又跑一次（光流程那次 11.7 分）→ AI 跑的時候也留報告，流程檢查報告可信就沿用、不重跑。
// AI 用的是同一支 run-flow-card/run.mjs（自己拿鎖、--workers=1）。可信＝下面全部成立，回 ''；不成立回原因（流程照舊自己跑）
export const aiRunPath = (jobId) => flowRel(`${jobId}_ai_run.json`);
export function distrustAiRun(prev, tests, files, mtimeOf) {
  if (!prev?.h || !prev?.report) return '沒有 AI 跑的報告';
  const { h, report } = prev;
  if (h.grep) return `AI 只跑了一部分（--grep=${h.grep}）`;
  const miss = tests.filter((t) => !(h.tests || []).map((x) => String(x).replace(/\\/g, '/')).includes(t));
  if (miss.length) return `AI 沒跑到：${miss.join('、')}`;
  if ((h.failed || []).length || !(h.passed > 0) || h.skipped) return `AI 最後一次沒全綠（通過 ${h.passed}、失敗 ${(h.failed || []).length}、跳過 ${h.skipped || 0}）`;
  const st = report.stats || {};
  if (st.unexpected || st.skipped || !(st.expected > 0)) return 'Playwright 報告不是全綠';
  const ran = new Set((report.suites || []).map((x) => `tests/${String(x.file).replace(/\\/g, '/')}`));
  const notIn = tests.filter((t) => !ran.has(t));
  if (notIn.length) return `Playwright 報告裡沒有：${notIn.join('、')}`;
  const start = Date.parse(st.startTime);
  if (!start) return '報告沒有開跑時間';
  const later = files.filter((f) => /\.(ts|js|mjs|json)$/.test(f) && (mtimeOf(f) || 0) > start);
  if (later.length) return `AI 跑完又改了：${later.slice(0, 3).join('、')}`;
  return '';
}

// 只 commit 這些地方的檔（AI 可能順手動到別的，不推）
export const COMMIT_OK = /^(tests\/specs\/|pom\/lib\/)/;

// room：在複本裡寫的（write_ai.mjs）不能跑指令，叫它跑指令的句子不給，複本在哪、能做什麼由 write_ai.mjs 接著講
export function promptFor(s, { fix, room } = {}) {
  const j = s.job || {};
  const where = room ? [] : [`工作目錄：${ROOT}（所有指令都在這裡執行；npx playwright 一定在這個根目錄跑）。`];
  const head = isRepro(s) ? [
    '你在固定流程裡自動執行（沒有人在旁邊，不能當面問人）。',
    ...where,
    '幫這筆 Notion 缺陷補一支重現測試（照上面的 skill（write-flow-test）第 6 節）：',
    `- 先讀缺陷內容${room ? '（在下面）' : `：node scripts/jobs/todo_actions.mjs bug --id=${bugOf(j)}`}（重現步驟、預期、實際）；照 skills/write-flow-test/產腳本規則.md。`,
    '- 檔案：tests/specs/_缺陷重現/<模組>_<頁面>_<問題>.spec.ts；斷言寫「正確行為」，標 test.fail()＋註解寫 Notion 標題。寫畫面版（在頁面上照缺陷步驟點，跟人手動測一樣），只有缺陷本身是 API 問題、或使用者補充說用 API 才直接打 API。只查詢的優先；要寫資料用 QA- 標記、測完清掉。',
    room ? '- 流程會跑：斷言不符（如預期失敗）＝缺陷還在；照正確行為通過＝缺陷已修好。兩種都是答案，不要為了讓它失敗或通過去改斷言。' : '- 上 .89 實測、--project=agents-trial --workers=1 跑：斷言不符（如預期失敗）＝缺陷還在；照正確行為通過＝缺陷已修好，兩種都是答案；跑 node scripts/pom-gen/check_generated_tests.mjs <檔> 要過。',
    '- 照缺陷步驟重現不出來（看起來已修好）也照寫：測試會通過，流程回報「已修好」。',
    '- 不要 commit、不要 push、不要改 Notion、不要開問題：流程會做。不要動 tests/舊版/、tests/fixtures.ts、playwright.config.ts。',
    '',
    `工單：${j.工單 || ''}`,
    `背景：\n${j.背景 || ''}`,
  ] : [
    '你在固定流程裡自動執行（沒有人在旁邊，不能當面問人）。',
    ...where,
    `照上面的 skill（write-flow-test）寫這張單的 API 版＋畫面版測試${room ? '，在 .89 看過畫面再寫。' : '，並在 .89 實測、拿環境鎖、--workers=1 跑綠、跑機械檢查。'}`,
    '跟 skill 不同的地方（以這裡為準）：',
    '- skill 說「在對話裡給使用者看／當面問」的地方：這裡沒人。預期結果的來源只有：.89 文件中心操作說明、已回答的問題（question_card.mjs）、既有測試；查得到就照著寫，查不到來源（例：需求只寫了頁面名稱）就不要寫測試，直接回問題 JSON（見最後）。',
    `- 這張單如果有已回答的問題（${room ? '在下面' : `node scripts/jobs/question_card.mjs list --status=已回答 --json，找 key 是「寫測試:${s.jobId}」的`}），照答案寫；答案寫進測試的 expect()，不另寫 md。`,
    '- 每支測試第一行（IPAM 合檔寫在那個 test(...) 上一行）寫流程檔頭：// 流程：<名稱>｜代號：<F01/P01，沒有寫 —>｜頁面：<頁名>、<頁名>（API 版、畫面版寫同樣的名稱與代號；IPAM 的檔、或不在 _api/<模組>/、_flow/<模組>/ 底下的檔，一定要再加 ｜模組：<模組全名>（例：｜模組：IPAM固網管理、IPAM行動網路管理），不然辦公室清單看不到；辦公室「業務流程」分頁靠這行，格式見 scripts/flow/flows.mjs）。',
    ...(room ? [] : [`- 跑測試時加 --handoff-out=${aiRunPath(s.jobId)}（node scripts/cards/run_flow_card.mjs --tests="<API 版> <畫面版>" --handoff-out=${aiRunPath(s.jobId)}）；最後一次要兩支一起跑、不要 --grep。流程會檢查這份：最後一版跑綠就直接推、不重跑。`]),
    '- 不要 commit、不要 push、不要改工單（scripts/jobs/job.mjs）、不要開問題：流程會做。',
    '- 不要動 tests/舊版/、tests/fixtures.ts、playwright.config.ts。',
    '',
    ...(editOf(j).length ? [
      `- 這張是「改既有測試」，這條流程的測試：${editOf(j).join('、')}。看使用者說哪裡錯，自己判斷要改哪一支（API 版、畫面版或兩支都改）；不要新增或改這幾支以外的測試（${isAutoFix(j) ? 'pom/lib/ 也不行；expect 一個字都不能動，流程會逐條比對，動到就整個還原' : 'pom/lib/ 可以'}）。回 JSON 的「測試」列這幾支（流程兩支都會跑）。`,
      '- 先讀那支測試和背景裡使用者說哪裡錯；如果看完判斷使用者說的跟 .89 操作說明或已回答的問題不一樣，不要自己選邊，回問題 JSON 問以哪個為準。',
    ] : []),
    ...(imagesOf(j).length ? [`- 使用者附了 ${imagesOf(j).length} 張圖（背景「圖：」那行的路徑，在工作目錄底下），先用 vision 工具看完再動手。`] : []),
    '',
    `工單：${j.工單 || ''}`,
    `模組：${s.module}`,
    `背景：\n${j.背景 || ''}`,
  ];
  const tail = [
    '',
    '最後只回一個 JSON（放在回覆最後）：',
    '- 寫好了：{"測試":["tests/specs/_api/…spec.ts","tests/specs/_flow/…spec.ts"],"檔案":["這次新增或改到的每個檔（含 pom/lib/）"],"說明":"一句話：測什麼、預期結果的來源"}',
    '- 預期結果沒有來源、要問人：{"問題":"白話、單獨看得懂的問題","選項":["選項1","選項2"],"建議":"你建議選哪個、為什麼"}',
  ];
  // 12-31 使用者：補重現測試照缺陷步驟測不出「已修好」（匯出要先篩小一點的資料），重跑時要能跟 AI 說測法。
  // 放最前面＋要它在「說明」交代怎麼照做：放在背景後面時 Haiku 照樣照缺陷步驟寫、沒先篩選
  if (s.hint) {
    head.splice(1, 0, '', `【最優先】使用者按重跑時補充（他在 .89 手動測過；照這個改操作步驟和測法，跟下面任何說法不同都以這裡為準${isRepro(s) ? '，斷言照樣寫正確行為' : ''}）：`, s.hint, '');
    tail.push('- 「說明」要多寫一句：你怎麼照使用者的補充做（做了哪幾步）。');
  }
  if (!fix) return [...head, ...tail].join('\n');
  // 只有機械檢查沒過（測試還沒跑）：照訊息改就好，不用自己上 .89 再跑一輪（流程會跑），省 10 分
  const onlyMech = s.run?.skipped;
  return [...head, '', onlyMech
    ? '你上一次寫好的測試，機械檢查沒過（測試還沒跑）。照下面的訊息修（多留的試驗檔刪掉、要留的寫進「檔案」）；只改了這些就不用自己再跑測試，流程會跑：'
    : isRepro(s) ? `你上一次寫好的重現測試沒走到檢查那步（逾時、找不到元素、登入或資料問題），所以看不出缺陷還在不在。只修這個（只修這幾支${room ? '' : '，修完再自己跑一次'}）：斷言（正確行為）和 test.fail() 不要動。`
    : `你上一次寫好的測試，流程重跑後沒過，請修好（只修這幾支${room ? '' : '，修完再自己跑一次'}）：`,
    `測試：${(s.answer?.測試 || []).join('、')}`, `結果：${s.checkNote}`, ...(s.run?.failed || []).slice(0, 10).map((f) => `- ${f}`), ...tail].join('\n');
}

const beforeFile = (jobId) => path.join(flowDir(), `${jobId}_before.json`);
export const defaultDeps = {
  showJob: base.showJob,
  updateJob: base.updateJob,
  matchJob: base.matchJob,
  runTests: base.runTests,
  // 11-27：原本寫 base.questionCard，但 retest.mjs 的 defaultDeps 沒有這個函式（單元測試都塞假的，所以沒抓到）
  // → 正式跑時 AI 一說「預期結果沒有來源」就是「開問題卡失敗：d.questionCard is not a function」，人看不到卡也答不了。回卡號（QC-n）
  questionCard(args) {
    const r = spawnSync(process.execPath, ['scripts/jobs/question_card.mjs', 'open', ...args, '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
    if (r.status) throw new Error((r.stderr || r.stdout || '').trim().split('\n')[0].slice(0, 200));
    return JSON.parse(r.stdout).card.id;
  },
  ask: (_profile, prompt, o) => askFor('write', prompt, { maxTurns: 400, toolsets: 'terminal,file,playwright-test,skills,todo', cwd: ROOT, skill: 'write-flow-test', ...o }),
  check(tests) {
    const r = spawnSync(process.execPath, ['scripts/pom-gen/check_generated_tests.mjs', ...tests], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
    // 過了就不帶訊息（11-26：「靜態檢查：0 個錯誤」被串進沒過的理由裡，看起來像它也沒過）
    return { ok: r.status === 0, note: r.status === 0 ? '' : (r.stdout || r.stderr || '').trim().split('\n').filter((l) => /錯|error/i.test(l)).slice(0, 5).join('；') };
  },
  // 自動修測試的備份：存成檔，流程中途被停掉下次也還原得回來
  readTest: (f) => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8'); } catch { return ''; } },
  writeTest: (f, code) => { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), code, 'utf8'); },
  askFix, makeRoom, writeInRoom,
  again: (jobId) => readAgain(jobId),
  // 叫回 Issue 重測：從頭跑、用新寫的測試；then 清掉，這張之後重跑不會再叫一次
  callBack(jobId, then) { saveAgain(jobId, { then: '' }); startFlow(then, { fresh: true }); },
  roomModel: () => (isClaude(modelOf('write')) ? modelOf('write') : ''), // 寫測試選了 Claude → 在複本裡寫（write_ai.mjs）
  dropRoom: (room) => fs.rmSync(room.dir, { recursive: true, force: true }),
  snapshot(jobId, files) {
    const b = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));
    fs.writeFileSync(beforeFile(jobId), JSON.stringify(b), 'utf8');
    return b;
  },
  restore(jobId) {
    if (!fs.existsSync(beforeFile(jobId))) return;
    for (const [f, text] of Object.entries(JSON.parse(fs.readFileSync(beforeFile(jobId), 'utf8')))) fs.writeFileSync(path.join(ROOT, f), text, 'utf8');
    fs.rmSync(beforeFile(jobId));
  },
  dropSnapshot: (jobId) => fs.rmSync(beforeFile(jobId), { force: true }),
  // tests、pom、scripts 底下每個檔的樣子（時間＋大小）：開工前後各拍一次，比得出 AI 動了哪些。
  // 不用 git status：伺服器的容器裡沒有 git（12-29 查到：一律「git status 失敗」、AI 寫的測試永遠過不了關）
  fileState() {
    const out = {};
    const walk = (rel) => {
      for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
        const p = `${rel}/${e.name}`;
        if (e.isDirectory()) { if (!/^(node_modules|__pycache__)$/.test(e.name)) walk(p); continue; }
        const st = fs.statSync(path.join(ROOT, p));
        out[p] = `${st.mtimeMs}|${st.size}`;
      }
    };
    for (const r of ['tests', 'pom', 'scripts']) walk(r);
    return out;
  },
  // AI 寫的／新增的 spec 都列得出來（任何一支語法錯，整輪測試都會跑不起來）
  listAll(files = []) {
    // 11-26：原本列整個專案（1605 支／341 檔，機器忙時 3～5 分）→ 逾時被當成「有檔案語法錯」擋掉兩版都綠的單。
    // 改成只列這張單的測試＋AI 新增的 spec（別人的檔壞了不是這張單的事）；逾時＝不知道，不擋（語法錯會印 Error，那種才擋）
    const r = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--list', ...files], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 600000 });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    if (r.status === null && !/Error/.test(out)) { console.log('[check] 列測試逾時（10 分），這項不擋'); return { ok: true, note: '' }; }
    return { ok: r.status === 0, note: out.split('\n').filter((l) => /Error|錯誤|\.spec\.ts:\d+/.test(l) && !/›.*›/.test(l)).slice(0, 3).join('；').slice(0, 300) };
  },
  // 拿 git 鎖才 commit＋push（D3）：同時有輪次結果在 commit、或另一邊在拉 main，--autostash 會把對方的改動收起來又放回
  autoPush: () => autoPush(),
  gitOff: () => gitOff(),
  commit(files, msg) { return withLockSync('git', () => defaultDeps._commit(files, msg), { waitMs: 10 * 60e3, purpose: '寫測試 commit＋push' }); },
  _commit(files, msg) {
    const git = (...a) => gitRun(a);
    const add = git('add', '--', ...files);
    if (add.status) throw new Error(`git add 失敗：${(add.stderr || '').trim()}`);
    const c = git('commit', '-m', msg, '--', ...files);
    if (c.status) throw new Error(`git commit 失敗：${(c.stderr || c.stdout || '').trim().split('\n').pop()}`);
    // 12-01 使用者：AI 自動 push 先關掉（QA_AUTO_PUSH=1 才推），只 commit 在本機、由人推
    if (!defaultDeps.autoPush()) return git('rev-parse', '--short', 'HEAD').stdout.trim();
    let p = git('push', 'origin', 'main');
    // --autostash：本機常有別人沒 commit 的改動（pom/models…），沒有它 pull --rebase 直接拒絕、重推永遠失敗
    if (p.status) { git('pull', '--rebase', '--autostash', 'origin', 'main'); p = git('push', 'origin', 'main'); }
    if (p.status) throw new Error(`push 被拒：${(p.stderr || '').trim().split('\n').pop()}（已 commit 在本機）`);
    return git('rev-parse', '--short', 'HEAD').stdout.trim();
  },
  // AI 最後一次跑的報告（handoff＋它指到的 Playwright results.json）；沒有就 null
  aiRun(jobId) {
    try {
      const h = JSON.parse(fs.readFileSync(path.resolve(ROOT, aiRunPath(jobId)), 'utf8'));
      return { h, report: JSON.parse(fs.readFileSync(path.join(ROOT, h.report), 'utf8')) };
    } catch { return null; }
  },
  clearAiRun(jobId) { fs.rmSync(path.resolve(ROOT, aiRunPath(jobId)), { force: true }); },
  mtime(f) { try { return fs.statSync(path.join(ROOT, f)).mtimeMs; } catch { return 0; } },
  // 重現測試跑出答案（還在／已修好）：寫最後驗證、重測方式加這支測試（bug_verify --retest）；不關 issue（看板 Done(Testing) 才由 Issue 重測關）
  setRetest(id, test, result = '還在') {
    const r = spawnSync(process.execPath, ['scripts/notion/bug_verify.mjs', `--id=${id}`, `--result=${result}`, '--no-close', `--retest=${test}`], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
    if (r.status) throw new Error((r.stdout + r.stderr).trim().split('\n').pop());
  },
};

// 11-26 使用者：辦公室看 log 一片空白（AI 寫 9 分鐘沒半個字、畫面還說在「開問題卡」）→ 每步開始印一行到 <id>.log，
// 格式「[步驟] 名稱 開始 HH:MM」＝plugin_api.py 的 _STEP_RE，辦公室靠這行知道現在真的在哪一步（askHuman 是分支，不能往下一格推）；
// AI 步驟每分鐘印一次「進行中」，看得出它還活著
export const STEP_WHAT = { readJob: '讀工單', write: 'AI 寫測試', askHuman: '開問題', check: '機械檢查＋跑測試', fix: 'AI 修紅的', commit: 'commit 進 repo', close: '回寫工單' };
const hhmm = () => new Date().toTimeString().slice(0, 5);

function logged(name, fn, logDir) {
  return async (s) => {
    const t0 = Date.now();
    const what = STEP_WHAT[name] || name;
    const say = logDir && s.jobId;
    if (say) console.log(`[${name}] ${what} 開始 ${hhmm()}`);
    const beat = say && (name === 'write' || name === 'fix')
      ? setInterval(() => console.log(`[${name}] ${what} 進行中，已 ${Math.round((Date.now() - t0) / 60e3)} 分（${hhmm()}）`), 60e3)
      : null;
    let out;
    try { out = await fn(s); } finally { if (beat) clearInterval(beat); }
    if (say) console.log(`[${name}] ${what} 做完（${Math.round((Date.now() - t0) / 1000)} 秒）${name === 'write' || name === 'fix' ? `：${out?.answer?.問題 ? `要問人：${out.answer.問題}` : out?.answer ? `寫了 ${out.answer.測試.length} 支` : `沒寫成：${out?.why || '—'}`}` : ''}`);
    if (logDir && s.jobId) {
      fs.mkdirSync(logDir, { recursive: true });
      fs.appendFileSync(path.join(logDir, `${s.jobId}.jsonl`), JSON.stringify({ step: name, ms: Date.now() - t0, at: new Date().toISOString(), flow: s.rule || '寫測試', ...(out?.status ? { status: out.status } : {}), ...logExtra(name, out) }) + '\n', 'utf8');
    }
    return out;
  };
}

export function buildWriteTest(deps = defaultDeps, { checkpointer, interruptAfter, logDir = flowDir() } = {}) {
  const d = { ...defaultDeps, ...deps };

  async function readJob(s) {
    const j = d.showJob(s.jobId);
    const m = d.matchJob({ title: j.工單, context: j.背景, page: j.頁面 });
    if (!WRITE_RULES.includes(m.rule)) return { job: j, rule: m.rule || '', status: '不收', result: m.rule ? `規則「${m.rule}」不是寫測試` : m.why };
    const module = (j.工單.match(/^(?:寫測試|補重現測試)[：:]\s*([^\s›]+)/) || [])[1] || '';
    d.updateJob(s.jobId, { status: '處理中', owner: m.rule === '補重現測試' ? '固定流程' : '業務流程員', progress: `派工方式：固定流程（${m.rule}）；AI 寫測試中` });
    const baseline = d.fileState();
    // 上次跑到一半被停掉、檔案可能停在改壞的樣子：先還原再開始
    let before = {};
    if (isAutoFix(j)) { d.restore(s.jobId); before = d.snapshot(s.jobId, editOf(j)); }
    const again = d.again(s.jobId) || {};
    if (again.hint) console.log(`[readJob] 這次照你的補充寫：${again.hint}`);
    return { job: j, rule: m.rule, module, baseline, before, hint: again.hint || '', then: again.then || '' };
  }

  async function callAI(s, fix) {
    const left = AI_BUDGET_MS - s.aiMs;
    if (left < 60_000) return { why: `AI 時間用完（上限 ${AI_BUDGET_MS / 60000} 分）` };
    const t0 = Date.now();
    try {
      const { text } = await d.ask(QA_PROFILE, promptFor(s, { fix }), { timeoutMs: left, ...(imagesOf(s.job).length ? { toolsets: 'terminal,file,playwright-test,skills,todo,vision' } : {}) });
      const answer = parseAnswer(text);
      // 改既有：AI 沒把要改的那支列進「測試」，補上（流程要跑它）
      for (const ed of editOf(s.job).reverse()) if (answer?.測試 && !answer.測試.includes(ed)) answer.測試.unshift(ed);
      return { aiCalls: s.aiCalls + 1, aiMs: s.aiMs + (Date.now() - t0), answer: answer || (fix ? s.answer : null), why: answer ? '' : `AI 最後沒回約定的 JSON：${String(text).slice(-200)}` };
    } catch (e) {
      // AI 沒開起來：工單算失敗、不歸「等人決定」（共用判斷在 ask_ai.mjs）
      if (isAiDown(e)) return { aiCalls: s.aiCalls + 1, aiMs: s.aiMs + (Date.now() - t0), status: '失敗', result: aiDownText(e) };
      return { aiCalls: s.aiCalls + 1, aiMs: s.aiMs + (Date.now() - t0), why: `AI 沒做完：${e.message.slice(0, 200)}` };
    }
  }
  // 寫測試選 Claude（write_ai.mjs）：在複本裡寫，改到的檔拿回專案，跑測試照舊由 check 做
  async function writeRoom(s, fix, model) {
    const left = AI_BUDGET_MS - s.aiMs;
    if (left < 60_000) return { why: `AI 時間用完（上限 ${AI_BUDGET_MS / 60000} 分）` };
    const t0 = Date.now(), room = s.room || { ...d.makeRoom(), model }; // 模型開工時就定下來：中途改設定只影響下一張
    if (!fix) console.log(`[write] 用 ${nameOf(room.model)}`);
    const used = () => ({ room, aiCalls: s.aiCalls + 1, aiMs: s.aiMs + (Date.now() - t0) });
    try {
      const { text, files } = await d.writeInRoom({ jobId: s.jobId, job: s.job, module: s.module, bug: isRepro(s) ? bugOf(s.job) : '', images: imagesOf(s.job), room, run: s.run, prompt: promptFor(s, { fix, room: true }), timeoutMs: left });
      const a = parseAnswer(text);
      if (a?.問題) return { ...used(), answer: a, why: '' };
      const names = Object.keys(files), only = editOf(s.job);
      // 沒列在「檔案」的也算它改的：改既有時動到別支，check 會擋
      const tests = [...new Set([...(a?.測試 || s.answer?.測試 || []), ...only])];
      // 修的那輪沒改任何檔＝AI 覺得測試不用改（不是沒寫：測試上一輪就在了）
      if (fix && !names.length && tests.length) return { ...used(), why: `AI 看過失敗，這次沒改任何檔：${String(a?.說明 || text).slice(-200)}` };
      if (!names.length || !tests.length) return { ...used(), why: `AI 沒有寫出測試：${String(text).slice(-200)}` };
      const bad = only.length ? names.filter((f) => /\.spec\.ts$/.test(f) && !only.includes(f)) : names.filter((f) => /\.spec\.ts$/.test(f) && !tests.includes(f) && d.readTest(f));
      if (bad.length) return { ...used(), why: `AI 改到不該改的測試，沒拿回來：${bad.join('、')}` };
      for (const f of names) d.writeTest(f, files[f]);
      return { ...used(), why: '', answer: { 測試: tests, 檔案: [...new Set([...(s.answer?.檔案 || []), ...names])], 說明: a?.說明 || s.answer?.說明 || '' } };
    } catch (e) {
      if (isAiDown(e)) return { ...used(), status: '失敗', result: aiDownText(e) };
      return { ...used(), why: `AI 沒做完：${e.message.slice(0, 200)}` };
    }
  }
  // 自動修測試（12-29）：先重跑一次，過了就不用叫 AI；沒過才把失敗資料交給 Haiku 改複本，再把那一支拿回來
  async function autoFix(s) {
    const [file] = editOf(s.job);
    const t0 = Date.now();
    let run = s.run?.skipped ? null : s.run; // 機械檢查沒過的那次沒有真的跑
    if (!s.room) {
      try { run = d.runTests([file], flowRel(`${s.jobId}_run.json`), { scope: 模組代碼表()[s.module] || '' }); } catch (e) { return { why: `重跑測試沒跑起來：${e.message}` }; }
      if (!run.failed?.length && run.passed > 0 && !run.skipped) return { run, status: '完成', result: `重跑就過了（通過 ${run.passed}），沒有叫 AI` };
    }
    const room = s.room || d.makeRoom();
    const why = s.run?.skipped ? `你上次改的沒過檢查：${s.checkNote}` : String(s.job.背景).split('\n').filter((l) => /這支測試自己壞了/.test(l)).join('');
    try {
      const r = await d.askFix({ room, file, module: s.module, why, run: run || s.lastRun, again: !!s.room });
      const base = { room, lastRun: run || s.lastRun, aiCalls: s.aiCalls + 1, aiMs: s.aiMs + (Date.now() - t0) };
      if (r.code === d.readTest(file)) return { ...base, why: `AI 沒有改：${r.text.slice(0, 300)}` };
      d.writeTest(file, r.code);
      return { ...base, why: '', answer: { 測試: [file], 檔案: [], 說明: r.text.replace(/\s+/g, ' ').slice(0, 300) } };
    } catch (e) {
      if (isAiDown(e)) return { room, aiCalls: s.aiCalls + 1, status: '失敗', result: aiDownText(e) };
      return { room, why: `AI 沒做完：${e.message.slice(0, 200)}` };
    }
  }
  // 開寫前清掉上一次（同一張單問完問題重跑）留下的 AI 報告；修的時候不清（只刪試驗檔時，原本那份還算數）
  const write = (s) => { if (isAutoFix(s.job)) return autoFix(s); try { d.clearAiRun(s.jobId); } catch { /* 沒有就算了 */ } const model = d.roomModel(); return model ? writeRoom(s, false, model) : callAI(s, false); };
  const fix = async (s) => ({ ...(await (isAutoFix(s.job) ? autoFix(s) : s.room ? writeRoom(s, true) : callAI(s, true))), fixes: s.fixes + 1 });

  // 問題卡的頁面：工單「頁面」欄，沒有就從標題「經過的頁面：A、B」取（11-24：QC-31 頁面顯示「—」）
  const pageOf = (j) => String(j?.頁面 || (String(j?.工單 || '').match(/經過的頁面[：:]\s*([^｜|]+)/) || [])[1] || '').trim();

  async function askHuman(s) {
    const a = s.answer;
    // 問題卡規定至少 2 個選項、一定要有「不回答先怎麼做」（question_card.mjs 欄位檢查）：AI 沒給齊就補預設，不然卡一樣開不出來（11-27）
    const opts = [...new Set([...a.選項, '我在備註寫答案', '這張先不寫'])].slice(0, Math.max(2, a.選項.length));
    let card = '';
    try {
      card = d.questionCard([`--type=規則`, `--question=${a.問題}`, `--why=寫測試工單 ${s.job?.工單 || s.jobId}：預期結果沒有來源`, `--blocks=這張寫測試工單`,
        `--options=${opts.join('|')}`, `--fallback=${a.建議 || '先不寫這張測試，等你回答'}`, '--who=使用者', `--module=${s.module}`, ...(pageOf(s.job) ? [`--page=${pageOf(s.job)}`] : []), `--key=寫測試:${s.jobId}`, '--role=業務流程員']);
    } catch (e) { card = `開問題失敗：${e.message}`; }
    return { status: '等人決定', card, result: `要先問你：${a.問題}｜問題：${card || '—'}｜辦公室會跳出對話框跟 AI 談（最近結果這列「跟 AI 談」），送出結論後自動重跑` };
  }

  // 自動修測試：驗收標準不能動、只能改指定那幾支
  function guard(s) {
    const only = editOf(s.job);
    const more = [...s.answer.測試, ...(s.answer.檔案 || [])].filter((f) => !only.includes(f));
    return [...only.flatMap((f) => changedStandard(s.before[f] || '', d.readTest(f)).map((x) => `${path.basename(f)}：${x}`)), ...(more.length ? [`只能改 ${only.join('、')}，還動了 ${[...new Set(more)].join('、')}`] : [])];
  }

  async function check(s) {
    const tests = s.answer.測試;
    const miss = tests.filter((t) => !fs.existsSync(path.join(ROOT, t)));
    if (miss.length) return { checkNote: `檔案不在：${miss.join('、')}`, run: { failed: miss.map((m) => `找不到 ${m}`) } };
    const c = d.check(tests);
    // 兩道把關（11-25）：AI 多改／多留的檔、整個專案還列不列得出測試
    const bad = [];
    let stray = [];
    {
      const now = d.fileState();
      const changed = Object.keys(now).filter((f) => now[f] !== s.baseline[f]);
      stray = strayFiles(changed.filter((f) => !(f in s.baseline)), [], [...tests, ...(s.answer.檔案 || [])]);
      if (stray.length) bad.push(`多改了沒列在「檔案」的檔：${stray.slice(0, 5).join('、')}（試驗檔請刪掉，要留的寫進 檔案）`);
      // 改既有：除了指定那支，tests/ 底下別的測試都不能動（列在「測試」「檔案」的也算）
      const ed = editOf(s.job);
      if (ed.length) {
        const other = [...new Set([...strayFiles(changed, [], []), ...tests, ...(s.answer.檔案 || [])])].filter((p) => /^tests\/.+\.spec\.ts$/.test(p) && !ed.includes(p));
        if (other.length) bad.push(`改既有測試只能改 ${ed.join('、')}，動到別支：${other.slice(0, 5).join('、')}`);
      }
    }
    const toList = [...new Set([...tests, ...stray.filter((p) => /\.spec\.ts$/.test(p))])];
    const l = d.listAll(toList);
    if (!l.ok) bad.push(`測試列不出來（有檔案語法錯）：${l.note || `看 npx playwright test --list ${toList.join(' ')}`}`);
    // 重現測試沒標 test.fail()：失敗時分不出是缺陷還在、還是測試壞了，答不了「缺陷還在嗎」
    if (isRepro(s)) for (const t of tests) if (!/\btest\.fail\(/.test(d.readTest(t))) bad.push(`重現測試要標 test.fail()（斷言寫正確行為）：${t}`);
    if (bad.length) { c.ok = false; c.note = [c.note, ...bad].filter(Boolean).join('；'); }
    if (isAutoFix(s.job)) {
      const std = guard(s);
      if (std.length) { c.ok = false; c.note = [c.note, ...std].filter(Boolean).join('；'); }
    }
    // 11-26：機械檢查沒過還照跑測試（拿鎖＋10 多分）→ 跑完一樣不能推。先擋，直接交 AI 修，修完再跑
    if (!c.ok) return { run: { passed: 0, failed: [], skipped: true }, checkNote: `機械檢查沒過（還沒跑測試）：${c.note}` };
    const why = distrustAiRun(d.aiRun(s.jobId), tests, [...new Set([...tests, ...(s.answer.檔案 || [])])], d.mtime);
    if (!why) {
      const h = d.aiRun(s.jobId).h;
      console.log('[check] AI 最後一版跑綠的報告可信，沿用、不重跑');
      return { run: { passed: h.passed, failed: [], reused: true }, checkNote: `通過 ${h.passed}／失敗 0（沿用 AI 最後一次的結果，沒重跑），機械檢查過` };
    }
    console.log(`[check] 不沿用 AI 的結果（${why}），流程自己跑`);
    let run;
    try { run = d.runTests(tests, flowRel(`${s.jobId}_run.json`), { scope: 模組代碼表()[s.module] || '' }); } catch (e) { return { checkNote: `測試沒跑起來：${e.message}`, run: { failed: [e.message] } }; }
    return { run, checkNote: [`通過 ${run.passed}／失敗 ${run.failed.length}`, c.ok ? '機械檢查過' : `機械檢查沒過：${c.note}`].join('，') };
  }
  // 補重現測試：跑出答案（還在／已修好）就算成，不看綠不綠
  const answered = (s) => isRepro(s) && /機械檢查過/.test(s.checkNote) && !!reproOutcome(s.run);
  const reproSay = (s) => (reproOutcome(s.run) === '還在'
    ? `缺陷還在：重現測試${s.hint ? '照你的補充' : '照缺陷步驟'}跑，斷言不符（如預期失敗），Notion 最後驗證＝還在`
    : '缺陷看起來已修好：重現測試照正確行為通過了，Notion 最後驗證＝已修好（issue 在看板 Done(Testing) 的，Issue 重測會改 QC完成、關 issue）');
  // 自動修的：有略過也不算過（可能是改成跳過）
  const green = (s) => s.run && !s.run.failed.length && s.run.passed > 0 && /機械檢查過/.test(s.checkNote) && !(isAutoFix(s.job) && s.run.skipped);

  async function commit(s) {
    const files = [...new Set([...s.answer.測試, ...s.answer.檔案])].filter((f) => COMMIT_OK.test(f) && fs.existsSync(path.join(ROOT, f)));
    // QA_GIT=off（伺服器）：不 commit，檔案留著等人 review；Notion 重測方式照樣寫
    if (d.gitOff ? d.gitOff() : false) {
      if (isRepro(s) && bugOf(s.job)) {
        try { d.setRetest(bugOf(s.job), s.answer.測試[0], reproOutcome(s.run)); } catch (e) { return { status: '等人決定', result: `${reproSay(s)}（${GIT_OFF}），但寫 Notion 失敗：${e.message}` }; }
      }
      return { status: '完成', result: `${isRepro(s) ? `${reproSay(s)}｜` : ''}${s.answer.說明}｜${s.answer.測試.join('、')}｜${s.checkNote}｜${GIT_OFF}：${files.join('、')}` };
    }
    try {
      const h = d.commit(files, `test(flow): ${s.job?.工單?.replace(/^寫測試[：:]\s*/, '') || s.module}（Hermes 寫測試工單）\n\nCo-Authored-By: Claude <noreply@anthropic.com>`);
      if (isRepro(s) && bugOf(s.job)) {
        try { d.setRetest(bugOf(s.job), s.answer.測試[0], reproOutcome(s.run)); } catch (e) { return { hash: h, status: '等人決定', result: `${reproSay(s)}；測試已 commit（${h}），但寫 Notion 失敗：${e.message}` }; }
      }
      const pushed = d.autoPush ? d.autoPush() : true;
      return { hash: h, status: '完成', result: `${isRepro(s) ? `${reproSay(s)}｜` : ''}${s.answer.說明}｜${s.answer.測試.join('、')}｜${s.checkNote}｜commit ${h}${pushed ? '' : `｜${NOT_PUSHED}`}` };
    } catch (e) {
      return { status: '等人決定', result: `兩版都綠，但推不上去：${e.message}｜${s.answer.測試.join('、')}` };
    }
  }

  async function close(s) {
    let status = s.status;
    let result = s.result;
    if (!status) {
      status = '等人決定';
      result = s.why ? `沒寫成：${s.why}`
        : isRepro(s) && s.run?.skipped ? `重現測試沒過機械檢查，AI 修了 ${s.fixes} 次還是一樣（${s.checkNote}）｜${(s.answer?.測試 || []).join('、')}`
        : isRepro(s) ? `看不出缺陷還在不在：重現測試沒走到檢查那步，AI 修了 ${s.fixes} 次還是一樣（${s.run?.failedSig?.[0] || s.checkNote}）｜${(s.answer?.測試 || []).join('、')}`
        : `修了 ${s.fixes} 次還是沒過，沒推：${s.checkNote}｜${(s.answer?.測試 || []).join('、')}`;
    }
    if (s.room) d.dropRoom(s.room);
    if (status !== '不收' && isAutoFix(s.job)) {
      const diff = editOf(s.job).flatMap((f) => diffLines(s.before[f] || '', d.readTest(f)));
      const files = editOf(s.job).join('、');
      if (status === '完成') { d.dropSnapshot(s.jobId); result = diff.length ? `✓ 測試修好了，驗收標準沒動｜${result}\n改了什麼：\n${diff.join('\n')}` : `✓ ${result}`; }
      else { d.restore(s.jobId); result = `✗ AI 沒修好，${files} 已還原成原本的樣子，要人看｜${result}${diff.length ? `\nAI 試過的改法：\n${diff.join('\n')}` : ''}`; }
    }
    // 有答案（還在／已修好）才叫回 Issue 重測；沒寫成就停在這張等人，Issue 重測那張的結果已經說在等這張
    if (isRepro(s) && s.then && status === '完成') {
      try { d.callBack(s.jobId, s.then); result += '｜已叫回 Issue 重測，用這支測試再測一次'; } catch (e) { result += `｜Issue 重測沒叫回（${String(e.message).slice(0, 100)}）：到那張按重跑`; }
    }
    if (status !== '不收') d.updateJob(s.jobId, { status, result: `${result}｜AI ${s.aiCalls} 次、${Math.round(s.aiMs / 60000)} 分` });
    return { status, result };
  }

  return new StateGraph(State)
    .addNode('readJob', logged('readJob', readJob, logDir))
    .addNode('write', logged('write', write, logDir))
    .addNode('askHuman', logged('askHuman', askHuman, logDir))
    .addNode('check', logged('check', check, logDir))
    .addNode('fix', logged('fix', fix, logDir))
    .addNode('commit', logged('commit', commit, logDir))
    .addNode('close', logged('close', close, logDir))
    .addEdge(START, 'readJob')
    .addConditionalEdges('readJob', (s) => (s.status ? 'close' : 'write'))
    .addConditionalEdges('write', (s) => (s.answer?.問題 ? 'askHuman' : s.answer?.測試 ? 'check' : 'close'))
    .addEdge('askHuman', 'close')
    .addConditionalEdges('check', (s) => ((isRepro(s) ? answered(s) : green(s)) ? 'commit' : s.fixes < (isAutoFix(s.job) ? MAX_AUTO : s.room ? MAX_ROOM : MAX_FIX) && s.aiMs < AI_BUDGET_MS - 60_000 ? 'fix' : 'close'))
    .addConditionalEdges('fix', (s) => (s.answer?.測試 && !s.why ? 'check' : 'close'))
    .addEdge('commit', 'close')
    .addEdge('close', END)
    .compile({ checkpointer, interruptAfter });
}
