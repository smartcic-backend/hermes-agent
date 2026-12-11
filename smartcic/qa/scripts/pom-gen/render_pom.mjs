// 頁面物件模型 → 頁面物件 .ts、審核單、冒煙測試（12-11 從 gen_pom.mjs 抽出來）。
// 只讀模型、不開瀏覽器：同一份模型在哪台機器產都一樣。模型存在頁面 metadata 的「頁面物件」（scripts/pom-gen/build_pom.mjs 產全部）。
//   renderPom(model, dirs) → { fileBase, files: { model, page, review, smoke }（路徑）, counts }，dirs＝{ models, pages, review, smoke }
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/paths.mjs';

const importPath = (from, to) => { const r = path.relative(from, to).split(path.sep).join('/'); return r.startsWith('.') ? r : `./${r}`; };

export function renderPom(m0, DIR, { root = ROOT } = {}) {
// 舊模型（11 月以前產的）沒有 dialogs 等欄位：補空的
const model = { generatedAt: '', tabs: {}, textFields: {}, selectFields: {}, skippedFields: [], rowActions: {}, dialogs: {}, notes: [], sources: { recordedSpecs: [] }, ...m0 };
const NAME = model.name, PAGE = model.page, PROBE = !!model.sources?.probed;
const pr = { pageButtons: model.pageButtons || [] };
const fileBase = NAME.replace(/[\\/:*?"<>|]/g, '_');
const ID = NAME.replace(/[^\p{L}\p{N}_$]/gu, '_');
const className = `${ID}頁`;
const pageFile = `${fileBase}頁`;
for (const d of Object.values(DIR)) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(DIR.models, `${fileBase}.json`), JSON.stringify(model, null, 2), 'utf8');

const q = (s) => JSON.stringify(s);
const union = (keys) => (keys.length ? keys.map(q).join(' | ') : 'never');
const tabsObj = Object.fromEntries(Object.entries(model.tabs).map(([t, v]) => [t, v.status]));
const textObj = Object.fromEntries(Object.entries(model.textFields).map(([k, v]) => [k, v.param]));
const selObj = Object.fromEntries(Object.entries(model.selectFields).map(([k, v]) => [k, v.param]));
const actObj = Object.fromEntries(Object.entries(model.rowActions).map(([t, acts]) => [t, Object.fromEntries(Object.entries(acts).map(([n, a]) => [n, a.icon]))]));
const pageButtons = pr?.pageButtons || [];
// 列表上方的切換鈕／下拉（11-12）：設定只放 ListPage 用得到的（參數、選項值、第幾個下拉）
const radioObj = Object.fromEntries(Object.entries(model.pageRadios || {}).map(([k, v]) => [k, { param: v.param, values: v.values }]));
const pageSelObj = Object.fromEntries(Object.entries(model.pageSelects || {}).map(([k, v]) => [k, { param: v.param, index: v.index }]));
const radioOpts = [...new Set(Object.values(radioObj).flatMap((v) => Object.keys(v.values)))];
const allActions = [...new Set(Object.values(model.rowActions).flatMap((a) => Object.keys(a)))];

const ts = `// 由 scripts/pom-gen/gen_pom.mjs 產生（${model.generatedAt.slice(0, 10)}）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 ${model.sources.recordedSpecs.length} 支、探索結果 ${model.sources.explored ? '有' : '無'}、實際打開頁面驗證 ${PROBE ? '有' : '無'}。
// 需要人確認的項目見 pom/review/${fileBase}.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '${importPath(DIR.pages, path.join(root, 'pom', 'lib', 'ListPage'))}';

export const ${ID}設定: ListPageConfig = ${JSON.stringify(
  { path: PAGE, listApi: model.listApi, ...(model.listMethod === 'POST' ? { listMethod: 'POST' } : {}), statusParam: model.statusParam, tabs: tabsObj, filterOpener: model.filterOpener, textFields: textObj, selectFields: selObj, rowActions: actObj, ...(model.frontendFilter ? { frontendFilter: true } : {}), ...(pageButtons.length ? { pageButtons } : {}), ...(radioOpts.length ? { pageRadios: radioObj } : {}), ...(Object.keys(pageSelObj).length ? { pageSelects: pageSelObj } : {}), ...(model.keyword ? { keywordPlaceholder: model.keyword.placeholder } : {}), ...(Object.keys(model.dialogs).length ? { dialogs: Object.fromEntries(Object.entries(model.dialogs).map(([t, d]) => [t, { fields: d.fields, buttons: d.buttons }])) } : {}) },
  null,
  2,
)};

export type ${ID}分頁 = ${union(Object.keys(tabsObj))};
export type ${ID}文字欄位 = ${union(Object.keys(textObj))};
export type ${ID}下拉欄位 = ${union(Object.keys(selObj))};
export type ${ID}列操作 = ${union(allActions)};
export type ${ID}視窗 = ${union(Object.keys(model.dialogs))};
export type ${ID}頁面按鈕 = ${union(pageButtons)};
${radioOpts.length ? `export type ${ID}頁面切換 = ${union(radioOpts)};
` : ''}${Object.keys(pageSelObj).length ? `export type ${ID}頁面下拉 = ${union(Object.keys(pageSelObj))};
` : ''}
export class ${className} extends ListPage {
  constructor(page: Page) {
    super(page, ${ID}設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: ${ID}分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: ${ID}文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: ${ID}下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: ${ID}下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: ${ID}列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: ${ID}視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: ${ID}視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: ${ID}頁面按鈕) { return super.按頁面按鈕(名稱); }
${radioOpts.length ? `  override 切換頁面選項(選項: ${ID}頁面切換) { return super.切換頁面選項(選項); }
` : ''}${Object.keys(pageSelObj).length ? `  override 選頁面下拉(名稱: ${ID}頁面下拉, 選項: string) { return super.選頁面下拉(名稱, 選項); }
  override 讀取頁面下拉選項(名稱: ${ID}頁面下拉) { return super.讀取頁面下拉選項(名稱); }
` : ''}}
`;
fs.writeFileSync(path.join(DIR.pages, `${pageFile}.ts`), ts, 'utf8');

// 審核單：只列需要人判斷的
const lines = [];
lines.push(`# ${NAME} Page Object 審核單`, '', `產生時間：${model.generatedAt}　頁面：\`${PAGE}\``, '');
lines.push(`來源：錄製腳本 ${model.sources.recordedSpecs.map((s) => '`' + s + '`').join('、') || '（無）'}；探索 ${model.sources.explored ? '`' + model.sources.explored + '`' : '（無）'}；實測 ${PROBE ? '有' : '無'}`, '');
if (model.notes.length) lines.push('## ⚠️ 產生時的問題', '', ...model.notes.map((n) => `- ${n}`), '');
lines.push('## 要你確認的項目', '');
const todo = [];
for (const [t, v] of Object.entries(model.tabs)) if (!v.verified || v.recorded === false) todo.push(`- 分頁「${t}」→ 狀態值 \`${v.status}\`：${!v.verified ? '實測時對不到 #pane-' + v.status : ''}${v.recorded === false ? '跟錄製資料不一致' : ''}`);
for (const [k, v] of Object.entries({ ...model.textFields, ...model.selectFields })) if (!v.param) todo.push(`- 篩選欄位「${k}」：${v.confidence}`);
for (const [t, acts] of Object.entries(model.rowActions)) for (const [n, a] of Object.entries(acts)) if (!/實測/.test(a.nameFrom)) todo.push(`- 分頁「${t}」列操作「${n}」（圖示 \`${a.icon}\`）：名稱來自${a.nameFrom}`);
for (const [k, v] of Object.entries({ ...(model.pageRadios || {}), ...(model.pageSelects || {}) })) if (!v.param) todo.push(`- 列表上方「${k}」：${v.confidence}`);
if (!model.filterOpener) todo.push('- 找不到進階篩選的開啟按鈕');
lines.push(...(todo.length ? todo : ['（沒有需要確認的項目）']), '');
lines.push('## 沒有產生的項目', '', ...(model.skippedFields.length ? model.skippedFields.map((f) => `- 「${f.name}」：${f.reason}`) : ['（無）']), '');
lines.push('## 已實測、高可信度（不用逐條看）', '');
for (const [t, v] of Object.entries(model.tabs)) if (v.verified) lines.push(`- 分頁「${t}」→ \`${v.status}\``);
for (const [k, v] of Object.entries({ ...model.textFields, ...model.selectFields })) if (v.param) lines.push(`- 篩選欄位「${k}」→ API 參數 \`${v.param}\``);
for (const [t, acts] of Object.entries(model.rowActions)) for (const [n, a] of Object.entries(acts)) if (/實測/.test(a.nameFrom)) lines.push(`- 分頁「${t}」列操作「${n}」（\`${a.icon}\`）${a.explored ? '→ 探索時開出 ' + a.explored : ''}`);
for (const [k, v] of Object.entries(model.pageRadios || {})) if (v.param) lines.push(`- 列表上方切換「${k}」→ API 參數 \`${v.param}\`（${Object.entries(v.values).map(([o, x]) => `${o}=${x}`).join('、')}）`);
for (const [k, v] of Object.entries(model.pageSelects || {})) if (v.param) lines.push(`- 列表上方下拉「${k}」→ API 參數 \`${v.param}\``);
const dlg = Object.entries(model.dialogs);
lines.push('', '## 視窗（新增／編輯／核可，探索走到的，合併所有材料包）', '');
if (!dlg.length) lines.push('（探索沒走到任何有標題的視窗）');
for (const [t, d] of dlg) lines.push(`- 「${t}」（${d.openedBy.join(' → ')}${d.wrote ? '，送出過' : ''}）：欄位 ${d.fields.map((f) => `${f.name}〔${f.kind || f.role}${f.required ? '、必填' : ''}〕`).join('、') || '（沒有抓到欄位）'}；按鈕 ${d.buttons.join('、') || '（無）'}；來源 \`${d.source}\``);
lines.push('', '## 驗收', '', '```', `npx playwright test --project=agents-trial tests/specs/_pom_smoke/${fileBase}.smoke.spec.ts --workers=1`, '```', '');
fs.writeFileSync(path.join(DIR.review, `${fileBase}.md`), lines.join('\n'), 'utf8');

// 冒煙測試：只跑唯讀方法；每個分頁、每個欄位、每個「檢視/下載」類列操作各跑一次
const firstTab = Object.keys(tabsObj)[0];
// 只測「有篩選面板、而且錄製時看過參數」的欄位：沒參數的欄位不知道前端會怎麼處理
// （2026-10-05：「查詢申請IP，請輸入完整IP」填了假值，前端擋下來不送查詢，測試等到逾時）
const textKeys = model.filterOpener ? Object.keys(textObj).filter((k) => textObj[k]) : [];
// 完全比對的參數（沒有 __icontains／__contains、條件樣板沒有 %）要給完整的值：給一半查不到，
// 有些欄位前端還會先擋（2026-10-06 IP資產明細變更的「IP」→ 參數 ip，填一半就等到逾時）
const exactKeys = textKeys.filter((k) => !/__i?contains$/.test(textObj[k]) && !/%/.test(textObj[k]));
const selKeys = model.filterOpener ? Object.keys(selObj).filter((k) => selObj[k]) : [];
const untested = [...Object.keys(textObj), ...Object.keys(selObj)].filter((k) => !textKeys.includes(k) && !selKeys.includes(k));
const readonlyActs = Object.entries(actObj).flatMap(([t, a]) => Object.entries(a).filter(([, icon]) => /view|download/.test(icon)).map(([n]) => [t, n]));
const smoke = `// 由 scripts/pom-gen/gen_pom.mjs 產生：${className} 的冒煙測試，每個唯讀方法實際跑一次，確認 Page Object 在正式環境能用。
// 只檢查「方法能執行、讀得到值」，不檢查業務對錯（那是正式測試的事）。不點任何會寫入的按鈕。
${untested.length ? `// 沒測的篩選欄位（${model.filterOpener ? '錄製沒看過 API 參數' : '這頁沒有進階篩選面板'}）：${untested.join('、')}\n` : ''}import { test, expect } from '@playwright/test';
import { ${className} } from '${importPath(DIR.smoke, path.join(DIR.pages, pageFile))}';

test.describe('${className} 冒煙測試', () => {
  test.describe.configure({ mode: 'serial' });

  test('分頁、表頭、資料列、總筆數讀得到', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
${Object.keys(tabsObj).map((t) => `    await test.step('分頁 ${t}', async () => {
      await p.切換分頁(${q(t)});
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      const total = await p.讀取總筆數();
      const rows = await p.讀取資料列();
      expect(total).toBeGreaterThanOrEqual(rows.length);
    });`).join('\n')}
  });
${textKeys.length ? `
  test('文字篩選：用第一列的值篩、移除標籤', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    const heads = await p.讀取表頭();
    for (const 欄位 of ${JSON.stringify(textKeys)} as const) {
      await test.step(欄位, async () => {
        const col = heads.includes(欄位) ? (await p.讀取欄位值(欄位))[0] : undefined;${exactKeys.length ? `
        const 完全比對 = (${JSON.stringify(exactKeys)} as string[]).includes(欄位);
        // 完全比對的欄位沒有真實值可用就不測（假值可能被前端擋下、不送查詢）
        if (完全比對 && !col) { test.info().annotations.push({ type: '略過', description: \`\${欄位}：表格沒有同名欄位，拿不到完整的真實值\` }); return; }
        // 取前半段要 trim：「QA-SEED 回收」切一半是「QA-SEED 」，畫面標籤會去掉結尾空白，比對不到（2026-10-28）
        const 值 = 完全比對 ? col! : col ? col.slice(0, Math.max(3, Math.ceil(col.length / 2))).trim() : 'zz_smoke_not_exist';` : `
        // 取前半段要 trim：「QA-SEED 回收」切一半是「QA-SEED 」，畫面標籤會去掉結尾空白，比對不到（2026-10-28）
        const 值 = col ? col.slice(0, Math.max(3, Math.ceil(col.length / 2))).trim() : 'zz_smoke_not_exist';`}
        await p.篩選文字(欄位, 值);
        // 標籤用的是簡稱（欄位「請輸入 IP」→ 標籤「IP：值」），所以檢查標籤裡有篩選的值，不檢查欄位名稱
        expect(await p.讀取篩選標籤()).toContainEqual(expect.stringContaining(值));
        await p.移除全部篩選();
        // 回到開啟時的樣子：預設標籤（頁面本來就帶的條件）還在、自己加的都移掉；用欄位名稱比，預設標籤的值可能後補
        const 欄名 = (ts: string[]) => ts.map((t) => t.split('：')[0]!.trim());
        expect(欄名(await p.讀取篩選標籤())).toEqual(欄名(p.讀取預設標籤()));
      });
    }
  });
` : ''}${selKeys.length ? `
  test('下拉篩選：選第一個選項、移除標籤', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    for (const 欄位 of ${JSON.stringify(selKeys)} as const) {
      await test.step(欄位, async () => {
        const opts = await p.讀取下拉選項(欄位);
        expect(opts.length).toBeGreaterThan(0);
        const 帳號 = opts[0].replace(/\\(.*\\)$/, '');
        await p.篩選下拉(欄位, 帳號);
        expect(await p.讀取篩選標籤()).toContainEqual(expect.stringContaining(帳號));
        await p.移除全部篩選();
      });
    }
  });
