// 流程：各項表單分析跟著變｜代號：F24｜頁面：各項表單分析
// F24 資產管理 › 各項表單分析 跟著申請、核可變（畫面版）。API 版在 _api/資產管理/13_盤點與統計.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F24（掛在 F01、F06、F10 後面）。申請、核可用 API 做（畫面版已在 F01／F06／F10），這支看統計頁。
// 〔實測 11-05 probe〕前 3 張圓餅圖的圖例直接寫數字：「IP配發表單 7122 申請中：11 件 已抽單：77 件 已通過：7022 件 已退回：12 件」
//   （數字和「件」中間夾零寬空白）；資產一級維運表單、IP回收表單同樣。後面 3 張長條圖是「…- 申請中」各申請人件數，標題也含表單名，
//   用「有『已通過：』」挑圓餅圖。數字只比前後差值。
import { test, expect, type Page } from '@playwright/test';
import { Api, ADMIN, OTHER, PATH, mark } from '../../_api/資產管理/_lib';
import { 各項表單分析頁 } from '../../../../pom/pages/各項表單分析頁';

const 表單 = ['IP配發表單', '資產一級維運表單', 'IP回收表單'] as const;
type 數字 = { 申請中: number; 已通過: number };

async function 讀畫面(page: Page): Promise<Record<(typeof 表單)[number], 數字>> {
  const p = new 各項表單分析頁(page);
  await page.goto('about:blank');
  await p.開啟();
  const out: any = {};
  for (const 名 of 表單) {
    const 圖 = p.圖表().filter({ hasText: 名 }).filter({ hasText: '已通過：' });
    await expect(圖, `各項表單分析 找不到「${名}」圓餅圖`).toHaveCount(1, { timeout: 30_000 });
    const t = (await 圖.innerText()).replace(/[​\s]+/g, '');
    const n = (k: string) => Number(new RegExp(`${k}：(\\d+)件`).exec(t)?.[1] ?? NaN);
    out[名] = { 申請中: n('申請中'), 已通過: n('已通過') };
    expect(Number.isNaN(out[名].申請中) || Number.isNaN(out[名].已通過), `「${名}」圓餅圖讀不到數字：${t}`).toBe(false);
  }
  return out;
}

test('F24 各項表單分析：配發／變更／回收 送出後畫面申請中 +1，核可後申請中回原值、已通過 +1', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ipA, ipB, ipC] = await api.freeIps(3);
  // 指派會自動產生一張已通過的配發單，要在讀「之前」的數字前做完
  expect((await api.allocate([ipB, ipC], ADMIN)).status).toBe(201);
  const m = mark('F24畫面');
  const 未核可: [string, string][] = [];
  try {
    const 前 = await 讀畫面(page);
    const a = await api.newApply(m);
    const s = await api.newSwap(ipB, ADMIN, OTHER, m);
    const r = await api.newRevoke([ipC], m);
    for (const x of [a, s, r]) expect(x.status, x.text).toBe(201);
    未核可.push([a.json.ApplyCode, PATH.配發申請], [s.json.SwapCode, PATH.變更申請], [r.json.RevokeCode, PATH.回收申請]);

    const 中 = await 讀畫面(page);
    for (const 名 of 表單) {
      expect.soft(中[名].申請中 - 前[名].申請中, `${名} 送出後畫面申請中要 +1`).toBe(1);
      expect.soft(中[名].已通過 - 前[名].已通過, `${名} 還沒核可，已通過不該變`).toBe(0);
    }

    expect((await api.approveApply(a.json.ApplyCode, ipA)).status).toBeLessThan(300);
    await api.waitAllotted(ipA);
    expect((await api.approveSwap(s.json.SwapCode)).status).toBeLessThan(300);
    expect((await api.approveRevoke(r.json.RevokeCode)).status).toBeLessThan(300);
    未核可.length = 0;

    const 後 = await 讀畫面(page);
    for (const 名 of 表單) {
      expect.soft(後[名].申請中, `${名} 核可後申請中要回到原值`).toBe(前[名].申請中);
      expect.soft(後[名].已通過 - 前[名].已通過, `${名} 核可後已通過要 +1`).toBe(1);
    }
  } finally {
    for (const [code, path] of 未核可) await api.draw(code, path).catch(() => {});
    await api.easyRevoke([ipA, ipB, ipC]).catch(() => {});
  }
});
