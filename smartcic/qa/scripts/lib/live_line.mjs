// 執行中卡片那一行「現在在做什麼」：把 log 原文翻成人話（12-17 #6／#19／#24：卡片直接貼 [run_job]、[鎖]、node 路徑、
// Playwright 原始輸出、CSS class）。只有這裡決定哪些行給人看、怎麼講；新的一種 log 要顯示就在 RULES 加一列。
//
//   liveLine(lines) → 由後往前找第一行「給人看」的，回翻好的字；全是內部行回 ''（卡片就只顯示「現在：<步驟>」）

const sec = (s) => `${Math.round(Number(s))} 秒`;
// 一列：[比對, 翻法]。翻法回 '' 或 null ＝這行是內部的，跳過、往前找
const RULES = [
  // 內部標籤：使用者不用知道
  [/^\[(run_job|qa_runner|start|ask_ai|run-flow-card)\]/, () => ''],
  [/^\[鎖\] 拿到 [^，]*，開始：.*scripts\/seed\//, () => '準備測試資料'],
  [/^\[鎖\]/, () => ''],
  // 探索開頭的內部參數
  [/^模組：[A-Za-z]+（模組切換選單有/, () => ''],
  // 卡片上已經有的不重複：步驟行（「現在：探索即測試（10:59 開始）」）、探索哪一頁（卡片標題）
  [/^\[[\p{L}\p{N}_.]+\]\s+.+?\s+開始\s+\d{1,2}:\d{2}/u, () => ''],
  [/^🔎 深層探索：/, () => ''],
  [/^起點 \d+ 個（/, () => ''],
  [/^環境檢查(過期|還沒做過)/, () => '先做環境檢查'],
  [/^先做環境檢查：/, (m) => m.input],
  // Playwright：✓ 2 [專案] › 檔:行:列 › 標題 (20.5s)
  [/^\s*[✓✔]\s+\d+\s+(?:\[[^\]]+\]\s+›\s+)?\S+\s+›\s+(.+?)\s+\((\d+(?:\.\d+)?)(m?s)\)\s*$/, (m) => `通過：${m[1]}（${m[3] === 'ms' ? '不到 1 秒' : sec(m[2])}）`],
  [/^\s*[✘✗×]\s+\d+\s+(?:\[[^\]]+\]\s+›\s+)?\S+\s+›\s+(.+?)\s+\((\d+(?:\.\d+)?)(m?s)\)\s*$/, (m) => `失敗：${m[1]}`],
  [/^Running (\d+) tests? using/, (m) => `開始跑 ${m[1]} 支測試`],
  // 探索點擊紀錄：[39] 新增 → 下一步 → 新增多筆 ⇒ el-popper「」
  [/^\[(\d+)\]\s+(.+?)\s+⇒/, (m) => `已點 ${m[1]} 下：${clean(m[2])}`],
];
// 點擊路徑裡的元件代號（button:(圖示 el-icon …)、row:(…)）換成「圖示按鈕」，留下看得懂的字
const clean = (p) => p.split(' → ').map((x) => (/^(button|row|link|input):\(|el-[a-z-]+|\.is-/.test(x) ? '圖示按鈕' : x)).join(' → ');
// 看起來像程式路徑、指令的行：不給人看
const CODEY = /\/opt\/|node_modules|\.mjs\b|\.spec\.ts:\d+|^\s*at\s/;

export function liveLine(lines = []) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = String(lines[i]).trim();
    if (!l) continue;
    const rule = RULES.find(([re]) => re.test(l));
    if (rule) { const t = rule[1](l.match(rule[0])); if (t) return t.slice(0, 200); continue; }
    if (CODEY.test(l) || /^[║╔╚═]/.test(l)) continue;
    return l.slice(0, 200);
  }
  return '';
}

// 拿掉緊接在 at 後面的一整組括號（括號裡可以再有括號）
const dropParen = (s, at) => {
  if (s[at] !== '（') return s;
  let depth = 0;
  for (let i = at; i < s.length; i++) {
    if (s[i] === '（') depth++;
    else if (s[i] === '）' && --depth === 0) return s.slice(0, at) + s.slice(i + 1);
  }
  return s;
};
// 工單進度（「派工方式：固定流程（探索幾頁）；種子補完（種子補齊 1／1（系統設定（QA 帳號）））…」）給人看的版本。
// 原字串還要留著：辦公室用「固定流程（規則）」判斷是哪種流程，所以只在送上畫面時翻（12-17 #6）
export function progressText(p = '') {
  let s = String(p).replace(/^派工方式：固定流程（[^）]*）；/, '').replace(/（pid \d+）|（已在跑）/g, '');
  s = s.replace(/補 [A-Za-z]+ 的種子中/g, '準備測試資料中'); // 模組代碼不給人看（12-18 #31）
  // 「種子補完（種子補齊 1／1（…））」「種子補齊 0／2（…）」：照數字講，後面整組括號拿掉
  for (let m = s.match(/(?:種子補完（)?種子補齊 (\d+)／(\d+)/); m; m = s.match(/(?:種子補完（)?種子補齊 (\d+)／(\d+)/)) {
    const said = m[1] === m[2] ? '測試資料已準備好' : `測試資料只準備好 ${m[1]}／${m[2]} 組`;
    let rest = dropParen(s, m.index + m[0].length).slice(m.index + m[0].length);
    if (m[0].startsWith('種子補完（')) rest = rest.replace(/^）/, '');
    s = s.slice(0, m.index) + said + rest;
  }
  return s.trim();
}
