// 辦公室儀表板的資料（11-27 使用者：拿掉 5180 平台服務、不依賴本機 reports/）。
// 原本 plugin_api.py 去問 PlaywrightAgent-platform/platform/server.mjs（127.0.0.1:5180）；那支沒存資料，只是現場拼：
//   輪次 ← 本機 reports/（14 GB、不進 repo）；缺陷、問題卡 ← Notion；頁面 ← pom/models、tests/
// 改成這支腳本，plugin_api 直接叫（跟 todo_actions.mjs 一樣）：輪次改讀 repo 裡的 results/rounds/*.json（scripts/round/round_summary.mjs 產）。
// 邏輯（失敗分類、以前的錯熱力圖）照搬 server.mjs 的 classify／mapRound／mapKnown，不改規則。
//
//   node scripts/office/dashboard_data.mjs dashboard        { map, known, questions, bugs, env, team }（各項自己出錯回 { error }）
//   node scripts/office/dashboard_data.mjs round [--id=<日期>/<名稱>]
//   node scripts/office/dashboard_data.mjs office           { team, handoffs }
//
// 測試用環境變數：NOTION_API_BASE、QA_RESULTS_DIR（results/rounds 換位置）、QA_REPORTS_DIR（看本機有沒有 trace 檔）
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { liveness } from '../lib/proc_id.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { 模組們 } from '../lib/modules.mjs';
import { loadEnv } from '../lib/env.mjs';
import { lastPageResults } from '../lib/page_results.mjs';
import { catalog } from '../flow/catalog.mjs';

