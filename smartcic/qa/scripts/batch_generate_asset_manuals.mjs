import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
const {
  TEST_BASE_URL = 'http://10.11.233.89/',
  TEST_USERNAME = 'admin',
  TEST_PASSWORD = ''
} = process.env;
if (!TEST_PASSWORD) { console.error('缺 TEST_PASSWORD：寫在 .env（不進 git）'); process.exit(2); }

// 資產管理 11 個子模組的頁面定義清單
const MODULES_CONFIG = [
  {
    category: '01_資產分析',
    moduleDir: '資產管理/資產分析',
    pages: [
      { name: '資產使用率', hash: '#/assetsdashboard/usage', desc: '此模組提供資產使用率分析功能，協助管理者以圖表快速掌握各單位/部門的資產使用狀況與分布情形。' },
      { name: '部門資產統計', hash: '#/assetsdashboard/dep', desc: '此模組提供部門資產統計分析功能，呈現各部門資產配置數量與佔比。' },
      { name: '部門作業系統分析', hash: '#/assetsdashboard/osType', desc: '此模組提供部門作業系統分析功能，統計各部門所使用的作業系統類型與版本分佈。' },
      { name: '作業系統部門分析', hash: '#/assetsdashboard/ostypeDep', desc: '此模組提供作業系統對應部門分析功能，反向檢視特定作業系統在各部門的部署情形。' },
      { name: 'Agent部署率', hash: '#/assetsdashboard/deployRate', desc: '此模組提供 Agent 部署率分析，協助管理者掌握各單位客戶端 Agent 的安裝與納管進度。' },
      { name: '資安檢查統計', hash: '#/assetsdashboard/securityPolicy', desc: '此模組提供資安合規檢查統計功能，展示各資產符合資安檢查標準的比率與違規情況。' }
    ]
  },
  {
    category: '02_資產管理系統設定',
    moduleDir: '資產管理/資產管理系統設定',
    pages: [
      { name: '申請逾期通知設定', hash: '#/appynotify', desc: '此模組提供各類 IP 申請案件逾期提醒與通知參數設定。' },
      { name: '外部資料清除設定', hash: '#/assets/expireSetting', desc: '此模組提供外部掃描與過期資產資料定期清除排程與天數設定。' }
    ]
  },
  {
    category: '03_IP資產使用者功能',
    moduleDir: '資產管理/IP資產使用者功能',
    pages: [
      { name: 'IP配發申請', hash: '#/assetsManager/userIpAllotment/apply', desc: '此模組提供使用者提出 IP 配發需求申請、編輯申請單及追蹤申請狀態。' },
      { name: 'IP配發許可', hash: '#/assetsManager/userIpAllotment/approve', desc: '此模組提供審核人員進行 IP 配發審核、單筆或批次配發 IP 作業。' },
      { name: '資產負責人變更', hash: '#/assetsManager/userIpChange/apply', desc: '此模組提供使用者進行 IP 資產負責人異動申請與狀態查詢。' },
      { name: '資產負責人核可', hash: '#/assetsManager/userIpChange/approve', desc: '此模組提供管理者或部門主管進行資產負責人變更審核與核可。' },
      { name: 'IP回收申請', hash: '#/assetsManager/userIpRevoke/apply', desc: '此模組提供使用者提出 IP 閒置或設備除役回收申請。' },
      { name: 'IP回收許可', hash: '#/assetsManager/userIpRevoke/approve', desc: '此模組提供管理者審核 IP 回收申請並執行回收標記。' },
      { name: 'IP資產明細變更', hash: '#/assetsManager/ipStatusChange', desc: '此模組提供單筆 IP 資產規格、設備資訊及屬性欄位明細修改。' },
      { name: 'IP資產批次變更', hash: '#/assetsManager/multiStatusChange', desc: '此模組提供多筆 IP 資產批次修改屬性、負責人或部門資訊。' },
      { name: 'IP資產明細編輯Exce', hash: '#/assetsexcel', desc: '此模組提供透過 Excel 檔案批次匯入匯出並編輯 IP 資產明細資料。' }
    ]
  },
  {
    category: '04_IP資產管理者功能',
    moduleDir: '資產管理/IP資產管理者功能',
    pages: [
      { name: '網通設備拓樸圖', hash: '#/topology', desc: '此模組提供視覺化網通設備與架構拓樸圖檢視與層級關聯查詢。' },
      { name: '各項表單分析', hash: '#/assetsManager/applyDashboard', desc: '此模組提供各類 IP 申請、變更與回收表單之案件處理時效與統計分析。' },
      { name: 'IP清除使用', hash: '#/twmadmin/TwmRevoke', desc: '此模組提供管理者強制清除違規或異常佔用之 IP 使用狀態。' },
      { name: 'IP資產指派／回收', hash: '#/twmadmin/illegal', desc: '此模組提供管理者直接進行 IP 資產指派與非法使用回收操作。' },
      { name: '網段管理', hash: '#/twmadmin/network', desc: '此模組提供系統納管網段、子網遮罩、VLAN 及網段群組之維護管理。' },
      { name: '作業系統管理', hash: '#/assetsManager/DeviceOs', desc: '此模組提供受支援設備作業系統類型、版本分類與字典項目維護。' },
      { name: '機房地點管理', hash: '#/assetsManager/DataCenter', desc: '此模組提供機房建築、樓層、機櫃位置等實體地點層級維護。' }
    ]
  },
  {
    category: '05_IP資產查詢',
    moduleDir: '資產管理/IP資產查詢',
    pages: [
      { name: '個人IP資產查詢', hash: '#/dcnquery/ipstatusquery', desc: '此模組提供使用者快速查詢本人所屬或保管的所有 IP 資產現況。' },
      { name: '納管網段配發狀態', hash: '#/dcnquery/ipquery', desc: '此模組提供依網段一覽所有 IP 的配發、閒置、保留與衝突狀態矩陣。' },
      { name: '個人IP配發狀態查詢', hash: '#/dcnquery/personalIp', desc: '此模組提供查詢個人歷次 IP 配發審核歷程與配發結果。' }
    ]
  },
  {
    category: '06_IP資產報表',
    moduleDir: '資產管理/IP資產報表',
    pages: [
      { name: '查詢與報表', hash: '#/assetsManager/IpStatusFilter', desc: '此模組提供彈性多條件自訂篩選 IP 資產並匯出多種格式報表。' },
      { name: '報表排程管理', hash: '#/assetsManager/IpStatusFilterTask', desc: '此模組提供定時自動產生 IP 資產報表並透過 Email 派送之排程設定。' }
    ]
  },
  {
    category: '07_資產掃瞄',
    moduleDir: '資產管理/資產掃瞄',
    pages: [
      { name: 'SNMP Scan 排程', hash: '#/scan/snmpscan', desc: '此模組提供透過 SNMP 協定自動探索網通設備之掃描排程維護。' },
      { name: 'Scan 參數', hash: '#/scan/parameter', desc: '此模組提供全域網路掃描逾時、線程與通訊埠檢測參數設定。' },
      { name: 'Nmap Scan 排程', hash: '#/scan/ScanTask', desc: '此模組提供 Nmap 主機存活與服務探測掃描任務排程管理。' }
    ]
  },
  {
    category: '08_資產盤點',
    moduleDir: '資產管理/資產盤點',
    pages: [
      { name: '資產盤點建立', hash: '#/confirmRequest', desc: '此模組提供建立定期或專案性資產盤點計畫並發送盤點通知。' },
      { name: '資產盤點確認', hash: '#/confirmCheck', desc: '此模組供各單位資產保管人線上核對並確認盤點項目現狀。' },
      { name: '資產盤點統計', hash: '#/confirmChart', desc: '此模組統計盤點回覆率、盤盈盤虧比率與異常資產彙整圖表。' }
    ]
  },
  {
    category: '09_軟體查詢',
    moduleDir: '資產管理/軟體查詢',
    pages: [
      { name: '軟體查詢', hash: '#/software', desc: '此模組提供使用者查詢企業內部安裝軟體清單、版本分佈與授權資訊。' }
    ]
  },
  {
    category: '10_軟體查詢(管理者)',
    moduleDir: '資產管理/軟體查詢(管理者)',
    pages: [
      { name: '軟體查詢(管理者)', hash: '#/software/twm', desc: '此模組提供管理者全域查詢特定軟體安裝主機明細與未授權軟體清查。' }
    ]
  },
  {
    category: '11_資安查詢',
    moduleDir: '資產管理/資安查詢',
    pages: [
      { name: '資安查詢', hash: '#/securitySearch', desc: '此模組提供整合資產資安合規性、弱點與防毒軟體狀態之綜合搜尋。' }
    ]
  }
];

