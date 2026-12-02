import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
const { TEST_BASE_URL = 'http://10.11.233.89/', TEST_USERNAME = 'admin', TEST_PASSWORD = '' } = process.env;
if (!TEST_PASSWORD) { console.error('缺 TEST_PASSWORD：寫在 .env（不進 git）'); process.exit(2); }

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  console.log(`[登入] 進入 ${TEST_BASE_URL}login`);
  await page.goto(`${TEST_BASE_URL}login`);
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(TEST_USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Welcome Login' }).click();
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  console.log(`[登入成功] 當前網址: ${page.url()}`);

  // 點開所有子選單
  const submenus = await page.locator('.el-submenu__title').all();
  for (const sm of submenus) {
    try {
      await sm.click();
      await page.waitForTimeout(150);
    } catch {}
  }
  await page.waitForTimeout(1000);

  // 抓取選單內所有 link
  const links = await page.locator('.el-menu a').evaluateAll(els => 
    els.map(el => ({
      text: el.innerText.replace(/[\r\n\t]+/g, ' ').trim(),
      href: el.getAttribute('href')
    }))
  );

  console.log(`[選單掃描] 總共找到 ${links.length} 個選單項目：`);
  for (const l of links) {
    console.log(`- ${l.text} -> ${l.href}`);
  }

  await browser.close();
}

run().catch(err => {
  console.error('[錯誤]', err);
  process.exit(1);
});
