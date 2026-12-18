// explore.mjs 的範圍／鎖／結果文字判斷（11-27 契約丙：抽出來才測得到；explore.mjs 本身一 import 就會開瀏覽器）
// 都是純函式或可注入的小函式，不讀寫檔、不開子行程。

// 各模組首頁（/<模組>/#/）是空的入口頁
export const isHome = (p) => /^\/[^/]+\/#\/$/.test(p);

// --only 比對：/ 開頭的照結尾比（/confirm 不會連到 /confirmChart），其他照包含比；沒給 --only＝全部
export function makeOnlyHit(only) {
  const onlys = String(only || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  return (pg) => !onlys.length || onlys.some((o) => (o.startsWith('/') ? pg.toLowerCase().endsWith(o) : pg.toLowerCase().includes(o)));
}

// 灌種子會寫資料：先拿這個模組的環境鎖再灌（P8：以前 envAllows 直接灌，鎖要到點進去送出才拿）。
// noLock＝呼叫端已經拿了鎖；acquire() 回 token（拿不到回空）、release(token)、seed() 回灌種子結果
export async function seedWithLock({ noLock, acquire, release, seed }) {
  if (noLock) return { locked: true, result: await seed() };
  const token = await acquire();
  if (!token) return { locked: false, result: null };
  try {
    return { locked: true, result: await seed() };
  } finally {
    await release(token);
  }
}

// 新頁問題卡候選：沒有頁面物件的新頁，只看這次 --only 的範圍，模組首頁不算（11-27：探索 1 頁卻對 /gcb/#/ 開卡）
export function newPageCandidates(newPages, { pomPages, onlyHit }) {
  return (newPages || []).filter((p) => !pomPages.has(p) && !isHome(p) && onlyHit(p));
}

// 進度摘要（summary.progress）只留 --only 範圍內的頁；沒給 --only 原樣回傳
export function scopeProgress(progress, onlyHit) {
  const out = {};
  for (const [layer, c] of Object.entries(progress || {})) {
    out[layer] = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Array.isArray(v) ? v.filter(onlyHit) : v]));
  }
  return out;
}

// 還沒完成.md 列哪些模組：沒給 --only 列每個有進度的模組；給了只列這次跑的模組
export const todoModules = (progModules, { runModules, scoped }) => (scoped ? progModules.filter((m) => runModules.includes(m)) : progModules);

// 這次實際做了哪一層（給結果.md、工單結果看）：deepRan＝這次真的跑了點進去送出的頁數
export function layerNote({ doReadonly, doDeep, deepRan, deepSkipped = [] }) {
  if (!doDeep) return '只做唯讀（--readonly）';
  if (deepRan) return `唯讀${doReadonly ? '＋' : '沒做、只做'}點進去送出 ${deepRan} 頁`;
  const why = deepSkipped.length ? `${deepSkipped.join('、')} 標「只做唯讀」（explore_pages.txt 註解掉／deep-skip）` : '沒有要點進去送出的頁（做完、被擋或拿不到鎖）';
  return `只做唯讀：點進去送出 0 頁（${why}）`;
}

// 收尾警語：只有這次真的點進去送出過才說「改過資料」（11-27：deep 0 頁也印）
export const dataChangedWarning = (deepRan) => (deepRan > 0 ? `⚠️ 點進去送出那一層改過資料（${deepRan} 頁）：跑每輪測試前，要重置環境、建種子。` : '');

// 即時進度寫哪裡（P13）：OUT 就是 --out 給的資料夾；有 --round-dir 時另寫一份到這輪自己的資料夾
// （state/materials/<日期>/即時進度.md 各輪共用會被蓋；辦公室 plugin_api 讀那份，所以那份照寫）
export function progressFiles({ out, roundDir, join }) {
  const files = [join(out, '即時進度.md')];
  if (roundDir) files.push(join(roundDir, '1E_探索即測試', '即時進度.md'));
  return files;
}

// --only 時的即時進度：只列選到的頁（explore_status.mjs 會列整個模組，「唯讀 1/13、還沒做 12」）
// pages：[{ module, page, name, canDeep }]；progOf(m) 回該模組 progress.json 內容
export function onlyProgressLines(pages, progOf) {
  const mark = (e) => (!e ? '還沒做' : e.status === 'failed' ? `失敗（${e.error || ''}）` : e.status === 'done' ? '✅ 做完' : e.status);
  const lines = [`只看這次選的 ${pages.length} 頁`, ''];
  for (const x of pages) {
    const e = progOf(x.module)?.pages?.[x.page] || {};
    lines.push(`■ ${x.name || x.page}（${x.page}）`, `   唯讀　　　 ${mark(e.readonly)}`, `   點進去送出 ${x.canDeep ? mark(e.deep) : '不做（只做唯讀的頁）'}`);
  }
  return lines;
}

// 環境檢查（state/env-check.json）還能不能沿用：回 '' ＝可以；不行就回「為什麼」（一句、只講實際那個原因，12-17 #6）。
// 看每個模組自己的 checkedAt（env_check 是逐模組合併寫回的）：以前看整份的 at，今天查了資產管理，
// 昨天查的系統設定也跟著被當成新的（12-18）。這次的模組有任何一個不是「可以做」也重查（12-15：.89 修好後不能一直沿用舊的擋下）
export function envCheckProblem(e, { base, modules, now = Date.now(), maxAgeMs = 3600e3, nameOf = (m) => m }) {
  if (!e) return '還沒做過環境檢查';
  if (e.base !== base) return '受測系統換了';
  for (const m of modules) {
    const x = e.modules?.find((y) => y.module === m);
    if (!x) return `${nameOf(m)} 還沒檢查過`;
    const age = now - Date.parse(x.checkedAt || e.at);
    if (!(age < maxAgeMs)) return `${nameOf(m)} 上次檢查是 ${Math.round(age / 3600e3) || 1} 小時前`;
    if (x.verdict !== '可以做') return `${nameOf(m)} 上次檢查是「${x.verdict}」，再查一次`;
  }
  return '';
}

// 這一頁的點進去送出有沒有真的改到資料：有成功（2xx）的寫入請求才算。12-18：只看「跑了點進去送出這一層」就提醒
// 改過資料，只看紀錄的「登入(出)紀錄」0 個寫入也被說改了資料；被 400 擋下的新增也沒改到
export const wroteData = (deep) => (deep?.screens || []).some((s) => (s.apis || []).some((a) => a.method !== 'GET' && Number(a.status) >= 200 && Number(a.status) < 300));
