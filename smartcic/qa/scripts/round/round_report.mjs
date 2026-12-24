// 一輪測試的總報告（11-17 使用者：跑完要有一份有系統的報告，不是丟一個資料夾）
// 讀 run_round.mjs 產出的資料夾，寫成同資料夾的 報告.html；只讀不改任何結果檔。
//   node scripts/round/round_report.mjs --dir=reports\2026-11-17\round-fwaudit   → 印出 報告.html 絕對路徑
// 來源：1E_探索即測試\結果.json（主體）、3b_業務流程\results.json（有才讀）、跟上一輪比.md／5_／6_／1F_／Notion回寫.log（只列連結＋一行摘要）。
// run_round.mjs 最後會跑這支；平台「看報告」找不到 報告.html 時也會補跑。
import { flowDir } from '../flow/flow_dir.mjs';
import { stamp } from '../lib/clock.mjs';
import { failReason } from '../lib/fail_reason.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { anchorOf } from '../flow/fail_items.mjs';
import { ROOT } from '../lib/paths.mjs';

// md 轉網頁（11-17 使用者：md 要是閱讀的形式）。markdown-it 目前是別的套件順帶裝的，沒在 package.json；找不到就退回 <pre>
let md = null;
try { md = createRequire(import.meta.url)('markdown-it')({ html: false, linkify: true }); } catch { /* 退回純文字 */ }
const arg = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
// PowerShell *> 寫的是 UTF-16LE；node 直接寫的是 UTF-8
const readText = (f) => {
  try {
    const b = fs.readFileSync(f);
    if (b[0] === 0xff && b[1] === 0xfe) return b.toString('utf16le').slice(1);
    const u = b.toString('utf8');
    // 11-17 以前 run_round 寫的是 Big5（cp950）
    return (u.includes('�') ? new TextDecoder('big5').decode(b) : u).replace(/^﻿/, '');
  } catch { return ''; }
};
const fileUrl = (p) => pathToFileURL(path.resolve(ROOT, p)).href;

const CSS = `:root{--bg:#f6f7f9;--card:#fff;--text:#1d2330;--muted:#677084;--line:#e3e6ec;--pass:#2f8f5b;--warn:#b7791f;--fail:#c2410c;--chip:#eef0f4;--accent:#3b6fd8}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#15171c;--card:#1d2027;--text:#e6e8ee;--muted:#9aa2b2;--line:#2c313b;--pass:#5cc58b;--warn:#e0a84a;--fail:#f08a4b;--chip:#272b34;--accent:#7aa2f7}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.6 "Microsoft JhengHei","Noto Sans TC",system-ui,sans-serif}
main{max-width:min(1680px,100%);margin:0 auto;padding:24px 16px 64px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 10px;display:flex;gap:8px;align-items:baseline}h2 small{color:var(--muted);font-weight:400}
.sub{color:var(--muted)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:16px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.stat .n{font-size:26px;font-weight:700}.stat .l{color:var(--muted);font-size:12px}
.s-pass .n{color:var(--pass)}.s-warn .n{color:var(--warn)}.s-fail .n{color:var(--fail)}
.page{background:var(--card);border:1px solid var(--line);border-radius:10px;margin:8px 0;padding:0 14px}
.page summary{cursor:pointer;padding:12px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap;list-style:none}
.page summary::-webkit-details-marker{display:none}
.pname{font-weight:600}code{color:var(--muted);font-size:12px}
.badge{font-size:12px;padding:1px 8px;border-radius:99px;color:#fff;white-space:nowrap}.b-fail{background:var(--fail)}.b-warn{background:var(--warn)}.b-pass{background:var(--pass)}
.note{font-size:12px;color:var(--warn)}
.items{list-style:none;margin:0;padding:0 0 8px}.items li{border-left:3px solid var(--line);padding:6px 12px;margin:6px 0}
.items li.fail{border-color:var(--fail)}.items li.warn{border-color:var(--warn)}
.steps{color:var(--muted);font-size:12px;word-break:break-all}
.shot img{display:block;max-width:min(360px,100%);margin-top:6px;border:1px solid var(--line);border-radius:6px}
.md img{max-width:100%;height:auto;border:1px solid var(--line);border-radius:6px;margin:4px 0}
.md a{color:var(--accent)}.md table{border-collapse:collapse;width:100%}.md th,.md td{border:1px solid var(--line);padding:6px 8px;vertical-align:top;text-align:left}
.md table.side td{width:50%}
table.diff{border-collapse:collapse;width:100%;table-layout:fixed;font-size:13px;background:var(--card)}table.diff th{position:sticky;top:0;background:var(--chip);padding:6px 8px;text-align:left;z-index:1}
table.diff td{border-top:1px solid var(--line);padding:3px 8px;vertical-align:top;white-space:pre-wrap;word-break:break-all}table.diff td img{max-width:100%;display:block}
table.diff td.del{background:color-mix(in srgb,var(--warn) 18%,transparent)}table.diff td.add{background:color-mix(in srgb,var(--pass) 18%,transparent)}table.diff td.nil{background:var(--chip)}
table.diff tr.same td{opacity:.75}table.diff .note{color:var(--muted);font-size:12px}table.diff b.h1,table.diff b.h2{font-size:15px}table.diff tr.fold td{text-align:center;color:var(--muted);background:var(--chip)}
.rules{display:flex;flex-wrap:wrap;gap:6px;padding:0 0 12px}.rule{font-size:12px;padding:1px 8px;border-radius:99px;background:var(--chip)}
.r-ok::before{content:"✓ ";color:var(--pass)}.r-bad::before{content:"✗ ";color:var(--fail)}
.empty{color:var(--muted);background:var(--card);border:1px dashed var(--line);border-radius:10px;padding:12px 14px}
.others{display:grid;gap:8px}.others a{display:block;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 14px;color:var(--text);text-decoration:none}
.others a:hover{border-color:var(--accent)}.others .d{color:var(--muted);font-size:12px}
.foot{margin-top:28px;color:var(--muted);font-size:12px;word-break:break-all}
`;

