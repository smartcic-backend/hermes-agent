// 發佈操作說明到文件中心的「一頁」（每一頁都要使用者明確同意；2026-10-08 同意過：資產盤點建立、防火牆Rule盤點）。
// 跟編輯器按「確定」送的一樣：圖片 POST /authcoreapi/markdown/img/，內容 PUT /authcoreapi/markdown/md/<id>/ {id, content}
//
// 用法：
//   node scripts/doc/_publish_doc.mjs --page=<模組>/<…>/<頁名> --fetch                 # 只讀：抓文件中心現在的內容 → 備份 + 文件草稿/<頁>/_文件中心現在的版本.md
//   node scripts/doc/_publish_doc.mjs --page=… --draft=<草稿.md> --dir=<截圖資料夾> --dry-run   # 不上傳不存檔，產生發佈內容給人看
//   node scripts/doc/_publish_doc.mjs --page=… --draft=… --dir=…                         # 發佈
// 安全：發佈前內容必須跟 --fetch 那次的備份一樣（有人改過就停）；發佈後讀回比對、每張圖 GET 200；不印、不存登入 token。
// 草稿裡的 <!-- 依據 --> 註解會拿掉；本機檔名的圖片（不是 / 開頭）會上傳後換成文件中心網址，其他圖片連結原樣保留。
import { chromium } from '@playwright/test'; import fs from 'node:fs'; import path from 'node:path'; import { loadEnv } from '../lib/env.mjs'; loadEnv();
import { paths } from '../lib/paths.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');
const PAGE = arg('page'); const DRAFT = arg('draft'); const DIR = arg('dir') ?? (DRAFT && path.dirname(DRAFT));
const FETCH = process.argv.includes('--fetch'); const DRY = process.argv.includes('--dry-run');
if (!PAGE || (!FETCH && !DRAFT)) { console.error('用法見檔頭'); process.exit(2); }
const parts = PAGE.split('/');
const safe = PAGE.replace(/[\\/]/g, '_');
const BACKUP = paths.state('doccenter-backup', `${safe}_發佈前.md`);
const BACKUP_REL = paths.rel(BACKUP); // 印出來、寫進發佈紀錄的（跟以前一樣是 state/…）

const b = await chromium.launch(); const ctx = await b.newContext({ storageState: process.env.DOC_AUTH || 'playwright/.auth/agents-admin.json' }); const p = await ctx.newPage();
let auth = {};
p.on('request', (r) => { if (r.url().includes('/authcoreapi/markdown/md/') && !Object.keys(auth).length) auth = Object.fromEntries(Object.entries(r.headers()).filter(([k]) => /^authorization$/i.test(k))); });
const treeResp = p.waitForResponse((r) => r.url().endsWith('/authcoreapi/markdown/md/'));
await p.goto(B + '/markdown/#/');
const tree = await (await treeResp).json();
let node = tree;
// trim：文件中心有檔名前面帶空白（資產管理「 IP回收申請」「 資產負責人變更」，11-12 自測S22）
for (const name of parts) node = node?.children?.find((c) => c.filename.replace(/\.md$/, '').trim() === name.trim());
const folder = tree.children.find((c) => c.filename === parts[0] && c.type === 'directory');
if (!node || node.type !== 'file' || !folder || !Object.keys(auth).length) throw new Error(`找不到文件「${PAGE}」或登入標頭`);
const ID = node.id;
const api = (method, url, body, isForm) => p.evaluate(async ({ method, url, body, isForm, auth }) => {
  let data = body;
  if (isForm) { data = new FormData(); for (const [k, v] of Object.entries(body)) data.append(k, typeof v === 'object' ? new File([Uint8Array.from(atob(v.b64), (c) => c.charCodeAt(0))], v.name, { type: 'image/png' }) : v); }
  const r = await fetch(url, { method, headers: isForm ? auth : { ...auth, 'Content-Type': 'application/json' }, body: isForm ? data : body && JSON.stringify(body) });
  return { status: r.status, text: await r.text() };
}, { method, url, body, isForm, auth });
const current = JSON.parse((await api('GET', `/authcoreapi/markdown/md/${ID}/`)).text).content;

