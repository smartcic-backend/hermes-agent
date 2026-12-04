// 操作說明 vs 現在的畫面：文件提到、畫面上找不到的（✗），畫面上有、文件沒提到的（＋）。
// 用途：更版後找出哪份文件要改、改完的草稿再跑一次確認對得上（要 0 個 ✗ 才算改完）。
// 用法：
//   node scripts/doc/doc_check.mjs --doc=<文件.md> --page=/assetsmanager/#/confirmRequest     # 單份
//   node scripts/doc/doc_check.mjs --all > 報告.md                                              # 索引裡所有有操作說明的頁
//   --all 的文件一律是 .89 最新的（12-03 起不讀 9 月的本機副本）：沒給 --docs 就先抓 .89 今天的（fetch_doc_center.mjs，今天抓過就沿用），抓不到結束碼 1；
//   --all 另外可加：--docs=<資料夾> 讀已經抓下來的那份（例 state/doc-center-live/<日期>）；
//                   --extra=<json> 索引裡沒有的頁（例 IPAM），格式 [{mod,name,page,rel}]，rel 是文件中心相對路徑（資產管理/…/頁.md）
//                   --snap=<資料夾> 指定「現在」的整頁快照（空資料夾不能用）
// 畫面來源：最新的 state/page-snapshots/<日期>/（整頁：欄位、按鈕）＋ state/deep-explore/（探索打開的視窗：輸入框、頁籤、開關）。
// 比的是「名字」，不比意思：文件寫錯行為（例如寄給誰）這支看不出來，要人或實測。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, paths } from '../lib/paths.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const ALL = process.argv.includes('--all');
const snaps = fs.readdirSync(paths.state('page-snapshots')).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort();
const SNAP = arg('snap') ?? paths.state('page-snapshots', snaps.at(-1));
// 預設值用絕對路徑（從哪裡執行都一樣）；報告上印相對專案根（跟以前一樣）
// （以前寫死的 state/aria-snapshots 印 / 分隔，其他用 path.join 的印系統分隔，照舊）
const show = (p) => (p === paths.state('aria-snapshots') ? paths.rel(p)
  : p && path.isAbsolute(p) && !path.relative(ROOT, p).startsWith('..') ? path.relative(ROOT, p) : p);

// 只有圖示沒有文字的按鈕：文件用中文名，畫面上只有圖示 class
const ICON = { 寄送明細: 'el-icon-message', 複製: 'el-icon-document-copy', 編輯: 'el-icon-edit', 刪除: 'el-icon-delete', 通知: 'el-icon-s-promotion', 重新整理: 'el-icon-refresh', 下載: 'el-icon-download', 檢視: 'el-icon-view', 審核: 'icon-stamp', 回收: 'icon-recycle' };
// 文件裡加粗只是強調、不是畫面元素的字
const EMPHASIS = new Set(['該筆資料', '設定內容', '該筆', '無法復原', '〔待確認〕']);
// write-doc skill 規定的固定章節名（區塊／圖示按鈕，畫面上沒有這幾個字）：2026-10-29 Windows 修補事件只有截圖、沒有探索快照，圖示對照表用不上
const GENERIC_HEADINGS = new Set(['主要功能說明', '按鈕功能', '列表', '展開明細', '搜尋', '進階篩選', '重新整理']);
// 只比「像畫面元素名字」的詞：很多文件把整句說明、長標題也加粗（「左上角長條圖點選（選取部門）」），那些不是按鈕或欄位
const looksLikeUiName = (t) => t.length <= 10 && !/[、，。；！？…>→↩（）()]|\d{2,}|[：:]$/.test(t) && !/^(說明|確認|注意|提示)$/.test(t);
// 加粗不一定是畫面元素：文件常把強調語也加粗（「**不會**影響」「**網路管理處**」「**四個圖表同步更新**」，11-20 比對文件 資產組態與風險 一頁報找不到 19 個）。
// 只有前後帶操作字眼的才當畫面元素：前面「按／點選／勾選／輸入／切換…」或後面「按鈕／欄位／頁籤／視窗…」，或整行就是這個詞（條列項目的按鈕名）。
const UI_BEFORE = /(按下?|點選?|點擊|勾選|選擇?|輸入|填入|切換到?|開啟|打開|進入|使用|於)[「『]?\s*$/;
const UI_AFTER = /^\s*[」』]?\s*(按鈕|鍵|欄位?|頁籤|分頁|視窗|對話框|下拉|選單|選項|開關|圖示|勾選框|功能|區塊|清單|列表|表格)/;
function uiContext(text, m) {
  const before = text.slice(Math.max(0, m.index - 8), m.index);
  const after = text.slice(m.index + m[0].length, m.index + m[0].length + 8);
  const lineStart = text.lastIndexOf('\n', m.index) + 1;
  const lineEnd = text.indexOf('\n', m.index + m[0].length);
  const line = text.slice(lineStart, lineEnd < 0 ? undefined : lineEnd).replace(/^\s*([-*+]|\d+\.)\s*/, '').trim();
  return UI_BEFORE.test(before) || UI_AFTER.test(after) || line === m[0] || /^\*\*[^*]+\*\*\s*[：:]/.test(line);
}
// 圖示字型用的私有區字元（例如「排程通知」後面 ? 圖示是 U+E7A4）不算名字的一部分
const strip = (t) => t.replace(/[\s／/：:*-]/g, '');

