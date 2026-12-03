// 已更版工單的業務流程員腳本卡（不用 AI）：讀探索員這張工單的更版比對報告，
// 每頁「頁面物件」都沒有變化 → 測試用到的定位器都沒變，直接交回「不受影響」；
// 有任何一頁頁面物件變了 → 開一張 AI 卡給業務流程員照原本方式評估、重產（同工單 id，收尾會等它）。
// 11-11 自測S6：業務流程員 14 次模型呼叫、2分33秒只為了得出「無影響」。
//
//   node scripts/flow_impact_card.mjs --card=t_xxx
// 輸出「===== 卡片 summary（照抄）=====」下一行＝summary（script_card_runner 照抄）。結束碼：0 做完；1 要開 AI 卡但開失敗；2 卡片讀不到
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES = hermesBin();
// HERMES_BIN 指到 .mjs＝單元測試的假 hermes（scripts/script_card_runner.test.mjs）
const hermes = (args) => (HERMES.endsWith('.mjs') ? spawnSync(process.execPath, [HERMES, ...args], { windowsHide: true, encoding: 'utf8' }) : spawnSync(HERMES, args, { windowsHide: true, encoding: 'utf8' }));
const card = process.argv.slice(2).find((a) => a.startsWith('--card='))?.slice(7);
const out = (summary, code = 0) => { console.log(`\n===== 卡片 summary（照抄）=====\n${summary}`); process.exit(code); };
if (!card) out('沒做：要帶 --card', 2);

let body = '';
let title = '';
let children = [];
try { const t = JSON.parse(hermes(['kanban', 'show', card, '--json']).stdout.replace(/^﻿/, '')); body = (t.task || t).body || ''; title = (t.task || t).title || ''; children = t.children || []; } catch { out(`沒做：讀不到卡 ${card}`, 2); }
const job = body.match(/工單[：:]\s*([0-9a-f]{32})/)?.[1];
if (!job) out('沒做：卡片沒有工單 id', 2);

