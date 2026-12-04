// ESM 入口：實作在 env.cjs（說明也在那裡）。
//   import { loadEnv } from './lib/env.mjs'; loadEnv();
import { createRequire } from 'node:module';

const { qaProfileEnvPath, envFiles, loadEnv, need } = createRequire(import.meta.url)('./env.cjs');
export { qaProfileEnvPath, envFiles, loadEnv, need };
