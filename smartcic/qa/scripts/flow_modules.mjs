// 哪些模組有業務流程測試（tests/_agents_trial/_api、_flow 底下路徑含模組名稱的 .spec.ts）。
// 頁面物件只給業務流程畫面版用（記憶：POM 只給業務流程）；沒有業務流程測試的模組，跑一輪時不重產頁面物件（11-18 使用者）。
//   import { hasFlowTests } from './flow_modules.mjs'
//   node scripts/flow_modules.mjs            → 印有測試的模組代碼，一行一個
//   node scripts/flow_modules.mjs fwaudit    → 結束碼 0＝有、1＝沒有
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 測試資料夾／檔名用的名稱（IPAM 固網、行網共用 IPAM 資料夾，檔名分固網／行網）
const KEY = { assetsmanager: /資產管理/, ipamFixed: /IPAM[\\/].*固網|IPAM固網|[\\/]IPAM[\\/][^\\/]*$/, ipamMobile: /IPAM[\\/].*行網|IPAM行網|[\\/]IPAM[\\/][^\\/]*$/,
  gcb: /資產組態與風險/, vms: /弱點管理/, fwaudit: /FW規則檢視/, vpnaudit: /RAS連線查閱/, basicsetting: /系統設定/ };

const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
const specs = () => ['_api', '_flow'].flatMap((k) => walk(path.join(ROOT, 'tests', '_agents_trial', k))).filter((f) => f.endsWith('.spec.ts')).map((f) => path.relative(ROOT, f));

export const hasFlowTests = (code, files = specs()) => !!KEY[code] && files.some((f) => KEY[code].test(f));
export const flowModules = (files = specs()) => Object.keys(KEY).filter((c) => hasFlowTests(c, files));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = process.argv[2];
  if (code) process.exit(hasFlowTests(code) ? 0 : 1);
  console.log(flowModules().join('\n'));
}
