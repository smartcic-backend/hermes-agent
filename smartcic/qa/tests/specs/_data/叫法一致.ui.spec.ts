// 資料驅動：兩個版本的叫法（一級維運／負責人）不能混在同一個範圍（12-22 使用者要的檢查）。
// 系統有兩個版本，一版叫「一級維運／二級維運」、一版叫「負責人／第二負責人」，兩種都對；
// 錯的是同一個視窗、同一個列表裡兩種混用（12-22 .89：「新增資產負責人變更表單」裡表頭是「原一級維運／新一級維運」）。
// 判斷規則：pom/lib/同名.ts 叫法混用。哪一版都適用，不寫死哪一版該用哪個叫法。
//
// 只掃頁面物件裡出現過這兩組叫法的頁（pom/models/*.json）。每頁看：
//   列表（各頁籤的表頭、預設篩選標籤）＋篩選面板 → 同一個範圍；
//   頁面上方按鈕打得開的視窗（metadata openedBy 只有一顆頁面按鈕的）→ 各自一個範圍，看完按取消。
// 唯讀：查詢以外的寫入請求一律攔下，看完視窗不送出。
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ListPage } from '../../../pom/lib/ListPage';
import { loadPageModels } from '../../../pom/lib/models';
import { 記叫法混用, 讀範圍文字 } from '../../../pom/lib/叫法檢查';

const MODEL_DIR = path.resolve(__dirname, '../../../pom/models');
const 有叫法 = /一級維運|二級維運|負責人/;
const bare = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').trim();

type RawDialog = { kind: string; openedBy?: string[] };
const 原始模型 = new Map(
  fs.readdirSync(MODEL_DIR).filter((f) => f.endsWith('.json'))
    .map((f) => fs.readFileSync(path.join(MODEL_DIR, f), 'utf8'))
    .filter((s) => 有叫法.test(s))
    .map((s) => JSON.parse(s) as { name: string; pageButtons?: string[]; dialogs?: Record<string, RawDialog> })
    .map((m) => [m.name, m]),
);

/** 頁面上方按鈕打得開的視窗（確認框不算：沒有欄位可比） */
function 按鈕視窗(name: string): [string, string][] {
  const m = 原始模型.get(name)!;
  const pb = new Set((m.pageButtons ?? []).map(bare));
  return Object.entries(m.dialogs ?? {})
    .filter(([, d]) => d.kind !== 'el-message-box' && d.openedBy?.length === 1 && pb.has(bare(d.openedBy[0]!)))
    .map(([標題, d]) => [標題, bare(d.openedBy![0]!)]);
}

/** 查詢以外的寫入一律擋下（看視窗不能動到資料）；這頁自己的列表 API 放行（弱點查詢用 POST 查列表，12-22 實測被擋） */
async function 只讀(page: Page, listApi?: string | null) {
  await page.route('**/*', (r) => {
    const q = r.request();
    if (q.method() === 'GET' || (listApi && q.url().includes(listApi)) || /login|token|query|agg|search|filter|export|download/i.test(q.url())) return r.continue();
    return r.abort();
  });
}

const 頂層視窗 = (page: Page) => page.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).last();

/** 一層一層按取消／關閉；有「確定離開？」就確定 */
async function 關視窗(page: Page) {
  const 開著 = () => page.locator('div.panel, .el-dialog, .el-drawer').filter({ visible: true }).count();
  for (let i = 0; i < 4 && (await 開著()); i++) {
    const n = await 開著();
    const btn = 頂層視窗(page).getByRole('button', { name: /^\s*(取消|關閉)\s*$/ }).filter({ visible: true }).last();
    if (await btn.count()) await btn.click();
    else {
      await page.keyboard.press('Escape');
      // Esc 關不掉、又沒有取消／關閉的視窗（機關總覽管理「機關管理」）：按標題列的關閉圖示
      const x = 頂層視窗(page).locator('[class*=close]').filter({ visible: true }).first();
      if ((await expect.poll(開著, { timeout: 2_000 }).toBeLessThan(n).then(() => false, () => true)) && (await x.count())) await x.click();
    }
    const ask = page.locator('.el-message-box').filter({ visible: true });
    if (await ask.isVisible({ timeout: 800 }).catch(() => false)) await ask.getByRole('button', { name: /確定|確認/ }).click();
    await expect.poll(開著, { timeout: 5_000 }).toBeLessThan(n);
  }
}

for (const model of loadPageModels().filter((m) => 原始模型.has(m.name))) {
  test(`${model.name}：一級維運／負責人 兩種叫法沒有混在同一個範圍`, async ({ page }) => {
    test.setTimeout(180_000);
    await 只讀(page, model.config.listApi);
    const p = new ListPage(page, model.config);
    await p.開啟();

    const 頁籤們 = Object.keys(model.config.tabs ?? {});
    for (const 頁籤 of 頁籤們.length ? 頁籤們 : [undefined]) {
      if (頁籤) await p.切換分頁(頁籤);
      const 哪裡 = 頁籤 ? `「${頁籤}」頁籤 列表與篩選` : '列表與篩選';
      const 文字 = [...(await p.讀取表頭()), ...(await p.讀取篩選標籤())];
      if (model.config.filterOpener) {
        await p.打開篩選();
        const 面板 = page.getByRole('tooltip').filter({ has: page.getByRole('button', { name: '確認', exact: true }) });
        文字.push(...(await 讀範圍文字(面板)));
        // Esc 收不掉篩選面板，留著會擋住下一個頁籤（12-22 實測）：點面板外面
        await page.locator('.mainContent').click({ position: { x: 5, y: 5 } });
        await expect(面板).toBeHidden();
      }
      記叫法混用(哪裡, 文字);
    }

    for (const [標題, 按鈕] of 按鈕視窗(model.name)) {
      await test.step(`開「${標題}」視窗（按「${按鈕}」）`, async () => {
        const btn = page.locator('.mainContent').getByRole('button', { name: new RegExp(`^[^\\p{L}\\p{N}]*${按鈕.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'u') }).filter({ visible: true }).first();
        if (!(await btn.isVisible({ timeout: 5_000 }).catch(() => false))) {
          test.info().annotations.push({ type: '沒看到', description: `「${按鈕}」按鈕不在畫面上，「${標題}」沒查` });
          return;
        }
        await btn.click();
        // 要先勾列才打得開的（資產盤點確認「無法確認」）按了不會出視窗：記下來、不算失敗
        if (!(await 頂層視窗(page).isVisible({ timeout: 10_000 }).catch(() => false))) {
          test.info().annotations.push({ type: '沒看到', description: `按「${按鈕}」沒跳出視窗，「${標題}」沒查` });
          return;
        }
        記叫法混用(`「${bare(標題.replace(/｜.*$/, ''))}」視窗`, await 讀範圍文字(頂層視窗(page)));
        await 關視窗(page);
      });
    }

    const 混用 = test.info().annotations.filter((a) => a.type === '叫法混用').map((a) => a.description);
    expect(混用, `同一個範圍裡「一級維運／二級維運」和「負責人／第二負責人」混用：\n${混用.join('\n')}`).toEqual([]);
  });
}
