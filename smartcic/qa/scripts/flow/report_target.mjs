// 辦公室「看報告」「Trace」「這輪的問題 → 附件」要開哪個檔（D7，12-01 從 plugin_api.py 搬出來：改了不用重開共用 gateway）。
// 外掛只負責交付：桌面版在本機開（跟以前一樣）；網頁版（QA_OPEN_MODE=web，伺服器沒有螢幕）把報告包成一頁傳給瀏覽器、trace 讓瀏覽器下載。
//
//   node scripts/flow/report_target.mjs report --job=<id> [--n=<第幾條失敗>] [--bundle]
//        → { html: 絕對路徑, anchor }；--bundle 多回 bundle：整頁 HTML（圖片內嵌、子頁接在後面），給網頁版用
//   node scripts/flow/report_target.mjs traces --job=<id> [--n=<第幾條>]   → { traces: [trace.zip 絕對路徑…] }（不帶 n：每支失敗一個，最多 5 個）
//   node scripts/flow/report_target.mjs attach --p=<reports/ 底下的相對路徑>  → { file, trace }（擋 ..）
// 每種都印一行 JSON；找不到印 { error }、結束碼 1。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { flowLogs, tail } from './office_view.mjs';
import { flowPath } from './flow_dir.mjs';
import { reportOf } from './start.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// run_round 開頭印的「[0] 報告資料夾 reports\…」；舊 log 沒這行時，也認其他行裡出現的報告路徑
const ROUND_DIR_RE = /(reports[\\/]\d{4}-\d{2}-\d{2}[\\/]round[^\\/\s：（]*)/;
const node = (args, timeout = 300_000) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout });
const lastJson = (s) => { try { return JSON.parse(String(s || '').trim().split('\n').pop()); } catch { return null; } };

function item(jid, n) {
  const r = lastJson(node(['scripts/flow/fail_items.mjs', `--job=${jid}`], 60_000).stdout) || {};
  return { it: (r.items || []).find((x) => String(x.n) === String(n)) || null, error: r.error };
}

/** 報告在哪（沒有就當場產）：{ html, anchor } 或 { error } */
export function reportTarget(jid, n) {
  const anchor = n ? item(jid, n).it?.anchor || '' : '';
  const r = reportOf(jid);
  if (!r?.trace) {
    // 跑一輪的工單不寫 _run.json：報告是 run_round 的資料夾（round.log 印的「報告資料夾 reports\…」，11-17）
    let d = null;
    for (const f of flowLogs(jid)) {
      d = tail(f, 65536).split(/\r?\n/).reverse().map((x) => x.match(ROUND_DIR_RE)?.[1]).find(Boolean);
      if (d) break;
    }
    if (d && fs.existsSync(path.join(ROOT, d))) {
      const html = path.join(ROOT, d, '報告.html');
      if (!fs.existsSync(html)) node(['scripts/round_report.mjs', `--dir=${d}`]); // 舊的輪次沒有就當場補
      return fs.existsSync(html) ? { html, anchor: '' } : { error: `報告產生失敗：node scripts/round_report.mjs --dir=${d}` };
    }
    // 已更版一頁、探索幾頁…沒有測試結果檔：工單結果＋提到的 .md 收成一頁（11-18）
    if (fs.existsSync(flowPath(`${jid}.status.json`))) {
      node(['scripts/round_report.mjs', `--job=${jid}`]);
      const html = flowPath(`${jid}_work`, '報告.html');
      if (fs.existsSync(html)) return { html, anchor: '' };
    }
    return { error: '這張工單還沒有報告（還沒跑完）' };
  }
  const html = path.join(r.trace, '報告.html');
  // 11-26 以前產的報告沒有錨點：要跳到某條、報告裡卻沒有那個 id → 重產一次
  const stale = anchor && fs.existsSync(html) && !fs.readFileSync(html, 'utf8').includes(`id="${anchor}"`);
  if (!fs.existsSync(html) || stale) node(['scripts/round_report.mjs', `--dir=${r.trace}`, '--flow']);
  return fs.existsSync(html) ? { html, anchor, passed: r.passed, failed: r.failed } : { error: `報告產生失敗：node scripts/round_report.mjs --dir=${r.trace} --flow` };
}

