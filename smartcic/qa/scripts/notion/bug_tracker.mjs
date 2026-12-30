// 查重、建「待核對」缺陷（Notion Bug Tracker）。不要自己寫腳本打 Notion API。
// 11-12 自測S17：沒有這支時，AI 臨時寫了 3 支腳本（查表、讀欄位、建單）花約 5 分鐘。
//
//   node.exe scripts/notion/bug_tracker.mjs search --q="機房" [--module=資產管理] [--all]
//       標題、頁面、對應測試含關鍵字的（預設排除已封存；--all 連結案都列）。多個關鍵字用 | 分開：--q="機房|data-center"
//   node.exe scripts/notion/bug_tracker.mjs create --title="模組_頁面_問題" --module=資產管理 --page="機房地點管理" --type=功能邏輯
//       --detail="重現步驟、預期 vs 實際、前端或後端（附 API 文件對照）" [--test="<卡片上那行失敗>"] [--trace=test-results/...]
//       [--source="工單 <id>／卡 <t_…>"] [--priority=中] [--env=".89 v26.10.00"] [--shots="a.png,b.png"]
//       --shots：截圖檔（逗號分開）用 Notion 檔案上傳放進頁面內文；bug_issue.mjs 發 issue 時會把這些圖帶過去（11-17 加）。
//       [--status=待核對|已核對|不是缺陷|待優化] [--retest="<測試檔>"] [--sig="<失敗特徵>"] [--side=前端|後端]
//       狀態預設「待核對」（AI 開的）；人在辦公室按「是缺陷」＝已核對（要 --side；前端一起加待發 issue、後端加待送後端，confirmedFor）、「不是缺陷」＝不是缺陷（不用 --type，下次同一個失敗不再問）。發現日期＝今天；同標題已有（沒封存）就不建，印出那筆。
//
//   node.exe scripts/notion/bug_tracker.mjs known --json
//       已知失敗對照（沒封存、有填「對應測試」的每一筆）：{ "<測試標題>｜<檔名>": { id, title, url, sig } }。scripts/lib/known_failures.mjs loadKnown 叫這個。
//   node.exe scripts/notion/bug_tracker.mjs ensure-schema
//       缺陷表沒有「失敗特徵」欄（文字）就加上（12-11：已知失敗只存在 Notion）。可重複跑。
//   node.exe scripts/notion/bug_tracker.mjs import-known [--file=state/known_failures.json]
//       一次性搬家：舊的本機對照檔併進每筆缺陷的「對應測試」「失敗特徵」（已有的保留，同一個測試以舊檔的特徵補空的）。做完可以刪舊檔。
//
//   node.exe scripts/notion/bug_tracker.mjs from-issue --issue=714 [--json]
//       人直接在 GitHub 開的 issue 補一筆缺陷（狀態已發 issue、下一步＝issue 連結、來源＝人工發現）；已有缺陷連到那張就不建（結束碼 3）。
//
// 需要 .env 的 NOTION_TOKEN。結束碼：0 成功；2 參數不對；1 Notion 失敗；3 同標題已存在（沒建）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storeTrace } from '../github/trace_store.mjs';
import { ROOT as REPO, paths } from '../lib/paths.mjs';
import { loadEnv } from '../lib/env.mjs';
import { FIELD, issueNo, issueProp } from '../github/issue_link.mjs';
import { confirmedFor, IMPROVE, knownFields, NOT_BUG, pageKnown, SIDES } from '../lib/known_failures.mjs';

