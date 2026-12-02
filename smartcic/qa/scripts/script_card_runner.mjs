// 腳本卡執行器（不用 AI）：看板上「腳本卡」由程式直接接卡、跑、交卡，不叫醒 AI 員工。
// 2026-11-11 Hermes 自測 A4／C4：已更版的探索員、文件員卡都是「一行腳本＋照抄 summary」，
// 卡片時間 4～10 分鐘幾乎全是 qwen 回應（腳本 10 秒～1 分鐘）→ 這類卡改由這支跑。
//
// 腳本卡＝沒有指派員工（Hermes 不會叫 AI 接）、內文有一行「腳本卡：update-card｜角色：探索員」。
// dispatch-job 開這種卡；job_closer 每 5 秒呼叫一次 `--once`。卡做完會補上員工 profile（辦公室、工單結果照樣顯示是誰做的）。
//
//   node scripts/script_card_runner.mjs --once        撿目前 ready 的腳本卡：這裡依序 claim，每張開一個子程序平行跑，不等它們跑完
//   node scripts/script_card_runner.mjs --card=t_xxx  只處理這張（測試用；自己 claim、跑完才結束）
//   （內部）--card=t_xxx --claimed                     --once 開的子程序：卡已 claim，直接跑
// 結束碼：0 正常（含沒有卡可做）；1 讀不到看板
// 子程序的輸出寫 state/script_cards.log。
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin } from './hermes_paths.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
const STATE = path.join(process.env.QA_STATE_ROOT || ROOT, 'state'); // QA_STATE_ROOT 只給單元測試用
const HERMES = hermesBin();
const TEST = process.env.SCRIPT_CARD_TEST === '1'; // 單元測試：多一種假腳本卡、不寫辦公室狀態
const PROFILE = { 總管: 'qachief', 探索員: 'qaexplorer', 業務流程員: 'qaflow', 缺陷員: 'qadefect', 文件員: 'qadocs' };
// 腳本卡種類 → 跑什麼（新增種類就加一行）
const KINDS = {
  'update-card': (card, role) => [process.execPath, ['scripts/cards/update_card.mjs', `--card=${card}`, `--role=${role}`]],
  // 缺陷重測（有測試路徑的）：7e 的 scripts/retest_card.mjs，跑測試、bug_verify 回寫、失敗交缺陷員
  'retest': (card) => [process.execPath, ['scripts/retest_card.mjs', `--card=${card}`]],
  // 已更版的業務流程員：頁面物件沒變就直接交回不受影響，有變才開 AI 卡（11-11 自測S6）
  'flow-impact': (card) => [process.execPath, ['scripts/flow_impact_card.mjs', `--card=${card}`]],
  // 探索員「探索幾頁（唯讀）」：update_page_check＋列欄位／篩選／按鈕、跟頁面物件比（11-12 自測S7：AI 316 秒、漏報缺的篩選）
  'explore-page': (card) => [process.execPath, ['scripts/explore_page_card.mjs', `--card=${card}`]],
  // 業務流程員寫入回歸（有測試路徑）：AI 的終端機 600 秒會把整個模組的回歸砍掉重跑（11-12 自測S22：15:16、15:26 各砍一次）
  'flow-run': (card) => [process.execPath, ['scripts/cards/run_flow_card.mjs', `--card=${card}`]],
  // 完整一輪／重置後某模組重測：直接跑 run_round.ps1（D33），跑完讀結果交缺陷員／文件員
  'round': (card) => [process.execPath, ['scripts/round_result_card.mjs', `--card=${card}`, ...(process.argv.includes('--dry-run') ? ['--dry-run'] : [])]],
};
// 每種腳本卡的時間上限、多久沒進度就當卡住（分）。沒列的用 default。
// 「進度」＝輸出有新的一行（跟上一行不同）；卡住就砍整個程序樹（含 playwright）、放鎖、block（監督 11-12）
export const LIMITS = { default: { maxMin: 60, stallMin: 15 }, 'flow-run': { maxMin: 180, stallMin: 15 }, round: { maxMin: 360, stallMin: 30 } };
const limitOf = (kind) => ({ ...LIMITS.default, ...(LIMITS[kind] || {}) });
// claim 的 TTL 要比時間上限長：腳本卡沒有 worker_pid，Hermes 看 claim 過期就收回、卡變回 ready，runner 會再接一次＝重跑（11-12 查到；原本固定 900 秒）
const claimTtl = (kind) => String(limitOf(kind).maxMin * 60 + 600);
// 單元測試用：睡 2 秒、記開始時間、照卡片內文「結束碼：N」結束
if (TEST) KINDS['selftest-sleep'] = (card, role, body) => [process.execPath, ['-e',
  `require('fs').appendFileSync(process.env.FAKE_DIR + '/start.log', '${card} ' + Date.now() + '\\n'); setTimeout(() => process.exit(${Number(body.match(/結束碼[：:]\s*(\d+)/)?.[1] || 0)}), 2000)`]];
