import fs from 'node:fs';
import path from 'node:path';
import type { ListPageConfig } from './ListPage';

/**
 * 讀 pom/models/*.json（scripts/gen_pom.mjs 產生的頁面模型），給資料驅動測試用：
 * 新增一頁的模型，通用測試就自動涵蓋那一頁，不用另外寫測試。
 */

export type FilterField = {
  /** 畫面上的欄位名稱（也是表頭名稱） */
  label: string;
  kind: 'text' | 'select';
  /** 查詢 API 參數，例如 ApplyCode__icontains；null＝沒觀察到 */
  param: string | null;
};

export type PageModel = {
  name: string;
  config: ListPageConfig;
  fields: FilterField[];
  /** POST 查詢頁（agg-query）：篩選參數是條件樣板，基本條件在 listBody.filter_syntax */
  listMethod: 'GET' | 'POST';
  listBody?: Record<string, unknown>;
  /** 前端關鍵字搜尋框（沒有進階篩選的頁也可能有，例：納管網段配發狀態）；column＝它比對的欄 */
  keyword?: { placeholder: string; column?: string };
};

const MODEL_DIR = path.resolve(__dirname, '..', 'models');
// 頁面物件沒錄到參數的篩選欄位，從 API 文件人工對應的補充表（2026-11-24）：只補 param 是 null 的、錄到的優先。
// 只給測試用的 fields，不改 config（畫面操作照舊）。對應錯了，篩選測試的「後端沒套用」檢查會變紅。
const DOC_PARAMS_FILE = path.resolve(__dirname, '..', '參數_API文件補.json');

export function loadPageModels(): PageModel[] {
  if (!fs.existsSync(MODEL_DIR)) return [];
  const docParams: Record<string, Record<string, string>> = fs.existsSync(DOC_PARAMS_FILE) ? JSON.parse(fs.readFileSync(DOC_PARAMS_FILE, 'utf8')) : {};
  return fs
    .readdirSync(MODEL_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const m = JSON.parse(fs.readFileSync(path.join(MODEL_DIR, f), 'utf8'));
      const pick = (o: Record<string, { param: string | null }>) =>
        Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v.param]));
      const config: ListPageConfig = {
        path: m.page,
        listApi: m.listApi,
        // 要傳進 config：ListPage 靠它決定等 GET 還是 POST。以前只放在外層 PageModel，
        // agg-query（POST）頁的畫面篩選全部在開頁時等 GET 等到 120 秒逾時（2026-10-27 查到，10-20 起就這樣）
        listMethod: m.listMethod === 'POST' ? 'POST' : 'GET',
        statusParam: m.statusParam,
        tabs: Object.fromEntries(Object.entries(m.tabs || {}).map(([t, v]: [string, any]) => [t, v.status])),
        filterOpener: m.filterOpener,
        ...(m.frontendFilter ? { frontendFilter: true } : {}),
        ...(m.keyword?.placeholder ? { keywordPlaceholder: m.keyword.placeholder } : {}),
        textFields: pick(m.textFields),
        selectFields: pick(m.selectFields),
        rowActions: Object.fromEntries(
          Object.entries(m.rowActions || {}).map(([t, acts]: [string, any]) => [t, Object.fromEntries(Object.entries(acts).map(([n, a]: [string, any]) => [n, a.icon]))]),
        ),
      };
      const fields: FilterField[] = [
        ...Object.entries(m.textFields || {}).map(([label, v]: [string, any]) => ({ label, kind: 'text' as const, param: v.param })),
        ...Object.entries(m.selectFields || {}).map(([label, v]: [string, any]) => ({ label, kind: 'select' as const, param: v.param })),
      ];
      for (const fd of fields) if (!fd.param && docParams[m.name]?.[fd.label]) fd.param = docParams[m.name][fd.label];
      return { name: m.name, config, fields, listMethod: m.listMethod === 'POST' ? 'POST' : 'GET', listBody: m.listBody, ...(m.keyword?.placeholder ? { keyword: m.keyword } : {}) };
    });
}

/**
 * 查詢參數 → 回應裡的欄位與比對方式（Django 慣例）。
 *   ApplyCode__icontains                    → field ApplyCode，包含、不分大小寫
 *   applydetail__Hostname__icontains        → field applydetail__Hostname（跨關聯的巢狀欄位）
 *   ip                                      → field ip，完全相同
 * 最後一段是認得的比對方式才當比對方式，否則整串都是欄位名、比對方式＝exact。
 */
