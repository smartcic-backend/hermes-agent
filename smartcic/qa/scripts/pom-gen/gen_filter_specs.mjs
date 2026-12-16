// 畫面版篩選實測 → 頁面 metadata（畫面篩選、每頁筆數、補參數、明細查詢）。實測（state/filter_probe/<頁名>.json，tests/specs/_probe/篩選對應.spec.ts 產）只是材料：
//   這支算出每個頁籤 × 篩選欄位對表格哪一欄（對不上的寫原因），經 page_store 寫進 metadata（會 commit、重產 spec）；待看清單寫 state/filter_probe/_產生報告.md。
//   實測開頁出錯、metadata 已經有的頁不換；手寫 spec 的頁不碰。
//   node scripts/pom-gen/gen_filter_specs.mjs --實測 [--pages=頁名、頁名] [--workers=5]   一個指令跑到底：先實測（唯讀）再寫
//   node scripts/pom-gen/gen_filter_specs.mjs [--pages=頁名、頁名] [--dry-run]            只用現有實測結果寫
//   FILTER_IPAM=skip／only 照舊傳給實測（IPAM 有限流，only 時用 --workers=1）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ROOT, paths } from '../lib/paths.mjs';
import { 讀頁面, 寫頁面區塊 } from '../lib/page_store.mjs';
import { POM_DIRS } from './build_pom.mjs';
import { 是產生的, 檔名 } from '../page_blocks/畫面篩選.mjs';

const PROBE = paths.state('filter_probe');
const OUT = POM_DIRS().filter;
const DRY = process.argv.includes('--dry-run');
const ONLY = (process.argv.find((a) => a.startsWith('--pages='))?.slice(8) || '').split(/[、,]/).map((s) => s.trim()).filter(Boolean);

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
 * 頁面物件缺參數、但 metadata「補參數」補到了（11-26 查詢申請IP → revoke_ip／swap_target），
 * 而這頁籤表格有「申請序號」、頁面物件有它的參數：改成「篩種子單的值，結果要含種子單號」（_lib 的 種子單檢查）。
 * model.補參數＝metadata「補參數」的欄位；model.params＝頁面物件每個欄位的參數。
 */
