// 更版範圍（不動 .89、GitHub）：.89 每個模組現在是哪一版、GitHub 最新到哪、中間改到哪些頁、有哪些 issue 等重測。
//   node scripts/release/scope.mjs [--json] [--module=assetsmanager,gcb]
//   node scripts/release/scope.mjs --tested    .89 現在這版測過了：下次從這裡算（只記已經更新的模組）
// 版本不靠人填（12-29）：.89 前端檔案的 Last-Modified＝打包時間，每個模組各自更新，時間不一樣。
//   起點＝上次測過的版本（state/release/tested.json）。第一次看到的模組記下 .89 現在這版當起點，之後 .89 更新了，中間那段一直在，直到 --tested。
//   終點＝.89 還沒更新：GitHub 最新（預告）；已經更新：.89 現在這版（實際裝上的，不含之後才推的 commit）。
//   來源＝AUT_SOURCE_URL（.89 是從 .81 整包複製的，12-29）：.81 現在那版才是更新後會拿到的，不是 GitHub 最新。沒設才看 GitHub。
//   repo＝模組的 app_code（2023Smartcic/<app_code>）；改到的檔 → 頁：選單 API 每一頁寫著元件資料夾（pages/IpAllotmentApply）。
// 需要 gh（scripts/cron/install_gh.sh）＋GH_TOKEN。設定：FRONTEND_ORG、FRONTEND_BRANCH（.89 用哪個分支打包）。
// 結束碼：0 成功（個別模組讀不到寫在那一列的 error）；1 選單讀不到。
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { paths } from '../lib/paths.mjs';
import { stamp } from '../lib/clock.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { pageRules } from '../lib/page_rules.mjs';
import { 讀系統選單 } from '../explore/menu_api.mjs';
import { notice } from './notice.mjs';
import { DONE, readJson, watchFile } from '../github/issue_watch.mjs';

const exec = promisify(execFile);
const lc = (s) => String(s || '').toLowerCase();
const ghApi = async (p) => JSON.parse((await exec(process.env.GH_BIN || 'gh', ['api', p], { timeout: 30000, maxBuffer: 64 << 20, windowsHide: true })).stdout);
export const testedFile = () => paths.state('release', 'tested.json');

/** 首頁 HTML → 進入點 js 的路徑 */
export const entryJs = (html) => String(html).match(/<script[^>]+src="([^"]+\.js)"/)?.[1] || '';

/** .89 上這個模組的打包時間（ISO） */
export async function deployedAt(base, code, fetchFn = fetch) {
  const b = String(base).replace(/\/+$/, '');
  const get = (u, method) => fetchFn(u, { method, signal: AbortSignal.timeout(10000) });
  const js = entryJs(await (await get(`${b}/${code}/`, 'GET')).text());
  if (!js) throw new Error('首頁找不到前端程式');
  const at = (await get(new URL(js, `${b}/${code}/`).href, 'HEAD')).headers.get('last-modified');
  if (!at) throw new Error('.89 沒有回檔案時間');
  return new Date(at).toISOString();
}

