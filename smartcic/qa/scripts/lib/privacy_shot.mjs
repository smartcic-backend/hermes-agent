// 文件截圖打人名、帳號／主機／IP 馬賽克（唯一一份）：tests/_docs-capture/doc-capture.ts 和 scripts/doc/doc_ai_shots.mjs（比對文件）共用。
// 11-24 從 doc-capture.ts 搬出來：比對文件的截圖會進草稿、發佈到文件中心，之前沒遮人名。
/**
 * 文件截圖的個資處理（使用者 2026-10-08：「有人名的地方要馬賽克」）。
 *
 * 1. 人名打馬賽克（真的馬賽克，不是模糊）：截圖後在同一個瀏覽器用 canvas 把那幾塊縮小再放大，不需要裝影像套件。
 *    抓三種：
 *    - 「帳號(中文名)」格式的文字，例如 williechung(鍾智勇)
 *    - 表格裡欄名像人員的整欄（建立者、申請人、負責人、主管、收件者…）
 *    - 表單裡標籤像人員的欄位內容（收件者、副本通知、申請人員…），有填值才遮
 * 2. 系統浮水印（.mainContent::before 的背景圖，內含登入帳號＋時間，整張重複鋪滿無法只遮帳號）截圖當下暫時拿掉
 *    （用系統自己的 hideWatermark class），截完復原。
 *
 * 抓不到的（例如自由文字欄位裡打的人名）要靠人 review；新頁面遇到新的人員欄名，加進 PERSON_LABEL。
 */
const PERSON_LABEL = '建立者|建立人|申請人|負責人|維運|主管|收件|收信|副本|代理人|人員|審核者|核可者|擁有者|聯絡人|保管人|使用者帳號|修改者|操作者';

/**
 * 3. 帳號、主機（11-27 契約戊 F：防火牆管理編輯視窗的 tgipwebfw@sysapi 沒遮就進了草稿）：
 *    - 文字裡的「帳號@主機」只遮那一段；輸入框的值是「帳號@主機」→ 遮那個輸入框；
 *    - 表單欄位標籤含 帳號／密碼／主機／Host／Password／Account 且有填值 → 遮那個輸入框（標籤本身不遮，說明要看得到欄位名）。
 *    IP 不遮（11-27 使用者：「ip 可以不用遮」；IPAM 頁的主角就是 IP，遮了操作說明的圖看不懂）。
 * 正規式只有這一份：瀏覽器 evaluate 收 SECRET_SRC 字串自己 new RegExp，單元測試用 secretMatches／secretRects 測同一份。
 */
export const SECRET_SRC = {
  acct: '(?<![\\w.@+-])[A-Za-z0-9][\\w.+-]*@[A-Za-z0-9][\\w-]*(?:\\.[\\w-]+)*',
  label: '帳號|密碼|主機|[Hh]ost|HOST|[Pp]assword|[Aa]ccount',
};
// 文字裡要遮的段落 → [{ start, end, kind, text }]（照位置排序）
export function secretMatches(text, src = SECRET_SRC) {
  const t = String(text ?? '');
  return ['acct'].flatMap((kind) => [...t.matchAll(new RegExp(src[kind], 'g'))].map((m) => ({ start: m.index, end: m.index + m[0].length, kind, text: m[0] })))
    .sort((a, b) => a.start - b.start);
}
// 純函式版的「要遮哪裡」（跟瀏覽器裡同一套規則；座標用假的文字框／輸入框測）：
//   texts: [{ text, box: {x,y,w,h} }] → 命中段按字數比例切出來；inputs: [{ label, value, box }] → 整個輸入框
export function secretRects({ texts = [], inputs = [] } = {}, src = SECRET_SRC) {
  const label = new RegExp(src.label);
  const out = [];
  for (const { text, box } of texts) {
    const n = String(text).length || 1;
    for (const m of secretMatches(text, src)) out.push({ x: box.x + (box.w * m.start) / n, y: box.y, w: (box.w * (m.end - m.start)) / n, h: box.h });
  }
  for (const { label: l = '', value = '', box } of inputs) {
    const v = String(value).trim();
    if (v && (secretMatches(v, src).length || label.test(l))) out.push({ ...box });
  }
  return out;
}

