/**
 * 深層業務畫面探索器（Deep Explorer）
 *
 * 目的：靜態爬蟲只拍得到「一進頁面就看得到」的東西；核可／送出／編輯這類按鈕點下去
 * 之後才出現的表單、確認視窗、結果訊息，要真的一層一層點進去才挖得到。這支程式對
 * 指定頁面做有深度的探索，並把每一條「點擊路徑 → 出現的畫面」記成一棵樹。
 *
 * ⚠️ 會真的修改受測系統的資料（核可、送出、刪除都會點，也可能寄出通知信）。
 *    使用者已確認受測系統是可拋棄的測試環境（2026-10-01）。跑完回歸測試再跑，
 *    跑完後預期要重新倒資料——錄製腳本裡寫死的「共 N 列」斷言會因此失敗。
 *
 * 探索規則：
 *   - 範圍只限主畫面：避開左側選單、頂部列（登出／系統切換多在這）、分頁器（頁碼/每頁筆數）。
 *   - 每個「起點」（頁面本身、頁面最外層的每個分頁）都從重新整理的乾淨頁面開始重播。
 *   - 表格只點前 --rows 列的操作按鈕（預設 1＝只點第一列）；批次按鈕是 disabled 時
 *     先勾選取到的列再試。
 *   - 點開新容器（div.panel / el-dialog / el-drawer / 確認框 / 下拉選單 / popconfirm /
 *     自製篩選面板）後，自動填必填欄位（文字填 AUTO_xxx、下拉選第一個、日期填今天），
 *     不整頁重整、直接在同一個已開啟狀態裡繼續往容器裡的按鈕（含容器自己的內部分頁）
 *     探，最多 --depth 層（預設 3）。退出容器會驗證有沒有真的退乾淨，沒退乾淨就整頁
 *     重新整理＋重播拉回正確狀態，不會帶著髒狀態繼續探下一個兄弟節點。
 *   - 被登出就自動重新登入。
 *   - 一路記錄 API ≥ 500、前端 console error、系統跳出的錯誤訊息，當作缺陷線索。
 *
 * 已知限制（還沒解決）：
 *   - 不會模擬滑鼠懸停（hover-only 才會展開的選單看不到）。
 *   - 必填欄位是「一次抓好、依序填完」，欄位之間如果有動態連動（填了 A 才冒出 B）
 *     不會重新掃描，B 會被漏掉。
 *   - --max 是點擊次數硬上限，用完就停，不保證探完所有組合。
 *
 * 用法（一定要在專案根目錄執行；Git Bash 底下記得加 MSYS_NO_PATHCONV=1）：
 *   node scripts/explore/deep_explore.mjs --page="/assetsmanager/#/ipApplyPermit" [--depth=3] [--max=80] [--rows=1] [--headed]
 *   [--out=資料夾]   輸出位置（預設 state/deep-explore；材料包 explore.mjs 會指到 state/materials/<日期>/_deep）
 *   [--date-tag]    也操作日期選擇器（選最近 30 天）和標籤勾選選單（勾第一個，有第二層就勾第二層第一個）；
 *                   預設不開，單獨跑時行為跟以前一樣（2026-10-22 契約_材料包）
 *
 * 輸出：<out>/<頁面>.json（樹狀結果）＋同名資料夾放截圖。
 */

import { chromium } from '@playwright/test';
import { today } from '../lib/clock.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { PAGE_RECIPES } from '../../pom/recipes/index.mjs';
import { loadEnv } from '../lib/env.mjs';
import { ROOT, paths } from '../lib/paths.mjs';
import { liveView } from '../lib/live_view.cjs';
import { attachClickCoverage } from '../../tests/click-coverage.cjs';
import { protectPattern } from './protect_rows.mjs';
import { SEED_ANSWERS } from '../seed/seed_answers.mjs';
import { formValue } from './form_rules.mjs';

loadEnv();

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};

const BASE_URL = (process.env.TEST_BASE_URL || '').replace(/\/$/, '');
const USERNAME = process.env.TEST_USERNAME;
const PASSWORD = process.env.TEST_PASSWORD;
if (!BASE_URL || !USERNAME || !PASSWORD) {
  console.error('請先在 .env 設定 TEST_BASE_URL / TEST_USERNAME / TEST_PASSWORD（這支程式不提供預設帳密）');
  process.exit(1);
}
const PAGE_PATH = getArg('page', '');
if (!PAGE_PATH) {
  console.error('請用 --page="/模組/#/路由" 指定要探索的頁面');
  process.exit(1);
}
// 前置資料配方：有登記的頁面，探索前先建資料（見 pom/recipes/index.mjs）。--no-recipe 可關掉
const RECIPE = args.includes('--no-recipe') ? null : PAGE_RECIPES[PAGE_PATH] || null;
let recipeCtx = null;
// 受保護的資料列（config/explore_protect.txt，例：帳號管理的 admin）：null＝這一頁沒有要保護的
let PROTECT = null;
try { PROTECT = protectPattern(fs.readFileSync(path.join(ROOT, 'config', 'explore_protect.txt'), 'utf8'), PAGE_PATH, USERNAME); } catch { /* 沒這份設定檔＝沒有要保護的 */ }
const MAX_DEPTH = Number(getArg('depth', 3));
const MAX_ACTIONS = Number(getArg('max', 80)); // 一頁最多點幾次，避免組合爆炸跑不完
const ROW_LIMIT = Number(getArg('rows', 1)); // 表格要點前幾列的操作按鈕（預設 1＝只點第一列）
const HEADLESS = !args.includes('--headed');
const DATE_TAG = args.includes('--date-tag');

const TARGET_URL = `${BASE_URL}${PAGE_PATH.startsWith('/') ? '' : '/'}${PAGE_PATH}`;
const SAFE_NAME = PAGE_PATH.replace(/^\//, '').replace(/[^a-zA-Z0-9_一-鿿-]/g, '_');
const OUT_DIR = getArg('out', '') ? path.resolve(getArg('out', '')) : paths.state('deep-explore'); // --out 是使用者給的路徑，照 cwd 解
const SHOT_DIR = path.join(OUT_DIR, SAFE_NAME);
// 11-27 使用者：結果不要被蓋掉。預設位置 state/deep-explore/ 是「最新一次」，7 支工具直接讀（gen_pom、doc_check、diff_pages…），
// 位置不動；開跑前把上一次的 json＋截圖複製到 state/deep-explore-history/<頁>/<上一次時間>/。用複製不用搬：這次跑到一半失敗，最新那份還在。
// 帶 --out 的（材料包、run_round 1E）各自有日期／工單資料夾，不用另外留
if (!getArg('out')) {
  const prevJson = path.join(OUT_DIR, `${SAFE_NAME}.json`);
  if (fs.existsSync(prevJson)) {
    const stamp = new Date(fs.statSync(prevJson).mtimeMs + 8 * 3600e3).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '_');
    const hist = path.join(path.dirname(OUT_DIR), 'deep-explore-history', SAFE_NAME, stamp);
    if (!fs.existsSync(hist)) {
      fs.mkdirSync(hist, { recursive: true });
      fs.copyFileSync(prevJson, path.join(hist, `${SAFE_NAME}.json`));
      if (fs.existsSync(SHOT_DIR)) fs.cpSync(SHOT_DIR, path.join(hist, SAFE_NAME), { recursive: true });
    }
  }
}
fs.mkdirSync(SHOT_DIR, { recursive: true });

// 只是「關掉／退回」的按鈕：會記錄它存在，但不往下探（點了只會回到上一層）
const CLOSE_RE = /^(取消|關閉|返回|上一步|否|Cancel|Close|No)$/i;
// 不點的按鈕：Rapid7（連外）。匯出 11-04 起要點（使用者：「可以點」），下載檔交給 recordClick 的「匯出格式」查核；
// 只有弱點管理 › 弱點查詢 的「匯出資料」還是不點：它會打 Rapid7 匯出 API，.89 連不出去
// 外部資料清除設定 的「立刻清除」絕對不按（使用者規定；會清掉外部來源資料，重置前補不回來）。
//   11-03、11-04 探索都按過「立刻清除 → 確認」（POST expired-source-destroy-task/destroy/ 201），11-04 補擋
const SKIP_RE = /\/vms\/#\/weaknessQuery/.test(PAGE_PATH) ? /匯出|Rapid7|立[刻即]清除/i : /Rapid7|立[刻即]清除/i;
// 送出類按鈕：按之前再補一次必填（探索時同一個視窗裡先點了「關閉此標籤」等，會把剛填好的欄位清掉，
// 10-30 SD 私有網路配發 的部門被清掉 → 儲存「此項必填」）
// 退回／駁回也算送出類（11-04：提醒視窗的「退回」要先填原因才會亮，探索沒填就逾時；業務流程 session：原因必填）
// 新增單筆／新增多筆也是（11-04 IP配發申請 明細：前面點了「新增多筆」等切換鈕會清空表單，按「新增單筆」前要重新補必填）
// 送出申請／確認配發 也是（11-05：不算送出就不會補必填、加明細、逐列配 IP，IP配發申請／許可 一直按不下去）
const SUBMIT_RE = /^(儲存|確認|確定|送出|送出申請|確認配發|提交|保存|退回|駁回|新增單筆|新增多筆|Save|Submit|OK)$/i;
// 停用時點不動的元件種類：直接跳過（2026-10-29：空表格的表頭全選停用，每頁逾時 5 秒）。
// 停用的「按鈕」不在內：批次按鈕勾了第一列就會亮，clickStep 會先勾再點
const DISABLED_SKIP = ['input', 'date', 'tag', 'checkbox', 'radio', 'switch'];
// 穿梭框（el-transfer）的左右箭頭：沒選項目時是灰的，點了只會等 5 秒逾時（11-03 第二輪 5 次），跟上面一起跳過

// 「點了沒反應」規則不管的按鈕：點了本來就不一定有畫面變化（關閉、重新整理、匯出／下載（有匯出格式規則）、分頁、數字加減、搜尋）
//   上傳框（將檔案拖到此處，或點擊上傳）：點了跳的是作業系統的選檔視窗，網頁裡看不到（11-18：機房地點管理、IP配發申請 19 筆誤判）
const NO_REACTION_OK = /^(關閉|取消|返回|回上層|重新整理|刷新|重置|清除|上一[頁步]|下一[頁步]|減少數值|增加數值|全選|搜尋|查詢)|關閉此|refresh|el-icon-(refresh|search|close|arrow)|匯出|下載|export|xlsx|csv|excel|拖到此處|點擊上傳|選擇檔案|el-icon-upload|el-icon-question|toolTipBtn/i; // ❓說明按鈕：滑鼠移上去才顯示說明，點了本來就沒反應（11-18 使用者）

// ───────────────────────── 頁面內的偵測邏輯 ─────────────────────────
// 用 page.evaluate 執行。把候選元素標上 data-dx-k，回傳「簽名＋序號」清單，
// 重播路徑時重新跑一次同樣的掃描、用「簽名＋序號」找回同一顆按鈕
// （不能存 element handle：每條路徑都會重新載入頁面，舊的 handle 全部失效）。
const SCAN_FN = ({ scopeSel, rowLimit, dateTag }) => {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) !== 0;
  };
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  // 分頁（el-pagination）用的「共 N 列」「每頁 30/100/300 列」其實是真正的 <button>
  // 標籤（Element UI 的實作方式，不是樣式而已），不會被 SCAN_FN 的基本選擇器漏掉；
  // 以前這條只在 !scopeSel（頁面根層）才生效，一進到彈窗/面板裡面（scopeSel 有值）
  // 就整個失效——但彈窗裡的表格一樣有自己的分頁列，一樣會冒出這堆雜訊候選，
  // 每次都點不到、逾時 5 秒才放棄，白白浪費點擊次數。分頁/下拉清單這類不管在
  // 哪一層都不是我們要探索的目標，永遠排除；只有「左側選單/頁首」這種整個
  // 系統共用的導覽外殼，才只需要在根層排除（進到彈窗裡本來就不會出現這些）。
  const ALWAYS_EXCLUDE = '.el-pagination, .PageItem, .el-table__header-wrapper, .el-select-dropdown, .el-picker-panel';
  const ROOT_ONLY_EXCLUDE = '.el-aside, aside, .el-menu, .el-header';
  let scope = document;
  if (scopeSel) {
    scope = document.querySelector(scopeSel);
    if (!scope) return [];
  }
  document.querySelectorAll('[data-dx-k]').forEach((e) => e.removeAttribute('data-dx-k'));
  // 2026-10-05 拿操作說明當標準答案比對後補上的元件類型（之前完全不會點，說明裡寫的功能有 16% 因此漏掉）：
  //   單選切換鈕（IP資產批次變更的 Hostname／作業系統）、開關（外部資料清除設定的啟用狀態）、
  //   表頭勾選框（分類過濾）、可輸入文字的搜尋框（關鍵字、網段搜尋）。
  const els = scope.querySelectorAll(
    'button, [role=button], a[href], .el-tabs__item, .el-dropdown-menu__item, .el-dropdown, [class*=btn]:not(button), ' +
      '.el-radio-button, .el-radio, .el-switch, .el-table__header-wrapper .el-checkbox, ' +
      'input[type=text]:not([readonly]), input:not([type]):not([readonly]), ' +
      // 圖表功能選單打開後的選項（全螢幕、下載圖片…）
      'li.highcharts-menu-item, ' +
      // 下拉框（11-18 使用者：收件者／副本從來沒點過；探索可以改值）：打開、選一個值，沒選項記「要看」
      '.el-select',
  );
  const seen = new Set();
  const out = [];
  const ordinals = {};
  const rowSeen = new Map();
  for (const el of els) {
    if (seen.has(el) || !vis(el)) continue;
    // 巢狀時只取最外層的可點元素（el-button 裡面的 span 不要重複算）
    if (el.parentElement && el.parentElement.closest('button, [role=button], .el-dropdown-menu__item, .el-radio-button, .el-radio, .el-switch, .el-checkbox') && !el.matches('.el-dropdown-menu__item')) continue;
    const isInput = el.matches('input');
    // 文字框只要「搜尋／關鍵字」這類獨立輸入框：下拉框、日期、數字輸入框裡的 input 不算（另外有處理或不需要）
    if (isInput && el.closest('.el-select, .el-date-editor, .el-cascader, .el-input-number, .el-pagination, .el-form-item.is-required')) continue;
    // 表頭整列都排除（排序按鈕是雜訊），但表頭的勾選框是「分類過濾」功能，要留著
    const headerCheckbox = el.matches('.el-checkbox') && el.closest('.el-table__header-wrapper');
    if (el.closest(ALWAYS_EXCLUDE) && !headerCheckbox) continue;
    if (!scopeSel && el.closest(ROOT_ONLY_EXCLUDE)) continue;
    if (el.closest('header:not(.el-dialog__header):not(.el-drawer__header)') && !scopeSel) continue;
    // 彈窗／自製 div.panel 視窗自己的標題列（最小化 −、最大化 □、關閉 ×）只是視窗
    // 外殼，點了只會關掉／縮小這個容器本身，不是業務功能——之前版本把這些當一般
    // 按鈕點，結果先把彈窗關掉才輪到真正要測的「下一步」，導致後面全部逾時失敗。
    // 注意：div.panel 的按鈕是放在 .panel-header > .btns 裡，跟 .panel-title（純文字）
    // 是兄弟節點不是父子，要排除整個 .panel-header 才涵蓋得到。
    if (el.closest('.panel-header, .el-dialog__header, .el-drawer__header')) continue;
    // class 名稱帶 btn 的外框（.btn-wrap、.btns）裡面還有按鈕時，它只是一排按鈕的容器：
    // 當成一顆點，名字會變成整排的字黏在一起（10-30「批次刪除Token 批次新增代理人 批次刪除代理人 新增」），
    // 裡面的按鈕本來就會各自掃到
    if (el.matches('[class*=btn]:not(button)') && el.querySelector('button, [role=button]')) continue;
    seen.add(el);
    const tr = el.closest('.el-table__body tr, tbody tr');
    // 前 rowLimit 列（預設 1）的按鈕全取；第一頁其他列（前 30 列）只取「前面的列沒有的按鈕」或「前面是灰的、這列亮著」的，
    // 每種狀態的列上按鈕各點一次（11-04 使用者要每顆都點到：IP資產指派/回收 的「清除使用」、排程的暫停／啟動，第一列狀態不對就是灰的）
    let extraRow = false;
    if (tr) {
      const body = tr.parentElement;
      const rowIndex = body ? Array.prototype.indexOf.call(body.querySelectorAll('tr'), tr) : -1;
      if (rowIndex < 0 || rowIndex >= 30) continue;
      extraRow = rowIndex >= (rowLimit || 1);
    }
    const icon = [...el.querySelectorAll('i, svg')].map((i) => (typeof i.className === 'string' ? i.className : i.getAttribute('class') || '')).find(Boolean) || '';
    // 開關、輸入框本身沒有文字，用它所在欄位的標籤或 placeholder 當名字
    const fieldLabel = clean(el.closest('.el-form-item')?.querySelector('.el-form-item__label')?.textContent);
    const isSelect = el.matches('.el-select');
    const text = isSelect
      ? fieldLabel || clean(el.querySelector('.el-select__placeholder, input')?.getAttribute('placeholder') || el.querySelector('.el-select__placeholder')?.textContent) || '下拉'
      : isInput
      ? clean(el.getAttribute('placeholder')) || fieldLabel || clean(el.getAttribute('aria-label'))
      : clean(el.innerText) || clean(el.getAttribute('aria-label')) || clean(el.getAttribute('title')) || (el.matches('.el-switch') ? fieldLabel : '') || '';
    const kind = isSelect
      ? 'select'
      : el.matches('.el-tabs__item')
      ? 'tab'
      : el.matches('.el-dropdown-menu__item, li.highcharts-menu-item')
        ? 'menuitem'
        : isInput
          ? 'input'
          : el.matches('.el-radio-button, .el-radio')
            ? 'radio'
            : el.matches('.el-switch')
              ? 'switch'
              : el.matches('.el-checkbox')
                ? 'checkbox'
                : tr
                  ? 'row'
                  : 'button';
    // 沒有文字的圖示按鈕：只用圖示名分不出來（Element Plus 都是 el-icon），再加按鈕自己的樣式。
    // 10-30 IPAM 行網 › 行動網路配發：篩選列有「清除」（is-plain is-text，有預設標籤才出現）和「漏斗」
    // （is-text el-tooltip__trigger）兩顆；先點「關閉此標籤」清除鈕就消失、漏斗變成第 0 顆，重播回乾淨頁面時
    // 標籤又回來，第 0 顆變成清除鈕 → 點錯、篩選面板打不開、日期沒操作到
    const look = text ? '' : [...new Set([...el.classList].filter((c) => !/^(el-button|is-(disabled|active|focus|hover))$/.test(c)))].join('.');
    const sig = `${kind}:${text || '(圖示 ' + icon.split(' ')[0] + (look ? ` ${look}` : '') + ')'}`;
    const disabled = el.matches(':disabled, .is-disabled') || el.getAttribute('aria-disabled') === 'true';
    if (tr) {
      const prev = rowSeen.get(sig); // undefined＝前面的列沒有；false＝有但都是灰的；true＝已經有亮的
      if (extraRow && (prev === true || (prev === false && disabled))) continue;
      if (!prev) rowSeen.set(sig, !disabled);
    }
    const ord = (ordinals[sig] = (ordinals[sig] || 0) + 1) - 1;
    const k = String(out.length);
    el.setAttribute('data-dx-k', k);
    out.push({ k, sig, ord, kind, text, disabled });
  }

  // --date-tag：日期選擇器、標籤勾選選單（el-cascader）上面那段刻意排除，這裡另外收成兩種動作。
  // 必填欄位裡的不算（fillRequired 已經會填），分頁器、下拉選單裡的也不算。
  if (dateTag) {
    for (const el of scope.querySelectorAll('.el-date-editor, .el-cascader')) {
      if (!vis(el) || seen.has(el)) continue;
      if (el.closest(ALWAYS_EXCLUDE) || el.closest('.el-form-item.is-required')) continue;
      if (!scopeSel && el.closest(ROOT_ONLY_EXCLUDE)) continue;
      seen.add(el);
      const isDate = el.matches('.el-date-editor');
      const input = el.querySelector('input');
      const fieldLabel = clean(el.closest('.el-form-item')?.querySelector('.el-form-item__label')?.textContent);
      const text = fieldLabel || clean(input?.getAttribute('placeholder')) || (isDate ? '日期' : '標籤');
      const kind = isDate ? 'date' : 'tag';
      const sig = `${kind}:${text}`;
      const ord = (ordinals[sig] = (ordinals[sig] || 0) + 1) - 1;
      const k = String(out.length);
      el.setAttribute('data-dx-k', k);
      out.push({ k, sig, ord, kind, text, disabled: el.matches('.is-disabled') });
    }
  }

  // 資料列上沒有任何按鈕的表格（納管網段配發狀態、個人IP配發狀態查詢）：要點「列本身」才會打開
  // 詳細內容，之前因為列上沒按鈕就整個沒點。用「第幾列」當簽名（資料內容會變，不能當簽名）。
  if (!scopeSel || scope !== document) {
    const bodyRows = [...scope.querySelectorAll('.el-table__body-wrapper tbody tr')].filter(vis);
    bodyRows.slice(0, rowLimit || 1).forEach((tr, i) => {
      if (tr.querySelector('button, a[href], [role=button]')) return;
      const sig = `rowclick:第${i + 1}列`;
      const k = String(out.length);
      tr.setAttribute('data-dx-k', k);
      out.push({ k, sig, ord: 0, kind: 'rowclick', text: sig, disabled: false });
    });
  }

  // Highcharts 圖表（資產分析類頁面）：操作說明裡的三個功能原本完全不會點（2026-10-05 比對報告漏 ~25 項）：
  //   圖表功能選單＝右上角的 .highcharts-contextbutton（SVG，不是 button）
  //   部門查閱    ＝點長條（.highcharts-point）往下鑽到子部門
  //   圖表縮放    ＝在繪圖區按住拖曳框選（act() 用滑鼠拖曳模擬）
  // 每張圖各取一個；名稱用說明裡的功能名，比對報告才對得上。
  [...scope.querySelectorAll('.highcharts-container')].filter(vis).slice(0, 3).forEach((chart) => {
    const add = (el, kind, text) => {
      if (!el || !vis(el)) return;
      const sig = `${kind}:${text}`;
      const ord = (ordinals[sig] = (ordinals[sig] || 0) + 1) - 1;
      const k = String(out.length);
      el.setAttribute('data-dx-k', k);
      out.push({ k, sig, ord, kind, text, disabled: false });
    };
    add(chart.querySelector('.highcharts-contextbutton'), 'chartmenu', '圖表功能選單');
    add([...chart.querySelectorAll('.highcharts-series .highcharts-point')].find(vis), 'chartpoint', '點長條（部門查閱）');
    add(chart.querySelector('.highcharts-plot-background'), 'chartzoom', '圖表縮放（拖曳框選）');
  });
  return out;
};

