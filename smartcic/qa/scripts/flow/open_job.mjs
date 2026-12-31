// 辦公室「交辦工作」：照類型組出派工對照表認得的工單文字，開 Notion 工單並馬上開始（11-13 使用者：按鈕太少、要好操作）。
// 開之前先用 matchJob 確認會配到預期的規則；配不到就不開（不要開出總管看不懂的單）。
//
//   node scripts/flow/open_job.mjs --type=retest  --module=資產管理 --feature=網段
//   node scripts/flow/open_job.mjs --type=update  --module=資產管理 --page=機房地點管理
//   node scripts/flow/open_job.mjs --type=explore --module=資產管理 --page=機房地點管理
//   node scripts/flow/open_job.mjs --type=failed  --job=<工單 id>                   （只重跑那張工單失敗的測試檔）
//   node scripts/flow/open_job.mjs --type=test    --modules=資產管理|弱點管理 [--pages=IP配發申請|弱點清單] [--reset]
//   node scripts/flow/open_job.mjs --type=filter  --modules=資產管理 [--pages=IP配發申請]   （篩選測試，只讀 API）
//   node scripts/flow/open_job.mjs --type=issue [--bug=<缺陷頁 id> --issue=<號碼> --name=<缺陷標題>]          （Issue 追蹤：更版重新比對／再測一次）
//   加 --dry：只印會開什麼，不開；--from=對話：qa AI 在對話裡替人開的（skills/open-job），工單派工者記「對話（qa AI）」
// test（辦公室「開始測試」，11-13 使用者：只測特定模組、選要測哪幾頁）：每個模組開一張。
//   有選這模組的頁 → 交總管、背景列頁面與網址（總管派探索員只測那幾頁）；
//   沒選頁＝整個模組 → 探索這個模組能探索的全部頁（12-17 使用者：探索測試選整個模組只探索，不跑業務流程；跑一輪已拆掉）。--reset 留著相容，沒作用。
//   全部先配規則，有一張配不到預期就一張都不開。
//   node scripts/flow/open_job.mjs --type=doccheck --modules=資產管理|弱點管理 [--pages=…]
// doccheck（辦公室「比對文件」）：一頁一張「比對文件：<模組> › <頁>」（只收一個模組＋一頁，11-24）→ 固定流程 doc_compare.mjs。
// 輸出一行 JSON：{ ok, id, title, rule, started }（test：{ ok, jobs: [...] }）；結束碼 0 成功、2 參數不對或配不到規則、1 開單失敗。
import { loadEnv } from '../lib/env.mjs';
import { DEFAULT as DEFAULT_MODEL, MODEL_RE, nameOf } from './ai_models.mjs';
import { flowDir } from './flow_dir.mjs';
import { pomModels } from '../lib/pom_models.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { writeMeta, writeStatus } from './local_status.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalog, hasCodeTitle } from './catalog.mjs';
import { matchJob } from '../jobs/dispatch_table.mjs';
import { 模組代碼表 } from '../lib/modules.mjs';
import { jobFromStdout } from '../jobs/job_schema.mjs';
import { saveAgain, startFlow } from './start.mjs';
import { acceptsJobs, headless, NOT_ACCEPTING } from '../lib/host_role.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { findTest } from '../lib/test_path.mjs';
import { pageRef } from '../lib/page_ref.mjs';


