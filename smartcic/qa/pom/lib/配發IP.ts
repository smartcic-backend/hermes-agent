// 資產管理 › IP配發許可 › 審核 第二步：「網段樹＋IP 方塊」選 IP、確認配發後的「提醒」。
// 探索器點不到（IP 方塊是 el-radio-button／el-checkbox，不是按鈕；要先點網段樹才會出現），gen_pom 產不出來，
// 定位器取自 11-03 晚在 .89 實測（只操作到「提醒」，核可由測試自己按）：
//   審核（icon-stamp）→ 下一步 → 列上「單筆配發」（td 裡的 el-icon-position；工具列「整批配發」用同一個圖示，要排除）
//   → 視窗 .el-dialog.ApplyIpTable：搜尋網段（Enter）→ 點網段樹節點 → 點最後一段數字的方塊 → 確定
//   → 每一列都配好，「確認配發」才會亮 → 「提醒」：核可說明（textarea）＋核可
// 單筆模式的方塊是 el-radio-button（一次一顆），整批模式是 el-checkbox（「已選擇(剩餘 N 個)」）；點 label 本身，點裡面的字會被 label 擋。
import type { Page } from '@playwright/test';

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 審核視窗第二步：明細第 列序（0 起）的「單筆配發」 → 在 網段 選最後一段＝尾碼 的 IP → 確定 */
export async function 單筆配發(page: Page, 列序: number, 網段: string, 尾碼: string | number) {
  await page.locator('td button:has(.el-icon-position)').filter({ visible: true }).nth(列序).click();
  await 選IP(page, 網段, [String(尾碼)]);
}

/** 工具列「整批配發」→ 在 網段 依序勾選 尾碼們（數量＝明細筆數）→ 確定 */
export async function 整批配發(page: Page, 網段: string, 尾碼們: (string | number)[]) {
  await page.getByRole('button', { name: /整批配發/ }).filter({ visible: true }).click();
  await 選IP(page, 網段, 尾碼們.map(String));
}

async function 選IP(page: Page, 網段: string, 尾碼們: string[]) {
  const d = page.locator('.el-dialog.ApplyIpTable').filter({ visible: true }).last();
  const q = d.getByPlaceholder('搜尋網段');
  // 樹的資料是視窗打開後才載入：還沒載入就搜，篩選不會套上（11-03 驗證：樹停在最上層、找不到網段）。等樹出來再搜，沒展開就重打一次
  await d.locator('.el-tree-node__content').filter({ visible: true }).first().waitFor({ timeout: 30_000 });
  // 節點文字是「192.0.2.0 255/1/0/0 0%」，數字緊接在網段後面，只能用「包含」
  const node = d.locator('.el-tree-node__content').filter({ visible: true }).filter({ hasText: 網段 }).last();
  for (let i = 0; i < 3 && !(await node.isVisible()); i++) {
    await q.fill('');
    await q.pressSequentially(網段, { delay: 30 });
    await q.press('Enter');
    await node.waitFor({ timeout: 5_000 }).catch(() => {});
  }
  await node.click();
  for (const n of 尾碼們) {
    const tile = d.locator('label.el-radio-button, label.el-checkbox').filter({ hasText: new RegExp(`^\\s*${escape(n)}\\s*$`) }).first();
    await tile.waitFor({ timeout: 30_000 });
    // 整批模式點了不一定勾上（11-04 F05：連點 3 顆，第 3 顆「已選擇(剩餘 N 個)」沒減、確認配發一直是灰的）。
    // 以「剩餘」數字有減少為準（label 的 class 勾上後不是 is-checked，11-04 實測用 class 判斷全部誤判）；沒減就重點。
    // 單筆模式沒有這行字，不檢查。不用 expect.poll＋catch：等不到會被記成測試錯誤（_api/資產管理/_lib.ts settle()）
    const 剩餘 = async () => {
      const t = await d.getByText(/已選擇\(剩餘\s*\d+\s*個\)/).first().innerText({ timeout: 1_000 }).catch(() => '');
      const m = /剩餘\s*(\d+)/.exec(t);
      return m ? Number(m[1]) : null;
    };
    const before = await 剩餘();
    let ok = before === null;
    if (ok) await tile.click();
    for (let i = 0; i < 3 && !ok; i++) {
      await tile.click();
      for (let t = 0; t < 10 && !(ok = ((await 剩餘()) ?? before) < before!); t++) await page.waitForTimeout(300);
    }
    if (!ok) throw new Error(`IP 方塊 ${n} 點了 3 次，「剩餘」數字都沒減少（還是 ${before}）`);
  }
  await d.getByRole('button', { name: '確定', exact: true }).click();
  await d.waitFor({ state: 'hidden' });
}

/** 按「確認配發」→「提醒」填核可說明 → 核可 */
export async function 確認配發(page: Page, 核可說明: string) {
  await page.getByRole('button', { name: '確認配發' }).filter({ visible: true }).click();
  const box = page.locator('.el-dialog').filter({ visible: true }).filter({ hasText: '確認核可' }).last();
  await box.getByPlaceholder('核可說明').fill(核可說明);
  await box.getByRole('button', { name: '核可', exact: true }).click();
}
