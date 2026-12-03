// flows.mjs：流程清單從測試檔頭「// 流程：…」讀（12-03 起不讀 系統知識/業務流程）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { flowsOf, parseHeader } from './flows.mjs';

test('parseHeader：名稱、代號、頁面、模組、不用；— 當沒有', () => {
  assert.deepEqual(parseHeader('// 流程：IP配發：申請 → 核可｜代號：F01｜頁面：IP配發申請、IP配發許可'),
    { name: 'IP配發：申請 → 核可', code: 'F01', pages: ['IP配發申請', 'IP配發許可'], mods: [], skip: [] });
  assert.deepEqual(parseHeader('  // 流程：匯出｜代號：—｜頁面：—｜模組：IPAM固網管理、IPAM行動網路管理｜不用：API'),
    { name: '匯出', code: '', pages: [], mods: ['IPAM固網管理', 'IPAM行動網路管理'], skip: ['API'] });
  assert.equal(parseHeader("test('流程：x', () => {})"), null);
});

test('flowsOf：API／畫面版合成一條、IPAM 合檔指到 test 那一行、模組照資料夾或檔頭、need 看「不用」', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'flows-'));
  const w = (p, s) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), s); };
  const T = 'tests/_agents_trial';
  w(`${T}/_api/資產管理/01_配發.api.spec.ts`, '// 流程：IP配發｜代號：F01｜頁面：IP配發申請\nimport x from "y";\n');
  w(`${T}/_flow/資產管理/F01_配發.flow.spec.ts`, '// 說明\r\n// 流程：IP配發｜代號：F01｜頁面：IP配發許可\r\nimport x from "y";\r\n');
  w(`${T}/_flow/資產管理/F16_匯出.flow.spec.ts`, '// 流程：匯出｜代號：F16｜頁面：IP配發申請｜不用：API\n');
  w(`${T}/_api/資產管理/02_只有API.api.spec.ts`, '// 流程：只有API｜代號：F02｜頁面：—\n');
  w(`${T}/資產盤點/盤點.spec.ts`, '// 流程：盤點｜代號：F26｜頁面：—｜模組：資產管理\n');
  w(`${T}/_flow/IPAM固網流程.spec.ts`, 'import x from "y";\n\n// 流程：建 Pool｜代號：P01｜頁面：Pool｜模組：IPAM固網管理\ntest(\'I1建Pool：…\', () => {});\n');
  const f = flowsOf('資產管理', root);
  assert.deepEqual(f.map((x) => x.code), ['F01', 'F02', 'F16', 'F26']);
  assert.deepEqual(f[0], { name: 'IP配發', code: 'F01', api: [`${T}/_api/資產管理/01_配發.api.spec.ts`], flow: [`${T}/_flow/資產管理/F01_配發.flow.spec.ts`], pages: ['IP配發申請', 'IP配發許可'] });
  assert.deepEqual(f[3].flow, [`${T}/資產盤點/盤點.spec.ts`]);
  assert.deepEqual(flowsOf('資產管理', root, ['IP配發許可', 'IP配發申請'])[0].pages, ['IP配發許可', 'IP配發申請'], 'names 給了就照它的順序');
  assert.deepEqual(flowsOf('資產管理', root, [], { all: true }).map((x) => [x.code, x.need]), [['F01', []], ['F02', ['畫面']], ['F16', []], ['F26', ['API']]]);
  assert.deepEqual(flowsOf('IPAM固網管理', root)[0].flow, [`${T}/_flow/IPAM固網流程.spec.ts:4`]);
  assert.deepEqual(flowsOf('IPAM行動網路管理', root), []);
  fs.rmSync(root, { recursive: true, force: true });
});
