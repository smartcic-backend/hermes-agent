// node --test scripts/doc/business_doc_tickets.test.mjs：業務文件轉寫測試單
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tickets } from './business_doc_tickets.mjs';

test('沒測的流程、〔問〕、規則各一張；已有代號的流程、頁面清單不開；CR/tab 拿掉', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bdt-'));
  const w = (p, s) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), s); };
  w('tests/specs/_api/弱點管理/01_a.api.spec.ts', '// 流程：甲｜代號：V01｜頁面：A\n');
  w('系統知識/業務流程/弱點管理.md', '# x\r\n\n## 2. 流程\n\n### V01 甲\n- 步驟\n\n### V02 乙\n- 〔問〕要擋嗎？\t\n\n## 3. 先跳過\n');
  w('系統知識/業務規則/弱點管理.md', '# x\n\n## 頁面\n| a |\n\n## 弱點查詢\n- 〔操作說明〕匯出＝搜尋條件\n');
  const t = tickets({ root });
  assert.deepEqual(t.map((x) => x.kind), ['流程', '問題', '規則']);
  assert.ok(t[0].need.startsWith('V02 乙\n'));
  assert.ok(t[1].need.startsWith('〔問〕V02 要擋嗎？'));
  assert.ok(t.every((x) => !/[\r\t]/.test(x.need) && x.need.length <= 1400 && x.module === '弱點管理'));
});
