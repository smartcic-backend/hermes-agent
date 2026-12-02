// 缺陷重測腳本卡（不用 AI）：缺陷改「已修」、重測方式有寫測試路徑時，直接跑那支測試、照結果回寫 Notion 最後驗證。
// 全過 → 已修好；有失敗 → 還在，並留交接檔讓 job_closer 開一張 AI 卡給缺陷員分類（是真的還在，還是環境問題）。
// 11-11 自測：同樣的事交給 qwen 缺陷員要 7～40 分鐘（幾乎都在等模型），測試本身 1 分鐘。
// 由 scripts/script_card_runner.mjs 叫（卡片內文「腳本卡：retest｜角色：缺陷員」，dispatch-job 開）；也可手動：
//
//   node scripts/retest_card.mjs --card=t_xxxxxxxx
//
// 從卡片的「工單背景」抓：重測方式（tests/… 路徑，括號註解會拿掉）、缺陷頁 id（bug_verify --id=）、頁面名稱。
// 測試檔一次驗很多頁時（例：錯字_issue驗證），只看標題含這筆「頁面名稱」的那幾項。
// 結束碼：0 跑完（不管紅綠）；2 卡片內容不夠或測試沒跑起來。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorSig, failureKey, judgeRetest, loadKnown, retestPath } from './known_failures.mjs';
import { hermesBin } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES = hermesBin();
const SCOPE_OF = { 資產管理: 'assetsmanager', IPAM: 'ipamFixed', 系統設定: 'basicsetting', FW規則檢視: 'fwaudit', 資產組態與風險: 'gcb', 弱點管理: 'vms', RAS連線查閱: 'vpnaudit' };
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const summaryOut = (s, code) => { console.log(`\n===== 卡片 summary（照抄）=====\n${s}`); process.exit(code); };

// --body=<文字>：固定流程（scripts/flow/bug_retest.mjs）用，不讀看板卡
const BODY = arg('body');
const card = arg('card') || (BODY != null ? 'flow' : '');
if (!card) summaryOut('沒跑：要帶 --card=<卡號>', 2);
let body = BODY ?? '';
if (BODY == null) {
  const show = spawnSync(HERMES, ['kanban', 'show', card, '--json'], { windowsHide: true, encoding: 'utf8', timeout: 120000 });
  try { body = JSON.parse(show.stdout).task.body || ''; } catch { summaryOut(`沒跑：讀不到卡 ${card}`, 2); }
}

const job = body.match(/工單[：:]\s*([0-9a-f]{32})/)?.[1] || '';
const test = retestPath(body); // 「tests/…。跑完回寫」「tests/…｜手動：原文」只取測試路徑（known_failures.mjs，有單元測試）
const bugId = body.match(/bug_verify\.mjs --id=([0-9a-f]{32})/)?.[1] || body.match(/頁面[：:]\s*\S*?([0-9a-f]{32})/)?.[1];
const pageName = body.match(/頁面名稱[：:]\s*([^；;\n]+)/)?.[1]?.trim() || '';
if (!test || !fs.existsSync(path.join(ROOT, test))) summaryOut(`沒跑：卡片的重測方式不是存在的測試路徑（${test || '沒寫'}），交缺陷員用 page_check 手動重測`, 2);
if (!bugId) summaryOut('沒跑：卡片裡找不到缺陷頁 id', 2);

