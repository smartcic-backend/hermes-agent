// 弱點管理（vms）› 種子資料（全空環境用）：可重複執行，已存在的跳過。名稱一律 QA-SEED／qa-seed 開頭。
// 只建「畫面或 API 建得出來」的設定類資料；弱點查詢、資產弱點查詢、Dashboard 的掃描結果要 Rapid7 資料，不在這裡造。
// 每種狀態至少一筆（啟用／停用都有）；會觸發動作的一律無害：不寄信、主機用文件專用 IP 192.0.2.1（連不到任何真機器）、
// 啟用的排程只在每年 1/1 跑。
// 風險等級分類（CVSS v2/v3/v4、Rapid7 風險分數）是系統內建的對照表，更新 API 都要帶既有 id，種子不建：
//   只檢查「有沒有、是不是預設值」，不對就印 ⚠（全空環境如果是空的，要請開發確認重置腳本有沒有載入）。
// 前提：先跑 seed_basicsetting（滲透測試報告的使用者用 qa_no_ipam）。
// 用法：node scripts/seed/seed_vms.mjs [--dry-run]
import { TAG, DRY, call, list, ensure, userId, report, finish } from './seed_lib.mjs';

const V = (path) => ({ app: 'vms', path });

// ───────── 種子資料定義 ─────────
// 原則：每種狀態至少一筆，探索才點得到各狀態才有的按鈕／顯示（使用者 11-11）。
// 弱點描述：vulnerability_id 用 qa-seed 開頭，不會撞到 Rapid7 的真編號；四個風險等級各一筆＋一筆沒翻中文（真資料多半沒翻）
const D = (id, lv, v3, v2, risk, cves, tw = true) => ({ vulnerability_id: id, vulnerability_title: `${TAG} ${lv} Vulnerability`, vulnerability_description: `${TAG} ${lv} description`, vulnerability_solution: `${TAG} ${lv} solution`, vulnerability_cvss_score: v2, vulnerability_cvssv3_score: v3, vulnerability_risk_score: risk, vulnerability_cve_ids: cves, ...(tw ? { vulnerability_title_tw: `${TAG} ${lv}風險弱點`, vulnerability_desc_tw: `${TAG} 種子弱點描述（${lv}）`, vulnerability_solution_tw: `${TAG} 修補方式（${lv}）` } : {}) });
const DESCS = [
  { ...D('qa-seed-vuln-001', '高', 8.1, 7.5, 700, 'CVE-2026-9998'), vulnerability_solution_tw: `${TAG} 修補方式：更新到最新版`, vulnerability_desc_tw: `${TAG} 種子弱點描述（高）`, vulnerability_title_tw: `${TAG} 高風險弱點` },
  { ...D('qa-seed-vuln-002', '中', 5.3, 5.0, 300, ''), vulnerability_solution_tw: `${TAG} 修補方式：關閉不用的服務`, vulnerability_desc_tw: `${TAG} 種子弱點描述（中）`, vulnerability_title_tw: `${TAG} 中風險弱點` },
  D('qa-seed-vuln-003', '嚴重', 9.8, 10, 950, 'CVE-2026-9998,CVE-2026-9999'),
  D('qa-seed-vuln-004', '低', 2.1, 2.6, 80, ''),
  D('qa-seed-vuln-005', '中（未翻譯）', 6.5, 6.4, 400, 'CVE-2026-9997', false),
];
// Rapid7 同步排程：停用／啟用 × crontab／interval。啟用的只在每年 1/1 跑（這系統 crontab 欄位順序是「分 時 星期 日 月」，所以寫 0 3 * 1 1），主機是文件專用 IP，跑了也只是連線失敗、不寄信
const R7 = { description: `${TAG} 主機連不到，不寄信`, host: '192.0.2.1', port: 3780, api_url: 'api/3', api_user: 'qa-seed', api_password: 'qa-seed-not-real', site_regex: ['QA-SEED_'], raw_data_keep_months: 0, task_email_enabled: false, task_email_to: [], task_success_send_email: false, force_scan: false, overwrite: false };
const RAPID7 = [
  { ...R7, title: `${TAG} Rapid7 同步排程`, status: 'disabled', schedule_type: 'crontab', crontab_display: '0 3 * * *' },
  { ...R7, title: `${TAG} Rapid7 同步排程（啟用）`, status: 'active', schedule_type: 'crontab', crontab_display: '0 3 * 1 1' },
  { ...R7, title: `${TAG} Rapid7 同步排程（間隔）`, status: 'disabled', schedule_type: 'interval', interval_every: 7, interval_period: 'days' },
];
// 滲透測試報告：初掃（有弱點、維運人員）／覆掃（沒弱點沒服務、申請窗口＋代理人）。IP 用文件專用網段；用 hostname 找回
const RU = (user_name, user_display_name, user_type) => ({ user_name, user_display_name, department_display_name: '', user_type });
const REPORTS = [
  { title: `${TAG} 滲透測試報告（初掃）`, scan_type: 'INITIAL', ip_address: '192.0.2.10', hostname: 'qa-seed-host-01', os: 'Linux', scan_time: '2026-01-01T00:00:00+08:00', total_service: 2, total_vulnerabilities: 1, notes: TAG, code: '20260101000000', attachment: [], add_report_users: [RU('qa_no_ipam', 'QA沒有IPAM', 'MAINTAINER')] },
  { title: `${TAG} 滲透測試報告（覆掃）`, scan_type: 'RESCAN', ip_address: '192.0.2.11', hostname: 'qa-seed-host-02', os: 'Windows', scan_time: '2026-02-01T00:00:00+08:00', total_service: 0, total_vulnerabilities: 0, notes: TAG, code: '20260201000000', attachment: [], add_report_users: [RU('qa_no_ipam', 'QA沒有IPAM', 'CONTACT_PERSON'), RU('qa_ipam_mobile', 'QA行網', 'DELEGATE')] },
];

