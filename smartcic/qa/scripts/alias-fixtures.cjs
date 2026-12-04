// 讓 tests/ 底下任何 *.spec.ts，不管 import 的是 '@playwright/test' 還是別的，
// 完全不用改一個字，就能自動套用 tests/fixtures.ts 的 IP 轉址／登入帳密置換。
//
// 原理：codegen 錄製出來的檔案固定 import { test, expect } from '@playwright/test'，
// 而 tests/fixtures.ts 的攔截邏輯是掛在「加工過的 test」上——兩者本來對不起來。
// 這支檔案在 Node 的模組解析層動手腳：只要是 tests/ 底下的檔案（fixtures.ts 自己除外）
// 要求 '@playwright/test' 這個模組，就偷偷把它導去 tests/fixtures.ts，讓錄製腳本自己完全
// 不知情、原始碼一個字都不用動，實際拿到的卻是加工過、會自動轉址/換帳密的版本。
//
// 透過 playwright.config.ts 設定 NODE_OPTIONS=--require <這支檔案>，每個 worker process
// 啟動時都會先跑這支，之後該 process 裡任何 tests/ 底下檔案的 require/import 都會被攔截到。
const Module = require('module');
const path = require('path');
const { paths } = require('./lib/paths.cjs');

const TESTS_DIR = paths.tests();
const FIXTURES_FILE = path.join(TESTS_DIR, 'fixtures.ts');

const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (
    request === '@playwright/test' &&
    parent &&
    parent.filename &&
    parent.filename.startsWith(TESTS_DIR + path.sep) &&
    parent.filename !== FIXTURES_FILE
  ) {
    return originalResolveFilename.call(this, FIXTURES_FILE, parent, isMain, options);
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};