// 單元測試：一直印同一行＋開一個長命的孫程序（記 PID）→ 要被「沒進度」砍、孫程序也要死
if (TEST) KINDS['selftest-stall'] = () => [process.execPath, ['-e',
  `const c = require('child_process').spawn(process.execPath, ['-e', 'setInterval(()=>{}, 1000)'], { stdio: 'ignore' }); require('fs').writeFileSync(process.env.FAKE_DIR + '/grandchild.pid', String(c.pid)); setInterval(() => console.log('同一行'), 200)`]];
// 單元測試：一直有新的一行、但跑不完 → 要被「時間上限」砍
if (TEST) KINDS['selftest-long'] = () => [process.execPath, ['-e', `let i = 0; setInterval(() => console.log('第 ' + (i++) + ' 行'), 200)`]];
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const stamp = () => new Date().toLocaleString('zh-TW', { hour12: false });
const run = (cmd, args, timeout = 120000) => spawnSync(cmd, args, { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout, env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
// HERMES_BIN 指到 .mjs＝單元測試的假 hermes
const hermes = (args, timeout) => (HERMES.endsWith('.mjs') ? run(process.execPath, [HERMES, ...args], timeout) : run(HERMES, args, timeout));
const MARK = /腳本卡[：:]\s*([\w-]+)\s*[｜|]\s*角色[：:]\s*([^\s｜|]+)/;

// 腳本結束碼 → 這張卡怎麼收：0 交卡（complete）；非 0／逾時 → block，工單變「等人決定」，失敗不會藏在「完成」的 summary 裡（11-12 Critic）
export const cardOutcome = (exitCode) => (exitCode === 0 ? 'complete' : 'block');

// 只有直接執行才跑（被單元測試 import 時不跑）；比對不分大小寫：Windows 磁碟代號大小寫可能不同
if (path.resolve(process.argv[1] || '').toLowerCase() === SELF.toLowerCase()) main();

async function main() {
  let cards;
  try {
    const r = hermes(['kanban', 'list', '--json']);
    const j = JSON.parse(r.stdout);
    cards = j.tasks || j;
  } catch (e) { console.error(`[${stamp()}] 讀不到看板：${e.message}`); process.exit(1); }

  const one = arg('card');
  const todo = cards.filter((c) => (one ? c.id === one : c.status === 'ready' && !c.assignee) && MARK.test(c.body || ''));
  if (one) {
    for (const c of todo) await runCard(c, process.argv.includes('--claimed'));
    if (!todo.length) console.log(`[${stamp()}] ${one} 不是可執行的腳本卡（要沒指派、內文有「腳本卡：…｜角色：…」）`);
    return;
  }
  // --once：在這裡依序 claim（每張約 1 秒，防重複），claim 到的各開一個子程序平行跑、不等。
  // 以前一張接一張：已更版時業務流程員（flow-impact）和文件員兩張同時 ready，文件員要等前一張跑完（11-12 自測S6：等派 62 秒）。
  // 不等子程序：job_closer 每 5 秒叫一次這支，下一張變 ready 的卡也不用等前面的卡跑完。
  let log = 'ignore';
  try { fs.mkdirSync(STATE, { recursive: true }); log = fs.openSync(path.join(STATE, 'script_cards.log'), 'a'); } catch { /* 寫不了紀錄也照跑 */ }
  for (const c of todo) {
    const [, kind, role] = c.body.match(MARK);
    if (!KINDS[kind] || !PROFILE[role]) { console.error(`[${stamp()}] ${c.id}：不認得的腳本卡（${kind}／${role}），跳過`); continue; }
    const cl = hermes(['kanban', 'claim', c.id, '--ttl', claimTtl(kind)]);
    if (cl.status) { console.log(`[${stamp()}] ${c.id}：別人先接了，跳過`); continue; }
    try {
      const child = spawn(process.execPath, [SELF, `--card=${c.id}`, '--claimed'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log], windowsHide: true, env: process.env });
      child.on('error', (e) => hermes(['kanban', 'block', c.id, `腳本卡開不起來：${e.message}`.slice(0, 500)]));
      child.unref();
      console.log(`[${stamp()}] ${c.id} ${role} ${kind} 開跑（子程序 ${child.pid}）`);
    } catch (e) {
      // 已 claim 卻開不起來：block，不讓卡停在 running 等 900 秒逾時
      hermes(['kanban', 'block', c.id, `腳本卡開不起來：${e.message}`.slice(0, 500)]);
      console.error(`[${stamp()}] ${c.id} 開不起來：${e.message}`);
    }
  }
}

// 砍整個程序樹：Windows 的 kill 只砍到 node 本身，底下的 run_locked／playwright 會變孤兒繼續跑（11-12 15:34 看到孤兒 playwright）
const killTree = (pid) => {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else { try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch {} } }
};
// 跑腳本、看進度：超過 maxMin 或 stallMin 沒有新的一行就砍。回 { status, out, why }；status null＝被砍
export function runWatched(cmd, args, { maxMin, stallMin }, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: ROOT, windowsHide: true, env: { ...process.env, MSYS_NO_PATHCONV: '1', ...env }, detached: process.platform !== 'win32' });
    let out = '', last = '', lastAt = Date.now(), why = '';
    const t0 = Date.now();
    const onData = (d) => {
      out += d;
      const lines = String(d).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.some((l) => l !== last)) { lastAt = Date.now(); last = lines.at(-1) || last; }
    };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    const tick = setInterval(() => {
      if (Date.now() - t0 > maxMin * 60_000) why = `超過時間上限 ${maxMin} 分`;
      else if (Date.now() - lastAt > stallMin * 60_000) why = `${stallMin} 分沒有進度（最後一行：${last.slice(0, 80)}）`;
      if (why) { clearInterval(tick); killTree(child.pid); }
    }, Math.min(30_000, Math.min(stallMin, maxMin) * 60_000 / 3));
    child.on('error', (e) => { why ||= `開不起來：${e.message}`; });
    child.on('close', (code) => { clearInterval(tick); resolve({ status: why ? null : code, out, why }); });
  });
}

