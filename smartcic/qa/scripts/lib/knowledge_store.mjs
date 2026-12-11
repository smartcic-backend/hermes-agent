// 頁面知識庫（12-11 第一件）：系統知識/頁面/ 不進程式碼 git（.gitignore），正本只在 .112。
//   .112：這個資料夾自己是一個 git repo（不 push），每次程式寫入就 commit 一次——寫錯可以退回（git -C 系統知識/頁面 log／revert）。
//   本機：唯讀副本，用 scripts/knowledge/sync.mjs 從 .112 scp 下來；本機不寫知識（要改在 .112 開材料更新）。
//   import { KNOWLEDGE_DIR, commitKnowledge } from '../lib/knowledge_store.mjs'
//   commitKnowledge('確認畫面：IP回收申請 改版') → 有變動就 commit，回 commit 的短 id；不是 repo（本機）或沒變動回 ''
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './paths.mjs';

export const KNOWLEDGE_DIR = (root = ROOT) => path.join(root, '系統知識', '頁面');

const git = (dir, args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', windowsHide: true, timeout: 60_000 });

export function isStore(root = ROOT) { return fs.existsSync(path.join(KNOWLEDGE_DIR(root), '.git')); }

/** 第一次（.112 上）：把現有的資料夾變成 repo、commit 一次 */
export function initStore(root = ROOT) {
  const dir = KNOWLEDGE_DIR(root);
  fs.mkdirSync(dir, { recursive: true });
  if (!isStore(root)) {
    const r = git(dir, ['init', '-q']);
    if (r.status) throw new Error(`知識庫 git init 失敗：${r.stderr}`);
    git(dir, ['config', 'user.name', 'qa-knowledge']);
    git(dir, ['config', 'user.email', 'qa-knowledge@localhost']);
  }
  return commitKnowledge('知識庫初始化', { root }) || '（沒有變動）';
}

export function commitKnowledge(message, { root = ROOT } = {}) {
  if (!isStore(root)) return '';
  const dir = KNOWLEDGE_DIR(root);
  git(dir, ['add', '-A']);
  if (!git(dir, ['status', '--porcelain']).stdout.trim()) return '';
  const r = git(dir, ['commit', '-q', '-m', message]);
  if (r.status) throw new Error(`知識庫 commit 失敗：${(r.stderr || r.stdout).trim()}`);
  return git(dir, ['rev-parse', '--short', 'HEAD']).stdout.trim();
}
