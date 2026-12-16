// metadata「畫面篩選」（gen_filter_specs.mjs 寫）→ tests/specs/_data/篩選畫面/<模組>/<頁名>.spec.ts（產出物，不進 git）。
//   格式＝{ 實測時間, 頁籤: { <頁籤>: { 表頭, 出錯?, 欄位: { <欄位>: { 種類, 表格欄, 原因?, 說明?, … } } } }, 不存在欄位?, 未測欄位? }
//   排在頁面物件後面（spec 要 import 它的 .ts）。手寫的 spec（沒有產生器標記：帳號管理、IP配發申請、資產負責人核可）不蓋。
import fs from 'node:fs';
import path from 'node:path';

const lit = (v) => JSON.stringify(v);

/** 產生器寫的檔（新舊標記都算）；沒標記＝手寫，不蓋 */
export const 是產生的 = (text) => /由 scripts\/pom-gen\/(gen_filter_specs|build_pom)\.mjs/.test(text);

export const 檔名 = (頁名) => `${頁名.replace(/[\/:*?"<>|]/g, '_')}.spec.ts`;

/** 回 spec 原始碼。cfgName／pageFile＝頁面物件 .ts 匯出的設定名與檔案（不含 .ts），fromDir＝spec 所在資料夾、pagesDir＝pom/pages */
export function renderFilterSpec(設定, { 模組, 頁名, cfgName, pageFile, fromDir, pagesDir }) {
  const 頁籤段 = Object.entries(設定.頁籤 || {}).map(([tab, t]) => {
    const 行 = Object.entries(t.欄位 || {}).map(([名, f]) => {
      const { 說明, ...rest } = f;
      return `      ${lit(名)}: { ${Object.entries(rest).map(([k, v]) => `${k}: ${lit(v)}`).join(', ')} },${說明 ? ` // ${說明}` : ''}`;
    });
    return `    // 實測表頭：${(t.表頭 || []).join('｜') || '（沒讀到）'}${t.出錯 ? `；實測出錯：${t.出錯}` : ''}\n    ${lit(tab)}: {\n${行.join('\n')}\n    },`;
  });
  const 段 = [`  頁籤: {\n${頁籤段.join('\n')}\n  },`];
  if (設定.不存在欄位) 段.push(`  不存在欄位: ${lit(設定.不存在欄位)},`);
  if (設定.未測欄位 && Object.keys(設定.未測欄位).length) 段.push(`  未測欄位: ${JSON.stringify(設定.未測欄位, null, 2).replace(/\n/g, '\n  ')},`);
  const imp = path.relative(fromDir, path.join(pagesDir, pageFile)).split(path.sep).join('/');
  return `// ${模組} › ${頁名}：畫面版篩選（每頁獨立）。
// 由 scripts/pom-gen/build_pom.mjs 從頁面 metadata「畫面篩選」產生（外掛 scripts/page_blocks/畫面篩選.mjs）（${設定.實測時間} 在 .89 實測）。不進 git、不要手改：要改就改 metadata 再跑 build_pom；重新實測見 scripts/pom-gen/gen_filter_specs.mjs。
// 每個頁籤 × 欄位對哪一欄是實際篩過看出來的，表頭對不上會紅、不會悄悄跳過。
// 篩選值執行時挑（後端種子列優先，前端篩選頁用表格的值），只讀、不按會寫入的按鈕。
import { ${cfgName} as cfg } from '${imp.startsWith('.') ? imp : `./${imp}`}';
import { 篩選頁測試 } from '../_lib';

篩選頁測試(${lit(`${頁名}（畫面）`)}, cfg, {
${段.join('\n')}
});
`;
}

/** 寫檔；手寫的不蓋。回寫出的路徑，沒寫回 null */
export function writeFilterSpec(設定, opts) {
  const dst = path.join(opts.fromDir, 檔名(opts.頁名));
  if (fs.existsSync(dst) && !是產生的(fs.readFileSync(dst, 'utf8'))) return null;
  fs.mkdirSync(opts.fromDir, { recursive: true });
  fs.writeFileSync(dst, renderFilterSpec(設定, opts), 'utf8');
  return dst;
}

export default {
  區塊: ['畫面篩選'],
  順序: 2,
  產出(meta, { page, dirs, files }) {
    if (!meta.畫面篩選 || !files.page) return {};
    const cfgName = fs.readFileSync(files.page, 'utf8').match(/export const (\S+): ListPageConfig/)?.[1];
    if (!cfgName) return {};
    const 模組 = meta.模組 || page.module;
    const f = writeFilterSpec(meta.畫面篩選, { 模組, 頁名: meta.頁面物件.name, cfgName, pageFile: path.basename(files.page, '.ts'), fromDir: path.join(dirs.filter, 模組), pagesDir: dirs.pages });
    return f ? { filter: f } : {};
  },
};
