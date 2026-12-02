// scripts/bug_issue.mjs 的單元測試：假 Notion＋假 GitHub 網頁（同一個本機 http server）、假 gh、假問題卡。不碰真 Notion、不開真 GitHub。
//   node scripts/bug_issue.test.mjs
// 瀏覽器那段（截圖上傳）用本機假 issue 頁：有留言框＋檔案 input，選檔後 300ms 在留言框插入假 user-attachments 網址（跟 GitHub 一樣）；
// 11-13 起不按 Comment，拿網址用 gh issue edit 放進內文（假 gh 記下 edit 的 --body-file 內容）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) fails++; };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug_issue-'));
const GH_LOG = path.join(tmp, 'gh.log');
const QC_LOG = path.join(tmp, 'qc.log');
const FAKE_GH = path.join(tmp, 'gh.mjs');
const FAKE_QC = path.join(tmp, 'qc.mjs');
// 假 gh：記參數；issue list 回 GH_LIST（JSON）；issue create 依 GH_FAIL 決定成功或失敗，成功印假 GitHub 網頁的 issue 網址
fs.writeFileSync(FAKE_GH, `import fs from 'node:fs';
const a = process.argv.slice(2);
const bf = a[a.indexOf('--body-file') + 1];
fs.appendFileSync(${JSON.stringify(GH_LOG)}, JSON.stringify({ a, body: a.includes('--body-file') ? fs.readFileSync(bf, 'utf8') : '' }) + '\\n');
if (a[1] === 'list') { console.log(process.env.GH_LIST || '[]'); process.exit(0); }
if (a[1] === 'comment') { console.log('ok'); process.exit(0); }
if (process.env.GH_FAIL) { console.error('HTTP 404: Not Found'); process.exit(1); }
console.log(process.env.FAKE_WEB + '/acme/aut/issues/42');
`);
fs.writeFileSync(FAKE_QC, `import fs from 'node:fs';
fs.appendFileSync(${JSON.stringify(QC_LOG)}, JSON.stringify(process.argv.slice(2)) + '\\n');
console.log('開了新卡：QC-99');
`);

