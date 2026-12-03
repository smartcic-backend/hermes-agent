// Hermes 在哪（D8，12-01）：以前十幾支腳本各自寫死 %LOCALAPPDATA%\hermes\bin\hermes.exe，搬到 Linux 伺服器全部找不到。
//   hermesBin()  ：HERMES_BIN → Windows 的 %LOCALAPPDATA%\hermes\bin\hermes.exe（有這個檔才用）→ PATH 上的 hermes
//   hermesHome() ：HERMES_HOME（Hermes 自己也認這個變數）→ Windows 的 %LOCALAPPDATA%\hermes → ~/.hermes
// 這台有兩份 Hermes 程式、一份資料（CLAUDE.md 11-26）：腳本叫的是 AppData 的命令列版，所以 Windows 預設不變。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const win = () => process.platform === 'win32' && process.env.LOCALAPPDATA;

export function hermesHome() {
  if (process.env.HERMES_HOME) return process.env.HERMES_HOME;
  if (win()) return path.join(process.env.LOCALAPPDATA, 'hermes');
  return path.join(os.homedir(), '.hermes');
}

// QA 機密放 qa profile 自己的 .env（12-03 使用者：Hermes 網頁 Keys 頁選 qa 就能設，不用到機器那層）。
// 只在 Linux 伺服器用；Windows 本機照舊讀 <qa>/.env（回 null）。HERMES_HOME 已經是 profile 資料夾（AI 子程序）時直接用。
export function qaProfileEnvPath(env = process.env, platform = process.platform) {
  if (platform === 'win32') return null;
  const p = path.posix;
  const home = env.HERMES_HOME || p.join(os.homedir().replace(/\\/g, '/'), '.hermes');
  const profile = env.QA_PROFILE || 'qa';
  const dir = p.basename(p.dirname(home)) === 'profiles' && p.basename(home) === profile ? home : p.join(home, 'profiles', profile);
  return p.join(dir, '.env');
}

export function hermesBin() {
  if (process.env.HERMES_BIN) return process.env.HERMES_BIN;
  if (win()) {
    const exe = path.join(process.env.LOCALAPPDATA, 'hermes', 'bin', 'hermes.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return process.platform === 'win32' ? 'hermes.exe' : 'hermes';
}
