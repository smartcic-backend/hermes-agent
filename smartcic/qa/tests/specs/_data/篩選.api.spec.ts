// 資料驅動：篩選功能（後端版，不開瀏覽器）——用來驗「API 更版之後篩選有沒有壞」。
// 自動讀 pom/models/*.json，對每一頁的「每個分頁 × 每個有對應 API 參數的篩選欄位」各產生一個測試。
//
// 跟資料版本無關：不寫死任何數字或篩選值。預期值都是執行當下從系統查出來、互相比對；
// 篩選值也是從當下的資料挑一筆真實存在的。倒哪一版資料都不用改斷言。
//
// 不抓全部資料（大表會拖垮系統，2026-10-05 使用者指出）：用「只要筆數」的請求（size=1，
// 看 totalResources）比較筆數之間的關係，內容只檢查第一頁。
//
// 這裡只放「任何篩選都成立、不需要業務知識」的規則。「各選項筆數加總＝總數」「各分頁加總＝總數」
// 要先問人確認「每筆資料一定只屬於一個選項」才能加，不要自己假設。
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { ListApi, NotListShapeError } from '../../../pom/lib/ListApi';
import { loadPageModels, lookupOf, cellOf, externalReason, pageMeta } from '../../../pom/lib/models';

const AUTH_FILE = path.resolve(__dirname, '../../../playwright/.auth/agents-admin.json');
// 「第一頁」＝前端自己查這支 API 時用的每頁筆數（頁面 metadata「每頁筆數」）。不能不帶 size：
// 有些 API 不帶 size 會整張表回傳（network-ip-status 幾十萬筆，2026-10-05 撐爆記憶體）
const FIND_SELF_MAX = 100; // 篩出不超過這麼多筆時，一次抓完找「當篩選值的那一筆」逐欄比對

// 辦公室「篩選」頁籤（11-18）：FILTER_MODULE＝模組代碼、FILTER_PAGES＝頁名（、分隔），只跑那幾頁；都沒給＝全部
const FM = process.env.FILTER_MODULE;
const FP = (process.env.FILTER_PAGES || '').split(/[、,]/).map((s) => s.trim()).filter(Boolean);
// FILTER_IPAM=only／skip：IPAM 有限流，每輪把 IPAM 頁拆出來用 1 個 worker 跑（run_round.ps1 2_篩選檢查，11-20）
const ipamOk = (p: string) => (process.env.FILTER_IPAM === 'only' ? /^\/ipam/.test(p) : process.env.FILTER_IPAM === 'skip' ? !/^\/ipam/.test(p) : true);

// 種子標記：種子腳本建的資料名稱都是 QA-SEED／qa-seed 開頭、測試帳號 qa_ 開頭；資產管理種子網段 10.99.1.0/28（seed_asset.mjs）
const SEED_MARKS = ['QA-SEED', 'qa-seed', 'QA-IPAM', 'qa_', '10.99.1.', '203.0.113.', '198.51.100.', '192.0.2.', '2001:db8', 'CMGA01', 'SRMGA0', 'UPFA01'];  // 最後三個：IPAM PGW 種子（seed_ipam.mjs PGW_CONFIGS，名稱沒帶 QA 標記）
// IPAM 種子（seed_ipam.mjs）名稱是 QA-IPAM種子／QA-…、網段用文件專用網段 203.0.113／198.51.100／192.0.2／2001:db8
// 一列的身分：有 id 用 id；agg-query 這種沒有 id 的用第一個 xxx_id 欄（資產CPE查詢 agent_fk__software__softwarematch_id），都沒有用整列
const idOf = (r: Record<string, unknown>) => String(r.id ?? Object.entries(r).find(([k]) => /(^|_)id$/i.test(k))?.[1] ?? JSON.stringify(r));
// 列表回應沒有這個欄位、點表格格子開的明細視窗裡才有（資產CPE查詢 一列是一個軟體，IP／Hostname／作業系統在「資產清單詳細資訊」，12-16）：
// metadata「明細查詢」記了前端開明細打的查詢（scripts/page_blocks/明細查詢.mjs），用它逐列查明細。條件樣板的 {欄} 換成那一列的同名欄
type 明細設定 = NonNullable<NonNullable<ReturnType<typeof pageMeta>>['明細查詢']>[string];
function 明細of(api: ListApi, q: 明細設定, row: Record<string, unknown>) {
  const miss = [...q.條件.matchAll(/\{(\w+)\}/g)].map((x) => x[1]!).filter((k) => row[k] === undefined || row[k] === null);
  expect(miss, `明細查詢的條件要用列表那一列的 ${miss.join('、')}，回應裡沒有（metadata「明細查詢」${q.條件}）`).toEqual([]);
  return api.withBody({ ...q.請求, filter_syntax: q.條件.replace(/\{(\w+)\}/g, (_, k) => String(row[k])) });
}
const 明細ID = (q: 明細設定, row: Record<string, unknown>) => [...q.條件.matchAll(/\{(\w+)\}/g)].map((x) => `${x[1]}=${row[x[1]!]}`).join(' ');

