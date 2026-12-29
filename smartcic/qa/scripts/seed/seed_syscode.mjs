/**
 * 代碼表種子（syscodes）：把 config/seed_syscode.json（.90 的代碼表快照，2026-10-29 抓）補進目前環境。
 * 為什麼要有：.89 重置後代碼表整張是空的，IPAM 的業務部門、區域、PGW、APN 下拉全空，表單送不出去；
 * 資產組態與風險（nist、assetagents_softwarecvefix）也有用到。正式做法是開發跑 load_syscode --sync，
 * 使用者 10-29 改成「種子自己建、照 .90 的值」，重置後不用再找開發。
 *
 * 用法（專案根目錄）：node scripts/seed/seed_syscode.mjs [--apply]
 *   預設只試算：列出缺幾筆、會建哪些，不寫入；加 --apply 才寫入
 * 可以重複執行：已經有的跳過（用「類別＋欄位＋上層＋code／value」比對），缺的才建；先建上層、再建下層。
 * 系統層級代碼（is_sys）只有 superuser 能寫，admin 沒有權限的話會印失敗原因。
 */
import fs from 'node:fs';
import { call, read } from './seed_lib.mjs';
const APPLY = process.argv.includes('--apply');
const SNAP = JSON.parse(fs.readFileSync('config/seed_syscode.json', 'utf8')).rows;
const P = { pace: 300 };

// ───────── 比對 ─────────
// 每筆的「身分」＝類別／欄位／上層的身分／value；id 每個環境不同，不能拿來比
// 用 value 不用 code：後端擋重複看的是「同一父節點下的代碼值」（value）。11-04 重置後 .89 上
// 「組態模組排程型態」「改善措施類別」的 code 是空的、快照是 task／remediation_type，用 code 比會判成缺、
// 再建被 400「此代碼值在同一父節點下已存在」擋下，底下 37 筆跟著建不了，探索即測試整個不跑
function keyer(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const memo = new Map();
  const key = (r) => {
    if (memo.has(r.id)) return memo.get(r.id);
    const up = r.parent ? key(byId.get(r.parent) || { id: `?${r.parent}` }) : '';
    const k = `${up} > ${r.sys_table}.${r.sys_column}:${r.value}`;
    memo.set(r.id, k);
    return k;
  };
  return key;
}

const current = [];
for (let p = 1; p < 200; p++) {
  const j = await read(`/assetsmanagerapi/syscodes/?size=500&page=${p}`, P); // 讀一半失敗會整支停：不然會把已有的判成缺、重複建
  current.push(...(Array.isArray(j) ? j : j?.results || []));
  if (!j?.next) break;
}
const curKey = keyer(current);
const have = new Map(current.map((r) => [curKey(r), r.id]));
const snapKey = keyer(SNAP);
const depth = (r) => { let n = 0; for (let c = r; c?.parent; c = SNAP.find((x) => x.id === c.parent)) n++; return n; };
const todo = SNAP.filter((r) => !have.has(snapKey(r))).sort((a, b) => depth(a) - depth(b));
console.log(`目前環境 ${current.length} 筆、快照 ${SNAP.length} 筆，缺 ${todo.length} 筆${APPLY ? '' : '（試算，加 --apply 才寫入）'}`);
const byTable = {};
for (const r of todo) byTable[r.sys_table] = (byTable[r.sys_table] || 0) + 1;
if (todo.length) console.log(`  缺的類別：${Object.entries(byTable).map(([k, v]) => `${k} ${v}`).join('、')}`);
// 不用 process.exit：Windows 上 handle 還在關時 exit 會被 libuv assertion 打掉（UV_HANDLE_CLOSING，結束碼 3221226505），
// 11-26 缺 0 筆照樣崩、prep_materials 判準備沒過 → vms／fwaudit／vpnaudit 探索即測試整段沒跑。一律設 exitCode 讓它自然結束
if (APPLY && todo.length) {

// ───────── 建立：先上層、再下層；上層的新 id 從「快照 id → 這個環境的 id」對照表拿 ─────────
const newId = new Map(SNAP.filter((r) => have.has(snapKey(r))).map((r) => [r.id, have.get(snapKey(r))]));
const report = { 建立: 0, 失敗: 0, 上層沒建成跳過: 0 };
for (const r of todo) {
  const parent = r.parent ? newId.get(r.parent) : null;
  if (r.parent && !parent) { report.上層沒建成跳過++; console.log(`  - 跳過（上層沒建成）：${snapKey(r)}`); continue; }
  const body = { sys_table: r.sys_table, sys_column: r.sys_column, value: r.value, parent, is_sys: r.is_sys, is_admin: r.is_admin, domain: r.domain, serial_number: r.serial_number, code: r.code, description: r.description, is_enabled: r.is_enabled };
  const res = await call('POST', '/assetsmanagerapi/syscodes/', body, P);
  if (res.s >= 200 && res.s < 300 && res.j?.id) { newId.set(r.id, res.j.id); report.建立++; }
  else { report.失敗++; console.log(`  ✗ 失敗：${snapKey(r)} → ${res.s} ${res.t}`); }
}
console.log(`結果：建立 ${report.建立}、失敗 ${report.失敗}、上層沒建成跳過 ${report.上層沒建成跳過}`);
process.exitCode = report.失敗 || report.上層沒建成跳過 ? 1 : 0;
}
