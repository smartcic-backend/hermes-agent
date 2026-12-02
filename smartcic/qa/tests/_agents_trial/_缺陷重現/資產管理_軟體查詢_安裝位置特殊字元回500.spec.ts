// 資產管理 › 軟體查詢：「軟體安裝位置」結尾是反斜線（\）或 % 時不能回 500。不需要資料（空環境也能跑），只看 API 狀態碼。
// 2026-10-20 v26.10：結尾反斜線 → 500（前端把值直接塞進 filter_syntax，結尾的反斜線跳脫掉收尾的單引號）；結尾 % → 200。
// 「含反斜線的路徑查不到資料」那一半要有軟體資料，見 B16_軟體安裝位置反斜線.spec.ts。
import { test, expect, type Page } from '@playwright/test';
import { 軟體查詢頁 } from '../../../pom/pages/軟體查詢頁';

const AGG = /\/assets-inspect-data\/agg-query\//;
const panel = (page: Page) => page.getByRole('tooltip').filter({ has: page.getByRole('button', { name: '確認', exact: true }) });

for (const [label, value] of [
  ['結尾反斜線', 'C:\\Program Files\\Java\\jre1.8.0_112\\'],
  ['結尾百分比', 'C:\\Program Files\\HP IO Accelerator\\%'],
  ['中間反斜線（對照：不在結尾）', 'C:\\Program Files\\Java'],
  ['沒有特殊字元（對照）', 'jre1.8.0_112'],
]) {
  test(`軟體查詢 › 軟體安裝位置：${label}`, async ({ page }) => {
    test.fail(label === '結尾反斜線', '資產管理_軟體查詢_安裝位置結尾反斜線回 500。2026-10-27 重測缺陷還在。斷言寫的是正確行為：缺陷還在＝這支綠，修好後會變紅→拿掉這行、提示結案（架構 §9、決策 D22）');
    const p = new 軟體查詢頁(page);
    await p.開啟();
    await p.打開篩選();
    await panel(page).getByRole('textbox', { name: '軟體安裝位置', exact: true }).fill(value);
    const resp = page.waitForResponse((r) => r.request().method() === 'POST' && AGG.test(r.url()), { timeout: 60_000 });
    await panel(page).getByRole('button', { name: '確認', exact: true }).click();
    const r = await resp;
    const sent = (r.request().postDataJSON() as { filter_syntax?: string }).filter_syntax ?? '';
    const body = (await r.text()).slice(0, 200);
    console.log(`[${label}] HTTP ${r.status()} ｜送出 ${sent} ｜回應 ${body}`);
    test.info().annotations.push({ type: label, description: `HTTP ${r.status()}｜${sent}｜${body}` });
    expect.soft(r.status(), `「${value}」不應該回 500`).not.toBe(500);
  });
}
