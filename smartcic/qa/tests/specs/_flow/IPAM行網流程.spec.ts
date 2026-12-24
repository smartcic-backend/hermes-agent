// IPAM行動網路管理：核心業務流程測試（2026-10-15）。
// 依據：系統知識/業務流程/IPAM.md（P16、P17）、系統知識/業務規則/IPAM.md。
// 定位器來源：scripts/_ipam_experiment.mjs（E5 直接配發）、scripts/_ipam_gap_explore.mjs（G6 行網配發編輯／釋回）。
//
// 原則（同 IPAM固網流程.spec.ts，見 skills/write-flow-test/測試分層策略.md）：
//   - 斷言不綁資料版本：用「配發後 Public Pool 已用 IP 增加；釋回後回到原值」這種相對關係。
//   - 自我清理：自己配出去的網段測完就釋回／刪除，可重複執行。
//   - 只用分給行網 session 的網段（種子行網 Public Pool 裡的一段 /30），備註 QA-FLOW-行網。
//   - 不用固定等待：每一步等「畫面上該出現的東西」或「該打的 API」。
//   - 註：check_generated_tests.mjs 會把下面的「測試網段」當成寫死 IP 報錯——那條規則是防寫死受測系統位址，
//     IPAM 的測試資料本身就是網段，屬誤判（2026-10-15 回報使用者，待決定要不要讓檢查放行網段）。
import { test, expect, type Page, type Locator } from '@playwright/test';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const 表單 = (p: Page): Locator => p.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last();
const 欄位 = (p: Page, label: string): Locator =>
  表單(p).locator('.el-form-item:visible').filter({ has: p.locator('.el-form-item__label', { hasText: new RegExp('^[\\s*]*' + esc(label) + '[\\s：:]*$') }) }).first();
const 下拉選項 = (p: Page) => p.locator('.el-select-dropdown__item:visible');
async function 填(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('input, textarea').first().fill(v);
}
async function 打開(p: Page, select: Locator) {
  await select.click();
  await expect(下拉選項(p).first(), '下拉選單應展開且有選項').toBeVisible();
}
async function 點選項(p: Page, v: string | RegExp) {
  await 下拉選項(p).filter({ hasText: typeof v === 'string' ? new RegExp('^\\s*' + esc(v) + '\\s*$') : v }).first().click();
  await expect(p.locator('.el-select-dropdown:visible'), '選完下拉應收起').toHaveCount(0);
}
async function 選(p: Page, label: string, v: string) {
  await 打開(p, 欄位(p, label).locator('.el-select').first());
  await 點選項(p, v);
}
async function 讀選項(p: Page, label: string) {
  await 打開(p, 欄位(p, label).locator('.el-select').first());
  const t = (await 下拉選項(p).allInnerTexts()).map((s) => s.trim());
  await p.keyboard.press('Escape');
  await expect(p.locator('.el-select-dropdown:visible')).toHaveCount(0);
  return t;
}

