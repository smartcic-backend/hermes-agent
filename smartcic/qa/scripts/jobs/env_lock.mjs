// 環境鎖：多人共用同一台受測系統時，會改資料的步驟（種子、業務流程、探索）不讓兩個人同時改同一塊。
// 唯讀步驟不用拿鎖。契約見 專案管理/契約_環境鎖.md（決策 D23）。
//
//   node scripts/jobs/env_lock.mjs acquire --purpose=種子 --pid=<持有者 PID，必填> [--scope=<模組代碼>] [--wait-min=240]   # 拿到後把 token 印在最後一行
//   node scripts/jobs/env_lock.mjs release --token=<token>
//   node scripts/jobs/env_lock.mjs status [--json]
//   node scripts/jobs/env_lock.mjs clear-stale     # 只清判定為殘留的鎖（辦公室按鈕用），活著的不碰
//
// 範圍（--scope）：不帶＝整台（跟所有鎖互斥，種子、整輪業務流程用這個）；帶模組代碼＝只鎖那個模組，
// 不同模組可以同時拿（2026-10-28 使用者確認不同模組的寫入可以同時跑）。IPAM 固網／行網共用資料，算同一把（ipam）。
// 整台鎖拿到檔案後，還要等已經在跑的模組鎖都放掉才算拿到；模組鎖看到整台鎖（不管拿到了沒）就讓。
//
// 鎖檔：整台 state/env-lock.json；模組 state/env-lock.<模組>.json。可用環境變數 ENV_LOCK_FILE 換整台鎖檔位置
// （模組鎖放在旁邊）；ENV_LOCK_WAIT_MIN 改預設等待分鐘數（都是測試用）。只有大家用同一台機器、同一份專案目錄時才互斥（D23）。
// token 帶範圍前綴（模組~uuid），release 只看 token 就知道是哪個檔；整台的 token 沒有前綴，跟舊版相容。
// 結束碼：0 成功；2 等太久沒拿到；3 token 不對（鎖已被別人接手過）；1 其他錯誤。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { bootId, hostId, liveness, pidAlive, procStart } from '../lib/proc_id.mjs';
import { paths } from '../lib/paths.mjs';
import { scopeKey, 非模組鎖 } from '../lib/lock_scope.mjs';
import { 模組代碼表 } from '../lib/modules.mjs';

const LOCK = process.env.ENV_LOCK_FILE ? path.resolve(process.env.ENV_LOCK_FILE) : paths.state('env-lock.json');
const STALE_HOURS = 6;
const CORRUPT_GRACE_MS = 60e3; // 剛建好、還沒寫進內容的鎖檔讀起來是空的，1 分鐘內不能當殘留（2026-10-27 審查指出的競態）
const POLL_MS = Number(process.env.ENV_LOCK_POLL_MS || 30000);
// 主機識別讀 QA_HOST_ID（伺服器、容器設固定值：容器重建 hostname 會變，鎖就被當成別台的、要等 6 小時），沒設＝主機名稱
const HOST = hostId();

const [cmd, ...rest] = process.argv.slice(2);
const arg = (k, d) => (rest.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;

const fileOf = (key) => (key ? `${LOCK.replace(/\.json$/i, '')}.${key}.json` : LOCK);
// 目前所有模組鎖檔
function moduleFiles() {
  const dir = path.dirname(LOCK), base = `${path.basename(LOCK).replace(/\.json$/i, '')}.`;
  try {
    return fs.readdirSync(dir).filter((f) => f.startsWith(base) && f.endsWith('.json') && f !== path.basename(LOCK) && !f.includes('.stale-')).map((f) => path.join(dir, f));
  } catch { return []; }
}

// 回傳 null＝沒有鎖；{ corrupt: true, mtimeMs }＝有鎖檔但讀不懂；否則是鎖內容
function readAt(file) {
  let text, st;
  try { st = fs.statSync(file); text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  try { return { ...JSON.parse(text), mtimeMs: st.mtimeMs }; } catch { return { corrupt: true, mtimeMs: st.mtimeMs }; }
}
// 用來確認「搬走的是不是剛才判定殘留的那一份」
const identity = (l) => (l.corrupt ? `mtime:${l.mtimeMs}` : `token:${l.token}`);

const alive = pidAlive;

function staleReason(l, myPid) {
  if (l.corrupt) return Date.now() - l.mtimeMs > CORRUPT_GRACE_MS ? '鎖檔內容損壞超過 1 分鐘' : null;
  if (l.host === HOST && l.pid) {
    if (l.pid === myPid) return '同一個殼上一輪留下的（同一個殼是一輪接一輪跑的）';
    // 同一台主機能確定持有者死活：活著就一律不算殘留，不管拿了多久（探索遇到 VPN 不穩可能超過 6 小時）
    // 鎖裡有開機識別、程序啟動時間的（12-01 起）一起比：重開機後 PID 被別的程序拿到也認得出是殘留
    return liveness(l) === 'alive' ? null : `持有程序 ${l.pid} 已結束`;
  }
  const hours = (Date.now() - Date.parse(l.since)) / 3600e3;
  return hours > STALE_HOURS ? `已持有 ${hours.toFixed(1)} 小時（上限 ${STALE_HOURS}，不同主機無法確認死活）` : null;
}

function tryCreate(file, info) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    const fd = fs.openSync(file, 'wx'); // 檔案已存在就失敗：兩人同時搶只會有一人成功
    fs.writeFileSync(fd, JSON.stringify(info, null, 2));
    fs.closeSync(fd);
    return true;
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    throw e;
  }
}