export function 種子單對應(d, f, heads, model) {
  if (d.待看 !== '頁面物件缺參數') return d;
  const 參數 = model.補參數?.[f.名稱];
  const 單號參數 = model.params?.['申請序號'];
  if (!參數 || !單號參數 || !heads.includes('申請序號')) return d;
  return { 種子單: { 參數, 單號參數, 表格欄: '申請序號' }, 說明: `表格沒有這欄（值在單子明細）：參數 ${參數} 是 metadata「補參數」補的，篩種子單自己的值，結果要含種子單號` };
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
 * 表格沒有 IP 欄（資產CPE查詢 一列是一個軟體、部門樹）→ 驗請求（_面板.ts 的 階層請求檢查）：勾第一層，
 * 請求要帶這個值、畫面筆數＝後端同條件筆數、不比篩選前多（12-16）。
 */
export function 階層對應(heads) {
  if (heads.includes('IP')) return { 表格欄: 'IP', 回應欄位: 'tags_list', 認列回應欄位: 'ip' };
  return { 驗請求: true };
}

/**
 * 面板上有、頁面物件沒錄的勾選框和下拉（12-16 資產CPE查詢：僅顯示有 CPE 的資產、機關下拉）→ 用面板第幾格認，執行時切換／挑選項。
 * 單選鈕（.el-radio）也被實測記成「勾選」：執行時看到沒有勾選框會跳過寫原因。回欄位設定或 null。
 */
export function 面板對應(x, 第幾格) {
  if (x.種類 === '勾選') return { 種類: '勾選', 第幾格, 說明: '勾選框：切換後送出的查詢要變、筆數往對的方向變（取消勾選不變少、勾選不變多），切回來筆數恢復' };
  if (x.種類 === '下拉') return { 種類: '面板下拉', 第幾格, 說明: '頁面物件沒錄的下拉（名稱是畫面上的預設值）：執行時挑一個有資料的選項，查詢要變、篩選標籤要顯示它、筆數＝後端同條件筆數' };
  return null;
}

const lit = (v) => JSON.stringify(v);

/** 表格沒有、實測點開的明細視窗裡有（表頭或展開後的「名稱：」）：{ 開啟欄, 視窗, 明細欄 } 或 null */
export function 明細對應(名稱, 明細) {
  for (const [視窗, w] of Object.entries(明細 || {})) {
    const hit = [...(w.表頭 || []), ...(w.項目 || [])].find((h) => norm(h) === norm(名稱));
    if (hit) return { 開啟欄: w.開啟欄, 視窗, 明細欄: hit };
  }
  return null;
}

/** 實測時篩這個欄位多送出的「參數=值」（GET）：頁面物件沒參數的欄位拿它補（POST 的條件句不補，測試照畫面驗） */
export function 補參數of(probe, model) {
  const out = {};
  for (const r of Object.values(probe.頁籤 || {})) for (const f of r.欄位 || []) {
    if (model.params[f.名稱] || model.補參數[f.名稱] || out[f.名稱]) continue;
    const kv = (f.送出 || []).filter((x) => /^[\w.]+=/.test(x));
    if (kv.length === 1) out[f.名稱] = kv[0].split('=')[0];
  }
  return out;
}

/**
 * POST 頁（agg-query）實測篩這個欄位多送出的一條條件句（下拉 CVSS風險等級「無風險」→ agent_fk__software__softwarematch__total_cve = '0'）：
 * 頁面物件沒參數的欄位拿它補成條件樣板「欄位 = '{v}'」（'%值'＝包含 → '%{v}'），跟 pom/lib/models.ts lookupOf、ListApi 一樣的寫法。
 * 文字欄要條件裡看得到填的值才算；下拉的條件值常是代碼（'0'、'High'），只要剛好多一條就算。
 */
export function 條件句參數of(probe, model) {
  const out = {};
  if (probe.查詢方式 !== 'POST') return out;
  for (const r of Object.values(probe.頁籤 || {})) for (const f of r.欄位 || []) {
    if (model.params[f.名稱] || model.補參數[f.名稱] || out[f.名稱]) continue;
    const cs = (f.送出 || []).map((x) => /^(\w+) = '(%?)([^']*)'$/.exec(x)).filter(Boolean);
    if (cs.length !== 1 || (f.送出 || []).length !== 1) continue;
    const [, 欄, 包含, 值] = cs[0];
    if (f.種類 === '文字' && !值.includes(String(f.值 ?? '\0'))) continue;
    out[f.名稱] = `${欄} = '${包含}{v}'`;
  }
  return out;
}

/**
 * 實測點開明細視窗時前端打的查詢（頁籤.明細[視窗].請求，請求內容攤平的樣子）→ metadata「明細查詢」（外掛 scripts/page_blocks/明細查詢.mjs）。
 * 條件裡比列表多出來的「欄 = 數字或值」換成 {欄}（點的那一列的同名欄）；認不出連到哪一列的視窗不寫。
 */
export function 明細查詢of(probe) {
  const out = {};
  for (const r of Object.values(probe.頁籤 || {})) for (const [視窗, w] of Object.entries(r.明細 || {})) {
    if (out[視窗] || !w.請求) continue;
    const 列表 = new Set(Object.keys(r.列表請求 || {}).filter((k) => k.startsWith('條件:')));
    const 請求 = {}; const 條件 = []; let 連結 = 0;
    for (const [k, v] of Object.entries(w.請求)) {
      if (/^(page|size)$/.test(k)) continue;
      if (!k.startsWith('條件:')) { 請求[k] = v; continue; }
      const c = k.slice(3);
      const m = !列表.has(k) && /^(\w+) = '?([^']*)'?$/.exec(c);
      if (m) { 條件.push(`${m[1]} = ${c.includes("'") ? `'{${m[1]}}'` : `{${m[1]}}`}`); 連結++; } else 條件.push(c);
    }
    if (連結 !== 1) continue;
    out[視窗] = { 開啟欄: w.開啟欄, 請求, 條件: 條件.join(' and '), ...(Number(w.請求.size) ? { 每頁筆數: Number(w.請求.size) } : {}) };
  }
  return out;
}

/**
 * 實測（state/filter_probe/<頁名>.json）→ 畫面篩選設定，存進頁面 metadata 的「畫面篩選」；build_pom 照它產 spec（外掛 scripts/page_blocks/畫面篩選.mjs）。
 * model＝{ fields, params, 補參數 }（頁面物件的篩選欄位、參數、metadata「補參數」的欄位，外掛 scripts/page_blocks/補參數.mjs）。回 { 設定, 待看 }
 */
