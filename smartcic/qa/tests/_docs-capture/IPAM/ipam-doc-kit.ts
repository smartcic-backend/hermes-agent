// IPAM 文件截圖共用工具（2026-10-15 從 IPAM文件截圖.spec.ts 拆出來，讓固網／行網兩個 session 各改自己的 spec 不互相覆蓋）
import { test, type Locator, type Page } from '@playwright/test';
import { captureDocShot, resetDocShots, type DocShotSection } from '../doc-capture';

/**
 * IPAM固網管理／IPAM行動網路管理 文件截圖（2026-10-15；文件中心原本沒有 IPAM，14 頁全新）。
 * 草稿在 員工/文件員/docs-capture/<模組>/<頁>/<頁>_草稿.md，圖檔名＝這裡的順序＋label，要對得上。
 * 只看不改：視窗只打開、截圖、按取消／關閉，不送出任何表單。
 * 紅框（highlight）標出這張圖在講的按鈕或區塊（使用者 2026-10-15 要求）。
 * 已知：行網「行動網路」直接開網址畫面不出來（業務規則 #11），要從選單 TWNIC Pool 管理 › 行動網路 進去。
 */

export const 表單 = (p: Page): Locator => p.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last();
// 上方頁籤（IP v4／v6、固定網路／行動網路）在 .mainContent 外面，使用者要求一起截（2026-10-15）→ 截 .mainContent 的上一層
export const 視圖 = (p: Page): Locator => p.locator('.mainContent').first().locator('xpath=..');
export const 按鈕 = (p: Page, re: RegExp): Locator => p.locator('button:visible').filter({ hasText: re }).first();

export async function 開頁(p: Page, url: string) {
  await p.goto('about:blank');
  await p.goto(url);
  await p.waitForLoadState('networkidle').catch(() => {});
  await p.locator('.el-loading-mask:visible').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(1200);
}
export async function 開表單(p: Page, btn: Locator) {
  await btn.click();
  await 表單(p).waitFor();
  await p.waitForTimeout(800);
}
export async function 關表單(p: Page) {
  await 表單(p).getByRole('button', { name: /^(取消|關閉)$/ }).last().click().catch(() => p.keyboard.press('Escape'));
  await p.waitForTimeout(500);
}
// 列上的按鈕只有圖示：滑過去讀提示文字，找到符合的再點（同 scripts/_ipam_gap_explore.mjs）
export async function 點列按鈕(p: Page, row: Locator, re: RegExp, box = false) {
  await row.hover();
  await p.waitForTimeout(300);
  const btns = row.locator('button, i[class*=icon]');
  for (let i = 0; i < (await btns.count()); i++) {
    const b = btns.nth(i);
    if (!(await b.isVisible())) continue;
    await b.hover({ force: true }).catch(() => {});
    await p.waitForTimeout(400);
    const tip = (await p.locator('.el-popper:visible, .el-tooltip__popper:visible').allInnerTexts()).join(' ');
    const cls = await b.evaluate((e) => (e.querySelector('i')?.className || '').toString());
    if (re.test(tip) || re.test(cls)) { await b.click({ force: true }); await (box ? 確認框(p) : 表單(p)).waitFor(); await p.waitForTimeout(800); return; }
  }
  throw new Error(`列上找不到符合 ${re} 的按鈕`);
}

export const 欄位 = (p: Page, label: RegExp): Locator =>
  表單(p).locator('.el-form-item').filter({ has: p.locator('.el-form-item__label', { hasText: label }) }).first();
