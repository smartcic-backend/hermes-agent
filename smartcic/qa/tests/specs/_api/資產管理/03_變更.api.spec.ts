// 流程：資產負責人變更：申請 → 核可｜代號：F10｜頁面：資產負責人核可、資產負責人變更
// 流程：資產負責人變更：選填欄位全開（一級、二級、設計人員都換）｜代號：F10b｜頁面：資產負責人變更
// 流程：資產負責人變更：退回、抽單｜代號：F11｜頁面：資產負責人變更
// 流程：資產負責人變更：重新申請｜代號：F12｜頁面：資產負責人變更
// 流程：管理者直接變更負責人｜代號：F19｜頁面：IP資產指派/回收
// 資產管理 › 資產負責人變更 → 資產負責人核可：後端 API 狀態機（正常流程）
// 規則來源：種子資料_資產管理.md 4b〔實測確認〕：申請中時一級維運不變；核可當下立刻換人。
//   狀態值：申請中＝apply、變更完成＝approve、已抽單＝draw、已退回＝cancel
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, OTHER, EMP, mark, inTab, observe, expectNot500 } from './_lib';

const first = (row: any) => row.firstipuserlink__username__username;
const second = (row: any) => row.secondipuserlink__username__username ?? '';

async function allocated(api: Api) {
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  return ip;
}

test('F10 一級維運變更 → 核可：申請中不變，核可後換人、單子到變更完成', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const c = await api.newSwap(ip, ADMIN, OTHER, mark('變更'));
  expect(c.status, c.text).toBe(201);
  const code = c.json.SwapCode;
  expect(first(await api.ip(ip))).toBe(ADMIN);
  expect(await inTab(api, 'ip-admin-swap', 'SwapStatus', 'apply', code, PATH.變更核可)).toBe(true);

  const ok = await api.approveSwap(code);
  expect(ok.status, ok.text).toBeLessThan(300);
  expect((await api.swapDoc(code)).json.SwapStatus).toBe('approve');
  expect(first(await api.ip(ip))).toBe(OTHER);
  expect(await inTab(api, 'ip-admin-swap', 'SwapStatus', 'approve', code, PATH.變更核可)).toBe(true);
  await api.easyRevoke([ip]);
});

test('F10 二級維運變更 → 核可：只換二級、一級不動', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const c = await api.newSwap(ip, '', EMP, mark('二級變更'), 'second');
  observe(test.info(), 'ip-admin-swap 二級維運（原本空白）', c);
  if (c.status === 201) {
    expect((await api.approveSwap(c.json.SwapCode)).status).toBeLessThan(300);
    const row = await api.ip(ip);
    expect(first(row)).toBe(ADMIN);
    expect(second(row)).toBe(EMP);
  }
  await api.easyRevoke([ip]);
});

test('F10b 選填全開變更（一級、二級、設計人員同時換）→ 核可：三個角色都換人', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const m = mark('F10b變更');
  // 一級從 ADMIN 改 EMP，二級從空改 OTHER，設計人員從空改 EMP
  const c = await api.post(`${AM}ip-admin-swap/`, {
    SwapReason: m,
    ApplyBy: api.user,
    ApproveBy: '',
    SwapDetail: [
      { SwapTarget: ip, SwapFrom: ADMIN, SwapTo: EMP, SwapRole: 'first' },
      { SwapTarget: ip, SwapFrom: '', SwapTo: OTHER, SwapRole: 'second' },
      { SwapTarget: ip, SwapFrom: '', SwapTo: EMP, SwapRole: 'design' },
    ],
  }, PATH.變更申請);
  expect(c.status, c.text).toBe(201);
  const code = c.json.SwapCode;
  expect(c.json.SwapDetail?.length, 'SwapDetail 應有 3 筆').toBe(3);
  expect(first(await api.ip(ip))).toBe(ADMIN);

  const ok = await api.approveSwap(code);
  expect(ok.status, ok.text).toBeLessThan(300);
  expect((await api.swapDoc(code)).json.SwapStatus).toBe('approve');

  // 驗證核可後三個角色皆換成新的人
  const row = await api.ip(ip);
  expect(first(row), '核可後一級維運').toBe(EMP);
  expect(second(row), '核可後二級維運').toBe(OTHER);
  expect(row.designipuserlink__username__username ?? '', '核可後設計人員').toBe(EMP);

  await api.easyRevoke([ip]);
});

test('F11 變更 → 退回：到已退回、一級維運不變', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newSwap(ip, ADMIN, OTHER, mark('變更退回'))).json.SwapCode;
  const r = await api.cancel(code, 'QA-退回原因', PATH.變更核可);
  expect(r.status, r.text).toBeLessThan(300);
  const doc = (await api.swapDoc(code)).json;
  expect(doc.SwapStatus).toBe('cancel');
  expect(doc.CancelReason).toBe('QA-退回原因');
  expect(first(await api.ip(ip))).toBe(ADMIN);
  await api.easyRevoke([ip]);
});

