// ESM 入口：實作在 paths.cjs（說明也在那裡）。
//   import { ROOT, paths } from './lib/paths.mjs';
import { createRequire } from 'node:module';

const { ROOT, paths } = createRequire(import.meta.url)('./paths.cjs');
export { ROOT, paths };