// 點擊前把「已經存在的容器」標起來，點擊後找出「新冒出來的」那個
// div.inputBox(.AdvanceFilter/.reverse) 是這套系統自製的「進階搜尋」面板容器，
// 不是標準 Element UI class——這一類（跟彈窗一樣，前端工程師自己刻的 UI）就是
// 之前靜態爬蟲漏抓篩選框的同一個根因，這裡一併補上，避免 deep_explore 重蹈覆轍。
const CONTAINER_SEL =
  'div.panel, .el-dialog, .el-drawer, .el-message-box, .el-dropdown-menu, .el-popconfirm, .el-popover, div.inputBox, [class*="Filter"], .highcharts-contextmenu' +
  // 篩選面板是 Element Plus 的彈出框（el-popper，role=tooltip），不在上面的名單裡：按了漏斗只會記成
  // 「無明顯變化」，從來沒往面板裡點過（2026-10-22 查 IP配發申請 的紀錄發現）。--date-tag（材料包）時才認，
  // 單獨跑的預設行為不變。只認「裡面有表單欄位」的，一般 hover 提示框不算。
  (DATE_TAG ? ', .el-popper:has(.el-form-item)' : '');
// visibleOnly（--date-tag 時）：只標當下看得見的。篩選面板（.AdvanceFilterPop）開頁時就以 display:none
// 藏在 DOM 裡，全部標的話點了漏斗它也不算「新冒出來」，一樣記成「無明顯變化」（2026-10-28 查 IP配發申請 發現）
const MARK_CONTAINERS_FN = ([sel, visibleOnly]) => {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  document.querySelectorAll(sel).forEach((e) => {
    if (!visibleOnly || vis(e)) e.setAttribute('data-dx-old', '1');
    else e.removeAttribute('data-dx-old');
  });
};
const NEW_CONTAINER_FN = (sel) => {
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
  };
  const fresh = [...document.querySelectorAll(sel)].filter((e) => vis(e) && !e.hasAttribute('data-dx-old'));
  // 同時冒出好幾個時取最上層的（z-index 最大、DOM 最後面）
  const top = fresh[fresh.length - 1];
  if (!top) return null;
  document.querySelectorAll('[data-dx-scope]').forEach((e) => e.removeAttribute('data-dx-scope'));
  top.setAttribute('data-dx-scope', '1');
  const title = top.querySelector('.panel-title, .el-dialog__title, .el-drawer__title, .el-message-box__title, header');
  const kind = top.matches('div.panel') ? 'div.panel' : [...top.classList].find((c) => c.startsWith('el-')) || top.tagName.toLowerCase();
  return { kind, title: (title ? title.innerText : '').replace(/\s+/g, ' ').trim().slice(0, 40) };
};
const MESSAGES_FN = () =>
  [...document.querySelectorAll('.el-message, .el-notification, .el-message-box__message, .el-form-item__error')]
    .filter((e) => e.getBoundingClientRect().width > 0)
    .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 8);

// ───────────────────────── 瀏覽器操作 ─────────────────────────
// 看畫面（--headed）時標出要點哪裡（11-18 使用者）：每次 click 前在點擊位置放湖青圓點（不畫外框、不加說明字），停 0.5 秒再點。外框 pointer-events:none、不改頁面元素，不影響點擊與判定；不開畫面時完全不做
// LAST_BOX：最後一次點擊的位置（不管開不開畫面都記），recordClick 截圖時畫圈標出點的是哪一顆（11-18 使用者：報告看不出是哪個按鈕）
let LAST_BOX = null;
function showClicks(page, draw) {
  const proto = Object.getPrototypeOf(page.locator('body'));
  if (proto.__qaShow) return;
  proto.__qaShow = true;
  const orig = proto.click;
  proto.click = async function (opts) {
    try {
      const box = await this.boundingBox({ timeout: Math.min(opts?.timeout ?? 3000, 3000) });
      LAST_BOX = box;
      if (box && draw) {
        await this.page().evaluate(({ b }) => {
          document.querySelectorAll('.__qa_mark').forEach((e) => e.remove());
          const add = (css) => { const d = document.createElement('div'); d.className = '__qa_mark'; d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;${css}`; document.body.appendChild(d); };
          add(`left:${b.x + b.width / 2 - 9}px;top:${b.y + b.height / 2 - 9}px;width:18px;height:18px;border-radius:50%;background:rgba(111,184,196,.75);border:2px solid #fff`);
          setTimeout(() => document.querySelectorAll('.__qa_mark').forEach((e) => e.remove()), 1500);
        }, { b: box }).catch(() => {});
        await this.page().waitForTimeout(500);
      }
    } catch { /* 標不出來就直接點 */ }
    return orig.call(this, opts);
  };
}

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(PASSWORD);
  // 登入按鈕的可見文字是「Welcome」（accessible name 是 "Welcome Login"）
  await page.getByRole('button', { name: /Welcome|Login|登入/i }).filter({ hasNotText: /設備|device/i }).first().click();
  await page.waitForURL((u) => !String(u).includes('/login'), { waitUntil: 'commit', timeout: 30000 });
}

// 等畫面穩定：以前固定等 ms（點一下 1.2 秒、重新整理 2 秒），一頁點 40 下光等就好幾分鐘（10-30 計時）。
// 改成「API 請求都回來、而且安靜 QUIET_MS 沒有新請求」就往下；先等 FLOOR_MS 讓點擊觸發的請求發得出去
// （有的搜尋框有 300ms 防抖）。請求一直沒回來最多等 ms＋3 秒，之後照舊等載入動畫消失。
// 請求數靠 main() 掛在 page 上的計數（trackInflight）。契約：專案管理/契約_材料包加速.md
const FLOOR_MS = 250;
const QUIET_MS = 400;
const MASK_MS = 10000;
function trackInflight(page) {
  page.__inflight = 0;
  const xhr = (r) => ['xhr', 'fetch', 'document'].includes(r.resourceType());
  page.on('request', (r) => { if (xhr(r)) page.__inflight++; });
  const done = (r) => { if (xhr(r)) page.__inflight = Math.max(0, page.__inflight - 1); };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
}
async function settle(page, ms = 1200) {
  await page.waitForTimeout(FLOOR_MS);
  const end = Date.now() + ms + 3000;
  let quietSince = null;
  while (Date.now() < end) {
    if (!page.__inflight) {
      quietSince ??= Date.now();
      if (Date.now() - quietSince >= QUIET_MS) break;
    } else quietSince = null;
    await page.waitForTimeout(50);
  }
  // 載入動畫最多等 10 秒（以前 60 秒）：10-30 FW規則檢視 › 協辨單管理「刪除 → 確認」後遮罩一直不消失，
  // 4 次各卡滿 60 秒，佔整頁 505 秒的一半；那時候點擊照樣成功，遮罩其實沒擋住。
  // 只等「真的看得到」的遮罩：透明度接近 0 的不算（Playwright 的 :visible 不看透明度）。等不到就記一筆、照樣往下
  // 上面還蓋著別的東西的遮罩也不算（11-03 查清楚協辨單管理的原因）：受測系統按列上的刪除時，確認框（z-index 2018）
  // 下面會同時墊一個全畫面 loading 遮罩（2016），確認框開著它就一直在、關掉 0.5 秒內消失——它是確認框的背景，
  // 不是卡住；以前每點開一次確認框就等滿上限。判斷：遮罩中心點最上層的元素是遮罩自己（或它裡面的轉圈圈）才算擋住。
  const blocking = () => page.evaluate(() => [...document.querySelectorAll('.el-loading-mask')].filter((e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    if (!(r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05)) return false;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !top || e.contains(top);
  }).map((e) => `${e.parentElement?.tagName}.${e.parentElement?.className}`.slice(0, 80))).catch(() => []);
  const maskEnd = Date.now() + MASK_MS;
  let left = await blocking();
  while (left.length && Date.now() < maskEnd) {
    await page.waitForTimeout(200);
    left = await blocking();
  }
  if (left.length && !page.__maskWarned) {
    page.__maskWarned = true;
    console.log(`    ⚠️ 載入動畫 ${MASK_MS / 1000} 秒還沒消失，照樣往下（蓋在：${left.join('、')}；這頁之後不再提醒）`);
  }
}

// 頁 → 開頁後先做的操作。依據寫在 系統知識/業務規則/<模組>.md
const Q1 = {
  what: '時間範圍選「季 › 第1季(1Q)」',
  async run(page) {
    await page.locator('.TimeRange_value').filter({ visible: true }).first().click({ timeout: 5000 });
    await page.getByText('季', { exact: true }).filter({ visible: true }).last().click({ timeout: 5000 });
    await page.getByText('第1季(1Q)', { exact: true }).filter({ visible: true }).first().click({ timeout: 5000 });
    await page.keyboard.press('Escape').catch(() => {});
    await page.locator('.highcharts-point, .el-table__body tr').first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
  },
};
const PAGE_PREP = {
  // 資產弱點查詢：同一個時間框（11-18 使用者）。.89 這頁查詢本身 500「search_source error: The specified table does not exist.」
  //   （vul-byuser-last 表不存在，環境限制），選哪一季都 0 筆；先照做，表建好後就有資料
  '/vms/#/assetWeakness': Q1,
  // 預設本季（10～12 月）圖表全是「無資料」；時間框選 季 › 第1季 就有 30 個點可以點進明細（11-18 使用者；實測 0 → 30）
  '/vms/#/weaknessDashboard': Q1,
};

