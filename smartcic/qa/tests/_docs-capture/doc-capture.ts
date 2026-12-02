import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
// @ts-ignore 純 JS 模組
import { screenshotWithPrivacy } from '../../scripts/lib/privacy_shot.mjs';

/**
 * 操作文件截圖 helper——只給 tests/_docs-capture/ 底下的「文件導覽腳本」用，
 * 一般回歸測試不要 import 這支檔案（那些腳本的職責是斷言，不是產文件截圖）。
 *
 * 用法：傳一個「容器層級」的 Locator（例如整個 .el-dialog、內容區塊、卡片），
 * 而不是單一按鈕本身或整頁——需求是截圖要有足夠上下文，但不要每張都是全螢幕。
 * 傳 Page 進來則等同全頁截圖，只在真的需要整頁時才用。
 *
 * 產出位置：員工/文件員/docs-capture/<module>/<page>/<序號>-<label>.png
 * 這個資料夾是「本機草稿區」，跟 文件中心_Markdown文件/（本機 Obsidian vault 鏡像）
 * 分開放，避免還沒核對過的草稿截圖跟現有正式文件混在一起。等你核對滿意後，
 * 再手動把截圖＋組好的文字貼進系統內建的文件中心編輯器完成正式發佈。
 */

// 專案根目錄——不能用 process.cwd()：tests/fixtures.ts 的 autoChdirToTestFile
// 會在每支測試開始前把工作目錄切到「腳本自己所在的資料夾」，屆時 process.cwd()
// 算出來的會是 tests/_docs-capture/<模組>/ 而不是專案根目錄，導致截圖被寫進
// tests/_docs-capture/ 底下巢狀出一份多餘的 docs-capture/ 資料夾（實際發生過的 bug，
// 從 trace 裡才發現截圖其實沒寫到預期路徑）。這支檔案固定在 tests/_docs-capture/
// 底下，往上兩層就是專案根目錄，用 __dirname 算才不會受 chdir 影響。
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const stepCounters = new Map<string, number>();

/**
 * 這張截圖在手冊裡歸到哪一個區塊，對應 文件中心_Markdown文件/ 既有文件的骨架：
 * - 'main'   → `# 主要功能說明` 底下的列表全景圖
 * - 'step'   → `# 主要功能說明` 底下的 `## 新增`／`## 複製`／`## 編輯` 等逐項操作
 * - 'button' → `# 按鈕功能` 底下的工具列按鈕彈窗（進階搜尋、確認原因編輯這類）
 *
 * 不填的話 build_manual.mjs 會退回用 label 關鍵字猜（舊 manifest 相容），但猜不準：
 * 實際踩過「確認原因編輯視窗」因為 label 沒有『按鈕/搜尋/匯出』任一關鍵字，被歸到
 * 逐項操作、排到 `## 新增` 前面，整份 TOC 的骨架就跟同模組其他文件對不上了。
 * 語意只有寫導覽腳本的人知道，所以新腳本請一律明寫，不要依賴猜測。
 */
export type DocShotSection = 'main' | 'step' | 'button';

export interface CaptureDocShotOptions {
  /** 模組路徑，對應 文件中心_Markdown文件/ 底下的資料夾層級，例如 '資產管理/IP資產使用者功能' */
  module: string;
  /** 頁面名稱，對應該模組底下的文件檔名（不含副檔名），例如 'IP配發申請' */
  page: string;
  /** 這張截圖的簡短說明，會出現在檔名裡，例如 '編輯視窗' */
  label: string;
  /** （選填但強烈建議）這張圖在手冊裡的歸屬區塊，見 DocShotSection 的說明 */
  section?: DocShotSection;
  /** （選填）要用紅框標出來的元素，例如這段文字在講的那個區塊或按鈕（使用者 2026-10-15 要求） */
  highlight?: Locator | Locator[];
}

/** 截圖前在元素外圍疊一個紅框（只是蓋在上面的 div，不改畫面本身），回傳移除用的函式 */
// 框往外留 4px，但不超出截圖範圍（貼邊的卡片外擴會被裁掉一半，2026-10-15 試做踩過）
async function addHighlights(targets: Locator[], shot: Locator | Page): Promise<() => Promise<void>> {
  const pages = new Set<Page>();
  const clip = 'mainFrame' in shot ? null : await shot.boundingBox();
  for (const t of targets) {
    // 要框的東西不在畫面上就不框，照樣截圖（不要為了紅框讓整張圖失敗）
    if (!(await t.isVisible().catch(() => false))) { console.warn(`[文件截圖] 紅框目標不在畫面上，略過：${t}`); continue; }
    await t.evaluate((el, clip) => {
      const r = el.getBoundingClientRect();
      const pad = 4;
      let x1 = r.left - pad, y1 = r.top - pad, x2 = r.right + pad, y2 = r.bottom + pad;
      if (clip) { x1 = Math.max(x1, clip.x); y1 = Math.max(y1, clip.y); x2 = Math.min(x2, clip.x + clip.width); y2 = Math.min(y2, clip.y + clip.height); }
      const box = document.createElement('div');
      box.className = 'doc-shot-highlight';
      Object.assign(box.style, {
        position: 'absolute', left: `${x1 + scrollX}px`, top: `${y1 + scrollY}px`,
        width: `${x2 - x1}px`, height: `${y2 - y1}px`,
        border: '3px solid #e02020', boxSizing: 'border-box', pointerEvents: 'none', zIndex: '2147483647',
      });
      document.body.appendChild(box);
    }, clip);
    pages.add(t.page());
  }
  return async () => { for (const p of pages) await p.evaluate(() => document.querySelectorAll('.doc-shot-highlight').forEach((e) => e.remove())).catch(() => {}); };
}

