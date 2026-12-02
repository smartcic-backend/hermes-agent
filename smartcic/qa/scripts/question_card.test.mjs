// 問題卡的驗證（契約 專案管理/契約_問題卡.md 第 7 點）：node scripts/question_card.test.mjs
// 起一個假的 Notion API，不碰真的 Notion、不碰受測系統。全部 PASS 才算過。
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'question_card.mjs');

// ---- 假 Notion：只做問題卡用到的 query／建頁／改頁 ----
let pages = [];
let seq = 0;
let failWrites = false;
let failQueries = false;
let rateLimitNext = 0; // 接下來幾個請求回 429
let queries = 0;
const text = (p) => (p?.title || p?.rich_text || []).map((t) => t.text.content).join('');
function withPlain(props) {
  const out = {};
  for (const [k, v] of Object.entries(props)) {
    if (v.title) out[k] = { title: v.title.map((t) => ({ ...t, plain_text: t.text.content })) };
    else if (v.rich_text) out[k] = { rich_text: v.rich_text.map((t) => ({ ...t, plain_text: t.text.content })) };
    else out[k] = v;
  }
  return out;
}
function match(page, f) {
  if (!f) return true;
  if (f.and) return f.and.every((x) => match(page, x));
  const p = page.properties[f.property];
  if (f.rich_text) return text(p) === f.rich_text.equals;
  if (f.status) return p?.status?.name === f.status.equals;
  if (f.select) return p?.select?.name === f.select.equals;
  if (f.unique_id) return p?.unique_id?.number === f.unique_id.equals;
  throw new Error('假 Notion 不認得這種篩選：' + JSON.stringify(f));
}
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = body ? JSON.parse(body) : {};
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== 'Bearer test-token') return send(401, { message: 'unauthorized' });
    if (rateLimitNext > 0) { rateLimitNext--; res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '0' }); return res.end('{"message":"rate limited"}'); }
    if (req.method === 'POST' && /\/v1\/databases\/[^/]+\/query$/.test(req.url)) {
      queries++;
      if (failQueries) return send(500, { message: 'query boom' });
      // 一頁只回 2 筆，順便驗分頁
      const all = pages.filter((p) => match(p, json.filter));
      const start = Number(json.start_cursor || 0);
      return send(200, { results: all.slice(start, start + 2), has_more: start + 2 < all.length, next_cursor: String(start + 2) });
    }
    if (failWrites) return send(500, { message: 'boom' });
    if (req.method === 'POST' && req.url === '/v1/pages') {
      const id = `page-${++seq}`;
      const page = { id, url: `https://notion.test/${id}`, properties: { ...withPlain(json.properties), '編號': { unique_id: { prefix: 'QC', number: seq } } } };
      pages.push(page);
      return send(200, page);
    }
    const m = req.url.match(/^\/v1\/pages\/(.+)$/);
    if (req.method === 'PATCH' && m) {
      const page = pages.find((p) => p.id === m[1]);
      if (!page) return send(404, { message: 'no page' });
      Object.assign(page.properties, withPlain(json.properties));
      return send(200, page);
    }
    send(404, { message: 'no route ' + req.method + ' ' + req.url });
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const env = { ...process.env, NOTION_TOKEN: 'test-token', NOTION_API_BASE: `http://127.0.0.1:${server.address().port}`, QUESTION_CARD_DB: 'test-db', NOTION_RETRY_MS: '10' };

function run(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { windowsHide: true, env, cwd: ROOT });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, out: out.trim(), err: err.trim(), json: (() => { try { return JSON.parse(out); } catch { return null; } })() }));
  });
}
const base = ['--type=判斷', '--question=送出申請後畫面沒反應，是缺陷嗎？', '--why=API 回 500，畫面停在讀取', '--blocks=要不要開外部單',
  '--options=確認是缺陷|測試寫錯|待問開發', '--fallback=先標待核對，不開外部單', '--who=使用者', '--module=資產管理', '--page=IP配發申請'];
const open = (extra = []) => run(['open', ...base, ...extra, '--json']);

const results = [];
async function check(name, fn) {
  pages = []; seq = 0; failWrites = false; failQueries = false; rateLimitNext = 0; queries = 0;
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); }
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

