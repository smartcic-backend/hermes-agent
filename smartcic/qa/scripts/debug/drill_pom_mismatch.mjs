// 演練「頁面物件跑到哪對到哪」（12-15）：故意從某頁 metadata 的頁面物件拿掉一個視窗欄位，再重產頁面物件。
//   之後跑會填這個欄位的測試 → 測試在那個視窗中斷、開「改版還是缺陷」卡 → 回答改版應該把欄位補回來、自動重跑。
//   只在 .112 跑（正本在那裡；每次改都會 commit 進知識庫，要退回：git -C 系統知識/頁面 log／revert）。
//   node scripts/debug/drill_pom_mismatch.mjs                       預設：網段管理「新增network」拿掉 Gateway（F20 會用到）
//   node scripts/debug/drill_pom_mismatch.mjs --page=網段管理 --dialog=新增network --field=Gateway
//   --root=<資料夾>：改別的副本（本機試跑用）
import fs from 'node:fs';
import { ROOT } from '../lib/paths.mjs';
import { metaPages } from '../lib/page_meta.mjs';
import { commitKnowledge } from '../lib/knowledge_store.mjs';
import { buildPom } from '../pom-gen/build_pom.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const root = arg('root', ROOT);
const page = arg('page', '網段管理');
const dialog = arg('dialog', '新增network');
const field = arg('field', 'Gateway');

const hit = metaPages({ root }).find((p) => p.name === page);
if (!hit) { console.error(`找不到「${page}」的 metadata`); process.exit(1); }
const meta = JSON.parse(fs.readFileSync(hit.file, 'utf8'));
const dlg = meta.頁面物件?.dialogs?.[dialog];
if (!dlg) { console.error(`「${page}」的頁面物件沒有「${dialog}」視窗；有：${Object.keys(meta.頁面物件?.dialogs || {}).join('、')}`); process.exit(1); }
const before = dlg.fields.length;
dlg.fields = dlg.fields.filter((f) => f.name !== field);
if (dlg.fields.length === before) { console.error(`「${dialog}」視窗本來就沒有「${field}」`); process.exit(1); }
fs.writeFileSync(hit.file, JSON.stringify(meta, null, 2) + '\n');
const c = commitKnowledge(`演練：${page}「${dialog}」拿掉「${field}」`, { root });
buildPom({ root });
console.log(`已從 ${page}「${dialog}」拿掉「${field}」${c ? `（知識庫 commit ${c}）` : ''}，頁面物件已重產`);
