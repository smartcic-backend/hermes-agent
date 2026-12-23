/**
 * 篩選面板上、頁面物件沒錄的欄位（12-16 資產CPE查詢：一列是一個軟體，表格沒有 IP 欄可以認列）。產生器 gen_filter_specs.mjs 用面板第幾格認：
 *   勾選切換檢查：勾選框切換 → 查詢要變、筆數往對的方向變、篩選標籤跟著變 → 切回來筆數恢復
 *   面板下拉檢查：沒標題的下拉（名稱是畫面上的預設值，例：顯示全部有機關 OID 的項目）→ 執行時挑一個有資料的選項
 *   階層請求檢查：階層下拉（部門樹、標籤）→ 勾第一層 → 請求帶這個值、畫面筆數＝後端同條件筆數、不比篩選前多
 * 表格上看不到這些值，「每列都符合」改成：畫面筆數＝後端用同一個條件查的筆數。
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import path from 'node:path';
import { ListPage, type ListPageConfig } from '../../../../pom/lib/ListPage';
import { ListApi } from '../../../../pom/lib/ListApi';
import { loadPageModels } from '../../../../pom/lib/models';
import { 等畫面穩定 } from './_lib';
import { 名稱 as 叫法 } from '../../../../pom/lib/同名';

const AUTH_FILE = path.resolve(__dirname, '../../../../playwright/.auth/agents-admin.json');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const 整段 = (s: string) => new RegExp(`^\\s*${esc(s)}\\s*[：:]?\\s*$`);

const 面板 = (page: Page) => page.getByRole('tooltip').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '確認', exact: true }) }).first();

/** 按「確認」直到面板關掉（有的頁第一下只收下拉） */
async function 按確認(page: Page) {
  const panel = 面板(page);
  const ok = page.getByRole('button', { name: '確認', exact: true }).filter({ visible: true }).first();
  for (let i = 0; i < 4 && (await panel.isVisible().catch(() => false)); i++) {
    if (await ok.isVisible().catch(() => false)) await ok.click({ timeout: 3000 }).catch(() => {});
    await panel.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  }
}

/**
 * 一次列表請求的篩選條件：POST（agg-query）＝filter_syntax 用 and 拆開＋內容裡其他的鍵（標籤是 tags_in 這種，不在 filter_syntax）；
 * GET＝網址參數（不含分頁、排序）
 */
type 條件 = { post: boolean; 子句: string[]; 參數: Record<string, string>; 文字: string; 內容: Record<string, unknown> | null };
function 條件of(r: Request): 條件 {
  const u = new URL(r.url());
  const 參數 = Object.fromEntries([...u.searchParams].filter(([k]) => !['page', 'size', 'ordering'].includes(k)));
  let body: Record<string, unknown> | null = null;
  try { body = r.postDataJSON(); } catch {}
  const fs = typeof body?.filter_syntax === 'string' ? body.filter_syntax : '';
  for (const [k, v] of Object.entries(body ?? {})) if (k !== 'filter_syntax' && v !== '' && v != null) 參數[k] = typeof v === 'string' ? v : JSON.stringify(v);
  const 子句 = fs ? fs.split(/\s+and\s+/).map((s) => s.trim()) : [];
  return { post: r.method() === 'POST', 子句, 參數, 內容: body, 文字: `${decodeURIComponent(u.search)} ${fs} ${JSON.stringify(Object.fromEntries(Object.entries(body ?? {}).filter(([k]) => k !== 'filter_syntax')))}`.trim() };
}
/** b 比 a 多出來的條件（子句或 參數=值） */
const 多出來 = (a: 條件, b: 條件) => [...b.子句.filter((x) => !a.子句.includes(x)), ...Object.entries(b.參數).filter(([k, v]) => a.參數[k] !== v).map(([k, v]) => `${k}=${v}`)];
const 一樣 = (a: 條件, b: 條件) => !多出來(a, b).length && !多出來(b, a).length;

/** 開頁前就開始記這頁列表 API 的請求；最後() 回最後一次的條件 */
function 記請求(page: Page, cfg: ListPageConfig) {
  const sent: 條件[] = [];
  const on = (r: Request) => { if (cfg.listApi && r.url().includes(cfg.listApi)) sent.push(條件of(r)); };
  page.on('request', on);
  return { 最後: () => sent.at(-1), 停: () => page.off('request', on) };
}

