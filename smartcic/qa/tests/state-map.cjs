// 功能狀態地圖（State Map）— 給未來的模糊測試 AI 用的「這個系統目前長怎樣」的地圖。
// 目的：一般回歸腳本（tests/ 底下手動維護的 spec）每次正常執行時，「順便」把它實際點過的
// 按鈕／實際跳到的頁面記錄下來，讓地圖越跑越完整；模糊測試 AI 之後可以讀這份地圖，
// 優先去碰 covered_by 是空陣列（代表一般測試從來沒點過）的邊，不用花時間重新摸索
// 一般測試早就走過的路。
//
// 地圖以「App 區段」為單位各自存一份檔案（例如 fwaudit.json、assetsmanager.json），
// 不是以 Playwright 測試資料夾為單位——因為同一個 App 區段可能被好幾個不同資料夾的
// 腳本測到（例如 FW規則檢視 / FW規則檢視_新 / FW規則檢視_舊 測的其實是同一個
// http://.../fwaudit/ 區段），地圖應該反映「App 實際長怎樣」，不該因為測試檔案怎麼
// 分資料夾而被切成好幾份不相干的地圖。
//
// 這支檔案只管「地圖的讀寫與合併規則」，不管「什麼時候該記錄」——記錄時機（監聽點擊、
// 監聽換頁）由 tests/fixtures.ts 的 page fixture 負責，這裡保持單純好測試、好給
// 其他工具（例如未來的模糊測試 AI）共用讀取邏輯。
//
// 用 .cjs（CommonJS）不是 .mjs：tests/fixtures.ts 是被 Playwright 內建的 TS 載入器
// 轉譯成 CommonJS 執行的（不是原生 ESM），CJS 沒辦法 require 一支用 import.meta 的
// 純 ESM 檔案（會直接 SyntaxError）。改用 CJS＋__dirname 兩邊都能吃：CJS 檔案原生被
// require 沒問題，未來若真的要給 server.mjs（純 ESM）用，Node 也能直接 import 一支
// CJS 檔案，不會反過來出問題。

const fs = require('node:fs');
const path = require('node:path');

const { ROOT } = require('../scripts/lib/paths.cjs');
const STATE_MAP_DIR = path.join(ROOT, 'state-map');

const UNKNOWN_ZONE = 'UNKNOWN_ZONE';

// App 區段（模組）key：取網址 pathname 的第一段（例如 /fwaudit/#/xxx → 'fwaudit'）。
// 用這個而不是 Playwright 測試資料夾名稱，理由見檔案開頭註解。
function moduleKeyFromUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const seg = u.pathname.split('/').filter(Boolean)[0];
    return seg || 'root';
  } catch {
    return 'root';
  }
}

// 節點（頁面）身分：拿掉會變動、不代表「不同頁面」的部分（access_token 這類授權
// query、showMenu 這種純 UI 旗標），只留 origin + pathname + hash 路徑本身，
// 這樣同一個邏輯頁面不會因為每次帶的 token 不同就被地圖誤判成新節點。
function routeKeyFromUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const hashPath = (u.hash || '').replace(/^#/, '').split('?')[0];
    return `${u.origin}${u.pathname}${hashPath ? '#' + hashPath : ''}`;
  } catch {
    return rawUrl;
  }
}

function mapFilePath(moduleKey) {
  return path.join(STATE_MAP_DIR, `${moduleKey}.json`);
}

function emptyMap() {
  return {
    nodes: [{ id: UNKNOWN_ZONE, type: 'virtual', label: '未開拓區域' }],
    links: [],
  };
}

function loadMap(moduleKey) {
  const file = mapFilePath(moduleKey);
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.nodes || !parsed.links) return emptyMap();
    return parsed;
  } catch {
    return emptyMap();
  }
}

