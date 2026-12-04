// 畫面版篩選「每頁獨立」產生器（11-26）：讀 state/filter_probe/<頁名>.json（tests/_agents_trial/_probe/篩選對應.spec.ts 實測結果），
// 每頁寫一支 tests/_agents_trial/_data/篩選畫面/<模組>/<頁名>.spec.ts：每個頁籤 × 篩選欄位對哪一欄明寫；
// 對不上的寫原因（不悄悄跳過），並列進 state/filter_probe/_產生報告.md 給人／AI 看。
//   node scripts/pom-gen/gen_filter_specs.mjs            已有的檔不覆蓋（手改過的試點頁、人修過的）
//   node scripts/pom-gen/gen_filter_specs.mjs --force    全部重產
//   node scripts/pom-gen/gen_filter_specs.mjs --dry-run  只印會做什麼
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, paths } from '../lib/paths.mjs';

const PROBE = paths.state('filter_probe');
const OUT = path.join(ROOT, 'tests', '_agents_trial', '_data', '篩選畫面');
const PAGES = path.join(ROOT, 'pom', 'pages');
const MODELS = path.join(ROOT, 'pom', 'models');
const FORCE = process.argv.includes('--force');
const DRY = process.argv.includes('--dry-run');
export const 模組名 = { assetsmanager: '資產管理', basicsetting: '系統設定', gcb: '資產組態與風險', vms: '弱點管理', vpnaudit: 'RAS連線查閱', fwaudit: 'FW規則檢視', ipamFixed: 'IPAM固網管理', ipamMobile: 'IPAM行動網路管理' };

const norm = (t) => String(t || '').replace(/^請(輸入|選擇)/, '').replace(/\s+/g, '').toLowerCase();

/** 一個頁籤 × 欄位的對應：{ 表格欄 } 或 { 原因, 待看 } */
export function 決定對應(f, heads, 其他頁籤對到) {
  const has = (h) => heads.includes(h);
  if (f.對到的欄?.length) {
    const same = f.對到的欄.find((h) => norm(h) === norm(f.名稱));
    if (same) return { 表格欄: same };
    // 欄名不同又只有 1 列吻合：可能是巧合（11-26 資產組態範本管理：範本描述剛好等於範本名稱），不當對應
    if ((f.列數 ?? 0) < 2) return { 原因: `實測只有 ${f.列數 ?? 0} 列、而且是不同名的「${f.對到的欄.join('、')}」欄剛好包含篩選值，可能是巧合，不當對應；畫面無法逐列檢查（後端版 篩選.api 有驗）` };
    if (f.對到的欄.length === 1) return { 表格欄: f.對到的欄[0], 說明: `實測：篩「${f.名稱}」後「${f.對到的欄[0]}」欄每列都包含篩選值` };
    return { 表格欄: f.對到的欄, 說明: `實測：篩完 ${f.對到的欄.join('、')} 都包含篩選值，任一欄包含就算` };
  }
  // 待看分類（11-26 第一版報告 70 項，大半是「這頁籤本來就沒有這欄」被當成待查）：
  //   可能缺陷＝表格有同名欄、用表格看得到的值篩卻 0 列；表格讀不到＝表頭空白；頁面物件缺參數＝篩了沒有送查詢
  const 同名 = heads.some((h) => norm(h) === norm(f.名稱));
  if (!heads.filter(Boolean).length) return { 原因: `表格讀不到（表頭空白，可能不是一般表格）：畫面沒辦法逐列檢查`, 待看: '表格讀不到' };
  if (f.錯誤) return /25 秒沒有查詢回應/.test(f.錯誤)
    ? { 原因: '篩選後沒有送出查詢：頁面物件沒錄到這個欄位的查詢參數，要重產頁面物件（gen_pom）或補參數', 待看: '頁面物件缺參數' }
    : { 原因: `實測出錯：${f.錯誤.slice(0, 160)}`, 待看: '實測出錯' };
  // 值確實來自同名欄（或表格上出現過的下拉選項、後端這個欄位的值）才算「篩不到畫面上有的資料」
  const 值可信 = new RegExp(`表格「(${heads.filter((h) => norm(h) === norm(f.名稱)).join('|') || '\\0'})」|表格有出現|後端`).test(f.值來源 || '');
  if (f.列數 === 0 && 同名 && !值可信) return { 原因: `同名欄「${f.名稱}」第一頁沒有可用的值（實測拿「${f.值}」${f.值來源 ? `（${f.值來源}）` : ''}篩不到），無法確認對應`, 待看: '實測出錯' };
  if (f.列數 === 0) return 同名
    ? { 原因: `實測：用表格上看得到的值「${f.值}」（${f.值來源}）篩完 0 列，篩不到畫面上有的資料，待查（可能是缺陷）`, 待看: '可能缺陷' }
    : { 原因: `這個頁籤的表格沒有「${f.名稱}」對應的欄（實測拿別欄的值篩不到，篩選值不在表格上），畫面無法逐列檢查（後端版 篩選.api 有驗）` };
  if (f.列數 > 0) return 同名
    ? { 原因: `實測：用「${f.值}」篩完有 ${f.列數} 列，但同名欄「${f.名稱}」不是每列都包含這個值（顯示格式不同？），待查`, 待看: '可能缺陷' }
    : { 原因: `表格沒有這欄（篩完 ${f.列數} 列，但沒有任何一欄包含「${f.值}」，值只在明細裡），畫面無法逐列檢查（後端版 篩選.api 有驗）` };
  // 這頁籤沒資料／找不到值：借別的頁籤實測到的對應，或表頭同名
  if (其他頁籤對到 && 其他頁籤對到.every((h) => has(h))) return { 表格欄: 其他頁籤對到.length === 1 ? 其他頁籤對到[0] : 其他頁籤對到, 說明: '這頁籤實測時沒資料，對應沿用其他頁籤的實測' };
  const same = heads.find((h) => norm(h) === norm(f.名稱));
  if (same) return { 表格欄: same, 說明: '這頁籤實測時沒資料，用表頭同名對應' };
  return { 原因: `實測時${f.備註 || '沒有篩選結果'}，表格也沒有同名欄，無法確認對應`, ...(/沒有資料/.test(f.備註 || '') ? {} : { 待看: '實測出錯' }) };
}

