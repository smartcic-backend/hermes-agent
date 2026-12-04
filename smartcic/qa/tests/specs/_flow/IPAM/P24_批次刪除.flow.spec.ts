// 流程：批次刪除：Private Pool、SD 私有網路配發｜代號：P24｜頁面：IPAM行網IP Pool管理｜模組：IPAM行動網路管理
// P24 IPAM行動網路管理 › 批次刪除：Private Pool、SD 私有網路配發（畫面版）。API 版在 _api/IPAM/04_批次刪除（.api.spec.ts）。
// 規格：系統知識/業務流程/IPAM.md P24。預期結果來源：操作說明「勾選一列後工具列會出現批次刪除，按下並確認後，勾選的網段會一起刪除」。
// 〔實測 11-13 probe〕Private Pool 頁籤 → 左欄 MQN_IP-table → 搜「請輸入欲搜尋的網段」→ 勾 → 批次刪除 → 提醒「確認刪除？」→ 確認 → 刪除成功。
// SD：admin 選單權限沒有 /sdAllocate，打網址被導到 #/404（11-13 access-rights 查過）→ 先 skip，權限恢復後拿掉 skip。
// 〔問〕QC-22：回覆前只用沒配發過的網段（100.91.0.0 起 3 段 /24）。
import { test, expect, type Page } from '@playwright/test';
import { Ipam, PRIV_LIST, P24 } from '../../_api/IPAM/_lib';
import { 勾選後批量刪除 } from '../../../../pom/lib/批量刪除';

const rowsOf = (j: any) => (Array.isArray(j) ? j : j?.results ?? []);

test('P24 Private Pool：勾 2 段 → 批次刪除 → 這 2 段刪掉、沒勾的還在', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Ipam.as(page);
  const mine = async () => rowsOf((await api.get(PRIV_LIST)).json).filter((x: any) => String(x.subnet).startsWith(P24.privPrefix)).map((x: any) => x.subnet).sort();
  expect(await mine(), '100.91.* 有殘留（上次沒清乾淨），先清掉再跑').toEqual([]);
  try {
    const r = await api.post('/ipamapi/ipam/private-ip-pools/auto-split/', P24.privBody);
    expect(r.status, r.text).toBe(201);
    const 進Private = async (p: Page) => {
      await p.getByText('Private Pool', { exact: true }).first().click();
      await p.getByText('MQN_IP-table', { exact: true }).first().click();
    };
    const res = await 勾選後批量刪除(page, { url: '/ipamMobile/#/pool', 進頁後: 進Private, 關鍵字欄: '請輸入欲搜尋的網段', 標記: P24.privPrefix, 勾: [P24.priv(0), P24.priv(1)], 按鈕: /批次刪除/ });
    expect(res.確認文字).toContain('確認刪除');
    expect(res.訊息).toContain('成功');
    test.info().annotations.push({ type: '畫面送出的刪除', description: res.deletes.join(' ; ') || '（沒抓到）' });
    await expect.poll(mine, { timeout: 30_000, message: '只剩沒勾的第 3 段' }).toEqual([P24.priv(2)]);
  } finally {
    for (const x of rowsOf((await api.get(PRIV_LIST)).json).filter((x: any) => String(x.subnet).startsWith(P24.privPrefix))) await api.call('DELETE', `/ipamapi/ipam/private-ip-pools/${x.id}/`);
  }
});

test('P24 SD 私有網路配發：勾 2 段 → 批次刪除', async () => {
  test.skip(true, '環境限制（11-13）：admin 選單權限沒有 /sdAllocate，頁面被導到 #/404；API 版 04_批次刪除 照跑');
});