// 「…；截圖 state/…/023.png（步驟）」→ { text, shot, steps }
function splitShot(s) {
  const m = String(s).match(/^(.*?)[；;]\s*截圖\s+(\S+?\.png)(?:（(.*)）)?$/);
  return m ? { text: m[1], shot: m[2], steps: m[3] || '' } : { text: String(s), shot: null, steps: '' };
}
// 「說明（a → b → c）」→ 把操作路徑拆出來，畫面上小字顯示
function splitSteps(s) {
  const m = String(s).match(/^(.*)（([^（）]*→[^（）]*)）$/);
  return m ? { text: m[1], steps: m[2] } : { text: String(s), steps: '' };
}

export function build(dir) {
  const abs = path.resolve(ROOT, dir);
  if (!fs.existsSync(abs)) throw new Error(`找不到資料夾 ${dir}`);
  const ex = readJson(path.join(abs, '1E_探索即測試', '結果.json'));
  const v = ex?.verdicts || [];
  const fails = v.filter((x) => x.verdict === '失敗');
  const warned = v.filter((x) => x.verdict !== '失敗' && (x.warns || []).length);
  const passed = v.filter((x) => x.verdict !== '失敗' && !(x.warns || []).length);
  const undone = v.filter((x) => !['失敗', '通過'].includes(x.verdict));

  // 業務流程（有跑才有）
  const flow = readJson(path.join(abs, '3b_業務流程', 'results.json'));
  const fs_ = flow?.stats;

  const modTag = path.basename(abs).replace(/_\d{4,6}$/, '').replace(/^round[-_]?/, '') || '全部模組'; // 11-27 起資料夾帶 _<時分秒>，標題不要（先去時間，round_103937 才不會變成模組「103937」）
  const when = ex?.at ? stamp(ex.at) : '';

  // 其他報告：檔名＋一行摘要
  const firstLine = (f, re) => (readText(path.join(abs, f)).split(/\r?\n/).find((l) => re.test(l)) || '').replace(/[*#`]/g, '').trim();
  // 11-17 以前的 log 寫入時中文就壞成「?」，救不回來：有亂碼就不顯示
  const notion = [readText(path.join(abs, 'Notion回寫.log')).trim().split(/\r?\n/).filter(Boolean).pop() || ''].filter((s) => !/[�?]/.test(s))[0] || '';
  const others = [
    ['跟上一輪比.md', '跟上一輪比', '連續失敗、新失敗、修好了', firstLine('跟上一輪比.md', /^##\s*連續失敗/)],
    ['5_要更新文件的頁面.md', '要更新文件的頁面', '畫面有變、可能要改操作說明', firstLine('5_要更新文件的頁面.md', /要看的/)],
    ['6_文件vs畫面.md', '文件 vs 畫面', '操作說明跟現在畫面對不上的地方', firstLine('6_文件vs畫面.md', /比對.*份/)],
    ['1F_頁面物件.md', '頁面物件', '給業務流程畫面版用的視窗與欄位', firstLine('1F_頁面物件.md', /頁數/)],
    ['1E_探索即測試\\結果.md', '探索即測試（原始）', '這份報告的資料來源', ''],
  ].filter(([f]) => fs.existsSync(path.join(abs, f)));

  const shotImg = (p) => p ? `<a class="shot" href="${esc(fileUrl(p))}" target="_blank"><img loading="lazy" src="${esc(fileUrl(p))}" alt="截圖"></a>` : '';
  const item = (s, kind) => {
    const a = splitShot(s);
    const b = splitSteps(a.text);
    const steps = a.steps || b.steps;
    return `<li class="${kind}"><div class="msg">${esc(b.text)}</div>${steps ? `<div class="steps">操作：${esc(steps)}</div>` : ''}${shotImg(a.shot)}</li>`;
  };
  const pageBlock = (x, open) => `
    <details class="page" ${open ? 'open' : ''}>
      <summary><span class="badge ${x.verdict === '失敗' ? 'b-fail' : (x.warns || []).length ? 'b-warn' : 'b-pass'}">${x.verdict === '失敗' ? '失敗' : (x.warns || []).length ? '要看' : esc(x.verdict)}</span>
        <span class="pname">${esc(x.name)}</span><code>${esc(x.page)}</code>
        ${x.hitActionLimit ? '<span class="note">點擊數到上限，後面沒探索到</span>' : ''}</summary>
      <ul class="items">${(x.fails || []).map((s) => item(s, 'fail')).join('')}${(x.warns || []).map((s) => item(s, 'warn')).join('')}</ul>
      <div class="rules">${Object.entries(x.rules || {}).map(([k, r]) => `<span class="rule r-${r === 'passed' ? 'ok' : r === 'failed' ? 'bad' : 'na'}">${esc(k)}</span>`).join('')}</div>
    </details>`;

  const stat = (n, label, cls) => `<div class="stat ${cls}"><div class="n">${n}</div><div class="l">${label}</div></div>`;

  // 每份 md 轉成同資料夾的 .html（同一套樣式、上面有「回總報告」）
  const mdPage = (f, t) => {
    const src = path.join(abs, f);
    const outF = src.replace(/\.md$/, '.html');
    const text = readText(src);
    // 11-17 以前 PowerShell 用 Big5 讀 node 的 UTF-8 再寫檔，中文已變成「?」，救不回來（實測反轉也是問號）
    const broken = (text.match(/[?�]/g) || []).length > Math.max(20, text.length / 30);
    const body = broken ? `<h1>${esc(t)}</h1><p class="sub">這份是舊版產生的，中文在寫檔時就壞掉了，無法顯示。下一輪跑完會正常（11-17 已修）。</p>`
      : md ? md.render(text).replace(/<img src="(?!https?:|file:)([^"]+)"/g, (_, p) => `<img src="${esc(fileUrl(p))}"`) : `<pre>${esc(readText(src))}</pre>`;
    const back = path.relative(path.dirname(outF), path.join(abs, '報告.html')).replace(/\\/g, '/');
    fs.writeFileSync(outF, `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t)}</title><style>${CSS}
.doc table{border-collapse:collapse;width:100%;background:var(--card);font-size:13px;display:block;overflow-x:auto}.doc th,.doc td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
.doc h1{font-size:20px}.doc h2{display:block;border-bottom:1px solid var(--line);padding-bottom:4px}.doc code{background:var(--chip);padding:0 4px;border-radius:4px}.doc a{color:var(--accent)}.doc li{margin:2px 0}
.doc pre{white-space:pre-wrap;background:var(--card);padding:12px;border-radius:8px}.back{display:inline-block;margin-bottom:12px;color:var(--accent);text-decoration:none}
</style></head><body><main><a class="back" href="${esc(back)}">← 回總報告</a><div class="doc">${body}</div></main></body></html>`, 'utf8');
    return outF;
  };

  const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>測試報告 ${esc(modTag)}</title>
<style>${CSS}</style></head><body><main>
<h1>測試報告：${esc(modTag)}</h1>
<div class="sub">${esc(when)}　探索即測試 ${v.length} 頁${fs_ ? `　業務流程 ${fs_.expected + fs_.unexpected + fs_.flaky + fs_.skipped} 支` : ''}</div>

<div class="stats">
  ${stat(fails.length, '失敗的頁', 's-fail')}
  ${stat(warned.length, '通過但要人看', 's-warn')}
  ${stat(passed.length, '通過', 's-pass')}
  ${undone.length ? stat(undone.length, '沒跑完', '') : ''}
  ${fs_ ? stat(`${fs_.expected}／${fs_.unexpected}`, '業務流程 通過／失敗', fs_.unexpected ? 's-fail' : 's-pass') : ''}
</div>
${notion ? `<p class="sub">Notion 回寫：${esc(notion)}</p>` : ''}

<h2>失敗 <small>${fails.length} 頁；固定流程會比對已知缺陷，新的才交 AI 判斷</small></h2>
${fails.length ? fails.map((x) => pageBlock(x, true)).join('') : '<div class="empty">沒有失敗</div>'}

<h2>要人看 <small>${warned.length} 頁；判定通過，但有可疑的地方（附截圖）</small></h2>
${warned.length ? warned.map((x) => pageBlock(x, true)).join('') : '<div class="empty">沒有</div>'}

<h2>通過 <small>${passed.length} 頁</small></h2>
${passed.length ? passed.map((x) => pageBlock(x, false)).join('') : '<div class="empty">沒有</div>'}
${undone.length ? `<h2>沒跑完 <small>${undone.length} 頁</small></h2>${undone.map((x) => pageBlock(x, false)).join('')}` : ''}

<h2>其他報告</h2>
<div class="others">${others.map(([f, t, d, s]) => `<a href="${esc(pathToFileURL(mdPage(f, t)).href)}"><strong>${esc(t)}</strong><div class="d">${esc(d)}${s ? `｜${esc(s)}` : ''}</div></a>`).join('')}</div>

<div class="foot">資料夾：${esc(abs)}</div>
</main></body></html>`;
  const out = path.join(abs, '報告.html');
  fs.writeFileSync(out, html, 'utf8');
  return out;
}

// 重測工單（固定流程跑 _api/_flow）：test-results/<卡>/results.json → 同資料夾 報告.html（11-18 使用者：看報告直接開網頁、不開資料夾）
export function buildFlow(dir) {
  const abs = path.resolve(ROOT, dir);
  const r = readJson(path.join(abs, 'results.json'));
  if (!r) throw new Error(`找不到 ${path.join(abs, 'results.json')}`);
  const rows = [];
  const walk = (s, trail) => {
    const t2 = s.title && !/\.ts$/.test(s.title) ? [...trail, s.title] : trail;
    for (const sp of s.specs || []) for (const t of sp.tests || []) {
      const last = (t.results || []).at(-1) || {};
      // 登入（auth.setup）是準備步驟，不算測試（11-24 使用者：全部跳過時只有登入「通過 1」，看起來像有測過）
      const setup = /登入並保存登入狀態/.test(sp.title) || /auth\.setup\.ts$/.test(sp.file || '');
      rows.push({ file: sp.file || s.file || '', line: sp.line, title: [...t2, sp.title].join(' › '), status: setup ? 'setup' : t.status, ms: last.duration || 0,
        err: (last.errors || []).map((e) => e.message || '').join('\n').replace(/\x1b\[[0-9;]*m/g, ''),
        shots: (last.attachments || []).filter((a) => a.path && /image/.test(a.contentType || '')).map((a) => a.path),
        trace: (last.attachments || []).find((a) => a.name === 'trace' && a.path)?.path,
        why: t.status === 'skipped' ? [...(t.annotations || []), ...(last.annotations || [])].find((a) => a.type === 'skip')?.description || '' : '' });
    }
    for (const c of s.suites || []) walk(c, t2);
  };
  for (const s of r.suites || []) walk(s, []);
  const lab = { expected: ['通過', 'b-pass'], unexpected: ['失敗', 'b-fail'], flaky: ['重試才過', 'b-warn'], skipped: ['跳過', ''], setup: ['準備', ''] };
  // 數字從列算（不用 Playwright 的 stats）：登入不算進通過、也不算支數
  const st = { startTime: r.stats?.startTime };
  for (const x of rows) if (x.status !== 'setup') st[x.status] = (st[x.status] || 0) + 1;
  const tested = rows.filter((x) => x.status !== 'setup');
  // id＝錨點（fail_items.anchorOf）：辦公室每條失敗的「看報告」直接跳到這條（11-26 使用者）
  const seen = new Set();
  const idOf = (x) => { const a = anchorOf(x.file, x.line); if (seen.has(a)) return ''; seen.add(a); return ` id="${a}"`; };
  const block = (x) => `<details class="page"${idOf(x)} ${x.status === 'unexpected' ? 'open' : ''}><summary><span class="badge ${lab[x.status]?.[1] || ''}">${lab[x.status]?.[0] || esc(x.status)}</span>
    <span class="pname">${esc(x.title)}</span><code>${esc(x.file)}・${Math.round(x.ms / 1000)} 秒</code>${x.why ? `<div class="steps">跳過原因：${esc(x.why)}</div>` : ''}</summary>
    ${x.err ? `<ul class="items"><li class="fail"><pre class="steps" style="white-space:pre-wrap">${esc(x.err.slice(0, 3000))}</pre></li></ul>` : ''}
    ${x.shots.map((p) => `<a class="shot" href="${esc(fileUrl(p))}" target="_blank"><img loading="lazy" src="${esc(fileUrl(p))}" alt="截圖"></a>`).join('')}
    ${x.trace ? `<p class="steps">trace：<code>npx playwright show-trace "${esc(x.trace)}"</code></p>` : ''}</details>`;
  const order = { unexpected: 0, flaky: 1, expected: 2, skipped: 3, setup: 4 };
  rows.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>測試報告</title><style>${CSS}</style></head><body><main>
<h1>測試報告：重測</h1><div class="sub">${esc(st.startTime ? new Date(st.startTime).toLocaleString('zh-TW', { hour12: false }) : '')}　共 ${tested.length} 支${tested.length && !st.expected && !st.unexpected && !st.flaky ? '　⚠ 全部跳過，這次沒有真的測到東西' : ''}</div>
<div class="stats"><div class="stat s-fail"><div class="n">${st.unexpected ?? 0}</div><div class="l">失敗</div></div><div class="stat s-warn"><div class="n">${st.flaky ?? 0}</div><div class="l">重試才過</div></div><div class="stat s-pass"><div class="n">${st.expected ?? 0}</div><div class="l">通過</div></div>${st.skipped ? `<div class="stat"><div class="n">${st.skipped}</div><div class="l">跳過</div></div>` : ''}</div>
<h2>測試</h2>${rows.length ? rows.map(block).join('') : '<div class="empty">沒有測試結果</div>'}
<div class="foot">資料夾：${esc(abs)}</div></main></body></html>`;
  const out = path.join(abs, '報告.html');
  fs.writeFileSync(out, html, 'utf8');
  return out;
}

// 沒有測試結果檔的固定流程工單（已更版一頁、探索幾頁…）：工單結果＋結果裡提到的每份 .md 收成一頁
// 寫在 state/flows/<id>_work/報告.html（11-18 使用者：不是跑測試的單也要看得到結果）
// 結論表（11-18 使用者：已更版報告很難讀）：結果每段一列，拿掉路徑、內部旗標，標「要看／沒事」；原文和細節收合
const SUM_CSS = 'table.sum{border-collapse:collapse;width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;margin-bottom:12px}table.sum th{text-align:left;white-space:nowrap;color:var(--muted);font-weight:500;padding:10px 14px;width:1%;vertical-align:top}table.sum td{padding:10px 14px;line-height:1.7}table.sum tr+tr>*{border-top:1px solid var(--line)}';
const plain = (t) => btnName(t)
  .replace(/（[^（）]*[\\/][^（）]*）/g, '') // （reports/…）路徑括號
  .replace(/[；。]?\s*(快照|候選頁面物件|報告)\s+[^\s；。]*[\\/][^\s；。]*/g, '') // 「快照 state/…」
  .replace(/，?交總管：（--no-job，沒開）/g, '')
  .replace(/^(已更版比對|文件更版比對|已比對)\s*\d+\s*頁[^。]*。\s*/, '')
  .replace(/[（(]規則「[^」]*」[）)]|[；，]\s*規則「[^」]*」/g, '')
  .replace(/[；，]?\s*(報告|trace)\s*在?：?\s*[^\s；，]+/gi, '')
  // 保險：其他寫法帶出的本機路徑（state/…、reports/…、test-results/…）一律拿掉
  .replace(/[；，]?\s*[^\s；，（）]*(?:state|reports|test-results)[\\/][^\s；，（）]*/g, '').replace(/[；，]?\s*AI \d+ 次/g, '')
  .replace(/\/[A-Za-z]+\/#\/[A-Za-z0-9_/]+/g, (u) => pageNameOf(u))
  .replace(/\s+/g, ' ').replace(/^[；。，\s]+|[；，。\s]+$/g, '');
// 網址 → 「模組 › 頁名」（辦公室選單同一份清單）；查不到就留網址
import { catalog } from '../flow/catalog.mjs';
let _names;
const pageNameOf = (u) => { try { _names ||= new Map(catalog().flatMap((m) => m.pages.map((p) => [p.url, `${m.module} › ${p.name}`]))); } catch { _names = new Map(); } return _names.get(u) || u; };
const SUM_ROWS = [[/^(比了什麼|測了什麼)：/, '比／測了什麼'], [/^畫面：/, '畫面有沒有變'], [/^文件：/, '文件要不要改'], [/^結果：/, '文件要不要改'], [/^可能受影響的業務流程測試[^：]*：/, '受影響的測試'], [/^- \/[^：]+：/, '這頁探索'], [/^失敗怎麼處理：/, '失敗']];
function summaryOf(text) {
  const rows = [];
  for (const line of String(text).split('\n')) {
    const r = SUM_ROWS.find(([re]) => re.test(line));
    if (!r) continue;
    let v = plain(line.replace(r[0], ''));
    if (r[1] === '受影響的測試') v = v.split('、').map((x) => x.split('/').pop()).join('、');
    // 要看：有變、有失敗、要改 N≥1 頁；沒事：其餘且寫了沒變／不用改／要改 0 頁
    const warn = /多了|少了|不見|要改 [1-9]|失敗 [1-9]|沒跑完 [1-9]/.test(v);
    const ok = !warn && /沒有變化|不用改|沒有測試|沒有失敗|要改 0 頁/.test(v);
    rows.push(`<tr><th>${esc(r[1])}</th><td>${ok ? '<span class="badge b-pass">沒事</span> ' : warn ? '<span class="badge b-warn">要看</span> ' : ''}${notionLinks(esc(v || '—'))}</td></tr>`);
  }
  return rows.length ? `<table class="sum">${rows.join('')}</table>` : `<div class="md">${esc(text)}</div>`;
}

// Notion 網址換成可點的「Notion ↗」、拿掉「（id …）」（11-18 使用者：報告還有一長串網址）
const NOTION_RE = /https:\/\/(?:app|www)\.notion\.(?:com|so)\/[^\s）)，；」]+/g;
const dropIds = (t) => String(t).replace(/[（(]id [0-9a-f-]{32,36}[）)]/g, '');
const notionLinks = (html) => dropIds(html).replace(NOTION_RE, (u) => ` <a href="${u}" target="_blank">Notion ↗</a>`);

// 給人看的細節：拿掉本機路徑（包：state\…、`reports/…` 這類），網址換成「模組 › 頁名」；原檔不動
const userText = (s) => btnName(dropIds(s)).replace(NOTION_RE, (u) => ` [Notion ↗](${u})`)
  .replace(/包：\S+\s*/g, '')
  .replace(/`?(?:[A-Za-z]:)?[\w.-]*(?:state|reports|test-results|pom)[\\/][^\s`）)，；]*`?/g, '')
  .replace(/\/[A-Za-z]+\/#\/[A-Za-z0-9_/]+/g, (u) => pageNameOf(u));

// 探索記的按鈕代碼 → 人看得懂的名字（11-18 使用者：「button:(圖示 el-icon-question …)」看不出是哪顆）
// row: 開頭＝表格列上的按鈕；圖示照 Element 的 class 對名稱，對不到的寫「圖示按鈕」（截圖上有圈出位置）
const ICON_NAME = [[/question/, '❓說明'], [/document-copy/, '複製'], [/edit/, '編輯'], [/delete/, '刪除'], [/view/, '查看'], [/close/, '關閉'], [/refresh/, '重新整理'],
  [/stamp/, '核章／審核'], [/icon-log/, '紀錄'], [/recycle/, '回收／抽單'], [/download/, '下載'], [/clear-use/, '清除使用'], [/video-play/, '啟動'], [/video-pause/, '暫停'],
  [/position/, '定位'], [/icon-list/, '清單'], [/message/, '訊息'], [/s-check/, '核可'], [/menu/, '選單'], [/search/, '搜尋'], [/plus/, '新增'], [/upload/, '上傳']];
export const btnName = (s) => String(s).replace(/\b(row|button|span|div|i|a|li):\(圖示 ([^)]*)\)/g, (_, kind, cls) => {
  const n = ICON_NAME.find(([re]) => re.test(cls))?.[1] || '圖示按鈕';
  return `${kind === 'row' ? '列上的' : ''}「${n}」按鈕`;
}).replace(/「((?:列上的)?「[^」]*」按鈕)」/g, '$1'); // 原文「按「button:…」」→ 不要變成「「❓說明」按鈕」

// 探索的單沒有 trace：把失敗／要看那幾步的截圖直接放進報告（11-18 使用者：探索沒有 trace 嗎？或截圖）
// 來源 _work/explore_N/_deep/<頁>.json：findings（API 5xx…）、沒過的 checks、跳錯誤訊息的步驟；同一條點擊路徑只放一張
function shotsOf(work) {
  const items = [];
  const seen = new Set();
  let dirs = [], all = [];
  // explore_1（舊）或 explore_<模組代碼>（11-18 起同模組一次交給探索）
  try { all = fs.readdirSync(work).filter((d) => /^explore_[A-Za-z0-9]+$/.test(d)).map((d) => path.join(work, d)); } catch { return ''; }
  dirs = all.map((d) => path.join(d, '_deep')).filter((d) => fs.existsSync(d));
  // AI 探索截的圖（ai_explore.mjs，12-24）
  for (const d of all) for (const v of readJson(path.join(d, '結果.json'))?.verdicts || []) for (const shot of v.shots || []) if (fs.existsSync(path.resolve(ROOT, shot))) items.push({ where: v.name, what: `AI 截圖：${path.basename(shot, '.png')}`, shot });
  for (const d of dirs) for (const jf of fs.readdirSync(d).filter((x) => x.endsWith('.json'))) {
    const j = readJson(path.join(d, jf)); if (!j) continue;
    const shotOf = (p) => (j.screens || []).find((x) => (x.path || []).join('>') === p.join('>'))?.screenshot;
    const add = (p, what, shot) => {
      const key = (p || []).join('>'); if (seen.has(key)) return;
      shot ||= shotOf(p || []) || (String(what).match(/截圖\s+(\S+\.png)/) || [])[1];
      if (!shot || !fs.existsSync(path.resolve(ROOT, shot))) return;
      seen.add(key); items.push({ where: (p || []).join(' → ') || '(開頁)', what: String(what).replace(/；?截圖\s+\S+\.png/, ''), shot });
    };
    // 最後一步是取消／關閉的「寄送失敗」「確認失敗」不算（使用者 11-04、11-18：真的寄出去就好），跟 deep_explore 判定同一條規則
    const cancelled = (p) => /^(取消|關閉此對話框|關閉|否|Cancel|Close|No)$/i.test((p || []).at(-1) || '');
    for (const s of j.screens || []) if (!cancelled(s.path) && (s.messages || []).some((m) => /失敗|錯誤|false|error/i.test(m))) add(s.path, `跳訊息：${s.messages.join('／')}`);
    for (const f of j.findings || []) add(f.path, f.detail || f.kind, f.screenshot);
    for (const c of (j.checks || []).filter((c) => !c.ok)) add(c.path, `${c.rule}：${c.detail}`, c.screenshot);
  }
  // 「要看」（判定通過但可疑，例：點了沒反應）也附圖（11-18 使用者）：結果.json 的 warns 寫了「截圖 <png>（點擊路徑）」
  for (const d of dirs) {
    const r = readJson(path.join(path.dirname(d), '結果.json'));
    for (const v of (r?.verdicts || [])) for (const w of v.warns || []) {
      const m = String(w).match(/^(.*?)[；;]\s*截圖\s+(\S+?\.png)(?:（(.*)）)?$/);
      if (!m || !fs.existsSync(path.resolve(ROOT, m[2]))) continue;
      const p = (m[3] || '').split(' → ').filter(Boolean);
      if (seen.has(p.join('>'))) continue;
      seen.add(p.join('>'));
      items.push({ where: `${v.name || ''}：${p.join(' → ') || '(開頁)'}`, what: `要看：${m[1]}`, shot: m[2] });
    }
  }
  if (!items.length) return '';
  return `<h2>出問題的畫面（${items.length} 張）</h2>` + items.slice(0, 12).map((x) => `<details class="page" open><summary><span class="pname">${esc(btnName(x.where))}</span></summary><p class="steps">${esc(btnName(x.what))}</p><a class="shot" href="${esc(fileUrl(x.shot))}" target="_blank"><img loading="lazy" src="${esc(fileUrl(x.shot))}" alt="截圖"></a></details>`).join('') + (items.length > 12 ? `<div class="empty">還有 ${items.length - 12} 張，在探索結果資料夾</div>` : '');
}

export function buildJob(id) {
  const fdir = flowDir();
  const st = readJson(path.join(fdir, `${id}.status.json`));
  if (!st) throw new Error(`找不到工單 ${id} 的固定流程紀錄`);
  const work = path.join(fdir, `${id}_work`);
  const text = st.result || st.progress || '';
  const mds = new Set((text.match(/[^\s（）()、，；：]+\.md/g) || []).map((p) => path.resolve(ROOT, p)));
  // 探索幾頁：結果.md 在 _work/explore_N/
  try { for (const d of fs.readdirSync(work)) { const f = path.join(work, d, '結果.md'); if (fs.existsSync(f)) mds.add(f); } } catch { /* 沒有 */ }
  // 報告寫成資料夾（reports/<日>/更版比對/）的不展開整個資料夾，只收結果點名的檔
  // .md 裡的相對圖片（比對文件報告的 <報告名>_圖/xx.png）照那份 .md 的位置找、嵌成 data URI：
  // 報告網頁產在 _work/，相對路徑會斷；Hermes 裡開 file:// 圖也打不開（11-25 使用者：圖都打不開）
  // 草稿裡文件中心的舊圖（/esmanageapi/…要登入）：比對文件已下載到草稿旁的 比對預覽_<日>/，照檔名拿
  const previews = (base) => { try { return fs.readdirSync(base).filter((d) => /^比對預覽_/.test(d)).sort().reverse().map((d) => path.join(base, d)); } catch { return []; } };
  const inline = (html, base) => html.replace(/<img src="(?!https?:|data:)([^"]+)"/g, (m, p) => {
    let f;
    try {
      const u = decodeURI(p.replace(/&amp;/g, '&'));
      f = u.startsWith('/esmanageapi/') ? previews(base).map((d) => path.join(d, path.basename(u))).find((x) => fs.existsSync(x)) : u.startsWith('/') ? '' : path.resolve(base, u);
    } catch { return m; }
    if (!f) return m;
    if (!fs.existsSync(f)) return m;
    const ext = path.extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg');
    return `<img loading="lazy" src="data:image/${ext};base64,${fs.readFileSync(f).toString('base64')}"`;
  });
  const render = (s, base) => (md ? inline(md.render(s), base) : `<pre>${esc(s)}</pre>`);
  // 比對草稿：跟原文左右對照（11-25 使用者：像 diff 那樣左右比）；原文在 比對預覽_<日>[_<工單 6 碼>]/<頁>_原文.md
  const draftDiff = (f) => {
    // 11-27 起檔名帶工單後 6 碼（<頁>_比對草稿_<日>_<6 碼>.md ↔ 比對預覽_<日>_<6 碼>/，P11）；舊的沒帶也認
    const m = path.basename(f).match(/^(.*)_比對草稿_(\d{4}-\d{2}-\d{2}(?:_[0-9a-f]{6})?)\.md$/);
    const orig = m && path.join(path.dirname(f), `比對預覽_${m[2]}`, `${m[1]}_原文.md`);
    if (!orig || !fs.existsSync(orig)) return '';
    // 每行照 markdown 顯示（粗體、圖、標題）；<!-- 依據 --> 改成淡色小字
    const cell = (l, base) => {
      if (!l.trim()) return '&nbsp;';
      const c = l.match(/^\s*<!--\s*([\s\S]*?)\s*-->\s*$/);
      if (c) return `<span class="note">${esc(c[1])}</span>`;
      if (!md) return esc(l);
      const h = l.match(/^(#{1,6})\s+(.*)$/);
      return h ? `<b class="h${h[1].length}">${inline(md.renderInline(h[2]), base)}</b>` : inline(md.renderInline(l.replace(/^\s*[-*]\s+/, '• ')), base);
    };
    const base = path.dirname(f);
    const rows = sideBySide(readText(orig).split(/\r?\n/), readText(f).split(/\r?\n/));
    const out = []; let same = [];
    const flush = (last) => { // 沒改的連續行只留前後 2 行，中間折起來
      if (same.length > 6) { out.push(...same.slice(0, last ? 0 : 2).map(rowHtml), `<tr class="fold"><td colspan="2">…沒改的 ${same.length - (last ? 2 : 4)} 行…</td></tr>`, ...same.slice(-2).map(rowHtml)); }
      else out.push(...same.map(rowHtml));
      same = [];
    };
    const rowHtml = (r) => r.t === '=' ? `<tr class="same"><td>${cell(r.a, base)}</td><td>${cell(r.b, base)}</td></tr>`
      : `<tr><td class="${r.a == null ? 'nil' : 'del'}">${r.a == null ? '' : cell(r.a, base)}</td><td class="${r.b == null ? 'nil' : 'add'}">${r.b == null ? '' : cell(r.b, base)}</td></tr>`;
    rows.forEach((r, i) => { if (r.t === '=') same.push(r); else { flush(out.length === 0); out.push(rowHtml(r)); } });
    if (same.length > 6) { out.push(...same.slice(0, 2).map(rowHtml), `<tr class="fold"><td colspan="2">…沒改的 ${same.length - 2} 行…</td></tr>`); } else out.push(...same.map(rowHtml));
    return `<details class="page" open><summary><span class="pname">草稿 vs 文件中心原文（左右對照）</span></summary><table class="diff"><thead><tr><th>文件中心原文</th><th>草稿</th></tr></thead><tbody>${out.join('')}</tbody></table></details>`;
  };
  // 區塊名稱講用途，不只放檔名（11-25 使用者：看不懂這兩塊在幹嘛）
  const partName = (f) => {
    const b = path.basename(f, '.md');
    if (/^explore_[A-Za-z0-9]+$/.test(path.basename(path.dirname(f)))) return '探索結果';
    if (/_比對草稿_/.test(b)) return '草稿全文（問題卡答「可以發佈」就發這份）';
    if (/文件比對/.test(path.dirname(f))) return 'AI 比對報告：哪幾處對不上、建議怎麼改＋截圖';
    return b;
  };
  const parts = [...mds].filter((f) => fs.existsSync(f)).map((f) => draftDiff(f) + `<details class="page"><summary><span class="pname">${esc(partName(f))}</span></summary><div class="md">${render(userText(readText(f)), path.dirname(f))}</div></details>`);
  // 執行記錄（explore_<模組>.log、seed_*.log…）：沒產出結果時真正原因只在這裡（12-17 #7：報告寫「沒有附其他檔案」，log 明明就在）。
  // 每份放最後 200 行、預設收起；最上面先寫抓到的原因
  let logs = [];
  try { logs = fs.readdirSync(work).filter((n) => n.endsWith('.log')).sort(); } catch { /* 沒有 _work */ }
  for (const n of logs) {
    const body = readText(path.join(work, n));
    const why = failReason(body);
    parts.push(`<details class="page"><summary><span class="pname">執行記錄：${esc(n)}</span></summary><div class="md">${why.found ? `<p>最後的錯誤：${esc(why.why)}</p>` : ''}<pre>${esc(body.split(/\r?\n/).slice(-200).join('\n'))}</pre></div></details>`);
  }
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工單報告</title><style>${CSS}${SUM_CSS}</style></head><body><main>
<h1>${esc(readJson(path.join(fdir, `${id}.meta.json`))?.title || "工單報告")}</h1><div class="sub">${esc(st.status || '')}　${esc(st.at ? stamp(st.at) : '')}</div>
<h2>結論</h2>${summaryOf(text)}
<details class="page"><summary><span class="pname">完整結果</span></summary><div class="md">${String(text).split('\n').map((l) => plain(l)).filter(Boolean).map((l) => `<p>${notionLinks(esc(l))}</p>`).join('')}</div></details>
${shotsOf(work)}
<h2>細節（點開看）</h2>${parts.length ? parts.join('') : '<div class="empty">結果沒有附其他檔案</div>'}
</main></body></html>`;
  fs.mkdirSync(work, { recursive: true });
  const out = path.join(work, '報告.html');
  fs.writeFileSync(out, html, 'utf8');
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (arg('job')) { try { console.log(buildJob(arg('job'))); } catch (e) { console.error(e.message); process.exit(1); } process.exit(0); }
  const dir = arg('dir');
  if (!dir) { console.error('用法：node scripts/round/round_report.mjs --dir=reports\\<日期>\\round[-模組] [--flow]'); process.exit(2); }
  try { console.log(process.argv.includes('--flow') ? buildFlow(dir) : build(dir)); } catch (e) { console.error(e.message); process.exit(1); }
}

// 逐行比對（LCS）→ 左右對照列：{ t: '='|'~', a: 左行或 null, b: 右行或 null }；同一段刪＋增配成同一列
export function sideBySide(A, B) {
  const n = A.length, m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const rows = []; let del = [], add = [];
  const flush = () => { for (let k = 0; k < Math.max(del.length, add.length); k++) rows.push({ t: '~', a: del[k] ?? null, b: add[k] ?? null }); del = []; add = []; };
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { flush(); rows.push({ t: '=', a: A[i], b: B[j] }); i++; j++; }
    else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) add.push(B[j++]);
    else del.push(A[i++]);
  }
  flush();
  return rows;
}
