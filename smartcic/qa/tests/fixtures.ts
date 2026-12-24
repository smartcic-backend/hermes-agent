// 用解析過的絕對路徑 import 真正的 @playwright/test，不要用裸的套件名稱字串——
// 因為 scripts/lib/alias-fixtures.cjs 會把 tests/ 底下任何檔案對 '@playwright/test' 的
// 引用都導來這支檔案，如果這裡也用同一個裸字串，會被自己的別名機制繞回自己，
// 造成循環引用、base 變成 undefined。改用絕對路徑就不會撞到那個別名判斷。
import path from 'node:path';
import fs from 'node:fs';
import { test as base, expect } from '../node_modules/@playwright/test/index.js';
import type { Frame, Locator, Page, Response, TestInfo } from '@playwright/test';
import {
  moduleKeyFromUrl,
  routeKeyFromUrl,
  getWorkingMap,
  markDirty,
  flushAllModules,
  scanClickables,
  seedClickablesAsUnknown,
  recordTraversal,
} from './state-map.cjs';
import { attachFilterDiscovery } from './filter-discovery.cjs';
import { attachClickCoverage } from './click-coverage.cjs';
import { paths } from '../scripts/lib/paths.cjs';
import { liveView } from '../scripts/lib/live_view.cjs';
import {
  API_MAPPINGS,
  isBusinessApiUrl,
  API_URL_IGNORE_PATTERNS,
  ABORT_ON_SESSION_EXPIRED,
  API_MONITOR_ENABLED_DEFAULT,
  type ApiMapping,
} from './config/apiMappings';

// username/password 是 option fixture：預設值可以被 playwright.config.ts 的
// use: { username, password } 覆寫（那邊已經接到 .env 的 TEST_USERNAME/TEST_PASSWORD）。
// 已經改過的腳本可以直接 fill(username)/fill(password)；但今天還會一直錄新腳本，
// 錄出來的一定是寫死網址/帳密，不會用到這兩個 fixture 值——所以下面另外用 page.route()
// 在網路層攔截，讓「不改腳本」也能吃到 .env 的環境/帳密設定。
export type TestOptions = {
  username: string;
  password: string;
};

// 錄製腳本永遠固定打這個 IP（見 playwright.config.ts 的說明），不管未來換到哪個環境測試，
// 都攔截這個 host 的請求，改連到 baseURL 實際指向的那台。
const RECORDED_HOST = process.env.TEST_RECORDED_HOST;

// 錄製腳本畫面上填的帳密是錄製當下打的字，不會跟著 .env 換。登入 API 是
// POST /esmanageapi/auth/login/，body 是 { username, password, auth_type, ldap_set } 的 JSON——
// 不管畫面上填了什麼，送出前都攔截改寫成 .env 的真帳密。
const REAL_USERNAME = process.env.TEST_USERNAME;
const REAL_PASSWORD = process.env.TEST_PASSWORD;

// 上傳／下載會用到的附件檔（test.xlsx 這類）原本規定放在腳本自己的資料夾底下；
// 現在改成也可以放進 tests/ 底下這個共用資料夾，讓多個模組的腳本直接共用同一份、
// 不用每個資料夾各自放一份重複的檔案，之後要更新內容也只要改共用那一份就好。
// 解析順序是「自己資料夾優先，找不到才回退共用資料夾」：自己資料夾已經有同名檔案
// 就完全不去動它（保留讓單一模組覆寫的彈性），沒有的話才從共用資料夾接過來。
const SHARED_ASSETS_DIRNAME = '_共用附件';

// 從目前路徑往上找到 tests/ 這一層（不管腳本是直接放在 tests/ 底下，
// 還是巢在模組資料夾甚至更深的子資料夾裡都適用），共用資料夾固定放在 tests/ 底下。
function findTestsRoot(startPath: string): string {
  let dir = path.resolve(startPath);
  while (true) {
    if (path.basename(dir) === 'tests') return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      const candidate = paths.tests();
      if (fs.existsSync(candidate)) return candidate;
      return path.dirname(startPath);
    }
    dir = parent;
  }
}

// 攔截 setInputFiles 檔案路徑解析：
// 錄製腳本通常直接寫 setInputFiles('test.xlsx') 這種相對路徑。
// 過去採用「在測試資料夾建立硬連結（hardlink）」的方式，會導致每次跑測試時
// 模組資料夾被塞滿 tests/_共用附件/ 的 7 個檔案、搞亂檔案總管。
// 現在改為在呼叫 setInputFiles 時動態解析路徑：
// 1. 若已經是絕對路徑，直接使用。
// 2. 優先尋找腳本自己資料夾底下（testDir）是否有該檔案（保留單一模組覆寫彈性）。
// 3. 若自己資料夾沒有，回退至 tests/_共用附件/ 尋找同名檔案。
// 4. 若兩處都沒有，返回在自己資料夾下的絕對路徑，讓 Playwright 原生拋出清楚的 ENOENT 錯誤。
function resolveUploadFile(fileOrPayload: any, testDir: string, testsRoot: string): any {
  if (typeof fileOrPayload === 'string') {
    if (path.isAbsolute(fileOrPayload)) {
      return fileOrPayload;
    }
    const inTestDir = path.resolve(testDir, fileOrPayload);
    if (fs.existsSync(inTestDir)) {
      return inTestDir;
    }
    const sharedDir = path.join(testsRoot, SHARED_ASSETS_DIRNAME);
    const inSharedDir = path.resolve(sharedDir, fileOrPayload);
    if (fs.existsSync(inSharedDir)) {
      return inSharedDir;
    }
    return inTestDir;
  }
  return fileOrPayload;
}

function resolveUploadFiles(files: any, testDir: string, testsRoot: string): any {
  if (Array.isArray(files)) {
    return files.map((f) => resolveUploadFile(f, testDir, testsRoot));
  }
  return resolveUploadFile(files, testDir, testsRoot);
}

let inputFilesHooked = false;
function hookInputFilesResolution(page: Page) {
  if (inputFilesHooked) return;
  inputFilesHooked = true;

  // 1. 攔截 Frame.prototype.setInputFiles（涵蓋 main frame、iframe 及 locator.setInputFiles 轉發底層）
  try {
    const frameProto = Object.getPrototypeOf(page.mainFrame());
    if (frameProto && typeof frameProto.setInputFiles === 'function') {
      const origFrameSetInputFiles = frameProto.setInputFiles;
      frameProto.setInputFiles = function (selector: any, files: any, options: any) {
        const testDir = process.cwd(); // layout-ok: 錄製腳本給的相對上傳路徑，跟 Playwright 原生 setInputFiles 一樣照 cwd 解
        const testsRoot = findTestsRoot(testDir);
        const resolvedFiles = resolveUploadFiles(files, testDir, testsRoot);
        return origFrameSetInputFiles.call(this, selector, resolvedFiles, options);
      };
    }
  } catch {}

  // 2. 攔截 Locator.prototype.setInputFiles（確保所有 locator 直接呼叫時也能第一時間解析正確路徑）
  try {
    const dummyLoc = page.locator('body');
    const locProto = Object.getPrototypeOf(dummyLoc);
    if (locProto && typeof locProto.setInputFiles === 'function') {
      const origLocSetInputFiles = locProto.setInputFiles;
      locProto.setInputFiles = function (files: any, options: any) {
        const testDir = process.cwd(); // layout-ok: 錄製腳本給的相對上傳路徑，跟 Playwright 原生 setInputFiles 一樣照 cwd 解
        const testsRoot = findTestsRoot(testDir);
        const resolvedFiles = resolveUploadFiles(files, testDir, testsRoot);
        return origLocSetInputFiles.call(this, resolvedFiles, options);
      };
    }
  } catch {}

  // 3. 攔截 Page.prototype.setInputFiles
  try {
    const pageProto = Object.getPrototypeOf(page);
    if (pageProto && typeof pageProto.setInputFiles === 'function') {
      const origPageSetInputFiles = pageProto.setInputFiles;
      pageProto.setInputFiles = function (selector: any, files: any, options: any) {
        const testDir = process.cwd(); // layout-ok: 錄製腳本給的相對上傳路徑，跟 Playwright 原生 setInputFiles 一樣照 cwd 解
        const testsRoot = findTestsRoot(testDir);
        const resolvedFiles = resolveUploadFiles(files, testDir, testsRoot);
        return origPageSetInputFiles.call(this, selector, resolvedFiles, options);
      };
    }
  } catch {}
}

