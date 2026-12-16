// 頁面 metadata 的外掛（12-16）：一種頁面資料一個檔，放在這個資料夾就自動載入，不用到別處登記。
// 每個外掛 export default {
//   區塊: ['畫面篩選'],        它管 metadata 的哪幾塊（最外層的鍵）
//   材料: true?,               這幾塊由 build_metadata 從材料包整份重產；其他外掛的塊重產時原樣保留
//   順序: 數字?,               產出的先後（小的先；後面的可以用前面產出的檔，例：畫面篩選要頁面物件的 .ts）
//   產出(meta, ctx)?           照 metadata 產檔，回 { 名稱: 檔案路徑 }；ctx＝{ root, dirs, page, files（前面外掛產的） }
// }
// 寫 metadata 一律經 scripts/lib/page_store.mjs（認得的區塊才能寫、寫完 commit＋重產）；重產＝scripts/pom-gen/build_pom.mjs 跑每個外掛的 產出。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
export const 外掛們 = (await Promise.all(
  fs.readdirSync(DIR).filter((f) => f.endsWith('.mjs') && f !== 'index.mjs' && !f.includes('.test.')).sort()
    .map(async (f) => ({ 檔: f, ...(await import(pathToFileURL(path.join(DIR, f)).href)).default })),
)).sort((a, b) => (a.順序 ?? 0) - (b.順序 ?? 0));

/** 區塊名 → 管它的外掛；沒有回 undefined */
export const 外掛of = (區塊) => 外掛們.find((p) => p.區塊.includes(區塊));