async function gotoClean(page) {
  // page.goto() 到「跟目前網址完全相同」的網址時，Chromium 對這種 hash-route SPA
  // 判斷成沒有變化，不會真的重新載入頁面——上一輪留下的彈窗、我們自己標在 DOM 上的
  // data-dx-* 屬性全部還在，蓋住畫面擋住後續點擊，卻完全沒有任何錯誤或警告。
  // 真正重播失敗不是時序問題，就是這個：一定要用 reload() 強制真的重新整理。
  if (page.url() === TARGET_URL) {
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  } else {
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  if (page.url().includes('/login')) {
    log('  🔄 被登出，重新登入');
    await login(page);
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  // 登入後第一次開目標頁會被導回 使用者(主頁)（11-04 實測：開頁的檢查都做在主頁上，Nmap Scan 排程 報了主頁的 494%）。
  //   網址不是目標頁就再開一次
  const want = TARGET_URL.split('#')[1]?.split('?')[0];
  for (let i = 0; i < 2 && want && page.url().split('#')[1]?.split('?')[0] !== want; i++) {
    await page.waitForTimeout(1000);
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  await settle(page, 2000);
  // 有圖表的頁：等圖表畫出來（最多 10 秒）。11-04 重置後資料變多、圖表變慢，重新整理完馬上找「圖表功能選單」「點長條」都找不到，
  //   Agent部署率、資產使用率、資安檢查統計 只點了 0～2 下
  if (await page.locator('.highcharts-container').count().catch(() => 0)) {
    await page.locator('.highcharts-series-group').first().waitFor({ state: 'attached', timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(500);
  }
  // 開頁後先做的操作（預設條件下沒資料、要先換條件才有東西可點）：每次重新載入都做，重播才會回到同一個狀態
  const prep = PAGE_PREP[PAGE_PATH];
  if (prep) {
    try { await prep.run(page); await settle(page, 2000); if (!gotoClean.logged) { gotoClean.logged = true; log(`  🧭 開頁先做：${prep.what}`); } }
    catch (e) { log(`  ⚠️ 開頁先做「${prep.what}」失敗：${e.message.split('\n')[0]}`); }
  }
  // 這一頁有前置資料配方（pom/recipes/）：每次重新載入後都要重做「選自己建的資料」，重播才會回到同一個狀態
  if (recipeCtx) {
    try {
      const r = await RECIPE.enter(page, recipeCtx);
      if (r?.readonly && !recipeCtx.warned) {
        recipeCtx.warned = true;
        log('  ⚠️ 套用配方後畫面還是寫「只能查看」，配方可能沒生效');
      }
    } catch (e) {
      log(`  ⚠️ 配方的進頁步驟失敗：${e.message}`);
    }
  }
}

// 照欄位名稱／提示字決定填什麼（契約_材料包補強.md A）。以前一律填 AUTO_xxx：IP、網段被擋「請輸入正確 IP 位址」、
// 網段數量被擋「A valid integer is required」，新增表單送不出去（10-30 IPAM 行網 › Private Pool、SD 私有網路配發）。
// IP、網段用 10.200～249 開頭、每次不同，不容易撞到既有資料（種子在 100.64、198.51.100、203.0.113）
const rnd = (n) => Math.floor(Math.random() * n);
function valueFor(hint) {
  const h = hint.toLowerCase();
  if (/數量|個數|筆數|count|次數|天數|數目/.test(h)) return '1';
  if (/遮罩|mask|prefix|cidr|長度/.test(h)) return '24';
  if (/網段|subnet|network|起始/.test(h)) return `10.${200 + rnd(50)}.${rnd(256)}.0`;
  if (/ip|位址|address/.test(h) && !/mail/.test(h)) return `10.${200 + rnd(50)}.${rnd(256)}.${1 + rnd(254)}`;
  if (/mail|信箱|郵件/.test(h)) return `qa${Date.now() % 100000}@example.com`;
  if (/電話|手機|phone|tel/.test(h)) return `09${String(10000000 + rnd(89999999))}`;
  if (/網址|url|link|連結/.test(h)) return 'http://example.com';
  if (/port|埠/.test(h)) return '8080';
  if (/vlan/.test(h)) return String(100 + rnd(3000));
  if (/日期|date/.test(h)) return new Date().toISOString().slice(0, 10);
  if (/數字|整數|number|integer|金額|價格/.test(h)) return '1';
  return null;
}

// ───────── 填值補強（11-03，待辦「探索填值被驗證擋住」）─────────
// 三層，前一層沒答案才用下一層：
//   1. 欄位名稱／提示字的關鍵字（上面的 valueFor）
//   2. 從既有資料學的值：探索開到編輯視窗時，欄位裡已經帶出真實值，存進 state/field_values.json（跨頁、跨輪累積），
//      新增表單同名欄位就用它（名稱類加後綴避免撞「已存在」）——使用者 10-21：「在有資料的環境下先練習怎麼建資料」
//   3. 送出被擋時看錯誤再改：前端欄位錯誤（.el-form-item__error）的訊息、後端 400 的欄位錯誤 → 用 API 文件
//      （/<模組>api/schema/）查那個欄位的型別／格式／選項／範例，填對的值再送，最多重試 2 次
// 第 0 層（11-03 使用者）：種子程式裡人寫好的值＝現成的正確答案。從 scripts/seed/seed_*.mjs 抓「欄位: 值」，
// 照 API 欄位名稱（el-form-item 的 label for＝欄位名稱）對到表單；IP／網段換第三段、名稱加後綴，免得撞種子本身
const SEED_VALUES = (() => {
  const out = {};
  for (const f of fs.readdirSync(paths.scripts('seed')).filter((x) => /^seed_.*\.mjs$/.test(x))) {
    const text = fs.readFileSync(paths.scripts('seed', f), 'utf8');
    for (const m of text.matchAll(/\b([a-z_][a-z0-9_]*)\s*:\s*(?:'([^'\n]*)'|"([^"\n]*)"|`([^`\n]*)`|(-?\d+(?:\.\d+)?)\b)/gi)) {
      const v = (m[2] ?? m[3] ?? m[4] ?? m[5] ?? '').replace(/\$\{TAG\}/g, 'QA-SEED');
      if (!v || /\$\{/.test(v) || v.length > 80) continue;
      const list = (out[m[1]] ||= []);
      if (!list.includes(v)) list.push(v);
    }
  }
  return out;
})();
function seedValue(prop) {
  const v = SEED_VALUES[prop]?.[0];
  if (v === undefined) return null;
  const ip = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v);
  if (ip) return `${ip[1]}.${ip[2]}.${100 + rnd(150)}.${ip[4]}`;
  if (/^-?\d+(\.\d+)?$/.test(v)) return v;
  // 只有種子自己的名稱（含 QA）要加後綴避免撞名；MQN、TFN、MQN_IP-table 這種是代碼，照用
  return /QA/.test(v) ? `${v.replace(/-QA\d+$/, '')}-QA${Date.now() % 10000}` : v;
}

const FIELD_MEMORY_FILE = paths.state('field_values.json');
const fieldMemory = (() => { try { return JSON.parse(fs.readFileSync(FIELD_MEMORY_FILE, 'utf8')); } catch { return {}; } })();
let fieldMemoryDirty = false;
const normLabel = (s) => String(s || '').replace(/[\s:：*＊]/g, '');
function rememberValue(label, value) {
  const k = normLabel(label);
  const v = String(value || '').trim();
  if (!k || !v || v.length > 80 || /^AUTO_/.test(v)) return;
  const list = (fieldMemory[k] ||= []);
  if (list.includes(v)) return;
  list.unshift(v);
  list.length = Math.min(list.length, 5);
  fieldMemoryDirty = true;
}
function saveFieldMemory() {
  if (!fieldMemoryDirty) return;
  // 同時跑好幾頁：寫之前再讀一次合併，不蓋掉別的行程剛存的
  let disk = {};
  try { disk = JSON.parse(fs.readFileSync(FIELD_MEMORY_FILE, 'utf8')); } catch {}
  for (const [k, vs] of Object.entries(fieldMemory)) disk[k] = [...new Set([...vs, ...(disk[k] || [])])].slice(0, 5);
  fs.mkdirSync(path.dirname(FIELD_MEMORY_FILE), { recursive: true });
  fs.writeFileSync(FIELD_MEMORY_FILE, JSON.stringify(disk, null, 2));
}
// 學來的值用在新增表單：純文字（名稱、說明）加後綴，免得撞「已存在」；有數字格式的（IP、編號）照用，撞到再靠第 3 層改
function memoryValue(label) {
  const v = fieldMemory[normLabel(label)]?.[0];
  if (!v) return null;
  return /^[\p{L}\s_-]+$/u.test(v) ? `${v}-QA${Date.now() % 10000}` : v;
}
// 送出被擋時：依錯誤訊息＋API 文件決定新值；「已存在／重複」就在原值上改一點
const UNIQUE_RE = /已存在|重複|已被使用|already exists|duplicate|unique/i;
function valueForError(label, message, current, spec) {
  if (UNIQUE_RE.test(message)) {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(current)) return `10.${200 + rnd(50)}.${rnd(256)}.${/\.0$/.test(current) ? 0 : 1 + rnd(254)}`;
    return `${current.replace(/-QA\d+$/, '')}-QA${Date.now() % 100000}`;
  }
  if (spec) {
    if (spec.enum?.length) return String(spec.enum[0]);
    if (spec.example !== undefined) return String(spec.example);
    if (/ipv4|ip/.test(spec.format || '')) return `10.${200 + rnd(50)}.${rnd(256)}.${1 + rnd(254)}`;
    if (spec.format === 'email') return `qa${Date.now() % 100000}@example.com`;
    if (spec.format === 'date') return today();
    if (spec.format === 'date-time') return new Date().toISOString().slice(0, 19);
    if (spec.format === 'uri') return 'http://example.com';
    if (spec.type === 'integer' || spec.type === 'number') return String(Math.max(1, spec.minimum ?? 1));
    if (spec.type === 'boolean') return 'true';
    if (spec.maxLength && current.length > spec.maxLength) return current.slice(0, spec.maxLength);
  }
  return valueFor(`${label} ${message}`) ?? (/整數|數字|integer|number/i.test(message) ? '1' : null);
}
// API 文件：/<前綴>/schema/（OpenAPI YAML）→ 某支 API、某個方法的請求欄位規格。每個前綴只抓一次
const schemaCache = new Map();
async function fieldSpecs(page, method, apiPath) {
  const prefix = apiPath.split('/').filter(Boolean)[0];
  if (!schemaCache.has(prefix)) {
    schemaCache.set(prefix, (async () => {
      const r = await page.request.get(`${BASE_URL}/${prefix}/schema/`, { failOnStatusCode: false }).catch(() => null);
      if (!r || !r.ok()) return null;
      try { return (await import('yaml')).parse(await r.text()); } catch { return null; }
    })());
  }
  const doc = await schemaCache.get(prefix);
  if (!doc?.paths) return {};
  // 文件裡的路徑是 /x/{id}/ 這種樣板：把實際路徑的數字段換成 {…} 再比
  const want = apiPath.replace(/\/\d+(?=\/|$)/g, '/{}');
  const key = Object.keys(doc.paths).find((p) => p.replace(/\{[^}]+\}/g, '{}') === want);
  const op = key && doc.paths[key][method.toLowerCase()];
  const deref = (s, depth = 0) => (s?.$ref && depth < 5 ? deref(s.$ref.split('/').slice(1).reduce((o, k) => o?.[k], doc), depth + 1) : s);
  const body = deref(op?.requestBody?.content?.['application/json']?.schema);
  const props = {};
  for (const [k, v] of Object.entries(body?.properties || {})) props[k] = deref(v);
  return props;
}

// 必填欄位自動填值：只處理容器裡「標了必填、目前是空的」欄位，best-effort，失敗就跳過
// 畫面沒標必填、但後端會擋的欄位（config/fill_also.txt），跟必填一起填
const FILL_ALSO = (() => {
  try {
    const names = fs.readFileSync(path.join('config', 'fill_also.txt'), 'utf8').split(/\r?\n/).map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean);
    return names.length ? new RegExp(`^\\s*\\*?\\s*(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\s*[:：]?\\s*$`) : null;
  } catch { return null; }
})();
async function fillRequired(page, scopeSel) {
  const filled = [];
  const required = page.locator(`${scopeSel} .el-form-item.is-required`);
  const items = FILL_ALSO
    ? page.locator(`${scopeSel} .el-form-item`).filter({ has: page.locator('.el-form-item__label', { hasText: FILL_ALSO }) }).or(required)
    : required;
  const n = await items.count().catch(() => 0);
  for (let i = 0; i < n; i++) {
    const item = items.nth(i);
    const label = ((await item.locator('.el-form-item__label').innerText({ timeout: 500 }).catch(() => '')) || '').trim();
    const prop = (await item.locator('label').first().getAttribute('for').catch(() => null)) || '';
    try {
      if (await item.locator('.el-transfer-panel').count()) {
        // 穿梭框（SNMP／Nmap Scan 排程 的 Network）：右邊空的就勾左邊第一筆、按往右的箭頭（第 2 顆，舊錄製腳本也是）。
        //   箭頭沒勾之前是灰的，掃描會跳過，所以要在這裡做（11-05）
        const panels = item.locator('.el-transfer-panel');
        if (await panels.nth(1).locator('.el-transfer-panel__item').count()) continue;
        // 左邊有「10.x.x.x」這種分組列，要挑真的網段（a.b.c.d/n）
        const items = panels.nth(0).locator('.el-transfer-panel__item:not(.is-disabled)').filter({ visible: true });
        const cidr = items.filter({ hasText: /\d+\.\d+\.\d+\.\d+\/\d+/ }).first();
        const first = (await cidr.count()) ? cidr : items.first();
        await first.waitFor({ timeout: 10000 }).catch(() => {});
        if (!(await first.count())) continue;
        const name = (await first.innerText().catch(() => '')).trim();
        await first.click({ timeout: 3000 });
        await item.locator('.el-transfer__button').nth(1).click({ timeout: 3000 });
        filled.push(`${label || '穿梭框'}=${name}（移到右邊）`);
      } else if (await item.locator('.el-radio-group').count()) {
        // 必填的單選組沒選：選一個。全是 /8、/16、/24 這種網段大小時選最小的那段（數字最大），比較不會撞到別人
        if (await item.locator('.el-radio.is-checked, .el-radio-button.is-active').count()) continue;
        const opts = item.locator('.el-radio, .el-radio-button');
        const texts = (await opts.allInnerTexts()).map((t) => t.trim());
        const cidr = texts.length && texts.every((t) => /^\/\d+$/.test(t));
        const pick = cidr ? texts.indexOf(texts.reduce((a, b) => (Number(b.slice(1)) > Number(a.slice(1)) ? b : a))) : 0;
        await opts.nth(pick).click({ timeout: 3000 });
        filled.push(`${label || '單選'}=${texts[pick]}`);
      } else if (await item.locator('.el-select').count()) {
        // 已經有值就不動（送出前補必填會再呼叫一次；多選再點同一個選項會把它取消掉）
        //   多選：有標籤（.el-tag）；單選（Element Plus 2.5 起）：顯示文字的 placeholder 不是透明的；舊版：input 有值
        const hasTag = await item.locator('.el-select .el-tag').count();
        const shown = await item.locator('.el-select__placeholder:not(.is-transparent)').count();
        const hasText = await item.locator('.el-select input').first().inputValue({ timeout: 500 }).catch(() => '');
        if (hasTag || shown || hasText) continue;
        await item.locator('.el-select').first().click({ timeout: 3000 });
        // 填值規則（scripts/explore/form_rules.mjs：人員選測試帳號、其他有種子選項就選種子）優先：先打字搜尋再點。
        //   11-04 IP配發申請 明細的一級維運／作業系統／機房位置選第一個選項加不進去，明細 0 筆「送出申請」就一直是灰的
        const known = formValue(label, { username: USERNAME });
        if (known) {
          await item.locator('.el-select input').first().fill(known, { timeout: 2000 }).catch(() => {});
          await page.waitForTimeout(800);
          const opt = page.locator('.el-select-dropdown__item:visible').filter({ hasText: known }).first();
          if (await opt.count()) {
            await opt.click({ timeout: 3000 });
            filled.push(`${label}=${known}（填值規則）`);
            continue;
          }
          await item.locator('.el-select input').first().fill('', { timeout: 2000 }).catch(() => {}); // 沒有這種選項：清掉打的字，照下面選
        }
        // 種子用過的選項優先（例：部門 TFN），沒有才選第一個
        const want = SEED_VALUES[prop]?.find((v) => !/^\d+$/.test(v));
        const hit = want ? page.locator('.el-select-dropdown__item:visible').filter({ hasText: want }).first() : null;
        if (hit && (await hit.count())) {
          await hit.click({ timeout: 3000 });
          filled.push(`${label}=${want}（種子）`);
        } else {
          await page.locator('.el-select-dropdown__item:visible').first().click({ timeout: 3000 });
          filled.push(`${label}=第一個選項`);
        }
      } else if (await item.locator('.el-date-editor').count()) {
        // 起訖型（el-range-editor）起訖一起填：只填起日會晚於原本的迄日，離開欄位就被元件退回原值，
        //   卻已被當成「存的值」→ 編輯重開比對誤判（11-05 FW規則檢視 › 防火牆稽核啟動「稽核期間」，PATCH 送的是原值）
        const inputs = item.locator('.el-date-editor input');
        const day = (offset) => today(offset);
        if ((await inputs.count()) >= 2) {
          await inputs.nth(0).fill(day(0), { timeout: 3000 });
          await inputs.nth(1).fill(day(30), { timeout: 3000 });
          await inputs.nth(1).press('Enter');
          filled.push(`${label}=今天～30 天後`);
        } else {
          await inputs.first().fill(day(0), { timeout: 3000 });
          await inputs.first().press('Enter');
          filled.push(`${label}=今天`);
        }
      } else if (await item.locator('input:not([type=checkbox]):not([type=radio]):not([readonly]), textarea').count()) {
        const input = item.locator('input:not([type=checkbox]):not([type=radio]):not([readonly]), textarea').first();
        if (!(await input.inputValue().catch(() => ''))) {
          const isNumber = (await input.getAttribute('type')) === 'number';
          // 沒有欄位名稱的（例：網段數量）看提示字
          const hint = `${label} ${(await input.getAttribute('placeholder').catch(() => '')) || ''}`;
          const fromSeed = seedValue(prop);
          const v = fromSeed ?? (isNumber ? '1' : valueFor(hint) ?? memoryValue(label));
          await input.fill(v ?? `AUTO_${Date.now() % 100000}`, { timeout: 3000 });
          filled.push(`${label || hint.trim()}=${v ?? '自動值'}`);
        }
      }
    } catch {
      filled.push(`${label}=填值失敗`);
    }
  }
  return filled;
}

const firstRowProtected = async (page) => PROTECT.test(await page.locator('.el-table__body tr').filter({ visible: true }).first().innerText().catch(() => ''));
const protectedError = () => Object.assign(new Error('受保護的資料列（admin／登入帳號），不操作'), { protected: true });

// 依「簽名＋序號」找回按鈕並點擊。找不到／點不到都丟出有說明的 Error，
// 呼叫端（replay）接住後能印出「卡在哪一步、為什麼」，不要悄悄回 false 什麼都看不到。
async function clickStep(page, step) {
  const list = await page.evaluate(SCAN_FN, { scopeSel: step.scope, rowLimit: ROW_LIMIT, dateTag: DATE_TAG });
  const hit = list.find((c) => c.sig === step.sig && c.ord === step.ord);
  if (!hit) {
    const got = list.filter((c) => c.sig === step.sig).map((c) => c.ord);
    throw new Error(`找不到「${step.label}」（scope=${step.scope || '頁面'}，同簽名的序號有 [${got.join(',')}]，要的是 ${step.ord}）`);
  }
  const loc = page.locator(`[data-dx-k="${hit.k}"]`).first();
  if (PROTECT) {
    // 受保護的列：列上的按鈕、這一列的勾選框、表頭全選（會連它一起選）、批次鈕（下面會先勾第一列）都不點
    const where = await loc.evaluate((el) => ({ row: el.closest('tr')?.innerText || '', header: !!el.closest('.el-table__header-wrapper') })).catch(() => ({ row: '', header: false }));
    if (where.header || PROTECT.test(where.row) || (hit.disabled && (await firstRowProtected(page)))) throw protectedError();
  }
  if (hit.disabled && step.kind !== 'tab') {
    // 批次類按鈕常常要先勾選一列才會亮：勾第一列再試一次
    await page.locator('.el-table__body tr').first().locator('.el-checkbox').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(400);
    // 勾了還是停用＝本來就不能按（FW規則檢視 › 協辨單管理 列上的「不符合」是狀態標籤，2026-10-29）
    if (await loc.isDisabled().catch(() => false)) {
      const e = new Error(`「${step.label}」是停用的，勾了第一列也一樣`);
      e.disabled = true;
      throw e;
    }
  }
  await act(page, loc, step);
  return true;
}

// 下拉框打開沒選項（act 裡記，main 收進 checks；同一個下拉只記一次）
const selectNotes = [];
// 點擊前開著幾層視窗：點完少一層＝視窗關了（送出成功），算有反應（11-18 IP配發申請「新增單筆」填齊送出後視窗關閉，被報沒反應）
const WINDOW_SEL = '.el-dialog, .el-drawer, div.panel';
let layersBefore = 0;
// 浮出面板（篩選漏斗打開的 el-popover AdvanceFilterPop）：點完多一個＝有反應（11-18 IP配發申請 4 個頁籤的漏斗被報沒反應）
const POP_SEL = '.el-popover';
let popsBefore = 0;

// 輸入框填值前的表格內容：篩選查核用來判斷「這個框到底有沒有篩這張表」（11-05 PGW管理「搜尋關鍵字」只篩左邊清單）
let tableBeforeInput = null;
const tableText = (page) => page.evaluate(() => [...document.querySelectorAll('.el-table__body-wrapper .el-table__body tr')]
  .filter((tr) => tr.getBoundingClientRect().height > 0).map((tr) => tr.innerText.replace(/\s+/g, ' ').trim()).join('\n')).catch(() => null);

// 對候選元素「做動作」：輸入框是填值＋Enter，其他是點擊。輸入的值第一次決定後存在 step 裡，
// 重播時用同一個值，保證每次重播的狀態一樣。
async function act(page, loc, step) {
  if (step.kind === 'input') {
    if (step.value === undefined) {
      // 搜尋值取自表格第一列「這個搜尋框對應的那一欄」的完整值：保證是系統裡真實存在的資料，搜得到東西。
      // 〔11-03 第三輪〕以前一律取第一列第一格的前 6 個字：「申請人員帳號」框填單號 A20261、「Hostname」框填 IP 片段 10.0.0，
      // 資產管理 13 頁、上百筆「結果是 0 筆」全是誤判。完整值也避免完整比對的欄位（ip=）被片段搜成 0 筆。
      // 對應欄：提示字或標籤去掉「請輸入／搜尋…」「帳號／關鍵字」後，跟表頭互相包含；通用的「關鍵字」框才取第一格
      const ph = (await loc.getAttribute('placeholder', { timeout: 500 }).catch(() => '')) || '';
      const label = await loc.evaluate((e) => (e.closest('.el-form-item')?.querySelector('.el-form-item__label')?.textContent || '').trim()).catch(() => '');
      const key = (label || ph).replace(/^(請輸入|請選擇|輸入|搜尋|查詢)\s*/, '').replace(/[：:*]/g, '').replace(/(帳號|關鍵字|名稱)$/, '').trim();
      const { cell, matched } = await page.evaluate((key) => {
        const t = [...document.querySelectorAll('.el-table')].find((e) => e.getBoundingClientRect().height > 0);
        const row = [...(t?.querySelectorAll('.el-table__body tr') || [])].find((tr) => tr.getBoundingClientRect().height > 0);
        const cells = [...(row?.cells || [])].map((td) => (td.innerText || '').split('\n')[0].trim());
        const heads = [...(t?.querySelectorAll('.el-table__header-wrapper th') || [])].map((th) => (th.innerText || '').trim());
        if (!key) return { cell: cells.find(Boolean) || '', matched: true };
        const i = heads.findIndex((h) => h && (h.includes(key) || key.includes(h)));
        return i >= 0 ? { cell: cells[i] || '', matched: true } : { cell: cells.find(Boolean) || '', matched: false };
      }, key).catch(() => ({ cell: '', matched: false }));
      // 帳號欄顯示「admin(danielhtlin)」（帳號＋姓名），搜尋框只認帳號（11-03 驗證：整串搜是 0 筆）。
      // 欄名不一定有「帳號」：FW規則檢視 › 防火牆Rule盤點「確認者」顯示「ansonwang(王聖安)」，後端只收帳號或姓名
      // （confirm_by_name__icontains／confirm_by_display_name__icontains，11-05 實測整串 0 筆、帳號 5 筆）→ 值長這樣就只取帳號
      const acct = /帳號/.test(label || ph) || /^[\w.@-]+\s*[(（][^()（）]+[)）]$/.test(cell);
      step.value = (acct ? cell.replace(/\s*[(（].*[)）]\s*$/, '') : cell) || 'a';
      // 篩選規則只查「真的搜尋框」、值是從對應欄取來的（11-03 第二輪 271 筆誤判：設定表單的輸入框也被當成搜尋、
      // 第一列沒字時搜「a」）。提示字像搜尋，或在篩選面板裡，才算搜尋框；對不到欄位的不判
      const inPanel = await loc.evaluate((e) => !!e.closest('.el-popper, .el-popover, .AdvanceFilter, .filter, [class*=search]')).catch(() => false);
      step.searchBox = !!cell && matched && (/搜尋|查詢|關鍵|search|keyword|filter/i.test(ph) || inPanel);
    }
    tableBeforeInput = await tableText(page);
    await loc.fill(step.value, { timeout: 5000 });
    await loc.press('Enter');
    return;
  }
  if (step.kind === 'select') {
    // 打開下拉 → 數選項 → 選一個（第一次決定選第幾個，重播選同一個）；0 個選項記下來給 main 變成「要看」
    await loc.click({ timeout: 5000 });
    const opts = page.locator('.el-select-dropdown__item:not(.is-disabled)').filter({ visible: true });
    await opts.first().waitFor({ timeout: 4000 }).catch(() => {});
    // 有的下拉第一下只拿到焦點、第二下才打開（11-18 申請逾期通知設定 收件者：第一下 0 個、第二下 474 個）
    //   實測規律：欄位卡在「已有焦點」時一直點都不開，要先失焦（點別處）再點才開 → 重試前先 blur
    for (let t = 0; t < 2 && !(await opts.count().catch(() => 0)); t++) {
      await page.evaluate(() => document.activeElement?.blur?.()).catch(() => {});
      await page.waitForTimeout(300);
      await loc.click({ timeout: 3000 }).catch(() => {});
      await opts.first().waitFor({ timeout: 3000 }).catch(() => {});
    }
    const n = await opts.count().catch(() => 0);
    // 下拉面板真的打開、裡面寫「無數據／暫無資料」才算空的；面板根本沒打開（點不開）不記「要看」，避免誤報
    //   （11-18：第一個頁籤的收件者點 3 下都沒打開，其他頁籤同一欄 474 人正常）
    const openedEmpty = !n && (await page.locator('.el-select-dropdown__empty, .el-select-dropdown .el-empty').filter({ visible: true }).count().catch(() => 0)) > 0;
    if (!n && !openedEmpty) { await page.keyboard.press('Escape').catch(() => {}); return; }
    if (!n) {
      selectNotes.push({ rule: '下拉有選項', path: [step.label || step.text || step.sig || '下拉'], ok: false, level: 'warn', detail: `「${step.label || step.text || String(step.sig || '下拉').replace(/^select:/, '')}」打開後沒有任何選項（空的或載入失敗）` });
      await page.keyboard.press('Escape').catch(() => {});
      return;
    }
    // 選一個還沒選的（已選的有 is-selected）；多選框選完要按 Esc 收起
    if (step.pick === undefined) {
      const free = await opts.evaluateAll((es) => es.findIndex((e) => !e.classList.contains('is-selected'))).catch(() => 0);
      step.pick = free < 0 ? 0 : free;
    }
    await opts.nth(Math.min(step.pick, n - 1)).click({ timeout: 3000 });
    if (await page.locator('.el-select-dropdown').filter({ visible: true }).count().catch(() => 0)) await page.keyboard.press('Escape').catch(() => {});
    return;
  }
  if (step.kind === 'date') {
    // 日期選擇器：起訖型填「30 天前～今天」，單日型填今天，按 Enter 套用（每次重播填一樣的值）
    const inputs = loc.locator('input');
    const n = await inputs.count();
    const day = (offset) => today(offset);
    if (n >= 2) {
      await inputs.nth(0).click({ timeout: 5000 });
      await inputs.nth(0).fill(day(-30), { timeout: 5000 });
      await inputs.nth(1).fill(day(0), { timeout: 5000 });
      await inputs.nth(1).press('Enter');
    } else {
      await inputs.first().click({ timeout: 5000 });
      await inputs.first().fill(day(0), { timeout: 5000 });
      await inputs.first().press('Enter');
    }
    await page.keyboard.press('Escape').catch(() => {});
    return;
  }
  if (step.kind === 'tag') {
    // 標籤勾選選單：打開 → 第一個選項有下一層就展開、勾下一層第一個，沒有就勾它本身 → Escape 收起
    await loc.click({ timeout: 5000 });
    const menu = page.locator('.el-cascader__dropdown:visible, .el-cascader-panel:visible').last();
    const first = menu.locator('.el-cascader-menu').first().locator('.el-cascader-node').first();
    await first.waitFor({ timeout: 5000 });
    const hasChild = (await first.locator('.el-cascader-node__postfix').count()) > 0;
    let target = first;
    if (hasChild) {
      await first.locator('.el-cascader-node__label').click({ timeout: 3000 });
      target = menu.locator('.el-cascader-menu').nth(1).locator('.el-cascader-node').first();
      await target.waitFor({ timeout: 5000 });
    }
    const box = target.locator('.el-checkbox, .el-radio');
    if (await box.count()) await box.first().click({ timeout: 3000 });
    else await target.click({ timeout: 3000 });
    await page.keyboard.press('Escape').catch(() => {});
    return;
  }
  if (step.kind === 'chartzoom') {
    // 圖表縮放：在繪圖區中間從 30% 拖到 60% 的寬度，模擬「按住左鍵拖曳框選」
    const box = await loc.boundingBox();
    if (!box) throw new Error('圖表繪圖區沒有位置，拖不了');
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.3, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, y, { steps: 10 });
    await page.mouse.up();
    return;
  }
  // SVG 元素（圖表選單按鈕、長條）常被圖表自己的透明圖層蓋住，一般 click 會判定「被擋住」而等到逾時
  const force = step.kind === 'chartmenu' || step.kind === 'chartpoint';
  try {
    await loc.click({ timeout: 5000, ...(force ? { force: true } : {}) });
  } catch (e) {
    // 收據對話框的隱藏複本（pointer-events:none，見記憶 PdfDialog ghost dialog）擋住點擊：
    // 11-03 資產負責人變更 收據「寄送email」逾時 2 次。按鈕是停用的就照樣算失敗，不硬點
    if (force || !/Timeout/.test(e.message) || (await loc.isDisabled().catch(() => true))) throw e;
    await loc.click({ timeout: 3000, force: true });
  }
}

// C 類規則：「要先選擇或搜尋，表格才有資料」——操作說明裡寫的「選擇不同盤點後，下方清單會顯示…」
// 這類頁面，一進去表格是空的，後面的列操作全部點不到。表格空的時候依序試：
//   1. 頁面上的下拉選單（例如資產盤點選擇）選第一個選項
//   2. 按「搜尋」或「查詢」
// 這些動作是確定性的（永遠選第一個），每次重播都會做一樣的事，狀態可以重現。
async function ensureData(page) {
  // 「空的」要同時認兩種表格：Element 的 el-table（0 列），以及系統自製的表格（資產盤點確認就是，
  // class 是 fixedLeft/fixedRight，不是 el-table）——自製表格空的時候會顯示 el-empty「暫無資料」。
  const isEmpty = () =>
    page.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const outside = (e) => !e.closest('.el-dialog, div.panel, [role=tooltip], .el-select-dropdown');
      const emptyShown = [...document.querySelectorAll('.el-empty, .el-table__empty-block')].some((e) => vis(e) && outside(e));
      const elTables = [...document.querySelectorAll('.el-table')].filter((t) => vis(t) && outside(t));
      const elEmpty = elTables.length > 0 && elTables.every((t) => t.querySelectorAll('.el-table__body-wrapper tbody tr').length === 0);
      // 沒有表格、也沒有圖表，只有一個還沒選的下拉（顯示空白提示字）＝要先選才有內容（2026-10-29）：
      // RAS連線查閱 › 查詢RAS連線紀錄「請先選擇 Token」、FW規則檢視 › 防火牆盤點統計「稽核事件：請選擇」（以前都點 0 次）
      const hasContent = elTables.length > 0 || [...document.querySelectorAll('.highcharts-container, .fixedLeft, .fixedRight')].some(vis);
      const askChoose = !hasContent && [...document.querySelectorAll('.el-select__placeholder.is-transparent')].some(
        (e) => /請(先)?選擇/.test(e.textContent) && vis(e) && outside(e) && !e.closest('.el-aside, aside, header, .el-header, .el-pagination'),
      );
      // 「暫無資料」只在看得到的表格都沒有列時才算空：資產組態與風險 › 資產組態範本管理 表格有 2 筆，
      // 旁邊還沒選東西的區塊也顯示 el-empty，以前被當成整頁空的、跑去換下拉按搜尋（11-03）
      const anyRows = elTables.some((t) => t.querySelectorAll('.el-table__body-wrapper tbody tr').length > 0);
      return (emptyShown && !anyRows) || elEmpty || askChoose;
    });
  // 資料量大的頁，表格比 settle 晚 1～2 秒才有列（11-04 重置後：資產管理 › 軟體查詢 191 萬筆、設備序號查詢 1.7 萬筆，
  // 一 reload 是空表、2 秒後 30 列）——以前直接當成空的，去移標籤、換下拉、按搜尋，log 還寫「都沒有資料」。先等最多 8 秒
  // 真的空的頁只等第一次（重播每次都會叫這裡，不然每次多 8 秒）
  for (let i = 0; i < (ensureData.knownEmpty ? 1 : 16); i++) {
    if (!(await isEmpty())) return null;
    if (i < 15) await page.waitForTimeout(500);
  }
  // 第一次已經試過、確定沒資料：重播不再移標籤／換下拉／按搜尋（11-18：申請逾期通知設定 沒表格卻被判空，
  //   每次重播都去「收件者」474 人的下拉連選 6 個，第三個頁籤就 Page crashed；使用者手動切頁籤正常）
  if (ensureData.knownEmpty) return null;
  // 先試：移除頁面一進來就帶著的預設篩選標籤。資產盤點確認預設帶「一級維運：<目前登入者>」，
  // admin 名下沒有資產所以整頁是空的；移除標籤後就有 570 筆（2026-10-05 實測）。
  const tags = page.getByRole('button', { name: '關閉此標籤' }).filter({ visible: true });
  const removed = [];
  while ((await tags.count()) > 0 && removed.length < 5) {
    const tagText = ((await tags.first().locator('xpath=..').innerText({ timeout: 1000 }).catch(() => '')) || '').trim();
    await tags.first().click({ timeout: 3000 }).catch(() => {});
    await settle(page);
    removed.push(tagText || '(篩選標籤)');
    if (!(await isEmpty())) return `表格原本是空的，移除了預設篩選「${removed.join('、')}」`;
  }
  const select = page
    .locator('.el-select')
    .filter({ visible: true })
    .filter({ hasNot: page.locator('.is-disabled') });
  const candidates = await select.evaluateAll((els) =>
    els.map((e, i) => ({ i, skip: !!e.closest('.el-pagination, .PageItem, aside, .el-aside, header, .el-header, [role=tooltip], .el-dialog, div.panel') })),
  );
  const first = candidates.find((c) => !c.skip);
  if (first) {
    // 下拉選單可能「已經選了一個、但那一個剛好沒資料」（資產盤點確認預設選最新一期盤點，是空的），
    // 所以不是只選第一個，而是依序換選項，換到有資料為止（最多試 6 個）
    for (let n = 0; n < 6; n++) {
      try {
        await select.nth(first.i).click({ timeout: 3000 });
        const opts = page.locator('.el-select-dropdown__item').filter({ visible: true });
        await opts.first().waitFor({ timeout: 8000 });
        if (n >= (await opts.count())) {
          await page.keyboard.press('Escape');
          break;
        }
        const opt = opts.nth(n);
        const label = (await opt.innerText()).trim();
        await opt.click();
        await settle(page);
        if (!(await isEmpty())) return `表格原本是空的，先選了「${label}」`;
      } catch {
        await page.keyboard.press('Escape').catch(() => {});
        break;
      }
    }
  }
  const search = page.getByRole('button', { name: /^\s*(搜尋|查詢)\s*$/ }).filter({ visible: true }).first();
  if (await search.count()) {
    await search.click({ timeout: 3000 }).catch(() => {});
    await settle(page);
    if (!(await isEmpty())) return '表格原本是空的，先按了搜尋';
  }
  ensureData.knownEmpty = true;
  return '表格是空的，試過換下拉選項和按搜尋都沒有資料';
}

