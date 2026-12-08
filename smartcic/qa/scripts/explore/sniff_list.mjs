// 看頁面一打開會打哪些 API（不含 authcoreapi）：找新版的列表 API 用，給 gen_pom.mjs --list-api。
// 用法：node scripts/explore/sniff_list.mjs "/模組/#/路由" ["/另一頁" ...]（唯讀，只開頁不點）
import { chromium } from '@playwright/test'; import { loadEnv } from '../lib/env.mjs'; loadEnv();
const B = process.env.TEST_BASE_URL.replace(/\/$/, ''); const b = await chromium.launch(); const p = await b.newPage();
await p.goto(B + '/login'); await p.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME); await p.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD); await p.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click(); await p.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit' });
p.on('request', (r) => { if (['xhr','fetch'].includes(r.resourceType()) && !/authcoreapi/.test(r.url())) console.log(r.method(), r.url().replace(B,''), (r.postData()||'').slice(0,200)); });
for (const path of process.argv.slice(2)) { console.log('=== ' + path); await p.goto(B + path); await p.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(1500); }
await b.close();
