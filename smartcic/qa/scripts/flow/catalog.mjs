// 辦公室「交辦工作」的選單資料：每個模組的頁面（名稱＋網址，來自 pom/models）、可重測的功能（來自測試檔名）。
//   node scripts/flow/catalog.mjs          印 JSON
//   import { catalog } from './catalog.mjs'
import fs from 'node:fs';
import { pomModels } from '../lib/pom_models.mjs';
import { memo } from '../lib/read_cache.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { 模組們, 測試資料夾of } from '../lib/modules.mjs';
import { ROOT, paths } from '../lib/paths.mjs';

// 模組 → 測試資料夾名（tests/specs/_api|_flow/<資料夾>，lib/modules.mjs 測試資料夾of）。資料夾還沒有的模組：寫測試頁籤照樣能選，第一次寫時 Claude 建資料夾＋_lib.ts（11-20）

// 檔名 → 功能關鍵字：去掉編號前綴（01_、F20_、F02-F12_）和 .api/.flow.spec.ts；關鍵字要是檔名的一段，dispatch_table 用 includes 找檔
import { flowsOf } from './flows.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { 套快照 } from '../lib/live_menu.mjs';

// 業務流程「只跑」（11-27 契約甲）：一支測試檔常放好幾條流程，只跑標題以流程代碼開頭的測試。
// 代碼前面是開頭、空白或全形斜線（F04 在「F03／F04 IP配發：…」後面）；後面接空白、冒號、全形斜線（F10 不會中 F10b）
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CODE_TAIL = '[\\s：:／]';
// 這支檔有沒有以代碼開頭的測試標題（讀原始碼判斷，不跑 --list）：
// 字面標題 test('F02 …')；或標題用變數組字（`${k.F.退回}／…`、`${name}：…`）且檔裡有以代碼開頭的字串常數（'F02'、'F33 部門…'）
export function hasCodeTitle(src, code) {
  const c = reEsc(code);
  if (new RegExp(`\\btest(\\.\\w+)?\\(\\s*[\`'"]${c}${CODE_TAIL}`).test(src)) return true;
  return /\btest(\.\w+)?\(\s*`\$\{/.test(src) && new RegExp(`[\`'"]${c}(?=[\\s：:／'"\`])`).test(src);
}
// playwright --grep：比對「專案 檔案路徑 describe 標題」。不篩標題的檔（沒有代碼標題、或已用「檔:行」限定）用檔名放行，
// 不然同一個 grep 會把它整支濾掉
export function onlyGrep(code, files = []) {
  const names = [...new Set(files.map((f) => String(f).replace(/\\/g, '/').replace(/:\d+$/, '').split('/').pop()).filter(Boolean))];
  return [`(^|[\\s／])${reEsc(code)}${CODE_TAIL}`, ...names.map((n) => `(^|[\\\\/\\s])${reEsc(n)}(\\s|$)`)].join('|');
}

export function featureOf(file) {
  return file.replace(/\.(api|flow)?\.?spec\.ts$/, '').replace(/^(F?\d+[a-z]?(-F?\d+)?_)/, '').split('_')[0];
}

// 不列模組首頁（/x/#/）。別頁底下的頁（/allocate/v4、/topology/cdp）頁名前面帶上層頁名，看得出是哪頁的頁籤
//   （metadata 還分不出「頁籤」和「子頁」，先都列）
function indexPages(allPages, code) {
  const all = allPages.filter((p) => p.code === code && !/#\/?$/.test(p.url));
  const parentOf = (p) => all.filter((o) => o !== p && p.url.startsWith(`${o.url}/`)).sort((x, y) => y.url.length - x.url.length)[0];
  // menu＝.89 選單狀態（新頁面／選單沒有，nav_order 寫）：辦公室在頁名旁標出來
  return all.map((p) => { const up = parentOf(p); return { name: up ? `${up.name} › ${p.name}` : p.name, url: p.url, ...(p.menu ? { menu: p.menu } : {}) }; });
}
// 探索不碰的頁沒有 metadata（沒探索過）：照不碰規則補列、灰掉（頁名＝原因開頭到第一個「，：」）。
// 暫時的：知識庫記「不碰」之後，這些頁會在 metadata 裡（架構檢討 第一件事）
function excludedPages(rules, code) {
  return rules.filter((r) => r.frag.startsWith(`/${code}/#/`)).map((r) => ({ name: r.why.split(/[，：]/)[0], url: r.frag }));
}

// 頁面物件是人寫的（pom/pages/IPAM儀表板頁.ts、IPAM卡片頁.ts），pom/models 沒有，清單會漏（11-18 使用者：IPAM 要全部頁、不能缺）
// doc：文件中心副本裡檔名對不上頁名的，直接寫相對 IPAM 模組資料夾的路徑
const EXTRA_PAGES = {
  IPAM固網管理: [{ name: 'IPAM固網儀表板', url: '/ipamFixed/#/dashboard' }, { name: 'IPAM固網TWNIC Pool管理', url: '/ipamFixed/#/ipPool' }],
  IPAM行動網路管理: [{ name: 'IPAM行網儀表板', url: '/ipamMobile/#/mobileDashboard' }, { name: 'IPAM行網IP Pool管理', url: '/ipamMobile/#/pool' },
    { name: 'IPAM行網TWNIC Pool管理', url: '/ipamMobile/#/twnicpool/mobile', doc: 'TWNIC Pool/行動網路.md' }],
};

// 探索不碰的頁（config/explore_exclude.txt 的 exclude）：清單照列、標原因，辦公室灰掉不能選（11-18 使用者）
function ruleLines(root, kind) {
  try {
    return fs.readFileSync(path.join(root, 'config', 'explore_exclude.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim())
      .filter((l) => l.startsWith(`${kind} `)).map((l) => { const [, frag, ...why] = l.split(/\s+/); return { frag, why: why.join(' ') }; });
  } catch { return []; }
}
const excludeRules = (root) => ruleLines(root, 'exclude');
// deep-skip（只做唯讀）的頁不灰掉，但還沒探索過的頁沒有 metadata，也要列出來（12-11：系統設定的角色、部門），不然目錄就少了它們
const deepSkipPages = (root, code) => ruleLines(root, 'deep-skip').filter((r) => r.frag.startsWith(`/${code}/#/`)).map((r) => ({ name: r.why.split(/[，：]/)[0], url: r.frag }));

const found0 = (known, extra) => [...known, ...extra.filter((p) => !known.some((x) => x.url.toLowerCase() === p.url.toLowerCase()))];
const navPos = (order, url) => order.get(url.split('?')[0]) ?? 9999;

// 開一張單會叫好幾次（每次要掃測試資料夾、讀不碰規則）：同一程序 60 秒內共用（lib/read_cache.mjs）；
// 寫 metadata（page_store）、產頁面物件（build_pom）會 forget('catalog')。回傳的陣列是共用的：呼叫端不要改它
export function catalog(root = ROOT) {
  return memo('catalog', root, () => buildCatalog(root));
}
function buildCatalog(root) {
  const rules = excludeRules(root);
  // metadata 的頁跟線上選單比一次（12-23 使用者）：順序、新頁面、線上沒有都從這裡來；沒讀過線上就照 metadata 記的
  const allPages = 套快照(metaPages({ root }), root);
  const order = new Map(allPages.filter((p) => p.order != null).map((p) => [p.url.split('?')[0], p.order]));
  const skipOf = (url) => rules.find((r) => (r.frag.startsWith('/') ? url.startsWith(r.frag) : url.split('/')[1] === r.frag))?.why;
  const models = pomModels(root).filter((m) => m.page && m.name);
  // 模組讀頁面 metadata（12-17：換到別台、模組比較多，nav_order 建了首頁就會出現）；人確認拿掉的模組不列
  return 模組們({ pages: allPages }).filter((m) => m.狀態 !== '已拿掉').map(({ 名稱: module, 代碼: code, 狀態: menu }) => {
    // 頁面物件＋知識索引合併（11-18 使用者：FW 探索只有一頁——只有 1 頁有頁面物件，索引有 7 頁）；同網址以頁面物件為準
    const fromPom = models.filter((m) => m.page.startsWith(`/${code}/#/`)).map((m) => ({ name: m.name, url: m.page, ...(m.listApi ? { filter: true } : {}) })); // filter：可以測篩選（篩選.api.spec 讀頁面物件，11-18）
    const idx = indexPages(allPages, code);
    const known = [...fromPom.map((m) => ({ ...m, ...(idx.find((p) => p.url === m.url)?.menu ? { menu: idx.find((p) => p.url === m.url).menu } : {}) })), ...idx.filter((p) => !fromPom.some((x) => x.url === p.url))];
    const found = found0(found0(known, excludedPages(rules, code)), deepSkipPages(root, code));
    // 模組本身有頁面物件才補（測試用的假專案沒有 IPAM，不該冒出來）
    const pages = (found.length ? [...found, ...(EXTRA_PAGES[module] || [])] : found)
      .map((p) => { const why = skipOf(p.url) || (p.menu === '已拿掉' ? '.89 選單已經拿掉這頁（人確認過）' : ''); return why ? { ...p, skip: why } : p; })
      // 照畫面導覽列順序（metadata「選單順序」，scripts/explore/nav_order.mjs 寫；11-18 使用者）；導覽列沒有的放後面、照名字
      .sort((a, b) => navPos(order, a.url) - navPos(order, b.url) || a.name.localeCompare(b.name, 'zh-Hant'));
    const folder = 測試資料夾of(module);
    const features = [];
    const kinds = {}; // 功能 → ['api','flow']（11-17：畫面標 API／畫面版）
    if (folder) {
      for (const kind of ['_api', '_flow']) {
        const dir = path.join(root, 'tests', 'specs', kind, folder);
        if (!fs.existsSync(dir)) continue;
        for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.spec.ts') && !f.startsWith('_')) {
          const k = featureOf(f); features.push(k);
          if (k) kinds[k] = [...new Set([...(kinds[k] || []), kind === '_api' ? 'api' : 'flow'])];
        }
      }
    }
    const hasTests = !!folder && ['_api', '_flow'].some((k) => fs.existsSync(path.join(root, 'tests', 'specs', k, folder)));
    // menu＝模組首頁的選單狀態（新頁面＝系統上方選單新偵測到的模組，辦公室用顏色標，12-17）
    return { module, code, ...(menu ? { menu } : {}), retest: hasTests, features: [...new Set(features.filter(Boolean))], kinds, flows: hasTests ? flowsOf(module, root, pages.map((p) => p.name)) : [], todo: folder ? flowsOf(module, root, [], { all: true }).filter((f) => f.need.length).map(({ name, code, need }) => ({ name, code, need })) : [], pages };
  }).filter((m) => m.pages.length || m.features.length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) console.log(JSON.stringify(catalog()));
