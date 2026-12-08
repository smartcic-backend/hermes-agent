// 即時畫面（12-08 使用者：伺服器沒有螢幕，也要看得到測試現在在點什麼）。
// 瀏覽器照樣無畫面跑，用 Chromium 的 screencast 把畫面一幀幀寫成一張 jpg，辦公室「執行中」卡片每 0.25 秒拿最新一張（plugin_api /live-frame）。
//
//   const { liveView } = require('../lib/live_view.cjs');  await liveView(page);   // 每個要看的 page 叫一次
//
// QA_LIVE_FILE：畫面寫到哪（run_job 開跑時設成 state/flows/<工單>_live.jpg，子程序繼承）。沒設＝什麼都不做。
// 沒人在看就不錄：辦公室開著即時畫面時每次拿圖都摸一下 <QA_LIVE_FILE>.watch，這裡每秒看一次，5 秒沒被摸就停 screencast，有人看才開。
// 同一張工單同時好幾個頁面／worker 都寫同一張圖：誰有新畫面就播誰。失敗一律吞掉，不影響測試本身。
const fs = require('node:fs');

const WATCH_MS = 5000;

function watching(file) {
  try { return Date.now() - fs.statSync(`${file}.watch`).mtimeMs < WATCH_MS; } catch { return false; }
}

async function liveView(page) {
  const file = process.env.QA_LIVE_FILE;
  if (!file || !page) return;
  let cdp = null, on = false, busy = false;
  const frame = ({ data, sessionId }) => {
    try {
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, Buffer.from(data, 'base64'));
      fs.renameSync(tmp, file); // 串流那邊不會讀到寫一半的圖
    } catch { /* 寫不了就少一幀 */ }
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  };
  const tick = async () => {
    if (busy || page.isClosed()) return;
    busy = true;
    try {
      const want = watching(file);
      if (want && !on) {
        if (!cdp) { cdp = await page.context().newCDPSession(page); cdp.on('Page.screencastFrame', frame); }
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 1280, maxHeight: 800 });
        on = true;
      } else if (!want && on) {
        await cdp.send('Page.stopScreencast');
        on = false;
      }
    } catch { /* 頁面關了、不是 Chromium：不看了 */ } finally { busy = false; }
  };
  const timer = setInterval(tick, 1000);
  timer.unref?.();
  page.once('close', () => clearInterval(timer));
  await tick();
}

module.exports = { liveView, WATCH_MS };
