/**
 * Page Object 產生器（列表型頁面）
 *
 * 輸入（都是已經有的資料，不呼叫 AI 模型）：
 *   1. state/filter-discovery/*.jsonl —— 人工錄製腳本執行時被動記下的：篩選框怎麼開、欄位、
 *      欄位對應的查詢 API 參數、切分頁打的 API 與狀態值。可信度最高（人真的這樣操作過）。
 *   2. state/deep-explore/<頁>.json —— 自動探索記下的：每個分頁有哪些列操作（按鈕圖示）、
 *      點了會開什麼彈窗。可信度中等（機器點的）。
 *   3. 實際打開頁面驗證（--no-probe 可跳過）：分頁籤與 #pane-<狀態值> 對不對得上、篩選面板
 *      實際有哪些欄位、每個列操作按鈕滑鼠移上去的提示文字（拿來當方法名稱，不用猜）。
 *
 * 輸出：
 *   pom/models/<頁名>.json          合併後的頁面模型（每一項標來源、有沒有實測過）
 *   pom/pages/<頁名>頁.ts            Page Object（只有設定＋型別，邏輯在 pom/lib/ListPage.ts）
 *   pom/review/<頁名>.md             人工審核單：只列需要人判斷的項目
 *   tests/specs/_pom_smoke/<頁名>.smoke.spec.ts   冒煙測試：每個唯讀方法實際跑一次
 *
 * 用法（專案根目錄；Git Bash 加 MSYS_NO_PATHCONV=1）：
 *   node scripts/pom-gen/gen_pom.mjs --page="/assetsmanager/#/assetsManager/userIpAllotment/apply" --name=IP配發申請 [--no-probe]
 *   W 類（不分頁）頁面加 --list-api=/assetsmanagerapi/assetsmanager/device-os/ 指定列表 API
 *
 * 原則：沒有資料支撐的東西不產生、不猜（例如沒錄過的日期欄位），在審核單上標「未產生＋原因」。
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from '../lib/env.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
loadEnv();

const args = process.argv.slice(2);
const getArg = (n, d) => {
  const h = args.find((a) => a.startsWith(`--${n}=`));
  return h ? h.slice(n.length + 3) : d;
};
const PAGE = getArg('page');
const NAME = getArg('name');
const PROBE = !args.includes('--no-probe');
// W 類（一次載入全部、前端分頁篩選）的列表 API 不帶 page/size，錄製資料推不出來：由呼叫端指定
// （scripts/pom-gen/classify_list_pages.mjs 的分類表裡有每頁的「不分頁」API）
const LIST_API = getArg('list-api');
// 跟 --list-api 一起給：舊模型的 GET／POST 與 POST 查詢內容（regen_pom 照帶，12-10）。錄製資料推得出來的以錄製為準
const LIST_METHOD = LIST_API ? getArg('list-method') : null;
const LIST_BODY = (() => { try { return LIST_METHOD === 'POST' && getArg('list-body') ? JSON.parse(getArg('list-body')) : null; } catch { return null; } })();
if (!PAGE || !NAME) {
  console.error('用法：node scripts/pom-gen/gen_pom.mjs --page="/模組/#/路由" --name=頁名 [--no-probe]');
  process.exit(1);
}
// --out-root=資料夾：產出寫到這裡的 models／pages／review／smoke，不動 pom/ 和 tests/（11-03：每輪重產先當候選，不覆蓋現有頁面物件）
const OUT_ROOT = getArg('out-root') ? path.resolve(getArg('out-root')) : null;
const DIR = OUT_ROOT
  ? { models: path.join(OUT_ROOT, 'models'), pages: path.join(OUT_ROOT, 'pages'), review: path.join(OUT_ROOT, 'review'), smoke: path.join(OUT_ROOT, 'smoke') }
  : { models: path.join(ROOT, 'pom', 'models'), pages: path.join(ROOT, 'pom', 'pages'), review: path.join(ROOT, 'pom', 'review'), smoke: path.join(ROOT, 'tests', 'specs', '_pom_smoke') };
const importPath = (from, to) => { const r = path.relative(from, to).split(path.sep).join('/'); return r.startsWith('.') ? r : `./${r}`; };
const routeOf = (url) => {
  try {
    const u = new URL(url);
    return `${u.pathname.replace(/\/$/, '')}${u.hash.split('?')[0]}`;
  } catch {
    return '';
  }
};
const ROUTE = routeOf(`http://x${PAGE}`);

// ───────── 1. 錄製資料（filter-discovery）─────────
function loadRecorded() {
  const dir = paths.state('filter-discovery');
  const events = [];
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl')) : []) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const ev = JSON.parse(line);
        // 只算人工錄製的腳本：tests/specs/ 是 AI 產的測試（記錄器預設開啟，它們跑的時候
        // 也會被記下來），不能當成「人真的這樣操作過」的高可信度來源
        if (routeOf(ev.url) === ROUTE && !/^tests\/(?:_agents_trial|specs)\//.test(ev.spec || '')) events.push(ev);
      } catch {}
    }
  }
  const strip = (l) => (l || '').replace(/^\[(placeholder|表頭)\]/, '').trim();
  const rec = { specs: new Set(), opener: null, fields: {}, listApi: null, listMethod: null, listBody: null, postApi: null, statusParam: null, tabStatus: {}, statuses: new Set() };
  // 篩選框開啟按鈕：取出現最多次、父層有 AdvanceFilter 的那種
  const openerCount = {};
  for (const ev of events) {
    rec.specs.add(ev.spec);
    if (ev.type === 'opener') {
      const parents = ev.trigger.parents || [];
      const box = parents.find((p) => /AdvanceFilter|inputBox|Filter/.test(p));
      const btn = parents.find((p) => p.startsWith('button.'));
      if (box && btn) {
        const sel = `.${box.split('.').filter(Boolean).slice(1).find((c) => /Filter/.test(c)) || 'AdvanceFilter'} ${btn.split('.').slice(0, 3).join('.')}`;
        openerCount[sel] = (openerCount[sel] || 0) + 1;
      }
      for (const c of ev.opened || []) for (const fd of c.fields || []) {
        const label = strip(fd.label);
        if (label && !rec.fields[label]) rec.fields[label] = { type: fd.type, param: null, seen: 'opened' };
      }
    }
  }
  rec.opener = Object.entries(openerCount).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  // POST 查詢（agg-query 這類）：篩選條件在請求內容的 filter_syntax，用 " and " 串起來，例如
  //   "allotted = 'True' and agent_fk__uuid != None and ip = '%10.32.1.232'"
  // 填值後那段條件把值換成 {v} 就是這個欄位的「條件樣板」（ip = '%{v}'）；
  // 沒填任何值之前的第一個分頁查詢，就是這頁的基本條件（listBody）。
  const bodyOf = (a) => {
    try {
      const b = JSON.parse(a.body || '');
      return b && typeof b.filter_syntax === 'string' ? b : null;
    } catch {
      return null;
    }
  };
  const isPagedPost = (a) => a.type === 'api' && a.method === 'POST' && /[?&]page=/.test(a.query || '') && bodyOf(a);
  const firstFill = events.findIndex((e) => e.type === 'fill' && e.label && !/Account|Password/.test(e.label));
  const basePost = events.slice(0, firstFill < 0 ? events.length : firstFill).find(isPagedPost);
  if (basePost) {
    const { path: _p, ...rest } = bodyOf(basePost);
    rec.listBody = rest;
    rec.postApi = basePost.path;
  }
  // 欄位 → API 參數：填/選的值出現在緊接著的查詢參數（GET）或 filter_syntax（POST）裡
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'fill' && ev.label && ev.value) {
      const label = strip(ev.label);
      const v = ev.value.replace(/\(.*\)$/, '').trim();
      for (let j = i + 1; j < Math.min(events.length, i + 12); j++) {
        const a = events[j];
        if (a.type !== 'api') continue;
        let hit = false;
        for (const [k, val] of new URLSearchParams(a.query || '')) {
          if (val && (val === v || val.trim() === v || (val.length >= 3 && v.includes(val)))) {
            rec.fields[label] = { ...(rec.fields[label] || { type: ev.fieldType }), type: ev.fieldType || rec.fields[label]?.type, param: k, seen: 'filled' };
            rec.listApi = rec.listApi || a.path;
            hit = true;
          }
        }
        const body = !hit && a.method === 'POST' ? bodyOf(a) : null;
        const clause = body && v ? body.filter_syntax.split(/ and /i).find((c) => c.includes(`'${v}'`) || c.includes(`'%${v}'`)) : null;
        if (clause) {
          rec.fields[label] = { ...(rec.fields[label] || { type: ev.fieldType }), type: ev.fieldType || rec.fields[label]?.type, param: clause.trim().replace(v, '{v}'), seen: 'filled' };
          rec.listApi = rec.listApi || a.path;
          rec.listMethod = 'POST';
        }
        if (hit || clause || a.method !== 'POST') break;
      }
    }
    if (ev.type === 'api') {
      const q = new URLSearchParams(ev.query || '');
      for (const k of q.keys()) if (/status/i.test(k)) {
        rec.statusParam = k;
        rec.statuses.add(q.get(k));
        const t = (ev.trigger?.text || '').trim();
        if (ev.trigger?.role === 'tab' || /tabs__item/.test(ev.trigger?.classes || '') || (t && t.length <= 6 && !/確認|搜尋|清除/.test(t))) {
          if (t && !rec.tabStatus[t]) rec.tabStatus[t] = q.get(k);
        }
        if (!rec.listApi && q.has(k)) rec.listApi = ev.path;
      }
    }
  }
  // 錄製沒用過篩選的頁面（B 類）上面推不出 listApi：改用這頁出現最多次的「分頁式 GET」（帶 page＋size）。
  // 沒有 listApi，Page Object 開頁時等不到資料回來，冒煙測試會一路等到逾時（2026-10-05）。
  if (!rec.listApi && !rec.postApi) {
    const cnt = {};
    for (const ev of events) {
      if (ev.type !== 'api' || (ev.method || 'GET') !== 'GET' || /^\/authcoreapi\//.test(ev.path || '')) continue;
      const q = new URLSearchParams(ev.query || '');
      if (q.has('page') && q.has('size')) cnt[ev.path] = (cnt[ev.path] || 0) + 1;
    }
    rec.listApi = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }
  return rec;
}

// ───────── 2. 探索資料（deep_explore）─────────
// 11-03：改讀材料包（state/materials/<日期>/_deep/，新的在前），舊位置 state/deep-explore/ 墊底。
// 列操作、工具列用最新的一份；視窗（欄位、按鈕）合併所有份——某一輪沒走到的視窗（資料被刪、表單送不出去）
// 不會把以前走到的洗掉，同一個視窗新的蓋舊的、欄位取聯集
function exploredFiles() {
  const safe = PAGE.replace(/^\//, '').replace(/[^a-zA-Z0-9_一-鿿-]/g, '_');
  const pkgs = paths.state('materials');
  const dates = fs.existsSync(pkgs) ? fs.readdirSync(pkgs).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse() : [];
  // POM_DEEP_DIR：探索幾頁（固定流程）寫在自己的工作資料夾，排最前面（11-18）
  const extra = process.env.POM_DEEP_DIR ? [path.resolve(process.env.POM_DEEP_DIR, `${safe}.json`)] : [];
  return [...extra, ...dates.map((d) => path.join(pkgs, d, '_deep', `${safe}.json`)), paths.state('deep-explore', `${safe}.json`)].filter((f) => fs.existsSync(f));
}
// 視窗的畫面結構（aria 快照）→ 欄位與按鈕。沒有名稱的欄位（label 沒綁到 input）不收：沒名稱就沒有穩定的定位器
const FIELD_ROLES = ['textbox', 'combobox', 'spinbutton', 'radio', 'checkbox', 'switch', 'searchbox'];
// 視窗標題常帶那一列的資料：「編輯IP配發申請表 - A20261103-00005」「網段 192.0.2.128/28 釋回確認」「同步詳細內容：DMZ_2026_test1」。
// 去掉資料才會是同一種視窗（不然每張單一個視窗、定位器綁死資料）
const normTitle = (t) => String(t).trim()
  .replace(/\s+-\s+.+$/, '')
  .replace(/[：:]\s*\S*[\d_]\S*$/, '')
  .replace(/\d{1,3}(\.\d{1,3}){3}(\/\d+)?|[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,}(\/\d+)?/gi, '<IP>')
  .replace(/[A-Z]\d{8}-\d{5}/g, '<單號>')
  .trim();
// 「提醒」「確認」這種大家共用的標題、和沒有標題的視窗：用「怎麼打開的」區分成不同鍵（11-03 業務流程 session：
// 抽單、確認核可、盤點確認、刪除都叫「提醒」，欄位按鈕混在一起；空白標題以前直接丟掉）
const GENERIC_TITLE = /^(提醒|提示|確認|警告|訊息|注意|Warning|Confirm)$/i;
const OPENER_ICON = { 'el-icon-view': '檢視', 'el-icon-edit': '編輯', 'el-icon-delete': '刪除', 'el-icon-download': '下載', 'el-icon-document-copy': '複製', 'icon-recycle': '回收', 'icon-stamp': '審核', 'el-icon-s-check': '變更' };
const openerName = (label) => {
  const icon = /圖示 ([\w-]+)/.exec(label || '')?.[1];
  return icon ? OPENER_ICON[icon] || icon : String(label || '').replace(/^\(勾選第一列\)\s*→?\s*/, '').trim();
};
function dialogsOf(files) {
  const out = {};
  for (const f of files) {
    let j;
    try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    const keyOfPath = new Map(); // 這份裡：打開視窗那一步的路徑 → 視窗鍵（多步驟的後面幾步靠它找到是哪個視窗）
    for (const s of j.screens || []) {
      const m = /^(el-dialog|el-drawer|div\.panel|el-message-box)「(.*)」$/.exec(s.result || '');
      // 多步驟視窗的後面幾步（deep_explore 11-03 起記 stepIn）：併進打開它的那個視窗
      let key = null;
      let kind = m?.[1];
      if (!m && s.stepIn !== undefined && s.aria) {
        for (let n = s.path.length - 1; n > 0 && !key; n--) key = keyOfPath.get(JSON.stringify(s.path.slice(0, n))) || null;
        if (!key || !out[key]) continue;
      } else if (!m || !s.aria) continue;
      if (!key) {
        const title = normTitle(m[2]) || '（無標題）';
        key = GENERIC_TITLE.test(title) || title === '（無標題）' ? `${title}｜${openerName(s.path.at(-1))}` : title;
        keyOfPath.set(JSON.stringify(s.path), key);
      }
      // 欄位：優先用 deep_explore 讀的 el-form-item label（11-03 起有 formFields，label 沒綁到輸入框也抓得到），
      // aria 快照有名稱、label 清單沒有的再補進來（role 用來定位）。不同頁籤裡同名的欄位（員工／主管通知信的「標題」）名稱前面加頁籤
      const ff = s.formFields || [];
      const dup = (x) => ff.filter((y) => y.label === x.label).length > 1;
      const fields = ff.map((x) => ({ name: x.tab && dup(x) ? `${x.tab}›${x.label}` : x.label, kind: x.kind, ...(x.required ? { required: true } : {}),
        ...(x.unlabeled ? { unlabeled: true } : {}), ...(x.tab && dup(x) ? { tab: x.tab } : {}), ...(x.inputs ? { inputs: x.inputs } : {}) }));
      const buttons = [];
      for (const line of s.aria.split('\n')) {
        const a = /^\s*- (\w+) "([^"]+)"/.exec(line);
        if (!a || !a[2].trim()) continue;
        // 表格分頁的「頁」輸入框、上一頁／下一頁不是表單欄位
        if (/^(頁|Page|Go to)$/i.test(a[2].trim())) continue;
        if (FIELD_ROLES.includes(a[1])) {
          // aria 名稱常帶必填星號和冒號（「* 標題 ：」），跟 label「標題」是同一欄：去掉再比，不要重複列（11-03 協辦單 15 欄列成 30 欄）
          const bare = (s) => String(s).replace(/[\s*＊:：]/g, '');
          const hit = fields.find((x) => bare(x.name) === bare(a[2]));
          if (hit) { hit.role = a[1]; hit.ariaName = a[2]; }
          else fields.push({ name: a[2].replace(/^[\s*＊]+|[\s:：]+$/g, ''), role: a[1], ariaName: a[2] });
        } else if (a[1] === 'button' && !/^(關閉此對話框|Close|上一頁|下一頁|Previous|Next)$/i.test(a[2].trim())) buttons.push(a[2].trim());
      }
      const cur = out[key];
      if (!cur) out[key] = { kind, openedBy: s.path, fields, buttons: [...new Set(buttons)], source: path.relative(ROOT, f), wrote: !!s.wrote };
      else {
        // 同一個視窗的下一步、或舊的份：只補還沒有的欄位、按鈕
        if (s.wrote) cur.wrote = true;
        for (const x of fields) if (!cur.fields.some((y) => y.name.replace(/[\s*＊:：]/g, '') === x.name.replace(/[\s*＊:：]/g, ''))) cur.fields.push(x);
        cur.buttons = [...new Set([...cur.buttons, ...buttons])];
      }
    }
  }
  return out;
}
function loadExplored() {
  const files = exploredFiles();
  const f = files[0];
  if (!f) return { rowIcons: {}, toolbar: [], dialogs: {} };
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const rowIcons = {}; // 分頁籤 → { icon → 開出來的結果 }
  const toolbar = new Set();
  for (const s of j.screens) {
    if (!s.path?.length) continue;
    const isTab = s.path.length >= 2 && !/^(row|button):/.test(s.path[0]) && !/[→]/.test(s.path[0]);
    const tab = isTab ? s.path[0] : '(預設)';
    const step = isTab ? s.path[1] : s.path[0];
    const m = /^row:\(圖示 ([^)]+)\)$/.exec(step || '');
    if (m && s.path.length === (isTab ? 2 : 1)) ((rowIcons[tab] ||= {})[m[1].split(/\s+/)[0]] ||= s.result);
    if (step && !/^(row|button):/.test(step) && s.path.length === (isTab ? 2 : 1)) toolbar.add(step);
  }
  return { rowIcons, toolbar: [...toolbar], dialogs: dialogsOf(files), source: path.relative(ROOT, f) };
}

