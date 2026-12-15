// 「已更版」工單探索員那一步：指定的幾頁重拍整頁快照、重產頁面物件，跟更版前比，產出「畫面變了哪些」清單交文件員。
// 2026-11-11 Hermes 自測 A4：探索員的角色檔只有「完整一輪」的步驟，接到已更版工單時自己翻舊檔比、範圍擴大成整個模組。
// 唯讀：只開頁、拍 ARIA、gen_pom 實測篩選（不送出、不寫資料），不用拿環境鎖。
//
// 用法（專案根目錄）：node.exe scripts/explore/update_page_check.mjs --page=/ipamFixed/#/fixedHistory[,/ipamFixed/#/allocate] [--job=<工單 id>] [--before=<更版前快照資料夾>] [--run=<這次的名字>]
//   --page   一頁或多頁網址（逗號分隔）；只做這幾頁
//   --run    這次執行的名字（呼叫端要知道產出在哪就自己給；不給＝<模組代碼>_<時分秒>[_<工單後 6 碼>]）。路徑規則在 scripts/lib/update_paths.mjs
// 產出（11-27 起每次一份、不互蓋；以前同一天共用，P1／P3／P4）：
//   state/page-snapshots/_update/<今天>/<run>/<檔>.yaml   這次的整頁快照（不放在日期資料夾，避免 doc_check 把只拍幾頁的資料夾當成「最新整站快照」）
//   state/page-snapshots/_update/<今天>/<run>/結果.json   每頁 url、name、change、file、ok（拍到＋重產成功）、hasModel
//   pom/候選/<今天>/<run>/                                 重產的頁面物件（不覆蓋 pom/models、pom/pages）
//   reports/<今天>/更版比對/<頁名>_<run>.md                 每頁變更清單（文件員第 1 步讀這份）
//   最後一行 SUMMARY: …                                    直接貼進 kanban_complete 的 summary
// 結束碼：0 做完（有沒有變化都是 0）；1 有頁失敗；2 參數錯
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { structure, diffItems } from '../lib/aria_structure.mjs';
import { runTag, uniqueRun, updatePaths } from '../lib/update_paths.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PAGES = (arg('page') || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!PAGES.length || PAGES.some((p) => !/^\/\w+\/#\//.test(p))) {
  console.error('用法：node.exe scripts/explore/update_page_check.mjs --page=/<模組>/#/<頁>[,…]（網址第一段英文，例 /ipamFixed/#/fixedHistory）');
  process.exit(2);
}
if (arg('before') && !fs.existsSync(arg('before'))) {
  console.error(`--before 指定的更版前快照資料夾不存在：${arg('before')}`);
  console.log(`SUMMARY: 沒做：更版前快照資料夾 ${arg('before')} 不存在，請總管確認工單背景寫的路徑。`);
  process.exit(2);
}
const TODAY = new Date().toLocaleDateString('sv-SE');
// 給了 --run 就照用（呼叫端已經算好、要拿這份）；沒給才自己取、同一秒撞名加 -2
const RUN = arg('run') || uniqueRun(ROOT, TODAY, runTag({ code: PAGES[0].split('/')[1], job: arg('job') || '' }));
const P = updatePaths(TODAY, RUN);
const SNAP_NEW = P.snap;
const CAND = P.cand;
const OUTDIR = P.reportDir;
const fileOf = (p) => {
  const [pathname, hash = ''] = p.split('#');
  return `${pathname.split('/').filter(Boolean)[0] || 'root'}__${hash.replace(/^\/?/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'index'}`;
};
const safe = (s) => s.replace(/[\\/:*?"<>|]/g, '_');

// 頁面 → 頁面物件名（pom/models 的 page 欄位）
const models = fs.readdirSync(path.join('pom', 'models')).filter((f) => f.endsWith('.json'))
  .map((f) => { try { return JSON.parse(fs.readFileSync(path.join('pom', 'models', f), 'utf8')); } catch { return null; } })
  .filter((m) => m?.page);
// 更版前的整頁快照：日期資料夾裡最新、有這頁的那份
const snapDirs = fs.readdirSync(paths.state('page-snapshots')).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort().reverse();
// --before=<資料夾>：指定更版前快照（自測或更版前另外拍的），不給就用日期資料夾裡最新的
const oldSnapOf = (p) => (arg('before') ? [path.join(arg('before'), fileOf(p) + '.yaml')] : snapDirs.map((d) => path.relative(ROOT, paths.state('page-snapshots', d, fileOf(p) + '.yaml')))).find((f) => fs.existsSync(f));

const node = process.execPath;
const sh = (args, timeoutMin = 15) => {
  const r = spawnSync(node, args, { windowsHide: true, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' }, timeout: timeoutMin * 60 * 1000 });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
  return { code: r.status ?? 1, out: r.error?.code === 'ETIMEDOUT' ? `${out}\n❌ 逾時 ${timeoutMin} 分被中斷，後面的頁沒跑到` : out };
};

// 1. 重拍整頁快照（每頁各跑一次 --only=<完整網址>：含 # 的 --only 是完全相同才拍（snapshot_pages pickPages）；11-27 P5 以前傳 # 後段＝子字串，vms 確認畫面連 gcb 的頁一起拍、蓋掉別人的快照）
// 30 分鐘內拍過的才重用：整個模組（27 頁）被 Hermes 10 分鐘切斷後重跑可以接著做；更早的不能用（同一天更版前拍的會被當成更版後，11-12 自測S22）
// 每步開頭印「[1] … 開始 HH:MM」，辦公室進行中顯示「現在：…」（11-18 使用者：看起來像卡住）
const hm = () => new Date().toTimeString().slice(0, 5);
fs.mkdirSync(SNAP_NEW, { recursive: true });
console.log(`[1] 重拍整頁快照 ${PAGES.length} 頁 開始 ${hm()}`);
const snapOk = {};
for (const p of PAGES) {
  const snapFile = path.join(SNAP_NEW, fileOf(p) + '.yaml');
  let r = { out: '' };
  if (!fs.existsSync(snapFile) || Date.now() - fs.statSync(snapFile).mtimeMs > 30 * 60_000) {
    r = sh(['scripts/explore/page_snapshot.mjs', SNAP_NEW, '--workers=1', `--only=${p}`]);
  }
  snapOk[p] = fs.existsSync(snapFile);
  console.log(`${snapOk[p] ? '✅' : '❌'} 整頁快照 ${p}${snapOk[p] ? '' : `：${r.out.split('\n').slice(-2).join(' ')}`}`);
}

// 2. 重產頁面物件（只做這幾頁）
// 唯讀 → 4 併發（run_round 唯讀用 5；監督 11-12）。逾時照頁數放寬：2 併發時一頁約 40 秒，4 併發抓寬一點 0.8 分／頁
// 11-12 自測S22：整個模組 27 頁卡在固定 15 分，最後 5 頁沒跑到
// --no-pom（12-15）：確認畫面（比對文件開跑前）只要快照；頁面物件改成測試跑到對不上才修（scripts/pom-gen/pom_mismatch.mjs）
const NO_POM = process.argv.includes('--no-pom');
if (!NO_POM) {
  console.log(`[2] 重產頁面物件 ${PAGES.length} 頁（一頁約 1 分鐘） 開始 ${hm()}`);
  const reg = sh(['scripts/pom-gen/regen_pom.mjs', `--only=${PAGES.join(',')}`, `--cand=${CAND}`, `--out=${P.pomList}`, `--progress=${path.join(SNAP_NEW, '即時進度.md')}`, '--parallel=4'], Math.max(15, Math.ceil(PAGES.length * 0.8)));
  console.log(reg.out.split('\n').filter((l) => /✅|❌/.test(l)).join('\n'));
}

// 3. 每頁比對
console.log(`[3] 跟更版前比 開始 ${hm()}`);
// 錯誤彈窗（ElMessageBox：關閉此對話框＋訊息＋確定）不是畫面結構：拿掉，訊息另外列出（11-11：舊快照拍到 IPAM 資料表不見的錯誤視窗，被當成「按鈕不見了」）
const stripErrDialogs = (yaml) => {
  const errs = [];
  const out = [];
  const L = yaml.split(/\r?\n/);
  for (let i = 0; i < L.length; i++) {
    const ind = L[i].search(/\S/);
    if (/^- dialog:?\s*$/.test(L[i].trim())) {
      let j = i + 1;
      while (j < L.length && (L[j].search(/\S/) > ind || !L[j].trim())) j++;
      const block = L.slice(i, j).join('\n');
      if (block.includes('關閉此對話框') && !/textbox|combobox|columnheader/.test(block)) {
        const msg = block.match(/paragraph: "?(.+?)"?\s*$/m)?.[1]?.slice(0, 120);
        if (msg && !errs.includes(msg)) errs.push(msg);
        i = j - 1; continue;
      }
    }
    out.push(L[i]);
  }
  return { yaml: out.join('\n'), errs };
};
const fmt = (xs) => xs.map((x) => `${x.kind}「${x.name}」${x.required ? '（必填）' : ''}`).join('、');
const keysOf = (o) => Object.keys(o || {});
const setDiff = (a, b) => ({ gone: a.filter((x) => !b.includes(x)), added: b.filter((x) => !a.includes(x)) });
// 資料雜訊：不是畫面結構，是資料內容被抓成欄位（11-12 自測S22：SNMP 的 IP、「ip列表 0/1320」、IP清除使用的英文欄名、帶單號的提示、icon class）
const isNoise = (s) => /\b\d{1,3}\.(\d{1,3}|x)\.(\d{1,3}|x)\.(\d{1,3}|x)\b/.test(s) // IP、10.236.x.x
  || /\s\d+\/\d+$/.test(s) // 「ip列表 0/1320」計數
  || /[A-Z]\d{8}-\d{3,}/.test(s) // 單號 S20261103-00005
  || /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(s) // 表格英文欄名 id、ip_address、created_at
  || /icon-|^●/.test(s)
  || /QA-SEED/.test(s); // 種子資料（scripts/seed_*.mjs 建的，名稱都帶 QA-SEED；11-20 使用者：機關總覽管理 的種子機關被當成畫面多出來）
const splitNoise = (xs) => ({ real: xs.filter((x) => !isNoise(x)), noise: xs.filter(isNoise) });
fs.mkdirSync(OUTDIR, { recursive: true });
const summary = [];
const results = [];
let failed = 0;
for (const p of PAGES) {
  const m = models.find((x) => x.page === p);
  const name = m?.name || fileOf(p);
  const lines = [`# 更版比對：${name}（\`${p}\`）`, '', `產生：${new Date().toLocaleString('sv-SE')}${arg('job') ? `　工單：${arg('job')}` : ''}`, ''];
  const changes = [];
  // 3a. 整頁畫面
  const oldF = oldSnapOf(p);
  lines.push('## 整頁畫面（欄位、輸入框、按鈕、頁籤）', '');
  if (!snapOk[p]) { lines.push('- ❌ 這次快照沒拍到，沒得比'); failed++; changes.push('❌ 快照沒拍到，沒比對'); }
  else if (!oldF) lines.push('- 更版前沒有這頁的快照，沒得比（下次更版前先跑 `node.exe scripts/explore/page_snapshot.mjs`）');
  else {
    const o = stripErrDialogs(fs.readFileSync(oldF, 'utf8')), n = stripErrDialogs(fs.readFileSync(path.join(SNAP_NEW, fileOf(p) + '.yaml'), 'utf8'));
    const d0 = diffItems(structure(o.yaml).items, structure(n.yaml).items);
    // 種子資料／資料內容不算畫面結構，另列
    const seedNoise = [...d0.gone, ...d0.added].filter((x) => isNoise(x.name));
    const d = { ...d0, gone: d0.gone.filter((x) => !isNoise(x.name)), added: d0.added.filter((x) => !isNoise(x.name)) };
    lines.push(`對照：\`${oldF}\` → \`${path.join(SNAP_NEW, fileOf(p) + '.yaml')}\``, '');
    if (d.gone.length) { lines.push(`- 不見了：${fmt(d.gone)}`); changes.push(`不見了 ${fmt(d.gone)}`); }
    if (d.added.length) { lines.push(`- 多出來：${fmt(d.added)}`); changes.push(`多出來 ${fmt(d.added)}`); }
    if (d.req.length) { lines.push(`- ${d.req.join('、')}`); changes.push(d.req.join('、')); }
    if (!d.gone.length && !d.added.length && !d.req.length) lines.push('- 沒有變化');
    if (seedNoise.length) lines.push(`- 註：資料內容（種子資料等）有差、不算變化：${fmt(seedNoise)}`);
    if (o.errs.length) lines.push(`- 註：更版前的快照有錯誤視窗（已排除，不算變化）：${o.errs.join('；')}`);
    if (n.errs.length) { const t = `這次開頁跳錯誤視窗：${n.errs.join('；')}`; lines.push(`- ⚠️ ${t}`); changes.push(t); }
    lines.push('', '只有按鈕變化可能是資料狀態造成（某列能不能編輯），文件員要看截圖確認。');
  }
  // 3b. 頁面物件（篩選欄位、頁籤、列按鈕、視窗）
  if (!NO_POM) lines.push('', '## 頁面物件（篩選欄位、頁籤、列按鈕、視窗）', '');
  let cand = null;
  try { cand = JSON.parse(fs.readFileSync(path.join(CAND, 'models', safe(name) + '.json'), 'utf8')); } catch {}
  if (NO_POM) { /* 不比頁面物件 */ }
  else if (!m) lines.push('- pom/models 沒有這頁的頁面物件（新頁？）→ 交業務流程員判斷要不要補');
  // 11-12 自測S22：重產失敗原本沒進 changes，卡片 summary 寫成「沒有變化」
  else if (!cand) { lines.push(`- ❌ 重產失敗，見 \`${path.basename(P.pomList)}\``); failed++; changes.push('❌ 頁面物件重產失敗，篩選／視窗沒比對'); }
  else {
    const parts = [
      ['篩選文字欄位', keysOf(m.textFields), keysOf(cand.textFields)],
      ['篩選下拉欄位', keysOf(m.selectFields), keysOf(cand.selectFields)],
      ['頁籤', keysOf(m.tabs), keysOf(cand.tabs)],
      ['列按鈕', keysOf(m.rowActions), keysOf(cand.rowActions)],
      ['視窗', keysOf(m.dialogs), keysOf(cand.dialogs)],
    ];
    let any = false;
    const noiseLines = [];
    // 真的變化進 changes（卡片 summary、交給誰）；雜訊另列「疑似資料雜訊」，不算變化
    const report = (label, d) => {
      const g = splitNoise(d.gone), a = splitNoise(d.added);
      const fmtD = (gone, added) => `${label}${gone.length ? ` 少了「${gone.join('」「')}」` : ''}${added.length ? ` 多了「${added.join('」「')}」` : ''}`;
      if (g.real.length || a.real.length) { any = true; const t = fmtD(g.real, a.real); lines.push(`- ${t}`); changes.push(t); }
      if (g.noise.length || a.noise.length) noiseLines.push(`- ${fmtD(g.noise, a.noise)}`);
    };
    // 視窗、按鈕的差異一律算變化（11-20 使用者：只有資料內容差異不算）；舊頁面物件一個視窗都沒抓到時加註原因
    const oldNoDialogs = !keysOf(m.dialogs).length && keysOf(cand.dialogs).length;
    for (const [label, a, b] of parts) report(label === '視窗' && oldNoDialogs ? '視窗（舊頁面物件一個都沒抓到，可能當時沒資料）' : label, setDiff(a, b));
    for (const t of keysOf(cand.dialogs).filter((k) => m.dialogs?.[k])) {
      report(`視窗「${t}」欄位`, setDiff((m.dialogs[t].fields || []).map((f) => f.name), (cand.dialogs[t].fields || []).map((f) => f.name)));
    }
    if (m.listApi !== cand.listApi) { any = true; const s = `列表 API ${m.listApi} → ${cand.listApi}`; lines.push(`- ${s}`); changes.push(s); }
    if (!any) lines.push('- 沒有變化');
    if (noiseLines.length) lines.push('', '### 資料內容差異（資料被抓成欄位、種子資料），不算變化', '', ...noiseLines);
    lines.push('', `現有：\`pom/models/${safe(name)}.json\`（${m.generatedAt || '?'}）；重產：\`${path.join(CAND, 'models', safe(name) + '.json')}\``);
  }
  lines.push('', '## 交給誰', '',
    changes.length ? '- 文件員：照上面的變化比對文件（`doc_check.mjs --snap=' + SNAP_NEW.replace(/\\/g, '/') + '`）\n- 業務流程員：頁面物件有變化的，重產受影響的測試' : '- 沒有變化：文件員仍跑一次 doc_check 確認；業務流程員不用重產');
  const out = P.report(name);
  fs.writeFileSync(out, lines.join('\n') + '\n', 'utf8');
  summary.push(`${name}：${changes.length ? changes.join('；') : '沒有變化'}（${out.replace(/\\/g, '/')}）`);
  // ok：拍到、而且（沒有頁面物件，或重產成功）——確認畫面只把 ok 的頁記成今天做過（P17）
  results.push({ url: p, name, change: changes.length ? changes.join('；') : '沒有變化', file: out.replace(/\\/g, '/'), ok: !!snapOk[p] && (NO_POM || !m || !!cand), hasModel: !!m });
  console.log(`📄 ${out}`);
}
fs.writeFileSync(path.join(SNAP_NEW, '結果.json'), JSON.stringify({ run: RUN, snap: SNAP_NEW.replace(/\\/g, '/'), cand: CAND.replace(/\\/g, '/'), pages: results }, null, 1), 'utf8');
console.log(`SUMMARY: 已更版比對 ${PAGES.length} 頁（唯讀）。${summary.join('｜')}。快照 ${SNAP_NEW.replace(/\\/g, '/')}；候選頁面物件 ${CAND.replace(/\\/g, '/')}`);
process.exit(failed ? 1 : 0);
