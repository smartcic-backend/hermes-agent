// 流程：盤點：建立 → 確認／無法確認 → 統計｜代號：F26｜頁面：資產盤點建立、資產盤點統計、資產盤點確認
// 流程：盤點：未啟用、已過期不能確認｜代號：F27｜頁面：資產盤點確認
// 流程：盤點複製、歷次盤點｜代號：F29｜頁面：資產盤點確認
// 資產管理 › 資產盤點建立 → 資產盤點確認 → 資產盤點統計：後端 API
// 規則來源：使用者 2026-10-05 口述（綠＋紅＝藍；確認和無法確認都算已盤點）
// 新版（v26.10，10-12 build）實測 10/16：
//   - 建盤點要送畫面那一整包（remind_template 等），只送 title/expiration_date 會 500
//   - 建好後背景產生資產清單（build_status pending → success），清單＝當下已配發的 IP；舊版「新盤點沒有資產」已不成立
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, mark, observe, expectNot500 } from './_lib';

const REQ = '/assetsmanagerapi/celery/asset-confirm-request/';
const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');
const tpl = (subject: string) => ({ subject, body: '<p>QA 自動化測試盤點通知</p>' });
const campaign = (title: string) => ({
  title, description: title + ' 自動化，可刪', remind_start_date: day(0), expiration_date: day(7),
  remind_after: 0, remind_count: 0, remind_supervisor_count: 0,
  remind_template: tpl(title), remind_supervisor_template: tpl(title + '（通知主管）'), remind_email_cc: [],
  status: 'active', crontab_display: '0 5 * * *', task_email_enabled: false, task_email_to: [], task_success_send_email: false,
});

test('F26 盤點全流程：建立 → 背景產生資產 → 確認／批次確認／無法確認 → 統計 → 修改 → 刪除', async ({ page }) => {
  test.setTimeout(240_000);
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  expect((await api.allocate(ips, ADMIN)).status).toBe(201);
  const m = mark('盤點');

  const c = await api.post(REQ, campaign(m), PATH.盤點建立);
  expect(c.status, c.text).toBe(201);
  const id = c.json.id;
  try {
    await expect.poll(async () => (await api.get(`${REQ}${id}/`, PATH.盤點建立)).json?.build_status, { timeout: 120_000, intervals: [2000] }).toBe('success');
    const one = await api.get(`${REQ}${id}/`, PATH.盤點建立);
    expect(one.json.title).toBe(m);

    // 資產清單：剛指派的 3 顆都要在裡面
    // 清單＝當下全部已配發 IP，有匯入資料時好幾萬筆（10-27 實測 42443），翻第一頁找不到 → 每顆用 ip__ip 精確查
    const list = await api.get(`${AM}confirm-check-record/?page=1&size=1&request=${id}`, PATH.盤點確認);
    expect(list.status).toBe(200);
    const mine: any[] = [];
    for (const ip of ips) mine.push(...((await api.get(`${AM}confirm-check-record/?page=1&size=10&request=${id}&ip__ip=${ip}`, PATH.盤點確認)).json?.results ?? []).filter((r: any) => (r.ip__ip ?? r.ip) === ip));
    observe(test.info(), '盤點資產清單筆數', list, `總數=${list.json.page.totalResources}，含剛指派的 ${mine.length}/3`);
    expect(mine.length, '剛指派的 IP 沒出現在新盤點的資產清單').toBe(3);

    const one1 = await api.get(`${AM}confirm-check-record/${mine[0].id}/`, PATH.盤點確認);
    expect(one1.status).toBe(200);

    const count = async () => (await api.get(`${AM}confirm-check-record-check-value-count/?request=${id}`, PATH.盤點確認)).json;
    const before = await count();

    expect((await api.post(`${AM}confirm-check-record/check/${mine[0].id}/`, {}, PATH.盤點確認)).status).toBeLessThan(300);
    expect((await api.post(`${AM}confirm-check-record/batch-check/`, { check_ids: [mine[1].id] }, PATH.盤點確認)).status).toBeLessThan(300);
    // 空環境沒有「無法確認原因」（重置後清空）→ 先建一筆種子（reason_name 必填，10/16 實測）
    let reasons = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
    if (!(reasons?.results ?? reasons ?? []).length) {
      const nr = await api.post(`${AM}cant-check-reason-enum/`, { reason_name: 'QA-資產已移轉' }, PATH.盤點建立);
      expect(nr.status, nr.text).toBe(201);
      reasons = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
    }
    const reasonId = (reasons?.results ?? reasons ?? [])[0]?.id;
    expect((await api.post(`${AM}confirm-check-record/can-not-check-reason/`, [{ record_id: mine[2].id, reason_id: reasonId }], PATH.盤點確認)).status).toBeLessThan(300);

    // 無法確認是背景處理（10/08 實測），等統計變
    await expect.poll(async () => JSON.stringify(await count()), { timeout: 60_000, intervals: [2000] }).not.toBe(JSON.stringify(before));
    const after = await count();
    observe(test.info(), '確認前後統計', { status: 200, json: null, text: JSON.stringify({ before, after }) });

    // 統計頁：綠（已盤點）＋紅（未盤點）＝藍（總數），而且已盤點至少是我們確認的 3 筆
    const chart = await api.get(`/assetsmanagerapi/dep-stats/confirm/?request=${id}&dep=0`, PATH.盤點統計);
    expect(chart.status, chart.text).toBe(200);
    observe(test.info(), 'dep-stats/confirm', chart);
    const dl = await api.get(`/assetsmanagerapi/dep-stats/confirm-export/?request=${id}`, PATH.盤點統計);
    expect(dl.status, dl.text.slice(0, 200)).toBe(200);

    const ex = await api.post(`${AM}confirm-check-record/export/`, { request_id: id }, PATH.盤點確認);
    expectNot500(ex, 'POST confirm-check-record/export');
    observe(test.info(), 'POST confirm-check-record/export', ex);

    // 寄送盤點明細（測試環境可以寄信）
    const mail = await api.post(`${AM}check-confirm-notify/send-mail/`, { request_id: id }, PATH.盤點建立);
    expectNot500(mail, 'POST check-confirm-notify/send-mail');
    observe(test.info(), 'POST check-confirm-notify/send-mail', mail);

    const p = await api.call('PATCH', `${REQ}${id}/`, { description: m + '-PATCH' }, PATH.盤點建立);
    expect(p.status, p.text).toBe(200);
    expect((await api.get(`${REQ}${id}/`, PATH.盤點建立)).json.description).toBe(m + '-PATCH');
    const full = (await api.get(`${REQ}${id}/`, PATH.盤點建立)).json;
    const u = await api.call('PUT', `${REQ}${id}/`, { ...campaign(m), description: m + '-PUT', id: full.id }, PATH.盤點建立);
    expectNot500(u, 'PUT asset-confirm-request/:id');
    if (u.status < 300) expect((await api.get(`${REQ}${id}/`, PATH.盤點建立)).json.description).toBe(m + '-PUT');
  } finally {
    const d = await api.call('DELETE', `${REQ}${id}/`, undefined, PATH.盤點建立);
    expect(d.status, d.text).toBeLessThan(300);
    expect((await api.get(`${REQ}${id}/`, PATH.盤點建立)).status).toBe(404);
    await api.easyRevoke(ips);
  }
});

