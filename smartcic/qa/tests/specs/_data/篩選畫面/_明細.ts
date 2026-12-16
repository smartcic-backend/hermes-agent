/**
 * 表格上沒有這欄、值在「點某一格打開的明細視窗」裡（資產CPE查詢：一列是一個軟體，IP／Hostname／作業系統
 * 要點「資產數量」開「資產清單詳細資訊」才看得到；作業系統還要展開那一列），
 * 或在主表格那一列展開後的內容裡（開啟欄＝「(展開列)」；軟體查詢：點列最左邊的箭頭看作業系統、軟體安裝位置）。
 * 值從第一列的明細挑（不寫死）→ 用它篩 → 結果每列（最多看 5 列）的明細都要含這個值 → 移除篩選後筆數恢復。
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../../../../pom/lib/ListPage';
import { 等畫面穩定 } from './_lib';

export type 明細欄位 = {
  種類: '明細';
  /** 點哪一欄打開明細（表頭名稱）；「(展開列)」＝點那一列最左邊的展開箭頭 */
  開啟欄: string;
  /** 明細視窗標題（頁面物件 dialogs 的鍵） */
  視窗: string;
  /** 值在明細裡的名稱：明細表格的欄名，或展開後「名稱：值」的名稱 */
  明細欄: string;
};

const 最多看 = 5;
const 最多展開 = 20;

const 展開列 = '(展開列)';
// 展開後列底下多一個 <tr><td class="el-table__expanded-cell">（Element Plus），資料列＝不含它的列
const 資料列 = '.el-table__body-wrapper tbody tr:not(:has(> td.el-table__expanded-cell))';
// 「名稱：」和值在畫面上同一行、innerText 可能斷成兩行；值是空的（軟體安裝位置：）時下一行是別的「名稱：」，不能當值
const 展開值 = (文字: string, 名稱: string) => {
  const v = 文字.match(new RegExp(`${名稱}：\\s*([^\\n\\t]*)`))?.[1]?.trim() ?? '';
  return /^[^\s：]{1,12}：/.test(v) ? '' : v;
};

/** 打開第 i 列的明細、展開裡面的列，回 { 文字, 值 }（值＝明細第一列的「明細欄」） */
async function 讀明細(p: ListPage, i: number, o: 明細欄位) {
  if (o.開啟欄 === 展開列) {
    const row = p.目前區塊().locator(資料列).nth(i);
    await row.locator('.el-table__expand-icon').click();
    const 展開 = row.locator('xpath=following-sibling::tr[1]').locator('td.el-table__expanded-cell');
    await 展開.waitFor();
    const 文字 = await 展開.innerText();
    await row.locator('.el-table__expand-icon').click();
    return { 文字, 值: 展開值(文字, o.明細欄) };
  }
  const heads = await p.讀取表頭();
  const col = heads.indexOf(o.開啟欄);
  expect(col, `表格要有「${o.開啟欄}」欄（點它開明細）；畫面表頭：${heads.join('、')}`).toBeGreaterThanOrEqual(0);
  const cell = p.目前區塊().locator('.el-table__body-wrapper tbody tr').nth(i).locator('td').nth(col);
  await cell.locator('a, button, span, div').first().click();
  const dlg = p.視窗(o.視窗);
  await dlg.waitFor();
  await dlg.locator('.el-table__body tr').first().waitFor();
  const 值 = await 明細值(dlg, o.明細欄);
  const 文字 = await dlg.innerText();
  await p.關閉彈窗();
  return { 文字, 值 };
}

async function 明細值(dlg: Locator, 名稱: string): Promise<string> {
  const heads = (await dlg.locator('.el-table__header th').allInnerTexts()).map((t) => t.trim());
  const at = heads.indexOf(名稱);
  if (at >= 0) return (await dlg.locator('.el-table__body tr').first().locator('td').nth(at).innerText()).trim();
  // 不是表格欄：展開列（「作業系統：…」寫在展開內容裡）
  const icons = dlg.locator('.el-table__expand-icon:not(.el-table__expand-icon--expanded)');
  for (let n = Math.min(await icons.count(), 最多展開); n > 0; n--) await icons.first().click();
  return 展開值(await dlg.innerText(), 名稱);
}

export async function 明細檢查(page: Page, cfg: ListPageConfig, o: 明細欄位 & { 頁籤?: string; 欄位: string }) {
  const p = new ListPage(page, cfg);
  await p.開啟();
  if (o.頁籤) await p.切換分頁(o.頁籤);
  await expect.poll(() => p.讀取總筆數(), { timeout: 15_000, message: '要有資料才挑得到值' }).toBeGreaterThan(0);
  const before = await p.讀取總筆數();
  // 值從第一頁挑第一個不是空的（前幾列可能剛好沒填）
  const 列數 = await p.目前區塊().locator(資料列).count();
  let 值 = '';
  for (let i = 0; i < 列數 && !值; i++) 值 = (await 讀明細(p, i, o)).值;
  expect(值, `第一頁 ${列數} 列的「${o.開啟欄}」明細裡都沒有「${o.明細欄}」的值，挑不到篩選值`).not.toBe('');
  // 有後端查詢會當特殊符號的字（% _ \ ' "：安裝路徑 %ProgramFiles%\...）就拿最長一段沒有特殊字的篩（12-16 整串篩 0 筆，記在 annotation）；太長取前 30 字
  const 段 = 值.split(/[%_\\'"]+/).map((x) => x.trim()).sort((a, b) => b.length - a.length)[0] ?? '';
  const 篩值 = (段 !== 值 && 段.length >= 3 ? 段 : 值).slice(0, 30);
  if (篩值 !== 值) test.info().annotations.push({ type: '篩選值', description: `明細值「${值}」有特殊字元或太長，改用「${篩值}」篩` });

  await p.篩選文字(o.欄位, 篩值);
  await 等畫面穩定(p);
  const after = await p.讀取總筆數();
  expect(after, `用第一列明細的值「${值}」篩，至少要有 1 筆（那一列自己）`).toBeGreaterThanOrEqual(1);
  expect(after, '篩選後筆數不能比篩選前多').toBeLessThanOrEqual(before);
  const n = Math.min(await p.目前區塊().locator(資料列).count(), 最多看);
  for (let i = 0; i < n; i++) {
    const { 文字 } = await 讀明細(p, i, o);
    expect(文字.toLowerCase(), `第 ${i + 1} 列的「${o.開啟欄}」明細要含「${篩值}」`).toContain(篩值.toLowerCase());
  }

  await p.移除全部篩選();
  expect(await p.讀取總筆數(), '移除篩選後筆數要恢復').toBe(before);
}