/** 失敗測試的 trace.zip：帶 n＝只那一條；不帶＝每支失敗一個（最多 5 個） */
export function traceTargets(jid, n) {
  if (n) {
    const { it, error } = item(jid, n);
    if (!it) return { error: error || `沒有第 ${n} 條失敗` };
    if (!it.trace) return { error: '這條沒有留下 trace（探索、登入失敗不會有；或 trace 被清掉了，要重跑工單）' };
    return { traces: [it.trace] };
  }
  const r = reportOf(jid);
  if (!r?.trace) return { error: '這張工單沒有 trace（跑一輪的單請按看報告，失敗那列有 trace）' };
  const traces = [];
  try {
    const res = JSON.parse(fs.readFileSync(path.join(r.trace, 'results.json'), 'utf8').replace(/^﻿/, ''));
    const walk = (s) => {
      for (const sp of s.specs || []) for (const t of sp.tests || []) {
        if (!['unexpected', 'flaky'].includes(t.status)) continue;
        const last = (t.results || []).at(-1) || {};
        traces.push(...(last.attachments || []).filter((a) => a.name === 'trace' && a.path).map((a) => a.path));
      }
      for (const c of s.suites || []) walk(c);
    };
    for (const s of res.suites || []) walk(s);
  } catch { /* 沒有 results.json */ }
  const ok = traces.filter((t) => fs.existsSync(t)).slice(0, 5);
  return ok.length ? { traces: ok } : { error: '失敗的測試沒有留下 trace.zip' };
}

/** 「這輪的問題」的附件：只給 reports/ 底下的檔（results/rounds 只記相對 reports/ 的路徑） */
export function attachTarget(p) {
  const reports = path.join(ROOT, 'reports');
  const f = path.resolve(reports, String(p || ''));
  if (!p || path.relative(reports, f).startsWith('..') || path.isAbsolute(path.relative(reports, f))) return { error: '路徑不對' };
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return { error: '這台電腦沒有這個檔（trace／截圖只在跑那輪的電腦上）' };
  return { file: f, trace: f.endsWith('.zip') };
}

// ---- 網頁版：把報告包成一頁（瀏覽器開不了伺服器上的 file:///，外掛 API 又要帶驗證標頭，不能直接給網址）----
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const MAX_IMG = 3 * 1024 * 1024, MAX_TOTAL = 40 * 1024 * 1024;
const fileOfUrl = (u) => { try { return fileURLToPath(u); } catch { return null; } };
const inside = (f) => f && !path.relative(ROOT, f).startsWith('..');

/** 整頁 HTML：file:/// 的圖片改內嵌（專案內、單張 3MB、總共 40MB 內），連到的子頁（.html）接在最後、連結改頁內錨點 */
export function bundle(htmlFile) {
  let total = 0;
  const subs = [];
  const inline = (u) => {
    const f = fileOfUrl(u);
    const mime = f && MIME[path.extname(f).toLowerCase()];
    if (!mime || !inside(f) || !fs.existsSync(f)) return null;
    const size = fs.statSync(f).size;
    if (size > MAX_IMG || total + size > MAX_TOTAL) return null;
    total += size;
    return `data:${mime};base64,${fs.readFileSync(f).toString('base64')}`;
  };
  const rewrite = (html, depth) => html.replace(/\b(src|href)="(file:\/\/\/[^"]+)"/g, (all, attr, u) => {
    const data = inline(u);
    if (data) return `${attr}="${data}"`;
    const f = fileOfUrl(u);
    if (attr === 'href' && depth === 0 && f && inside(f) && /\.html?$/i.test(f) && fs.existsSync(f)) {
      let i = subs.findIndex((s) => s.f === f);
      if (i < 0) { subs.push({ f }); i = subs.length - 1; }
      return `href="#qa-sub-${i}"`;
    }
    return `${attr}="#" title="伺服器上的檔，網頁版看不到：${path.relative(ROOT, f || u).replace(/"/g, '')}" data-missing="1"`;
  });
  const body = (h) => (h.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, h])[1];
  let out = rewrite(fs.readFileSync(htmlFile, 'utf8'), 0);
  const parts = subs.map((s, i) => {
    const sub = rewrite(fs.readFileSync(s.f, 'utf8'), 1);
    return `<section id="qa-sub-${i}" style="border-top:3px solid #888;margin-top:40px;padding-top:12px"><p style="color:#888">${path.basename(s.f)}（原本是另一頁）</p>${body(sub)}</section>`;
  }).join('\n');
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${parts}</body>`) : out + parts;
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, ...rest] = process.argv.slice(2);
  const arg = (k) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const jid = (arg('job') || '').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0];
  const n = /^\d+$/.test(arg('n') || '') ? arg('n') : '';
  let r;
  if (cmd === 'attach') r = attachTarget(arg('p'));
  else if (!jid) r = { error: '工單 id 不對' };
  else if (cmd === 'report') {
    r = reportTarget(jid, n);
    if (r.html) r.url = pathToFileURL(r.html).href + (r.anchor ? `#${r.anchor}` : '');
    if (r.html && rest.includes('--bundle')) r.bundle = bundle(r.html);
  } else if (cmd === 'traces') r = traceTargets(jid, n);
  else r = { error: `不認得：${cmd}（report｜traces｜attach）` };
  process.stdout.write(JSON.stringify(r) + '\n');
  process.exitCode = r.error ? 1 : 0;
}
