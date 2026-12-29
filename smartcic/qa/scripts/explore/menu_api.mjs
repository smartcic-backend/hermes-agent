// 系統選單從 API 讀（12-17 使用者：重讀要快）：一支 API 回這個帳號看得到的模組＋每個模組的選單樹，不開瀏覽器，2 秒左右。
//   以前開瀏覽器一個一個模組打開、讀左邊選單的連結，.81 要一分鐘；還會把模組落地頁上的頁籤（儀表板的 IP v4/v6）當成選單頁。
//   GET /authcoreapi/role-menu/role-perms/access-rights/（登入 /esmanageapi/auth/login/ 拿 access_token）
//   module_permissions[].menu：title、link（/<代碼>/#/）、order、app_code；is_license
//   back_permissions[].menu：title、path（#/ 後面那段）、app（＝app_code，大小寫不一定跟網址一樣：basicSetting）、parent_id、order、
//     menu_type：1＝選單裡的資料夾（往下展開）、2＝頁、3＝有子頁籤的頁、4＝頁裡的子頁／頁籤（不在左邊選單上）
// 12-17 在 .89、.81 跟畫面比過：上方模組切換選單＝link 是 /<代碼>/#/ 的模組（主頁 /about、備份管理 /backup、test 不在選單上），
//   順序照 order；左邊選單＝類型 2、3，照上下層＋order 走，跟畫面一頁不差、順序一樣。
//   頁名用 API 的 title：少數跟畫面字不同（畫面另有翻譯，例：協辨單管理／協辦單管理）；已經有的頁照網址對，不改名。

/** API 回應 → { 切換: [{ code, name }]（照上方選單順序）, rec: { 代碼: [{ href: '#/x', name }] }（照左邊選單順序）, 沒授權: [{ code, name }] } */
export function 解析選單(j) {
  const 模組 = (j.module_permissions || []).filter((m) => m.is_visible !== false)
    .map((m) => ({ ...m.menu, code: String(m.menu?.link || '').match(/^\/([A-Za-z][\w-]*)\/#\/$/)?.[1], 授權: m.is_license !== false }))
    .filter((m) => m.code).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const 項目 = (j.back_permissions || []).filter((x) => x.is_visible !== false).map((x) => x.menu);
  const kids = (app, pid) => 項目.filter((m) => m.app === app && (m.parent_id || 0) === pid).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)); // order 一樣照 API 回的先後（畫面也是；12-17 .89 管理者(主頁)、資產Dashboard 都是 35）
  const walk = (app, pid, out = []) => {
    for (const m of kids(app, pid)) {
      if ([2, 3].includes(m.menu_type) && m.path) out.push({ href: `#${m.path.startsWith('/') ? m.path : `/${m.path}`}`, name: String(m.title || '').trim() });
      if (m.menu_type === 1) walk(app, m.id, out);
    }
    return out;
  };
  const 有授權 = 模組.filter((m) => m.授權);
  // 前端元件資料夾：component 是 JSON 字串（{"name":…,"path":"pages/xxx"}），資料夾類的是空字串
  const 資料夾 = (m) => { try { return JSON.parse(m.component).path || ''; } catch { return ''; } };
  return {
    切換: 有授權.map((m) => ({ code: m.code, name: String(m.title || '').trim() })),
    rec: Object.fromEntries(有授權.map((m) => [m.code, walk(m.app_code, 0)]).filter(([, links]) => links.length)),
    // 更版範圍用（scripts/release/scope.mjs）：模組的前端 repo 名；每頁的元件資料夾
    repo: Object.fromEntries(有授權.map((m) => [m.code, m.app_code])),
    元件: Object.fromEntries(有授權.map((m) => [m.code, 項目.filter((x) => x.app === m.app_code && x.path && 資料夾(x))
      .map((x) => ({ url: `/${m.code}/#/${x.path.replace(/^\//, '')}`, name: String(x.title || '').trim(), 資料夾: 資料夾(x) }))])),
    // 選單上有、帳號沒授權（12-17 .81 中龍戰情：開了是 403）：不建、不測
    沒授權: 模組.filter((m) => !m.授權).map((m) => ({ code: m.code, name: String(m.title || '').trim() })),
  };
}

/** 登入＋讀選單 → 解析選單 的結果；失敗丟錯（訊息寫給人看） */
export async function 讀系統選單({ base, username, password, fetchFn = fetch }) {
  const b = String(base || '').replace(/\/+$/, '');
  if (!b || !username || !password) throw new Error('.env 要有 TEST_BASE_URL、TEST_USERNAME、TEST_PASSWORD');
  const login = await fetchFn(`${b}/esmanageapi/auth/login/`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ username, password, auth_type: 'local', ldap_set: null }),
  }).then((r) => (r.status < 500 ? r.json() : Promise.reject(new Error(`登入 API 回 ${r.status}（受測系統出錯）`))));
  if (!login?.access_token) throw new Error(`用帳號 ${username} 登入 ${b} 失敗`);
  const r = await fetchFn(`${b}/authcoreapi/role-menu/role-perms/access-rights/`, { headers: { authorization: `Bearer ${login.access_token}` }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`選單 API 回 ${r.status}`);
  return 解析選單(await r.json());
}