async function 開頁(page: Page, cfg: ListPageConfig, 頁籤?: string) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  if (頁籤) await p.切換分頁(頁籤);
  await 等畫面穩定(p);
  return p;
}

/** 面板第幾格（篩選對應.spec.ts 實測的順序）；用 名稱 確認沒認錯格 */
async function 第幾格(page: Page, p: ListPage, i: number, 名稱: string) {
  await p.打開篩選();
  const item = 面板(page).locator('.el-form-item').nth(i);
  const text = `${await item.innerText().catch(() => '')} ${(await item.locator('input').evaluateAll((xs) => xs.map((x) => x.getAttribute('placeholder') ?? ''))).join(' ')}`;
  expect(text.replace(/\s+/g, ''), `篩選面板第 ${i} 格要是「${名稱}」（沒有＝面板改版，要重新實測）：${text.trim().slice(0, 100)}`).toMatch(叫法(名稱.replace(/\s+/g, '')));
  return item;
}

/**
 * 勾選框：切換 → 按確認 → 送出的查詢要變；原本勾著＝取消後筆數不能變少、篩選標籤要拿掉；原本沒勾＝勾了筆數不能變多、要出現篩選標籤 → 再切回來筆數恢復。
 * 單選鈕（實測也記成勾選）切不回來：跳過寫原因。
 */
export async function 勾選切換檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 名稱: string; 第幾格: number }) {
  const rec = 記請求(page, cfg);
  const p = await 開頁(page, cfg, o.頁籤);
  const before = await p.讀取總筆數();
  const base = rec.最後();
  const item = await 第幾格(page, p, o.第幾格, o.名稱);
  const boxes = item.locator('.el-checkbox');
  test.skip(!(await boxes.count()), `「${o.名稱}」是單選鈕，切不回來：畫面版還沒做`);
  const named = boxes.filter({ hasText: 整段(o.名稱) });
  const box = (await named.count()) ? named.first() : boxes.first();
  const 原本勾著 = /is-checked/.test((await box.getAttribute('class')) ?? '');
  const 切換 = async () => { await p.打開篩選(); await box.click(); await 按確認(page); await 等畫面穩定(p); };

  await 切換();
  const after = await p.讀取總筆數();
  const sent = rec.最後();
  const tags = await p.讀取篩選標籤();
  expect(base && sent && !一樣(base, sent), `${原本勾著 ? '取消勾選' : '勾選'}「${o.名稱}」後送出的查詢要變：之前 ${base?.文字}｜之後 ${sent?.文字}`).toBe(true);
  test.info().annotations.push({ type: '勾選條件', description: `勾著時多的條件：${(原本勾著 ? 多出來(sent!, base!) : 多出來(base!, sent!)).join('、') || '（沒有）'}；筆數 勾著 ${原本勾著 ? before : after}／沒勾 ${原本勾著 ? after : before}` });
  if (原本勾著) {
    expect(after, `取消勾選「${o.名稱}」＝拿掉限制，筆數不能變少（${before} → ${after}）`).toBeGreaterThanOrEqual(before);
    expect(tags.some((t) => t.includes(o.名稱)), `取消勾選後篩選標籤不該還有「${o.名稱}」：${tags.join('、')}`).toBe(false);
  } else {
    expect(after, `勾選「${o.名稱}」，筆數不能變多（${before} → ${after}）`).toBeLessThanOrEqual(before);
    expect(tags.some((t) => t.includes(o.名稱)), `勾選後要出現「${o.名稱}」篩選標籤：${tags.join('、')}`).toBe(true);
  }
  await 切換();
  expect(await p.讀取總筆數(), `切回來（${原本勾著 ? '再勾上' : '取消'}）筆數要恢復`).toBe(before);
  rec.停();
}

/** 頁面物件的 listBody（POST 查詢頁的基本條件）；後端照它查 */
async function 後端(cfg: ListPageConfig, baseURL: string) {
  const listBody = cfg.listMethod === 'POST' ? loadPageModels().find((m) => m.config.path === cfg.path)?.listBody : undefined;
  return ListApi.create({ baseURL, storageStatePath: AUTH_FILE, listApi: cfg.listApi!, statusParam: cfg.statusParam ?? undefined, listBody });
}

