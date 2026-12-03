// 流程：網段：新增 → 刪除｜代號：F20｜頁面：網段管理
// 流程：刪除有已配發 IP 的網段｜代號：F21｜頁面：—
// 資產管理 › 網段管理：建立 → 自動產生 IP → 修改 → 刪除（IP 跟著消失）
// 規則來源：種子資料_資產管理.md 第 2 題〔實測確認〕：建網段後 IP 自動產生（未配發）；刪網段後 IP 紀錄跟著消失。
// 用 198.51.100.0/24（文件網段），測完刪掉；種子網段 192.0.2.0 不動。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, mark, expectNot500 } from './_lib';

const NET = '198.51.100.0';

test('F20 網段 建立 → IP 自動產生 → 修改 → 刪除 → IP 消失', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const m = mark('網段');
  const findSeg = async () => ((await api.get(`${AM}network-segment/?page=1&size=200&search=${NET}`, PATH.網段管理)).json?.results ?? []).find((s: any) => s.Network === NET);

  // 上次沒清乾淨就先刪
  // 包含 198.51.100.x 的網段（含權限測試可能留下的 /25）都先刪
  for (const s of ((await api.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).filter((x: any) => String(x.Network).startsWith('198.51.100.')))
    await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理);

  const b = await api.post(`${AM}network-segment-build/run/`, { Network: NET, Description: m, Mask: '255.255.255.0', Gateway: '198.51.100.1', DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理);
  expect(b.status, b.text).toBe(200);

  // IP 由背景工作產生，輪詢等它出現
  await expect.poll(async () => (await api.aggRows('network-ip-status', `ip = '%198.51.100.'`)).length, { timeout: 120_000, intervals: [2000] }).toBeGreaterThan(200);
  const seg = await findSeg();
  expect(seg, '網段列表找不到剛建的網段').toBeTruthy();
  expect((await api.ip('198.51.100.50')).allotted).toBe(false);

  const one = await api.get(`${AM}network-segment/${seg.id}/`, PATH.網段管理);
  expect(one.status).toBe(200);
  expect(one.json.Description).toBe(m);

  const p = await api.call('PATCH', `${AM}network-segment/${seg.id}/`, { Description: m + '-PATCH' }, PATH.網段管理);
  expectNot500(p, 'PATCH network-segment/:id');
  if (p.status < 300) expect((await api.get(`${AM}network-segment/${seg.id}/`, PATH.網段管理)).json.Description).toBe(m + '-PATCH');
  const u = await api.call('PUT', `${AM}network-segment/${seg.id}/`, { ...one.json, Description: m + '-PUT' }, PATH.網段管理);
  expectNot500(u, 'PUT network-segment/:id');
  if (u.status < 300) expect((await api.get(`${AM}network-segment/${seg.id}/`, PATH.網段管理)).json.Description).toBe(m + '-PUT');

  // 網段樹看得到（用 json 找：text 只留前 2000 字，有匯入資料時樹很大，198.51.100 排在後面）
  const tree = await api.get(`${AM}nt-ip-status-tree/tree/`, PATH.指派回收);
  expect(tree.status).toBe(200);
  expect(JSON.stringify(tree.json)).toContain('198.51.100');

  const d = await api.call('DELETE', `${AM}network-segment/${seg.id}/`, undefined, PATH.網段管理);
  expect(d.status, d.text).toBeLessThan(300);
  await expect.poll(async () => (await api.aggRows('network-ip-status', `ip = '%198.51.100.'`)).length, { timeout: 60_000 }).toBe(0);
  expect(await findSeg()).toBeFalsy();
});

// F21（使用者 11-03）：網段裡還有已配發的 IP 就要擋，回收完才能刪。用 198.51.100.80/29 自建自刪（不碰種子網段）。
test('F21 網段裡有已配發 IP：刪網段要擋，網段和 IP 都還在；回收後再刪成功', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const NET29 = '198.51.100.80';
  const ip = '198.51.100.83';
  const IPS = `ip = '%198.51.100.8'`; // .80～.87
  const segs = async () => ((await api.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).filter((s: any) => String(s.Network).startsWith('198.51.100.'));
  for (const s of await segs()) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理);
  try {
    const b = await api.post(`${AM}network-segment-build/run/`, { Network: NET29, Description: mark('F21'), Mask: '255.255.255.248', Gateway: '198.51.100.81', DNS1: '', DNS2: '', allotment_user: 1, custody_user: null, Location: 'QA', keep_ips: [] }, PATH.網段管理);
    expect(b.status, b.text).toBe(200);
    await expect.poll(async () => (await api.aggRows('network-ip-status', IPS)).length, { timeout: 120_000, intervals: [2000], message: '新網段的 8 顆 IP 沒產生' }).toBe(8);
    expect((await api.allocate([ip], ADMIN)).status).toBe(201);
    const seg = (await segs()).find((s: any) => s.Network === NET29);
    expect(seg, '網段列表找不到剛建的網段').toBeTruthy();

    const d = await api.call('DELETE', `${AM}network-segment/${seg.id}/`, undefined, PATH.網段管理);
    expect(d.status, `網段裡有已配發 IP 卻刪得掉：${d.text}`).toBeGreaterThanOrEqual(400);
    expectNot500(d, '刪除有已配發 IP 的網段');
    expect.soft((await segs()).some((s: any) => s.Network === NET29), '被擋時網段應該還在').toBe(true);
    expect.soft((await api.ip(ip)).allotted, '被擋時 IP 應該仍已配發').toBe(true);

    expect((await api.easyRevoke([ip])).status).toBe(201);
    await api.waitAllotted(ip, false);
    const d2 = await api.call('DELETE', `${AM}network-segment/${seg.id}/`, undefined, PATH.網段管理);
    expect(d2.status, `回收完應該刪得掉：${d2.text}`).toBeLessThan(300);
    await expect.poll(async () => (await api.aggRows('network-ip-status', IPS)).length, { timeout: 60_000, message: '刪掉網段後 IP 應消失' }).toBe(0);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
    for (const s of await segs().catch(() => [])) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理).catch(() => {});
  }
});