// ───────── 3a. 自己學篩選參數（錄製沒用過的欄位）─────────
// 2026-10-06：B 類頁（資產盤點確認、網段管理…）錄製時沒用過篩選，原本要人去錄一次才知道參數。
// 這裡改成自己試：每個欄位填一個真實值（或選第一個選項）→ 按確認 → 比對列表查詢前後多了哪個參數、
// 值是不是剛填的。只做篩選（唯讀），試完把篩選標籤關掉恢復原狀。查不到就記 null，不猜。
async function learnParams(page, model, panel, fields) {
  const learned = {};
  const todo = fields.filter((f) => f.name && f.kind !== 'date' && !rec.fields[f.name]?.param);
  if (!todo.length) return learned;
  const isPost = model.listMethod === 'POST';
  const listResp = (ms) =>
    page.waitForResponse((r) => r.url().includes(model.listApi) && r.request().method() === (model.listMethod || 'GET'), { timeout: ms }).catch(() => null);
  const condsOf = (req) => {
    if (isPost) {
      let fs = '';
      try { fs = String(req.postDataJSON()?.filter_syntax ?? ''); } catch {}
      return fs.split(/\s+and\s+/).map((c) => c.trim()).filter(Boolean);
    }
    return [...new URL(req.url()).searchParams.entries()].map(([k, v]) => `${k}=${v}`);
  };
  // 基準：目前（沒有篩選）的查詢條件
  const base = new Set();
  const first = listResp(20000);
  await page.reload();
  const r0 = await first;
  if (!r0) return learned;
  for (const c of condsOf(r0.request())) base.add(c);
  // 表格第一列：拿跟欄位同名的表頭那格當真實值
  const table = await page.evaluate(() => {
    // 有分頁籤的頁面每個分頁各有一張表，只看畫面上看得到的那張
    const t = [...document.querySelectorAll('.el-table')].find((e) => e.getBoundingClientRect().width > 0);
    const heads = [...(t?.querySelectorAll('.el-table__header-wrapper th') || [])].map((th) => th.innerText.trim());
    const row = [...(t?.querySelector('.el-table__body-wrapper tbody tr')?.cells || [])].map((td) => td.innerText.trim());
    return { heads, row };
  });
  const sampleFor = (name) => {
    // 「查詢申請IP，請輸入完整IP」→「申請IP」；表頭可能只寫「IP」，所以也接受名稱以表頭結尾
    const n = name.split(/[，,]/)[0].replace(/^(查詢|請輸入|請選擇)\s*/, '').trim();
    let i = table.heads.findIndex((h) => h === n || h === name);
    if (i < 0) i = table.heads.findIndex((h) => h.length >= 2 && n.endsWith(h));
    return i >= 0 && table.row[i] ? table.row[i].split('\n')[0].trim() : null;
  };
  // 一進來就有的預設標籤（個人IP資產查詢的「使用狀態：ALL」…）關了不會重查，只關自己加的
  // 多選下拉選到的值也是 el-tag（藏在收起的面板裡）：只算篩選列上看得到的
  const tags = page.locator('.el-tag:not(.el-select .el-tag)').filter({ visible: true }).filter({ has: page.getByRole('button', { name: '關閉此標籤' }) });
  const tagTexts = async () => (await tags.allInnerTexts()).map((t) => t.trim());
  // 用欄位名稱（「：」前面）認預設標籤：值是後補的，剛載入時可能只有「一級維運」
  const fieldOf = (t) => t.split('：')[0].trim();
  await page.waitForTimeout(2000);
  const defaultTags = new Set((await tagTexts()).map(fieldOf));
  const closeTags = async () => {
    for (let i = 0; i < 10; i++) {
      const texts = await tagTexts();
      const idx = texts.findIndex((t) => !defaultTags.has(fieldOf(t)));
      if (idx < 0) return;
      const w = listResp(20000);
      await tags.nth(idx).getByRole('button', { name: '關閉此標籤' }).click().catch(() => {});
      await w;
      // 關掉的標籤有淡出動畫，等它真的不見再看下一個（不然會再點到它）
      await tags.filter({ hasText: `${fieldOf(texts[idx])}：` }).first().waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    }
  };
  const openPanel = async () => {
    if (await panel.isVisible()) return;
    await page.locator(model.filterOpener).click();
    await panel.waitFor({ timeout: 10000 });
  };
  for (const f of todo) {
    try {
      await openPanel();
      const item = panel.locator('.el-form-item').filter({ hasText: f.name });
      let value;
      let resp;
      if (f.kind === 'select') {
        await item.locator('.el-select').first().click();
        const opt = page.getByRole('option').filter({ visible: true }).first();
        value = ((await opt.innerText()) || '').trim();
        const w = listResp(20000);
        await opt.click();
        resp = await w;
        await panel.getByRole('button', { name: '確認', exact: true }).click().catch(() => {});
      } else {
        // 表格沒有同名欄位就填一個測試字串：只要查詢有送出，看哪個參數帶著它就知道對應（查不到資料沒關係）
        value = sampleFor(f.name) || 'zzlearn1';
        await panel.getByRole('textbox', { name: f.name, exact: true }).fill(value);
        const w = listResp(20000);
        await panel.getByRole('button', { name: '確認', exact: true }).click();
        resp = await w;
      }
      if (!resp) { learned[f.name] = { param: null, why: `填「${value}」按確認後 20 秒內沒有送出列表查詢（可能被前端擋下）` }; await closeTags(); continue; }
      const acct = value.replace(/\(.*\)$/, '');
      const added = condsOf(resp.request()).filter((c) => !base.has(c));
      let param = null;
      if (isPost) {
        const c = added.find((x) => x.includes(acct) || x.includes(value));
        if (c) param = c.replace(c.includes(value) ? value : acct, '{v}');
      } else {
        const hit = added.map((x) => x.split(/=(.*)/s)).find(([, v]) => v === value || v === acct || (v && value.includes(v)));
        if (hit) param = hit[0];
      }
      learned[f.name] = param ? { param, value } : { param: null, why: `查詢送出了，但新增的條件裡找不到「${value}」：${added.join('、') || '（沒有新增條件）'}` };
      await closeTags();
    } catch (e) {
      learned[f.name] = { param: null, why: `試的時候出錯：${String(e.message).split('\n')[0]}` };
      await page.keyboard.press('Escape').catch(() => {});
      await closeTags().catch(() => {});
    }
  }
  return learned;
}