function mergeMaps(base, incoming) {
  const nodes = [...base.nodes];
  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const n of incoming.nodes) {
    if (!nodeIds.has(n.id)) { nodes.push(n); nodeIds.add(n.id); }
  }

  const links = [...base.links];
  for (const inLink of incoming.links) {
    const existing = links.find(
      (l) => l.source === inLink.source && l.selector === inLink.selector
    );
    if (!existing) {
      links.push(inLink);
      continue;
    }
    // 同一個 selector 已經記錄過：目標從 UNKNOWN_ZONE 換成真的目的地就更新，
    // 已經是真目的地的不要被後來的 UNKNOWN_ZONE 掃描結果蓋回去。
    if (existing.target === UNKNOWN_ZONE && inLink.target !== UNKNOWN_ZONE) {
      existing.target = inLink.target;
    }
    for (const tag of inLink.covered_by || []) {
      if (!existing.covered_by.includes(tag)) existing.covered_by.push(tag);
    }
  }

  return { nodes, links };
}

// 寫檔前一定要合併磁碟上最新的版本，不能直接覆寫記憶體裡舊的那份——同一個模組
// 資料夾可能有好幾個不同資料夾的腳本（例如 FW規則檢視 / FW規則檢視_新）同時對到
// 同一份 fwaudit.json，server.mjs 是「模組間平行、同模組內依序」執行，這些平行的
// 子行程各自是獨立 Node process，不共用記憶體，若不重新合併會把別的子行程剛存好
// 的發現蓋掉。
function saveMap(moduleKey, map) {
  fs.mkdirSync(STATE_MAP_DIR, { recursive: true });
  const file = mapFilePath(moduleKey);
  const latest = loadMap(moduleKey);
  const merged = mergeMaps(latest, map);
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(merged, null, 2), 'utf8');
  fs.renameSync(tmp, file);
  return merged;
}

// ---- 批次寫檔（效能優化）---------------------------------------------------------
// 原本每次換頁（debounce 500ms 後）都對整份地圖檔案做一次同步的「讀→合併→
// JSON.stringify→寫→rename」。SPA 的 hash 路由切換選單很多時候也會觸發
// framenavigated，換頁次數比想像中多；而 readFileSync/writeFileSync 是同步 I/O，
// 會整個卡住 Node 的 event loop，這段時間內 Playwright 跟瀏覽器的 CDP 通訊全部要
// 排隊——地圖檔案越大（例如 fwaudit.json 已經到 78KB+）、換頁次數越多，累積起來
// 是實測會拖慢整支測試執行的成本。2026-08-26 實測單支腳本因此跑到 3 分鐘以上。
//
// 優化成「記憶體先合併、真正落地寫檔延後到測試跑完才做一次」：同一個 moduleKey
// 在同一個 process（同一個模組資料夾的子行程，內含好幾支循序跑的測試）內，
// getWorkingMap() 只有第一次用到才真的讀一次磁碟，之後同 process 內都直接在
// 記憶體裡的同一份物件上疊加；flushModule() 才是真正落地寫檔的地方，而且落地前
// 依然會重新讀一次磁碟最新版本再合併（跟上面 saveMap 保護平行子行程的邏輯一致），
// 不會因為批次化就漏掉別的子行程同時寫入的發現。
//
// 呼叫端（tests/fixtures.ts）改成每支測試跑完（page fixture teardown）才呼叫一次
// flushAllModules()，把寫檔次數從「每次換頁」降到「最多每支測試一次」，且只有
// dirty（這支測試真的有新發現）才會真的寫檔。process.on('exit', ...) 是最後一道
// 保險，避免 process 正常結束前還有沒被消費到的 flush timer 沒機會執行——注意
// Windows 上 child.kill() 屬於強制終止，不保證觸發 Node 的 exit 事件，代表使用者
// 中途強制中止整個回歸時，最多只會遺失「當下正在跑的那一支」測試的地圖紀錄，
// 已經跑完、已經 flush 過的測試不受影響（跟中止本來就會遺失那支測試結果本身
// 是同一等級的風險，不是這次優化新引入的問題）。
const sessionMap = new Map(); // moduleKey -> { map, dirty }

function getWorkingMap(moduleKey) {
  let entry = sessionMap.get(moduleKey);
  if (!entry) {
    entry = { map: loadMap(moduleKey), dirty: false };
    sessionMap.set(moduleKey, entry);
  }
  return entry.map;
}

// 呼叫端在對 getWorkingMap() 回傳的物件做了 recordTraversal/seedClickablesAsUnknown
// 之類的原地修改之後，呼叫這個標記「這個 moduleKey 有新東西，下次 flush 別跳過」。
function markDirty(moduleKey) {
  const entry = sessionMap.get(moduleKey);
  if (entry) entry.dirty = true;
}