// 功能狀態地圖（state-map/*.json）記錄機制——細節與地圖本身的讀寫規則見
// tests/state-map.cjs 檔頭註解。這裡只做「什麼時候該記一筆」：
// 在每個 frame（含 iframe，例如資產管理模組整個內容都包在 iframe 裡）注入一段
// capture-phase 的 click 監聽，記下「剛剛點了什麼」；配合 framenavigated 事件，
// 換頁後把「上一頁 → 這一頁」這條邊補進地圖，同時把新頁面上所有可點擊元件先
// 列成 UNKNOWN_ZONE，讓地圖跟著一般回歸測試越跑越完整，不用另外寫爬蟲。
//
// 這段邏輯全程包 try/catch、失敗就放棄記錄這一筆，絕對不能讓「記地圖」這件
// 附加功能反過來讓正常的測試斷言失敗——它只是觀察者，不是測試的一部分。
//
// 下面這段選擇器算法（tag:has-text(文字)）要跟 state-map.cjs 的 scanClickables
// 完全一致，這樣「掃描出來先列成 UNKNOWN_ZONE 的邊」才能跟「點擊當下算出來的邊」
// 對上同一個 selector，換頁後才找得到、能把 UNKNOWN_ZONE 換成真正的目的地。
//
// 點擊回報用 exposeBinding 主動推回 Node，不是讓 Node 事後才去讀某個共用的
// window 變數：之前用「debounce 後才去讀 window.__lastClickedInfo」的寫法，
// 遇到「點了會換頁的連結，緊接著（在換頁真的 settle、debounce 觸發之前）又點了
// 同一頁上另一個只會開彈窗、不會換頁的按鈕」這種真實案例（例如先點側邊欄連結
// 換頁，腳本馬上接著點「新增」開彈窗）會把前一個點擊的紀錄覆蓋掉，導致地圖把
// 換頁的原因錯記成後來那個跟換頁完全無關的按鈕。改成每次點擊當下就用
// exposeBinding 立刻送回 Node（Node 端依「來源 frame」各自存一個「尚未被
// 換頁消費掉」的最新點擊，換頁 settle 後才去消費並清空），因為兩次點擊之間
// 一定隔著測試腳本的 await（Playwright 每個 action 都要等前一個完成的網路
// 往返結束才會送下一個），送回 Node 的 binding call 必定比下一個點擊動作的
// 送出時間點更早抵達，不會再有覆蓋掉前一筆的競速問題。
const CLICK_CAPTURE_INIT_SCRIPT = `
(() => {
  document.addEventListener('click', (e) => {
    const el = e.target && e.target.closest && e.target.closest('a, button, [role="button"], [role="link"]');
    if (!el) return;
    const text = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
    if (!text) return;
    const tag = el.tagName.toLowerCase();
    const selector = tag + ':has-text(' + JSON.stringify(text.slice(0, 40)) + ')';
    if (window.__reportStateMapClick) {
      window.__reportStateMapClick({ elementName: text.slice(0, 60), selector });
    }
  }, true);
})();
`;

async function attachStateMapRecorder(page: import('@playwright/test').Page, coverageTag: string): Promise<void> {
  const lastRouteKeyByFrame = new WeakMap<Frame, string>();
  // pendingClickByFrame：最新一次「還沒被任何換頁認領」的點擊。
  // burstClickByFrame：這一波換頁（可能連續觸發好幾次 framenavigated 才會 settle）
  // 真正該歸咎的那一次點擊——在這波換頁的「第一個」事件當下就鎖定、清空
  // pendingClickByFrame，之後同一波內任何後續點擊（例如換頁後緊接著點開一個
  // 彈窗、根本不會再換頁的按鈕）都只會進到 pendingClickByFrame，不會覆蓋掉
  // 已經鎖定給這一波換頁的 burstClickByFrame，也不會被這次 settle 誤用掉——
  // 讓它留到「真的等到下一波換頁」時才會被鎖定消費。這是修過一次的地方：
  // 一開始只用單一 pendingClickByFrame、在 debounce 500ms 後才去讀，遇到
  // 「點會換頁的連結後，腳本馬上又點同頁上另一個只開彈窗的按鈕」就會把前一個
  // 點擊蓋掉，把換頁誤記成是後面那個跟換頁無關的按鈕造成的。
  const pendingClickByFrame = new WeakMap<Frame, { elementName: string; selector: string }>();
  const burstClickByFrame = new WeakMap<Frame, { elementName: string; selector: string } | null>();
  const debounceTimers = new WeakMap<Frame, ReturnType<typeof setTimeout>>();

  // exposeBinding 一定要在任何 goto/換頁之前註冊完成，才能保證第一次載入的頁面
  // 就能呼叫到 window.__reportStateMapClick——所以這裡確實 await，不能 fire-and-forget，
  // 不然理論上可能跟後面緊接著的第一次 page.goto() 賽跑，賽輸就漏記第一頁的點擊。
  try {
    await page.exposeBinding('__reportStateMapClick', (source, info: { elementName: string; selector: string }) => {
      pendingClickByFrame.set(source.frame, info);
    });
  } catch {
    return; // 綁定失敗（理論上只會是重複綁定）就整個放棄記錄，不影響測試本身
  }

  const handleFrameSettled = async (frame: Frame) => {
    if (frame.isDetached()) return;
    const url = frame.url();
    if (!url || url === 'about:blank') return;

    const moduleKey = moduleKeyFromUrl(url);
    const routeKey = routeKeyFromUrl(url);
    const prevRouteKey = lastRouteKeyByFrame.get(frame) ?? null;
    if (prevRouteKey === routeKey) return; // 沒有真的換頁（同一次 navigation 事件連環觸發），跳過

    // getWorkingMap 只有這個 process 第一次用到這個 moduleKey 時才真的讀一次磁碟，
    // 之後同 process（同一個模組資料夾的子行程，內含好幾支循序跑的測試）內都直接
    // 在記憶體裡的同一份物件上疊加，不用每次換頁都對整份地圖檔案讀寫一次——
    // 這是 2026-08-26 修過的效能優化，細節與「真正落地寫檔延後到測試跑完才做」
    // 的批次邏輯見 state-map.cjs 的「批次寫檔（效能優化）」那段註解。
    const map = getWorkingMap(moduleKey);

    // 消費掉這一波換頁在「第一個」framenavigated 事件當下就已經鎖定的點擊，
    // 用完即清，避免被下一波不相干的換頁誤用同一筆舊紀錄。
    const clickInfo = burstClickByFrame.get(frame) ?? null;
    burstClickByFrame.delete(frame);

    if (prevRouteKey && clickInfo) {
      recordTraversal(map, {
        sourceRouteKey: prevRouteKey,
        targetRouteKey: routeKey,
        elementName: clickInfo.elementName,
        selector: clickInfo.selector,
        coverageTag,
      });
      markDirty(moduleKey);
    }

    try {
      const clickables = await scanClickables(frame);
      seedClickablesAsUnknown(map, routeKey, clickables);
      markDirty(moduleKey);
    } catch {
      // 掃描失敗（例如畫面還在轉場）不影響已經記錄到的轉移邊，照樣留著等 flush
    }

    lastRouteKeyByFrame.set(frame, routeKey);
  };

  page.on('framenavigated', (frame) => {
    // 沒有 pending 的 debounce timer，代表這是這一波換頁的第一個事件：
    // 立刻鎖定「目前為止還沒被認領的最新點擊」當作這波換頁的原因，並清空
    // pendingClickByFrame——之後同一波內任何後續 framenavigated（settle 前的
    // 中間過渡態）都不會重新鎖定，才不會被換頁後緊接著發生、但跟這次換頁
    // 無關的點擊蓋過去。
    if (!debounceTimers.has(frame)) {
      burstClickByFrame.set(frame, pendingClickByFrame.get(frame) ?? null);
      pendingClickByFrame.delete(frame);
    }

    // 同一次邏輯換頁，SPA 常常連續觸發好幾次 framenavigated（先是空白 hash，
    // 才settle到最終路由），debounce 一下只處理「安定下來後」的最後那個狀態，
    // 避免地圖被中間過渡態的雜訊灌爆。
    const existing = debounceTimers.get(frame);
    if (existing) clearTimeout(existing);
    debounceTimers.set(frame, setTimeout(() => {
      debounceTimers.delete(frame);
      void handleFrameSettled(frame);
    }, 500));
  });
}

// API 監控：讓錄製腳本不用改一個字，就能自動抓到「畫面看起來測試通過，但其實
// 伺服器已經回錯（401/403/404/500）」或「畫面顯示筆數跟 API 對不上」這兩類問題。
// 設定表見 tests/config/apiMappings.ts（哪些頁面要比對筆數、要不要一偵測到
// 401 就直接中止）。
//
// 用 page.on('response') 而不是 page.route()：這裡只需要「觀察」回應內容，
// 不需要「修改」，用被動監聽不會影響原本請求/回應的行為，也不會跟上面
// IP 轉址、帳密改寫那兩個 route() 攔截互相干擾（route 攔截發生在請求送出前，
// response 事件發生在回應回來後，兩者處理的是同一次請求的不同階段）。
const API_MONITOR_ENABLED = process.env.API_MONITOR_ENABLED === 'false' ? false : API_MONITOR_ENABLED_DEFAULT;
const API_ERROR_STATUSES = new Set([403, 404, 500, 502, 503]);

type ApiMonitorState = {
  sessionExpired: boolean;
  errors: { status: number; method: string; url: string }[];
  mismatches: { key: string; url: string; expected: number; actual: number }[];
  // checkRowCount 用 expect.poll 等畫面列數穩定，最長要等到 5 秒（見下方 timeout），
  // 但呼叫端是 page.on('response') 事件、用 void 起手（fire-and-forget，不擋住事件
  // 派發本身），如果 teardown 沒等這裡的 promise 全部做完就去檢查 errors/mismatches，
  // 最後一次 API 回應在測試結束前不到 5 秒才到的話，比對結果根本還沒寫進陣列，
  // 會被誤判成「沒問題」而漏掉真正的不一致——這裡記錄每一個正在跑的 handleApiResponse，
  // teardown 要先全部 await 完才能檢查結果（見下方 page fixture teardown）。
  pending: Promise<void>[];
};

