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
import { renderPom } from './render_pom.mjs';
import { 寫頁面區塊 } from '../lib/page_store.mjs';
import { 每頁筆數of錄製 } from '../page_blocks/每頁筆數.mjs';

// 每頁都會打的外框 API 不算列表。系統設定的列表就在 /authcoreapi/ 底下（access-logs、user…），不能整個排除（12-11）
const SHELL_API = /^\/authcoreapi\/(role-menu|common_use|sys\/mail-feedback|module-license)\//;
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
      if (ev.type !== 'api' || (ev.method || 'GET') !== 'GET' || SHELL_API.test(ev.path || '')) continue;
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
          // 有 label 的欄位只用 label 找（ListPage 填視窗）、不另外記 role／ariaName：12-16 使用者「不要再多一個備用名字要維護」。
          // 以前記了當備用，label 正則沒容冒號時一直靠它找；欄位改名時退去找它又沒逾時，乾等到整支測試逾時、不開卡
          if (hit) continue;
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
      if (SHELL_API.test(u.pathname)) return;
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
// 12-11：頁面上方的按鈕存進模型（以前只在產 .ts 時用、沒存，模型重產 .ts 會少）
model.pageButtons = pr?.pageButtons || [];
const { fileBase, files: OUT, counts: C } = renderPom(model, DIR);
// 12-11：直接產（不是 --out-root 候選）＝模型存進這頁 metadata 的「頁面物件」，知識才有它（build_pom、同步都從那裡來）
if (!OUT_ROOT) {
  // 經 page_store：寫 metadata、commit 知識庫、build_pom 一次做完（12-16）
  const size = 每頁筆數of錄製(model.listApi); // 算不到不寫（undefined＝拿掉這塊）
  const w = 寫頁面區塊([{ url: PAGE, 區塊: { 頁面物件: model, ...(size ? { 每頁筆數: size } : {}) } }], { 原因: `產頁面物件：${NAME}（${PAGE}）` });
  if (w.找不到.length) console.log(`⚠ 系統知識/頁面 沒有 ${PAGE} 的 metadata：頁面物件只存在 pom/，同步或 build_pom 不會帶到（要先跑材料更新）`);
}
console.log(`✅ ${NAME}`);
console.log(`   分頁 ${C.tabs}、文字欄位 ${C.text}、下拉欄位 ${C.sel}、未產生 ${C.skipped}、列操作 ${C.actions} 種、列表上方切換 ${C.radios}／下拉 ${C.pageSelects}`);
const shown = (p) => path.relative(ROOT, p).split(path.sep).join('/');
console.log(`   審核單待確認 ${C.todo} 項 → ${shown(OUT.review)}`);
for (const f of Object.values(OUT)) console.log(`   ${shown(f)}`);