export async function captureDocShot(
  target: Locator | Page,
  { module, page, label, section, highlight }: CaptureDocShotOptions
): Promise<string> {
  const key = `${module}/${page}`;
  const seq = (stepCounters.get(key) ?? 0) + 1;
  stepCounters.set(key, seq);

  const dir = path.resolve(PROJECT_ROOT, '員工', '文件員', 'docs-capture', ...module.split('/'), page);
  fs.mkdirSync(dir, { recursive: true });

  // 空格也換掉：markdown 圖片連結遇到空格會斷（2026-10-08「02-vpn token 選擇.png」踩過）
  const safeLabel = label.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '-');
  const filename = `${String(seq).padStart(2, '0')}-${safeLabel}.png`;
  const filePath = path.join(dir, filename);

  if (!('mainFrame' in target)) await target.scrollIntoViewIfNeeded().catch(() => {});
  const removeHighlights = highlight ? await addHighlights(Array.isArray(highlight) ? highlight : [highlight], target) : null;
  try {
    fs.writeFileSync(filePath, await screenshotWithPrivacy(target));
  } finally {
    await removeHighlights?.();
  }
  // 同時存這張圖的 aria，給 scripts/doc_check.mjs 比對文件用（切開關才出現的欄位探索看不到，截圖這裡有）
  const aria = await ('mainFrame' in target ? target.locator('body') : target).ariaSnapshot({ timeout: 5000 }).catch(() => '');
  // 文字檔一樣不留人名：「帳號(姓名)」換成〔人名〕
  if (aria) fs.writeFileSync(filePath.replace(/\.png$/, '.aria.yaml'), aria.replace(/[A-Za-z][\w.-]{2,}\s*[(（][^)）\n]*[)）]+/g, '〔人名〕').replace(/(By[A-Za-z0-9]+_)[A-Za-z][A-Za-z.]+(\s*:)/g, '$1〔人名〕$2'), 'utf-8');

  // manifest.json 記錄截圖順序＋標籤，供組稿（寫最終 .md）時對照用，不進版控意義不大
  // 但先留著方便人工核對；之後想清乾淨可以直接刪掉整個 員工/文件員/docs-capture/ 資料夾重跑。
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest: Array<{
    seq: number;
    label: string;
    filename: string;
    capturedAt: string;
    section?: DocShotSection;
  }> = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) : [];
  // section 沒填就不要寫進 manifest（而不是寫 undefined/null）——build_manual.mjs 是用
  // 「有沒有這個欄位」來決定要不要退回關鍵字猜測，寫進一個空值會讓它誤判成已指定。
  manifest.push({
    seq,
    label,
    filename,
    capturedAt: new Date().toISOString(),
    ...(section ? { section } : {}),
  });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

  return filePath;
}

// 人名馬賽克＋拿掉浮水印：搬到 scripts/lib/privacy_shot.mjs（比對文件也用同一份，11-24）

/**
 * 重跑同一頁的文件截圖前先清掉上一次的產出。
 *
 * 為什麼需要：captureDocShot() 寫 manifest.json 是「讀舊檔 → push → 寫回」，
 * 同一支導覽腳本跑第二次時，新舊紀錄會疊在同一份 manifest 裡（序號還會從 1 重來，
 * 因為 stepCounters 是 process 內的記憶體狀態），組稿時就會看到同一張圖出現兩次、
 * 或是圖檔名對不上 manifest 的 seq。上一輪實際踩過：資料夾裡留著上次沒截完的
 * 舊檔，害人以為這次有截到。
 *
 * 只刪 員工/文件員/docs-capture/<module>/<page>/ 這一層，不碰 文件中心_Markdown文件/ 的正式文件。
 * 注意：已經組好的 <page>_手冊.md 若放在同一層也會被一併清掉，所以請在腳本最開頭、
 * 還沒產生新內容前呼叫。
 */
export function resetDocShots({ module, page }: { module: string; page: string }): void {
  const dir = path.resolve(PROJECT_ROOT, '員工', '文件員', 'docs-capture', ...module.split('/'), page);
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith('.png') || name.endsWith('.aria.yaml') || name === 'manifest.json') {
        fs.rmSync(path.join(dir, name), { force: true });
      }
    }
  }
  stepCounters.delete(`${module}/${page}`);
}
