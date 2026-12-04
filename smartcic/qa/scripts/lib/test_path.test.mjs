import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findTest, _resetCache } from './test_path.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'testpath-'));
const put = (p) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), ''); };
put('tests/specs/_flow/資產管理/F38_IP配發.flow.spec.ts');
put('tests/specs/_api/資產管理/01_共用.api.spec.ts');
put('tests/specs/_api/IPAM/01_共用.api.spec.ts');
put('tests/specs/_api/IPAM/x/01_共用.api.spec.ts');
_resetCache();
const f = (p) => findTest(p, { root });

test('路徑還在 → 原樣', () => {
  assert.equal(f('tests/specs/_flow/資產管理/F38_IP配發.flow.spec.ts'), 'tests/specs/_flow/資產管理/F38_IP配發.flow.spec.ts');
});

test('舊資料夾名（12-04 _agents_trial → specs）→ 照檔名找到新位置，行號照留', () => {
  assert.equal(f('tests/_agents_trial/_flow/資產管理/F38_IP配發.flow.spec.ts'), 'tests/specs/_flow/資產管理/F38_IP配發.flow.spec.ts');
  assert.equal(f('tests/_agents_trial/_flow/資產管理/F38_IP配發.flow.spec.ts:206'), 'tests/specs/_flow/資產管理/F38_IP配發.flow.spec.ts:206');
});

test('同檔名好幾支 → 取尾段最吻合的；分不出來回 null（不亂猜）', () => {
  assert.equal(f('tests/_agents_trial/_api/資產管理/01_共用.api.spec.ts'), 'tests/specs/_api/資產管理/01_共用.api.spec.ts');
  assert.equal(f('tests/舊/01_共用.api.spec.ts'), null);
});

test('找不到、沒給 → null', () => {
  assert.equal(f('tests/_agents_trial/不存在.spec.ts'), null);
  assert.equal(f(''), null);
  assert.equal(f(undefined), null);
});