export function 產生設定(probe, model) {
  const tabs = Object.entries(probe.頁籤);
  const 每欄其他頁籤 = {};
  for (const [, r] of tabs) for (const f of r.欄位 || []) if (f.對到的欄?.length && !每欄其他頁籤[f.名稱]) 每欄其他頁籤[f.名稱] = (f.對到的欄.find((h) => norm(h) === norm(f.名稱)) ? [f.對到的欄.find((h) => norm(h) === norm(f.名稱))] : f.對到的欄);
  const 日期其他頁籤 = {};
  for (const [, r] of tabs) for (const x of r.日期 || []) { const t = (x.嘗試 || []).find((a) => a.對到的欄?.includes(a.欄)); if (t && !日期其他頁籤[x.名稱]) 日期其他頁籤[x.名稱] = t.對到的欄.find((h) => norm(h) === norm(x.名稱)) ?? t.欄; }
  const 已測日期 = new Set(tabs.flatMap(([, r]) => (r.日期 || []).map((x) => x.名稱)));
  const known = new Set(model.fields.map((f) => norm(f.label)));
  const 已測階層 = new Set();
  const 已測面板 = new Set();
  const 待看 = [];
  const 頁籤 = {};
  for (const [tab, r] of tabs) {
    const heads = r.表頭 || [];
    const 欄位 = {};
    for (const f of r.欄位 || []) {
      // 這頁籤開頁就失敗（多半是需要外部資料的頁，.89 沒資料、列表 API 等不到）：每欄同一個原因，報告只記一行
      const d0 = r.錯誤
        ? { 原因: `實測開頁失敗（${r.錯誤.slice(0, 100)}）：需要外部資料的頁開跑前檢查會跳過；有資料後重跑（gen_filter_specs --實測）` }
        : 決定對應(f, heads, 每欄其他頁籤[f.名稱]);
      const d = 種子單對應(d0, f, heads, model);
      if (d.待看) 待看.push({ 類: d.待看, 文: `${tab} × ${f.名稱}：${d.原因}` });
      const 明細 = !d.表格欄 && !d.種子單 && /表格沒有/.test(d.原因 || '') && 明細對應(f.名稱, r.明細);
      // 下拉篩了有送出條件、但表格上看不到選項文字（CVSS風險等級「無風險」送 total_cve = '0'）：照面板下拉驗（查詢要變、筆數＝後端同條件）
      const 第幾格 = (r.面板 || []).findIndex((x) => norm(x.名稱) === norm(f.名稱));
      const 照面板 = !d.表格欄 && !d.種子單 && !明細 && f.種類 === '下拉' && f.送出?.length && 第幾格 >= 0;
      if (明細) 欄位[f.名稱] = { 種類: '明細', ...明細 };
      else if (照面板) 欄位[f.名稱] = 面板對應({ 種類: '下拉' }, 第幾格);
      else if (d.種子單) 欄位[f.名稱] = { 種類: '種子單', 參數: d.種子單.參數, 單號參數: d.種子單.單號參數, 表格欄: d.種子單.表格欄, 說明: d.說明 };
      else if (d.表格欄) 欄位[f.名稱] = { 種類: f.種類, 表格欄: d.表格欄, ...(d.說明 ? { 說明: d.說明 } : {}) };
      else 欄位[f.名稱] = { 種類: f.種類, 表格欄: null, 原因: d.原因 };
    }
    for (const x of r.錯誤 ? [] : (r.面板 || []).filter((y) => y.種類 === '階層下拉' && !known.has(norm(y.名稱)))) {
      const d = 階層對應(heads);
      if (d.表格欄) { 已測階層.add(x.名稱); 欄位[x.名稱] = { 種類: '階層下拉', 表格欄: d.表格欄, 回應欄位: d.回應欄位, 認列回應欄位: d.認列回應欄位, 說明: `標籤：值從後端 ${d.回應欄位} 挑（兩層優先），用 ${d.表格欄} 認那一列` }; }
      else if (d.驗請求) { 已測階層.add(x.名稱); 欄位[x.名稱] = { 種類: '階層下拉', 驗請求: true, 說明: '表格沒有 IP 欄可以認列：勾第一層，驗請求帶這個值、畫面筆數＝後端同條件筆數、不比篩選前多' }; }
    }
    (r.錯誤 ? [] : r.面板 || []).forEach((x, i) => {
      if (!x.名稱 || known.has(norm(x.名稱)) || 欄位[x.名稱]) return;
      const d = 面板對應(x, i);
      if (d) { 已測面板.add(x.名稱); 欄位[x.名稱] = d; }
    });
    for (const x of r.錯誤 ? [] : r.日期 || []) {
      const d = 日期對應(x, heads, 日期其他頁籤[x.名稱]);
      if (d.待看) 待看.push({ 類: d.待看, 文: `${tab} × ${x.名稱}：${d.原因}` });
      欄位[x.名稱] = d.表格欄 ? { 種類: '日期', 表格欄: d.表格欄, ...(d.說明 ? { 說明: d.說明 } : {}) } : { 種類: '日期', 表格欄: null, 原因: d.原因 };
    }
    頁籤[tab] = { 表頭: heads, ...(r.錯誤 ? { 出錯: r.錯誤.slice(0, 120) } : {}), 欄位 };
    if (r.錯誤) 待看.push({ 類: '開頁失敗', 文: `${tab}：${r.錯誤.slice(0, 160)}` });
  }
  // 面板上有、頁面物件沒有的欄位（日期、勾選、階層下拉…）：明寫還沒測
  const 未測 = {};
  for (const x of tabs.flatMap(([, r]) => r.面板 || [])) {
    if (!x.名稱 || known.has(norm(x.名稱)) || 未測[x.名稱] || 已測日期.has(x.名稱) || 已測階層.has(x.名稱) || 已測面板.has(x.名稱)) continue;
    未測[x.名稱] = x.種類 === '日期' ? '日期篩選：畫面版還沒做（專案管理/契約_畫面版日期標籤篩選.md），後端版 篩選.api 有驗日期參數'
      : x.種類 === '階層下拉' ? '階層下拉（標籤／部門樹）：畫面版還沒做（契約_畫面版日期標籤篩選.md）'
      : x.種類 === '勾選' ? '勾選框：ListPage 還沒有勾選動作，待補'
      : `面板上有、頁面物件沒錄到的${x.種類}欄位：重產頁面物件（gen_pom）後再補`;
  }
  // 頁面物件記成下拉、實際是勾選的（帳號管理 帳號類型）：實測會出錯，上面已列待看
  const firstText = model.fields.find((f) => f.kind === 'text');
  const 設定 = { 實測時間: probe.實測時間.slice(0, 10), 頁籤, ...(firstText ? { 不存在欄位: firstText.label } : {}), ...(Object.keys(未測).length ? { 未測欄位: 未測 } : {}) };
  return { 設定, 待看 };
}