// ───────── 3. 實際打開頁面驗證 ─────────
// 「頁面上方」的元件：在 .mainContent 裡、不在視窗／浮層／表格／分頁列裡。ListPage.頁面上方() 要跟這裡一致
const topXpath = (cls) => `xpath=//*[contains(concat(' ',normalize-space(@class),' '),' ${cls} ') and ancestor::*[contains(concat(' ',normalize-space(@class),' '),' mainContent ')] and not(ancestor::*[contains(@class,'el-dialog') or contains(@class,'el-popper') or contains(@class,'el-table') or contains(@class,'el-pagination') or contains(@class,'el-overlay')])]`;
async function probePageControls(page, model) {
  const res = { pageRadios: {}, pageSelects: {} };
  await page.keyboard.press('Escape'); // 篩選面板實測完可能還開著
  await page.waitForTimeout(300);
  const canLearn = (model.listMethod || 'GET') === 'GET' && !!model.listApi;
  // 點下去之後等列表 API 的請求（不是回應：有些查詢很慢），拿查詢參數
  const nextReq = () => page.waitForRequest((r) => r.url().includes(model.listApi || '\0') && r.method() === 'GET', { timeout: 15000 })
    .then((r) => new URL(r.url()).searchParams).catch(() => null);
  const differ = (a, b) => (a && b ? [...new Set([...a.keys(), ...b.keys()])].filter((k) => k !== 'page' && k !== 'size' && a.get(k) !== b.get(k)) : []);
  const groups = page.locator(topXpath('el-radio-group')).filter({ visible: true });
  for (let gi = 0; gi < (await groups.count()); gi++) {
    const g = groups.nth(gi);
    const radios = g.locator('.el-radio, .el-radio-button');
    const opts = (await radios.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    if (opts.length < 2) continue;
    const checked = await radios.evaluateAll((rs) => rs.findIndex((r) => r.classList.contains('is-checked') || r.classList.contains('is-active')));
    const start = checked >= 0 ? checked : 0;
    // 從原本選的下一個開始繞一圈回到原本那個：每個選項都送過一次查詢
    const order = opts.map((_, i) => (start + 1 + i) % opts.length);
    const seen = {};
    for (const i of order) {
      const w = canLearn ? nextReq() : null;
      await radios.nth(i).click();
      seen[opts[i]] = w ? await w : null;
      await page.waitForTimeout(300);
    }
    const qs = Object.values(seen).filter(Boolean);
    const param = qs.length >= 2 ? differ(qs[0], qs[1])[0] || null : null;
    res.pageRadios[opts.join('／')] = { param, values: Object.fromEntries(opts.map((o) => [o, param ? seen[o]?.get(param) ?? null : null])) };
  }
  const sels = page.locator(topXpath('el-select')).filter({ visible: true });
  for (let si = 0; si < (await sels.count()); si++) {
    const s = sels.nth(si);
    const name = ((await s.locator('.el-select__placeholder').first().textContent({ timeout: 3000 }).catch(() => '')) || '').trim()
      || ((await s.locator('input').first().getAttribute('placeholder').catch(() => '')) || '').trim();
    if (!name || name in res.pageSelects) continue;
    await s.click();
    const items = page.locator('.el-select-dropdown__item').filter({ visible: true });
    await items.first().waitFor({ timeout: 5000 }).catch(() => {});
    const opts = (await items.allInnerTexts()).map((t) => t.trim());
    const cur = Math.max(0, opts.indexOf(name));
    let param = null;
    if (opts.length >= 2) {
      const other = cur === 0 ? 1 : 0;
      let w = canLearn ? nextReq() : null;
      await items.nth(other).click();
      const a = w ? await w : null;
      await page.waitForTimeout(300);
      // 切回原本的選項
      await s.click();
      await items.first().waitFor({ timeout: 5000 }).catch(() => {});
      w = canLearn ? nextReq() : null;
      await items.nth(cur).click();
      const b = w ? await w : null;
      param = differ(a, b)[0] || null;
    } else {
      // 只有 0～1 個選項（例 資產盤點確認「請選擇」盤點沒資料）：沒得換、也不收，關掉下拉
      await page.keyboard.press('Escape');
      continue;
    }
    res.pageSelects[name] = { param, index: si, options: opts.length };
    await page.waitForTimeout(300);
  }
  return res;
}

async function probe(model) {
  const { chromium } = await import('@playwright/test');
  const BASE = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const out = { tabs: {}, noTabIcons: [], pageButtons: [], panelFields: null, rowActionNames: {}, opener: null, errors: [] };
  const waitList = () =>
    page.waitForResponse((r) => model.listApi && r.url().includes(model.listApi) && r.request().method() === (model.listMethod || 'GET'), { timeout: 120000 }).catch(() => null);
  try {
    await page.goto(`${BASE}/login`);
    await page.getByRole('textbox', { name: /Account|帳號/i }).fill(process.env.TEST_USERNAME || '');
    await page.getByRole('textbox', { name: /Password|密碼/i }).fill(process.env.TEST_PASSWORD || '');
    await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
    await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
    // 沒有錄製資料的模組（2026-10-07 其他模組 21 頁）推不出 listApi，自己學篩選參數整段會跳過（100 個欄位只學到 8 個）。
    // 開頁時自己看：帶 page＋size 的 GET 取次數最多的；沒有就取帶 page、body 有 filter_syntax 的 POST（agg-query 類）。
    const seen = [];
    const sniff = (req) => {
      if (!['xhr', 'fetch'].includes(req.resourceType())) return;
      const u = new URL(req.url());
      if (/^\/authcoreapi\//.test(u.pathname)) return;
      seen.push({ method: req.method(), path: u.pathname, q: u.searchParams, body: req.method() === 'POST' ? req.postData() : null });
    };
    if (!model.listApi) page.on('request', sniff);
    let w = waitList();
    await page.goto(`${BASE}${PAGE}`);
    await w;
    if (!model.listApi) {
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      page.off('request', sniff);
      const cnt = {};
      for (const s of seen) if (s.method === 'GET' && s.q.has('page') && s.q.has('size')) cnt[s.path] = (cnt[s.path] || 0) + 1;
      const get = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0];
      // 〔2026-10-13〕弱點管理 › 弱點查詢 是 POST /vmsapi/rapid7/ip-risk-scores/?page=1&size=30、內容 {}，
      // 沒有 filter_syntax；以前只認 agg-query 類，listApi 變 null，冒煙測試等列表等到 120 秒逾時。
      // 沒有 agg-query 類的才退而取「帶 page 的 POST」（不學 listBody：條件不在 filter_syntax，樣板比對用不上）
      const post =
        seen.find((s) => s.method === 'POST' && s.q.has('page') && /filter_syntax/.test(s.body || '')) ||
        seen.find((s) => s.method === 'POST' && s.q.has('page'));
      if (get) model.listApi = get;
      else if (post) {
        model.listApi = post.path;
        model.listMethod = 'POST';
        if (/filter_syntax/.test(post.body || ''))
          try {
            const { path: _p, ...rest } = JSON.parse(post.body);
            model.listBody = rest;
          } catch {}
      }
      if (model.listApi) out.listApiSniffed = `${model.listMethod || 'GET'} ${model.listApi}`;
    }
    // 分頁籤：實際文字、點了之後 #pane-<狀態值> 是否出現
    const tabNames = (await page.getByRole('tab').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    for (const t of tabNames) {
      w = waitList();
      await page.getByRole('tab', { name: t, exact: true }).click();
      const resp = await w;
      const status = resp && model.statusParam ? new URL(resp.url()).searchParams.get(model.statusParam) : null;
      const paneOk = status ? await page.locator(`#pane-${status}`).isVisible().catch(() => false) : false;
      const row = page.locator(`#pane-${status} .el-table__body-wrapper tbody tr`).first();
      const icons = (await row.count())
        ? await row.locator('button').evaluateAll((bs) => bs.map((b) => [...b.querySelectorAll('i,svg')].map((i) => i.getAttribute('class') || '').find(Boolean) || ''))
        : [];
      out.tabs[t] = { status, paneOk, icons };
      // 列操作的提示文字：滑鼠移上去看 tooltip，拿來當方法名稱
      for (const icon of icons.filter(Boolean)) {
        const cls = icon.split(/\s+/)[0];
        await row.locator(`button:has(.${cls})`).hover().catch(() => {});
        await page.waitForTimeout(500);
        const tip = page.getByRole('tooltip').filter({ visible: true }).last();
        const name = ((await tip.textContent().catch(() => '')) || '').trim();
        ((out.rowActionNames[t] ||= {})[cls] = name || null);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(200);
      }
    }
    // 沒有分頁籤的頁（IP資產指派/回收、網段管理…）：以前只照分頁收列操作，這種頁 rowActions 全空（11-03 業務流程 session）。
    // 收在「本頁」。同一頁每列按鈕不一定一樣（已配發才有回收、清除使用有時停用），看前 30 列取聯集，提示文字用沒停用的那顆讀
    if (!tabNames.length) {
      const rows = page.locator('.mainContent .el-table__body-wrapper tbody tr');
      await rows.first().waitFor({ timeout: 15000 }).catch(() => {});
      const n = Math.min(await rows.count(), 30);
      const tips = {};
      for (let i = 0; i < n; i++) {
        const btns = await rows.nth(i).locator('button').evaluateAll((bs) =>
          bs.map((b) => ({ cls: ([...b.querySelectorAll('i,svg')].map((x) => x.getAttribute('class') || '').find(Boolean) || '').split(/\s+/)[0], disabled: b.disabled || b.classList.contains('is-disabled') })));
        for (const { cls, disabled } of btns) {
          if (!cls || cls === 'el-icon') continue; // Element Plus 的 <i class="el-icon"><svg> 只有通用 class，分不出是哪顆
          if (!out.noTabIcons.includes(cls)) out.noTabIcons.push(cls);
          if (disabled || tips[cls]) continue;
          await rows.nth(i).locator(`button:has(.${cls})`).first().hover().catch(() => {});
          await page.waitForTimeout(500);
          tips[cls] = ((await page.getByRole('tooltip').filter({ visible: true }).last().textContent().catch(() => '')) || '').trim() || null;
          await page.mouse.move(0, 0);
          await page.waitForTimeout(200);
        }
      }
      out.rowActionNames['本頁'] = tips;
    }
    // 頁面上方的文字按鈕（新增、匯入資料…）：列進設定，按頁面按鈕() 打錯字編譯就抓得到。名稱前的圖示字元去掉
    out.pageButtons = [...new Set((await page.locator('.mainContent button').evaluateAll((bs) =>
      bs.filter((b) => b.offsetParent && !b.closest('.el-table, .el-dialog, .el-overlay, .el-pagination, .el-tabs__header, .el-popper'))
        .map((b) => (b.innerText || '').trim()))).map((t) => t.replace(/^[^\p{L}\p{N}]+/u, '').trim()).filter((t) => t && t !== '搜尋條件' && !/共\s*\d+\s*列/.test(t)))];
    // W 類：.AdvanceFilter 裡的「關鍵字」框是前端搜尋（不打 API）。試出哪一欄的值搜得到它自己那列：
    // 從第一列的第一個有字的欄位開始試，總筆數 ≥ 1 而且沒有變多就算；試完清掉恢復原狀
    const kw = page.locator('.AdvanceFilter input[placeholder*="關鍵字"]');
    if ((await kw.count()) === 1) {
      const placeholder = await kw.getAttribute('placeholder');
      const totalOf = async () => Number((((await page.getByRole('button', { name: /共\s*\d+\s*列/ }).first().textContent().catch(() => '')) || '').match(/共\s*(\d+)\s*列/) || [])[1] ?? NaN);
      const settle = async (before) => {
        let now = before;
        for (let i = 0; i < 15; i++) {
          await page.waitForTimeout(200);
          now = await totalOf();
          if (now !== before) break;
        }
        return now;
      };
      const table = await page.evaluate(() => {
        const t = [...document.querySelectorAll('.el-table')].find((e) => e.getBoundingClientRect().width > 0);
        const heads = [...(t?.querySelectorAll('.el-table__header-wrapper th') || [])].map((th) => th.innerText.trim());
        const row = [...(t?.querySelector('.el-table__body-wrapper tbody tr')?.cells || [])].map((td) => td.innerText.split('\n')[0].trim());
        return { heads, row };
      });
      const total = await totalOf();
      out.keyword = { placeholder, column: null, tried: [] };
      for (let i = 0; i < table.heads.length && !out.keyword.column; i++) {
        const head = table.heads[i];
        const v = table.row[i];
        if (!head || !v || head === '功能') continue;
        await kw.fill(v);
        await kw.press('Enter');
        const n = await settle(total);
        out.keyword.tried.push(`${head}=「${v}」→ ${n} 筆`);
        if (n >= 1 && n <= total) out.keyword.column = head;
        await kw.fill('');
        await kw.press('Enter');
        await settle(n);
      }
    }
    // 錄製沒用過篩選的頁面（B 類）沒有記到開啟按鈕：用所有列表頁共通的那個（見下方說明），對得到唯一一個才用
    const STD_OPENER = '.AdvanceFilter button.el-button.is-text.el-tooltip__trigger';
    if (!model.filterOpener && (await page.locator(STD_OPENER).count()) === 1) {
      model.filterOpener = STD_OPENER;
      out.openerGuessed = true;
    }
    // 篩選面板實際欄位
    if (model.filterOpener) {
      await page.getByRole('tab', { name: tabNames[0], exact: true }).click().catch(() => {});
      await page.waitForTimeout(800);
      // 錄製只記到「button.el-button.is-text」；P 類頁的篩選列有 3 個這種按鈕（篩選圖示、清除、搜尋條件）。
      // 2026-10-06 實測 7 個列表頁：打得開篩選面板的一律是帶 el-tooltip__trigger 的那個，對到多個時用它收窄
      if ((await page.locator(model.filterOpener).count()) > 1 && (await page.locator(`${model.filterOpener}.el-tooltip__trigger`).count()) === 1)
        model.filterOpener = `${model.filterOpener}.el-tooltip__trigger`;
      await page.locator(model.filterOpener).click();
      const panel = page.getByRole('tooltip').filter({ has: page.getByRole('button', { name: '確認', exact: true }) });
      await panel.waitFor({ timeout: 10000 });
      out.opener = true;
      out.panelFields = await panel.evaluate((root) =>
        [...root.querySelectorAll('.el-form-item')].map((fi) => {
          const sel = fi.querySelector('.el-select');
          const dates = fi.querySelectorAll('.el-date-editor').length;
          const input = fi.querySelector('input:not([readonly]), textarea');
          const label = (fi.querySelector('.el-form-item__label')?.textContent || '').trim();
          // 只讀提示字：選項清單就渲染在下拉框裡，讀整塊 textContent 會把幾百個選項一起讀進來
          // Element Plus 的 .el-select__placeholder 沒值時顯示提示字（帶 is-transparent），有值時顯示「選到的值」。
          // 〔實測 2026-10-06〕個人IP資產查詢、資產盤點確認的一級維運一進來就選好登入者，IP資產指派/回收有「ALL」，
          // 把值當欄位名稱會產生叫「admin(danielhtlin)」的欄位、還定位到別的下拉。有值時改用標籤，沒標籤就不產生。
          if (sel) {
            const ph = sel.querySelector('.el-select__placeholder');
            const shown = (ph?.textContent || '').trim();
            const preset = !!ph && !ph.classList.contains('is-transparent') && !!shown;
            return preset ? { kind: 'select', name: label, preset: shown } : { kind: 'select', name: shown || label };
          }
          if (dates) return { kind: 'date', name: label };
          return { kind: 'text', name: input?.getAttribute('placeholder') || input?.getAttribute('aria-label') || label };
        }),
      );
      out.learned = await learnParams(page, model, panel, out.panelFields);
    }
    // 列表上方的切換鈕（radio）與下拉：不在篩選面板、不在視窗／表格裡，例 IPAM固網管理 › 變更歷程 的「網段配發／Pool管理」「全部操作類型」。
    // 〔11-12〕以前只讀分頁籤和篩選面板，這種條件整個漏掉（連候選版也沒有）。逐個選項點一次，看列表 API 哪個參數跟著變；
    // 試完切回原本的選項（唯讀：只觸發查詢）。定位規則跟 ListPage.頁面上方() 同一條 xpath，順序才對得上。
    // 放在最後：點過下拉／切換會改變頁面狀態，放前面會干擾關鍵字、篩選面板的實測（11-12 資產盤點確認的參數全變 low）。
    // 失敗只記在 notes，不算實測錯誤
    Object.assign(out, await probePageControls(page, model).catch((e) => ({ pageControlsError: String(e.message).split(/\r?\n/)[0] })));
  } catch (e) {
    out.errors.push(String(e.message).split('\n')[0]);
  } finally {
    await browser.close();
  }
  return out;
}

// ───────── 4. 合併成頁面模型 ─────────
const rec = loadRecorded();
const exp = loadExplored();
const model = {
  name: NAME,
  page: PAGE,
  generatedAt: new Date().toISOString(),
  sources: { recordedSpecs: [...rec.specs], explored: exp.source || null, probed: PROBE },
  listApi: LIST_API || rec.listApi || rec.postApi,
  // POST 查詢頁：篩選參數是條件樣板（ip = '%{v}'），基本條件在 listBody.filter_syntax
  ...(rec.listMethod === 'POST' || (!rec.listApi && rec.postApi) ? { listMethod: 'POST', listBody: rec.listBody ?? LIST_BODY }
    : LIST_METHOD === 'POST' ? { listMethod: 'POST', listBody: LIST_BODY } : {}),
  statusParam: rec.statusParam,
  filterOpener: rec.opener,
  tabs: {},
  textFields: {},
  selectFields: {},
  skippedFields: [],
  rowActions: {},
  // 視窗（新增／編輯表單、核可對話框）：標題 → { 欄位 [{role,name}], 按鈕 [], 怎麼打開的 }，合併所有材料包
  dialogs: exp.dialogs || {},
  notes: [],
};
const pr = PROBE ? await probe(model) : null;
if (pr?.errors.length) model.notes.push(`實測時發生錯誤：${pr.errors.join('；')}`);
if (pr?.keyword) {
  if (pr.keyword.column) model.keyword = { placeholder: pr.keyword.placeholder, column: pr.keyword.column };
  else model.notes.push(`有前端關鍵字框「${pr.keyword.placeholder}」，但第一列每一欄的值都搜不到自己：${pr.keyword.tried.join('；') || '（表格沒有資料）'}`);
}
if (pr?.listApiSniffed) model.notes.push(`錄製推不出列表 API，開頁時自己看到的：${pr.listApiSniffed}`);
if (pr?.pageControlsError) model.notes.push(`列表上方的切換鈕／下拉實測失敗：${pr.pageControlsError}`);
// 列表上方的切換鈕與下拉（11-12）：實測點過才收；參數沒對到的照樣收（等列表 API 不比對參數），審核單列待確認
for (const [k, v] of Object.entries(pr?.pageRadios || {})) (model.pageRadios ||= {})[k] = { ...v, confidence: v.param ? `high（產生器實測：切換時列表 API 的 ${v.param} 跟著變）` : 'low（切換時沒看到列表 API 參數變化）' };
for (const [k, v] of Object.entries(pr?.pageSelects || {})) (model.pageSelects ||= {})[k] = { ...v, confidence: v.param ? `high（產生器實測：換選項時列表 API 的 ${v.param} 跟著變）` : `low（${v.options < 2 ? '只有一個選項，沒試' : '換選項時沒看到列表 API 參數變化'}）` };
if (pr?.openerGuessed) model.notes.push('錄製沒記到篩選開啟按鈕，用所有列表頁共通的那個（帶 el-tooltip__trigger），實測打得開面板');

// 分頁籤：以實測為準，錄製資料互相印證
const tabSource = pr && Object.keys(pr.tabs).length ? pr.tabs : Object.fromEntries(Object.entries(rec.tabStatus).map(([t, s]) => [t, { status: s }]));
for (const [t, info] of Object.entries(tabSource)) {
  model.tabs[t] = {
    status: info.status,
    verified: !!info.paneOk,
    recorded: rec.tabStatus[t] ? rec.tabStatus[t] === info.status : null,
  };
}

// 篩選欄位：實測面板為主，錄製的 API 參數補上
// 實測過、而且這頁沒有篩選面板（W 類）就沒有篩選欄位：錄製資料裡的填寫是「新增／編輯」彈窗的欄位，
// 不是篩選（2026-10-06 作業系統管理的「名稱、供應商…」被當成篩選欄位）。沒實測或實測出錯才退回用錄製資料。
const probedOk = pr && !pr.errors.length;
const panelFields = pr?.panelFields || (probedOk ? [] : null) || Object.entries(rec.fields).map(([n, f]) => ({ kind: f.type === 'select' ? 'select' : f.type === 'date' ? 'date' : 'text', name: n }));
for (const f of panelFields) {
  // 面板上沒有提示字也沒有標籤的輸入框（P 類頁的「標籤」這類）用名稱定位不到，產生出來會是一個叫 "" 的欄位
  if (!f.name) {
    model.skippedFields.push(
      f.preset
        ? { name: `（預設選了「${f.preset}」的下拉）`, reason: '一進來就帶了值，提示字被值蓋掉，又沒有標籤，無法用名稱定位；要測的話請人確認它是什麼欄位' }
        : { name: '（沒有名稱的輸入框）', reason: '沒有提示字、標籤或 aria-label，無法用名稱定位；要測的話請人確認它是什麼欄位' },
    );
    continue;
  }
  const r = rec.fields[f.name];
  if (f.kind === 'date') {
    model.skippedFields.push({ name: f.name, reason: '錄製腳本沒用過日期篩選，不知道要填的格式和送出的參數，不猜' });
    continue;
  }
  const l = pr?.learned?.[f.name];
  const entry = r?.param
    ? { param: r.param, confidence: 'high（錄製時看過值送進這個參數）' }
    : l?.param
      ? { param: l.param, confidence: `high（產生器實測：填「${l.value}」按確認後送進這個參數）` }
      : { param: null, confidence: `low（面板上有，但錄製沒用過${l ? '；產生器試過：' + l.why : ''}，只等列表 API 不比對參數）` };
  (f.kind === 'select' ? model.selectFields : model.textFields)[f.name] = entry;
}

// 列操作：實測的提示文字當名稱；沒提示就用圖示對照表，並標待確認
const ICON_NAME = { 'el-icon-view': '檢視', 'el-icon-edit': '編輯', 'el-icon-delete': '刪除', 'el-icon-download': '下載', 'el-icon-document-copy': '複製', 'icon-recycle': '回收', 'icon-stamp': '審核', 'el-icon-s-check': '變更', 'icon-clear-use': '清除使用' };
// 沒分頁籤的頁收在「本頁」（ListPage.列操作 沒分頁籤時讀這個鍵）：實測看到的＋探索點過的取聯集
const noTab = !Object.keys(model.tabs).length;
const tabsForActions = pr && !noTab ? Object.entries(pr.tabs) : Object.entries(exp.rowIcons).filter(([t]) => !noTab || t === '(預設)').map(([t, icons]) => [noTab ? '本頁' : t, { icons: Object.keys(icons) }]);
if (noTab && pr) {
  const i = tabsForActions.findIndex(([t]) => t === '本頁');
  const icons = [...new Set([...(pr.noTabIcons || []), ...(i >= 0 ? tabsForActions[i][1].icons : [])])];
  if (i >= 0) tabsForActions[i][1].icons = icons;
  else if (icons.length) tabsForActions.push(['本頁', { icons }]);
}
for (const [t, info] of tabsForActions) {
  for (const icon of (info.icons || []).filter(Boolean)) {
    const cls = icon.split(/\s+/)[0];
    if (cls === 'el-icon') continue;
    const tip = pr?.rowActionNames?.[t]?.[cls];
    const name = tip || ICON_NAME[cls] || cls;
    const explored = exp.rowIcons[t === '本頁' || t === Object.keys(model.tabs)[0] ? '(預設)' : t]?.[cls] || null;
    (model.rowActions[t] ||= {})[name] = { icon: cls, nameFrom: tip ? '滑鼠提示文字（實測）' : ICON_NAME[cls] ? '圖示對照表（待確認）' : '圖示 class（待確認）', explored };
  }
}

// ───────── 5. 輸出 ─────────
// 頁名直接拿來當檔名和程式識別字會出事：「IP資產明細編輯(Excel)」的括號在識別字裡是語法錯誤，
// 而且一支語法錯誤的測試檔會讓整個 agents-trial project 一個測試都載入不了（2026-10-05 踩到）；
// 「IP資產指派/回收」的斜線在檔名裡會變成資料夾。
const fileBase = NAME.replace(/[\\/:*?"<>|]/g, '_');
const ID = NAME.replace(/[^\p{L}\p{N}_$]/gu, '_');
const className = `${ID}頁`;
const pageFile = `${fileBase}頁`;
for (const d of Object.values(DIR)) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(DIR.models, `${fileBase}.json`), JSON.stringify(model, null, 2), 'utf8');

const q = (s) => JSON.stringify(s);
const union = (keys) => (keys.length ? keys.map(q).join(' | ') : 'never');
const tabsObj = Object.fromEntries(Object.entries(model.tabs).map(([t, v]) => [t, v.status]));
const textObj = Object.fromEntries(Object.entries(model.textFields).map(([k, v]) => [k, v.param]));
const selObj = Object.fromEntries(Object.entries(model.selectFields).map(([k, v]) => [k, v.param]));
const actObj = Object.fromEntries(Object.entries(model.rowActions).map(([t, acts]) => [t, Object.fromEntries(Object.entries(acts).map(([n, a]) => [n, a.icon]))]));
const pageButtons = pr?.pageButtons || [];
// 列表上方的切換鈕／下拉（11-12）：設定只放 ListPage 用得到的（參數、選項值、第幾個下拉）
const radioObj = Object.fromEntries(Object.entries(model.pageRadios || {}).map(([k, v]) => [k, { param: v.param, values: v.values }]));
const pageSelObj = Object.fromEntries(Object.entries(model.pageSelects || {}).map(([k, v]) => [k, { param: v.param, index: v.index }]));
const radioOpts = [...new Set(Object.values(radioObj).flatMap((v) => Object.keys(v.values)))];
const allActions = [...new Set(Object.values(model.rowActions).flatMap((a) => Object.keys(a)))];

const ts = `// 由 scripts/pom-gen/gen_pom.mjs 產生（${model.generatedAt.slice(0, 10)}）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 ${model.sources.recordedSpecs.length} 支、探索結果 ${model.sources.explored ? '有' : '無'}、實際打開頁面驗證 ${PROBE ? '有' : '無'}。
// 需要人確認的項目見 pom/review/${fileBase}.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '${importPath(DIR.pages, path.join(ROOT, 'pom', 'lib', 'ListPage'))}';

export const ${ID}設定: ListPageConfig = ${JSON.stringify(
  { path: PAGE, listApi: model.listApi, ...(model.listMethod === 'POST' ? { listMethod: 'POST' } : {}), statusParam: model.statusParam, tabs: tabsObj, filterOpener: model.filterOpener, textFields: textObj, selectFields: selObj, rowActions: actObj, ...(pageButtons.length ? { pageButtons } : {}), ...(radioOpts.length ? { pageRadios: radioObj } : {}), ...(Object.keys(pageSelObj).length ? { pageSelects: pageSelObj } : {}), ...(model.keyword ? { keywordPlaceholder: model.keyword.placeholder } : {}), ...(Object.keys(model.dialogs).length ? { dialogs: Object.fromEntries(Object.entries(model.dialogs).map(([t, d]) => [t, { fields: d.fields, buttons: d.buttons }])) } : {}) },
  null,
  2,
)};

export type ${ID}分頁 = ${union(Object.keys(tabsObj))};
export type ${ID}文字欄位 = ${union(Object.keys(textObj))};
export type ${ID}下拉欄位 = ${union(Object.keys(selObj))};
export type ${ID}列操作 = ${union(allActions)};
export type ${ID}視窗 = ${union(Object.keys(model.dialogs))};
export type ${ID}頁面按鈕 = ${union(pageButtons)};
${radioOpts.length ? `export type ${ID}頁面切換 = ${union(radioOpts)};
` : ''}${Object.keys(pageSelObj).length ? `export type ${ID}頁面下拉 = ${union(Object.keys(pageSelObj))};
` : ''}
export class ${className} extends ListPage {
  constructor(page: Page) {
    super(page, ${ID}設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: ${ID}分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: ${ID}文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: ${ID}下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: ${ID}下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: ${ID}列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: ${ID}視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: ${ID}視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: ${ID}頁面按鈕) { return super.按頁面按鈕(名稱); }
${radioOpts.length ? `  override 切換頁面選項(選項: ${ID}頁面切換) { return super.切換頁面選項(選項); }
` : ''}${Object.keys(pageSelObj).length ? `  override 選頁面下拉(名稱: ${ID}頁面下拉, 選項: string) { return super.選頁面下拉(名稱, 選項); }
  override 讀取頁面下拉選項(名稱: ${ID}頁面下拉) { return super.讀取頁面下拉選項(名稱); }
` : ''}}
`;
fs.writeFileSync(path.join(DIR.pages, `${pageFile}.ts`), ts, 'utf8');

// 審核單：只列需要人判斷的
const lines = [];
lines.push(`# ${NAME} Page Object 審核單`, '', `產生時間：${model.generatedAt}　頁面：\`${PAGE}\``, '');
lines.push(`來源：錄製腳本 ${model.sources.recordedSpecs.map((s) => '`' + s + '`').join('、') || '（無）'}；探索 ${model.sources.explored ? '`' + model.sources.explored + '`' : '（無）'}；實測 ${PROBE ? '有' : '無'}`, '');
if (model.notes.length) lines.push('## ⚠️ 產生時的問題', '', ...model.notes.map((n) => `- ${n}`), '');
lines.push('## 要你確認的項目', '');
const todo = [];
for (const [t, v] of Object.entries(model.tabs)) if (!v.verified || v.recorded === false) todo.push(`- 分頁「${t}」→ 狀態值 \`${v.status}\`：${!v.verified ? '實測時對不到 #pane-' + v.status : ''}${v.recorded === false ? '跟錄製資料不一致' : ''}`);
for (const [k, v] of Object.entries({ ...model.textFields, ...model.selectFields })) if (!v.param) todo.push(`- 篩選欄位「${k}」：${v.confidence}`);
for (const [t, acts] of Object.entries(model.rowActions)) for (const [n, a] of Object.entries(acts)) if (!/實測/.test(a.nameFrom)) todo.push(`- 分頁「${t}」列操作「${n}」（圖示 \`${a.icon}\`）：名稱來自${a.nameFrom}`);
for (const [k, v] of Object.entries({ ...(model.pageRadios || {}), ...(model.pageSelects || {}) })) if (!v.param) todo.push(`- 列表上方「${k}」：${v.confidence}`);
if (!model.filterOpener) todo.push('- 找不到進階篩選的開啟按鈕');
lines.push(...(todo.length ? todo : ['（沒有需要確認的項目）']), '');
lines.push('## 沒有產生的項目', '', ...(model.skippedFields.length ? model.skippedFields.map((f) => `- 「${f.name}」：${f.reason}`) : ['（無）']), '');
lines.push('## 已實測、高可信度（不用逐條看）', '');
for (const [t, v] of Object.entries(model.tabs)) if (v.verified) lines.push(`- 分頁「${t}」→ \`${v.status}\``);
for (const [k, v] of Object.entries({ ...model.textFields, ...model.selectFields })) if (v.param) lines.push(`- 篩選欄位「${k}」→ API 參數 \`${v.param}\``);
for (const [t, acts] of Object.entries(model.rowActions)) for (const [n, a] of Object.entries(acts)) if (/實測/.test(a.nameFrom)) lines.push(`- 分頁「${t}」列操作「${n}」（\`${a.icon}\`）${a.explored ? '→ 探索時開出 ' + a.explored : ''}`);
for (const [k, v] of Object.entries(model.pageRadios || {})) if (v.param) lines.push(`- 列表上方切換「${k}」→ API 參數 \`${v.param}\`（${Object.entries(v.values).map(([o, x]) => `${o}=${x}`).join('、')}）`);
for (const [k, v] of Object.entries(model.pageSelects || {})) if (v.param) lines.push(`- 列表上方下拉「${k}」→ API 參數 \`${v.param}\``);
const dlg = Object.entries(model.dialogs);
lines.push('', '## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）', '');
if (!dlg.length) lines.push('（探索沒走到任何有標題的視窗）');
for (const [t, d] of dlg) lines.push(`- 「${t}」（${d.openedBy.join(' → ')}${d.wrote ? '，送出過' : ''}）：欄位 ${d.fields.map((f) => `${f.name}〔${f.kind || f.role}${f.required ? '、必填' : ''}〕`).join('、') || '（沒有抓到欄位）'}；按鈕 ${d.buttons.join('、') || '（無）'}；來源 \`${d.source}\``);
lines.push('', '## 驗收', '', '```', `npx playwright test --project=agents-trial tests/specs/_pom_smoke/${fileBase}.smoke.spec.ts --workers=1`, '```', '');
fs.writeFileSync(path.join(DIR.review, `${fileBase}.md`), lines.join('\n'), 'utf8');

// 冒煙測試：只跑唯讀方法；每個分頁、每個欄位、每個「檢視/下載」類列操作各跑一次
const firstTab = Object.keys(tabsObj)[0];
// 只測「有篩選面板、而且錄製時看過參數」的欄位：沒參數的欄位不知道前端會怎麼處理
// （2026-10-05：「查詢申請IP，請輸入完整IP」填了假值，前端擋下來不送查詢，測試等到逾時）
const textKeys = model.filterOpener ? Object.keys(textObj).filter((k) => textObj[k]) : [];
// 完全比對的參數（沒有 __icontains／__contains、條件樣板沒有 %）要給完整的值：給一半查不到，
// 有些欄位前端還會先擋（2026-10-06 IP資產明細變更的「IP」→ 參數 ip，填一半就等到逾時）
const exactKeys = textKeys.filter((k) => !/__i?contains$/.test(textObj[k]) && !/%/.test(textObj[k]));
const selKeys = model.filterOpener ? Object.keys(selObj).filter((k) => selObj[k]) : [];
const untested = [...Object.keys(textObj), ...Object.keys(selObj)].filter((k) => !textKeys.includes(k) && !selKeys.includes(k));
const readonlyActs = Object.entries(actObj).flatMap(([t, a]) => Object.entries(a).filter(([, icon]) => /view|download/.test(icon)).map(([n]) => [t, n]));
const smoke = `// 由 scripts/pom-gen/gen_pom.mjs 產生：${className} 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
${untested.length ? `// 沒測的篩選欄位（${model.filterOpener ? '錄製沒看過 API 參數' : '這頁沒有進階篩選面板'}）：${untested.join('、')}\n` : ''}import { test, expect } from '@playwright/test';
import { ${className} } from '${importPath(DIR.smoke, path.join(DIR.pages, pageFile))}';

test.describe('${className} 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
${Object.keys(tabsObj).map((t) => `    await test.step('分頁 ${t}', async () => {
      await p.切換分頁(${q(t)});
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      const total = await p.讀取總筆數();
      const rows = await p.讀取資料列();
      expect(total).toBeGreaterThanOrEqual(rows.length);
    });`).join('\n')}
  });
${textKeys.length ? `
  test('文字篩選：用第一列的值篩、移除標籤', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    const heads = await p.讀取表頭();
    for (const 欄位 of ${JSON.stringify(textKeys)} as const) {
      await test.step(欄位, async () => {
        const col = heads.includes(欄位) ? (await p.讀取欄位值(欄位))[0] : undefined;${exactKeys.length ? `
        const 完全比對 = (${JSON.stringify(exactKeys)} as string[]).includes(欄位);
        // 完全比對的欄位沒有真實值可用就不測（假值可能被前端擋下、不送查詢）
        if (完全比對 && !col) { test.info().annotations.push({ type: '略過', description: \`\${欄位}：表格沒有同名欄位，拿不到完整的真實值\` }); return; }
        // 取前半段要 trim：「QA-SEED 回收」切一半是「QA-SEED 」，畫面標籤會去掉結尾空白，比對不到（2026-10-28）
        const 值 = 完全比對 ? col! : col ? col.slice(0, Math.max(3, Math.ceil(col.length / 2))).trim() : 'zz_smoke_not_exist';` : `
        // 取前半段要 trim：「QA-SEED 回收」切一半是「QA-SEED 」，畫面標籤會去掉結尾空白，比對不到（2026-10-28）
        const 值 = col ? col.slice(0, Math.max(3, Math.ceil(col.length / 2))).trim() : 'zz_smoke_not_exist';`}
        await p.篩選文字(欄位, 值);
        // 標籤用的是簡稱（欄位「請輸入 IP」→ 標籤「IP：值」），所以檢查標籤裡有篩選的值，不檢查欄位名稱
        expect(await p.讀取篩選標籤()).toContainEqual(expect.stringContaining(值));
        await p.移除全部篩選();
        // 回到開啟時的樣子：預設標籤（頁面本來就帶的條件）還在、自己加的都移掉；用欄位名稱比，預設標籤的值可能後補
        const 欄名 = (ts: string[]) => ts.map((t) => t.split('：')[0]!.trim());
        expect(欄名(await p.讀取篩選標籤())).toEqual(欄名(p.讀取預設標籤()));
      });
    }
  });
