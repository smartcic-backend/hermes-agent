// 接單（12-03 從 scripts/wake_chief.mjs 搬來，總管、看板派卡那段拿掉）：notion_watch.mjs --wake 有新事件時叫這支，AI_JOBS_FILE＝這次的事件清單。
//   node scripts/flow/intake.mjs        （notion_watch 自己叫；AI_WAKE_CMD 設成這支（伺服器在 server.env）；還寫舊的 wake_chief.mjs 也走這支）
//
// 做的事：
//   1. 缺陷改「已核對」、還沒有重現測試 → 開「補重現測試」工單（跟辦公室已發 issue 列的按鈕同一條固定流程）
//   2. 問題「已回答」→ 不開工單（答案留在問題上；寫測試、文件草稿在辦公室回答時已接著跑）
//   3. 其他事件（缺陷改「已修」…）開成工單；QA_QUEUE=kanban 時開好就結束（qa_runner 認領、run_job 自己配規則）
//   4. 非看板：改處理中 → 查 scripts/flow/工單分流規則.json → 配到就背景跑固定流程；配不到 → 等人決定（D45：不叫 AI 自己發揮）
// 這台不接單（QA_ACCEPT_JOBS=0）就什麼都不動。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { jobFromStdout } from '../job_schema.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const node = (script, args) => spawnSync(process.execPath, [path.join('scripts', script), ...args], { windowsHide: true, cwd: ROOT, encoding: 'utf8' });
export const NO_RULE = '配不到固定流程（scripts/flow/工單分流規則.json）：請用辦公室開單，或照規則的寫法改標題（例：重測資產管理的網段、寫測試：…、比對文件：…）重開';

{
  const { acceptsJobs, NOT_ACCEPTING } = await import('../host_role.mjs');
  if (!acceptsJobs()) { console.log(`[接單] ${NOT_ACCEPTING}`); process.exit(0); }
}
const raw = JSON.parse(fs.readFileSync(process.env.AI_JOBS_FILE, 'utf8'));

const events = raw.filter((e) => {
  if (e.source === '問題卡') { console.log(`[接單] 問題「${e.title}」已回答：答案留在問題上，不開工單`); return false; }
  if (e.source !== 'Bug Tracker' || e.kind !== '寫重現測試') return true;
  if (/tests\//.test(e.test || '')) { console.log(`[接單] 缺陷「${e.title}」已核對，已經有重現測試（${e.test}），不用補`); return false; }
  const id = String(e.pageId || '').replace(/-/g, '');
  const q = String(e.title || '').split('_').slice(2).join('_') || e.title;
  const r = node(path.join('flow', 'open_job.mjs'), ['--type=write', ...(e.module ? [`--module=${e.module}`] : []), `--need=補重現測試:${id}|${e.page || ''}|${q}`]);
  if (r.status) { console.warn(`[接單] 缺陷「${e.title}」開補重現測試工單失敗：${(r.stderr || r.stdout).trim().slice(0, 300)}`); return false; }
  console.log(`[接單] 缺陷「${e.title}」已核對 → 開補重現測試工單：${r.stdout.trim()}`);
  return false;
});

// 不是工單的事件先開成工單，固定流程照工單跑、job_closer 收尾（11-11：只記在別處的話，處理完「已修」就被丟掉，notion_watch 已記成看過）
const all = events.map((e) => {
  if (e.source === '工單') return e;
  const title = `${e.kind}：${e.title}`.slice(0, 80);
  const context = `${e.source}「${e.title}」狀態改了 → ${e.kind}。頁面：${e.url}${e.page ? `；頁面名稱：${e.page}` : ''}${e.test ? `；重測方式：${e.test}` : ''}`
    + (e.answer ? `。答案：${e.answer}` : '') + (e.blocks ? `；原本卡住的事：${e.blocks}` : '')
    + (e.source === 'Bug Tracker' && e.kind === '跑重現測試'
      ? `。跑完回寫 Notion：node scripts/bug_verify.mjs --id=${e.pageId.replace(/-/g, '')} --result=<測試全過填 已修好；有失敗填 還在> --trace=<trace 資料夾>（不要填這輪沒測到）` : '');
  const r = node('job.mjs', ['open', `--title=${title}`, '--kind=其他', ...(e.module ? [`--module=${e.module}`] : []),
    ...(e.page ? [`--page=${e.page}`] : []), `--background=${context}`, '--by=notion_watch', '--json']);
  let id = null;
  try { if (!r.status) id = jobFromStdout(r.stdout).id; } catch { /* 格式不對＝開不成 */ }
  if (!id) { console.warn(`[接單] 事件開不成工單、沒人處理：${e.source}「${e.title}」\n${r.stderr || r.stdout}`); return null; }
  return { source: '工單', pageId: id, title, kind: '其他', modules: e.module ? [e.module] : [], context };
}).filter(Boolean);

// QA_QUEUE=kanban：job.mjs open 已經在看板開好工單卡，qa_runner 會認領、run_job 自己配規則
{
  const { queueMode } = await import('../runner/kanban.mjs');
  if (queueMode() === 'kanban') {
    for (const j of all) console.log(`[接單] ${j.title}：已開成看板工單卡，qa_runner 會接手`);
    process.exit(0);
  }
}

const { matchJob } = await import('../dispatch_table.mjs');
for (const j of all) {
  const id = j.pageId.replace(/-/g, '');
  const r = node('job.mjs', ['update', `--id=${j.pageId}`, '--status=處理中', '--progress=已接單，查分流規則']);
  if (r.status) console.warn(`[接單] 工單改處理中失敗：${j.title}\n${r.stderr || r.stdout}`);
  let m;
  try { m = matchJob(j); } catch (e) { m = { rule: null, why: `分流規則讀不了：${e.message}` }; }
  if (m.rule && m.engine === '固定流程') {
    try {
      const { startFlow } = await import('./start.mjs');
      const pid = startFlow(id);
      node('job.mjs', ['update', `--id=${j.pageId}`, `--progress=派工方式：固定流程（${m.rule}）；流程啟動中${pid ? `（pid ${pid}）` : '（已在跑）'}`]);
      console.log(`[接單] ${j.title}：規則「${m.rule}」走固定流程（log：state/flows/${id}.log）`);
      continue;
    } catch (e) { m = { rule: null, why: `固定流程啟動失敗：${e.message}` }; }
  }
  const why = m.rule ? NO_RULE : `${m.why ? `${m.why}；` : ''}${NO_RULE}`;
  node('job.mjs', ['update', `--id=${j.pageId}`, '--status=等人決定', `--progress=${why}`, `--result=${why}`]);
  console.warn(`[接單] ${j.title}：${why}`);
}
process.exit(0);