function flushModule(moduleKey) {
  const entry = sessionMap.get(moduleKey);
  if (!entry || !entry.dirty) return; // 沒有待寫的變更，省下這次讀寫
  const merged = saveMap(moduleKey, entry.map);
  entry.map = merged; // 之後同 process 內繼續在合併後的版本上疊加，不會用回舊的
  entry.dirty = false;
}

function flushAllModules() {
  for (const moduleKey of sessionMap.keys()) {
    try { flushModule(moduleKey); } catch { /* 落地失敗不影響測試本身 */ }
  }
}

// exit 事件只能做同步工作，flushModule 全程是同步 I/O，沒問題。
process.on('exit', () => {
  try { flushAllModules(); } catch {}
});

function ensureNode(map, routeKey) {
  if (!map.nodes.some((n) => n.id === routeKey)) {
    map.nodes.push({ id: routeKey, type: 'page', url: routeKey });
  }
  return routeKey;
}

// 掃描目前這一「層」（page 或某個 frame）畫面上有語意價值的可點擊元件，規則跟
// 手動建第一版地圖時用的過濾邏輯一致：只挑看得見、有文字的 a / button / role=button /
// role=link，忽略純視覺裝飾與空文字的圖示按鈕。
async function scanClickables(frameOrPage) {
  try {
    return await frameOrPage.evaluate(() => {
      const out = [];
      const seen = new Set();
      const els = document.querySelectorAll('a, button, [role="button"], [role="link"]');
      els.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
        if (!text) return;
        const tag = el.tagName.toLowerCase();
        const selector = `${tag}:has-text(${JSON.stringify(text.slice(0, 40))})`;
        if (seen.has(selector)) return; // 同頁同文字同標籤只留一個代表，避免地圖被灌爆
        seen.add(selector);
        out.push({ elementName: text.slice(0, 60), selector });
      });
      return out;
    });
  } catch {
    return [];
  }
}

// 把「目前這一層畫面上所有可點擊元件」灌進地圖，尚未點過的一律先指向 UNKNOWN_ZONE、
// covered_by 是空陣列——這代表「已知存在、但一般測試還沒真的點過」，模糊測試 AI
// 之後就是要挑這種邊優先去碰。
function seedClickablesAsUnknown(map, sourceRouteKey, clickables) {
  ensureNode(map, sourceRouteKey);
  for (const c of clickables) {
    const exists = map.links.some(
      (l) => l.source === sourceRouteKey && l.selector === c.selector
    );
    if (!exists) {
      map.links.push({
        source: sourceRouteKey,
        target: UNKNOWN_ZONE,
        action: 'click',
        element_name: c.elementName,
        selector: c.selector,
        covered_by: [],
      });
    }
  }
}

// 記錄一次「真的發生過」的點擊轉移：把對應那條邊（用 source+selector 比對）的目標
// 從 UNKNOWN_ZONE 換成真的到達頁面，並在 covered_by 加上這次跑的測試識別字串
// （例如 spec 檔名），讓地圖同時回答「這裡能點什麼」跟「哪支一般測試已經覆蓋過」。
function recordTraversal(map, { sourceRouteKey, targetRouteKey, elementName, selector, coverageTag }) {
  ensureNode(map, sourceRouteKey);
  ensureNode(map, targetRouteKey);

  let link = map.links.find((l) => l.source === sourceRouteKey && l.selector === selector);
  if (!link) {
    link = {
      source: sourceRouteKey,
      target: targetRouteKey,
      action: 'click',
      element_name: elementName || '(未知元件)',
      selector,
      covered_by: [],
    };
    map.links.push(link);
  } else {
    link.target = targetRouteKey;
  }
  if (coverageTag && !link.covered_by.includes(coverageTag)) link.covered_by.push(coverageTag);
}

module.exports = {
  STATE_MAP_DIR,
  UNKNOWN_ZONE,
  moduleKeyFromUrl,
  routeKeyFromUrl,
  mapFilePath,
  loadMap,
  saveMap,
  getWorkingMap,
  markDirty,
  flushAllModules,
  ensureNode,
  scanClickables,
  seedClickablesAsUnknown,
  recordTraversal,
};
