// 辦公室畫面本機預覽：改 hermes/plugins/qa-map/ui.js 後，自己先看畫面再交件（11-25 使用者：不要讓我一直來回測）。
// Hermes 要登入、Claude Code 不能自己開 Hermes 程式（CLAUDE.md），所以用同一份 ui.js 掛在 React 上，
// ctx.rest 換成直接跑本機腳本拿真資料（/todo、/todo-bug-detail 走 todo_actions.mjs）；其他 API 回「預覽沒有」。
//
//   node scripts/office/preview_office.mjs --click="待發 issue" --click="展開詳細" --out=<截圖.png>
//     --click 依序點含這段文字的元素（可多個）；--out 截圖存檔（預設 state/preview_office.png）
//   --real：改開真的 Hermes 網頁版辦公室（HermesDashboard 排程，http://127.0.0.1:9119/qa-map；跟桌面版同一份 ui.js、plugin_api.py）。
//     資料、按鈕全是真的（按「AI 分析」會真的叫 AI）；改了 plugin_api.py 要先重開 HermesDashboard 排程才載入新版。
// 結束碼：0 成功；1 頁面出錯（console error／點不到）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { ROOT, paths } from '../lib/paths.mjs';

const args = process.argv.slice(2);
const clicks = args.filter((a) => a.startsWith('--click=')).map((a) => a.slice(8));
const real = args.includes('--real');
// PREVIEW_ROOT=<主工作目錄>：資料腳本（工單、待處理、選單）改到那裡跑、讀那裡的 state/（git worktree 裡沒有真資料時用；只讀）
const DATA = process.env.PREVIEW_ROOT ? path.resolve(process.env.PREVIEW_ROOT) : ROOT;
const out = args.find((a) => a.startsWith('--out='))?.slice(6) || paths.state('preview_office.png');