// 組裝 Markdown 內容
function buildMarkdown({ title, desc, manifest, moduleDir }) {
  const mainItems = [];
  const tabItems = [];
  const buttonItems = [];
  const otherItems = [];

  for (const item of manifest) {
    const lbl = item.label.toLowerCase();
    if (lbl.includes('列表') || lbl.includes('主畫面') || item.seq === 1) {
      mainItems.push(item);
    } else if (lbl.includes('清單') || lbl.includes('頁籤') || lbl.includes('畫面')) {
      tabItems.push(item);
    } else if (lbl.includes('搜尋') || lbl.includes('新增') || lbl.includes('按鈕') || lbl.includes('彈窗')) {
      buttonItems.push(item);
    } else {
      otherItems.push(item);
    }
  }

  let md = `${desc}\n\n`;
  md += `[[toc]]\n\n`;
  md += `- [基本表單功能說明](http://10.11.233.89/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)\n\n`;
  md += `---\n\n`;
  md += `# 主要功能說明\n\n`;
  md += `此頁呈現 **${title}** 的核心資訊與列表項目，讓使用者能一覽當前狀態並進行後續操作。\n\n`;

  for (const item of mainItems) {
    md += `![${item.label}](./${item.filename})\n\n`;
  }

  if (tabItems.length > 0) {
    md += `## 頁籤與分類清單說明\n\n`;
    for (const item of tabItems) {
      md += `### ${item.label}\n\n`;
      md += `呈現「${item.label}」之詳細項目與相關數據。\n\n`;
      md += `![${item.label}](./${item.filename})\n\n`;
    }
  }

  if (buttonItems.length > 0) {
    md += `# 按鈕與操作功能\n\n`;
    for (const item of buttonItems) {
      md += `## ${item.label}\n\n`;
      md += `點擊此功能可開啟「${item.label}」對話框進行設定或資料篩選。\n\n`;
      md += `![${item.label}](./${item.filename})\n\n`;
    }
  }

  if (otherItems.length > 0) {
    md += `# 其他細項說明\n\n`;
    for (const item of otherItems) {
      md += `## ${item.label}\n\n`;
      md += `![${item.label}](./${item.filename})\n\n`;
    }
  }

  return md;
}