/** 後端用畫面送出的同一組條件查筆數：POST＝畫面的 filter_syntax 整串（預設條件也照畫面）、GET＝畫面的網址參數 */
async function 後端筆數(cfg: ListPageConfig, baseURL: string, c: 條件) {
  const api = await 後端(cfg, baseURL);
  try {
    if (!c.post) return await api.count(c.參數);
    // 整份照畫面送的內容查（12-16 軟體查詢：畫面多帶 path=/software，只用 listBody 查的筆數對不上）；filter_syntax 由 count 的條件句帶
    return await api.withBody({ ...c.內容, filter_syntax: '' }).count({ [c.子句.join(' and ')]: '' });
  } finally { await api.dispose(); }
}

/**
 * 沒標題的下拉（名稱＝畫面上的預設值）：一個一個試沒選的選項（多選先拿掉原本選的），挑到篩完有資料的就停 →
 * 查詢要變、篩選標籤要顯示這個選項、畫面筆數＝後端用同一組條件查的筆數 → 選回預設值筆數恢復。都沒資料＝跳過寫原因。
 * 「移除全部篩選」不會把它變回預設（12-16 資產CPE查詢 機關：移除後停在選的那個機關），所以恢復是選回預設值。
 */
export async function 面板下拉檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 名稱: string; 第幾格: number }, baseURL: string) {
  const rec = 記請求(page, cfg);
  const p = await 開頁(page, cfg, o.頁籤);
  const before = await p.讀取總筆數();
  const base = rec.最後();
  const dd = page.locator('.el-select-dropdown').filter({ visible: true }).last();
  /** 只留 v 一個（多選先拿掉原本選的：直接點別的選項，預設的「全部」會蓋掉它，12-16 實測）→ 確認；回下拉裡所有選項 */
  let 認過格 = false; // 第一次打開時格子顯示預設值＝名稱，用它認格；之後顯示的是選過的值
  const 選 = async (v: string | ((texts: string[]) => string | undefined)) => {
    const item = await 第幾格(page, p, o.第幾格, 認過格 ? '' : o.名稱);
    認過格 = true;
    for (let n = await item.locator('.el-tag .el-tag__close').count(); n > 0; n--) { await item.locator('.el-tag .el-tag__close').first().click(); await page.waitForTimeout(300); }
    await item.locator('.el-select').first().click();
    await dd.waitFor();
    const opts = dd.locator('.el-select-dropdown__item:not(.is-disabled)');
    const texts = (await opts.allInnerTexts()).map((t) => t.trim());
    const pick = typeof v === 'string' ? v : v(texts);
    if (pick) {
      if (!/is-selected/.test((await opts.nth(texts.indexOf(pick)).getAttribute('class')) ?? '')) await opts.nth(texts.indexOf(pick)).click();
      await page.waitForTimeout(300);
    }
    await item.click({ position: { x: 2, y: 2 } }).catch(() => {}); // 收下拉，面板留著按確認
    await 按確認(page);
    await 等畫面穩定(p);
    return pick;
  };
  const 試過: string[] = [];
  for (let k = 0; k < 4; k++) {
    const v = await 選((texts) => texts.find((t) => t && t !== o.名稱 && !試過.includes(t)));
    test.skip(!v, `「${o.名稱}」除了預設沒有別的選項${試過.length ? `（試過 ${試過.join('、')} 都沒資料）` : ''}`);
    試過.push(v!);
    const after = await p.讀取總筆數();
    if (!after && k < 3) continue;
    const sent = rec.最後();
    const tags = await p.讀取篩選標籤();
    expect(base && sent && !一樣(base, sent), `選「${v}」後送出的查詢要變：之前 ${base?.文字}｜之後 ${sent?.文字}`).toBe(true);
    expect(tags.some((t) => t.replace(/\s+/g, '').includes(v!.replace(/\s+/g, ''))), `篩選標籤要顯示「${v}」：${tags.join('、')}`).toBe(true);
    test.skip(!after, `試了 ${試過.join('、')}，篩完都沒有資料（查詢、標籤已驗過）`);
    const want = await 後端筆數(cfg, baseURL, sent!);
    test.info().annotations.push({ type: '選項', description: `${v}：多的條件 ${多出來(base!, sent!).join('、')}；少的條件 ${多出來(sent!, base!).join('、') || '（沒有）'}；${after} 筆（預設 ${before}）；標籤 ${tags.join('、')}` });
    // 畫面數字會晚一點更新（12-16 一次讀到 1208、後端 263，重跑是 263）：15 秒內等到一樣
    await expect.poll(() => p.讀取總筆數(), { timeout: 15_000, message: `選「${v}」，畫面筆數要等於後端用同一組條件查的筆數（${want}）` }).toBe(want);
    break;
  }
  await 選(o.名稱);
  // 名稱是提示字、不是選項（CVSS風險等級，沒有預設值）：選不回去，拿掉它的篩選標籤（12-16）
  if ((await p.讀取篩選標籤()).some((t) => t.startsWith(`${o.名稱}：`))) { await p.移除篩選標籤(o.名稱); await 等畫面穩定(p); }
  expect(await p.讀取總筆數(), `選回預設「${o.名稱}」筆數要恢復`).toBe(before);
  rec.停();
}