// B 類規則：「先勾選資料列，批次按鈕才會出現」（刪除已選、批量清除…預設根本不在畫面上）
// el-table 和系統自製表格都適用：找第一個「有勾選框的資料列」
async function checkFirstRow(page) {
  const box = page.locator('tbody tr').filter({ has: page.locator('.el-checkbox') }).filter({ visible: true }).first().locator('.el-checkbox').first();
  if (!(await box.count())) return false;
  // 看得到但點不下去（停用、被遮住）＝當沒有勾選框，這條路徑跳過；不能丟例外——根層 replay 沒包 try，
  // 一丟整頁中止（11-26 gcb 機關總覽管理：列表是空的，3 秒逾時 Fatal，後面的路徑全沒探、算「沒跑完」）
  try { await box.click({ timeout: 3000 }); } catch { return false; }
  await page.waitForTimeout(500);
  return true;
}

// 圖表選單的「View in full screen」會讓圖表蓋住整個畫面，後面的點擊全部被擋住逾時（2026-10-05 資產使用率）。
// 記錄完結果就退出全螢幕，讓同層下一個選項點得到。
async function exitFullscreen(page) {
  await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null)).catch(() => {});
}

// 從乾淨頁面重播一條路徑（不含最後一步）；成功回 true，失敗回傳失敗原因字串
async function replay(page, pathSteps) {
  await gotoClean(page);
  await ensureData(page);
  for (const step of pathSteps) {
    if (step.fill) {
      await fillRequired(page, step.scope);
      continue;
    }
    if (step.kind === 'checkrow') {
      if (PROTECT && (await firstRowProtected(page))) return '第一列是受保護的資料（admin／登入帳號），不勾選';
      if (!(await checkFirstRow(page))) return '找不到第一列的勾選框';
      continue;
    }
    // 每一步點完都重新標記「新冒出的容器」，下一步（scope = [data-dx-scope]）才知道要在哪個容器裡找
    await page.evaluate(MARK_CONTAINERS_FN, [CONTAINER_SEL, DATE_TAG]);
    try {
      await clickStep(page, step);
    } catch (e) {
      return `在「${step.label}」這一步失敗：${e.message}`;
    }
    await settle(page);
    await page.evaluate(NEW_CONTAINER_FN, CONTAINER_SEL);
    if (step.kind === 'tab') await ensureData(page); // 每個分頁的表格也可能要先選／先搜尋才有資料
  }
  return true;
}

// ───────────────────────── 主流程 ─────────────────────────
const logLines = [];
const seenForeignWs = new Set(); // WebSocket 連到別台機器：每台只記一次（page.on('console')）
const log = (s) => {
  console.log(s);
  logLines.push(s);
};

