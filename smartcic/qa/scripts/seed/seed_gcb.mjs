// 資產組態與風險（gcb）› 種子資料（空環境用）：可重複執行，已存在的跳過。名稱一律 QA-SEED 開頭。
// 契約：專案管理/契約_資產組態與風險種子.md；能建什麼見 系統知識/業務規則/資產組態與風險.md「種子資料能建什麼」。
// 只建「API 建得出來」那 7 頁的資料；CPE／CVE／KBID／修補表這些要 AssetAgent 盤點資料，不在這裡造。
// 會觸發動作的一律停用：排程 status=disabled（不會真的去更新 CPE、跑比對）、通知規則 is_active=false（不寄信）。
// Windows 修補通知設定：系統本來就有一筆預設設定（每個 domain 一筆），不建。
// 用法：node scripts/seed/seed_gcb.mjs [--dry-run]
//   --dry-run：只列出「會建什麼」，不寫入；結尾印這次送出的寫入請求數（要是 0）
import { DRY, call, list, ensure, report, finish } from './seed_lib.mjs';
import { INDEX, ITEMS, TEMPLATES, ORGS, SCHEDULES, ENTRIES, NOTIFY } from './seed_gcb_data.mjs'; // 種子資料定義（探索的種子答案也照這份算）

const API = '/assetsmanagerapi/';
const P = (path) => ({ app: 'gcb', path });

console.log(`【1】資產組態範本管理（GCB 項目＋範本）${DRY ? '（--dry-run）' : ''}`);
const idx = await list(API + 'gcb/gcb-index/?page=1&size=500', P('/templateManage'));
await ensure(`GCB 產品 ${INDEX.product_name}`, idx.some((x) => x.product_name === INDEX.product_name), () => call('POST', API + 'gcb/gcb-index/', INDEX, P('/templateManage')));
const base = await list(API + 'gcb/twbase/?page=1&size=500&search=QA-', P('/templateManage'));
for (const it of ITEMS) await ensure(`GCB 項目 ${it.twgcb_id}`, base.some((x) => x.twgcb_id === it.twgcb_id), () => call('POST', API + 'gcb/twbase/', it, P('/templateManage')));
const tpls = await list(API + 'gcb/twgcb_query_template/?page=1&size=500', P('/templateManage'));
for (const t of TEMPLATES) await ensure(`範本 ${t.name}`, tpls.some((x) => x.name === t.name), () => call('POST', API + 'gcb/twgcb_query_template/', t, P('/templateManage')));
// 範本已存在但引用的 GCB 項目不對（例：探索時被編輯過、或舊版種子的編號）就校正回來
for (const t of TEMPLATES) {
  const cur = tpls.find((x) => x.name === t.name);
  if (!cur || JSON.stringify(cur.gcb_ids) === JSON.stringify(t.gcb_ids)) continue;
  if (DRY) { console.log(`  ＊ 會校正：範本 ${t.name} 的 GCB 項目`); continue; }
  const r = await call('PATCH', `${API}gcb/twgcb_query_template/${cur.id}/`, { gcb_ids: t.gcb_ids, gcb_names: t.gcb_names }, P('/templateManage'));
  if (r.s >= 300) report.失敗++;
  console.log(`  ${r.s < 300 ? '＊ 校正' : '✗ 校正失敗'}：範本 ${t.name} 的 GCB 項目（${r.s}${r.s < 300 ? '' : ` ${r.t}`}）`);
}

console.log('【2】機關總覽管理');
const orgs = await list(API + 'vans/org/?page=1&size=500', P('/orgManage'));
for (const o of ORGS) await ensure(`機關 ${o.org_name}`, orgs.some((x) => x.org_oid === o.org_oid), () => call('POST', API + 'vans/org/', o, P('/orgManage')));

console.log('【3】組態模組排程管理（停用）');
const scheds = await list(API + 'celery/cpe-cve-scheduler/?page=1&size=500', P('/gcbSchedule'));
for (const s of SCHEDULES) await ensure(`排程 ${s.title}`, scheds.some((x) => x.title === s.title), () => call('POST', API + 'celery/cpe-cve-scheduler/', s, P('/gcbSchedule')));

console.log('【4】未授權軟體政策');
const entries = await list(API + 'software-compliance/entries/?page=1&size=500', P('/unauthorizedSoftwarePolicy'));
for (const e of ENTRIES) await ensure(`規則 ${e.name}`, entries.some((x) => x.name === e.name), () => call('POST', API + 'software-compliance/entries/', e, P('/unauthorizedSoftwarePolicy')));

console.log('【5】通知設定（停用，不寄信）');
const rules = await list(API + 'software-compliance/notify-rules/?page=1&size=500', P('/alermSet'));
for (const n of NOTIFY) await ensure(`通知規則 ${n.name}`, rules.some((x) => x.name === n.name), () => call('POST', API + 'software-compliance/notify-rules/', n, P('/alermSet')));

finish();