// 用 . 分隔的路徑字串取巢狀欄位值（例如 'result.list'），任何一層不存在就回傳
// undefined，不丟例外——呼叫端本來就要處理「這個頁面的回應格式跟設定不符」
// 這種情況，不應該讓監控機制本身變成噴錯來源。
function getByPath(obj: unknown, dotPath: string): unknown {
  return dotPath.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

async function checkRowCount(
  page: Page,
  mapping: ApiMapping,
  body: unknown,
  url: string,
  state: ApiMonitorState,
): Promise<void> {
  if (!mapping.rowSelector) return; // 沒設定畫面選擇器：這筆只做健康檢查，不比對筆數

  const dataArr = getByPath(body, mapping.dataField);
  if (!Array.isArray(dataArr)) return; // 回應格式跟設定的 dataField 對不上，放棄比對

  const currentBatchCount = dataArr.length; // 本次 API 實際回傳的陣列長度 (例如 10 筆或 1 筆或 30 筆)
  const total = mapping.totalField ? getByPath(body, mapping.totalField) : currentBatchCount;
  const totalNum = typeof total === 'number' ? total : currentBatchCount;

  // 畫面預期列數：等於 API 本次實際回傳給前端渲染的陣列筆數
  const expected = currentBatchCount;

  // 動態組合標題：明確標註畫面預期列數、API 回傳筆數與資料庫 totalResources 總筆數
  const stepTitle = totalNum === expected
    ? `[API 監控]「${mapping.key}」筆數核對（畫面預期 ${expected} 列 ↔ API 回傳 ${expected} 筆 / 資料庫共 ${totalNum} 筆）`
    : `[API 監控]「${mapping.key}」筆數核對（畫面預期 ${expected} 列 ↔ API 本頁 ${expected} 筆 / 資料庫總計 ${totalNum} 筆）`;

  const runAssertion = async () => {
    // 用 expect.poll 給前端 DOM 渲染時間
    try {
      await expect
        .poll(() => page.locator(mapping.rowSelector!).count(), {
          timeout: 5000,
          message: `[API 監控] 等待畫面「${mapping.rowSelector}」列數渲染至 ${expected} 列（API 總筆數: ${totalNum}）`,
        })
        .toBe(expected);
    } catch {
      const actual = await page
        .locator(mapping.rowSelector!)
        .count()
        .catch(() => -1);
      state.mismatches.push({ key: mapping.key, url, expected, actual });
      throw new Error(`[API 監控]「${mapping.key}」筆數不符：API 預期 ${expected} 列 (總數 ${totalNum} 筆)，但畫面實際為 ${actual} 列`);
    }
  };

  try {
    await base.step(stepTitle, runAssertion);
  } catch (err: any) {
    if (err && String(err.message || err).includes('test.step() can only be called while test is running')) {
      await runAssertion();
    } else {
      throw err;
    }
  }
}

// 「共 N 列/筆」總筆數文字核對：跟上面 checkRowCount 是兩組完全不同的數字，不要混用——
// checkRowCount 比的是「這一批 API 回傳幾筆」vs「畫面渲染幾列」（同一頁的東西，理應相等）；
// 這裡比的是「畫面上顯示的總筆數文字」vs「API totalField（如 page.totalResources）」
// （全部筆數的東西，理應相等）。兩者分頁時本來就不相等，絕對不能拿渲染列數去比總筆數文字。
// 2026-08-25 實測過（FW規則檢視 - 協辦單管理）：不篩選時 904 筆全部資料，API totalResources=904，
// 畫面渲染列數只有 30（分頁上限），但「共904列」文字跟 totalResources 完全一致；篩到剩 3 筆時
// 一樣自動對上（accessibility tree 顯示這是一個 button，accessible name 為「1~3列 / 共3列」）。
// 用 getByRole('button', { name }) 鎖定這顆分頁總數按鈕，而不是掃整頁 innerText 亂撈第一個
// 符合 pattern 的文字——同一頁如果未來有兩張表格、各自有自己的「共N列」，用 role 鎖定至少
// 是鎖到一個真正的 accessibility 節點，不是碰運氣抓到字串第一個出現的位置。
const TOTAL_TEXT_PATTERN = /共\s*(\d+)\s*[列筆]/;

async function checkTotalText(
  page: Page,
  mapping: ApiMapping,
  body: unknown,
  url: string,
  state: ApiMonitorState,
): Promise<void> {
  if (!mapping.totalField) return; // 沒設定總筆數欄位，沒有基準可比，不比對
  const total = getByPath(body, mapping.totalField);
  if (typeof total !== 'number') return;

  const runAssertion = async () => {
    const totalBtn = page.getByRole('button', { name: TOTAL_TEXT_PATTERN }).first();
    const text = await totalBtn.textContent({ timeout: 3000 }).catch(() => null);
    if (!text) return; // 畫面上找不到這種 accessibility 節點，跳過（不是每頁都有分頁總數按鈕）
    const match = text.match(TOTAL_TEXT_PATTERN);
    if (!match) return;
    const displayed = Number(match[1]);
    if (displayed !== total) {
      state.mismatches.push({ key: `${mapping.key}（總筆數顯示）`, url, expected: total, actual: displayed });
      throw new Error(
        `[API 監控]「${mapping.key}」總筆數顯示不符：API totalField（${mapping.totalField}）為 ${total}，畫面顯示「${match[0]}」`
      );
    }
  };

  try {
    await base.step(`[API 監控]「${mapping.key}」總筆數文字核對（API total=${total}）`, runAssertion);
  } catch (err: any) {
    if (err && String(err.message || err).includes('test.step() can only be called while test is running')) {
      await runAssertion();
    } else {
      throw err;
    }
  }
}

async function handleApiResponse(response: Response, page: Page, state: ApiMonitorState): Promise<void> {
  const url = response.url();
  if (!isBusinessApiUrl(url)) return;
  if (API_URL_IGNORE_PATTERNS.some((p) => url.includes(p))) return;
  // API 測試（tests/specs/_api/**/_lib.ts）自己打的請求：故意送錯內容、沒權限、不存在的單號，
  // 狀態碼由測試自己斷言；監控再判一次會把「應該被擋的 403/404」當失敗（2026-11-03 06／07／08 共 7 支假失敗）。
  // 畫面自己發的請求不帶這個標頭，照常監控。
  if (response.request().headers()['x-qa-api-test']) return;
  if (state.sessionExpired) return; // 已經判定 session 過期，後面的回應不用再處理

  const status = response.status();

  if (status === 401) {
    state.sessionExpired = true;
    if (ABORT_ON_SESSION_EXPIRED) {
      try {
        await page.close();
      } catch {
        // 頁面可能已經在關閉中，忽略
      }
    }
    return;
  }

  if (API_ERROR_STATUSES.has(status)) {
    state.errors.push({ status, method: response.request().method(), url });
    return;
  }

  if (status < 200 || status >= 300) return; // 其他非 2xx（redirect 等）暫不處理

  const mapping = API_MAPPINGS.find((m) => url.includes(m.urlPattern));
  if (!mapping) return;

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return; // 不是 JSON（例如檔案下載），跳過
  }

  // 2026-08-25 應使用者要求停用「筆數比對」（checkRowCount/checkTotalText），
  // 但保留上面 401/403/404/500 等錯誤狀態碼偵測。要復原把下面兩行取消註解即可。
  // await checkRowCount(page, mapping, body, url, state);
  // await checkTotalText(page, mapping, body, url, state);
}

// 圖表點擊「盡力而為」化：2026-08-18 實測發現，Highcharts 圖表元素（.highcharts-point、
// .highcharts-3d-front 等）用固定索引 .nth() 點的寫法，這個專案裡已經出現多次
// （FW規則檢視_新/07_防火牆盤點統計.spec.ts、資產組態與風險.spec.ts、資產管理.spec.ts
// 就有 23 處），而且已經驗證過這類點擊通常是錄製當下滑鼠划過圖表留下的雜訊，對後續
// 步驟沒有真正因果關係。但選錯座標、資料量變動導致索引失效時，原本會卡住整整 60 秒
// 逾時，讓後面所有步驟（包括真正該被抓到的問題，例如當天 API 監控原本該抓到的 500）
// 完全沒機會執行——這比「點錯」本身嚴重得多。
//
// 這裡不是把 selector 改對（做不到，做不到通用判斷），而是把「點圖表」這個動作本身
// 降級成盡力而為：只給 5 秒（不是預設的 60 秒），等不到就放棄、印一行警告繼續往下走，
// 不讓整支測試卡在這裡。如果這次點擊真的有因果關係、跳過去會影響後面，後面依賴它的
// 步驟會用自己更清楚的理由失敗（例如「預期的鑽取內容找不到」），比「點擊逾時」這種
// 看不出是 selector 問題還是真的重要的錯誤好診斷太多。
//
// 用覆寫 page.locator() 的方式攔截，而不是要求每支腳本自己改寫成 try/catch：
// 只要 selector 字串符合 highcharts 相關樣式，回傳的 Locator 就自動把 .click() 換成
// 這個盡力而為版本，錄製腳本原始碼一個字都不用改。
const CHART_CLICK_PATTERN = /highcharts/i;
const CHART_CLICK_TIMEOUT_MS = 5000;
// .nth()/.first()/.last()/.filter() 都是「串接方法」，Playwright 每呼叫一次就回傳一個
// 全新的 Locator 物件——只覆寫 page.locator() 剛回傳的那個物件的 .click 完全沒用，
// 因為真正呼叫 .click() 的是 .nth(23) 之後那個新物件，跟原本被覆寫的物件無關。
// 這裡改成遞迴：只要判定是圖表 selector，回傳的物件本身的 .click 覆寫掉，同時把這幾個
// 串接方法也包一層，讓串接之後產生的新物件繼續帶著同樣的覆寫，這樣不管串多少層
// （.nth().click() / .first().click() 都算）最後真正呼叫到的 .click 都是包過的版本。
const CHART_CHAIN_METHODS = ['nth', 'first', 'last', 'filter', 'and', 'or'] as const;

