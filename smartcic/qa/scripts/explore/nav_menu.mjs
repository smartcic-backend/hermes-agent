// .89 選單（左邊導覽列、上方模組切換選單）→ 頁面 metadata 的更新（nav_order.mjs 用；拆出來是因為 nav_order 一載入就開瀏覽器，規則要能單獨測）。
//   pages＝metaPages()；rec＝{ 模組代碼: [{ href: '#/CPE', name: '資產CPE查詢' }] }（讀不到的模組不在裡面＝不動）
//   選單上有：記第幾個；還沒探索過（metadata 沒有，或只有 nav_order 建的那幾項）標「新頁面」，探索過拿掉
//   metadata 有、選單上沒有：拿掉順序、標「選單沒有」。選單上某頁底下的子頁（分頁、點進去的，網址接在它後面）
//   本來就不在選單上，不算（12-16 實測：不排除的話 36 頁裡大半是這種）。模組首頁（#/）不在左邊選單，歸 模組更新 管。
//   人回答過的（已拿掉、確認還在，nav_answer.mjs 寫）照舊不動、不再問；又出現在選單上就清掉
const 首頁 = (u) => /^\/[^/]+\/#\/?$/.test(u.split('?')[0]);
const 人答過 = (pg) => ['已拿掉', '確認還在'].includes(pg.menu);

// 系統上方模組切換選單 → 模組首頁（/<代碼>/#/）的 metadata（12-17 使用者：模組清單就是 metadata，換到別台多出來的模組要自己長出來）。
//   切換＝[{ code, name }]（module_switcher.mjs 讀的，照畫面順序）；空的＝沒讀到，不動。範圍外＝config/explore_exclude.txt 整個模組 exclude 的代碼。
//   選單上有：首頁記第幾個（scripts/lib/modules.mjs 照它排模組）；metadata 還沒有這個模組＝建首頁，標「新頁面」（模組＝選單上的名稱）。
//   metadata 有、選單上沒有：首頁標「選單沒有」（不開卡，12-17）；人回答過的照舊不動。
export function 模組更新(pages, 切換, 範圍外 = new Set()) {
  if (!切換.length) return [];
  const updates = [];
  const 列上 = 切換.filter((x) => !範圍外.has(x.code));
  列上.forEach(({ code, name }, i) => {
    const mine = pages.filter((pg) => pg.code === code);
    const home = mine.find((pg) => 首頁(pg.url));
    if (home) updates.push({ url: home.url, 區塊: { 選單順序: i, 選單狀態: home.explored ? undefined : '新頁面' } });
    else updates.push({ url: `/${code}/#/`, 新頁: { 模組: mine[0]?.module || name, 頁名: mine[0]?.module || name }, 區塊: { 選單順序: i, 選單狀態: '新頁面' } });
  });
  const codes = new Set(列上.map((x) => x.code));
  for (const home of pages.filter((pg) => 首頁(pg.url) && !codes.has(pg.code))) {
    updates.push({ url: home.url, 區塊: { 選單順序: undefined, 選單狀態: 人答過(home) ? home.menu : '選單沒有' } });
  }
  return updates;
}

export function 選單更新(pages, rec, 模組of = {}) {
  const updates = [];
  for (const [code, links] of Object.entries(rec)) {
    const mine = pages.filter((pg) => pg.code === code);
    links.forEach(({ href, name }, i) => {
      const url = `/${code}/${href}`;
      const pg = mine.find((x) => x.url.split('?')[0].toLowerCase() === url.toLowerCase());
      if (pg) updates.push({ url: pg.url, 區塊: { 選單順序: i, 選單狀態: pg.explored ? undefined : '新頁面' } });
      else if (name) updates.push({ url, 新頁: { 模組: 模組of[code] || code, 頁名: name }, 區塊: { 選單順序: i, 選單狀態: '新頁面' } });
    });
    const menuUrls = links.map(({ href }) => `/${code}/${href}`.toLowerCase());
    const 在選單上 = (u) => menuUrls.some((m) => u === m || u.startsWith(`${m}/`));
    for (const pg of mine) {
      const u = pg.url.split('?')[0].toLowerCase();
      if (menuUrls.includes(u) || 首頁(u)) continue;
      updates.push({ url: pg.url, 區塊: { 選單順序: undefined, 選單狀態: 在選單上(u) ? undefined : 人答過(pg) ? pg.menu : '選單沒有' } });
    }
  }
  return updates;
}
