import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { paths } from '../../scripts/lib/paths.cjs';

/**
 * 頁面物件跟畫面對不上（12-15 使用者：走到哪頁對到哪頁，對不上就中斷、問要不要修頁面物件）。
 *
 * 只在「容器在、東西不在」時判定：視窗（或頁面）已經看得到，頁面物件記的欄位／按鈕卻找不到。
 * 容器本身沒出現＝可能只是慢，照一般錯誤丟，不算對不上。
 *
 * 判定時把現場記下來（視窗的欄位、按鈕；頁面的分頁、上方按鈕），寫到 state/pom-mismatch/<id>.json，
 * 錯誤訊息帶「【頁面物件不符】<id>」。工單看到它就開問題卡；回答「改版」用這份現場修頁面物件（scripts/pom-gen/pom_mismatch.mjs）。
 */
export const MISMATCH_TAG = '【頁面物件不符】';

export type LiveField = { name: string; kind: string; required?: boolean; inputs?: number };
export type Mismatch = {
  page: string;
  /** 對不上的地方：'頁面'＝頁面上方（分頁、按鈕、列操作）；'篩選'＝篩選面板或列表表格（12-16）；其他＝視窗標題（頁面物件 dialogs 的鍵） */
  where: string;
  /** 找不到的東西（欄位名、按鈕名、視窗標題…） */
  item: string;
  what: '視窗' | '欄位' | '按鈕' | '列操作' | '分頁' | '表格欄';
  /** 現場：視窗＝實際標題、欄位、按鈕；頁面＝分頁、上方按鈕 */
  live: { title?: string; fields?: LiveField[]; buttons?: string[]; tabs?: string[]; pageButtons?: string[]; heads?: string[] };
  at: string;
};

const clean = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').trim();

/** 視窗現場：標題、每個 el-form-item 的 label＋種類＋必填、看得到的按鈕 */
export async function 讀視窗現場(dlg: Locator): Promise<Mismatch['live']> {
  const title = clean(await dlg.locator('.panel-title, .el-dialog__title, .el-drawer__title, .el-message-box__title').first().textContent().catch(() => ''));
  const fields = await dlg.locator('.el-form-item').evaluateAll((items) => items
    .filter((el) => (el as HTMLElement).offsetParent !== null)
    .map((el) => {
      const label = (el.querySelector('.el-form-item__label')?.textContent || '').replace(/\s+/g, ' ').trim();
      const name = label.replace(/^\*\s*/, '').replace(/[:：]\s*$/, '').trim();
      const has = (sel: string) => !!el.querySelector(sel);
      // 種類用 gen_pom 的叫法（text／textarea／select／date／editor／upload／radio／switch／checkbox）
      const kind = has('.el-select') ? 'select' : has('.el-date-editor') ? 'date' : has('.ql-editor, .w-e-text, [contenteditable="true"]') ? 'editor'
        : has('.el-upload') ? 'upload' : has('textarea') ? 'textarea'
        : has('.el-radio, .el-radio-button') ? 'radio' : has('.el-switch') ? 'switch' : has('.el-checkbox') ? 'checkbox' : 'text';
      const inputs = kind === 'date' ? el.querySelectorAll('input').length : 0;
      const required = el.classList.contains('is-required') || /^\*/.test(label);
      return { name, kind, ...(required ? { required: true } : {}), ...(inputs > 1 ? { inputs } : {}) };
    })
    .filter((f) => f.name));
  const buttons = [...new Set((await dlg.getByRole('button').filter({ visible: true }).allInnerTexts().catch(() => [] as string[])).map(clean).filter(Boolean))];
  return { title, fields, buttons };
}

/** 頁面現場：分頁籤、頁面上方的文字按鈕 */
export async function 讀頁面現場(page: Page): Promise<Mismatch['live']> {
  const tabs = (await page.locator('.mainContent .el-tabs__item').filter({ visible: true }).allInnerTexts().catch(() => [] as string[])).map(clean).filter(Boolean);
  // 只算頁面上方：不在表格、分頁列、視窗、浮層裡；純圖示按鈕沒有文字，自然濾掉
  const texts = await page.locator('.mainContent button').evaluateAll((bs) => bs
    .filter((b) => (b as HTMLElement).offsetParent !== null && !b.closest('.el-table, .el-pagination, .el-dialog, div.panel, .el-popper, .el-drawer'))
    .map((b) => b.textContent || '')).catch(() => [] as string[]);
  const pageButtons = [...new Set(texts.map(clean).filter(Boolean))];
  return { tabs, pageButtons };
}

/** 對不上的地方怎麼講：卡片、錯誤訊息共用（scripts/pom-gen/pom_mismatch.mjs 同一份規則） */
export const 地方 = (where: string) => (where === '頁面' ? '頁面上方' : where === '篩選' ? '篩選面板／列表' : `「${where}」視窗`);

/** 記下現場、丟【頁面物件不符】錯誤 */
export async function 對不上(page: Page, m: Omit<Mismatch, 'live' | 'at'>, live: Mismatch['live']): Promise<never> {
  // id 只用小寫字母：失敗特徵（errorSig）會把 4 位以上的數字換成 <數>，帶數字的 id 會被吃掉
  const id = Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');
  // 專案根目錄的 state（12-15 實測：Playwright 跑測試時 cwd 是測試檔那層，用 process.cwd() 會寫到 tests/specs/…/state）
  const dir = paths.root('state', 'pom-mismatch');
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ ...m, live, at: new Date().toISOString(), url: page.url() }, null, 2), 'utf8');
  } catch { /* 寫不進去照樣中斷：訊息還看得出哪裡對不上 */ }
  const where = 地方(m.where);
  throw new Error(`${MISMATCH_TAG}${id} ${where}找不到${m.what}「${m.item}」（頁面物件跟畫面不一樣）`);
}
