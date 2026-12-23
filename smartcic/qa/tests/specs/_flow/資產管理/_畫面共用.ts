// 資產管理畫面版共用的小工具（不是測試檔，檔名開頭 _ 不會被當成 spec）
import { expect, type Page } from '@playwright/test';
import type { ListPage } from '../../../../pom/lib/ListPage';
import { 名稱樣式 } from '../../../../pom/lib/同名';
import { PATH, type Api } from '../../_api/資產管理/_lib';

/**
 * 標題符合、而且使用者點得到的收據對話框有幾個。
 * 收據會同時有兩份同名對話框：真的那份（PdfDialog）和給「下載 PDF／寄送email」截圖用的隱藏複本
 * （PdfDownload，opacity:0＋pointer-events:none，永遠不會消失）。Playwright 把複本也當「看得到」，
 * 所以只算 pointer-events 不是 none 的（同 tests/fixtures.ts 的 isInteractiveDialog，2026-09-18）。
 */
async function 點得到的收據(page: Page, 標題: string): Promise<number> {
  // 兩個版本標題叫法不同（資產一級維運變更表單／資產負責人變更表單，pom/lib/同名.ts）
  const 開頭 = 名稱樣式(標題.split('<單號>')[0]!);
  return page.locator('.el-dialog, div.panel').evaluateAll(
    (els, 開頭) =>
      els.filter((e) => {
        const t = e.querySelector('.el-dialog__title, .panel-title, header h2')?.textContent ?? '';
        if (!new RegExp(開頭).test(t) || e.getBoundingClientRect().width === 0) return false;
        for (let n: Element | null = e; n; n = n.parentElement) if (getComputedStyle(n).pointerEvents === 'none') return false;
        return true;
      }).length,
    開頭,
  );
}

/**
 * 送出申請後跳的收據對話框（「IP配發申請表單-<單號>」「IP回收申請-<單號>」…）按「關閉」並確認真的關掉。
 * 不關的話換頁它還在，會擋住下一頁的篩選按鈕。
 * 〔實測 11-03〕剛彈出時按「關閉」有時點到了卻沒關（F06 trace：點擊成功、前後都還在），所以沒消失就再按，最多 3 次；
 * 「還開著」只看點得到的那份，不然會一直去點隱藏複本點到逾時（F10 trace）。
 */
export async function 關收據(頁: ListPage, 標題: string) {
  const page = 頁.page;
  await expect.poll(() => 點得到的收據(page, 標題), { timeout: 30_000, message: `「${標題}」收據沒有跳出來` }).toBeGreaterThan(0);
  for (let i = 0; i < 3 && (await 點得到的收據(page, 標題)) > 0; i++) {
    await 頁.按視窗按鈕(標題, '關閉');
    await expect.poll(() => 點得到的收據(page, 標題), { timeout: 5_000 }).toBe(0).catch(() => {});
  }
  expect(await 點得到的收據(page, 標題), `「${標題}」收據對話框關不掉`).toBe(0);
}

// ── 盤點（F26、F28 畫面版的前置）：用 API 建一個「啟用、期間含今天」的盤點，等背景產生資產清單 ──
// 格式同 _api/資產管理/06_盤點.api.spec.ts（要送畫面那一整包，只送必填會 500）。
// pom/recipes/資產盤點.mjs 的 setup 只會挑現有進行中的盤點，.89 重置後沒有（〔實測 11-05〕F28 前置失敗）
const 盤點API = '/assetsmanagerapi/celery/asset-confirm-request/';
const 天 = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');
export const 盤點日期 = 天;
/** over：蓋掉預設值（F27 用 { status: 'disabled' } 或過去的期間） */
export async function 建盤點(api: Api, title: string, over: Record<string, unknown> = {}): Promise<{ id: number; name: string }> {
  const tpl = (subject: string) => ({ subject, body: '<p>QA 自動化測試盤點通知</p>' });
  const c = await api.post(盤點API, {
    title, description: title + ' 自動化，可刪', remind_start_date: 天(0), expiration_date: 天(7),
    remind_after: 0, remind_count: 0, remind_supervisor_count: 0,
    remind_template: tpl(title), remind_supervisor_template: tpl(title + '（通知主管）'), remind_email_cc: [],
    status: 'active', crontab_display: '0 5 * * *', task_email_enabled: false, task_email_to: [], task_success_send_email: false,
    ...over,
  }, PATH.盤點建立);
  expect(c.status, `建盤點失敗：${c.text}`).toBe(201);
  try {
    await expect.poll(async () => (await api.get(`${盤點API}${c.json.id}/`, PATH.盤點建立)).json?.build_status, { timeout: 120_000, intervals: [2000], message: '盤點的資產清單沒產生完（.89 背景工作卡住時會這樣，11-20 遇過）' }).toBe('success');
  } catch (e) {
    await 刪盤點(api, c.json.id).catch(() => {}); // 呼叫端拿不到 id，這裡自己清，不留垃圾盤點
    throw e;
  }
  return { id: c.json.id, name: title };
}
export async function 刪盤點(api: Api, id: number) {
  await api.call('DELETE', `${盤點API}${id}/`, undefined, PATH.盤點建立);
}

