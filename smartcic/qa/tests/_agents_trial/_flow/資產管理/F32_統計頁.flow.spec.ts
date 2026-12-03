// 流程：統計頁跟著變｜代號：F32｜頁面：作業系統部門分析、部門資產統計、資產使用率
// F32 資產管理 › 管理者(主頁) Allotment、資產分析 › 資產使用率、部門資產統計 跟著指派變（畫面版）。API 版在 _api/資產管理/13_盤點與統計.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F32（配發後已配發數 +1；部門來源不清楚，先只驗總數）。指派、回收用 API 做（畫面版已在 F01），這支看統計頁。
// 〔實測 11-24 probe〕
//   - 管理者(主頁) 內容在 iframe（tgipwebui AdminIndex）；Allotment 圓餅圖的資料標籤是「12.34%(40,893)」（每個標籤文字出現兩次），
//     後面接圖例「已配發/未使用、已配發/已使用、未配發/已使用、未配發/未使用」，順序一一對應。
//   - 資產使用率、部門資產統計 的長條圖畫面上沒有數字（只在滑鼠提示），使用者拿數字的方式是「下載 EXCEL」，實際下載的是 CSV：
//     帳號,姓名,部門,資產使用數量,資產未使用數量／帳號,姓名,部門,一級維運,二級維運。
//   - 「改作業系統 +1」只在 API 版驗：主頁作業系統圖只畫 Top 10，作業系統部門分析 只算使用中 IP（要掃描才會有），新的作業系統上不了畫面。
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { Api, ADMIN } from '../../_api/資產管理/_lib';
import { 資產使用率頁 } from '../../../../pom/pages/資產使用率頁';
import { 部門資產統計頁 } from '../../../../pom/pages/部門資產統計頁';

const 圖例 = ['已配發/未使用', '已配發/已使用', '未配發/已使用', '未配發/未使用'] as const;

async function 讀Allotment(page: Page): Promise<Record<(typeof 圖例)[number], number>> {
  await page.goto('about:blank');
  await page.goto('/assetsmanager/#/admindashboard');
  const body = page.frameLocator('iframe').locator('body');
  await expect(body, '管理者(主頁) 的 Allotment 圖沒出來').toContainText('未配發/未使用', { timeout: 60_000 });
  const t = (await body.innerText()).replace(/[​\s]+/g, '');
  const 段 = t.slice(t.indexOf('Allotment'), t.indexOf(圖例[0], t.indexOf('Allotment')));
  const n = [...段.matchAll(/\(([\d,]+)\)/g)].map((m) => Number(m[1].replace(/,/g, ''))).filter((_, i) => i % 2 === 0);
  expect(n.length, `Allotment 讀到的標籤數不對：${段}`).toBe(4);
  return Object.fromEntries(圖例.map((k, i) => [k, n[i]])) as any;
}

async function 讀CSV(page: Page, p: 資產使用率頁 | 部門資產統計頁, dir: string, 名: string) {
  await page.goto('about:blank');
  await p.開啟();
  const d = await p.下載('下載 EXCEL');
  const f = path.join(dir, `${名}_${Date.now()}.csv`);
  await d.saveAs(f);
  const rows = fs.readFileSync(f, 'utf-8').replace(/^﻿/, '').trim().split(/\r?\n/).map((l) => l.split(','));
  const 數 = (r: string[]) => Number(r[3]) + Number(r[4]);
  return { 總數: rows.slice(1).reduce((s, r) => s + 數(r), 0), 負責人: 數(rows.find((r) => r[0] === ADMIN) ?? ['', '', '', '0', '0']) };
}

test('F32 統計頁：指派一顆 IP 後主頁 Allotment 已配發 +1、資產使用率與部門資產統計 下載的總數 +1；回收後回原值', async ({ page }, info) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const [ip] = await api.freeIps(1);
  const dir = info.outputDir;
  fs.mkdirSync(dir, { recursive: true });
  const 已配發 = (a: Record<string, number>) => a['已配發/未使用'] + a['已配發/已使用'];
  const 讀全部 = async () => ({
    主頁: 已配發(await 讀Allotment(page)),
    使用率: await 讀CSV(page, new 資產使用率頁(page), dir, '資產使用率'),
    部門: await 讀CSV(page, new 部門資產統計頁(page), dir, '部門資產統計'),
  });
  try {
    const 前 = await 讀全部();
    expect((await api.allocate([ip], ADMIN)).status).toBe(201);
    await api.waitAllotted(ip);
    const 後 = await 讀全部();
    expect.soft(後.主頁 - 前.主頁, '管理者(主頁) Allotment 已配發要 +1').toBe(1);
    expect.soft(後.使用率.總數 - 前.使用率.總數, '資產使用率 下載的總數要 +1').toBe(1);
    expect.soft(後.使用率.負責人 - 前.使用率.負責人, `資產使用率 負責人 ${ADMIN} 那列要 +1`).toBe(1);
    expect.soft(後.部門.總數 - 前.部門.總數, '部門資產統計 下載的總數要 +1').toBe(1);

    expect((await api.easyRevoke([ip])).status).toBeLessThan(300);
    await api.waitAllotted(ip, false);
    expect(已配發(await 讀Allotment(page)), '回收後 Allotment 已配發要回原值').toBe(前.主頁);
  } finally {
    await api.easyRevoke([ip]).catch(() => {});
  }
});
