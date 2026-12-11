// node --test scripts/knowledge/knowledge.test.mjs：知識庫自動 commit、本機同步
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { commitKnowledge, initStore, isStore, KNOWLEDGE_DIR } from '../lib/knowledge_store.mjs';
import { sync } from './sync.mjs';

const tmpRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), 'kn-'));
const page = (root, mod, name, extra = {}) => { const d = path.join(KNOWLEDGE_DIR(root), mod); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, `${name}.json`), JSON.stringify({ 頁名: name, 網址: `/m/#/${name}`, ...extra })); };

test('知識庫：不是 repo 不 commit；init 後每次寫入 commit 一次、沒變動不 commit', () => {
  const root = tmpRoot();
  page(root, '模', '甲');
  assert.equal(commitKnowledge('x', { root }), '');
  initStore(root);
  assert.ok(isStore(root));
  assert.equal(commitKnowledge('沒變', { root }), '');
  page(root, '模', '乙');
  assert.match(commitKnowledge('加乙', { root }), /^[0-9a-f]{7,}$/);
  const log = spawnSync('git', ['-C', KNOWLEDGE_DIR(root), 'log', '--format=%s'], { encoding: 'utf8' }).stdout.trim().split('\n');
  assert.deepEqual(log, ['加乙', '知識庫初始化']);
});

test('同步：scp 拉下來換掉本機那份、不帶 .git、照它重產頁面物件；正本那台不准蓋', () => {
  const remoteSide = tmpRoot();
  page(remoteSide, '模', '甲', { 頁面物件: { name: '甲', page: '/m/#/甲' } });
  fs.mkdirSync(path.join(KNOWLEDGE_DIR(remoteSide), '.git'));
  const root = tmpRoot();
  page(root, '模', '舊的');
  const run = (cmd, args) => { // 假 scp：把「遠端」資料夾複製到目的地
    const dest = path.join(args.at(-1), path.basename(KNOWLEDGE_DIR(remoteSide)));
    // 不用 cpSync：中文檔名在 Windows 會讓 Node 崩（regen_pom.mjs 註解）
    const copy = (a, b) => { fs.mkdirSync(b, { recursive: true }); for (const e of fs.readdirSync(a, { withFileTypes: true })) e.isDirectory() ? copy(path.join(a, e.name), path.join(b, e.name)) : fs.writeFileSync(path.join(b, e.name), fs.readFileSync(path.join(a, e.name))); };
    copy(KNOWLEDGE_DIR(remoteSide), dest);
    return { status: 0 };
  };
  const r = sync({ remote: 'u@h:/x/系統知識/頁面', run, root });
  assert.equal(r.pages, 1);
  assert.equal(r.pom, 1);
  assert.ok(!fs.existsSync(path.join(KNOWLEDGE_DIR(root), '模', '舊的.json')));
  assert.ok(!fs.existsSync(path.join(KNOWLEDGE_DIR(root), '.git')));
  assert.ok(fs.existsSync(path.join(root, 'pom', 'pages', '甲頁.ts')));
  assert.throws(() => sync({ remote: 'u@h:/x', run, root: remoteSide }), /正本/);
  assert.throws(() => sync({ remote: '', run, root }), /KNOWLEDGE_REMOTE/);
});
