// 把 API 測試的 trace 整理成可以貼到 Notion 的問題頁：每個問題一個資料夾（問題.md＋截圖／影片），外加 總表.csv。
// 簡單的問題：證據頁截圖；難的問題：證據頁逐步播放錄成影片（.webm）。trace.zip 只留在本機，不放進 Notion。
// 用法：node scripts/notion/notion_evidence.mjs [test-results 資料夾] [輸出資料夾]
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { chromium } from '@playwright/test';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
loadEnv();

const today = new Date().toLocaleDateString('sv-SE');
const RES = process.argv[2] ?? `test-results/${today}`;
const OUT = process.argv[3] ?? paths.reports(today, 'notion_資產管理API');
const ENV = '.89（v26.10.00，資產管理前端 10-12 build）';
const B = process.env.TEST_BASE_URL.replace(/\/$/, '');

// 帳號 id → 名稱（從 JWT 的 user_id 對照）
const tok = (await (await fetch(`${B}/esmanageapi/auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: process.env.TEST_USERNAME, password: process.env.TEST_PASSWORD, auth_type: 'local', ldap_set: null }) })).json()).access_token;
const users = Object.fromEntries(((await (await fetch(`${B}/authcoreapi/user/?page=1&size=100`, { headers: { Authorization: 'Basic ' + tok } })).json()).results ?? []).map((u) => [u.id, u.username]));

/** 讀某個測試的 trace，回傳每個 API 請求（誰打的、方法、路徑、請求內容、狀態碼、回應） */
function readTrace(dirPart) {
  // 11-26 起預設的 test-results/<日期> 底下多一層「每次執行」的資料夾：兩層都找，新的優先
  const sub = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
  const dir = [...sub(RES), ...sub(RES).sort().reverse().flatMap((s) => sub(path.join(RES, s)).map((d) => path.join(s, d)))].find((d) => path.basename(d).includes(dirPart));
  if (!dir) throw new Error(`找不到測試結果：${dirPart}`);
  const zip = new AdmZip(path.join(RES, dir, 'trace.zip'));
  const res = (sha) => { const e = sha && zip.getEntry('resources/' + sha); return e ? e.getData().toString('utf8') : ''; };
  const out = [];
  for (const ent of zip.getEntries().filter((x) => /trace\.network$/.test(x.entryName))) {
    for (const line of ent.getData().toString('utf8').split('\n')) {
      if (!line) continue;
      const s = JSON.parse(line).snapshot;
      if (!s?.request?.url?.includes('api/')) continue;
      const auth = s.request.headers.find((h) => /^authorization$/i.test(h.name))?.value;
      let user = '（未登入）';
      try { const id = JSON.parse(Buffer.from(auth.split(' ')[1].split('.')[1], 'base64url').toString()).user_id; user = users[id] ?? `user_id ${id}`; } catch {}
      const u = new URL(s.request.url);
      out.push({ user, method: s.request.method, path: u.pathname.replace('/assetsmanagerapi', '') + u.search, body: s.request.postData?.text ?? res(s.request.postData?._sha1), status: s.response.status, resp: res(s.response.content?._sha1) || s.response.content?.text || '' });
    }
  }
  return { dir: path.join(RES, dir), reqs: out };
}

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const short = (s, n = 260) => { s = String(s ?? ''); if (/<!DOCTYPE|<html/i.test(s)) { const t = s.match(/<title>([^<]*)/)?.[1]?.trim(); const ex = s.match(/exception_value">([^<]*)/)?.[1]; return `[Django 除錯頁] ${t ?? ''} ${ex ? '— ' + ex : ''}`.trim(); } return s.length > n ? s.slice(0, n) + '…' : s; };

function page(title, intro, steps) {
  const rows = steps.map((x, i) => `
  <div class="step" id="s${i}">
    <div class="no">${i + 1}</div>
    <div class="main">
      <div class="lab">${esc(x.label)}</div>
      ${x.req ? `<div class="req"><span class="who">${esc(x.req.user)}</span> <b>${esc(x.req.method)}</b> ${esc(x.req.path)}</div>
      ${x.req.body ? `<pre class="body">${esc(short(x.req.body, 220))}</pre>` : ''}
      <div class="res ${x.req.status < 300 ? 'ok' : 'ng'}">→ HTTP ${x.req.status}　${esc(short(x.req.resp))}</div>` : ''}
      ${x.verdict ? `<div class="verdict ${x.bad ? 'bad' : 'good'}">${esc(x.verdict)}</div>` : ''}
    </div>
  </div>`).join('');
  return `<!doctype html><meta charset="utf-8"><style>
  body{font-family:"Microsoft JhengHei",sans-serif;margin:0;background:#f6f7f9;color:#1d2433}
  .wrap{max-width:1180px;margin:0 auto;padding:28px 32px}
  h1{font-size:24px;margin:0 0 6px} .intro{color:#555;margin-bottom:18px;font-size:15px}
  .step{display:flex;gap:14px;background:#fff;border:1px solid #e3e6eb;border-radius:10px;padding:14px 16px;margin-bottom:12px}
  .no{flex:0 0 30px;height:30px;border-radius:50%;background:#1f3a5f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:bold}
  .main{flex:1;min-width:0} .lab{font-weight:bold;margin-bottom:6px;font-size:16px}
  .req{font-family:Consolas,monospace;font-size:13.5px;word-break:break-all} .who{background:#eef2f7;border-radius:4px;padding:1px 6px;font-family:inherit}
  pre.body{background:#f3f4f6;border-radius:6px;padding:6px 10px;font-size:12.5px;white-space:pre-wrap;word-break:break-all;margin:6px 0}
  .res{font-family:Consolas,monospace;font-size:13px;word-break:break-all;margin-top:4px} .res.ok{color:#1b7f3b} .res.ng{color:#b42318}
  .verdict{margin-top:8px;padding:6px 10px;border-radius:6px;font-weight:bold} .verdict.bad{background:#fdecec;color:#a11} .verdict.good{background:#eaf7ee;color:#176b34}
  body.play .step{opacity:.12;transition:opacity .4s} body.play .step.on{opacity:1}
  </style><body><div class="wrap"><h1>${esc(title)}</h1><div class="intro">${esc(intro)}</div>${rows}</div></body>`;
}

const mdCell = (x) => String(x ?? '').replace(/\|/g, '／').replace(/\n/g, ' ');
const stepTable = (steps) => ['| # | 動作 | 帳號 | API | 回應 | 結果 |', '|---|---|---|---|---|---|',
  ...steps.map((x, i) => `| ${i + 1} | ${mdCell(x.label)} | ${x.req ? mdCell(x.req.user) : ''} | ${x.req ? '`' + mdCell(x.req.method + ' ' + x.req.path.split('?')[0]) + '`' : ''} | ${x.req ? mdCell('HTTP ' + x.req.status + ' ' + short(x.req.resp, 90)) : ''} | ${mdCell(x.verdict ?? '')} |`)].join('\n');
const browser = await chromium.launch();
async function shot(html, file) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.setContent(html); await p.screenshot({ path: file, fullPage: true }); await p.close();
}
async function video(html, file, n) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: path.dirname(file), size: { width: 1280, height: 720 } } });
  const p = await ctx.newPage();
  await p.setContent(html.replace('<body>', '<body class="play">'));
  await p.waitForTimeout(1500);
  for (let i = 0; i < n; i++) {
    await p.evaluate((i) => { const el = document.getElementById('s' + i); el.classList.add('on'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, i);
    await p.waitForTimeout(2600);
  }
  await p.waitForTimeout(2000);
  const v = p.video(); await ctx.close();
  fs.renameSync(await v.path(), file);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const index = [];

// ── 問題 1：無權限帳號可讀寫流程資料（影片）──
{
  const name = '資產管理_權限_沒有權限的帳號可以讀寫業務流程資料';
  const dir = path.join(OUT, name); fs.mkdirSync(dir);
  const w = readTrace('08-1159e'), r = readTrace('沒有權限的帳號讀流程資料');
  const NO = 'qa_ipam_mobile';
  const pick = (t, re, m) => t.reqs.find((x) => x.user === NO && x.method === m && re.test(x.path));
  const steps = [
    { label: `前提：${NO} 只有 IPAM 行網角色，資產管理的流程頁一頁權限都沒有（系統權限設定 access-rights）` },
    { label: '讀：配發申請列表', req: pick(r, /ip-apply\/\?/, 'GET') },
    { label: '讀：全部 IP 狀態（agg-query）', req: pick(r, /agg-query/, 'POST') },
    { label: '寫：直接指派 IP 給自己', req: pick(w, /easy-allocate/, 'POST') },
    { label: '寫：核可別人的配發申請', req: pick(w, /allocate-ips/, 'POST') },
    { label: '寫：核可別人的回收申請（IP 被回收）', req: pick(w, /revoke-ips/, 'POST') },
    { label: '寫：退回別人的申請單', req: pick(w, /cancel-apply/, 'POST') },
  ].map((s) => s.req ? { ...s, verdict: s.req.status < 300 ? '沒被擋 ✗' : '有擋 ✓', bad: s.req.status < 300 } : s);
  const html = page(name, `${ENV}。後端沒有照權限設定檢查，只靠前端隱藏選單。`, steps);
  await shot(html, path.join(dir, '證據.png'));
  await video(html, path.join(dir, '重現.webm'), steps.length);
  fs.writeFileSync(path.join(dir, '問題.md'), `# ${name}

**嚴重度**：高（越權讀寫）　**環境**：${ENV}　**發現**：${today}

## 現象
沒有任何資產管理頁面權限的帳號（${NO}），直接打 API 可以讀全部申請單／IP，還能指派 IP、核可配發與回收、退回別人的單。其他幾支（直接回收、直接變更、送回收／變更申請、抽單、改明細）回 4xx，但可能是業務檢查擋下，不一定是權限，要再分辨。

## 預期
後端依權限設定擋下，回 403，資料不變。

## 證據
${stepTable(steps)}

![證據](證據.png)

影片：重現.webm

trace（本機）：\`${w.dir}\\trace.zip\`、\`${r.dir}\\trace.zip\`
`);
  index.push([name, '高', '缺陷', '影片']);
}

// ── 問題 2：回收未配發的 IP，IP 被鎖住（影片）──
{
  const name = '資產管理_IP回收申請_可以回收未配發的IP且之後無法指派';
  const dir = path.join(OUT, name); fs.mkdirSync(dir);
  const t = readTrace('07-ad90e');
  const rv = t.reqs.find((x) => x.method === 'POST' && /\/ip-revoke\/$/.test(x.path));
  const ip = (rv?.resp.match(/"RevokeIPs":\["([^"]+)"/) ?? [])[1];
  const steps = [
    { label: `前提：${ip} 是「未配發」的 IP（沒有人在用）` },
    { label: '送回收申請，回收這顆未配發的 IP', req: rv, verdict: rv?.status < 300 ? '後端收單了 ✗（對照：負責人變更遇到同樣情況會擋「與系統資料不符合」）' : '有擋 ✓', bad: rv?.status < 300 },
    { label: '管理者要把這顆 IP 指派出去', req: t.reqs.find((x) => x.method === 'POST' && /easy-allocate/.test(x.path)), verdict: '被那張不該成立的回收單鎖住，指派不出去 ✗', bad: true },
  ];
  const html = page(name, `${ENV}。每一輪都重現。`, steps);
  await shot(html, path.join(dir, '證據.png'));
  await video(html, path.join(dir, '重現.webm'), steps.length);
  fs.writeFileSync(path.join(dir, '問題.md'), `# ${name}

**嚴重度**：中　**環境**：${ENV}　**發現**：${today}

## 現象
對「未配發」的 IP 送回收申請，後端照收（201）。這張單待審期間，管理者要指派這顆 IP 會被擋：「此 IPAddress 目前有申請尚未核准，無法指派」。

## 預期
回收申請只能選已配發的 IP；未配發的應回 400。（業務規則未寫明，請確認）

## 證據
${stepTable(steps)}

![證據](證據.png)

影片：重現.webm

trace（本機）：\`${t.dir}\\trace.zip\`
`);
  index.push([name, '中', '缺陷（規則待確認）', '影片']);
}

// ── 問題 3：輸入錯誤回 500＋Django 除錯頁（截圖）──
{
  const name = '資產管理_寫入API_輸入錯誤回500並顯示Django除錯頁';
  const dir = path.join(OUT, name); fs.mkdirSync(dir);
  const all = ['07-aedad', '07-07b77', '01-bc612', '06-a2720'].flatMap((k) => readTrace(k).reqs).filter((x) => x.status >= 500);
  const uniq = [...new Map(all.map((x) => [x.method + x.path.replace(/A\d{8}-\d+/, ':code'), x])).values()];
  // 除錯頁本身截圖（只截上半部的錯誤摘要，下半部有伺服器路徑與設定）
  const p = await browser.newPage({ viewport: { width: 1280, height: 560 } });
  await p.setContent(uniq.find((x) => /ip-apply\/$/.test(x.path))?.resp ?? uniq[0].resp);
  await p.screenshot({ path: path.join(dir, '除錯頁.png') }); await p.close();
  await shot(page(name, `${ENV}。共 ${uniq.length} 支 API。`, uniq.map((x) => ({ label: short(x.resp, 120), req: { ...x, resp: '' } }))), path.join(dir, '清單.png'));
  fs.writeFileSync(path.join(dir, '問題.md'), `# ${name}

**嚴重度**：中（資訊外洩＋沒驗證輸入）　**環境**：${ENV}　**發現**：${today}

## 現象
${uniq.length} 支寫入 API 少欄位或型別錯時回 500，回應是完整的 Django 除錯頁（看得到伺服器路徑、Python／Django 版本、套件清單）。代表 .89 開著 DEBUG，而且後端沒驗證輸入。

例：申請、回收、變更、三種核可、退回、抽單送空內容；只改一個欄位的 PATCH 配發申請；建盤點少 crontab_display。

## 預期
回 400 並說明哪個欄位錯；正式環境關閉 DEBUG。

## 證據
| API（送空內容或錯型別） | 回應 |
|---|---|
${uniq.map((x) => `| \`${mdCell(x.method + ' ' + x.path.split('?')[0].replace(/A\d{8}-\d+/, ':code'))}\` | ${mdCell('HTTP ' + x.status + ' ' + short(x.resp, 80))} |`).join('\n')}

![除錯頁](除錯頁.png)
![清單](清單.png)
`);
  index.push([name, '中', '缺陷', '截圖']);
}

// ── 待確認（一頁，文字為主）──
{
  const name = '資產管理_待確認清單';
  const dir = path.join(OUT, name); fs.mkdirSync(dir);
  const shotFile = paths.reports(today, '盤點建立頁.png');
  if (fs.existsSync(shotFile)) fs.copyFileSync(shotFile, path.join(dir, '直接開盤點網址.png'));
  fs.writeFileSync(path.join(dir, '問題.md'), `# ${name}

業務規則沒寫、或只發生過一次，需要人確認的項目。　**環境**：${ENV}

| 項目 | 觀察到的行為 | 要確認 |
|---|---|---|
| 員工角色權限 | 「OI Vision 360 使用者」對 IP資產指派/回收、網段管理、三個核可頁都有新增／修改／刪除權限 | 員工該有這些權限嗎 |
| 代他人申請 | 員工送配發申請時把申請人填 admin，系統存成 admin | 允許代他人申請嗎 |
| 申請單刪除 | 前端有刪除功能，後端 DELETE 回 405 | 前端是否該拿掉 |
| 盤點通知設定 | 前端還有 \`check-confirm-notify/get_setting\`，後端 404（通知已併進建盤點表單） | 畫面還會不會呼叫 |
| 配發核可少遮罩／閘道 | 一次：單子變已配發但 IP 沒配；之後兩輪沒重現 | 偶發，待再觀察 |
| 直接開盤點網址 | 登入後直接開 \`#/confirmRequest\` 被帶回首頁（只試一次） | 新版是否不支援直接連結 |

![直接開盤點網址](直接開盤點網址.png)
`);
  index.push([name, '—', '待確認', '文字']);
}

await browser.close();
fs.writeFileSync(path.join(OUT, '總表.csv'), '﻿名稱,嚴重度,類型,證據\n' + index.map((r) => r.join(',')).join('\n') + '\n');
console.log(process.argv[3] ?? paths.rel(OUT)); for (const r of index) console.log(' ', r.join(' | '));
