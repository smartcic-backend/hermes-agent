// 固定流程的工作資料夾（pid、meta、.log、.jsonl、_run.json、_doc/、_work/…）只在這裡決定。
// 預設 state/flows；環境變數 FLOW_STATE_DIR 可換（單元測試用暫存資料夾；搬到伺服器時可指到 volume）。
// 12-01 依賴圖整理：原本 6 支看 FLOW_STATE_DIR、12 支自己寫死 state/flows，一設環境變數，
// pid 寫一邊、_run.json 寫另一邊，讀的人默默讀不到。新程式一律用這裡的函式，不要再自己組路徑。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// 絕對路徑；每次呼叫都重讀環境變數（測試會在執行中換）
export const flowDir = () => path.resolve(ROOT, process.env.FLOW_STATE_DIR || path.join('state', 'flows'));
export const flowPath = (...parts) => path.join(flowDir(), ...parts);
// 相對專案根目錄、用 / 分隔：給要寫進指令或提示文字的地方（AI 照抄下指令）。在專案外就給絕對路徑。
export const flowRel = (...parts) => {
  const rel = path.relative(ROOT, flowPath(...parts));
  return (rel.startsWith('..') || path.isAbsolute(rel) ? flowPath(...parts) : rel).replace(/\\/g, '/');
};
