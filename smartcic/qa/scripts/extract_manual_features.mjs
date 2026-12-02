/**
 * 從操作說明（文件中心_Markdown文件/）抽出「每一頁應該有哪些功能」的清單
 *
 * 用途：全站巡檢的完整度檢查——「操作說明有寫、巡檢沒點到」的就是漏掉的；說明裡寫的前置條件
 * （先勾選、先選擇才能…）可以寫進巡檢，讓它先做完前置動作再點。
 *
 * 做法：文件結構很規律（# 主要功能說明 → ## 分頁/功能 → ### 操作 → #### 子功能；# 按鈕功能 → ## 工具列按鈕），
 * 這支程式只做機械抽取：標題樹＋每段的重點句＋關鍵字標記。標記是「候選」，要人或 AI 審核後才算數，
 * 不要直接當成事實。
 *
 * 輸出：系統知識/功能清單/<模組>.json（給程式用）、系統知識/功能清單/<模組>.md（給人審）
 * 用法（專案根目錄）：node scripts/extract_manual_features.mjs
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DOC_DIR = path.join(ROOT, '文件中心_Markdown文件');
const OUT_DIR = path.join(ROOT, '系統知識', '功能清單');

// 關鍵字標記（候選，不是結論）
// 2026-10-05 第一版審核後調整：分頁名稱（已配發、回收完成…）會撞到寫入關鍵字、清除／暫停／確認類動作漏標、
// 「按下 編輯 後會開啟…」這種功能描述被誤判成前置條件——規則改成下面這樣。
const WRITE_RE = /(新增|編輯|修改|刪除|移除|審核|核可|核准|退回|抽單|送出|儲存|匯入|上傳|回收|配發|指派|啟用|停用|重送|重新申請|建立|變更|設定|清除|暫停|啟動|確認|無法確認|複製)/;
// 會寄信給大量真人的動作，另外標
const MAIL_RE = /(通知|寄送|郵件)/;
// 前置條件：只認「要先做某件事才看得到／按得了」的句型
const PRECOND_RE = /((須|需|必須)先.{0,15}(勾選|選擇|選取|點選|填寫|輸入))|((勾選|選擇|選取).{0,6}(多筆|多個|數個|單個或數個).{0,25}(後|一次))|(先在.{0,10}(選擇|點選).{0,20}才)|(才會進入)/;
// 按下去會先跳出警告／確認框
const CONFIRM_RE = /跳出.{0,4}(注意|確認|警告)(視窗|框)/;
const HOVER_RE = /(滑鼠移|移至|移到|懸停|hover)/i;
const READONLY_HINT_RE = /^(檢視|查看|查詢|進階搜尋|搜尋|網段搜尋|匯出|下載|列印|PDF|預覽|紀錄|歷次|部門查閱|圖表|顯示|資料來源|詳細|基本資料|外部資料|NTP|資安細節|資產分布|查看範例|目前網段|分類過濾|只顯示|表頭)/;
// 分頁名稱（狀態）：申請中、已配發、配發完成、配發退回、回收申請、變更申請…
const TAB_NAME_RE = /^(已.{1,4}|申請中|.{1,4}(完成|退回)|.{1,4}申請)$/;

function clean(md) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 圖片
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 連結留文字
    .replace(/^:::.*$/gm, '')
    .replace(/\[\[toc\]\]/g, '')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parse(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const sections = [];
  const stack = []; // [{level,title}]
  let cur = null;
  let preface = [];
  for (const line of lines) {
    const m = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (m) {
      const level = m[1].length;
      const title = m[2].replace(/[*_`]/g, '').trim();
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      cur = { level, title, parents: stack.map((s) => s.title), body: [] };
      sections.push(cur);
      stack.push({ level, title });
    } else if (cur) cur.body.push(line);
    else preface.push(line);
  }
  return {
    summary: clean(preface.join('\n')).slice(0, 200),
    sections: sections.map((s) => {
      const text = clean(s.body.join('\n'));
      const sentences = text.split(/(?<=[。！？])/).map((x) => x.trim()).filter(Boolean);
      // 「按下 編輯 後會開啟…畫面」是功能描述，不是前置條件
      const precond = sentences.filter((x) => PRECOND_RE.test(x) && !/^按下.{0,10}後會開啟/.test(x));
      const hasChildren = sections.some((o) => o !== s && o.parents.length === s.parents.length + 1 && o.parents[o.parents.length - 1] === s.title);
      const isTab = s.level === 2 && s.parents[0] !== '按鈕功能' && hasChildren && TAB_NAME_RE.test(s.title);
      return {
        level: s.level,
        path: [...s.parents, s.title],
        title: s.title,
        // 第一層（# 主要功能說明 / # 按鈕功能）只是分類，不是功能
        kind: s.level === 1 ? 'category' : s.parents[0] === '按鈕功能' ? 'toolbar' : isTab ? 'tab' : s.level === 2 ? 'feature' : 'action',
        gist: sentences[0] ? sentences[0].slice(0, 160) : '',
        preconditions: precond.map((x) => x.slice(0, 160)),
        confirmDialog: CONFIRM_RE.test(text),
        sendsMail: MAIL_RE.test(s.title),
        hover: HOVER_RE.test(text),
        // 分頁本身不會改資料；null＝看標題判斷不出來
        writesData: isTab || READONLY_HINT_RE.test(s.title) ? false : WRITE_RE.test(s.title) || MAIL_RE.test(s.title) ? true : null,
      };
    }),
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
// 不列入測試範圍的模組（使用者 2026-10-05 指示，見 系統知識/測試分層策略.md「範圍」）
const EXCLUDED_MODULES = new Set(['TGIPWEB管理者']);
const modules = fs
  .readdirSync(DOC_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !EXCLUDED_MODULES.has(d.name));
const totals = [];
for (const mod of modules) {
  const pages = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) pages.push({ page: e.name.replace(/\.md$/, ''), file: path.relative(ROOT, p).split(path.sep).join('/'), ...parse(p) });
    }
  };
  walk(path.join(DOC_DIR, mod.name));
  if (!pages.length) continue;
  fs.writeFileSync(path.join(OUT_DIR, `${mod.name}.json`), JSON.stringify({ module: mod.name, generatedAt: new Date().toISOString(), reviewed: false, pages }, null, 2), 'utf8');

  // 給人審的版本：每頁一段，功能縮排呈現，標出前置條件與疑似寫入
  const md = [`# ${mod.name}：操作說明抽出的功能清單`, '', '> 由 `scripts/extract_manual_features.mjs` 從操作說明機械抽取。（分頁）＝狀態分頁、✏️＝會改資料、📧＝會寄信、⚠️＝按下會先跳警告確認框、🔒＝要先做某件事才能用、🖱️＝要滑鼠移入。**標記是候選，審核後才算數。**', ''];
  let nFeat = 0, nPre = 0;
  for (const pg of pages) {
    md.push(`## ${pg.page}`, '', `來源：\`${pg.file}\``, '');
    for (const s of pg.sections.filter((x) => x.kind !== 'category')) {
      nFeat++;
      if (s.preconditions.length) nPre++;
      const marks = `${s.writesData ? '✏️' : ''}${s.sendsMail ? '📧' : ''}${s.confirmDialog ? '⚠️' : ''}${s.preconditions.length ? '🔒' : ''}${s.hover ? '🖱️' : ''}`;
      md.push(`${'  '.repeat(Math.max(0, s.level - 2))}- **${s.title}** ${marks}${s.kind === 'toolbar' ? '（工具列）' : s.kind === 'tab' ? '（分頁）' : ''}`);
      for (const pc of s.preconditions) md.push(`${'  '.repeat(Math.max(0, s.level - 1))}- 🔒 ${pc}`);
    }
    md.push('');
  }
  fs.writeFileSync(path.join(OUT_DIR, `${mod.name}.md`), md.join('\n'), 'utf8');
  totals.push(`${mod.name}: ${pages.length} 頁、${nFeat} 個功能項、${nPre} 個有前置條件`);
}
console.log(totals.join('\n'));
