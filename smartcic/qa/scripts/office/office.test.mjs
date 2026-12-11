// office.mjs（12-03 從 plugin_api.py 搬來的邏輯）的驗證：node --test scripts/office/office.test.mjs
// 期望值照搬之前 plugin_api.py 的行為；不碰真的 Notion、看板、Hermes。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { recentRows, overlayLocal, writeImage, envCred, envTarget, putEnvFile, putEnv, webMode, ready } from './office.mjs';
import { qaProfileEnvPath } from '../lib/hermes_paths.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'office-'));

test('最近工單：通過／失敗加總、第一行 160 字、多行才有 detail、等人決定另列', () => {
  const rows = recentRows([
    { id: 'a', 工單: '重測X', 狀態: '完成', 結果: '通過 3、失敗 1\n細節', 進度: '固定流程（重測功能）', 模組: ['資產管理', 'IPAM'], 要做什麼: '其他', url: 'u', 建立: '1', 更新: '2' },
    { id: 'b', 工單: 'Y', 狀態: '等人決定', 結果: '', 模組: '系統設定' },
  ]);
  assert.deepEqual(rows[0], { id: 'a', flow: true, title: '重測X', url: 'u', status: '完成', kind: '其他', module: '資產管理、IPAM', pass: 3, fail: 1,
    result: '通過 3、失敗 1', created: '1', updated: '2', detail: '通過 3、失敗 1\n細節' });
  assert.equal(rows[1].module, '系統設定');
  assert.equal(rows[1].detail, '');
});

test('最近工單：本機 status.json 比較新而且狀態不同才蓋上去', () => {
  const rows = [{ id: 'a-b', status: '處理中', updated: '2026-12-03T10:00', result: '', detail: '' }, { id: 'c', status: '完成', updated: '2026-12-03T10:00' }];
  const st = { ab: { status: '完成', at: '2026-12-03T10:05', result: '通過 2\n第二行' }, c: { status: '完成', at: '2026-12-03T11:00' } };
  const out = overlayLocal(rows, (id) => st[id] || {});
  assert.equal(out[0].status, '完成');
  assert.equal(out[0].result, '通過 2');
  assert.equal(out[0].detail, '通過 2\n第二行');
  assert.equal(out[1], rows[1]); // 狀態一樣不動
});

test('貼圖：只收 PNG／JPG、5MB 內，回 id；內容不對回錯', () => {
  const d = tmp();
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]).toString('base64');
  const r = writeImage({ name: 'a.png', b64: `data:image/png;base64,${png}` }, d);
  assert.match(r.id, /^[0-9a-f]{16}\.png$/);
  assert.ok(fs.existsSync(path.join(d, r.id)));
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 1]).toString('base64');
  assert.match(writeImage({ name: 'a.png', b64: jpg }, d).id, /\.jpg$/); // 內容是 JPG 就存 jpg
  assert.deepEqual(writeImage({ name: 'a.gif', b64: Buffer.from('GIF89a').toString('base64') }, d), { error: '只收 PNG／JPG' });
  assert.deepEqual(writeImage({ b64: '@@@' }, d), { error: '圖片內容不對' });
  assert.deepEqual(writeImage({ b64: '' }, d), { error: '圖片要小於 5MB' });
});

test('帳密：讀只回有沒有密碼；改要有帳號、不能換行、有鎖不改、密碼留空不改', () => {
  const env = { TEST_USERNAME: 'u1', TEST_PASSWORD: 'secret' };
  assert.deepEqual(envCred({}, { env }), { user: 'u1', hasPassword: true });
  const put = [];
  const deps = { env, locked: () => false, putEnv: (p) => put.push(p) };
  assert.deepEqual(envCred({ user: ' ', password: 'x' }, deps), { error: '帳號不能空白' });
  assert.deepEqual(envCred({ user: 'a\nb' }, deps), { error: '帳密不能有換行' });
  assert.deepEqual(envCred({ user: 'u2' }, { ...deps, locked: () => true }), { error: '有測試拿著環境鎖在跑，跑完再改' });
  assert.deepEqual(envCred({ user: 'u2' }, deps), { user: 'u2', hasPassword: true });
  assert.deepEqual(envCred({ user: 'u3', password: 'p3' }, deps), { user: 'u3', hasPassword: true });
  assert.deepEqual(put, [{ TEST_USERNAME: 'u2' }, { TEST_USERNAME: 'u3', TEST_PASSWORD: 'p3' }]);
  assert.ok(!JSON.stringify(envCred({}, { env })).includes('secret'));
});

