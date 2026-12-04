// IPAM固網管理：核心業務流程測試（2026-10-14）。
// 依據：系統知識/業務流程/IPAM.md（P01～P09）。
// 定位器來源：scripts/_ipam_experiment.mjs（E1 建Pool、E2 配發）、scripts/_ipam_probe_release.mjs（釋回＝列上 .icon-recycle）。
//
// 原則（見 skills/write-flow-test/測試分層策略.md）：
//   - 斷言不綁資料版本：用「配發後這一筆會出現、Pool 已配發% 會上升；釋回後回到原狀」這種相對關係，不寫死百分比數字。
//   - 自我清理：測試自己配出去的網段，測完就釋回／刪除，可重複執行。
//   - 用文件專用網段（203.0.113.0/24 已是種子 Pool；192.0.2.x 文件網段），備註一律 QA-FLOW。
//   - IPAM 後端限流門檻很低，流程之間 slowMo + 等待，workers=1。
import { test, expect, type Page, type Locator } from '@playwright/test';
import { IPAM固網TWNICPool頁 } from '../../../pom/pages/IPAM卡片頁';

// ── 共用小工具：對話框表單操作（抄自探索腳本，加上等待）──
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const 表單 = (p: Page): Locator => p.locator('div.panel:visible, .el-dialog:visible, .el-drawer:visible').last();
const 欄位 = (p: Page, label: string): Locator =>
  表單(p).locator('.el-form-item:visible').filter({ has: p.locator('.el-form-item__label', { hasText: new RegExp('^[\\s*]*' + esc(label) + '[\\s：:]*$') }) }).first();
async function 填(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('input, textarea').first().fill(v);
}
async function 選(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('.el-select, .el-cascader').first().click();
  const 選項 = p.locator('.el-select-dropdown__item:visible, .el-cascader-node:visible').filter({ hasText: new RegExp('^\\s*' + esc(v) + '\\s*$') }).first();
  await 選項.click(); // click 會自己等選項出現
  await 選項.waitFor({ state: 'hidden' }); // 等下拉收起來再做下一步
}
async function 單選(p: Page, label: string, v: string) {
  await 欄位(p, label).locator('label.el-radio, label.el-radio-button').filter({ hasText: v }).first().click();
}
/** 開「新增配發」對話框，等到表單欄位出現 */
async function 開新增配發(p: Page) {
  await p.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
  await 欄位(p, 'CIDR /').waitFor();
}
/** 按「遞進式推薦」，等可配清單的 API 回來、勾選框畫出來 */
async function 遞進式推薦(p: Page) {
  const 清單 = p.waitForResponse((r) => r.url().includes('available-subnets') && r.request().method() === 'GET', { timeout: 30000 });
  await 表單(p).getByText('遞進式推薦').first().click();
  await 清單;
  await 表單(p).locator('.el-checkbox').first().waitFor();
}
/** 取消所有已勾（系統會自動勾第一筆），每取消一個就等勾選數減一 */
async function 取消全部勾選(p: Page) {
  const 已勾 = 表單(p).locator('.el-checkbox.is-checked');
  for (let n = await 已勾.count(); n > 0; n--) {
    await 已勾.first().click();
    await expect(已勾).toHaveCount(n - 1);
  }
}

// ── 固定網路配發列表頁（表格）小工具 ──
async function 開配發頁(p: Page) {
  // about:blank 強制重載：連續兩次 goto 到同一個 #/allocate hash，SPA 不會重打列表 API（會卡 waitForResponse）
  const done = p.waitForResponse((r) => r.url().includes('/ipamapi/ipam/public-ip-customer-allocations/') && r.request().method() === 'GET', { timeout: 60000 });
  await p.goto('about:blank');
  await p.goto('/ipamFixed/#/allocate');
  await done;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
}
const 配發列 = (p: Page): Locator => p.locator('.mainContent .el-table__body tr.el-table__row');

