// 環境鎖的驗證（契約 專案管理/契約_環境鎖.md 第 7 點）：node scripts/env_lock.test.mjs
// 用暫存鎖檔、不碰受測系統、不碰真的鎖。全部 PASS 才算過。
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LOCK = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'envlock-')), 'env-lock.json');
const env = { ...process.env, ENV_LOCK_FILE: LOCK, ENV_LOCK_POLL_MS: '200' };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'env_lock.mjs');
const ME = String(process.pid); // 測試程序本身活著，用來當「持有者還在」

function run(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [SCRIPT, ...args], { windowsHide: true, env });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => resolve({ code, token: out.trim().split('\n').pop(), err }));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lockToken = () => JSON.parse(fs.readFileSync(LOCK, 'utf8')).token;
const reset = () => fs.rmSync(LOCK, { force: true });
const modFile = (k) => LOCK.replace(/\.json$/, `.${k}.json`);
const resetAll = () => fs.readdirSync(path.dirname(LOCK)).forEach((f) => fs.rmSync(path.join(path.dirname(LOCK), f), { force: true }));
const deadPid = () => Number(spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { windowsHide: true }).stdout.toString().trim());
const fake = (o) => fs.writeFileSync(LOCK, JSON.stringify({ owner: 'ghost', host: os.hostname(), purpose: 'old', since: new Date().toISOString(), token: 'old', ...o }));
const sleepers = [1, 2, 3, 4].map(() => spawn(process.execPath, ["-e", "setTimeout(()=>{}, 600000)"], { windowsHide: true }));
const LIVE = sleepers.map((s) => String(s.pid));
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();