/**
 * 頁面物件缺參數、但 pom/參數_API文件補.json 補到了（11-26 查詢申請IP → revoke_ip／swap_target），
 * 而這頁籤表格有「申請序號」、頁面物件有它的參數：改成「篩種子單的值，結果要含種子單號」（_lib 的 種子單檢查）。
 * model.補參數＝補充表這頁那一段；model.params＝頁面物件每個欄位的參數。
 */
export function 種子單對應(d, f, heads, model) {
  if (d.待看 !== '頁面物件缺參數') return d;
  const 參數 = model.補參數?.[f.名稱];
  const 單號參數 = model.params?.['申請序號'];
  if (!參數 || !單號參數 || !heads.includes('申請序號')) return d;
  return { 種子單: { 參數, 單號參數, 表格欄: '申請序號' }, 說明: `表格沒有這欄（值在單子明細）：參數 ${參數} 是 pom/參數_API文件補.json 補的，篩種子單自己的值，結果要含種子單號` };
}

/**
 * 日期欄位（實測 r＝probe 頁籤.日期[]）→ { 表格欄, 說明 } 或 { 原因, 待看 }。
 * 實測拿某欄第一列那天篩，篩完每一列那欄都是那天＝對到；同名欄優先。
 * 同名欄試了卻沒對上（登入(出)紀錄 0 列、協辨單管理 出現別天）：照樣對同名欄產生測試（會紅），報告列「可能缺陷」。
 */
