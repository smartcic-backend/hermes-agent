// 專案裡「檔案放哪」只在這裡決定（12-04 整理：以前 80 幾支各自算根目錄、18 支靠 process.cwd()、state 子路徑散在各處）。
// 寫成 .cjs：playwright.config.ts、tests/、pom/ 會被 Playwright 轉成 CommonJS，不能載入用 import.meta 的 .mjs。
// ESM 程式用 lib/paths.mjs（同一份，轉出口而已）；新程式一律從這裡拿路徑，scripts/check_layout.test.mjs 會擋。
//
//   paths.state('deep-explore', mod)      → <state>/deep-explore/<mod>
//   paths.reports(day, '更版比對')        → <reports>/<day>/更版比對
//   paths.rel(abs)                         → 相對專案根、用 / 分隔（寫進提示文字給 AI 照抄的地方用）
//
// 可換位置的環境變數（每次呼叫都重讀，單元測試會在執行中換）：
//   QA_STATE_DIR    state/ 放哪（伺服器可指到 volume）
//   QA_REPORTS_DIR  reports/ 放哪
//   舊名照認（測試還在用）：QA_STATE_ROOT＝「state 的上一層」、FLOW_STATE_DIR＝state/flows、QA_CACHE_DIR＝state/cache
'use strict';
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

const at = (p) => path.resolve(ROOT, p);
const env = () => process.env;
const stateDir = () =>
  env().QA_STATE_DIR ? at(env().QA_STATE_DIR) : env().QA_STATE_ROOT ? path.join(at(env().QA_STATE_ROOT), 'state') : at('state');
const reportsDir = () => at(env().QA_REPORTS_DIR || 'reports');

const paths = {
  root: (...p) => path.join(ROOT, ...p),
  state: (...p) => path.join(stateDir(), ...p),
  flows: (...p) => path.join(env().FLOW_STATE_DIR ? at(env().FLOW_STATE_DIR) : path.join(stateDir(), 'flows'), ...p),
  cache: (...p) => path.join(env().QA_CACHE_DIR ? at(env().QA_CACHE_DIR) : path.join(stateDir(), 'cache'), ...p),
  reports: (...p) => path.join(reportsDir(), ...p),
  results: (...p) => path.join(ROOT, 'results', ...p),
  knowledge: (...p) => path.join(ROOT, '系統知識', ...p),
  config: (...p) => path.join(ROOT, 'config', ...p), // 不機密的資料檔（探索清單、已知缺陷、種子答案…）
  pom: (...p) => path.join(ROOT, 'pom', ...p),
  tests: (...p) => path.join(ROOT, 'tests', ...p),
  scripts: (...p) => path.join(ROOT, 'scripts', ...p),
  // 相對專案根、用 / 分隔；在專案外就給絕對路徑
  rel: (abs) => {
    const r = path.relative(ROOT, abs);
    return (r.startsWith('..') || path.isAbsolute(r) ? abs : r).replace(/\\/g, '/');
  },
};

module.exports = { ROOT, paths };