async function main() {
  // EXPLORE_SLOWMO：每個動作之間停幾毫秒（IPAM 後端限流門檻很低，2026-10-14）
  const browser = await chromium.launch({ headless: HEADLESS, slowMo: Number(process.env.EXPLORE_SLOWMO || 0) });
  // EXPLORE_AUTH：explore.mjs 已登入的狀態，沿用就不用再登入一次（11-18）；過期的話 open() 被導到登入頁會自己重登
  const AUTH = process.env.EXPLORE_AUTH && fs.existsSync(process.env.EXPLORE_AUTH) ? process.env.EXPLORE_AUTH : undefined;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, ...(AUTH ? { storageState: AUTH } : {}) });
  // 圖表選單的「Print chart」會呼叫 window.print()：不開畫面時馬上返回；看畫面時 Chrome 會開列印預覽，
  // 頁面卡住、後面的點擊全部逾時（11-18 資產使用率實測 headless 不卡）。一律換成只記次數、不開預覽
  await context.addInitScript(() => { window.__dxPrinted = 0; window.print = () => { window.__dxPrinted++; }; });
  context.on('page', (p) => { liveView(p); }); // 辦公室「即時畫面」（12-08）
  const page = await context.newPage();
  await attachClickCoverage(page, '探索'); // 設 CLICK_COVERAGE 才記（tests/click-coverage.cjs）
  showClicks(page, !HEADLESS);
  trackInflight(page);
  page.on('dialog', (d) => d.accept().catch(() => {})); // 原生 confirm() 一律按確定，才走得到下一層

  // 每一步期間的 API / console 錯誤，點擊前清空、點擊後收集
  let stepApis = [];
  const noDownload = new Set(); // 這頁等滿 90 秒都沒下載的匯出鈕（按鈕文字），再遇到只等 10 秒
  let stepConsole = [];
  let stepWrites = []; // 寫入請求的完整資訊，給「新增後找得到／刪除後找不到／編輯後值有變」查核用
  let stepBad = []; // 寫入被後端擋（400／422）的回應：欄位錯誤拿來改值重送
  // 被限流（429）的次數：篩選、重開比對那一步有 429，畫面是舊的／空的，比不了，記「要看」不判失敗
  //   （11-05 缺陷員：IPAM TWNIC Pool 備註重開變空、行網 IP v4 UE IP 篩選，都是那一步 API 回 429 的誤判）
  let throttled = 0;
  // 規則查核（探索即測試，設計_探索即測試.md 第 4 節 ②③）：{ rule, path, ok, detail, level? }
  //   ok:false ＝失敗；level:'warn' ＝要看、不算失敗。開頁後的種子檢查就會用到，要在最前面宣告
  const checks = [];
  page.on('response', (r) => {
    const t = r.request().resourceType();
    if (t !== 'xhr' && t !== 'fetch') return;
    const method = r.request().method();
    // query：篩選查核要看搜尋值有沒有送到 API（11-05 PGW管理「搜尋關鍵字」只篩左邊清單、不打表格的 API）
    const search = new URL(r.url()).search;
    let query = search;
    try { query = decodeURIComponent(search.replace(/\+/g, ' ')); } catch {}
    stepApis.push({ method, path: new URL(r.url()).pathname, status: r.status(), query });
    if (r.status() === 429) throttled++;
    if (method !== 'GET' && (r.status() === 400 || r.status() === 422)) stepBad.push({ method, path: new URL(r.url()).pathname, body: r.json().catch(() => null) });
    if (method !== 'GET' && r.status() < 300) {
      let sent = null;
      try { sent = r.request().postDataJSON(); } catch {}
      stepWrites.push({ method, url: r.url(), status: r.status(), headers: r.request().headers(), sent, body: method === 'POST' ? r.json().catch(() => null) : null });
    }
  });
  page.on('console', (m) => {
    // 瀏覽器解析 SVG 屬性的警告（圖表沒資料算出 NaN，例：作業系統部門分析 rotate(-45 NaN NaN)）：畫面正常，使用者 11-10 說不算缺陷
    if (m.type() !== 'error' || /^Error: <\w+> attribute [\w-]+: /.test(m.text())) return;
    // WebSocket 連到別台機器（11-26）：系統設定前端把 jwt-expired-notify 寫死成 ws://10.11.233.81（.89 從 10-07 就這樣），
    // 頁面載入時連一次、失敗就 404；剛好落在哪一步就判那頁失敗＝每輪隨機掛 1～2 頁。算環境問題：整輪只記一行 log，不判頁面失敗
    const ws = m.text().match(/WebSocket connection to 'wss?:\/\/([^/']+)/);
    if (ws && BASE_URL && ws[1] !== new URL(BASE_URL).host) {
      if (!seenForeignWs.has(ws[1])) { seenForeignWs.add(ws[1]); log(`  〔環境〕前端的 WebSocket 連到別台機器 ${ws[1]}（不是受測站），不判頁面失敗：${m.text().slice(0, 160)}`); }
      return;
    }
    stepConsole.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => stepConsole.push(`[pageerror] ${String(e.message).slice(0, 200)}`));
  // 匯出／下載（11-04）：點擊觸發的下載先收著，recordClick 存檔並查「副檔名跟內容一致」
  const stepDownloads = [];
  page.on('download', (d) => stepDownloads.push(d));

  log(`🔎 深層探索：${TARGET_URL}（深度 ${MAX_DEPTH}、上限 ${MAX_ACTIONS} 次點擊）`);
  if (!AUTH) await login(page);
  if (RECIPE) {
    try {
      recipeCtx = await RECIPE.setup(page, { baseUrl: BASE_URL });
      log(`  🧪 前置資料配方「${RECIPE.name}」：建了「${recipeCtx.name}」（${recipeCtx.deadline || ''}）`);
    } catch (e) {
      log(`  ⚠️ 前置資料配方「${RECIPE.name}」失敗，改用沒有前置資料的方式探索：${e.message}`);
    }
  }
  await gotoClean(page);
  const primed = await ensureData(page);
  if (primed) log(`  📋 ${primed}`);
  // ③ 種子：空環境的模組（資料全靠種子）列表是空的＝種子沒出現在這頁。不是每頁都有種子，先記「要看」不算失敗
  //   不判：資料只來自 AssetAgent 回報、種子建不出來的頁（資產組態比對查詢＝範本×Agent 盤點結果，11-05）；
  //   種子答案第 5 欄有寫（種子顯示在表格以外，例：機關總覽管理 的機關是左側卡片，表格是選中機關的設備）
  const NO_SEED_DATA = ['/gcb/#/compareCheck'];
  const seedElsewhere = SEED_ANSWERS.some((a) => a.page === PAGE_PATH && a.itemSel);
  if (/^\/(gcb|ipamFixed|ipamMobile)\//.test(PAGE_PATH) && !NO_SEED_DATA.includes(PAGE_PATH) && !seedElsewhere) {
    const hasTable = await page.locator('.el-table').filter({ visible: true }).count().catch(() => 0);
    const rows = await page.locator('.el-table__body-wrapper .el-table__body tr').filter({ visible: true }).count().catch(() => 0);
    if (hasTable && !rows) checks.push({ rule: '種子出現', path: ['(開頁)'], ok: false, level: 'warn', detail: '空環境模組的列表是空的，種子可能沒建到這頁的資料' });
  }
  // ③ 種子答案（scripts/seed/seed_answers.mjs，筆數由種子資料算）：搜種子關鍵字，總筆數要剛好等於種子建的筆數。做完重新整理，探索從乾淨狀態開始
  const answers = SEED_ANSWERS.filter((a) => a.page === PAGE_PATH);
  for (const { keyword, count, from, itemSel } of answers) {
    const p = [`(搜種子「${keyword}」)`];
    // 沒有搜尋框的頁直接數畫面上含關鍵字的項目（11-05：組態模組排程管理 沒搜尋框；機關總覽管理 的機關在左側卡片、表格是選中機關的設備）。
    //   第 5 欄寫了選擇器就數那種元素，沒寫就數表格列
    const countOnScreen = () => page.evaluate(({ sel, kw }) => [...document.querySelectorAll(sel || '.el-table__body-wrapper .el-table__body tr')]
      .filter((e) => e.getBoundingClientRect().height > 0 && e.innerText.includes(kw)).length, { sel: itemSel, kw: keyword }).catch(() => null);
    if (itemSel) {
      const got = await countOnScreen();
      checks.push({ rule: '種子答案', path: p, ok: got === Number(count), detail: `畫面上（${itemSel}）含「${keyword}」${got} 個，種子建了 ${count} 筆（${from}）` });
      continue;
    }
    // 頁面上的搜尋框：看得到、能輸入、不在下拉／日期／視窗裡；提示字像搜尋的優先
    const k = await page.evaluate(() => {
      const ok = [...document.querySelectorAll('input')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && !e.readOnly && !e.disabled && ['text', 'search', ''].includes(e.type)
          && !e.closest('.el-select, .el-date-editor, .el-cascader, .el-dialog, .el-drawer, .el-message-box, .el-popper, .el-pagination');
      });
      const pick = ok.find((e) => /搜尋|關鍵|查詢|search|keyword/i.test(e.placeholder || '')) || ok[0];
      if (!pick) return null;
      pick.setAttribute('data-dx-answer', '1');
      return pick.placeholder || '(沒有提示字)';
    }).catch(() => null);
    if (!k) {
      const got = await countOnScreen();
      checks.push(got
        ? { rule: '種子答案', path: p, ok: got === Number(count), detail: `沒有搜尋框，列表上含「${keyword}」${got} 列，種子建了 ${count} 筆（${from}）` }
        : { rule: '種子答案', path: p, ok: false, level: 'warn', detail: `找不到搜尋框、列表上也沒有「${keyword}」，核對不了（應該 ${count} 筆，${from}）` });
      continue;
    }
    const input = page.locator('[data-dx-answer]').first();
    await input.fill(keyword, { timeout: 5000 }).catch(() => {});
    await input.press('Enter').catch(() => {});
    await settle(page);
    const got = await page.evaluate(() => {
      const t = document.querySelector('.el-pagination__total');
      const n = t && t.getBoundingClientRect().width > 0 ? Number((t.innerText.match(/\d+/) || [])[0]) : NaN;
      if (!Number.isNaN(n)) return n;
      return [...document.querySelectorAll('.el-table__body-wrapper .el-table__body tr')].filter((tr) => tr.getBoundingClientRect().height > 0).length;
    }).catch(() => null);
    checks.push({ rule: '種子答案', path: p, ok: got === Number(count), detail: `搜尋框（${k}）搜「${keyword}」${got} 筆，種子建了 ${count} 筆（${from}）` });
    await gotoClean(page);
    await ensureData(page);
  }

  // 起點：頁面本身＋每個頁籤。連續兩次掃到一樣多才算畫面穩定（最多 4 秒）：
  //   11-04 IP配發許可 有一輪掃的時候頁籤還沒畫出來，「配發完成」「配發退回」整個沒探；圖表頁也一樣
  let rootScan = await page.evaluate(SCAN_FN, { scopeSel: null, rowLimit: ROW_LIMIT, dateTag: DATE_TAG });
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(800);
    const again = await page.evaluate(SCAN_FN, { scopeSel: null, rowLimit: ROW_LIMIT, dateTag: DATE_TAG });
    const same = again.length === rootScan.length;
    rootScan = again;
    if (same) break;
  }
  const tabs = rootScan.filter((c) => c.kind === 'tab');
  const baseStarts = [[]].concat(tabs.slice(1).map((t) => [{ sig: t.sig, ord: t.ord, kind: 'tab', scope: null, label: t.text }]));
  // B 類：每個起點再多一個「先勾第一列」的版本，只探索勾選後才冒出來的新按鈕（見下面 variantOf）
  const CHECK_STEP = { kind: 'checkrow', sig: 'checkrow', ord: 0, scope: null, label: '(勾選第一列)' };
  const starts = baseStarts.map((p) => ({ prefix: p })).concat(baseStarts.map((p) => ({ prefix: [...p, CHECK_STEP], variantOf: JSON.stringify(p.map((s) => s.sig)) })));
  log(`  起點 ${baseStarts.length} 個（頁面本身＋${Math.max(0, tabs.length - 1)} 個其他頁籤），每個再加「先勾第一列」的版本`);
  const baseSigs = new Map(); // 起點 → 沒勾選時就看得到的按鈕簽名

  const screens = []; // 每個「點了之後出現的畫面」
  const findings = []; // 缺陷線索
  let actionCount = 0;
  // 點擊上限每個頁籤各自算（11-03）：以前整頁共用 80 下，資產管理 › IP配發申請 前幾個頁籤就用完，後面頁籤的視窗輪不到。
  // 整頁另有總上限（--max × 頁籤數，最多 3 倍），免得頁籤很多的頁跑不完
  const TOTAL_CAP = Math.min(MAX_ACTIONS * Math.max(1, baseStarts.length), MAX_ACTIONS * 3);
  const tabCounts = new Map();
  let tabKey = '';
  let hitTabLimit = false;
  const overBudget = () => {
    const over = (tabCounts.get(tabKey) || 0) >= MAX_ACTIONS || actionCount >= TOTAL_CAP;
    if (over) hitTabLimit = true;
    return over;
  };
  const countAction = () => { actionCount++; tabCounts.set(tabKey, (tabCounts.get(tabKey) || 0) + 1); };
  // 會讓資料消失或變樣的動作排在同一層最後（11-03）：RAS連線查閱 › Token 排程 先按了刪除／暫停，那一列不見，
  // 後面的編輯、複製、刪除重播時找不到第一列（這輪 5 次）
  const DESTRUCTIVE_RE = /刪除|停用|暫停|釋回|回收|清除|移除|作廢|撤銷|退回|delete|remove|pause|disable|recycle|video-pause/i;
  const destructiveLast = (cs) => [...cs].sort((a, b) => Number(DESTRUCTIVE_RE.test(`${a.text || ''} ${a.sig}`)) - Number(DESTRUCTIVE_RE.test(`${b.text || ''} ${b.sig}`)));

  // 確認鍵是灰的（要先輸入文字才能按）：把框裡空的輸入框都填上（11-03 IPAM 固網 › 固定網路配發「網段 <IP> 釋回確認」確認鍵逾時 2 次）。
  // 框裡寫「請輸入 X」就打 X；標題或內文有 IP／網段就打那個；都沒有才照欄位名稱決定
  // 選 IP 方塊（IP配發許可 › 審核 的單筆／整批配發視窗）：「確定」要選了 IP 才會亮。
  //   照 pom/lib/配發IP.ts（業務流程 session 11-03 實測）：搜尋網段（種子網段，填值表「搜尋網段」）→ 點網段樹節點 → 點方塊；
  //   整批模式一直點到「已選擇(剩餘 N 個)」變 0。方塊是 label.el-radio-button／label.el-checkbox，點 label 本身
  //   skip：前面幾列已經用掉的顆數（逐列單筆配發時每列要選不同顆，11-05 兩列選到同一顆「確認配發」一直是灰的）
  const pickIpTiles = async (scopeSel, skip = 0) => {
    const scope = page.locator(scopeSel).first();
    if (!(await scope.locator('.el-tree').count().catch(() => 0))) return false;
    const net = formValue('搜尋網段');
    const q = scope.getByPlaceholder('搜尋網段');
    await scope.locator('.el-tree-node__content').filter({ visible: true }).first().waitFor({ timeout: 15000 }).catch(() => {});
    if (net && (await q.count())) {
      await q.fill('').catch(() => {});
      await q.pressSequentially(net, { delay: 30 }).catch(() => {});
      await q.press('Enter').catch(() => {});
      await page.waitForTimeout(1500);
    }
    const node = net ? scope.locator('.el-tree-node__content').filter({ visible: true }).filter({ hasText: net }).last() : scope.locator('.el-tree-node__content').filter({ visible: true }).last();
    if (!(await node.count())) return false;
    await node.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const tiles = scope.locator('label.el-radio-button:not(.is-disabled), label.el-checkbox:not(.is-disabled)').filter({ visible: true });
    const left = async () => Number((/剩餘\s*(\d+)/.exec(await scope.getByText(/已選擇\(剩餘\s*\d+\s*個\)/).first().innerText({ timeout: 800 }).catch(() => '')) || [])[1] ?? -1);
    let picked = 0;
    for (let i = skip; i < skip + 10 && i < (await tiles.count()); i++) {
      await tiles.nth(i).click({ timeout: 2000 }).catch(() => {});
      picked++;
      await page.waitForTimeout(300);
      const n = await left();
      if (n <= 0) break; // -1＝單筆模式（沒有「剩餘」字樣），點一顆就好
    }
    if (picked) log(`    ✎ 先選 IP 方塊 ${picked} 顆（${net || '最後一個網段'}）`);
    return picked > 0;
  };

  // 新開的那個視窗標上記號，給 fillRequired／pickIpTiles 當範圍用
  const markTopDialog = async () => {
    await page.waitForTimeout(1200);
    return page.evaluate(() => {
      document.querySelectorAll('[data-dx-tmp]').forEach((e) => e.removeAttribute('data-dx-tmp'));
      const d = [...document.querySelectorAll('.el-dialog')].filter((e) => e.getBoundingClientRect().width > 0).pop();
      if (!d) return null;
      d.setAttribute('data-dx-tmp', '1');
      return '[data-dx-tmp="1"]';
    });
  };

  // 送出鈕灰的、明細表格是空的：先加一筆明細（11-05 IP配發申請：明細是畫面暫存，加完退回頁首重播就沒了，
  //   所以要在按「送出申請」的同一個狀態裡加）。照 F01：明細「新增」→ 填必填 → 新增單筆
  const addOneDetail = async (scopeSel) => {
    const scope = page.locator(scopeSel).first();
    if (!(await scope.locator('.el-table__empty-block').filter({ visible: true }).count().catch(() => 0))) return false;
    const add = scope.getByRole('button', { name: /^\s*\S?\s*新增$/ }).filter({ visible: true }).last();
    if (!(await add.count())) return false;
    await add.click({ timeout: 3000 }).catch(() => {});
    const d = await markTopDialog();
    if (!d) return false;
    const filled = await fillRequired(page, d);
    const ok = page.locator(d).getByRole('button', { name: /^(新增單筆|確定|儲存)$/ }).filter({ visible: true }).first();
    if (!(await ok.count())) return false;
    await ok.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const rows = await scope.locator('.el-table__body tr').filter({ visible: true }).count().catch(() => 0);
    log(`    ✎ 先加一筆明細（${filled.join('、') || '必填都有值'}）→ ${rows ? `明細 ${rows} 筆` : '沒加進去'}`);
    return rows > 0;
  };

  // 「確認配發」灰的：明細每一列都要配 IP 才會亮（pom/lib/配發IP.ts）。逐列按「單筆配發」→ 選 IP 方塊 → 確定，最多 10 列
  const allotEveryRow = async (scopeSel) => {
    const btns = page.locator(scopeSel).first().locator('td button:has(.el-icon-position)').filter({ visible: true });
    const n = Math.min(10, await btns.count().catch(() => 0));
    let done = 0;
    for (let i = 0; i < n; i++) {
      await btns.nth(i).click({ timeout: 3000 }).catch(() => {});
      const d = await markTopDialog();
      if (!d || !(await pickIpTiles(d, i))) continue;
      await page.locator(d).getByRole('button', { name: '確定', exact: true }).click({ timeout: 3000 }).catch(() => {});
      await page.locator(d).waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      done++;
    }
    if (n) log(`    ✎ 逐列單筆配發 ${done}/${n} 列`);
    return done > 0;
  };

  const fillAllEmpty = async (scopeSel) => {
    const scope = page.locator(scopeSel).first();
    const text = (await scope.innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ');
    const asked = /請輸入\s*[「"『【]?([^」"』】，,。\s]+)[」"』】]?\s*(以|來)?(確認|繼續)/.exec(text)?.[1];
    const ipInText = /\d{1,3}(\.\d{1,3}){3}(\/\d+)?/.exec(text)?.[0];
    const inputs = scope.locator('input:not([type=checkbox]):not([type=radio]):not([readonly]):not([type=hidden]), textarea');
    const n = await inputs.count().catch(() => 0);
    const done = [];
    for (let i = 0; i < n; i++) {
      const input = inputs.nth(i);
      if (!(await input.isVisible().catch(() => false)) || (await input.inputValue().catch(() => 'x'))) continue;
      const hint = (await input.getAttribute('placeholder').catch(() => '')) || '';
      const v = asked || ipInText || valueFor(hint) || `AUTO_${Date.now() % 100000}`;
      await input.fill(v, { timeout: 3000 }).catch(() => {});
      done.push(v);
    }
    if (done.length) log(`    ✎ 確認鍵是灰的，先填空白欄位：${done.join('、')}`);
    await page.waitForTimeout(300);
  };

  // ② 篩選結果每筆符合：輸入框填值＋Enter 之後，看得到的每一列都要含這個值（值取自第一列，一定存在）
  //   只查根層和篩選面板（el-popper）裡的輸入框；視窗裡的輸入框是表單欄位，不是篩選。
  //   11-03 第二輪誤判 271 筆後再收緊：只查 act() 認定的搜尋框（提示字像搜尋／在篩選面板、值取自表格），
  //   而且按 Enter 後有重打查詢 API（沒打＝不是篩選，或是前端篩選，表格內容照樣可以比）
  const SHELL_API = /^\/authcoreapi\/(role-menu|common_use|sys\/mail-feedback|user)\//;

  // 匯出前先篩成少數幾筆（使用者 11-04「要」）：資產管理 › 軟體查詢 191 萬筆不篩直接匯出，後端 2 分鐘後回 500，
  // 每次卡 90 秒、也測不到檔案格式。列表超過 EXPORT_MAX 筆時，拿第一列每一格的字依序丟進上方搜尋框按 Enter，
  // 篩到 1～EXPORT_MAX 筆就停（搜尋框預設欄位每頁不同：軟體查詢是軟體名稱，搜 IP 會 0 筆）。篩不下來回 false，不按匯出
  const EXPORT_MAX = 5000;
  const totalRows = () => page.evaluate(() => Number(((document.body.innerText.match(/共\s*([\d,]+)\s*列/) || [])[1] || '').replace(/,/g, '')) || null).catch(() => null);
  const narrowForExport = async () => {
    const before = await totalRows();
    if (!before || before <= EXPORT_MAX) return { ok: true };
    const box = page.locator('input.el-input__inner').filter({ visible: true })
      .filter({ hasNot: page.locator('xpath=ancestor::*[contains(@class,"el-pagination") or contains(@class,"el-select") or contains(@class,"el-aside") or contains(@class,"el-dialog")]') }).first();
    if (!(await box.count())) return { ok: false, detail: `列表 ${before} 筆、找不到搜尋框，匯出不按` };
    const cells = await page.evaluate(() => [...(document.querySelector('.el-table__body-wrapper .el-table__body tr')?.querySelectorAll('td') || [])]
      .map((td) => td.innerText.trim().split('\n')[0].trim()).filter((t) => t.length >= 3 && t.length <= 60 && !/^[—-]+$/.test(t))).catch(() => []);
    for (const v of [...new Set(cells)].slice(0, 8)) {
      await box.fill(v, { timeout: 3000 }).catch(() => {});
      await box.press('Enter').catch(() => {});
      await settle(page);
      await page.waitForTimeout(1500);
      const n = await totalRows();
      if (n && n <= EXPORT_MAX) return { ok: true, detail: `列表 ${before} 筆，先搜「${v}」篩到 ${n} 筆再匯出` };
      // 沒篩到：把剛加的篩選標籤拿掉再試下一個值
      const tags = page.getByRole('button', { name: '關閉此標籤' }).filter({ visible: true });
      while (await tags.count()) { await tags.last().click({ timeout: 2000 }).catch(() => {}); await settle(page); if ((await totalRows()) === before) break; }
    }
    return { ok: false, detail: `列表 ${before} 筆，用第一列的值都篩不到 ${EXPORT_MAX} 筆以下，匯出不按` };
  };
  const checkFilter = async (pathLabels, step, scopeSel) => {
    if (step.kind !== 'input' || !step.value || !step.searchBox) return;
    // 樹狀表格第一列是分組標題「10.x.x.x」，不是真的值，搜了本來就 0 筆（11-04 納管網段配發狀態、個人IP配發狀態查詢 誤判）
    if (/(^|\.)x(\.|$)/i.test(step.value)) return;
    if (scopeSel && !(await page.locator(scopeSel).first().evaluate((e) => !!e.closest('.el-popper, .el-popover')).catch(() => false))) return;
    const limited = stepApis.find((a) => a.status === 429);
    if (limited) { checks.push({ rule: '篩選結果符合', path: pathLabels, ok: false, level: 'warn', detail: `搜「${step.value}」時 ${limited.method} ${limited.path} 回 429（限流），比不了` }); return; }
    const queried = stepApis.some((a) => a.method === 'GET' && a.status < 400 && !SHELL_API.test(a.path));
    const frontendRows = await page.locator('.el-table__body-wrapper .el-table__body tr').filter({ visible: true }).count().catch(() => 0);
    if (!queried && !frontendRows) return;
    // 有打查詢 API、但沒有一支帶著搜尋值：這個框篩的不是這張表（11-05 IPAM行動網路管理 › PGW管理「搜尋關鍵字」
    //   只篩左邊 PGW 清單，表格不變，被判「2/3 列不含」）→ 不判。沒打 API 的照舊當前端篩選比對
    const v0 = step.value.toLowerCase();
    if (process.env.DX_DEBUG_FILTER) log(`    [debug 篩選] 值=${step.value} queried=${queried} rows=${frontendRows} apis=${stepApis.map((a) => `${a.method} ${a.path}${a.query} ${a.status}`).join(' ; ')}`);
    if (queried &&!stepApis.some((a) => a.method === 'GET' && !SHELL_API.test(a.path) && (a.query || '').toLowerCase().includes(v0))) return;
    const rows = await page.evaluate(() => [...document.querySelectorAll('.el-table__body-wrapper .el-table__body tr')]
      .filter((tr) => tr.getBoundingClientRect().height > 0).map((tr) => tr.innerText.replace(/\s+/g, ' ').trim())).catch(() => []);
    const v = step.value.toLowerCase();
    const miss = rows.filter((t) => !t.toLowerCase().includes(v));
    if (!rows.length) checks.push({ rule: '篩選結果符合', path: pathLabels, ok: false, detail: `搜「${step.value}」（取自第一列、一定存在）結果是 0 筆` });
    else if (miss.length) checks.push({ rule: '篩選結果符合', path: pathLabels, ok: false, detail: `搜「${step.value}」有 ${miss.length}/${rows.length} 列不含這個值（例：${miss[0].slice(0, 60)}）` });
    else checks.push({ rule: '篩選結果符合', path: pathLabels, ok: true, detail: `搜「${step.value}」${rows.length} 列都符合` });
  };

  // ② 新增後找得到、刪除後找不到、編輯後值有變：寫入成功後用同一組標頭（Authorization／App／Path）打 GET 查
  //   沒有單筆查詢 API 的（GET 回 404／405 以外的怪狀態、或網址最後不是 id）不判
  const verifyWrites = async (pathLabels) => {
    const ws = stepWrites;
    stepWrites = [];
    for (const w of ws) {
      const headers = Object.fromEntries(Object.entries(w.headers).filter(([k]) => ['authorization', 'app', 'path'].includes(k.toLowerCase())));
      const get = (url) => page.request.get(url, { headers, failOnStatusCode: false }).then(async (r) => ({ s: r.status(), j: await r.json().catch(() => null) })).catch(() => null);
      const short = new URL(w.url).pathname;
      if (w.method === 'DELETE' && /\/[\w-]+\/?$/.test(short)) {
        const r = await get(w.url);
        if (!r) continue;
        if (r.s === 404 || r.s === 410) checks.push({ rule: '刪除後找不到', path: pathLabels, ok: true, detail: `DELETE ${short} 後 GET ${r.s}` });
        else if (r.s === 200) checks.push({ rule: '刪除後找不到', path: pathLabels, ok: false, detail: `DELETE ${short} 回 ${w.status}，但 GET 還是 200` });
      } else if (w.method === 'POST' && w.status === 201 && !/upload|import|export|excel/i.test(short)) {
        // 上傳／匯入類本來就沒有單筆查詢（11-03 第二輪 upload-any 誤判）
        const body = await w.body;
        const id = body && (body.id ?? body.uuid ?? body.pk);
        if (id === undefined || id === null || !short.endsWith('/')) continue;
        const r = await get(`${w.url.split('?')[0]}${id}/`);
        if (!r || ![200, 404].includes(r.s)) continue;
        // 查單筆回 404：很多 API 只有列表、沒有單筆查詢（IP配發／IP回收申請、資產負責人變更）→ 改查列表有沒有這個 id
        //   （11-18 使用者看報告：建成功了卻報「找不到」，42 筆誤判）
        if (r.s === 404) {
          const list = await get(w.url.split('?')[0]);
          const hit = list?.s === 200 && new RegExp(`"(id|uuid|pk)"\\s*:\\s*"?${String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"?[,}]`).test(JSON.stringify(list.j || ''));
          if (hit) { checks.push({ rule: '新增後找得到', path: pathLabels, ok: true, detail: `POST ${short} 建了 id=${id}，列表 GET ${short} 找得到（沒有單筆查詢 API）` }); continue; }
        }
        checks.push({ rule: '新增後找得到', path: pathLabels, ok: r.s === 200, ...(r.s === 404 ? { level: 'warn' } : {}), detail: `POST ${short} 建了 id=${id}，GET ${short}${id}/ → ${r.s}${r.s === 404 ? '（可能沒有單筆查詢 API）' : ''}` });
      } else if ((w.method === 'PATCH' || w.method === 'PUT') && w.sent && typeof w.sent === 'object' && !Array.isArray(w.sent)) {
        const r = await get(w.url);
        if (!r || r.s !== 200 || !r.j || typeof r.j !== 'object') continue;
        const diff = Object.entries(w.sent).filter(([k, v]) => ['string', 'number', 'boolean'].includes(typeof v) && v !== '' && k in r.j
          && ['string', 'number', 'boolean'].includes(typeof r.j[k]) && String(r.j[k]) !== String(v));
        checks.push({ rule: '編輯後值有變', path: pathLabels, ok: !diff.length, detail: diff.length ? `${w.method} ${short} 後這些欄位跟送出的不一樣：${diff.slice(0, 3).map(([k, v]) => `${k} 送 ${v}、存 ${r.j[k]}`).join('；')}` : `${w.method} ${short} 送出的欄位都存進去了` });
      }
    }
  };

  // 填值補強第 2 層：視窗剛打開、還沒填之前，把欄位裡已經帶出來的真實值記下來（編輯視窗才有值；新增視窗是空的，記不到東西）
  const harvestValues = async (scopeSel) => {
    const got = await page.evaluate((sel) => [...document.querySelectorAll(`${sel} .el-form-item`)].map((it) => {
      const input = it.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea');
      if (!input || input.closest('.el-select, .el-date-editor, .el-cascader')) return null;
      return [it.querySelector('.el-form-item__label')?.innerText || input.placeholder || '', input.value];
    }).filter(Boolean), scopeSel).catch(() => []);
    for (const [label, value] of got) rememberValue(label, value);
  };

  // 填值補強第 3 層：按了送出、沒有寫入成功，而且畫面或後端說了哪個欄位不對 → 改那幾欄再送，最多 2 次
  // 回傳 true＝有改值重送過（送出時的欄位值跟改前不同，編輯重開比對就不判）
  const retryBlocked = async (scopeSel, pathLabels, submit) => {
    let resent = false;
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (stepWrites.some((w) => w.status < 300)) return resent;
      // 前端：標紅的欄位＋提示文字（label 的 for＝欄位名稱，跟後端錯誤的鍵對得起來）
      const fixes = await page.evaluate((sel) => [...document.querySelectorAll(`${sel} .el-form-item`)].map((it, i) => {
        it.setAttribute('data-dx-item', String(i));
        return { i, label: (it.querySelector('.el-form-item__label')?.innerText || '').trim(), prop: it.querySelector('label')?.getAttribute('for') || '', msg: it.classList.contains('is-error') ? (it.querySelector('.el-form-item__error')?.innerText || '').trim() : '' };
      }), scopeSel).catch(() => []);
      // 後端：400 回 { 欄位: ["訊息"] }
      const backend = [];
      for (const b of stepBad) {
        const body = await b.body;
        if (!body || typeof body !== 'object' || Array.isArray(body)) continue;
        const specs = await fieldSpecs(page, b.method, b.path).catch(() => ({}));
        for (const [k, v] of Object.entries(body)) if (k !== 'detail' && k !== 'non_field_errors') backend.push({ key: k, msg: [].concat(v).join(' '), spec: specs[k] });
      }
      stepBad = [];
      const targets = fixes.filter((f) => f.msg).map((f) => ({ ...f, spec: backend.find((b) => b.key === f.prop)?.spec }));
      for (const b of backend) {
        const f = fixes.find((x) => x.prop === b.key || normLabel(x.label) === normLabel(b.key));
        if (f && !targets.some((t) => t.i === f.i)) targets.push({ ...f, msg: b.msg, spec: b.spec });
      }
      if (!targets.length) return resent;
      const changed = [];
      for (const t of targets) {
        const item = page.locator(`${scopeSel} [data-dx-item="${t.i}"]`).first();
        try {
          if (await item.locator('.el-select').count()) {
            // 下拉：換下一個選項
            await item.locator('.el-select').first().click({ timeout: 3000 });
            const opts = page.locator('.el-select-dropdown__item:visible');
            const n = await opts.count();
            await opts.nth(Math.min(attempt, Math.max(0, n - 1))).click({ timeout: 3000 });
            changed.push(`${t.label || t.prop}=第 ${attempt + 1} 個選項`);
            continue;
          }
          const input = item.locator('input:not([type=checkbox]):not([type=radio]):not([readonly]), textarea').first();
          if (!(await input.count())) continue;
          const current = await input.inputValue().catch(() => '');
          // 種子有這個欄位就先用種子的（換第三段／加後綴）；「已存在」或種子值就是現在這個值時才走錯誤訊息＋API 文件
          const s = UNIQUE_RE.test(t.msg) ? null : seedValue(t.prop);
          const v = s && s !== current ? s : valueForError(t.label || t.prop, t.msg, current, t.spec);
          if (v === null || v === current) continue;
          await input.fill(v, { timeout: 3000 });
          changed.push(`${t.label || t.prop}=${v}（${t.msg.slice(0, 30)}）`);
        } catch {}
      }
      if (!changed.length) return resent;
      screens.push({ path: [...pathLabels, `(送出被擋，第 ${attempt} 次改值)`], result: changed.join('、') });
      log(`    ↻ 送出被擋，改值重送（第 ${attempt} 次）：${changed.join('、')}`);
      resent = true;
      await submit.click({ timeout: 5000 }).catch(() => {});
      await settle(page);
    }
    return resent;
  };

  // ② 必填不填送出要被擋：視窗一打開、還沒自動填值前，先按一次送出；有寫入成功＝失敗。每種視窗（標題）只試一次
  const requiredTried = new Set();
  const checkRequired = async (scopeSel, basePathLabels, fullPath) => {
    const scope = page.locator(scopeSel).first();
    const title = (await scope.locator('.el-dialog__title, .el-drawer__title, .panel-title, header').first().innerText({ timeout: 1000 }).catch(() => '')).trim();
    const key = `${title}|${basePathLabels.at(-1) || ''}`;
    if (requiredTried.has(key)) return;
    // 只算「真的空著」的必填欄位（11-03 第二輪 21 筆誤判：編輯視窗的必填欄位本來就帶了值，送出成功是對的）
    const empties = await scope.evaluate((root) => [...root.querySelectorAll('.el-form-item.is-required')].filter((it) => {
      if (!(it.getBoundingClientRect().width > 0)) return false;
      // 穿梭框右邊有已選項目＝有值（11-04 SNMP Scan 排程 Network 誤判成空的）
      const transfer = it.querySelector('.el-transfer, .Transfer');
      if (transfer) return !transfer.querySelectorAll('.el-transfer-panel')[1]?.querySelector('.el-transfer-panel__item');
      const texts = [...it.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea')];
      const hasText = texts.some((i) => i.value.trim());
      const hasPick = it.querySelector('.el-tag, .is-checked, .el-select__selected-item:not(.is-transparent):not(.el-select__placeholder), .el-select__placeholder:not(.is-transparent)');
      const editor = it.querySelector('.ql-editor, .w-e-text, [contenteditable="true"]');
      return !hasText && !hasPick && !(editor && editor.innerText.trim());
    }).map((it) => (it.querySelector('.el-form-item__label')?.innerText || '?').replace(/[：:]\s*$/, '').trim())).catch(() => []);
    const req = empties.length;
    if (!req) return;
    const submit = scope.locator('button').filter({ hasText: new RegExp(`^\\s*${SUBMIT_RE.source.slice(1, -1)}\\s*$`, 'i') }).filter({ visible: true }).first();
    if (!(await submit.count().catch(() => 0))) return;
    requiredTried.add(key);
    stepApis = [];
    stepWrites = [];
    await submit.click({ timeout: 3000 }).catch(() => {});
    await settle(page, 600);
    const wrote = stepWrites.filter((w) => w.status < 300);
    stepWrites = [];
    stepBad = [];
    const errs = await scope.locator('.el-form-item__error').count().catch(() => 0);
    const p = [...basePathLabels, '(必填全空直接送出)'];
    if (wrote.length) checks.push({ rule: '必填要擋', path: p, ok: false, detail: `${req} 個必填（${empties.join('、')}）都沒填，送出卻成功：${wrote.map((w) => `${w.method} ${new URL(w.url).pathname} ${w.status}`).join('、')}` });
    else checks.push({ rule: '必填要擋', path: p, ok: true, detail: errs ? `擋下（${errs} 個欄位提示）` : '沒有寫入請求' });
    // 送出成功、視窗關了：重播打開，裡面的按鈕才探得到（11-04 SNMP Scan 排程 編輯視窗因此整個沒探）
    if (wrote.length && fullPath && !(await scope.isVisible().catch(() => false))) {
      const r = await replay(page, fullPath);
      if (r !== true) log(`    必填檢查把視窗送出關掉了，重開失敗：${r}`);
    }
  };

  // ② 編輯重開比對（11-04 使用者同意加，業務流程 3.6 C4）：編輯視窗存檔成功後重開同一個視窗，
  //   改過的欄位要是新值。SNMP／Nmap Scan 排程「顯示成功但沒存、打字吃掉空白」就是這樣才看得到。
  //   視窗裡有 cron 格式的欄位（5～6 段、第一段是數字）時，分鐘 +1 整串填入（不用鍵盤打：打字會吃掉空白，使用者 11-04 說這沒關係），存完重開比對再改回原值
  const formValues = (scopeSel) => page.evaluate((sel) => Object.fromEntries([...document.querySelectorAll(`${sel} .el-form-item`)]
    .filter((it) => it.getBoundingClientRect().width > 0).map((it, i) => {
      const label = (it.querySelector('.el-form-item__label')?.innerText || '').trim() || `#${i}`;
      // 穿梭框（SNMP Scan 排程 的 Network）：值是右邊已選的項目，輸入框只是搜尋
      const transfer = it.querySelector('.el-transfer, .Transfer');
      if (transfer) return [label, [...(transfer.querySelectorAll('.el-transfer-panel')[1]?.querySelectorAll('.el-transfer-panel__item') || [])].map((e) => e.innerText.trim()).join(',')];
      // 起訖型日期：兩格一起比（只看起日會漏掉迄日沒存）
      const range = it.querySelector('.el-range-editor');
      if (range) return [label, [...range.querySelectorAll('input')].map((e) => e.value).join(' 至 ')];
      const input = it.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=password]), textarea');
      const pick = it.querySelector('.el-select__selected-item:not(.is-transparent), .el-select__placeholder:not(.is-transparent)');
      if (input && !input.closest('.el-select')) return [label, input.value];
      if (pick) return [label, pick.innerText.trim()];
      if (input) return [label, input.value];
      return null;
    }).filter(Boolean)), scopeSel).catch(() => ({}));
  const editTried = new Set();
  // 視窗裡還有欄位在轉圈（SNMP Scan 排程 編輯的 Network 打開後好幾秒才載入）：等它載完，最多 10 秒。
  //   沒等的話「必填要擋」「編輯重開比對」都會把還沒載入的欄位當成空的
  const waitScopeLoaded = async (scopeSel) => {
    const end = Date.now() + 10000;
    while (Date.now() < end && await page.locator(`${scopeSel} .el-loading-mask, ${scopeSel} .is-loading, ${scopeSel} svg.circular`).filter({ visible: true }).count().catch(() => 0)) await page.waitForTimeout(300);
  };
  // 排程欄位預設是下拉（每日／每週＋時間），按「手動輸入」才換成可以打字的 cron 欄位（SNMP／Nmap Scan 排程）
  const manualCron = async (scopeSel) => {
    const btn = page.locator(`${scopeSel} button`).filter({ hasText: /^\s*手動輸入\s*$/ }).filter({ visible: true }).first();
    if (!(await btn.count().catch(() => 0))) return;
    await btn.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(500);
  };
  const cronInput = async (scopeSel) => {
    const inputs = page.locator(`${scopeSel} .el-form-item input:not([type=checkbox]):not([type=radio]):not([readonly]):not([disabled])`).filter({ visible: true });
    const n = await inputs.count().catch(() => 0);
    for (let i = 0; i < n; i++) if (/^\d+(\s+\S+){4,5}$/.test((await inputs.nth(i).inputValue().catch(() => '')).trim())) return inputs.nth(i);
    return null;
  };
  const tweakCron = async (scopeSel) => {
    if (!(await cronInput(scopeSel))) await manualCron(scopeSel);
    const inputs = page.locator(`${scopeSel} .el-form-item input:not([type=checkbox]):not([type=radio]):not([readonly]):not([disabled])`).filter({ visible: true });
    const n = await inputs.count().catch(() => 0);
    for (let i = 0; i < n; i++) {
      const input = inputs.nth(i);
      const v = await input.inputValue().catch(() => '');
      if (!/^\d+(\s+\S+){4,5}$/.test(v.trim())) continue;
      const parts = v.trim().split(/\s+/);
      const next = [String((Number(parts[0]) + 1) % 60), ...parts.slice(1)].join(' ');
      await input.fill(next, { timeout: 3000 });
      const label = await input.evaluate((e) => (e.closest('.el-form-item')?.querySelector('.el-form-item__label')?.innerText || '').trim()).catch(() => '');
      return { index: i, label, from: v, to: next, typed: await input.inputValue().catch(() => '') };
    }
    return null;
  };
  const checkEditReopen = async (pathLabels, fullPath, before, sent, cron) => {
    const p = [...pathLabels, '(存檔後重開比對)'];
    const throttledBefore = throttled;
    const r = await replay(page, fullPath);
    if (r !== true) { checks.push({ rule: '編輯重開比對', path: p, ok: false, level: 'warn', detail: `重開不了，比對不到：${r}` }); return; }
    await waitScopeLoaded('[data-dx-scope]');
    if (cron) await manualCron('[data-dx-scope]');
    const after = await formValues('[data-dx-scope]');
    const reopenLimited = throttled > throttledBefore;
    const changed = Object.keys(sent).filter((k) => k in before && sent[k] !== before[k] && k in after);
    // 沒存＝重開變回原值或變空。顯示格式不同不算（11-04 報表排程管理 收件者：存的時候顯示「帳號(姓名)」、重開顯示 email）
    const lost = changed.filter((k) => after[k] !== sent[k] && (after[k] === before[k] || after[k] === ''));
    if (changed.length && lost.length && reopenLimited) {
      checks.push({ rule: '編輯重開比對', path: p, ok: false, level: 'warn', detail: `重開時 API 回 429（限流），表單可能沒載入，比不了：${lost.slice(0, 3).map((k) => `${k} 存「${sent[k]}」、重開「${after[k]}」`).join('；')}` });
    } else if (changed.length) {
      checks.push({ rule: '編輯重開比對', path: p, ok: !lost.length, detail: lost.length
        ? `存檔成功，重開後這些欄位不是存的值：${lost.slice(0, 3).map((k) => `${k} 存「${sent[k]}」、重開「${after[k]}」（原本「${before[k]}」）`).join('；')}`
        : `改過的 ${changed.length} 個欄位重開都是新值（${changed.slice(0, 3).join('、')}）` });
    }
    // 改回原值：只還原這條規則自己動的 cron 欄位，探索本來就會填的值照舊
    if (cron) {
      const input = (await cronInput('[data-dx-scope]')) || page.locator('[data-dx-scope] .el-form-item input:not([type=checkbox]):not([type=radio]):not([readonly]):not([disabled])').filter({ visible: true }).nth(cron.index);
      const submit = page.locator('[data-dx-scope] button').filter({ hasText: new RegExp(`^\\s*${SUBMIT_RE.source.slice(1, -1)}\\s*$`, 'i') }).filter({ visible: true }).first();
      stepWrites = [];
      await input.fill(cron.from, { timeout: 3000 }).catch(() => {});
      await submit.click({ timeout: 3000 }).catch(() => {});
      await settle(page);
      const restored = stepWrites.some((w) => w.status < 300);
      stepWrites = [];
      log(restored ? `    ↩ 「${cron.label}」改回「${cron.from}」` : `    ⚠️ 「${cron.label}」改不回「${cron.from}」，要手動改回`);
      if (!restored) checks.push({ rule: '編輯重開比對', path: p, ok: false, level: 'warn', detail: `探索把「${cron.label}」從「${cron.from}」改成「${cron.to}」，改回失敗，要手動改回` });
    }
    await page.keyboard.press('Escape').catch(() => {});
  };

  // ② 百分比 0～100（11-04 使用者同意加，業務流程 3.6 C6；主頁 AntiVirus 顯示 447%）：主畫面上的「數字%」超出範圍＝失敗。
  //   不看 SVG（圖表座標軸會留白到 120% 之類，不是資料）。同一個值＋前後文只記一次
  //   主頁的卡片在 tgipwebui 的 iframe 裡，而且數字和「%」是兩個元素（<span>494</span><small>%</small>）：
  //   每個 frame 都掃，看「整個元素的字只有 數字%」的最小元素，加上一般文字裡的「數字%」
  const percentSeen = new Set();
  const checkPercent = async (pathLabels) => {
    const bad = [];
    for (const f of page.frames()) {
      // iframe 比外層晚載入，等它的請求都回來（主頁的卡片數字是 iframe 自己打 API 拿的）
      // networkidle 已經過了就馬上回來，所以再等畫面文字連續 1 秒沒變（最多 10 秒）
      // 看不到的 iframe 不算（11-04：IP配發許可、Nmap Scan 排程 開頁也報了主頁的 500%，是藏起來的主頁 iframe）
      if (f !== page.mainFrame() && !(await (await f.frameElement().catch(() => null))?.isVisible().catch(() => false))) continue;
      if (f !== page.mainFrame()) {
        await f.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
        let last = -1;
        for (let i = 0, same = 0; i < 20 && same < 2; i++) {
          const len = await f.evaluate(() => document.body?.innerText.length || 0).catch(() => 0);
          same = len && len === last ? same + 1 : 0;
          last = len;
          await page.waitForTimeout(500);
        }
      }
      bad.push(...await f.evaluate(() => {
        const out = [];
        const seen = new Set();
        // 往上找到有標題文字的那一層（卡片名稱、安裝數量），只有「494%」看不出是哪張卡
        const ctxOf = (el) => {
          let c = el;
          while (c.parentElement && c.parentElement !== document.body && (c.innerText || '').replace(/\s+/g, '').length < 15) c = c.parentElement;
          return (c.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        };
        const add = (s, el) => {
          const v = Number(s);
          if (v >= 0 && v <= 100) return;
          const ctx = ctxOf(el);
          if (!seen.has(`${s}|${ctx}`)) { seen.add(`${s}|${ctx}`); out.push({ v: `${s}%`, ctx }); }
        };
        const PCT = /^(-?\d+(?:\.\d+)?)%$/;
        for (const el of document.body.querySelectorAll('*')) {
          if (el.closest('svg, script, style') || !el.getClientRects().length) continue;
          const t = (el.innerText || '').replace(/\s+/g, '');
          const m = t.length <= 12 && t.match(PCT);
          if (m && ![...el.children].some((c) => PCT.test((c.innerText || '').replace(/\s+/g, '')))) add(m[1], el);
        }
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest('svg, script, style, input, textarea') || !n.parentElement?.getClientRects().length ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
        for (let n = walker.nextNode(); n; n = walker.nextNode()) for (const m of n.textContent.matchAll(/(-?\d+(?:\.\d+)?)\s*%/g)) add(m[1], n.parentElement);
        return out;
      }).catch(() => []));
    }
    // 判失敗的當下拍一張（11-18 使用者：探索失敗要有截圖；開頁就判失敗的頁以前一張圖都沒有）
    const fresh = bad.filter((b) => !percentSeen.has(`${b.v}|${b.ctx}`));
    let shotFile;
    if (fresh.length) {
      shotFile = path.join(SHOT_DIR, `check_${String(percentSeen.size + 1).padStart(3, '0')}.png`);
      fs.mkdirSync(SHOT_DIR, { recursive: true });
      await page.screenshot({ path: shotFile }).catch(() => { shotFile = undefined; });
    }
    for (const b of fresh) {
      percentSeen.add(`${b.v}|${b.ctx}`);
      checks.push({ rule: '百分比範圍', path: pathLabels, ok: false, detail: `顯示「${b.v}」超出 0～100%（${b.ctx}）`, ...(shotFile ? { screenshot: paths.rel(shotFile) } : {}) });
    }
  };
  let shotNo = 0;
  const exploredKeys = new Set();
  const containerSeen = new Map(); // 視窗簽名 → 第一次探的路徑（exploreContainer 去重）

  // 記一次點擊的結果（開了什麼容器／訊息／API），根層迴圈跟容器內遞迴共用
  // scopeSel：在視窗裡點的（容器內遞迴）。視窗原地換內容（多步驟表單按「下一步」）時，也記下新的一步長什麼樣（11-03 業務流程 session：
  // IP配發申請 › 新增、IP配發許可 › 審核 的「下一步」之後沒記到）
  const recordClick = async (pathLabels, container, urlBefore, contentChanged, scopeSel = null, stepKind = null) => {
    const navigated = page.url() !== urlBefore;
    const messages = await page.evaluate(MESSAGES_FN);
    const shot = `${String(++shotNo).padStart(3, '0')}.png`;
    // 截圖上圈出剛才點的那顆（湖青框＋圓點），拍完拿掉；位置是點之前量的，畫面捲動過可能偏一點
    const mark = LAST_BOX ? await page.evaluate((b) => { const d = document.createElement('div'); d.id = '__qa_shot_mark'; d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;left:${b.x - 4}px;top:${b.y - 4}px;width:${b.width + 8}px;height:${b.height + 8}px;border:3px solid #6FB8C4;border-radius:8px;box-shadow:0 0 0 2px #fff,0 0 14px #6FB8C4`; document.body.appendChild(d); return true; }, LAST_BOX).catch(() => false) : false;
    await page.screenshot({ path: path.join(SHOT_DIR, shot) }).catch(() => {});
    if (mark) await page.evaluate(() => document.getElementById('__qa_shot_mark')?.remove()).catch(() => {});
    LAST_BOX = null;
    const stepScope = !container && contentChanged && scopeSel ? scopeSel : null;
    const fieldScope = container ? '[data-dx-scope]' : stepScope;
    let aria = '';
    if (fieldScope) aria = await page.locator(fieldScope).first().ariaSnapshot({ timeout: 3000 }).catch(() => '');
    // 視窗的欄位：直接讀每個 el-form-item 的 label 文字＋種類＋必填（11-03）。aria 快照只看得到 label 有綁到輸入框的欄位，
    // 資產管理 › IP配發申請「新增IP配發申請表」只抓到 2 欄；頁面物件、業務流程畫面步驟要用這份。
    // 補（業務流程 session 回報）：沒有 label 的欄位用提示字當名稱（新增資產盤點「盤點到期日」第二個日期框）；編輯器另外認
    // （「內文」被當成 radio）；在頁籤裡的記頁籤名（員工／主管通知信兩個「標題」同名）；不在 el-form-item 裡的下拉／輸入框也收
    // （資產盤點確認 › 回報無法確認「請選擇無法確認原因」）
    const formFields = fieldScope ? await page.evaluate((sel) => {
      const root = document.querySelector(sel);
      if (!root) return [];
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const kindOf = (it) => (it.querySelector('.ql-editor, .w-e-text, .tox, [contenteditable="true"], .md-editor, .v-md-editor, .CodeMirror') ? 'editor'
        : it.querySelector('.el-select') ? 'select' : it.querySelector('.el-date-editor') ? 'date' : it.querySelector('.el-cascader') ? 'cascader'
          : it.querySelector('.el-radio-group, .el-radio') ? 'radio' : it.querySelector('.el-checkbox') ? 'checkbox' : it.querySelector('.el-switch') ? 'switch'
            : it.querySelector('.el-upload') ? 'upload' : it.querySelector('textarea') ? 'textarea' : it.querySelector('input') ? 'text' : 'other');
      const tabOf = (it) => {
        const pane = it.closest('.el-tab-pane');
        if (!pane?.id) return undefined;
        return document.getElementById(pane.id.replace(/^pane-/, 'tab-'))?.innerText.trim() || undefined;
      };
      const placeholderOf = (it) => [...it.querySelectorAll('input, textarea')].map((i) => i.placeholder).filter(Boolean).join(' ~ ');
      const out = [...root.querySelectorAll('.el-form-item')].filter(vis).map((it) => {
        const label = (it.querySelector('.el-form-item__label')?.innerText || '').replace(/\s+/g, ' ').trim();
        const ph = placeholderOf(it);
        if (!label && !ph) return null;
        const dates = it.querySelectorAll('.el-date-editor input').length;
        return { label: label || ph, ...(label ? {} : { unlabeled: true }), kind: kindOf(it), required: it.classList.contains('is-required'),
          prop: it.querySelector('label')?.getAttribute('for') || undefined, tab: tabOf(it), ...(dates > 1 ? { inputs: dates } : {}) };
      }).filter(Boolean);
      for (const e of root.querySelectorAll('.el-select, .el-date-editor, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea')) {
        if (!vis(e) || e.closest('.el-form-item, .el-select, .el-date-editor, .el-pagination, .el-dialog__header, .el-message-box__header')) continue;
        const ph = e.placeholder || e.querySelector?.('input')?.placeholder || e.querySelector?.('.el-select__placeholder')?.innerText || '';
        if (!ph.trim()) continue;
        out.push({ label: ph.trim(), unlabeled: true, kind: e.matches('.el-select') ? 'select' : e.matches('.el-date-editor') ? 'date' : e.matches('textarea') ? 'textarea' : 'text', required: false });
      }
      return out;
    }, fieldScope).catch(() => []) : [];
    const stepTitle = stepScope ? await page.locator(stepScope).first().locator('.el-dialog__title, .el-drawer__title, .panel-title, .el-message-box__title').first().innerText({ timeout: 1000 }).catch(() => '') : '';
    const writes = stepApis.filter((a) => a.method !== 'GET');
    const screen = {
      ...(formFields.length ? { formFields } : {}),
      ...(stepScope ? { stepIn: stepTitle.trim() } : {}),
      path: pathLabels,
      // 沒有冒出「新」容器、也沒換頁，不代表沒事發生——多步驟表單（例如先選清單
      // 再按「下一步」）常常是同一個 div.panel/el-dialog 原地換內容，不會被
      // NEW_CONTAINER_FN 偵測成新容器。contentChanged 是呼叫端比對同一個容器
      // 點擊前後的文字內容算出來的，專門補這個洞，不然會被誤判成「無明顯變化」。
      result: container
        ? `${container.kind}「${container.title}」`
        : navigated
          ? `換頁 → ${page.url().replace(BASE_URL, '')}`
          : messages.length
            ? '訊息'
            : contentChanged
              ? '內容變更（同一容器換頁/更新內容）'
              : '無明顯變化',
      messages,
      apis: stepApis,
      wrote: writes.length > 0,
      screenshot: paths.rel(path.join(SHOT_DIR, shot)),
      aria,
    };
    // 匯出格式（11-04，Notion「多模組_匯出_檔案副檔名與內容格式不一致」：檔名 .csv 內容卻是 xlsx）：看檔頭判斷真正格式，
    // 跟副檔名比；空檔（只有 BOM、沒有表頭）列要看；按鈕寫 EXCEL／CSV 卻下載另一種也列要看
    // 前端先抓全部資料再組檔的匯出（資產管理 › 設備序號查詢 17136 筆，11-04）下載事件比點完的等待晚到，
    // 按的是匯出／下載鈕又還沒收到檔案時，多等最多 90 秒。
    // 按了先跳出匯出選項視窗的不等（11-05 資產組態與風險 › 資產CPE查詢／KBID查詢：選格式後按「確定匯出」才下載，
    //   探索進視窗按「確定匯出」時同一條規則會查）
    const lastLabel = pathLabels[pathLabels.length - 1] || '';
    // 「資料匯出格式」「匯出檔案格式」是視窗裡的下拉／選項的名稱，不是匯出鈕（11-26 驗證：CVE／CPE／KBID 每頁白等 90 秒）
    const isExportField = /(格式|類型|方式|範圍|欄位)\s*$/.test(lastLabel);
    if (!stepDownloads.length && !container && !isExportField && /匯出|下載|export/i.test(lastLabel)) {
      // 11-26 少空等（gcb 一輪 6 次×90 秒＝9 分）：①這一步的 API 已經回錯（4xx／5xx、畫面訊息寫失敗）＝不會有檔，馬上停；
      // ②同一頁同一個鈕已經等滿過一次沒檔，之後只等 10 秒。大量匯出第一次照樣等滿 90 秒，不會誤判
      const waitMs = noDownload.has(lastLabel) ? 10_000 : 90_000;
      const apiFailed = () => stepApis.some((a) => a.status >= 400 && !/^\/authcoreapi\//.test(a.path)) || messages.some((m) => /失敗|錯誤/.test(String(m?.text ?? m)));
      let stop = false;
      const failWatch = (async () => { for (let t = 0; t < waitMs && !stop; t += 500) { if (apiFailed()) return 'apiFailed'; await page.waitForTimeout(500).catch(() => {}); } return null; })();
      const late = await Promise.race([page.waitForEvent('download', { timeout: waitMs }).catch(() => null), failWatch]);
      stop = true;
      if (late && late !== 'apiFailed' && !stepDownloads.includes(late)) stepDownloads.push(late);
      if (late === 'apiFailed') checks.push({ rule: '匯出格式', path: pathLabels, ok: false, level: 'warn', detail: `按了「${lastLabel}」匯出的請求回錯（${stepApis.filter((a) => a.status >= 400).map((a) => `${a.method} ${a.path} ${a.status}`).slice(0, 2).join('、') || messages.slice(0, 1).map(String).join('')}），沒有下載檔案` });
      else if (!late) { noDownload.add(lastLabel); checks.push({ rule: '匯出格式', path: pathLabels, ok: false, level: 'warn', detail: `按了「${lastLabel}」${waitMs / 1000} 秒內沒有下載檔案${waitMs < 90_000 ? '（這頁同一個鈕之前等滿 90 秒也沒有，這次只等 10 秒）' : ''}` }); }
    }
    for (const d of stepDownloads.splice(0)) {
      const name = d.suggestedFilename();
      const saved = path.join(SHOT_DIR, `${shot.replace('.png', '')}_${name.replace(/[\\/:*?"<>|]/g, '_')}`);
      const okSave = await Promise.race([d.saveAs(saved).then(() => true), new Promise((r) => setTimeout(() => r(false), 60_000))]).catch(() => false);
      if (!okSave) { checks.push({ rule: '匯出格式', path: pathLabels, ok: false, detail: `下載「${name}」60 秒內沒完成：${(await d.failure().catch(() => '')) || '逾時'}` }); continue; }
      const buf = fs.readFileSync(saved);
      const real = buf[0] === 0x50 && buf[1] === 0x4b ? 'xlsx' : buf[0] === 0xd0 && buf[1] === 0xcf ? 'xls' : buf.subarray(0, 4).toString() === '%PDF' ? 'pdf' : 'text';
      const ext = (name.split('.').pop() || '').toLowerCase();
      const want = { csv: 'text', txt: 'text', xlsx: 'xlsx', xls: 'xls', pdf: 'pdf' }[ext];
      const text = real === 'text' ? buf.toString('utf8').replace(/^﻿/, '') : '';
      const lines = text ? text.split(/\r?\n/).filter((l) => l.trim()).length : null;
      const file = paths.rel(saved);
      screen.download = { name, real, ...(lines !== null ? { lines } : {}), file };
      if (want && want !== real) checks.push({ rule: '匯出格式', path: pathLabels, ok: false, detail: `檔名「${name}」是 .${ext}，內容卻是 ${real}（${file}）` });
      else if (real === 'text' && !lines) checks.push({ rule: '匯出格式', path: pathLabels, ok: false, level: 'warn', detail: `「${name}」是空檔、連表頭都沒有；畫面有資料的話就是匯出壞了（${file}）` });
      else checks.push({ rule: '匯出格式', path: pathLabels, ok: true, detail: `「${name}」內容是 ${real}${lines !== null ? `、${lines} 行` : ''}` });
      const said = pathLabels[pathLabels.length - 1] || '';
      const saidFmt = /excel|xlsx/i.test(said) ? 'xlsx' : /csv/i.test(said) ? 'text' : null;
      // 按鈕寫 EXCEL、下載 CSV：使用者 11-04 說 Excel 打得開 CSV，不算問題（副檔名跟內容不一致還是要報，在上面）
      if (saidFmt && saidFmt !== real && !(saidFmt === 'xlsx' && real === 'text')) checks.push({ rule: '匯出格式', path: pathLabels, ok: false, level: 'warn', detail: `按鈕寫「${said}」，下載的卻是 ${name}（${real}）` });
    }
    // ③ 點了沒反應（11-17 使用者：IP配發許可 SwitchPort「配發回覆」「內容」點了什麼都沒發生，探索記成「無明顯變化」就放過）：
    //   按鈕／列上按鈕／選單項目，點完沒新視窗、沒換頁、沒訊息、畫面沒變、沒寫入 → 列「要看」（warn，不判失敗，人看截圖決定）。
    //   輸入框、開關、單選、勾選本來點了就不會有變化，不算；關閉／重新整理／匯出（另有匯出規則）／分頁／數字加減也不算。
    // 視窗裡還有空的輸入框＝沒填資料就按，本來就不會有反應（11-18 使用者：IP配發申請 第二步「新增單筆」）
    //   出現表單驗證紅字（此項必填）也算有反應；視窗疊好幾層時看最上面那層（11-18：新增單筆在第二層視窗）
    const emptyForm = screen.result === '無明顯變化' && await page.evaluate(([sel, before, popSel, popBefore]) => {
      const shown = (e) => e.getBoundingClientRect().height > 0;
      if ([...document.querySelectorAll('.el-form-item__error')].some(shown)) return true;
      if ([...document.querySelectorAll(sel)].filter(shown).length < before) return true;
      if ([...document.querySelectorAll(popSel)].filter(shown).length > popBefore) return true;
      const box = [...document.querySelectorAll('.el-dialog, .el-drawer, div.panel')].filter(shown).at(-1);
      return !!box && [...box.querySelectorAll('input[type=text]:not([readonly]):not([disabled]), input:not([type]):not([readonly]):not([disabled]), textarea:not([readonly])')]
        .some((i) => i.getBoundingClientRect().height > 0 && !i.value && !i.closest('.el-pagination, .el-select'));
    }, [WINDOW_SEL, layersBefore, POP_SEL, popsBefore]).catch(() => false);
    if (screen.result === '無明顯變化' && ['button', 'row', 'menuitem'].includes(stepKind) && !writes.length
      && !NO_REACTION_OK.test(lastLabel) && !screen.download && !emptyForm) {
      checks.push({ rule: '點了沒反應', path: pathLabels, ok: false, level: 'warn', detail: `按「${lastLabel}」沒有跳視窗、沒換頁、沒訊息、畫面沒變${stepApis.length ? `（只打了 ${stepApis.map((a) => `${a.method} ${a.path}`).slice(0, 2).join('、')}）` : '（也沒送任何請求）'}；截圖 ${screen.screenshot}` });
    }
    screens.push(screen);
    log(`  [${actionCount}] ${pathLabels.join(' → ')}  ⇒  ${screen.result}${writes.length ? `（寫入 ${writes.map((w) => `${w.method} ${w.path} ${w.status}`).join(', ')}）` : ''}`);
    for (const a of stepApis.filter((x) => x.status >= 500)) findings.push({ kind: 'api-5xx', path: pathLabels, detail: `${a.method} ${a.path} → ${a.status}`, screenshot: screen.screenshot });
    // 瀏覽器的「Failed to load resource … 400」不帶網址：同一步有同狀態碼的 API 就記上去（缺陷線索分類用）
    for (const e of stepConsole) {
      const st = Number(e.match(/status(?: of|"\s*:)\s*(\d{3})/)?.[1]);
      const api = st ? stepApis.find((a) => a.status === st) : null;
      findings.push({ kind: 'console-error', path: pathLabels, detail: e, ...(api ? { api: `${api.method} ${api.path}` } : {}), screenshot: screen.screenshot });
    }
    // 確認視窗按取消／關閉後顯示「寄送失敗」「確認失敗」：使用者 11-04 說這樣正常（取消＝沒做成），不記
    const cancelled = /^(取消|關閉此對話框|關閉|否|Cancel|Close|No)$/i.test(pathLabels.at(-1) || '');
    if (!cancelled) for (const m of messages.filter((x) => /失敗|錯誤|error|exception|異常/i.test(x))) findings.push({ kind: 'error-message', path: pathLabels, detail: m, screenshot: screen.screenshot });
  };

  // 容器內遞迴探索：進到彈窗/面板之後，直接在「同一個已開啟的狀態」裡繼續往下點，
  // 不重新整理、不重新點開外層那一下——這正是要修的 bug：像「審核單據」這種動作，
  // 系統會在伺服器端記住「這張單已經開著」，重新整理頁面後再點第二次會被擋下來，
  // 回「相同彈窗已開啟」，後面的路徑就整串失敗。
  // 探完同一層每個按鈕後，盡量按「取消/關閉」或 Escape 退回，讓同層下一個兄弟節點
  // 有機會嘗試；退不乾淨是已知限制，不強求完美隔離。
  // fullPath：從真正的頁面根層開始、一路點到「目前這個容器」的完整可重播步驟
  // （不只是給人看的文字 basePathLabels，是能直接丟進 replay() 重放的 {sig,ord,kind,scope}）。
  // 退出容器失敗、狀態回不去的時候，就是靠這個去硬重整＋重播，把狀態拉回正確位置，
  // 不會放著髒狀態繼續探索下一個兄弟節點。
  // stepChain／onlyNew：多步驟視窗（同一個容器原地換成下一步）往下探時用——只探這一步才冒出來的按鈕，最多連 3 步
  async function exploreContainer(scopeSel, depthLeft, basePathLabels, fullPath, stepChain = 0, onlyNew = null) {
    if (depthLeft <= 0 || overBudget()) return;
    await waitScopeLoaded(scopeSel);
    const openVals = await formValues(scopeSel);
    await harvestValues(scopeSel);
    await checkRequired(scopeSel, basePathLabels, fullPath);
    const filled = await fillRequired(page, scopeSel);
    if (filled.length) screens.push({ path: [...basePathLabels, '(自動填必填)'], result: filled.join('、') });

    // 彈窗/面板裡自己的分頁（tab）以前被這行過濾掉、完全不會探——不是故意設計，
    // 是從根層那段複製過來時忘了調整：根層的分頁有另外一套「當成獨立起點」的
    // 處理，但容器內沒有對應機制，結果被濾掉之後就沒人接住。容器內的分頁其實
    // 不需要整頁重整（本來就要避免），當成普通候選點就好，點了通常是同一個
    // 容器原地換內容，會被下面的 contentChanged 偵測正確分類。
    const scanned = await page.evaluate(SCAN_FN, { scopeSel, rowLimit: ROW_LIMIT, dateTag: DATE_TAG });
    // 同一個視窗只探一次（11-18 使用者：IP配發申請 的「新增明細」小視窗從每個頁籤、編輯、複製進去，被完整點了 5 遍、48 下）：
    // 標題＋裡面所有按鈕／欄位的文字一樣＝同一個視窗，第二次起只記「同 [第一次的路徑]」，不往裡面點。入口那一下照點（確認打得開）。
    // 單號、日期、數字拿掉再比（編輯 A20261118-00008 跟 -00009 是同一種視窗）
    if (!onlyNew) {
      const title = await page.locator(scopeSel).last().evaluate((el) => (el.querySelector('.el-dialog__title, .el-drawer__title, .panel-heading, .title, h1, h2, h3, h4')?.textContent || '')).catch(() => '');
      const norm = (s) => String(s || '').replace(/[A-Z]{0,3}\d{8}-\d+/g, '#').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
      const sig = norm(title) + '｜' + [...new Set(scanned.map((x) => norm(x.text || x.sig)))].sort().join('、');
      const first = containerSeen.get(sig);
      if (first && scanned.length) {
        screens.push({ path: [...basePathLabels, '(同一個視窗)'], result: `跟「${first.join(' → ')}」一樣，不重探` });
        log(`    ↺ 同一個視窗探過了（${first.join(' → ')}），不重探 ${scanned.length} 個按鈕`);
        return;
      }
      if (scanned.length) containerSeen.set(sig, basePathLabels);
    }
    // 「新增單筆」排最前面：要在切換鈕（新增多筆、網段申請、虛擬機、SwitchPort）動到表單之前，用剛補好的必填先加一筆明細
    //   （IP配發申請 明細「不點任何切換鈕，直接填 8 欄 → 新增單筆」，業務流程 F01）
    const ordered = destructiveLast(onlyNew ? scanned.filter((x) => !onlyNew.has(`${x.sig}#${x.ord}`)) : scanned);
    const candidates = [...ordered.filter((x) => /^新增單筆$/.test(x.text || '')), ...ordered.filter((x) => !/^新增單筆$/.test(x.text || ''))];
    const seenHere = new Set([...(onlyNew || []), ...scanned.map((x) => `${x.sig}#${x.ord}`)]);
    for (const c of candidates) {
      if (overBudget()) break;
      const label = c.text || c.sig;
      const pathLabels = [...basePathLabels, label];
      const key = JSON.stringify(pathLabels);
      if (exploredKeys.has(key)) continue;
      exploredKeys.add(key);
      if (CLOSE_RE.test(c.text)) {
        screens.push({ path: pathLabels, result: 'close-button（不探索）' });
        continue;
      }
      if (SKIP_RE.test(c.text)) {
        screens.push({ path: pathLabels, result: 'skip（匯出不點）' });
        continue;
      }

      // 每一顆點之前都重新掃、用「簽名＋序號」找回它（2026-10-29）。一開始掃到的 data-dx-k 會失效：
      //   前一顆把容器關掉（篩選面板按「確認」、編輯視窗按「儲存」）、切了容器裡的分頁（時間選擇器切到「進階」，
      //   「相對」分頁的快速選項就看不到），或往下一層探索時重掃把標記重新編號。
      // 現在這個畫面找不到，就重播回容器剛打開的狀態再找一次。
      const find = async () => (await page.evaluate(SCAN_FN, { scopeSel, rowLimit: ROW_LIMIT, dateTag: DATE_TAG })).find((x) => x.sig === c.sig && x.ord === c.ord);
      let now = await find();
      if (!now) {
        const r = await replay(page, fullPath);
        if (r !== true) {
          log(`    容器回不去、重播也失敗，跳過剩下的兄弟節點：${r}`);
          break;
        }
        now = await find();
        if (!now) {
          const same = (await page.evaluate(SCAN_FN, { scopeSel, rowLimit: ROW_LIMIT, dateTag: DATE_TAG })).filter((x) => x.kind === c.kind);
          log(`    容器重新打開後找不到「${label}」（要 ${c.sig}#${c.ord}；現在同類有：${same.map((x) => `${x.sig}#${x.ord}`).join('、') || '沒有'}），跳過`);          continue;
        }
      }
      c.k = now.k;
      c.disabled = now.disabled;
      // 穿梭框的箭頭（SNMP／Nmap Scan 排程 的 Network）：要先勾一筆才會亮。外框是受測系統自己的 .Transfer、沒有 .el-transfer（11-05 實測）。往右的箭頭勾左邊第一筆、往左的勾右邊第一筆
      if (c.disabled && /el-transfer__button/.test(c.sig)) {
        const checked = await page.evaluate((k) => {
          const b = document.querySelector(`[data-dx-k="${k}"]`);
          const tr = b?.closest('.el-transfer, .Transfer');
          if (!tr) return false;
          const idx = [...tr.querySelectorAll('.el-transfer__button')].indexOf(b);
          const panel = tr.querySelectorAll('.el-transfer-panel')[idx === 0 ? 0 : 1];
          const item = panel?.querySelector('.el-transfer-panel__item:not(.is-disabled)');
          if (!item) return false;
          item.click();
          return true;
        }, c.k).catch(() => false);
        if (checked) {
          await page.waitForTimeout(300);
          c.disabled = await page.locator(`[data-dx-k="${c.k}"]`).first().isDisabled().catch(() => true);
        }
      }
      // 停用的欄位、勾選框（編輯視窗裡鎖住的欄位、空表格的全選）點不動，只會等 5 秒逾時：記一筆就跳過
      if (c.disabled && (DISABLED_SKIP.includes(c.kind) || /el-transfer__button/.test(c.sig))) {
        screens.push({ path: pathLabels, result: 'disabled（停用，不操作）' });
        continue;
      }

      countAction();
      await page.evaluate(MARK_CONTAINERS_FN, [CONTAINER_SEL, DATE_TAG]);
      const urlBefore = page.url();
      // 點擊前先記下「現在這個容器」長什麼樣，點完如果沒冒出新容器，拿來比對
      // 是不是同一個容器原地換了內容（例如多步驟表單按「下一步」翻到下一頁）。
      const beforeText = await page.locator(scopeSel).first().innerText({ timeout: 1500 }).catch(() => null);
      stepApis = [];
      stepConsole = [];
      stepWrites = [];
      stepBad = [];
      const loc = page.locator(`[data-dx-k="${c.k}"]`).first();
      const isSubmit = SUBMIT_RE.test(c.text || '');
      if (c.disabled && !isSubmit) {
        await page.locator(`${scopeSel} .el-checkbox`).first().click({ timeout: 2000 }).catch(() => {});
        await page.waitForTimeout(300);
      }
      if (isSubmit) {
        const refilled = await fillRequired(page, scopeSel);
        if (refilled.length) screens.push({ path: [...basePathLabels, '(送出前補必填)'], result: refilled.join('、') });
        // 補完必填，確認鍵還是灰的＝要先輸入確認文字（不是必填欄位）
        if (await loc.isDisabled().catch(() => false)) await pickIpTiles(scopeSel);
        if (await loc.isDisabled().catch(() => false)) await allotEveryRow(scopeSel);
        if (await loc.isDisabled().catch(() => false)) await addOneDetail(scopeSel);
        if (await loc.isDisabled().catch(() => false)) await fillAllEmpty(scopeSel);
      }
      // 編輯視窗（從「編輯／修改」打開的）每種只比對一次
      const editKey = `${basePathLabels.at(-1) || ''}|${label}`;
      const editCheck = isSubmit && /編輯|修改|edit/i.test(basePathLabels.at(-1) || '') && !editTried.has(editKey);
      let cron = null;
      let sentVals = null;
      if (editCheck) {
        editTried.add(editKey);
        cron = await tweakCron(scopeSel).catch(() => null);
        if (cron) log(`    ✎ 「${cron.label}」改成「${cron.to}」（原本「${cron.from}」），存完重開比對`);
        sentVals = await formValues(scopeSel);
      }
      // 這一步的完整資訊（含輸入框第一次決定的值）存起來，往下一層重播時用同一個值
      const stepObj = { sig: c.sig, ord: c.ord, kind: c.kind, scope: scopeSel, label };
      layersBefore = await page.locator(WINDOW_SEL).filter({ visible: true }).count().catch(() => 0);
      popsBefore = await page.locator(POP_SEL).filter({ visible: true }).count().catch(() => 0);
      const ok = await act(page, loc, stepObj)
        .then(() => true)
        .catch((e) => {
          log(`    點擊失敗 ${label}: ${String(e.message).split('\n')[0]}`);
          screens.push({ path: pathLabels, result: `點擊失敗（${String(e.message).split('\n')[0].slice(0, 80)}）` }); // 12-15：報告要列出點不到的
          return false;
        });
      if (!ok) continue;
      await settle(page);
      const resent = SUBMIT_RE.test(c.text || '') ? await retryBlocked(scopeSel, pathLabels, loc) : false;
      const editSaved = editCheck && !resent && stepWrites.some((w) => w.status < 300);
      const container = await page.evaluate(NEW_CONTAINER_FN, CONTAINER_SEL);
      let contentChanged = false;
      if (!container && beforeText !== null) {
        const afterText = await page.locator(scopeSel).first().innerText({ timeout: 1500 }).catch(() => null);
        contentChanged = afterText !== null && afterText !== beforeText;
      }
      await recordClick(pathLabels, container, urlBefore, contentChanged, scopeSel, c.kind);
      await checkFilter(pathLabels, stepObj, scopeSel);
      await verifyWrites(pathLabels);
      await exitFullscreen(page);
      if (editSaved && !container) {
        await checkEditReopen(pathLabels, fullPath, openVals, sentVals, cron);
        continue;
      }

      // 同一個視窗原地換成下一步（「下一步」、核可的第二段）：有冒出新按鈕就接著探這一步，不重新整理（11-03 業務流程 session 回報）
      if (!container && contentChanged && stepChain < 3) {
        const now = await page.evaluate(SCAN_FN, { scopeSel, rowLimit: ROW_LIMIT, dateTag: DATE_TAG }).catch(() => []);
        if (now.some((x) => !seenHere.has(`${x.sig}#${x.ord}`))) {
          await exploreContainer(scopeSel, depthLeft, pathLabels, [...fullPath, stepObj], stepChain + 1, seenHere);
          continue;
        }
      }

      if (container && depthLeft - 1 > 0) {
        const childPath = [...fullPath, stepObj];
        await exploreContainer('[data-dx-scope]', depthLeft - 1, pathLabels, childPath);

        // 退回這一層：優先找容器裡的取消/關閉按鈕，找不到就按 Escape
        const closeBtn = page.locator(`${scopeSel} button, ${scopeSel} [role=button]`).filter({ hasText: CLOSE_RE });
        if (await closeBtn.count().catch(() => 0)) {
          await closeBtn.first().click({ timeout: 3000 }).catch(() => {});
        } else {
          await page.keyboard.press('Escape').catch(() => {});
        }
        await settle(page, 600);

        // 驗證退出有沒有真的成功，不要用「有按就當作有退」這種假設——按了取消／
        // Escape 不保證真的關掉（自製 div.panel 不一定吃 Escape，取消按鈕可能
        // 只是切到上一步而不是整個關閉）。檢查同一個 scopeSel 底下還看不看得到
        // 剛才那個子容器的 data-dx-scope 標記；還在，代表沒退乾淨，直接整頁
        // 重新整理＋重播回這個容器剛打開的狀態，把髒狀態清掉再繼續探下一個
        // 兄弟節點，不要讓它帶著錯的畫面繼續探索。
        const stillOpen = await page.locator('[data-dx-scope]').count().catch(() => 0);
        if (stillOpen > 0) {
          const r = await replay(page, fullPath);
          if (r !== true) {
            log(`    退出容器失敗、重播也失敗，跳過剩下的兄弟節點：${r}`);
            break;
          }
        }
      }
    }
  }

  await checkPercent(['(開頁)']);
  // 根層：每個候選都從乾淨頁面重新整理再重播，保證彼此獨立，不會互相污染狀態
  const queue = starts.map((s) => ({ prefix: s.prefix, variantOf: s.variantOf, scope: null, depth: 0 }));
  while (queue.length && actionCount < TOTAL_CAP) {
    const node = queue.shift();
    tabKey = JSON.stringify(node.prefix.filter((s) => s.kind === 'tab').map((s) => s.sig));
    const replayResult = await replay(page, node.prefix);
    if (replayResult !== true) {
      // 「先勾第一列」的起點，在沒有勾選框的頁面本來就做不到，不算異常、不用印
      if (!(node.variantOf && /勾選框/.test(replayResult))) log(`  ⚠️ 路徑重播失敗，跳過：${node.prefix.map((s) => s.label).join(' → ')}（${replayResult}）`);
      continue;
    }
    let candidates = (await page.evaluate(SCAN_FN, { scopeSel: node.scope, rowLimit: ROW_LIMIT, dateTag: DATE_TAG })).filter((c) => c.kind !== 'tab');
    if (!node.variantOf) {
      baseSigs.set(JSON.stringify(node.prefix.map((s) => s.sig)), new Set(candidates.map((c) => c.sig)));
    } else {
      // 只探索勾選後才冒出來的按鈕（刪除已選、批量清除…），沒勾也看得到的前面已經點過了
      const base = baseSigs.get(node.variantOf) || new Set();
      candidates = candidates.filter((c) => !base.has(c.sig) && c.kind !== 'checkbox');
      if (candidates.length) log(`  ☑️ 勾選第一列後多出：${candidates.map((c) => c.text || c.sig).join('、')}`);
    }
    candidates = destructiveLast(candidates);

    for (const c of candidates) {
      if (overBudget()) break;
      const step = { sig: c.sig, ord: c.ord, kind: c.kind, scope: node.scope, label: c.text || c.sig };
      const key = JSON.stringify([...node.prefix.map((s) => [s.sig, s.ord]), [c.sig, c.ord]]);
      if (exploredKeys.has(key)) continue;
      exploredKeys.add(key);
      const isClose = CLOSE_RE.test(c.text);
      if (isClose) {
        screens.push({ path: [...node.prefix, step].map((s) => s.label), result: 'close-button（不探索）' });
        continue;
      }
      if (SKIP_RE.test(c.text)) {
        screens.push({ path: [...node.prefix, step].map((s) => s.label), result: 'skip（匯出不點）' });
        continue;
      }
      if (c.disabled && (DISABLED_SKIP.includes(c.kind) || /el-transfer__button/.test(c.sig))) {
        screens.push({ path: [...node.prefix, step].map((s) => s.label), result: 'disabled（停用，不操作）' });
        continue;
      }

      // 每一顆都從乾淨狀態出發（第一顆可以直接沿用剛重播好的頁面）
      if (actionCount > 0) {
        const r = await replay(page, node.prefix);
        if (r !== true) {
          log(`    重播失敗，跳過「${step.label}」：${r}`);
          continue;
        }
      }
      if (/匯出|下載|export/i.test(c.text || '')) {
        const nr = await narrowForExport();
        const label = [...node.prefix, step].map((s) => s.label);
        if (nr.detail) log(`    ${nr.detail}`);
        if (!nr.ok) {
          checks.push({ rule: '匯出格式', path: label, ok: false, level: 'warn', detail: nr.detail });
          screens.push({ path: label, result: 'skip（資料太多篩不下來，匯出不按）' });
          continue;
        }
      }
      countAction();

      await page.evaluate(MARK_CONTAINERS_FN, [CONTAINER_SEL, DATE_TAG]);
      const urlBefore = page.url();
      // 根層也要比對「主畫面內容」有沒有變：圖表點長條會原地換成子部門的圖（麵包屑變成「集團 > 台灣大哥大」），
      // 不換頁、不冒容器，以前一律記成「無明顯變化」（2026-10-05 資產使用率實測）。
      // 用 textContent 而不是 innerText：Highcharts 是 SVG，innerText 讀不到座標軸的文字。
      const mainText = () => page.evaluate(() => (document.querySelector('.app-main, .el-main, main') || document.body).textContent.replace(/\s+/g, ' ')).catch(() => null);
      const beforeMain = await mainText();
      stepApis = [];
      stepConsole = [];
      stepWrites = [];
      stepBad = [];
      const ok = await clickStep(page, step).catch((e) => {
        if (e.disabled) screens.push({ path: [...node.prefix, step].map((s) => s.label), result: 'disabled（停用，不操作）' });
        else if (e.protected) screens.push({ path: [...node.prefix, step].map((s) => s.label), result: 'protected（受保護的資料列，不操作）' });
        else { log(`    點擊失敗 ${step.label}: ${String(e.message).split('\n')[0]}`); screens.push({ path: [...node.prefix, step].map((x) => x.label), result: `點擊失敗（${String(e.message).split('\n')[0].slice(0, 80)}）` }); }
        return false;
      });
      if (!ok) continue;
      await settle(page);

      const container = await page.evaluate(NEW_CONTAINER_FN, CONTAINER_SEL);
      const afterMain = container ? null : await mainText();
      const pathLabels = [...node.prefix, step].filter((s) => !s.fill).map((s) => s.label);
      await recordClick(pathLabels, container, urlBefore, beforeMain !== null && afterMain !== null && afterMain !== beforeMain, null, step.kind);
      if (afterMain !== null && afterMain !== beforeMain) await checkPercent(pathLabels);
      await checkFilter(pathLabels, step, null);
      await verifyWrites(pathLabels);
      await exitFullscreen(page);

      // 有新容器、還沒到深度上限 → 填必填欄位後，直接在同一個已開啟狀態裡繼續往下探
      // （不再 queue.push 重新整理重播，詳見上面 exploreContainer 的註解）
      if (container && node.depth + 1 < MAX_DEPTH) {
        await exploreContainer('[data-dx-scope]', MAX_DEPTH - (node.depth + 1), pathLabels, [...node.prefix, step]);
      }
    }
  }

  for (const s of selectNotes) if (!checks.some((c) => c.rule === s.rule && c.detail === s.detail)) checks.push(s);
  const result = {
    page: PAGE_PATH,
    url: TARGET_URL,
    exploredAt: new Date().toISOString(),
    maxDepth: MAX_DEPTH,
    actions: actionCount,
    hitActionLimit: hitTabLimit || actionCount >= TOTAL_CAP,
    recipe: recipeCtx ? { name: RECIPE.name, created: recipeCtx.name } : null,
    screens,
    findings,
    checks,
  };
  const outFile = path.join(OUT_DIR, `${SAFE_NAME}.json`);
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2), 'utf8');
  saveFieldMemory();
  log(`\n✅ 完成：點了 ${actionCount} 次，記錄 ${screens.length} 個結果、${findings.length} 筆缺陷線索`);
  log(`📁 ${path.relative(paths.root(), outFile)}`);
  if (result.hitActionLimit) log(`⚠️ 達到點擊上限（每個頁籤 ${MAX_ACTIONS} 下、整頁 ${TOTAL_CAP} 下），還有路徑沒探完，可以用 --max 調高`);
  if (recipeCtx) {
    const err = await RECIPE.cleanup(page, recipeCtx);
    log(err ? `⚠️ 前置資料沒清掉（${recipeCtx.name}）：${err}` : `🧹 已刪除前置資料「${recipeCtx.name}」`);
  }
  await browser.close();
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
