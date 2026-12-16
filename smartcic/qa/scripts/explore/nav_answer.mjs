#!/usr/bin/env node
// 「選單沒有」卡的回答（scripts/jobs/todo_actions.mjs 答完叫）：寫進頁面 metadata 的選單狀態（外掛 scripts/page_blocks/選單順序.mjs）。
//   拿掉了／改名了 → '已拿掉'（辦公室不列、不測；改名的新網址 nav_order 會建成新頁面）；還在 → '確認還在'（照舊列，不再問）
//   node scripts/explore/nav_answer.mjs --key=選單沒有:<網址> --choice=<答案>
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { 寫頁面區塊 } from '../lib/page_store.mjs';

export const 狀態of = (choice) => (/^\s*(拿掉|改名)/.test(choice) ? '已拿掉' : /^\s*還在/.test(choice) ? '確認還在' : null);

export function 回答(key, choice, opts = {}) {
  const url = String(key || '').replace(/^選單沒有:/, '');
  const 狀態 = 狀態of(choice);
  if (!url || !狀態) return null;
  return 寫頁面區塊([{ url, 區塊: { 選單狀態: 狀態 } }], { 原因: `.89 選單沒有這頁，人回答：${choice.split('（')[0]}（${url}）`, ...opts });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = (k) => process.argv.find((x) => x.startsWith(`--${k}=`))?.slice(k.length + 3);
  console.log(JSON.stringify(回答(a('key'), a('choice') || '')?.改了 ?? []));
}