test('受測系統網址：補 http:// 和結尾 /、格式不對回錯、有鎖不改', () => {
  const put = [];
  const deps = { env: { TEST_BASE_URL: 'http://10.11.233.89/' }, locked: () => false, putEnv: (p) => put.push(p) };
  assert.deepEqual(envTarget({}, deps), { url: 'http://10.11.233.89/' });
  assert.deepEqual(envTarget({ url: '10.11.233.90' }, deps), { url: 'http://10.11.233.90/' });
  assert.match(envTarget({ url: 'http://a b/' }, deps).error, /網址格式不對/);
  assert.match(envTarget({ url: '10.0.0.1' }, { ...deps, locked: () => true }).error, /環境鎖/);
  assert.deepEqual(put, [{ TEST_BASE_URL: 'http://10.11.233.90/' }]);
});

test('開跑前檢查：連不上、登入失敗擋住；種子被改過只提醒；只選別的模組不查資產管理種子', async () => {
  const env = { TEST_BASE_URL: 'http://aut/', TEST_USERNAME: 'admin', TEST_PASSWORD: 'x' };
  const res = (ok, body) => ({ ok, status: ok ? 200 : 500, json: async () => body });
  const seedCalls = [];
  const mk = (over = {}) => ({ env, fetch: async (u) => (u.endsWith('/login') ? res(true) : res(true, { access_token: 't' })), run: (s) => { seedCalls.push(s); return { code: 0 }; }, ...over });

  assert.match((await ready({}, { env: {} })).blockers[0].what, /還沒設受測系統網址/);
  const down = await ready({}, mk({ fetch: async () => { throw new Error('逾時'); } }));
  assert.equal(down.ok, false);
  assert.match(down.blockers[0].what, /http:\/\/aut 沒有回應（逾時）/);
  const noLogin = await ready({}, mk({ fetch: async (u) => (u.endsWith('/login') ? res(true) : res(true, {})) }));
  assert.equal(noLogin.ok, false);
  assert.match(noLogin.blockers[0].what, /用帳號 admin 登入 http:\/\/aut 失敗/);

  assert.deepEqual(await ready({ modules: '資產管理' }, mk()), { ok: true, blockers: [], notes: [] });
  const drift = await ready({ modules: '資產管理|弱點管理' }, mk({ run: () => ({ code: 1 }) }));
  assert.equal(drift.ok, true);
  assert.match(drift.notes[0], /資產管理的種子資料被改過.*自動補回/);
  assert.match((await ready({}, mk({ run: () => ({ code: 2 }) }))).notes[0], /還沒有資產管理的種子資料/);

  seedCalls.length = 0;
  await ready({ modules: '弱點管理' }, mk());
  assert.deepEqual(seedCalls, []);
});

test('寫 .env：改既有那行、保留其他行、沒有就加在最後', () => {
  const f = path.join(tmp(), 'sub', '.env');
  putEnvFile(f, { A: '1' });
  fs.appendFileSync(f, '# 註解\nexport B=old\nC=keep\n');
  putEnvFile(f, { B: 'new', A: '2', D: '4' });
  assert.equal(fs.readFileSync(f, 'utf8'), 'A=2\n# 註解\nB=new\nC=keep\nD=4\n');
  if (process.platform !== 'win32') assert.equal(fs.statSync(f).mode & 0o777, 0o600);
});

test('qa profile 的 .env：Linux 在 HERMES_HOME/profiles/qa；已經是 profile 資料夾就直接用；Windows 不用', () => {
  assert.equal(qaProfileEnvPath({ HERMES_HOME: '/opt/data' }, 'linux'), '/opt/data/profiles/qa/.env');
  assert.equal(qaProfileEnvPath({ HERMES_HOME: '/opt/data/profiles/qa' }, 'linux'), '/opt/data/profiles/qa/.env');
  assert.equal(qaProfileEnvPath({ HERMES_HOME: '/opt/data', QA_PROFILE: 'qa2' }, 'linux'), '/opt/data/profiles/qa2/.env');
  assert.equal(qaProfileEnvPath({ HERMES_HOME: 'C:\\x' }, 'win32'), null);
});

test('寫機密：Linux 叫 hermes -p qa config set；hermes 叫不到就直接寫 profile 的 .env', () => {
  const home = tmp().replace(/\\/g, '/');
  putEnv({ TEST_USERNAME: 'z' }, { env: { HERMES_HOME: home }, platform: 'linux', hermes: path.join(home, '沒有這支hermes') });
  assert.equal(fs.readFileSync(path.join(home, 'profiles', 'qa', '.env'), 'utf8'), 'TEST_USERNAME=z\n');
});

test('網頁版判斷看 QA_OPEN_MODE', () => {
  assert.equal(webMode({ QA_OPEN_MODE: 'web' }), true);
  assert.equal(webMode({ QA_OPEN_MODE: ' WEB ' }), true);
  assert.equal(webMode({}), false);
});
