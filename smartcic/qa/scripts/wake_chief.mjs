// 接單（給 notion_watch.mjs 當 AI_WAKE_CMD；檔名沿用，11-25 起不再叫醒總管：配不到固定流程的改等人決定）：.env 設 AI_WAKE_CMD=node scripts/wake_chief.mjs
//
// 接單這步由這支先做，不靠總管自己記得（11-10 自測3、4：總管兩輪都沒把工單改「處理中」）：
//   1. 叫醒前：每張待接單的工單改「處理中」、負責員工＝總管、進度＝WAKE_MARK；ai_status 標總管開工
//   2. 查派工對照表：配到固定流程就背景跑；配不到 → 等人決定（11-25 起不叫總管）
//   （舊：叫醒總管、沒派工退回待接單——11-25 停用）
// notion_watch 照契約只讀 Notion，寫入都在這支。
//
// 環境變數：AI_JOBS_FILE（notion_watch 給）、HERMES_BIN（預設 %LOCALAPPDATA%\hermes\bin\hermes.exe）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobFromStdout } from './job_schema.mjs';
import { hermesBin } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WAKE_MARK = '已叫醒總管，等派工';
const HERMES = hermesBin();

const node = (script, args) => spawnSync(process.execPath, [path.join('scripts', script), ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });

// D1：這台不接單就什麼都不動（不改處理中、不開補重現測試工單），工單留給另一台的 notion_watch 接
{
  const { acceptsJobs, NOT_ACCEPTING } = await import('./host_role.mjs');
  if (!acceptsJobs()) { console.log(`[接單] ${NOT_ACCEPTING}`); process.exit(0); }
}
const raw = JSON.parse(fs.readFileSync(process.env.AI_JOBS_FILE, 'utf8'));