/** 改到的檔 → { 頁面: [{url,name}], 選單沒有: [頁面資料夾]（前端做了、這台選單沒開）, 共用: [檔] }。元件＝[{ url, name, 資料夾 }]；一個檔算給資料夾最深的那頁（同資料夾的頁都算） */
export function pagesOf(files, 元件) {
  const hit = new Map(), 選單沒有 = new Set(), 共用 = [];
  for (const f of files) {
    const own = 元件.filter((c) => c.資料夾 && lc(f).startsWith(`src/views/${lc(c.資料夾)}/`));
    if (!own.length) { const d = f.match(/^src\/views\/pages\/([^/]+)\//)?.[1]; if (d) 選單沒有.add(d); else 共用.push(f); continue; }
    const deep = Math.max(...own.map((c) => c.資料夾.length));
    for (const c of own.filter((x) => x.資料夾.length === deep)) hit.set(c.url, { url: c.url, name: c.name, 檔: [...(hit.get(c.url)?.檔 || []), f] });
  }
  return { 頁面: [...hit.values()], 選單沒有: [...選單沒有], 共用 };
}

/** 那個時間分支上裝的是哪個 commit：從最新沿主線（第一個父 commit）往回找。
 *  不能直接拿「那之前最後一個 commit」：可能是支線的，比較時會把兩個分支本來就不同的檔算成有改（12-29 誤列防火牆稽核啟動） */
export async function commitAt(list, t) {
  let want = '';
  for (let page = 1; page <= 10; page++) {
    const cs = await list(`per_page=100&page=${page}`), by = new Map(cs.map((c) => [c.sha, c]));
    let c = page === 1 ? cs[0] : by.get(want);
    while (c && c.commit.committer.date > t) { want = c.parents[0]?.sha; c = by.get(want); }
    if (c) return c.sha;
    if (cs.length < 100) break;
  }
  return undefined;
}
/** 上次按「這版測過了」的時間；還沒按過＝記下起點時 .89 最新的那個模組 */
export const lastTested = (t) => t.測過時間 || Object.values(t).map((x) => x.at).filter(Boolean).sort().pop() || '';
/** .89 是不是比起點新（更新過、還沒測） */
export const updated = (tested, now) => !!tested?.at && now > tested.at;
/** 起點：上次測過的（有記 commit 就用 commit），沒有就用 .89 現在的時間 */
export const startOf = (tested, now) => (tested?.sha || tested?.at ? tested : { at: now });

async function moduleRow(m, { base, source, org, branch, tested, known, api, fetchFn }) {
  const row = { 代碼: m.code, 名稱: m.name, 現在: '', 最新: '', commits: [], 頁面: [], 新頁: [], 抽測: [], 選單沒有: [], 共用: [] };
  try {
    const repo = `repos/${org}/${m.app}`;
    const at = (t) => commitAt((q) => api(`${repo}/commits?sha=${branch}&${q}`), t);
    const [now, src] = await Promise.all([deployedAt(base, m.code, fetchFn), source ? deployedAt(source, m.code, fetchFn) : api(`${repo}/commits/${branch}`)]);
    Object.assign(row, { 現在: now, ...(source ? { 最新: src, 最新sha: await at(src) } : { 最新: src.commit.committer.date, 最新sha: src.sha }) });
    const from = startOf(tested[m.code], now);
    row.起點 = from.at; row.repo = `${org}/${m.app}`;
    const sha = from.sha || await at(from.at);
    if (!sha) throw new Error('找不到起點的 commit');
    row.已更新 = updated(tested[m.code], now);
    const end = row.已更新 ? await at(now) : row.最新sha;
    Object.assign(row, { 起點sha: sha, 終點sha: end });
    const d = await api(`${repo}/compare/${sha}...${end}`);
    // testing 分支會把兩年前的舊合併也列進來（12-29 vms 列出 150 個，實際 9 個）→ 只列起點之後的；頁面看檔案差異，不受影響
    row.commits = d.commits.filter((c) => c.parents.length < 2 && c.commit.committer.date > from.at).map((c) => ({ sha: c.sha.slice(0, 8), at: c.commit.committer.date, 說明: c.commit.message.split('\n')[0] }));
    const { 頁面, 選單沒有, 共用 } = pagesOf(d.files.map((f) => f.filename), m.元件);
    Object.assign(row, { 共用, 選單沒有, 頁面: 頁面.filter((p) => known.has(lc(p.url))), 新頁: 頁面.filter((p) => !known.has(lc(p.url))) });
    // 只改到共用：挑選單上第一個列表頁看一次
    if (d.files.length && !頁面.length) { const c = m.元件.find((x) => known.get(lc(x.url)) === '列表頁' && !pageRules(x.url).skip); if (c) row.抽測 = [{ url: c.url, name: c.name }]; }
    if (d.files.length >= 300) row.注意 = '改到的檔超過 300 個，GitHub 只給前 300 個，頁面可能不完整';
  } catch (e) { row.error = String(e.stderr || e.message).trim().split('\n')[0].slice(0, 200); }
  return row;
}

function save(t) { fs.mkdirSync(path.dirname(testedFile()), { recursive: true }); fs.writeFileSync(testedFile(), JSON.stringify(t, null, 1)); }

/** 已經更新的模組記成測過；回記了哪幾個。讀不到的模組不動，下次還會列 */
export function markTested(r) {
  const done = r.模組.filter((m) => m.已更新 && !m.error && m.終點sha);
  if (done.length) save({ ...readJson(testedFile(), {}), ...Object.fromEntries(done.map((m) => [m.代碼, { at: m.現在, sha: m.終點sha }])), 測過時間: new Date().toISOString() });
  return done.map((m) => m.名稱);
}

export async function scope({ only = [], env = process.env, api = ghApi, fetchFn = fetch } = {}) {
  const base = env.TEST_BASE_URL;
  const menu = await 讀系統選單({ base, username: env.TEST_USERNAME, password: env.TEST_PASSWORD, fetchFn });
  const known = new Map(metaPages().map((p) => [lc(p.url), p.layout]));
  const covered = new Set(metaPages().map((p) => lc(p.code)));
  const mods = menu.切換.map((s) => ({ ...s, app: menu.repo[s.code], 元件: menu.元件[s.code] || [] }))
    .filter((m) => (only.length ? only.map(lc).includes(lc(m.code)) : covered.has(lc(m.code))));
  const opts = { base, source: env.AUT_SOURCE_URL || '', org: env.FRONTEND_ORG || '2023Smartcic', branch: env.FRONTEND_BRANCH || 'testing', tested: readJson(testedFile(), {}), known, api, fetchFn };
  const 模組 = await Promise.all(mods.map((m) => moduleRow(m, opts)));
  const first = 模組.filter((r) => r.起點sha && !opts.tested[r.代碼]);
  if (first.length) save({ ...opts.tested, ...Object.fromEntries(first.map((r) => [r.代碼, { at: r.現在, sha: r.起點sha }])) });
  const w = readJson(watchFile(), {});
  const 通知 = await notice(lastTested(readJson(testedFile(), {})), { env, fetchFn });
  return { 時間: new Date().toISOString(), 分支: opts.branch, 來源: opts.source ? `.${new URL(opts.source).hostname.split('.').pop()}` : 'GitHub', 通知, 網址: base.replace(/\/+$/, ''), 模組, issue: (w.items || []).filter((x) => x.board === DONE).map((x) => ({ number: x.number, 標題: x.issueTitle || x.bug?.標題 || '' })), issue更新: w.updated || '' };
}

export function 文字(r) {
  const day = (t) => (t ? stamp(new Date(t)).slice(5, 16) : '—');
  const out = [`分支 ${r.分支}`];
  for (const m of r.模組) {
    out.push(`\n${m.名稱}（${m.代碼}） .89 ${day(m.現在)} → 最新 ${day(m.最新)}${m.error ? `  ✗ ${m.error}` : `  commit ${m.commits.length}`}`);
    if (m.頁面.length) out.push(`  要測：${m.頁面.map((p) => p.name).join('、')}`);
    if (m.新頁.length) out.push(`  新頁（先探索）：${m.新頁.map((p) => `${p.name} ${p.url}`).join('、')}`);
    if (m.抽測.length) out.push(`  只改到共用，抽測：${m.抽測.map((p) => p.name).join('、')}`);
    if (m.選單沒有.length) out.push(`  改了但選單上沒有：${m.選單沒有.join('、')}`);
    if (m.共用.length) out.push(`  共用檔：${m.共用.join('、').slice(0, 200)}`);
    if (m.注意) out.push(`  ⚠ ${m.注意}`);
  }
  out.push(`\n等重測的 issue：${r.issue.map((i) => `#${i.number}`).join('、') || '沒有'}`);
  return out.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  loadEnv();
  const only = (process.argv.find((a) => a.startsWith('--module='))?.slice(9) || '').split(',').filter(Boolean);
  try { const r = await scope({ only }); if (process.argv.includes('--tested')) { const n = markTested(r); console.log(JSON.stringify(n.length ? { ok: true, 記了: n } : { ok: false, error: '沒有剛更新的模組，不用記' })); }
    else console.log(process.argv.includes('--json') ? JSON.stringify(r) : 文字(r)); } catch (e) { console.error(`[release] ${e.message}`); process.exitCode = 1; }
}
