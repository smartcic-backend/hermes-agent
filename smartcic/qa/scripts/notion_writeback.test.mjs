// 最後驗證回寫的驗證（契約 專案管理/契約_Notion最後驗證回寫.md 第 7 點）：node scripts/notion_writeback.test.mjs
// 假 Notion（Bug Tracker＋問題卡兩張表）＋自己造的 results.json，不碰真的 Notion、不碰受測系統。全部 PASS 才算過。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'notion_writeback.mjs');

// ---- 假 Notion ----
let db = {};      // dbId → pages
let seq = 0;
let failCardCreate = false;
const text = (p) => (p?.title || p?.rich_text || []).map((t) => t.text?.content ?? t.plain_text).join('');
const withPlain = (props) => Object.fromEntries(Object.entries(props).map(([k, v]) => [k,
  v.title ? { title: v.title.map((t) => ({ ...t, plain_text: t.text.content })) }
    : v.rich_text ? { rich_text: v.rich_text.map((t) => ({ ...t, plain_text: t.text.content })) } : v]));
function match(page, f) {
  if (!f) return true;
  if (f.and) return f.and.every((x) => match(page, x));
  const p = page.properties[f.property];
  if (f.rich_text?.is_not_empty) return text(p) !== '';
  if (f.rich_text) return text(p) === f.rich_text.equals;
  if (f.status) return p?.status?.name === f.status.equals;
  if (f.select) return p?.select?.name === f.select.equals;
  if (f.unique_id) return p?.unique_id?.number === f.unique_id.equals;
  throw new Error('假 Notion 不認得：' + JSON.stringify(f));
}
const allPages = () => Object.values(db).flat();
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = body ? JSON.parse(body) : {};
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    let m;
    if (req.method === 'POST' && (m = req.url.match(/^\/v1\/databases\/([^/]+)\/query$/))) {
      const all = (db[m[1]] || []).filter((p) => match(p, json.filter));
      const start = Number(json.start_cursor || 0);
      return send(200, { results: all.slice(start, start + 2), has_more: start + 2 < all.length, next_cursor: String(start + 2) });
    }
    if (req.method === 'POST' && req.url === '/v1/pages') {
      if (failCardCreate) return send(400, { message: 'card boom' });
      const id = `card-${++seq}`;
      const page = { id, url: id, properties: { ...withPlain(json.properties), '編號': { unique_id: { number: seq } } } };
      (db[json.parent.database_id] ||= []).push(page);
      return send(200, page);
    }
    if (req.method === 'PATCH' && (m = req.url.match(/^\/v1\/pages\/(.+)$/))) {
      const page = allPages().find((p) => p.id === m[1]);
      if (!page) return send(404, { message: 'no page' });
      Object.assign(page.properties, withPlain(json.properties));
      return send(200, page);
    }
    send(404, { message: 'no route ' + req.url });
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const env = { ...process.env, NOTION_TOKEN: 't', NOTION_API_BASE: `http://127.0.0.1:${server.address().port}`, BUG_TRACKER_DB: 'bugs', QUESTION_CARD_DB: 'cards', NOTION_RETRY_MS: '10', WRITEBACK_NOT_BY_RULE: 'nbr1,nbr2' };

// ---- 造資料 ----
const rt = (s) => ({ rich_text: [{ text: { content: s }, plain_text: s }] });
function bug(id, name, refs, o = {}) {
  return { id, properties: {
    '名稱': { title: [{ text: { content: name }, plain_text: name }] }, '模組': { select: { name: '資產管理' } }, '頁面': rt('IP配發申請'),
    '狀態': { status: { name: o.status || '已發 issue' } }, '對應測試': rt(refs.join('\n')), '重測方式': rt(o.retest || ''),
    '最後驗證結果': o.prev ? { select: { name: o.prev } } : { select: null },
    '最後驗證日期': o.prevDate ? { date: { start: o.prevDate } } : { date: null },
  } };
}
// tests: [file, [describe...], title, statuses[], expectedStatus]；最外層標題用反斜線，跟真實報表一樣
function round(tests, startTime = '2026-10-28T01:52:25.582Z') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'round-'));
  const byFile = {};
  for (const [file, describes, title, statuses, expected = 'passed'] of tests) {
    const root = (byFile[file] ||= { title: file.replace(/\//g, '\\'), file, suites: [], specs: [] });
    let s = root;
    for (const d of describes) { let c = s.suites.find((x) => x.title === d); if (!c) s.suites.push(c = { title: d, file, suites: [], specs: [] }); s = c; }
    s.specs.push({ title, file, tests: [{ expectedStatus: expected, results: statuses.map((st) => ({ status: st })) }] });
  }
  fs.mkdirSync(path.join(dir, '3_專門測試'));
  fs.writeFileSync(path.join(dir, '3_專門測試', 'results.json'), JSON.stringify({ stats: { startTime }, suites: Object.values(byFile) }));
  return dir;
}
function run(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { windowsHide: true, env, cwd: ROOT });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, out, err }));
  });
}
const result = (id) => db.bugs.find((b) => b.id === id).properties;
const res = (id) => result(id)['最後驗證結果']?.select?.name;
const date = (id) => result(id)['最後驗證日期']?.date?.start;
const cards = () => (db.cards || []).filter((c) => c.properties['狀態'].status.name === '等回覆');

