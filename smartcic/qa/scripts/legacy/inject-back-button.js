const fs = require('fs');

// Allure 官方報表本身沒有返回鍵——它是靠瀏覽器原生的返回鍵在 SPA 內部導覽
// （pushState 路由），這是它官方預期的用法。這裡在 generate/watch 產生的
// index.html 裡插入固定位置的按鈕，因為 Allure 是單一 index.html 的 SPA、
// 內部導覽不會整頁重新載入，按鈕插在 <div id="app"> 外面、不會被 Allure 自己
// 的程式碼動到，所以在報表內任何一頁都會一直顯示。
//
// 三顆按鈕：
// 1. 返回鍵：點下去呼叫 history.back()，效果跟按瀏覽器返回鍵一樣。
// 2. 清理舊紀錄：Allure 報表本身沒有管理/刪除舊結果的介面，這顆導回一般測試
//    介面（test-runner/frontend/，Dashboard 前端）並帶 ?openCleanup=1，讓那邊
//    自動彈出清理紀錄的 Modal（見 App.vue/CleanupModal.vue 裡對這個參數的處理）。
// 3. 同步歷史：Allure 3 常駐 watch 模式不會持續把新結果寫進 History 分頁用的
//    allure-history/history.jsonl（只有整個報表流程「正常執行完畢」才會結算，
//    watch 常駐期間不會），這顆按 /api/sync-history 觸發後端跑一次 allure
//    generate 補上這一步，不用像清理紀錄那樣得先刪東西才會順便觸發。
const INJECTED_BUTTONS_HTML = `
    <style>
      .__custom-float-btn {
        position: fixed; left: 20px; z-index: 99999; width: 44px; height: 44px;
        border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.18); cursor: pointer;
        background: #282828; color: #FFFFFF; padding: 0;
        display: inline-flex; align-items: center; justify-content: center;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
        transition: background 0.2s ease, transform 0.15s ease, border-color 0.2s ease;
      }
      .__custom-float-btn:hover:not(:disabled) {
        background: #383838; transform: translateY(-2px) scale(1.05);
        border-color: rgba(255, 255, 255, 0.35);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
      }
      .__custom-float-btn:active:not(:disabled) {
        transform: scale(0.95);
      }
      .__custom-float-btn:disabled {
        opacity: 0.7; cursor: wait;
      }
      @keyframes __customSpin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
    </style>

    <button id="__customBackBtn" class="__custom-float-btn" type="button" title="上一頁" aria-label="上一頁"
      onclick="window.history.back()" style="bottom:20px;">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="19" y1="12" x2="5" y2="12"></line>
        <polyline points="12 19 5 12 12 5"></polyline>
      </svg>
    </button>

    <button id="__customCleanupBtn" class="__custom-float-btn" type="button" title="清理舊測試紀錄" aria-label="清理舊測試紀錄"
      onclick="__customOpenCleanup()" style="bottom:74px;">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6"></polyline>
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        <line x1="10" y1="11" x2="10" y2="17"></line>
        <line x1="14" y1="11" x2="14" y2="17"></line>
      </svg>
    </button>

    <button id="__customSyncHistoryBtn" class="__custom-float-btn" type="button" title="同步歷史：把目前的結果結算進 History 分頁（需要幾秒鐘）" aria-label="同步歷史"
      onclick="__customSyncHistory(this)" style="bottom:128px;">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M23 4v6h-6"></path>
        <path d="M1 20v-6h6"></path>
        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
      </svg>
    </button>

    <script>
      function __customOpenCleanup() {
        try {
          if (window.top && window.top !== window && typeof window.top.openCleanupModal === 'function') {
            window.top.openCleanupModal();
            return;
          }
          if (window.parent && window.parent !== window && typeof window.parent.openCleanupModal === 'function') {
            window.parent.openCleanupModal();
            return;
          }
        } catch (e) {}
        window.top.location.href = '/?openCleanup=1';
      }

      function __customSyncHistory(btn) {
        if (btn.disabled) return;
        var original = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" style="animation:__customSpin 1s linear infinite;"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';
        fetch('/api/sync-history', { method: 'POST' })
          .then(function (r) { if (!r.ok) throw new Error('sync-history failed'); window.location.reload(); })
          .catch(function () {
            btn.disabled = false;
            btn.innerHTML = original;
            alert('同步歷史失敗，請稍後再試一次');
          });
      }
    </script>
`;

// 對記憶體中的 HTML 字串做注入，回傳新字串；已經注入過就原樣傳回。給 reverse
// proxy（test-runner/server.mjs 的 /report-allure）用——每個 response 即時插入，
// 不用碰磁碟，也就不會有「檔案被整包重建、按鈕補不回來」這種問題。
function injectButtonsIntoHtml(html) {
  if (html.includes('__customBackBtn')) return html;
  return html.replace('</body>', `${INJECTED_BUTTONS_HTML}</body>`);
}

// 對磁碟上的檔案做注入。給 scripts/legacy/build-report.js 的一次性 `allure generate`
// 用——那條路徑沒有常駐 server 可以做 reverse proxy，只能直接改寫產出的檔案。
function injectBackButton(indexHtmlPath) {
  if (!fs.existsSync(indexHtmlPath)) return false;
  const html = fs.readFileSync(indexHtmlPath, 'utf-8');
  const next = injectButtonsIntoHtml(html);
  if (next === html) return false;
  fs.writeFileSync(indexHtmlPath, next, 'utf-8');
  return true;
}

module.exports = { injectBackButton, injectButtonsIntoHtml };