// 接手殘留的鎖：先 rename 搬走（同時只有一人搬得成功），再確認搬到的是剛才判定的那一份。
// 搬到別人剛建的新鎖就用 link 放回去（鎖檔不存在時才放得回去），這輪不接手。
function takeOver(file, cur) {
  const tmp = `${file}.stale-${crypto.randomUUID()}`;
  try { fs.renameSync(file, tmp); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  const moved = readAt(tmp);
  if (moved && identity(moved) !== identity(cur)) {
    try { fs.linkSync(tmp, file); } catch { /* 鎖檔已被別人建了：放不回去，原持有者 release 時會收到 token 不對 */ }
  }
  fs.rmSync(tmp, { force: true });
}

// 只刪自己的那一份（token 相同才刪）
function removeOwn(file, token) {
  const cur = readAt(file);
  if (cur && !cur.corrupt && cur.token === token) fs.rmSync(file, { force: true });
}

const describe = (l) => (l.corrupt ? '（鎖檔內容讀不懂）' : `${l.owner}@${l.host}（${l.scope ? `模組 ${l.scope}，` : ''}${l.purpose}，${l.since} 起，PID ${l.pid}）`);

// 某個鎖檔現在是不是有人活著拿著；殘留的順手接手清掉（清掉回 null）
function liveHolder(file, myPid) {
  const cur = readAt(file);
  if (!cur) return null;
  const why = staleReason(cur, myPid);
  if (!why) return cur;
  console.error(`[環境鎖] 清掉殘留的鎖：${describe(cur)}，原因：${why}`);
  takeOver(file, cur);
  return null;
}

// 認得的模組代碼：頁面 metadata 的模組（12-17，換到別台多出來的模組也認得）＋ state-map 舊的那份
const knownScopes = () => { let m = []; try { m = fs.readdirSync(paths.root('state-map')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); } catch { /* 沒有 state-map */ } return [...new Set([...Object.values(模組代碼表()), ...m])]; }; // 含線上選單有、還沒探索的模組（12-31：.81 的派工系統 dispatchwork 開得了單、拿鎖卻說不認得）
const knownScope = (s) => /^ipam/i.test(s) || 非模組鎖.includes(s) || knownScopes().includes(s) || !knownScopes().length; // 讀不到 state-map 就不擋（不因為防呆讓鎖拿不到）
async function acquire() {
  const pid = Number(arg('pid'));
  if (!pid) { console.error('[環境鎖] 要帶 --pid=<跟整個流程同生同死的程序 PID>，例如 PowerShell 的 $PID'); return 1; }
  // Git Bash 的 $$ 是 MSYS 的 PID，不是 Windows 的，process.kill 查不到 → 鎖一拿就被當殘留（2026-10-28 踩過）。
  // 從 bash 拿鎖改傳 Windows PID（例如 cat /proc/$$/winpid），或從 PowerShell 跑。
  if (!alive(pid)) { console.error(`[環境鎖] PID ${pid} 不存在。Git Bash 的 $$ 不是 Windows PID，請改用 $(cat /proc/$$/winpid) 或 PowerShell 的 $PID`); return 1; }
  // 模組代碼要認得：打錯（11-12 自測S23 寫 assets）會拿到一把沒人用的鎖、等於沒鎖。
  // 認得的＝state-map/<代碼>.json 的檔名（網址第一段）＋ ipam*（IPAM 共用一把）；不另建清單
  if (arg('scope') && !knownScope(arg('scope'))) { console.error(`[環境鎖] 不認得的模組代碼「${arg('scope')}」（認得：${knownScopes().join('、')}、ipamFixed、ipamMobile）。打錯會拿到沒人用的鎖＝沒鎖，沒拿鎖`); return 2; }
  const key = scopeKey(arg('scope'));
  const file = fileOf(key);
  const info = { owner: os.userInfo().username, host: HOST, pid, boot: bootId(), start: procStart(pid), scope: key || undefined, purpose: arg('purpose', '未註明'), since: new Date().toISOString(), token: (key ? `${key}~` : '') + crypto.randomUUID() };
  const deadline = Date.now() + Number(arg('wait-min', process.env.ENV_LOCK_WAIT_MIN || 240)) * 60e3;
  let told = false, mine = false;
  // 回 false＝等太久要放棄（自己已建的檔會先刪掉）
  const wait = async (cur) => {
    if (Date.now() >= deadline) {
      if (mine) removeOwn(file, info.token);
      console.error(`[環境鎖] 等太久，放棄。目前持有：${describe(cur)}`);
      return false;
    }
    if (!told) {
      console.error(`[環境鎖] ${describe(cur)} 正在使用，排隊等待（每 ${POLL_MS / 1000} 秒看一次）…`);
      told = true;
      // 員工跑的（purpose 開頭是角色名）→ 辦公室／平台顯示「等環境鎖：誰拿著」（11-12 自測S13：等 100 秒看不出在等什麼）
      const role = String(info.purpose).match(/^(總管|探索員|業務流程員|文件員)/)?.[1];
      if (role) spawnSync(process.execPath, [paths.scripts('office', 'ai_status.mjs'), 'wait', `--role=${role}`, `--for=等環境鎖：${cur.purpose || '別人'}${cur.scope ? `（${cur.scope}）` : ''}拿著`], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
    return true;
  };
  for (;;) {
    if (!mine) {
      // 模組鎖：整台鎖還在就先別搶（整台鎖的人可能正在等模組鎖放掉）
      const whole = key ? liveHolder(LOCK, pid) : null;
      if (whole) { if (!(await wait(whole))) return 2; continue; }
      if (tryCreate(file, info)) mine = true;
      else {
        const cur = readAt(file);
        if (!cur) continue; // 剛好被放掉，馬上再搶
        const why = staleReason(cur, pid);
        if (why) { console.error(`[環境鎖] 接手殘留的鎖：${describe(cur)}，原因：${why}`); takeOver(file, cur); continue; }
        if (!(await wait(cur))) return 2;
        continue;
      }
    }
    // 建好自己的檔之後再看一次對方：兩邊都是「先建檔再看對方」，同時搶時至少一邊看得到另一邊
    if (key) {
      const whole = liveHolder(LOCK, pid);
      if (whole) { removeOwn(file, info.token); mine = false; if (!(await wait(whole))) return 2; continue; }
    } else {
      const busy = moduleFiles().map((f) => liveHolder(f, pid)).find(Boolean);
      if (busy) { if (!(await wait(busy))) return 2; continue; }
    }
    console.log(info.token);
    return 0;
  }
}

function release() {
  const token = arg('token', '');
  const file = fileOf(token.includes('~') ? token.split('~')[0] : '');
  const cur = readAt(file);
  if (!cur) return 0; // 已經沒有鎖
  if (cur.corrupt || cur.token !== token) {
    console.error(`[環境鎖] token 不對，不放：目前持有 ${describe(cur)}`);
    return 3;
  }
  fs.rmSync(file, { force: true });
  return 0;
}

// 所有鎖檔＋判定；範圍從檔名取（損壞的鎖檔讀不到 scope）
function locks() {
  return [LOCK, ...moduleFiles()].map((file) => ({ file, cur: readAt(file) })).filter((x) => x.cur).map(({ file, cur }) => ({
    file, cur, stale: staleReason(cur, -1),
    scope: file === LOCK ? '' : path.basename(file).replace(/\.json$/i, '').split('.').pop(),
  }));
}
const toJson = (x) => ({ scope: x.scope || '整台', owner: x.cur.owner || '', host: x.cur.host || '', pid: x.cur.pid || null, purpose: x.cur.purpose || '', since: x.cur.since || '', corrupt: !!x.cur.corrupt, stale: x.stale || null });

// --json：一行 { locks: [...] }（辦公室系統狀態列用）
function status() {
  const all = locks();
  if (rest.includes('--json')) { console.log(JSON.stringify({ locks: all.map(toJson) })); return 0; }
  if (!all.length) { console.log('沒有人持有'); return 0; }
  for (const x of all) console.log(`持有中：${x.scope ? '' : '整台 '}${describe(x.cur)}${x.stale ? `（看起來是殘留：${x.stale}，下一個 acquire 會接手）` : ''}`);
  return 0;
}

// 只清 staleReason 判定殘留的（持有者已結束、損壞超過 1 分鐘、別台主機超過 6 小時）；活著的不碰。
// 輸出一行 { cleared: [...], kept: [...] }（辦公室「清殘留的鎖」按鈕用）
function clearStale() {
  const cleared = [], kept = [];
  for (const x of locks()) {
    if (!x.stale) { kept.push(toJson(x)); continue; }
    takeOver(x.file, x.cur);
    console.error(`[環境鎖] 清掉殘留的鎖：${describe(x.cur)}，原因：${x.stale}`);
    cleared.push(toJson(x));
  }
  console.log(JSON.stringify({ cleared, kept }));
  return 0;
}

const run = { acquire, release, status, 'clear-stale': clearStale }[cmd];
if (!run) { console.error('用法：acquire --purpose= --pid= [--scope=模組] [--wait-min=] | release --token= | status [--json] | clear-stale'); process.exit(1); }
process.exitCode = await run();