// 文件 → 對應的文件截圖資料夾：文件中心相對路徑 A/B/頁.md（或抓下來的 state/doc-center-live/<日期>/A/B/頁.md）、文件草稿/A/B/頁/草稿.md → 文件草稿/A/B/頁/
const CAPTURE = path.join('文件草稿');
const captureDirOfRel = (rel) => path.join(CAPTURE, rel.replace(/\.md$/, ''));
function captureDirOf(doc) {
  const n = path.normalize(doc);
  if (n.startsWith(CAPTURE + path.sep)) return path.dirname(n);
  const m = n.split(path.sep).join('/').match(/doc-center-live\/\d{4}-\d{2}-\d{2}\/(.+)$/);
  return m ? captureDirOfRel(m[1]) : null;
}

const fileOf = (p) => {
  const [pathname, hash = ''] = p.split('#');
  return `${pathname.split('/').filter(Boolean)[0] || 'root'}__${hash.replace(/^\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'index'}`;
};

// 更版前的畫面（對照組）：預設前一次整頁快照（沒有就用 2026-09-29 crawl_all_aria 那份）＋最近一次探索備份。
// 文件跟「更版前」就對不上的，不是這次更版造成的
const BEFORE = {
  snap: arg('before-snap') ?? (snaps.length > 1 ? paths.state('page-snapshots', snaps.at(-2)) : paths.state('aria-snapshots')),
  explore: arg('before-explore') ?? fs.readdirSync(paths.state()).filter((f) => /^deep-explore-(before|snapshot)-/.test(f)).map((f) => paths.state(f)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs).at(-1),
};

function screenOf(page, captureDir, dirs = { snap: SNAP, explore: paths.state('deep-explore') }) {
  const snapFile = path.join(dirs.snap, fileOf(page) + '.yaml');
  const exploreFile = dirs.explore ? path.join(dirs.explore, fileOf(page).replace('__', '___') + '.json') : '';
  const snap = fs.existsSync(snapFile) ? fs.readFileSync(snapFile, 'utf8').replace(/- complementary:[\s\S]*?\n(?=- (?!\s))/, '') : '';
  let explore = null;
  try { explore = JSON.parse(fs.readFileSync(exploreFile, 'utf8')); } catch {}
  // 文件截圖腳本拍照時同時存的 aria（captureDocShot 的 *.aria.yaml）：要先切開關才出現的欄位（例如排程通知→收信人）探索沒有，截圖有
  const capture = captureDir && fs.existsSync(captureDir) ? fs.readdirSync(captureDir).filter((f) => f.endsWith('.aria.yaml')).map((f) => fs.readFileSync(path.join(captureDir, f), 'utf8')).join('\n') : '';
  const corpus = snap + '\n' + capture + '\n' + (explore?.screens ?? []).map((s) => `${s.path.join(' ')} ${s.result} ${s.aria ?? ''}`).join('\n');
  // 畫面上的「名字」：表頭（整頁）＋第一層視窗裡的輸入框、下拉、頁籤、開關、勾選
  const items = new Set();
  const sourceOf = {}; // 名字 → 出處（'整頁' 或視窗標題）：比更版前後時，只比兩邊都打開過的地方
  const opened = new Set(snap ? ['整頁'] : []); // 打開過的地方（不能從 sourceOf 反推：視窗欄位跟表頭同名時出處會先記成整頁）
  for (const m of snap.matchAll(/columnheader "([^"]+?)(?: Sort by [^"]*)?"/g)) { items.add(m[1].trim()); sourceOf[strip(m[1])] ??= '整頁'; }
  // 從某一列打開的視窗（編輯、複製）不算：內容跟那一列的資料有關（某列開了排程通知就多出「收信人」）
  for (const s of (explore?.screens ?? []).filter((s) => s.path.length === 1 && !/^row/.test(s.path[0]) && /el-dialog|div\.panel|el-drawer/.test(s.result))) {
    const title = s.result.replace(/\d+/g, '#');
    opened.add(title);
    for (const m of (s.aria ?? '').matchAll(/- (?:textbox|combobox|switch|checkbox|tab|columnheader) "\*?\s*([^"]+?)\s*[：:]?\s*"/g)) { items.add(m[1].trim()); sourceOf[strip(m[1])] ??= title; }
  }
  const names = [...items].map((n) => n.replace(/[-]/g, '').trim()).filter((n) => n && !/\d{2,}|^(請輸入|請選擇|不可為空白|Sort by)/.test(n));
  return { corpus, names, sourceOf, sources: opened, has: { snap: !!snap, explore: !!explore, capture: !!capture } };
}

