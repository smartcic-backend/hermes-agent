// 專案裡「檔案放哪」只在這裡決定（12-04 整理：以前 80 幾支各自算根目錄、18 支靠 process.cwd()、state 子路徑散在各處）。
// 新程式一律從這裡拿路徑，不要再自己寫 path.resolve(..., '..') 或 'state/xxx'；scripts/check_layout.test.mjs 會擋。
//
//   import { ROOT, paths } from './lib/paths.mjs';
//   paths.state('deep-explore', mod)      → <state>/deep-explore/<mod>
//   paths.reports(day, '更版比對')        → <reports>/<day>/更版比對
//   paths.rel(abs)                         → 相對專案根、用 / 分隔（寫進提示文字給 AI 照抄的地方用）
//
// 可換位置的環境變數（每次呼叫都重讀，單元測試會在執行中換）：
//   QA_STATE_DIR    state/ 放哪（伺服器可指到 volume）
//   QA_REPORTS_DIR  reports/ 放哪
//   舊名照認（測試還在用）：QA_STATE_ROOT＝「state 的上一層」、FLOW_STATE_DIR＝state/flows、QA_CACHE_DIR＝state/cache
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const at = (p) => path.resolve(ROOT, p);
const stateDir = (env = process.env) =>
  env.QA_STATE_DIR ? at(env.QA_STATE_DIR) : env.QA_STATE_ROOT ? path.join(at(env.QA_STATE_ROOT), 'state') : at('state');
const reportsDir = (env = process.env) => at(env.QA_REPORTS_DIR || 'reports');

export const paths = {
  root: (...p) => path.join(ROOT, ...p),
  state: (...p) => path.join(stateDir(), ...p),
  flows: (...p) => path.join(process.env.FLOW_STATE_DIR ? at(process.env.FLOW_STATE_DIR) : path.join(stateDir(), 'flows'), ...p),
  cache: (...p) => path.join(process.env.QA_CACHE_DIR ? at(process.env.QA_CACHE_DIR) : path.join(stateDir(), 'cache'), ...p),
  reports: (...p) => path.join(reportsDir(), ...p),
  results: (...p) => path.join(ROOT, 'results', ...p),
  knowledge: (...p) => path.join(ROOT, '系統知識', ...p),
  pom: (...p) => path.join(ROOT, 'pom', ...p),
  tests: (...p) => path.join(ROOT, 'tests', ...p),
  scripts: (...p) => path.join(ROOT, 'scripts', ...p),
  // 相對專案根、用 / 分隔；在專案外就給絕對路徑
  rel: (abs) => {
    const r = path.relative(ROOT, abs);
    return (r.startsWith('..') || path.isAbsolute(r) ? abs : r).replace(/\\/g, '/');
  },
};