async function 開行網配發頁(p: Page) {
  const done = p.waitForResponse((r) => r.url().includes('/ipamapi/ipam/mappings/') && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto('/ipamMobile/#/mobileAllocate/v4');
  await done;
  await expect(p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first()).toBeVisible();
}
async function 開直接配發表單(p: Page) {
  await p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
  await expect(表單(p), '應打開新增配發表單').toBeVisible();
  await 表單(p).getByText('直接配發', { exact: true }).first().click();
  await expect(欄位(p, '網段群組'), '切到直接配發後應有網段群組欄位').toBeVisible();
}

// ── API（準備／清理／讀使用量）──
const B = process.env.TEST_BASE_URL!.replace(/\/$/, '');
async function 取得授權(p: Page): Promise<string> {
  const req = p.waitForRequest((r) => /ipamapi/.test(r.url()) && !!r.headers().authorization, { timeout: 30000 });
  await p.goto('about:blank');
  await p.goto('/ipamMobile/#/mobileAllocate/v4');
  const auth = (await req).headers().authorization;
  await p.goto('about:blank');
  return auth;
}
function 建呼叫(auth: string) {
  return async (method: string, path: string, body?: unknown) => {
    await new Promise((r) => setTimeout(r, 1500)); // 後端限流門檻很低：API 之間留間隔（不是等畫面）
    const res = await fetch(B + path, { method, headers: { authorization: auth, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, text, json };
  };
}
const rows = (j: any) => (Array.isArray(j) ? j : j?.results ?? []);

test.describe('IPAM行動網路管理 › 核心流程', () => {
  test.beforeEach(async ({ page }) => { page.setDefaultTimeout(30000); });

  // 流程：停用的 PGW／APN 選不到｜代號：P16｜頁面：IPAM行動網路配發｜模組：IPAM行動網路管理
  test('I6：停用的 PGW＋APN，新增配發時選不到', async ({ page }) => {
    // 種子資料：UPFA01＋test.iot 是「停用」的 PGW 設定，UPFA01 底下沒有其他 APN（seed_ipam.mjs）
    // ❓ 業務規則尚未確認「停用的 APN 是否應該選不到」（業務流程/IPAM.md P16）；這裡先依「停用＝不能再用」的預期寫
    await 開行網配發頁(page);
    await 開直接配發表單(page);
    await 選(page, '網段群組', 'MQN_IP-table');
    await 選(page, 'NE 區域', 'MQN');
    const pgw選項 = await 讀選項(page, 'PGW');
    // 對照組：啟用中的 PGW 要列得出來（不然「選不到」只是下拉壞掉）
    expect(pgw選項, '啟用中的 SRMGA01 應出現在 PGW 下拉').toContain('SRMGA01');
    if (pgw選項.includes('UPFA01')) {
      // PGW 還列得出來，就要看 APN：停用的 test.iot 不應出現
      await 選(page, 'PGW', 'UPFA01');
      expect(await 讀選項(page, 'APN').catch(() => [] as string[]), '停用的 APN test.iot 不應出現在 APN 下拉').not.toContain('test.iot');
    }
    // 對照組：啟用中的 SRMGA01 選得到 Internet
    await 選(page, 'PGW', 'SRMGA01');
    expect(await 讀選項(page, 'APN'), '啟用中的 SRMGA01 應選得到 APN Internet').toContain('Internet');
    await 表單(page).getByRole('button', { name: /^(關閉|取消)$/ }).last().click();
  });

  // 流程：直接配發 → 釋回｜代號：P17｜頁面：—｜模組：IPAM行動網路管理
  test('M1：直接配發一段 Public IP → 列表出現、Public Pool 已用 IP 增加 → 釋回後復原', async ({ page }) => {
    const SEG = '203.0.113.24/30';
    const POOL_NET = '203.0.113.16'; // 種子：固網配發 /28（業務類型＝行動網路）→ 行網 Public Pool
    const 備註 = 'QA-FLOW-行網-M1';
    const 呼叫 = 建呼叫(await 取得授權(page));
    const 找配發 = async () => rows((await 呼叫('GET', '/ipamapi/ipam/mappings/?page=1&size=500')).json).filter((x: any) => JSON.stringify(x).includes(SEG) && !['released', 'retired'].includes(x.status)); // 釋回後狀態是 retired（2026-10-15 實測 POST mappings/{id}/retired/）
    const Pool已用 = async () => rows((await 呼叫('GET', '/ipamapi/ipam_mobile/public-ip-pool/ipv4/?page=1&size=200')).json).find((x: any) => x.network_address === POOL_NET)?.allocated_ips as number | undefined;
    for (const x of await 找配發()) await 呼叫('DELETE', `/ipamapi/ipam/mappings/${x.id}/`); // 上次殘留
    const 已用前 = await Pool已用();
    expect(已用前, `種子行網 Public Pool ${POOL_NET}/28 要存在（不在就先跑 seed_ipam.mjs）`).not.toBeUndefined();

    try {
      // (1) 畫面新增直接配發
      await 開行網配發頁(page);
      await 開直接配發表單(page);
      await 選(page, '網段群組', 'MQN_IP-table');
      await 選(page, 'NE 區域', 'MQN');
      await 選(page, 'PGW', 'SRMGA02');
      await 選(page, 'APN', 'Internet');
      // 外部網路：先選 Pool，再選網段大小（「其他CIDR」下拉），網段卡片才會出來（E5 實測）
      await 打開(page, 表單(page).locator('.el-select').filter({ hasText: '請選擇' }).first());
      await 點選項(page, new RegExp(esc(`${POOL_NET}/28`)));
      const 其他CIDR = 表單(page).locator('.el-select').filter({ hasText: '其他CIDR' }).first();
      await expect(其他CIDR, '選完 Pool 應出現網段大小選擇').toBeVisible();
      await 打開(page, 其他CIDR);
      await 點選項(page, '/30');
      const 卡片 = 表單(page).getByText(SEG, { exact: true }).first();
      await expect(卡片, `外部網路應列出可配的 ${SEG}`).toBeVisible();
      await 卡片.click();
      await 填(page, '備註說明', 備註).catch(() => {});
      const 送出 = page.waitForResponse((r) => /\/ipamapi\/ipam\/mappings\//.test(r.url()) && r.request().method() === 'POST', { timeout: 15000 }).catch(() => null);
      await 表單(page).getByRole('button', { name: /^(確認|確定)$/ }).last().click();
      const 回應 = await 送出;
      const 畫面訊息 = (await page.locator('.el-message:visible, .el-form-item__error:visible').allInnerTexts()).join('｜');
      expect(回應, `配發請求沒有送出；畫面訊息：${畫面訊息 || '（無）'}`).not.toBeNull();
      expect(回應!.status(), `配發 API 回應：${(await 回應!.text()).slice(0, 200)}`).toBeLessThan(300);

      // (2) 列表出現、Public Pool 已用 IP 增加
      await 開行網配發頁(page);
      // 行網配發列表沒有「備註」欄（2026-10-15 實測），用網段找列
      const 列 = page.locator('.mainContent .el-table__body tr.el-table__row').filter({ hasText: SEG }).first();
      await expect(列, '配發後列表應出現這一筆').toBeVisible();
      await expect.poll(async () => (await 找配發()).length, { message: `後端應有 ${SEG} 的配發`, timeout: 20000 }).toBe(1);
      expect(await Pool已用(), `配發 ${SEG} 後，Public Pool 已用 IP 應增加`).toBeGreaterThan(已用前!);

      // (3) 釋回（列上 .icon-recycle → 釋回確認框）
      await 列.hover();
      await 列.locator('.icon-recycle').first().click({ force: true });
      const 確認框 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
      await expect(確認框.getByText('釋回確認'), '應跳出釋回確認框').toBeVisible();
      await 確認框.locator('input, textarea').first().fill(`${備註}-釋回`).catch(() => {});
      await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
      await expect(確認框, '按確認後釋回確認框應關閉').toBeHidden();

      // (4) 釋回後：後端沒有有效配發、Public Pool 已用 IP 回到原值
      await expect.poll(async () => (await 找配發()).length, { message: `釋回後 ${SEG} 不應再有有效配發`, timeout: 20000 }).toBe(0);
      expect(await Pool已用(), '釋回後 Public Pool 已用 IP 應回到配發前').toBe(已用前);
    } finally {
      for (const x of await 找配發()) console.log(`🧹 清理 M1 配發 ${x.id}：DELETE → ${(await 呼叫('DELETE', `/ipamapi/ipam/mappings/${x.id}/`)).status}`);
    }
  });
});