export async function 選(p: Page, label: RegExp, v: string) {
  await 欄位(p, label).locator('.el-select').first().click();
  await p.waitForTimeout(500);
  await p.locator('.el-select-dropdown__item:visible').filter({ hasText: v }).first().click();
  await p.waitForTimeout(400);
}
export function 確認框(p: Page): Locator { return p.locator('.el-message-box:visible, .el-dialog:visible').last(); }
export const 列 = (p: Page, text: string): Locator => p.locator('.mainContent .el-table__body tr.el-table__row').filter({ hasText: text }).first();
// 頁籤：這系統有 el-tabs，也有按鈕群組（IPv4/IPv6 那種），都找
// 頁籤是一般 div／a 文字（2026-10-15 查 DOM），用完整文字找
export const 頁籤 = (p: Page, text: string): Locator => p.getByText(text, { exact: true }).first();
// 「Loopback 服務WAN 服務」是同一個 div 裡的兩段文字，元素層級點不到：找文字本身的位置用滑鼠點
export async function 點文字(p: Page, text: string) {
  const r = await p.evaluate((t) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.textContent?.trim() !== t) continue;
      const rg = document.createRange(); rg.selectNodeContents(n); const b = rg.getBoundingClientRect();
      if (b.width > 0) return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }
    return null;
  }, text);
  if (!r) throw new Error(`畫面上找不到文字「${text}」`);
  await p.mouse.click(r.x, r.y);
}
// 行網「行動網路」頁的內容嵌在 iframe 裡（直接開網址畫面不出來也是這個原因，業務規則 #11）
export const 內框 = (p: Page) => p.frameLocator('.mainContent iframe').first();
export const 不截圖 = '__不截圖__';

/** 截「幾個元素的聯集範圍」：疊一個透明 div 再截（只截頁籤那一小段、列＋展開內容…） */
export async function 聯集(p: Page, els: Locator[], pad = 6): Promise<Locator> {
  const rs = [];
  for (const e of els) { const b = await e.boundingBox(); if (b) rs.push(b); }
  if (!rs.length) throw new Error('聯集：元素都不在畫面上');
  const x1 = Math.min(...rs.map((r) => r.x)) - pad, y1 = Math.min(...rs.map((r) => r.y)) - pad;
  const x2 = Math.max(...rs.map((r) => r.x + r.width)) + pad, y2 = Math.max(...rs.map((r) => r.y + r.height)) + pad;
  await p.evaluate(({ x1, y1, x2, y2 }) => {
    document.getElementById('doc-union')?.remove();
    const d = document.createElement('div'); d.id = 'doc-union';
    Object.assign(d.style, { position: 'absolute', left: `${x1 + scrollX}px`, top: `${y1 + scrollY}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px`, pointerEvents: 'none' });
    document.body.appendChild(d);
  }, { x1, y1, x2, y2 });
  return p.locator('#doc-union');
}
/** 上方頁籤只截那幾個頁籤（不截整條空白） */
export const 頁籤元件 = (label: string, tabs: string[]): Step => ({
  label, section: 'step',
  run: async (p, shoot) => {
    // 用文字本身的位置（「Loopback 服務WAN 服務」是同一個 div 裡的兩段文字，元素層級抓不到）；取最後一個（麵包屑在前面）
    const r = await p.evaluate((ts) => {
      const rs: DOMRect[] = [];
      for (const t of ts) {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let last: DOMRect | null = null;
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (n.textContent?.trim() !== t || !n.parentElement?.checkVisibility()) continue;
          const rg = document.createRange(); rg.selectNodeContents(n); const b = rg.getBoundingClientRect(); if (b.width) last = b;
        }
        if (last) rs.push(last);
      }
      if (!rs.length) return null;
      const padX = 40, padY = 14;
      const x1 = Math.min(...rs.map((b) => b.left)) - padX, y1 = Math.min(...rs.map((b) => b.top)) - padY;
      const x2 = Math.max(...rs.map((b) => b.right)) + padX, y2 = Math.max(...rs.map((b) => b.bottom)) + padY;
      document.getElementById('doc-union')?.remove();
      const d = document.createElement('div'); d.id = 'doc-union';
      Object.assign(d.style, { position: 'absolute', left: `${Math.max(0, x1) + scrollX}px`, top: `${y1 + scrollY}px`, width: `${x2 - Math.max(0, x1)}px`, height: `${y2 - y1}px`, pointerEvents: 'none' });
      document.body.appendChild(d);
      return true;
    }, tabs);
    if (!r) throw new Error(`找不到頁籤 ${tabs.join('／')}`);
    await shoot(p.locator('#doc-union'));
  },
});
/** 列上的圖示按鈕本身（滑過去讀提示文字找） */
export async function 列按鈕(p: Page, row: Locator, re: RegExp): Promise<Locator> {
  await row.hover();
  const btns = row.locator('button, i[class*=icon]');
  for (let i = 0; i < (await btns.count()); i++) {
    const b = btns.nth(i);
    if (!(await b.isVisible())) continue;
    await b.hover({ force: true }).catch(() => {});
    await p.waitForTimeout(400);
    const tip = (await p.locator('.el-popper:visible, .el-tooltip__popper:visible').allInnerTexts()).join(' ');
    const cls = await b.evaluate((e) => (e.querySelector('i')?.className || e.className || '').toString());
    if (re.test(tip) || re.test(cls)) { await p.mouse.move(2, 2); await p.waitForTimeout(400); return b; }
  }
  throw new Error(`列上找不到 ${re}`);
}
export const 列按鈕步驟 = (label: string, row: (p: Page) => Locator, re: RegExp): Step => ({
  label, section: 'button', run: async (p, shoot) => { await shoot(await 列按鈕(p, row(p), re)); },
});

