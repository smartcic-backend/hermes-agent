// Hermes 在哪（D8，12-01）：以前十幾支腳本各自寫死 %LOCALAPPDATA%\hermes\bin\hermes.exe，搬到 Linux 伺服器全部找不到。
//   hermesBin()  ：HERMES_BIN → Windows 的 %LOCALAPPDATA%\hermes\bin\hermes.exe（有這個檔才用）→ PATH 上的 hermes
//   hermesHome() ：HERMES_HOME（Hermes 自己也認這個變數）→ Windows 的 %LOCALAPPDATA%\hermes → ~/.hermes
// 這台有兩份 Hermes 程式、一份資料（CLAUDE.md 11-26）：腳本叫的是 AppData 的命令列版，所以 Windows 預設不變。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const win = () => process.platform === 'win32' && process.env.LOCALAPPDATA;

// 回 Hermes 的根資料夾。在 profile 底下跑的程式（外掛、qa profile 的排程）HERMES_HOME 是 <根>/profiles/<名字>，
// 要往上兩層：12-18 畫面的檢查把 profile 自己裝的外掛當成「根目錄的舊副本」，同步會把正在用的外掛搬走；
// 更新標記、desktop.log、pw-browsers 也都在根目錄
export function hermesHome() {
  const env = process.env.HERMES_HOME;
  if (env) return path.basename(path.dirname(path.resolve(env))) === 'profiles' ? path.dirname(path.dirname(path.resolve(env))) : env;
  if (win()) return path.join(process.env.LOCALAPPDATA, 'hermes');
  return path.join(os.homedir(), '.hermes');
}

// QA 機密 .env 的位置：實作搬到 lib/env.cjs（12-04），這裡轉出口、舊的 import 照用
export { qaProfileEnvPath } from './env.mjs';

export function hermesBin() {
  if (process.env.HERMES_BIN) return process.env.HERMES_BIN;
  if (win()) {
    const exe = path.join(process.env.LOCALAPPDATA, 'hermes', 'bin', 'hermes.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return process.platform === 'win32' ? 'hermes.exe' : 'hermes';
}
