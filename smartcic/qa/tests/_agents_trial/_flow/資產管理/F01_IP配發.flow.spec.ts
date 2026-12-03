// 流程：IP配發：申請 → 核可｜代號：F01｜頁面：IP配發申請、IP配發許可
// F01 資產管理 › IP配發：申請 → 核可（畫面版）。API 版在 _api/資產管理/01_配發.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F01。前置、清理用 API（_lib.ts 的 Api）；申請、核可用畫面點。
// 核可第二步（網段樹＋IP 方塊）用 pom/lib/配發IP.ts（產頁面物件 session 11-03 晚在 .89 實測）。
import { test, expect } from '@playwright/test';
import { Api, PATH, ADMIN, SEED_NET, mark, inTab } from '../../_api/資產管理/_lib';
import { IP配發申請頁 } from '../../../../pom/pages/IP配發申請頁';
import { IP配發許可頁 } from '../../../../pom/pages/IP配發許可頁';
import { 單筆配發, 確認配發 } from '../../../../pom/lib/配發IP';
import { 關收據 } from './_畫面共用';

test('F01 IP配發：畫面申請 → 畫面核可，IP 已配發、一級維運＝申請人、單子在已配發', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const m = mark('F01畫面');
  const host = 'QA-F01-' + ip.split('.')[3];
  const 已配發數 = async () => (await api.aggRows('network-ip-status', `allotted = 'True' and ip = '%${SEED_NET}.'`)).length;
  const before = await 已配發數();
  let code = '';
  try {
    // 1. IP配發申請 › 新增 → 申請說明 → 下一步 → 新增明細 → 送出申請
    const 申請 = new IP配發申請頁(page);
    await 申請.開啟();
    await 申請.按頁面按鈕('新增');
    await 申請.填視窗('新增IP配發申請表', { 申請說明: m });
    await 申請.按視窗按鈕('新增IP配發申請表', '下一步');
    await 申請.按視窗按鈕('新增IP配發申請表', '新增'); // 明細的「新增」（名稱前的圖示字元 按視窗按鈕 會忽略）
    await 申請.填視窗('（無標題）｜新增', {
      一級維運: ADMIN, 設計人員: ADMIN, Hostname: host, 作業系統: 'QA-SEED-Windows',
      系統名稱: m, 機房位置: 'QA-SEED-機房A', 設備類型: '實體設備', 系統用途: m,
    });
    await 申請.按視窗按鈕('（無標題）｜新增', '新增單筆');
    const sent = page.waitForResponse((r) => /\/ip-apply\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST', { timeout: 60_000 });
    await 申請.按視窗按鈕('新增IP配發申請表', '送出申請');
    const res = await sent;
    expect(res.status(), '送出申請失敗').toBe(201);
    code = (await res.json()).ApplyCode;
    test.info().annotations.push({ type: '單號', description: code });
    await 關收據(申請, 'IP配發申請表單-<單號>');
    expect(await inTab(api, 'ip-apply', 'ApplyStatus', 'allotment', code, PATH.配發申請), `${code} 送出後應該在申請中`).toBe(true);

    // 2. IP配發許可 › 配發申請 → 審核 → 下一步 → 單筆配發選這顆 IP → 確認配發 → 核可
    const 許可 = new IP配發許可頁(page);
    await 許可.開啟();
    await 許可.列操作(code, '審核');
    await 許可.按視窗按鈕('IP配發申請', '下一步');
    await 單筆配發(page, 0, `${SEED_NET}.0`, ip.split('.')[3]);
    const done = page.waitForResponse((r) => /allocate-ips\//.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await 確認配發(page, mark('F01畫面核可'));
    expect((await done).status(), '核可送出失敗').toBeLessThan(300);

    // 檢查：配發在背景執行，等 IP 真的變已配發
    const row = await api.waitAllotted(ip, true, 90_000);
    expect.soft(row.ip_apply_code, 'IP 的申請單號').toBe(code);
    expect.soft(row.firstipuserlink__username__username, '一級維運＝申請人').toBe(ADMIN);
    expect.soft(row.hostname, 'Hostname＝申請時填的').toBe(host);
    expect.soft(await inTab(api, 'ip-apply', 'ApplyStatus', 'approve', code, PATH.配發申請), `${code} 應該在已配發`).toBe(true);
    expect.soft(await inTab(api, 'ip-apply', 'ApplyStatus', 'allotment', code, PATH.配發申請), `${code} 不應該還在申請中`).toBe(false);
    expect.soft(await 已配發數(), `${SEED_NET}.0/24 已配發數要 +1`).toBe(before + 1);

    // 畫面：IP配發申請 › 已配發 看得到這張單
    await 申請.開啟();
    await 申請.切換分頁('已配發');
    await 申請.篩選文字('申請序號', code);
    expect.soft((await 申請.讀取資料列()).some((r) => r.includes(code)), `IP配發申請 › 已配發 找不到 ${code}`).toBe(true);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
    if (code) await api.draw(code).catch(() => {});
  }
});
