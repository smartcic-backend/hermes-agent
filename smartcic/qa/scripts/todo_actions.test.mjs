// todo_actions.mjs 的驗證：node --test scripts/todo_actions.test.mjs
// 起一個假的 Notion（問題卡、工單、Bug Tracker 三張表），不碰真的 Notion、不碰受測系統。
// 沒測：job --do=retry 遇到固定流程工單（會叫 scripts/flow/start.mjs 真的跑流程）。
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'todo_actions.mjs');
const rt = (s) => [{ type: 'text', text: { content: s }, plain_text: s }];
const hex = (n) => String(n).padStart(32, '0');
const STATUS_OPTS = ['匯入匯出', '待倒資料重測', '待核對', '待問前端', '已核對', '待發 issue', '待問開發', '已問開發', '結案'];

let pages; // id → { db, properties }
let patches;
function reset() {
  patches = [];
  pages = new Map([
    // 問題卡
    [hex(1), { db: 'qc-db', properties: { 編號: { unique_id: { number: 7 } }, 狀態: { status: { name: '等回覆' } }, 問誰: { select: { name: '使用者' } }, 模組: { select: { name: '資產管理' } }, 頁面: { rich_text: rt('IP配發申請') }, 問題: { rich_text: rt('可以結案嗎？') }, 選項: { rich_text: rt('可以結案\n再觀察一輪') } } }],
    [hex(2), { db: 'qc-db', properties: { 編號: { unique_id: { number: 8 } }, 狀態: { status: { name: '等回覆' } }, 問誰: { select: { name: '開發' } }, 問題: { rich_text: rt('問開發的') } } }],
    // 缺陷
    [hex(11), { db: 'bug-db', properties: { 名稱: { title: rt('資產管理_IP配發申請_機房被切掉') }, 模組: { select: { name: '資產管理' } }, 頁面: { rich_text: rt('IP配發申請') }, 類型: { multi_select: [{ name: '功能邏輯' }] }, 狀態: { multi_select: [{ name: '匯入匯出' }, { name: '待核對' }] }, 核對結果: { rich_text: rt('重現步驟…') } } }],
    [hex(12), { db: 'bug-db', properties: { 名稱: { title: rt('已核對的') }, 狀態: { multi_select: [{ name: '已核對' }] } } }],
    [hex(13), { db: 'bug-db', properties: { 名稱: { title: rt('資產管理_網段管理_已發的') }, 模組: { select: { name: '資產管理' } }, 狀態: { multi_select: [{ name: '已發 issue' }] }, 下一步: { rich_text: rt('已發 https://github.com/o/r/issues/42 等修') } } }],
    [hex(14), { db: 'bug-db', properties: { 名稱: { title: rt('等腳本發的') }, 狀態: { multi_select: [{ name: '待發 issue' }] } } }],
    // 工單
    [hex(21), { db: 'job-db', properties: { 工單: { title: rt('重測資產管理') }, 狀態: { status: { name: '等人決定' } }, 進度: { rich_text: rt('人工派工') }, 結果: { rich_text: rt('有 1 張卡卡住\n第二行') } } }],
    [hex(22), { db: 'job-db', properties: { 工單: { title: rt('跑完了') }, 狀態: { status: { name: '完成' } } } }],
  ]);
}

