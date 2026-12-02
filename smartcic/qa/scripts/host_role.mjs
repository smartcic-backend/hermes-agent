// 這台接不接單（D1，12-01）：搬到伺服器的轉換期兩台同時開著，同一張單會被兩邊各跑一次（重複寫 .89、重複回寫 Notion）。
// QA_ACCEPT_JOBS=0 → 這台不接新工單、不啟動固定流程、不接回斷掉的流程；辦公室、看報告照常。沒設＝接（跟以前一樣）。
// 環境變數優先，沒有就讀專案根目錄 .env（排程、Hermes 叫起來的程序不一定有載 .env）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function acceptsJobs({ env = process.env, envFile = path.join(ROOT, '.env') } = {}) {
  let v = env.QA_ACCEPT_JOBS;
  if (v == null) {
    try { v = (fs.readFileSync(envFile, 'utf8').match(/^\s*QA_ACCEPT_JOBS\s*=\s*["']?([^"'\r\n#]*)/m) || [])[1]; } catch { /* 沒有 .env */ }
  }
  return !/^\s*(0|false|no|off)\s*$/i.test(String(v ?? ''));
}

export const NOT_ACCEPTING = '這台設了 QA_ACCEPT_JOBS=0（不接單）：工單交給另一台跑。要這台接單，把 .env 的 QA_ACCEPT_JOBS 拿掉或改 1';

// AI 自動 push（12-01 使用者：搬進 fork 前先關掉、改人工推）：寫測試工單、輪次結果只 commit 在本機，不推。
// QA_AUTO_PUSH=1 才推（恢復 11-24「綠了自動推」）；沒設＝不推。拉 main（git_sync）不受影響。
export function autoPush({ env = process.env, envFile = path.join(ROOT, '.env') } = {}) {
  let v = env.QA_AUTO_PUSH;
  if (v == null) {
    try { v = (fs.readFileSync(envFile, 'utf8').match(/^\s*QA_AUTO_PUSH\s*=\s*["']?([^"'\r\n#]*)/m) || [])[1]; } catch { /* 沒有 .env */ }
  }
  return /^\s*(1|true|yes|on)\s*$/i.test(String(v ?? ''));
}

// 腳本動不動 git（12-02，搬進 fork 準備）：QA_GIT=off＝完全不碰 git——不 commit、不拉 main。
// 伺服器上 QA 在 fork 的 smartcic/qa/，那份 checkout 是部署用的，AI 寫的測試、輪次結果留在工作目錄，由人 review 後自己 commit。
// 沒設＝跟以前一樣（本機照舊 commit、拉 main）。
export function gitOff({ env = process.env, envFile = path.join(ROOT, '.env') } = {}) {
  let v = env.QA_GIT;
  if (v == null) {
    try { v = (fs.readFileSync(envFile, 'utf8').match(/^\s*QA_GIT\s*=\s*["']?([^"'\r\n#]*)/m) || [])[1]; } catch { /* 沒有 .env */ }
  }
  return /^\s*(0|false|no|off)\s*$/i.test(String(v ?? ''));
}

export const GIT_OFF = 'QA_GIT=off：沒 commit，檔案留在工作目錄等人 review 後 commit';

export const NOT_PUSHED ='已 commit 在本機、沒推（AI 自動 push 關著，要人推：git push origin main；要恢復自動推，.env 設 QA_AUTO_PUSH=1）';

// 這台有沒有螢幕（D5，12-01）：QA_OPEN_MODE=web＝Hermes 在伺服器上、大家用瀏覽器看（D7）→ 不能「看畫面（開瀏覽器）」，
// 開了 --headed 的 Playwright 在沒有螢幕的 Linux 直接失敗。環境變數優先，沒有就讀 .env。
export function headless({ env = process.env, envFile = path.join(ROOT, '.env') } = {}) {
  let v = env.QA_OPEN_MODE;
  if (v == null) {
    try { v = (fs.readFileSync(envFile, 'utf8').match(/^\s*QA_OPEN_MODE\s*=\s*["']?([A-Za-z]*)/m) || [])[1]; } catch { /* 沒有 .env */ }
  }
  return String(v || '').trim().toLowerCase() === 'web';
}
