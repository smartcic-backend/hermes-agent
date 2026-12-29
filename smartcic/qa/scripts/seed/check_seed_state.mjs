// 業務流程開跑前：資產管理種子資料還是不是種子該有的樣子（只讀，不寫任何資料）。設計_自動化測試架構.md §5.2、§5.3
// 2026-11-10：探索即測試核可了種子的待審單，接著跑的業務流程 5 支假失敗。
// 用法：node scripts/seed/check_seed_state.mjs
// 結束碼：0＝跟種子一致；1＝被改過（印出哪裡不一樣）；2＝查不了（登入失敗、沒有種子網段）
// 該有的樣子跟補種子讀同一份（scripts/lib/asset_seeds.cjs）。
import { list, query, 停 } from './seed_lib.mjs';
import seeds from '../lib/asset_seeds.cjs';
const { 種子IP, IP查詢, IP現況, 種子單, 找種子單 } = seeds;
const P = (path) => ({ app: 'assetsmanager', path });
const 查IP = (條件) => { const q = IP查詢(條件); return query(q.網址, q.內容, P(q.頁)); };

const rows = await 查IP("ip = '%10.99.1.'");
if (!rows.length) await 停('查不了：沒有種子網段 10.99.1.0/28（種子沒建起來）');
rows.push(...await 查IP("ip = '192.0.2.251'"));

const diffs = [];
const 表 = 種子IP(process.env.TEST_USERNAME);
const 寫 = (v) => (v ? `已配發、一級 ${v[0] || '（無）'}、二級 ${v[1] || '（無）'}` : '未配發');
for (const ip of Object.keys(表)) if (!rows.some((r) => r.ip === ip)) diffs.push(`${ip} 不存在`);
for (const r of rows) {
  const want = 表[r.ip]?.最後 ?? null, now = IP現況(r);
  if (JSON.stringify(now) !== JSON.stringify(want)) diffs.push(`${r.ip}：應該是 ${寫(want)}，現在是 ${寫(now)}`);
}
for (const [kind, K] of Object.entries(種子單)) for (const st of Object.keys(K.說明)) {
  if (!(await 找種子單((url, page) => list(url, P(page)), kind, st))) diffs.push(`${K.名稱}單「${st}」頁籤：沒有種子單「${K.說明[st]}」（被核可／退回／抽單了？）`);
}

if (!diffs.length) console.log('✓ 資產管理種子資料跟種子腳本建的一致');
else {
  console.log(`✗ 資產管理種子資料被改過（${diffs.length} 處），跑 node scripts/seed/seed_asset.mjs 補：`);
  for (const d of diffs) console.log(`  - ${d}`);
  process.exitCode = 1;
}
