// 受測系統這一版沒有這頁（選單沒有、網址直接到 404）：馬上標略過並講原因，不要等元素等到逾時（.89 IPAM 12-24：一支空等 5～7 分鐘）。
// 換到有這頁的環境（例：.81）會照常跑。放在測試最前面、還沒建資料之前。
import { test, type Page } from '@playwright/test';

export async function 沒這頁就略過(p: Page, 網址: string, 名稱: string) {
  await p.goto('about:blank');
  await p.goto(網址);
  await p.waitForLoadState('networkidle'); // 選單權限讀完才會導到 404
  test.skip(/#\/404$/.test(p.url()), `這台受測系統沒有「${名稱}」這頁（${網址} 到 404）`);
}
