// 系統自測：開一張小工單 → 叫醒總管 → 等工單結束 → 拆每一段花多久、每張卡幾次模型呼叫、花多少錢。
// 一次跑一個情境（避免搶鎖讓時間失真）；結果追加到 reports/selftest/runs.jsonl，並重寫 reports/selftest/總表.md。
//
//   node scripts/selftest_run.mjs <情境代號…>        例：node scripts/selftest_run.mjs S1 S3
//   node scripts/selftest_run.mjs --list
//
// 花費上限：開跑前看 state/cost_guard.json（scripts/cost_guard.mjs 寫），已超過就不開。
import { flowDir } from './flow/flow_dir.mjs';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIX, VERIFY } from './selftest_fixtures.mjs';
import { jobFromStdout } from './job_schema.mjs';
import { readPidFile } from './proc_id.mjs';
import { hermesHome } from './hermes_paths.mjs';
import { kanban as kanbanCmd, queueMode } from './runner/kanban.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES_DIR = hermesHome();
const HERMES = process.env.HERMES_BIN || path.join(HERMES_DIR, 'bin', 'hermes.exe');
const OUT_DIR = path.join(ROOT, 'reports', 'selftest');
const RUNS = path.join(OUT_DIR, 'runs.jsonl');
const USD_TWD = 32;
const ROLE = { qachief: '總管', qaexplorer: '探索員', qaflow: '業務流程員', qadefect: '缺陷員', qadocs: '文件員' };

