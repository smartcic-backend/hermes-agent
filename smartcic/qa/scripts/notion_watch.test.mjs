// Notion 觸發的驗證（契約 專案管理/契約_Notion觸發.md 第 7 點）：node scripts/notion_watch.test.mjs
// 起一個假的 Notion API，狀態檔寫到暫存資料夾，不碰真的 Notion、不碰受測系統。全部 PASS 才算過。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'notion_watch.mjs');

// ---- 假 Notion：三張表，只做 query（含分頁） ----
let db = {};
let failDb = null;
const t = (s) => [{ plain_text: s, text: { content: s } }];
const bug = (id, st, name = `缺陷 ${id}`) => ({ id, url: `https://notion.test/${id}`, properties: { '名稱': { title: t(name) }, '狀態': { status: { name: st } }, '模組': { select: { name: '資產管理' } }, '頁面': { rich_text: t('IP配發申請') }, '重測方式': { rich_text: t('repro.spec.ts') } } });
const card = (id, st, role) => ({ id, url: `https://notion.test/${id}`, properties: { '問題': { title: t(`問題 ${id}`) }, '狀態': { status: { name: st } }, '答案': { rich_text: t(st === '已回答' ? '照建議' : '') }, '卡住哪件事': { rich_text: t('x') }, '提出角色': { select: role ? { name: role } : null } } });
const ev = (id, st, type = '跑完整一輪') => ({ id, url: `https://notion.test/${id}`, properties: { '工單': { title: t(`工單 ${id}`) }, '要做什麼': { select: { name: type } }, '狀態': { status: { name: st } }, '模組': { multi_select: [{ name: '全部' }] }, '頁面': { rich_text: [] }, '背景': { rich_text: [] }, '派工來源': { select: { name: '外部 AI' } }, '派工者': { rich_text: t('CI 助理') } } });
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = body ? JSON.parse(body) : {};
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== 'Bearer test-token') return send(401, { message: 'unauthorized' });
    const m = req.method === 'POST' && req.url.match(/^\/v1\/databases\/([^/]+)\/query$/);
    if (!m) return send(req.method === 'POST' ? 404 : 405, { message: '只讀：不該有 ' + req.method + ' ' + req.url });
    if (failDb === m[1]) return send(500, { message: 'query boom' });
    const all = db[m[1]] || [];
    const start = Number(json.start_cursor || 0);
    send(200, { results: all.slice(start, start + 2), has_more: start + 2 < all.length, next_cursor: String(start + 2) });
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

let stateDir;
const envFor = (extra = {}) => ({ ...process.env, NOTION_TOKEN: 'test-token', NOTION_API_BASE: `http://127.0.0.1:${server.address().port}`,
  BUG_TRACKER_DB: 'bug', QUESTION_CARD_DB: 'card', JOB_DB: 'env', NOTION_WATCH_STATE: stateDir, NOTION_RETRY_MS: '1', AI_WAKE_CMD: '', ...extra });