function match(props, f) {
  if (!f) return true;
  if (f.and) return f.and.every((x) => match(props, x));
  if (f.or) return f.or.some((x) => match(props, x));
  const p = props[f.property];
  if (f.status) return p?.status?.name === f.status.equals;
  if (f.select) return p?.select?.name === f.select.equals;
  if (f.multi_select) return (p?.multi_select || []).some((x) => x.name === f.multi_select.contains);
  if (f.unique_id) return p?.unique_id?.number === f.unique_id.equals;
  throw new Error('假 Notion 不認得這種篩選：' + JSON.stringify(f));
}
const pageOut = (id) => ({ id, url: `https://notion.test/${id}`, properties: pages.get(id).properties });
function withPlain(props) {
  const out = {};
  for (const [k, v] of Object.entries(props)) {
    if (v.rich_text) out[k] = { rich_text: v.rich_text.map((t) => ({ ...t, plain_text: t.text.content })) };
    else out[k] = v;
  }
  return out;
}

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = body ? JSON.parse(body) : {};
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== 'Bearer test-token') return send(401, { message: 'unauthorized' });
    let m;
    if (req.method === 'POST' && (m = req.url.match(/^\/v1\/databases\/([^/]+)\/query$/))) {
      const all = [...pages.keys()].filter((id) => pages.get(id).db === m[1] && match(pages.get(id).properties, json.filter));
      const start = Number(json.start_cursor || 0);
      const size = json.page_size && json.page_size < 100 ? json.page_size : 1; // 要 100 筆的（會翻頁）一頁只給 1 筆，順便驗分頁
      return send(200, { results: all.slice(start, start + size).map(pageOut), has_more: start + size < all.length, next_cursor: String(start + size) });
    }
    if (req.method === 'GET' && (m = req.url.match(/^\/v1\/blocks\/([0-9a-f]+)\/children/))) {
      if (!pages.has(m[1])) return send(404, { message: 'no page' });
      return send(200, { results: [
        { type: 'heading_2', heading_2: { rich_text: rt('重現步驟') } },
        { type: 'numbered_list_item', numbered_list_item: { rich_text: rt('打開機房地點管理') } },
        { type: 'image', image: { type: 'file', file: { url: 'https://img.test/1.png' } } },
      ] });
    }
    if (req.method === 'GET' && req.url === '/v1/databases/bug-db') {
      return send(200, { properties: { 狀態: { multi_select: { options: STATUS_OPTS.map((name) => ({ name })) } } } });
    }
    if ((m = req.url.match(/^\/v1\/pages\/([0-9a-f-]+)$/))) {
      const id = m[1].replace(/-/g, '');
      if (!pages.has(id)) return send(404, { message: 'no page' });
      if (req.method === 'GET') return send(200, pageOut(id));
      if (req.method === 'PATCH') {
        patches.push({ id, properties: json.properties });
        Object.assign(pages.get(id).properties, withPlain(json.properties));
        return send(200, pageOut(id));
      }
    }
    send(404, { message: 'no route ' + req.method + ' ' + req.url });
  });
});

let env;
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  // 看板追蹤（issue_watch.mjs 存的）：hex(13) 對到自己開的 #42、看板 Done、還沒重測；hex(15) 對到 #43、已重測過
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'todo-'));
  fs.mkdirSync(path.join(state, 'state'));
  const it = (n, id, board, 重測方式 = '') => ({ number: n, url: `https://github.com/o/r/issues/${n}`, state: 'OPEN', board, boardSince: '2026-11-20T00:00:00Z', bug: { id, url: `https://notion.test/${id}`, 標題: `缺陷${n}`, 模組: '資產管理', 頁面: '網段管理', 重測方式 } });
  fs.writeFileSync(path.join(state, 'state', 'issue_watch.json'), JSON.stringify({ updated: '2026-11-24T00:00:00Z', me: 'me', items: [it(43, hex(15), 'Done', 'tests/_agents_trial/_缺陷重現/匯入問題重現.spec.ts'), it(42, hex(13), 'Done')] }));
  fs.writeFileSync(path.join(state, 'state', 'issue_retest.json'), JSON.stringify({ [hex(15)]: { at: '2026-11-23T00:00:00Z', verdict: '已修好' } }));
  env = { ...process.env, QA_STATE_ROOT: state, NOTION_TOKEN: 'test-token', NOTION_API_BASE: `http://127.0.0.1:${server.address().port}`, QUESTION_CARD_DB: 'qc-db', JOB_DB: 'job-db', BUG_TRACKER_DB: 'bug-db', NOTION_RETRY_MS: '10' };
});
after(() => server.close());
beforeEach(reset);

function run(...args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { windowsHide: true, env, cwd: ROOT });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, json: JSON.parse(out.trim().split('\n').pop()) }));
  });
}

test('list：只列問使用者的等回覆卡、待核對缺陷、等人決定工單', async () => {
  const { code, json } = await run('list');
  assert.equal(code, 0);
  assert.deepEqual(json.questions.map((q) => q.id), ['QC-7']);
  assert.deepEqual(json.questions[0].選項, ['可以結案', '再觀察一輪']);
  assert.deepEqual(json.bugs.map((b) => b.id), [hex(11)]);
  assert.equal(json.bugs[0].標題, '資產管理_IP配發申請_機房被切掉');
  assert.deepEqual(json.jobs.map((j) => j.id), [hex(21)]);
  assert.equal(json.jobs[0].結果, '有 1 張卡卡住');
  assert.equal(json.jobs[0].固定流程, false);
  assert.ok(json.checkTo.includes('結案'));
});