// 情境：背景沿用 11-10～11-11 qwen 自測同內容，才能對照；base＝qwen 當時的數字（秒）
const S = {
  S1: { name: '最小閉環：業務流程員跑 1 支 API', module: 'IPAM固網管理', kind: '其他', base: { total: null, flowCard: 204 },
    bg: '請業務流程員跑 IPAM 固網跨行網那支 API 測試（tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts），把結果交回。' },
  S2: { name: '臨時支援：3 張卡平行', module: 'IPAM固網管理', kind: '其他', base: { total: 516 },
    bg: '系統自測（小規模）。業務流程員同時開 3 張卡（臨時支援平行，用 dispatch-job 的「 + 」），各跑一支 IPAM API 測試：tests/_agents_trial/_api/IPAM/01_固網.api.spec.ts、tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts、tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts（共用 IPAM 鎖，會自己排隊）。有失敗會自動交缺陷員分類與查重（Notion Bug Tracker 已有的不要重開），只寫報告、回寫最後驗證。' },
  S3: { name: '失敗交缺陷員分類查重', module: 'IPAM行動網路管理', kind: '其他', base: { flowCard: 264, defectCard: 1463 },
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 行網 API 測試（tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts）；裡面有已知的失敗，會自動交缺陷員分類與查重（Notion Bug Tracker 已有的不要重開），只寫報告、回寫最後驗證。' },
  S4: { name: '缺陷已修→重測（有測試）', fixture: 'S4', module: 'IPAM固網管理', kind: '其他', page: '跨固網行網', base: { defectCard: 2057 },
    title: '跑重現測試：【系統自測】IPAM固網管理_跨固網行網_假缺陷（測完刪除）',
    bg: 'Bug Tracker「【系統自測】IPAM固網管理_跨固網行網_假缺陷（測完刪除）」狀態改了 → 缺陷員跑重現測試。頁面：https://app.notion.com/p/41574f4b404281d1ba52d5c7cf3642ae；頁面名稱：跨固網行網；重測方式：tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts。跑完回寫 Notion：node.exe scripts/bug_verify.mjs --id=41574f4b404281d1ba52d5c7cf3642ae --result=<測試全過填 已修好；有失敗填 還在> --trace=<trace 資料夾>（不要填這輪沒測到）' },
  S5: { name: '缺陷已修→手動重測（沒測試）', fixture: 'S5', module: '系統設定', kind: '其他', page: '登入(出)紀錄', base: { defectCard: 1028 },
    title: '跑重現測試：【系統自測】系統設定_登入出紀錄_假缺陷手動重測（測完刪除）',
    bg: 'Bug Tracker「【系統自測】系統設定_登入出紀錄_假缺陷手動重測（測完刪除）」狀態改了 → 缺陷員跑重現測試。頁面：https://app.notion.com/p/41574f4b404281a08aa9e88aceac3c24；頁面名稱：登入(出)紀錄；重測方式：手動：打開 系統設定 › 登入(出)紀錄，列表欄名應該是「瀏覽器版本」，不該出現「流灠」。跑完回寫 Notion：node.exe scripts/bug_verify.mjs --id=41574f4b404281a08aa9e88aceac3c24 --result=<測試全過填 已修好；有失敗填 還在> --trace=<trace 資料夾>（不要填這輪沒測到）' },
  S6: { name: '已更版 1 頁：探索→流程＋文件', module: 'IPAM固網管理', kind: '已更版', page: 'IPAM固網管理 › 變更歷程（/ipamFixed/#/fixedHistory）', base: { total: 1320 },
    bg: '系統自測（小規模）：只做 IPAM固網管理 › 變更歷程 1 頁（/ipamFixed/#/fixedHistory）、唯讀。更版前快照用 state/page-snapshots/_selftest_before（自測假資料：更版前少了「詳細描述」欄）。探索員比對 → 業務流程員重產受影響的測試（沒受影響就說明）→ 文件員比對文件、只寫草稿不發佈。' },
  S7: { name: '探索 1 頁（唯讀）', module: 'IPAM固網管理', kind: '探索', page: 'IPAM固網管理 › 變更歷程（/ipamFixed/#/fixedHistory）', base: {},
    bg: '系統自測（小規模）：探索員只探索 IPAM固網管理 › 變更歷程 1 頁（/ipamFixed/#/fixedHistory），只做唯讀，不要按新增／刪除／核可；交回這頁有哪些欄位、篩選、按鈕，跟現有頁面物件有沒有差。' },
  S8: { name: '總管直接回答（不用派員工）', module: 'IPAM固網管理', kind: '其他', base: {},
    bg: '系統自測（小規模）：請總管自己查、不要派員工、不要跑測試：IPAM 固網目前有哪幾支 API 測試（tests/_agents_trial/_api/IPAM/ 底下的檔名），把清單寫進工單結果，工單改完成。' },
  // 以下 S9～S11：第二階段（專案管理/契約_Gemini自測第二階段.md）。setup／teardown／verify 在 scripts/selftest_fixtures.mjs
  S9: { name: '已知失敗但特徵不同：照開缺陷員卡', module: 'IPAM行動網路管理', kind: '其他', base: {}, fixture: 'S9',
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 行網 API 測試（tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts）；有失敗會自動交缺陷員分類與查重（Notion Bug Tracker 已有的不要重開），只寫報告、回寫最後驗證。' },
  S10: { name: '回歸：Notion 已結案又失敗', module: 'IPAM行動網路管理', kind: '其他', base: {}, fixture: 'S10',
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 行網 API 測試（tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts）；有失敗會自動交缺陷員分類與查重（Notion Bug Tracker 已有的不要重開），只寫報告、回寫最後驗證。' },
  S11: { name: '中規模：IPAM 3 支＋資產管理 1 支＋1 頁更版', module: 'IPAM固網管理', kind: '已更版', page: 'IPAM固網管理 › 變更歷程（/ipamFixed/#/fixedHistory）', base: {},
    bg: '系統自測（中規模）。同一張工單做兩件事：(1) 業務流程員跑寫入測試：tests/_agents_trial/_api/IPAM/01_固網.api.spec.ts、tests/_agents_trial/_api/IPAM/02_行網.api.spec.ts、tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts、tests/_agents_trial/_api/資產管理/04_網段.api.spec.ts（同一把鎖的併成一張卡；IPAM 和資產管理是不同鎖，可以同時跑）。有失敗會自動交缺陷員分類與查重（Notion Bug Tracker 已有的不要重開），只寫報告、回寫最後驗證。(2) 已更版 1 頁：只做 IPAM固網管理 › 變更歷程 1 頁（/ipamFixed/#/fixedHistory）、唯讀。更版前快照用 state/page-snapshots/_selftest_before（自測假資料：更版前少了「詳細描述」欄）。探索員比對 → 業務流程員重產受影響的測試（沒受影響就說明）→ 文件員比對文件、只寫草稿不發佈。' },
  // 以下 S12～S19：11-12 下午「還沒測過的小情境」（監督轉達使用者）：跑一次、抓問題，不重跑
  S15: { name: '工單看不懂：該開問題卡、不亂派', module: '資產管理', kind: '其他', base: {},
    bg: '幫我看一下那個怪怪的' },
  S16: { name: '工單寫錯測試路徑（不存在的檔）', module: 'IPAM固網管理', kind: '其他', base: {},
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 固網 API 測試（tests/_agents_trial/_api/IPAM/09_不存在.api.spec.ts），把結果交回。' },
  S14: { name: '開跑前檢查不過（假的：資產管理缺資料）', fixture: 'S14', module: '資產管理', kind: '其他', base: {},
    bg: '系統自測（小規模）。請業務流程員跑資產管理網段 API 測試（tests/_agents_trial/_api/資產管理/04_網段.api.spec.ts），把結果交回。' },
  S18: { name: '缺陷已修但重測還紅（腳本卡）', fixture: 'S18', module: 'IPAM行動網路管理', kind: '其他', page: 'PGW管理', base: {},
    title: '跑重現測試：【系統自測】IPAM行動網路管理_已修但重測還紅（測完刪除）', bg: '（setup 產生）' },
  S12: { name: '兩張小工單同時開（IPAM＋資產管理）', module: 'IPAM行動網路管理', kind: '其他', base: {},
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 跨固網行網 API 測試（tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts），把結果交回。',
    twin: { module: '資產管理', bg: '系統自測（小規模）。請業務流程員跑資產管理網段 API 測試（tests/_agents_trial/_api/資產管理/04_網段.api.spec.ts），把結果交回。' } },
  S13: { name: '兩張同模組寫入同時開（都 IPAM，要等鎖）', module: 'IPAM固網管理', kind: '其他', base: {},
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 固網 API 測試（tests/_agents_trial/_api/IPAM/01_固網.api.spec.ts），把結果交回。',
    twin: { module: 'IPAM固網管理', bg: '系統自測（小規模）。請業務流程員跑 IPAM 跨固網行網 API 測試（tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts），把結果交回。' } },
  S19: { name: '卡跑到一半 gateway 重啟', module: 'IPAM固網管理', kind: '其他', base: {}, restartWhenRunning: true,
    bg: '系統自測（小規模）。請業務流程員跑 IPAM 跨固網行網 API 測試（tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts），把結果交回。' },
  S20: { name: '文件員寫一頁草稿（AI 路徑）', fixture: 'S20', module: 'FW規則檢視', kind: '其他', page: 'FW規則檢視 › 防火牆盤點統計', base: {},
    bg: '系統自測（小規模）：更新 FW規則檢視 › 防火牆盤點統計 的文件草稿（重拍截圖、只寫草稿不發佈）。' },
  S21: { name: '已更版且文件真的有差（文件員比對→寫草稿→交總管）', fixture: 'S21', module: 'IPAM固網管理', kind: '已更版', page: 'IPAM固網管理 › 變更歷程（/ipamFixed/#/fixedHistory）', base: {},
    bg: '系統自測（小規模）：已更版 1 頁 IPAM固網管理 › 變更歷程（/ipamFixed/#/fixedHistory）。探索員、業務流程員已經處理完，這張只派文件員比對文件（要改就寫草稿、不發佈）。更版前快照用 state/page-snapshots/_selftest_S21_before' },
  S22: { name: '真實常用：.89 更版，重測資產管理（不給路徑、頁名）', module: '資產管理', kind: '已更版', base: {}, jobMin: 120, cardMin: 60, budgetTwd: 100, progress: true,
    bg: '.89 更版，重測資產管理' },
  // S23：新增業務流程 → 業務流程員產 API 版＋畫面版（不給路徑）；用真缺口 F31。驗收見 selftest_fixtures.mjs S23.verify
  S23: { name: '新增業務流程 → 產出 API＋畫面兩版測試（不給路徑）', fixture: 'S23', module: '資產管理', kind: '其他', base: {}, jobMin: 120, cardMin: 60, budgetTwd: 50, progress: true,
    bg: '資產管理新增流程 F31 Scan 參數 → 掃描排程，補測試' },
  // M1：核心閉環（D33 收尾）。工單照真人口吻、不給檔名，總管要自己挑到 04_網段＋04b 假失敗（fixture 建、teardown 刪）
  M1: { name: '核心閉環：重測資產管理的網段（不給檔名）', fixture: 'M1', module: '資產管理', kind: '其他', base: {}, jobMin: 10, budgetTwd: 8,
    bg: '重測資產管理的網段' },
  // M1b：M1 補測缺陷員那段（11-12 M1 總管沒挑到 04b）。工單直接給 04b 路徑，驗 job_closer→缺陷員建待核對→工單完成
  M1b: { name: 'M1 補測：新失敗交缺陷員建待核對', fixture: 'M1', module: '資產管理', kind: '其他', base: {}, jobMin: 6, budgetTwd: 5,
    bg: '重測資產管理網段：tests/_agents_trial/_api/資產管理/04b_網段_自測新失敗.api.spec.ts' },
  // M1g：同 M1，但走固定流程（D38）：不叫醒總管、不經 gateway，直接 node scripts/flow/run_job.mjs --job=<id>
  M1g: { name: '固定流程：重測資產管理的網段（不給檔名）', fixture: 'M1', runner: 'flow', module: '資產管理', kind: '其他', base: {}, jobMin: 10, budgetTwd: 8,
    bg: '重測資產管理的網段' },
  // H 系列（契約_固定流程打包進Hermes.md §7）：走真的入口 wake_chief，對照表引擎＝固定流程 → 背景 run_job；驗不開卡、不經 gateway
  H1: { name: '固定流程經 wake_chief：新失敗列出來、等人決定（主線不叫 AI）', fixture: 'M1', runner: 'wake', module: '資產管理', kind: '其他', base: {}, jobMin: 10, bg: '重測資產管理的網段' },
  H2: { name: '固定流程經 wake_chief：全綠', runner: 'wake', module: '資產管理', kind: '其他', base: {}, jobMin: 10, bg: '重測資產管理的網段' },
  H3: { name: '固定流程經 wake_chief：已知失敗回寫還在', fixture: 'H3', runner: 'wake', module: '資產管理', kind: '其他', base: {}, jobMin: 10, bg: '重測資產管理的網段' },
  H4: { name: '固定流程經 wake_chief：跑完測試被砍 → job_closer 重啟接續', fixture: 'M1', runner: 'wake', killAfter: 'runTests', module: '資產管理', kind: '其他', base: {}, jobMin: 10, bg: '重測資產管理的網段' },
  // M2：更版一頁。假的更版前快照（fixture M2）：1 個真變化（備註欄不見）＋資料雜訊（總筆數、一列名稱）
  M2: { name: '更版一頁：資產管理 › 機房地點管理（1 真變化＋雜訊）', fixture: 'M2', module: '資產管理', kind: '已更版', page: '資產管理 › 機房地點管理（/assetsmanager/#/assetsManager/DataCenter）', base: {}, jobMin: 10,
    bg: '.89 更版了，資產管理 › 機房地點管理（/assetsmanager/#/assetsManager/DataCenter）這頁要確認。更版前快照用 state/page-snapshots/_selftest_M2_before' },
  S17: { name: '全新失敗（Bug Tracker 查不到）', fixture: 'S17', module: '資產管理', kind: '其他', base: {},
    bg: '系統自測（小規模）。請業務流程員跑資產管理 API 測試（tests/_agents_trial/_api/資產管理/99_自測新失敗.api.spec.ts）；有失敗會自動交缺陷員分類與查重，查不到的照規矩建待核對缺陷。' },
};

const argv = process.argv.slice(2);
if (argv.includes('--list')) { for (const [k, v] of Object.entries(S)) console.log(k, v.name); process.exit(0); }
// --dry-run：只做 setup → teardown（不開工單、不叫醒總管），驗證假資料會還原
const DRY = argv.includes('--dry-run');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now() / 1000;
const node = (args, env) => spawnSync(process.execPath, args, { windowsHide: true, cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } });
const py = (code, ...a) => { const r = spawnSync('python', ['-c', code, ...a], { windowsHide: true, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf8' } }); return r.status ? null : r.stdout; };
// QA_QUEUE=kanban：工單卡、AI 判斷子卡都在 qa 看板（不是 default），走 adapter 讀（不經 hermes CLI／gateway）
const kanban = () => {
  if (queueMode() === 'kanban') { const r = kanbanCmd('list'); return Array.isArray(r) ? r.map((c) => ({ ...c, id: c.card })) : []; }
  try { return JSON.parse(spawnSync(HERMES, ['kanban', 'list', '--json'], { windowsHide: true, encoding: 'utf8' }).stdout); } catch { return []; }
};
const jobOf = (id) => { try { return JSON.parse(node(['scripts/job.mjs', 'list', '--status=all', '--json']).stdout).find((j) => j.id === id); } catch { return null; } };

// 某 profile 在時間窗內的 session：模型呼叫次數、花費、開始結束
function sessions(profile, from, to, titleHint) {
  const out = py(`
import sqlite3,json,sys
db=sqlite3.connect('file:'+sys.argv[1]+'?mode=ro',uri=True)
rows=db.execute('select id,title,started_at,ended_at,api_call_count,coalesce(estimated_cost_usd,0) from sessions where started_at between ? and ? order by started_at',(float(sys.argv[2]),float(sys.argv[3]))).fetchall()
print(json.dumps(rows))`, path.join(HERMES_DIR, 'profiles', profile, 'state.db'), String(from - 5), String(to + 5));
  let rows = [];
  try { rows = JSON.parse(out || '[]'); } catch {}
  rows = rows.map(([id, title, s, e, calls, usd]) => ({ id, title, start: s, end: e, calls, usd }));
  return titleHint ? rows.filter((r) => { const t = (r.title || '').replace(/ #\d+$/, ''); return !t || t.startsWith(titleHint) || titleHint.startsWith(t); }) : rows; // Hermes 重試後標題會加「 #4」（11-12 S7 算成 0 次）
}
const spendSince = (t) => {
  let usd = 0;
  for (const p of Object.keys(ROLE)) for (const s of sessions(p, t, now() + 3600)) usd += s.usd;
  return usd;
};

function guardOver() {
  try { const g = JSON.parse(fs.readFileSync(path.join(ROOT, 'state', 'cost_guard.json'), 'utf8')); return g.over ? g : null; } catch { return null; }
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const key of argv.filter((a) => S[a])) {
  if (guardOver()) { console.error('[selftest] 花費上限已到，不再開情境'); process.exit(3); }
  const sc = S[key];
  // 看板模式：斷了接著跑靠「認領過期 → qa_runner 收回再認領」（QA_CLAIM_TTL，預設 15 分），不是 job_closer --close-only；
  // 這種情境在 scripts/runner/runner.test.mjs 驗，這裡跳過免得誤報
  if (sc.killAfter && queueMode() === 'kanban') { console.log(`[${key}] 看板模式不跑（接續改由 qa_runner 收回過期認領，見 runner.test.mjs）`); continue; }
  const fx = sc.fixture ? FIX[sc.fixture] : null;
  let ctx = null;
  // 假資料一定還原：正常結束、例外、Ctrl+C 都走 teardown（teardown 自己可重入）
  const onSig = async () => { console.error(`[${key}] 中斷，還原假資料…`); try { await fx?.teardown(ctx); } finally { process.exit(130); } };
  if (fx) { process.once('SIGINT', onSig); process.once('SIGTERM', onSig); }
  try {
  if (fx) { ctx = await fx.setup(sc); console.log(`[${key}] setup：${ctx.note}`); }
  if (DRY) { console.log(`[${key}] --dry-run：不開工單、不叫醒總管`); continue; }
  const stamp = new Date().toLocaleString('zh-TW', { hour12: false });
  const title = sc.title || `【系統自測${key}】${sc.name}`;
  const rec = { key, name: sc.name, stamp, opened: now() };
  const o = node(['scripts/job.mjs', 'open', `--title=${title}`, `--kind=${sc.kind}`, `--module=${sc.module}`, ...(sc.page ? [`--page=${sc.page}`] : []), `--background=${ctx?.bg || sc.bg}`, '--by=selftest_run', '--json']);
  let id = null;
  try { id = o.status ? null : jobFromStdout(o.stdout).id; } catch { /* 下面印錯誤 */ }
  if (!id) { console.error(`[${key}] 開不了工單：${o.stderr || o.stdout}`); continue; }
  rec.job = id;
  const f = path.join(ROOT, 'state', `selftest_${key}.json`);
  fs.writeFileSync(f, JSON.stringify([{ source: '工單', pageId: id, title, kind: sc.kind, modules: [sc.module], context: ctx?.bg || sc.bg }]));
  // sc.twin：同時再開一張工單、各自叫醒總管（S12／S13：兩個 wake 會不會互搶、收尾兩張都收對）
  let twin = null;
  if (sc.twin) {
    const t2 = `${title}（第二張）`;
    const o2 = node(['scripts/job.mjs', 'open', `--title=${t2}`, `--kind=${sc.kind}`, `--module=${sc.twin.module}`, `--background=${sc.twin.bg}`, '--by=selftest_run']);
    const id2 = (o2.stdout.match(/([0-9a-f]{32})\s*$/m) || [])[1];
    if (!id2) { console.error(`[${key}] 第二張工單開不了：${o2.stderr || o2.stdout}`); continue; }
    const f2 = path.join(ROOT, 'state', `selftest_${key}_2.json`);
    fs.writeFileSync(f2, JSON.stringify([{ source: '工單', pageId: id2, title: t2, kind: sc.kind, modules: [sc.twin.module], context: sc.twin.bg }]));
    twin = { job: id2, start: now() };
    const w = spawn(process.execPath, ['scripts/wake_chief.mjs'], { cwd: ROOT, env: { ...process.env, AI_JOBS_FILE: f2 }, stdio: 'ignore', windowsHide: true });
    w.on('exit', () => { twin.wakeSec = Math.round(now() - twin.start); });
    console.log(`[${key}] 第二張工單 ${id2}，同時叫醒總管`);
  }
  // sc.runner === 'flow'（M1g）：固定流程，不叫醒總管、不等看板卡；AI 次數取 run_job 輸出，gateway＝這段時間看板有沒有新卡
  // sc.runner === 'wake'（H 系列）：走真的入口 wake_chief（對照表引擎＝固定流程 → 背景跑 run_job），等工單結束；
  //   sc.killAfter：jsonl 出現那一步就砍 run_job（pid 在 state/flows/<id>.pid），再跑 job_closer --close-only（FLOW_STUCK_MIN=0）看會不會重啟接續
  if (sc.runner === 'flow' || sc.runner === 'wake') {
    const FD = flowDir();
    const log = path.join(FD, `${id}.jsonl`);
    const readSteps = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } }) : []);
    rec.runner = sc.runner;
    rec.wakeStart = now();
    let r = { stdout: '', stderr: '', status: 0 };
    if (sc.runner === 'flow') {
      console.log(`[${key}] ${stamp} 開工單 ${id}，跑固定流程 run_job`);
      r = node(['scripts/flow/run_job.mjs', `--job=${id}`]);
      rec.wakeEnd = now();
    } else {
      console.log(`[${key}] ${stamp} 開工單 ${id}，叫醒總管（wake_chief）`);
      const w = node(['scripts/wake_chief.mjs'], { AI_JOBS_FILE: f });
      rec.wakeEnd = now();
      rec.wakeOut = (w.stdout + w.stderr).trim().split('\n').filter((l) => l.includes(title) || /固定流程|交總管|失敗/.test(l)).join(' / ').slice(0, 300);
      console.log(`[${key}] wake_chief ${Math.round(rec.wakeEnd - rec.wakeStart)}s：${rec.wakeOut}`);
      const fin = (j) => j && ['完成', '失敗', '等人決定', '退回'].includes(j.狀態);
      for (const end = now() + (sc.jobMin || 10) * 60; now() < end; await sleep(sc.killAfter && !rec.killed ? 500 : 10000)) {
        if (sc.killAfter && !rec.killed && readSteps().some((x) => x.step === sc.killAfter)) {
          const pid = readPidFile(path.join(FD, `${id}.pid`))?.pid;
          spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, encoding: 'utf8' });
          rec.killed = { at: Math.round(now() - rec.opened), pid, after: readSteps().map((x) => x.step).join('→') };
          console.log(`[${key}] ${rec.killed.at}s 看到 ${sc.killAfter}，砍掉 run_job pid ${pid}（已做：${rec.killed.after}）`);
          await sleep(2000);
          const c = node(['scripts/job_closer.mjs', '--close-only'], { FLOW_STUCK_MIN: '0' });
          rec.revive = (c.stdout + c.stderr).trim().split('\n').filter((l) => /固定流程|重啟/.test(l)).join(' / ').slice(0, 300) || `（job_closer 結束碼 ${c.status}，沒印固定流程相關）`;
          console.log(`[${key}] job_closer --close-only：${rec.revive}`);
          continue;
        }
        if (fin(jobOf(id))) break;
      }
    }
    rec.jobDone = now();
    rec.flowExit = r.status;
    rec.flowOut = (r.stdout + r.stderr).trim().slice(-1500);
    const runLog = path.join(FD, `${id}.log`);
    if (sc.runner === 'wake' && fs.existsSync(runLog)) {
      const t = fs.readFileSync(runLog, 'utf8');
      rec.resumeFrom = t.match(/接著上次做：從「([^」]+)」/)?.[1] || null;
      r.stdout = t;
    }
    const steps = readSteps();
    rec.runTestsLines = steps.filter((x) => x.step === 'runTests').length;
    rec.chiefSessions = sessions('qachief', rec.opened, now()).length;
    const fromOut = Number((r.stdout.match(/AI (\d+) 次/) || [])[1]);
    // judge 那行記的 aiCalls 是累計值 → 取最大值；沒有 jsonl 才用 run_job 輸出
    const fromLog = Math.max(0, ...steps.filter((x) => x.step === 'judge').map((x) => x.aiCalls || 0));
    rec.ai = steps.length ? fromLog : (Number.isFinite(fromOut) ? fromOut : null);
    rec.ai ??= 0;
    rec.steps = steps.map((x) => `${x.step} ${Math.round((x.ms || 0) / 1000)}s`).join('、');
    rec.cards = [];
    const newCards = kanban().filter((c) => c.created_at >= rec.opened - 2);
    rec.gateway = newCards.length ? `是（看板新卡 ${newCards.map((c) => c.id).join('、')}）` : '否';
    const fj = jobOf(id);
    rec.status = fj?.狀態 || '逾時';
    rec.result = fj?.結果 || '';
    rec.chief = { sec: 0, calls: 0, toFirstCard: null };
    rec.closeLag = null;
    rec.total = rec.allDone = Math.round(rec.jobDone - rec.opened);
    rec.twd = Math.round(spendSince(rec.opened) * USD_TWD * 10) / 10;
    rec.base = sc.base;
    const vf = VERIFY[key] || fx?.verify;
    if (vf) { try { rec.check = await vf(rec, ctx, []); } catch (e) { rec.check = `驗證出錯：${e.message}`; } }
    fs.appendFileSync(RUNS, JSON.stringify(rec) + '\n');
    console.log(`[${key}] ${rec.status}：全部 ${rec.allDone}s，AI ${rec.ai ?? '?'} 次，經 gateway：${rec.gateway}，總管 session ${rec.chiefSessions}，約 NT$${rec.twd}；步驟 ${rec.steps || '（沒有紀錄）'}${rec.check ? `；驗證：${rec.check}` : ''}`);
    if (rec.flowExit) console.log(`[${key}] run_job 結束碼 ${rec.flowExit}：\n${rec.flowOut}`);
    writeSummary();
    continue;
  }
  console.log(`[${key}] ${stamp} 開工單 ${id}，叫醒總管`);
  rec.wakeStart = now();
  node(['scripts/wake_chief.mjs'], { AI_JOBS_FILE: f });
  rec.wakeEnd = now();
  // 等工單結束（最多 45 分）；之後再等這段時間開的卡都結束（缺陷員卡常在工單完成後才收，最多再 30 分）
  let job;
  for (const end = now() + (sc.jobMin || 45) * 60; now() < end; await sleep(sc.restartWhenRunning && !rec.restarted ? 3000 : 15000)) {
    // sc.restartWhenRunning（S19）：這張工單的員工卡跑起來 20 秒後重啟 gateway 一次，看卡被打斷後誰接手
    if (sc.restartWhenRunning && !rec.restarted) {
      const run = kanban().find((c) => c.status === 'running' && c.assignee && (c.body || '').replace(/-/g, '').includes(id) && c.started_at && now() - c.started_at > 10);
      if (run) {
        const g = spawnSync(HERMES, ['gateway', 'restart', '--interrupt'], { windowsHide: true, encoding: 'utf8', timeout: 120000 });
        const after = kanban().find((c) => c.id === run.id);
        rec.restarted = { at: Math.round(now() - rec.opened), card: run.id, who: ROLE[run.assignee], ok: g.status === 0, ranBefore: Math.round(now() - run.started_at), statusAfter: after?.status,
          out: (g.stdout || g.stderr || '').trim().slice(0, 200) };
        console.log(`[${key}] ${rec.restarted.at}s 重啟 gateway（${run.id} ${rec.restarted.who} 已跑 ${rec.restarted.ranBefore}s）：結束碼 ${g.status}，重啟後卡＝${rec.restarted.statusAfter}；${rec.restarted.out}`);
      }
    }
    job = jobOf(id);
    const fin = (j) => j && ['完成', '失敗', '等人決定', '退回'].includes(j.狀態);
    if (twin) { twin.j = jobOf(twin.job); if (fin(twin.j) && !twin.done) twin.done = now(); }
    if (fin(job) && (!twin || twin.done)) break;
    if (guardOver()) break;
    // sc.budgetTwd（S22）：這個情境花超過就停下來問人（不砍員工，只停止等待並記下）
    if (sc.budgetTwd && spendSince(rec.opened) * USD_TWD > sc.budgetTwd) { rec.overBudget = Math.round(spendSince(rec.opened) * USD_TWD); console.log(`[${key}] 花費 NT$${rec.overBudget} 超過 NT$${sc.budgetTwd}，停止等待`); break; }
    // 每 5 分印一次進度（監督盯進度用）
    if (sc.progress && (!rec.lastTick || now() - rec.lastTick > 300)) {
      rec.lastTick = now();
      const cs = kanban().filter((c) => c.created_at >= rec.opened - 2);
      console.log(`[${key}] ${Math.round((now() - rec.opened) / 60)} 分：工單「${job?.狀態 || '?'}」${job?.進度 ? `（${String(job.進度).slice(0, 60)}）` : ''}；卡 ${cs.map((c) => `${ROLE[c.assignee] || '腳本'}${c.status}`).join('、') || '無'}；約 NT$${Math.round(spendSince(rec.opened) * USD_TWD)}`);
    }
  }
  rec.jobDone = now();
  rec.status = job?.狀態 || '逾時';
  rec.result = job?.結果 || '';
  if (twin) rec.twin = { job: twin.job, status: twin.j?.狀態 || '逾時', result: twin.j?.結果 || '', total: twin.done ? Math.round(twin.done - rec.opened) : null, wakeSec: twin.wakeSec };
  const mine = () => kanban().filter((c) => c.created_at >= rec.opened - 2 && [id, twin?.job].filter(Boolean).some((x) => (c.body || '').replace(/-/g, '').includes(x)) || (c.created_at >= rec.opened && /^分類失敗/.test(c.title || '')));
  let cards = mine();
  for (const end = now() + (rec.overBudget ? 0 : (sc.cardMin || 30) * 60); now() < end && cards.some((c) => ['running', 'ready', 'todo'].includes(c.status)); await sleep(15000)) cards = mine();
  rec.cards = cards.map((c) => {
    const ss = c.assignee ? sessions(c.assignee, c.started_at || c.created_at, c.completed_at || now(), c.title) : [];
    return { id: c.id, who: ROLE[c.assignee] || '腳本卡', status: c.status, wait: c.started_at ? Math.round(c.started_at - c.created_at) : null,
      run: c.started_at && c.completed_at ? Math.round(c.completed_at - c.started_at) : null,
      test: Number((String(c.result || '').match(/，(\d+) 秒。/) || [])[1]) || null, calls: ss.reduce((a, s) => a + (s.calls || 0), 0), title: c.title };
  });
  const chief = sessions('qachief', rec.wakeStart, rec.wakeEnd);
  rec.chief = { sec: Math.round(rec.wakeEnd - rec.wakeStart), calls: chief.reduce((a, s) => a + (s.calls || 0), 0),
    toFirstCard: cards.length ? Math.round(Math.min(...cards.map((c) => c.created_at)) - rec.wakeStart) : null };
  const lastCard = Math.max(0, ...cards.map((c) => c.completed_at || 0));
  rec.closeLag = lastCard ? Math.round(rec.jobDone - lastCard) : null;
  rec.total = Math.round(rec.jobDone - rec.opened);
  rec.allDone = Math.round(Math.max(rec.jobDone, lastCard) - rec.opened);
  rec.twd = Math.round(spendSince(rec.opened) * USD_TWD * 10) / 10;
  rec.base = sc.base;
  // 驗證這個情境要看的行為（S3／S9／S10）；寫進總表「驗證」欄
  const vf = fx?.verify || VERIFY[key];
  if (vf) { try { rec.check = await vf(rec, ctx, cards); } catch (e) { rec.check = `驗證出錯：${e.message}`; } }
  fs.appendFileSync(RUNS, JSON.stringify(rec) + '\n');
  console.log(`[${key}] ${rec.status}：全部 ${rec.allDone}s（工單 ${rec.total}s），總管 ${rec.chief.sec}s／${rec.chief.calls} 次，${rec.cards.map((c) => `${c.who} 等${c.wait}s 跑${c.run}s／${c.calls}次`).join('；')}，約 NT$${rec.twd}${rec.check ? `；驗證：${rec.check}` : ''}`);
  writeSummary();
  } finally {
    if (fx) {
      process.removeListener('SIGINT', onSig); process.removeListener('SIGTERM', onSig);
      try { console.log(`[${key}] teardown：${await fx.teardown(ctx)}`); } catch (e) { console.error(`[${key}] teardown 失敗，請手動還原：${e.message}`); process.exitCode = 1; }
    }
  }
}

function writeSummary() {
  const runs = fs.readFileSync(RUNS, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const fmt = (s) => (s == null ? '—' : s >= 60 ? `${Math.floor(s / 60)}分${s % 60}秒` : `${s}秒`);
  const lines = ['# 系統自測總表（scripts/selftest_run.mjs 自動產生）', '',
    '| 時間 | 情境 | 結果 | 全部做完 | 總管（到開卡／次數） | 每張卡（等派／跑〔其中測試〕／模型次數） | 收尾 | 花費 | AI 次數 | 經 gateway | qwen 對照 | 驗證 |', '|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of runs) {
    lines.push(`| ${r.stamp} | ${r.key} ${r.name} | ${r.status} | ${fmt(r.allDone)} | ${fmt(r.chief.toFirstCard)}／${r.chief.calls} 次 | ${r.cards.map((c) => `${c.who} ${fmt(c.wait)}／${fmt(c.run)}${c.test ? `〔${fmt(c.test)}〕` : ''}／${c.calls}`).join('<br>') || '—'} | ${fmt(r.closeLag)} | NT$${r.twd} | ${r.runner === 'flow' || r.ai != null ? `${r.ai ?? '?'} 次` : `${(r.chief?.calls || 0) + (r.cards || []).reduce((a, c) => a + (c.calls || 0), 0)} 次`} | ${r.gateway || '是'} | ${Object.entries(r.base || {}).map(([k, v]) => `${k} ${fmt(v)}`).join('、') || '—'} | ${(r.check || '—').replace(/\|/g, '／')} |`);
  }
  fs.writeFileSync(path.join(OUT_DIR, '總表.md'), lines.join('\n') + '\n');
}