/** 回 { title, background, module, expect }；expect＝預期配到的規則（null＝配不到、等人決定，例：探索） */
const runOf = (job) => {
  const f = path.join(flowDir(), `${String(job || '').replace(/-/g, '')}_run.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};
// 原工單的模組、背景（重跑失敗要照抄「模組代碼／篩選頁／看畫面／只跑」，11-27 P18）：本機 meta 拿模組，Notion 拿背景
const originOf = (job) => {
  const id = String(job || '').replace(/-/g, '');
  let module = '';
  try { module = JSON.parse(fs.readFileSync(path.join(flowDir(), `${id}.meta.json`), 'utf8')).module || ''; } catch {}
  const r = spawnSync(process.execPath, ['scripts/jobs/job.mjs', 'show', `--id=${id}`, '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  let j = null;
  try { j = r.status ? null : JSON.parse(r.stdout); } catch {}
  return j ? { module: (j.模組 || [])[0] || module, background: j.背景 || '' } : { module, background: null };
};
// 重跑失敗要帶過去的背景行（版本不帶：檔案已經挑好了）；不篩標題跟著只跑帶（11-27：不然沒代碼標題的失敗檔被 grep 整支濾掉）
const CARRY = [/^模組代碼[：:].*/m, /^篩選頁[：:].*/m, /^看畫面[：:]\s*是.*/m, /^只跑[：:].*/m, /^不篩標題[：:].*/m];
export function build(o, { cat = catalog(), report = runOf, root = ROOT, origin = originOf } = {}) {
  const mod = cat.find((m) => m.module === o.module);
  const pageOf = (name) => mod?.pages.find((p) => p.name === name);
  const short = (m) => (m.startsWith('IPAM') ? 'IPAM' : m);
  if (o.type === 'retest' && o.flow) {
    // 業務流程（11-17）：選流程名稱，跑測試檔頭寫了這條流程的 API 版／畫面版；路徑寫進背景，派工走「指定測試路徑」
    if (!mod?.retest) throw new Error(`${o.module} 還沒有業務流程測試`);
    // 全部（11-25 使用者）：這個模組所有流程的測試檔合成一張單（去重）
    if (o.flow === '全部') {
      const fls = mod.flows || [];
      const paths = [...new Set(fls.flatMap((x) => [...(o.kind === 'flow' ? [] : x.api), ...(o.kind === 'api' ? [] : x.flow)]))];
      const kindText = o.kind === 'api' ? 'API 版' : o.kind === 'flow' ? '畫面版' : 'API＋畫面版';
      if (!paths.length) throw new Error(`${o.module} 沒有${kindText}的業務流程測試`);
      const background = [`測試：${paths.join(' ')}`, o.headed && o.kind !== 'api' ? '看畫面：是' : ''].filter(Boolean).join('\n');
      return { title: `業務流程：${short(o.module)}全部 ${fls.length} 條（${kindText}）`, background, module: o.module, expect: '指定測試路徑' };
    }
    const fl = (mod.flows || []).find((x) => x.name === o.flow);
    if (!fl) throw new Error(`找不到流程「${o.flow}」`);
    const paths = [...(o.kind === 'flow' ? [] : fl.api), ...(o.kind === 'api' ? [] : fl.flow)];
    const kindText = o.kind === 'api' ? 'API 版' : o.kind === 'flow' ? '畫面版' : 'API＋畫面版';
    if (!paths.length) throw new Error(`「${o.flow}」沒有${kindText}的測試`);
    // 一個測試檔常放好幾條流程（例：F33-F35_設定類）→ 只跑這條（11-20 使用者：測 F33 卻跑到 F34、F35 的頁）。
    // 11-27 契約甲：每支檔各自判斷（以前要每支都有代碼標題，API 檔沒有 → 選 F02 整檔 7 條全跑）：
    //   有代碼標題 → 照「只跑」篩；「檔:行」→ 行號已限定；都不是 → 整檔跑。後兩種寫進「不篩標題」，retest 用檔名放行（不然被 grep 濾掉）
    const base = (p) => p.replace(/:\d+$/, '');
    const src = (p) => { try { return fs.readFileSync(path.join(root, p), 'utf8'); } catch { return ''; } };
    const byLine = (p) => /:\d+$/.test(p);
    const coded = fl.code ? paths.filter((p) => !byLine(p) && hasCodeTitle(src(p), fl.code)) : [];
    const only = coded.length ? fl.code : '';
    const whole = paths.filter((p) => !byLine(p) && !coded.includes(p));
    const shared = (p) => (mod.flows || []).filter((x) => [...x.api, ...x.flow].some((q) => base(q) === p)).length > 1;
    const warn = whole.filter(shared).map((p) => path.posix.basename(p));
    const name = (p) => path.posix.basename(base(p));
    const loose = paths.filter((p) => !coded.includes(p));
    const scope = `範圍：${paths.length} 支檔；${paths.map((p) => `${name(p)} ${coded.includes(p) ? `只跑 ${only} 開頭的測試` : byLine(p) ? `第 ${p.match(/:(\d+)$/)[1]} 行那支` : '整檔'}`).join('、')}`;
    const background = [`測試：${paths.join(' ')}`, only ? `只跑：${only}` : '', only && loose.length ? `不篩標題：${[...new Set(loose.map(name))].join(' ')}` : '', // 只寫檔名：派工把背景裡 tests/ 開頭的都當要跑的檔
      scope, warn.length ? `注意：${warn.join('、')} 沒有以流程代碼開頭的測試標題，整檔會跑（含同檔其他流程）` : '',
      o.headed && fl.flow.length && o.kind !== 'api' ? '看畫面：是' : ''].filter(Boolean).join('\n');
    return { title: `業務流程：${short(o.module)}${o.flow}（${kindText}）`.slice(0, 90), background, module: o.module, expect: '指定測試路徑', files: paths.length };
  }
  if (o.type === 'retest') {
    if (!mod?.retest) throw new Error(`${o.module} 還沒有寫入測試可以重測（目前只有資產管理、IPAM）`);
    if (!o.feature || /[\s，,。、：:（(]/.test(o.feature)) throw new Error('功能要填一個詞（例：網段），不能有空白或標點');
    // 版本：api／flow／空＝兩版都跑；看畫面＝playwright --headed（11-17 使用者）。重測流程從背景讀這兩行
    const kindText = o.kind === 'api' ? 'API 版' : o.kind === 'flow' ? '畫面版' : ''
    const background = [kindText && `版本：${kindText}`, o.headed && o.kind !== 'api' ? '看畫面：是' : ''].filter(Boolean).join('\n')
    return { title: `重測${short(o.module)}的${o.feature}${kindText ? `（${kindText}）` : ''}`, background, module: o.module, expect: '重測功能' };
  }
  if (o.type === 'update' || o.type === 'explore') {
    const pg = pageOf(o.page);
    if (!pg) throw new Error('頁面要從清單選');
    const where = pageRef(o.module, pg);
    return o.type === 'update'
      ? { title: `已更版：${o.module} › ${pg.name}`, background: `.89 更版了，${where}這頁要確認`, module: o.module, page: pg.name, expect: '已更版' }
      : { title: `探索：${o.module} › ${pg.name}`, background: `只探索 ${where}，只做唯讀`, module: o.module, page: pg.name, expect: null };
  }
  if (o.type === 'failed') {
    // 失敗行：「標題（specs/_api/資產管理/04b_….spec.ts:5）」→ tests/specs/…（12-04 以前的報告是 _agents_trial/…，照檔名找到現在的檔）
    const run = report(o.job);
    if (!run) throw new Error('那張工單還沒有測試結果');
    const files = [...new Set((run.failed || []).map((l) => l.match(/（([^（）]*\.spec\.ts):\d+）\s*$/)?.[1]).filter(Boolean).map((f) => `tests/${f.replace(/\\/g, '/').replace(/^tests\//, '')}`).map((f) => findTest(f, { root }) || f))]; // 舊報告的路徑照檔名找（lib/test_path.mjs）
    if (!files.length) throw new Error('那張工單沒有失敗的測試');
    // 自測檔、改名的檔跑完就不在了；派工對照表也只認存在的路徑
    const gone = files.filter((f) => !fs.existsSync(path.join(root, f)));
    files.splice(0, files.length, ...files.filter((f) => !gone.includes(f)));
    if (!files.length) throw new Error(`上次失敗的測試檔已經不在了：${gone.map((f) => path.basename(f)).join('、')}`);
    // 路徑有空白／括號（篩選畫面/<模組>/ 的每頁檔）放進背景會被切斷 → 改帶它的資料夾（篩選頁那行限定只跑選到的頁）
    const paths = [...new Set(files.map((f) => (/[\s()（）]/.test(f) ? path.posix.dirname(f) : f)))];
    // P18（11-27）：模組照原工單（以前只會填資產管理／IPAM固網管理）；背景照抄模組代碼、篩選頁、看畫面、只跑
    // （篩選測試沒模組代碼＝推不出鎖、FILTER_MODULE 沒給會跑全部模組）
    const org = origin(o.job) || {};
    const isData = paths.some((f) => /(?:_agents_trial|specs)\/_data\//.test(f));
    if (isData && org.background == null) throw new Error('讀不到原工單的背景（模組代碼／篩選頁），篩選測試不能重跑；稍後再按一次');
    const carry = CARRY.map((re) => (org.background || '').match(re)?.[0]?.trim()).filter(Boolean);
    const byScope = Object.entries(模組代碼表()).find(([, c]) => c === run.scope)?.[0] || '';
    const module = org.module || byScope;
    if (!module) throw new Error('推不出那張工單是哪個模組，沒開');
    if (isData && !carry.some((l) => /^模組代碼/.test(l))) throw new Error('原工單背景沒寫模組代碼，篩選測試重跑會跑全部模組，沒開');
    return { title: `重跑失敗：${files.map((f) => path.basename(f)).join('、')}`.slice(0, 80), background: [`只重跑上次失敗的測試：${paths.join(' ')}`, ...carry].join('\n'), module, expect: '指定測試路徑' };
  }
  if (o.type === 'issue') {
    // Issue 追蹤（11-24 使用者）：「更版重新比對」＝看板 Done 還沒重測的全部；「再測一次」＝帶 --bug 只測那筆。
    // 標題放缺陷名稱（12-31 使用者：只寫 #740 看不出是哪筆）：派工規則標題開頭認得的優先（12-11 起），名稱裡的字不會配到別條
    const bug = String(o.bug || '').replace(/-/g, '').match(/[0-9a-f]{32}/)?.[0] || '';
    if (o.bug && !bug) throw new Error('--bug 要是缺陷頁的 32 碼 id');
    return bug
      ? { title: `Issue 重測：${[o.issue && `#${o.issue}`, o.name].filter(Boolean).join(' ') || '一筆缺陷'}`.slice(0, 74) + '（再測一次）', background: `只測缺陷：${bug}`, module: '', expect: 'Issue 重測' }
      : { title: 'Issue 重測：看板 Done(Testing) 還沒重測的缺陷', background: '看板 Done(Testing)、還沒重測過的逐筆跑重現測試（issue_watch 看到自動開，或辦公室「重新比對」按鈕）；還在 → 看板改問題修正、已修好 → 看板改 QC完成，並寫回 Notion 最後驗證', module: '', expect: 'Issue 重測' };
  }
  throw new Error('類型只能是 retest｜update｜explore｜failed｜test｜issue');
}

// test：一個模組一張（回陣列）。pages 是所有選到的頁名，各自歸到所屬模組；不屬於選到模組的頁＝畫面送錯，擋掉
// o.model：AI 用哪個模型（ai_models.mjs 的代號）；不是預設的寫進標題，同一頁換模型測才分得出來
export function buildTest(o, { cat = catalog() } = {}) {
  const mods = [...new Set(o.modules || [])];
  if (!mods.length) throw new Error('模組至少選一個');
  const left = new Set(o.pages || []);
  const out = mods.map((name) => {
    const mod = cat.find((m) => m.module === name);
    if (!mod) throw new Error(`模組「${name}」不在清單`);
    const picked = mod.pages.filter((p) => left.delete(p.name));
    // 沒選頁＝整個模組：探索不了的頁（p.skip）、線上選單沒有的頁（畫面上灰掉那些）不列（業務流程另開「業務流程」工單）
    const pages = picked.length ? picked : mod.pages.filter((p) => !p.skip && p.menu !== '選單沒有');
    if (!pages.length) throw new Error(`模組「${name}」沒有可探索的頁`);
    const list = pages.map((p) => pageRef(name, p)).join('\n');
    const title = picked.length ? `測試：${name} › ${pages.map((p) => p.name).join('、')}` : `測試：${name} › 全部 ${pages.length} 頁`;
    const other = o.model && o.model !== DEFAULT_MODEL ? `［${nameOf(o.model)}］` : '';
    return { title: title.slice(0, 90 - other.length) + other, background: `只測這幾頁（探索即測試）：\n${list}${o.model ? `\n用的模型：${o.model}` : ''}`, module: name, page: pages.map((p) => p.name).join('、'), expect: '探索幾頁' }; // 11-17 搬進固定流程
  });
  if (left.size) throw new Error(`這幾頁不屬於選到的模組：${[...left].join('、')}`);
  return out;
}

// doccheck：一頁一張「比對文件：<模組> › <頁>」，背景寫那頁網址（doc_compare 從背景抓）。
// 11-24 使用者改全 AI 判斷：一張單只比一頁、AI 只問一次，所以只收一個模組＋一頁，不選頁（整個模組）不開
export function buildDocCheck(o, { cat = catalog() } = {}) {
  const mods = [...new Set(o.modules || [])];
  const pages = [...new Set(o.pages || [])];
  if (mods.length !== 1) throw new Error('比對文件一次只選一個模組');
  if (pages.length !== 1) throw new Error('比對文件一次只比一頁：選一頁');
  const name = mods[0];
  const mod = cat.find((m) => m.module === name);
  if (!mod) throw new Error(`模組「${name}」不在清單`);
  const p = mod.pages.find((x) => x.name === pages[0]);
  if (!p) throw new Error(`這頁不屬於選到的模組：${pages[0]}`);
  return [{ title: `比對文件：${name} › ${p.name}`, background: `只比對文件、不改文件；只比這一頁：
${pageRef(name, p)}`, module: name, page: p.name, expect: '比對文件' }];
}

// filter（辦公室「篩選」頁籤，11-18 使用者）：一個模組一張，跑 tests/specs/_data/篩選.api.spec.ts（不開瀏覽器、只讀），
// 背景寫模組代碼＋篩選頁 → 固定流程「指定測試路徑」，retest.mjs 轉成 FILTER_MODULE／FILTER_PAGES。
// 只有有頁面物件的頁測得了（測試讀 pom/models）；選了沒有的頁＝說清楚、不開
export const FILTER_SPEC = 'tests/specs/_data/篩選.api.spec.ts';
export const FILTER_UI_SPEC = 'tests/specs/_data/篩選.ui.spec.ts';
export const FILTER_UI_DIR = (module) => `tests/specs/_data/篩選畫面/${module}`;
export function filterPages(root = ROOT) {
  return pomModels(root).filter((m) => m.page && m.name && m.listApi).map((m) => ({ name: m.name, url: m.page }));
}
export function buildFilter(o, { cat = catalog(), models = filterPages() } = {}) {
  const mods = [...new Set(o.modules || [])];
  if (!mods.length) throw new Error('模組至少選一個');
  const left = new Set(o.pages || []);
  return mods.map((name) => {
    const mod = cat.find((m) => m.module === name);
    if (!mod) throw new Error(`模組「${name}」不在清單`);
    const can = models.filter((p) => p.url.startsWith(`/${mod.code}/`));
    if (!can.length) throw new Error(`${name} 還沒有可以測篩選的頁（要先有頁面物件）`);
    const picked = mod.pages.filter((p) => left.delete(p.name)).map((p) => p.name);
    const no = picked.filter((n) => !can.some((p) => p.name === n));
    if (no.length) throw new Error(`這幾頁還沒有頁面物件、測不了篩選：${no.join('、')}`);
    const pages = picked.length ? picked : can.map((p) => p.name);
    // 版本（11-18 使用者：篩選也要有畫面版）：api＝只後端、flow＝只畫面、空＝兩版；畫面版可「看畫面」
    // 畫面版每頁獨立（D46）：有自己 spec 的頁在 篩選畫面/<模組>/，帶模組資料夾（檔名有空白、括號，逐檔列會被背景解析切斷）；
    // 每頁檔照 FILTER_PAGES 只產生選到的頁。模板照帶（關鍵字框頁、種子精確）
    const own = o.kind === 'api' ? [] : [FILTER_UI_DIR(name)].filter((d) => fs.existsSync(path.join(ROOT, d)));
    const specs = [...(o.kind === 'flow' ? [] : [FILTER_SPEC]), ...(o.kind === 'api' ? [] : [FILTER_UI_SPEC]), ...own];
    const kindText = o.kind === 'api' ? 'API 版' : o.kind === 'flow' ? '畫面版' : 'API＋畫面版';
    const bg = [`測試：${specs.join(' ')}`, `模組代碼：${mod.code}`, `篩選頁：${pages.join('、')}`, o.headed && o.kind !== 'api' ? '看畫面：是' : ''].filter(Boolean).join('\n');
    return { title: `篩選：${name}${picked.length ? ` › ${picked.join('、')}` : ''}（${kindText}）`.slice(0, 90), background: bg, module: name, page: picked.join('、'), expect: '指定測試路徑' };
  });
}

// 其他類型交給 notion_watch → scripts/flow/intake.mjs（配不到固定流程＝等人決定）；馬上查一次，不用等 60 秒
function wakeWatch() {
  const p = spawn(process.execPath, ['scripts/notion/notion_watch.mjs', '--once', '--wake'], { cwd: ROOT, detached: true, windowsHide: true, stdio: 'ignore' });
  p.unref();
}

class OpenFail extends Error {} // 開單本身失敗（Notion）→ 結束碼 1；其他（參數、配不到規則）→ 2

// 開 Notion 工單，回 32 碼 id
function openJob(b) {
  const r = spawnSync(process.execPath, ['scripts/jobs/job.mjs', 'open', `--title=${b.title}`, '--kind=其他', `--module=${b.module}`, ...(b.page ? [`--page=${b.page}`] : []), ...(b.background ? [`--background=${b.background}`] : []), ...(b.status ? [`--status=${b.status}`] : []), `--by=${b.by || '辦公室按鈕'}`, '--source=人工點測試', '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status) throw new OpenFail(`開工單失敗：${(r.stderr || r.stdout || '').trim().slice(0, 200)}`);
  try { return jobFromStdout(r.stdout).id; } catch (e) { throw new OpenFail(`開工單失敗：${e.message}`); }
}

// 一筆缺陷同時只有一張補重現測試（12-30 使用者：同一筆開了兩張）。辦公室按鈕、缺陷改已核對（intake）都走這裡開，擋在這裡就只有一個地方。
// 還沒結束（待接單、處理中、等人決定）的就回那一張；等人決定的要人在那張按「重跑」，不另開
export const OPEN_STATUS = ['待接單', '處理中', '等人決定'];
const bugIdOf = (b) => (b.expect === '補重現測試' && String(b.background || '').match(/^缺陷[：:]\s*([0-9a-f]{32})/m)?.[1]) || '';
export function sameRepro(b, jobs) {
  const id = bugIdOf(b);
  return id ? jobs.find((j) => String(j.背景 || '').match(/^缺陷[：:]\s*([0-9a-f]{32})/m)?.[1] === id && /^補重現測試[：:]/.test(j.工單 || '')) || null : null;
}
function openJobs() {
  return OPEN_STATUS.flatMap((st) => {
    const r = spawnSync(process.execPath, ['scripts/jobs/job.mjs', 'list', `--status=${st}`, '--json'], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
    if (r.status) throw new OpenFail(`讀工單失敗，沒開（怕重複開）：${(r.stderr || r.stdout || '').trim().slice(0, 200)}`);
    return JSON.parse(r.stdout || '[]');
  });
}

function addShots(id, files) {
  const r = spawnSync(process.execPath, ['scripts/notion/bug_tracker.mjs', 'shots', `--id=${id}`, `--shots=${files.join(',')}`], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status) throw new Error(`圖放進 Notion 失敗：${(r.stderr || r.stdout || '').trim().split('\n').pop()}`);
}

const check = (b, deps) => {
  const m = (deps.matchJob || matchJob)({ title: b.title, context: b.background, page: b.page || '' });
  if ((m.rule || null) !== b.expect) throw new Error(`「${b.title}」配到「${m.rule || '配不到（等人決定）'}」，跟預期「${b.expect || '配不到（等人決定）'}」不同，沒開（${m.why || ''}）`);
  return m;
};

// write（辦公室「寫測試」）：11-24 起配「寫測試」規則、走固定流程 write_test.mjs（AI 寫、兩版綠 commit、由人推）
export function buildWrite(o, { cat = catalog() } = {}) {
  // 補重現測試（11-25，辦公室已發 issue 列的按鈕）：need＝「補重現測試:<缺陷 32 碼>|<頁面>|<問題>」，module 可以空（不動 plugin_api.py 參數白名單）
  const rp = String(o.need || '').match(/^補重現測試[:：]([0-9a-f]{32})\|([^|]*)\|([\s\S]*)$/);
  if (rp) return { title: `補重現測試：${o.module || '—'} › ${rp[2] || '—'} ${rp[3]}`.slice(0, 90), background: `缺陷：${rp[1]}\n固定流程（補重現測試）：AI 寫 tests/specs/_缺陷重現/，綠了 commit（由人推）、Notion 重測方式寫這支`, module: o.module || '', page: rp[2], expect: '補重現測試' };
  const mod = cat.find((m) => m.module === o.module);
  if (!mod) throw new Error(`模組「${o.module}」不在清單`);
  const need = (o.need || '').trim();
  // 圖（11-25）：辦公室貼的圖存在 state/write_images/，背景寫路徑，流程叫 AI 用 vision 看
  const imgs = (o.imgs || []).map((x) => `state/write_images/${x}`); // layout-ok: 寫進工單背景的固定字樣，write_test.mjs imagesOf 照這個認；檔案本身在 paths.state('write_images')
  for (const p of imgs) if (!/^state\/write_images\/[\w-]+\.(png|jpe?g)$/.test(p) || !fs.existsSync(paths.state('write_images', path.basename(p)))) throw new Error(`圖不在：${p}`);
  const imgLine = imgs.length ? [`圖：${imgs.join('、')}`] : [];
  // 改既有測試（11-25 使用者：AI 寫錯的測試要能改）：標題仍以「寫測試：」開頭（派工規則不變）；背景「要改的測試：」讓指定測試路徑規則排除
  // 11-25 使用者：選一條流程，API 版／畫面版改哪支 AI 判斷 → edit 可以是「a|b」
  if (o.edit) {
    const eds = String(o.edit).split('|').map((x) => x.trim().replace(/\\/g, '/')).filter(Boolean);
    for (const ed of eds) if (!/^tests\/.+\.spec\.ts$/.test(ed) || ed.includes('..') || !fs.existsSync(path.join(ROOT, ed))) throw new Error(`要改的測試不在：${ed}`);
    if (!need) throw new Error('說一下哪裡錯、應該怎樣');
    const name = path.basename(eds[0]).replace(/(\.(api|flow))?\.spec\.ts$/, '');
    return { title: `寫測試：${o.module} 改 ${name}`.slice(0, 90), background: [`要改的測試：${eds.join('、')}`, `需求（哪裡錯、應該怎樣）：\n${need}`, ...imgLine, '固定流程（寫測試）：AI 判斷改哪支，跑綠 commit（由人推）、回寫這張工單'].join('\n'), module: o.module, expect: '寫測試', imgs };
  }
  const fl = o.flow ? (mod.todo || []).find((x) => x.name === o.flow) : null;
  if (o.flow && !fl) throw new Error(`「${o.flow}」不在還沒寫完的流程裡`);
  if (!fl && !need) throw new Error('挑一條流程，或描述業務流程');
  // 辦公室會在需求最前面加「經過的頁面：…」（ui.js），標題要用後面那句「要測什麼」（12-30 使用者：標題看不出開了什麼）
  const first = need.split('\n').map((s) => s.trim()).find((s) => s && !/^經過的頁面[:：]/.test(s)) || need.split('\n')[0];
  const what = fl ? `${fl.code ? fl.code + ' ' : ''}${fl.name}` : `新流程：${first.slice(0, 40)}`;
  const background = [fl ? `流程：${fl.name}${fl.code ? `（${fl.code}）` : ''}；缺：${fl.need.join('＋')}版` : `需求（使用者描述的業務流程）：\n${need}`, ...imgLine, '固定流程（寫測試）：AI 照 write-flow-test 寫，兩版都綠 commit（由人推）、回寫這張工單'].join('\n');
  return { title: `寫測試：${o.module} ${what}`.slice(0, 90), background, module: o.module, expect: '寫測試', imgs };
}

export function open(o, deps = {}) {
  if (o.from) deps = { ...deps, by: BY[o.from] };
  // D1：這台不接單（QA_ACCEPT_JOBS=0）就不開——開了也沒人跑，工單會一直停在處理中（單元測試帶假 openJob 不擋）
  if (!o.dry && !deps.openJob && !acceptsJobs()) throw new OpenFail(NOT_ACCEPTING);
  // 11-24：Claude 接進 Hermes → 寫測試走固定流程（scripts/flow/write_test.mjs），不再開「等人決定」貼回本機
  if (o.type === 'write') {
    const b = buildWrite(o, deps);
    const m = check(b, deps);
    if (o.dry) return { ok: true, dry: true, ...b, rule: m.rule };
    const dup = bugIdOf(b) ? sameRepro(b, (deps.openJobs || openJobs)()) : null;
    if (dup) return { ok: true, id: dup.id, title: dup.工單, rule: m.rule, existed: true, started: `這筆缺陷已經有一張補重現測試（${dup.狀態}），沒再開${dup.狀態 === '等人決定' ? '：到那張按「重跑」' : ''}` };
    const r = openOne({ ...b, again: o.hint || o.then ? { hint: o.hint || '', then: o.then || '' } : null }, m, deps);
    // 圖也放進 Notion 工單頁（人在任何地方都看得到）；失敗不擋開單，流程用本機那份
    if (b.imgs?.length) {
      try { (deps.addShots || addShots)(r.id, b.imgs.map((p) => path.join(ROOT, p))); } catch (e) { r.shotErr = e.message; }
    }
    return { ok: true, ...r };
  }
  if (o.type === 'test' || o.type === 'doccheck' || o.type === 'filter') {
    const bs = (o.type === 'test' ? buildTest : o.type === 'filter' ? buildFilter : buildDocCheck)(o, deps);
    const ms = bs.map((b) => check(b, deps)); // 全部先配，一張不對就都不開
    if (o.dry) return { ok: true, dry: true, jobs: bs.map((b, i) => ({ ...b, rule: ms[i].rule })) };
    // notion_watch 只叫醒一次：同時開好幾個 watcher 可能重複派工
    const jobs = bs.map((b, i) => openOne(b, ms[i], { ...deps, wake: () => {} }));
    if (ms.some((m) => m.engine !== '固定流程')) (deps.wake || wakeWatch)();
    return { ok: true, jobs };
  }
  const b = build(o, deps);
  const m = check(b, deps);
  if (o.dry) return { ok: true, dry: true, ...b, rule: m.rule };
  return { ok: true, ...openOne(b, m, deps) };
}

function openOne(b, m, deps) {
  const id = (deps.openJob || openJob)({ ...b, by: deps.by });
  let started = '';
  if (m.engine === '固定流程') {
    if (!deps.openJob) writeMeta(id, { title: b.title, module: b.module || '', rule: m.rule });
    if (b.again) (deps.saveAgain || saveAgain)(id, b.again); // 流程開工時讀（write_test readJob），要在開始前存好
    (deps.startFlow || startFlow)(id); started = '固定流程已開始';
  }
  else {
    (deps.wake || wakeWatch)();
    started = m.rule ? `已交給員工（${m.rule}）` : '配不到固定流程，改成等人決定';
  }
  return { ok: true, id, title: b.title, rule: m.rule || '等人決定', started };
}

// 命令列參數 → open() 的參數，順便檢查（12-01 從 plugin_api.py 的 /job-open 搬來：外掛只原樣轉送，
// 加新參數只改這裡和 ui.js，不用重開共用的 Hermes gateway）。不認得的參數、格式不對都丟 ParamError。
export class ParamError extends Error {}
const TYPES = ['retest', 'update', 'explore', 'failed', 'test', 'doccheck', 'filter', 'write', 'issue'];
const CTRL = /[\x00-\x1f]/;
// 誰開的（工單「派工者」）：辦公室按鈕（預設）或 qa AI 對話（skills/open-job，12-11）
const BY = { 對話: '對話（qa AI）' };
const PARAMS = {
  type: (v) => TYPES.includes(v),
  from: (v) => v in BY,
  module: (v) => v.length <= 200 && !CTRL.test(v),
  feature: (v) => v.length <= 200 && !CTRL.test(v),
  page: (v) => v.length <= 200 && !CTRL.test(v),
  job: (v) => v.length <= 200 && /[0-9a-f]{32}/.test(v.replace(/-/g, '')),
  flow: (v) => v.length <= 200 && !CTRL.test(v),
  modules: (v) => v.length <= 400 && !CTRL.test(v),
  pages: (v) => v.length <= 1500 && !CTRL.test(v),
  need: (v) => v.length <= 1500 && !/[\x00-\x09\x0b-\x1f]/.test(v), // 可以換行
  bug: (v) => /^[0-9a-f]{32}$/.test(v),
  issue: (v) => /^\d+$/.test(v),
  name: (v) => v.length <= 200 && !CTRL.test(v), // 缺陷標題（Issue 重測的工單標題用）
  hint: (v) => v.length <= 1000 && !CTRL.test(v), // 補充給 AI 的話（Issue 重測重跑時帶過來，12-31）
  then: (v) => /^[0-9a-f]{32}$/.test(v), // 寫完要叫回的工單（Issue 重測）
  edit: (v) => v.length <= 300 && /^tests\/[^\x00-\x1f]+\.spec\.ts$/.test(v) && !v.includes('..'),
  imgs: (v) => v.length <= 200 && v.split('|').filter(Boolean).every((x) => /^[\w-]+\.(png|jpe?g)$/.test(x)),
  kind: (v) => ['api', 'flow'].includes(v),
  model: (v) => MODEL_RE.test(v),
};
const FLAGS = ['reset', 'dry', 'headed']; // --x 或 --x=1 都算有；外掛轉送 query 時是 --x=1
export function parseArgs(argv) {
  const got = {};
  const flags = {};
  for (const a of argv) {
    const m = a.match(/^--([a-z]+)(?:=([\s\S]*))?$/);
    if (!m) throw new ParamError(`參數不對：${a.slice(0, 40)}`);
    const [, k, v] = m;
    if (FLAGS.includes(k)) { flags[k] = v === undefined || v === '1'; continue; }
    if (!(k in PARAMS)) throw new ParamError(`不認得的參數 --${k}`);
    if (v === undefined || v === '') continue;
    if (!PARAMS[k](v)) throw new ParamError(`參數不對：--${k}`);
    got[k] = v;
  }
  if (!got.type) throw new ParamError('參數不對：要 --type');
  const list = (k) => (got[k] || '').split('|').map((s) => s.trim()).filter(Boolean);
  const job = got.job ? got.job.replace(/-/g, '').match(/[0-9a-f]{32}/)[0] : undefined;
  return { type: got.type, module: got.module, modules: list('modules'), pages: list('pages'), feature: got.feature, page: got.page, job,
    reset: !!flags.reset, dry: !!flags.dry, kind: got.kind, headed: !!flags.headed && !headless(), flow: got.flow, need: got.need, bug: got.bug, issue: got.issue, name: got.name, hint: got.hint, then: got.then,
    edit: got.edit, imgs: list('imgs'), from: got.from, model: got.model };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  loadEnv(); // QA_QUEUE 在 server.env：沒讀的話會跳過看板、自己開跑（12-29）
  try {
    console.log(JSON.stringify(open(parseArgs(process.argv.slice(2)))));
  } catch (e) {
    // 參數錯誤統一回「參數不對：…」，跟以前外掛的回應一樣讓畫面顯示
    console.log(JSON.stringify({ ok: false, error: e.message }));
    process.exitCode = e instanceof OpenFail ? 1 : 2;
  }
}