export type Step = { label: string; section: DocShotSection; run: (p: Page, shoot: (t: Locator, hl?: Locator | Locator[]) => Promise<void>) => Promise<void> };
export type Doc = { module: string; page: string; url: string; viaMenu?: boolean; steps: Step[] };

export const 新增表單步驟 = (label: string, btn: RegExp): Step => ({
  label, section: 'button',
  run: async (p, shoot) => { await 開表單(p, 按鈕(p, btn)); await shoot(表單(p)); await 關表單(p); },
});
export const 主畫面 = (label: string, hl?: (p: Page) => Locator): Step => ({
  label, section: 'main', run: async (p, shoot) => { await shoot(視圖(p), hl?.(p)); },
});
/** 儀表板：連上方 IP v4／IP v6 頁籤一起截（使用者 2026-10-15 要求），紅框框頁籤和計算單位 */
export const 儀表板步驟 = (label: string, tab: string): Step => ({
  label, section: label === '儀表板' ? 'main' : 'step',
  run: async (p, shoot) => {
    await p.setViewportSize({ width: 1600, height: 1000 }); // 1280 寬時右邊「剩餘」欄被切掉
    await p.waitForTimeout(800);
    if (tab !== 'IP v4') { await 點文字(p, tab); await p.waitForTimeout(2000); }
    // 頁籤在 .mainContent 外面：截「同時包含頁籤和計算單位」最內層的那個 div
    const 單位 = p.getByText(/計算單位/).first();
    const 範圍 = p.locator('div').filter({ has: p.getByText('IP v6', { exact: true }) }).filter({ has: 單位 }).last();
    // 麵包屑也有「IP v4」，頁籤在它後面 → 取最後一個
    // 整頁大圖不框（規範二：整頁在講全部）；其他分頁才框頁籤與計算單位
    await shoot(範圍, label.startsWith('儀表板') ? undefined : [p.getByText(tab, { exact: true }).last(), 單位]);
  },
});
/** 滑鼠停在某個元素上，截出浮出來的提示，並印出提示文字（寫文件用） */
// 只拍「那張卡片＋浮出的提示」（使用者 2026-10-15：拍整頁太沒重點）：
// 在卡片與提示的聯集範圍疊一個透明 div，截那個 div（元素截圖＝那塊範圍的畫面，提示框也會拍進去）
export const 懸浮步驟 = (label: string, target: (p: Page) => Locator, cardTitle: string): Step => ({
  label, section: 'step',
  run: async (p, shoot) => {
    const t = target(p);
    await t.scrollIntoViewIfNeeded();
    await t.hover();
    await p.waitForTimeout(1200);
    const tipLoc = p.locator('.el-popper:visible, .el-tooltip__popper:visible, [role=tooltip]:visible');
    const tips = (await tipLoc.allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    console.log(`[懸浮提示] ${label}：${tips.join(' ｜ ') || '（沒有浮出提示）'}`);
    const ok = await p.evaluate((title) => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let card: Element | null = null;
      for (let n = w.nextNode(); n && !card; n = w.nextNode()) {
        if (n.textContent?.trim() !== title || !n.parentElement?.checkVisibility()) continue;
        const h = n.parentElement.getBoundingClientRect().height;
        for (let e: Element | null = n.parentElement; e && e !== document.body; e = e.parentElement) if (e.getBoundingClientRect().height > h * 3) { card = e; break; }
      }
      if (!card) return false;
      const rs = [card, ...Array.from(document.querySelectorAll('.el-popper, .el-tooltip__popper, [role=tooltip]')).filter((e) => (e as HTMLElement).checkVisibility())].map((e) => e.getBoundingClientRect());
      const pad = 8, x1 = Math.min(...rs.map((r) => r.left)) - pad, y1 = Math.min(...rs.map((r) => r.top)) - pad;
      const x2 = Math.max(...rs.map((r) => r.right)) + pad, y2 = Math.max(...rs.map((r) => r.bottom)) + pad;
      const d = document.createElement('div');
      d.id = 'doc-hover-area';
      Object.assign(d.style, { position: 'absolute', left: `${x1 + scrollX}px`, top: `${y1 + scrollY}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px`, pointerEvents: 'none', zIndex: '1' });
      document.body.appendChild(d);
      return true;
    }, cardTitle);
    if (!ok) throw new Error(`找不到卡片「${cardTitle}」`);
    // 紅框框「停的那個數字＋浮出的提示」（使用者 2026-10-15：這種會帶到旁邊卡片的要紅框指出重點）
    await t.evaluate((el) => {
      const rs = [el, ...Array.from(document.querySelectorAll('.el-popper, .el-tooltip__popper, [role=tooltip]')).filter((e) => (e as HTMLElement).checkVisibility())].map((e) => e.getBoundingClientRect());
      const x1 = Math.min(...rs.map((r) => r.left)), y1 = Math.min(...rs.map((r) => r.top)), x2 = Math.max(...rs.map((r) => r.right)), y2 = Math.max(...rs.map((r) => r.bottom));
      const d = document.createElement('div');
      d.id = 'doc-hover-focus';
      Object.assign(d.style, { position: 'absolute', left: `${x1 + scrollX}px`, top: `${y1 + scrollY}px`, width: `${x2 - x1}px`, height: `${y2 - y1}px`, pointerEvents: 'none' });
      document.body.appendChild(d);
    });
    await shoot(p.locator('#doc-hover-area'), p.locator('#doc-hover-focus'));
    await p.evaluate(() => { document.getElementById('doc-hover-area')?.remove(); document.getElementById('doc-hover-focus')?.remove(); });
  },
});
/** 單獨元件截圖（使用者 2026-10-15：整頁大圖之外，每個區塊也要有自己的圖，同資產模組文件）：
 *  從標題文字往上找，第一個高度超過標題 3 倍的祖先就是那張卡片，標上 data-doc-card 再截 */
