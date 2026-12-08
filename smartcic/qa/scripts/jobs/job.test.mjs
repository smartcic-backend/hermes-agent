// job.mjs 的輸出格式驗證：node --test scripts/jobs/job.test.mjs
// 起一個假的 Notion API，不碰真的 Notion。檢查 list／show／open／update 加 --json 時，
// 每一筆都符合 scripts/jobs/job_schema.mjs —— job.mjs 被十幾支程式 spawn、直接讀欄位，格式一改這裡先紅。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkJob, jobFromStdout } from './job_schema.mjs';

import { ROOT } from '../lib/paths.mjs';
const SCRIPT = path.join(ROOT, 'scripts', 'jobs', 'job.mjs');

const pages = [];
let seq = 0;
const hexId = (n) => `0000000000004000a000${String(n).padStart(12, '0')}`; // 32 碼
const uuid = (h) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
const withPlain = (props) => Object.fromEntries(Object.entries(props).map(([k, v]) => [k,
  v.title ? { title: v.title.map((t) => ({ ...t, plain_text: t.text.content })) }
    : v.rich_text ? { rich_text: v.rich_text.map((t) => ({ ...t, plain_text: t.text.content })) } : v]));
const newPage = (props) => {
  const h = hexId(++seq);
  // 網址標題段帶數字（真的 Notion 會這樣，11-13 踩過）：呼叫端不能再從網址抓 id
  const page = { id: uuid(h), url: `https://www.notion.so/35-${h}`, created_time: '2026-12-01T00:00:00.000Z', last_edited_time: '2026-12-01T00:00:00.000Z', properties: withPlain(props) };
  pages.push(page);
  return page;
};

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const json = body ? JSON.parse(body) : {};
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== 'Bearer test-token') return send(401, { message: 'unauthorized' });
    if (req.method === 'POST' && /\/v1\/databases\/[^/]+\/query$/.test(req.url)) {
      const want = json.filter?.status?.equals;
      return send(200, { results: pages.filter((p) => !want || p.properties['狀態']?.status?.name === want), has_more: false });
    }
    if (req.method === 'POST' && req.url === '/v1/pages') return send(200, newPage(json.properties));
    const m = req.url.match(/^\/v1\/pages\/([0-9a-f]{32})$/);
    const page = m && pages.find((p) => p.id.replace(/-/g, '') === m[1]);
    if (!page) return send(404, { message: 'not found' });
    if (req.method === 'GET') return send(200, page);
    if (req.method === 'PATCH') { Object.assign(page.properties, withPlain(json.properties)); return send(200, page); }
    return send(400, { message: `假 Notion 不認得 ${req.method} ${req.url}` });
  });
});

let env;
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  // QA_QUEUE=direct：job.mjs 會先讀 server.env（QA_QUEUE=kanban），不寫死的話測試卡會開到真的 qa 看板（12-08 踩過）
  env = { ...process.env, QA_QUEUE: 'direct', NOTION_TOKEN: 'test-token', NOTION_API_BASE: `http://127.0.0.1:${server.address().port}`, JOB_DB: 'job-db', NOTION_RETRY_MS: '1' };
  // 一張欄位幾乎都空的工單：空欄位也要是正確型別（空字串、空陣列、null），不能缺
  newPage({ 工單: { title: [{ type: 'text', text: { content: '空白工單' } }] } });
});
after(() => server.close());

const job = (...args) => new Promise((resolve) => {
  const p = spawn(process.execPath, [SCRIPT, ...args], { env, windowsHide: true });
  let out = '', err = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (err += d));
  p.on('close', (code) => resolve({ code, out, err }));
});

let opened;
test('open --json：印一筆符合格式的工單，id 是 32 碼 hex（不會黏到網址標題段的數字）', async () => {
  const r = await job('open', '--title=格式測試', '--kind=其他', '--module=資產管理,IPAM', '--page=資產清單', '--background=背景說明', '--by=job.test', '--json');
  assert.equal(r.code, 0, r.err);
  opened = jobFromStdout(r.out);
  assert.equal(opened.id, hexId(2));
  assert.deepEqual(opened.模組, ['資產管理', 'IPAM']);
  assert.equal(opened.狀態, '待接單');
});

test('show --json：跟 open 拿到的是同一張、格式一樣', async () => {
  const r = await job('show', `--id=${opened.id}`, '--json');
  assert.equal(r.code, 0, r.err);
  assert.equal(jobFromStdout(r.out).工單, '格式測試');
});

test('update --json：回改完的那張，格式一樣', async () => {
  const r = await job('update', `--id=${opened.url}`, '--status=處理中', '--eta=5', '--progress=跑到一半', '--json');
  assert.equal(r.code, 0, r.err);
  const j = jobFromStdout(r.out);
  assert.equal(j.狀態, '處理中');
  assert.equal(j.還要幾分鐘, 5);
});

// 12-08：固定流程（batch2 探索幾頁／測試整個模組／跑一輪、update_doc）開跑時寫 --owner=固定流程，
// 允許清單沒跟上 → run_job 一開跑就丟錯，看板卡要等認領過期（15 分鐘）才被收回
test('update --owner=固定流程：固定流程開跑時寫的負責員工要收', async () => {
  const r = await job('update', `--id=${opened.url}`, '--status=處理中', '--owner=固定流程', '--json');
  assert.equal(r.code, 0, r.err);
});

test('list --json：陣列，每一筆都符合格式（含欄位全空的那張）', async () => {
  const r = await job('list', '--status=all', '--json');
  assert.equal(r.code, 0, r.err);
  const rows = JSON.parse(r.out);
  assert.equal(rows.length, 2);
  for (const row of rows) assert.deepEqual(checkJob(row), [], row.工單);
});

test('不加 --json 還是給人看的文字（AI 照 SKILL 文件手動下指令用）', async () => {
  const r = await job('show', `--id=${opened.id}`);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /^格式測試［處理中］/);
});

test('jobFromStdout：不是 JSON、少欄位、多欄位都丟錯', () => {
  assert.throws(() => jobFromStdout('工單［待接單］'), /不是 JSON/);
  assert.throws(() => jobFromStdout(JSON.stringify({ id: hexId(1) })), /少了 url/);
  const ok = JSON.parse(JSON.stringify(opened));
  assert.throws(() => jobFromStdout(JSON.stringify({ ...ok, 新欄位: 'x' })), /沒登記的欄位/);
  assert.throws(() => jobFromStdout(JSON.stringify({ ...ok, 模組: '資產管理' })), /模組 應該是 string\[\]/);
});
