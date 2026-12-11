// fetch_doc_center.mjs／doc_pages.mjs 的單元測試：假的文件中心（不開瀏覽器、不連 .89）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { docFiles, ensureAllDocs, fetchPageDoc } from './fetch_doc_center.mjs';
import { docOfPage, docRows, filesIn, relOfLink } from './doc_pages.mjs';

const TREE = { children: [
  { type: 'dir', filename: '資產管理', children: [{ type: 'dir', filename: 'IP資產使用者功能', children: [{ type: 'file', id: 1, filename: 'IP配發申請.md' }, { type: 'file', id: 2, filename: '沒副檔名' }] }] },
] };
const PAGE = '/assetsmanager/#/assetsManager/userIpAllotment/apply';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dc-'));

test('docFiles：樹攤平、補 .md、/ 分隔', () => {
  assert.deepEqual(docFiles(TREE), [{ id: 1, rel: '資產管理/IP資產使用者功能/IP配發申請.md' }, { id: 2, rel: '資產管理/IP資產使用者功能/沒副檔名.md' }]);
});

test('doc_pages：舊連結切成文件中心相對路徑；頁面清單讀 metadata、依頁名對檔名；給了 files 只認 .89 有的', async () => {
  assert.equal(relOfLink(path.join('文件中心_Markdown文件', '資產管理', 'a.md')), '資產管理/a.md');
  assert.equal(relOfLink(path.join('state', 'doc-center-live', '2026-12-03', '資產管理', 'a.md')), '資產管理/a.md');
  const rows = await docRows({ files: ['資產管理/IP資產使用者功能/IP配發申請.md', '資產管理/資產盤點/資產盤點建立.md', '資產組態與風險/資產組態排程管理.md'] });
  assert.deepEqual(rows.map((r) => r.page).sort(), ['/assetsmanager/#/assetsManager/userIpAllotment/apply', '/assetsmanager/#/confirmRequest', '/gcb/#/gcbSchedule'].sort());
  assert.ok(rows.every((r) => r.rel && !r.rel.startsWith('..') && !('doc' in r)));
  assert.equal((await docOfPage(PAGE, { files: ['資產管理/IP資產使用者功能/IP配發申請.md'] })).rel, '資產管理/IP資產使用者功能/IP配發申請.md');
  assert.equal(await docOfPage(PAGE, { files: ['別的.md'] }), undefined);
});

test('fetchPageDoc：開不了文件中心 → 丟錯寫原因', async () => {
  await assert.rejects(fetchPageDoc(PAGE, { open: async () => { throw new Error('沒有登入狀態檔'); }, outDir: tmp() }), /抓不到 \.89 文件中心：沒有登入狀態檔/);
});

test('ensureAllDocs：全抓、寫清單；今天抓過就沿用；一份都沒抓到 → 丟錯', async () => {
  const out = tmp();
  let opened = 0;
  const open = async () => { opened++; return { tree: TREE, fetchDoc: async (id) => (id === 1 ? '# 一' : '# 二'), close: async () => {} }; };
  await ensureAllDocs({ open, outDir: out });
  assert.deepEqual(filesIn(out).sort(), ['資產管理/IP資產使用者功能/IP配發申請.md', '資產管理/IP資產使用者功能/沒副檔名.md']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, '_清單.json'), 'utf8')).length, 2);
  await ensureAllDocs({ open, outDir: out });
  assert.equal(opened, 1, '今天抓過不再開');
  await assert.rejects(ensureAllDocs({ open: async () => ({ tree: TREE, fetchDoc: async () => { throw new Error('500'); }, close: async () => {} }), outDir: tmp() }), /一份都沒抓到/);
  fs.rmSync(out, { recursive: true, force: true });
});