/**
 * 明細欄位的篩選：值從列表第一列（找不到換下一列，最多 5 列）的明細挑一個真的有的；
 * 篩完筆數 ≥1、不比沒篩多，那一列要在結果裡；結果前 5 列每一列的明細，要有一筆這欄符合（明細也帶同一個條件查，回來的每一筆都要符合）。
 */
async function 明細篩選(api: ListApi, q: 明細設定, o: { base: Record<string, string>; param: string; field: string; lookup: string; matches: (c: unknown, v: string) => boolean; text: (c: unknown) => string; total: number; firstPage: Record<string, unknown>[]; pageSize: number }) {
  const size = q.每頁筆數 ?? o.pageSize;
  const val = (r: Record<string, unknown>) => o.text(cellOf(r, o.field));
  let seed: Record<string, unknown> | undefined; let value = ''; let 有欄 = false;
  for (const r of o.firstPage.slice(0, 5)) {
    const det = (await 明細of(api, q, r).query({}, 1, size)).results;
    有欄 ||= det.some((d) => cellOf(d, o.field) !== undefined);
    const d = det.find((x) => val(x) && !val(x).includes("'"));
    if (d) { seed = r; value = val(d); break; }
  }
  expect(有欄 || !o.firstPage.length, `明細（${q.開啟欄} 開的視窗）的回應裡也沒有「${o.field}」這個欄位`).toBe(true);
  test.skip(!seed, `第一頁前 5 列的明細裡，${o.field} 都沒有值`);
  test.info().annotations.push({ type: '明細', description: `列表沒有「${o.field}」，用「${q.開啟欄}」開的明細查（${q.條件}）：值從 ${明細ID(q, seed!)} 的明細挑「${value}」` });
  const filtered = { ...o.base, [o.param]: value };
  const hit = await api.count(filtered);

  await test.step(`用明細裡真的有的值篩，那一列要在結果裡（${o.param}=「${value}」）`, async () => {
    expect(hit, '資料明明存在，用它明細裡的值篩卻是 0 筆').toBeGreaterThanOrEqual(1);
    expect(hit, '篩選後的筆數不能比沒篩選還多').toBeLessThanOrEqual(o.total);
    if (hit > FIND_SELF_MAX) {
      test.info().annotations.push({ type: '只驗筆數', description: `篩出 ${hit} 筆（> ${FIND_SELF_MAX}），沒有找那一列` });
      return;
    }
    const rows = (await api.query(filtered, 1, hit)).results;
    expect(rows.some((r) => idOf(r) === idOf(seed!)), `篩選結果裡要有拿來當篩選值的那一列（${明細ID(q, seed!)}）`).toBe(true);
  });

  await test.step('篩出來的前 5 列，每一列的明細都要有一筆符合條件', async () => {
    const page1 = (await api.query(filtered, 1, o.pageSize)).results.slice(0, 5);
    const wrong: string[] = [];
    for (const r of page1) {
      const det = (await 明細of(api, q, r).query({ [o.param]: value }, 1, size)).results;
      if (!det.length) wrong.push(`${明細ID(q, r)}：明細裡沒有 ${o.field} 符合「${value}」的`);
      for (const d of det.filter((x) => !o.matches(cellOf(x, o.field), value))) wrong.push(`${明細ID(q, r)}：明細帶同一個條件查，回來 ${o.field}=「${cellOf(d, o.field)}」`);
    }
    expect(wrong, `用 ${o.param}=「${value}」篩，不該出現的資料`).toEqual([]);
  });

  if (o.lookup.includes('contains') && value.length >= 2) {
    await test.step('條件越嚴，筆數越少（前綴的筆數 ≥ 完整值的筆數）', async () => {
      const prefix = value.slice(0, Math.ceil(value.length / 2));
      const loose = await api.count({ ...o.base, [o.param]: prefix });
      expect(hit, `「${prefix}」篩出 ${loose} 筆，更嚴的「${value}」卻篩出 ${hit} 筆`).toBeLessThanOrEqual(loose);
      expect(loose, `「${prefix}」篩出的筆數不能比沒篩選還多`).toBeLessThanOrEqual(o.total);
    });
  }
}

