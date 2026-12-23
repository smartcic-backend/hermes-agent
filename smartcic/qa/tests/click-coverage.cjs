// 點擊覆蓋率記錄器：設 CLICK_COVERAGE=<這次的名字> 才啟動，沒設完全不掛。
//
// 測試照跑，旁邊只記兩件事（不改請求、不攔點擊，記錄失敗一律吞掉）：
//   seen：畫面上出現過哪些可以操作的東西（按鈕、頁籤、列上圖示、欄位、開關…）
//   used：真的被點過／填過哪些
// seen 減 used ＝ 還沒點過的。彙整：node scripts/explore/click_coverage.mjs --run=<名字>
//
// 角色、名稱照 aria 的規則取（aria-label → 文字 → title → 欄位標籤 → placeholder）。aria 沒名字的
// （列上只有圖示的按鈕）用圖示 class 補，不然每一列的「編輯」「刪除」在 aria 快照裡都只是「button」，分不出來。
//
// 限制：「點過」不等於「驗過」；業務流程對不對看測試的斷言，這裡只回答有沒有碰過。
const fs = require('node:fs');
const path = require('node:path');
const { paths } = require('../scripts/lib/paths.cjs');

// 在頁面裡跑。scan 和 click 用同一個 describe，兩邊算出來的 key 才對得上。
const INIT = `(() => {
  if (window.__ccInstalled) return;
  window.__ccInstalled = true;
  const clean = (t) => (t || '').replace(/\\s+/g, ' ').trim();
  // 單號、IP、日期、筆數是資料，不是另一顆按鈕
  const norm = (t) => clean(t).replace(/[A-Z]?\\d{8}-\\d+/g, '<單號>').replace(/\\d{1,3}(\\.\\d{1,3}){3}(\\/\\d+)?/g, '<IP>')
    .replace(/\\d{4}[-\\/]\\d{1,2}[-\\/]\\d{1,2}([ T]\\d{1,2}:\\d{2}(:\\d{2})?)?/g, '<日期>').replace(/\\d+/g, '#').slice(0, 40);
  const vis = (e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) !== 0; };
  // 複合元件只算最外層一個（下拉框裡的 input、按鈕裡的 span 不另外算）
  const WIDGET = '.el-select, .el-date-editor, .el-cascader, .el-switch, .el-checkbox, .el-radio, .el-radio-button, .el-input-number';
  const PLAIN = 'button, [role=button], a, .el-tabs__item, [role=tab], .el-dropdown-menu__item, li.highcharts-menu-item, .highcharts-contextbutton, .highcharts-point, input, textarea';
  // 選單和頁首（每頁都一樣）、分頁器、排序、下拉選項、日期格、視窗自己的縮放關閉鈕：不是這一頁的功能
  const SKIP = '.el-aside, aside, .el-menu, .el-header, .el-pagination, .PageItem, .caret-wrapper, .el-select-dropdown, .el-picker-panel, .el-cascader__dropdown, .panel-header, .el-dialog__header, .el-drawer__header, .el-upload__input, .ql-toolbar, .tox';
  const BOX = 'div.panel, div.dialog, .el-dialog, .el-drawer, .el-message-box, .el-popconfirm, .AdvanceFilterPop, .el-popper, .highcharts-contextmenu';
  const TITLE = '.panel-title, .el-dialog__title, .el-drawer__title, .el-message-box__title, .dialog-title, header h2';
  const resolve = (t) => {
    if (!(t instanceof Element)) return null;
    const el = t.closest(WIDGET) || t.closest(PLAIN);
    if (!el || el.closest(SKIP)) return null;
    if (el.matches('header button, header a') && !el.closest(BOX)) return null;
    if (el.matches('input[type=hidden], input[type=file], input[type=password]')) return null;
    return el;
  };
  let last = ''; // 剛剛點的那顆：沒有標題的視窗用「從哪顆開的」當名字
  const boxNames = new WeakMap();
  const boxOf = (el) => {
    const b = el.closest(BOX); if (!b) return '';
    if (boxNames.has(b) && !b.matches('.el-message-box')) return boxNames.get(b);
    const title = norm(b.querySelector(TITLE)?.textContent);
    const name = b.matches('.el-message-box, .el-popconfirm') ? '確認框（按「' + last + '」）'
      : title || (b.matches('.AdvanceFilterPop, .el-popper') && b.querySelector('.el-form-item, input') ? '篩選面板' : '視窗（按「' + last + '」）');
    if (!b.matches('.el-message-box')) boxNames.set(b, name);
    return name;
  };
  const headerOf = (td) => {
    const wrap = td.closest('.el-table'); const i = Array.prototype.indexOf.call(td.parentElement.children, td);
    const th = wrap ? wrap.querySelectorAll('.el-table__header-wrapper thead tr:last-child th')[i] : td.closest('table')?.querySelectorAll('thead th')[i];
    return norm(th?.innerText);
  };
  const iconOf = (el) => {
    const cs = [...el.querySelectorAll('i, svg, use')].map((i) => i.getAttribute('class') || i.getAttribute('xlink:href') || '').join(' ').split(/\\s+/);
    const c = cs.find((x) => /^(el-icon-|icon-|fa-|bi-)/.test(x)) || [...el.classList].find((x) => /^el-button--(?!small|large|default)/.test(x));
    if (c) return '圖示 ' + c;
    // Element Plus 的 svg 圖示沒有 class：用圖形路徑開頭認（漏斗、叉叉…），彙整時再換成看得懂的名字
    const d = el.querySelector('svg path')?.getAttribute('d');
    return d ? '圖形 ' + d.slice(0, 12) : '';
  };
  const describe = (el) => {
    const td = el.closest('.el-table__body td, tbody td');
    const kind = el.matches('.el-select, .el-cascader') ? '下拉' : el.matches('.el-date-editor') ? '日期' : el.matches('.el-switch') ? '開關'
      : el.matches('.el-checkbox, input[type=checkbox]') ? '勾選' : el.matches('.el-radio, .el-radio-button, input[type=radio]') ? '單選'
      : el.matches('.el-tabs__item, [role=tab]') ? '頁籤' : el.matches('.el-dropdown-menu__item, li.highcharts-menu-item') ? '選單項'
      : el.matches('.highcharts-point') ? '圖表' : el.matches('.highcharts-contextbutton') ? '按鈕' : el.matches('input, textarea, .el-input-number') ? '欄位' : 'a' === el.tagName.toLowerCase() ? '連結' : '按鈕';
    const label = norm(el.closest('.el-form-item')?.querySelector('.el-form-item__label')?.textContent);
    const inp = el.matches('input, textarea') ? el : el.querySelector('input, textarea');
    const ph = norm(inp?.getAttribute('placeholder') || '');
    const isField = ['下拉', '日期', '欄位', '開關'].includes(kind);
    let name = isField ? label || (td && headerOf(td)) || norm(inp?.getAttribute('aria-label')) || ph || norm(el.querySelector('.el-select__placeholder')?.textContent)
      : el.matches('.highcharts-point') ? '圖表上的資料（點下去看明細）' : el.matches('.highcharts-contextbutton') ? '圖表功能選單'
      : norm(el.getAttribute('aria-label')) || norm(el.innerText || el.textContent) || norm(el.getAttribute('title')) || iconOf(el) || label;
    const inRow = !!td;
    // 列上：同一欄的資料連結（IP、單號）只算一個，不然每筆資料都變一項
    if (inRow && kind === '連結') name = '「' + headerOf(td) + '」欄的連結';
    if (inRow && kind === '按鈕' && el.innerText && clean(el.innerText).length > 0 && /\\d|\\./.test(clean(el.innerText))) name = '「' + headerOf(td) + '」欄的按鈕';
    if (kind === '勾選') name = el.closest('.el-table__header-wrapper, thead') ? '全選' : inRow ? '勾選這一列' : name;
    const box = boxOf(el);
    const tabEl = inRow && !box ? [...document.querySelectorAll('.el-tabs__item.is-active')].find((t) => vis(t) && !t.closest(BOX)) : null;
    const nameless = !(norm(el.getAttribute('aria-label')) || norm(el.innerText || el.textContent) || norm(el.getAttribute('title')) || label || ph);
    let at = location; try { if (window.top.location.pathname) at = window.top.location; } catch (e) {} // iframe 裡的（主頁、Dashboard）算在外面那一頁
    return { page: at.pathname + (at.hash.split('?')[0] || '#/'), box, tab: tabEl ? norm(tabEl.innerText) : '', where: inRow ? '列上' : '', kind, name: name || '（沒有名字）',
      off: el.matches(':disabled, .is-disabled') || el.getAttribute('aria-disabled') === 'true' || !!inp?.disabled, nameless };
  };
  const sent = new Set(); let queue = [];
  const send = (type, d) => {
    const k = type + JSON.stringify(d); if (sent.has(k)) return; sent.add(k);
    queue.push({ type, ...d }); flush();
  };
  const flush = () => { if (!window.__ccReport || !queue.length) return; const q = queue; queue = []; try { window.__ccReport(q); } catch (e) {} };
  const scan = () => {
    const done = new Set();
    for (const t of document.querySelectorAll(WIDGET + ', ' + PLAIN)) {
      const el = resolve(t); if (!el || done.has(el)) continue; done.add(el);
      if (vis(el)) send('seen', describe(el));
    }
    flush();
  };
  const use = (t, viaInput) => {
    const el = resolve(t); if (!el) return;
    const d = describe(el);
    if (d.kind === '欄位' && !viaInput) return; // 文字欄位只點到不算，要真的填
    send('seen', d); send('used', d);
    if (!viaInput) last = d.name;
  };
  // capture 階段：在系統自己的處理之前量，視窗還在、名字還對。剛跳出就被點的視窗也在這時候掃到
  window.addEventListener('click', (e) => { try { scan(); use(e.target, false); } catch (x) {} }, true);
  window.addEventListener('input', (e) => { try { use(e.target, true); } catch (x) {} }, true);
  let timer = 0, first = 0;
  const later = () => { const now = Date.now(); if (!first) first = now; clearTimeout(timer);
    timer = setTimeout(() => { first = 0; try { scan(); } catch (x) {} }, now - first > 1500 ? 0 : 400); };
  const start = () => { new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'disabled'] }); later(); };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
})();`;

/** page 所在的整個 context（含另開的分頁、iframe）都記；by＝誰點的（測試檔或「探索」） */
async function attachClickCoverage(page, by, run = process.env.CLICK_COVERAGE) {
  if (!run) return;
  const dir = paths.state('click-coverage', run.replace(/[^\w一-鿿.-]/g, '_'));
  const file = path.join(dir, `${process.pid}.jsonl`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    await page.context().exposeBinding('__ccReport', (_s, items) => {
      try { fs.appendFileSync(file, items.map((x) => JSON.stringify({ by, ...x })).join('\n') + '\n'); } catch { /* 記不了就算了，不影響測試 */ }
    });
    await page.context().addInitScript(INIT);
  } catch { /* 掛不上就不記，不影響測試 */ }
}

module.exports = { attachClickCoverage };