async function main() {
  console.log('========================================================');
  console.log('   資產管理全模組 操作手冊自動截圖與 Markdown 生成');
  console.log('========================================================\n');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  // 1. 登入系統
  const loginUrl = `${TEST_BASE_URL}login`;
  console.log(`[登入] 進入系統登入頁: ${loginUrl}`);
  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: /Account|帳號/i }).fill(TEST_USERNAME);
  await page.getByRole('textbox', { name: /Password|密碼/i }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Welcome Login' }).click();
  await page.waitForURL(/dashboard/, { timeout: 30000 });
  console.log(`[登入成功] 進入系統首頁: ${page.url()}\n`);

  // 保存 session 狀態
  const authDir = path.join(PROJECT_ROOT, 'tests', '_docs-capture', '.auth');
  fs.mkdirSync(authDir, { recursive: true });
  await context.storageState({ path: path.join(authDir, 'state.json') });

  let totalPagesCount = 0;
  MODULES_CONFIG.forEach(m => (totalPagesCount += m.pages.length));
  let processedPagesCount = 0;
  const executionSummary = [];

  // 2. 依序處理 11 個子模組
  for (let mIdx = 0; mIdx < MODULES_CONFIG.length; mIdx++) {
    const mod = MODULES_CONFIG[mIdx];
    console.log(`--------------------------------------------------------`);
    console.log(`[模組 ${mIdx + 1}/${MODULES_CONFIG.length}] ${mod.category} (共 ${mod.pages.length} 頁)`);
    console.log(`--------------------------------------------------------`);

    for (const pageDef of mod.pages) {
      processedPagesCount++;
      const pageTitle = pageDef.name;
      const targetDir = path.resolve(PROJECT_ROOT, '員工', '文件員', 'docs-capture', ...mod.moduleDir.split('/'), pageTitle);
      fs.mkdirSync(targetDir, { recursive: true });

      console.log(`  (${processedPagesCount}/${totalPagesCount}) 正在處理: [${mod.category}] -> ${pageTitle}`);

      const manifest = [];
      let seq = 1;

      try {
        // 直接前往該頁 hash 網址
        const targetUrl = `${TEST_BASE_URL}assetsmanager/${pageDef.hash}`;
        await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForTimeout(1000);

        // 等待載入遮罩消失
        const loadingMask = page.locator('.el-loading-mask:visible');
        if (await loadingMask.count() > 0) {
          await loadingMask.first().waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
        }

        // 選擇最乾淨的容器截圖 (.views > .app-container > #app > 頁面)
        let container = page.locator('.views:visible').first();
        if ((await container.count()) === 0) {
          container = page.locator('.app-container:visible').first();
        }
        if ((await container.count()) === 0) {
          container = page.locator('.main-container:visible').first();
        }
        if ((await container.count()) === 0) {
          container = page.locator('#app').first();
        }

        // 1. 主要畫面截圖
        const mainFilename = `${String(seq).padStart(2, '0')}-主要清單列表.png`;
        const mainPath = path.join(targetDir, mainFilename);
        await container.screenshot({ path: mainPath });
        manifest.push({ seq: seq++, label: '主要清單列表', filename: mainFilename, capturedAt: new Date().toISOString() });

        // 2. 檢測並點選頁籤 (el-tabs)
        const tabs = await page.locator('.el-tabs__header .el-tabs__item:visible').all();
        if (tabs.length > 1) {
          // 最多截前 4 個頁籤
          const maxTabs = Math.min(tabs.length, 4);
          for (let t = 1; t < maxTabs; t++) {
            try {
              const tab = tabs[t];
              const tabText = (await tab.innerText()).trim().replace(/[\r\n\t]/g, '');
              if (tabText && tabText.length < 20) {
                await tab.click();
                await page.waitForTimeout(600);
                const tabFilename = `${String(seq).padStart(2, '0')}-${tabText}清單.png`;
                const tabPath = path.join(targetDir, tabFilename);
                await container.screenshot({ path: tabPath });
                manifest.push({ seq: seq++, label: `${tabText}清單`, filename: tabFilename, capturedAt: new Date().toISOString() });
              }
            } catch (err) {
              // 忽略單一頁籤切換錯誤
            }
          }
          // 切回第一個頁籤
          try {
            await tabs[0].click();
            await page.waitForTimeout(300);
          } catch {}
        }

        // 3. 檢測進階搜尋按鈕與彈窗
        const searchBtn = page.locator('button.el-button--primary:has(i.el-icon-search), button:has-text("搜尋"), button:has-text("進階搜尋")').first();
        if (await searchBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
          try {
            await searchBtn.click();
            await page.waitForTimeout(600);
            const dialog = page.locator('.el-dialog:visible, .el-drawer:visible').first();
            if (await dialog.isVisible({ timeout: 2000 }).catch(() => false)) {
              const dlgFilename = `${String(seq).padStart(2, '0')}-進階搜尋條件.png`;
              const dlgPath = path.join(targetDir, dlgFilename);
              await dialog.screenshot({ path: dlgPath });
              manifest.push({ seq: seq++, label: '進階搜尋條件', filename: dlgFilename, capturedAt: new Date().toISOString() });

              // 關閉對話框
              const closeBtn = dialog.locator('.el-dialog__headerbtn, button:has-text("取消"), button:has-text("關閉")').first();
              if (await closeBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
                await closeBtn.click();
              } else {
                await page.keyboard.press('Escape');
              }
              await page.waitForTimeout(300);
            }
          } catch {}
        }

        // 4. 寫入 manifest.json
        const manifestPath = path.join(targetDir, 'manifest.json');
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

        // 5. 生成 Markdown 操作手冊
        const mdContent = buildMarkdown({
          title: pageTitle,
          desc: pageDef.desc,
          manifest,
          moduleDir: mod.moduleDir
        });
        const outMdPath = path.join(targetDir, `${pageTitle}_手冊.md`);
        fs.writeFileSync(outMdPath, mdContent, 'utf-8');

        console.log(`     ✓ 完成：截圖 ${manifest.length} 張，手冊已生成 -> ${pageTitle}_手冊.md`);
        executionSummary.push({ module: mod.category, page: pageTitle, shots: manifest.length, status: '成功' });
      } catch (err) {
        console.warn(`     ⚠ 處理 [${pageTitle}] 發生警告: ${err.message}`);
        executionSummary.push({ module: mod.category, page: pageTitle, shots: manifest.length, status: `異常: ${err.message}` });
      }
    }
    console.log();
  }

  await browser.close();

  // 3. 輸出執行總結
  console.log('========================================================');
  console.log('   資產管理全模組 執行成果總結');
  console.log('========================================================');
  console.log(`總計處理子模組: ${MODULES_CONFIG.length} 個`);
  console.log(`總計處理頁面: ${executionSummary.length} 頁`);
  const successCount = executionSummary.filter(s => s.status === '成功').length;
  console.log(`成功頁數: ${successCount} / ${executionSummary.length}`);
  console.log('產出目錄: 員工/文件員/docs-capture/資產管理/\n');
}

main().catch(err => {
  console.error('[全域執行錯誤]', err);
  process.exit(1);
});
