// 手寫（2026-10-14）：IPAM 兩個儀表板。不是 Highcharts 圖表頁（gen_chart_pom 不適用），是數字區塊＋表格。這裡不放 expect。
// 〔實測〕版面：「計算單位：/24」、Pool 總資源 N、配發狀態（配發／規劃／剩餘）、可支援配發能力、Top 6 Pool 表格
//   （Pool、總容量、配發量、規劃量、使用率、剩餘）、服務類型（或 Public／Private Pool）使用量分析。
// 已知疑點：儀表板以 /24 為單位，小於 /24 的配發顯示 0（見 reports/2026-10-14/IPAM_問題清單.md），冒煙測試不驗數字。
import type { Page } from '@playwright/test';

export type IPAM儀表板設定 = { path: string; dataApi: string };

export class IPAM儀表板頁 {
  constructor(readonly page: Page, readonly cfg: IPAM儀表板設定) {}

  async 開啟() {
    const done = this.page.waitForResponse((r) => r.url().includes(this.cfg.dataApi) && r.request().method() === 'GET', { timeout: 60_000 });
    await this.page.goto(this.cfg.path);
    const r = await done;
    if (r.status() >= 400) throw new Error(`儀表板 API 回 ${r.status()}：${new URL(r.url()).pathname}`);
    await this.page.waitForTimeout(1000);
  }

  async 全文() {
    return (await this.page.locator('.mainContent').innerText()).replace(/\s+/g, ' ');
  }

  /** 「… 總資源 N」的 N */
  async 讀取總資源(): Promise<number | null> {
    const m = (await this.全文()).match(/總資源\s*([\d,]+)/);
    return m ? Number(m[1].replace(/,/g, '')) : null;
  }

  /** 配發狀態區塊：配發、規劃、剩餘 */
  async 讀取配發狀態() {
    const t = await this.全文();
    const n = (k: string) => Number((t.match(new RegExp(`配發狀態.*?${k}\\s*([\\d,]+)`)) || [])[1]?.replace(/,/g, '') ?? NaN);
    return { 配發: n('配發'), 規劃: n('規劃'), 剩餘: n('剩餘') };
  }

  /** Top 6 Pool 表格每一列（第一格是 Pool 網段） */
  async 讀取Top表格(): Promise<string[][]> {
    return this.page.locator('.mainContent .el-table__body tr').evaluateAll((trs) =>
      trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => (td.textContent || '').replace(/\s+/g, ' ').trim())),
    );
  }
}

export const IPAM固網儀表板 = (page: Page) => new IPAM儀表板頁(page, { path: '/ipamFixed/#/dashboard', dataApi: '/ipamapi/ipam/fixed-network-dashboard/' });
export const IPAM行網儀表板 = (page: Page) => new IPAM儀表板頁(page, { path: '/ipamMobile/#/mobileDashboard', dataApi: '/ipamapi/ipam_mobile/dashboard/' });