let pages = [];
let loginMode = false;
let withImage = true;
const patches = [];
const comments = [];
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const ISSUE_PAGE = `<!doctype html><meta charset="utf-8"><title>issue</title>
<form id="f"><textarea id="new_comment_field" name="comment[body]"></textarea><input type="file" id="up" multiple>
<button type="button" id="c">Comment</button></form>
<script>
up.onchange = () => { const n = up.files.length; new_comment_field.value += '[Uploading…]'; setTimeout(() => {
  new_comment_field.value = new_comment_field.value.replace('[Uploading…]', '');
  for (let i = 0; i < n; i++) new_comment_field.value += '\\n<img alt="s" src="' + location.origin + '/user-attachments/assets/a' + i + 'b-' + Date.now() + '">';
}, 300); };
c.onclick = async () => { await fetch(location.pathname + '/comment', { method: 'POST', body: new_comment_field.value }); new_comment_field.value = ''; };
</script>`;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    // 假 Notion
    if (req.method === 'POST' && /\/query$/.test(req.url)) { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ results: pages, has_more: false })); }
    if (req.method === 'GET' && /\/children/.test(req.url)) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ results: [
        { type: 'paragraph', paragraph: { rich_text: [{ plain_text: '點匯出後檔案打不開' }] } },
        ...(withImage ? [{ type: 'image', image: { type: 'file', file: { url: `${BASE}/img/原圖.png?X-Amz-Signature=abc` } } }] : []),
      ], has_more: false }));
    }
    if (req.method === 'PATCH') { patches.push({ url: req.url, body: JSON.parse(body) }); res.setHeader('Content-Type', 'application/json'); return res.end('{"id":"x"}'); }
    if (req.url.startsWith('/img/')) { res.setHeader('Content-Type', 'image/png'); return res.end(PNG); }
    // 假 GitHub 網頁
    if (req.method === 'POST' && /\/issues\/\d+\/comment$/.test(req.url)) { comments.push({ url: req.url, body }); return res.end('ok'); }
    if (/^\/acme\/aut\/issues/.test(req.url)) {
      if (loginMode) { res.statusCode = 302; res.setHeader('Location', `/login?return_to=${encodeURIComponent(req.url)}`); return res.end(); }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(/\/issues\/\d+$/.test(req.url) ? ISSUE_PAGE : '<!doctype html><title>issues</title>issues');
    }
    if (req.url.startsWith('/login')) { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><title>login</title>login'); }
    res.statusCode = 404; res.end('{}');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const rt = (s) => ({ type: 'rich_text', rich_text: s ? [{ plain_text: s }] : [] });
const page = (id, status, next = '', types = ['功能邏輯']) => ({
  id, url: `https://www.notion.so/${id}`, archived: false,
  properties: {
    名稱: { type: 'title', title: [{ plain_text: `資產管理_機房地點管理_匯出檔打不開${id}` }] },
    狀態: { type: 'multi_select', multi_select: status.map((name) => ({ name })) },
    模組: { type: 'select', select: { name: '資產管理' } },
    頁面: rt('機房地點管理'),
    類型: { type: 'multi_select', multi_select: types.map((name) => ({ name })) },
    核對結果: rt('1. 開機房 2. 按匯出｜預期：檔案能開｜實際：打不開｜後端（API 回 500）'),
    下一步: rt(next),
    對應測試: rt('tests/_agents_trial/_api/資產管理/11_補齊.api.spec.ts › 機房'),
    'trace 資料夾': rt('test-results/card_t_x/'),
  },
});

const run = (env) => new Promise((resolve) => {
  const c = spawn(process.execPath, [path.join(ROOT, 'scripts', 'bug_issue.mjs')], {
    cwd: tmp,
    env: { ...process.env, NOTION_TOKEN: 'fake', NOTION_API_BASE: BASE, GH_BIN: FAKE_GH, GITHUB_ISSUE_REPO: 'acme/aut', GITHUB_ISSUE_ENABLED: 'true', GH_FAIL: '', GH_LIST: '[]',
      FAKE_WEB: BASE, GITHUB_WEB_BASE: BASE, GITHUB_PROFILE_DIR: path.join(tmp, 'profile'), QUESTION_CARD_BIN: FAKE_QC, ...env },
  });
  let out = '';
  c.stdout.on('data', (d) => { out += d; });
  c.stderr.on('data', (d) => { out += d; });
  c.on('close', (code) => resolve({ code, out }));
});
const ghCalls = () => (fs.existsSync(GH_LOG) ? fs.readFileSync(GH_LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const qcCalls = () => (fs.existsSync(QC_LOG) ? fs.readFileSync(QC_LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const reset = () => { patches.length = 0; comments.length = 0; fs.rmSync(GH_LOG, { force: true }); fs.rmSync(QC_LOG, { force: true }); loginMode = false; withImage = true; };
const st = (p) => p.body.properties['狀態'].multi_select.map((x) => x.name);
const nx = (p) => p.body.properties['下一步'].rich_text[0].text.content;
const tArg = (c) => c?.a[c.a.indexOf('--title') + 1];
const created = () => ghCalls().find((c) => c.a[1] === 'create');

// 1. 沒設 repo：不動作
pages = [page('a1', ['待發 issue'])];
reset();
let r = await run({ GITHUB_ISSUE_REPO: '' });
check('沒設 GITHUB_ISSUE_REPO → 結束碼 0、印提示', r.code === 0 && /沒設 GITHUB_ISSUE_REPO/.test(r.out));
check('沒設 repo → 沒呼叫 gh、沒改 Notion', !ghCalls().length && !patches.length);

// 2. 待發＋有截圖＋已登入 → 開 issue、截圖上傳成留言、狀態換、寫連結
pages = [page('a2', ['擋api', '待發 issue'], '等開發排期')];
reset();
r = await run({});
const create = created();
check('待發 → gh issue create 帶 repo', r.code === 0 && create && create.a.includes('acme/aut'));
check('標題「fix:  bug 修正- 模組 › 頁面：問題」（fix: 後兩個空格）', tArg(create) === 'fix:  bug 修正- 資產管理 › 機房地點管理：匯出檔打不開a2');
check('內文照規範（員工/缺陷員.md issue 內容規範）：問題／重現步驟編號／預期／實際／原因；不放對應測試、Notion 連結', create && /^## 問題$/m.test(create.body) && /^1\. 開機房$/m.test(create.body) && /^2\. 按匯出$/m.test(create.body)
  && /^## 預期\n檔案能開$/m.test(create.body) && /^## 實際\n打不開$/m.test(create.body) && /^## 原因\n後端（API 回 500）$/m.test(create.body)
  && !/對應測試|其它說明|前後端判斷/.test(create.body) && !/notion\.so|Notion：/.test(create.body) && /點匯出後檔案打不開/.test(create.body));
check('內文不放 Notion 圖片網址；開的當下寫「## 截圖 上傳中…」', create && !/原圖|X-Amz/.test(create.body) && /^## 截圖\n上傳中…$/m.test(create.body));
check('不指派人（沒有 --assignee）', create && !create.a.includes('--assignee'));
// 11-13 使用者：截圖要直接在 issue 內文，不要另一則留言、不要連 Notion
const edit = ghCalls().find((c) => c.a[1] === 'edit');
check('截圖放進內文：gh issue edit 內文有 1 張 user-attachments 圖、沒有「見 Notion」', edit && /\/issues\/42$/.test(edit.a[2]) && (edit.body.match(/user-attachments\/assets\//g) || []).length === 1 && /^## 截圖$/m.test(edit.body) && !/見 Notion|Uploading|上傳中/.test(edit.body));
check('瀏覽器上傳不送留言', !comments.length);
check('暫存原圖傳完刪掉（state/bug_issue_tmp/a2 不在）', !fs.existsSync(path.join(ROOT, 'state', 'bug_issue_tmp', 'a2')));
check('印出截圖已放進內文', /截圖 1 張已放進內文/.test(r.out));
check('Notion：待發 issue → 已發 issue，擋api 保留', patches.length === 1 && JSON.stringify(st(patches[0])) === '["擋api","已發 issue"]');
check('Notion：下一步前面寫 issue 連結、原文保留', patches.length === 1 && nx(patches[0]) === `issue：${BASE}/acme/aut/issues/42｜等開發排期`);
check('沒開問題卡', !qcCalls().length);

// 3. 登入過期 → issue 照開、內文寫見 Notion、開一張環境問題卡（帶查重鍵）、不留言；兩筆也只開一張卡
pages = [page('b1', ['待發 issue']), page('b2', ['待發 issue'])];
reset();
loginMode = true;
r = await run({});
const cs = ghCalls().filter((c) => c.a[1] === 'create');
check('登入過期 → 兩筆 issue 都照開、內文寫「截圖：自動上傳失敗」、沒有 Notion', cs.length === 2 && cs.every((c) => /^## 截圖\n自動上傳失敗$/m.test(c.body) && !/Notion/.test(c.body)));
check('登入過期 → 沒送留言', !comments.length);
check('登入過期 → 只開 1 張環境問題卡、帶 --key 與 --login 說明', qcCalls().length === 1 && qcCalls()[0].includes('--type=環境') && qcCalls()[0].includes('--key=bug_issue_github_login') && qcCalls()[0].some((x) => /--login/.test(x)));
check('登入過期 → Notion 兩筆都改已發 issue', patches.length === 2 && patches.every((p) => st(p).includes('已發 issue')));

// 4. 沒截圖 → 先不發，下一步寫「缺截圖：」（11-27）；下一步寫「照發」才發、內文「截圖：無」
pages = [page('c1', ['待發 issue'], '等開發')];
reset();
withImage = false;
r = await run({});
check('沒截圖 → 不 create、下一步前面寫缺截圖、原文保留、狀態不動', !created() && patches.length === 1 && /^缺截圖：.*｜等開發$/.test(nx(patches[0])) && !patches[0].body.properties['狀態']);
pages = [page('c1', ['待發 issue'], '缺截圖：先補…｜等開發')];
reset();
withImage = false;
r = await run({});
check('已寫過缺截圖 → 不重複寫', !created() && !patches.length);
pages = [page('c2', ['待發 issue'], '照發')];
reset();
withImage = false;
r = await run({});
check('下一步寫照發 → 沒截圖也開 issue、內文「截圖：無」、沒留言、沒問題卡', created() && /^## 截圖\n無$/m.test(created().body) && !/見 Notion/.test(created().body) && !comments.length && !qcCalls().length && patches.length === 1);

// 4b. 疑似重複（11-27 #715：人先發了、標題不同）：還開著、標題含同一頁名 → 不發，下一步列出網址
pages = [page('e1', ['待發 issue'])];
reset();
r = await run({ GH_LIST: JSON.stringify([{ number: 715, title: 'fix:  bug 修正- 資產管理 : 機房地點管理 : 匯出', url: 'https://github.com/acme/aut/issues/715', state: 'OPEN' }]) });
check('疑似重複 → 不 create、下一步寫疑似重複＋網址', !created() && patches.length === 1 && /^疑似重複：https:\/\/github\.com\/acme\/aut\/issues\/715/.test(nx(patches[0])));
pages = [page('e2', ['待發 issue'])];
reset();
r = await run({ GH_LIST: JSON.stringify([{ number: 600, title: 'fix:  bug 修正- 機房地點管理 舊問題', url: 'https://github.com/acme/aut/issues/600', state: 'CLOSED' }]) });
check('同頁但已關閉的 issue 不算疑似重複 → 照發', !!created());
pages = [page('e3', ['待發 issue'], '照發')];
reset();
r = await run({ GH_LIST: JSON.stringify([{ number: 715, title: '機房地點管理 匯出', url: 'https://github.com/acme/aut/issues/715', state: 'OPEN' }]) });
check('疑似重複但下一步寫照發 → 照發', !!created());

// 4c. 開關沒開、人把 issue 網址貼到下一步 → 補成已發（只寫 Notion、不 create）
pages = [page('e4', ['待發 issue'], 'issue：https://github.com/acme/aut/issues/715')];
reset();
r = await run({ GITHUB_ISSUE_ENABLED: '' });
check('開關沒開＋下一步有網址 → 狀態補成已發、不 create', !created() && patches.length === 1 && JSON.stringify(st(patches[0])) === '["已發 issue"]');

// 4d. maybeDup：記錄／紀錄當同一個字、頁面多頁用頓號
const { maybeDup } = await import('./bug_issue.mjs');
const pg = { properties: { 頁面: rt('操作紀錄、稽核記錄') } };
check('maybeDup：稽核記錄 對到 稽核紀錄、關閉的不算、別頁不算', JSON.stringify(maybeDup([
  { title: 'fix:  bug 修正- 系統設定 : 操作紀錄、稽核紀錄 : 日期篩選', state: 'OPEN', url: 'u1' },
  { title: '稽核記錄 舊', state: 'CLOSED', url: 'u2' },
  { title: '帳號管理 篩選', state: 'OPEN', url: 'u3' },
], pg).map((x) => x.url)) === '["u1"]');

// 5. 下一步已有 issue 連結 → 不重發，只補狀態
pages = [page('a3', ['待發 issue'], 'issue：https://github.com/acme/aut/issues/7')];
reset();
r = await run({});
check('已有 issue 連結 → 不呼叫 gh issue create', !created());
check('已有 issue 連結 → 狀態補成已發 issue、下一步不變', patches.length === 1 && JSON.stringify(st(patches[0])) === '["已發 issue"]' && nx(patches[0]) === 'issue：https://github.com/acme/aut/issues/7');

// 6. GitHub 已有同標題 → 不重開、不重傳圖，用那張的網址
pages = [page('a4', ['待發 issue'])];
reset();
r = await run({ GH_LIST: JSON.stringify([{ title: 'fix:  bug 修正- 資產管理 › 機房地點管理：匯出檔打不開a4', url: 'https://github.com/acme/aut/issues/9' }]) });
check('GitHub 已有同標題 → 不 create、不留言、Notion 寫那張的網址', !created() && !comments.length && patches.length === 1 && /issues\/9/.test(nx(patches[0])));

// 7. gh 失敗 → 不改 Notion、結束碼 1
pages = [page('a5', ['待發 issue'])];
reset();
r = await run({ GH_FAIL: '1' });
check('gh 失敗 → 結束碼 1、Notion 沒改、沒留言', r.code === 1 && !patches.length && !comments.length && /開 issue 失敗/.test(r.out));

// 8. 類型含優化／畫面 → refactor 標題
for (const t of ['優化', '畫面']) {
  pages = [page('d' + t, ['待發 issue'], '', [t])];
  reset();
  r = await run({});
  check(`類型「${t}」→「refactor: UI版面重構- …」`, tArg(created()) === `refactor: UI版面重構- 資產管理 › 機房地點管理：匯出檔打不開d${t}`);
}

// 9. GITHUB_ISSUE_ENABLED 沒開 → 只列出，不 create、不改 Notion、不開瀏覽器
pages = [page('a7', ['待發 issue'])];
reset();
r = await run({ GITHUB_ISSUE_ENABLED: '' });
check('沒開 GITHUB_ISSUE_ENABLED → 不 create、不改 Notion、不留言、印會發哪些', r.code === 0 && !created() && !patches.length && !comments.length && /會發：「fix:  bug 修正/.test(r.out));

// 9b. 沒開，但人已經從辦公室「去 GitHub 發」自己按了 Submit → 只把 Notion 補成已發（11-25），不 create
pages = [page('a8', ['待發 issue'])];
reset();
r = await run({ GITHUB_ISSUE_ENABLED: '', GH_LIST: JSON.stringify([{ title: 'fix:  bug 修正- 資產管理 › 機房地點管理：匯出檔打不開a8', url: 'https://github.com/acme/aut/issues/77' }]) });
check('沒開＋GitHub 已有同標題（人工發的）→ Notion 改已發、寫連結，不 create', r.code === 0 && !created() && patches.length === 1 && JSON.stringify(st(patches[0])) === '["已發 issue"]' && /issues\/77/.test(JSON.stringify(patches[0])));

// 10. 沒有待發的 → 什麼都不做
pages = [];
reset();
r = await run({});
check('沒有待發 → 結束碼 0、不呼叫 gh', r.code === 0 && !ghCalls().length && !patches.length);

server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? `\n${fails} 項 FAIL` : '\n全部 PASS');
process.exitCode = fails ? 1 : 0;
