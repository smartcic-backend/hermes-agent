// script_card_runner 的單元測試（契約_長步驟改腳本卡.md A1～A2）：假 hermes（node 腳本），不碰真看板。
//   node scripts/script_card_runner.test.mjs
// 測：flow-run 種類存在、claim TTL 照種類（比時間上限長）、沒進度就砍（含孫程序）、超過時間上限就砍、被砍的卡 block 寫原因。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const check = (name, ok) => { console.log(`${ok ? '✅' : '❌'} ${name}`); ok ? pass++ : fail++; };

const { LIMITS } = await import('./script_card_runner.mjs');
check('flow-run 上限 180 分、15 分沒進度就砍', LIMITS['flow-run']?.maxMin === 180 && LIMITS['flow-run']?.stallMin === 15);
check('其他種類預設 60 分', LIMITS.default.maxMin === 60);

const fk = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-'));
const fakeHermes = path.join(fk, 'hermes.mjs');
fs.writeFileSync(fakeHermes, `import fs from 'node:fs';
const D = process.env.FAKE_DIR, a = process.argv.slice(2);
fs.appendFileSync(D + '/calls.log', a.join(' ').replace(/\\n/g, ' ') + '\\n');
if (a[1] === 'list') console.log(fs.readFileSync(D + '/cards.json', 'utf8'));
`);
const env = { ...process.env, HERMES_BIN: fakeHermes, FAKE_DIR: fk, SCRIPT_CARD_TEST: '1', QA_STATE_ROOT: fk };
const calls = () => (fs.existsSync(path.join(fk, 'calls.log')) ? fs.readFileSync(path.join(fk, 'calls.log'), 'utf8') : '');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const cards = (list) => fs.writeFileSync(path.join(fk, 'cards.json'), JSON.stringify(list));
const runOne = (id, extra = {}) => {
  const t = Date.now();
  const r = spawnSync(process.execPath, ['scripts/script_card_runner.mjs', `--card=${id}`], { windowsHide: true, cwd: ROOT, env: { ...env, ...extra }, encoding: 'utf8', timeout: 60_000 });
  return { ...r, sec: (Date.now() - t) / 1000 };
};

// 1. 沒進度（一直印同一行）：stallMin 0.05 分＝3 秒 → 約 3～13 秒內砍掉，孫程序也死、卡 block 寫原因
cards([{ id: 't_stall', status: 'ready', assignee: null, title: '業務流程員：回歸', body: '腳本卡：selftest-stall｜角色：業務流程員' }]);
const s = runOne('t_stall', { SCRIPT_CARD_STALL_MIN: '0.05', SCRIPT_CARD_MAX_MIN: '1' });
const gpid = Number(fs.readFileSync(path.join(fk, 'grandchild.pid'), 'utf8'));
await new Promise((r) => setTimeout(r, 1500));
check(`沒進度 → ${s.sec.toFixed(0)} 秒被砍（< 20）`, s.sec < 20);
check(`孫程序 ${gpid} 一起被砍（不留孤兒）`, !alive(gpid));
check('卡 block、原因寫「沒有進度」，沒有 complete', /block t_stall .*沒有進度/.test(calls()) && !/complete t_stall/.test(calls()));
check('claim TTL＝預設上限 60 分＋10 分＝4200 秒', /claim t_stall --ttl 4200/.test(calls()));

// 2. 一直有新的一行、但超過時間上限（0.1 分＝6 秒）
cards([{ id: 't_long', status: 'ready', assignee: null, title: '業務流程員：回歸', body: '腳本卡：selftest-long｜角色：業務流程員' }]);
const l = runOne('t_long', { SCRIPT_CARD_STALL_MIN: '1', SCRIPT_CARD_MAX_MIN: '0.1' });
check(`超過時間上限 → ${l.sec.toFixed(0)} 秒被砍（< 12）`, l.sec < 12);
check('卡 block、原因寫「超過時間上限」', /block t_long .*超過時間上限/.test(calls()));

// 3. flow-run 卡：--once 用 flow-run 的 TTL（180 分＋10 分＝11400 秒）claim（子程序會去跑 run-flow-card，讀不到卡就結束，不影響）
cards([{ id: 't_flow', status: 'ready', assignee: null, title: '業務流程員：回歸', body: '腳本卡：flow-run｜角色：業務流程員\n（測試：卡片內沒有測試路徑）' }]);
spawnSync(process.execPath, ['scripts/script_card_runner.mjs', '--once'], { windowsHide: true, cwd: ROOT, env, encoding: 'utf8', timeout: 30_000 });
check('flow-run 卡被 --once 接走，claim TTL 11400 秒', /claim t_flow --ttl 11400/.test(calls()));