async function runCard(c, claimed) {
  const [, kind, role] = c.body.match(MARK);
  if (!KINDS[kind] || !PROFILE[role]) { console.error(`[${stamp()}] ${c.id}：不認得的腳本卡（${kind}／${role}），跳過`); return; }
  // --dry-run（只有 --card 模式）：不 claim、不交卡，只印這張卡會跑什麼（契約_長步驟改腳本卡.md B）
  if (process.argv.includes('--dry-run')) {
    const [cmd, args] = KINDS[kind](c.id, role, c.body);
    // 只有 round 自己認得 --dry-run（印 run_round 指令）；其他種類只印、不執行
    const r = kind === 'round' ? spawnSync(cmd, args, { cwd: ROOT, windowsHide: true, encoding: 'utf8', env: process.env }) : { stdout: '' };
    console.log(`[dry-run] ${c.id} ${kind}：${cmd} ${args.join(' ')}\n${(r.stdout || '').trim()}`);
    return;
  }
  if (!claimed) {
    const cl = hermes(['kanban', 'claim', c.id, '--ttl', claimTtl(kind)]);
    if (cl.status) { console.log(`[${stamp()}] ${c.id}：別人先接了，跳過`); return; }
  }
  const task =(c.body.match(/要做什麼[：:](.*)/)?.[1] || c.title).trim().slice(0, 60);
  if (!TEST) run(process.execPath, ['scripts/ai_status.mjs', 'start', `--role=${role}`, `--task=${task}（腳本卡）`, '--total=1']);
  const t0 = Date.now();
  const [cmd, args] = KINDS[kind](c.id, role, c.body);
  // 單元測試用環境變數縮短上限（SCRIPT_CARD_MAX_MIN／SCRIPT_CARD_STALL_MIN，可小數）
  const lim = { ...limitOf(kind), ...(TEST && process.env.SCRIPT_CARD_MAX_MIN ? { maxMin: Number(process.env.SCRIPT_CARD_MAX_MIN) } : {}), ...(TEST && process.env.SCRIPT_CARD_STALL_MIN ? { stallMin: Number(process.env.SCRIPT_CARD_STALL_MIN) } : {}) };
  const r = await runWatched(cmd, args, lim);
  const out = r.out;
  const summary = (out.split('===== 卡片 summary（照抄')[1]?.split('\n').slice(1).join(' ').trim()) || `腳本沒跑完（${r.why || `結束碼 ${r.status}`}）：${out.trim().split('\n').slice(-2).join(' ')}`;
  const how = cardOutcome(r.status);
  const done = how === 'complete'
    ? hermes(['kanban', 'complete', c.id, '--summary', summary, '--result', summary])
    : hermes(['kanban', 'block', c.id, `腳本卡失敗（${r.why || `結束碼 ${r.status}`}）：${summary}`.slice(0, 500)]);
  // 補上是誰做的（卡已 done／blocked，不會叫醒 AI）；交卡／block 失敗時卡還在 ready，這時指派會讓 Hermes 叫 AI 來做腳本卡 → 不指派（11-12 Critic）
  // block 的不指派：總管 unblock 後要回到腳本卡、由這支重跑，不是叫 AI 來做（11-12 自測S22：unblock 後變成 AI 探索員接手）
  if (done.status === 0 && how === 'complete') hermes(['kanban', 'assign', c.id, PROFILE[role]]);
  // 文件員比對有「要改」的頁 → 開一張 AI 卡給文件員寫草稿（判斷、寫字才需要 AI）；同工單 id，收尾會等它
  if (role === '文件員' && /：要改（/.test(summary)) {
    const job = c.body.match(/工單[：:]\s*([0-9a-f]{32})/)?.[1] || '';
    const body = [`工單：${job}`, `來源：腳本卡 ${c.id} 的文件更版比對`, '要做什麼：照比對結果寫草稿（員工/文件員.md 第 3～8 步），只寫草稿、開問題卡「可以發佈嗎」，不發佈',
      `比對結果：${summary}`, '做完照你的角色檔交回（kanban_complete 的 summary 寫草稿路徑、問題卡連結）。'].join('\n');
    const mk = hermes(['kanban', 'create', `【寫草稿】文件員：${task.slice(0, 20)}`, '--assignee', 'qadocs', '--workspace', `dir:${ROOT}`, '--body', body,
      '--created-by', 'qachief', '--idempotency-key', `draft:${c.id}`, '--json']);
    console.log(`[${stamp()}] ${c.id} 有要改的頁 → 寫草稿卡 ${mk.stdout.match(/t_[0-9a-f]+/)?.[0] || '開卡失敗：' + (mk.stderr || mk.stdout).trim().split('\n').at(-1)}`);
  }
  if (!TEST) run(process.execPath, ['scripts/ai_status.mjs', 'done', `--role=${role}`, `--note=${summary.slice(0, 80)}`]);
  console.log(`[${stamp()}] ${c.id} ${role} ${kind} ${((Date.now() - t0) / 1000).toFixed(0)}s ${r.why || `結束碼 ${r.status}`}${done.status ? '（交卡失敗：' + (done.stderr || done.stdout).trim().split('\n').at(-1) + '）' : ''}`);
}
