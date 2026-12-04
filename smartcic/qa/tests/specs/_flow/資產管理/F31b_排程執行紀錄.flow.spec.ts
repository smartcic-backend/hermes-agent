// 流程：掃描排程真的會跑、暫停會停｜代號：F31b｜頁面：—
// F31b 資產管理 › SNMP Scan 排程、Nmap Scan 排程：排程每分鐘跑 → 「紀錄」有執行紀錄 → 暫停後不再多（畫面版）。API 版在 _api/資產管理/18_排程執行紀錄.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F31b（使用者 11-20）。
// 新增排程、填表的點法同 F31_Scan參數與掃描排程.flow.spec.ts；cron 改成「* * * * *」用 API 補（新增視窗的排程週期是下拉組合，
//   F31 只驗新增本身；這支驗的是「跑不跑」，排程的建法不是重點）。暫停、看紀錄都用畫面。
// 〔實測 11-20 probe〕列上「紀錄」(icon-log) 開「scan 歷史紀錄 - <標題>」視窗，底下「1~N列 / 共N列」。
import { test, expect, type Page } from '../../../fixtures';
import { Api, mark, 排程, 紀錄筆數, 觀察, 紀錄開始時間, 暫停後才開始 } from '../../_api/資產管理/_lib';
import { Nmap_Scan_排程頁 } from '../../../../pom/pages/Nmap Scan 排程頁';
import { SNMP_Scan_排程頁 } from '../../../../pom/pages/SNMP Scan 排程頁';

/** 畫面「紀錄」視窗裡的總筆數 */
async function 畫面紀錄數(page: Page, 頁: Nmap_Scan_排程頁 | SNMP_Scan_排程頁, title: string) {
  await 頁.開啟();
  const 回來 = page.waitForResponse((r) => r.url().includes('/task-exec-record/'), { timeout: 15_000 });
  await page.locator('.el-table__row').filter({ hasText: title }).first().locator('button:has(.icon-log)').click();
  const dlg = page.locator('.el-dialog, div.panel').filter({ visible: true }).filter({ hasText: `歷史紀錄 - ${title}` }).last();
  const pager = dlg.getByText(/共\s*\d+\s*列/).first();
  await 回來; // 紀錄清單的請求回來才讀筆數
  await expect(pager).toBeVisible({ timeout: 15_000 });
  const n = Number((await pager.innerText()).match(/共\s*(\d+)\s*列/)![1]);
  await dlg.getByRole('button', { name: '取消' }).click();
  return n;
}

test('F31b 掃描排程每分鐘：紀錄視窗看到執行紀錄 → 畫面暫停 → 2 分鐘內紀錄不再增加', async ({ page }) => {
  test.setTimeout(540_000);
  const api = await Api.as(page);
  const m = mark('F31bUI');
  const 頁 = { nmap: new Nmap_Scan_排程頁(page), snmp: new SNMP_Scan_排程頁(page) };
  const ids: Partial<Record<'nmap' | 'snmp', number>> = {};
  const pausedAt: Record<string, number> = {};
  const title = { nmap: `${m}-NMAP`, snmp: `${m}-SNMP` };
  try {
    // 前置：建兩個排程（每分鐘、啟動）
    const common = { description: m, status: 'active', schedule_type: 'crontab', crontab_display: '* * * * *' };
    const n = await api.post(排程.nmap.api, { ...common, title: title.nmap, scan_mod: 'icmp-only', scan_host_range: '192.0.2.0/29', scan_speed: 'T4' }, 排程.nmap.path);
    expect(n.status, n.text).toBe(201);
    ids.nmap = n.json.id;
    const s = await api.post(排程.snmp.api, { ...common, title: title.snmp, version: 'v2', port: 161, read_community: ['public'], network: ['192.0.2.0/29'] }, 排程.snmp.path);
    expect(s.status, s.text).toBe(201);
    ids.snmp = s.json.id;

    for (const k of ['nmap', 'snmp'] as const) {
      // 1. 等 API 看到有紀錄，再到畫面「紀錄」確認看得到
      await expect.poll(() => 紀錄筆數(api, k, ids[k]!), { timeout: 200_000, intervals: [10_000], message: `${k} 排程啟動 3 分鐘還沒有執行紀錄` }).toBeGreaterThan(0);
      expect(await 畫面紀錄數(page, 頁[k], title[k]), `${k}「紀錄」視窗看不到執行紀錄`).toBeGreaterThan(0);
      // 2. 畫面按暫停
      const w = page.waitForResponse((r) => r.url().includes(排程[k].api) && r.request().method() === 'PATCH', { timeout: 30_000 });
      await page.locator('.el-table__row').filter({ hasText: title[k] }).first().locator('button:has(.el-icon-video-pause)').click();
      const box = page.locator('.el-message-box').filter({ visible: true });
      if (await box.isVisible({ timeout: 2_000 }).catch(() => false)) await box.getByRole('button', { name: /確認|確定/ }).click();
      expect((await w).status(), `${k} 暫停失敗`).toBeLessThan(300);
      await expect(page.locator('.el-table__row').filter({ hasText: title[k] }).first().locator('button:has(.el-icon-video-play)'), '暫停後按鈕要變成「啟動」').toBeVisible();
      const after = (await api.get(`${排程[k].api}${ids[k]}/`, 排程[k].path)).json;
      expect(after.status).toBe('disabled');
      pausedAt[k] = Date.parse(after.updated_at); // 伺服器時間
    }
    // 3. 觀察 3 分鐘：暫停 60 秒後不能再有新開始的執行（判準見 _lib 暫停後才開始）；畫面紀錄視窗的筆數要跟 API 一致
    await 觀察(180_000);
    for (const k of ['nmap', 'snmp'] as const) {
      const starts = await 紀錄開始時間(api, k, ids[k]!);
      test.info().annotations.push({ type: `${k} 執行開始時間（暫停於 ${new Date(pausedAt[k]).toISOString()}）`, description: starts.join('、') });
      expect(暫停後才開始(starts, pausedAt[k]), `${k} 暫停 1 分鐘後還有新的執行`).toEqual([]);
      expect(await 畫面紀錄數(page, 頁[k], title[k]), `${k}「紀錄」視窗筆數跟 API 不一致`).toBe(await 紀錄筆數(api, k, ids[k]!));
    }
  } finally {
    for (const k of ['nmap', 'snmp'] as const) if (ids[k]) await api.call('DELETE', `${排程[k].api}${ids[k]}/`, undefined, 排程[k].path).catch(() => {});
  }
});
