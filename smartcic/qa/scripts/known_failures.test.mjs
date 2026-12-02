// 已知失敗比對的驗證：node scripts/known_failures.test.mjs
// 假 Notion API＋暫存資料夾，不碰真的 Notion、不動 repo 的 state/。全部 PASS 才算過。
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorSig, failureKey, judgeRetest, retestPath } from './known_failures.mjs';
import { cardOutcome } from './script_card_runner.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) fails++; };

// 1. 失敗特徵：同一個缺陷（id、時間不同）特徵相同；500、逾時特徵不同
const p16a = 'Error: 停用的 PGW＋APN 不應配得出去：[{"id":53,"created_at":"2026-11-11T18:49:18.41+08:00"}]';
const p16b = 'Error: 停用的 PGW＋APN 不應配得出去：[{"id":71,"created_at":"2026-11-12T02:10:00.00+08:00"}]';
const e500 = 'Error: expect(received).toBe(expected)\n\nExpected: 201\nReceived: 500';
const tout = 'Test timeout of 240000ms exceeded.';
check('同一缺陷不同資料 → 特徵相同', errorSig(p16a) === errorSig(p16b));
check('500 → 特徵不同', errorSig(p16a) !== errorSig(e500));
check('逾時 → 特徵不同', errorSig(p16a) !== errorSig(tout));
// 11-12 Critic：第一行帶 JSON 時，後面的 Expected／Received 不能被丟掉
const withJson = (code) => `Error: 建配發應成功：{"id":5,"msg":"x"}\n\nexpect(received).toBe(expected)\n\nExpected: 201\nReceived: ${code}`;
check('(a) 訊息含 JSON：Received 500 vs 400 → 特徵不同', errorSig(withJson(500)) !== errorSig(withJson(400)));
// P16 真實訊息（test-results/card_t_5e73a61e_*、card_t_0cf27918_* 兩次，id／時間不同）
const p16real = (id, t) => `Error: 停用的 PGW＋APN 不應配得出去：[{"id":${id},"status":"done","created_at":"${t}"}]\n\n\x1b[2mexpect(\x1b[22m\x1b[31mreceived\x1b[39m\x1b[2m).\x1b[22mtoBeGreaterThanOrEqual\x1b[2m(\x1b[22m\x1b[32mexpected\x1b[39m\x1b[2m)\x1b[22m\n\nExpected: >= \x1b[32m400\x1b[39m\nReceived:    \x1b[31m201\x1b[39m`;
const P16_SIG = 'Error: 停用的 PGW＋APN 不應配得出去： expect(received).toBeGreaterThanOrEqual(expected) Expected: >= 400 Received: 201';
check('(b) P16 真實訊息新舊兩次 → 特徵相同', errorSig(p16real(43, '2026-11-11T18:32:57.608269+08:00')) === errorSig(p16real(57, '2026-11-11T19:01:55.344050+08:00')));
// 只比固定字串，不讀真的 state/known_failures.json（11-12 監督：自測 S9 暫改特徵時這項會假失敗）
check('(b) P16 特徵＝預期的固定字串', errorSig(p16real(43, '2026-11-11T18:32:57.608269+08:00')) === P16_SIG);
// (c) retest：有頁面名卻對不到 → 這輪沒測到、交缺陷員；對得到 → 只看那幾項
const many = [{ title: '系統設定 › 登入(出)紀錄（列表欄名）：不該有「流灠」', status: 'expected' }, { title: '資產管理 › 機房：不該有錯字', status: 'unexpected' }];
const miss = judgeRetest(many, '登出紀錄改名');
check('(c) 有頁面名卻對不到 → 這輪沒測到、unmatched', miss.result === '這輪沒測到' && miss.unmatched && !miss.failed.length);
const hit = judgeRetest(many, '登入(出)紀錄');
check('(c) 對得到 → 只看那頁（別頁的失敗不算）', hit.result === '已修好' && !hit.unmatched && hit.mine.length === 1);
check('(c) 沒寫頁面名 → 看整支', judgeRetest(many, '').result === '還在');
const single = [{ title: 'P12 固網配發 → 跨行網查得到', status: 'expected' }, { title: 'P13 回收後查不到', status: 'expected' }];
const s4 = judgeRetest(single, '跨固網行網');
check('(c) 單一用途的檔、標題不含頁名 → 看整支（S4）', s4.result === '已修好' && !s4.unmatched && s4.all.ran === 2);
check('(c) 一檔多頁對不到 → unmatched、整支數字照實', miss.all.ran === 2 && miss.all.failed === 1);
// (e) test.fail() 已知缺陷測試要反過來判（11-13：以前缺陷還在判已修好、修好判還在、壞成別樣也判還在）
const kd = (last, err, status) => [{ title: 'X', expectedStatus: 'failed', status, last, err }];
const e1 = judgeRetest(kd('failed', 'Error: 送出不應該失敗\nexpect(received).toEqual(expected)', 'expected'), '');
check('(e) 已知缺陷、斷言不符（照原樣重現）→ 還在、reproduced、不交缺陷員', e1.result === '還在' && e1.reproduced.length === 1 && !e1.failed.length);
const e2 = judgeRetest(kd('passed', '', 'unexpected'), '');
check('(e) 已知缺陷、Expected to fail but passed → 已修好', e2.result === '已修好' && !e2.failed.length && !e2.reproduced.length);
const e3 = judgeRetest(kd('timedOut', 'Error: locator.click: Test timeout of 300000ms exceeded.', 'unexpected'), '');
check('(e) 已知缺陷、逾時（沒走到斷言）→ 交缺陷員', e3.failed.length === 1 && !e3.reproduced.length);
const e4 = judgeRetest(kd('failed', 'Error: locator.click: Timeout 30000ms exceeded.', 'expected'), '');
check('(e) 已知缺陷、照預期失敗但是定位器錯（test.fail 吃掉）→ 交缺陷員、不算重現', e4.failed.length === 1 && !e4.reproduced.length);
// (d) 腳本卡結束碼非 0 → block、不 complete
check('(d) 腳本卡結束碼 0 → complete', cardOutcome(0) === 'complete');
check('(d) 腳本卡結束碼 1／2／逾時(null) → block', [1, 2, null].every((c) => cardOutcome(c) === 'block'));
check('failureKey 去掉檔案行號、留檔名', failureKey('- P16 停用：要被擋（_agents_trial/_api/IPAM/02_行網.api.spec.ts:16）') === 'P16 停用：要被擋｜02_行網.api.spec.ts');

