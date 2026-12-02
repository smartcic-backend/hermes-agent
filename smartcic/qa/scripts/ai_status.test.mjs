// AI 即時進度的驗證（契約 專案管理/契約_AI即時進度.md 第 7 點）：node scripts/ai_status.test.mjs
// 狀態寫到暫存資料夾，不動真的 state/。全部 PASS 才算過。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATUS_JS = path.join(ROOT, 'scripts', 'ai_status.mjs');
const HEART_JS = path.join(ROOT, 'scripts', 'ai_heartbeat.mjs');
let dir;
const env = (extra = {}) => ({ ...process.env, AI_STATUS_DIR: dir, ...extra });
function run(script, args, { stdin, extra } = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [script, ...args], { windowsHide: true, env: env(extra), cwd: ROOT });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, out: out.trim(), err: err.trim() }));
    p.stdin.end(stdin ?? '');
  });
}
const st = (...a) => run(STATUS_JS, a);
const show = async (extra) => JSON.parse((await run(STATUS_JS, ['show', '--json'], { extra })).out);
const role = (rows, r) => rows.find((x) => x.role === r);
const beat = (obj) => run(HEART_JS, [], { stdin: typeof obj === 'string' ? obj : JSON.stringify(obj) });
const events = () => { try { return fs.readFileSync(path.join(dir, 'ai_events.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
async function check(name, fn) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai_status_'));
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name, e.message]); }
  fs.rmSync(dir, { recursive: true, force: true });
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

await check('① start → step → done 欄位正確，done 後閒置並留通知', async () => {
  assert((await st('start', '--role=業務流程員', '--task=寫 IP配發流程', '--total=5', '--eta=20')).code === 0, 'start 失敗');
  await st('step', '--role=業務流程員', '--n=3', '--name=跑第一次驗證');
  let r = role(await show(), '業務流程員');
  assert(r.state === '正在做' && r.task === '寫 IP配發流程' && r.step === 3 && r.total === 5 && r.stepName === '跑第一次驗證', '欄位不對：' + JSON.stringify(r));
  assert(r.etaMin >= 19 && r.etaMin <= 20, 'eta 不對：' + r.etaMin);
  await st('done', '--role=業務流程員', '--note=等你確認');
  r = role(await show(), '業務流程員');
  assert(r.state === '閒置' && r.lastDone?.task === '寫 IP配發流程', 'done 後不對：' + JSON.stringify(r));
  const ev = events();
  assert(ev.length === 1 && ev[0].type === '做完了' && ev[0].role === '業務流程員' && ev[0].text.includes('等你確認'), '通知不對：' + JSON.stringify(ev));
});
await check('② 沒給預估時用步驟平均推算剩餘時間', async () => {
  await st('start', '--role=探索員', '--task=探索資產管理', '--total=4');
  const s = JSON.parse(fs.readFileSync(path.join(dir, 'ai_status.json'), 'utf8'));
  s.roles['探索員'].startedAt = new Date(Date.now() - 10 * 60000).toISOString(); // 10 分鐘前開始
  fs.writeFileSync(path.join(dir, 'ai_status.json'), JSON.stringify(s));
  await st('step', '--role=探索員', '--n=2');
  const r = role(await show(), '探索員');
  assert(r.etaMin === 10, '2 步花 10 分鐘、剩 2 步應該約 10 分鐘：' + r.etaMin);
});
await check('③ hook 更新目前角色的最後動作；Bash 只記說明、檔案只記檔名', async () => {
  await st('start', '--role=文件員', '--task=寫帳號管理文件');
  await beat({ tool_name: 'Bash', tool_input: { command: 'curl -H "Authorization: Bearer secret-123" x', description: '查 Notion 狀態' } });
  let r = role(await show(), '文件員');
  assert(r.lastAction === '執行：查 Notion 狀態', '動作不對：' + r.lastAction);
  const raw = fs.readFileSync(path.join(dir, 'ai_activity.json'), 'utf8');
  assert(!raw.includes('secret-123') && !raw.includes('curl'), '記到指令原文了');
  await beat({ tool_name: 'Edit', tool_input: { file_path: 'C:\\x\\系統知識\\文件撰寫規範.md', old_string: 'pw=abc', new_string: 'y' } });
  r = role(await show(), '文件員');
  assert(r.lastAction === '改 文件撰寫規範.md' && !fs.readFileSync(path.join(dir, 'ai_activity.json'), 'utf8').includes('pw=abc'), '檔案動作不對：' + r.lastAction);
  assert(r.idleSec !== null && r.idleSec <= 2, 'idleSec 不對：' + r.idleSec);
});
await check('④ 超過門檻沒動作標可能卡住，有新動作就解除', async () => {
  await st('start', '--role=缺陷員', '--task=分類失敗');
  // 門檻 1.5 秒：要比啟動一次 node 久，不然剛打完心跳、show 啟動完就又超過了
  await sleep(1700);
  let r = role(await show({ AI_STUCK_MS: '1500' }), '缺陷員');
  assert(r.maybeStuck === true, '應該標可能卡住');
  await beat({ tool_name: 'Read', tool_input: { file_path: '/a/b.json' } });
  r = role(await show({ AI_STUCK_MS: '1500' }), '缺陷員');
  assert(r.maybeStuck === false, '有新動作應該解除');
  const idle = role(await show({ AI_STUCK_MS: '1500' }), '總管');
  assert(idle.maybeStuck === false, '閒置的角色不該標卡住');
});
await check('⑤ 角色不對結束碼 2；hook 收到壞資料或狀態檔壞掉不噴錯', async () => {
  const bad = await st('start', '--role=測試員', '--task=x');
  assert(bad.code === 2, '角色不對應該 2：' + bad.code);
  const noTask = await st('start', '--role=總管');
  assert(noTask.code === 2, '少 --task 應該 2');
  const g = await beat('這不是 JSON');
  assert(g.code === 0 && !g.err, 'hook 壞資料噴錯：' + g.err);
  fs.writeFileSync(path.join(dir, 'ai_status.json'), '{壞掉');
  const g2 = await beat({ tool_name: 'Read', tool_input: { file_path: 'x' } });
  assert(g2.code === 0 && !g2.err, '狀態檔壞掉 hook 噴錯');
  assert(role(await show(), '總管').lastAction === '讀 x', '狀態檔壞掉時應記在總管');
});
await check('⑥ ask 留通知、狀態是等你回覆', async () => {
  await st('start', '--role=業務流程員', '--task=寫 IP回收流程');
  await st('ask', '--role=業務流程員', '--for=QC-12 申請中能不能撤回');
  const r = role(await show(), '業務流程員');
  assert(r.state === '等你回覆' && r.waitingFor.includes('QC-12'), '狀態不對：' + JSON.stringify(r));
  const ev = events();
  assert(ev.length === 1 && ev[0].type === '等你回覆', '通知不對：' + JSON.stringify(ev));
});

const handoffs = async (...a) => JSON.parse((await st('handoffs', '--json', ...a)).out);
await check('⑦ handoff 記一筆交接（新的在前），不進鈴鐺；參數不對結束碼 2', async () => {
  assert((await st('handoff', '--from=探索員', '--to=缺陷員', '--say=IP 回收送出 500', '--ticket=W-231')).code === 0, 'handoff 失敗');
  await st('handoff', '--from=缺陷員', '--to=業務流程員', '--say=確認是缺陷，寫重現測試');
  const h = await handoffs();
  assert(h.length === 2 && h[0].from === '缺陷員' && h[1].type === '交接' && h[1].to === '缺陷員' && h[1].ticket === 'W-231', '紀錄不對：' + JSON.stringify(h));
  assert(events().length === 0, '交接不該進鈴鐺');
  assert((await handoffs('--limit=1')).length === 1, '--limit 沒作用');
  assert((await st('handoff', '--from=探索員', '--to=探索員', '--say=x')).code === 2, '交給自己應該 2');
  assert((await st('handoff', '--from=探索員', '--to=測試員', '--say=x')).code === 2, '角色不對應該 2');
  assert((await st('handoff', '--from=探索員', '--to=總管')).code === 2, '少 --say 應該 2');
});
await check('⑧ 臨時支援掛在原負責人底下，叫出／收回都留紀錄，代號重用', async () => {
  const a = await st('helper', '--role=探索員', '--task=IPAM 第 21-40 頁', '--ticket=W-231');
  assert(a.code === 0 && a.out === '臨時1', '代號不對：' + a.out);
  assert((await st('helper', '--role=缺陷員', '--task=讀 trace 分類')).out === '臨時2', '第二位應該臨時2');
  let r = role(await show(), '探索員');
  assert(r.helpers.length === 1 && r.helpers[0].id === '臨時1' && r.helpers[0].ticket === 'W-231', 'helpers 不對：' + JSON.stringify(r.helpers));
  assert(role(await show(), '總管').helpers.length === 0, '總管不該有臨時支援');
  assert((await st('helper-done', '--id=臨時1', '--note=20 頁探索完')).code === 0, 'helper-done 失敗');
  assert(role(await show(), '探索員').helpers.length === 0, '收回後還在');
  const h = await handoffs();
  assert(h[0].type === '收回臨時支援' && h[0].from === '臨時1' && h[0].to === '探索員' && h[0].text === '20 頁探索完', '收回紀錄不對：' + JSON.stringify(h[0]));
  assert(h.some((x) => x.type === '叫出臨時支援' && x.from === '總管' && x.under === '缺陷員'), '少叫出紀錄');
  assert((await st('helper', '--role=文件員', '--task=寫草稿')).out === '臨時1', '空出來的代號應該重用');
  assert((await st('helper-done', '--id=臨時9')).code === 2, '沒有這位應該 2');
});
await check('⑨ 臨時支援同時最多 3 位（可用 AI_HELPER_MAX 改），滿了結束碼 3', async () => {
  for (let i = 0; i < 3; i++) await st('helper', '--role=探索員', `--task=拆頁 ${i}`);
  const full = await st('helper', '--role=探索員', '--task=第四位');
  assert(full.code === 3 && full.err.includes('已滿'), '第四位應該 3：' + full.code);
  const two = await run(STATUS_JS, ['helper', '--role=探索員', '--task=x'], { extra: { AI_HELPER_MAX: '5' } });
  assert(two.code === 0 && two.out === '臨時4', '上限改 5 應該還能叫：' + two.out);
  assert((await st('done', '--role=探索員')).code === 0 && role(await show(), '探索員').helpers.length === 4, '原負責人 done 不該清掉臨時支援');
});

for (const [s, n, e] of results) console.log(`${s} ${n}${e ? `\n     ${e}` : ''}`);
const fail = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - fail}/${results.length} PASS`);
process.exit(fail ? 1 : 0);