/** 頁面 metadata 的「頁面物件」→ 產生設定要的 model */
const modelOf = (pom, 補) => ({
  fields: [...Object.keys(pom.textFields || {}).map((label) => ({ label, kind: 'text' })), ...Object.keys(pom.selectFields || {}).map((label) => ({ label, kind: 'select' }))],
  params: Object.fromEntries(Object.entries({ ...pom.textFields, ...pom.selectFields }).map(([k, v]) => [k, v?.param ?? null])),
  補參數: 補?.欄位 || {},
});

/**
 * 這次實測要不要換掉 metadata 裡的：沒有就寫；有的話，這次開頁出錯（有頁籤 錯誤）不換——
 * 12-15 使用者：不完整的實測不能把以前量好的洗掉（資產CPE查詢 11-26 開頁逾時，一整頁變空）
 */
export const 要換 = (舊, probe) => !舊 || !Object.values(probe.頁籤 || {}).some((r) => r.錯誤);

/**
 * 這次測不了（表格欄 null）、以前能測的欄位留舊的：實測不完整（明細視窗逾時、值挑不到）不能把量好的洗掉（12-16 同上原則）。
 * 畫面上真的沒了（舊的對到的表格欄不在這次表頭）就不留：不然對不上 → 回答改版 → 又留舊的 → 又對不上，一直繞
 */
