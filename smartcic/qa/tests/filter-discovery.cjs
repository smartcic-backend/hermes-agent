// 篩選框探查記錄器（FILTER_DISCOVERY=1 才啟動，預設完全不掛）
//
// 目的：爬蟲只會拍「靜態畫面」，很多頁面的篩選欄位要先點某個按鈕（「搜尋條件」、
// 漏斗圖示、nth(4) 那顆沒文字的按鈕…）才會出現，爬蟲永遠抓不到。使用者已經錄好的
// @search 腳本就是「怎麼打開篩選框」的標準答案——這支檔案在那些腳本執行時被動旁觀，
// 記下三件事，之後拿來歸納出通用的「篩選框開啟規則」給爬蟲用：
//   1. opener：哪一下點擊之後，畫面上冒出了新的輸入欄位（＝打開了篩選框），
//      連同那顆按鈕的長相（文字、圖示 class、aria-label、在第幾顆可見按鈕、父層 class）
//      以及冒出來的容器（div.panel / el-dialog / el-drawer / el-popover…）與欄位清單。
//   2. fill：腳本實際填/選了哪個欄位（欄位標籤、類型）。
//   3. api：點擊後 2 秒內送出的 XHR/fetch（method、路徑、參數），當作查詢 API 目錄。
//
// 全程只「觀察」：不改任何請求、不攔任何點擊、不影響斷言；記錄失敗一律吞掉。
// 輸出：state/filter-discovery/<spec 檔名>.jsonl，一行一筆事件。
const fs = require('node:fs');
const path = require('node:path');

const { ROOT: ROOT_DIR, paths } = require('../scripts/lib/paths.cjs');
const OUT_DIR = paths.state('filter-discovery'); // gen_pom 從這裡算每頁筆數寫進頁面 metadata（scripts/page_blocks/每頁筆數.mjs）