const LOOKUPS: Record<string, (c: string, v: string) => boolean> = {
  icontains: (c, v) => c.toLowerCase().includes(v.toLowerCase()),
  contains: (c, v) => c.includes(v),
  iexact: (c, v) => c.toLowerCase() === v.toLowerCase(),
  exact: (c, v) => c === v,
};

/**
 * 參數名跟回應欄位不同名的（補充表的「_回應欄位」，11-26）：revoke_ip 篩的是 RevokeIPs（陣列）、
 * swap_target 篩的是 SwapDetail[].SwapTarget。沒寫在這裡的照 Django 慣例從參數名拆。
 */
const FIELD_OF: Record<string, string> = (() => {
  try { return JSON.parse(fs.readFileSync(DOC_PARAMS_FILE, 'utf8'))._回應欄位 ?? {}; } catch { return {}; }
})();

export function lookupOf(param: string): { field: string; lookup: string; matches: (cell: unknown, value: string) => boolean } {
  const r = lookupOf0(param);
  const field = FIELD_OF[param] ?? r.field;
  // 陣列欄位（RevokeIPs、cellOf 走過物件陣列拿到的值）：任一項符合就算；整串符合也算（跟以前一樣，只會更寬）
  const matches = (cell: unknown, value: string) => (Array.isArray(cell) ? cell.some((c) => r.matches(c, value)) : false) || r.matches(cell, value);
  return { field, lookup: r.lookup, matches };
}

function lookupOf0(param: string): { field: string; lookup: string; matches: (cell: unknown, value: string) => boolean } {
  const s0 = (x: unknown) => (x === null || x === undefined ? '' : String(x));
  // POST 查詢（agg-query）的條件樣板：ip = '%{v}'。
  // 〔實測 2026-10-05〕'%值'＝包含、'值'＝完全相同；分不分大小寫還沒測到，先用不分大小寫（寬鬆，避免誤報）
  const tpl = /^\s*([\w]+)\s*=\s*'(%?)\{v\}'\s*$/.exec(param);
  if (tpl) {
    const lookup = tpl[2] ? 'icontains' : 'exact';
    return { field: tpl[1], lookup, matches: (cell, value) => LOOKUPS[lookup](s0(cell), value) };
  }
  if (param.includes('{v}')) throw new Error(`看不懂的條件樣板「${param}」，請在 lookupOf 補上`);
  const parts = param.split('__');
  const lookup = parts.length > 1 && LOOKUPS[parts[parts.length - 1]] ? parts.pop()! : 'exact';
  const field = parts.join('__');
  const s = (x: unknown) => (x === null || x === undefined ? '' : String(x));
  return { field, lookup, matches: (cell, value) => LOOKUPS[lookup](s(cell), value) };
}

/**
 * 從回應的一列取欄位值。巢狀欄位（applydetail__Hostname）回應裡可能是攤平的 key，
 * 也可能是巢狀物件 row.applydetail.Hostname；兩種都試。都沒有回 undefined（呼叫端要當成「回應裡沒有這個欄位」）。
 */
export function cellOf(row: Record<string, unknown>, field: string): unknown {
  if (field in row) return row[field];
  let cur: unknown = row;
  for (const k of field.split('__')) {
    // 物件陣列（SwapDetail[].SwapTarget）：每一項取這個 key，回陣列；呼叫端本來就會處理陣列（取第一項／任一項符合）
    if (Array.isArray(cur)) {
      const xs = cur.filter((x) => x !== null && typeof x === 'object' && k in x).map((x) => (x as Record<string, unknown>)[k]);
      if (!xs.length) return undefined;
      cur = xs;
      continue;
    }
    if (cur === null || typeof cur !== 'object' || !(k in (cur as object))) return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

/**
 * 前端查這支列表 API 時用的每頁筆數（從錄製紀錄 state/filter-discovery 找最常出現的 size）。
 * 「第一頁」要用這個：有些 API 不帶 size 會整張表一次回傳（network-ip-status 幾十萬筆，2026-10-05 實測撐爆記憶體）。
 */
export function pageSizeOf(listApi: string): number | null {
  const dir = path.resolve(__dirname, '..', '..', 'state', 'filter-discovery');
  if (!fs.existsSync(dir)) return null;
  const count: Record<string, number> = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jsonl'))) {
    for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line.includes(listApi)) continue;
      try {
        const ev = JSON.parse(line);
        const size = ev.path === listApi ? new URLSearchParams(ev.query || '').get('size') : null;
        if (size) count[size] = (count[size] || 0) + 1;
      } catch {}
    }
  }
  const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return best ? Number(best[0]) : null;
}