test('F11 變更 → 抽單：到已抽單、一級維運不變', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newSwap(ip, ADMIN, OTHER, mark('變更抽單'))).json.SwapCode;
  const r = await api.draw(code, PATH.變更申請);
  expect(r.status, r.text).toBeLessThan(300);
  expect((await api.swapDoc(code)).json.SwapStatus).toBe('draw');
  expect(first(await api.ip(ip))).toBe(ADMIN);
  await api.easyRevoke([ip]);
});

test('變更 → 修改（PATCH／PUT）', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const m = mark('變更修改');
  const code = (await api.newSwap(ip, ADMIN, OTHER, m)).json.SwapCode;
  const p = await api.call('PATCH', `${AM}ip-admin-swap/${code}/`, { SwapReason: m + '-PATCH' }, PATH.變更申請);
  expectNot500(p, 'PATCH ip-admin-swap/:code 只改原因');
  if (p.status < 300) expect((await api.swapDoc(code)).json.SwapReason).toBe(m + '-PATCH');
  const full = (await api.swapDoc(code)).json;
  const u = await api.call('PUT', `${AM}ip-admin-swap/${code}/`, { ...full, SwapReason: m + '-PUT' }, PATH.變更申請);
  expectNot500(u, 'PUT ip-admin-swap/:code');
  if (u.status < 300) expect((await api.swapDoc(code)).json.SwapReason).toBe(m + '-PUT');
  await api.draw(code, PATH.變更申請);
  await api.easyRevoke([ip]);
});

// 畫面「重新申請」11-03 抓到的請求：POST ip-admin-swap/，內容＝原單的原因與明細，沒有帶原單號
for (const [from, how] of [['已抽單', 'draw'], ['已退回', 'cancel']] as const) {
  test(`F12 ${from}重新申請：新單號在申請中、原單留在${from}（使用者 11-03：屬正常）`, async ({ page }) => {
    const api = await Api.as(page);
    const ip = await allocated(api);
    const m = mark('變更重申');
    const code = (await api.newSwap(ip, ADMIN, OTHER, m)).json.SwapCode;
    if (how === 'draw') await api.draw(code, PATH.變更申請);
    else await api.cancel(code, 'QA-退回', PATH.變更核可);
    const old = (await api.swapDoc(code)).json;
    const again = await api.post(`${AM}ip-admin-swap/`, {
      SwapReason: old.SwapReason, ApplyBy: api.user,
      SwapDetail: old.SwapDetail.map((d: any) => ({ SwapTarget: d.SwapTarget, SwapFrom: d.SwapFrom, SwapTo: d.SwapTo, SwapRole: d.SwapRole })),
    }, PATH.變更申請);
    expect(again.status, again.text).toBe(201);
    try {
      expect(again.json.SwapCode).not.toBe(code);
      expect(await inTab(api, 'ip-admin-swap', 'SwapStatus', 'apply', again.json.SwapCode, PATH.變更申請)).toBe(true);
      expect(await inTab(api, 'ip-admin-swap', 'SwapStatus', how, code, PATH.變更申請), `原單應該留在${from}`).toBe(true);
    } finally {
      await api.draw(again.json.SwapCode, PATH.變更申請);
      await api.easyRevoke([ip]);
    }
  });
}

test('N1 申請中的變更單不能用 API 刪除', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const code = (await api.newSwap(ip, ADMIN, OTHER, mark('變更刪除'))).json.SwapCode;
  const d = await api.call('DELETE', `${AM}ip-admin-swap/${code}/`, undefined, PATH.變更申請);
  try {
    expect(d.status, `申請中的變更單被 API 刪掉了：${d.text}`).toBeGreaterThanOrEqual(400);
    expect((await api.swapDoc(code)).json?.SwapStatus).toBe('apply');
  } finally {
    if (d.status >= 300) await api.draw(code, PATH.變更申請);
    await api.easyRevoke([ip]);
  }
});

test('F19 管理者直接變更（easy-admin-swap）：一級維運立刻換人', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const r = await api.post(`${AM}admin-swap/easy-admin-swap/`, { custom_reason: mark('直接變更'), SwapDetail: [{ SwapTarget: ip, SwapFrom: ADMIN, SwapTo: OTHER, SwapRole: 'first' }] }, PATH.指派回收);
  expect(r.status, r.text).toBe(201);
  expect(first(await api.ip(ip))).toBe(OTHER);
  await api.easyRevoke([ip]);
});

test('變更的「原負責人」跟系統不符要擋（10/16 實測訊息）', async ({ page }) => {
  const api = await Api.as(page);
  const ip = await allocated(api);
  const r = await api.newSwap(ip, OTHER, EMP, mark('變更不符'));
  expect(r.status).toBe(400);
  expect(r.text).toContain('與系統資料不符合');
  await api.easyRevoke([ip]);
});
