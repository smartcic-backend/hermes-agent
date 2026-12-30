// 已知失敗對照：「測試失敗」→ Notion Bug Tracker 那筆。唯一來源是 Notion（12-11：不再存 state/known_failures.json）：
//   每筆缺陷的「對應測試」一行一個失敗、「失敗特徵」同一行數對齊（「-」＝這個測試沒有特徵；只有一行特徵＝每個測試都用它）。
// 缺陷判「還在」時用 bug_verify --test 記進那筆；固定流程看到失敗全在表上，就直接回寫「還在」。
// key：測試標題（去掉「（檔案:行）」）｜檔名，例「P16 停用的 PGW＋APN：用它建行網配發要被擋｜02_行網.api.spec.ts」
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
import { loadLimits } from '../round/classify_findings.mjs';

export function failureKey(line) {
  const s = String(line).replace(/^\s*-\s*/, '').trim();
  const m = s.match(/^(.*)（([^（）]*?):\d+）\s*$/);
  return m ? `${m[1].trim()}｜${path.basename(m[2])}` : s;
}

// 從 Notion 讀整張對照（scripts/notion/bug_tracker.mjs known --json）。讀不到（沒網路、沒 token）回 {}＋警告：
// 每條失敗都當新的，寧可多看，不會把新失敗當已知。QA_KNOWN_JSON：只給單元測試（直接給對照，不打 Notion）
export function loadKnown() {
  if (process.env.QA_KNOWN_JSON) return JSON.parse(process.env.QA_KNOWN_JSON);
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'notion', 'bug_tracker.mjs'), 'known', '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120_000 });
  try { if (!r.status) return JSON.parse(String(r.stdout).trim().split('\n').pop()); } catch { /* 格式不對 */ }
  console.warn(`[已知失敗] 讀不到 Notion 對照，這次每條失敗都當新的：${String(r.stderr || r.error || '').trim().split('\n').pop()}`);
  return {};
}

// Notion 缺陷「狀態」：人看過、決定不是缺陷。同一個失敗之後不再問、也不回寫「還在」
export const NOT_BUG = '不是缺陷';
// 人看過、可以更好但不算缺陷（12-29 使用者加的按鈕）：跟「不是缺陷」一樣不再問、不回寫，只是分開列
export const IMPROVE = '待優化';
// 人確認是缺陷（12-30 使用者）：「已核對」→ notion_watch 補重現測試；再看前後端：
//   前端「待發 issue」→ 待處理出現 issue 草稿卡，人去 GitHub 按 Submit 才發（bug_issue 只接回、不自己發）
//   後端「待送後端」→ 待處理出現共用表草稿卡，人按「送給後端」才送（scripts/notion/backend_send.mjs）
export const SIDES = ['前端', '後端'];
export const TO_ISSUE = '待發 issue', TO_BACKEND = '待送後端', SENT_BACKEND = '已送後端';
export const confirmedFor = (side) => ['已核對', side === '後端' ? TO_BACKEND : TO_ISSUE];