/** 收據有沒有開著（只算點得到的那份） */
export const 收據開著 = async (頁: ListPage, 標題: string) => (await 點得到的收據(頁.page, 標題)) > 0;

// ── 掃描排程（Nmap／SNMP「新增 scan 排程」視窗）〔11-26 重測 F31〕 ──
type Loc = ReturnType<Page['locator']>;

/**
 * 視窗裡某個 el-form-item 的下拉選一個選項。點開後不要馬上 isVisible() 再補點：
 * 下拉還在展開動畫會判「沒開」，第二下反而把它關掉（11-26 F31 失敗原因）。
 */
export async function 選下拉(page: Page, 視窗: Loc, 欄名: string | RegExp, 選項: string) {
  const item = 視窗.locator('.el-form-item').filter({ has: page.locator('.el-form-item__label', { hasText: 欄名 }) }).first();
  const opened = page.locator('.el-select-dropdown, .el-select__popper').filter({ visible: true });
  const opt = page.locator('.el-select-dropdown__item').filter({ visible: true }).filter({ hasText: 選項 }).first();
  await expect(async () => {
    if (!(await opened.count())) await item.locator('.el-select__wrapper, .el-select').first().click();
    await expect(opt).toBeVisible({ timeout: 3_000 });
  }, `「${欄名}」下拉應選得到 ${選項}`).toPass({ timeout: 20_000 });
  await opt.click();
  await expect(opened).toHaveCount(0, { timeout: 5_000 }).catch(() => {});
}

/**
 * 掃描模式選自建的 Scan 參數：「掃描模式」只有固定的 custom／icmp-only／os-discovery，
 * 要先選 custom 才會多出「掃描參數」下拉（選項＝ParameterName；同 API 版 scan_mod: 'custom'）。
 */
export async function 選Scan參數(page: Page, 視窗: Loc, 參數名稱: string) {
  await 選下拉(page, 視窗, '掃描模式', 'custom');
  await 選下拉(page, 視窗, '掃描參數', 參數名稱);
}

/**
 * 掃瞄範圍：左右穿梭框（左「ip列表」勾 → 按 › 移到右「已選擇ip」）。預設選 QA 種子網段 192.0.2.0，
 * 不碰真實網段（.89 掃不到東西，但別讓排程掛在正式網段上）。舊版畫面是樹狀勾選，找不到穿梭框才退回去勾樹的第一項。
 */
export async function 選掃瞄範圍(page: Page, 視窗: Loc, 網段 = '192.0.2.0') {
  const panels = 視窗.locator('.el-transfer-panel');
  // count() 不會等：視窗剛開、1321 筆清單還沒畫出來就判「沒有穿梭框」（11-26 SNMP 視窗踩到）→ 先等其中一種出現
  await panels.or(視窗.locator('.el-tree-node__content')).first().waitFor({ state: 'visible', timeout: 15_000 });
  if (!(await panels.count())) {
    const cb = 視窗.locator('.el-tree-node__content .el-checkbox').first();
    await cb.waitFor({ state: 'visible', timeout: 10_000 });
    await cb.click();
    return;
  }
  const left = panels.first();
  await left.locator('input').filter({ visible: true }).last().fill(網段);
  const item = left.locator('.el-transfer-panel__item').filter({ visible: true }).filter({ hasText: 網段 }).first();
  await expect(item, `掃瞄範圍左邊 ip列表找不到 ${網段}`).toBeVisible({ timeout: 10_000 });
  await item.click();
  await 視窗.locator('.el-transfer__buttons button').last().click();
  await expect(panels.last().locator('.el-transfer-panel__item').filter({ hasText: 網段 }), `${網段} 應移到右邊「已選擇ip」`).toHaveCount(1, { timeout: 5_000 });
}
