// 「已更版」工單文件員那一步（固定步驟 1、2）：指定的頁，文件 vs 更版後畫面，用更版前畫面當對照組，只留更版造成的差異；
// 同時判斷「畫面變了但測試沒紅」要不要交總管。只讀，不改文件、不發佈。
// 2026-11-11 Hermes 自測 A4／C4／C5：文件員要自己找文件、對照組、讀探索員的比對，步驟多容易漏；改成一行。
//
// 用法（專案根目錄）：node.exe scripts/doc_update_check.mjs --page=/ipamFixed/#/fixedHistory[,…] [--job=<工單 id>] [--before=<更版前快照資料夾>]
// 讀：
//   reports/<今天>/更版比對/<頁名>_<run>.md（探索員 update_page_check.mjs 的產出）＋ state/page-snapshots/_update/<今天>/<run>/（更版後快照；11-27 起每次一份，取今天最新、有這頁的）
//   更版前快照：state/page-snapshots/<日期>/ 裡最新、有這頁的那份
//   文件：員工/文件員/docs-capture/<模組>/<頁>/_文件中心現在的版本.md（頁↔資料夾 對照從 tests/_docs-capture/**/*.spec.ts 的 { module, page, url } 或 系統知識/索引.md 找）
// 產出：
//   員工/文件員/docs-capture/<模組>/<頁>/更版比對_<今天>.md   要改哪幾段（沒有就寫「不用改」）
//   最後一行 SUMMARY: …   直接當 kanban_complete 的 summary
//   有一行 交總管: …       ＝畫面變了、但這頁沒有測試或測試沒紅 → 開卡給總管（員工/文件員.md）
// 結束碼：0 做完；1 有頁找不到文件或快照；2 參數錯
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { jobFromStdout } from './job_schema.mjs';
import { hermesBin } from './hermes_paths.mjs';
import { findUpdateReports, findUpdateSnapDirs } from './lib/update_paths.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PAGES = (arg('page') || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!PAGES.length || PAGES.some((p) => !/^\/\w+\/#\//.test(p))) {
  console.error('用法：node.exe scripts/doc_update_check.mjs --page=/<模組>/#/<頁>[,…]（例 /ipamFixed/#/fixedHistory）');
  process.exit(2);
}
if (arg('before') && !fs.existsSync(arg('before'))) {
  console.error(`--before 指定的更版前快照資料夾不存在：${arg('before')}`);
  console.log(`SUMMARY: 沒做：更版前快照資料夾 ${arg('before')} 不存在，請總管確認工單背景寫的路徑。`);
  process.exit(2);
}
const TODAY = new Date().toLocaleDateString('sv-SE');
const CAP = path.join('員工', '文件員', 'docs-capture');
const fileOf = (p) => {
  const [pathname, hash = ''] = p.split('#');
  return `${pathname.split('/').filter(Boolean)[0] || 'root'}__${hash.replace(/^\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'index'}`;
};
const walk = (d, re, out = []) => {
  for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f, re, out); else if (re.test(e.name)) out.push(f);
  }
  return out;
};