function wrapChartLocator(loc: Locator, selectorForLog: string): Locator {
  const originalClick = loc.click.bind(loc);
  loc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
    try {
      await originalClick({ timeout: CHART_CLICK_TIMEOUT_MS, ...clickOptions });
    } catch {
      console.warn(
        `[圖表點擊] 「${selectorForLog}」在 ${CHART_CLICK_TIMEOUT_MS}ms 內點不到，視為錄製雜訊直接跳過，繼續往下執行。`
      );
    }
  }) as Locator['click'];

  for (const method of CHART_CHAIN_METHODS) {
    const originalChainMethod = (loc[method] as (...args: unknown[]) => Locator).bind(loc);
    (loc as unknown as Record<string, unknown>)[method] = (...args: unknown[]) =>
      wrapChartLocator(originalChainMethod(...args), selectorForLog);
  }
  return loc;
}

function wrapChartClicksAsBestEffort(page: Page): void {
  const originalLocator = page.locator.bind(page);
  page.locator = ((selector: string, options?: Parameters<Page['locator']>[1]) => {
    const loc = originalLocator(selector, options);
    if (typeof selector !== 'string' || !CHART_CLICK_PATTERN.test(selector)) return loc;
    return wrapChartLocator(loc, selector);
  }) as Page['locator'];
}

// Element UI 自動生成之隨機動態 ID 攔截與智慧轉發（例如 '#el-id-1400-1409'）：
//
// 問題背景：在 Element UI 可搜尋下拉選單（el-select filterable / 遠端搜尋）中，
// 錄製器 codegen 會抓取輸入框的動態 ID 並產生 .fill('姓名') 操作。
// 但 #el-id-xxxx-xxxx 在每次重新渲染時都會變更，下一次跑測試時必定找不到該元素。
//
// 解決方案：全域攔截 #el-id-\d+-\d+，自動將 fill / type / click 轉發到剛才點擊的
// 表單元件（如核準人員）內部的真實 input，或當前已 focus 的輸入框；若依然找不到，
// 兜底以鍵盤 insertText 直接輸入，確保下拉選單能正確過濾出目標選項，完全免改錄製腳本。
const EL_DYNAMIC_ID_PATTERN = /^#el-id-\d+-\d+$/;

// 對話框（role=dialog）開著時，同名按鈕常常背景頁面跟對話框裡各一顆（例如「退回」——
// 背景那顆負責打開對話框，對話框裡那顆才是真正的確認動作，2026-09-10 實測案例：
// tests/test-19.spec.ts）。在按鈕撞名時，自動改成只在對話框裡面找——這不是在猜業務
// 資料（不像 row scope 需要知道「是哪一筆申請」），純粹利用「對話框就是目前焦點」這個
// 通用 UI 慣例，風險等級比 row 自動判斷低很多。page.getByRole('button', {...}) 跟
// 下面 wrapDynamicIdLocator 兩處都會用到這支函式——後者是因為 codegen 常常把這種
// 撞名按鈕退而求其次寫成 page.locator('#el-id-XXX').getByRole('button', {name}) 這種
// 動態 id 開頭的形式（2026-09-10 實測案例：tests/test-19.spec.ts 錄出
// #el-id-7470-1454），那個 id 本來就是 Element UI 自動產生、重新渲染就會換的東西，
// 死守它一樣會壞，與其死守不如整個忽略、改用這裡同一套判斷。
//
// 2026-09-10 實測踩過的 bug（tests/資產管理/IP資產使用者功能/編輯資料/
// IP配發申請許可新增資料.spec.ts）：原本要求「畫面上剛好只有一個對話框」才介入，
// 但這個 app 的多步驟精靈流程本身就是包在一個 role=dialog 的容器裡，「提醒」確認彈窗
// 又疊在它上面，同時會有 2 個（甚至更多層）對話框，「剛好只有一個」這個條件太嚴格、
// 永遠不成立，整個保護機制形同虛設。改成**逐一嘗試每個對話框**（從最後一個，也就是
// DOM 裡最後插入、通常是最上層/最新開的那個開始），只要在其中一個對話框裡能唯一
// 定位到按鈕，就用那個；每個對話框都試過還是不行，才照原本行為走，不悄悄吞掉錯誤。
//
// 2026-09-11 實測踩過的另一個 bug（tests/資產管理/資產盤點/資產盤點建立.spec.ts，
// 「關閉此對話框」按鈕）：下面這段判斷「現在有幾個符合」是**單次快照**，沒有重試——
// 點「確認刪除」之後，裡層的確認彈窗要淡出、外層的對話框留著，這兩層對話框短暫疊在
// 一起的那零點幾秒內，剛好各自都有一顆叫「關閉此對話框」的按鈕，快照抓到「count = 2」，
// 誤判成撞名，改去對話框範圍裡找，反而更容易找錯、卡在一個正在被移除、永遠不會變成
// 可互動的元素上——原生 `.click()` 本身撐得過這種短暫過渡（實測只需要約 445ms 就自己
// 解決），問題出在這段自訂邏輯的判斷「沒耐性」。
//
// 跟使用者討論定案：不要用「認得特定按鈕文字」的方式個別處理（那樣每種按鈕名稱都要
// 各自補一次），改成**通用的「等對話框數量穩定下來再判斷」**——連續兩次間隔 100ms
// 的快照數字一樣，才代表沒有對話框正在消失/出現、可以放心判斷；不管點的是哪一顆按鈕、
// 哪個對話框的過渡瞬間，都套用同一套防護，不用每個按鈕名稱各自列一次。
//
// 2026-09-18 實測發現這個「數量穩定」訊號本身可以被悄悄污染（tests/資產管理/
// IP資產使用者功能/編輯資料/IP回收申請許可編輯資料.spec.ts、02_資產負責人變更核可
// 編輯資料.spec.ts）：挖前端 bundle 證實這個 App 至少有一種畫面（送出成功後的收據
// 對話框）本來就會同時渲染兩份同名 role=dialog——一份是使用者真正看到、互動的，
// 另一份是專門給「下載 PDF」「寄送email」用 html2canvas 截圖轉檔的隱藏複本（CSS 是
// opacity:0 + pointer-events:none + display:block!important——用 opacity 而不是
// display:none 藏起來，是因為 html2canvas 沒辦法對 display:none 的元素截圖，只能
// 保留版面、視覺上藏起來）。這份複本從對話框一出現就存在、永遠不會消失，所以拿「原始
// 數量」判斷穩不穩定完全沒有意義——數量從頭到尾都「穩定」卡在 2，偵測不到任何真正
// 的轉場，這個函式的核心假設「連續兩次一樣＝沒有東西正在消失/出現」因此被繞過。
// 修法：算數量、挑候選對話框時都只看 pointer-events !== 'none' 的（見下面
// isInteractiveDialog／countInteractiveDialogs），把這種「刻意隱藏、本來就不該被
// 互動」的複本直接排除，讓「數量穩定」重新只反映真正會被使用者看到/點擊的對話框。
//
// 2026-09-22 實測踩過的 bug（tests/資產管理/08_資產盤點/01_資產盤點建立.spec.ts，
// 「關閉此對話框」後下一行點「通知設定」）：呼叫端先 count() 再逐一呼叫這裡，對話框
// 剛好在淡出（約 445ms）——count() 時還在、輪到 evaluate() 時已經被移除。Locator.evaluate
// 會自動等元素出現，而且沒有預設逾時，於是一路等到整個測試逾時（trace 裡看到的是一個
// 永遠不結束的 waitForSelector "role=dialog >> nth=0"），畫面上什麼對話框都沒有卻卡死。
// 修法：evaluate 加短逾時；讀不到就代表這個對話框已經消失，當成「不可互動」——計數時
// 不算它、挑候選時跳過它。（原本讀不到回傳 'auto' 會被當成可互動，也不對。）
const DIALOG_STYLE_READ_TIMEOUT_MS = 1000;
async function isInteractiveDialog(dialog: Locator): Promise<boolean> {
  const pointerEvents = await dialog
    .evaluate((el) => window.getComputedStyle(el).pointerEvents, undefined, { timeout: DIALOG_STYLE_READ_TIMEOUT_MS })
    .catch(() => 'none');
  return pointerEvents !== 'none';
}

async function countInteractiveDialogs(page: Page): Promise<number> {
  const dialogs = page.getByRole('dialog');
  const total = await dialogs.count().catch(() => 0);
  let interactive = 0;
  for (let i = 0; i < total; i++) {
    if (await isInteractiveDialog(dialogs.nth(i))) interactive++;
  }
  return interactive;
}

