// 讀設定檔只在這裡（12-04 整理：以前 42 支各自 dotenv.config()，有的看 cwd 找 .env，伺服器上直接叫的腳本讀不到 qa profile 的機密）。
// 寫成 .cjs：playwright.config.ts 也要用（Playwright 會轉成 CommonJS）。ESM 程式用 lib/env.mjs。
//
//   loadEnv();   // 程式一開頭叫一次；重複叫沒關係
//
// 順序（後面蓋前面）：server.env（不機密、進 git；只有 Linux 讀）→ <qa>/.env（本機）→ qa profile 的 .env（伺服器機密）。
// 已經在環境變數裡的不蓋：cron／plugin_api 已經放好的、單元測試自己設的，都以呼叫端為準（跟 dotenv 預設一樣）。
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dotenv = require('dotenv');
const { ROOT, paths } = require('./paths.cjs');

// QA 機密放 qa profile 自己的 .env（12-03 使用者：Hermes 網頁 Keys 頁選 qa 就能設，不用到機器那層）。
// 只在 Linux 伺服器用；Windows 本機照舊讀 <qa>/.env（回 null）。HERMES_HOME 已經是 profile 資料夾（AI 子程序）時直接用。
function qaProfileEnvPath(env = process.env, platform = process.platform) {
  if (platform === 'win32') return null;
  const p = path.posix;
  const home = env.HERMES_HOME || p.join(os.homedir().replace(/\\/g, '/'), '.hermes');
  const profile = env.QA_PROFILE || 'qa';
  const dir = p.basename(p.dirname(home)) === 'profiles' && p.basename(home) === profile ? home : p.join(home, 'profiles', profile);
  return p.join(dir, '.env');
}

function envFiles(env = process.env, platform = process.platform) {
  return [platform !== 'win32' && paths.root('server.env'), paths.root('.env'), qaProfileEnvPath(env, platform)]
    .filter((f) => f && fs.existsSync(f));
}

// 例外：這幾個以設定檔為準，環境裡已經有也蓋掉（設定檔寫的路徑真的存在才蓋）。
// PLAYWRIGHT_BROWSERS_PATH：容器映像檔設成 Hermes 自己的 /opt/hermes/tools（舊 Chromium），從 Hermes 起的程式（排程、外掛、
// 終端機）都繼承到它；漏蓋就「Chromium 不存在」（12-17 #7 探索工單）。
// 注意：Playwright 在「載入那一刻」就讀這個變數，所以這裡蓋掉只對「之後才開的子程式」有效（run_locked、run_job 開 explore…）；
// 已經在檔頭 import playwright 的程式自己被開起來時，環境就要是對的——排程（qa-cron.sh）和外掛（plugin_api _clean_env）開程式前都已設好
const FILE_WINS = ['PLAYWRIGHT_BROWSERS_PATH'];

let loaded = false;
function loadEnv({ env = process.env, platform = process.platform, force = false } = {}) {
  if (loaded && !force && env === process.env) return env;
  if (env === process.env) loaded = true;
  const merged = {};
  for (const f of envFiles(env, platform)) Object.assign(merged, dotenv.parse(fs.readFileSync(f)));
  for (const [k, v] of Object.entries(merged)) {
    if (env[k] === undefined || (FILE_WINS.includes(k) && v && fs.existsSync(v))) env[k] = v;
  }
  // 容器沒設語系（LANG、LC_ALL 都空）：Chromium 打不開中文路徑，上傳時檔案直接不見、也不報錯（F16 匯入，12-24）
  if (platform === 'linux' && !/utf-?8/i.test(env.LC_ALL || env.LC_CTYPE || env.LANG || '')) env.LC_ALL = 'C.UTF-8';
  return env;
}

// 必填的設定：沒有就直接講缺哪個，不要拖到後面才變成看不懂的錯
function need(name, env = process.env) {
  const v = env[name];
  if (v === undefined || v === '') throw new Error(`缺環境變數 ${name}（本機寫在 ${ROOT}/.env；伺服器在 Hermes 網頁 Keys 頁選 qa 設定，見 env.example）`);
  return v;
}

module.exports = { qaProfileEnvPath, envFiles, loadEnv, need };
