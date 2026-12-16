// .89 選單 → 頁面 metadata 的更新（nav_order.mjs 用；拆出來是因為 nav_order 一載入就開瀏覽器，規則要能單獨測）。
//   pages＝metaPages()；rec＝{ 模組代碼: [{ href: '#/CPE', name: '資產CPE查詢' }] }（讀不到的模組不在裡面＝不動）
//   選單上有：記第幾個；還沒探索過（metadata 沒有，或只有 nav_order 建的那幾項）標「新頁面」，探索過拿掉
//   metadata 有、選單上沒有：拿掉順序、標「選單沒有」。模組首頁（#/）、選單上某頁底下的子頁（分頁、點進去的，網址接在它後面）
//   本來就不在選單上，不算（12-16 實測：不排除的話 36 頁裡大半是這兩種）。
//   人回答過的（已拿掉、確認還在，nav_answer.mjs 寫）照舊不動、不再問；又出現在選單上就清掉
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
    const 在選單上 = (u) => menuUrls.some((m) => u === m || u.startsWith(`${m}/`)) || /#\/?$/.test(u);
    for (const pg of mine) {
      const u = pg.url.split('?')[0].toLowerCase();
      if (menuUrls.includes(u)) continue;
      const 人答過 = ['已拿掉', '確認還在'].includes(pg.menu);
      updates.push({ url: pg.url, 區塊: { 選單順序: undefined, 選單狀態: 在選單上(u) ? undefined : 人答過 ? pg.menu : '選單沒有' } });
    }
  }
  return updates;
}