const SEED_RE = /QA-SEED|qa-seed|QA-IPAM|10.99.1.|203.0.113.|198.51.100.|192.0.2.|2001:db8|CMGA01|SRMGA0|UPFA01|"username":"qa_/i;
for (const m of loadPageModels().filter((x) => (!FM || x.config.path.startsWith(`/${FM}/`)) && (!FP.length || FP.includes(x.name)) && ipamOk(x.config.path))) {
  // 沒有分頁籤的頁面 tabs 是空物件 {}（不是 undefined），要看長度，不然一個測試都不會產生
  const tabs = m.config.tabs && Object.keys(m.config.tabs).length ? Object.entries(m.config.tabs) : [['(本頁)', ''] as const];

  const { pageSize } = m;

  test.describe(`${m.name}（後端）`, () => {
    let api: ListApi;
    test.beforeAll(async ({}, testInfo) => {
      api = await ListApi.create({
        baseURL: String(testInfo.project.use.baseURL),
        storageStatePath: AUTH_FILE,
        listApi: m.config.listApi,
        statusParam: m.config.statusParam,
        listBody: m.listMethod === 'POST' ? m.listBody : undefined,
      });
    });
    test.afterAll(async () => api?.dispose());

    // 需要外部資料的頁（metadata「需要外部資料」，scripts/page_blocks/需要外部資料.mjs，11-24 使用者）：先查有沒有資料——有資料照跑；
    // 0 筆或查詢回任何錯誤（含頁面物件沒記 POST body 時的 405）→ 這頁籤所有測試跳過，原因寫「需要外部資料」。其他頁照舊
    const extCheck = new Map<string, Promise<string>>();
    test.beforeEach(async ({}, testInfo) => {
      const hit = tabs.find(([t]) => testInfo.title.startsWith(`${t} ×`)) ?? tabs[0];
      const why = externalReason(m.config.path, hit[0]);
      if (!why) return;
      if (!extCheck.has(hit[0])) extCheck.set(hit[0], (async () => {
        try {
          const n = await api.count(hit[1] && m.config.statusParam ? { [m.config.statusParam]: String(hit[1]) } : {});
          return n ? '' : `需要外部資料：${why}（目前沒有資料）`;
        } catch { return `需要外部資料：${why}（目前查不到資料）`; } // 原始錯誤不寫進原因：結果要給人看（11-24）
      })());
      const skip = await extCheck.get(hit[0])!;
      test.skip(!!skip, skip);
    });

    // ── 種子精確檢查（契約_篩選用種子精確檢查.md，11-18 使用者：篩選要用種子；不能自己建的寫「需要外部資料」）──
    // 每個頁籤先找出種子（任一 contains 篩選欄位用種子標記篩），再用種子自己的值篩：同頁籤該出現的種子一筆不少、別頁籤的種子不混進來。
    // 找不到種子的頁籤：metadata「需要外部資料」有寫原因＝顯示「需要外部資料」；沒寫＝紅（逼人補種子或補原因）
    const seedsByTab = new Map<string, Record<string, unknown>[]>();
    const findSeeds = async (status: string) => {
      const key = status || '';
      if (seedsByTab.has(key)) return seedsByTab.get(key)!;
      const base: Record<string, string> = status && m.config.statusParam ? { [m.config.statusParam]: status } : {};
      const got = new Map<string, Record<string, unknown>>();
      for (const f of m.fields) {
        if (!f.param || !lookupOf(f.param).lookup.includes('contains') && !/like|%/i.test(f.param)) continue;
        for (const mark of SEED_MARKS) {
          if (m.listMethod === 'POST' && mark.includes("'")) continue;
          let n = 0;
          try { n = await api.count({ ...base, [f.param]: mark }); } catch (e) { test.info().annotations.push({ type: '找種子查詢失敗', description: `${f.param}=${mark}：${String(e).slice(0, 120)}` }); break; }
          if (!n || n > 300) continue;
          for (const r of (await api.query({ ...base, [f.param]: mark }, 1, n)).results) {
            if (!SEED_RE.test(JSON.stringify(r))) continue;
            got.set(String(r.id ?? JSON.stringify(r)), r);
          }
        }
      }
      // 退路：種子名稱不在可模糊搜尋的欄位（滲透測試報告的 hostname、範本名稱…）→ 資料不多（≤3000）就整批讀回來找
      if (!got.size) {
        const total = await api.count(base);
        if (total && total <= 3000) for (const r of (await api.query(base, 1, total)).results) if (SEED_RE.test(JSON.stringify(r))) got.set(String(r.id ?? JSON.stringify(r)), r);
      }
      seedsByTab.set(key, [...got.values()]);
      return seedsByTab.get(key)!;
    };
    // 樹狀頁（納管網段配發狀態、個人IP配發狀態查詢）：頁面物件沒有篩選欄位，但 API 收 network=。
    // 11-20 使用者：篩網段後檢查種子節點在樹上。種子網段 10.99.1.0/28「QA-SEED 網段A」（seed_asset.mjs）
    if (/nt-ip-status-tree/.test(m.config.listApi || '')) {
      test('(本頁) × 種子精確（樹）', async () => {
        const seg = (r: any) => String(r?._segment?.Description ?? '');
        const hit = (await api.query({ network: '10.99.1' }, 1, 200)).results as any[];
        expect(hit.filter((r) => /QA-SEED/.test(seg(r))).map((r) => r.title), '篩 network=10.99.1，種子網段 10.99.1.0 要在樹上').toContain('10.99.1.0');
        // 一路的上層節點也要在（樹從 10.x.x.x → 10.99.x.x → 10.99.1.0）
        expect(hit.map((r) => r.title)).toEqual(expect.arrayContaining(['10.x.x.x', '10.99.x.x', '10.99.1.0']));
        const miss = (await api.query({ network: '10.98.254' }, 1, 200)).results as any[];
        expect(miss.filter((r) => /QA-SEED/.test(seg(r))).map((r) => r.title), '篩別的網段，種子網段不該混進來').toEqual([]);
        test.info().annotations.push({ type: '種子', description: `篩 10.99.1 得 ${hit.length} 個節點，種子網段在樹上` });
      });
    }
    for (const [tab, status] of tabs) {
      test(`${tab} × 種子精確`, async () => {
        // IPAM 限流：ListApi 遇 429 會等再重試，最壞要好幾分鐘，時間給 3 倍（11-20 Critic）
        test.slow(/^\/ipam/.test(m.config.path));
        // 種子精確每次查詢都自己帶 size（count 用 1、取資料用篩出的筆數），不需要錄製紀錄的每頁筆數（11-20：原本照抄關係檢查的條件，16 頁白白略過）
        test.skip(!m.fields.some((f) => f.param), `頁面物件沒有後端篩選欄位（${!m.fields.length ? '這頁沒有篩選面板' : '篩選參數沒對上，要補 pom/models 的 param'}），種子精確不適用`);
        let seeds: Record<string, unknown>[];
        try { seeds = await findSeeds(status); } catch (e) {
          if (e instanceof NotListShapeError) test.skip(true, `${e.message}，這套檢查不適用`);
          // 已知要外部資料的頁，查詢本身就會失敗（資產弱點查詢 500：表不存在）→ 照清單顯示原因，不當成紅
          const why = externalReason(m.config.path, tab);
          test.skip(!!why, `需要外部資料：${why}（查詢回：${String(e).slice(0, 80)}）`);
          throw e;
        }
        const base: Record<string, string> = status && m.config.statusParam ? { [m.config.statusParam]: status } : {};
        // 需要外部資料的頁（12-16 使用者）：種子建不出來，但有真資料（資產CPE查詢 971 筆）→ 拿列表第一筆當種子（不寫死），
        // 用它的值篩：那一筆要在、篩出來每一列都符合。沒資料的頁 beforeEach 已經跳過
        const 外部 = !seeds.length ? externalReason(m.config.path, tab) : undefined;
        if (外部) seeds = (await api.query(base, 1, 1)).results.slice(0, 1);
        if (!seeds.length) expect(seeds.length, `「${m.name} › ${tab}」找不到種子資料，也沒寫在頁面 metadata「需要外部資料」：要補種子，或寫「需要外部資料」的原因`).toBeGreaterThan(0);
        const mine = new Set(seeds.map(idOf));
        // 別的頁籤的種子（同一支 API、這頁籤沒有的）：用這頁籤的值篩時不該混進來
        const others = new Set<string>();
        for (const [, st] of tabs) if (st !== status) for (const r of await findSeeds(st)) if (!mine.has(idOf(r))) others.add(idOf(r));
        let checked = 0;
        for (const f of m.fields) {
          if (!f.param) continue;
          const { field, matches, text } = lookupOf(f.param);
          // 陣列欄位（範本的 GCB ID 有好幾條）拿單一個值篩，整串「A,B」本來就篩不到（11-18 資產組態範本管理 誤報）
          const vals = [...new Set(seeds.flatMap((r) => { const c = cellOf(r, field); return (Array.isArray(c) ? c.slice(0, 1) : [c]).map(text); }).filter((v) => v && !(m.listMethod === 'POST' && v.includes("'"))))].slice(0, 2);
          for (const v of vals) {
            const n = await api.count({ ...base, [f.param]: v });
            if (n > 500) { test.info().annotations.push({ type: '只驗筆數', description: `${f.label}=「${v}」篩出 ${n} 筆，太多沒逐筆比對` }); continue; }
            const rows = n ? (await api.query({ ...base, [f.param]: v }, 1, n)).results : [];
            const ids = new Set(rows.map(idOf));
            const want = seeds.filter((r) => matches(cellOf(r, field), v)).map(idOf);
            // 驗收用（契約 Done gate 5）：SEED_EXACT_SELFTEST=1 假裝多一筆種子該出現，檢查必須變紅
            if (process.env.SEED_EXACT_SELFTEST && !checked) want.push('SELFTEST-假種子');
            await test.step(`${f.label}=「${v}」：${外部 ? '第一筆在、每一列都符合' : '該在的種子都在、別頁籤的種子沒混進來'}`, async () => {
              expect(want.filter((id) => !ids.has(id)), `用${外部 ? '列表第一筆' : '種子'}自己的值篩，這幾筆不見了（id）`).toEqual([]);
              expect([...ids].filter((id) => others.has(id)), `別的頁籤的種子混進「${tab}」（id）`).toEqual([]);
              if (外部) expect(rows.filter((r) => !matches(cellOf(r, field), v)).map((r) => `${idOf(r)}：${JSON.stringify(cellOf(r, field))}`), `篩「${v}」，每一列的 ${field} 都要符合（共 ${n} 列）`).toEqual([]);
            });
            checked++;
          }
        }
        test.skip(!!外部 && !checked, `需要外部資料（${外部}）：列表第一筆沒有能拿來篩的值`);
        test.info().annotations.push({ type: '種子', description: 外部 ? `「${tab}」需要外部資料（${外部}）：拿列表第一筆當種子，精確比對 ${checked} 次` : `「${tab}」找到 ${seeds.length} 筆種子，精確比對 ${checked} 次` });
      });
    }

    for (const [tab, status] of tabs) {
      for (const f of m.fields) {
        test(`${tab} × ${f.label}`, async () => {
          test.skip(!f.param, `「${f.label}」沒有觀察到對應的 API 參數（見 pom/review/${m.name}.md）`);
          test.skip(!pageSize, `頁面 metadata 沒有「每頁筆數」（前端查 ${m.config.listApi} 每頁幾筆），不敢不帶 size 直接查（可能整張表回傳）`);
          const param = f.param!;
          const { field, matches, lookup, text } = lookupOf(param);
          const cell = (r: Record<string, unknown>) => cellOf(r, field);
          const base: Record<string, string> = status && m.config.statusParam ? { [m.config.statusParam]: status } : {};

          // 從當下的資料挑一筆「這個欄位有值」的真實資料當篩選值
          let total: number;
          try {
            total = await api.count(base);
          } catch (e) {
            if (e instanceof NotListShapeError) test.skip(true, `${e.message}，這套檢查不適用`);
            throw e;
          }
          test.skip(total === 0, `「${tab}」目前沒有資料，這個篩選驗不到（不是通過）`);
          const firstPage = (await api.query(base, 1, pageSize)).results;
          const 明細們 = m.listMethod === 'POST' && firstPage.every((r) => cell(r) === undefined) ? Object.values(pageMeta(m.config.path)?.明細查詢 ?? {}) : [];
          if (明細們.length) return 明細篩選(api, 明細們[0]!, { base, param, field, lookup, matches, text, total, firstPage, pageSize: pageSize! });
          test.skip(firstPage.every((r) => cell(r) === undefined), `回應裡沒有「${field}」這個欄位（篩選參數跟回應欄位名稱對不上，要人看 pom/review/${m.name}.md）`);
          // POST 查詢的條件是字串拼出來的，值有單引號會把條件弄壞，挑別筆
          const usable = (r: Record<string, unknown>) => {
            const v = text(cell(r));
            return !!v && !(m.listMethod === 'POST' && v.includes("'"));
          };
          const sampleRow = firstPage.find(usable);
          test.skip(!sampleRow, `「${tab}」第一頁的 ${field} 都沒有值`);
          // 欄位是陣列（資產組態範本管理 gcb_ids=["A","B"]）：String() 會變「A,B」，後端逐項比對永遠 0 筆（11-24 假失敗），取第一項
          const raw = cell(sampleRow!);
          const value = text(raw);
          const filtered = { ...base, [param]: value };
          const hit = await api.count(filtered);

          const page1 = (await api.query(filtered, 1, pageSize)).results;

          await test.step(`用真實存在的值篩，要找到它自己，而且內容一模一樣（${param}=「${value}」）`, async () => {
            expect(hit, `資料明明存在，用它自己的值篩卻是 0 筆`).toBeGreaterThanOrEqual(1);
            expect(hit, '篩選後的筆數不能比沒篩選還多').toBeLessThanOrEqual(total);
            // 那一筆不一定排在第一頁：篩出來不多時一次抓完找它；太多就只驗筆數（不整批抓）
            if (hit > FIND_SELF_MAX) {
              test.info().annotations.push({ type: '只驗筆數', description: `${param}=「${value}」篩出 ${hit} 筆（> ${FIND_SELF_MAX}），沒有逐欄比對那一筆` });
              return;
            }
            const rows = hit <= page1.length ? page1 : (await api.query(filtered, 1, hit)).results;
            // 有 id 用 id 找；沒有 id 的回應（有些查詢 API）就找整筆一模一樣的
            const self = 'id' in sampleRow!
              ? rows.find((r) => String(r.id) === String(sampleRow!.id))
              : rows.find((r) => JSON.stringify(r) === JSON.stringify(sampleRow));
            expect(self, `篩選結果裡要有拿來當篩選值的那一筆（${'id' in sampleRow! ? `id=${sampleRow!.id}` : '整筆比對'}）`).toBeDefined();
            expect(self, '篩出來的那一筆，每個欄位都要跟沒篩選時查到的一模一樣').toEqual(sampleRow);
          });

          await test.step('篩出來的第一頁，每一筆都要符合條件', async () => {
            const wrong = page1.filter((r) => !matches(cell(r), value)).map((r) => `id=${r.id} ${field}=「${cell(r)}」`);
            expect(wrong, `用 ${param}=「${value}」篩，不該出現的資料`).toEqual([]);
          });

          if (lookup.includes('contains') && value.length >= 2) {
            await test.step('條件越嚴，筆數越少（前綴的筆數 ≥ 完整值的筆數）', async () => {
              const prefix = value.slice(0, Math.ceil(value.length / 2));
              const loose = await api.count({ ...base, [param]: prefix });
              expect(hit, `「${prefix}」篩出 ${loose} 筆，更嚴的「${value}」卻篩出 ${hit} 筆`).toBeLessThanOrEqual(loose);
              expect(loose, `「${prefix}」篩出的筆數不能比沒篩選還多`).toBeLessThanOrEqual(total);
            });
          }
        });
      }
    }
  });
}