// 11-26 整理：總管停用後，下面兩種事件開成「照答案繼續」「寫重現測試」工單都配不到固定流程，只會堆進辦公室「工單待決策」。
//   問題卡已回答：答案留在問題卡就好——寫測試、文件草稿的卡在辦公室回答時 todo_actions 已直接接著跑；其他卡的答案 AI 下次寫測試會讀。
//   缺陷改已核對：改開「補重現測試」工單（跟辦公室已發 issue 列的按鈕同一條固定流程）；已經有重測方式的不用補。
const events = raw.filter((e) => {
  if (e.source === '問題卡') { console.log(`[接單] 問題卡「${e.title}」已回答：答案存在問題卡，不開工單`); return false; }
  if (e.source !== 'Bug Tracker' || e.kind !== '寫重現測試') return true;
  if (/tests\//.test(e.test || '')) { console.log(`[接單] 缺陷「${e.title}」已核對，已經有重現測試（${e.test}），不用補`); return false; }
  const id = String(e.pageId || '').replace(/-/g, '');
  const q = String(e.title || '').split('_').slice(2).join('_') || e.title;
  const r = spawnSync(process.execPath, [path.join('scripts', 'flow', 'open_job.mjs'), '--type=write', ...(e.module ? [`--module=${e.module}`] : []),
    `--need=補重現測試:${id}|${e.page || ''}|${q}`], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
  if (r.status) { console.warn(`[接單] 缺陷「${e.title}」開補重現測試工單失敗：${(r.stderr || r.stdout).trim().slice(0, 300)}`); return false; }
  console.log(`[接單] 缺陷「${e.title}」已核對 → 開補重現測試工單：${r.stdout.trim()}`);
  return false;
});

// 不是工單的事件（缺陷改「已修」、問題卡「已回答」…）先開成工單，總管跟平常一樣派卡、job_closer 收尾。
// 11-11 自測12：只寫進叫醒的話，總管處理完工單就結束，真的「已修」被丟掉；notion_watch 已記成看過，不會再觸發。
const all = events.map((e) => {
  if (e.source === '工單') return e;
  const title = `${e.kind}：${e.title}`.slice(0, 80);
  const context = `${e.source}「${e.title}」狀態改了 → ${e.role}${e.kind}。頁面：${e.url}${e.page ? `；頁面名稱：${e.page}` : ''}${e.test ? `；重測方式：${e.test}` : ''}`
    + (e.answer ? `。答案：${e.answer}` : '') + (e.blocks ? `；原本卡住的事：${e.blocks}` : '')
    + (e.source === 'Bug Tracker' && e.kind === '跑重現測試'
      ? `。跑完回寫 Notion：node.exe scripts/bug_verify.mjs --id=${e.pageId.replace(/-/g, '')} --result=<測試全過填 已修好；有失敗填 還在> --trace=<trace 資料夾>（不要填這輪沒測到）` : '');
  const r = node('job.mjs', ['open', `--title=${title}`, '--kind=其他', ...(e.module ? [`--module=${e.module}`] : []),
    ...(e.page ? [`--page=${e.page}`] : []), `--background=${context}`, '--by=notion_watch', '--json']);
  let id = null;
  try { if (!r.status) id = jobFromStdout(r.stdout).id; } catch { /* 格式不對＝開不成，下面原樣交總管 */ }
  if (!id) { console.warn(`[叫醒總管] 事件開不成工單，原樣交給總管：${e.title}\n${r.stderr || r.stdout}`); return e; }
  return { source: '工單', pageId: id, title, kind: '其他', modules: e.module ? [e.module] : [], context };
});
const jobs = all.filter((j) => j.source === '工單');

// QA_QUEUE=kanban（契約_只用Hermes看板.md）：上面 job.mjs open 已經在看板開好工單卡，qa_runner 會認領、run_job 自己配規則；
// 下面的改處理中、查對照表、背景啟動都不用做
{
  const { queueMode } = await import('./runner/kanban.mjs');
  if (queueMode() === 'kanban') {
    for (const j of jobs) console.log(`[接單] ${j.title}：已開成看板工單卡，qa_runner 會接手`);
    process.exit(0);
  }
}

// 開跑前檢查先在背景跑（不等）：總管讀規則那段時間檢查就在跑，dispatch-job 看到正在跑會等它、不重跑（11-12 自測S1 省約 30～50 秒）
try {
  const { prewarm, scopesOfModuleNames, scopesOfTestPaths } = await import('./env_check_cache.mjs');
  // 工單模組欄＋背景裡的 tests/ 路徑聯集（11-12 自測S11：模組欄只寫 IPAM，背景還有資產管理的測試）
  const pid = prewarm([...new Set([...scopesOfModuleNames(jobs.flatMap((j) => j.modules || [])), ...jobs.flatMap((j) => scopesOfTestPaths(j.context))])]);
  if (pid) console.log(`[叫醒總管] 開跑前檢查已在背景預跑（pid ${pid}）`);
} catch (e) { console.warn(`[叫醒總管] 開跑前檢查預跑失敗（dispatch-job 會自己跑）：${e.message}`); }

for (const j of jobs) {
  const r = node('job.mjs', ['update', `--id=${j.pageId}`, '--status=處理中', '--owner=總管', `--progress=${WAKE_MARK}`]);
  if (r.status) console.warn(`[叫醒總管] 工單改處理中失敗：${j.title}\n${r.stderr || r.stdout}`);
}
// 先查派工對照表（scripts/flow/工單分流規則.json，D35）：剛好配到一條就直接 dispatch-job 開卡，總管不醒；配不到、模糊、開卡失敗才交總管
// 11-12 自測M1：總管 97 秒才開第一張卡、7 次呼叫，挑的測試還跟預期不同
const { matchJob } = await import('./dispatch_table.mjs');
const byTable = new Set();
for (const j of jobs) {
  let m;
  try { m = matchJob(j); } catch (e) { console.warn(`[叫醒總管] 對照表讀不了，交總管：${e.message}`); break; }
  if (!m.rule) { console.log(`[叫醒總管] ${j.title}：${m.why}`); continue; }
  const id = j.pageId.replace(/-/g, '');
  // 引擎＝固定流程（D38）：不開卡，背景跑 scripts/flow/run_job.mjs，流程自己回寫工單；啟動失敗才交總管
  if (m.engine === '固定流程') {
    try {
      const { startFlow } = await import('./flow/start.mjs');
      const pid = startFlow(id);
      byTable.add(j.pageId);
      node('job.mjs', ['update', `--id=${j.pageId}`, `--progress=派工方式：固定流程（${m.rule}）；流程啟動中${pid ? `（pid ${pid}）` : '（已在跑）'}`]);
      console.log(`[叫醒總管] ${j.title}：對照表「${m.rule}」走固定流程，總管不醒、不開卡（log：state/flows/${id}.log）`);
    } catch (e) { console.warn(`[叫醒總管] 固定流程啟動失敗，交總管：${e.message}`); }
    continue;
  }
  const r = spawnSync(process.execPath, [path.join('scripts', 'cards', 'dispatch_job.mjs'), `--job=${id}`, ...m.steps.map((s) => `--step=${s}`)], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
  if (r.status) { console.warn(`[叫醒總管] 對照表配到「${m.rule}」但開卡失敗（結束碼 ${r.status}），交總管：${(r.stderr || r.stdout).trim().slice(0, 300)}`); continue; }
  byTable.add(j.pageId);
  node('job.mjs', ['update', `--id=${j.pageId}`, `--progress=派工方式：對照表（${m.rule}）；${m.steps.map((s) => s.split('|')[0]).join(' → ')}`]);
  console.log(`[叫醒總管] ${j.title}：對照表「${m.rule}」直接派工，總管不醒\n${r.stdout.trim()}`);
}
const rest = all.filter((j) => !byTable.has(j.pageId));
if (!rest.length) process.exit(0);
const jobsLeft = jobs.filter((j) => !byTable.has(j.pageId));

// 11-25 使用者：AI 只用在寫測試、看錯誤、寫文件，總管（qachief）停用。配不到固定流程的不叫 AI 自己發揮，
// 改「等人決定」：辦公室「工單待決策」看得到，人改標題重開（照對照表的寫法）或決定不做。
const why = '配不到固定流程（scripts/flow/工單分流規則.json）：請用辦公室開單，或照對照表的寫法改標題（例：重測資產管理的網段、寫測試：…、比對文件：…）重開';
for (const j of jobsLeft) {
  node('job.mjs', ['update', `--id=${j.pageId}`, '--status=等人決定', `--progress=${why}`, `--result=${why}`]);
  console.warn(`[接單] ${j.title}：${why}`);
}
for (const e of rest.filter((x) => x.source !== '工單')) console.warn(`[接單] 事件開不成工單、沒人處理：${e.source}「${e.title}」`);
process.exit(0);