// 2026-09-18 實測確認的另一個坑（tests/資產管理/03_IP資產使用者功能/編輯資料/
// IP回收申請許可編輯資料.spec.ts，「退回」成功之後）：用 document.elementFromPoint
// 在畫面四個角落實測證實，有些收據/通知對話框關閉後，Element Plus 用來置中卡片的
// 外層容器（.el-overlay-dialog，role=dialog）沒有被清乾淨——它自己雖然設定了
// modal:false（背景理論上不該被擋），但這個外層容器整個視窗範圍的 pointer-events
// 卻留在 auto，變成一塊看不見、覆蓋全螢幕的遮罩，把畫面上所有其他按鈕的點擊都吃掉，
// 直到有人點它一下（讓它被移除）才會恢復正常。正常對話框卡片絕對不會蓋到畫面角落
// （卡片置中、有留白），只有這種鋪滿全螢幕的殘留容器才會蓋到角落，用這個特徵可以
// 跟「使用者真的需要互動的正常 modal」區分開——正常 modal 角落雖然也會被遮罩蓋到，
// 但裡面一定找得到有實際大小的 .el-dialog／按鈕内容；這種殘留容器裡面完全是空的。
// 錄製腳本原本的 workaround 是手動加一行 getByRole('dialog', {name:/.../}).first()
// .click()，但這個 workaround 很脆弱——正式環境裡如果同時有多筆申請在處理，
// regex 會撈到好幾個不同單號的對話框，.first() 變成一個會隨時間變動的目標
// （2026-09-18 實測：一下抓到 R...00002 的對話框、detached 之後又抓到 R...00001）。
// 改成通用機制：任何一顆按鈕真正要被點之前，先檢查畫面角落有沒有被這種「覆蓋全螢幕、
// 但裡面沒有真正可互動內容」的殘留 role=dialog 擋住，有的話先點掉它，不用測試腳本
// 自己知道要點哪個單號的對話框。注意：只套用在「要點的目標本身不是 dialog」的情況
// （見下面呼叫端），避免自己把腳本明確要點的那個 dialog 元素本身清掉、變成在等一個
// 已經不存在的元素。
async function dismissStuckFullscreenDialogOverlay(page: Page): Promise<boolean> {
  const dismissed = await page.evaluate(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const corners: [number, number][] = [
      [5, 5],
      [w - 5, 5],
      [5, h - 5],
      [w - 5, h - 5],
    ];
    for (const [x, y] of corners) {
      const el = document.elementFromPoint(x, y);
      const dialogEl = el ? (el.closest('[role="dialog"]') as HTMLElement | null) : null;
      if (!dialogEl) continue;
      const rect = dialogEl.getBoundingClientRect();
      const coversViewport = rect.width >= w * 0.9 && rect.height >= h * 0.9;
      if (!coversViewport) continue;
      // 2026-11-03：殘留容器裡可能還裝著收據的隱藏複本（PdfDownload，pointer-events:none、
      // 有實際大小），以前會被當成「有內容」而不清，整頁點擊被吃掉（F06 畫面版第二輪實測）。
      // 跟上面 isInteractiveDialog 一樣，pointer-events:none 的（含祖先）不算內容
      const interactive = (node: Element) => {
        for (let n: Element | null = node; n && n !== dialogEl.parentElement; n = n.parentElement) {
          if (getComputedStyle(n).pointerEvents === 'none') return false;
        }
        return true;
      };
      const hasVisibleContent = Array.from(dialogEl.querySelectorAll('.el-dialog, button, [role="button"]'))
        .some((child) => {
          const r = (child as HTMLElement).getBoundingClientRect();
          return r.width > 0 && r.height > 0 && interactive(child);
        });
      if (hasVisibleContent) continue;
      dialogEl.click();
      return true;
    }
    return false;
  }).catch(() => false);
  if (dismissed) await page.waitForTimeout(200);
  return dismissed;
}

async function waitForDialogCountStable(page: Page): Promise<void> {
  const POLL_MS = 100;
  const STABLE_CHECKS_NEEDED = 2;
  const deadline = Date.now() + 3000;
  let lastCount = await countInteractiveDialogs(page);
  let stableStreak = 1;
  while (Date.now() < deadline && stableStreak < STABLE_CHECKS_NEEDED) {
    await page.waitForTimeout(POLL_MS);
    const count = await countInteractiveDialogs(page);
    if (count === lastCount) {
      stableStreak++;
    } else {
      stableStreak = 1;
      lastCount = count;
    }
  }
}

// 2026-09-16 實測踩過的後續 bug（同一支腳本、同一顆「關閉此對話框」）：上面的
// waitForDialogCountStable 只能偵測「數量正在變動」，但「確認刪除」這種彈窗淡出
// 時，DOM 節點在整個約 445ms 的淡出動畫期間都還在，數量從頭到尾穩穩停在 2，
// 根本不會觸發「不穩定」，於是直接照 DOM 順序挑到 dialogs.nth(dialogCount-1)——
// 也就是那個正在淡出、即將被整個移除的「確認刪除」彈窗，而不是真正要關的外層
// 「無法確認原因管理」對話框。等淡出動畫結束、節點真的被移除，scoped 這個
// locator 指向的索引就再也找不到任何元素，click() 會傻傻等一個永遠不會出現的
// 元素，卡到整個測試的預設逾時（300000ms）才结束，肉眼看起來就是「卡住不動」。
// 修法：幫每個候選對話框的點擊加上短逾時（3000ms，比實測的 445ms 淡出時間寬裕
// 很多），點不到就當這個候選失效、換下一個候選（通常下一個就是真正還留著的外層
// 對話框），而不是把整個測試的逾時都賭在第一個猜測上。
function applyButtonDialogFallback(
  page: Page,
  loc: Locator,
  options: Record<string, unknown> | undefined,
  setLastClicked: (l: Locator) => void
): Locator {
  const origClick = loc.click.bind(loc);
  loc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
    await dismissStuckFullscreenDialogOverlay(page);
    await waitForDialogCountStable(page);
    const count = await loc.count().catch(() => -1);
    if (count !== 1) {
      const dialogs = page.getByRole('dialog');
      const dialogCount = await dialogs.count().catch(() => 0);
      for (let i = dialogCount - 1; i >= 0; i--) {
        const candidate = dialogs.nth(i);
        // 見 waitForDialogCountStable 上方 2026-09-18 的說明：pointer-events:none
        // 的對話框是刻意隱藏、本來就不該被互動的複本（例如 PDF/email 截圖用途），
        // 就算它剛好也有同名按鈕也不該被選中，跳過換下一個候選。
        if (!(await isInteractiveDialog(candidate))) continue;
        const scoped = candidate.getByRole('button', options as Parameters<Locator['getByRole']>[1]);
        const scopedCount = await scoped.count().catch(() => 0);
        if (scopedCount === 1) {
          setLastClicked(scoped);
          try {
            await scoped.click({ timeout: 3000, ...clickOptions });
            return;
          } catch {
            continue;
          }
        }
      }
    }
    setLastClicked(loc);
    return await origClick(clickOptions);
  }) as Locator['click'];
  return loc;
}

