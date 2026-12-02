// Hermes 自測進度：測試清單（state/hermes_selftest.json）＋看板上還沒做完、或 30 分鐘內做完的卡，印成一行 JSON。
// 給 Claude Code mod「hermes-selftest」的側邊面板讀；人也可以直接跑來看。
//
//   node scripts/selftest_status.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hermesBin } from './hermes_paths.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERMES = hermesBin();
const ROLE = { qachief: '總管', qaexplorer: '探索員', qaflow: '業務流程員', qadefect: '缺陷員', qadocs: '文件員' };

let items = [];
let itemsError = '';
try { items = JSON.parse(fs.readFileSync(path.join(ROOT, 'state', 'hermes_selftest.json'), 'utf8')).items || []; }
catch (e) { itemsError = `讀不到 state/hermes_selftest.json：${e.message}`; }

let cards = [];
let cardsError = '';
const r = spawnSync(HERMES, ['kanban', 'list', '--json'], { windowsHide: true, encoding: 'utf8', timeout: 60000 });
if (r.status) cardsError = (r.stderr || r.stdout || '看板讀不到').trim().slice(0, 200);
else {
  const now = Date.now() / 1000;
  try {
    cards = JSON.parse(r.stdout)
      .filter((c) => c.status !== 'archived' && (c.status !== 'done' || (c.completed_at && now - c.completed_at < 1800)))
      .map((c) => ({
        id: c.id,
        who: ROLE[c.assignee] || c.assignee || '',
        status: c.status,
        title: (c.title || '').replace(/^【[^】]*】/, '').slice(0, 40),
        minutes: c.started_at ? Math.round(((c.completed_at || now) - c.started_at) / 60) : null,
      }))
      .sort((a, b) => (a.status === 'done') - (b.status === 'done'));
  } catch (e) { cardsError = `看板輸出讀不懂：${e.message}`; }
}

console.log(JSON.stringify({ at: new Date().toLocaleTimeString('zh-TW', { hour12: false }), items, itemsError, cards, cardsError }));