/** 打開階層下拉，回第一層的選項文字（不勾）；Esc 收起來 */
async function 第一層選項(page: Page, p: ListPage, 欄位: string): Promise<string[]> {
  await p.打開篩選();
  const panel = 面板(page);
  const cas = panel.locator('.el-cascader').filter({ has: page.locator(`input[placeholder="${欄位.replace(/"/g, '\\"')}"]`) })
    .or(panel.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: 整段(欄位) }) }).locator('.el-cascader')).first();
  const menus = page.locator('.el-cascader-menu').filter({ visible: true });
  await cas.click({ timeout: 10_000 });
  await menus.first().waitFor({ timeout: 10_000 });
  const out = (await menus.first().locator('.el-cascader-node__label').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  await page.keyboard.press('Escape');
  await menus.first().waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  return out;
}

/**
 * 階層下拉、表格沒有欄可以認列（資產CPE查詢 部門樹、標籤）：勾第一層第一個 →
 * 前端送出的查詢要多一個帶這個值的條件、筆數不比篩選前多；條件是「欄位 = '值'」（agg-query）或網址參數時，
 * 畫面筆數＝後端同條件筆數 → 移除篩選後筆數恢復。
 * 不往下找「有資料的完整路徑」：部門樹是完全相同比對、4～5 層，往下找要用「包含」查，.89 一次要好幾分鐘（12-16 實測，測試卡 12 分鐘）。
 */
export async function 階層請求檢查(page: Page, cfg: ListPageConfig, o: { 頁籤?: string; 欄位: string }, baseURL: string) {
  const rec = 記請求(page, cfg);
  const p = await 開頁(page, cfg, o.頁籤);
  const before = await p.讀取總筆數();
  const base = rec.最後()!;
  const top = await 第一層選項(page, p, o.欄位);
  expect(top.length, `「${o.欄位}」打開要有選項`).toBeGreaterThan(0);

  await p.篩選階層(o.欄位, [top[0]!]);
  await 等畫面穩定(p);
  const sent = rec.最後()!;
  const 新條件 = 多出來(base, sent).filter((x) => x.includes(top[0]!));
  expect(新條件.length, `勾「${top[0]}」，前端送出的查詢要多一個帶這個值的條件：${sent.文字}`).toBeGreaterThan(0);
  const n = await p.讀取總筆數();
  expect(n, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  test.info().annotations.push({ type: '階層條件', description: `${新條件.join('、')}：${n} 筆（篩選前 ${before}）` });

  // 後端用同一個條件查：POST「欄位 = '值'」、GET「參數=值」；其他寫法（標籤 tags_in=["VIP"] 在請求內容裡）只驗請求
  const m = /^(.+?)\s*=\s*'(.*)'$/.exec(新條件[0]!);
  const tpl = sent.post ? (m && m[2] === top[0] ? `${m[1]} = '{v}'` : null) : 新條件[0]!.split('=')[0]!;
  if (tpl) {
    const api = await 後端(cfg, baseURL);
    let want: number;
    try { want = await api.count({ [tpl]: top[0]! }); } finally { await api.dispose(); }
    await expect.poll(() => p.讀取總筆數(), { timeout: 15_000, message: `勾「${top[0]}」：後端同條件（${tpl.replace('{v}', top[0]!)}）有 ${want} 筆，畫面筆數要一樣` }).toBe(want);
  } else test.info().annotations.push({ type: '只驗請求', description: `條件不是「欄位 = '值'」（${新條件[0]}），沒有跟後端比筆數` });

  await p.移除全部篩選();
  expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
  rec.停();
}