` : ''}${selKeys.length ? `
  test('下拉篩選：選第一個選項、移除標籤', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    for (const 欄位 of ${JSON.stringify(selKeys)} as const) {
      await test.step(欄位, async () => {
        const opts = await p.讀取下拉選項(欄位);
        expect(opts.length).toBeGreaterThan(0);
        const 帳號 = opts[0].replace(/\\(.*\\)$/, '');
        await p.篩選下拉(欄位, 帳號);
        expect(await p.讀取篩選標籤()).toContainEqual(expect.stringContaining(帳號));
        await p.移除全部篩選();
      });
    }
  });
` : ''}${radioOpts.length || Object.keys(pageSelObj).length ? `
  test('列表上方的切換鈕、下拉：每個切換選項、下拉換一個選項再換回來', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
${Object.keys(radioObj).map((g) => `    await test.step(${q('切換 ' + g)}, async () => {
      for (const 選項 of [...${JSON.stringify(Object.keys(radioObj[g].values).slice(1))}, ${q(Object.keys(radioObj[g].values)[0])}] as const) {
        await p.切換頁面選項(選項);
        expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      }
    });`).join('\n')}
${Object.keys(pageSelObj).map((k) => `    await test.step(${q('下拉 ' + k)}, async () => {
      const opts = await p.讀取頁面下拉選項(${q(k)});
      expect(opts.length).toBeGreaterThan(0);
      test.skip(opts.length < 2, '只有一個選項');
      await p.選頁面下拉(${q(k)}, opts[1]);
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      await p.選頁面下拉(${q(k)}, opts[0]);
    });`).join('\n')}
  });