function run(args, extra) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { windowsHide: true, env: envFor(extra), cwd: ROOT });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, out: out.trim(), err: err.trim() }));
  });
}
const once = (extra, more = []) => run(['--once', ...more], extra);
const inbox = () => { try { return fs.readFileSync(path.join(stateDir, 'ai_inbox.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };

const results = [];
async function check(name, fn) {
  stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'notion_watch_'));
  db = { bug: [bug('b1', '已修'), bug('b2', '已發 issue'), bug('b3', '待核對')], card: [card('c1', '等回覆', '文件員'), card('c2', '等回覆')], env: [ev('e1', '待接單'), ev('e2', '完成')] };
  failDb = null;
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); }
  fs.rmSync(stateDir, { recursive: true, force: true });
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

await check('① 第一次跑：舊的「已修」不觸發、待接單的工單觸發 1 件給總管', async () => {
  const r = await once();
  const jobs = inbox();
  assert(r.code === 0, `結束碼 ${r.code}：${r.err}`);
  assert(jobs.length === 1 && jobs[0].role === '總管' && jobs[0].kind === '跑完整一輪' && jobs[0].from === '外部 AI' && jobs[0].pageId === 'e1', '工作不對：' + JSON.stringify(jobs));
});
await check('② 沒變化再跑 0 件（工單同一筆不重排）', async () => {
  await once();
  const r = await once();
  assert(inbox().length === 1 && /沒有新工作/.test(r.out), '重複排了：' + JSON.stringify(inbox()));
});
await check('②b 叫過總管還是待接單：超過時間再叫一次，沒超過不叫', async () => {
  await once();
  await once({ NOTION_REDISPATCH_MIN: '30' });
  assert(inbox().length === 1, '還沒超過時間就重叫：' + JSON.stringify(inbox()));
  const r = await once({ NOTION_REDISPATCH_MIN: '0' });
  const jobs = inbox();
  assert(r.code === 0 && jobs.length === 2 && jobs[1].pageId === 'e1', '超過時間沒重叫：' + JSON.stringify(jobs));
});
await check('③ 狀態變化分給對的角色（含分頁第二頁）', async () => {
  await once();
  db.bug[1] = bug('b2', '已修');
  db.bug[2] = bug('b3', '已核對');
  db.card[0] = card('c1', '已回答', '文件員');
  db.card[1] = card('c2', '已回答');
  db.env.push(ev('e3', '待接單', '已更版'));
  const r = await once();
  const got = inbox().slice(1).map((j) => `${j.pageId}:${j.role}:${j.kind}`).sort();
  const want = ['b2:缺陷員:跑重現測試', 'b3:缺陷員:寫重現測試', 'c1:文件員:照答案繼續', 'c2:總管:照答案繼續', 'e3:總管:已更版'].sort();
  assert(r.code === 0 && JSON.stringify(got) === JSON.stringify(want), '分派不對：' + JSON.stringify(got));
});
await check('④ 一張表查詢 500：其他表照常、結束碼非 0，修好後下次補抓', async () => {
  await once();
  db.bug[1] = bug('b2', '已修');
  db.card[0] = card('c1', '已回答', '文件員');
  failDb = 'bug';
  const r = await once();
  assert(r.code === 1 && /Bug Tracker/.test(r.err), `失敗沒回報：${r.code} ${r.err}`);
  assert(inbox().some((j) => j.pageId === 'c1') && !inbox().some((j) => j.pageId === 'b2'), '其他表沒照常：' + JSON.stringify(inbox()));
  failDb = null;
  const r2 = await once();
  assert(r2.code === 0 && inbox().filter((j) => j.pageId === 'b2').length === 1, '修好後沒補抓到：' + JSON.stringify(inbox()));
});
await check('⑤ --wake：有新工作叫一次、AI_JOBS_FILE 正確；沒新工作不叫', async () => {
  const log = path.join(stateDir, 'wake.log');
  const cmd = `"${process.execPath}" -e "require('fs').appendFileSync(process.argv[1], require('fs').readFileSync(process.env.AI_JOBS_FILE,'utf8')+'\\n---\\n')" "${log}"`;
  await once({ AI_WAKE_CMD: cmd }, ['--wake']);
  await once({ AI_WAKE_CMD: cmd }, ['--wake']);
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('---').filter((s) => s.trim()) : [];
  assert(calls.length === 1, `叫醒 ${calls.length} 次`);
  const jobs = JSON.parse(calls[0]);
  assert(jobs.length === 1 && jobs[0].pageId === 'e1' && jobs[0].role === '總管', '工作清單不對：' + calls[0]);
  const noCmd = await once({ AI_WAKE_CMD: '' }, ['--wake']);
  assert(noCmd.code === 0, '沒設 AI_WAKE_CMD 不該失敗');
});
await check('⑥ 收件匣、狀態檔沒有金鑰；程式沒有寫 Notion', async () => {
  await once();
  db.bug[1] = bug('b2', '已修');
  await once();
  for (const f of fs.readdirSync(stateDir)) assert(!fs.readFileSync(path.join(stateDir, f), 'utf8').includes('test-token'), `${f} 含金鑰`);
  // 假 Notion 只接受 query，其他方法回 404/405；有寫入的話上面幾題的結束碼就會非 0
});

server.close();
for (const [s, n, e] of results) console.log(`${s} ${n}${e ? `\n     ${e}` : ''}`);
const fail = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - fail}/${results.length} PASS`);
process.exit(fail ? 1 : 0);
