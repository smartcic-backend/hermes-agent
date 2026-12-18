// 子程式失敗時，從它的 log 抓真正原因、翻成人話（12-17 #7：卡片只寫「看 explore_<模組>.log」「結束碼 1」，
// 真正原因——Playwright 的 Chromium 不存在——畫面和報告都看不到）。所有「沒產出結果」的路徑都用這支，不要各自截 log。
//
//   failReason(logText) → { why, env, line, found }
//     why  ：給人看的一句話（認得的翻成人話；不認得就是 log 裡最後一行錯誤）
//     env  ：true＝環境壞了（不是受測系統缺陷，也不用人決定，修環境再重跑）
//     line ：log 裡原本那一行（放完整結果／報告，查問題用）
//     found：有抓到像錯誤的行（false＝log 看起來沒出錯，why 只是最後一行）

// 認得的錯誤：[比對, 人話, 是不是環境問題]。新的認得一種就加一列
const KNOWN = [
  [/Executable doesn't exist at|browserType\.launch: .*(not found|ENOENT)|Please run the following command to download new browsers/i,
    '瀏覽器沒裝好（Playwright 找不到 Chromium），按「環境檢查」看是哪裡不對，或重建容器', true],
  [/net::ERR_CONNECTION_REFUSED|ECONNREFUSED|net::ERR_CONNECTION_TIMED_OUT|ETIMEDOUT|EHOSTUNREACH/i,
    '連不到受測系統，先確認受測系統有開、網址對', true],
  [/登入失敗|login failed|401 Unauthorized/i, '登入受測系統失敗，確認帳密', true],
  [/拿不到環境鎖|env_lock.*(timeout|逾時)/i, '環境被別的測試佔著，等它跑完再重跑', true],
  [/ENOSPC|no space left on device/i, '機器硬碟滿了', true],
  [/JavaScript heap out of memory|ENOMEM/i, '機器記憶體不夠', true],
];

// 不認得時挑最後一行像錯誤的；Playwright 的錯誤常常是「xxx: 訊息」接好幾行說明，取第一行就夠
const ERR_LINE = /(Error|錯誤|失敗(?!\s*0)|⛔|❌|Exception|Traceback|timed out|逾時)/i; // 「失敗 0」是統計，不是錯

export function failReason(text = '') {
  const lines = String(text).replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [re, why, env] of KNOWN) {
    const line = lines.find((l) => re.test(l));
    if (line) return { why, env, line: line.slice(0, 300), found: true };
  }
  const err = [...lines].reverse().find((l) => ERR_LINE.test(l));
  const line = err || lines.at(-1) || '';
  return { why: line ? line.slice(0, 200) : '沒有留下任何記錄', env: false, line: line.slice(0, 300), found: !!err };
}

// 給人看的一句：「白話原因（記錄：log 原文）」；原文跟白話一樣就不重複。各流程寫失敗原因都用這個，不要自己拼
export function failSummary(text = '') {
  const r = failReason(text);
  return r.line && r.line !== r.why ? `${r.why}（記錄：${r.line}）` : r.why;
}