// 探索員這張工單的比對報告：reports/*/更版比對/*.md 裡寫了「工單：<id>」的（11-27 起檔名 <頁>_<run>.md，每次一份；靠內文工單 id 找，不靠檔名）
// QA_REPORTS_ROOT：單元測試指到暫存資料夾（reports/ 不在版控，乾淨 worktree 沒有）
const REPORTS = process.env.QA_REPORTS_ROOT || path.join(ROOT, 'reports');
const reports = [];
for (const day of (fs.existsSync(REPORTS) ? fs.readdirSync(REPORTS) : []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(-3)) {
  const dir = path.join(REPORTS, day, '更版比對');
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md') && !x.startsWith('_') && !x.startsWith('業務流程員'))) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    if (text.includes(job)) reports.push({ file: path.join('reports', day, '更版比對', f), text });
  }
}
const pomSection = (t) => (t.split(/^## 頁面物件.*$/m)[1] || '').split(/^## /m)[0];
const pageSection = (t) => (t.split(/^## 整頁畫面.*$/m)[1] || '').split(/^## /m)[0];
// 頁面物件有變，或整頁畫面有東西「不見了」（欄位被拿掉／改名，_flow 斷言可能用到）→ 交 AI（11-12 Critic：只看頁面物件判太寬）
const changed = reports.filter((r) => !/^- 沒有變化\s*$/m.test(pomSection(r.text)) || /^- 不見了/m.test(pageSection(r.text)));
// 卡片列了幾頁就要有幾份報告：探索員漏一頁沒寫報告，那頁不能算成沒影響（11-12 Critic）
const pagesInCard = new Set(body.match(/\/[A-Za-z]+\/#\/[\w-]+/g) || []).size;
const missing = pagesInCard > reports.length;

if (reports.length && !changed.length && !missing) {
  out(`更版影響評估 ${reports.length} 頁（腳本判斷）：頁面物件都沒有變化（篩選欄位、頁籤、列按鈕、視窗都一樣），現有測試的定位器不受影響，不用重產。畫面上多出／少掉的唯讀欄位由文件員處理。報告：${reports.map((r) => r.file).join('、')}`);
}

// 有變化或找不到報告：交 AI 業務流程員（判斷要改哪些測試才需要 AI）
const why = !reports.length ? '找不到探索員這張工單的更版比對報告'
  : changed.length ? `頁面物件有變化或有欄位不見了：${changed.map((r) => r.file).join('、')}`
  : `卡片列了 ${pagesInCard} 頁、只找到 ${reports.length} 份比對報告`;
// 比對對象寫死：探索員重產的候選 vs 現有頁面物件。11-12 自測S22：AI 自己 git diff pom/pages，看到的是工作區別人改的版本
const cand = changed.map((r) => r.text.match(/重產：`([^`]+)`/)?.[1]).filter(Boolean);
// 直接貼每頁真的變化（雜訊那段不貼），不叫 AI 自己讀 10 份報告：11-12 自測S22 AI 卡 28 分、74 次呼叫，摘要是編的（監督驗收）
const realLines = (t) => [...pomSection(t).split(/^### 疑似資料雜訊.*$/m)[0].matchAll(/^- (?!沒有變化)(.+)$/gm), ...pageSection(t).matchAll(/^- (不見了.+)$/gm)].map((m) => m[1].trim());
const changeList = changed.map((r) => `- ${path.basename(r.file, '.md')}：${realLines(r.text).join('；') || '（報告裡沒有列出，看原檔）'}（${r.file.replace(/\\/g, '/')}）`).join('\n');
const aiBody = body.replace(/^腳本卡[：:].*$/m, '').replace(/^要做什麼[：:].*$/m, (m) => `${m}\n腳本先看過：${why}`
  + (changeList ? `\n每頁真的變化（照抄自探索員比對報告，雜訊已排除）：\n${changeList}` : '')
  + `\n要看原檔就比報告裡「重產：」的候選檔（pom/候選/<日期>/<這次的 run>/models/）跟 pom/models/ 同名檔。不要用 git diff pom/（工作區有別人的改動）${cand.length ? `\n候選檔：${cand.join('、')}` : ''}`
  + '\n交卡條件（缺一項不准交）：(1) 每頁照抄上面那行變化原文，不要自己改寫；(2) 每項變化附 grep 結果：哪支測試、哪一行用到這個欄位／視窗（沒用到就寫「grep 0 筆」）；'
  + '(3) 只跑 --list 不算測過，不准寫「全部正常」；要說測試沒受影響，就寫「grep 0 筆，沒有測試用到」；(4) 新出現的欄位、視窗如果既有測試早就在用（grep 有結果），寫「待確認：可能是這次探索有點開這個視窗，不是更版」');
const mk = hermes(['kanban', 'create', title.replace(/】/, '】(AI)'), '--assignee', process.env.QA_PROFILE || 'qa', '--workspace', `dir:${ROOT}`, '--body', aiBody,
  '--created-by', 'qachief', '--idempotency-key', `flow-impact:${card}`, '--json']);
const ai = mk.stdout?.match(/t_[0-9a-f]+/)?.[0];
// 下游卡（例如回歸）改成也等 AI 卡：不然這張腳本卡一交卡，回歸就跟 AI 改測試同時跑（11-12 自測S22 監督抓到；契約_長步驟改腳本卡.md E2）
const linked = [], linkFail = [];
if (ai) for (const ch of children) (hermes(['kanban', 'link', ai, ch]).status === 0 ? linked : linkFail).push(ch);
const linkNote = linked.length ? `；下游 ${linked.join('、')} 改成等 ${ai} 做完` : '';
// 開 AI 卡或接下游失敗用非 0 結束：script_card_runner 會 block 這張卡、工單變「等人決定」，不會被收成「完成」（11-12 Critic）
if (ai && linkFail.length) out(`${why} → 交業務流程員 AI 卡 ${ai}，但下游 ${linkFail.join('、')} 接不到它後面（會跟 AI 同時跑），請總管處理`, 1);
out(ai ? `${why} → 交業務流程員 AI 卡 ${ai} 評估、重產受影響的測試${linkNote}` : `${why}，但開 AI 卡失敗：${(mk.stderr || mk.stdout || '').trim().split('\n').at(-1)}`, ai ? 0 : 1);
