// FW規則檢視（fwaudit）› 種子資料（全空環境用）：可重複執行，已存在的跳過。名稱一律 QA-SEED 開頭。
// 建得出來的：防火牆管理（SmartCenter 連線設定）、確認原因（保留／不保留）、協辦單。
// 不建（要真的防火牆）：防火牆Rule同步／盤點事件（建立時會去 SmartCenter 抓 Rule）、防火牆稽核啟動排程
//   （要盤點事件 id，而且一建立就立刻跑背景稽核＋寄信）→ 防火牆Rule盤點、防火牆盤點統計 仍要開發給假資料。
// SmartCenter 用文件專用 IP 192.0.2.20、假帳密：「測試連線」一定失敗，是預期的。
// 前提：先跑 seed_basicsetting（協辦單負責人用 qa_no_ipam、qa_ipam_mobile）。
// 用法：node scripts/seed/seed_fwaudit.mjs [--dry-run]
import { TAG, DRY, call, list, ensure, userId, report, finish } from './seed_lib.mjs';

const F = (path) => ({ app: 'fwaudit', path });

// ───────── 種子資料定義 ─────────
const FW = { cpfwname: `${TAG}-FW`, descript: `${TAG} 假防火牆，連不到`, host: '192.0.2.20', port: 443, user: 'qa-seed', password: 'qa-seed-not-real' };
const REASONS = [
  { reason_name: `${TAG}-保留原因`, reason_type: 'RETAIN' },
  { reason_name: `${TAG}-不保留原因`, reason_type: 'REMOVE' },
];
// 協辦單：每種狀態至少一筆（使用者 11-11）。狀態照 .89 真資料：未指派（status 空）／處理中（有負責人、沒結案日）／結案；
// 申請者身分 1 TGIPWEB使用者、2 IDM使用者、3 非系統使用者；有／沒有對到 Rule（rule_match 只是旗標，不會去比對真的 Rule）
const base = (n, subject, extra) => ({ formid: `QA-SEED-FORM-00${n}`, formname: `QA-SEED-FORM-00${n}`, company: `${TAG} 公司`, department: `${TAG} 部門`, apply_user: 'QA測試申請人', apply_date: `2026-01-0${n}T09:00:00+08:00`, subject: `${TAG} ${subject}`, notes: TAG, ...extra });
const FORMS = [
  base(1, '開通防火牆規則', { rule_match: true }),
  base(2, '關閉防火牆規則', { rule_match: false }),
  // 3～5 的負責人 id 執行時才查（owner 換成 userid）
  base(3, '已結案（TGIPWEB使用者）', { rule_match: true, status: '結案', apply_user: 'QA沒有IPAM ( qa_no_ipam )', apply_user_username: 'qa_no_ipam', apply_user_identity_type: 1, assigned: 'QA沒有IPAM 【派工】', assignment_date: '2026-01-04T10:00:00+08:00', desired_date: '2026-01-10T00:00:00+08:00', closure_date: '2026-01-06T18:00:00+08:00', owner: 'qa_no_ipam' }),
  base(4, '處理中（IDM使用者）', { rule_match: false, status: '', apply_user: 'QA行網 ( qa_ipam_mobile )', apply_user_username: 'qa_ipam_mobile', apply_user_identity_type: 2, assigned: 'QA行網 【派工】', assignment_date: '2026-01-05T10:00:00+08:00', desired_date: '2026-12-31T00:00:00+08:00', owner: 'qa_ipam_mobile' }),
  base(5, '非系統使用者申請', { rule_match: false, apply_user: 'QA外部申請人', apply_user_identity_type: 3 }),
];

// ───────── 執行 ─────────
console.log(`【1】防火牆管理（SmartCenter）${DRY ? '（--dry-run）' : ''}`);
const fws = await list('/fwauditapi/cpfw/smartcenter/', F('/cpfwManager'));
await ensure(FW.cpfwname, fws.some((r) => r.cpfwname === FW.cpfwname), () => call('POST', '/fwauditapi/cpfw/smartcenter/', FW, F('/cpfwManager')));

console.log('【2】防火牆稽核啟動 › 確認原因編輯');
const rs = await list('/fwauditapi/cpfw/check-reason-enum/', F('/cpfwSchedule'));
for (const x of REASONS) await ensure(`${x.reason_name}（${x.reason_type}）`, rs.some((r) => r.reason_name === x.reason_name), () => call('POST', '/fwauditapi/cpfw/check-reason-enum/', x, F('/cpfwSchedule')));

console.log('【3】協辦單管理');
const fs = await list('/fwauditapi/application-form/formdata/?formid__icontains=QA-SEED-FORM&page=1&size=20', F('/applicationManager'));
for (const { owner, ...x } of FORMS) {
  const uid = owner ? await userId(owner) : null;
  if (owner && !uid) { report.失敗++; console.log(`  ✗ 找不到 ${owner} 帳號：先跑 node scripts/seed/seed_basicsetting.mjs`); continue; }
  await ensure(`協辦單 ${x.formid}（${x.subject.replace(`${TAG} `, '')}）`, fs.some((r) => r.formid === x.formid), () => call('POST', '/fwauditapi/application-form/formdata/', uid ? { ...x, userid: uid } : x, F('/applicationManager')));
}

finish();