// ── API（清理用）：拿 admin token，查／刪 Pool ──
async function 取得授權(p: Page): Promise<string> {
  // 先導到 IPAM 頁觸發一個帶 token 的請求，才攔得到標頭
  const 帶標頭 = p.waitForRequest((r) => /ipamapi/.test(r.url()) && !!r.headers().authorization, { timeout: 30000 });
  await p.goto('about:blank');
  await p.goto('/ipamFixed/#/ipPool');
  const auth = (await 帶標頭).headers().authorization;
  await p.goto('about:blank'); // 收尾停 about:blank，後面 卡片頁.開啟() 才會真的重載同一個 #/ipPool 並重打列表 API
  return auth;
}
const B = process.env.TEST_BASE_URL!.replace(/\/$/, '');
/**
 * 打 IPAM API（準備／清理用）。後端限流門檻很低：每次先隔 1.5 秒；回 429 就照後端說的秒數等完再重試
 * （跟 scripts/seed/seed_ipam.mjs 同一套做法）。這是應付限流，不是等畫面。
 */
async function 呼叫API(auth: string, method: string, path: string, body?: unknown) {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(B + path, { method, headers: { authorization: auth, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    if (res.status === 429 || /throttled/i.test(text)) {
      const 秒 = Number(text.match(/available in (\d+) seconds/)?.[1] ?? 60);
      console.log(`⏳ 後端限流，等 ${秒 + 2} 秒再試：${method} ${path}`);
      await new Promise((r) => setTimeout(r, (秒 + 2) * 1000));
      continue;
    }
    return { status: res.status, text };
  }
  throw new Error(`後端一直限流：${method} ${path}`);
}
const 列 = (text: string): any[] => { const j = JSON.parse(text); return Array.isArray(j) ? j : j?.results ?? []; };
async function 查Pool(auth: string, subnet: string, cidr: number) {
  const r = await 呼叫API(auth, 'GET', '/ipamapi/ipam/public-ip-pools/?pool_type=Fixed&ip_version=ipv4&page=1&size=200');
  return 列(r.text).find((x: any) => x.subnet === subnet && x.cidr === cidr);
}
async function 刪Pool(auth: string, id: string) {
  return (await 呼叫API(auth, 'DELETE', `/ipamapi/ipam/public-ip-pools/${id}/`)).status;
}

test.describe('IPAM固網管理 › 核心流程', () => {
  // 畫面上的請求若被後端限流（429），失敗時在報告標明，免得誤判成定位器或測試寫錯
  const 限流 = new WeakMap<Page, string[]>();
  test.beforeEach(async ({ page }) => {
    page.setDefaultTimeout(30000);
    const 紀錄: string[] = [];
    限流.set(page, 紀錄);
    page.on('response', (r) => { if (r.status() === 429) 紀錄.push(new URL(r.url()).pathname); });
  });
  test.afterEach(async ({ page }, testInfo) => {
    const 紀錄 = 限流.get(page) ?? [];
    if (testInfo.status !== testInfo.expectedStatus && 紀錄.length)
      testInfo.annotations.push({ type: '後端限流', description: `這支執行中收到 ${紀錄.length} 次 429（${[...new Set(紀錄)].join('、')}），失敗很可能是限流造成，不是測試或定位器問題；等幾分鐘再跑` });
  });

  // 流程：固網配發 → 釋回｜代號：P02｜頁面：IPAM固定網路配發｜模組：IPAM固網管理
  test('I1+I2：配發一個新網段 → 配發列表與 Pool 卡片同步變動 → 釋回後復原', async ({ page }) => {
    const POOL = { subnet: '203.0.113.0', cidr: 24 };
    const 卡片頁 = new IPAM固網TWNICPool頁(page);

    // (1) 先讀 Pool 卡片的「已配發%」當基準
    await 卡片頁.開啟();
    const 前卡片 = (await 卡片頁.讀取卡片()).find((c) => c.網段.startsWith(POOL.subnet));
    expect(前卡片, '種子 Pool 203.0.113.0/24 應該在卡片清單中').toBeTruthy();
    const 配發前 = 前卡片!.已配發 ?? 0;

    // (2) 到配發頁，開新增配發，用遞進式推薦列出可配網段，點「第一個可配的 /28 卡片」（動態取，避免撞到既有配發）
    await 開配發頁(page);
    await 開新增配發(page);
    await 填(page, 'CIDR /', '28');
    await 填(page, '數量', '1');
    await 遞進式推薦(page);
    // 可配清單是勾選框：系統會自動勾好第一筆（可能是別的 Pool 的網段），數量 1 已勾滿時點別張不會換選（2026-10-15 實測）。
    // 所以先取消預設勾選，再勾 203.0.113.x 的第一張
    // 只用分給固網 session 的 203.0.113.96/28（203.0.113.112/28 等是另一個 session 的，2026-10-15 分工）
    const 候選 = 表單(page).getByText('203.0.113.96/28', { exact: true });
    await expect(候選.first(), '遞進式推薦後應列出可配的 203.0.113.96/28（被占用就先清 QA-FLOW 殘留）').toBeVisible();
    const 目標網段 = (await 候選.first().innerText()).trim();
    const 已勾 = 表單(page).locator('.el-checkbox.is-checked');
    await 取消全部勾選(page);
    // 點網段文字不會勾，要點同一列的勾選框
    const 目標勾選框 = 候選.first().locator('xpath=ancestor::*[.//*[contains(@class,"el-checkbox")]][1]').locator('.el-checkbox').first();
    await 目標勾選框.click();
    await expect(目標勾選框, `${目標網段} 應被勾選`).toHaveClass(/is-checked/);
    await expect(已勾, '只勾一筆').toHaveCount(1);
    await 選(page, '區域', '內湖');
    await 選(page, '服務類別', 'IA');
    await 選(page, '子類別', 'Test');
    await 單選(page, '狀態', '配發');
    await 單選(page, '業務類型', '固定網路');
    await 填(page, '配發對象', 'QA-FLOW-I1');
    await 填(page, 'E-mail', 'qa@example.com');
    await 填(page, '備註', 'QA-FLOW-I1-配發');
    // 等配發 API 的回應：沒送出（表單驗證擋住）或後端拒絕時，直接在這一步失敗並帶出原因
    const 送出 = page.waitForResponse((r) => r.url().includes('/combo-batch/') && r.request().method() === 'POST', { timeout: 15000 }).catch(() => null);
    await 表單(page).getByRole('button', { name: /^(確定|儲存|送出|確認)$/ }).last().click();
    const 回應 = await 送出;
    const 畫面訊息 = (await page.locator('.el-message:visible, .el-form-item__error:visible').allInnerTexts()).join('｜');
    expect(回應, `配發請求沒有送出；畫面訊息：${畫面訊息 || '（無）'}`).not.toBeNull();
    expect(回應!.status(), `配發 API 回應：${(await 回應!.text()).slice(0, 200)}`).toBe(201);
    const 送出段 = 回應!.request().postDataJSON()?.demands?.[0]?.segments?.[0];
    expect(`${送出段?.network_address}/${送出段?.cidr}`, '實際送出的網段應該就是畫面上勾選的那一筆').toBe(目標網段);

    // (3) 配發列表應該多出這一筆（用網段搜尋 / 直接找列）
    await 開配發頁(page);
    await expect(配發列(page).filter({ hasText: 目標網段 }).first(), `配發後，列表應出現 ${目標網段}`).toBeVisible();

    // (4) Pool 卡片「已配發%」應上升
    await 卡片頁.開啟();
    const 中卡片 = (await 卡片頁.讀取卡片()).find((c) => c.網段.startsWith(POOL.subnet));
    expect(中卡片!.已配發 ?? 0, `配發 ${目標網段} 後，Pool 已配發% 應上升`).toBeGreaterThan(配發前);

    // (5) 釋回：回配發頁，找那一列，點 .icon-recycle，填原因，確認
    await 開配發頁(page);
    const 列 = 配發列(page).filter({ hasText: 目標網段 }).first();
    await 列.locator('.icon-recycle').first().click();
    const 確認框 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
    await expect(確認框.getByText('釋回確認'), '應跳出釋回確認框').toBeVisible();
    await 確認框.locator('input, textarea').first().fill('QA-FLOW-I1-釋回').catch(() => {});
    await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
    await expect(page.locator('.el-message:visible').first(), '應顯示釋回成功').toContainText('釋回成功');

    // (6) 釋回後：配發列表回到原筆數，Pool 已配發% 回到原值
    await 開配發頁(page);
    await expect(配發列(page).filter({ hasText: 目標網段 }), `釋回後 ${目標網段} 應從配發列表消失`).toHaveCount(0);
    await 卡片頁.開啟();
    const 後卡片 = (await 卡片頁.讀取卡片()).find((c) => c.網段.startsWith(POOL.subnet));
    expect(後卡片!.已配發 ?? 0, '釋回後 Pool 已配發% 應回到配發前').toBeCloseTo(配發前, 1);
  });

  // 流程：停用的 Pool 不能配｜代號：P05｜頁面：—｜模組：IPAM固網管理
  test('I9：停用的 Pool，網段不應出現在新增配發的可配清單', async ({ page }) => {
    // 種子資料：192.0.2.192/28 是「停用」的 Fixed Pool（seed_ipam.mjs）
    await 開配發頁(page);
    await 開新增配發(page);
    await 填(page, 'CIDR /', '28');
    await 填(page, '數量', '1');
    await 遞進式推薦(page);
    // 停用 Pool 192.0.2.192/28 的網段不應該出現在可配卡片中
    await expect(
      表單(page).locator('text=/^192\\.0\\.2\\.19[2-9]\\/\\d+$|^192\\.0\\.2\\.2(0[0-7])\\/\\d+$/'),
      '停用的 Pool（192.0.2.192/28）網段不應出現在可配清單',
    ).toHaveCount(0);
    // 收尾：取消，不送出
    await 表單(page).getByRole('button', { name: /^(取消|關閉)$/ }).last().click().catch(() => page.keyboard.press('Escape'));
  });

  // 流程：建 Pool → 卡片出現｜代號：P01｜頁面：IPAM固網TWNIC Pool管理｜模組：IPAM固網管理
  test('I1建Pool：新增一個 Pool → 出現在卡片清單、已配發 0%（測完以 API 刪除）', async ({ page }) => {
    // 測試保留段，不跟任何既有 Pool 重疊；192.0.2.144/28 已分給另一個 session（2026-10-15 分工）
    const NEW = { subnet: '198.18.30.0', cidr: 28 };
    const auth = await 取得授權(page);
    // 若上次殘留先刪掉，確保可重複執行
    const 殘留 = await 查Pool(auth, NEW.subnet, NEW.cidr);
    if (殘留) await 刪Pool(auth, 殘留.id);

    const 卡片頁 = new IPAM固網TWNICPool頁(page);
    await 卡片頁.開啟();
    await page.locator('.mainContent button:visible').filter({ hasText: /新增Pool/ }).first().click();
    await 欄位(page, 'IP Pool').waitFor();
    await 填(page, 'IP Pool', NEW.subnet);
    await 填(page, '/', String(NEW.cidr));
    await 選(page, '業務部門', 'TFN');
    await 填(page, '備註', 'QA-FLOW-建Pool');
    const 建立 = page.waitForResponse((r) => r.url().includes('/public-ip-pools/') && r.request().method() === 'POST', { timeout: 15000 });
    await 表單(page).getByRole('button', { name: /^(確定|儲存|送出)$/ }).last().click();
    expect((await 建立).status(), '建 Pool API 應回 201').toBe(201);

    try {
      // 卡片清單應出現這個新 Pool，且全新 → 已配發 0%
      await 卡片頁.開啟();
      const 卡片 = (await 卡片頁.讀取卡片()).find((c) => c.網段.startsWith(NEW.subnet));
      expect(卡片, `新增的 Pool ${NEW.subnet}/${NEW.cidr} 應出現在卡片清單`).toBeTruthy();
      expect(卡片!.已配發 ?? 0, '全新的 Pool 已配發應為 0%').toBe(0);
      expect(卡片!.啟用, '新 Pool 應為啟用').toBe(true);
    } finally {
      // 清理：用 API 刪掉（不管斷言成不成功都要清）
      const p = await 查Pool(auth, NEW.subnet, NEW.cidr);
      if (p) console.log(`🧹 清理新 Pool：DELETE → ${await 刪Pool(auth, p.id)}`);
    }
  });

  // 流程：配滿的 Pool 不能配｜代號：P06｜頁面：—｜模組：IPAM固網管理
  test('I8：已配滿的 Pool，網段不應出現在新增配發的可配清單', async ({ page }) => {
    // 種子資料：192.0.2.128/28 是「配滿的 Pool」（整段配給 QA-把Pool配滿，已配發 100%），範圍 .128～.143
    await 開配發頁(page);
    await 開新增配發(page);
    await 填(page, 'CIDR /', '28');
    await 填(page, '數量', '1');
    await 遞進式推薦(page);
    // 對照組：清單本身不是空的（不然「沒出現」不代表任何事）
    await expect(表單(page).locator('text=/^203\\.0\\.113\\.\\d+\\/28$/').first(), '可配清單應列出其他 Pool 的網段').toBeVisible();
    await expect(
      表單(page).locator('text=/^192\\.0\\.2\\.(12[89]|13\\d|14[0-3])\\/\\d+$/'),
      '已配滿的 Pool（192.0.2.128/28）不應再出現可配網段',
    ).toHaveCount(0);
    await 表單(page).getByRole('button', { name: /^(取消|關閉)$/ }).last().click().catch(() => page.keyboard.press('Escape'));
  });

  // 流程：重疊的 Pool 被擋｜代號：P07｜頁面：—｜模組：IPAM固網管理
  test('I10：新增和既有 Pool 重疊的 Pool，應被擋下、不會建立', async ({ page }) => {
    const OVERLAP = { subnet: '203.0.113.128', cidr: 25 }; // 落在種子 Pool 203.0.113.0/24 裡面
    const auth = await 取得授權(page);
    const 卡片頁 = new IPAM固網TWNICPool頁(page);
    await 卡片頁.開啟();
    await page.locator('.mainContent button:visible').filter({ hasText: /新增Pool/ }).first().click();
    await 欄位(page, 'IP Pool').waitFor();
    await 填(page, 'IP Pool', OVERLAP.subnet);
    await 填(page, '/', String(OVERLAP.cidr));
    await 選(page, '業務部門', 'TFN');
    await 填(page, '備註', 'QA-FLOW-重疊');
    await 表單(page).getByRole('button', { name: /^(確定|儲存|送出)$/ }).last().click();
    try {
      // 應該出現錯誤提示（訊息語言另列問題，這裡只驗「有被擋」）
      await expect(
        page.locator('.el-message--error:visible, .el-message-box:visible, .el-notification:visible, .el-form-item__error:visible').first(),
        '重疊時應顯示錯誤提示',
      ).toBeVisible({ timeout: 10000 });
      expect(await 查Pool(auth, OVERLAP.subnet, OVERLAP.cidr), '重疊的 Pool 不應被建立').toBeUndefined();
    } finally {
      const p = await 查Pool(auth, OVERLAP.subnet, OVERLAP.cidr);
      if (p) console.log(`🧹 清理誤建的重疊 Pool：DELETE → ${await 刪Pool(auth, p.id)}`);
    }
  });

  // 流程：規劃 → 配發｜代號：P03｜頁面：IPAM固定網路配發｜模組：IPAM固網管理
  test('I3：規劃中的配發按「配發」→ 狀態變成已配發', async ({ page }) => {
    const SEG = { net: '203.0.113.96', cidr: 28 }; // 種子 Pool 203.0.113.0/24 裡的空閒段
    const segText = `${SEG.net}/${SEG.cidr}`;
    const auth = await 取得授權(page);
    const 呼叫 = (method: string, path: string, body?: unknown) => 呼叫API(auth, method, path, body);
    const 找配發 = async () =>
      列((await 呼叫('GET', '/ipamapi/ipam/public-ip-customer-allocations/?page=1&size=300')).text).find((x: any) => x.network_address === SEG.net && x.cidr === SEG.cidr);
    // 上次殘留先清掉
    const 殘留 = await 找配發();
    if (殘留) await 呼叫('DELETE', `/ipamapi/ipam/public-ip-customer-allocations/${殘留.id}/`);

    // 準備（不是這條要測的）：用 API 建一筆「規劃中」
    const pool = await 查Pool(auth, '203.0.113.0', 24);
    expect(pool, '種子 Pool 203.0.113.0/24 要存在且啟用（不在就先跑 seed_ipam.mjs）').toBeTruthy();
    const 建 = await 呼叫('POST', '/ipamapi/ipam/public-ip-customer-allocations/combo-batch/', {
      region: '中和', service_type: 'IDC', sub_type: 'RSV', status: 'reserved', allocation_target_type: 'fixed',
      allocation_target_name: 'QA-FLOW-I3', allocation_target_contact: 'qa@example.com', description: 'QA-FLOW-I3-規劃改配發',
      demands: [{ public_ip_pool_id: pool.id, segments: [{ network_address: SEG.net, cidr: SEG.cidr }] }],
    });
    expect(建.status, `建規劃中配發：${建.text.slice(0, 200)}`).toBe(201);

    try {
      await 開配發頁(page);
      const 列 = 配發列(page).filter({ hasText: segText }).first();
      await expect(列, '規劃中的配發要出現在列表').toContainText('規劃中');

      // 列上的按鈕只有圖示，用滑過去的提示文字找「配發」
      // 先滑過整列，操作按鈕才會穩定（直接 hover 按鈕會一直等「穩定」而逾時，2026-10-15 實測）
      await 列.hover();
      const 按鈕 = 列.locator('button');
      const 配發提示 = page.locator('.el-popper:visible').filter({ hasText: /^\s*配發\s*$/ }).first();
      let 點到 = false;
      for (let i = 0; i < (await 按鈕.count()) && !點到; i++) {
        if (!(await 按鈕.nth(i).isVisible())) continue;
        await 按鈕.nth(i).hover({ force: true });
        // 等這顆的提示出現；不是「配發」就 1.5 秒內等不到，換下一顆
        if (await 配發提示.waitFor({ timeout: 1500 }).then(() => true, () => false)) { await 按鈕.nth(i).click(); 點到 = true; }
      }
      expect(點到, '規劃中的列應該有「配發」按鈕').toBe(true);

      const 確認框 = page.locator('.el-message-box:visible').last();
      await expect(確認框, '應跳出配發確認框').toContainText('是否確認要配發此項目');
      await 確認框.getByRole('button', { name: /^(確定|確認)$/ }).click();
      await expect(確認框, '確認框應關閉').toBeHidden();
      // 等後端真的改好狀態，再回畫面看
      await expect.poll(async () => (await 找配發())?.status, { message: '後端狀態應變成 allocated', timeout: 20000 }).toBe('allocated');

      await 開配發頁(page);
      const 新列 = 配發列(page).filter({ hasText: segText }).first();
      await expect(新列, '按配發後不應再是規劃中').not.toContainText('規劃中');
    } finally {
      const a = await 找配發();
      if (a) console.log(`🧹 清理 I3 配發：DELETE → ${(await 呼叫('DELETE', `/ipamapi/ipam/public-ip-customer-allocations/${a.id}/`)).status}`);
    }
  });

  // 流程：Loopback 服務｜代號：P09｜頁面：IPAM固定網路配發、IPAM固網LoopbackWAN服務｜模組：IPAM固網管理
  test('I7：Loopback&WAN服務 新增 Loopback → 列表出現、來源網段可配 % 下降（測完刪除）', async ({ page }) => {
    // 來源＝種子固網配發 203.0.113.32/28（子類別 Loopback）。選來源網段後系統會自動選好 1 個 IP（2026-10-15 探針）
    const SRC = '203.0.113.32/28';
    const auth = await 取得授權(page);
    const 開Loopback頁 = async () => {
      const done = page.waitForResponse((r) => r.url().includes('/fixed-network-loopbacks/') && r.request().method() === 'GET', { timeout: 60000 });
      await page.goto('about:blank');
      await page.goto('/ipamFixed/#/serviceFixed');
      await done;
      await page.locator('.mainContent .el-table__body-wrapper').first().waitFor();
    };
    const 讀來源可配 = async () => {
      await 欄位(page, '來源網段').locator('.el-select').first().click();
      const t =(await page.locator('.el-select-dropdown__item:visible').filter({ hasText: SRC }).first().innerText()).replace(/\s+/g, ' ');
      return Number(t.match(/可配\s*([\d.]+)%/)?.[1]);
    };
    const 開新增 = async () => {
      await page.locator('.mainContent button:visible').filter({ hasText: /新增配發/ }).first().click();
      await 欄位(page, 'NE 區域').waitFor();
      await 選(page, 'NE 區域', '全區');
    };
    let 新id: number | undefined;
    try {
      await 開Loopback頁();
      await 開新增();
      const 前可配 = await 讀來源可配();
      expect(前可配, `來源網段下拉應顯示 ${SRC} 的可配 %`).toBeGreaterThan(0);
      await page.locator('.el-select-dropdown__item:visible').filter({ hasText: SRC }).first().click();
      await expect(表單(page), '選來源網段後應自動選好 1 個 IP').toContainText(/已選\s*1\s*個/);
      await 填(page, '用途', 'QA-FLOW-I7用途');
      await 填(page, '說明', 'QA-FLOW-I7說明');
      const 送出 = page.waitForResponse((r) => r.url().includes('/fixed-network-loopbacks/') && r.request().method() === 'POST', { timeout: 15000 });
      await 表單(page).getByRole('button', { name: /^(確定|確認)$/ }).last().click();
      const 回應 = await 送出;
      expect(回應.status(), `新增 Loopback API：${(await 回應.text()).slice(0, 200)}`).toBe(201);
      新id = (await 回應.json()).id;

      await 開Loopback頁();
      await expect(配發列(page).filter({ hasText: 'QA-FLOW-I7用途' }).first(), 'Loopback 列表應出現剛新增的那筆').toContainText('已配發');

      await 開新增();
      const 後可配 = await 讀來源可配();
      expect(後可配, `新增 1 個 Loopback 後，${SRC} 的可配 % 應下降`).toBeLessThan(前可配);
      await page.keyboard.press('Escape');
    } finally {
      if (新id) {
        // Loopback 列上的移除按鈕叫「取消」（回收圖示），後端是 POST …/cancel/（2026-10-15 實測）
        const r = await 呼叫API(auth, 'POST', `/ipamapi/ipam/fixed-network-loopbacks/${新id}/cancel/`, {});
        console.log(`🧹 清理 I7 Loopback：cancel → ${r.status}`);
      }
    }
  });

  // 流程：IPv6 配發｜代號：P08｜頁面：—｜模組：IPAM固網管理
  test('I11：IPv6 從種子 Pool 2001:db8::/48 配一個 /64 → 列表出現 → 釋回後消失', async ({ page }) => {
    // IPv6 的 CIDR 預設是 48（＝整個 Pool），要改成 64。/64 只占 /48 的 1/65536，Pool 卡片會顯示 0%，所以不拿 % 當斷言（2026-10-15 探針）
    const 目標 = '2001:db8::/64';
    const 切IPv6 = async () => {
      const done = page.waitForResponse((r) => r.url().includes('/public-ip-customer-allocations/') && r.request().method() === 'GET', { timeout: 60000 });
      await page.locator('.mainContent, body').getByText('IP v6', { exact: true }).first().click();
      await done;
      await page.locator('.mainContent .el-table__body-wrapper').first().waitFor();
    };
    await 開配發頁(page);
    await 切IPv6();
    await expect(配發列(page).filter({ hasText: 目標 }), `${目標} 一開始不應已配發（有就是上次殘留）`).toHaveCount(0);

    await 開新增配發(page);
    await expect(表單(page), '應是 IPv6 的新增表單').toContainText('IP v6');
    await 填(page, 'CIDR /', '64');
    await 填(page, '數量', '1');
    await 遞進式推薦(page);
    const 候選 = 表單(page).getByText(目標, { exact: true });
    await expect(候選.first(), `可配清單應列出 ${目標}`).toBeVisible();
    await 取消全部勾選(page);
    const 勾選框 = 候選.first().locator('xpath=ancestor::*[.//*[contains(@class,"el-checkbox")]][1]').locator('.el-checkbox').first();
    await 勾選框.click();
    await expect(勾選框, `${目標} 應被勾選`).toHaveClass(/is-checked/);
    await 選(page, '區域', '內湖');
    await 選(page, '服務類別', 'IA');
    await 選(page, '子類別', 'Test');
    await 填(page, '配發對象', 'QA-FLOW-I11');
    await 填(page, 'E-mail', 'qa@example.com');
    await 填(page, '備註', 'QA-FLOW-I11-IPv6');
    const 送出 = page.waitForResponse((r) => r.url().includes('/combo-batch/') && r.request().method() === 'POST', { timeout: 15000 });
    await 表單(page).getByRole('button', { name: /^(確定|確認)$/ }).last().click();
    const 回應 = await 送出;
    expect(回應.status(), `IPv6 配發 API：${(await 回應.text()).slice(0, 200)}`).toBe(201);
    const 段 = 回應.request().postDataJSON()?.demands?.[0]?.segments?.[0];
    expect(`${段?.network_address}/${段?.cidr}`, '實際送出的網段應是勾選的那筆').toBe(目標);

    await 開配發頁(page);
    await 切IPv6();
    const 列 = 配發列(page).filter({ hasText: 目標 }).first();
    await expect(列, `IPv6 頁籤應出現 ${目標}`).toContainText('已配發');

    // 釋回（同 IPv4：列上 .icon-recycle → 填原因 → 確認；後端是 POST …/release/）
    await 列.locator('.icon-recycle').first().click();
    const 確認框 = page.locator('.el-message-box:visible, .el-dialog:visible').last();
    await expect(確認框.getByText('釋回確認')).toBeVisible();
    await 確認框.locator('input, textarea').first().fill('QA-FLOW-I11-釋回');
    await 確認框.getByRole('button', { name: /^(確認|確定)$/ }).last().click();
    await expect(page.locator('.el-message:visible').first(), '應顯示釋回成功').toContainText('釋回成功');

    await 開配發頁(page);
    await 切IPv6();
    await expect(配發列(page).filter({ hasText: 目標 }), `釋回後 ${目標} 應從 IPv6 列表消失`).toHaveCount(0);
  });
});