// 風險等級分類的預設值（2026-11-11 從 .89 讀；CVSS v2 沒有「嚴重」）
const LEVELS = {
  'rapid7/cvssv2-info-manager/': { key: 'cvssv2', want: [['Low', 0, 3.9], ['Medium', 4, 6.9], ['High', 7, 10]] },
  'rapid7/cvssv3-info-manager/': { key: 'cvssv3', want: [['Low', 0, 3.9], ['Medium', 4, 6.9], ['High', 7, 8.9], ['Critical', 9, 10]] },
  'rapid7/cvssv4-info-manager/': { key: 'cvssv4', want: [['Low', 0, 3.9], ['Medium', 4, 6.9], ['High', 7, 8.9], ['Critical', 9, 10]] },
  'rapid7/vul-severity-level-threshold/get/': { key: 'sev', want: [['Low', 0, 3], ['Medium', 4, 6], ['High', 7, 8], ['Critical', 9, 10]] },
};

// ───────── 執行 ─────────
console.log(`【1】風險等級分類（只檢查，不建）${DRY ? '（--dry-run）' : ''}`);
let levelWarn = 0;
for (const [u, { key, want }] of Object.entries(LEVELS)) {
  const rows = await list('/vmsapi/' + u, V('/levelSplit'));
  const got = rows.map((r) => [key === 'sev' ? r.vulnerability_severity_en_name : r[`${key}_level_en`], key === 'sev' ? r.min_level : r.min_score, key === 'sev' ? r.max_level : r.max_score]);
  const norm = (a) => JSON.stringify([...a].sort((x, y) => x[1] - y[1]));
  if (norm(got) === norm(want)) console.log(`  ✓ ${u}：預設值`);
  else { levelWarn++; console.log(`  ⚠ ${u}：${rows.length ? '跟預設不同' : '空的'} → ${norm(got)}（預設 ${norm(want)}）`); }
}

console.log('【2】弱點描述管理');
for (const d of DESCS) {
  const rows = await list(`/vmsapi/rapid7/vulnerability-desc/?vulnerability_id=${d.vulnerability_id}&page=1&size=5`, V('/weaknessDesc'));
  await ensure(`弱點描述 ${d.vulnerability_id}`, rows.some((r) => r.vulnerability_id === d.vulnerability_id), () => call('POST', '/vmsapi/rapid7/vulnerability-desc/', d, V('/weaknessDesc')));
}

console.log('【3】Rapid7同步排程');
const r7 = await list('/vmsapi/celery/rapid7-base/', V('/grpcrapid7'));
for (const x of RAPID7) await ensure(`${x.title}（${x.status}／${x.schedule_type}）`, r7.some((r) => r.title === x.title), () => call('POST', '/vmsapi/celery/rapid7-base/', x, V('/grpcrapid7')));

console.log('【4】滲透測試報告管理');
const reps = await list('/fwauditapi/pentest/report/?hostname__icontains=qa-seed-host&page=1&size=20', V('/reportManage'));
const missing = [];
for (const u of ['qa_no_ipam', 'qa_ipam_mobile']) if (!(await userId(u))) missing.push(u);
if (missing.length) { report.失敗++; console.log(`  ✗ 找不到 ${missing.join('、')} 帳號：先跑 node scripts/seed/seed_basicsetting.mjs`); }
else for (const x of REPORTS) await ensure(`滲透測試報告 ${x.hostname}（${x.scan_type}）`, reps.some((r) => r.hostname === x.hostname), () => call('POST', '/fwauditapi/pentest/report/', x, V('/reportManage')));

if (levelWarn) console.log(`\n⚠ 風險等級分類有 ${levelWarn} 張表不是預設值：弱點管理的等級判斷測試會不準（不算種子失敗）`);
finish();