// 在頁面裡跑的部分。capture 階段的 click 監聽會比 Vue 自己的 handler 先執行，
// 所以這時候量到的「可見輸入欄位」一定是點擊之前的狀態，不會被這次點擊的效果污染。
const INIT_SCRIPT = `(() => {
  if (window.__filterDiscoveryInstalled) return;
  window.__filterDiscoveryInstalled = true;

  const CONTROL_SEL = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, .el-select, .el-date-editor, .el-cascader';
  const CONTAINER_SEL = 'div.panel, .el-dialog, .el-drawer, .el-popover, .el-collapse-item, form, .el-card';
  const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) !== 0; };
  const clean = (t, n = 40) => (t || '').replace(/\\s+/g, ' ').trim().slice(0, n);
  const cls = (e) => (e && typeof e.className === 'string' ? e.className : '').trim();

  // 欄位標籤：依序找 el-form-item 標籤、aria-label、placeholder、所在表格欄的表頭
  // （「進階搜尋」那種「欄位名稱｜運算子｜數值」表格式篩選器就是靠表頭）。
  const labelOf = (ctl) => {
    const fi = ctl.closest('.el-form-item');
    const lab = fi && fi.querySelector('.el-form-item__label');
    if (lab && clean(lab.innerText)) return clean(lab.innerText);
    const inp = ctl.matches('input,textarea') ? ctl : ctl.querySelector('input,textarea');
    if (inp) {
      if (inp.getAttribute('aria-label')) return clean(inp.getAttribute('aria-label'));
      if (inp.id) { const l = document.querySelector('label[for="' + CSS.escape(inp.id) + '"]'); if (l && clean(l.innerText)) return clean(l.innerText); }
    }
    const td = ctl.closest('td');
    if (td) { const table = td.closest('table'); const idx = Array.prototype.indexOf.call(td.parentElement.children, td);
      const th = table && table.querySelectorAll('thead th')[idx]; if (th && clean(th.innerText)) return '[表頭]' + clean(th.innerText); }
    if (inp && inp.placeholder) return '[placeholder]' + clean(inp.placeholder);
    // Element Plus 新版 el-select 的提示字是 div.el-select__placeholder，不是 input 的 placeholder
    const ph = ctl.querySelector('.el-select__placeholder.is-transparent, .el-select__placeholder');
    if (ph && clean(ph.innerText)) return '[placeholder]' + clean(ph.innerText);
    return '';
  };
  const typeOf = (ctl) => ctl.closest('.el-select') ? 'select' : ctl.closest('.el-date-editor') ? 'date'
    : ctl.closest('.el-cascader') ? 'cascader' : ctl.tagName === 'TEXTAREA' ? 'textarea' : 'text';
  const controls = () => {
    const seen = new Set(); const out = [];
    for (const e of document.querySelectorAll(CONTROL_SEL)) {
      const root = e.closest('.el-select, .el-date-editor, .el-cascader') || e;
      if (seen.has(root) || !vis(root)) continue; seen.add(root); out.push(root);
    }
    return out;
  };
  const containerOf = (ctl) => {
    const c = ctl.closest(CONTAINER_SEL); if (!c) return { kind: 'none', title: '' };
    const t = c.querySelector('.panel-title, .el-dialog__title, .el-drawer__title, .el-card__header, .el-collapse-item__header, header');
    const kind = c.matches('div.panel') ? 'div.panel' : (cls(c).split(/\\s+/).find((x) => x.startsWith('el-')) || c.tagName.toLowerCase());
    return { kind, title: clean(t ? t.innerText : '', 30) };
  };
  const describe = (el) => {
    const b = el.closest('button, [role=button], a, [role=tab], .el-button, .el-tabs__item, [class*=icon], [class*=btn]') || el;
    const icons = [b, ...b.querySelectorAll('i, svg, [class*=icon]')].map(cls).filter((c) => /icon|fa-|el-icon/.test(c)).slice(0, 3);
    const visibleButtons = Array.from(document.querySelectorAll('button')).filter(vis);
    const chain = []; let a = b.parentElement;
    for (let i = 0; i < 4 && a && a !== document.body; i++, a = a.parentElement) chain.push(a.tagName.toLowerCase() + (cls(a) ? '.' + cls(a).split(/\\s+/).slice(0, 2).join('.') : ''));
    const r = b.getBoundingClientRect();
    return { tag: b.tagName.toLowerCase(), text: clean(b.innerText), ariaLabel: b.getAttribute('aria-label') || '', title: b.getAttribute('title') || '',
      role: b.getAttribute('role') || '', classes: cls(b).slice(0, 80), icons, buttonIndex: b.tagName === 'BUTTON' ? visibleButtons.indexOf(b) : -1,
      parents: chain, pos: { x: Math.round(r.x), y: Math.round(r.y) }, inMain: !!b.closest('.el-main, main') };
  };
  const report = (ev) => { try { window.__filterDiscoveryReport && window.__filterDiscoveryReport(ev); } catch (e) {} };

  // 下拉選單的選項清單被 teleport 到 body 底下，跟原本的 el-select 不在同一棵子樹，
  // 所以先記住「最後點開的是哪個 el-select」，點選項時才知道是哪個欄位被選了值。
  let lastSelect = null;
  let lastSelectLabel = ''; // 點開當下就先記標籤：選完值之後提示字會被選到的值蓋掉
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null; if (!el) return;
    const sel = el.closest('.el-select, .el-cascader');
    if (sel) { lastSelect = sel; lastSelectLabel = labelOf(sel); }
    const opt = el.closest('.el-select-dropdown__item, [role=option], .el-cascader-node');
    if (opt && lastSelect) {
      report({ type: 'fill', label: lastSelectLabel, fieldType: typeOf(lastSelect), container: containerOf(lastSelect), value: clean(opt.innerText) });
    }
    const before = new Set(controls());
    const urlBefore = location.href;
    const trigger = describe(el);
    report({ type: 'click', trigger });
    // 篩選框多半有開啟動畫，分兩次量，取第一次量到「有新欄位」的結果
    let done = false;
    const check = () => {
      if (done) return;
      const added = controls().filter((c) => !before.has(c));
      if (!added.length) return;
      done = true;
      const containers = {};
      for (const c of added) { const k = JSON.stringify(containerOf(c)); (containers[k] = containers[k] || []).push({ label: labelOf(c), type: typeOf(c) }); }
      // 點擊後換了網址＝換頁，新頁面本來就會冒出欄位，不算「打開篩選框」
      report({ type: location.href === urlBefore ? 'opener' : 'navigate', trigger, opened: Object.entries(containers).map(([k, fields]) => ({ ...JSON.parse(k), fields })) });
    };
    setTimeout(check, 500); setTimeout(check, 1500);
  }, true);

  // Playwright 的 fill 只觸發一次 input 事件（不一定有 change）；el-select 的輸入框是唯讀的，
  // 選值走上面的選項點擊。只記欄位是誰，值只留前 40 字當參考。
  const onEdit = (e) => {
    const el = e.target instanceof Element ? e.target : null; if (!el || !el.matches('input, textarea') || el.readOnly) return;
    if (el.type === 'password' || /password|密碼/i.test(labelOf(el))) return; // 密碼一律不記
    const root = el.closest('.el-select, .el-date-editor, .el-cascader') || el;
    report({ type: 'fill', label: labelOf(root), fieldType: typeOf(root), container: containerOf(root), value: clean(el.value) });
  };
  document.addEventListener('input', onEdit, true);
})();`;

