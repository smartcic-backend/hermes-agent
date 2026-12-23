import type { Download, Locator, Page } from '@playwright/test';

/**
 * 「圖表型頁面」共用的 Page Object 邏輯（資產分析類：資產使用率、部門資產統計、Agent部署率…）。
 *
 * 跟 ListPage 一樣的分工：共用邏輯只在這裡寫一次；每一頁的差異（網址、資料 API、下拉、下載按鈕）
 * 由 scripts/pom-gen/gen_chart_pom.mjs 產生成設定。這裡不放任何 expect。
 *
 * 操作說明裡這類頁面共通的功能（2026-10-05 從功能清單整理）：
 *   部門查閱＝點長條往下鑽到子部門；圖表縮放＝在繪圖區拖曳框選；圖表功能選單＝右上角選單；
 *   部分頁面另有下拉（選擇作業系統／選擇部門／資產盤點選擇）和下載按鈕（下載 EXCEL／CSV）。
 * 2026-10-05 在資產使用率頁實測：點長條後麵包屑變成「集團 > 台灣大哥大」、圖表原地換成子部門；
 *   拖曳後 Y 軸範圍縮小、出現「回復原本大小」按鈕。
 */

export type ChartPageConfig = {
  /** 相對路徑（hash 路由） */
  path: string;
  /** 圖表資料 API 的路徑片段（有觀察到才填）：有填就等它回來，沒填就等圖表重畫完 */
  dataApi?: string;
  /** 頁面上的下拉：名稱（提示字或欄位標籤）→ 沒用途，只是讓型別收窄 */
  selects?: string[];
  /** 下載類按鈕的文字（例如「下載 EXCEL」） */
  downloads?: string[];
  /** 一進來沒有圖表、要先選 selects[0] 才畫（部門作業系統分析、作業系統部門分析） */
  needSelect?: boolean;
  /**
   * 進頁面後要先選的期間（右上 .TimeRange_value 點開後的選項文字，例如「第1季(1Q)」）。
   * 〔使用者提供＋實測 2026-10-13〕弱點管理 › 資產弱點Dashboard 預設是本季（10/01～12/31），
   * 4 張圖都「無資料」；選第1季(1Q)（2026/01/01～03/31）才有圖。
   */
  period?: string;
};

export type ChartData = {
  title: string;
  /** X 軸分類（部門名稱…） */
  categories: string[];
  /** 每個數列（圖例）的名稱和各分類的數值；讀不到 Highcharts 物件時 data 是 null */
  series: { name: string; data: (number | null)[] | null }[];
};

const DATA_TIMEOUT = 120_000;

export class ChartPage {
  constructor(readonly page: Page, readonly cfg: ChartPageConfig) {}

  // ───────── 等待 ─────────

