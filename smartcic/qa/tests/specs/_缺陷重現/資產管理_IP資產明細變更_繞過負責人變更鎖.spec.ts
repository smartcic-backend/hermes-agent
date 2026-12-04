// 資產管理 › IP資產明細變更／IP資產批次變更：IP 被「資產負責人變更」鎖住（申請中）時，明細照樣能改（錯誤紀錄.md #12，2026-10-21 發現）。
// 斷言寫的是「應該被擋」：缺陷還在時這支會失敗，修好才會過。
// 會改資料：在種子網段 192.0.2.0/24 指派一顆 IP、送一張負責人變更單；結束時抽單＋回收還原。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, mark } from '../_api/資產管理/_lib';

let api: Api;
let ip = '';
let code = '';

test.beforeEach(async ({ page }) => {
  api = await Api.as(page);
  [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  const c = await api.newSwap(ip, ADMIN, OTHER, mark('鎖'));
  expect(c.status, c.text).toBe(201);
  code = c.json.SwapCode;
  const row = await api.ip(ip);
  expect(row.locked, `送出負責人變更後 ${ip} 應該被鎖`).toBe(true);
});

test.afterEach(async () => {
  if (code) await api.draw(code, PATH.變更申請);
  if (ip) await api.easyRevoke([ip]);
  code = ip = '';
});

test('單筆明細變更（PATCH apply-detail）：鎖住時應該被擋', async () => {
  const before = await api.ip(ip);
  const body = { Hostname: 'QA-LOCKED-' + Date.now().toString().slice(-5), Location: '', FunctionName: '', FunctionDescript: '', OsType: '', DeviceType: false, is_antivirus: false, Antivirus: '' };
  const r = await api.call('PATCH', `${AM}apply-detail/${before.ip_apply_detail_id}/`, body, PATH.明細變更);
  test.info().annotations.push({ type: 'apply-detail', description: `${r.status} ${r.text.slice(0, 200)}` });
  expect.soft(r.status, `鎖住時改明細回 ${r.status}：${r.text.slice(0, 200)}`).toBeGreaterThanOrEqual(400);
  expect((await api.ip(ip)).hostname, '鎖住時 Hostname 不應該被改掉').toBe(before.hostname);
});

test('批次變更（bulk-update）：鎖住時應該被擋', async () => {
  const row = await api.ip(ip);
  const KEYS = ['IPDesc', 'SwitchPort', 'SwitchPortDesc', 'SwitchPortAdminDesc', 'Hostname', 'Location', 'FunctionName', 'FunctionDescript', 'OsType', 'DeviceType', 'Department', 'AdminName', 'SecondAdminName', 'ApplyNotes', 'IPAddress', 'Mask', 'Gateway', 'IPType', 'ServiceType', 'Antivirus', 'is_antivirus'];
  const item = { id: row.ip_apply_detail_id, ...Object.fromEntries(KEYS.map((k) => [k, row[`applydetail__${k}`] ?? ''])), Hostname: 'QA-LOCKBULK-' + Date.now().toString().slice(-5) };
  const r = await api.post(`${AM}apply-details/bulk-update/`, [item], PATH.批次變更);
  test.info().annotations.push({ type: 'bulk-update', description: `${r.status} ${r.text.slice(0, 200)}` });
  // 這支 API 不管成功與否都回 200 {"detail":"update already."}，只能看資料有沒有真的被改
  expect((await api.ip(ip)).hostname, '鎖住時 Hostname 不應該被改掉').toBe(row.hostname);
});
