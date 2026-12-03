// 流程：確認／無法確認 → 歷次盤點｜代號：F26b｜頁面：—
// F26b 資產管理 › 資產盤點確認：確認／無法確認後，歷次盤點有這筆紀錄（API 版）。畫面版在 _flow/資產管理/F26b_歷次盤點.flow.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F26b（使用者 11-20：確認或無法確認後，歷次盤點有沒有那筆紀錄）。
// 畫面「歷次盤點」視窗（歷史盤點紀錄-<IP>）打 GET confirm-check-record/?ip__ip=<IP>，欄位：盤點名稱、確認時間、確認者…（11-20 probe）。
import { test, expect } from '../../../fixtures';
import { Api, AM, ADMIN, PATH, mark } from './_lib';
import { 建盤點, 刪盤點 } from '../../_flow/資產管理/_畫面共用';

const 歷次 = async (api: Api, ip: string) => {
  const r = await api.get(`${AM}confirm-check-record/?ip__ip=${ip}`, PATH.盤點確認);
  expect(r.status, r.text).toBe(200);
  return (Array.isArray(r.json) ? r.json : r.json?.results ?? []) as any[];
};

test('F26b 確認 1 顆、無法確認 1 顆 → 兩顆的歷次盤點都有這次盤點、確認者／時間／原因正確', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('歷次');
  const [ok, no] = await api.freeIps(2);
  expect((await api.allocate([ok, no], ADMIN, m, `${m}-H`)).status).toBe(201);
  let id = 0;
  try {
    id = (await 建盤點(api, m)).id;
    const rec = async (ip: string) => (await 歷次(api, ip)).find((r) => r.request_id === id);
    const rOk = await rec(ok), rNo = await rec(no);
    expect(rOk, `${ok} 的歷次盤點沒有這次盤點`).toBeTruthy();
    expect(rOk.check_confirm).toBe(false);

    // 無法確認原因：空環境要先建一筆（同 06）
    let reasons = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
    if (!(reasons?.results ?? reasons ?? []).length) {
      expect((await api.post(`${AM}cant-check-reason-enum/`, { reason_name: 'QA-資產已移轉' }, PATH.盤點建立)).status).toBe(201);
      reasons = (await api.get(`${AM}cant-check-reason-enum/`, PATH.盤點確認)).json;
    }
    const reason = (reasons?.results ?? reasons)[0];

    expect((await api.post(`${AM}confirm-check-record/check/${rOk.id}/`, {}, PATH.盤點確認)).status).toBeLessThan(300);
    expect((await api.post(`${AM}confirm-check-record/can-not-check-reason/`, [{ record_id: rNo.id, reason_id: reason.id }], PATH.盤點確認)).status).toBeLessThan(300);

    // 歷次盤點：確認的那顆＝已確認、確認者 admin、有確認時間
    await expect.poll(async () => (await rec(ok))?.check_confirm, { timeout: 60_000, message: '確認後歷次盤點沒變已確認' }).toBe(true);
    const h1 = await rec(ok);
    expect(h1.check_by_username).toBe(ADMIN);
    expect(h1.check_at, '確認時間是空的').toBeTruthy();
    // 無法確認的那顆：原因＝選的原因（背景處理，10/08 實測）
    await expect.poll(async () => (await rec(no))?.cant_check_reason_id, { timeout: 60_000, message: '無法確認後歷次盤點沒有原因' }).toBe(reason.id);
    expect((await rec(no)).check_by_username).toBe(ADMIN);
  } finally {
    if (id) await 刪盤點(api, id);
    await api.easyRevoke([ok, no]);
  }
});
