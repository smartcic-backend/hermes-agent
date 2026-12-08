// 程序身分：判斷「pid 檔裡那支程序還是不是當初那支」（D2，12-01）。
// 只看 PID 會出錯（12-01 本機實測：6 個舊 pid 檔指到的 PID 早就換成 svchost、Code.exe…，6 張工單一直被當成「在跑」、不會被接回）：
//   - 重開機（或容器重建）後 PID 從頭編，舊號碼被別的程序拿到
//   - Windows 不重開機幾天內也會重用 PID
//   - 容器重建後 hostname 變了 → env_lock 以為是「別台主機」、確認不了死活，要等 6 小時才清
// 所以 pid 檔改存 { pid, host, boot, start, image }：
//   host  ＝ QA_HOST_ID（伺服器上設固定值），沒設＝主機名稱
//   boot  ＝ 這次開機的識別：Linux 讀 /proc/sys/kernel/random/boot_id；其他用開機時間（毫秒，比對容許 2 分鐘誤差）
//   start ＝ 程序啟動時間：Linux 讀 /proc/<pid>/stat 第 22 欄（PID 被重用一定對不上）；Windows 拿不便宜，留 null 不比
//   image ＝ 程式名稱（node.exe、powershell.exe…）：Windows 靠這個擋「PID 被別的程式拿走」
// 舊格式（只有數字）照樣讀得懂；檔案比這次開機還舊＝死的，呼叫端可以給 image（固定流程一定是 node）。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const hostId = () => process.env.QA_HOST_ID || os.hostname();
const bootTime = () => Math.round(Date.now() - os.uptime() * 1000);

export function bootId() {
  if (process.platform === 'linux') {
    try { return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch { /* 讀不到就用開機時間 */ }
  }
  return bootTime();
}

const sameBoot = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 120e3 : a === b);

export function procStart(pid) {
  if (process.platform !== 'linux') return null;
  try {
    const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    return s.slice(s.lastIndexOf(')') + 2).split(' ')[19] || null; // 括號後第 20 個＝整行第 22 欄 starttime
  } catch { return null; }
}

// Windows 查一次 tasklist 要 0.5～2 秒（12-01 本機實測）：同一支程序 3 秒內查過的同一個 PID 不再查
const imgCache = new Map();
/** 程式名稱（小寫，例 node.exe／node）；查不到回 null */
export function procImage(pid) {
  if (!pid) return null;
  if (process.platform === 'win32') {
    const hit = imgCache.get(Number(pid));
    if (hit && Date.now() - hit.at < 3000) return hit.image;
    const image = winImage(pid);
    imgCache.set(Number(pid), { image, at: Date.now() });
    return image;
  }
  // 看啟動指令的第一段（/proc/<pid>/cmdline）：comm 是主執行緒的名字，Node 26 起是「node-MainThread」，比 'node' 永遠不合 →
  // 活著的 run_job 全被當成死的（12-08：辦公室把在跑的工單列到已完成、停掉砍不到）。/proc/<pid>/exe 在容器裡連 root 都讀不到（沒有 ptrace 權限）
  try { const a0 = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0')[0]; if (a0) return path.basename(a0).toLowerCase(); } catch { /* 剛結束 */ }
  try { return fs.readFileSync(`/proc/${pid}/comm`, 'utf8').trim().toLowerCase(); } catch { return null; }
}
function winImage(pid) {
  const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH', '/FI', `PID eq ${pid}`], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  const m = String(r.stdout || '').match(/^"([^"]+)","(\d+)"/m);
  return m && Number(m[2]) === Number(pid) ? m[1].toLowerCase() : null;
}

export function pidAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

// image：知道就帶（固定流程＝自己的 node），不知道留 null——寫的時候不查（Windows 查一次要 0.5～2 秒）
export const pidRecord = (pid, { image = null } = {}) => ({ pid: Number(pid), host: hostId(), boot: bootId(), start: procStart(pid), image });

export function parsePid(text) {
  const t = String(text ?? '').trim();
  if (/^\d+$/.test(t)) return { pid: Number(t) };
  try { const r = JSON.parse(t); return r && Number(r.pid) ? { ...r, pid: Number(r.pid) } : null; } catch { return null; }
}

export const writePidFile = (file, pid, o) => fs.writeFileSync(file, JSON.stringify(pidRecord(pid, o)));
/** 讀 pid 檔；多帶 mtimeMs（舊格式沒有 boot，用檔案時間判斷是不是上一次開機寫的） */
export function readPidFile(file) {
  try { const r = parsePid(fs.readFileSync(file, 'utf8')); return r && { ...r, mtimeMs: fs.statSync(file).mtimeMs }; } catch { return null; }
}

/**
 * 'alive'｜'dead'｜'other-host'（別台主機寫的，這台確認不了）。
 * 欄位缺的（舊格式）就不比那一項。image：記錄裡沒有時要求的程式名稱（例 'node.exe'）。
 * alive／start／imageOf 可換掉（單元測試、已經有程序清單的呼叫端用；imageOf 回 null＝不比）。
 */
export function liveness(rec, { alive = pidAlive, start = procStart, imageOf = procImage, image } = {}) {
  if (!rec || !rec.pid) return 'dead';
  if (rec.host && rec.host !== hostId()) return 'other-host';
  if (rec.boot != null && !sameBoot(rec.boot, bootId())) return 'dead';
  if (rec.boot == null && rec.mtimeMs && rec.mtimeMs < bootTime() - 120e3) return 'dead';
  if (!alive(rec.pid)) return 'dead';
  if (rec.start != null) { const now = start(rec.pid); if (now != null && now !== rec.start) return 'dead'; }
  const want = rec.image || image;
  if (want) {
    const got = imageOf(rec.pid);
    const norm = (x) => String(x).toLowerCase().replace(/\.exe$/, '');
    if (got != null && norm(got) !== norm(want)) return 'dead';
  }
  return 'alive';
}
