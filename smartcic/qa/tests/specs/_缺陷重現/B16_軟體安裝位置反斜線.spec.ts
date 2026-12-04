// B16 重現：軟體查詢的「軟體安裝位置」用含反斜線的完整路徑篩選，查不到資料。
// 使用者 2026-10-08 手動確認：填 C:\Program Files\Java\jre1.8.0_112\ 也查不到；夜間篩選檢查用 %ProgramFiles%\Hewlett-Packard\iLO 3 也是 0 筆。
// 這支只查詢、不改資料。每個值都記下：前端送出的 filter_syntax、API 回的筆數、畫面總筆數，給開發看。
// 對照組：同一個路徑去掉反斜線的片段（jre1.8.0_112）應該查得到，證明資料存在、問題出在反斜線。
import { test, expect, type Page } from '@playwright/test';
import { 軟體查詢頁 } from '../../../pom/pages/軟體查詢頁';

const AGG = /\/assets-inspect-data\/agg-query\//;
/** 篩選面板＝帶「確認」按鈕的那個浮動框（同 pom/lib/ListPage.ts） */
const panel = (page: Page) => page.getByRole('tooltip').filter({ has: page.getByRole('button', { name: '確認', exact: true }) });

async function filterLocation(page: Page, p: 軟體查詢頁, value: string) {
  await page.goto('about:blank'); // 同一個網址再開一次不會重新載入，等列表會卡住（匯入測試踩過）
  await p.開啟();
  await p.打開篩選();
  await panel(page).getByRole('textbox', { name: '軟體安裝位置', exact: true }).fill(value);
  const resp = page.waitForResponse((r) => r.request().method() === 'POST' && AGG.test(r.url()), { timeout: 120_000 });
  await panel(page).getByRole('button', { name: '確認', exact: true }).click();
  const r = await resp;
  const body = r.request().postDataJSON() as { filter_syntax?: string };
  const clause = (body.filter_syntax ?? '').split(/\s+and\s+/i).find((c) => c.includes('location')) ?? '(找不到 location 條件)';
  const json = (await r.json().catch(() => ({}))) as { totalResources?: number; count?: number };
  const total = await p.讀取總筆數();
  test.info().annotations.push({ type: `「${value}」`, description: `HTTP ${r.status()}｜送出 ${clause}｜畫面共 ${total} 列` });
  return { status: r.status(), clause, total };
}

test('軟體安裝位置：含反斜線的完整路徑查不到，去掉反斜線的片段查得到', async ({ page }) => {
  const p = new 軟體查詢頁(page);

  const control = await test.step('對照：jre1.8.0_112（不含反斜線）', () => filterLocation(page, p, 'jre1.8.0_112'));
  expect(control.status).toBe(200);
  expect(control.total, '資料存在：不含反斜線的片段查得到').toBeGreaterThan(0);

  for (const v of ['C:\\Program Files\\Java\\jre1.8.0_112\\', '%ProgramFiles%\\Hewlett-Packard\\iLO 3']) {
    await test.step(`完整路徑：${v}`, async () => {
      const r = await filterLocation(page, p, v);
      expect(r.status).toBe(200);
      // 正確結果：路徑本身就在資料裡，應該查得到（至少 1 筆）
      expect.soft(r.total, `用資料裡真實存在的路徑「${v}」篩選，應該查得到`).toBeGreaterThan(0);
    });
  }
});