export function 日期對應(r, heads, 其他頁籤對到) {
  if (r.錯誤) return { 原因: `日期實測出錯：${r.錯誤.slice(0, 160)}`, 待看: '實測出錯' };
  const tried = (r.嘗試 || []).find((a) => a.對到的欄?.includes(a.欄));
  if (tried) {
    const same = tried.對到的欄.find((h) => norm(h) === norm(r.名稱));
    return same ? { 表格欄: same } : { 表格欄: tried.欄, 說明: `實測：選「${tried.值}」後「${tried.欄}」欄每列都是那天` };
  }
  const 同名試過 = (r.嘗試 || []).find((a) => norm(a.欄) === norm(r.名稱));
  if (同名試過) return { 表格欄: 同名試過.欄, 說明: `實測：選第一列那天（${同名試過.值}），篩完 ${同名試過.列數} 列、不是每列都是那天——疑似缺陷，測試會紅`, 待看: '可能缺陷', 原因: `選「${同名試過.值}」當起訖，篩完 ${同名試過.列數} 列，同名欄不是每列都是那天` };
  if (其他頁籤對到 && heads.includes(其他頁籤對到)) return { 表格欄: 其他頁籤對到, 說明: '這頁籤實測時那欄沒有日期，對應沿用其他頁籤的實測（執行時沒日期會跳過）' };
  const same = heads.find((h) => norm(h) === norm(r.名稱));
  if (same) return { 表格欄: same, 說明: '這頁籤實測時沒對上，用表頭同名對應（執行時沒日期會跳過）' };
  return { 原因: r.備註 ? `日期：${r.備註}` : `這個頁籤的表格沒有「${r.名稱}」對應的日期欄（實測拿${(r.嘗試 || []).map((a) => `「${a.欄}」`).join('、') || '表格的日期'}篩都對不上），畫面無法逐列檢查（後端版 篩選.api 有驗）` };
}

/**
 * 階層下拉（標籤）：表格沒有標籤欄，值從後端 tags_list 挑、用 IP 認那一列（11-26 實測：資產管理的標籤頁都是 IP 資產列表）。
 * 表格沒有 IP 欄（資產CVE弱點查詢）→ 不產生，寫原因。
 */
export function 階層對應(heads) {
  if (heads.includes('IP')) return { 表格欄: 'IP', 回應欄位: 'tags_list', 認列回應欄位: 'ip' };
  return { 原因: '階層下拉（標籤）：表格沒有 IP 欄可以認列，畫面版還沒支援這種頁' };
}

function 找設定檔(路徑) {
  for (const f of fs.readdirSync(PAGES).filter((x) => x.endsWith('.ts'))) {
    const t = fs.readFileSync(path.join(PAGES, f), 'utf8');
    if (t.includes(`"path": "${路徑}"`)) return { file: f.replace(/\.ts$/, ''), name: t.match(/export const (\S+): ListPageConfig/)?.[1] };
  }
  return null;
}

const lit = (v) => JSON.stringify(v);

