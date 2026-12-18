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
