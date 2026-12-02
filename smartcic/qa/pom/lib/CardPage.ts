import type { Locator, Page } from '@playwright/test';

/**
 * 「卡片式列表」頁面的共用 Page Object（IPAM：TWNIC Pool 管理、行網 IP Pool管理 › Public Pool）。
 *
 * 這種頁面不是 el-table，gen_pom.mjs 處理不了，所以手寫共用邏輯；每頁的差異放在設定裡。這裡不放 expect。
 * 〔實測 2026-10-14〕版型：
 *   上方：頁籤（固定網路／行動網路，或 Public Pool／Private Pool）、IPv4／IPv6 切換（radio）、搜尋框「請輸入欲搜尋的網段」、匯出資料、新增Pool
 *   每張卡片 div.ipPool：p.subnet（網段）、備註、日期、部門、啟用／停用、已配發 x%、剩餘 y%、各服務類別 %；右上「編輯」按鈕
 *   下方分頁器「1~N列 / 共N列」
 * 注意：IPAM 後端限流門檻很低（2026-10-14），測試之間不要狂點。
 */
export type CardPageConfig = {
  /** 相對路徑（hash 路由）。行網的 #/twnicpool/mobile 直接打網址畫面出不來（疑似缺陷），改用固網 #/ipPool/mobile */
  path: string;
  /** 列表 API 的路徑片段：開頁、搜尋、切換時等它回來 */
  listApi: string;
  /** 頁面上方的頁籤文字 */
  tabs?: string[];
};

export type PoolCard = {
  網段: string;
  備註: string;
  啟用: boolean | null;
  已配發: number | null;
  剩餘: number | null;
  全文: string;
};

const TIMEOUT = 60_000;

export class CardPage {
  constructor(readonly page: Page, readonly cfg: CardPageConfig) {}

  protected waitList() {
    return this.page.waitForResponse((r) => r.url().includes(this.cfg.listApi) && r.request().method() === 'GET', { timeout: TIMEOUT });
  }

  async 開啟() {
    const done = this.waitList();
    // about:blank 強制重載：若已經停在同一個 hash 路由，再 goto 不會重打列表 API（會卡 waitList）
    await this.page.goto('about:blank');
    await this.page.goto(this.cfg.path);
    const r = await done;
    if (r.status() >= 400) throw new Error(`列表 API 回 ${r.status()}：${new URL(r.url()).pathname}`);
    await this.page.waitForTimeout(500);
  }

  卡片(): Locator {
    return this.page.locator('.mainContent div.ipPool').filter({ visible: true });
  }

  async 卡片數() {
    return this.卡片().count();
  }

  /** 讀出畫面上每張卡片（只讀目前這一頁） */
  async 讀取卡片(): Promise<PoolCard[]> {
    return this.卡片().evaluateAll((els) =>
      els.map((el) => {
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const pct = (k: string) => {
          const m = t.match(new RegExp(`${k}\\s*([\\d.]+)%`));
          return m ? Number(m[1]) : null;
        };
        const ps = [...el.querySelectorAll('p')].map((p) => (p.textContent || '').trim());
        return {
          網段: (el.querySelector('p.subnet')?.textContent || '').trim(),
          備註: ps[1] ?? '',
          啟用: /停用/.test(t) ? false : /啟用/.test(t) ? true : null,
          已配發: pct('已配發'),
          剩餘: pct('剩餘'),
          全文: t,
        };
      }),
    );
  }

  async 讀取網段() {
    return (await this.讀取卡片()).map((c) => c.網段);
  }

  /** 下方分頁器「共 N 列」 */
  async 讀取總筆數(): Promise<number> {
    const t = await this.page.locator('.mainContent').getByText(/共\s*\d+\s*列/).first().innerText();
    return Number(t.match(/共\s*(\d+)\s*列/)![1]);
  }

  async 切換分頁(名稱: string) {
    const done = this.waitList();
    await this.page.locator('.mainContent, .banner, body').getByText(名稱, { exact: true }).first().click();
    await done;
    await this.page.waitForTimeout(500);
  }

  async 切換版本(版本: 'IPv4' | 'IPv6') {
    const done = this.waitList();
    await this.page.getByRole('radio', { name: 版本 }).click({ force: true });
    await done;
    await this.page.waitForTimeout(500);
  }

  async 搜尋(值: string) {
    const box = this.page.getByRole('textbox', { name: '請輸入欲搜尋的網段' });
    const done = this.waitList();
    await box.fill(值);
    await box.press('Enter');
    await done;
    await this.page.waitForTimeout(500);
  }

  async 清除搜尋() {
    await this.搜尋('');
  }
}