const writes = /\/_(api|flow)\//.test(test);
const folder = test.split('/').find((seg) => SCOPE_OF[seg] || seg.startsWith('IPAM'));
const scope = folder ? SCOPE_OF[folder] || 'ipamFixed' : '';
const out = `test-results/retest_${card}_${Date.now()}`;
const json = path.join(out, 'results.json');
// 一檔驗多頁（標題帶 2 個以上「模組 › 頁面」）且有頁面名稱 → 只跑那幾項（-g；setup 依賴不受影響，11-12 實測 --list）；唯讀測試可平行（11-12 自測S5：整支 --workers=1 跑超過 5 分）
const src = (() => { try { return fs.readFileSync(path.join(ROOT, test), 'utf8'); } catch { return ''; } })();
const multiPage = new Set([...src.matchAll(/[`'"]([^`'"\n]*?›\s*[^（(：:`'"\n]+)/g)].map((m) => m[1].trim())).size >= 2; // 標題常由資料陣列組（錯字_issue驗證），所以看整份檔裡的「模組 › 頁面」字串
const grep = multiPage && pageName && src.includes(pageName) ? pageName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
// 只留失敗的 trace（11-26 使用者：已修好不用附 trace 當證據，換跑得快；--trace=on 同一支 18 秒變 4.3 分）。
// 例外：test.fail() 的缺陷重現測試，缺陷還在＝「如預期失敗」，Playwright 算通過、retain-on-failure 會丟掉 trace → 照舊全錄（還在要有證據）
const traceMode = /\btest\.fail\(/.test(src) ? 'on' : 'retain-on-failure';
const pw = ['npx', 'playwright', 'test', test, '--project=agents-trial', `--workers=${writes ? 1 : 3}`, `--trace=${traceMode}`, '--reporter=json', `--output=${out}`, ...(grep ? ['-g', `"${grep}"`] : [])];
const env = { ...process.env, PLAYWRIGHT_JSON_OUTPUT_NAME: json, API_MONITOR_ENABLED: 'false' };
const r = writes && scope
  ? spawnSync(process.execPath, ['scripts/run_locked.mjs', `--scope=${scope}`, `--purpose=缺陷員重測 ${card}`, `--env=PLAYWRIGHT_JSON_OUTPUT_NAME=${json}`, '--env=API_MONITOR_ENABLED=false', '--', ...pw], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 20 * 60 * 1000 })
  : spawnSync(pw.join(' '), { windowsHide: true, cwd: ROOT, encoding: 'utf8', env, shell: true, timeout: 20 * 60 * 1000 });

let tests = [];
try {
  const rep = JSON.parse(fs.readFileSync(path.join(ROOT, json), 'utf8'));
  const walk = (s) => [...(s.specs || []).flatMap((sp) => (sp.tests || []).map((t) => ({ title: sp.title, status: t.status,
    expectedStatus: t.expectedStatus, last: t.results?.at(-1)?.status, // test.fail 已知缺陷要反過來判（known_failures.mjs knownDefectOutcome）
    err: [t.results?.at(-1)?.error?.message, ...(t.results?.at(-1)?.errors || []).map((e) => e.message)].filter(Boolean).join('\n'),
    line: `${sp.title}（${sp.file}:${sp.line}）`, sig: errorSig(t.results?.at(-1)?.error?.message || t.results?.at(-1)?.errors?.[0]?.message) }))), ...(s.suites || []).flatMap(walk)];
  tests = (rep.suites || []).flatMap(walk).filter((t) => !/登入並保存登入狀態/.test(t.title));
} catch { summaryOut(`沒跑：測試沒跑起來（結束碼 ${r.status ?? '逾時'}），看 ${out}`, 2); }

// 一支檔驗很多頁：只看標題含這筆頁面名稱的；有寫頁面名稱卻對不到 → 這輪沒測到、交缺陷員（判斷邏輯在 known_failures.mjs judgeRetest，有單元測試）
const { mine, unmatched, failed, reproduced, ran, result, all } = judgeRetest(tests, pageName);

// 失敗先不寫「還在」：可能是環境問題（500、逾時、登入失效），交缺陷員分類後由它回寫（11-12 Critic）
let wrote = '失敗先不回寫 Notion，等缺陷員分類後回寫';
// 失敗全是「這筆缺陷」已知的失敗（測試名＋失敗特徵都對上 known_failures，且對到的就是這筆）→ 直接回寫還在、不叫缺陷員（11-12 自測S18：64 秒／7 次只為判同一件事）
const known = loadKnown(ROOT);
const sameKnown = failed.length && failed.every((t) => { const k = known[failureKey(t.line)]; return k && k.id === bugId && k.sig && k.sig === t.sig; });
// --no-notion（11-24 Issue 重測流程用）：只跑、不寫 Notion、不留交接檔；結果印一行 RESULT_JSON:{…} 給流程讀
if (process.argv.includes('--no-notion')) {
  const verdict = unmatched ? '對不到頁名' : sameKnown ? '還在' : failed.length ? '待判斷' : result;
  console.log(`RESULT_JSON:${JSON.stringify({ test, verdict, unmatched, sameKnown: Boolean(sameKnown), failed: failed.map((t) => ({ line: t.line, sig: t.sig, title: t.title })), ran: ran.length, report: json, trace: out })}`);
  summaryOut(`重測 ${test}：${mine.length ? `只看「${pageName}」${mine.length} 項，` : ''}通過 ${ran.length - failed.length}、失敗 ${failed.length} → ${verdict}（沒寫 Notion）。報告：${json}`, 0);
}
if (unmatched) wrote = '對不到頁名，腳本不回寫 Notion，交缺陷員判斷後由它回寫'; // 11-12 自測S4：先寫「這輪沒測到」再被 AI 改「已修好」，歷程矛盾
else if (!failed.length || sameKnown) {
  // 已知失敗：結果＝還在，加 --if-open（這筆已修又一樣失敗＝回歸，bug_verify 會重開成待核對、結束碼 4）
  // test.fail 已知缺陷照原樣重現（斷言不符）＝還在；同樣加 --if-open：這筆已修又重現＝回歸
  const again = sameKnown ? failed[0] : reproduced[0];
  // 有 trace.zip 才帶 --trace：一般測試全綠（已修好）時沒有 trace，帶了 Notion 只會記一個本機路徑
  const hasTrace = (() => { try { return fs.readdirSync(path.join(ROOT, out), { recursive: true }).some((p) => String(p).endsWith('trace.zip')); } catch { return false; } })();
  const w = spawnSync(process.execPath, ['scripts/bug_verify.mjs', `--id=${bugId}`, `--result=${again ? '還在' : result}`, ...(hasTrace ? [`--trace=${out}`] : []), ...(again ? ['--if-open', `--failed=${again.line}`] : [])], { windowsHide: true, cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  wrote = w.status === 4 ? '已修又一樣失敗＝回歸，已在 Notion 重開（待核對）' : w.status ? `⚠ 回寫 Notion 失敗：${(w.stderr || w.stdout).trim().slice(0, 150)}` : sameKnown ? '失敗跟已知的一樣（測試名＋特徵），已回寫 Notion 還在、沒叫缺陷員' : again ? '已知缺陷測試照原樣重現（斷言不符），已回寫 Notion 還在' : '已回寫 Notion 最後驗證';
  // 已修好時 bug_verify 會關 GitHub issue（或印「會關」）：那行帶進摘要，工單上看得到 issue 有沒有關（11-13）
  const issueLine = (w.stdout || '').split('\n').find((l) => /issue/.test(l) && /關/.test(l));
  if (issueLine) wrote += `；${issueLine.trim()}`;
}

let handoff = '';
if (unmatched) {
  const dir = process.env.QA_HANDOFF_DIR || path.join(ROOT, 'state', 'defect_handoff'); // 固定流程給自己的資料夾
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${card}.json`), JSON.stringify({
    card, trace: out, title: `重測對不到頁面：${path.basename(test)}`,
    body: [...(job ? [`工單：${job}`] : []), `來源：缺陷重測腳本卡 ${card}`,
      `要做什麼：重測方式的測試檔裡找不到標題含「${pageName}」的項目，腳本沒辦法判斷這筆缺陷；請看測試檔找出對應項目（或手動重測），用 bug_verify 回寫最後驗證`,
      `缺陷頁：https://app.notion.com/p/${bugId}`, `回寫：node.exe scripts/bug_verify.mjs --id=${bugId} --result=<已修好／還在／這輪沒測到> --trace=${out}`, `報告：${json}；trace 在 ${out}/`].join('\n'),
  }, null, 1), 'utf8');
  handoff = `；測試檔裡沒有「${pageName}」的項目，已交缺陷員（job_closer 開卡）`;
} else if (failed.length && !sameKnown) {
  const dir = process.env.QA_HANDOFF_DIR || path.join(ROOT, 'state', 'defect_handoff'); // 固定流程給自己的資料夾
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${card}.json`), JSON.stringify({
    card, trace: out, title: `分類重測失敗：${path.basename(test)}`,
    body: [...(job ? [`工單：${job}`] : []), `來源：缺陷重測腳本卡 ${card}`, '要做什麼：重測還是失敗，分類是真的還在、還是環境／腳本問題。Notion 還沒回寫：真的還在 → 照抄第一行（--if-open：這筆已修／結案又失敗會自動重開成待核對）；環境／腳本問題 → 照抄第二行，原因寫在 summary',
      `缺陷頁：https://app.notion.com/p/${bugId}`,
      `真的還在：node.exe scripts/bug_verify.mjs --id=${bugId} --result=還在 --if-open --trace=${out} --failed="${(failed[0]?.line || '').replace(/"/g, "'")}"`,
      `環境／腳本問題：node.exe scripts/bug_verify.mjs --id=${bugId} --result=這輪沒測到 --trace=${out}`,
      ...failed.map((t) => `失敗特徵：${t.line}｜${t.sig}`),
      `失敗：${failed.map((t) => t.title).join('；')}`, `報告：${json}；trace 在 ${out}/`].join('\n'),
  }, null, 1), 'utf8');
  handoff = '；失敗已交缺陷員分類（job_closer 開卡）';
}
summaryOut(`重測 ${test}：整支通過 ${all.ran - all.failed}、失敗 ${all.failed}${mine.length ? `（只看「${pageName}」${mine.length} 項：通過 ${ran.length - failed.length}、失敗 ${failed.length}）` : ''}${unmatched ? `（檔裡沒有「${pageName}」的項目）` : ''} → 最後驗證＝${sameKnown ? '還在（已知）' : unmatched || failed.length ? '待缺陷員判斷' : result}，${wrote}${handoff}。報告：${json}`, 0);