loadEnv();
const BASE = process.env.NOTION_API_BASE || 'https://api.notion.com';
const DB = process.env.BUG_TRACKER_DB || '8c182143cbf3499f89961c2d1842d785';
const [cmd, ...rest] = process.argv.slice(2);
const arg = (k) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const USAGE = `用法（照抄改內容）：
node.exe scripts/notion/bug_tracker.mjs search --q="<關鍵字|關鍵字>" [--module=<模組>]
node.exe scripts/notion/bug_tracker.mjs create --title="模組_頁面_問題" --module=<模組> --page="<頁面>" --type=<類型> --detail="<重現步驟、預期 vs 實際、前端或後端>" [--test="<失敗那行>"] [--trace=<資料夾>] [--source="<工單／卡>"]`;
class Bail extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }
const fail = (msg, code = 2) => { console.error(`[bug_tracker] ${msg}${code === 2 ? `\n${USAGE}` : ''}`); throw new Bail(code); };
const H = () => ({ Authorization: `Bearer ${process.env.NOTION_TOKEN}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' });
async function api(method, url, body) {
  const r = await fetch(`${BASE}${url}`, { method, headers: H(), body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) fail(`Notion ${method} 回 ${r.status}：${j.message || ''}`, 1);
  return j;
}
const plain = (v) => {
  if (!v) return '';
  if (v.type === 'title') return v.title.map((t) => t.plain_text).join('');
  if (v.type === 'rich_text') return v.rich_text.map((t) => t.plain_text).join('');
  if (v.type === 'select') return v.select?.name || '';
  if (v.type === 'multi_select') return v.multi_select.map((x) => x.name).join('、');
  if (v.type === 'date') return v.date?.start || '';
  return '';
};
const rich = (s) => ({ rich_text: (String(s || '').match(/[\s\S]{1,2000}/g) || []).map((c) => ({ text: { content: c } })) });

async function allPages() {
  const out = [];
  let cursor;
  do {
    const r = await api('POST', `/v1/databases/${DB}/query`, { start_cursor: cursor, page_size: 100 });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return out;
}
const row = (p) => ({ id: p.id.replace(/-/g, ''), url: p.url, title: plain(p.properties.名稱), status: plain(p.properties.狀態), module: plain(p.properties.模組),
  page: plain(p.properties.頁面), test: plain(p.properties.對應測試), sig: plain(p.properties.失敗特徵), last: plain(p.properties.最後驗證結果) });

// 人直接在 GitHub 開的 issue → 拆出 模組／頁面／問題（11-27）。標題慣例「fix:  bug 修正- 模組 › 頁面：問題」，
// 人寫的常是「模組/頁面 : 問題」或沒有冒號（#714「資產管理/IP清除使用 、資產分析/Agent部署率 錯字」→ 最後一個詞當問題）
export function parseIssueTitle(t, modules = []) {
  const s = String(t || '').replace(/^\s*(fix|refactor|feat)\s*:\s*(bug\s*修正|UI版面重構)?\s*-?\s*/i, '').trim();
  let m = s.match(/^(.+?)\s*[：:]\s*(.+)$/);
  if (!m) m = s.match(/^(.+)\s+(\S+)$/) || [s, s, s];
  const where = m[1].trim(), problem = m[2].trim();
  const [first, ...more] = where.split(/\s*(?:›|\/|>)\s*/);
  const module = modules.includes(first.trim()) ? first.trim() : '';
  const page = (module ? more.join(' › ') : where).replace(/_/g, ' ').replace(/\s*、\s*/g, '、').trim();
  return { module, page, problem: problem.replace(/_/g, ' ') };
}

// from-issue：人直接在 GitHub 開的 issue（Notion 沒有缺陷連到它）補一筆缺陷——狀態「已發 issue」、記 issue 號碼、來源「人工發現」。
// 辦公室「已發 issue」那列的「補建 Notion 缺陷」按鈕叫這支（11-27 使用者：開發期間自己看到的問題，先發了 GitHub）
async function fromIssue() {
  const n = Number(arg('issue'));
  const repo = process.env.GITHUB_ISSUE_REPO || '';
  if (!n || !repo) fail('用法：node scripts/notion/bug_tracker.mjs from-issue --issue=<號碼> [--json]（.env 要有 GITHUB_ISSUE_REPO）');
  const { spawnSync } = await import('node:child_process');
  const g = spawnSync(process.env.GH_BIN || 'gh', ['issue', 'view', String(n), '--repo', repo, '--json', 'title,body,url,createdAt'], { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  if (g.status !== 0) fail(`gh 讀不到 #${n}：${(g.stderr || '').trim().split('\n')[0]}`, 1);
  const is = JSON.parse(g.stdout);
  // 已經有缺陷連到這張就不建
  const dup = (await allPages()).find((p) => !p.archived && issueNo(p.properties, repo) === n);
  if (dup) { const r = row(dup); out({ ok: false, exists: true, id: r.id, url: r.url, title: r.title }, `沒建：已有「${r.title}」連到 #${n}（${r.url}）`); throw new Bail(3); }
  const db = await api('GET', `/v1/databases/${DB}`);
  const opts = (k) => (db.properties[k]?.[db.properties[k].type]?.options || []).map((o) => o.name);
  const t = parseIssueTitle(is.title, opts('模組'));
  const title = `${t.module || '未分類'}_${t.page || '—'}_${t.problem}`;
  const p = await api('POST', '/v1/pages', {
    parent: { database_id: DB },
    properties: {
      名稱: { title: [{ text: { content: title.slice(0, 200) } }] },
      狀態: { multi_select: [{ name: '已發 issue' }] },
      ...(t.module ? { 模組: { select: { name: t.module } } } : {}),
      頁面: rich(t.page),
      ...(/^\s*refactor/i.test(is.title) ? { 類型: { multi_select: [{ name: '優化' }] } } : {}),
      核對結果: rich(String(is.body || '').slice(0, 1900) || '（issue 沒有內文）'),
      ...issueProp(n),
      來源: rich(`人工發現（直接在 GitHub 開 #${n}，辦公室補建）`),
      發現日期: { date: { start: String(is.createdAt || '').slice(0, 10) || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' }) } },
      優先: { select: { name: '中' } },
    },
  });
  out({ ok: true, id: p.id.replace(/-/g, ''), url: p.url, title, module: t.module }, `已建「${title}」（已發 issue，連 #${n}）${p.url}${t.module ? '' : '\n模組認不出來：請到 Notion 補「模組」'}`);
}
const out = (obj, text) => console.log(rest.includes('--json') ? JSON.stringify(obj) : text);

// 程式要用、舊表可能沒有的欄位
// 前後端（12-30 使用者）：同一張表用這欄篩；前端走 GitHub issue，後端走跟後端共用的表（後端編號＝共用表那筆的 BE-BUG 號碼）
const FIELDS = { 失敗特徵: { rich_text: {} }, [FIELD]: { number: {} }, 前後端: { select: { options: SIDES.map((name) => ({ name })) } }, 後端編號: { number: {} } };
const missingFields = (props) => Object.keys(FIELDS).filter((k) => !props[k]);
const REPO_GH = () => process.env.GITHUB_ISSUE_REPO || '';

async function main() {
  if (!['search', 'create', 'options', 'shots', 'from-issue', 'known', 'ensure-schema', 'check-schema', 'link-issue', 'fill-issue', 'import-known'].includes(cmd)) fail('第一個參數要是 search、create、shots、options、from-issue、known、ensure-schema 或 import-known');
  if (!process.env.NOTION_TOKEN) fail('.env 沒有 NOTION_TOKEN', 1);
  if (cmd === 'known') {
    const map = {};
    for (const r of (await allPages()).filter((p) => !p.archived).map(row)) Object.assign(map, pageKnown({ tests: r.test, sigs: r.sig, id: r.id, title: r.title, url: r.url, status: r.status }));
    console.log(JSON.stringify(map));
    return;
  }
  if (cmd === 'import-known') {
    const file = arg('file') ? path.resolve(REPO, arg('file')) : paths.state('known_failures.json');
    if (!fs.existsSync(file)) fail(`沒有舊對照檔：${file}`, 1);
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    const byId = {};
    for (const [k, e] of Object.entries(old)) if (e?.id) (byId[String(e.id).replace(/-/g, '')] ||= {})[k] = e;
    const rows = new Map((await allPages()).filter((p) => !p.archived).map(row).map((r) => [r.id, r]));
    let n = 0;
    for (const [id, add] of Object.entries(byId)) {
      const r = rows.get(id);
      if (!r) { console.log(`略過：缺陷 ${id} 不在表上（封存或刪了）：${Object.keys(add).join('；')}`); continue; }
      const cur = pageKnown({ tests: r.test, sigs: r.sig, id });
      for (const [k, e] of Object.entries(add)) cur[k] = { ...e, sig: cur[k]?.sig || e.sig || '' };
      const { tests, sigs } = knownFields(cur);
      if (tests === r.test && sigs === r.sig) continue;
      await api('PATCH', `/v1/pages/${id}`, { properties: { 對應測試: rich(tests), 失敗特徵: rich(sigs) } });
      n++; console.log(`已併：「${r.title}」${Object.keys(add).length} 個測試`);
    }
    console.log(`完成：改了 ${n} 筆缺陷。確認沒問題後可以刪 ${path.relative(REPO, file)}`);
    return;
  }
  if (cmd === 'ensure-schema') {
    const db = await api('GET', `/v1/databases/${DB}`);
    const add = missingFields(db.properties);
    if (!add.length) { console.log('缺陷表的欄位都在'); return; }
    await api('PATCH', `/v1/databases/${DB}`, { properties: Object.fromEntries(add.map((k) => [k, FIELDS[k]])) });
    console.log(`缺陷表加上：${add.join('、')}`);
    return;
  }
  // check-schema：健康檢查用。缺欄位時開單、回寫會被 Notion 擋，要先講（12-29：少「失敗特徵」一直沒人發現）
  if (cmd === 'check-schema') {
    const add = missingFields((await api('GET', `/v1/databases/${DB}`)).properties);
    if (add.length) fail(`缺陷表少了欄位：${add.join('、')}`, 1);
    console.log('缺陷表的欄位都在');
    return;
  }
  // link-issue：人選了「這張 issue 就是這筆缺陷」
  if (cmd === 'link-issue') {
    const n = Number(arg('issue')), id = String(arg('id') || '').replace(/-/g, '');
    if (!n || !/^[0-9a-f]{32}$/.test(id)) fail('用法：node scripts/notion/bug_tracker.mjs link-issue --id=<缺陷 id> --issue=<號碼>');
    const p = await api('GET', `/v1/pages/${id}`);
    const had = issueNo(p.properties, REPO_GH());
    if (had && had !== n) fail(`「${row(p).title}」已經連到 #${had}，要換先到 Notion 清掉「${FIELD}」`, 3);
    await api('PATCH', `/v1/pages/${id}`, { properties: issueProp(n) });
    out({ ok: true, id, title: row(p).title }, `「${row(p).title}」連到 #${n}`);
    return;
  }
  // fill-issue：把以前寫在「下一步」的連結搬進欄位（可重複跑；不動「下一步」）
  if (cmd === 'fill-issue') {
    let n = 0;
    for (const p of await allPages()) {
      if (p.archived || p.properties[FIELD]?.number) continue;
      const no = issueNo(p.properties, REPO_GH());
      if (!no) continue;
      if (!rest.includes('--dry-run')) await api('PATCH', `/v1/pages/${p.id}`, { properties: issueProp(no) });
      n++; console.log(`#${no}　${row(p).title}`);
    }
    console.log(`${rest.includes('--dry-run') ? '會填' : '填了'} ${n} 筆`);
    return;
  }
  if (cmd === 'from-issue') return fromIssue();
  // options：印合法的模組、類型（JSON），給判斷失敗的提示用（11-12 M1b：AI 試錯 4 次才猜對）
  if (cmd === 'shots') return shotsCmd();
  if (cmd === 'options') {
    const db = await api('GET', `/v1/databases/${DB}`);
    const o = (k) => (db.properties[k]?.[db.properties[k].type]?.options || []).map((x) => x.name);
    // --bugs：連還沒結案的缺陷一起給（辦公室「是缺陷」要選併到哪一筆）
    const bugs = rest.includes('--bugs') ? (await allPages()).map(row).filter((r) => !/結案/.test(r.status) && !r.status.includes(NOT_BUG) && !r.status.includes(IMPROVE)).map(({ id, title, status, module }) => ({ id, title, status, module })) : undefined;
    console.log(JSON.stringify({ 模組: o('模組'), 類型: o('類型'), 缺陷: bugs }));
    return;
  }
  // search --json：給腳本用（叫 AI 判斷前先查重，11-12 M1b）
  if (cmd === 'search' && rest.includes('--json')) {
    const qs = (arg('q') || '').split('|').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const rows = (await allPages()).map(row).filter((r) => rest.includes('--all') || !/結案/.test(r.status))
      .filter((r) => qs.some((q) => `${r.title} ${r.page} ${r.test}`.toLowerCase().includes(q)));
    console.log(JSON.stringify(rows));
    return;
  }
  if (cmd === 'search') {
    const qs = (arg('q') || '').split('|').map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!qs.length) fail('要帶 --q="<關鍵字>"');
    const rows = (await allPages()).map(row)
      .filter((r) => !arg('module') || r.module === arg('module'))
      .filter((r) => rest.includes('--all') || !/結案/.test(r.status))
      .filter((r) => qs.some((q) => `${r.title} ${r.page} ${r.test}`.toLowerCase().includes(q)));
    if (!rows.length) { console.log(`查無（關鍵字：${qs.join('、')}${arg('module') ? `；模組 ${arg('module')}` : ''}）→ 是新缺陷，可以 create`); return; }
    console.log(`找到 ${rows.length} 筆：`);
    for (const r of rows) console.log(`- 「${r.title}」［${r.status || '無狀態'}］${r.module} › ${r.page}${r.test ? `；對應測試：${r.test}` : ''}${r.last ? `；最後驗證：${r.last}` : ''}\n  ${r.url}（id ${r.id}）`);
    console.log('同一個根因 → 用 bug_verify 回寫那筆「還在」（--test 記下這次的失敗），不要再 create');
    return;
  }
  const title = arg('title');
  const status = arg('status') || '待核對';
  if (!['待核對', '已核對', NOT_BUG, IMPROVE].includes(status)) fail(`--status 只能是：待核對、已核對、${NOT_BUG}、${IMPROVE}`);
  const need = { title, module: arg('module'), page: arg('page'), ...([NOT_BUG, IMPROVE].includes(status) ? {} : { type: arg('type') }), detail: arg('detail') };
  const miss = Object.entries(need).filter(([, v]) => !v).map(([k]) => `--${k}`);
  if (miss.length) fail(`缺 ${miss.join('、')}`);
  if (!/^[^_]+_[^_]+_.+/.test(title)) fail('標題要是「模組_頁面_問題」（不用代號）');
  const side = arg('side') || '';
  if (side && !SIDES.includes(side)) fail(`--side 只能是：${SIDES.join('、')}`);
  if (status === '已核對' && !side) fail('已核對要帶 --side=前端|後端（前端備 issue 草稿、後端備共用表草稿）');
  const db = await api('GET', `/v1/databases/${DB}`);
  const opts = (k) => (db.properties[k]?.[db.properties[k].type]?.options || []).map((o) => o.name);
  if (!opts('模組').includes(need.module)) fail(`--module 只能是：${opts('模組').join('、')}`);
  const types = (need.type || '').split(/[、,|]/).map((s) => s.trim()).filter(Boolean);
  const badType = types.filter((t) => !opts('類型').includes(t));
  if (badType.length) fail(`--type 只能是：${opts('類型').join('、')}（不認得：${badType.join('、')}）`);
  if (arg('env') && !opts('環境').includes(arg('env'))) fail(`--env 只能是：${opts('環境').join('、')}`);
  const dup = (await allPages()).map(row).find((r) => r.title === title);
  if (dup) { console.log(`沒建：同標題已有「${dup.title}」［${dup.status}］${dup.url}（id ${dup.id}）→ 是同一件事就用 bug_verify 回寫那筆`); throw new Bail(3); }
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  const p = await api('POST', '/v1/pages', {
    parent: { database_id: DB },
    properties: {
      名稱: { title: [{ text: { content: title } }] },
      狀態: { multi_select: (status === '已核對' ? confirmedFor(side) : [status]).map((name) => ({ name })) },
      模組: { select: { name: need.module } },
      頁面: rich(need.page),
      類型: { multi_select: types.map((name) => ({ name })) },
      核對結果: rich(need.detail),
      發現日期: { date: { start: today } },
      優先: { select: { name: arg('priority') || '中' } },
      ...(arg('test') ? { 對應測試: rich(arg('test')), 失敗特徵: rich(arg('sig') || '-') } : {}),
      ...(arg('retest') ? { 重測方式: rich(arg('retest')) } : {}),
      ...(side ? { 前後端: { select: { name: side } } } : {}),
      ...(arg('trace') ? { 'trace 資料夾': rich(storeTrace(arg('trace'))) } : {}), // trace 上傳 GitHub Release（11-25 使用者）
      ...(arg('source') ? { 來源: rich(arg('source')) } : {}),
      ...(arg('env') ? { 環境: { select: { name: arg('env') } } } : {}),
    },
  });
  const shots = (arg('shots') || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const f of shots) await addShot(p.id, f);
  if (shots.length) console.log(`截圖 ${shots.length} 張已放進頁面`);
  console.log(`已建${status}：「${title}」${p.url}（id ${p.id.replace(/-/g, '')}）`);
  console.log(`summary 寫：新缺陷，已建${status}「${title}」${p.url}`);
}

// 截圖放進 Notion 頁內文（Notion 檔案上傳）。issue 的截圖只放這裡——不放本機資料夾（11-25 使用者：之後資料都在 GitHub，不連本機）
async function addShot(pageId, f) {
  const buf = fs.readFileSync(f);
  const name = path.basename(f);
  const type = /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'image/png';
  const up = await api('POST', '/v1/file_uploads', { mode: 'single_part', filename: name, content_type: type });
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type }), name);
  const { 'Content-Type': _, ...h } = H();
  const r = await fetch(`${BASE}/v1/file_uploads/${up.id}/send`, { method: 'POST', headers: h, body: fd });
  if (!r.ok) fail(`上傳 ${name} 回 ${r.status}：${(await r.text()).slice(0, 200)}`, 1);
  await api('PATCH', `/v1/blocks/${pageId}/children`, { children: [{ type: 'image', image: { type: 'file_upload', file_upload: { id: up.id } } }] });
}

