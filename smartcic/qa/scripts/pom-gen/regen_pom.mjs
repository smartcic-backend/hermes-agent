/**
 * 探索即測試跑完，重產所有頁面物件（pom/models/*.json 列的每一頁），並出一份視窗清單給寫業務流程的人看。
 * 2026-11-03：gen_pom 要一頁一頁下指令，探索完常忘了重產，業務流程拿到的還是舊定位器。
 *
 * 用法（專案根目錄）：node scripts/pom-gen/regen_pom.mjs [--out=reports/<日期>/round/1F_頁面物件.md] [--parallel=3] [--only=網址片段]
 *                     [--cand=pom/候選/<日期>] [--progress=state/materials/<日期>/即時進度.md]
 *   每頁跑 gen_pom.mjs --page --name --out-root=<候選>（原本有指定列表 API 的照帶 --list-api）；gen_pom 會實際打開頁面驗證（唯讀）。
 * 產出：**不覆蓋現有頁面物件**（使用者 11-03）——寫到 pom/候選/<日期>/（models／pages／review／smoke）＋視窗清單 .md。
 *   候選版確認可用後，由人決定要不要換上 pom/pages。
 * 結束碼：0 全部成功；1 有頁失敗（清單上會列）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { paths } from '../lib/paths.mjs';
// fs.cpSync 在這台 Windows 上複製中文檔名會讓 Node 直接崩（結束碼 127、沒訊息，11-18 實測）：一個檔一個檔搬
const copyTree = (from, to) => { for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name), b = path.join(to, e.name); if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copyTree(a, b); } else fs.writeFileSync(b, fs.readFileSync(a)); } };

const args = process.argv.slice(2);
const getArg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = getArg('out', paths.reports(new Date().toLocaleDateString('sv-SE'), 'round', '1F_頁面物件.md'));
const PARALLEL = Math.max(1, Number(getArg('parallel', '3')));
const ONLY = getArg('only', '');
const TODAY = new Date().toLocaleDateString('sv-SE');
const CAND = getArg('cand', path.join('pom', '候選', TODAY));
const PROGRESS = getArg('progress', paths.state('materials', TODAY, '即時進度.md'));
const progress = (done, total, last) => {
  try {
    fs.mkdirSync(path.dirname(PROGRESS), { recursive: true });
    fs.writeFileSync(PROGRESS, ['# 頁面物件重產進度', '', `更新：${new Date().toLocaleString('sv-SE')}`, '', `範圍：${ONLYS.length ? ONLYS.join('、') : '全部'}`, '',
      `重產頁面物件（寫到 ${CAND}，不覆蓋 pom/pages）：${'█'.repeat(Math.round((done / Math.max(1, total)) * 10)).padEnd(10, '░')} ${done}/${total}`,
      '', last ? `最後做完：${last}` : ''].join('\n'), 'utf8');
  } catch {}
};

// --only 可以給好幾個（逗號分隔），例：--only=/vms/,/fwaudit/
const ONLYS = ONLY.split(',').map((s) => s.trim()).filter(Boolean);
// --skip-fresh：候選裡這頁的模型比這輪探索結果新（模組跑完時已經先產過）就跳過，最後一步只補沒產的
const SKIP_FRESH = args.includes('--skip-fresh');
const safeOf = (p) => p.replace(/^\//, '').replace(/[^a-zA-Z0-9_一-鿿-]/g, '_');
const fresh = (m) => {
  try {
    const cand = fs.statSync(path.join(CAND, 'models', `${m.name.replace(/[\\/:*?"<>|]/g, '_')}.json`)).mtimeMs;
    const deep = fs.statSync(paths.state('materials', TODAY, '_deep', `${safeOf(m.page)}.json`)).mtimeMs;
    return cand > deep;
  } catch { return false; }
};
const models = fs.readdirSync(path.join('pom', 'models')).filter((f) => f.endsWith('.json'))
  .map((f) => { try { return JSON.parse(fs.readFileSync(path.join('pom', 'models', f), 'utf8')); } catch { return null; } })
  // --changed-only 給的是完整頁面網址：要完全相同（includes 會連到名字開頭一樣的別頁）；含 # 的完整網址也一律完全相同（11-27 P5／P6：update_page_check 傳完整網址）
  .filter((m) => m?.page && m?.name && (!ONLYS.length || ONLYS.some((o) => (args.includes('--changed-only') || o.includes('#') ? m.page === o : m.page.includes(o)))) && !(SKIP_FRESH && fresh(m)));

// --changed-only（11-18 使用者：探索幾頁只重產那幾頁，而且有不一樣或新內容才更新）：先產到暫存，
// 跟現有 pom/models 比（不看 generatedAt、sources），一樣就丟掉、不進候選
const CHANGED_ONLY = args.includes('--changed-only');
const fileOf = (m) => `${m.name.replace(/[\/:*?"<>|]/g, '_')}.json`;
// 不算變化：產生時間、資料來源路徑、單號（A20261118-00008）、日期——每次探索都不同（11-18 實測）
const comparable = (m) => { const { generatedAt, sources, ...rest } = m || {}; return JSON.stringify(rest, (k, v) => (k === 'source' ? undefined : v))
  .replace(/[A-Z]{0,3}\d{8}-\d+/g, '#').replace(/\d{4}[-/]\d{2}[-/]\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/g, '#'); };
const run = (m) => new Promise((resolve) => {
  const root = CHANGED_ONLY ? fs.mkdtempSync(path.join(os.tmpdir(), 'regen_pom_')) : CAND;
  const a = ['scripts/pom-gen/gen_pom.mjs', `--page=${m.page}`, `--name=${m.name}`, `--out-root=${root}`];
  // 原本靠 --list-api 指定的（W 類不分頁頁面）：模型裡有 listApi、但錄製資料抓不到的，照帶
  // 〔11-12〕有錄製也照帶：IPAM 變更歷程後來多了 _docs-capture 的探針錄製（沒打到列表 API），只看「有沒有錄製」就不帶，
  // listApi 變 null、所有篩選參數學不到。模型裡的 listApi 本來就是上次錄製／實測得到的，帶著不會變差
  if (m.listApi) a.push(`--list-api=${m.listApi}`);
  // 〔12-10〕GET／POST 跟 POST 的查詢內容也要一起帶：只帶 listApi，沒錄製資料的機器會當 GET 重產（個人IP資產查詢 agg-query 回 405、等回應逾時）
  if (m.listApi && m.listMethod === 'POST') {
    a.push('--list-method=POST');
    if (m.listBody) a.push(`--list-body=${JSON.stringify(m.listBody)}`);
  }
  const deepDir = getArg('deep-dir', ''); // 探索結果不在 state/materials 時（探索幾頁），gen_pom 先讀這裡
  const child = spawn(process.execPath, a, { windowsHide: true, env: { ...process.env, MSYS_NO_PATHCONV: '1', ...(deepDir ? { POM_DEEP_DIR: deepDir } : {}) } });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => {
    const r = { m, code, tail: out.trim().split(/\r?\n/).slice(-2).join(' ') };
    if (CHANGED_ONLY) {
      try {
        if (code === 0) {
          let now = null, old = null;
          try { now = JSON.parse(fs.readFileSync(path.join(root, 'models', fileOf(m)), 'utf8')); } catch {}
          try { old = JSON.parse(fs.readFileSync(path.join('pom', 'models', fileOf(m)), 'utf8')); } catch {}
          r.same = !!now && !!old && comparable(now) === comparable(old);
          if (!r.same) copyTree(root, CAND);
        }
      } finally { fs.rmSync(root, { recursive: true, force: true }); }
    }
    resolve(r);
  });
});

// --list-only：不重產，只用候選裡已經產好的模型出清單（run_round 最後彙整全部模組用）
const LIST_ONLY = args.includes('--list-only');
console.log(LIST_ONLY ? `只出清單：${models.length} 頁（讀 ${CAND}）` : `重產頁面物件：${models.length} 頁（同時 ${PARALLEL} 頁），寫到 ${CAND}`);
if (!LIST_ONLY) progress(0, models.length);
const results = LIST_ONLY ? models.map((m) => ({ m, code: fs.existsSync(path.join(CAND, 'models', `${m.name.replace(/[\\/:*?"<>|]/g, '_')}.json`)) ? 0 : 1, tail: '候選裡沒有這頁（重產沒做或失敗）' })) : [];
const q = LIST_ONLY ? [] : [...models];
await Promise.all(Array.from({ length: Math.min(PARALLEL, q.length) }, async () => {
  for (let m; (m = q.shift()); ) {
    const r = await run(m);
    results.push(r);
    console.log(`  ${r.code === 0 ? '✅' : '❌'} ${m.name}${r.code === 0 ? (r.same ? '：跟現有一樣，不更新' : CHANGED_ONLY ? '：有變化，放進候選' : '') : `：${r.tail}`}`);
    progress(results.length, models.length, `${m.name}${r.code === 0 ? '' : '（失敗）'}`);
  }
}));

// 視窗清單：讀重產後的模型
const lines = ['# 頁面物件：視窗與欄位清單', '', `產生：${new Date().toLocaleString('sv-SE')}　頁數 ${results.length}（失敗 ${results.filter((r) => r.code !== 0).length}）`, '',
  `候選頁面物件在 \`${CAND}\`（現有的 pom/pages 沒動）。`, '', '給寫業務流程的人：每頁探索走到的視窗、抓到的欄位（label〔種類、必填〕）和按鈕。頁面物件用 `填視窗(標題, {欄位: 值})`、`按視窗按鈕(標題, 按鈕)`。',
  '沒列的視窗＝探索沒走到（表單送不出去、資料不夠、點擊上限），要補的話告訴維護探索的 session。', ''];
for (const r of results.sort((a, b) => a.m.page.localeCompare(b.m.page))) {
  let m = null;
  try { m = JSON.parse(fs.readFileSync(path.join(CAND, 'models', `${r.m.name.replace(/[\\/:*?"<>|]/g, '_')}.json`), 'utf8')); } catch {}
  const dialogs = Object.entries(m?.dialogs || {});
  lines.push(`## ${r.m.name}（\`${r.m.page}\`）${r.code === 0 ? (r.same ? '　跟現有一樣，沒更新' : '') : ' ❌ 重產失敗'}`, '');
  if (r.same) continue;
  if (r.code !== 0) lines.push(`- 失敗：${r.tail}`);
  if (!dialogs.length) lines.push('- （探索沒走到任何有標題的視窗）');
  for (const [t, d] of dialogs) {
    const fields = d.fields.map((f) => `${f.name}〔${f.kind || f.role || '?'}${f.required ? '、必填' : ''}〕`).join('、') || '（沒有抓到欄位）';
    lines.push(`- **${t}**（${d.openedBy.join(' → ')}${d.wrote ? '，探索有送出成功' : ''}）`, `  - 欄位 ${d.fields.length}：${fields}`, `  - 按鈕：${d.buttons.join('、') || '（無）'}`);
  }
  lines.push('');
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, lines.join('\n'), 'utf8');
console.log(`視窗清單：${OUT}`);
setTimeout(() => process.exit(results.some((r) => r.code !== 0) ? 1 : 0), 200);