export const 元件步驟 = (label: string, title: string): Step => ({
  label, section: 'step',
  run: async (p, shoot) => {
    const ok = await p.evaluate(({ title, label }) => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.textContent?.trim() !== title || !n.parentElement?.checkVisibility()) continue;
        const h = n.parentElement.getBoundingClientRect().height;
        for (let e: HTMLElement | null = n.parentElement; e && e !== document.body; e = e.parentElement) {
          if (e.getBoundingClientRect().height > h * 3) { e.setAttribute('data-doc-card', label); return true; }
        }
      }
      return false;
    }, { title, label });
    if (!ok) throw new Error(`找不到區塊「${title}」`);
    // 上一步滑鼠停留的提示框會留在畫面上擋住按鈕（2026-10-15 Top 6 那張踩過），先把滑鼠移開
    await p.mouse.move(2, 2);
    await p.waitForTimeout(600);
    await shoot(p.locator(`[data-doc-card="${label}"]`).first());
  },
});
export const 能力卡 = (p: Page) => p.locator('div').filter({ has: p.getByText('可支援配發能力', { exact: true }) }).filter({ has: p.locator('table') }).last();
/** 點列上的圖示按鈕 → 截確認框（紅框框住訊息）→ 按取消，不真的執行 */
export const 確認框步驟 = (label: string, row: (p: Page) => Locator, btn: RegExp): Step => ({
  label, section: 'button',
  run: async (p, shoot) => {
    await 點列按鈕(p, row(p), btn, true);
    // 小視窗本身就是重點，不加紅框（使用者 2026-10-15：紅框只用在大畫面裡要強調某部分）
    await shoot(確認框(p));
    await 確認框(p).getByRole('button', { name: /^取消$/ }).first().click().catch(() => p.keyboard.press('Escape'));
    await p.waitForTimeout(500);
  },
});
/** 實際刪掉示範資料（不截圖），刪不掉就報錯提醒手動清 */
export const 清掉 = (row: (p: Page) => Locator, what: string): Step => ({
  label: '_清掉示範資料', section: 'step',
  run: async (p) => {
    await 點列按鈕(p, row(p), /刪除|el-icon-delete/, true);
    await 確認框(p).getByRole('button', { name: /^(確認|確定)$/ }).first().click();
    await p.waitForTimeout(1500);
    if (await row(p).count()) throw new Error(`示範資料沒刪掉，請手動刪除 ${what}`);
    throw new Error(不截圖);
  },
});

