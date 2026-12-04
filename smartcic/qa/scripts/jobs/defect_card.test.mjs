// node scripts/jobs/defect_card.test.mjs：缺陷員卡「腳本查好、AI 只回一行 JSON、腳本代做」（D37）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'defect-card-'));
// 假 hermes：kanban create 回固定卡號（重開卡那條用）
const fakeH = path.join(tmp, 'fake_hermes.mjs');
fs.writeFileSync(fakeH, "const a=process.argv.slice(2); if(a[0]==='kanban'&&a[1]==='create'){console.log(JSON.stringify({id:'t_retry1'}));} else console.log('[]');");
process.env.HERMES_BIN = fakeH;
process.env.QA_STATE_ROOT = tmp;
const { prepare, parseAnswer, applyAnswer, pageOf } = await import('./defect_card.mjs');

let pass = 0, fail = 0;
const t = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? `｜${extra}` : ''}`); ok ? pass++ : fail++; };

const OPT = { 模組: ['資產管理', 'IPAM固網管理'], 類型: ['功能邏輯', '輸入驗證', '權限'] };
const LINE = '【系統自測M1】資產管理 › 網段管理 種子網段 192.0.2.0 的位置要是「M1自測機房」（_agents_trial/_api/資產管理/04b_網段_自測新失敗.api.spec.ts:5）';
const h = { card: 't_flow1', trace: 'test-results/x', failed: [LINE], failedSig: ['Expected: "M1自測機房" Received: "QA-SEED-機房A"'], body: '工單：41674f4b404281bc9cebd9ac06e6615d\n模組代碼：assetsmanager' };

// 1. 頁面從測試名抽
const pg = pageOf(LINE, '資產管理');
t('測試名抽出「資產管理 › 網段管理」', pg.module === '資產管理' && pg.page === '網段管理', JSON.stringify(pg));

// 2. prepare：查重、頁面、失敗訊息、合法類型、格式都在卡上；模組是中文、不是 assetsmanager
let searched = '';
const { text, meta } = prepare(h, { options: OPT, search: (q) => { searched = q; return []; } });
t('卡上有中文頁面', text.includes('頁面：資產管理 › 網段管理'));
t('卡上有失敗訊息（Expected／Received）', text.includes('Received: "QA-SEED-機房A"'));
t('查重用頁面＋檔名當關鍵字、結果寫在卡上', searched === '網段管理|04b_網段_自測新失敗.api' && text.includes('查無'), searched);
t('卡上有合法類型', text.includes('合法類型：功能邏輯、輸入驗證、權限'));
t('卡上有回答格式、不叫它下指令', text.includes('只要回一行 JSON') && !/node(\.exe)? scripts\/bug_tracker/.test(text));
t('meta 記中文模組', meta.fails[0].module === '資產管理' && meta.moduleName === '資產管理');
const found = prepare(h, { options: OPT, search: () => [{ id: 'a'.repeat(32), title: '資產管理_網段管理_舊的', status: '待核對', test: '' }] });
t('查重找到的筆數、標題、id 寫在卡上', found.text.includes('找到 1 筆') && found.text.includes('資產管理_網段管理_舊的') && found.text.includes('a'.repeat(32)));

// 3. parseAnswer
const good = '{"失敗":1,"類別":"第6類","動作":"建單","標題":"資產管理_網段管理_種子網段位置不對","類型":"功能邏輯","前後端":"後端","說明":"預期 M1自測機房，實際 QA-SEED-機房A","缺陷id":""}';
t('合格答案解析成功', parseAnswer(good, meta, OPT).ok);
t('前後有雜字也抓得到 JSON', parseAnswer(`好的：\n${good}\n完成`, meta, OPT).ok);
t('沒有 JSON → 不合格', !parseAnswer('第 6 類，已建單', meta, OPT).ok);
t('動作亂寫 → 不合格', !parseAnswer(good.replace('"建單"', '"開單"'), meta, OPT).ok);
t('標題不是 模組_頁面_問題 → 不合格', !parseAnswer(good.replace('資產管理_網段管理_種子網段位置不對', '網段位置不對'), meta, OPT).ok);
t('類型不合法 → 不合格', !parseAnswer(good.replace('"功能邏輯"', '"test"'), meta, OPT).ok);
t('還在但沒缺陷id → 不合格', !parseAnswer('{"失敗":1,"動作":"還在","缺陷id":""}', meta, OPT).ok);

// 4. applyAnswer（dry）：建單參數用中文模組、頁面、失敗那行
const plan = applyAnswer(parseAnswer(good, meta, OPT).answers, { ...meta, defectCard: 't_def1' }, { dry: true });
t('代建單參數：中文模組、頁面、類型、--test', plan.includes('--module=資產管理') && plan.includes('--page=網段管理') && plan.includes('--type=功能邏輯') && plan.includes('--test=【系統自測M1】'), plan.slice(0, 160));
t('測試預期不合理 → 不建單', applyAnswer([{ 失敗: 1, 動作: '測試預期不合理', 說明: 'x' }], meta).includes('不建單'));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