// 4. flow_impact 交棒（契約 E2）：有變化 → 開 AI 卡，下游卡接到 AI 卡後面；AI 卡內文指定比候選檔、不要 git diff
//    比對報告在暫存資料夾自己造一份（格式照 S22 工單的真報告），不依賴本機 reports/；假 hermes 不碰真看板
{
  const J = '41674f4b40428140af7ed78397493b51';
  const rdir = path.join(fk, 'reports', '2026-11-12', '更版比對');
  fs.mkdirSync(rdir, { recursive: true });
  fs.writeFileSync(path.join(rdir, 'IP回收申請.md'), `# 更版比對：IP回收申請（\`/assetsmanager/#/assetsManager/userIpRevoke/apply\`）

產生：2026-11-12 14:57:03　工單：${J}

## 整頁畫面（欄位、輸入框、按鈕、頁籤）

- 沒有變化

## 頁面物件（篩選欄位、頁籤、列按鈕、視窗）

- 視窗「編輯IP回收表單」欄位 多了「選擇回收IP」

現有：\`pom/models/IP回收申請.json\`；重產：\`pom\\候選\\2026-11-12\\models\\IP回收申請.json\`

## 交給誰

- 業務流程員：頁面物件有變化的，重產受影響的測試
`);
  const fh = path.join(fk, 'hermes_fi.mjs');
  fs.writeFileSync(fh, `import fs from 'node:fs';
const D = process.env.FAKE_DIR, a = process.argv.slice(2);
fs.appendFileSync(D + '/fi.log', JSON.stringify(a) + '\\n');
if (a[1] === 'show') console.log(JSON.stringify({ task: { body: '工單：${J}\\n腳本卡：flow-impact｜角色：業務流程員\\n要做什麼：重產受影響的測試', title: '【測】業務流程員：重產' }, children: ['t_down'] }));
else if (a[1] === 'create') console.log(JSON.stringify({ id: 't_a1b2' }));
`);
  const r = spawnSync(process.execPath, ['scripts/flow_impact_card.mjs', '--card=t_fi'], { windowsHide: true, cwd: ROOT, env: { ...env, HERMES_BIN: fh, QA_REPORTS_ROOT: path.join(fk, 'reports') }, encoding: 'utf8' });
  const log = fs.readFileSync(path.join(fk, 'fi.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const created = log.find((x) => x[1] === 'create');
  check('有變化 → 開 AI 卡（指派給 QA 的 profile qa）', !!created && created.includes('qa'));
  check('AI 卡內文寫明比候選檔、不要 git diff', !!created && /pom\/候選/.test(created[created.indexOf('--body') + 1]) && /不要用 git diff/.test(created[created.indexOf('--body') + 1]));
  check('下游 t_down 接到 AI 卡 t_a1b2 後面（link t_a1b2 t_down）', log.some((x) => x[1] === 'link' && x[2] === 't_a1b2' && x[3] === 't_down'));
  check(`summary 寫下游改成等 AI 卡、結束碼 0（${r.status}）`, r.status === 0 && /t_down 改成等 t_a1b2/.test(r.stdout));
}

// 5. round 卡 dry-run（契約 B）：有寫已重置 → 指令跟 測試資產管理.cmd 一樣；沒寫 → 不跑。--dry-run 不 claim、不交卡
for (const [id, bodyExtra, want, name] of [
  ['t_r1', '工單背景：.89 已重置，重測資產管理\n模組代碼：assetsmanager', /node scripts\/run_round\.mjs --explore-test --modules=assetsmanager --fresh/, '有寫已重置 → 印出 run_round 指令（-Fresh，不帶 -NoDocs）'],
  ['t_r2', '工單背景：重測資產管理\n模組代碼：assetsmanager', /沒做：工單沒寫「\.89 已重置」/, '沒寫已重置 → 不跑'],
]) {
  fs.writeFileSync(path.join(fk, 'cards.json'), JSON.stringify([{ id, status: 'ready', assignee: null, title: '探索員：完整一輪', body: `腳本卡：round｜角色：探索員\n${bodyExtra}` }]));
  const fh = path.join(fk, 'hermes_r.mjs');
  fs.writeFileSync(fh, `import fs from 'node:fs'; const D = process.env.FAKE_DIR, a = process.argv.slice(2);
fs.appendFileSync(D + '/r.log', a.slice(1, 3).join(' ') + '\\n');
if (a[1] === 'list') console.log(fs.readFileSync(D + '/cards.json', 'utf8'));
else if (a[1] === 'show') console.log(JSON.stringify({ task: JSON.parse(fs.readFileSync(D + '/cards.json', 'utf8'))[0] }));
`);
  const r = spawnSync(process.execPath, ['scripts/script_card_runner.mjs', `--card=${id}`, '--dry-run'], { windowsHide: true, cwd: ROOT, env: { ...env, HERMES_BIN: fh }, encoding: 'utf8', timeout: 30_000 });
  const log = fs.existsSync(path.join(fk, 'r.log')) ? fs.readFileSync(path.join(fk, 'r.log'), 'utf8') : '';
  check(name, want.test(r.stdout));
  check(`${id} dry-run 沒 claim、沒交卡`, !new RegExp(`(claim|complete|block) ${id}`).test(log));
}

try { fs.rmSync(fk, { recursive: true, force: true }); } catch { /* 子程序還開著檔就留著 */ }
console.log(`\n${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
