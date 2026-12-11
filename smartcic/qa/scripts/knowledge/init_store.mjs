#!/usr/bin/env node
// .112 上跑一次：把 系統知識/頁面/ 變成知識庫（自己的 git repo，不 push；程式每次寫入自動 commit）。
//   node scripts/knowledge/init_store.mjs
import { initStore, KNOWLEDGE_DIR } from '../lib/knowledge_store.mjs';
console.log(`知識庫：${KNOWLEDGE_DIR()}　${initStore()}`);