await check('① 開一張卡，list 看得到且欄位齊全', async () => {
  const r = await open();
  assert(r.code === 0 && r.json?.created === true, `open 失敗：${r.code} ${r.err}`);
  const l = await run(['list', '--json']);
  const c = l.json?.[0];
  assert(l.json?.length === 1, `list 筆數 ${l.json?.length}`);
  assert(c.id === 'QC-1' && c.type === '判斷' && c.status === '等回覆' && c.who === '使用者' && c.module === '資產管理' && c.page === 'IP配發申請', '基本欄位不對：' + JSON.stringify(c));
  assert(c.why && c.blocks && c.fallback && c.options.length === 3 && c.options[0] === '確認是缺陷' && c.key, '說明欄位不齊：' + JSON.stringify(c));
});
await check('② 同一件事再開一次不新增、回傳舊卡', async () => {
  await open();
  const r = await run(['open', ...base.map((a) => a.startsWith('--question=') ? a.replace('--question=', '--question=  ') + '  ' : a), '--json']);
  assert(r.code === 0 && r.json?.created === false && r.json.card.id === 'QC-1', `應該回舊卡：${r.out} ${r.err}`);
  assert(pages.length === 1, `多開了卡：${pages.length}`);
});
await check('③ answer 後狀態變已回答、答案寫回', async () => {
  await open();
  const r = await run(['answer', '--id=QC-1', '--choice=確認是缺陷', '--note=後端', '--json']);
  assert(r.code === 0, `answer 失敗：${r.err}`);
  const l = await run(['list', '--status=已回答', '--json']);
  assert(l.json?.[0]?.answer === '確認是缺陷；後端', '答案沒寫回：' + l.out);
  assert(pages[0].properties['回答時間']?.date?.start, '沒寫回答時間');
});
await check('④ 已回答的卡，同一件事再開會新增（問題再發生）', async () => {
  await open();
  await run(['answer', '--id=QC-1', '--choice=測試寫錯']);
  const r = await open();
  assert(r.json?.created === true && r.json.card.id === 'QC-2', '應該開新卡：' + r.out);
});
await check('⑤ 缺必填欄位時拒絕開卡', async () => {
  for (const drop of ['--why=', '--fallback=', '--options=']) {
    const r = await run(['open', ...base.filter((a) => !a.startsWith(drop))]);
    assert(r.code === 2 && pages.length === 0, `少了 ${drop} 還開得成：${r.code}`);
  }
  const one = await run(['open', ...base.filter((a) => !a.startsWith('--options=')), '--options=只有一個']);
  assert(one.code === 2, '只有一個選項還開得成');
  const bad = await run(['open', ...base.filter((a) => !a.startsWith('--type=')), '--type=缺陷']);
  assert(bad.code === 2, '類型不在四類內還開得成');
});
await check('⑥ --who=開發 只列問開發的卡（含分頁）', async () => {
  const rest = base.filter((a) => !a.startsWith('--question=') && !a.startsWith('--who='));
  for (let i = 0; i < 3; i++) await run(['open', ...rest, `--question=開發題 ${i}`, '--who=開發']);
  await open();
  const l = await run(['list', '--who=開發', '--json']);
  assert(l.json?.length === 3 && l.json.every((c) => c.who === '開發'), '篩選或分頁不對：' + l.out);
});
await check('⑦ close 後不出現在預設 list', async () => {
  await open();
  const r = await run(['close', '--id=QC-1']);
  assert(r.code === 0, 'close 失敗：' + r.err);
  const l = await run(['list', '--json']);
  assert(l.json?.length === 0, '關掉的卡還在：' + l.out);
  const all = await run(['list', '--status=all', '--json']);
  assert(all.json?.[0]?.status === '不用了', '狀態不是不用了');
});
await check('⑧ Notion 寫入失敗時結束碼非 0、不會說開成功', async () => {
  failWrites = true;
  const r = await open();
  assert(r.code === 1 && !r.json && /500/.test(r.err), `寫入失敗沒被當成失敗：${r.code} ${r.out}`);
  const missing = await run(['answer', '--id=QC-9', '--choice=x']);
  assert(missing.code === 3, '找不到卡的結束碼應該是 3：' + missing.code);
});
await check('⑨ --key 查重：問題寫法不同但缺陷查重鍵相同，不重開', async () => {
  const k = '--key=資產管理|IP配發申請|POST /api/apply|500';
  await open([k]);
  const r = await run(['open', ...base.filter((a) => !a.startsWith('--question=')), '--question=換個說法問同一個缺陷', k, '--json']);
  assert(r.json?.created === false && pages.length === 1, '帶同一個 --key 還是重開了：' + r.out);
  const long = await open(['--question=' + '很長的問題'.repeat(600)]);
  assert(long.code === 0 && long.json.card.key.length === 16, '長問題的查重鍵應該是固定 16 碼：' + long.json?.card?.key?.length);
});
await check('⑩ 查重查詢失敗時不開卡', async () => {
  failQueries = true;
  const r = await open();
  assert(r.code === 1 && pages.length === 0, `查詢失敗還開了卡：${r.code} ${pages.length}`);
});
await check('⑪ 被限速（429）會重試，最後開成功', async () => {
  rateLimitNext = 2;
  const r = await open();
  assert(r.code === 0 && r.json?.created === true && pages.length === 1, `429 後沒重試成功：${r.code} ${r.err}`);
});
await check('⑫ 兩個程序同時開同一件事，最後只留一張等回覆', async () => {
  const rs = await Promise.all([open(), open(), open()]);
  assert(rs.every((r) => r.code === 0), '有程序失敗：' + rs.map((r) => r.err).join(' / '));
  const left = pages.filter((p) => p.properties['狀態'].status.name === '等回覆');
  assert(left.length === 1, `等回覆的卡有 ${left.length} 張`);
  assert(rs.every((r) => r.json.card.id === 'QC-' + left[0].properties['編號'].unique_id.number), '各程序回報的卡不是同一張');
});
await check('⑬ 參數沒寫「=值」當成沒填', async () => {
  const r = await run(['open', ...base.filter((a) => !a.startsWith('--why=')), '--why']);
  assert(r.code === 2 && pages.length === 0, `--why 沒給值還開得成：${r.code}`);
});

server.close();
for (const [s, n, e] of results) console.log(`${s} ${n}${e ? `\n     ${e}` : ''}`);
const fail = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - fail}/${results.length} PASS`);
process.exit(fail ? 1 : 0);