function wrapDynamicIdLocator(
  page: Page,
  loc: Locator,
  selectorForLog: string,
  getLastClicked: () => Locator | null,
  setLastClicked: (l: Locator) => void
): Locator {
  const findTargetInput = async (): Promise<Locator | null> => {
    const lastClicked = getLastClicked();
    if (lastClicked) {
      try {
        const inContainer = lastClicked.locator('input, textarea').first();
        if (await inContainer.count() > 0 && await inContainer.isVisible()) {
          return inContainer;
        }
        const parentFormInput = lastClicked
          .locator('xpath=ancestor-or-self::*[contains(@class, "el-form-item") or contains(@class, "el-select") or contains(@class, "el-input")]//input')
          .first();
        if (await parentFormInput.count() > 0 && await parentFormInput.isVisible()) {
          return parentFormInput;
        }
      } catch {}
    }

    const candidates = [
      'input:focus',
      'textarea:focus',
      ':focus input',
      '.el-select:has(.is-focus) input',
      '.el-select.is-focus input',
      '.el-select:has(.is-reverse) input',
      '.is-focus input',
      '.el-input__inner:focus',
      'input.el-input__inner:visible',
      '.el-select input:visible',
      'input[id^="el-id-"]:visible',
    ];

    for (const sel of candidates) {
      try {
        const candidate = page.locator(sel).first();
        if (await candidate.count() > 0 && await candidate.isVisible()) {
          return candidate;
        }
      } catch {}
    }

    return null;
  };

  const forwardedMethods: (keyof Locator)[] = ['fill', 'press', 'type', 'focus', 'blur', 'clear'];
  for (const method of forwardedMethods) {
    (loc as unknown as Record<string, unknown>)[method] = async (...args: unknown[]) => {
      try {
        const target = await findTargetInput();
        if (target) {
          console.log(`[動態 ID 轉發] 成功將「${selectorForLog}.${String(method)}」轉發至真實輸入框`);
          await target.click({ force: true }).catch(() => {});
          const res = await (target[method] as (...a: unknown[]) => Promise<unknown>)(...args);
          await page.waitForTimeout(300);
          return res;
        }
      } catch (err) {
        console.warn(`[動態 ID 轉發] 轉發至目標輸入框時發生例外:`, err);
      }

      if (method === 'fill' || method === 'type') {
        const text = String(args[0] ?? '');
        if (text) {
          console.log(`[動態 ID 轉發] 兜底以鍵盤輸入「${text}」`);
          await page.keyboard.insertText(text);
          await page.waitForTimeout(300);
          return;
        }
      }

      console.warn(`[動態 ID 轉發] 找不到目標輸入框，略過「${selectorForLog}.${String(method)}()」。`);
    };
  }

  loc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
    try {
      const target = await findTargetInput();
      if (target) {
        return await target.click({ force: true, ...clickOptions });
      }
      return await loc.click({ timeout: 1000, ...clickOptions });
    } catch {
      console.warn(`[動態 ID 轉發] 略過無效點擊「${selectorForLog}.click()」。`);
    }
  }) as Locator['click'];

  // 2026-09-10 實測案例（tests/test-19.spec.ts）：codegen 遇到按鈕撞名（例如對話框
  // 跟背景頁面都有一顆「退回」）時，常常退而求其次寫出 page.locator('#el-id-XXX')
  // .getByRole('button', {name}) 這種形式，想藉由當下畫面結構「湊巧」唯一鎖定該
  // 按鈕——但上面 forwardedMethods 那段轉發邏輯是為表單輸入框設計的，沒有攔截
  // .getByRole()，這條鏈完全沒被轉發邏輯接住，那個 id 一變就直接壞掉。這裡專門
  // 攔截「動態 id 後面接 .getByRole('button', {name})」這個組合：整個忽略掉不可信任
  // 的 #el-id-XXX，改用 applyButtonDialogFallback 同一套自動偵測（撞名時找開著的
  // 對話框）——目標（按鈕的 role+name）沒有變，只是換一個更可靠的方式去定位它。
  const originalLocGetByRole = loc.getByRole.bind(loc);
  (loc as unknown as { getByRole: Locator['getByRole'] }).getByRole = ((
    role: string,
    roleOptions?: Record<string, unknown>
  ) => {
    if (role === 'button' && typeof roleOptions?.name !== 'undefined') {
      return applyButtonDialogFallback(
        page,
        page.getByRole('button', roleOptions as Parameters<Page['getByRole']>[1]),
        roleOptions,
        setLastClicked
      );
    }
    return originalLocGetByRole(role as Parameters<Locator['getByRole']>[0], roleOptions);
  }) as Locator['getByRole'];

  const chainMethods = ['nth', 'first', 'last', 'filter', 'and', 'or'] as const;
  for (const method of chainMethods) {
    const originalChainMethod = (loc[method] as (...args: unknown[]) => Locator).bind(loc);
    (loc as unknown as Record<string, unknown>)[method] = (...args: unknown[]) =>
      wrapDynamicIdLocator(page, originalChainMethod(...args), selectorForLog, getLastClicked, setLastClicked);
  }

  return loc;
}

// 2026-09-09 實測發現：這個受測系統的圖示按鈕（Element UI）沒有可見文字，只能靠
// tooltip 提供 accessible description，但 aria-describedby 這個屬性是「跟著滑鼠目前
// 在不在按鈕上」即時同步的——滑鼠一離開就會被拔掉，不是「hover 過一次就永久留著」。
// 這代表沒辦法在背景預先把整批按鈕「warm 好」供之後使用，只能在真正要點擊的當下，
// 對候選按鈕逐一 hover、當場比對 tooltip 文字，才抓得到正確結果。
//
// 在某一列（<tr>）裡面，依 tooltip 文字找出對應的按鈕；找不到回傳 null，不拋錯，
// 讓呼叫端自己決定找不到要怎麼處理。呼叫前提是 row 已經被 scope 到只剩一列——這樣
// 「同一個 tooltip 文字在畫面上到處都是」的撞名問題，靠 row 那一層 scope 解決；這支
// 函式只負責解決「這一列裡兩三顆按鈕要選哪一顆」，兩個問題分開處理。
async function findButtonInRowByTooltip(row: Locator, description: string): Promise<Locator | null> {
  const page = row.page();
  const buttons = row.locator('button');
  const count = await buttons.count();
  for (let i = 0; i < count; i++) {
    const btn = buttons.nth(i);
    await btn.hover();
    const describedbyId = await btn.getAttribute('aria-describedby');
    if (!describedbyId) continue;
    const tipText = (await page.locator(`#${describedbyId}`).innerText().catch(() => '')).trim();
    if (tipText === description) {
      return btn;
    }
  }
  return null;
}

// 把「row.getByRole('button', { description })」這個寫法接上 findButtonInRowByTooltip，
// 取代原生、不可靠的 aria-describedby 比對。刻意只在呼叫端已經自己 scope 到 row 之後才
// 生效（見下面 page.getByRole 攔截 role === 'row' 時才呼叫這支）——不猜「是哪一列」，
// 沒有 scope 就完全不介入、維持原本行為，該撞名/該卡住就照舊，不悄悄吞掉。
// 測試腳本裡看起來是完全正常的 Playwright 語法，不需要呼叫任何自訂函式：
//   await page.getByRole('row', { name: /A20260909-/ })
//     .getByRole('button', { description: '編輯', exact: true })
//     .click();
function wrapRowLocatorForDescription(rowLoc: Locator): Locator {
  const originalGetByRole = rowLoc.getByRole.bind(rowLoc);
  (rowLoc as unknown as { getByRole: Locator['getByRole'] }).getByRole = ((
    role: string,
    options?: Record<string, unknown>
  ) => {
    const btnLoc = originalGetByRole(role as Parameters<Locator['getByRole']>[0], options);
    const description = typeof options?.description === 'string' ? options.description : undefined;

    if (role === 'button' && description) {
      const origBtnClick = btnLoc.click.bind(btnLoc);
      btnLoc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
        // Playwright 原生的 .click() 會自動輪詢重試等到元素出現，我們這裡自己接管了
        // 比對邏輯，就要自己補回同等的重試——不然表格資料還沒渲染完的那一瞬間查一次、
        // 抓到 0 顆按鈕，就會直接放棄改用會卡住逾時的原生比對（2026-09-09 實測踩過）。
        const deadline = Date.now() + 15000;
        let btn: Locator | null = null;
        while (Date.now() < deadline) {
          btn = await findButtonInRowByTooltip(rowLoc, description);
          if (btn) break;
          await rowLoc.page().waitForTimeout(200);
        }
        if (btn) {
          await btn.click(clickOptions);
          return;
        }
        // 重試逾時還是找不到，就照原本行為走，讓它正常失敗，不悄悄吞掉
        return await origBtnClick(clickOptions);
      }) as Locator['click'];
    }

    return btnLoc;
  }) as Locator['getByRole'];

  return rowLoc;
}