loadEnv();
const RESULTS = process.env.QA_RESULTS_DIR || path.join(ROOT, 'results', 'rounds');
const REPORTS = process.env.QA_REPORTS_DIR || paths.reports();
const TOKEN = process.env.NOTION_TOKEN;
const BUG_DB = process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785';
const CARD_DB = process.env.QUESTION_CARD_DB || '3c91a32d25ac462ca72960ed967cc0fa';
const NOTION_BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// ---- 輪次：results/rounds/*.json ----
export function loadRounds(dir = RESULTS) {
  const out = [];
  for (const f of isDir(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')) : []) {
    const r = readJson(path.join(dir, f));
    if (r?.id) out.push(r);
  }
  return out.sort((a, b) => (b.startTime || '').localeCompare(a.startTime || ''));
}
const passRate = (r, skip = 0) => { const n = r.passed + r.failed + r.flaky - skip; return n > 0 ? Math.round(100 * (r.passed + r.flaky) / n) : null; };
const brief = (r) => ({ id: r.id, scope: r.scope, startTime: r.startTime, duration: r.duration, total: r.total, failed: r.failed, rate: passRate(r), complete: r.complete });

// ---- Notion ----
async function notion(method, p, body) {
  if (!TOKEN) throw new Error('.env 沒有 NOTION_TOKEN');
  const res = await fetch(NOTION_BASE + p, { signal: AbortSignal.timeout(30000), method,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Notion 回 ${res.status}：${j.message || ''}`);
  return j;
}
async function query(db, body) {
  const out = [];
  let cursor;
  do {
    const j = await notion('POST', `/v1/databases/${db}/query`, { ...body, start_cursor: cursor, page_size: 100 });
    out.push(...j.results);
    cursor = j.has_more ? j.next_cursor : undefined;
  } while (cursor);
  return out;
}
const plain = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text || '').join('');
const STATUS_FALLBACK = [
  { label: '待核對', options: ['待核對', 'AI 回報錯誤', '待倒資料重測'] },
  { label: '修復中', options: ['已核對', '待問開發', '待問前端', '已問開發', '待發 issue', '已發 issue'] },
  { label: '結案', options: ['結案'] },
];
const GROUP_LABEL = { 'to-do': '待核對', 'in progress': '修復中', complete: '結案' };
async function bugStatuses() {
  try {
    const st = (await notion('GET', `/v1/databases/${BUG_DB}`)).properties['狀態'];
    if (st?.type !== 'status') return STATUS_FALLBACK; // 現在是多選：分組照備援清單
    const byId = Object.fromEntries(st.status.options.map((o) => [o.id, o.name]));
    return st.status.groups.map((g, i) => ({ label: GROUP_LABEL[g.name.toLowerCase()] || STATUS_FALLBACK[i]?.label || g.name, options: g.option_ids.map((id) => byId[id]).filter(Boolean) }));
  } catch { return STATUS_FALLBACK; }
}
const statusNames = (v) => (v?.status?.name ? [v.status.name] : (v?.multi_select || []).map((x) => x.name));
let bugsP = null;
export function bugs() {
  bugsP ||= (async () => {
    const [rows, groups] = await Promise.all([query(BUG_DB, {}), bugStatuses()]);
    const groupOf = (s) => groups.find((g) => g.options.includes(s))?.label || '其他';
    return rows.filter((r) => !r.archived).map((r) => {
      const p = r.properties;
      return { id: r.id, url: r.url, name: plain(p['名稱']), module: p['模組']?.select?.name || '', page: plain(p['頁面']),
        status: statusNames(p['狀態']).join('、'), statuses: statusNames(p['狀態']), statusGroup: groupOf(statusNames(p['狀態'])[0]),
        lastResult: p['最後驗證結果']?.select?.name || '', lastDate: p['最後驗證日期']?.date?.start || '',
        tests: plain(p['對應測試']).split('\n').filter(Boolean), createdTime: r.created_time, role: p['提出角色']?.select?.name || '' };
    });
  })();
  return bugsP;
}
async function questions() {
  // QA_QUEUE=kanban（D49）：問題是看板工單卡上的留言，Notion 問題卡表停寫 → 照 question_card.mjs 的 kanban 那份讀
  const { queueMode, kanban } = await import('../runner/kanban.mjs');
  if (queueMode() === 'kanban') {
    const qs = kanban('q-list', { status: '等回覆' });
    if (!Array.isArray(qs)) throw new Error(qs.why || '讀不到看板上的問題');
    return qs.map((q) => ({ pageId: q.pageId, id: q.id, url: q.url, who: q.who, module: q.module, page: q.page, question: q.question }))
      .sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3)));
  }
  const rows = await query(CARD_DB, { filter: { property: '狀態', status: { equals: '等回覆' } } });
  return rows.map((r) => {
    const p = r.properties;
    return { pageId: r.id, id: `QC-${p['編號']?.unique_id?.number}`, url: r.url, who: p['問誰']?.select?.name, module: p['模組']?.select?.name, page: plain(p['頁面']), question: plain(p['問題']) };
  }).sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3)));
}

// ---- 頁面（pom/models）----
const TESTS = path.join(ROOT, 'tests', 'specs');
function pages() {
  const MODULE_BY_PATH = Object.fromEntries(模組們().map((m) => [m.代碼, m.名稱])); // 模組名讀頁面 metadata
  const models = path.join(ROOT, 'pom', 'models');
  return (isDir(models) ? fs.readdirSync(models) : []).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => {
    const m = readJson(path.join(models, f)) || {};
    return { name: m.name || f.replace(/\.json$/, ''), url: m.page || '', module: MODULE_BY_PATH[String(m.page || '').split('/')[1]] || '' };
  }).sort((a, b) => a.url.localeCompare(b.url));
}

// ---- 失敗分類（照搬 server.mjs classify；設計_自動化測試架構.md §8）----
// 模組讀頁面 metadata（12-17）；「IPAM共通」是 Notion 缺陷表的分類（固網、行網都有的缺陷），不是系統上的模組
const moduleNames = () => {
  const n = 模組們().map((m) => m.名稱);
  const last = n.findLastIndex((x) => /^IPAM/.test(x));
  return last < 0 ? n : [...n.slice(0, last + 1), 'IPAM共通', ...n.slice(last + 1)];
};
const roleOfStep = (step) => /^3b|業務流程/.test(step) ? '業務流程員' : /缺陷/.test(step) ? '缺陷員' : '探索員';
const CAT = { 疑似新缺陷: 'human', 改版: 'human', 待人判斷: 'human', 已知缺陷還在: 'auto', 定位壞了: 'auto', 偶發: 'auto', 環境中斷: 'skip', 環境不符: 'skip', 連外限制: 'skip' };
const TRIAGE_CAT = { 確認是缺陷: '已知缺陷還在', 待問開發: '已知缺陷還在', 測試寫錯: '定位壞了', 環境問題: '環境不符' };
const EXTERNAL = /NIST|nvd\.nist|Rapid7|Splunk|ENOTFOUND|getaddrinfo|外部連線|連不到外部/i;
const NEW_DEFECT = /回 [45]\d\d|HTTP [45]\d\d|status(?:Code)? [45]\d\d|沒被擋|應該被擋|要被擋|卻回 [23]\d\d|應該/;
const norm = (p) => String(p).replace(/\\/g, '/').replace(/^tests\//, '').trim();
export function classify(f, bugList, decided) {
  const file = norm(f.file);
  const known = bugList.find((b) => b.statusGroup !== '結案' && b.tests.some((t) => {
    const [tf, ...rest] = t.split(' › ');
    const tt = rest.join(' › ').trim();
    return tt && (norm(tf).endsWith(file) || file.endsWith(norm(tf))) && (f.title === tt || f.title.startsWith(tt));
  }));
  if (decided) return { cat: TRIAGE_CAT[decided.verdict] || '待人判斷', why: `已判讀：${decided.verdict}${decided.note ? `（${decided.note}）` : ''}`, bug: known };
  if (known) return { cat: '已知缺陷還在', why: `對到 Notion 缺陷「${known.name.split('_').pop()}」（${known.status}）`, bug: known };
  if (EXTERNAL.test(f.error)) return { cat: '連外限制', why: '錯誤是連不到外部服務；.89 沒有對外連線' };
  if (f.status === '偶發' && !/回 5\d\d|HTTP 5\d\d/.test(f.errorFull)) return { cat: '偶發', why: 'Playwright 重跑後通過' };
  const slow = /waiting for|Timeout \d+ms|timed out/i.test(f.errorFull);
  const mismatch = /Expected[\s\S]*Received/.test(f.errorFull) && !slow;
  const uiOrSlow = slow || /strict mode|locator\.(click|fill|check|select)/i.test(f.error);
  if (mismatch || (!uiOrSlow && (NEW_DEFECT.test(f.error) || /要被擋|不能 500|要 4xx/.test(f.title)))) {
    return { cat: '疑似新缺陷', why: '錯誤寫明 API 回非預期狀態碼、該擋沒擋，或斷言值不符', side: /回 5\d\d|HTTP [25]\d\d|沒被擋|被擋|卻回|讀得到/.test(f.error + f.title) ? '後端' : '' };
  }
  return { cat: '待人判斷', why: /waitForResponse|waitForEvent|Timeout \d+ms exceeded while waiting for event|逾時/i.test(f.error) ? '逾時：可能是環境慢或資料不夠，規則判斷不了'
    : /locator|getBy|strict mode|waiting for/i.test(f.error) ? '找不到元素：要先確認頁面和 API 正常才算定位壞了，規則判斷不了' : '規則對不到，交給人看' };
}
const symptom = (e) => String(e || '').replace(/^\w*Error:\s*/, '').replace(/\s+/g, ' ').slice(0, 80);
const moduleOfTest = (file) => { const names = moduleNames(); return String(file).split(/[\\/]/).find((p) => names.includes(p)) || ''; };
// 舊平台人判過的（state/platform-triage.json，本機）：有就用，沒有就照規則
const readTriage = () => readJson(paths.state('platform-triage.json')) || {};

function classifyRound(r, bugList, decided, pageModule) {
  return (r.failures || []).map((f, i) => {
    const c = classify(f, bugList, decided[`${r.id}|${f.file}|${f.title}`]);
    const pg = path.basename(f.file).replace(/\.(smoke|ui|api)?\.?spec\.ts$/, '').replace(/^\d+_/, '');
    // 附件（trace、截圖）只在跑的那台本機有：檔案還在才給，畫面再透過外掛開
    const att = (f.attachments || []).filter((a) => fs.existsSync(path.join(REPORTS, a.p)));
    return {
      i, step: f.step, file: path.basename(f.file), title: f.title, status: f.status, error: f.error, retries: f.retries,
      module: moduleOfTest(f.file) || c.bug?.module || pageModule[pg] || '', page: c.bug?.page || pg.replace(/\.(api|flow)$/, ''),
      role: roleOfStep(f.step), cat: c.cat, group: CAT[c.cat], why: c.why, side: c.side || '', bug: c.bug ? { url: c.bug.url, name: c.bug.name, status: c.bug.status } : null,
      symptom: symptom(f.error), attachments: att, localOnly: (f.attachments || []).length > att.length,
    };
  });
}

export async function mapRound(id, rounds = loadRounds()) {
  const list = rounds.filter((r) => r.total > 0);
  const cur = list.find((r) => r.id === id) || list[0];
  if (!cur) return { round: null, rounds: [], items: [] };
  const bugList = await bugs().catch(() => []);
  const decided = readTriage();
  const pageModule = Object.fromEntries(pages().map((p) => [p.name, p.module]));
  const items = classifyRound(cur, bugList, decided, pageModule);
  const skipOf = (its) => its.filter((x) => x.group === 'skip').length;
  const prev = list.slice(list.indexOf(cur) + 1).find((r) => r.scope === cur.scope) || null;
  return {
    round: { ...brief(cur), rate: passRate(cur, skipOf(items)) },
    prev: prev ? { ...brief(prev), rate: passRate(prev, skipOf(classifyRound(prev, bugList, decided, pageModule))) } : null,
    rounds: list.map(brief), items,
  };
}

// 熱力圖一格的狀態：已知錯還在 > 最後一次測試沒過 > 最後一次通過 > 以前的錯修好了 > 還沒測過
const cellState = (bs, t) => bs.some((b) => b.lastResult === '還在') ? 'still' : t && t.verdict !== '通過' ? 'fail' : t ? 'pass'
  : bs.some((b) => b.lastResult === '已修好') ? 'fixed' : 'none';

export async function mapKnown({ cat = catalog(), tested = lastPageResults() } = {}) {
  // 缺陷表讀不到（沒 token、Notion 掛了）照樣畫測試結果，原因放 bugError
  let bugError = null;
  const open = (await bugs().catch((e) => { bugError = e.message; return []; })).filter((b) => b.statusGroup !== '結案');
  const MODULE_NAMES = moduleNames();
  const pagesOf = (b) => String(b.page || '').split(/[；;]/).flatMap((seg) => {
    const m = seg.match(/^\s*([^：:]+)[：:](.*)$/);
    const prefixed = m && MODULE_NAMES.includes(m[1].trim());
    const mod = prefixed ? m[1].trim() : b.module;
    return (prefixed ? m[2] : seg).split(/[、,，]/).map((s) => s.replace(/\s*等.*$/, '').trim()).filter(Boolean).map((page) => ({ mod, page }));
  });
  const onModule = (b, m) => pagesOf(b).filter((x) => x.mod === m).map((x) => x.page);
  // 模組、頁面跟「開始測試」同一份（catalog：頁面 metadata＋頁面物件）；缺陷表另有的模組（IPAM共通）有缺陷才出現（12-18 #15）
  const rows = [...cat.map((c) => c.module), ...MODULE_NAMES.filter((n) => !cat.some((c) => c.module === n))];
  const modules = rows.map((m) => {
    const bs = open.filter((b) => b.module === m || pagesOf(b).some((x) => x.mod === m));
    const pg = cat.find((c) => c.module === m)?.pages || [];
    const names = [...new Set([...pg.map((p) => p.name), ...bs.flatMap((b) => onModule(b, m))])];
    const cells = names.map((name) => {
      const on = bs.filter((b) => onModule(b, m).includes(name));
      const url = pg.find((p) => p.name === name)?.url?.split('?')[0];
      const t = url ? tested[url] : null;
      return { page: name, state: cellState(on, t), test: t ? { verdict: t.verdict, at: t.at } : null };
    });
    const n = (st) => cells.filter((c) => c.state === st).length;
    return { module: m, still: bs.filter((b) => b.lastResult === '還在').length, fixed: bs.filter((b) => b.lastResult === '已修好').length, pass: n('pass'), fail: n('fail'), cells };
  }).filter((m) => m.cells.length);
  const testedAt = Object.values(tested).map((t) => t.at).sort().pop() || null;
  const rank = (b) => b.lastResult === '還在' ? 0 : b.lastResult === '已修好' ? 1 : 2;
  const list = open.filter((b) => b.lastResult).sort((a, b) => rank(a) - rank(b) || String(b.lastDate).localeCompare(String(a.lastDate)))
    .map((b) => ({ url: b.url, module: b.module, page: b.page, title: b.name.split('_').pop(), status: b.status, last: b.lastResult, lastDate: b.lastDate }));
  return { modules, list, lastDate: open.map((b) => b.lastDate).filter(Boolean).sort().pop() || null, testedAt, unverified: open.filter((b) => !b.lastResult).length, bugError };
}

// ---- 環境鎖、員工（本機狀態，跑在哪台就讀哪台）----
function environment() {
  let lock = readJson(paths.state('env-lock.json'));
  if (lock && lock.pid && liveness(lock) === 'dead') lock = null; // 判斷法見 scripts/lib/proc_id.mjs（別台主機的留著）
  let host = '';
  try { host = new URL(process.env.TEST_BASE_URL || '').host; } catch { /* 沒設 */ }
  return { host, lock: lock ? { owner: lock.owner, purpose: lock.purpose, since: lock.since, host: lock.host } : null, mine: false, queued: false, notion: !!TOKEN };
}
const aiStatus = (...args) => JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'office', 'ai_status.mjs'), ...args, '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 10000, windowsHide: true }));
function team() {
  const v = readJson(paths.state('ai_settings.json'))?.helperMax;
  return { staff: aiStatus('show'), progress: { 業務流程員: readJson(paths.state('flow_gap_progress.json')) }, helperMax: Number.isInteger(v) ? v : 3 };
}

const safe = async (fn) => { try { return await fn(); } catch (e) { return { error: e.message || String(e) }; } };

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cmd = process.argv[2];
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  let out;
  if (cmd === 'round') out = await safe(() => mapRound(arg('id') || ''));
  else if (cmd === 'dashboard') {
    const [map, known, qs, bs, tm] = await Promise.all([safe(() => mapRound('')), safe(mapKnown), safe(questions), safe(bugs), safe(team)]);
    out = { map, known, questions: qs, bugs: bs, env: environment(), team: tm };
  } else if (cmd === 'office') {
    out = { team: await safe(team), handoffs: await safe(() => aiStatus('handoffs', '--limit=20')) };
  } else { console.error('用法：node scripts/office/dashboard_data.mjs dashboard | round [--id=] | office'); process.exit(1); }
  process.stdout.write(JSON.stringify(out));
}
