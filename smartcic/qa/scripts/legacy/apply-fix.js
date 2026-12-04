const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const { ROOT } = require('../lib/paths.cjs');

function main() {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error('用法：node scripts/legacy/apply-fix.js <相對於專案根目錄的測試路徑>');
    console.error('例如：node scripts/legacy/apply-fix.js tests/FW規則檢視/防火牆Rule盤點.spec.ts');
    process.exit(1);
  }

  const relativeTarget = targetArg.replace(/\\/g, '/').replace(/^\.\//, '');
  const originalPath = path.join(ROOT, relativeTarget);
  const fixedPath = path.join(ROOT, 'fixes', relativeTarget);

  if (!fs.existsSync(fixedPath)) {
    console.error(`找不到對應的修復版本：${path.relative(ROOT, fixedPath)}`);
    console.error('請先確認 healer 已經把修好的版本寫到 fixes/ 底下的鏡射路徑。');
    process.exit(1);
  }
  if (!fs.existsSync(originalPath)) {
    console.error(`找不到原始測試檔：${path.relative(ROOT, originalPath)}`);
    process.exit(1);
  }

  console.log(`\n=== 修改前後差異：${relativeTarget} ===\n`);
  try {
    execSync(`git --no-pager diff --no-index -- "${originalPath}" "${fixedPath}"`, {
      cwd: ROOT,
      stdio: 'inherit',
    });
  } catch (e) {
    // git diff --no-index 只要兩個檔案不同就會回傳非 0 exit code，不代表指令失敗
  }

  console.log(`\n=== 套用修復版本覆蓋回原始檔案 ===`);
  fs.copyFileSync(fixedPath, originalPath);
  console.log(`已套用：${path.relative(ROOT, fixedPath)} -> ${path.relative(ROOT, originalPath)}`);

  console.log(`\n=== 重新執行測試確認通過 ===`);
  execSync(`npx playwright test "${relativeTarget}"`, { cwd: ROOT, stdio: 'inherit' });

  console.log(`\n=== 合併進當天報表 ===`);
  execSync('node scripts/legacy/build-report.js', { cwd: ROOT, stdio: 'inherit' });

  console.log(`\n完成。fixes/${relativeTarget} 這份草稿還留著，確認沒問題後可以自行刪除。`);
}

main();