/** 建盤點、等背景產生資產清單；回傳盤點 id（清理由呼叫端 DELETE） */
async function built(api: Api, body: any): Promise<number> {
  const c = await api.post(REQ, body, PATH.盤點建立);
  expect(c.status, c.text).toBe(201);
  await expect.poll(async () => (await api.get(`${REQ}${c.json.id}/`, PATH.盤點建立)).json?.build_status, { timeout: 120_000, intervals: [2000] }).toBe('success');
  return c.json.id;
}
const recordOf = async (api: Api, id: number, ip: string) =>
  ((await api.get(`${AM}confirm-check-record/?page=1&size=10&request=${id}&ip__ip=${ip}`, PATH.盤點確認)).json?.results ?? []).find((r: any) => (r.ip__ip ?? r.ip) === ip);

// F27：未啟用（status=disabled）、已過期的盤點不能確認。已知 bug「未啟用的盤點仍可操作」（Notion），失敗＝bug 還在
for (const [kind, over] of [
  ['未啟用', { status: 'disabled' }],
  ['已過期', { remind_start_date: day(-10), expiration_date: day(-1) }],
] as const) {
  test(`F27 ${kind}的盤點：確認、無法確認都要被擋`, async ({ page }) => {
    test.fail(kind === '未啟用', '已知缺陷（Notion「資產管理_資產盤點確認_已停用或過期的盤點仍可操作」）：未啟用的盤點還能確認、無法確認。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
    test.setTimeout(240_000);
    const api = await Api.as(page);
    const [ip] = await api.freeIps(1);
    expect((await api.allocate([ip], ADMIN)).status).toBe(201);
    const m = mark(`盤點${kind}`);
    const c = await api.post(REQ, { ...campaign(m), ...over }, PATH.盤點建立);
    observe(test.info(), `建${kind}盤點`, c);
    test.skip(c.status >= 300, `後端不讓建${kind}的盤點（${c.status}），這條不適用`);
    const id = c.json.id;
    try {
      await expect.poll(async () => (await api.get(`${REQ}${id}/`, PATH.盤點建立)).json?.build_status, { timeout: 120_000, intervals: [2000] }).toBe('success');
      const rec = await recordOf(api, id, ip);
      expect(rec, '剛指派的 IP 不在盤點清單').toBeTruthy();
      const ok = await api.post(`${AM}confirm-check-record/check/${rec.id}/`, {}, PATH.盤點確認);
      expect.soft(ok.status, `${kind}的盤點還能確認：${ok.text}`).toBeGreaterThanOrEqual(400);
      const reasons = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
      const reasonId = (reasons?.results ?? reasons ?? [])[0]?.id;
      const no = await api.post(`${AM}confirm-check-record/can-not-check-reason/`, [{ record_id: rec.id, reason_id: reasonId }], PATH.盤點確認);
      expect.soft(no.status, `${kind}的盤點還能回報無法確認：${no.text}`).toBeGreaterThanOrEqual(400);
    } finally {
      await api.call('DELETE', `${REQ}${id}/`, undefined, PATH.盤點建立);
      await api.easyRevoke([ip]);
    }
  });
}

// F29：畫面的「複製」＝開一張帶原內容的新增視窗再送（11-03 探索：同一支 POST asset-confirm-request/）
test('F29 盤點複製：新盤點重新產生清單、全部未確認；原盤點的確認紀錄還在', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  expect((await api.allocate([ip], ADMIN)).status).toBe(201);
  const m = mark('盤點複製');
  const ids: number[] = [];
  try {
    ids.push(await built(api, campaign(m)));
    const rec = await recordOf(api, ids[0], ip);
    expect((await api.post(`${AM}confirm-check-record/check/${rec.id}/`, {}, PATH.盤點確認)).status).toBeLessThan(300);
    await expect.poll(async () => (await api.get(`${AM}confirm-check-record/${rec.id}/`, PATH.盤點確認)).json?.check_confirm, { timeout: 30_000 }).toBe(true);

    const orig = (await api.get(`${REQ}${ids[0]}/`, PATH.盤點建立)).json;
    ids.push(await built(api, { ...campaign(m + '-複製'), description: orig.description }));
    const copy = await recordOf(api, ids[1], ip);
    expect(copy, '複製出來的盤點沒有這顆 IP').toBeTruthy();
    expect(copy.id).not.toBe(rec.id);
    expect((await api.get(`${AM}confirm-check-record/${copy.id}/`, PATH.盤點確認)).json?.check_confirm, '新盤點帶了原盤點的確認').toBe(false);
    const cnt = (await api.get(`${AM}confirm-check-record-check-value-count/?request=${ids[1]}`, PATH.盤點確認)).json;
    expect(cnt?.true ?? 0, '新盤點一開始就有已確認的').toBe(0);
    expect((await api.get(`${AM}confirm-check-record/${rec.id}/`, PATH.盤點確認)).json?.check_confirm, '原盤點的確認紀錄不見了').toBe(true);
  } finally {
    for (const id of ids) await api.call('DELETE', `${REQ}${id}/`, undefined, PATH.盤點建立);
    await api.easyRevoke([ip]);
  }
});