if (FETCH) {
  fs.mkdirSync(paths.state('doccenter-backup'), { recursive: true });
  // _發佈前.md 是下次發佈的比對基準（每次 --fetch 更新）；另存一份帶時間的，舊版本不會被蓋掉（2026-10-08 踩過：TEST 原文差點被蓋）
  fs.writeFileSync(BACKUP, current, 'utf8');
  fs.writeFileSync(paths.state('doccenter-backup', `${safe}_${new Date().toISOString().replace(/[:.]/g, '-')}.md`), current, 'utf8');
  const out = path.join('文件草稿', ...parts, '_文件中心現在的版本.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, current, 'utf8');
  console.log(`文件 id ${ID}；現在 ${current.length} 字 → 備份 ${BACKUP_REL}、${out}`);
  await b.close(); process.exit(0);
}

// 1. 內容沒被別人改過
if (!fs.existsSync(BACKUP)) throw new Error(`沒有備份 ${BACKUP_REL}，先跑 --fetch`);
if (current !== fs.readFileSync(BACKUP, 'utf8')) throw new Error('文件中心的內容跟備份不一樣（--fetch 之後有人改過），停止，不覆蓋');
console.log('1. 目前內容＝備份 ✓');

// 2. 草稿 → 發佈內容
let content = fs.readFileSync(DRAFT, 'utf8').replace(/<!--[\s\S]*?-->\s*/g, '');
// 〔待確認〕只能留在草稿，出現在文件中心是大忌（使用者 2026-10-29）：發佈內容還有就停
const pending = content.split('\n').filter((l) => /〔待確認|\[待確認/.test(l));
if (pending.length) throw new Error(`草稿還有 ${pending.length} 處〔待確認〕，先問到答案、改掉再發佈：\n  ${pending.map((l) => l.trim().slice(0, 80)).join('\n  ')}`);
const imgs = [...new Set([...content.matchAll(/!\[[^\]]*\]\(([^)\s/][^)\s]*\.png)\)/g)].map((m) => m[1]))];
const uploaded = {};
for (const f of imgs) {
  if (DRY) { uploaded[f] = `/esmanageapi/media/markdown/${parts[0]}/img/(dry-run)${f}`; continue; }
  const r = await api('POST', '/authcoreapi/markdown/img/', { folder_id: folder.id, image: { b64: fs.readFileSync(path.join(DIR, f)).toString('base64'), name: f } }, true);
  if (r.status >= 300) throw new Error(`上傳 ${f} 失敗：${r.status} ${r.text.slice(0, 200)}`);
  uploaded[f] = `/esmanageapi/media/markdown/${parts[0]}/img/${JSON.parse(r.text).filepath.replace(/.\/img\//, '')}`;
}
for (const [f, u] of Object.entries(uploaded)) content = content.split(`](${f})`).join(`](${u})`);
const outFile = path.join(DIR, `${parts.at(-1)}_發佈內容.md`);
fs.writeFileSync(outFile, content, 'utf8');
console.log(`2. 圖片 ${imgs.length} 張${DRY ? '（dry-run 沒上傳）' : '上傳 ✓'}；發佈內容 ${outFile}`);
if (DRY) { await b.close(); process.exit(0); }

// 3. 存檔
const put = await api('PUT', `/authcoreapi/markdown/md/${ID}/`, { id: ID, content });
if (put.status >= 300) throw new Error(`存檔失敗：${put.status} ${put.text.slice(0, 200)}`);
console.log('3. 存檔', put.status, '✓');

// 4. 讀回比對、每張圖都打得開
const back = JSON.parse((await api('GET', `/authcoreapi/markdown/md/${ID}/`)).text).content;
console.log('4. 讀回內容一致：', back === content ? '✓' : '✗ 不一致');
let ok = 0;
for (const u of Object.values(uploaded)) { const r = await p.request.get(encodeURI(B + u)); if (r.ok() && /image/.test(r.headers()['content-type'] ?? '')) ok++; else console.log('   圖片打不開：', u, r.status()); }
console.log(`   新圖片 ${ok}/${imgs.length} 打得開`);
fs.writeFileSync(paths.state('doccenter-backup', `${safe}_發佈紀錄_${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify({ page: PAGE, id: ID, at: new Date().toISOString(), backup: BACKUP_REL, images: uploaded }, null, 2), 'utf8');
await b.close();
