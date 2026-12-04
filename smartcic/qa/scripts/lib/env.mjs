// 讀設定檔只在這裡（12-04 整理：以前 42 支各自 dotenv.config()，有的看 cwd 找 .env，伺服器上直接叫的腳本讀不到 qa profile 的機密）。
//
//   import { loadEnv } from './lib/env.mjs';
//   loadEnv();                      // 程式一開頭叫一次；重複叫沒關係
//
// 順序（後面蓋前面）：server.env（不機密、進 git；只有 Linux 讀）→ <qa>/.env（本機）→ qa profile 的 .env（伺服器機密）。
// 已經在環境變數裡的不蓋：cron／plugin_api 已經放好的、單元測試自己設的，都以呼叫端為準（跟 dotenv 預設一樣）。
import fs from 'node:fs';
import dotenv from 'dotenv';
import { ROOT, paths } from './paths.mjs';
import { qaProfileEnvPath } from '../hermes_paths.mjs';

export function envFiles(env = process.env, platform = process.platform) {
  return [platform !== 'win32' && paths.root('server.env'), paths.root('.env'), qaProfileEnvPath(env, platform)]
    .filter((f) => f && fs.existsSync(f));
}

let loaded = false;
export function loadEnv({ env = process.env, platform = process.platform, force = false } = {}) {
  if (loaded && !force && env === process.env) return env;
  if (env === process.env) loaded = true;
  const merged = {};
  for (const f of envFiles(env, platform)) Object.assign(merged, dotenv.parse(fs.readFileSync(f)));
  for (const [k, v] of Object.entries(merged)) if (env[k] === undefined) env[k] = v;
  return env;
}

// 必填的設定：沒有就直接講缺哪個，不要拖到後面才變成看不懂的錯
export function need(name, env = process.env) {
  const v = env[name];
  if (v === undefined || v === '') throw new Error(`缺環境變數 ${name}（本機寫在 ${ROOT}/.env；伺服器在 Hermes 網頁 Keys 頁選 qa 設定，見 env.example）`);
  return v;
}