// PREVIEW_CONTAINER=<容器名>：資料腳本改到 Hermes 容器裡跑（/opt/data/qa），看到的就是容器辦公室的真資料（看板、待處理）
const CT = process.env.PREVIEW_CONTAINER;
const node = (script, args, o) => CT
  ? execFileSync('docker', ['exec', '-w', '/opt/data/qa', CT, 'node', script, ...args], { ...o, cwd: undefined, env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
  : execFileSync(process.execPath, [path.join(DATA, script), ...args], o);
const run = (a) => { try { return JSON.parse(node('scripts/jobs/todo_actions.mjs', [...a], { cwd: DATA, encoding: 'utf8', maxBuffer: 1 << 26 })); } catch (e) { return { ok: false, error: String(e.message).split('\n')[0] }; } };
const rest = (p) => {
  const u = new URL(p, 'http://x');
  if (u.pathname === '/todo' && process.env.PREVIEW_TODO) return JSON.parse(fs.readFileSync(process.env.PREVIEW_TODO, 'utf8')); // PREVIEW_TODO=<檔>：待處理、issue 回這份
  if (u.pathname === '/todo') return run(['list']);
  if (u.pathname === '/todo-bug-detail') return run(['bug', `--id=${u.searchParams.get('id')}`]);
  // 儀表板、這輪的問題（11-27 拿掉 5180）：同一支 dashboard_data.mjs；/dashboard 只給畫面用到的 health（其他欄位 plugin_api 才組）
  const data = (a) => { try { return JSON.parse(node('scripts/office/dashboard_data.mjs', [...a], { cwd: DATA, encoding: 'utf8', maxBuffer: 1 << 26 })); } catch (e) { return { error: String(e.message).split('\n')[0] }; } };
  if (u.pathname === '/round') return data(['round', ...(u.searchParams.get('id') ? [`--id=${u.searchParams.get('id')}`] : [])]);
  if (u.pathname === '/dashboard') {
    const d = data(['dashboard']), m = d.map || {}, k = d.known || {};
    return { health: { round: m.round, prev: m.prev, trend: [...(m.rounds || []).filter((r) => r.scope === m.round?.scope)].reverse().slice(-10),
      byGroup: Object.fromEntries(['human', 'auto', 'skip'].map((g) => [g, (m.items || []).filter((x) => x.group === g).length])),
      modules: k.modules || [], known: (k.list || []).slice(0, 80), knownDate: k.lastDate, error: m.error || k.error }, todo: {}, staff: [], env: d.env || {} };
  }
  // 開始測試頁的選單（模組、頁面、流程、已有測試）
  if (u.pathname === '/nav-status' || u.pathname === '/nav-refresh') { try { return JSON.parse(node('scripts/office/office.mjs', [u.pathname.slice(1)], { cwd: DATA, encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  if (u.pathname === '/catalog') { try { return { modules: JSON.parse(node('scripts/flow/catalog.mjs', [], { cwd: DATA, encoding: 'utf8', maxBuffer: 1 << 26 })) }; } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  // 工單每條失敗（11-26）：同一支 fail_items.mjs 讀真的流程紀錄
  // PREVIEW_ANALYZABLE=1：把舊單當成新主線跑的，看「AI 分析」按鈕長怎樣（只影響預覽）
  // PREVIEW_ITEMS=<檔>：/flow-items 回這份（假的失敗清單，看各種 kind 的標籤）
  if (u.pathname === '/flow-items' && process.env.PREVIEW_ITEMS) return JSON.parse(fs.readFileSync(process.env.PREVIEW_ITEMS, 'utf8'));
  if (u.pathname === '/flow-items' && process.env.PREVIEW_ANALYZABLE) { const r = rest(`/flow-items-real${u.search}`); return { ...r, analyzable: true }; }
  if (u.pathname === '/flow-items' || u.pathname === '/flow-items-real') { try { return JSON.parse(node('scripts/flow/fail_items.mjs', [`--job=${u.searchParams.get('id')}`], { cwd: DATA, encoding: 'utf8' }).trim().split('\n').at(-1)); } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  if (u.pathname === '/ai-models') { try { return JSON.parse(node('scripts/flow/ai_models.mjs', [], { cwd: DATA, encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  if (u.pathname === '/ai-uses') { try { return JSON.parse(node('scripts/flow/ai_models.mjs', ['--uses', ...[...u.searchParams].map(([k, v]) => `--${k}=${v}`)], { cwd: DATA, encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  if (u.pathname === '/flow-again') { try { return JSON.parse(node('scripts/flow/start.mjs', [`--job=${u.searchParams.get('id')}`, '--show-again'], { cwd: DATA, encoding: 'utf8' }).trim().split('\n').pop()); } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  // 「是缺陷／不是缺陷」（12-29）：開單選項讀真的；PREVIEW_DECIDE=1 才真的寫（容器設的那張 Notion 缺陷表、那張工單），trace 不上傳 GitHub
  if (u.pathname === '/flow-decide-options' || (u.pathname === '/flow-decide' && process.env.PREVIEW_DECIDE)) {
    const a = ['scripts/flow/decide_fail.mjs', ...[...u.searchParams].map(([k, v]) => `--${k === 'id' ? 'job' : k}=${v}`), ...(u.pathname === '/flow-decide' ? [] : ['--options'])];
    const r = CT ? spawnSync('docker', ['exec', '-e', 'TRACE_STORE=off', '-w', '/opt/data/qa', CT, 'node', ...a], { encoding: 'utf8' }) : spawnSync(process.execPath, a, { cwd: DATA, encoding: 'utf8', env: { ...process.env, TRACE_STORE: 'off' } });
    return JSON.parse(String(r.stdout).trim().split('\n').at(-1) || '{"error":"沒有輸出"}');
  }
  // 工單清單：PREVIEW_JOBS 指到一份 /recent-jobs 格式的 JSON（真工單＋要看的結果文字）；沒給就照舊「預覽沒有」
  if (u.pathname === '/recent-jobs' && process.env.PREVIEW_JOBS) return JSON.parse(fs.readFileSync(process.env.PREVIEW_JOBS, 'utf8'));
  // PREVIEW_PROGRESS／PREVIEW_OFFICE：指到 /jobs-progress、/office 格式的 JSON（假的執行中工單、員工在做第幾步）；沒給就照舊「預覽沒有」
  if (u.pathname === '/jobs-progress' && process.env.PREVIEW_PROGRESS) return JSON.parse(fs.readFileSync(process.env.PREVIEW_PROGRESS, 'utf8'));
  if (u.pathname === '/office' && process.env.PREVIEW_OFFICE) return JSON.parse(fs.readFileSync(process.env.PREVIEW_OFFICE, 'utf8'));
  // PREVIEW_READY=<檔>：開跑前檢查（/ready）回這份（看「現在還不能開始」的擋窗，12-15）
  if (u.pathname === '/ready' && process.env.PREVIEW_READY) return JSON.parse(fs.readFileSync(process.env.PREVIEW_READY, 'utf8'));
  // PREVIEW_ASK=1：寫測試要先問你的彈窗（11-27），AI 回覆用假的「談出結論」，不叫真的 AI；送出答案也只回假的（不寫 Notion）
  if (process.env.PREVIEW_ASK && u.pathname === '/write-chat') return { id: 'preview' };
  if (process.env.PREVIEW_ASK && u.pathname === '/write-chat-result') return { reply: '規格沒寫，照你說的：新帳號登入後左側選單只有「首頁」「個人設定」。沒問題就按「送出結論」或回「好」', ready: true, 結論: '新帳號登入後左側選單只有「首頁」「個人設定」兩項，其他選單都看不到' };
  if (process.env.PREVIEW_ASK && u.pathname === '/todo-answer') return { ok: true, id: u.searchParams.get('id'), rerun: 'x' };
  // Hermes 更新擋窗：同一支判斷；要看擋窗就設 FLOW_HERMES_HOME 指到放了 installs/x/source-completion-pending 的假資料夾
  if (u.pathname === '/hermes-update') { try { return JSON.parse(node('scripts/flow/hermes_update.mjs', [], { cwd: DATA, encoding: 'utf8' })); } catch (e) { return { error: String(e.message).split('\n')[0] }; } }
  // PREVIEW_OPEN=1：開單（/job-open）回假的「已開單」，等 3 秒（真的約 10～15 秒）看「開單中」「已開單：<標題>」；不開真的工單
  if (process.env.PREVIEW_OPEN && u.pathname === '/job-open') {
    const q = Object.fromEntries(u.searchParams);
    console.log('開單 API（假的）', decodeURIComponent(u.search));
    const mods = String(q.modules || q.module || '').split('|').filter(Boolean);
    const title = (m) => `${{ test: '測試', filter: '篩選', doccheck: '比對文件', retest: '業務流程', failed: '重跑失敗' }[q.type] || q.type}：${m || q.flow || q.job || ''}`;
    const jobs = (mods.length ? mods : ['']).map((m, i) => ({ id: `preview-${i}`, title: title(m), started: '已開始' }));
    return new Promise((r) => setTimeout(() => r(jobs.length > 1 ? { jobs } : { ...jobs[0], query: q }), 3000));
  }
  if (u.pathname === '/flow-shot') { try { return JSON.parse(node('scripts/flow/fail_shot.mjs', [`--job=${u.searchParams.get('id')}`, `--n=${u.searchParams.get('n')}`], { cwd: DATA, encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').pop()); } catch (e) { return { ok: false, error: String(e.message).split('\n')[0] }; } }
  // 更版頁：版本表、issue 結果讀真的；「叫 AI 看」不開
  const n = `--t=${u.searchParams.get('t')}`;
  const rel = { '/release-scope': ['scope.mjs', ['--json']], '/issue-looks': ['looks.mjs', ['list']], '/issue-look-shots': ['looks.mjs', ['shots', n]] }[u.pathname];
  if (rel) { try { return JSON.parse(node(`scripts/release/${rel[0]}`, rel[1], { cwd: DATA, encoding: 'utf8', maxBuffer: 1 << 26 })); } catch (e) { return { ok: false, error: String(e.message).split('\n')[0] }; } }
  return { ok: false, error: '預覽沒有這支 API' };
};

// PREVIEW_UI=<檔>：改看另一份 ui.js（例：git show HEAD:… 存出來的舊版，拍修正前的截圖）
const ui = fs.readFileSync(process.env.PREVIEW_UI || path.join(ROOT, 'hermes', 'plugins', 'qa-map', 'ui.js'), 'utf8');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
:root{--ui-bg-elevated:#2a3036;--ui-text-primary:#e8e8e8;--ui-text-secondary:#a9b0b5;--ui-text-tertiary:#7c848a;--ui-stroke-tertiary:rgba(255,255,255,.08);--ui-yellow:#f2c879;--ui-blue:#7fb3e0;--ui-green:#8fd19e}
body{margin:0;background:#1b1f23;color:var(--ui-text-primary);font-family:system-ui,"Microsoft JhengHei",sans-serif}</style>
<script src="https://unpkg.com/react@18.3.1/umd/react.production.min.js"></script>
<script src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js"></script></head><body><div id="root"></div><script>
const { useState, useEffect, useRef } = React;
const jsx = (t, p, k) => React.createElement(t, k === undefined ? p : { ...p, key: k });
const jsxs = jsx;
function useQuery({ queryKey, queryFn, enabled = true }) {
  const [s, set] = useState({ data: undefined, error: null });
  const go = () => Promise.resolve(queryFn()).then((data) => set({ data, error: null }), (error) => set({ data: undefined, error }));
  useEffect(() => { if (enabled) go(); }, [JSON.stringify(queryKey), enabled]);
  return { ...s, refetch: go, isLoading: s.data === undefined && !s.error };
}
const Button = (p) => jsx('button', p);
${ui}
const { MainPage } = makeQaMapUI({ jsx, jsxs, useState, useEffect, useRef, useQuery, Button, openStaffChat: () => {}, navigate: () => {} });
const ctx = { rest: (p) => window.__rest(p), os: { openExternal: (u) => console.log('openExternal', u) } };
ReactDOM.createRoot(document.getElementById('root')).render(jsx(MainPage, { ctx }));
</script></body></html>`;

const b = await chromium.launch();
// 真的辦公室在頁內捲動、fullPage 拍不到下面：--h=<高度> 把視窗拉高
const p = await b.newPage({ viewport: { width: 1500, height: Number(args.find((a) => a.startsWith('--h='))?.slice(4)) || 1000 } });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
if (real) {
  // 按鈕打的 API 回了什麼印出來（看「按了有沒有反應」）
  p.on('response', async (r) => { if (/\/api\/plugins\/qa-map\/(flow-(trace|report|analyze)|job-open|bug-trace)/.test(r.url())) console.log('API', decodeURI(r.url().replace(/^.*qa-map/, '')), (await r.text().catch(() => '')).slice(0, 300)); });
  await p.goto('http://127.0.0.1:9119/qa-map', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(8000);
} else {
  await p.exposeFunction('__rest', (x) => rest(x));
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
}
let bad = false;
for (const c of clicks) {
  // --click="選:<文字>"：下拉選單選第一個含這段文字的選項
  if (c.startsWith('選:')) {
    const sel = p.locator('select').filter({ has: p.locator('option', { hasText: c.slice(2) }) }).first();
    if (!(await sel.count())) { console.log(`選不到「${c.slice(2)}」`); bad = true; break; }
    const v = await sel.locator('option', { hasText: c.slice(2) }).first().getAttribute('value');
    await sel.selectOption(v);
    await p.waitForTimeout(1500);
    console.log(`選了「${c.slice(2)}」`);
    continue;
  }
  // --click="等:<毫秒>"：只等，不點（看按鈕按下去「處理中」→ 結果的變化）
  if (c.startsWith('等:')) { await p.waitForTimeout(Number(c.slice(2)) || 1000); console.log(`等了 ${c.slice(2)} ms`); continue; }
  // --click="打:<placeholder>=<文字>"：在這個 placeholder 的輸入框打字；--click="標題:<title>"：點沒有文字的按鈕（例：眼睛）
  if (c.startsWith('打:')) {
    const [ph, ...v] = c.slice(2).split('=');
    const inp = p.getByPlaceholder(ph).last();
    if (!(await inp.count())) { console.log(`找不到輸入框「${ph}」`); bad = true; break; }
    await inp.fill(v.join('='));
    console.log(`打了「${ph}」`);
    continue;
  }
  // --click="首:<文字>"：點第一個（預設點最後一個）
  const el = c.startsWith('標題:') ? p.getByTitle(c.slice(3)).last() : c.startsWith('首:') ? p.getByText(c.slice(2), { exact: false }).first() : p.getByText(c, { exact: false }).last();
  // 真的辦公室資料是背景讀、慢：等它出現（最多 60 秒）
  if (real) await el.waitFor({ timeout: 60000 }).catch(() => {});
  if (!(await el.count())) { console.log(`點不到「${c}」`); bad = true; break; }
  await el.click();
  await p.waitForTimeout(2500);
  console.log(`點了「${c}」`);
}
if (real) await p.waitForTimeout(15000); // 開 trace／報告的 API 會慢幾秒才回
fs.mkdirSync(path.dirname(out), { recursive: true });
await p.screenshot({ path: out, fullPage: true });
console.log(`截圖：${out}`);
if (errs.length) { console.log('頁面錯誤：\n' + errs.slice(0, 5).join('\n')); bad = true; }
await b.close();
process.exit(bad ? 1 : 0);
