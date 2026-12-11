// node scripts/jobs/dispatch_table.test.mjs：派工對照表 4 種工單各一例會配到、看不懂的不會配到、模糊的交總管
import { matchJob, usesAI } from './dispatch_table.mjs';

let pass = 0, fail = 0;
const t = (name, job, check) => {
  const r = matchJob(job);
  const ok = check(r);
  console.log(`${ok ? '✅' : '❌'} ${name} → ${r.rule || r.why}${r.steps ? `｜${r.steps.join(' ／ ')}` : ''}`);
  ok ? pass++ : fail++;
};

t('重測功能：重測資產管理的網段', { title: '【系統自測M1】核心閉環', context: '重測資產管理的網段' },
  (r) => r.rule === '重測功能' && r.steps.length === 1 && r.steps[0].startsWith('業務流程員|')
    && r.steps[0].includes('tests/specs/_api/資產管理/04_網段.api.spec.ts') && r.steps[0].includes('tests/specs/_flow/資產管理/F20_網段新增刪除.flow.spec.ts'));
t('指定測試路徑', { title: 'M1 補測', context: '重測資產管理網段：tests/specs/_api/資產管理/04_網段.api.spec.ts' },
  (r) => r.rule === '指定測試路徑' && r.steps[0] === '業務流程員|跑寫入測試|tests/specs/_api/資產管理/04_網段.api.spec.ts');
t('改既有測試（背景有「要改的測試：<路徑>」）只配寫測試，不配指定測試路徑', { title: '寫測試：系統設定 改 S02', context: '要改的測試：tests/specs/_api/資產管理/04_網段.api.spec.ts' }, (r) => r.rule === '寫測試');
t('引擎：重測功能、指定測試路徑走固定流程', { title: 'x', context: '重測資產管理的網段' }, (r) => r.engine === '固定流程');
t('引擎：指定測試路徑走固定流程', { title: 'x', context: 'tests/specs/_api/資產管理/04_網段.api.spec.ts' }, (r) => r.engine === '固定流程');
t('引擎：跑一輪走固定流程（11-17 第二批）', { title: 'x', context: '跑一輪資產管理' }, (r) => r.engine === '固定流程');
t('已更版（一頁）', { title: 'M2', context: '.89 更版了，資產管理 › 機房地點管理（/assetsmanager/#/assetsManager/DataCenter）這頁要確認。更版前快照用 state/page-snapshots/_selftest_M2_before' },
  (r) => r.rule === '已更版' && r.engine === '固定流程' && r.steps[0] === '探索員|已更版 /assetsmanager/#/assetsManager/DataCenter');
t('已更版（整個模組，沒網址）', { title: '已更版：資產組態與風險', context: '.89 更版了，資產組態與風險每一頁都要確認' }, (r) => r.rule === '已更版' && r.steps[0] === '探索員|已更版 整個資產組態與風險');
t('已更版（沒網址也沒模組）→ 交總管', { title: '已更版', context: '.89 更版了' }, (r) => r.rule === null);
t('缺陷已修重測', { title: '跑重現測試：資產管理_機房_xxx', context: 'Bug Tracker「資產管理_機房_xxx」狀態改了 → 缺陷員跑重現測試。頁面：https://…；重測方式：tests/specs/_缺陷重現/a.spec.ts' },
  (r) => r.rule === '缺陷已修重測' && r.steps[0] === '缺陷員|跑重現測試：資產管理_機房_xxx');
t('跑一輪（寫了已重置也照收）', { title: '跑一輪資產管理', context: '.89 已重置，跑一輪資產管理' },
  (r) => r.rule === '跑一輪' && r.steps[0] === '探索員|完整一輪（種子自動補齊）');
t('跑一輪沒寫已重置也跑（D41：種子自動補齊）', { title: '跑一輪資產管理', context: '跑一輪資產管理' }, (r) => r.rule === '跑一輪');
t('業務流程：檔名:行號 也認得（IPAM 畫面版）', { title: '業務流程：IPAM建 Pool', context: '測試：tests/specs/_flow/IPAM固網流程.spec.ts:206' }, (r) => r.rule === '指定測試路徑' && r.steps[0].endsWith('IPAM固網流程.spec.ts:206'));
t('看不懂的工單 → 交總管', { title: '幫我看一下那個怪怪的', context: '' }, (r) => r.rule === null);
t('關鍵字找不到測試 → 交總管', { title: 'x', context: '重測資產管理的不存在的功能' }, (r) => r.rule === null);
t('更版兩頁 → 已更版（11-24 起可以多頁）', { title: 'x', context: '.89 更版：/assetsmanager/#/assetsManager/DataCenter、/assetsmanager/#/assetsManager/DeviceOs' }, (r) => r.rule === '已更版' && r.steps[0].includes('DeviceOs'));
t('更版整個模組 → 交總管', { title: 'x', context: '.89 更版，重測資產管理' }, (r) => r.rule === null);

// 12-08：用 AI 的排看板等 qa_runner（有同時上限），不用的開單就跑；不認得的規則要排隊，不能繞過上限
for (const [rule, want] of [['探索幾頁', false], ['寫測試', true], ['規則表沒有這條', true], [undefined, true]]) {
  const ok = usesAI(rule) === want;
  console.log(`${ok ? '✅' : '❌'} usesAI(${rule}) → ${usesAI(rule)}`);
  ok ? pass++ : fail++;
}
// 12-11：標題開頭認得的規則優先，背景是人寫的需求、提到「跑一輪」「更版」「tests/…」也不會變成等人決定
t('寫測試單背景有跑一輪／更版／測試路徑', { title: '寫測試：資產組態與風險 新流程：業務規則 › CPE暨CVE離線更新', context: '需求：更版後要重置後跑一輪，見 tests/specs/_api/IPAM/01_固網.api.spec.ts' },
  (r) => r.rule === '寫測試' && !('anchored' in r));

console.log(`\n${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
