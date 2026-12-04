// 流程：IP資產明細變更：編輯｜代號：F14｜頁面：IP資產明細變更、IP資產指派/回收
// 流程：IP資產批次變更、IP資產明細編輯(Excel)｜代號：F15｜頁面：IP資產批次變更、IP資產明細編輯(Excel)
// 流程：清除使用｜代號：F18｜頁面：個人IP配發狀態查詢、IP清除使用、IP資產指派/回收
// 資產管理 › IP資產明細變更／IP資產批次變更／IP資產指派回收（清除使用）／IP配發申請（Excel 匯入）：後端 API
// 這幾支會改「已配發 IP 的明細」，前置都是先指派一顆 IP。
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { Api, AM, PATH, ADMIN, mark, observe, expectNot500 } from './_lib';

async function allocated(api: Api) {
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  return { ip, row: await api.ip(ip) };
}

test('F14 明細變更（PATCH apply-detail）：Hostname 改了，IP 狀態查得到新值', async ({ page }) => {
  const api = await Api.as(page);
  const { ip, row } = await allocated(api);
  const h = mark('明細').replace(/[^A-Za-z0-9-]/g, '');
  const body = { Hostname: h, Location: '', FunctionName: '', FunctionDescript: '', OsType: '', DeviceType: false, is_antivirus: false, Antivirus: '' };
  const r = await api.call('PATCH', `${AM}apply-detail/${row.ip_apply_detail_id}/`, body, PATH.明細變更);
  expect(r.status, r.text).toBe(200);
  expect((await api.ip(ip)).hostname).toBe(h);
  await api.easyRevoke([ip]);
});

test('F15 批次變更（bulk-update）：多顆一起改 Hostname', async ({ page }) => {
  const api = await Api.as(page);
  const a = await allocated(api);
  const b = await allocated(api);
  const h = 'QABULK' + Date.now().toString().slice(-5);
  // 前端送的是每列的完整明細（欄位清單照新版前端程式碼）
  const KEYS = ['IPDesc', 'SwitchPort', 'SwitchPortDesc', 'SwitchPortAdminDesc', 'Hostname', 'Location', 'FunctionName', 'FunctionDescript', 'OsType', 'DeviceType', 'Department', 'AdminName', 'SecondAdminName', 'ApplyNotes', 'IPAddress', 'Mask', 'Gateway', 'IPType', 'ServiceType', 'Antivirus', 'is_antivirus'];
  const item = (row: any, host: string) => ({ id: row.ip_apply_detail_id, ...Object.fromEntries(KEYS.map((k) => [k, row[`applydetail__${k}`] ?? ''])), Hostname: host });
  const r = await api.post(`${AM}apply-details/bulk-update/`, [item(a.row, h + 'A'), item(b.row, h + 'B')], PATH.批次變更);
  expect(r.status, r.text).toBeLessThan(300);
  expect((await api.ip(a.ip)).hostname).toBe(h + 'A');
  expect((await api.ip(b.ip)).hostname).toBe(h + 'B');
  await api.easyRevoke([a.ip, b.ip]);
});

test('依申請改狀態（PUT by-application）：記錄行為', async ({ page }) => {
  const api = await Api.as(page);
  const { ip, row } = await allocated(api);
  // 前端呼叫點沒找到（只有 API 定義），請求格式未知：先送申請單號＋IP 看後端怎麼回
  const r = await api.call('PUT', `${AM}network-ip-status-update/by-application/`, { ApplyCode: row.ip_apply_code, ips: [ip] }, PATH.明細變更);
  expectNot500(r, 'PUT network-ip-status-update/by-application');
  observe(test.info(), 'PUT by-application', r, '請求格式未知（前端沒有呼叫點）');
  await api.easyRevoke([ip]);
});

test('F18 清除使用（clear-used）：使用中→未使用；未使用的 IP 清除也不該出錯', async ({ page }) => {
  const api = await Api.as(page);
  const { ip } = await allocated(api);
  // 空環境沒有掃描資料，IP 都是「未使用」；used=true 要靠 nmap/agent，這裡只能測「對未使用的 IP 清除」
  const r = await api.post(`${AM}network-ip-status-update/clear-used/`, { ips: [ip] }, PATH.指派回收);
  expectNot500(r, 'POST clear-used');
  observe(test.info(), 'clear-used 對未使用的 IP', r, '使用中→未使用 需要掃描資料，空環境測不到');
  expect((await api.ip(ip)).used).toBe(false);
  await api.easyRevoke([ip]);
});

test('配發申請 Excel 匯入（ip-apply-uploadexcel）：官方範例檔解析得出明細', async ({ page }) => {
  const api = await Api.as(page);
  // 測試執行時工作目錄會切到測試檔資料夾（autoChdirToTestFile），路徑要從測試檔往上算
  const file = path.resolve(__dirname, '../../../../state/import-templates/IP配發申請_ip 申請匯入範例表單.xlsx');
  test.skip(!fs.existsSync(file), '找不到官方範例檔');
  const b64 = fs.readFileSync(file).toString('base64');
  const tok = await (api as any).tok;
  const r = await page.evaluate(async ({ b64, tok, url, p }) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const fd = new FormData();
    fd.append('file', new Blob([bin], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'apply.xlsx');
    const res = await fetch(url, { method: 'POST', body: fd, headers: { Authorization: 'Basic ' + tok, App: 'assetsmanager', Path: p } });
    return { status: res.status, text: (await res.text()).slice(0, 1500) };
  }, { b64, tok, url: `${AM}ip-apply-uploadexcel/`, p: PATH.配發申請 });
  expect(r.status, r.text).toBe(200);
  const rows = JSON.parse(r.text);
  expect(Array.isArray(rows) && rows.length).toBeTruthy();
  observe(test.info(), 'uploadexcel 解析結果', { status: r.status, json: null, text: r.text });
});

test('IP 報表查詢（stats/ip-stats）：用 Hostname 篩得到剛指派的 IP', async ({ page }) => {
  const api = await Api.as(page);
  const { ip } = await allocated(api);
  const host = 'QA-HOST-' + ip.split('.')[3];
  const r = await api.post(`${AM}stats/ip-stats/`, { filter: `apply_Hostname.str.contains("${host}", case=False, na=False)`, columns: [] }, '/assetsManager/IpStatusFilter');
  expect(r.status, r.text).toBe(200);
  expect((r.json?.data ?? []).some((d: any) => d.ip === ip)).toBe(true);
  await api.easyRevoke([ip]);
});