// 2. bug_verify：--if-open 遇到已修＝結束碼 4、不寫；沒修＝寫、並從交接檔記下特徵
let status = ['已修'];
let patched = 0;
let lastPatch = null;
let retestText = '手動：打開 系統設定 › 登入(出)紀錄，欄名應該是「瀏覽器版本」';
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    if (req.method === 'PATCH') { patched++; lastPatch = JSON.parse(body); }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ url: 'https://notion/x', properties: { 名稱: { type: 'title', title: [{ plain_text: '假缺陷' }] }, 狀態: { type: 'multi_select', multi_select: status.map((name) => ({ name })) }, 重測方式: { type: 'rich_text', rich_text: [{ plain_text: retestText }] } } }));
  });
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kf-'));
fs.mkdirSync(path.join(tmp, 'state', 'defect_handoff'), { recursive: true });
const line = '- P16 停用：要被擋（_agents_trial/_api/IPAM/02_行網.api.spec.ts:16）';
fs.writeFileSync(path.join(tmp, 'state', 'defect_handoff', 't_x.json.done'), JSON.stringify({ failed: [line], failedSig: [errorSig(p16a)] }));
const bv = (args) => new Promise((resolve) => {
  // 用非同步 spawn：假 Notion 在同一個程序，spawnSync 會卡住事件迴圈
  import('node:child_process').then(({ spawn }) => {
    const c = spawn(process.execPath, [path.join(ROOT, 'scripts', 'bug_verify.mjs'), '--id=3ff74f4b4042819d8318c5d00bc3ec63', ...args, '--result=還在'],
      { windowsHide: true, cwd: tmp, env: { ...process.env, NOTION_TOKEN: 'fake', NOTION_API_BASE: base, QA_STATE_ROOT: tmp } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => resolve({ code, out }));
  });
});
// 11-12 使用者決定：回歸直接重開——狀態拿掉已修／結案、加待核對（其他標籤保留），最後驗證＝還在，下一步前面加「回歸：日期 測試又失敗」
const ms = (p) => (p?.properties?.['狀態']?.multi_select || []).map((x) => x.name);
const nx = (p) => p?.properties?.['下一步']?.rich_text?.[0]?.text?.content || '';
status = ['已修', '擋api'];
let r = await bv(['--if-open', `--failed=${line}`]);
check('已修又失敗 → 結束碼 4（回歸）、寫了 Notion', r.code === 4 && patched === 1);
check('回歸重開：狀態＝擋api＋待核對（已修拿掉、其他保留）', JSON.stringify(ms(lastPatch)) === JSON.stringify(['擋api', '待核對']));
check('回歸重開：最後驗證＝還在', lastPatch?.properties?.['最後驗證結果']?.select?.name === '還在');
check('回歸重開：下一步寫「回歸：日期 測試又失敗」', /^回歸：\d{4}-\d{2}-\d{2} P16 停用：要被擋｜02_行網\.api\.spec\.ts又失敗$/.test(nx(lastPatch)));
check('回歸重開：印「已重開」', r.out.includes('回歸→已重開'));
// 11-12 自測S10：「結案」也要回 4（以前 fetch 後直接 process.exit，Windows 上崩成 127）；連跑 3 次都要 4
status = ['結案'];
for (let i = 1; i <= 3; i++) {
  r = await bv(['--if-open']);
  check(`結案又失敗 → 結束碼 4、重開成待核對（第 ${i} 次）`, r.code === 4 && r.out.includes('回歸→已重開') && patched === 1 + i && JSON.stringify(ms(lastPatch)) === '["待核對"]');
}
check('沒給測試行 → 下一步寫「重測又失敗」', /重測又失敗$/.test(nx(lastPatch)));
// 不是「還在」的回寫遇到已修 → 不寫、結束碼 4（例：已修好不需要重開）
status = ['已修'];
const before = patched;
r = await bv(['--if-open', '--result=已修好']);
check('已修好＋已修 → 不寫、結束碼 4', r.code === 4 && patched === before && r.out.includes('又失敗＝回歸'));
status = [];
patched = 0;
r = await bv(['--if-open', `--test=${line}`]);
check('沒修 → 寫 Notion、結束碼 0、不動狀態', r.code === 0 && patched === 1 && !lastPatch.properties['狀態']);
check('印出真標題', r.out.includes('「假缺陷」'));
const known = JSON.parse(fs.readFileSync(path.join(tmp, 'state', 'known_failures.json'), 'utf8'));
check('從交接檔記下失敗特徵', known[failureKey(line)]?.sig === errorSig(p16a));
// 3. --retest：測試路徑接在前面、保留人寫的原文；再跑一次不會疊兩個路徑
const rt = (p) => p?.properties?.['重測方式']?.rich_text?.[0]?.text?.content;
r = await bv(['--retest=tests/_agents_trial/_缺陷重現/錯字_issue驗證.spec.ts']);
check('--retest 保留手動原文', rt(lastPatch) === `tests/_agents_trial/_缺陷重現/錯字_issue驗證.spec.ts｜${retestText}`);
retestText = rt(lastPatch);
r = await bv(['--retest=tests/_agents_trial/_缺陷重現/錯字_issue驗證.spec.ts']);
check('--retest 重跑不疊路徑', rt(lastPatch) === retestText);
// 4. retest_card 抓測試路徑：真實背景格式（S4 notion_watch／selftest）
const P = 'tests/_agents_trial/_api/IPAM/03_跨固網行網.api.spec.ts';
check('重測路徑後接「。跑完回寫」', retestPath(`頁面名稱：跨固網行網；重測方式：${P}。跑完回寫 Notion：node.exe scripts/bug_verify.mjs --id=x`) === P);
check('重測路徑後接「｜手動：」', retestPath(`重測方式：${P}｜手動：打開 系統設定 › 登入(出)紀錄`) === P);
check('重測路徑後接空白／分號', retestPath(`重測方式：${P}；頁面`) === P && retestPath(`重測方式：${P} 其他`) === P);
check('重測方式是手動 → 沒有路徑', retestPath('重測方式：手動：打開 系統設定') === undefined);
// 6. 腳本卡平行跑、job_closer 收尾不卡 5 秒迴圈：假 hermes（node 腳本），不碰真看板
const fk = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-'));
const fakeHermes = path.join(fk, 'hermes.mjs');
fs.writeFileSync(fakeHermes, `import fs from 'node:fs';
const D = process.env.FAKE_DIR, a = process.argv.slice(2);
fs.appendFileSync(D + '/calls.log', Date.now() + ' ' + a.slice(1, 3).join(' ') + '\\n');
if (a[1] === 'list') console.log(fs.existsSync(D + '/cards.json') ? fs.readFileSync(D + '/cards.json', 'utf8') : '[]');
else if (a[1] === 'show') console.log('{}');
else if (a[1] === 'create') console.log('t_fake');
`);
const fenv = { ...process.env, HERMES_BIN: fakeHermes, FAKE_DIR: fk, SCRIPT_CARD_TEST: '1', QA_STATE_ROOT: fk };
fs.writeFileSync(path.join(fk, 'cards.json'), JSON.stringify([
  { id: 't_ok', status: 'ready', assignee: null, title: '文件員：比對', body: '腳本卡：selftest-sleep｜角色：文件員\n結束碼：0' },
  { id: 't_bad', status: 'ready', assignee: null, title: '業務流程員：影響', body: '腳本卡：selftest-sleep｜角色：業務流程員\n結束碼：1' },
]));
const tRun = Date.now();
const once = spawnSync(process.execPath, ['scripts/script_card_runner.mjs', '--once'], { windowsHide: true, cwd: ROOT, env: fenv, encoding: 'utf8' });
const onceSec = (Date.now() - tRun) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calls = () => (fs.existsSync(path.join(fk, 'calls.log')) ? fs.readFileSync(path.join(fk, 'calls.log'), 'utf8') : '');
for (let i = 0; i < 40 && !(/assign t_ok/.test(calls()) && /assign t_bad/.test(calls())); i++) await sleep(500);
const starts = (fs.existsSync(path.join(fk, 'start.log')) ? fs.readFileSync(path.join(fk, 'start.log'), 'utf8') : '').trim().split('\n').map((l) => Number(l.split(' ')[1]));
check(`--once 不等子程序（${onceSec.toFixed(1)} 秒就回）`, once.status === 0 && onceSec < 6);
check(`兩張 ready 腳本卡同時開跑（開始時間差 ${starts.length === 2 ? Math.abs(starts[0] - starts[1]) : '?'} ms < 2000）`, starts.length === 2 && Math.abs(starts[0] - starts[1]) < 2000);
check('結束碼 0 → complete＋補指派；結束碼 1 → block、不 complete', /complete t_ok/.test(calls()) && /assign t_ok/.test(calls()) && /block t_bad/.test(calls()) && !/complete t_bad/.test(calls()));

// job_closer 常駐：收尾子程序睡 20 秒、interval 2 秒 → 不重入（只開 1 次）
fs.writeFileSync(path.join(fk, 'cards.json'), '[]');
fs.writeFileSync(path.join(fk, 'calls.log'), '');
const jc = spawn(process.execPath, ['scripts/job_closer.mjs', '--interval=2'], { windowsHide: true, cwd: ROOT, env: { ...fenv, JOB_CLOSER_FAKE_CLOSE_MS: '20000' }, stdio: 'ignore' });
await sleep(13000);
jc.kill();
const closes = (fs.existsSync(path.join(fk, 'close.log')) ? fs.readFileSync(path.join(fk, 'close.log'), 'utf8') : '').trim().split('\n').filter(Boolean).length;
check(`收尾慢（20 秒）時不重入：13 秒內收尾只開 ${closes} 次`, closes === 1);
try { fs.rmSync(fk, { recursive: true, force: true }); } catch { /* 子程序還開著檔就留著 */ }

server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `\n${fails} 項沒過` : '\n全部 PASS');
process.exit(fails ? 1 : 0);