export function 留住能測的(舊, 新) {
  const out = structuredClone(新);
  for (const [tab, t] of Object.entries(out.頁籤 || {})) for (const [k, v] of Object.entries(t.欄位 || {})) {
    const old = 舊?.頁籤?.[tab]?.欄位?.[k];
    const 欄還在 = [old?.表格欄].flat().filter(Boolean).every((c) => (t.表頭 || []).includes(c));
    if (v.表格欄 === null && old && old.表格欄 !== null && 欄還在) t.欄位[k] = old;
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--實測')) {
    const workers = process.argv.find((a) => a.startsWith('--workers='))?.slice(10) ?? '1';
    spawnSync(process.execPath, [path.join(ROOT, 'node_modules/@playwright/test/cli.js'), 'test', 'tests/specs/_probe', '--project=agents-trial', `--workers=${workers}`],
      { cwd: ROOT, stdio: 'inherit', env: { ...process.env, FILTER_PROBE: '1', FILTER_PAGES: ONLY.join('、') } });
  }
  const rep = ['# 畫面版篩選每頁獨立：產生報告', '', `產生時間：${new Date().toISOString()}`, ''];
  const 待看全部 = [];
  const 寫了 = [], kept = [], missing = [], updates = [];
  for (const f of fs.readdirSync(PROBE).filter((x) => x.endsWith('.json') && !x.startsWith('_'))) {
    const probe = JSON.parse(fs.readFileSync(path.join(PROBE, f), 'utf8'));
    if (ONLY.length && !ONLY.includes(probe.頁名)) continue;
    if (!probe.有進階篩選) { missing.push(`${probe.頁名}：沒有進階篩選（只有關鍵字框），留在共用模板測關鍵字`); continue; }
    const hit = 讀頁面(probe.路徑);
    const meta = hit?.meta;
    if (!meta?.頁面物件?.name) { missing.push(`${probe.頁名}：metadata 沒有頁面物件`); continue; }
    const spec = path.join(OUT, meta.模組 || hit.module, 檔名(meta.頁面物件.name));
    if (fs.existsSync(spec) && !是產生的(fs.readFileSync(spec, 'utf8'))) { kept.push(`${probe.頁名}：手寫的 spec，不從 metadata 產`); continue; }
    if (!要換(meta.畫面篩選, probe)) { kept.push(`${probe.頁名}：這次實測開頁出錯，metadata 留著 ${meta.畫面篩選.實測時間} 量的`); continue; }
    const model = modelOf(meta.頁面物件, meta.補參數);
    const { 設定, 待看 } = 產生設定(probe, model);
    const 補 = { ...補參數of(probe, model), ...條件句參數of(probe, model) };
    const 明細 = 明細查詢of(probe);
    updates.push({ url: hit.url, 區塊: {
      畫面篩選: 留住能測的(meta.畫面篩選, 設定),
      ...(probe.每頁筆數 ? { 每頁筆數: probe.每頁筆數 } : {}),
      ...(Object.keys(補).length ? { 補參數: { ...meta.補參數, 欄位: { ...meta.補參數?.欄位, ...補 } } } : {}),
      ...(Object.keys(明細).length ? { 明細查詢: { ...meta.明細查詢, ...明細 } } : {}),
    } });
    寫了.push(probe.頁名);
    for (const w of 待看) 待看全部.push({ 類: w.類, 文: `- ${hit.module} › ${probe.頁名} › ${w.文}` });
  }
  rep.push(`算出畫面篩選 ${寫了.length} 頁（跟 metadata 一樣的不重寫）${寫了.length ? `：${寫了.join('、')}` : ''}`, '', ...kept.map((x) => `- 沒換：${x}`), '');
  const 說明 = { 可能缺陷: '表格有同名欄、用畫面上看得到的值篩卻篩不到——要上 .89 重現', 頁面物件缺參數: '篩了沒送出查詢——重產頁面物件或補參數', 表格讀不到: '表頭空白（不是一般表格）——ListPage 要支援這種表格', 開頁失敗: '多半是需要外部資料的頁——開跑前檢查會跳過', 實測出錯: '其他錯誤——看實測紀錄' };
  for (const 類 of Object.keys(說明)) {
    const xs = 待看全部.filter((w) => w.類 === 類);
    if (xs.length) rep.push(`## ${類}（${xs.length}）：${說明[類]}`, '', ...xs.map((w) => w.文), '');
  }
  rep.push('## 沒產生', '', ...(missing.length ? missing.map((x) => `- ${x}`) : ['（無）']), '');
  if (!DRY) {
    fs.writeFileSync(path.join(PROBE, '_產生報告.md'), rep.join('\n'), 'utf8');
    const w = 寫頁面區塊(updates, { 原因: `畫面版篩選實測：${寫了.join('、')}` });
    if (w.改了.length) rep.push(`知識庫 commit：${w.commit || '（本機不是知識庫，沒有 commit）'}`, `build_pom：${w.built.filter((x) => x.files.filter).length} 支畫面版篩選 spec`);
  }
  console.log(rep.join('\n'));
}
