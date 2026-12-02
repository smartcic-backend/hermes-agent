// 固定流程的本機狀態（11-17 使用者：進度直接讀本機，不要繞 Notion）：
//   writeMeta(id, { title, module, rule })  開單時記一次 → state/flows/<id>.meta.json
//   writeStatus(id, { status, progress, eta, result })  每次回寫工單前先寫本機 → state/flows/<id>.status.json（合併舊值）
// 外掛的「進行中」讀這兩份＋<id>.pid（程序活著＝在跑）＋<id>.jsonl（步驟），不用等 Notion。
import { flowDir } from './flow_dir.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = () => flowDir();
const idOf = (j) => String(j).replace(/-/g, '');
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

export function writeMeta(id, meta) {
  try {
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(path.join(dir(), `${idOf(id)}.meta.json`), JSON.stringify({ ...meta, opened: new Date().toISOString() }, null, 2));
  } catch { /* 寫不了不影響開單 */ }
}

export function writeStatus(id, fields) {
  try {
    const f = path.join(dir(), `${idOf(id)}.status.json`);
    const next = { ...read(f), ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v != null)), at: new Date().toISOString() };
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(next, null, 2));
  } catch { /* 寫不了不影響流程 */ }
}