  /** 觸發動作「之前」呼叫：有資料 API 就等它回來，之後再等圖表畫完 */
  protected async 等圖表(動作: () => Promise<unknown>) {
    const api = this.cfg.dataApi
      ? this.page.waitForResponse((r) => r.url().includes(this.cfg.dataApi!), { timeout: DATA_TIMEOUT }).catch(() => null)
      : null;
    await 動作();
    if (api) {
      // 圖表資料 API 回 4xx／5xx 直接報錯，不然圖表空著、後面的讀值方法只會讀到 0（2026-10-06）
      const r = await api;
      if (r && r.status() >= 400) throw new Error(`圖表資料 API 回 ${r.status()}：${r.request().method()} ${new URL(r.url()).pathname}`);
    }
    await this.page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: DATA_TIMEOUT }).catch(() => {});
    await this.圖表().first().waitFor({ timeout: DATA_TIMEOUT });
    // Highcharts 重畫有動畫：等長條數量連續兩次一樣才算畫完
    let last = -1;
    for (let i = 0; i < 20; i++) {
      const n = await this.page.locator('.highcharts-series .highcharts-point').count();
      if (n === last) break;
      last = n;
      await this.page.waitForTimeout(300);
    }
  }

  // ───────── 進入頁面 ─────────

  /** 要先選下拉的頁面只等到下拉出現（這時還沒有圖表），之後呼叫 選擇() 才會畫圖 */
  async 開啟() {
    if (this.cfg.needSelect && this.cfg.selects?.length) {
      await this.page.goto(this.cfg.path);
      await this.下拉(this.cfg.selects[0]).waitFor({ timeout: DATA_TIMEOUT });
      await this.page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: DATA_TIMEOUT }).catch(() => {});
      return;
    }
    if (this.cfg.period) {
      // 預設期間沒有圖，只等頁面載完（資料 API 回來）就去選期間
      const api = this.cfg.dataApi
        ? this.page.waitForResponse((r) => r.url().includes(this.cfg.dataApi!), { timeout: DATA_TIMEOUT }).catch(() => null)
        : null;
      await this.page.goto(this.cfg.path);
      await api;
      await this.選擇期間(this.cfg.period);
      return;
    }
    await this.等圖表(() => this.page.goto(this.cfg.path));
  }

  /** 右上的期間：點開 .TimeRange_value，選選項文字（例如「第1季(1Q)」），等圖表重畫 */
  async 選擇期間(選項: string) {
    await this.page.locator('.TimeRange_value').filter({ visible: true }).first().click();
    const opt = this.page.locator('.el-radio').filter({ visible: true }).filter({ hasText: 選項 }).first();
    await this.等圖表(() => opt.click());
    await this.page.keyboard.press('Escape');
  }

  圖表(): Locator {
    return this.page.locator('.highcharts-container').filter({ visible: true });
  }

  async 圖表數(): Promise<number> {
    return this.圖表().count();
  }

  /**
   * 有 X 軸的圖（長條／折線）。分類、部門查閱、縮放只對這種圖有意義。
   * 〔實測 2026-10-06〕各項表單分析頁有 6 張圖，前 3 張是圓餅圖（沒有 X 軸、不能縮放），長條圖在後面；
   * 用「有沒有 X 軸」挑，不寫死第幾張。
   * 〔實測 2026-10-13〕沒資料的長條圖（圖例「暫無資料」）也有空的 .highcharts-xaxis-labels，
   * 各項表單分析頁第一張長條圖「IP回收表單 - 申請中」剛好空的 → 讀到 0 個分類、拖不出縮放。
   * 所以要 X 軸上真的有標籤文字（SVG text 或 useHTML 的 span／foreignObject）才算。
   * 〔實測 2026-12-22〕部門資產統計等 6 頁的 X 軸標籤是 g.highcharts-xaxis-labels > foreignObject > div，
   * 只認 text／span 會判成「有資料的長條圖 0 張」。
   */
  長條圖(): Locator {
    return this.圖表().filter({ has: this.page.locator('.highcharts-xaxis-labels :is(text, span, foreignObject)') });
  }

  // ───────── 讀值（只讀，不判斷對錯）─────────

  /**
   * 讀第 i 張圖的分類與數值。數值要從 Highcharts 物件讀（畫面上的長條沒有數字文字）；
   * 〔實測 2026-10-05〕這個系統沒把 Highcharts 掛在 window 上，所以 data 一律是 null，只有分類和圖例名稱。
   * 要驗數字請直接打圖表的資料 API（cfg.dataApi），那是後端測試的範圍。
   */
  async 讀取圖表(i = 0): Promise<ChartData> {
    return this.讀(this.圖表().nth(i));
  }

  /** 第 i 張有 X 軸的圖（見 長條圖()） */
  async 讀取長條圖(i = 0): Promise<ChartData> {
    // 沒有任何有資料的長條圖時直接講清楚，不要等 evaluate 等到測試逾時
    const n = await this.長條圖().count();
    if (i >= n) throw new Error(`有資料的長條圖只有 ${n} 張（全部圖表 ${await this.圖表數()} 張），讀不到第 ${i + 1} 張`);
    return this.讀(this.長條圖().nth(i));
  }

  private async 讀(el: Locator): Promise<ChartData> {
    return el.evaluate((c) => {
      const host = c.closest('[data-highcharts-chart]') as HTMLElement | null;
      const H = (window as any).Highcharts;
      const chart = host && H?.charts ? H.charts[Number(host.dataset.highchartsChart)] : null;
      // 〔實測 2026-10-06〕X 軸標籤用 useHTML 畫成 div 裡的 span，SVG 裡的 g.highcharts-xaxis-labels 是空的；
      // 兩種都讀，取每個標籤元素（SVG text 或 HTML span）的文字
      const text = (sel: string) =>
        [...c.querySelectorAll(sel)]
          .flatMap((g) => (g.matches('text, span, foreignObject') ? [g] : [...g.querySelectorAll(':scope > text, :scope > span, :scope > foreignObject')]))
          .map((e) => (e.textContent || '').trim())
          .filter(Boolean);
      if (chart) {
        return {
          title: chart.title?.textStr || '',
          categories: (chart.xAxis?.[0]?.categories || text('.highcharts-xaxis-labels')).map(String),
          series: chart.series.filter((s: any) => s.visible !== false).map((s: any) => ({ name: s.name, data: s.data.map((p: any) => (p ? p.y : null)) })),
        };
      }
      return {
        title: text('.highcharts-title')[0] || '',
        categories: text('.highcharts-xaxis-labels'),
        series: text('.highcharts-legend-item text, .highcharts-legend-item > span').map((name) => ({ name, data: null })),
      };
    });
  }

  /**
   * 圖表上方的層級（例如 ["集團", "台灣大哥大"]）。不是 el-breadcrumb，是一排按鈕，最上層固定叫「集團」
   * （2026-10-05 實測 5 個圖表頁都一樣）；找「集團」按鈕所在的那一排。沒有這排按鈕的頁面回傳 []。
   */
  層級按鈕(): Locator {
    return this.page
      .locator('div, nav, span')
      .filter({ has: this.page.getByRole('button', { name: '集團', exact: true }) })
      .last()
      .getByRole('button');
  }

  async 讀取層級(): Promise<string[]> {
    if (!(await this.page.getByRole('button', { name: '集團', exact: true }).count())) return [];
    return (await this.層級按鈕().allInnerTexts()).map((t) => t.replace(/[>\/]/g, '').trim()).filter(Boolean);
  }

  // ───────── 操作 ─────────

  /**
   * 每根長條：屬於哪個分類、高度、在所有 .highcharts-point 裡的序號。
   * 〔實測 2026-10-06〕3D 長條圖把所有數列的長條畫在同一個 .highcharts-series 群組裡、照前後順序排
   * （資安檢查統計 4 個數列 × 4 個分類＝16 根混在一起），序號跟分類對不起來；
   * 所以用長條中心落在繪圖區第幾格來判斷分類（分類在 X 軸上等寬排列）。
   */
  private async 長條(圖: number) {
    const { categories } = await this.讀取長條圖(圖);
    if (!categories.length) throw new Error('圖表沒有任何分類');
    const bars = await this.長條圖().nth(圖).evaluate((c, n) => {
      const plot = c.querySelector('.highcharts-plot-background')!.getBoundingClientRect();
      return [...c.querySelectorAll('.highcharts-series .highcharts-point')].map((p, i) => {
        const r = p.getBoundingClientRect();
        const slot = Math.floor(((r.left + r.width / 2 - plot.left) / plot.width) * n);
        return { i, slot: Math.min(Math.max(slot, 0), n - 1), h: r.height };
      });
    }, categories.length);
    return bars.map((b) => ({ ...b, 分類: categories[b.slot] }));
  }

  /** 長條最高的分類（數值是 0 的長條高度是 0，點不到；拿來挑一個點得到的） */
  async 最高長條的分類(圖 = 0): Promise<string> {
    const bars = await this.長條(圖);
    return bars.reduce((a, b) => (b.h > a.h ? b : a)).分類;
  }

  /** 部門查閱：點某個分類最高的那根長條，往下鑽一層 */
  async 點長條(分類: string, 圖 = 0) {
    const bars = (await this.長條(圖)).filter((b) => b.分類 === 分類);
    if (!bars.length) throw new Error(`圖表沒有「${分類}」這個分類`);
    const best = bars.reduce((a, b) => (b.h > a.h ? b : a));
    const point = this.長條圖().nth(圖).locator('.highcharts-series .highcharts-point').nth(best.i);
    // 長條是 SVG，常被圖表自己的透明圖層蓋住，一般 click 會判定被擋住。
    // 往下鑽不一定打 API（上一層的資料可能已經快取），所以等層級變了就算完成，不等 API
    const before = await this.讀取層級();
    await point.click({ force: true });
    await this.等層級變化(before);
  }

  /** 點層級回到上面某一層（例如「集團」）；回上層用快取資料、不打 API，等層級變了就好 */
  async 回到層級(名稱: string) {
    const before = await this.讀取層級();
    await this.層級按鈕().filter({ hasText: 名稱 }).first().click();
    await this.等層級變化(before);
  }

  private async 等層級變化(before: string[]) {
    await this.page.waitForFunction(
      (b) => {
        const btn = [...document.querySelectorAll('button')].find((x) => x.textContent?.trim() === '集團');
        const row = btn?.parentElement?.closest('div, nav, span');
        const now = row ? [...row.querySelectorAll('button')].map((x) => (x.textContent || '').replace(/[>\/]/g, '').trim()).filter(Boolean) : [];
        return now.join('|') !== b;
      },
      before.join('|'),
      { timeout: DATA_TIMEOUT },
    );
    await this.page.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: DATA_TIMEOUT }).catch(() => {});
    await this.圖表().first().waitFor({ timeout: DATA_TIMEOUT });
    await this.page.waitForTimeout(1000); // 重畫動畫
  }

  /** 圖表縮放：在繪圖區從 from 拖到 to（寬度比例，0～1） */
  async 縮放(from = 0.3, to = 0.6, 圖 = 0) {
    const box = await this.長條圖().nth(圖).locator('.highcharts-plot-background').boundingBox();
    if (!box) throw new Error('圖表繪圖區沒有位置，拖不了');
    const y = box.y + box.height / 2;
    await this.page.mouse.move(box.x + box.width * from, y);
    await this.page.mouse.down();
    await this.page.mouse.move(box.x + box.width * to, y, { steps: 10 });
    await this.page.mouse.up();
    await this.page.waitForTimeout(800);
  }

  /** 縮放後出現的「回復原本大小」按鈕 */
  回復按鈕(圖 = 0): Locator {
    return this.長條圖().nth(圖).getByText('回復原本大小');
  }

  async 回復原本大小(圖 = 0) {
    await this.回復按鈕(圖).click();
    await this.page.waitForTimeout(800);
  }

  /** 打開右上角的圖表功能選單，回傳選項文字；會留著選單開著 */
  async 打開圖表選單(圖 = 0): Promise<string[]> {
    await this.圖表().nth(圖).locator('.highcharts-contextbutton').click({ force: true });
    const menu = this.page.locator('.highcharts-contextmenu').filter({ visible: true }).last();
    await menu.waitFor();
    return (await menu.locator('li.highcharts-menu-item').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  }

  async 關閉圖表選單() {
    await this.page.keyboard.press('Escape');
    await this.page.mouse.click(5, 5);
  }

  /**
   * 頁面上的下拉，用欄位標籤找（選擇作業系統／選擇部門／資產盤點）。
   * 2026-10-05 實測：「選擇部門」是 el-cascader（選項 .el-cascader-node），「選擇作業系統」是可搜尋的 el-select；
   * 兩種都要點外框才會展開（點裡面唯讀的 input 不會）。
   */
  protected 下拉(標籤: string): Locator {
    return this.page
      .locator('.el-form-item')
      .filter({ has: this.page.locator('.el-form-item__label', { hasText: 標籤 }) })
      .locator('.el-select, .el-cascader')
      .first();
  }

  protected 下拉選項(): Locator {
    return this.page.locator('.el-select-dropdown__item, .el-cascader-node').filter({ visible: true });
  }

  /** 選完等圖表重畫（有些頁面要先選才會出現圖表） */
  async 選擇(標籤: string, 選項: string) {
    // 選已經選著的那個不會重新查詢，等 API 會等到逾時（2026-10-06 資產盤點統計踩到）
    if ((await this.目前選擇(標籤)) === 選項) return;
    await this.下拉(標籤).click();
    const opt = this.下拉選項().filter({ hasText: 選項 }).first();
    await this.等圖表(() => opt.click());
  }

  /** 下拉目前顯示的值（沒選是空字串） */
  async 目前選擇(標籤: string): Promise<string> {
    return this.下拉(標籤).evaluate((el) => {
      const input = el.querySelector('input') as HTMLInputElement | null;
      const shown = el.querySelector('.el-select__selected-item:not(.is-transparent), .el-select__placeholder:not(.is-transparent)');
      return (input?.value || shown?.textContent || '').trim();
    });
  }

  async 讀取下拉選項(標籤: string): Promise<string[]> {
    await this.下拉(標籤).click();
    await this.下拉選項().first().waitFor();
    const texts = (await this.下拉選項().allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    await this.page.keyboard.press('Escape');
    return texts;
  }

  /** 下載類按鈕（下載 EXCEL／CSV），回傳下載物件 */
  async 下載(按鈕: string): Promise<Download> {
    const dl = this.page.waitForEvent('download', { timeout: DATA_TIMEOUT });
    await this.page.getByRole('button', { name: 按鈕 }).filter({ visible: true }).first().click();
    return dl;
  }
}