const results = [];
async function check(name, fn) {
  db = {}; seq = 0; failCardCreate = false;
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); }
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };
const F = 'a/_缺陷重現/重現.spec.ts';

await check('① 失敗→還在、通過→已修好、跳過→這輪沒測到（日期用台北時間）', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲']), bug('b2', '二', ['重現.spec.ts › 乙']), bug('b3', '三', ['重現.spec.ts › 丙'])];
  const r = await run([`--round=${round([[F, [], '甲', ['failed']], [F, [], '乙', ['passed']], [F, [], '丙', ['skipped']]], '2026-10-27T17:30:00Z')}`, '--apply']);
  assert(r.code === 0, r.err);
  assert(res('b1') === '還在' && res('b2') === '已修好' && res('b3') === '這輪沒測到', `${res('b1')} ${res('b2')} ${res('b3')}`);
  assert(date('b1') === '2026-10-28', '日期應該是台北時間 10-28：' + date('b1'));
});
await check('② test.fail() 重現測試：如預期失敗→還在、意外通過→已修好', async () => {
  // Playwright 的 test.fail()：results[].status 是實際結果，failed＝缺陷還在
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲']), bug('b2', '二', ['重現.spec.ts › 乙'])];
  await run([`--round=${round([[F, [], '甲', ['failed'], 'failed'], [F, [], '乙', ['passed'], 'failed']])}`, '--apply']);
  assert(res('b1') === '還在' && res('b2') === '已修好', `${res('b1')} ${res('b2')}`);
});
await check('③ 一筆缺陷對多支測試，任一失敗就是還在；部分沒跑到且沒失敗＝這輪沒測到', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲', '重現.spec.ts › 乙']), bug('b2', '二', ['重現.spec.ts › 丙', '重現.spec.ts › 丁'])];
  await run([`--round=${round([[F, [], '甲', ['passed']], [F, [], '乙', ['failed']], [F, [], '丙', ['passed']], [F, [], '丁', ['timedOut']]])}`, '--apply']);
  assert(res('b1') === '還在' && res('b2') === '這輪沒測到', `${res('b1')} ${res('b2')}`);
});
await check('④ 這輪沒跑到的缺陷不寫', async () => {
  db.bugs = [bug('b1', '一', ['別的.spec.ts › 甲'], { prev: '還在', prevDate: '2026-10-21' })];
  await run([`--round=${round([[F, [], '甲', ['passed']]])}`, '--apply']);
  assert(res('b1') === '還在' && date('b1') === '2026-10-21', '沒跑到的被改了');
});
await check('⑤ 檔名帶路徑、標題帶 describe 都對得到；路徑不同的同名檔不誤對', async () => {
  db.bugs = [bug('b1', '一', ['_缺陷重現/重現.spec.ts › 軟體查詢 › 甲']), bug('b2', '二', ['b/重現.spec.ts › 甲'])];
  await run([`--round=${round([[F, ['軟體查詢'], '甲', ['failed']]])}`, '--apply']);
  assert(res('b1') === '還在', 'describe 標題沒對到：' + res('b1'));
  assert(!res('b2'), '不同資料夾的同名檔被誤對');
});
await check('⑥ 沒加 --apply 不寫入、不開卡', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲'], { prev: '已修好', prevDate: '2026-10-21' })];
  const r = await run([`--round=${round([[F, [], '甲', ['passed']]])}`]);
  assert(r.code === 0 && /試算/.test(r.out), r.out + r.err);
  assert(res('b1') === '已修好' && date('b1') === '2026-10-21' && !db.cards, '試算卻寫入了');
});
await check('⑦ 連續兩輪已修好開「可以結案」卡；同一天重跑不開、結案的不開', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲'], { prev: '已修好', prevDate: '2026-10-21' }),
    bug('b2', '二', ['重現.spec.ts › 乙'], { prev: '已修好', prevDate: '2026-10-28' }),
    bug('b3', '三', ['重現.spec.ts › 丙'], { prev: '已修好', prevDate: '2026-10-21', status: '結案' })];
  const dir = round([[F, [], '甲', ['passed']], [F, [], '乙', ['passed']], [F, [], '丙', ['passed']]]);
  await run([`--round=${dir}`, '--apply']);
  assert(cards().length === 1 && /一.*可以結案/.test(text(cards()[0].properties['問題'])), '卡不對：' + cards().map((c) => text(c.properties['問題'])));
  await run([`--round=${dir}`, '--apply']);
  assert(cards().length === 1, '同一輪再跑一次又開了卡');
});
await check('⑧ 結案後還在，開「重開」卡', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲'], { prev: '已修好', prevDate: '2026-10-21', status: '結案' })];
  await run([`--round=${round([[F, [], '甲', ['failed']]])}`, '--apply']);
  assert(res('b1') === '還在' && cards().length === 1 && /重開/.test(text(cards()[0].properties['問題'])), '沒開重開卡');
});
await check('⑨ 測試沒照 §9 寫的已知例外不寫入', async () => {
  db.bugs = [bug('nbr1', '一', ['重現.spec.ts › 甲'], { prev: '還在', prevDate: '2026-10-20' }), bug('nbr2', '二', ['重現.spec.ts › 乙'], { prev: '還在', prevDate: '2026-10-21' })];
  const r = await run([`--round=${round([[F, [], '甲', ['passed']], [F, [], '乙', ['passed']]])}`, '--apply']);
  assert(res('nbr1') === '還在' && res('nbr2') === '還在' && /⚠/.test(r.out), '例外被寫成已修好：' + r.out);
});
await check('⑩ 重試過的測試只要有一次失敗就算還在', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲']), bug('b2', '二', ['重現.spec.ts › 乙']), bug('b3', '三', ['重現.spec.ts › 丙'])];
  await run([`--round=${round([[F, [], '甲', ['failed', 'passed']], [F, [], '乙', ['passed', 'failed']], [F, [], '丙', ['timedOut', 'passed']]])}`, '--apply']);
  assert(res('b1') === '還在' && res('b2') === '還在' && res('b3') === '已修好', `${res('b1')} ${res('b2')} ${res('b3')}`);
});
await check('⑪ 多行對應測試只跑到一部分、跑到的都通過＝這輪沒測到（不能說已修好）', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲', '別的.spec.ts › 乙'])];
  await run([`--round=${round([[F, [], '甲', ['passed']]])}`, '--apply']);
  assert(res('b1') === '這輪沒測到', '部分沒跑到卻寫成：' + res('b1'));
});
await check('⑫ 開卡失敗時那筆不寫入、其他照寫、結束碼 1；修好後重跑能補開卡', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲'], { prev: '已修好', prevDate: '2026-10-21' }), bug('b2', '二', ['重現.spec.ts › 乙'])];
  const dir = round([[F, [], '甲', ['passed']], [F, [], '乙', ['failed']]]);
  failCardCreate = true;
  const r1 = await run([`--round=${dir}`, '--apply']);
  assert(r1.code === 1 && date('b1') === '2026-10-21' && res('b2') === '還在', `開卡失敗的處理不對：${r1.code} ${date('b1')} ${res('b2')}`);
  failCardCreate = false;
  await run([`--round=${dir}`, '--apply']);
  assert(cards().length === 1 && date('b1') === '2026-10-28', '重跑沒補開卡：' + cards().length);
});
await check('⑬ 用舊輪次重跑不蓋掉 Notion 上比較新的紀錄', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲'], { prev: '已修好', prevDate: '2026-10-30' })];
  await run([`--round=${round([[F, [], '甲', ['failed']]], '2026-10-20T01:00:00Z')}`, '--apply']);
  assert(res('b1') === '已修好' && date('b1') === '2026-10-30', '被舊輪次蓋掉了');
});
await check('⑭ 可以結案卡靠查重鍵擋重複（日期條件成立時也只開一張）', async () => {
  db.bugs = [bug('b1', '一', ['重現.spec.ts › 甲'], { prev: '已修好', prevDate: '2026-10-21' })];
  const dir = round([[F, [], '甲', ['passed']]]);
  await run([`--round=${dir}`, '--apply']);
  Object.assign(result('b1'), { '最後驗證日期': { date: { start: '2026-10-21' } } });
  await run([`--round=${dir}`, '--apply']);
  assert(cards().length === 1, '查重鍵沒擋住：' + cards().length);
});
await check('⑮ 試算列出一支都沒對到的缺陷和它的對應測試', async () => {
  db.bugs = [bug('b1', '一', ['寫錯的.spec.ts:12:3 › 甲'])];
  const r = await run([`--round=${round([[F, [], '甲', ['passed']]])}`]);
  assert(/一支都沒對到/.test(r.out) && /寫錯的\.spec\.ts:12:3/.test(r.out), r.out);
});

server.close();
for (const [s, n, e] of results) console.log(`${s} ${n}${e ? `\n     ${e}` : ''}`);
const fail = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - fail}/${results.length} PASS`);
process.exit(fail ? 1 : 0);
