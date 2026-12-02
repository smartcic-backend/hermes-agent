// 卡片只寫模組名稱、沒寫頁面網址（例：總管派「比對 資產管理」）→ 展開成這個模組在 pom/models 有頁面物件的所有頁。
// 11-12 自測S22：工單「.89 更版，重測資產管理」，探索員腳本卡找不到頁面網址 → blocked。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MODULE_CODE = { 資產管理: 'assetsmanager', IPAM固網管理: 'ipamFixed', IPAM行動網路管理: 'ipamMobile', 資產組態與風險: 'gcb', 弱點管理: 'vms', FW規則檢視: 'fwaudit', RAS連線查閱: 'vpnaudit' };

// text 裡提到的模組（中文名）→ [{ module, pages: ['/assetsmanager/#/…', …] }]
export function modulePagesIn(text) {
  const names = Object.keys(MODULE_CODE).filter((n) => String(text || '').includes(n));
  if (!names.length) return [];
  const models = fs.readdirSync(path.join(ROOT, 'pom', 'models')).filter((f) => f.endsWith('.json'))
    .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'pom', 'models', f), 'utf8')); } catch { return null; } }).filter(Boolean);
  return names.map((module) => ({ module, pages: [...new Set(models.filter((m) => (m.page || '').startsWith(`/${MODULE_CODE[module]}/#/`)).map((m) => m.page))].sort() }))
    .filter((x) => x.pages.length);
}