const linesOf = (v) => String(v || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
/** 一筆缺陷的「對應測試」「失敗特徵」→ { key: { id, title, url, sig } } */
export function pageKnown({ tests, sigs, id, title = '', url = '', status = '' }) {
  const t = linesOf(tests), g = linesOf(sigs);
  const out = {};
  const sig = (i) => { const v = g.length === 1 ? g[0] : g[i] || ''; return v === '-' ? '' : v; };
  t.forEach((line, i) => { out[failureKey(line)] = { id, title, url, sig: sig(i), ...(status.includes(NOT_BUG) ? { notBug: true } : status.includes(IMPROVE) ? { later: true } : {}) }; });
  return out;
}
/** pageKnown 的反向：對照（只含這一筆的）→ Notion 兩個欄位的文字。沒有特徵寫「-」佔位，行數才對得齊 */
export function knownFields(map) {
  const e = Object.entries(map);
  return { tests: e.map(([k]) => k).join('\n'), sigs: e.map(([, v]) => v.sig || '-').join('\n') };
}

// 失敗特徵：錯誤訊息前 3 行＋Expected／Received 行；每行各自切掉後面帶的 JSON／陣列、拿掉時間與長數字（id 每次不同）。
// 同一支測試、不同原因失敗（500、逾時、等不到鎖）特徵會不同 → 不當成已知缺陷（11-11 監督提醒）
// 每行各自切 JSON（11-12 Critic）：以前整段接起來才切，第一行帶 JSON 時後面的 Expected／Received 整段被丟掉，500 跟 400 算成同一個特徵
export function errorSig(msg) {
  const lines = String(msg || '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n').map((l) => l.split(/[[{]/)[0].trim()).filter(Boolean);
  const keep = [...new Set([...lines.slice(0, 3), ...lines.filter((l) => /^(Expected|Received)\b/.test(l))])];
  return keep.join(' ')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.+-]+/g, '<時間>')
    .replace(/\d{4,}/g, '<數>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

// Notion 狀態（多選）含這些＝已經修過或結案；又失敗是回歸，不能默默寫「還在」
// 卡片背景「重測方式：tests/…spec.ts。跑完回寫…」或「tests/…｜手動：原文」→ 只取測試路徑（11-12 S4：句號被當成路徑一部分）
export function retestPath(body) {
  return String(body || '').match(/重測方式[：:]\s*(tests\/[^\s；;（(｜。，、]+?\.(?:spec\.)?[cm]?[jt]s)(?![\w.])/)?.[1];
}

export const REGRESSION_STATUS = /已修|關閉|結案/;

// 缺陷重測（retest_run）判結果：一支檔驗很多頁時只看標題含「頁面名稱」的項目。
// 有寫頁面名稱卻一項都對不到（改名、全半形不同）→ 不拿整支檔的結果算（會把別頁的結果回寫到這筆，11-12 Critic），結果＝這輪沒測到、unmatched
// tests：[{ title, status }]（Playwright json 的 status：expected／unexpected／flaky／skipped）
// 標了 test.fail() 的「已知缺陷」測試（expectedStatus＝failed）要反過來判（11-13：以前只看 status，整個判反）：
//   最後一次實際 passed（Playwright 報 Expected to fail, but passed）→ 已修好
//   實際 failed 且錯誤是斷言（expect）不符 → 缺陷照原樣重現＝還在（reproduced，可直接回寫）
//   其他（逾時、定位器找不到、例外）→ 測試沒走到斷言，可能壞成別的樣子，算 failed 要再判斷
//     （11-11 帳號匯入：檢查視窗整個空白、等按鈕逾時，被當成「填部門就失敗還在」，漏掉新缺陷）
// tests 每筆可帶 expectedStatus、last（最後一次 result.status）、err（錯誤訊息全文）；沒帶就照舊只看 status
export function knownDefectOutcome(t) {
  if (t.expectedStatus !== 'failed' || t.status === 'skipped') return null;
  if (t.last === 'passed') return 'fixed';
  if (t.last === 'failed' && /expect\(|toBe|toEqual|toContain|toMatch|toHave/.test(String(t.err || ''))) return 'reproduced';
  return 'abnormal';
}

/**
 * 一支測試跑完是哪一種（12-30：全專案只有這一個判讀，summarizeReport、judgeRetest 都用它；以前兩邊對「test.fail 卻通過」一個說已修好、一個說失敗）
 *   通過｜失敗（新失敗，或 test.fail 沒走到斷言＝測試壞了）｜還在（test.fail 斷言不符）｜已修好（test.fail 照正確行為通過）｜略過
 */
export function verdictOf(t) {
  if (t.status === 'skipped') return '略過';
  const k = knownDefectOutcome(t);
  if (k) return { fixed: '已修好', reproduced: '還在', abnormal: '失敗' }[k];
  return t.status === 'unexpected' ? '失敗' : '通過';
}

export function judgeRetest(tests, pageName) {
  const norm = (s) => String(s || '').replace(/[()（）]/g, '');
  const key = norm(pageName).trim();
  const mine = key ? tests.filter((t) => norm(t.title).includes(key)) : [];
  // 只有「一檔驗多頁」（標題帶 2 個以上不同的「模組 › 頁面」）才用頁名篩；單一用途的檔（S4：標題「P12 固網配發…」不含頁名）整支就是這筆缺陷的驗證（11-12 自測S4）
  const pages = new Set(tests.map((t) => (String(t.title).match(/^(.+?›\s*[^（(：:]+)/) || [])[1]).filter(Boolean));
  const multi = pages.size >= 2;
  const filter = key && (mine.length || multi);
  const judged = filter ? mine : tests;
  const isFailed = (t) => verdictOf(t) === '失敗';
  const failed = judged.filter(isFailed);
  const reproduced = judged.filter((t) => verdictOf(t) === '還在');
  const ran = judged.filter((t) => t.status !== 'skipped');
  const result = !ran.length ? '這輪沒測到' : failed.length || reproduced.length ? '還在' : '已修好';
  return { mine: filter ? mine : [], unmatched: Boolean(key) && multi && !mine.length, failed, reproduced, ran, result,
    all: { ran: tests.filter((t) => t.status !== 'skipped').length, failed: tests.filter(isFailed).length } };
}

// ---- 11-27 契約乙：已知缺陷比對放寬、回寫補特徵、test.fail 已知缺陷還在 ----

// 標題開頭的流程代碼（F02、P16、N1、F31b、F02-F12）＋空白
const FLOW_CODE = /^([A-Z]\d+[a-z]?(?:[-－][A-Z]?\d+[a-z]?)*)\s+/;
const splitKey = (k) => { const i = String(k).lastIndexOf('｜'); return i < 0 ? [String(k), ''] : [k.slice(0, i), k.slice(i + 1)]; };

/**
 * 這行失敗在對照表的哪一筆：key 完全一樣優先；
 * 否則同檔名、標題去掉開頭流程代碼後一樣（11-27 甲替標題補流程代碼，舊 key 沒有代碼）。
 * 兩邊都有代碼但不同（F02 vs F12）不配。回 { key, entry } 或 null
 */
export function findKnown(known, line) {
  const key = failureKey(line);
  if (known?.[key]) return { key, entry: known[key] };
  const [t, f] = splitKey(key);
  if (!f) return null;
  const c = t.match(FLOW_CODE)?.[1];
  const rest = t.replace(FLOW_CODE, '');
  for (const [k, e] of Object.entries(known || {})) {
    const [t2, f2] = splitKey(k);
    if (f2 !== f) continue;
    const c2 = t2.match(FLOW_CODE)?.[1];
    if (c && c2 && c !== c2) continue;
    if (t2.replace(FLOW_CODE, '') === rest) return { key: k, entry: e };
  }
  return null;
}

// 失敗是「斷言不符」（走到 expect、拿到不對的值）；逾時、找不到元素、連不上不算（可能壞成別的樣子）
export const isAssertSig = (sig) => /expect\(|\.to[A-Z]\w*\(|Expected|Received/.test(String(sig || ''))
  && !/Timeout|TimeoutError|net::ERR|ECONN|has been closed/.test(String(sig || ''));

/**
 * 對照表的這筆算不算「這次又是同一個缺陷」：特徵有記→要一樣；
 * 特徵空（11-27：bug_verify 沒拿到特徵就記成空）→ 測試名對上（findKnown）＋這次是斷言不符才算，回寫後會補上特徵。
 */
export function sameKnown(entry, sig) {
  if (!entry?.id) return false;
  return entry.sig ? entry.sig === sig : isAssertSig(sig);
}

/** 錯誤特徵：state/flows/*_run.json（固定流程）裡最新那份同一行失敗的特徵；沒有回 '' */
export function findSig(stateDir, line) {
  const key = failureKey(line);
  const files = [];
  const dir = path.join(stateDir, 'flows');
  try { for (const x of fs.readdirSync(dir)) if (/_run\.json$/.test(x)) files.push(path.join(dir, x)); } catch { /* 沒有這個資料夾 */ }
  const mt = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
  files.sort((p, q) => mt(q) - mt(p));
  for (const p of files) {
    try {
      const h = JSON.parse(fs.readFileSync(p, 'utf8'));
      const i = (h.failed || []).findIndex((x) => failureKey(x) === key);
      if (i >= 0 && h.failedSig?.[i]) return h.failedSig[i];
    } catch { /* 壞檔略過 */ }
  }
  return '';
}

/**
 * 回寫還在後記進對照表（純函式，回 { known, key, sig, changed }）。
 * backfillOnly：固定流程（--failed）只補已經在表上那筆的特徵、不新增；
 * 這次沒特徵時保留舊的（以前會被洗成空字串）。
 */
export function recordKnown(known, { line, sig = '', id, title = '', url = '', backfillOnly = false }) {
  const hit = findKnown(known, line);
  if (backfillOnly) {
    if (!hit || hit.entry.id !== id || hit.entry.sig || !sig) return { known, key: hit?.key || '', sig: hit?.entry.sig || '', changed: false };
    known[hit.key] = { ...hit.entry, sig, at: new Date().toISOString() };
    return { known, key: hit.key, sig, changed: true };
  }
  const key = failureKey(line);
  const old = known[key] || (hit?.entry.id === id ? hit.entry : null);
  const keepSig = sig || (old?.id === id ? old.sig || '' : '');
  known[key] = { id, title, url, sig: keepSig, at: new Date().toISOString() };
  return { known, key, sig: keepSig, changed: true };
}

// test.fail 說明裡的 Notion 標題：「已知缺陷（Notion「資產管理_寫入API_…」）：…」；B19 那種沒寫 Notion 的取開頭「模組_頁面_問題」
export function notionTitleOf(desc) {
  const s = String(desc || '');
  return s.match(/Notion「([^」]+)」/)?.[1] || s.match(/^([^。（(：:\s_]+_[^。（(：:\s_]+_[^。（(：:\s]+)/)?.[1] || '';
}

/**
 * 這支測試碰到的伺服器錯誤（tests/fixtures.ts 記的「伺服器錯誤」：「500 DELETE /x/1/」）是不是全部都是確認過的環境限制（config/known_env_limits.txt）→ 回原因，否則 ''。
 *   有一個不在表上就回 ''：寧可當新失敗，不蓋掉真缺陷。寫了頁面的、很多頁共用的 agg-query 不用：這裡不知道是哪一頁。
 */
export function envLimitOf(errors, limits = loadLimits()) {
  const use = limits.filter((l) => l.page === '*' && l.api !== '*' && !l.api.includes('/agg-query/'));
  const whys = errors.map((e) => { const [status, , path] = e.split(' '); return use.find((l) => l.status === status && path.includes(l.api))?.why || ''; });
  return whys.length && whys.every(Boolean) ? whys[0] : '';
}

/**
 * Playwright json 報告 → 失敗、已知缺陷還在、待人判斷、略過原因、通過數（run-flow-card 用；登入 setup 不算通過）
 *   test.fail 的測試「如預期失敗」（status expected、expectedStatus failed）：
 *     斷言不符＝缺陷照原樣重現 → knownStill（不算通過、照樣回寫還在）
 *     其他（逾時、例外）＝沒走到斷言 → 當失敗（knownDefectOutcome 的 abnormal）
 *   test.fail 卻照正確行為通過＝缺陷不見了 → fixedKnown（不算失敗、不算通過）。每支屬於哪種只看 verdictOf
 */
export function summarizeReport(rep) {
  const failed = [], failedSig = [], failedBasis = [], failedLimit = [], knownStill = [], fixedKnown = [], observations = [];
  let setupPassed = 0, expected = 0, abnormal = 0;
  const skipBy = new Map();
  const errOf = (t) => t.results?.at(-1)?.error?.message || t.results?.at(-1)?.errors?.[0]?.message || '';
  const walk = (s) => {
    for (const spec of s.specs || []) for (const t of spec.tests || []) {
      const line = `${spec.title}（${spec.file}:${spec.line}）`;
      const anns = [...(t.annotations || []), ...(t.results?.at(-1)?.annotations || [])];
      if (t.status === 'expected') expected++;
      if (/登入並保存登入狀態/.test(spec.title) && t.status === 'expected') setupPassed++;
      if (t.status === 'skipped') {
        const why = anns.find((a) => a.type === 'skip')?.description || '沒寫原因';
        skipBy.set(why, (skipBy.get(why) || 0) + 1);
        continue;
      }
      for (const a of anns) if (a.type === '待人判斷' && a.description && !observations.some((o) => o.line === line && o.note === a.description)) observations.push({ line, note: a.description });
      // 依據（tests/basis.ts）：這條斷言憑什麼算對，AI 判斷失敗時看（12-11）
      const basis = anns.find((a) => a.type === '依據')?.description || '';
      const limit = envLimitOf([...new Set(anns.filter((a) => a.type === '伺服器錯誤').map((a) => a.description))]);
      const allErr = [errOf(t), ...(t.results?.at(-1)?.errors || []).map((e) => e.message)].filter(Boolean).join('\n');
      const note = () => notionTitleOf(anns.find((a) => a.type === 'fail')?.description);
      const v = verdictOf({ expectedStatus: t.expectedStatus, status: t.status, last: t.results?.at(-1)?.status, err: allErr });
      if (v === '已修好') fixedKnown.push({ line, note: note() });
      else if (v === '還在') knownStill.push({ line, sig: errorSig(errOf(t)), note: note() });
      else if (v === '失敗') {
        const abn = t.expectedStatus === 'failed' && t.status === 'expected'; // 如預期失敗、但沒走到斷言
        if (abn) abnormal++;
        failed.push(line); failedBasis.push(basis); failedLimit.push(limit);
        failedSig.push(errorSig(abn ? `如預期失敗，但不是斷言不符（沒走到檢查那步）：${errOf(t) || '沒有錯誤訊息'}` : errOf(t)));
      }
    }
    (s.suites || []).forEach(walk);
  };
  (rep?.suites || []).forEach(walk);
  const passed = Math.max(0, expected - setupPassed - knownStill.length - abnormal);
  const skipReasons = [...skipBy].sort((a, b) => b[1] - a[1]).map(([reason, n]) => ({ reason, n }));
  return { failed, failedSig, failedBasis, failedLimit, knownStill, fixedKnown, observations, passed, setupPassed, skipReasons };
}
