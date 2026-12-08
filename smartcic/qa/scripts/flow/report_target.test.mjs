// report_target.mjs 的驗證：node --test scripts/flow/report_target.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { attachTarget, bundle } from './report_target.mjs';

import { ROOT } from '../lib/paths.mjs';
// 圖要在專案裡才會內嵌：暫存資料夾放 state/ 底下（不進版控）
const dir = fs.mkdtempSync(path.join(ROOT, 'state', '_rt_test_'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('attach：只給 reports/ 底下的檔；.. 和不存在的擋', () => {
  assert.equal(attachTarget('../.env').error, '路徑不對');
  assert.equal(attachTarget('').error, '路徑不對');
  assert.match(attachTarget('2000-01-01/沒有這個.png').error, /沒有這個檔/);
});

test('bundle：圖片內嵌、子頁接在最後改頁內連結、專案外的連結標成看不到', () => {
  const png = path.join(dir, 'a.png');
  fs.writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const sub = path.join(dir, '子頁.html');
  fs.writeFileSync(sub, `<html><body><h2>子頁內容</h2><img src="${pathToFileURL(png).href}"></body></html>`);
  const main = path.join(dir, '報告.html');
  fs.writeFileSync(main, `<html><body><img src="${pathToFileURL(png).href}"><a href="${pathToFileURL(sub).href}">子頁</a><a href="file:///C:/Windows/win.ini">外面</a></body></html>`);
  const b = bundle(main);
  assert.equal((b.match(/data:image\/png;base64,/g) || []).length, 2);
  assert.match(b, /href="#qa-sub-0"/);
  assert.match(b, /<section id="qa-sub-0"[^>]*>.*子頁內容/s);
  assert.match(b, /data-missing="1"/);
  assert.doesNotMatch(b, /file:\/\/\//);
});

// 12-08：沒有 _run.json 的工單（探索幾頁、跑一輪）按「看報告」會翻流程 log 找報告資料夾；
// tail() 回的是行陣列，之前當字串 .split() → TypeError，辦公室只看到一串錯誤堆疊
test('report：沒有 _run.json、只有流程 log 時不丟錯，回 { error }', async () => {
  const { reportTarget } = await import('./report_target.mjs');
  const flows = path.join(dir, 'flows');
  fs.mkdirSync(flows, { recursive: true });
  const jid = '0123456789abcdef0123456789abcdef';
  fs.writeFileSync(path.join(flows, `${jid}.log`), '[run_job] 完成｜AI 0 次\n✓ 全部通過\n');
  const old = process.env.FLOW_STATE_DIR;
  process.env.FLOW_STATE_DIR = flows;
  try {
    assert.ok(reportTarget(jid, '').error);
  } finally {
    if (old === undefined) delete process.env.FLOW_STATE_DIR; else process.env.FLOW_STATE_DIR = old;
  }
});
