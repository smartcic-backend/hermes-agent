// 一條失敗當時的截圖（辦公室失敗卡用）：Playwright 失敗時存在 trace.zip 旁邊的 test-failed-*.png。
//   node scripts/flow/fail_shot.mjs --job=<工單 id> --n=<第幾條>   → { ok, 圖: data URL；沒有就空字串 }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exploreShotOf, loadFlowState, traceOf } from './fail_items.mjs';

/** trace.zip 的路徑 → 同一個資料夾裡最後一張失敗截圖；沒有回 '' */
export function shotBeside(trace) {
  if (!trace) return '';
  const dir = path.dirname(trace);
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => /^test-failed-\d+\.png$/.test(f)); } catch { return ''; }
  const last = names.sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10)).pop();
  return last ? path.join(dir, last) : '';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
  let r;
  try {
    const s = await loadFlowState(arg('job').replace(/-/g, ''));
    // 探索沒有 Playwright 的失敗截圖：用 AI 發現時截的那張（12-31）
    const f = s?.run?.byAI ? exploreShotOf(s, Number(arg('n'))) : s?.run?.trace ? shotBeside(traceOf(s.run, Number(arg('n')))) : '';
    r = { ok: true, 圖: f ? `data:image/png;base64,${fs.readFileSync(f).toString('base64')}` : '' };
  } catch (e) { r = { ok: false, error: String(e.message).split('\n')[0] }; }
  console.log(JSON.stringify(r));
}