const cases = {
  async '① 沒人用時拿得到'() {
    reset();
    const a = await run(['acquire', '--purpose=t1', `--pid=${ME}`]);
    return a.code === 0 && a.token === lockToken();
  },
  async '② A 持有時 B 等待，A 放掉後 B 拿到'() {
    reset();
    const a = await run(['acquire', '--purpose=A', `--pid=${ME}`]);
    let bDone = null;
    const b = run(['acquire', '--purpose=B', `--pid=${process.ppid}`, '--wait-min=1']).then((r) => (bDone = r));
    await sleep(1200);
    const waited = bDone === null;
    await run(['release', `--token=${a.token}`]);
    const r = await b;
    return waited && r.code === 0 && r.token === lockToken() && /排隊等待/.test(r.err);
  },
  async '③ 同時 4 人搶空的鎖（各自不同的活程序），只有一個拿到'() {
    reset();
    const rs = await Promise.all(LIVE.map((p, i) => run(['acquire', `--purpose=d${i}`, `--pid=${p}`, '--wait-min=0.03'])));
    const won = rs.filter((r) => r.code === 0);
    return won.length === 1 && rs.filter((r) => r.code === 2).length === 3 && won[0].token === lockToken();
  },
  async '④ token 不對放不掉；沒有鎖時 release 回 0'() {
    reset();
    const none = await run(['release', '--token=x']);
    const a = await run(['acquire', '--purpose=t4', `--pid=${ME}`]);
    const r = await run(['release', '--token=wrong']);
    return none.code === 0 && r.code === 3 && lockToken() === a.token;
  },
  async '⑤ 同主機、持有程序已結束的殘留鎖會被接手'() {
    reset();
    fake({ pid: deadPid() });
    const r = await run(['acquire', '--purpose=t5', `--pid=${ME}`, '--wait-min=0.05']);
    return r.code === 0 && /接手殘留/.test(r.err) && lockToken() === r.token;
  },
  async '⑥ 等超過時限會失敗退出'() {
    reset();
    const a = await run(['acquire', '--purpose=t6', `--pid=${ME}`]);
    const r = await run(['acquire', '--purpose=late', `--pid=${process.ppid}`, '--wait-min=0.02']);
    return r.code === 2 && lockToken() === a.token;
  },
  async '⑦ 同主機、持有程序活著、超過 6 小時：不接手'() {
    reset();
    fake({ pid: process.pid, since: hoursAgo(8) });
    const r = await run(['acquire', '--purpose=t7', `--pid=${process.ppid}`, '--wait-min=0.02']);
    return r.code === 2 && lockToken() === 'old';
  },
  async '⑧ 不同主機：未滿 6 小時等待，超過 6 小時接手'() {
    reset();
    fake({ host: 'other-host', pid: 1, since: hoursAgo(1) });
    const waitR = await run(['acquire', '--purpose=t8a', `--pid=${ME}`, '--wait-min=0.02']);
    const kept = lockToken() === 'old';
    fake({ host: 'other-host', pid: 1, since: hoursAgo(7) });
    const takeR = await run(['acquire', '--purpose=t8b', `--pid=${ME}`, '--wait-min=0.05']);
    return waitR.code === 2 && kept && takeR.code === 0 && lockToken() === takeR.token;
  },
  async '⑨ 多人同時判定同一個殘留鎖，只有一個拿到'() {
    reset();
    fake({ pid: deadPid() });
    const rs = await Promise.all(LIVE.map((p, i) => run(['acquire', `--purpose=s${i}`, `--pid=${p}`, '--wait-min=0.03'])));
    const won = rs.filter((r) => r.code === 0);
    return won.length === 1 && won[0].token === lockToken() && !fs.readdirSync(path.dirname(LOCK)).some((f) => f.includes('.stale-'));
  },
  async '⑩ 剛建好、內容是空的鎖檔不接手；損壞超過 1 分鐘才接手'() {
    reset();
    fs.writeFileSync(LOCK, '');
    const fresh = await run(['acquire', '--purpose=t10a', `--pid=${ME}`, '--wait-min=0.02']);
    const kept = fs.readFileSync(LOCK, 'utf8') === '';
    const old = new Date(Date.now() - 5 * 60e3);
    fs.utimesSync(LOCK, old, old);
    const r = await run(['acquire', '--purpose=t10b', `--pid=${ME}`, '--wait-min=0.05']);
    return fresh.code === 2 && kept && r.code === 0 && lockToken() === r.token;
  },
  async '⑪ 同一個殼上一輪留下的鎖（PID 相同）直接接手'() {
    reset();
    fake({ pid: process.pid });
    const r = await run(['acquire', '--purpose=t11', `--pid=${process.pid}`, '--wait-min=0.05']);
    return r.code === 0 && /同一個殼/.test(r.err) && lockToken() === r.token;
  },
  async '⑫ 鎖被接手後，用舊 token release 回 3、不刪新鎖'() {
    reset();
    fake({ pid: deadPid(), token: 'mine-old' });
    const b = await run(['acquire', '--purpose=t12', `--pid=${ME}`, '--wait-min=0.05']);
    const r = await run(['release', '--token=mine-old']);
    return b.code === 0 && r.code === 3 && lockToken() === b.token;
  },
  async '⑬ 沒帶 --pid 會報錯，不建鎖'() {
    reset();
    const r = await run(['acquire', '--purpose=t13']);
    return r.code === 1 && !fs.existsSync(LOCK);
  },
  async '⑮ 不同模組可以同時拿；同模組第二個要等；release 只放自己那個模組'() {
    resetAll();
    const a = await run(['acquire', '--purpose=m1', `--pid=${ME}`, '--scope=vms']);
    const b = await run(['acquire', '--purpose=m2', `--pid=${LIVE[0]}`, '--scope=fwaudit']);
    const c = await run(['acquire', '--purpose=m3', `--pid=${LIVE[1]}`, '--scope=vms', '--wait-min=0.02']);
    const r = await run(['release', `--token=${a.token}`]);
    return a.code === 0 && b.code === 0 && c.code === 2 && r.code === 0 && !fs.existsSync(modFile('vms')) && fs.existsSync(modFile('fwaudit'));
  },
  async '⑮b 模組代碼打錯（assets）→ 不拿鎖、結束碼 2、說不認得（11-12 自測S23）'() {
    resetAll();
    const a = await run(['acquire', '--purpose=typo', `--pid=${ME}`, '--scope=assets']);
    return a.code === 2 && /不認得的模組代碼「assets」/.test(a.err) && !fs.existsSync(modFile('assets'));
  },
  async '⑯ IPAM 固網／行網算同一把'() {
    resetAll();
    const a = await run(['acquire', '--purpose=f', `--pid=${ME}`, '--scope=ipamFixed']);
    const b = await run(['acquire', '--purpose=m', `--pid=${LIVE[0]}`, '--scope=ipamMobile', '--wait-min=0.02']);
    return a.code === 0 && b.code === 2;
  },
  async '⑰ 有模組鎖時整台要等，等太久放棄且不留下整台鎖檔'() {
    resetAll();
    await run(['acquire', '--purpose=m', `--pid=${ME}`, '--scope=vms']);
    const w = await run(['acquire', '--purpose=whole', `--pid=${LIVE[0]}`, '--wait-min=0.02']);
    return w.code === 2 && !fs.existsSync(LOCK);
  },
  async '⑱ 整台在等模組鎖放掉時，新的模組鎖要讓；模組鎖放掉後整台拿到'() {
    resetAll();
    const m = await run(['acquire', '--purpose=m', `--pid=${ME}`, '--scope=vms']);
    let wDone = null;
    const w = run(['acquire', '--purpose=whole', `--pid=${LIVE[0]}`, '--wait-min=1']).then((r) => (wDone = r));
    await sleep(800);
    const late = await run(['acquire', '--purpose=late', `--pid=${LIVE[1]}`, '--scope=fwaudit', '--wait-min=0.02']);
    const waited = wDone === null;
    await run(['release', `--token=${m.token}`]);
    const r = await w;
    return late.code === 2 && waited && r.code === 0 && r.token === lockToken() && !fs.existsSync(modFile('fwaudit'));
  },
  async '⑲ 整台跟模組同時搶，不會兩邊都拿到'() {
    let ok = true;
    for (let i = 0; i < 5; i++) {
      resetAll();
      const [w, m] = await Promise.all([
        run(['acquire', '--purpose=whole', `--pid=${LIVE[0]}`, '--wait-min=0.02']),
        run(['acquire', '--purpose=m', `--pid=${LIVE[1]}`, '--scope=vms', '--wait-min=0.02']),
      ]);
      if (w.code === 0 && m.code === 0) ok = false;
      if (w.code !== 0 && m.code !== 0) ok = false; // 兩邊都讓也不對（模組會讓整台，整台拿得到）
    }
    return ok;
  },
  async '⑳ 模組鎖持有程序已結束會被接手；整台看到殘留模組鎖會清掉'() {
    resetAll();
    fs.writeFileSync(modFile('vms'), JSON.stringify({ owner: 'ghost', host: os.hostname(), pid: deadPid(), scope: 'vms', purpose: 'old', since: new Date().toISOString(), token: 'vms~old' }));
    const w = await run(['acquire', '--purpose=whole', `--pid=${ME}`, '--wait-min=0.05']);
    return w.code === 0 && !fs.existsSync(modFile('vms'));
  },
  async '㉑ status --json：整台＋模組鎖、殘留有標原因'() {
    resetAll();
    fake({ pid: Number(ME) });
    fs.writeFileSync(modFile('vms'), JSON.stringify({ owner: 'ghost', host: os.hostname(), pid: deadPid(), scope: 'vms', purpose: 'old', since: new Date().toISOString(), token: 'vms~old' }));
    const r = spawnSync(process.execPath, [SCRIPT, 'status', '--json'], { env, encoding: 'utf8', windowsHide: true });
    const j = JSON.parse(r.stdout.trim());
    const whole = j.locks.find((l) => l.scope === '整台'), vms = j.locks.find((l) => l.scope === 'vms');
    return r.status === 0 && j.locks.length === 2 && whole.stale === null && /已結束/.test(vms.stale);
  },
  async '㉒ clear-stale：只清殘留（死掉的、損壞超過 1 分鐘、別台超過 6 小時），活著的、剛建的損壞檔不碰'() {
    resetAll();
    fake({ pid: Number(ME) }); // 活著
    const mod = (k, o) => fs.writeFileSync(modFile(k), JSON.stringify({ owner: 'ghost', host: os.hostname(), scope: k, purpose: 'old', since: new Date().toISOString(), token: `${k}~old`, ...o }));
    mod('vms', { pid: deadPid() });
    mod('gcb', { host: 'other-host', pid: 1, since: hoursAgo(7) });
    mod('ras', { host: 'other-host', pid: 1, since: hoursAgo(1) }); // 別台、才 1 小時：不能確定死活，留著
    fs.writeFileSync(modFile('fw'), '');
    const old = new Date(Date.now() - 120e3); fs.writeFileSync(modFile('syscodes'), '{壞'); fs.utimesSync(modFile('syscodes'), old, old);
    const r = spawnSync(process.execPath, [SCRIPT, 'clear-stale'], { env, encoding: 'utf8', windowsHide: true });
    const j = JSON.parse(r.stdout.trim());
    const left = fs.readdirSync(path.dirname(LOCK)).sort();
    resetAll(); // 留下的模組鎖會讓後面只清整台鎖的案例等不到
    return r.status === 0
      && JSON.stringify(j.cleared.map((x) => x.scope).sort()) === JSON.stringify(['gcb', 'syscodes', 'vms'])
      && JSON.stringify(j.kept.map((x) => x.scope).sort()) === JSON.stringify(['fw', 'ras', '整台'])
      && JSON.stringify(left) === JSON.stringify(['env-lock.fw.json', 'env-lock.json', 'env-lock.ras.json']);
  },
  // ⑭（run_round.ps1 的 Invoke-Locked）12-01 搬到 scripts/run_round.test.mjs「真的環境鎖」：ps1 改成轉送 Node 版
};

let pass = 0;
for (const [name, fn] of Object.entries(cases)) {
  let ok = false;
  try { ok = await fn(); } catch (e) { console.log(`  例外：${e.message}`); }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (ok) pass++;
}
resetAll();
sleepers.forEach((s) => s.kill());
console.log(`\n${pass}/${Object.keys(cases).length} PASS`);
process.exitCode = pass === Object.keys(cases).length ? 0 : 1;
