// RAS連線查閱（vpnaudit）› 種子資料（全空環境用）：可重複執行，已存在的跳過。名稱一律 QA-SEED／qa-seed 開頭。
// 建得出來的：RAS Token 保管紀錄（平常由 IDM 同步，但有新增 API）＋代理人、Splunk 關鍵字設定、兩種排程。
// 不建（要 RAS／Splunk）：使用者查詢RAS紀錄、查詢RAS連線紀錄 的連線資料 → 仍要開發給假資料。
// 每種狀態至少一筆（使用者 11-11），而且都無害：
//   Splunk 關鍵字啟用的只有 NOT 一條（排除一個不存在的欄位值＝不影響查詢結果）；AND／OR 啟用會縮小／放大每次 Splunk 查詢，一律停用。
//   排程啟用的只在每年 1/1 跑、不寄信；Token 同步排程 token_deletion_days=0（不會刪 Token）。
// 前提：先跑 seed_basicsetting（Token 保管者、代理人用 qa_no_ipam、qa_ipam_mobile）。
// 用法：node scripts/seed/seed_vpnaudit.mjs [--dry-run]
import { TAG, DRY, call, list, listOrNoTable, ensure, userId, report, finish } from './seed_lib.mjs';

const F = (path) => ({ app: 'vpnaudit', path });

// ───────── 種子資料定義 ─────────
// Token：保管中＋有代理人／保管中沒代理人／已移除（token_status=false＋移除日期）
const TOKENS = [
  { token_name: 'qa-seed-token-01', token_status: true, token_expiration_date: null, owner: 'qa_no_ipam', agent: 'qa_ipam_mobile' },
  { token_name: 'qa-seed-token-02', token_status: false, token_expiration_date: '2026-01-01', owner: 'qa_ipam_mobile' },
  { token_name: 'qa-seed-token-03', token_status: true, token_expiration_date: null, owner: 'qa_ipam_mobile' },
];
const P = (title, logic, status, value, order) => ({ title: `${TAG} ${title}`, descript: TAG, search_field: 'qa_seed_field', search_value: value, logic, status, order });
const PRESEARCH = [
  P('關鍵字（AND）', 'AND', false, 'qa-seed-value', 901),
  P('關鍵字（NOT）', 'NOT', false, 'qa-seed-exclude', 902),
  P('關鍵字（OR）', 'OR', false, 'qa-seed-or', 903),
  P('關鍵字（NOT，啟用）', 'NOT', true, 'qa-seed-exclude-on', 904),
];
const S = { task_email_enabled: false, task_email_to: [], task_success_send_email: false };
const OFF = { ...S, status: 'disabled', crontab_display: '0 3 * * *' };
const ON = { ...S, status: 'active', crontab_display: '0 3 * 1 1' };
const SYNCS = [
  { ...OFF, title: `${TAG} VPN Token 同步排程`, description: `${TAG} 停用`, token_deletion_days: 0 },
  { ...ON, title: `${TAG} VPN Token 同步排程（啟用）`, description: `${TAG} 每年 1/1，不刪 Token`, token_deletion_days: 0 },
];
const A = { token_names: ['qa-seed-token-01'], query_start_time: '-1w@w', query_end_time: '@w', search: '', is_compliant: false, aggregate: true, notify_owner: false, email_to: [], email_cc: [], email_subject: '', email_body: '' };
const AUDITS = [
  { ...OFF, ...A, title: `${TAG} IDM×Splunk 稽核排程`, description: `${TAG} 停用，不寄信` },
  { ...ON, ...A, title: `${TAG} IDM×Splunk 稽核排程（啟用）`, description: `${TAG} 每年 1/1，不寄信`, is_compliant: true, aggregate: false },
];

// ───────── 執行 ─────────
console.log(`【1】RAS Token 管理（保管紀錄＋代理人）${DRY ? '（--dry-run）' : ''}`);
const TU = '/fwauditapi/vpntoken/tokenowner/?token_name__icontains=qa-seed-token&page=1&size=20';
const ts = await list(TU, F('/tokenmanager'));
const ids = {};
for (const u of ['qa_no_ipam', 'qa_ipam_mobile']) ids[u] = await userId(u);
if (!ids.qa_no_ipam || !ids.qa_ipam_mobile) { report.失敗++; console.log('  ✗ 找不到 qa_no_ipam／qa_ipam_mobile 帳號：先跑 node scripts/seed/seed_basicsetting.mjs'); }
else {
  for (const { owner, agent, ...t } of TOKENS) await ensure(`Token ${t.token_name}（保管者 ${owner}${t.token_status ? '' : '，已移除'}）`, ts.some((r) => r.token_name === t.token_name), () => call('POST', '/fwauditapi/vpntoken/tokenowner/', { ...t, userid: ids[owner] }, F('/tokenmanager')));
  const now = DRY ? ts : await list(TU, F('/tokenmanager'));
  for (const { token_name, agent } of TOKENS.filter((t) => t.agent)) {
    const row = now.find((r) => r.token_name === token_name);
    if (!row) { if (DRY) console.log(`  ＋ 會建：${token_name} 代理人 ${agent}`); continue; }
    await ensure(`${token_name} 代理人 ${agent}`, row.agents?.some((a) => a.agent_userid === ids[agent]), () => call('POST', '/fwauditapi/vpntoken/tokenagent/batch_add/', { vpntokens: [row.id], agentusers: [ids[agent]] }, F('/tokenmanager')));
  }
}

console.log('【2】Splunk 關鍵字設定');
const ps = await list(`/fwauditapi/vpntoken/splunk_presearch/?title__icontains=${encodeURIComponent(TAG)}`, F('/splunkpersearch'));
for (const x of PRESEARCH) await ensure(`${x.title}（${x.status ? '啟用' : '停用'}）`, ps.some((r) => r.title === x.title), () => call('POST', '/fwauditapi/vpntoken/splunk_presearch/', x, F('/splunkpersearch')));

console.log('【3】RAS Token 同步排程');
const ss = await list('/fwauditapi/celery/syncidmvpntoken-scheduler/', F('/vpnTokenSchedule'));
for (const x of SYNCS) await ensure(`${x.title}（${x.status}）`, ss.some((r) => r.title === x.title), () => call('POST', '/fwauditapi/celery/syncidmvpntoken-scheduler/', x, F('/vpnTokenSchedule')));

console.log('【4】IDM×Splunk 稽核排程');
const as = await listOrNoTable('/fwauditapi/celery/idmsplunkaudit-scheduler/', F('/vpnTokenSchedule'));
if (as) for (const x of AUDITS) await ensure(`${x.title}（${x.status}）`, as.some((r) => r.title === x.title), () => call('POST', '/fwauditapi/celery/idmsplunkaudit-scheduler/', x, F('/vpnTokenSchedule')));

finish();