// shots：換掉既有缺陷頁的截圖（標好紅框的版本，scripts/lib/annotate_shot.mjs）。--replace 先刪掉頁面裡原本的圖
async function shotsCmd() {
  const id = String(arg('id') || '').replace(/-/g, '');
  const files = (arg('shots') || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!/^[0-9a-f]{32}$/.test(id) || !files.length) fail('用法：node scripts/notion/bug_tracker.mjs shots --id=<頁 id> --shots="1.png,2.png" [--replace]', 2);
  for (const f of files) if (!fs.existsSync(f)) fail(`找不到 ${f}`, 2);
  if (process.argv.includes('--replace')) {
    const kids = await api('GET', `/v1/blocks/${id}/children?page_size=100`);
    for (const b of (kids.results || []).filter((b) => b.type === 'image')) await api('DELETE', `/v1/blocks/${b.id}`);
  }
  for (const f of files) await addShot(id, f);
  console.log(`截圖 ${files.length} 張已放進頁面${process.argv.includes('--replace') ? '（原本的圖已刪）' : ''}`);
}

// 被單元測試 import（拿 parseIssueTitle）時不跑
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => {
  if (e instanceof Bail) { process.exitCode = e.code; return; }
  console.error(`[bug_tracker] ${e?.stack || e}`);
  process.exitCode = 1;
});