// 這個 worker 行程裡已經清空過的輸出檔
const clearedFiles = new Set();

async function attachFilterDiscovery(page, testInfo) {
  const specRel = path.relative(ROOT_DIR, testInfo.file).split(path.sep).join('/');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  // 用相對路徑當檔名：不同模組資料夾裡可能有同名的 01_xxx.spec.ts，只用檔名會互相覆蓋
  const outFile = path.join(OUT_DIR, specRel.replace(/^tests\//, '').replace(/\.ts$/, '').replace(/[\\/]/g, '__') + '.jsonl');
  // 每次執行覆蓋，保留最新一輪就好。page fixture 每個 test() 都會跑一次，只在這支 spec
  // 第一次被用到時清空——不然同一檔裡後面的 test() 會把前面的紀錄洗掉（2026-10-22 修）
  if (!clearedFiles.has(outFile)) {
    fs.writeFileSync(outFile, '');
    clearedFiles.add(outFile);
  }

  const write = (rec) => {
    try {
      fs.appendFileSync(outFile, JSON.stringify({ spec: specRel, at: new Date().toISOString(), url: page.url(), ...rec }) + '\n');
    } catch {}
  };

  let lastClickAt = 0;
  let lastTrigger = null;
  try {
    await page.exposeBinding('__filterDiscoveryReport', (_source, ev) => {
      if (ev && ev.type === 'click') { lastClickAt = Date.now(); lastTrigger = ev.trigger; return; }
      write(ev);
    });
    await page.addInitScript(INIT_SCRIPT);
  } catch {
    return; // 綁定失敗就放棄記錄，不影響測試本身
  }

  // 點擊後 2 秒內送出的 API 才算「這一下點擊觸發的」，背景輪詢之類的不記
  page.on('request', (req) => {
    try {
      const t = req.resourceType();
      if (t !== 'xhr' && t !== 'fetch') return;
      if (Date.now() - lastClickAt > 2000) return;
      if (/auth\/login|role-menu|common_use|mail-feedback/.test(req.url())) return;
      const u = new URL(req.url());
      write({ type: 'api', trigger: lastTrigger, method: req.method(), path: u.pathname, query: u.search,
        body: (req.postData() || '').replace(/("password"\s*:\s*")[^"]*/i, '$1***').slice(0, 1000) });
    } catch {}
  });
}

module.exports = { attachFilterDiscovery };
