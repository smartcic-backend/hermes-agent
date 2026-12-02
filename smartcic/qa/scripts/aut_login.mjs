// 把 .env 裡「登入 .89 要的三樣」抄到 state/aut_login.txt，給 Hermes 員工讀。
// Hermes 寫死不准員工讀任何 .env（agent/file_safety.py），也不該讓 Notion／Gemini 金鑰進員工對話，所以只抄網址、帳號、密碼。
// state/ 不進 git。.env 改了帳密就重跑一次。
//
//   node scripts/aut_login.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
const keys = ['TEST_BASE_URL', 'TEST_USERNAME', 'TEST_PASSWORD'];
const missing = keys.filter((k) => !process.env[k]);
if (missing.length) { console.error(`[aut_login] .env 少了：${missing.join('、')}`); process.exit(2); }

const out = path.join(ROOT, 'state', 'aut_login.txt');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, [
  '# 登入受測系統 .89 用（由 scripts/aut_login.mjs 從 .env 產生，不要手改）',
  ...keys.map((k) => `${k}=${process.env[k]}`),
  '',
].join('\n'), 'utf8');
console.log(`已寫 state/aut_login.txt（${keys.join('、')}）`);
