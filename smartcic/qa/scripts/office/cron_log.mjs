// 排程記錄（scripts/cron/qa-cron.sh 寫的 state/cron-<工作>.log）：最近一次「跑完」的結果。正在跑的那輪不算。
const END = /^\[([\d-]+ [\d:]+)\] 結束碼 (\d+)\s*$/;
const START = /^\[[\d-]+ [\d:]+\] 開始\s*$/;

/** 回 { at, code, why }；從沒跑完過回 null。why＝失敗時第一行寫了原因的 */
export function lastRun(text) {
  const lines = String(text || '').split(/\r?\n/);
  const end = lines.findLastIndex((l) => END.test(l));
  if (end < 0) return null;
  const [, at, code] = lines[end].match(END);
  const start = lines.slice(0, end).findLastIndex((l) => START.test(l));
  const body = lines.slice(start + 1, end).filter((l) => l.trim());
  const why = Number(code) ? (body.find((l) => /失敗|開不起來|Error|錯誤/.test(l)) || body.at(-1) || '') : '';
  return { at, code: Number(code), why };
}
