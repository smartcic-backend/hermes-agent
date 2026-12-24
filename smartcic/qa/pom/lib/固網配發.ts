// IPAM固網管理 › 固定網路配發：開列表頁。手寫（12-24）。
// 「新增配發」的下拉、可配清單在視窗打開那一刻就固定：資料還沒載完就開，子類別、網段會一直是空的（P11、I8）。
// 不能用 networkidle 等：它在頁面自己開始載資料前就成立。最後載的是「子類別」代碼表，明確等它回來。
import type { Page } from '@playwright/test';

export async function 開固網配發頁(p: Page) {
  const 等 = (部分: string) => p.waitForResponse((r) => r.request().method() === 'GET' && r.status() < 400 && r.url().includes(部分), { timeout: 60_000 });
  // about:blank 強制重載：連續兩次 goto 同一個 hash，SPA 不會重打列表 API
  await p.goto('about:blank');
  const 載完 = Promise.all([等('/ipamapi/ipam/public-ip-customer-allocations/'), 等('sys_column=SUB_TYPE')]);
  await p.goto('/ipamFixed/#/allocate');
  await 載完;
  await p.locator('.mainContent .el-table__body-wrapper').first().waitFor();
  await p.waitForTimeout(500); // 回應到了到畫面收進去還差一點，沒有可以等的元素
}
