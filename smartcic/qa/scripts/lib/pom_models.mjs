// 全部頁面物件（pom/models/*.json）：讀的地方都用這支（12-18：以前 5 支程式各自讀整個資料夾；開一張單要讀好幾次）。
// 同一程序 60 秒內共用（lib/read_cache.mjs）；產頁面物件的 buildPom 跑完會 forget('pomModels')。
// 回傳的陣列是共用的：呼叫端不要改它
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
import { memo } from './read_cache.mjs';

export function pomModels(root = ROOT) {
  return memo('pomModels', root, () => {
    const dir = path.join(root, 'pom', 'models');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')); } catch { return []; }
    return files.map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } }).filter(Boolean);
  });
}