export async function screenshotWithPrivacy(target) {
  const page = 'mainFrame' in target ? target : target.page();
  if (!('mainFrame' in target)) await target.scrollIntoViewIfNeeded().catch(() => {});
  // 只在要截圖的那個元素裡找：視窗底下被蓋住的清單也算「看得到」，不限範圍會在視窗上遮錯地方（2026-10-08 踩過）
  const scope = 'mainFrame' in target ? page.locator('body') : target;
  const found = await scope.evaluate((root, { labelSrc, sec }) => {
    const LABEL = new RegExp(labelSrc);
    // 帳號@主機（SECRET_SRC，跟 secretMatches 同一份正規式；IP 不遮）
    const SEC = [new RegExp(sec.acct, 'g')];
    const SEC_LABEL = new RegExp(sec.label);
    const secHits = (t) => SEC.flatMap((re) => [...t.matchAll(re)].map((m) => [m.index, m.index + m[0].length]));
    const ACCOUNT_NAME = /[A-Za-z][\w.-]{2,}\s*[(（]\s*[一-鿿]/;
    const rects = [];
    // 只遮捲動容器裡看得到的部分：表格捲到可視範圍外的列，座標落在表格下方，
    // 不裁的話馬賽克會打到分頁「1~111列」和表格下方空白（2026-10-29 Windows 修補事件踩過）
    const clipToScroll = (r, el) => {
      let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
      for (let a = el?.parentElement; a && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (/(hidden|auto|scroll|clip)/.test(s.overflowX + s.overflowY)) {
          const b = a.getBoundingClientRect();
          x1 = Math.max(x1, b.left); y1 = Math.max(y1, b.top); x2 = Math.min(x2, b.right); y2 = Math.min(y2, b.bottom);
        }
      }
      return new DOMRect(x1, y1, Math.max(0, x2 - x1), Math.max(0, y2 - y1));
    };
    // 被視窗蓋住的不遮（11-25：開著新增視窗時，底下表格的人員欄被遮，馬賽克打在視窗中間）：看中心點最上層是不是它自己
    const covered = (c, el) => {
      const x = c.left + c.width / 2, y = c.top + c.height / 2;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
      const hit = document.elementFromPoint(x, y);
      return !!hit && !el.contains(hit) && !hit.contains(el);
    };
    const add = (r, el) => {
      const c = el ? clipToScroll(r, el) : r;
      if (el && covered(c, el)) return;
      if (c.width > 0 && c.height > 0) rects.push({ x: c.left + scrollX, y: c.top + scrollY, w: c.width, h: c.height });
    };
    // 只遮看得到的：下拉選單（例如「副本通知」）把幾百個人名藏在畫面上，遮了會變成一塊塊白色方塊（2026-10-08 實際踩過）
    const visible = (el) => !!el && el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false
      && !el.closest('.el-select-dropdown, .el-popper[aria-hidden="true"], [style*="display: none"]');
    // 表格格子要「長得像人名」才遮（「通知主管」欄名有主管，內容卻是「0次」）
    // 帳號(英文名) 也算（admin(danielhtlin)，11-24 比對文件截圖踩到）
    const looksLikePerson = (t) => ACCOUNT_NAME.test(t) || /^[A-Za-z][\w.-]{2,}\s*[(（][^)）]+[)）]$/.test(t) || /^[A-Za-z][\w.-]{2,}$/.test(t) || /^[一-鿿]{2,4}(\(派遣\))?$/.test(t);
    // 文字超出格子被截斷時，文字範圍會延伸到隔壁欄：只遮格子裡看得到的部分（2026-10-08 踩過：確認時間、保留標籤被誤遮）
    const addClipped = (r, el) => {
      const box = el?.closest('.cell, td, th, .el-tag, .el-select__tags-text')?.getBoundingClientRect();
      if (!box) return add(r, el);
      const x1 = Math.max(r.left, box.left), y1 = Math.max(r.top, box.top), x2 = Math.min(r.right, box.right), y2 = Math.min(r.bottom, box.bottom);
      if (x2 > x1 && y2 > y1) add(new DOMRect(x1, y1, x2 - x1, y2 - y1), el);
    };
    // 防火牆 Rule 名稱「By<單位>_<人名>:用途」裡的人名（ByOSS_AnsonWang:…），只遮人名那段
    const RULE_OWNER = /By[A-Za-z0-9]+_([A-Za-z][A-Za-z.]+)\s*:/g;
    // 1. 帳號(中文名)、Rule 名稱裡的人名
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent || '';
      if (!visible(n.parentElement)) continue;
      if (ACCOUNT_NAME.test(text)) {
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of Array.from(range.getClientRects())) addClipped(r, n.parentElement);
        continue;
      }
      // 帳號@主機：只遮那一段
      for (const [s, e] of secHits(text)) {
        const range = document.createRange();
        range.setStart(n, s);
        range.setEnd(n, e);
        for (const r of Array.from(range.getClientRects())) addClipped(r, n.parentElement);
      }
      for (const m of text.matchAll(RULE_OWNER)) {
        const start = (m.index ?? 0) + m[0].indexOf(m[1]);
        const range = document.createRange();
        range.setStart(n, start);
        range.setEnd(n, start + m[1].length);
        for (const r of Array.from(range.getClientRects())) addClipped(r, n.parentElement);
      }
    }
    // 2. 表格的人員欄：用 Element Plus 表頭和格子共用的欄位 class 對欄（右側固定欄會讓 index 對錯）
    for (const th of Array.from(root.querySelectorAll('.el-table__header th'))) {
      const col = th.className.match(/el-table_\d+_column_\d+/)?.[0];
      if (!col || !LABEL.test(th.textContent || '') || !visible(th)) continue;
      for (const cell of Array.from(root.querySelectorAll(`td.${col} .cell`))) {
        const t = (cell.textContent || '').trim();
        if (t && looksLikePerson(t) && visible(cell)) add(cell.getBoundingClientRect(), cell);
      }
    }
    // 3. 表單的人員欄位（有值才遮）
    for (const item of Array.from(root.querySelectorAll('.el-form-item'))) {
      const label = item.querySelector('.el-form-item__label')?.textContent || '';
      if (!LABEL.test(label) || !visible(item)) continue;
      const content = item.querySelector('.el-form-item__content');
      // 勾選框／單選鈕的 value 是固定值不是使用者填的，算進來會把「收件對象」這類選項清單誤遮（2026-10-29 軟體合規通知設定踩過）
      const inputs = Array.from(item.querySelectorAll('input:not([type=checkbox]):not([type=radio]), textarea'));
      const hasValue = inputs.some((x) => x.value.trim()) || !!item.querySelector('.el-tag, .el-select__tags-text')
        // Element Plus 2 單選下拉：選到的值顯示在 .el-select__placeholder（沒選時有 is-transparent），不在 input 裡（11-25 一級維運沒遮到）
        || !!item.querySelector('.el-select__placeholder:not(.is-transparent)')?.textContent.trim();
      if (content && hasValue) add(content.getBoundingClientRect(), content);
    }
    // 4. 輸入框的值（不是文字節點，上面的 TreeWalker 看不到）：值是帳號@主機，或欄位標籤是帳號／密碼／主機／Host 且有值 → 遮輸入框
    for (const el of Array.from(root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea'))) {
      const v = (el.value || '').trim();
      if (!v || !visible(el)) continue;
      const label = el.closest('.el-form-item')?.querySelector('.el-form-item__label')?.textContent || '';
      if (secHits(v).length || SEC_LABEL.test(label)) add(el.getBoundingClientRect(), el);
    }
    // 浮水印：系統自己有 .mainContent.hideWatermark::before{display:none}，加上這個 class 就好
    // （自己寫 CSS 蓋不過原本 #MainLayout > .main .mainContent::before 的權重，2026-10-08 試過）
    let hidden = 0;
    for (const el of Array.from(document.querySelectorAll('.mainContent:not(.hideWatermark)'))) { el.classList.add('hideWatermark', 'doc-hid-wm'); hidden++; }
    return { rects, hidden };
  }, { labelSrc: PERSON_LABEL, sec: SECRET_SRC });

  let buf;
  let origin = { x: 0, y: 0, w: 0 };
  try {
    if ('mainFrame' in target) {
      const vp = await page.evaluate(() => ({ x: scrollX, y: scrollY, w: innerWidth }));
      origin = vp;
      buf = await target.screenshot();
    } else {
      const box = await target.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width }; });
      origin = box;
      buf = await target.screenshot();
    }
  } finally {
    await page.evaluate(() => {
      document.querySelectorAll('.doc-hid-wm').forEach((el) => el.classList.remove('hideWatermark', 'doc-hid-wm'));
    }).catch(() => {});
  }
  if (!found.rects.length) return buf;

  const b64 = await page.evaluate(async ({ b64, rects, origin }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const scale = origin.w ? img.width / origin.w : 1;
    const canvas = new OffscreenCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const BLOCK = 8;
    for (const r of rects) {
      // 換成截圖內座標，跟截圖範圍取交集；完全在範圍外的跳過（不能夾成 0，否則會遮錯地方）
      const x0 = (r.x - origin.x) * scale - 2, y0 = (r.y - origin.y) * scale - 2;
      const x1 = x0 + r.w * scale + 4, y1 = y0 + r.h * scale + 4;
      const x = Math.max(0, Math.floor(x0)), y = Math.max(0, Math.floor(y0));
      const w = Math.min(img.width, Math.ceil(x1)) - x, h = Math.min(img.height, Math.ceil(y1)) - y;
      if (w <= 0 || h <= 0) continue;
      const small = new OffscreenCanvas(Math.max(1, Math.ceil(w / BLOCK)), Math.max(1, Math.ceil(h / BLOCK)));
      const sctx = small.getContext('2d');
      sctx.drawImage(canvas, x, y, w, h, 0, 0, small.width, small.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, small.width, small.height, x, y, w, h);
    }
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const out = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode(...out.subarray(i, i + 0x8000));
    return btoa(s);
  }, { b64: buf.toString('base64'), rects: found.rects, origin });
  return Buffer.from(b64, 'base64');
}
