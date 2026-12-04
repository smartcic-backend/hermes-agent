// 文件 vs 畫面：勾選框（2026-11-13 使用者抓到「個人IP配發狀態查詢 文件寫批次清除、畫面左邊沒有勾選框」）。
// doc_check.mjs 只比名字，勾選框沒有字、它看不出來；這支補這一類：
//   文件寫了要勾選才能做的事（勾選、批次、批量、多選、已選、全選）↔ 整頁快照的表格有沒有「Select this row／Select all rows」。
// 用法：node scripts/doc/doc_check_selection.mjs --in=<doc_check --all --json 的輸出> --snap=state/page-snapshots/<日期> [--only=assetsmanager]
// 輸出 JSON 陣列到 stdout：{ name, page, doc提到: [句子…], 列勾選框, 表頭全選, 判斷 }
//   判斷：文件有寫但畫面沒有＝「✗ 文件寫勾選，畫面沒有勾選框」；畫面有、文件沒寫＝「＋ 畫面有勾選框，文件沒提」；
//   表格要先點才出現（快照裡沒有表格列）＝「? 快照沒有表格列，要實際點進去看」。
// 限制：只看整頁快照（不點東西）；要先選左邊樹、切頁籤才出現的表格會落在「?」，要人或 doc_verify_live 補看。
import fs from 'node:fs';
import path from 'node:path';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const rows = JSON.parse(fs.readFileSync(arg('in'), 'utf8')).filter((r) => !arg('only') || r.page.includes(arg('only')));
const SNAP = arg('snap');
const idx = JSON.parse(fs.readFileSync(path.join(SNAP, 'index.json'), 'utf8')).pages;
// 「勾選」也用在「勾選欄位篩選（nmap、Agent…）」「勾選執行成功寄信」這種不是選列的意思，排掉
const KW = /勾選|批次|批量|多選|已選|全選/;
const NOT_ROW = /欄位|篩選|過濾|nmap|agent|snmp|rapid7|wsus|siem|執行成功|寄送|通知|匯入|匯出|excel|上傳|範例/i;
// 11-20 比對文件 資產組態與風險 3 頁誤報：「自動合併重覆項目 | 勾選後，…」是選項勾選、「全部修補…批次更新所有資料」是對全部做，都不用選列。
// 「勾選後」直接接動作＝勾一個選項；寫「全部／所有」＝不用選列；表格列（| 選項 | 說明 |）是選項說明
const NOT_ROW_2 = /勾選後|^\|/;
const 對全部 = (t) => /全部|所有/.test(t) && !/勾選/.test(t); // 「全部修補…批次更新所有資料」；有寫勾選的（勾選左側方框…同時對所有）照算

const out = [];
for (const r of rows) {
  const snapFile = idx.find((p) => p.page === r.page)?.file;
  const yaml = snapFile && fs.existsSync(path.join(SNAP, snapFile + '.yaml')) ? fs.readFileSync(path.join(SNAP, snapFile + '.yaml'), 'utf8') : null;
  const doc = fs.existsSync(r.doc) ? fs.readFileSync(r.doc, 'utf8') : '';
  const sentences = doc.split(/\n|。/).map((s) => s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim()).filter((s) => KW.test(s) && !NOT_ROW.test(s) && !NOT_ROW_2.test(s) && !對全部(s));
  const rowBox = yaml ? (yaml.match(/checkbox "Select this row"/g) || []).length : null;
  const allBox = yaml ? /checkbox "Select all rows"/.test(yaml) : null;
  // 只有表頭、寫「暫無資料」的空表格看不出有沒有列勾選框（11-20 資產弱點修補：gcb 空環境），算「要實際點進去看」
  const hasRows = yaml ? /- row "/.test(yaml) && !/暫無資料|No Data/.test(yaml) : null;
  let 判斷 = '';
  if (!yaml) 判斷 = '? 沒有快照';
  else if (sentences.length && !rowBox && !allBox) 判斷 = hasRows ? '✗ 文件寫勾選，畫面沒有勾選框' : '? 快照沒有表格列，要實際點進去看';
  else if (!sentences.length && (rowBox || allBox)) 判斷 = '＋ 畫面有勾選框，文件沒提';
  else if (sentences.length) 判斷 = '✓ 一致';
  if (判斷) out.push({ name: r.name, page: r.page, doc提到: sentences.slice(0, 4), 列勾選框: rowBox, 表頭全選: allBox, 判斷 });
}
console.log(JSON.stringify(out, null, 1));