// 頁 → { mod, name }：截圖腳本裡的 { module: '…', page: '…', url: '…' }，再來是知識索引
const pageMap = {};
for (const f of walk(path.join('tests', '_docs-capture'), /\.spec\.ts$/)) {
  for (const m of fs.readFileSync(f, 'utf8').matchAll(/module:\s*'([^']+)',\s*page:\s*'([^']+)',\s*url:\s*'([^']+)'/g)) pageMap[m[3]] ??= { mod: m[1], name: m[2], spec: f };
}
{
  let app, mod;
  for (const l of fs.readFileSync(path.join('系統知識', '索引.md'), 'utf8').split(/\r?\n/)) {
    const h = l.match(/^## (.+?)（`(\w+)`）/);
    if (h) { [, mod, app] = h; continue; }
    const r = l.match(/^\| ([^|]+?) \| `(#\/[^`]*)` \|/);
    if (r && app) pageMap[`/${app}/${r[2]}`] ??= { mod, name: r[1].trim() };
  }
}

// 文件資料夾：<模組>/<頁>，或 <模組>/<任何子層>/<頁>（資產管理分子層，資料夾裡只有 <頁>_手冊.md 也算）
const walkDirs = (d, out = []) => {
  for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) if (e.isDirectory()) { out.push(path.join(d, e.name)); walkDirs(path.join(d, e.name), out); }
  return out;
};
const docDirOf = (info) => {
  const direct = path.join(CAP, info.mod, info.name);
  if (fs.existsSync(direct)) return direct;
  const found = walkDirs(path.join(CAP, info.mod)).find((d) => path.basename(d) === info.name);
  if (found) return found;
  // 文件員還沒為這頁開過工作資料夾（例：資產組態與風險 › 機關總覽管理，11-20），但文件中心有文件 → 照 文件中心_Markdown文件 的路徑開一個，抓文件中心版本來比
  const md = walk(path.join('文件中心_Markdown文件', info.mod), /\.md$/).find((f) => path.basename(f, '.md') === info.name);
  if (!md) return null;
  const d = path.join(CAP, path.relative('文件中心_Markdown文件', md).replace(/\.md$/, ''));
  fs.mkdirSync(d, { recursive: true });
  return d;
};
// 比對前先上 .89 文件中心抓這頁現在的內容（只讀；跟發佈前 --fetch 同一支）。11-12 自測S22：資產管理從沒抓過，27 頁全部「找不到文件」
// 抓不到（文件中心沒這頁、登入過期）就用本機上次抓的；--no-fetch 跳過
const fetchDoc = (dir) => {
  if (process.argv.includes('--no-fetch')) return '沒抓（--no-fetch）';
  const docPath = path.relative(CAP, dir).split(path.sep).join('/');
  // 登入：tests/_docs-capture/.auth/state.json 是人手動登入存的、會過期（10-30 那份 11-12 已失效）；預設改用每輪測試自動登入存的 .89 管理員狀態
  const auth = process.env.DOC_AUTH || (fs.existsSync('playwright/.auth/agents-admin.json') ? 'playwright/.auth/agents-admin.json' : undefined);
  const r = spawnSync(process.execPath, ['scripts/_publish_doc.mjs', `--page=${docPath}`, '--fetch'], { windowsHide: true, encoding: 'utf8', timeout: 120_000, env: { ...process.env, ...(auth ? { DOC_AUTH: auth } : {}) } });
  return r.status === 0 ? '' : `文件中心抓不到「${docPath}」：${`${r.stderr || ''}${r.stdout || ''}`.trim().split('\n').filter((l) => /Error|找不到/.test(l)).at(0)?.trim() || `結束碼 ${r.status}`}`;
};
const snapDirs = fs.readdirSync(path.join('state', 'page-snapshots')).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort().reverse();
// 更版後快照：今天 _update/<日期>/<run>/ 裡最新、有這頁的那份（11-27 起每次一份；舊的 _update/<日期>/ 也認）
const newSnapOf = (p) => findUpdateSnapDirs('.', TODAY, fileOf(p) + '.yaml')[0];

const docCheck = (doc, page, snap) => {
  const r = spawnSync(process.execPath, ['scripts/doc_check.mjs', `--doc=${doc}`, `--page=${page}`, `--snap=${snap}`], { windowsHide: true, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const list = (mark) => [...(out.match(new RegExp(`^${mark}.*?：(.*)$`, 'm'))?.[1] ?? '').matchAll(/「([^」]+)」/g)].map((m) => m[1]);
  return { out: out.trim(), gone: list('✗'), extra: list('＋'), imgOk: /圖片：都找得到/.test(out) };
};

// 覆蓋這頁的測試（業務流程 _api／_flow、探索即測試以外的）：測試檔裡出現網址或頁面物件類別名
const testsCovering = (page, pomName) => {
  const hash = page.split('#')[1];
  const files = walk(path.join('tests', '_agents_trial'), /\.spec\.ts$/);
  return files.filter((f) => { const s = fs.readFileSync(f, 'utf8'); return s.includes(hash) || (pomName && s.includes(pomName)); });
};
const pomNameOf = (page) => {
  for (const f of fs.readdirSync(path.join('pom', 'models')).filter((x) => x.endsWith('.json'))) {
    try { const m = JSON.parse(fs.readFileSync(path.join('pom', 'models', f), 'utf8')); if (m.page === page) return m.name; } catch {}
  }
  return null;
};

const summary = [];
const toChief = [];
// 畫面變了的頁有測試覆蓋：路徑寫進工單背景，派工對照表「指定測試路徑」直接走固定流程重跑，不用等總管＋業務流程員（11-18 使用者）
const chiefTests = new Set();
let failed = 0;
for (const p of PAGES) {
  const info = pageMap[p];
  const dir = info && docDirOf(info);
  const doc = dir && path.join(dir, '_文件中心現在的版本.md');
  const label = info ? `${info.mod} › ${info.name}` : p;
  const fetchErr = dir ? fetchDoc(dir) : '';
  if (fetchErr) console.log(`⚠️ ${label}：${fetchErr}${fs.existsSync(doc) ? '，改用本機上次抓的版本' : ''}`);
  if (!doc || !fs.existsSync(doc)) { const why = dir ? fetchErr : info ? '文件中心_Markdown文件 沒有這頁的文件' : '截圖腳本、索引都沒有這個網址'; // 文件中心本來就沒有這頁（索引、截圖腳本都沒有）＝沒有文件可比，照實寫、不算失敗；抓文件出錯才算失敗（11-20 機關總覽管理整張工單因此被標失敗）
    if (dir && fetchErr) { console.log(`❌ ${label}：找不到文件（${why}）`); summary.push(`${label}：找不到文件（${why}）`); failed++; continue; }
    console.log(`－ ${label}：文件中心沒有這頁的文件，略過（${why}）`); summary.push(`${label}：文件中心沒有這頁的文件，沒比（不算失敗）`); continue; }
  // --before=<資料夾>：指定更版前快照（跟探索員 update_page_check 用同一份）
  const oldSnap = (arg('before') ? [arg('before')] : snapDirs.map((d) => path.join('state', 'page-snapshots', d))).find((d) => fs.existsSync(path.join(d, fileOf(p) + '.yaml')));
  const NEW_SNAP = newSnapOf(p);
  if (!NEW_SNAP) { console.log(`❌ ${label}：沒有更版後快照，先等探索員跑 update_page_check.mjs`); summary.push(`${label}：沒有更版後快照`); failed++; continue; }
  const now = docCheck(doc, p, NEW_SNAP);
  const before = oldSnap ? docCheck(doc, p, oldSnap) : { gone: [], extra: [] };
  const goneByUpdate = now.gone.filter((x) => !before.gone.includes(x));
  const extraByUpdate = now.extra.filter((x) => !before.extra.includes(x));
  const goneOld = now.gone.filter((x) => before.gone.includes(x));

  // 探索員的比對：畫面有沒有變
  const pomName = pomNameOf(p);
  // 探索員報告：更版比對/<頁>_<run>.md（11-27 起每次一份）；有工單 id 先找這張單的，沒有才拿今天最新的
  const expRpt = pomName && ((arg('job') && findUpdateReports('.', TODAY, pomName, arg('job'))[0]) || findUpdateReports('.', TODAY, pomName)[0]);
  const expTxt = expRpt && fs.existsSync(expRpt) ? fs.readFileSync(expRpt, 'utf8') : '';
  const screenChanged = /^- (不見了|多出來|.*改成(不)?必填|⚠️|篩選|頁籤|列按鈕|視窗|列表 API)/m.test(expTxt);
  const covering = testsCovering(p, pomName);

  const L = [`# 更版比對（文件）：${label}`, '', `產生：${new Date().toLocaleString('sv-SE')}${arg('job') ? `　工單：${arg('job')}` : ''}`, '',
    `- 文件：\`${doc}\``, `- 更版後畫面：\`${NEW_SNAP}\`；對照組（更版前）：\`${oldSnap || '沒有'}\``,
    `- 探索員比對：${expTxt ? `\`${expRpt}\`（畫面${screenChanged ? '有變化' : '沒有變化'}）` : '沒找到（探索員還沒跑 update_page_check.mjs？）'}`, '',
    '## 文件要改的（更版造成）', ''];
  if (!goneByUpdate.length && !extraByUpdate.length) L.push('- 不用改：文件跟畫面的差異，更版前就有，不是這次更版造成');
  if (goneByUpdate.length) L.push(`- 文件寫了、畫面上不見了：${goneByUpdate.map((x) => `「${x}」`).join('')} → 草稿刪掉或改名`);
  if (extraByUpdate.length) L.push(`- 畫面上新出現、文件沒寫：${extraByUpdate.map((x) => `「${x}」`).join('')} → 草稿補上（重拍截圖）`);
  if (!now.imgOk) L.push('- 文件裡有圖片找不到 → 重拍');
  L.push('', '## 更版前就對不上的（不是這次的事，不用改）', '', goneOld.length ? `- ${goneOld.map((x) => `「${x}」`).join('')}（多半是章節名，不是畫面元素）` : '- 無');
  L.push('', '## 測試覆蓋', '', covering.length ? covering.map((f) => `- \`${f.replace(/\\/g, '/')}\``).join('\n') : '- 沒有業務流程測試碰這頁');
  const needDraft = goneByUpdate.length || extraByUpdate.length || !now.imgOk;
  if (screenChanged) {
    const why = covering.length ? `畫面變了（見 ${expRpt.replace(/\\/g, '/')}），請確認這輪 ${covering.length} 支測試有沒有跑到變的地方` : '畫面變了，但沒有任何業務流程測試碰這頁';
    toChief.push(`${label}：${why}`);
    for (const t of covering) chiefTests.add(t.replace(/\\/g, '/'));
    L.push('', `## 交總管`, '', `- ${why}`);
  }
  L.push('', '## 下一步', '', needDraft ? '- 照員工/文件員.md 固定步驟 3～8：拍圖、寫草稿（只改上面列的）、doc_check 自我檢查、開問題卡「可以發佈嗎」。**不發佈**' : '- 不用寫草稿；這頁結束');
  const out = path.join(dir, `更版比對_${TODAY}.md`);
  fs.writeFileSync(out, L.join('\n') + '\n', 'utf8');
  console.log(`📄 ${out}`);
  summary.push(`${label}：${needDraft ? `要改（不見了 ${goneByUpdate.length}、新出現 ${extraByUpdate.length}）` : '文件不用改'}${screenChanged ? '；畫面有變化' : '；畫面沒變化'}（${out.replace(/\\/g, '/')}）`);
}
// 交總管：直接開一張 Notion 工單（notion_watch 會叫醒總管派工），不靠模型記得開卡。同一天同一頁只開一次。
let chiefJob = '';
if (toChief.length) {
  for (const t of toChief) console.log(`交總管: ${t}`);
  const seenF = path.join('state', 'doc_update_chief.json');
  let seen = {};
  try { seen = JSON.parse(fs.readFileSync(seenF, 'utf8')); } catch {}
  const key = `${TODAY} ${PAGES.join(',')}`;
  // 同一張工單已經有業務流程員的卡（已更版工單：探索員 →（業務流程員＋文件員））＝測試影響已經有人評估，不另開工單交總管（11-11 自測S6：重工）
  const HERMES = hermesBin();
  const jobId = (arg('job') || '').replace(/-/g, '');
  let flowCard = '';
  if (jobId) {
    try { flowCard = JSON.parse(spawnSync(HERMES, ['kanban', 'list', '--json'], { windowsHide: true, encoding: 'utf8' }).stdout).find((c) => c.assignee === 'qaflow' && (c.body || '').replace(/-/g, '').includes(jobId))?.id || ''; } catch { /* 看板讀不到就照舊開 */ }
  }
  if (flowCard) chiefJob = `沒開（同一張工單的業務流程員 ${flowCard} 已在評估測試影響）`;
  else if (seen[key]) chiefJob = seen[key];
  else if (process.argv.includes('--no-job')) chiefJob = '（--no-job，沒開）';
  else {
    const mods = [...new Set(PAGES.map((p) => pageMap[p]?.mod).filter(Boolean))].join(',');
    const r = spawnSync(process.execPath, ['scripts/job.mjs', 'open', `--title=畫面變了但測試沒紅：${toChief.map((t) => t.split('：')[0]).join('、')}`, '--kind=其他',
      ...(mods ? [`--module=${mods}`] : []), '--by=文件員', '--json',
      // 背景不能出現「更版」：對照表「指定測試路徑」會排除含「更版」的工單
      `--background=${chiefTests.size ? `重跑覆蓋這頁的測試：${[...chiefTests].join(' ')}
` : ''}文件員比對發現${arg('job') ? `（來源工單 ${arg('job')}）` : ''}：${toChief.join('；')}。${chiefTests.size ? '測試紅了照固定流程分類；全綠但畫面變的地方沒測到，再補測試。' : '請總管判斷要不要派業務流程員補測試。'}`], { windowsHide: true, encoding: 'utf8' });
    try { chiefJob = r.status ? null : jobFromStdout(r.stdout).url; } catch { chiefJob = null; }
    if (!chiefJob) chiefJob = `開工單失敗：${(r.stderr || r.stdout || '').trim().split('\n').at(-1)}`;
    if (r.status === 0) { seen[key] = chiefJob; fs.writeFileSync(seenF, JSON.stringify(seen, null, 2), 'utf8'); }
  }
  console.log(`交總管工單: ${chiefJob}`);
}
console.log(`SUMMARY: 文件更版比對 ${PAGES.length} 頁（只讀、沒發佈）。${summary.join('｜')}${toChief.length ? `。畫面變了要確認測試覆蓋 ${toChief.length} 頁，交總管：${chiefJob}` : ''}`);
process.exit(failed ? 1 : 0);
