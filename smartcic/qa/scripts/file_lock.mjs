// 同一份專案目錄裡的互斥鎖（D3，12-01）：state/locks/<名稱>.lock，內容是持有程序的身分（scripts/proc_id.mjs）。
// 持有程序死了（含重開機、PID 被重用）就算殘留，下一個人直接接手；別台主機寫的不碰。
//   git        ：會動 git 的操作一次一個（拉 main、寫測試 commit＋push、輪次結果 commit）
//                —— 兩個同時做，pull --rebase --autostash 會把對方做到一半的改動收起來再放回、互相蓋掉
//   write-test ：寫測試的工單一次跑一張 —— 兩張同時跑，彼此新增的測試檔會被對方當成「AI 多改的檔」擋掉
// 跟 env_lock.mjs 不同：那把鎖的是受測系統（.89）的資料，這裡鎖的是本機這份專案目錄。
// QA_LOCK_DIR：單元測試換暫存資料夾。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { liveness, parsePid, pidRecord } from './proc_id.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirOf = () => process.env.QA_LOCK_DIR || path.join(ROOT, 'state', 'locks');
export const lockFile = (name) => path.join(dirOf(), `${name}.lock`);

/** 誰拿著（{ pid, host, … , since }）；沒有人或持有者已經死了回 null */
export function holder(name) {
  let text;
  try { text = fs.readFileSync(lockFile(name), 'utf8'); } catch { return null; }
  const rec = parsePid(text);
  if (!rec) {
    // 剛建好還沒寫內容：1 分鐘內當有人拿著
    try { return Date.now() - fs.statSync(lockFile(name)).mtimeMs < 60e3 ? { pid: 0, since: '' } : null; } catch { return null; }
  }
  return liveness(rec) === 'dead' ? null : rec;
}

/** 拿一次；拿到回放鎖的函式，拿不到回 null。pid：跟鎖同生同死的程序（預設自己） */
export function tryLock(name, { pid = process.pid, purpose = '' } = {}) {
  const f = lockFile(name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  for (let i = 0; i < 2; i++) {
    try {
      const fd = fs.openSync(f, 'wx');
      const me = { ...pidRecord(pid), purpose, since: new Date().toISOString() };
      fs.writeFileSync(fd, JSON.stringify(me));
      fs.closeSync(fd);
      return () => {
        try { const cur = parsePid(fs.readFileSync(f, 'utf8')); if (cur?.pid === me.pid && cur?.since === me.since) fs.rmSync(f, { force: true }); } catch { /* 已經沒了 */ }
      };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (holder(name)) return null;
      // 殘留：搬走再搶（同時只有一人搬得成功）
      const tmp = `${f}.stale-${process.pid}-${Date.now()}`;
      try { fs.renameSync(f, tmp); fs.rmSync(tmp, { force: true }); } catch { /* 別人先搬了 */ }
    }
  }
  return null;
}

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** 拿到鎖才做 fn（同步等，git 這種幾秒的事用）；等太久丟錯 */
export function withLockSync(name, fn, { waitMs = 5 * 60e3, pollMs = 500, purpose = '' } = {}) {
  const end = Date.now() + waitMs;
  let release;
  while (!(release = tryLock(name, { purpose }))) {
    if (Date.now() > end) { const h = holder(name); throw new Error(`等「${name}」鎖太久（持有：PID ${h?.pid ?? '?'}，${h?.purpose || ''}，${h?.since || ''} 起）`); }
    sleepSync(pollMs);
  }
  try { return fn(); } finally { release(); }
}

/** 非同步等到拿到鎖，回放鎖的函式；onWait 只在第一次要等時叫一次（印「排隊中」用） */
export async function waitLock(name, { waitMs = 4 * 3600e3, pollMs = 10e3, purpose = '', onWait } = {}) {
  const end = Date.now() + waitMs;
  let told = false;
  for (;;) {
    const release = tryLock(name, { purpose });
    if (release) return release;
    if (Date.now() > end) throw new Error(`等「${name}」鎖太久`);
    if (!told && onWait) { onWait(holder(name)); told = true; }
    await new Promise((r) => setTimeout(r, pollMs));
  }
}