function wrapDynamicIdAndElementUIFixes(page: Page): void {
  let lastClickedLocator: Locator | null = null;

  const originalLocator = page.locator.bind(page);
  page.locator = ((selector: string, options?: Parameters<Page['locator']>[1]) => {
    let targetSelector = selector;
    // 將 Element UI 隨機變動的表格前綴（.el-table_2_column_15）轉為穩定的欄位定位（[class*="column_15"]）
    // 既能鎖定正確的欄位（不按到隔壁欄），又不受表格實例編號變更影響！
    if (typeof targetSelector === 'string' && targetSelector.includes('el-table_')) {
      targetSelector = targetSelector.replace(/\.el-table_\d+_(column_\d+)/g, '[class*="$1"]');
    }
    const loc = originalLocator(targetSelector, options);

    const origClick = loc.click.bind(loc);
    loc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
      lastClickedLocator = loc;
      return await origClick(clickOptions);
    }) as Locator['click'];

    if (typeof targetSelector === 'string' && EL_DYNAMIC_ID_PATTERN.test(targetSelector.trim())) {
      return wrapDynamicIdLocator(page, loc, targetSelector.trim(), () => lastClickedLocator, (l) => { lastClickedLocator = l; });
    }
    return loc;
  }) as Page['locator'];

  function wrapStabilityLocator(
    targetLoc: Locator,
    isCloseTag: boolean,
    isTabSwitch: boolean,
    isSearchPanelAction: boolean
  ): Locator {
    const origClick = targetLoc.click.bind(targetLoc);
    targetLoc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
      lastClickedLocator = targetLoc;

      if (isSearchPanelAction) {
        await page.waitForTimeout(300);
      }

      const opts = isSearchPanelAction ? { force: true, ...clickOptions } : clickOptions;
      const res = await origClick(opts);

      if (isCloseTag || isTabSwitch) {
        // 1. 等待 Element UI 表格載入遮罩消失（若有觸發後端 API 重新載入）
        try {
          await page.locator('.el-loading-mask:visible').waitFor({ state: 'hidden', timeout: 3000 });
        } catch {}
        // 2. 給予充足時間讓標籤淡出、Vue 虛擬 DOM 完全銷毀舊資料並重新掛載新資料
        await page.waitForTimeout(600);
      }

      return res;
    }) as Locator['click'];

    // 鏈式方法遞迴包裝（確保 .nth(1)、.first()、.last() 都能完整繼承上述等待與點擊防護）
    const chainMethods = ['first', 'last', 'nth', 'filter'] as const;
    for (const method of chainMethods) {
      const originalChainMethod = (targetLoc[method] as (...args: unknown[]) => Locator).bind(targetLoc);
      (targetLoc as unknown as Record<string, unknown>)[method] = (...args: unknown[]) =>
        wrapStabilityLocator(
          originalChainMethod(...args),
          isCloseTag,
          isTabSwitch,
          isSearchPanelAction
        );
    }

    return targetLoc;
  }

  const originalGetByRole = page.getByRole.bind(page);
  page.getByRole = ((role: string, options?: Record<string, unknown>) => {
    const loc = originalGetByRole(role, options);

    const nameStr = typeof options?.name === 'string'
      ? options.name
      : options?.name instanceof RegExp
        ? options.name.source
        : '';

    const isCloseTag = role === 'button' && nameStr.includes('關閉此標籤');
    const isTabSwitch = role === 'tab';
    // 2026-09-10 實測踩過的 bug（tests/test-17.spec.ts）：原本用 .includes('確認') 判斷，
    // 結果「確認核可」「確認配發」「確認送出」「確認回收」這種複合名稱的按鈕也被誤判成
    // 搜尋面板的「確認」按鈕，套用了不該套用的 force: true 強制點擊——force 會跳過
    // Playwright 正常的可視/可互動性檢查，如果當下那顆「確認核可」按鈕其實還沒真的
    // 準備好（例如畫面還在轉場），強制點擊會「點了但沒真的觸發」，導致後續步驟一路
    // 等不到下一個畫面出現、卡到逾時，卻沒有任何錯誤訊息（because force-click 本身
    // 不會報錯）。改成精準比對完整字串，只有真的剛好等於「確認」或「清除」才算，
    // 不會誤傷這些名稱裡剛好包含「確認」兩個字、但語意上完全不同的其他按鈕。
    const isSearchPanelAction = role === 'button' && (nameStr === '確認' || nameStr === '清除');

    if (isCloseTag || isTabSwitch || isSearchPanelAction) {
      return wrapStabilityLocator(loc, isCloseTag, isTabSwitch, isSearchPanelAction);
    }

    // 按鈕撞名時自動改用對話框 scope——邏輯共用 applyButtonDialogFallback，
    // 見該函式定義處的說明。
    if (role === 'button' && nameStr) {
      return applyButtonDialogFallback(page, loc, options, (l) => { lastClickedLocator = l; });
    }

    const origClick = loc.click.bind(loc);
    loc.click = (async (clickOptions?: Parameters<Locator['click']>[0]) => {
      // role 本身就是 'dialog' 時不能先跑這個檢查——腳本很可能就是明確要點畫面上
      // 那個殘留的 dialog 元素（見 dismissStuckFullscreenDialogOverlay 的說明），
      // 先把它清掉的話，原本要點的目標就直接消失，變成在等一個永遠不會出現的元素。
      if (role !== 'dialog') {
        await dismissStuckFullscreenDialogOverlay(page);
      }
      lastClickedLocator = loc;
      return await origClick(clickOptions);
    }) as Locator['click'];

    // row 是測試腳本自己明確 scope 出來的（例如 page.getByRole('row', { name: /.../ })），
    // 不是猜出來的——在這個已知安全的範圍上，讓底下再接 .getByRole('button', { description })
    // 自動改用可靠的 hover 比對，取代原生會撞名/卡住逾時的 aria-describedby 比對。
    if (role === 'row') {
      return wrapRowLocatorForDescription(loc);
    }

    return loc;
  }) as Page['getByRole'];
}