export function 產生(probe, model, cfgFile) {
  const tabs = Object.entries(probe.頁籤);
  const 每欄其他頁籤 = {};
  for (const [, r] of tabs) for (const f of r.欄位 || []) if (f.對到的欄?.length && !每欄其他頁籤[f.名稱]) 每欄其他頁籤[f.名稱] = (f.對到的欄.find((h) => norm(h) === norm(f.名稱)) ? [f.對到的欄.find((h) => norm(h) === norm(f.名稱))] : f.對到的欄);
  const 日期其他頁籤 = {};
  for (const [, r] of tabs) for (const x of r.日期 || []) { const t = (x.嘗試 || []).find((a) => a.對到的欄?.includes(a.欄)); if (t && !日期其他頁籤[x.名稱]) 日期其他頁籤[x.名稱] = t.對到的欄.find((h) => norm(h) === norm(x.名稱)) ?? t.欄; }
  const 已測日期 = new Set(tabs.flatMap(([, r]) => (r.日期 || []).map((x) => x.名稱)));
  const known = new Set(model.fields.map((f) => norm(f.label)));
  const 已測階層 = new Set();
  const 待看 = [];
  const 頁籤段 = [];
  for (const [tab, r] of tabs) {
    const heads = r.表頭 || [];
    const 行 = [];
    for (const f of r.欄位 || []) {
      // 這頁籤開頁就失敗（多半是需要外部資料的頁，.89 沒資料、列表 API 等不到）：每欄同一個原因，報告只記一行
      const d0 = r.錯誤
        ? { 原因: `實測開頁失敗（${r.錯誤.slice(0, 100)}）：需要外部資料的頁開跑前檢查會跳過；有資料後重跑實測（FILTER_PROBE=1）再產生` }
        : 決定對應(f, heads, 每欄其他頁籤[f.名稱]);
      const d = 種子單對應(d0, f, heads, model);
      if (d.待看) 待看.push({ 類: d.待看, 文: `${tab} × ${f.名稱}：${d.原因}` });
      const 種類 = f.種類;
      if (d.種子單) 行.push(`      ${lit(f.名稱)}: { 種類: "種子單", 參數: ${lit(d.種子單.參數)}, 單號參數: ${lit(d.種子單.單號參數)}, 表格欄: ${lit(d.種子單.表格欄)} }, // ${d.說明}`);
      else if (d.表格欄) 行.push(`      ${lit(f.名稱)}: { 種類: ${lit(種類)}, 表格欄: ${lit(d.表格欄)} },${d.說明 ? ` // ${d.說明}` : ''}`);
      else 行.push(`      ${lit(f.名稱)}: { 種類: ${lit(種類)}, 表格欄: null, 原因: ${lit(d.原因)} },`);
    }
    for (const x of r.錯誤 ? [] : (r.面板 || []).filter((y) => y.種類 === '階層下拉' && !known.has(norm(y.名稱)))) {
      const d = 階層對應(heads);
      if (d.表格欄) { 已測階層.add(x.名稱); 行.push(`      ${lit(x.名稱)}: { 種類: "階層下拉", 表格欄: ${lit(d.表格欄)}, 回應欄位: ${lit(d.回應欄位)}, 認列回應欄位: ${lit(d.認列回應欄位)} }, // 標籤：值從後端 ${d.回應欄位} 挑（兩層優先），用 ${d.表格欄} 認那一列`); }
    }
    for (const x of r.錯誤 ? [] : r.日期 || []) {
      const d = 日期對應(x, heads, 日期其他頁籤[x.名稱]);
      if (d.待看) 待看.push({ 類: d.待看, 文: `${tab} × ${x.名稱}：${d.原因}` });
      if (d.表格欄) 行.push(`      ${lit(x.名稱)}: { 種類: "日期", 表格欄: ${lit(d.表格欄)} },${d.說明 ? ` // ${d.說明}` : ''}`);
      else 行.push(`      ${lit(x.名稱)}: { 種類: "日期", 表格欄: null, 原因: ${lit(d.原因)} },`);
    }
    頁籤段.push(`    // 實測表頭：${heads.join('｜') || '（沒讀到）'}${r.錯誤 ? `；實測出錯：${r.錯誤.slice(0, 120)}` : ''}\n    ${lit(tab)}: {\n${行.join('\n')}\n    },`);
    if (r.錯誤) 待看.push({ 類: '開頁失敗', 文: `${tab}：${r.錯誤.slice(0, 160)}` });
  }
  // 面板上有、頁面物件沒有的欄位（日期、勾選、階層下拉…）：明寫還沒測
  const 面板 = tabs.flatMap(([, r]) => r.面板 || []);
  const 未測 = {};
  for (const x of 面板) {
    if (!x.名稱 || known.has(norm(x.名稱)) || 未測[x.名稱] || 已測日期.has(x.名稱) || 已測階層.has(x.名稱)) continue;
    未測[x.名稱] = x.種類 === '日期' ? '日期篩選：畫面版還沒做（專案管理/契約_畫面版日期標籤篩選.md），後端版 篩選.api 有驗日期參數'
      : x.種類 === '階層下拉' ? '階層下拉（標籤／部門樹）：畫面版還沒做（契約_畫面版日期標籤篩選.md）'
      : x.種類 === '勾選' ? '勾選框：ListPage 還沒有勾選動作，待補'
      : `面板上有、頁面物件沒錄到的${x.種類}欄位：重產頁面物件（gen_pom）後再補`;
  }
  // 頁面物件記成下拉、實際是勾選的（帳號管理 帳號類型）：實測會出錯，上面已列待看
  const firstText = model.fields.find((f) => f.kind === 'text');
  const 設定 = [`  頁籤: {\n${頁籤段.join('\n')}\n  },`];
  if (firstText) 設定.push(`  不存在欄位: ${lit(firstText.label)},`);
  if (Object.keys(未測).length) 設定.push(`  未測欄位: ${JSON.stringify(未測, null, 2).replace(/\n/g, '\n  ')},`);
  const mod = 模組名[probe.路徑.split('/')[1]] || probe.路徑.split('/')[1];
  const src = `// ${mod} › ${probe.頁名}：畫面版篩選（每頁獨立）。
// 由 scripts/pom-gen/gen_filter_specs.mjs 依 ${probe.實測時間.slice(0, 10)} 在 .89 的實測產生（state/filter_probe/${probe.頁名}.json），可以直接手改；
// 重產（--force）會蓋掉手改，改過的頁不要加 --force。每個頁籤 × 欄位對哪一欄是實際篩過看出來的，表頭對不上會紅、不會悄悄跳過。
// 篩選值執行時挑（後端種子列優先，前端篩選頁用表格的值），只讀、不按會寫入的按鈕。
import { ${cfgFile.name} as cfg } from '../../../../../../pom/pages/${cfgFile.file}';
import { 篩選頁測試 } from '../../_lib';

篩選頁測試(${lit(probe.頁名 + '（畫面）')}, cfg, {
${設定.join('\n')}
});
`;
  return { mod, src, 待看 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  // 頁面模型（pom/models/*.json）：篩選欄位名稱／種類／參數、POST 查詢的 listBody；補充表（pom/參數_API文件補.json）這頁那段
  const docParams = JSON.parse(fs.readFileSync(path.join(ROOT, 'pom', '參數_API文件補.json'), 'utf8'));
  const models = Object.fromEntries(fs.readdirSync(MODELS).filter((x) => x.endsWith('.json')).map((x) => {
    const m = JSON.parse(fs.readFileSync(path.join(MODELS, x), 'utf8'));
    const fields = [...Object.keys(m.textFields || {}).map((label) => ({ label, kind: 'text' })), ...Object.keys(m.selectFields || {}).map((label) => ({ label, kind: 'select' }))];
    const params = Object.fromEntries(Object.entries({ ...m.textFields, ...m.selectFields }).map(([k, v]) => [k, v?.param ?? null]));
    return [m.name, { fields, listBody: m.listBody, params, 補參數: docParams[m.name] || {} }];
  }));
  const rep = ['# 畫面版篩選每頁獨立：產生報告', '', `產生時間：${new Date().toISOString()}`, ''];
  const 待看全部 = [];
  let n = 0, kept = 0, missing = [];
  for (const f of fs.readdirSync(PROBE).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
    const probe = JSON.parse(fs.readFileSync(path.join(PROBE, f), 'utf8'));
    if (!probe.有進階篩選) { missing.push(`${probe.頁名}：沒有進階篩選（只有關鍵字框），留在共用模板測關鍵字`); continue; }
    const model = models[probe.頁名];
    const cfgFile = 找設定檔(probe.路徑);
    if (!model || !cfgFile?.name) { missing.push(`${probe.頁名}：找不到頁面物件`); continue; }
    const { mod, src, 待看 } = 產生(probe, model, cfgFile);
    const dst = path.join(OUT, mod, `${probe.頁名.replace(/[\/:*?"<>|]/g, "_")}.spec.ts`);
    // 手寫的頁（沒有產生器標記，例：11-26 試點 3 頁）連 --force 都不蓋
    if (fs.existsSync(dst) && (!FORCE || !fs.readFileSync(dst, 'utf8').includes('由 scripts/pom-gen/gen_filter_specs.mjs'))) { kept++; rep.push(`- 保留（已有）：${mod} › ${probe.頁名}`); continue; }
    if (!DRY) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, src, 'utf8'); }
    n++;
    for (const w of 待看) 待看全部.push({ 類: w.類, 文: `- ${mod} › ${probe.頁名} › ${w.文}` });
  }
  rep.push('', `產生 ${n} 頁、保留 ${kept} 頁`, '');
  const 說明 = { 可能缺陷: '表格有同名欄、用畫面上看得到的值篩卻篩不到——要上 .89 重現', 頁面物件缺參數: '篩了沒送出查詢——重產頁面物件或補參數', 表格讀不到: '表頭空白（不是一般表格）——ListPage 要支援這種表格', 開頁失敗: '多半是需要外部資料的頁——開跑前檢查會跳過', 實測出錯: '其他錯誤——看實測紀錄' };
  for (const 類 of Object.keys(說明)) {
    const xs = 待看全部.filter((w) => w.類 === 類);
    if (xs.length) rep.push(`## ${類}（${xs.length}）：${說明[類]}`, '', ...xs.map((w) => w.文), '');
  }
  rep.push('## 沒產生', '', ...(missing.length ? missing.map((x) => `- ${x}`) : ['（無）']), '');
  if (!DRY) fs.writeFileSync(path.join(PROBE, '_產生報告.md'), rep.join('\n'), 'utf8');
  console.log(rep.join('\n'));
}
