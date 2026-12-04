import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildPrompt, parseReply, chat } from './write_chat.mjs';

test('prompt 帶模組、頁面、規格、對話', () => {
  const p = buildPrompt({ module: '弱點管理', pages: ['弱點描述管理'], history: [{ who: '人', text: '測批量刪除' }], spec: 'V01 規格內容' });
  assert.match(p, /模組：弱點管理；他選的頁面：弱點描述管理/);
  assert.match(p, /V01 規格內容/);
  assert.match(p, /使用者：測批量刪除/);
});

test('ready 但預期結果空 → 不算 ready', () => {
  const r = parseReply('{"reply":"好","ready":true,"需求":{"頁面":["A"],"要測什麼":"勾兩筆按刪除已選","預期結果":""}}');
  assert.equal(r.ready, false);
});

test('三樣齊全 → ready；JSON 前後有雜字也讀得到', () => {
  const r = parseReply('好的\n{"reply":"確認嗎","ready":true,"需求":{"頁面":["弱點描述管理"],"要測什麼":"勾兩筆按刪除已選","預期結果":"兩筆從列表消失"}}\n');
  assert.equal(r.ready, true);
  assert.deepEqual(r.需求.頁面, ['弱點描述管理']);
});

test('AI 沒回 JSON → 原文當回覆、不 ready', () => {
  const r = parseReply('請問要測哪一頁？');
  assert.equal(r.reply, '請問要測哪一頁？');
  assert.equal(r.ready, false);
});

test('最後一句不是使用者 → 擋', async () => {
  await assert.rejects(chat({ module: 'X', pages: [], history: [{ who: 'AI', text: 'hi' }] }, { ask: async () => ({ text: '{}' }) }), /最後一句/);
});

test('chat 把 AI 回覆整理好', async () => {
  const r = await chat({ module: '弱點管理', pages: [], history: [{ who: '人', text: 'test' }] }, { ask: async () => ({ text: '{"reply":"要測哪一頁？","ready":false,"需求":{}}' }) });
  assert.deepEqual(r, { reply: '要測哪一頁？', ready: false, 需求: { 頁面: [], 要測什麼: '', 預期結果: '' } });
});

test('改既有測試＋圖：prompt 附舊測試全文、說有幾張圖；圖只收 state/write_images 底下存在的', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-'));
  fs.mkdirSync(path.join(root, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(root, 'state', 'write_images'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tests', 'a.spec.ts'), "expect(x).toBe('已核可')");
  fs.writeFileSync(path.join(root, 'tests', 'b.spec.ts'), "await page.getByText('已核可')");
  fs.writeFileSync(path.join(root, 'state', 'write_images', 'p1.png'), 'x');
  let got;
  await chat({ module: 'X', pages: [], history: [{ who: '人', text: '應該是待核可' }], edit: 'tests/a.spec.ts|tests/b.spec.ts', images: ['p1.png', 'nope.png', '../evil.png'] },
    { root, imgDir: path.join(root, 'state', 'write_images'), ask: async (p, imgs) => { got = { p, imgs }; return { text: '{"reply":"好","ready":false,"需求":{}}' }; } });
  assert.match(got.p, /改既有測試.*tests\/a\.spec\.ts/);
  assert.match(got.p, /toBe\('已核可'\)/);
  assert.match(got.p, /getByText\('已核可'\)/); // 同一條流程兩支都附上
  assert.match(got.p, /不用問他要改 API 版還是畫面版/);
  assert.match(got.p, /附了 1 張圖/);
  assert.equal(got.imgs.length, 1);
});

// ---- 寫到一半要問人：彈窗對話（11-27）----
const PENDING = { status: '等人決定', module: '系統設定', card: 'QC-41', job: { 工單: '寫測試：系統設定 新增帳號', 背景: '需求：新增帳號後可登入' }, answer: { 問題: '新帳號登入後要看到哪些選單？', 選項: ['全部', '只有首頁'], 建議: '只有首頁' } };

test('問題模式：prompt 帶工單、AI 當時的問題／選項／建議、規格、對話；只要「結論」', async () => {
  let prompt = '';
  const r = await chat({ module: '', job: 'a'.repeat(32), history: [{ who: 'AI', text: '我卡在：新帳號登入後要看到哪些選單？' }, { who: '人', text: '只有首頁跟個人設定' }] },
    { load: async () => PENDING, ask: async (p) => { prompt = p; return { text: '{"reply":"結論：新帳號登入只看到首頁、個人設定。沒問題就按「送出結論」","ready":true,"結論":"新帳號登入後左側選單只有首頁、個人設定"}' }; } });
  assert.match(prompt, /寫測試：系統設定 新增帳號/);
  assert.match(prompt, /你當時的問題：新帳號登入後要看到哪些選單？/);
  assert.match(prompt, /你當時想到的選項：全部／只有首頁/);
  assert.match(prompt, /你當時的建議：只有首頁/);
  assert.match(prompt, /模組：系統設定/); // 模組照流程紀錄，不靠畫面帶
  assert.match(prompt, /使用者：只有首頁跟個人設定/);
  assert.match(prompt, /"結論"/);
  assert.deepEqual(r, { reply: '結論：新帳號登入只看到首頁、個人設定。沒問題就按「送出結論」', ready: true, 結論: '新帳號登入後左側選單只有首頁、個人設定', card: 'QC-41' });
});

test('問題模式：ready 但結論空 → 不算 ready；沒 JSON → 原文當回覆', async () => {
  const run = (text) => chat({ module: '', job: 'a'.repeat(32), history: [{ who: '人', text: 'x' }] }, { load: async () => PENDING, ask: async () => ({ text }) });
  assert.equal((await run('{"reply":"好","ready":true,"結論":""}')).ready, false);
  const r = await run('你是說只有首頁嗎？');
  assert.equal(r.reply, '你是說只有首頁嗎？');
  assert.equal(r.ready, false);
});

test('問題模式：工單已經不在等人（回答過、重跑了）→ 擋，不叫 AI', async () => {
  let asked = false;
  const ask = async () => { asked = true; return { text: '{}' }; };
  for (const s of [null, { ...PENDING, status: '處理中' }, { ...PENDING, answer: { 測試: ['tests/x.spec.ts'] } }]) {
    await assert.rejects(chat({ module: '', job: 'a'.repeat(32), history: [{ who: '人', text: 'x' }] }, { load: async () => s, ask }), /沒有在等你回答/);
  }
  assert.equal(asked, false);
});