// 2026-11-20 使用者：看畫面（--headed）時，測試還在用 API 準備資料就不要把瀏覽器叫出來（會以為卡住）。
// 開頭先把視窗縮到工作列；第一個畫面動作（page.goto、或 locator 的點擊／輸入…）才還原。
// _api/*/_lib.ts 的 Api.as 導頁帶 qaPrep: true，不算畫面動作。CDP 只有 Chromium 有，失敗就照舊顯示。
// 開頁的唯一入口（12-24）：前端選單權限讀完後，不是畫出主內容，就是把網址換成 #/404（9 個模組量過，兩者只會有一個）。
// 到 404＝這台受測系統沒有這頁（版本或帳號權限不同），不是失敗：標略過並寫原因，不讓後面每一步等到逾時。
// 等不到兩者（整頁看板沒有主內容）就照原本往下走。
function skipWhenPageMissing(page: Page, testInfo: TestInfo) {
  // 測試常先掛「等某支 API」再開頁：略過時那個等待沒人收，Playwright 會把它當成錯誤、略過變失敗。先接住；有 await 的照樣拿到錯誤
  const waitForResponse = page.waitForResponse.bind(page);
  page.waitForResponse = ((...a: Parameters<Page['waitForResponse']>) => { const p = waitForResponse(...a); p.catch(() => {}); return p; }) as Page['waitForResponse'];
  const goto = page.goto.bind(page);
  page.goto = (async (url: string, opts?: any) => {
    const r = await goto(url, opts);
    if (/\/[\w-]+\/#\/\w/.test(url)) {
      await page.waitForFunction(() => /#\/404$/.test(location.href) || !!document.querySelector('.mainContent'), null, { timeout: 8_000 }).catch(() => {});
      testInfo.skip(/#\/404$/.test(page.url()), `這台受測系統沒有這頁：${url}`);
    }
    return r;
  }) as Page['goto'];
}

const revealers = new WeakMap<Page, () => Promise<void>>();
let locatorPatched = false;
async function hideUntilUiStep(page: Page) {
  let shown = false;
  let win: { cdp: any; windowId: number } | null = null;
  try {
    const cdp = await page.context().newCDPSession(page);
    const { windowId } = await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
    win = { cdp, windowId };
  } catch { return; }
  const reveal = async () => {
    if (shown) return;
    shown = true;
    await win!.cdp.send('Browser.setWindowBounds', { windowId: win!.windowId, bounds: { windowState: 'normal' } }).catch(() => {});
  };
  revealers.set(page, reveal);
  const goto = page.goto.bind(page);
  page.goto = (async (url: string, opts: any = {}) => {
    const { qaPrep, ...rest } = opts || {};
    if (!qaPrep) await reveal();
    return goto(url, rest);
  }) as Page['goto'];
  if (!locatorPatched) {
    locatorPatched = true;
    const proto = Object.getPrototypeOf(page.locator('body'));
    for (const m of ['click', 'dblclick', 'fill', 'type', 'pressSequentially', 'press', 'check', 'uncheck', 'setChecked', 'selectOption', 'hover', 'setInputFiles', 'dragTo', 'tap']) {
      const orig = proto[m];
      if (typeof orig !== 'function') continue;
      proto[m] = async function (this: Locator, ...args: unknown[]) {
        await revealers.get(this.page())?.();
        return orig.apply(this, args);
      };
    }
  }
}

export const test = base.extend<TestOptions>({
  username: ['', { option: true }],
  password: ['', { option: true }],

  // 錄製腳本常常直接寫 setInputFiles('test.xlsx') 這種相對路徑，是相對「執行當下
  // 的工作目錄」解析的，不是相對腳本檔案自己的位置。單獨跑一支腳本時，
  // test-runner（server.mjs）會把工作目錄設成那支腳本所在的資料夾，相對路徑剛好
  // 對得起來；但一次選了跨模組（不同資料夾）的多支腳本一起跑，找不到「共同資料夾」，
  // 工作目錄只能退回專案根目錄，原本「腳本自己資料夾底下」的附件就會找不到
  // （ENOENT: no such file or directory）——這是這個問題真正的根因。
  //
  // 這裡用一個 auto-fixture，在每支測試開始前把工作目錄動態切到「這支測試自己
  // 檔案所在的資料夾」。server.mjs 固定用 --workers=1（見那邊的 run 邏輯），同一時間
  // 永遠只有一支測試在跑，process.chdir() 不會有並發衝突。這樣不管單獨跑、還是
  // 跟別的模組一起跑，每支測試永遠在「自己的資料夾」裡找相對路徑的附件——不用碰
  // 任何錄製腳本，之後重新錄製也不會被覆蓋掉、問題不會再發生。
  autoChdirToTestFile: [async ({}, use, testInfo) => {
    const testDir = path.dirname(testInfo.file);
    process.chdir(testDir);
    await use();
  }, { auto: true }],

  // 2026-11-11：會寫資料的測試（_api／_flow 資料夾）一定要經 scripts/jobs/run_locked.mjs 或 run_round.ps1 拿環境鎖再跑，
  // 兩者都會設 QA_ENV_LOCK。沒設就直接失敗：共用同一個 admin 帳號、同一台 .89，沒拿鎖平行寫會互相干擾（CLAUDE.md、D14）。
  requireLockForWrites: [async ({}, use, testInfo) => {
    if (/[\\/]_(api|flow)[\\/]/.test(testInfo.file) && !process.env.QA_ENV_LOCK) {
      throw new Error('寫資料的測試要拿環境鎖再跑：node scripts/jobs/run_locked.mjs --scope=<模組代碼> --purpose="…" -- npx playwright test <路徑> --workers=1');
    }
    await use();
  }, { auto: true }],

  // 2026-11-04 使用者要求：失敗時留 HAR（network.har，跟 trace 同一個資料夾），可以直接交給後端開發。
  // 只錄 API（網址有 api/），不錄 JS／圖片，檔案才不會太大；跟 trace 一樣 retain-on-failure，通過就刪。
  // context 依賴 contextOptions，所以這裡的收尾在 context 關閉（HAR 寫完檔）之後才跑。
  contextOptions: async ({ contextOptions }, use, testInfo) => {
    const har = testInfo.outputPath('network.har');
    await use({ ...contextOptions, recordHar: { path: har, urlFilter: /api\//, content: 'embed' } });
    if (testInfo.status === testInfo.expectedStatus) fs.rmSync(har, { force: true });
  },

  page: async ({ page, baseURL, headless }, use, testInfo) => {
    hookInputFilesResolution(page);
    await liveView(page); // 辦公室「即時畫面」：有人在看才錄（scripts/lib/live_view.cjs）
    if (!headless) await hideUntilUiStep(page);
    skipWhenPageMissing(page, testInfo);
    // 這支測試期間受測系統回的 5xx（畫面自己打的、測試打的都算）→ 寫進報告給工單分類用（scripts/lib/known_failures.mjs）
    const serverErrors = new Set<string>();
    page.on('response', (r) => { if (r.status() >= 500) serverErrors.add(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
    // 2026-08-26 應使用者要求暫時整個停用「功能狀態地圖」記錄（state-map/*.json），
    // 先確保跑腳本的速度不受影響——已經做過一輪批次寫檔優化（見 state-map.cjs 的
    // 「批次寫檔（效能優化）」那段＋這支檔案下面的 getWorkingMap/markDirty/
    // flushAllModules），但使用者要的是這段時間乾脆完全不記，效能問題留到之後
    // 再回頭處理，不要卡在半路的優化上。要復原只要把下面兩行取消註解即可，其餘
    // state-map.cjs／teardown 那段 flushAllModules() 呼叫不用動。
    // await page.addInitScript(CLICK_CAPTURE_INIT_SCRIPT);
    // await attachStateMapRecorder(page, path.basename(testInfo.file));
    // 點擊覆蓋率：設 CLICK_COVERAGE=<名字> 才記，沒設完全不掛（tests/click-coverage.cjs）
    await attachClickCoverage(page, paths.rel(testInfo.file));
    wrapChartClicksAsBestEffort(page);
    wrapDynamicIdAndElementUIFixes(page);
    // 篩選框探查：旁觀任何一支腳本「怎麼打開篩選框/彈窗、填了哪些欄位、打了哪支 API」，
    // 給爬蟲歸納通用規則、也給深層業務畫面拍快照用（細節見 tests/filter-discovery.cjs）。
    // 2026-10-01 應使用者要求改成預設開啟：不管跑哪個模組、新錄的還是舊的、單支還是
    // 整批 organize 流程，只要有腳本在跑就順便記，不用每次記得加環境變數——真正要
    // 停用（例如效能敏感的場合）才設 FILTER_DISCOVERY=0。純旁觀、只讀 DOM/網路事件，
    // 不影響原本的點擊/斷言行為，失敗一律吞掉，不會把正常測試弄壞。
    if (process.env.FILTER_DISCOVERY !== '0') {
      await attachFilterDiscovery(page, testInfo);
    }

    const apiMonitorState: ApiMonitorState = { sessionExpired: false, errors: [], mismatches: [], pending: [] };
    let inFlightRequests = 0;
    if (API_MONITOR_ENABLED) {
      page.on('request', (req) => {
        const type = req.resourceType();
        if (type === 'fetch' || type === 'xhr') {
          inFlightRequests++;
        }
      });
      page.on('requestfinished', (req) => {
        const type = req.resourceType();
        if (type === 'fetch' || type === 'xhr') {
          inFlightRequests = Math.max(0, inFlightRequests - 1);
        }
      });
      page.on('requestfailed', (req) => {
        const type = req.resourceType();
        if (type === 'fetch' || type === 'xhr') {
          inFlightRequests = Math.max(0, inFlightRequests - 1);
        }
      });

      page.on('response', (response) => {
        const task = handleApiResponse(response, page, apiMonitorState).catch(() => {
          // 監控邏輯本身出錯（例如比對過程中頁面剛好被關閉）不該連帶弄壞測試本體，
          // 靜默吞掉即可——真正該讓測試失敗的錯誤已經記錄在 apiMonitorState 裡，
          // 會在下面 teardown 階段統一丟出。
        });
        apiMonitorState.pending.push(task);
      });
    }

    if (RECORDED_HOST && baseURL) {
      const targetOrigin = new URL(baseURL).origin;
      await page.route(`http://${RECORDED_HOST}/**`, async (route) => {
        const request = route.request();
        const newUrl = request.url().replace(`http://${RECORDED_HOST}`, targetOrigin);
        // 換頁（navigation）用真的 302 導向：不只換得了 Host 表頭，連網址列／page.url() 都會正確
        // 顯示新的環境，headed 模式下看畫面才不會誤以為還在打舊 IP。非換頁的 API/資源請求
        // 沒有網址列的問題，直接 continue({ url }) 換掉目的地即可，少一趟繞路。
        if (request.isNavigationRequest()) {
          await route.fulfill({ status: 302, headers: { location: newUrl } });
        } else {
          await route.continue({ url: newUrl });
        }
      });
    }

    if (REAL_USERNAME && REAL_PASSWORD) {
      await page.route('**/esmanageapi/auth/login/', async (route) => {
        const request = route.request();
        if (request.method() !== 'POST') return route.continue();
        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(request.postData() || '{}');
        } catch {
          return route.continue();
        }
        payload.username = REAL_USERNAME;
        payload.password = REAL_PASSWORD;
        await route.continue({ postData: JSON.stringify(payload) });
      });
    }

    await use(page);
    for (const e of serverErrors) testInfo.annotations.push({ type: '伺服器錯誤', description: e });

    // 這支測試已經跑完（不管成功或失敗）：state-map 這次測試累積的變更目前還只在
    // 這個 process 的記憶體裡（見上面 getWorkingMap/markDirty 的批次寫檔優化），在
    // 這裡統一 flush 一次真正落地寫檔。把「批次」的範圍鎖在「單支測試」內，即使
    // process 之後被強制中止（例如使用者在 Dashboard 按下中止），最多只會遺失
    // 這一支測試自己的地圖紀錄，不會波及前面已經跑完、已經 flush 過的測試。
    try { flushAllModules(); } catch {}

    // use(page) 之後，測試本體（不管成功或失敗）已經跑完，Playwright 內建的
    // page fixture 要等這支自訂 fixture 的 teardown 結束才會真的關閉 page，
    // 所以這裡仍可以安全存取 page。三段分開丟錯而不是合併成一個大訊息，
    // 是因為 Playwright 報表會把每個丟出的 Error 分開列出，分開看比較好讀。
    if (API_MONITOR_ENABLED) {
      // 關鍵優化：若測試本體剛結束時，最後一步操作（如點擊查詢/確認按鈕）剛送出 API 還在網路上傳輸，
      // 自動等待它回傳並給予充足時間比對，避免錄製腳本因為結尾沒有手動寫等待而被直接斷開。
      if (inFlightRequests > 0) {
        await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
      }
      await Promise.allSettled(apiMonitorState.pending);
      // 再給一小段緩衝確保最後一個 poll 比對已寫入結果
      await page.waitForTimeout(300);
      await Promise.allSettled(apiMonitorState.pending);

      if (apiMonitorState.sessionExpired) {
        throw new Error(
          '[API 監控] 偵測到 401（未授權）回應，可能是登入失敗或 Session 過期，本次執行結果不可信。',
        );
      }
      if (apiMonitorState.errors.length) {
        const summary = apiMonitorState.errors.map((e) => `  - [${e.status}] ${e.method} ${e.url}`).join('\n');
        throw new Error(`[API 監控] 偵測到 ${apiMonitorState.errors.length} 個 API 錯誤回應：\n${summary}`);
      }
      if (apiMonitorState.mismatches.length) {
        const summary = apiMonitorState.mismatches
          .map((m) => `  - 「${m.key}」預期畫面顯示 ${m.expected} 筆，實際 ${m.actual} 筆（${m.url}）`)
          .join('\n');
        throw new Error(`[API 監控] 偵測到 ${apiMonitorState.mismatches.length} 個筆數不一致：\n${summary}`);
      }
    }
  },
});

// SOFT_ASSERT=1：給「重置環境後資料筆數變了、要一次看完所有差異」用的開關。
// 錄製腳本拿到的 expect 就是這裡匯出的這一個（見 scripts/lib/alias-fixtures.cjs），所以
// 只要在這裡換成 soft 版本，85 支腳本一個字都不用改：斷言失敗不會中止，會繼續跑完，
// 最後一次列出全部「預期 / 實際」差異，不用修一個、重跑一次、再看到下一個。
// 注意：
//   - 只影響 expect() 斷言；click/fill 等操作逾時（例如找不到寫死的單號）照樣直接中止。
//   - 前一步失敗後繼續跑可能產生連鎖錯誤（頁面沒切過去，後面全錯），只適合重新定基準時用，
//     不要當日常回歸的預設值。沒設（或不是 '1'）時行為跟原本完全一樣。
//   - 上面 API 監控內部用的 expect.poll 刻意不走這個，維持原本的 try/catch 行為。
const exportedExpect = process.env.SOFT_ASSERT === '1' ? expect.configure({ soft: true }) : expect;

export { exportedExpect as expect };