export function runDocs(DOCS: Doc[]) {
  for (const doc of DOCS) {
  test(`文件截圖：${doc.module} › ${doc.page}`, async ({ page }) => {
    resetDocShots({ module: doc.module, page: doc.page });
    page.setDefaultTimeout(15000);
    await page.setViewportSize({ width: 1600, height: 1000 }); // 1280 寬時表格右邊欄位被切掉
    const captured: string[] = [];
    const problems: string[] = [];
    await 開頁(page, doc.url);
    if (doc.viaMenu) {
      await page.locator('.el-sub-menu__title, .el-submenu__title').filter({ hasText: /TWNIC Pool/ }).first().click();
      await page.waitForTimeout(800);
      await page.locator('.el-menu-item:visible').filter({ hasText: /^\s*行動網路\s*$/ }).first().click();
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(2500);
    }
    for (const s of doc.steps) {
      await test.step(s.label, async () => {
        try {
          await s.run(page, async (target, hl) => {
            // 視窗是圓角，角落會露出後面變暗的背景（四個灰灰的角，使用者 2026-10-15 要截乾淨）：截圖當下拿掉圓角、陰影
            // 視窗（div.panel）高度是固定的，內容少時下面留一大塊空白（使用者 2026-10-15）：截圖當下高度改成依內容
            const undo = await target.evaluate((el: HTMLElement) => {
              const saved = [el, ...Array.from(el.children)].map((e) => [e as HTMLElement, (e as HTMLElement).style.borderRadius, (e as HTMLElement).style.boxShadow] as const);
              saved.forEach(([e]) => { e.style.borderRadius = '0'; e.style.boxShadow = 'none'; });
              const sized: Array<[HTMLElement, string, string, string]> = [];
              // 只動兩種元素（2026-10-15 全部改 flex 會把輸入框擠扁）：外框高度→auto；內容比框矮很多的捲動區→高度＝內容高度
              if (el.matches('div.panel, .el-dialog, .el-drawer')) {
                const body = Array.from(el.querySelectorAll<HTMLElement>('*')).filter((e) => {
                  const cs = getComputedStyle(e);
                  const inner = Math.max(...Array.from(e.children).map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight), 0);
                  return e.clientHeight > 200 && inner > 0 && e.clientHeight - inner > 60 && (/auto|scroll|hidden/.test(cs.overflowY) || e.style.height);
                });
                const target = body.sort((a, b) => b.clientHeight - a.clientHeight)[0];
                if (target) {
                  const inner = Math.max(...Array.from(target.children).map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight));
                  sized.push([target, target.style.height, target.style.flex, '']);
                  target.style.height = `${inner + 16}px`; target.style.flex = 'none';
                  sized.push([el, el.style.height, el.style.flex, '']);
                  el.style.height = 'auto';
                }
              }
              (window as any).__docUndo = () => {
                saved.forEach(([e, r, s]) => { e.style.borderRadius = r; e.style.boxShadow = s; });
                sized.forEach(([e, h, f]) => { e.style.height = h; e.style.flex = f; });
              };
            }).then(() => true).catch(() => false);
            await page.waitForTimeout(200);
            await captureDocShot(target, { module: doc.module, page: doc.page, label: s.label, section: s.section, highlight: hl });
            if (undo) await target.evaluate(() => (window as any).__docUndo?.()).catch(() => {});
            captured.push(s.label);
          });
        } catch (err) {
          if ((err as Error).message !== 不截圖) problems.push(`${s.label}：${(err as Error).message.split('\n')[0]}`);
          await page.keyboard.press('Escape').catch(() => {});
        }
      });
    }
    console.log(`[文件截圖] ${doc.module} › ${doc.page}：${captured.length}/${doc.steps.filter((x) => !x.label.startsWith('_')).length}`);
    if (problems.length) throw new Error(`缺 ${problems.length} 張：\n  - ${problems.join('\n  - ')}`);
  });
}

}