export function check(docText, page, captureDir, dirs) {
  const text = docText.replace(/<!--[\s\S]*?-->/g, '');
  const scr = screenOf(page, captureDir, dirs);
  const S = strip(scr.corpus);
  const terms = new Set([
    ...[...text.matchAll(/\*\*([^*]+)\*\*/g)].filter((m) => uiContext(text, m)).map((m) => m[1].trim()),
    ...[...text.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1].trim()),
  ].filter((t) => !EMPHASIS.has(t) && !GENERIC_HEADINGS.has(t) && looksLikeUiName(t)));
  const missing = [];
  for (const t of terms) {
    if (S.includes(strip(t))) continue;
    if (ICON[t] && scr.corpus.includes(ICON[t])) continue;
    missing.push(t);
  }
  const D = strip(text);
  const unmentioned = scr.names.filter((n) => !D.includes(strip(n)));
  return { missing, unmentioned, names: scr.names, sourceOf: scr.sourceOf, sources: scr.sources, has: scr.has, terms: terms.size };
}

if (!ALL) {
  const doc = arg('doc'), page = arg('page');
  if (!doc || !page) { console.error('用法：node scripts/doc/doc_check.mjs --doc=<文件.md> --page=</模組/#/路由>｜--all'); process.exit(2); }
  const r = check(fs.readFileSync(doc, 'utf8'), page, captureDirOf(doc));
  console.log(`${doc}（畫面：快照${r.has.snap ? '有' : '沒有'}、探索${r.has.explore ? '有' : '沒有'}、文件截圖${r.has.capture ? '有' : '沒有'}；文件提到 ${r.terms} 個名字）`);
  console.log(`✗ 文件提到、畫面上找不到：${r.missing.length ? r.missing.map((t) => `「${t}」`).join('') : '無'}`);
  console.log(`＋ 畫面上有、文件沒提到：${r.unmentioned.length ? r.unmentioned.map((t) => `「${t}」`).join('') : '無'}`);
  // 草稿的圖片要找得到（文件中心上的 /esmanageapi/... 不檢查）
  const text = fs.readFileSync(doc, 'utf8');
  const broken = [...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((src) => !/^(\/|https?:)/.test(src) && !fs.existsSync(path.join(path.dirname(doc), src)));
  console.log(`圖片：${broken.length ? `找不到 ${broken.join('、')}` : '都找得到'}`);
  process.exit(r.missing.length || broken.length ? 1 : 0);
}

// --all：每頁對哪份操作說明（索引＋IPAM 工單目錄），抽到 doc_pages.mjs 共用（11-24）
let DOCS = arg('docs');
if (!DOCS) {
  try { DOCS = await (await import('./fetch_doc_center.mjs')).ensureAllDocs({ log: (m) => console.error(`[doc_check] ${m}`) }); }
  catch (e) { console.error(`[doc_check] ${e.message}`); process.exit(1); }
}
const { docRows, filesIn } = await import('./doc_pages.mjs');
const rows = await docRows({ files: filesIn(DOCS), extra: arg('extra') });
const srcOf = (r) => path.join(DOCS, r.rel);
const out = [
  '# 操作說明 vs 現在的畫面', '',
  `- 現在：\`${show(SNAP)}\`＋\`${paths.rel(paths.state('deep-explore'))}\`；更版前（對照組）：\`${show(BEFORE.snap)}\`＋\`${show(BEFORE.explore)}\``,
  '- **更版造成**＝更版前文件跟畫面對得上、現在對不上（✗ 文件提到的名字畫面上不見了；＋ 畫面上新出現、文件沒寫）→ **要改文件**',
  '- 更版前就對不上的（文件寫法、共用功能、圖表操作描述、文件沒逐一列欄位）放最後，不是這次更版的事',
  '- 只比名字，不比行為。只有圖示的按鈕用圖示 class 對。', '',
];
const res = [];
for (const r of rows) {
  if (!fs.existsSync(srcOf(r))) { console.error(`[doc_check] 找不到文件：${srcOf(r)}`); continue; }
  const doc = fs.readFileSync(srcOf(r), 'utf8');
  const now = check(doc, r.page, captureDirOfRel(r.rel));
  if (!now.has.snap && !now.has.explore) continue;
  const before = check(doc, r.page, null, BEFORE);
  const hasBefore = before.has.snap || before.has.explore;
  const oldNames = new Set(before.names.map(strip));
  res.push({
    ...r, hasBefore,
    newMissing: hasBefore ? now.missing.filter((t) => !before.missing.includes(t)) : [],
    // 新出現的名字，它所在的地方（整頁或某個視窗）更版前也要看過；更版前沒打開過的視窗（探索這次多點到）不算
    newUnmentioned: hasBefore ? now.unmentioned.filter((n) => !oldNames.has(strip(n)) && before.sources.has(now.sourceOf[strip(n)] ?? '整頁')) : [],
    oldMissing: hasBefore ? now.missing.filter((t) => before.missing.includes(t)) : now.missing,
    oldUnmentioned: hasBefore ? now.unmentioned.filter((n) => oldNames.has(strip(n))) : now.unmentioned,
  });
}
// 只有圖示的按鈕（編輯、審核、下載…）多半在列上，有沒有出現看那一列的狀態（沒有待審核的單就沒有審核鈕），不算改版
for (const r of res) {
  r.iconMissing = r.newMissing.filter((t) => ICON[t] || /^下載/.test(t));
  r.newMissing = r.newMissing.filter((t) => !r.iconMissing.includes(t));
}
// --json：給 doc_verify_live.mjs 讀（每頁：文件提到、快照找不到的名字；畫面有、文件沒寫的名字）
// newMissing／iconMissing／oldMissing／hasBefore：跟對照組比的分類（11-13 比對文件流程用：只有「新的」才自動開草稿，舊的列低優先）
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(res.map((r) => ({ mod: r.mod, name: r.name, page: r.page, doc: srcOf(r), rel: r.rel,
    missing: [...r.newMissing, ...r.iconMissing, ...r.oldMissing], unmentioned: [...r.newUnmentioned, ...r.oldUnmentioned],
    newMissing: r.newMissing, iconMissing: r.iconMissing, oldMissing: r.oldMissing, hasBefore: r.hasBefore })), null, 1));
  process.exit(0);
}
const changed = res.filter((r) => r.newMissing.length || r.newUnmentioned.length);
const iconOnly = res.filter((r) => r.iconMissing.length && !changed.includes(r));
const link = (r) => `[${r.name}](${encodeURI(path.relative(paths.reports('x'), srcOf(r)).replace(/\\/g, '/'))})`;
out.push(`比了 ${res.length} 份；**更版造成要改的 ${changed.length} 份**；沒有更版前畫面可對照的 ${res.filter((r) => !r.hasBefore).length} 份`, '');
out.push('## 更版造成，要改文件', '', '| 模組 | 頁面 | ✗ 文件有、畫面不見了 | ＋ 畫面新出現、文件沒寫 |', '|---|---|---|---|');
for (const r of changed) out.push(`| ${r.mod} | ${link(r)} | ${r.newMissing.join('、')} | ${r.newUnmentioned.join('、')} |`);
out.push('', '## 列上的按鈕這次沒看到（多半是資料狀態，有疑問再看探索截圖）', '');
for (const r of iconOnly) out.push(`- ${r.mod} › ${link(r)}：${r.iconMissing.map((t) => `「${t}」`).join('')}`);
out.push('', '## 更版前就對不上（低優先，有空再整理文件）', '', '| 模組 | 頁面 | ✗ | ＋ |', '|---|---|---|---|');
for (const r of res.filter((r) => r.oldMissing.length || r.oldUnmentioned.length).sort((a, b) => b.oldMissing.length - a.oldMissing.length))
  out.push(`| ${r.mod} | ${link(r)}${r.hasBefore ? '' : '（沒有更版前畫面）'} | ${r.oldMissing.join('、')} | ${r.oldUnmentioned.join('、')} |`);
console.log(out.join('\n'));
