// 流程：IP配發：整批配發｜代號：F05｜頁面：IP配發許可
// F05 資產管理 › IP配發許可：整批配發（畫面版）。API 版在 _api/資產管理/11_補齊.api.spec.ts F05。
// 規格：系統知識/業務流程/資產管理.md F05。重點在核可：一張單 3 筆明細，工具列「整批配發」一次選 3 顆。
// 申請單用 API 建（畫面申請是 F01 的事）；核可用畫面點，第二步用 pom/lib/配發IP.ts 的 整批配發。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, ADMIN, SEED_NET, mark, inTab } from '../../_api/資產管理/_lib';
import { IP配發許可頁 } from '../../../../pom/pages/IP配發許可頁';
import { 整批配發, 確認配發 } from '../../../../pom/lib/配發IP';

test('F05 整批配發：一張單 3 筆明細，畫面整批配發一次核可，3 顆都已配發、一級維運＝申請人', async ({ page }) => {
  test.setTimeout(300_000);
  test.fail(true, '待核對缺陷（Notion「資產管理_IP配發許可_整批配發選不滿IP導致無法確認配發」）：3 筆明細只勾得上 2 顆，確認配發一直是灰的。斷言寫正確行為，缺陷還在＝這支綠；修好會變紅→拿掉這行（架構 §9、D22）');
  const api = await Api.as(page);
  const ips = await api.freeIps(3);
  const m = mark('F05畫面');
  const c = await api.post(`${AM}ip-apply/`, {
    details: ips.map((ip) => ({ IP: true, Hostname: `QA-F05-${ip.split('.')[3]}`, ApplyNotes: m, OsType: 'QA-SEED-Windows' })),
    ApplyName: api.user, ApplyReason: m, ApplyStatus: 'allotment', Attachment: [], Pictures: [], CancelReason: '',
  }, PATH.配發申請);
  expect(c.status, c.text).toBe(201);
  const code: string = c.json.ApplyCode;
  test.info().annotations.push({ type: '單號', description: code });
  try {
    // IP配發許可 › 配發申請 → 審核 → 下一步 → 整批配發選 3 顆 → 確認配發 → 核可
    const 許可 = new IP配發許可頁(page);
    await 許可.開啟();
    await 許可.列操作(code, '審核');
    await 許可.按視窗按鈕('IP配發申請', '下一步');
    await 整批配發(page, `${SEED_NET}.0`, ips.map((ip) => ip.split('.')[3]));
    const done = page.waitForResponse((r) => /allocate-ips\//.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await 確認配發(page, mark('F05畫面核可'));
    expect((await done).status(), '核可送出失敗').toBeLessThan(300);

    // 檢查：配發在背景執行，3 顆都要變已配發、屬於這張單
    for (const ip of ips) {
      const row = await api.waitAllotted(ip, true, 90_000);
      expect.soft(row.ip_apply_code, `${ip} 的申請單號`).toBe(code);
      expect.soft(row.firstipuserlink__username__username, `${ip} 一級維運＝申請人`).toBe(ADMIN);
    }
    expect.soft(await inTab(api, 'ip-apply', 'ApplyStatus', 'approve', code, PATH.配發申請), `${code} 應該在已配發`).toBe(true);
  } finally {
    await api.easyRevoke(ips).catch(() => {});
    await api.draw(code).catch(() => {});
  }
});
