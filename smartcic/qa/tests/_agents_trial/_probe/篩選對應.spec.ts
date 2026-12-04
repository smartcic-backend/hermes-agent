// 篩選對應實測（唯讀，11-26）：給「畫面版篩選每頁獨立」的產生器（scripts/pom-gen/gen_filter_specs.mjs）收資料。
// 每頁 × 每個頁籤：表頭、總筆數、篩選面板所有欄位（文字／下拉／勾選／日期…）、下拉選項；
// 每個文字／下拉欄位實際篩一次，記下哪幾欄的每一列都包含篩選值（＝這個欄位對到的表格欄）。
// 只在 FILTER_PROBE=1 時跑（不會混進每輪測試）。結果寫 state/filter_probe/<頁名>.json。
//   FILTER_PROBE=1 FILTER_IPAM=skip npx playwright test --project=agents-trial tests/_agents_trial/_probe --workers=5
//   FILTER_PROBE=1 FILTER_IPAM=only npx playwright test --project=agents-trial tests/_agents_trial/_probe --workers=1（IPAM 有限流）
//   只跑某幾頁：FILTER_PAGES=IP配發申請、帳號管理
//   只補日期（11-26）：FILTER_PROBE_KIND=日期 → 不重篩文字／下拉，日期結果併進原本的 <頁名>.json（頁籤.<頁籤>.日期）
import { test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { ListPage } from '../../../pom/lib/ListPage';
import { ListApi } from '../../../pom/lib/ListApi';
import { loadPageModels, lookupOf, cellOf } from '../../../pom/lib/models';
import { 等畫面穩定, 日子 as ymdOf } from '../_data/篩選畫面/_lib';

const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.join(ROOT, 'state', 'filter_probe');
const AUTH_FILE = path.join(ROOT, 'playwright', '.auth', 'agents-admin.json');
const FP = (process.env.FILTER_PAGES || '').split(/[、,]/).map((s) => s.trim()).filter(Boolean);
const ipamOk = (p: string) => (process.env.FILTER_IPAM === 'only' ? /^\/ipam/.test(p) : process.env.FILTER_IPAM === 'skip' ? !/^\/ipam/.test(p) : true);
const SEED_RE = /QA-SEED|qa-seed|QA-IPAM|qa_|10\.99\.1\.|203\.0\.113\.|198\.51\.100\.|192\.0\.2\.|2001:db8/i;
const SKIP_HEAD = (h: string) => !h || /^(功能|操作|大頭貼)$/.test(h);
const KIND = (process.env.FILTER_PROBE_KIND || '').split(/[、,]/).filter(Boolean);
const 要測 = (k: string) => !KIND.length || KIND.includes(k);
const norm = (t: string) => String(t || '').replace(/^請(輸入|選擇)/, '').replace(/\s+/g, '').toLowerCase();

type 欄紀錄 = { 名稱: string; 種類: string; 參數?: string | null; 值?: string; 值來源?: string; 篩選前?: number; 篩選後?: number | null; 列數?: number; 對到的欄?: string[]; 選項?: string[]; 錯誤?: string; 備註?: string };

// 面板裡每個欄位的名稱與種類（DOM 判斷），補頁面物件沒記的勾選／日期欄
async function 面板欄位(page: Page): Promise<{ 名稱: string; 種類: string }[]> {
  const panel = page.getByRole('tooltip').filter({ has: page.getByRole('button', { name: '確認', exact: true }) });
  return panel.locator('.el-form-item').evaluateAll((items) => items.map((it) => {
    const label = (it.querySelector('.el-form-item__label')?.textContent || it.querySelector('input')?.getAttribute('placeholder') || it.querySelector('.el-select__placeholder, .el-select__selected-item')?.textContent || (it as HTMLElement).innerText.split('\n')[0] || '').replace(/[：:*\s]+$/g, '').trim();
    const kind = it.querySelector('.el-date-editor') ? '日期' : it.querySelector('.el-cascader') ? '階層下拉' : it.querySelector('.el-select') ? '下拉' : it.querySelector('.el-checkbox, .el-radio') ? '勾選' : it.querySelector('input, textarea') ? '文字' : '其他';
    return { 名稱: label, 種類: kind };
  }));
}

// 後端拿這個欄位的真實值：先找種子（含標記的列），沒有就第一筆有值的
async function 後端取值(api: ListApi | null, base: Record<string, string>, param: string | null | undefined): Promise<{ 值: string; 來源: string } | null> {
  if (!api || !param || /\{v\}/.test(param)) return null;
  const field = lookupOf(param).field;
  const rows = (await api.query(base, 1, 200).catch(() => ({ results: [] as any[] }))).results as Record<string, unknown>[];
  const val = (r: Record<string, unknown>) => { const c = cellOf(r, field); return String((Array.isArray(c) ? c[0] : c) ?? '').trim(); };
  const seed = rows.find((r) => val(r) && SEED_RE.test(JSON.stringify(r)));
  if (seed) return { 值: val(seed), 來源: '後端種子列' };
  const any = rows.find((r) => val(r));
  return any ? { 值: val(any), 來源: '後端第一筆有值的列' } : null;
}

function 吻合的欄(heads: string[], rows: string[][], v: string): string[] {
  const want = v.toLowerCase();
  if (!rows.length) return [];
  return heads.filter((h, i) => !SKIP_HEAD(h) && rows.every((r) => (r[i] ?? '').toLowerCase().includes(want)));
}

for (const m of loadPageModels().filter((x) => (x.config.filterOpener || x.keyword) && (!FP.length || FP.includes(x.name)) && ipamOk(x.config.path))) {
  test(`實測 ${m.name}`, async ({ page }, testInfo) => {
    test.skip(!process.env.FILTER_PROBE, '只在 FILTER_PROBE=1 時跑');
    test.setTimeout(20 * 60_000);
    const tabs = m.config.tabs && Object.keys(m.config.tabs).length ? Object.keys(m.config.tabs) : ['(本頁)'];
    const outFile = path.join(OUT, `${m.name.replace(/[/:*?"<>|]/g, "_")}.json`);
    // 只補某種欄位：其他資料沿用上次實測
    const prev: any = KIND.length && fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : null;
    const out: any = { 頁名: m.name, 路徑: m.config.path, 列表API: m.config.listApi, 查詢方式: m.listMethod, 前端篩選: !m.config.listApi || !!m.config.frontendFilter, 關鍵字框: m.keyword ?? null, 有進階篩選: !!m.config.filterOpener, 實測時間: new Date().toISOString(), 頁籤: {} };
    const api = m.config.listApi ? await ListApi.create({ baseURL: String(testInfo.project.use.baseURL), storageStatePath: AUTH_FILE, listApi: m.config.listApi, statusParam: m.config.statusParam ?? undefined, listBody: m.listMethod === 'POST' ? m.listBody : undefined }).catch(() => null) : null;
    const p = new ListPage(page, m.config);
    try {
      for (const tab of tabs) {
        const rec: any = prev?.頁籤?.[tab] ? { ...prev.頁籤[tab] } : { 欄位: [] as 欄紀錄[] };
        out.頁籤[tab] = rec;
        const open = async () => {
          await p.開啟();
          if (tab !== '(本頁)') await p.切換分頁(tab);
          // 前端篩選頁的「共 N 列」開頁後才補上：等到不是 0（最多 8 秒；真的沒資料就是 0）
          for (let i = 0; i < 16 && !(await p.讀取總筆數().catch(() => 0)); i++) await page.waitForTimeout(500);
        };
        let first: string[][] = [];
        try {
          await open();
          rec.表頭 = await p.讀取表頭();
          rec.總筆數 = await p.讀取總筆數().catch(() => null);
          first = await p.讀取資料列();
          rec.第一頁列數 = first.length;
          rec.樣本 = first.slice(0, 3);
          if (!m.config.filterOpener) continue;
          await p.打開篩選();
          rec.面板 = await 面板欄位(page);
          await page.keyboard.press('Escape');
        } catch (e) { rec.錯誤 = String(e).split('\n')[0]; continue; }

        const status = tab === '(本頁)' ? '' : String((m.config.tabs as any)?.[tab] ?? '');
        const base: Record<string, string> = status && m.config.statusParam ? { [m.config.statusParam]: status } : {};
        const heads: string[] = rec.表頭;
        for (const f of 要測('文字') || 要測('下拉') ? m.fields : []) {
          const r: 欄紀錄 = { 名稱: f.label, 種類: f.kind === 'select' ? '下拉' : '文字', 參數: f.param };
          rec.欄位.push(r);
          if (!rec.總筆數) { r.備註 = '這個頁籤沒有資料，篩不了'; continue; }
          try {
            // 候選值以「畫面表格看得到的值」為主（11-26：頁面常自帶前提——只看某狀態、某維運人員——
            // 從後端不帶條件拿的值不在畫面範圍內，篩完 0 列被誤判）。同名欄優先、種子列優先；後端值只當最後備用。
            const cands: { 值: string; 來源: string }[] = [];
            const usable = (x: string) => x && x.length <= 40 && /[\p{L}\p{N}]/u.test(x) && !/^(是|否|—|-|N\/A)$/i.test(x);
            const order = heads.map((h, i) => ({ h, i })).filter(({ h }) => !SKIP_HEAD(h)).sort((a, b) => Number(norm(b.h) === norm(f.label)) - Number(norm(a.h) === norm(f.label)));
            const seedFirst = [...first].sort((a, b) => Number(SEED_RE.test(b.join(' '))) - Number(SEED_RE.test(a.join(' '))));
            for (const { h, i } of order) {
              const v = seedFirst.map((row) => (row[i] ?? '').trim().split(/\n/)[0]!.trim()).find(usable);
              if (v && !cands.some((c) => c.值 === v)) cands.push({ 值: v, 來源: `表格「${h}」欄（${SEED_RE.test(seedFirst[0]?.join(' ') ?? '') ? '種子列優先' : '第一個有值的列'}）` });
            }
            const be = await 後端取值(api, base, f.param);
            // 沒有同名欄（退回說明↔退回原因）：後端這個欄位的值排第二，比拿別欄的值亂試準
            if (be && !cands.some((c) => c.值 === be.值)) cands.splice(order[0] && norm(order[0].h) === norm(f.label) ? 1 : 0, 0, be);
            if (f.kind === 'select') {
              const opts = (await p.讀取下拉選項(f.label)).map((o) => o.trim());
              r.選項 = opts.slice(0, 50);
              const bare = opts.map((o) => o.replace(/\(.*\)$/, '').trim()).filter(Boolean);
              // 下拉只能選選項：表格裡出現過的選項（同名欄優先）→ 後端值對到的選項 → 第一個選項
              // 有同名欄就只從同名欄挑（11-26 個人IP資產查詢：二級維運挑到一級維運欄的 danielhtlin，篩完 0 列被當可能缺陷）
              const sameCols = order.filter(({ h }) => norm(h) === norm(f.label));
              const inTable = (sameCols.length ? sameCols : order).flatMap(({ i }) => bare.filter((o) => first.some((row) => (row[i] ?? '').replace(/\(.*\)$/, '').trim() === o || (row[i] ?? '').includes(`${o}(`))));
              const picks = [...new Set([...inTable, ...(be ? bare.filter((o) => o.toLowerCase().startsWith(be.值.toLowerCase())) : []), ...bare.slice(0, 1)])].slice(0, 3);
              cands.splice(0, cands.length, ...picks.map((o) => ({ 值: o, 來源: inTable.includes(o) ? '下拉選項（表格有出現）' : '下拉選項' })));
            }
            if (!cands.length) { r.備註 = '找不到可以拿來篩的值'; continue; }
            // 最多試 5 個候選值，找到吻合的欄就停
            // 加速（11-26）：頁籤只開一次，每試一個值後「移除全部篩選」復原，不重開頁面；出錯才重開
            // 每次篩選最多等 25 秒（ListPage 預設等列表回應 120 秒：頁面物件沒參數的欄位、前端擋格式的值會白等，11-26 一頁 6 分鐘）
            const within = <T,>(pr: Promise<T>) => Promise.race([pr, new Promise<never>((_, ng) => setTimeout(() => ng(new Error('篩選後 25 秒沒有查詢回應（頁面物件沒錄到這個欄位的參數，或前端擋了這個值）')), 25_000))]);
            for (const c of cands.slice(0, 3)) {
              if (r.對到的欄?.length) break;
              await within(f.kind === 'select' ? p.篩選下拉(f.label, c.值) : p.篩選文字(f.label, c.值));
              await 等畫面穩定(p);
              const rows = await p.讀取資料列();
              Object.assign(r, { 值: c.值, 值來源: c.來源, 篩選前: rec.總筆數, 篩選後: await p.讀取總筆數().catch(() => null), 列數: rows.length, 對到的欄: 吻合的欄(heads, rows, c.值) });
              // 每次嘗試都留紀錄（以前只留最後一次，看不出第一個值為什麼沒對上）
              ((r as any).嘗試 ??= []).push({ 值: c.值, 來源: c.來源, 列數: rows.length, 對到的欄: r.對到的欄 });
              await within(p.移除全部篩選()).catch(() => open());
            }
          } catch (e) { r.錯誤 = String(e).split('\n')[0]!.slice(0, 300); await open().catch(() => {}); }
        }
        // 日期欄位（11-26）：表格上像日期的欄逐一當候選（同名欄優先），拿那欄第一列（種子列優先）的日子當起訖篩，
        // 記下篩完每一列都是那天的欄（＝對到的欄）、請求帶了哪些含那天的參數
        if (要測('日期')) {
          rec.日期 = [];
          for (const x of (rec.面板 || []).filter((y: any) => y.種類 === '日期')) {
            const r: any = { 名稱: x.名稱 };
            rec.日期.push(r);
            if (!rec.總筆數) { r.備註 = '這個頁籤沒有資料，篩不了'; continue; }
            const seedFirst = [...first].sort((a, b) => Number(SEED_RE.test(b.join(' '))) - Number(SEED_RE.test(a.join(' '))));
            const cols = heads.map((h, i) => ({ h, i })).filter(({ h, i }) => !SKIP_HEAD(h) && first.some((row) => ymdOf(row[i] ?? '')))
              .sort((a, b) => Number(norm(b.h) === norm(x.名稱)) - Number(norm(a.h) === norm(x.名稱)));
            if (!cols.length) { r.備註 = '表格沒有像日期的欄'; continue; }
            const within = <T,>(pr: Promise<T>) => Promise.race([pr, new Promise<never>((_, ng) => setTimeout(() => ng(new Error('篩選後 25 秒沒有查詢回應')), 25_000))]);
            try {
              for (const { h, i } of cols.slice(0, 4)) {
                const day = seedFirst.map((row) => ymdOf(row[i] ?? '')).find(Boolean)!;
                const url = await within(p.篩選日期(x.名稱, day, day));
                await 等畫面穩定(p);
                const rows = await p.讀取資料列();
                const hit = heads.filter((hh, j) => !SKIP_HEAD(hh) && rows.length > 0 && rows.every((row) => ymdOf(row[j] ?? '') === day));
                const 參數 = url ? [...new URL(url).searchParams].filter(([, v]) => v.includes(day)).map(([k, v]) => `${k}=${v}`) : [];
                (r.嘗試 ??= []).push({ 欄: h, 值: day, 列數: rows.length, 對到的欄: hit, 參數 });
                Object.assign(r, { 值: day, 值來源: `表格「${h}」欄`, 篩選前: rec.總筆數, 篩選後: await p.讀取總筆數().catch(() => null), 列數: rows.length, 對到的欄: hit, 參數 });
                await within(p.移除全部篩選()).catch(() => open());
                if (hit.includes(h)) break;
              }
            } catch (e) { r.錯誤 = String(e).split('\n')[0]!.slice(0, 300); await open().catch(() => {}); }
          }
        }
      }
    } finally { await api?.dispose(); }
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(out, null, 2), 'utf8');
  });
}