` : ''}${readonlyActs.length ? `
  test('唯讀列操作：打開彈窗、讀標題、關閉', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    for (const [分頁, 動作] of ${JSON.stringify(readonlyActs)} as const) {
      await test.step(\`\${分頁} → \${動作}\`, async () => {
        await p.切換分頁(分頁);
        const rows = await p.讀取資料列();
        test.skip(rows.length === 0, \`\${分頁} 沒有資料列\`);
        await p.列操作(rows[0][0], 動作);
        expect((await p.讀取彈窗標題()).length).toBeGreaterThan(0);
        await p.關閉彈窗();
      });
    }
  });
` : ''}${model.keyword ? `
  test(${JSON.stringify(`前端關鍵字搜尋：用第一列「${model.keyword.column}」的值搜、清掉回到原筆數`)}, async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    const total = await p.讀取總筆數();
    const 值 = (await p.讀取欄位值(${JSON.stringify(model.keyword.column)}))[0]?.split('\\n')[0]?.trim();
    test.skip(!值, '表格沒有資料');
    const n = await p.關鍵字搜尋(值!);
    // 前端搜尋：至少搜得到這一列自己，而且不會比全部還多（產生器實測過這一欄搜得到）
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(total);
    expect(await p.清除關鍵字()).toBe(total);
  });
` : ''}});
`;
fs.writeFileSync(path.join(DIR.smoke, `${fileBase}.smoke.spec.ts`), smoke, 'utf8');

console.log(`✅ ${NAME}`);
console.log(`   分頁 ${Object.keys(tabsObj).length}、文字欄位 ${textKeys.length}、下拉欄位 ${selKeys.length}、未產生 ${model.skippedFields.length}、列操作 ${allActions.length} 種、列表上方切換 ${Object.keys(radioObj).length}／下拉 ${Object.keys(pageSelObj).length}`);
const shown = (p) => path.relative(ROOT, p).split(path.sep).join('/');
console.log(`   審核單待確認 ${todo.length} 項 → ${shown(path.join(DIR.review, `${fileBase}.md`))}`);
for (const f of [path.join(DIR.models, `${fileBase}.json`), path.join(DIR.pages, `${pageFile}.ts`), path.join(DIR.review, `${fileBase}.md`), path.join(DIR.smoke, `${fileBase}.smoke.spec.ts`)]) console.log(`   ${shown(f)}`);
