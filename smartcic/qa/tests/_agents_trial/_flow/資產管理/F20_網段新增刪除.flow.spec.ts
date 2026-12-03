// 流程：網段：新增 → 刪除｜代號：F20｜頁面：網段管理
// F20 資產管理 › 網段管理：新增 → 刪除（畫面版）。API 版在 _api/資產管理/04_網段.api.spec.ts。
// 規格：系統知識/業務流程/資產管理.md F20。前置清理用 API（_lib.ts 的 Api）；新增、刪除用畫面點。
// 網段用文件網段 198.51.100.64/29（8 顆）；04 API 版測完也會清掉所有 198.51.100.x 網段，兩支不會互相卡住。
// subnet 選項是遮罩文字（255.255.255.248），機房選項文字是「代碼-名稱」重複兩次，用包含比對（〔實測 11-05〕）。
import { test, expect } from '@playwright/test';
import { Api, AM, PATH, mark } from '../../_api/資產管理/_lib';
import { 網段管理頁 } from '../../../../pom/pages/網段管理頁';

const NET = '198.51.100.64';
const IP_FILTER = `ip = '%198.51.100.'`;

test('F20 網段：畫面新增 /29 → 背景產生 8 顆未配發 IP → 畫面刪除 → IP 消失', async ({ page }) => {
  test.setTimeout(300_000);
  const api = await Api.as(page);
  const m = mark('F20畫面');
  const segs = async () => ((await api.get(`${AM}network-segment/?page=1&size=200`, PATH.網段管理)).json?.results ?? []).filter((s: any) => String(s.Network).startsWith('198.51.100.'));
  // 上次沒清乾淨就先刪（包含 04 API 版可能留下的 198.51.100.0/24）
  for (const s of await segs()) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理);
  await expect.poll(async () => (await api.aggRows('network-ip-status', IP_FILTER)).length, { timeout: 60_000, message: '前置：198.51.100.x 的 IP 沒清乾淨' }).toBe(0);

  try {
    // 1. 網段管理 › 新增 → 填 Network、subnet、Gateway、機房 → 儲存
    const 頁 = new 網段管理頁(page);
    await 頁.開啟();
    await 頁.按頁面按鈕('新增');
    await 頁.填視窗('新增network', { Network: NET, subnet: '255.255.255.248', Gateway: '198.51.100.65', 機房位置: 'QA-SEED-機房A', 說明: m });
    const built = page.waitForResponse((r) => r.url().includes('network-segment-build/run/') && r.request().method() === 'POST', { timeout: 60_000 });
    await 頁.按視窗按鈕('新增network', '儲存');
    const res = await built;
    expect(res.status(), `新增網段失敗：${(await res.text()).slice(0, 200)}`).toBeLessThan(300);

    // 檢查：IP 由背景產生，等 8 顆都出現、都是未配發
    await expect.poll(async () => (await api.aggRows('network-ip-status', IP_FILTER)).length, { timeout: 120_000, intervals: [2000], message: '新增 /29 後應產生 8 顆 IP' }).toBe(8);
    const rows = await api.aggRows('network-ip-status', IP_FILTER);
    expect.soft(rows.filter((r: any) => r.allotted).length, '新產生的 IP 都應是未配發').toBe(0);
    const seg = (await segs()).find((s: any) => s.Network === NET);
    expect(seg, '網段列表 API 找不到剛建的網段').toBeTruthy();
    expect.soft(seg.Description, '說明＝畫面填的').toBe(m);

    // 畫面：網段管理列表看得到
    await 頁.開啟();
    // 讀取資料列 不等畫面，開頁後表格還沒畫完就讀會讀到舊的（11-26 重測：列表 API 第一筆就是它，畫面卻讀不到）→ 輪詢
    await expect.poll(async () => (await 頁.讀取資料列()).some((r) => r.join(' ').includes(NET)), { timeout: 30_000, message: `網段管理列表找不到 ${NET}` }).toBe(true);

    // 2. 列上「刪除」→ 提醒 → 確認
    await 頁.列操作(NET, '刪除');
    const del = page.waitForResponse((r) => /network-segment\/\d+\/$/.test(new URL(r.url()).pathname) && r.request().method() === 'DELETE', { timeout: 60_000 });
    await 頁.按視窗按鈕('提醒｜刪除', '確認');
    expect((await del).status(), '刪除網段失敗').toBeLessThan(300);

    // 檢查：IP 跟著消失、網段不在列表
    await expect.poll(async () => (await api.aggRows('network-ip-status', IP_FILTER)).length, { timeout: 60_000, message: '刪除網段後 IP 應消失' }).toBe(0);
    expect.soft((await segs()).some((s: any) => s.Network === NET), '刪除後網段列表 API 不應再有').toBe(false);
    await 頁.開啟();
    expect.soft((await 頁.讀取資料列()).some((r) => r.join(' ').includes(NET)), `刪除後網段管理列表不應再有 ${NET}`).toBe(false);
  } finally {
    for (const s of await segs().catch(() => [])) await api.call('DELETE', `${AM}network-segment/${s.id}/`, undefined, PATH.網段管理).catch(() => {});
  }
});