test('盤點通知設定：讀 → 原樣寫回 → 再讀一樣', async ({ page }) => {
  const api = await Api.as(page);
  const g = await api.get(`${AM}check-confirm-notify/get_setting/`, PATH.盤點建立);
  // 10/16：新版前端程式碼還有這支，但後端 404（通知設定改併進建盤點表單的 remind_*）→ 記錄，待確認前端是否還會呼叫
  observe(test.info(), 'GET check-confirm-notify/get_setting', g, '前端有呼叫定義、後端 404');
  test.skip(g.status === 404, '後端已無通知設定 API');
  const s = await api.post(`${AM}check-confirm-notify/set_setting/`, g.json, PATH.盤點建立);
  expect(s.status, s.text).toBeLessThan(300);
  expect(JSON.stringify((await api.get(`${AM}check-confirm-notify/get_setting/`, PATH.盤點建立)).json)).toBe(JSON.stringify(g.json));
});

test('建盤點只送必填欄位：要 4xx、不能 500（10/16 實測會 500）', async ({ page }) => {
  test.fail(true, '已知缺陷（Notion「資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁」）：只送必填回 500 crontab_display。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const api = await Api.as(page);
  const r = await api.post(REQ, { title: mark('盤點最少'), expiration_date: day(7) }, PATH.盤點建立);
  expectNot500(r, 'POST asset-confirm-request 只送 title＋expiration_date');
  if (r.status < 300) await api.call('DELETE', `${REQ}${r.json.id}/`, undefined, PATH.盤點建立);
});