` : ''}${radioOpts.length || Object.keys(pageSelObj).length ? `
  test('列表上方的切換鈕、下拉：每個切換選項、下拉換一個選項再換回來', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
${Object.keys(radioObj).map((g) => `    await test.step(${q('切換 ' + g)}, async () => {
      for (const 選項 of [...${JSON.stringify(Object.keys(radioObj[g].values).slice(1))}, ${q(Object.keys(radioObj[g].values)[0])}] as const) {
        await p.切換頁面選項(選項);
        expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      }
    });`).join('\n')}
${Object.keys(pageSelObj).map((k) => `    await test.step(${q('下拉 ' + k)}, async () => {
      const opts = await p.讀取頁面下拉選項(${q(k)});
      expect(opts.length).toBeGreaterThan(0);
      test.skip(opts.length < 2, '只有一個選項');
      await p.選頁面下拉(${q(k)}, opts[1]);
      expect((await p.讀取表頭()).length).toBeGreaterThan(0);
      await p.選頁面下拉(${q(k)}, opts[0]);
    });`).join('\n')}
  });
` : ''}${readonlyActs.length ? `
  test('唯讀列操作：打開彈窗、讀標題、關閉', async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    for (const [分頁, 動作] of ${JSON.stringify(readonlyActs)} as const) {
      await test.step(\`\${分頁} → \${動作}\`, async () => {
        await p.切換分頁(分頁);
        const rows = await p.讀取資料列();
        test.skip(rows.length === 0, \`\${分頁} 沒有資料列\`);
        await p.列操作(rows[0][0], 動作);
        expect((await p.讀取彈窗標題()).length).toBeGreaterThan(0);
        await p.關閉彈窗();
      });
    }
  });
` : ''}${model.keyword ? `
  test(${JSON.stringify(`前端關鍵字搜尋：用第一列「${model.keyword.column}」的值搜、清掉回到原筆數`)}, async ({ page }) => {
    const p = new ${className}(page);
    await p.開啟();
    const total = await p.讀取總筆數();
    const 值 = (await p.讀取欄位值(${JSON.stringify(model.keyword.column)}))[0]?.split('\\n')[0]?.trim();
    test.skip(!值, '表格沒有資料');
    const n = await p.關鍵字搜尋(值!);
    // 前端搜尋：至少搜得到這一列自己，而且不會比全部還多（產生器實測過這一欄搜得到）
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(total);
    expect(await p.清除關鍵字()).toBe(total);
  });
` : ''}});
`;
fs.writeFileSync(path.join(DIR.smoke, `${fileBase}.smoke.spec.ts`), smoke, 'utf8');


return { fileBase, files: { model: path.join(DIR.models, `${fileBase}.json`), page: path.join(DIR.pages, `${pageFile}.ts`), review: path.join(DIR.review, `${fileBase}.md`), smoke: path.join(DIR.smoke, `${fileBase}.smoke.spec.ts`) },
  counts: { tabs: Object.keys(tabsObj).length, text: textKeys.length, sel: selKeys.length, skipped: model.skippedFields.length, actions: allActions.length, radios: Object.keys(radioObj).length, pageSelects: Object.keys(pageSelObj).length, todo: todo.length } };
}