test('list：追蹤中＝待發 issue（Notion）＋自己開的 issue（看板追蹤檔），帶看板欄位、重測結果', async () => {
  const { json } = await run('list');
  const t = Object.fromEntries(json.tracked.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(t).sort(), [hex(13), hex(14), hex(15)]);
  assert.equal(t[hex(14)].狀態, '待發 issue');
  assert.equal(t[hex(13)].狀態, '已發 issue');
  assert.equal(t[hex(13)].issue, 'https://github.com/o/r/issues/42');
  assert.equal(t[hex(13)].board, 'Done');
  assert.equal(t[hex(13)].needRetest, true);
  assert.equal(t[hex(13)].canRetest, false, '沒有重現測試');
  assert.equal(t[hex(15)].needRetest, false, '變 Done 之後重測過');
  assert.equal(t[hex(15)].retest.verdict, '已修好');
  assert.equal(t[hex(15)].canRetest, true);
  assert.equal(json.needRetest, 1);
  assert.equal(json.watchAt, '2026-11-24T00:00:00Z');
  assert.equal(typeof json.issueEnabled, 'boolean');
});

test('bug：全文、內文、圖、issue 連結', async () => {
  const { code, json } = await run('bug', `--id=${hex(11)}`);
  assert.equal(code, 0, JSON.stringify(json));
  assert.equal(json.核對結果, '重現步驟…');
  assert.match(json.內文, /【重現步驟】\n・打開機房地點管理/);
  assert.deepEqual(json.圖片, ['https://img.test/1.png']);
  assert.equal((await run('bug', `--id=${hex(13)}`)).json.issue, 'https://github.com/o/r/issues/42');
  assert.equal((await run('bug', `--id=${hex(99)}`)).code, 3);
});

test('answer：改已回答、答案帶備註', async () => {
  const { code, json } = await run('answer', '--id=QC-7', '--choice=可以結案', '--note=11-13 看過');
  assert.equal(code, 0, JSON.stringify(json));
  const p = pages.get(hex(1)).properties;
  assert.equal(p.狀態.status.name, '已回答');
  assert.equal(p.答案.rich_text[0].plain_text, '可以結案；11-13 看過');
});

test('answer：id 格式不對 → 2', async () => {
  const { code } = await run('answer', '--id=7', '--choice=x');
  assert.equal(code, 2);
});

test('check-bug：拿掉待核對、加新狀態、其他標籤保留', async () => {
  const { code, json } = await run('check-bug', `--id=https://notion.test/x-${hex(11)}`, '--to=已核對');
  assert.equal(code, 0, JSON.stringify(json));
  assert.deepEqual(pages.get(hex(11)).properties.狀態.multi_select.map((x) => x.name), ['匯入匯出', '已核對']);
});

test('check-bug：不是待核對 → 4、不寫', async () => {
  const { code } = await run('check-bug', `--id=${hex(12)}`, '--to=結案');
  assert.equal(code, 4);
  assert.equal(patches.length, 0);
});

test('check-bug：--to 不在清單 → 2', async () => {
  const { code } = await run('check-bug', `--id=${hex(11)}`, '--to=不是缺陷');
  assert.equal(code, 2);
});

test('check-bug：Notion 選項被改名（schema 沒有）→ 4、不寫', async () => {
  const i = STATUS_OPTS.indexOf('待問前端');
  STATUS_OPTS.splice(i, 1);
  try {
    const { code } = await run('check-bug', `--id=${hex(11)}`, '--to=待問前端');
    assert.equal(code, 4);
    assert.equal(patches.length, 0);
  } finally { STATUS_OPTS.splice(i, 0, '待問前端'); }
});

test('job drop：改退回、結果補一行', async () => {
  const { code, json } = await run('job', `--id=${hex(21)}`, '--do=drop');
  assert.equal(code, 0, JSON.stringify(json));
  const p = pages.get(hex(21)).properties;
  assert.equal(p.狀態.status.name, '退回');
  assert.equal(p.結果.rich_text[0].plain_text, '有 1 張卡卡住\n第二行\n人決定不做');
});

test('job chief（舊，總管停用）：跟 retry 一樣改待接單', async () => {
  const { code } = await run('job', `--id=${hex(21)}`, '--do=chief');
  assert.equal(code, 0);
  const p = pages.get(hex(21)).properties;
  assert.equal(p.狀態.status.name, '待接單');
  assert.equal(p.進度.rich_text[0].plain_text, '人要求重做，等重新派工');
});

test('job retry（不是固定流程）：改待接單', async () => {
  const { code, json } = await run('job', `--id=${hex(21)}`, '--do=retry');
  assert.equal(code, 0);
  assert.match(json.how, /待接單/);
});

test('job：不是等人決定 → 4、不寫', async () => {
  const { code } = await run('job', `--id=${hex(22)}`, '--do=drop');
  assert.equal(code, 4);
  assert.equal(patches.length, 0);
});

test('job：找不到工單 → 3', async () => {
  const { code } = await run('job', `--id=${hex(99)}`, '--do=drop');
  assert.equal(code, 3);
});
