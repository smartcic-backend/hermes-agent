// 自動化測試外掛的共用畫面（儀表板、辦公室）：桌面版 desktop/plugin.js、網頁版 dashboard/dist/index.js 都用這份。
// 兩邊載入方式不同（桌面版是 ESM blob、不能 import 同資料夾的檔；網頁版是一般 <script>、不能 import），
// 所以這支不寫 import／export，由 hermes/setup.mjs 同步時嵌進兩個外殼的「// @@include ../ui.js」那行。
// 改畫面只改這支；兩邊不同的東西（jsx、useQuery、Button、ctx.rest、ctx.os.openExternal、開完整對話）由外殼傳進來。
//   const { MainPage } = makeQaMapUI({ jsx, jsxs, useState, useEffect, useRef, useQuery, Button, navigate })
//   navigate('office'|'dashboard')：切頁（桌面版 host.navigate、網頁版切頁籤）；沒傳就只在本頁捲動
//   頁面元件吃 { ctx }：ctx.rest(path, { timeoutMs }) 回 JSON、ctx.os.openExternal(url)
// eslint-disable-next-line no-unused-vars
function makeQaMapUI({ jsx, jsxs, useState, useEffect, useRef, useQuery, Button, navigate }) {
  const REST = { timeoutMs: 70_000 }
  // 失敗不重試（react-query 預設 3 次）：外掛 504 時第一次載入會一直「讀取中…」好幾分鐘；靠 refetchInterval 下一輪再抓（11-12 傍晚）
  const Q = { retry: false }

  // ---- 共用樣式 ----
  const box = {
    // 不要邊框（platform-ui-polish）：浮起靠陰影＋頂端內高光
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,.06), 0 6px 18px rgba(0,0,0,.16)',
    borderRadius: 12,
    background: 'var(--ui-bg-elevated)',
    padding: '12px 14px'
  }
  const muted = { color: 'var(--ui-text-secondary)', fontSize: 12 } // 11-17：tertiary 在深色模式太淡
  const title = { fontWeight: 600, color: 'var(--ui-text-primary)' }
  // 不用紅色：要你看＝黃、AI 處理＝藍、好了＝綠、沒事＝灰
  const TONE = { warn: 'var(--ui-yellow)', info: 'var(--ui-blue)', ok: 'var(--ui-green)', none: 'var(--ui-text-tertiary)' }

  // 按鈕、膠囊、凹槽（11-13 辦公室按鈕重做；美感照 platform-ui-polish：不要邊框、立體只用陰影＋頂端內高光、柔和色、按下有回應）
  // hover／active 要 CSS，inline style 做不到 → 每頁放一份 <style>
  const CSS = `
.qa-act{border:0;border-radius:8px;height:28px;padding:0 12px;font:inherit;font-size:12px;line-height:28px;white-space:nowrap;cursor:pointer;
  color:var(--ui-text-primary);background:rgba(127,127,127,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 1px 2px rgba(0,0,0,.18);
  transition:transform .12s ease,box-shadow .12s ease,background .12s ease}
.qa-act:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 0 10px rgba(144,185,211,.35)}
.qa-act:active:not(:disabled){transform:scale(.98)}
.qa-act:disabled{opacity:1;cursor:default;background:transparent;box-shadow:none;outline:1px dashed rgba(127,127,127,.5);outline-offset:-1px;color:var(--ui-text-tertiary);font-weight:400}
.qa-act.primary{background:#E5E4E2;color:#031927;font-weight:600}
.qa-act.ghost{background:transparent;box-shadow:none;color:var(--ui-text-secondary)}
.qa-act.ghost:hover:not(:disabled){background:rgba(127,127,127,.12);box-shadow:none}
/* 開 Trace：湖水藍＋底線，看得出可以點（12-24 使用者） */
.qa-act.link{background:transparent;box-shadow:none;color:#6FB8C4;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.qa-act.link:hover:not(:disabled){background:rgba(111,184,196,.14);box-shadow:none;color:#9AD3DC}
.qa-act.link:disabled{text-decoration:none;font-weight:400;color:var(--ui-text-tertiary)}
a.qa-a{color:#6FB8C4;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
a.qa-a:hover{color:#9AD3DC}
.qa-act.armed{background:color-mix(in srgb,var(--ui-yellow) 24%,transparent);color:var(--ui-yellow)}
.qa-act.sm{height:24px;line-height:24px;padding:0 9px;font-size:11px}
.qa-pill{border:0;border-radius:999px;height:26px;padding:0 11px;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap;
  color:var(--ui-text-secondary);background:rgba(127,127,127,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.06);transition:background .12s,color .12s}
.qa-pill:hover{background:rgba(127,127,127,.2)}
.qa-pill.on{background:#E5E4E2;color:#031927;font-weight:600}
.qa-dot{border:0;background:transparent;font:inherit;font-size:12px;padding:2px 4px;cursor:pointer;color:var(--ui-text-secondary);display:flex;align-items:center;gap:6px;border-radius:6px}
.qa-dot:hover{color:var(--ui-text-primary)}
.qa-act,.qa-pill,.qa-tab,.qa-dot{user-select:none;-webkit-user-select:none}
.qa-tab{border:0;background:transparent;font:inherit;font-size:12px;padding:5px 10px;border-radius:7px;cursor:pointer;color:var(--ui-text-tertiary)}
.qa-tab.on{color:var(--ui-text-primary);background:rgba(127,127,127,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.qa-opt{display:flex;align-items:center;gap:8px;width:100%;border:0;background:transparent;font:inherit;font-size:13px;text-align:left;
  padding:7px 10px;border-radius:7px;cursor:pointer;color:var(--ui-text-primary)}
.qa-opt:hover{background:rgba(127,127,127,.14)}
@keyframes qa-breathe{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes qa-flash{0%{box-shadow:0 0 0 0 rgba(144,185,211,0)}25%{box-shadow:0 0 0 3px rgba(144,185,211,.65),0 0 24px rgba(144,185,211,.45)}100%{box-shadow:0 0 0 0 rgba(144,185,211,0)}}
.qa-flash{animation:qa-flash 1.8s ease-out}
.qa-step{transition:transform .12s}
.qa-step:hover{transform:translateY(-1px)}
.qa-live{animation:qa-breathe 2.4s ease-in-out infinite}
/* 還沒看的報告：按鈕橘色光暈呼吸，引導去看（11-18 使用者）；不用紅 */
@keyframes qa-glow{0%,100%{box-shadow:0 0 0 1px rgba(232,135,72,.55),0 0 6px rgba(232,135,72,.25)}50%{box-shadow:0 0 0 2px rgba(232,135,72,.95),0 0 16px rgba(232,135,72,.6)}}
.qa-act.glow{animation:qa-glow 1.8s ease-in-out infinite;color:rgb(244,170,120)}
/* 11-24 改版：測試類型卡、模組格、大主鈕、左側導覽 */
.qa-act{display:inline-flex;align-items:center;gap:6px}
.qa-type{border:0;font:inherit;text-align:left;cursor:pointer;flex:1 1 140px;min-width:0;display:grid;gap:4px;padding:12px 14px;border-radius:12px;color:var(--ui-text-primary);background:rgba(0,0,0,.18);transition:transform .12s,background .12s}
.qa-type:hover{background:rgba(0,0,0,.26)}
.qa-type.on{background:#E5E4E2;color:#20292C;box-shadow:0 6px 16px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.6)}
.qa-type .d{font-size:11px;color:var(--ui-text-secondary)}.qa-type.on .d{color:#3D4B4F}
.qa-opt.new{background:rgba(111,184,196,.09)}
/* 模組資料夾（12-23 使用者：像資料夾；線上沒有的像 diff 一樣灰掉） */
.qa-tree{border-radius:12px;background:rgba(0,0,0,.18);padding:6px;max-height:460px;overflow:auto}
.qa-tr{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;border-radius:7px;font-size:13px;color:var(--ui-text-primary)}
.qa-tr:hover{background:rgba(127,127,127,.12)}
.qa-tr button{border:0;background:transparent;font:inherit;color:inherit;text-align:left;cursor:pointer;padding:7px 4px}
.qa-tr button:disabled{cursor:default}
.qa-tr .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qa-tr .sg{flex:0 0 12px;text-align:center;font-family:monospace;font-weight:700}
.qa-tr .bx{flex:0 0 16px;width:16px;height:16px;box-sizing:border-box;border-radius:4px;border:1px solid rgba(255,255,255,.35);display:grid;place-items:center;font-size:11px;line-height:1;color:#20292C}
.qa-tr .bx.on{background:#6FB8C4;border-color:#6FB8C4}
.qa-tr.sel{background:rgba(111,184,196,.16)}
.qa-tr.add{background:rgba(111,184,196,.10)}.qa-tr.add .sg{color:#6FB8C4}
.qa-tr.gone{color:var(--ui-text-tertiary);opacity:.7}.qa-tr.gone .nm{text-decoration:line-through}
.qa-tr .tg{font-size:11px;color:var(--ui-text-tertiary);white-space:nowrap}
.qa-go{border:0;font:inherit;font-size:14px;font-weight:700;cursor:pointer;width:100%;padding:12px;border-radius:999px;background:#E5E4E2;color:#20292C;box-shadow:0 6px 16px rgba(0,0,0,.4);transition:transform .12s}
.qa-go:hover:not(:disabled){transform:translateY(-1px)}.qa-go:disabled{opacity:.45;cursor:default}
.qa-cols-w{container-type:inline-size}
.qa-cols{display:flex;flex-direction:column;gap:16px}
.qa-navcol{display:flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:12px;background:rgba(0,0,0,.18);align-self:flex-start;max-width:100%}
.qa-navcol>.qa-nav{flex:0 0 auto;gap:8px}
.qa-two-w{container-type:inline-size}
.qa-two{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start}
.qa-two>.qa-side{position:sticky;top:12px}
@container (max-width:820px){.qa-two{grid-template-columns:minmax(0,1fr)}.qa-two>.qa-side{order:-1;position:static}}
.qa-nav{border:0;font:inherit;font-size:13px;cursor:pointer;display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:10px;text-align:left;color:var(--ui-text-secondary);background:transparent}
.qa-nav:hover{background:rgba(255,255,255,.05);color:var(--ui-text-primary)}
.qa-nav.on{background:linear-gradient(135deg,#3A474C,#283236);color:var(--ui-text-primary);font-weight:600;box-shadow:0 4px 12px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.08)}
.qa-pill.on{color:#20292C}
@media (prefers-reduced-motion:reduce){.qa-act,.qa-pill,.qa-step{transition:none}.qa-live,.qa-flash,.qa-act.glow{animation:none}}
`
  // 凹槽：放東西的槽（輸入框、下拉、log）
  const slot = { background: 'rgba(0,0,0,.12)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,.18)', borderRadius: 8 }
  // ---- 11-24 改版（Figma 563:14903 等五張「重新設計草稿」）：圖示、層次、橘色＝失敗 ----
  TONE.fail = '#E88748' // 失敗＝橘、待決策＝黃，兩個要分得出來（11-24 使用者）；不用紅
  const CARD_BG = 'linear-gradient(135deg, #2A3438, #1E2428)'
  const PAGE_BG = 'linear-gradient(135deg, #1F2A2E, #121418)'
  const ACC = '#90B9D3'
  const cir = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
  const rec = (x, y, w, h) => `M${x + 2} ${y}h${w - 4}a2 2 0 0 1 2 2v${h - 4}a2 2 0 0 1-2 2h${-(w - 4)}a2 2 0 0 1-2-2v${-(h - 4)}a2 2 0 0 1 2-2z`
  // 線條圖示（24 格、描邊）；草稿用 Teal Icons，這裡同名
  const ICONS = {
    'play-circle': [cir(12, 12, 10), 'M10 8l6 4-6 4z'], check: [cir(12, 12, 10), 'M8 12.5l3 3 5-6'],
    search: [cir(11, 11, 7), 'M21 21l-5-5'], branch: ['M6 3v12', cir(18, 6, 3), cir(6, 18, 3), 'M18 9a9 9 0 0 1-9 9'],
    package: ['M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z', 'M3.3 7L12 12l8.7-5M12 22V12'],
    database: ['M3 5c0-1.7 4-3 9-3s9 1.3 9 3-4 3-9 3-9-1.3-9-3z', 'M21 12c0 1.7-4 3-9 3s-9-1.3-9-3', 'M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5'],
    reopen: ['M1 4v6h6', 'M3.5 15a9 9 0 1 0 2.1-9.4L1 10'], eye: ['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', cir(12, 12, 3)],
    arrow: ['M5 12h14M12 5l7 7-7 7'], inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z'],
    server: [rec(2, 2, 20, 8), rec(2, 14, 20, 8), 'M6 6h.01M6 18h.01'], tag: ['M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z', 'M7 7h.01'],
    sliders: ['M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0', cir(16, 6, 2), cir(10, 12, 2), cir(18, 18, 2)],
    flag: ['M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z', 'M4 22v-7'],
    alert: ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4M12 17h.01'],
    'alert-circle': [cir(12, 12, 10), 'M12 8v4M12 16h.01'], help: [cir(12, 12, 10), 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01'],
    bell: ['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.7 21a2 2 0 0 1-3.4 0'], clock: [cir(12, 12, 10), 'M12 6v6l4 2'],
    ext: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6M10 14L21 3'], x: ['M18 6L6 18M6 6l12 12'],
    refresh: ['M23 4v6h-6M1 20v-6h6', 'M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15'],
    wrench: ['M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z'],
    play: ['M6 4l13 8-13 8z'], star: ['M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.1 2 9.3l6.9-1z'],
    sparkle: ['M12 3l1.9 5.8 6.1 1.9-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9z'], na: [cir(12, 12, 10), 'M5 19L19 5'],
    users: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', cir(9, 7, 4), 'M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8'],
    grid: [rec(3, 3, 7, 7), rec(14, 3, 7, 7), rec(14, 14, 7, 7), rec(3, 14, 7, 7)], list: ['M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01']
  }
  const Icon = ({ name, size = 16, color = 'currentColor', style }) => jsx('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, style: { flex: '0 0 auto', display: 'block', ...style }, children: (ICONS[name] || []).map((d, i) => jsx('path', { d }, i)) })
  // 右側摘要卡（每頁右邊最亮的那張）：大數字＋分項列＋底部動作
  const StepHead = ({ n, text }) => jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [
    jsx('span', { style: { width: 22, height: 22, borderRadius: 99, background: ACC, color: '#20292C', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }, children: n }),
    jsx('span', { style: { fontSize: 15, fontWeight: 700, color: 'var(--ui-text-primary)' }, children: text })
  ] })
  const field = { ...slot, height: 30, padding: '0 10px', fontSize: 12, border: 0, outline: 'none', color: 'var(--ui-text-primary)', minWidth: 0, fontFamily: 'inherit' }
  // 查詢框（11-27 使用者：資訊多的地方都要能查）：空白分開的每個字都要出現（不分大小寫），比對標題、模組、頁面、結果等文字
  const hit = (q, ...xs) => { const ws = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return true; const s = xs.flat().filter((x) => x != null).join(' ').toLowerCase(); return ws.every((w) => s.includes(w)) }
  function SearchBox({ value, onChange, placeholder = '查詢', n, style }) {
    return jsxs('div', { style: { position: 'relative', display: 'flex', alignItems: 'center', flex: '0 1 260px', minWidth: 160, ...style }, children: [
      jsx(Icon, { key: 'i', name: 'search', size: 14, color: 'var(--ui-text-tertiary)', style: { position: 'absolute', left: 9, pointerEvents: 'none' } }),
      jsx('input', { key: 'q', value, placeholder, onChange: (e) => onChange(e.target.value), onKeyDown: (e) => { if (e.key === 'Escape') onChange('') }, style: { ...field, width: '100%', boxSizing: 'border-box', paddingLeft: 28, paddingRight: value ? 56 : 10 } }),
      value ? jsxs('span', { key: 'r', style: { position: 'absolute', right: 6, display: 'flex', alignItems: 'center', gap: 4 }, children: [
        n != null ? jsx('span', { key: 'n', style: { ...muted, fontSize: 11 }, children: `${n} 筆` }) : null,
        jsx('button', { key: 'x', type: 'button', title: '清除', onClick: () => onChange(''), style: { background: 'none', border: 0, color: 'var(--ui-text-secondary)', cursor: 'pointer', padding: '0 2px', fontSize: 14, lineHeight: 1 }, children: '×' })
      ] }) : null
    ] })
  }

  function Act({ kind = '', sm, busy, disabled, onClick, title: tip, children, style }) {
    return jsx('button', { type: 'button', className: `qa-act ${kind}${sm ? ' sm' : ''}`, disabled: disabled || busy, onClick, title: tip, style, children: busy ? '處理中…' : children })
  }
  // 會寫資料、做了收不回來的動作：按第一次變「確定〇〇？」，3 秒內再按才執行（不用 confirm 對話框，桌面版網頁版都能用）
  // 11-27 實測：「重跑失敗」要按兩下沒提示 → 按第一下後字寫「再按一下」，滑鼠提示也寫要按兩下
  function Confirm({ label, ask, kind = '', sm, busy, disabled, onDo, title: tip }) {
    const [arm, setArm] = useState(false)
    useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 3000); return () => clearTimeout(t) }, [arm])
    const hint = arm ? '3 秒內再按一下才會執行；不按就自動取消' : `${tip ? tip + '。' : ''}按兩下才執行：第一下確認、3 秒內再按一下`
    return jsx(Act, { kind: arm ? 'armed' : kind, sm, busy, disabled, title: hint, onClick: () => { if (arm) { setArm(false); onDo() } else setArm(true) }, children: arm ? `${(ask || `確定${label}？`).replace(/？$/, '')}？再按一下` : label })
  }
  // D7 網頁版（12-01，外掛設 QA_OPEN_MODE=web：Hermes 在伺服器上、沒有螢幕）：看報告回整頁 HTML（bundle）、Trace／附件回檔案（download；Trace 另給 viewer＝檢視器網頁），
  // 由這個瀏覽器開或下載。外掛 API 要帶驗證標頭，不能直接給網址；按下到資料回來可能超過瀏覽器允許跳視窗的幾秒 → 開不出來就給「開啟」鈕再按一下。
  // 桌面版（本機模式）回的是 opened，不會走到這裡。show(m)：m＝{ tone, node, text }
  const b64Blob = (b64, type) => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type }) }
  function deliver(r, show) {
    if (!r || !(r.bundle || r.download)) return false
    const items = []
    if (r.bundle) items.push({ label: '開報告', url: URL.createObjectURL(new Blob([r.bundle], { type: 'text/html;charset=utf-8' })) + (r.anchor ? `#${r.anchor}` : ''), open: true })
    for (const f of r.download || []) items.push({ label: f.view ? `開 ${f.name}` : `下載 ${f.name}`, url: URL.createObjectURL(b64Blob(f.b64, f.type || 'application/octet-stream')), name: f.name, open: !!f.view })
    const act = (x) => {
      if (x.open) { try { return !!window.open(x.url, '_blank') } catch { return false } }
      const a = document.createElement('a'); a.href = x.url; a.download = x.name; document.body.appendChild(a); a.click(); a.remove(); return true
    }
    const blocked = items.filter((x) => !act(x))
    const text = blocked.length ? '瀏覽器擋了自動開啟，按右邊開：' : r.bundle ? '已開報告（新分頁）' : r.viewer ? `已下載 ${items.length} 個 Trace 檔` : `已下載 ${items.length} 個`
    show({ tone: 'ok', text, node: jsxs('span', { style: { display: 'inline-flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }, children: [
      text,
      ...blocked.map((x, i) => jsx('button', { key: `b${i}`, type: 'button', className: 'qa-lc-link', style: { padding: 0 }, onClick: () => act(x), children: `${x.label} ↗` })),
      r.viewer ? jsx('a', { key: 'v', className: 'qa-a', href: r.viewer, target: '_blank', rel: 'noopener', title: '檔案在你的瀏覽器裡開，不會上傳', children: '開 Trace 檢視器，把剛下載的檔案拖進去 ↗' }) : null
    ] }) })
    return true
  }
  // 呼叫一支會動資料的 API：busy＝哪個鈕在跑；失敗訊息放 msg；成功時 onOk(r)
  function useAction(ctx) {
    const [busy, setBusy] = useState('')
    const [msg, setMsg] = useState(null)
    const run = async (key, path, onOk) => {
      setBusy(key); setMsg(null)
      try {
        const r = await ctx.rest(path, REST)
        if (r?.error) setMsg({ tone: 'warn', text: r.error })
        else if (deliver(r, setMsg)) { /* 網頁版：報告／trace 交給瀏覽器 */ }
        else if (onOk) onOk(r)
      } catch (e) { setMsg({ tone: 'warn', text: String(e.message || e) }) }
      setBusy('')
    }
    return { busy, msg, setMsg, run }
  }
  const Msg = ({ msg }) => (msg ? jsx('div', { style: { fontSize: 12, color: TONE[msg.tone] || 'var(--ui-text-secondary)', wordBreak: 'break-all' }, children: msg.node || msg.text }) : null)
  const qs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== false && v !== null).map(([k, v]) => `${k}=${encodeURIComponent(v === true ? '1' : v)}`).join('&')

  function Page({ children }) {
    return jsx('div', {
      // 用 grid 不用 flex column：flex 會把固定高度的區塊壓扁、下方內容被切掉
      // 欄寬鎖在 minmax(0,1fr)：預設 auto 欄會被長文字撐寬，整頁跟著變寬、內容被推到畫面外
      style: { height: '100%', overflowY: 'auto', overflowX: 'hidden', padding: 20, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: 14, background: PAGE_BG, userSelect: 'text', WebkitUserSelect: 'text' }, // 11-17：外殼預設不能選字，結果、錯誤訊息要能複製
      children: [jsx('style', { children: CSS }, 'qa-css'), ...[].concat(children)]
    })
  }

  function Loading() { return jsx('div', { style: muted, children: '讀取中…' }) }

  const ago = (iso) => {
    if (!iso) return ''
    const s = (Date.now() - new Date(iso).getTime()) / 1000
    if (s < 60) return '剛剛'
    if (s < 3600) return `${Math.round(s / 60)} 分鐘前`
    if (s < 86400) return `${Math.round(s / 3600)} 小時前`
    return `${Math.round(s / 86400)} 天前`
  }

  // ---- 失敗項目（儀表板用） ----
  // ---- 引導（11-13 使用者：沒有 UX 引導，不知道點哪）：今日進度四步驟（Figma 156:8064）＋跳到該區塊 ----
  // 跳區塊：區塊加 id「qa-at-<名稱>」；在別頁 → 先切頁（桌面版 host.navigate、網頁版切頁籤），新頁掛上時捲過去並閃一下
  // D39 起只有一頁：PAGE_OF 全是 main；assign（交辦工作）是抽屜，不是區塊
  const PAGE_OF = { running: 'main', todo: 'main', map: 'main', results: 'main', env: 'main', peek: 'main' }
  let pendingAt = null
  function flashTo(name) {
    const el = document.getElementById(`qa-at-${name}`)
    if (!el) return false
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    el.classList.remove('qa-flash'); void el.offsetWidth; el.classList.add('qa-flash')
    return true
  }
  function goTo(name, here) {
    // 11-24 起主頁分頁：先切到那一頁再閃
    if (switchSec) { switchSec(name); setTimeout(() => flashTo(name), 150); return }
    if (name === 'assign') { if (openAssign) openAssign(); return }
    if (flashTo(name)) return
    pendingAt = name
    if (navigate) navigate(PAGE_OF[name])
  }
  // 頁面掛上時：有待跳的區塊就跳（等資料畫出來，最多試 3 秒）
  function usePendingJump() {
    useEffect(() => {
      if (!pendingAt) return
      let n = 0
      const t = setInterval(() => { if (flashTo(pendingAt) || ++n > 15) { pendingAt = null; clearInterval(t) } }, 200)
      return () => clearInterval(t)
    }, [])
  }

  // 兩頁共用：待決定件數（/todo，後端快取 30 秒）
  function useTodoCount(ctx) {
    const t = useQuery({ ...Q, queryKey: ['qa-map', 'todo'], queryFn: () => ctx.rest('/todo', REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 10_000 : 30_000) })
    const d = t.data && t.data.ok ? t.data : null
    return d ? d.questions.length + d.bugs.length + d.jobs.length : null
  }
  let closeDrawers = null
  let switchSec = null
  // 主頁分頁（11-24 使用者：一頁太亂，切分頁、左邊導覽可點）；區塊名 → 分頁
  const SEC_OF = { assign: 'assign', running: 'jobs', results: 'jobs', todo: 'todo', map: 'map', env: 'jobs', peek: 'todo' }

  // ---- 問題地圖（Figma 545:14217「這輪的問題」、545:14571「以前的錯還在嗎」）：資料 /round（平台 /api/map/round）、/dashboard 的 health ----
  const CAT_TONE = { 疑似新缺陷: 'none', 改版: 'none', 待人判斷: 'none' }
  // 11-27：trace／截圖只在跑那輪的本機有（results/rounds 只記路徑）→ 交給外掛 /round-attach 在本機開；不在這台就不給按鈕、寫一句
  function MapDetail({ ctx, x }) {
    const a = useAction(ctx)
    const trace = (x.attachments || []).find((t) => t.name === 'trace')
    const shot = (x.attachments || []).find((t) => t.type === 'image/png')
    const open = (t, key) => a.run(key, `/round-attach?${qs({ p: t.p })}`, (r) => a.setMsg({ tone: 'ok', text: r.opened ? `已開 ${r.opened} 個` : '已開' }))
    return jsxs('div', { style: { ...slot, padding: '10px 12px', display: 'grid', gap: 6, margin: '0 0 6px' }, children: [
      jsx('div', { style: { fontSize: 12, color: 'var(--ui-text-secondary)' }, children: `${x.file || ''}　${x.title || ''}` }),
      jsx('div', { style: { fontSize: 12, color: 'var(--ui-text-primary)', fontFamily: 'var(--font-mono, monospace)', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: 90, overflow: 'auto' }, children: x.error || x.symptom || '—' }),
      x.why ? jsx('div', { style: { ...muted, fontSize: 11 }, children: `為什麼這樣分：${x.why}` }) : null,
      !trace && !shot && x.localOnly ? jsx('div', { style: { ...muted, fontSize: 11 }, children: 'trace／截圖在跑這輪的那台電腦上，這台沒有' }) : null,
      jsx(Msg, { msg: a.msg }),
      actions([
        trace ? jsx(Act, { key: 't', sm: true, kind: 'primary', busy: a.busy === 't', onClick: () => open(trace, 't'), children: '開 trace' }) : null,
        shot ? jsx(Act, { key: 's', sm: true, busy: a.busy === 's', onClick: () => open(shot, 's'), children: '截圖' }) : null,
        x.bug ? jsx(Act, { key: 'b', sm: true, kind: 'ghost', onClick: () => ctx.os.openExternal(x.bug.url), children: `Notion 缺陷（${x.bug.status || '—'}）↗` }) : null
      ])
    ] })
  }

  // 一列＝一個失敗：模組 › 頁面｜現象｜分類｜提出｜查看（點開看 trace）
  const MAP_COLS = { display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1.5fr) 90px 80px 44px', gap: 10, alignItems: 'center' }
  // 錯誤原文 → 一句人話（表格裡看得懂；原文留在 title 和「查看」）
  const plainSymptom = (x) => {
    const t = String(x.symptom || '').trim()
    if (t && !/expect\(|locator\(|Error:|at .*:\d+/.test(t)) return t.split('\n')[0]
    const e = String(x.symptom || x.error || '')
    if (!e) return '—'
    if (/Timeout|timed? ?out|逾時/i.test(e)) return '等太久，畫面沒出現要的東西'
    if (/toHaveCount|toHaveLength/.test(e)) return '筆數跟預期不同'
    if (/toBeVisible|toBeAttached|not found|no element/i.test(e)) return '畫面上找不到該有的東西'
    if (/toHaveText|toContainText|toHaveValue/.test(e)) return '畫面上的文字跟預期不同'
    if (/\b5\d\d\b/.test(e)) return '伺服器回錯誤（5xx）'
    if (/\b4\d\d\b/.test(e)) return '請求被拒（4xx）'
    if (/expect\(/.test(e)) return '結果跟預期不同'
    return e.split('\n')[0]
  }
  function MapTable({ ctx, items }) {
    const [open, setOpen] = useState(null)
    if (!items.length) return jsx('div', { style: { ...muted, padding: '6px 0' }, children: '這一輪沒有要人看的失敗' })
    return jsxs('div', { style: { display: 'grid' }, children: [
      jsxs('div', { style: { ...MAP_COLS, ...muted, fontSize: 11, padding: '0 10px 6px' }, children: [jsx('span', { children: '頁面' }), jsx('span', { children: '現象' }), jsx('span', { children: '分類' }), jsx('span', { children: '提出' }), jsx('span', {})] }),
      ...items.map((x) => {
        const k = `${x.i}`
        const on = open === k
        return jsxs('div', { children: [
          jsxs('button', {
            type: 'button', className: 'qa-opt', onClick: () => setOpen(on ? null : k),
            style: { ...MAP_COLS, padding: '9px 10px', background: on ? 'rgba(127,127,127,.12)' : undefined, borderBottom: '1px solid var(--ui-stroke-tertiary)', borderRadius: on ? '8px 8px 0 0' : 0 },
            children: [
              jsx('span', { style: { fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: `${x.module || '未分模組'} › ${x.page || '—'}`, children: x.page || x.module || '—' }),
              jsx('span', { style: { fontSize: 12, color: 'var(--ui-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: x.symptom || x.error, children: plainSymptom(x) }),
              jsx('span', { style: { fontSize: 12, color: TONE[CAT_TONE[x.cat]] || 'var(--ui-text-secondary)' }, children: x.cat }),
              jsx('span', { style: { fontSize: 12, color: 'var(--ui-text-secondary)' }, children: x.role || '—' }),
              jsx('span', { style: { fontSize: 12, color: 'var(--ui-blue)', textDecoration: 'underline', textUnderlineOffset: 2 }, children: on ? '收起' : '查看' })
            ]
          }),
          on ? jsx(MapDetail, { ctx, x }) : null
        ] }, k)
      })
    ] })
  }

  // 熱力圖：一列一個模組、一格一頁（頁面跟「開始測試」同一份）。格子＝這頁最後的狀態：已知錯還在、最後一次測試沒過（黃）、
  // 最後一次通過或以前的錯修好了（綠）、還沒測過（暗）。滑過看頁名＋最後一次測試；點有缺陷的格子開 Notion（12-18 #15）
  const CELL = { still: { bg: 'rgba(229,228,226,.78)', glow: 'none' }, fail: { bg: 'var(--ui-yellow)', glow: 'none' }, pass: { bg: '#C5E2CB', glow: 'none' }, fixed: { bg: '#C5E2CB', glow: 'none' }, none: { bg: 'rgba(127,127,127,.20)', glow: 'none' } }
  const CELL_WORD = { still: '已知錯還在', fail: '最後一次測試沒過', pass: '最後一次測試通過', fixed: '以前的錯修好了', none: '還沒測過' }
  const at2 = (iso) => (iso ? new Date(iso).toLocaleString('zh-TW', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '')
  function HeatMap({ ctx, modules, known }) {
    const bugOf = (m, page) => known.find((b) => b.module === m && String(b.page || '').split(/[、,]/).map((s) => s.trim()).includes(page))
    // 模組篩選（11-17 使用者）：不選＝全部；選擇記在這台電腦（localStorage，讀不到就當全部）
    const [pick, setPick] = useState(() => { try { return JSON.parse(localStorage.getItem('qa-map.heat.pick') || '[]') } catch { return [] } })
    const save = (v) => { setPick(v); try { localStorage.setItem('qa-map.heat.pick', JSON.stringify(v)) } catch {} }
    if (!modules.some((m) => m.cells.some((c) => c.state !== 'none'))) return jsx('div', { style: muted, children: '還沒有測試結果：到「開始測試」選頁面跑過一次，這裡就會一頁一格顯示結果' })
    const shown = pick.length ? modules.filter((m) => pick.includes(m.module)) : modules
    const chip = (key, label, on, onClick) => jsx('button', { key, type: 'button', className: `qa-pill${on ? ' on' : ''}`, onClick,
      style: { fontSize: 12, padding: '3px 10px' }, children: label }) // 選中的樣式交給 .qa-pill.on（淺底深字，深淺主題都看得清楚）
    return jsxs('div', { style: { display: 'grid', gap: 16 }, children: [
      jsxs('div', { key: 'filter', style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }, children: [
        chip('all', '全部', !pick.length, () => save([])),
        ...modules.map((m) => chip(m.module, m.still ? `${m.module} ${m.still}` : m.module, pick.includes(m.module),
          () => save(pick.includes(m.module) ? pick.filter((x) => x !== m.module) : [...pick, m.module])))
      ] }),
      ...shown.map((m) => jsxs('div', { style: { display: 'grid', gridTemplateColumns: '150px minmax(0,1fr) auto', gap: 20, alignItems: 'center' }, children: [
        jsx('span', { style: { fontSize: 13, color: m.still || m.fixed ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)', fontWeight: m.still ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, children: m.module }),
        !m.cells.some((c) => c.state !== 'none') ? jsx('span', { style: muted, children: `還沒測過（${m.cells.length} 頁）` }) : jsx('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8 }, children: (m.cells || []).map((c, i) => {
          const s = CELL[c.state] || CELL.none
          const bug = c.state === 'still' || c.state === 'fixed' ? bugOf(m.module, c.page) : null
          return jsx('button', {
            type: 'button', title: [`${m.module} › ${c.page}`, c.test ? `最後一次測試：${at2(c.test.at)} ${c.test.verdict}` : '還沒測過', c.state === 'still' || c.state === 'fixed' ? CELL_WORD[c.state] : '', bug ? bug.title : ''].filter(Boolean).join('\n'),
            onClick: bug ? () => ctx.os.openExternal(bug.url) : undefined,
            style: { width: 15, height: 15, borderRadius: 4, border: 0, padding: 0, background: s.bg, boxShadow: s.glow, cursor: bug ? 'pointer' : 'default' }
          }, i)
        }) }),
        jsx('span', { style: { fontSize: 13, whiteSpace: 'nowrap', color: m.still || m.fail ? 'var(--ui-text-secondary)' : m.pass || m.fixed ? TONE.ok : 'var(--ui-text-tertiary)' }, children: [m.fail ? `沒過 ${m.fail}` : '', m.pass ? `通過 ${m.pass}` : '', m.still ? `錯還在 ${m.still}` : '', m.fixed ? `修好 ${m.fixed}` : ''].filter(Boolean).join('・') })
      ] }, m.module)),
      jsx('div', { style: { display: 'flex', gap: 14, marginTop: 4 }, children: [['fail', '最後一次沒過'], ['pass', '最後一次通過'], ['still', '已知錯還在'], ['none', '還沒測過']].map(([k, label]) => jsxs('span', { style: { ...muted, display: 'flex', alignItems: 'center', gap: 5 }, children: [
        jsx('span', { style: { width: 10, height: 10, borderRadius: 2, background: CELL[k].bg } }), label
      ] }, k)) })
    ] })
  }

  // 每筆缺陷一顆 Trace：開它記錄的 trace（11-25 使用者：有錯的地方都要放對應的 trace）；不在這台就顯示原因
  function TraceBtn({ ctx, id }) {
    const [busy, setBusy] = useState(false)
    const [msg, setMsg] = useState(null)
    if (!id) return null
    const go = async (e) => {
      e.stopPropagation(); setBusy(true); setMsg('')
      try {
        // trace 在本機或 GitHub（後台先用 gh 抓回來）都由 /bug-trace 開 Trace Viewer
        const r = await ctx.rest(`/bug-trace?id=${encodeURIComponent(id)}`, REST)
        if (!r.error && deliver(r, setMsg)) { /* 網頁版：下載 trace＋檢視器連結 */ }
        else setMsg({ text: r.error ? r.error : `已開 ${r.opened} 個` })
      } catch (er) { setMsg({ text: String(er.message || er) }) }
      setBusy(false)
    }
    return jsxs('span', { onClick: (e) => e.stopPropagation(), style: { display: 'inline-flex', alignItems: 'center', gap: 6, flex: '0 0 auto' }, children: [
      msg ? jsx('span', { style: { fontSize: 11, color: msg.tone === 'ok' ? TONE.ok : 'var(--ui-text-secondary)', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: msg.text, children: msg.node || msg.text }) : null,
      jsx(Act, { sm: true, kind: 'link', busy, disabled: busy, onClick: go, title: '用 Trace Viewer 看這筆失敗的每一步畫面、網路、錯誤', children: 'Trace' })
    ] })
  }
  function KnownList({ ctx, known: all0, q }) {
    const known = all0.filter((b) => hit(q, b.module, b.page, b.title, b.last, b.status))
    const [all, setAll] = useState(false)
    // 缺陷表網址：程式用頁名找到的（12-30 使用者：id 不寫死）；跟待辦共用同一份查詢
    const bugDbUrl = useQuery({ ...Q, queryKey: ['qa-map', 'todo'], queryFn: () => ctx.rest('/todo', REST) }).data?.bugDbUrl
    const open = known.filter((b) => b.last !== '修好了' && b.last !== '已修好')
    const done = known.length - open.length
    const rows = all || q ? known : open.slice(0, 6)
    if (q && !known.length) return jsx('div', { style: muted, children: `沒有符合「${q}」的已知缺陷` })
    // minmax(0,1fr)：不換行的長頁名不能把欄撐寬（12-30 使用者：右邊狀態和 Trace 被切掉）
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }, children: [
      // 11-24：整列點了開 Notion 那筆（原本下面「詳細」又列一次頁名連結，重複）
      ...rows.map((b, i) => jsxs('div', { title: b.url ? '在 Notion 開這筆 ↗' : b.title, onClick: b.url ? () => ctx.os.openExternal(b.url) : undefined, style: { display: 'flex', gap: 10, alignItems: 'center', padding: '9px 2px', borderBottom: '1px solid var(--ui-stroke-tertiary)', cursor: b.url ? 'pointer' : 'default' }, children: [
        jsx('span', { style: { width: 8, height: 8, borderRadius: 2, flex: '0 0 auto', background: /修好/.test(b.last || '') ? CELL.fixed.bg : CELL.still.bg } }),
        jsxs('div', { style: { flex: 1, minWidth: 0 }, children: [
          jsx('div', { style: { fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `${b.module} › ${b.page || '—'}` }),
          jsx('div', { style: { ...muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: b.title, children: b.title })
        ] }),
        jsx('span', { style: { fontSize: 12, whiteSpace: 'nowrap', color: /修好/.test(b.last || '') ? TONE.ok : 'var(--ui-text-secondary)' }, children: [b.last || '沒驗證', b.status].filter(Boolean).join('・') }),
        jsx(TraceBtn, { ctx, id: b.url }),
      ] }, i)),
      jsxs('div', { style: { display: 'flex', gap: 8, marginTop: 8 }, children: [
        !all && known.length > rows.length ? jsx(Act, { key: 'm', kind: 'ghost', onClick: () => setAll(true), children: `看全部 ${known.length} 筆（修好了 ${done} 筆）` }) : null,
        bugDbUrl ? jsx(Act, { key: 'bt', kind: 'ghost', onClick: () => ctx.os.openExternal(bugDbUrl), children: 'Notion 原表 ↗' }) : null
      ] })
    ] })
  }

  // 輪次卡：輪次、通過率、需要人看（分類計數）、其他；下面切「這輪的問題／以前的錯還在嗎」
  function RoundCard({ ctx, health, only, noList }) {
    const [sel, setSel] = useState('')
    const [view, setView] = useState(only || 'round')
    const [others, setOthers] = useState(false)
    const r = useQuery({ ...Q, queryKey: ['qa-map', 'round', sel], queryFn: () => ctx.rest(`/round?${qs({ id: sel })}`, REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 10_000 : 60_000) })
    const d = r.data && r.data.items ? r.data : null
    const round = d?.round || health?.round
    const prev = d?.prev || health?.prev
    const items = d?.items || []
    const human = items.filter((x) => x.group === 'human')
    const rest = items.filter((x) => x.group !== 'human')
    const byCat = (list) => list.reduce((a, x) => ({ ...a, [x.cat]: (a[x.cat] || 0) + 1 }), {})
    const hc = byCat(human)
    const rounds = d?.rounds || []
    const date = (id) => String(id || '').slice(5, 10).replace('-', '/')
    const mins = round?.duration ? Math.round(round.duration / 60000) : null
    const start = round?.startTime ? new Date(round.startTime).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''
    const modules = health?.modules || []
    const known = health?.known || []
    const strip = (light, children) => jsx('div', { style: { display: 'flex', alignItems: 'center', gap: 16, padding: '11px 14px', borderRadius: 10, flexWrap: 'wrap', ...(light ? { background: 'rgba(127,127,127,.10)', color: LC.ink } : { background: 'transparent', padding: '4px 14px' }) }, children })
    const count = (label, n, ink) => jsxs('span', { style: { display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 12, color: ink }, children: [label, jsx('b', { style: { fontSize: 18 }, children: n })] })

    return jsxs('div', { style: { ...box, padding: '16px 18px', display: 'grid', gap: 12 }, children: [
      jsxs('div', { style: { display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }, children: [
        jsxs('div', { style: { flex: '1 1 260px', minWidth: 0 }, children: [
          view === 'round' && jsx('div', { style: { fontSize: 17, ...title }, children: `輪次 ${date(round?.id) || '—'}` }),
          jsx('div', { style: { ...muted, marginTop: view === 'round' ? 2 : 0 }, children: view === 'round'
            ? (round ? [round.scope, start && `${start} 開始`, mins != null && `耗時 ${mins} 分`, round.complete ? '跑完' : '沒跑完'].filter(Boolean).join('・') : (r.data?.error || '讀取中…'))
            : [health?.testedAt && `最後測試 ${at2(health.testedAt)}`, health?.knownDate && `缺陷最後驗證 ${date(health.knownDate)}`].filter(Boolean).join('・') })
        ] }),
        view === 'round' && round ? jsxs('div', { style: { textAlign: 'right' }, children: [
          jsx('div', { style: { ...muted }, children: [`通過率 ${round.rate}%`, `失敗 ${round.failed}／${round.total}`, prev ? `上一輪 ${prev.rate}%` : ''].filter(Boolean).join('・') })
        ] }) : null,
        jsxs('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }, children: [
          view === 'round' && rounds.length ? jsx('select', { value: sel || round?.id || '', onChange: (e) => setSel(e.target.value), title: '切換輪次', style: { ...field, height: 26, fontSize: 11 }, children: rounds.map((x) => jsx('option', { value: x.id, children: `${date(x.id)}　${x.rate}%` }, x.id)) }) : null,
          only ? null : jsx('div', { style: { display: 'flex', gap: 2, padding: 3, borderRadius: 9, background: 'rgba(0,0,0,.14)' }, children: [['round', '這輪的問題'], ['known', '以前的錯還在嗎']].map(([k, label]) =>
            jsx('button', { key: k, type: 'button', className: `qa-tab${view === k ? ' on' : ''}`, onClick: () => setView(k), children: label })) })
        ] })
      ] }),

      ...(view === 'round' ? [
        strip(true, [
          jsxs('div', { key: 'h', style: { minWidth: 110 }, children: [jsx('div', { style: { fontWeight: 700, fontSize: 13 }, children: '需要人看' }), null] }),
          count('疑似新缺陷', hc['疑似新缺陷'] || 0, LC.ink), jsx('span', { key: 'a1', style: { color: LC.sub }, children: '›' }),
          count('改版', hc['改版'] || 0, LC.ink), jsx('span', { key: 'a2', style: { color: LC.sub }, children: '›' }),
          count('待人判斷', hc['待人判斷'] || 0, LC.ink),
          jsx('span', { key: 'sp', style: { flex: 1 } }),
          null
        ].map((c, i) => (c?.key ? c : jsx('span', { children: c }, i)))),
        strip(false, [
          jsx('span', { key: 'o', style: { ...title, fontSize: 13, minWidth: 110 }, children: '其他' }),
          jsx('span', { key: 'n', style: { fontSize: 12, color: 'var(--ui-text-secondary)' }, children: `AI 處理 ${rest.filter((x) => x.group === 'auto').length}・不計入 ${rest.filter((x) => x.group === 'skip').length}` }),
          jsx('span', { key: 'sp', style: { flex: 1 } }),
          rest.length ? jsx(Act, { key: 'x', sm: true, kind: 'ghost', onClick: () => setOthers(!others), children: others ? '收起' : '展開' }) : null
        ]),
        health?.trend?.length > 1 ? jsxs('div', { key: 'trend', style: { display: 'grid', gap: 4 }, children: [
          jsx('div', { style: { ...muted, fontSize: 11 }, children: `近 ${health.trend.length} 輪通過率（點一輪切過去）` }),
          jsx(Trend, { rounds: health.trend, selected: round?.id, onPick: setSel })
        ] }) : null,
        jsx('div', { key: 'tbl', style: { ...title, fontSize: 13, marginTop: 4 }, children: `需要人看　${human.length}` }),
        jsx(MapTable, { key: 'mt', ctx, items: human }),
        others ? jsx(MapTable, { key: 'mo', ctx, items: rest }) : null
      ] : !health ? [jsx(Loading, { key: 'l' })] : [
        jsx(HeatMap, { key: 'hm', ctx, modules, known }),
        noList ? null : jsx(Details, { key: 'kl', label: `未結案缺陷清單 ${known.filter((b) => b.last !== '修好了' && b.last !== '已修好').length} 筆`, children: jsx(KnownList, { ctx, known }) })
      ])
    ] })
  }

  // 近幾輪通過率：一輪一根，點了切到那一輪
  function Trend({ rounds, selected, onPick }) {
    return jsx('div', {
      style: { display: 'flex', alignItems: 'flex-end', gap: 6, height: 64 },
      children: rounds.map((r) => {
        const on = r.id === selected
        return jsxs('button', {
          type: 'button', onClick: () => onPick(r.id), title: `${r.id}：${r.rate}%（失敗 ${r.failed}／${r.total}）`,
          style: { flex: '1 1 0', maxWidth: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, minWidth: 0, background: 'transparent', border: 0, padding: 0, cursor: 'pointer' },
          children: [
            jsx('div', { style: { fontSize: 10, color: on ? 'var(--ui-text-primary)' : 'var(--ui-text-tertiary)' }, children: `${r.rate}%` }),
            jsx('div', { style: { width: '100%', maxWidth: 28, height: Math.max(4, ((r.rate - 50) / 50) * 34), borderRadius: 4, background: on ? 'linear-gradient(#BFE4F7, #6FB8C4)' : 'rgba(127,127,127,.3)', boxShadow: on ? '0 0 10px rgba(111,184,196,.5)' : 'none' } }),
            jsx('div', { style: { fontSize: 10, color: 'var(--ui-text-tertiary)', fontWeight: on ? 600 : 400 }, children: r.id.slice(5, 10).replace('-', '/') })
          ]
        }, r.id)
      })
    })
  }

  // ---- 要你處理（11-13：在辦公室直接處理，不用跳 Notion）：資料 /todo（scripts/jobs/todo_actions.mjs list），動作 /todo-answer、/todo-bug、/todo-job ----
  // 決定卡的「詳細」（D39：Notion 原表平常不露出）
  function NotionFold({ ctx, url, children }) {
    const [open, setOpen] = useState(false)
    return jsxs('div', { style: { display: 'grid', gap: 6 }, children: [
      jsx('button', { type: 'button', className: 'qa-lc-link', style: { justifySelf: 'start', fontWeight: 600, color: LC.ink }, onClick: () => setOpen(!open), children: open ? '收起詳細 ▴' : '詳細 ▾' }),
      open ? jsxs('div', { style: { display: 'grid', gap: 6, padding: '8px 12px', borderRadius: 10, background: LC.faint, fontSize: 12 }, children: [children || null, url ? jsx('button', { type: 'button', className: 'qa-lc-link', style: { justifySelf: 'start', padding: 0 }, onClick: () => ctx.os.openExternal(url), children: isKb(url) ? '在 Hermes 看板看 ↗' : '在 Notion 開原表 ↗' }) : null] }) : null
    ] })
  }
  // 缺陷卡展開看全文（11-13 使用者：看詳細不要再開 Notion）：/todo-bug-detail → todo_actions bug
  function BugDetail({ ctx, id }) {
    const [open, setOpen] = useState(false)
    const [d, setD] = useState(null)
    const [err, setErr] = useState('')
    const load = async () => {
      setOpen(!open)
      if (d || open) return
      try { const r = await ctx.rest(`/todo-bug-detail?id=${id}`, REST); if (r.error) setErr(r.error); else setD(r) } catch (e) { setErr(String(e.message || e)) }
    }
    const [tbusy, setTbusy] = useState(false)
    const [tmsg, setTmsg] = useState('')
    // 按了下載這筆的 trace（12-30 使用者：只看這台 state/traces/<id>/）
    const openTrace = async () => {
      setTbusy(true); setTmsg(''); setErr('')
      try {
        const r = await ctx.rest(`/bug-trace?${qs({ id })}`, REST)
        if (!r.error && deliver(r, (m) => setTmsg(m.text))) { /* 網頁版：下載 trace */ }
        else { setTmsg(r.error ? '' : `已開 ${r.opened} 個`); if (r.error) setErr(r.error) }
      } catch (e) { setErr(String(e.message || e)) }
      setTbusy(false)
    }
    const row = (label, value, k) => value ? jsxs('div', { style: { display: 'grid', gridTemplateColumns: '72px 1fr', gap: 8, fontSize: 12 }, children: [
      jsx('span', { style: { color: LC.sub }, children: label }),
      jsx('span', { style: { color: LC.ink, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }, children: value })
    ] }, k) : null
    return jsxs('div', { style: { display: 'grid', gap: 8 }, children: [
      jsx('button', { type: 'button', className: 'qa-lc-link', style: { justifySelf: 'start', fontWeight: 600, color: LC.ink }, onClick: load, children: open ? '收起詳細 ▴' : '展開詳細（重現步驟、截圖、trace、最後驗證）▾' }),
      open ? jsxs('div', { style: { display: 'grid', gap: 7, padding: '10px 12px', borderRadius: 10, background: LC.faint, maxHeight: 420, overflow: 'auto' }, children: [
        !d && !err ? jsx('div', { style: { fontSize: 12, color: LC.sub }, children: '讀取中…' }) : null,
        err ? jsx('div', { style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: err }) : null,
        ...(d ? [
          row('核對結果', d.核對結果, 'c'),
          d.內文 ? row('內文', d.內文, 'b') : null,
          d.圖片?.length ? jsxs('div', { key: 'img', style: { display: 'grid', gap: 4 }, children: [
            jsx('span', { style: { fontSize: 12, color: LC.sub }, children: `截圖 ${d.圖片.length} 張（點開看大圖；連結約 1 小時有效）` }),
            jsx('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' }, children: d.圖片.map((u, i) => jsx('img', { src: u, alt: `截圖 ${i + 1}`, onClick: () => ctx.os.openExternal(u), style: { height: 84, borderRadius: 6, cursor: 'zoom-in', boxShadow: '0 2px 6px rgba(0,0,0,.2)' } }, i)) })
          ] }) : null,
          row('對應測試', d.對應測試, 't'),
          row('重測方式', d.重測方式, 'r'),
          // trace 存這台 state/traces/<id>/（12-30 使用者）：按了交給瀏覽器下載，拖進 trace.playwright.dev 看
          d.trace ? jsxs('div', { key: 'tr', style: { display: 'grid', gridTemplateColumns: '72px 1fr', gap: 8, fontSize: 12, alignItems: 'start' }, children: [
            jsx('span', { style: { color: LC.sub, paddingTop: 3 }, children: 'trace' }),
            jsxs('div', { style: { display: 'grid', gap: 6, justifyItems: 'start' }, children: [
              jsx(Act, { sm: true, kind: 'primary', busy: tbusy, disabled: tbusy, onClick: openTrace, title: '每一步的畫面、網路、錯誤', children: d.trace > 1 ? `下載 trace（${d.trace} 個）` : '下載 trace' }),
              tmsg ? jsx('span', { style: { fontSize: 11, color: LC.ink }, children: tmsg }) : null,
              jsxs('span', { style: { fontSize: 11, color: LC.sub }, children: [
                '下載後拖進 ',
                jsx('button', { type: 'button', className: 'qa-lc-link', style: { padding: 0, fontSize: 11 }, onClick: () => ctx.os.openExternal('https://trace.playwright.dev/'), children: 'trace.playwright.dev ↗' }),
                ' 看（檔案只在你的瀏覽器裡開，不會上傳）'
              ] })
            ] })
          ] }) : d.traceOld ? row('trace', '舊的 trace 拿不到（12-30 以前存的）；重測還在的話會存新的', 'tr') : null,
          row('最後驗證', [d.最後驗證, d.最後驗證日期].filter(Boolean).join('・'), 'v'),
          row('狀態', (d.狀態 || []).join('、'), 's'),
          row('下一步', d.下一步, 'n'),
          d.issue ? jsxs('div', { key: 'is', style: { display: 'grid', gridTemplateColumns: '72px 1fr', gap: 8, fontSize: 12 }, children: [
            jsx('span', { style: { color: LC.sub }, children: 'GitHub' }),
            jsx('button', { type: 'button', className: 'qa-lc-link', style: { justifySelf: 'start', padding: 0 }, onClick: () => ctx.os.openExternal(d.issue), children: `${d.issue.replace(/^https:\/\/github\.com\//, '')} ↗` })
          ] }) : null,
          row('其他', [d.優先 && `優先 ${d.優先}`, d.發現日期 && `發現 ${d.發現日期}`, d.提出角色 && `${d.提出角色}提出`, d.來源].filter(Boolean).join('・'), 'o'),
          d.url ? jsx('button', { key: 'nt', type: 'button', className: 'qa-lc-link', style: { justifySelf: 'start', padding: 0 }, onClick: () => ctx.os.openExternal(d.url), children: '在 Notion 開原表 ↗' }) : null
        ] : [])
      ] }) : null
    ] })
  }

  // 追蹤中：按了「待發 issue」之後——等腳本發（待發 issue）→ 已發 issue＋連結；bug_issue.mjs 沒開時一直停在待發
  // 11-24 使用者：已發的只列自己開的 issue（scripts/github/issue_watch.mjs 每 5 分鐘讀看板），每列顯示看板欄位＋Issue 重測結果；
  //   「重新比對」＝看板 Done 還沒重測的全部開一張 Issue 重測工單（scripts/flow/issue_retest.mjs），「再測一次」＝只測那筆。結果只顯示在這裡，Notion 狀態由人改
  // 11-27 使用者：確認過的會在看板上 Archive → 另一個顏色，不算待重測
  const BOARD_COLOR = { 'Done(Testing)': '#E7D3F2', QC完成: '#C5E2CB', 問題修正: '#F4B6B6', 'Done(未部屬)': '#A9CBE0', Archived: '#B9A9D9' }
  const VERDICT_TONE = { 已修好: TONE.ok, 還在: TONE.warn }
  // 走到哪一步（12-29）：程式算的（scripts/github/issue_link.mjs stageOf），照「你要做什麼」排；最後一組收起來
  const STAGES = [
    ['要重開', '開發說修好了，測試還是壞的 → 到 GitHub 重開', TONE.warn],
    ['要重測', '開發說修好了，之後還沒驗過 → 按「再測一次」', TONE.warn],
    ['沒連到', 'Notion 不知道這張是哪一筆 → 選一筆連起來，都不是才補建', TONE.warn],
    ['可以關', '驗過修好了，issue 還開著 → 到 GitHub 關掉', TONE.info],
    ['等開發修', '不用做什麼', 'var(--ui-text-secondary)'],
    ['結案', 'issue 關了，也驗過修好', TONE.ok]
  ]
  // 沒連到的：從最像的幾筆選；選了才寫進 Notion
  function PickBug({ ctx, t, onDone }) {
    const a = useAction(ctx)
    const [id, setId] = useState('') // 不預選：猜的可能是錯的，順手一按就連錯
    const opt = (v, text) => jsx('option', { key: v || 'none', value: v, style: { color: '#222' }, children: text })
    return jsxs('div', { style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0 8px 18px' }, children: [
      jsxs('select', { key: 's', value: id, 'aria-label': `#${t.number} 是哪一筆缺陷`, onChange: (e) => setId(e.target.value), style: { ...field, flex: '1 1 260px', minWidth: 0 }, children: [opt('', '這是哪一筆？（最像的排前面）'), ...(t.like || []).map((b) => opt(b.id, b.標題)), opt('new', '都不是，Notion 還沒有這筆')] }),
      !id ? null : id !== 'new' ? jsx(Act, { key: 'l', sm: true, busy: a.busy === 'l', disabled: !!a.busy, onClick: () => a.run('l', `/issue-link?${qs({ n: t.number, bug: id })}`, (r) => { a.setMsg({ tone: 'ok', text: `已連到「${r.title}」` }); onDone?.() }), title: `在 Notion 那筆缺陷記下 issue 號碼 ${t.number}`, children: '就是這筆' })
        : jsx(Confirm, { key: 'n', sm: true, kind: 'ghost', label: '補建 Notion 缺陷', ask: `確定 Notion 沒有同一筆，用 #${t.number} 的內容新建一筆？`, busy: a.busy === 'n', disabled: !!a.busy, onDo: () => a.run('n', `/issue-adopt?${qs({ n: t.number })}`, (r) => { a.setMsg({ tone: 'ok', text: `已在 Notion 建「${r.title}」${r.module ? '' : '（模組認不出來，請到 Notion 補）'}` }); onDone?.() }) }),
      jsx(Msg, { key: 'm', msg: a.msg })
    ] })
  }
  function IssueTrack({ ctx, tracked: all, unsent = [], need, watchAt, me, onDone, solo, only, q }) {
    const a = useAction(ctx)
    // 11-25 使用者：待發、已發分兩頁；待發的每筆是一張草稿卡（去 GitHub 發）
    const tracked = (all || []).filter((t) => (!only || (only === 'wait') === (t.狀態 !== '已發 issue')) && hit(q, t.標題, t.模組, t.頁面, t.number && `#${t.number}`, t.board, t.retest?.verdict))
    // 11-25 使用者：已關閉（CLOSED）的 issue 不要混在一起 → 開著的在上，已關閉的收在最下面、點開才看
    const [showClosed, setShowClosed] = useState(false)
    const [bulk, setBulk] = useState('')
    if (only === 'wait') return tracked.length ? jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }, children: [
      jsx('div', { key: 'h', style: { ...muted }, children: '程式不會自己發 issue。每張先看內容 → 按「去 GitHub 發」（標題、內文、截圖都已帶好）→ 在 GitHub 按 Submit。送出後 5 分鐘內自動接回 Notion、移到「已發 issue」。' }),
      ...tracked.map((t) => jsx(IssueDraft, { key: t.id, ctx, t }))
    ] }) : jsx('div', { style: muted, children: '沒有待發的 issue' })
    if (!tracked.length) return jsx('div', { style: muted, children: '還沒有已發的 issue' })
    const openRows = tracked.filter((t) => t.issueState !== 'CLOSED')
    const groups = STAGES.map(([name, todo, tone]) => ({ name, todo, tone, rows: tracked.filter((t) => t.stage === name) })).filter((g) => g.rows.length)
    const others = tracked.filter((t) => !STAGES.some(([name]) => name === t.stage)) // 待發的；或還沒重讀過看板（舊資料沒有 stage）
    const lost = unsent.filter((t) => hit(q, t.標題, t.模組, t.頁面))
    const waiting = tracked.some((t) => t.狀態 !== '已發 issue')
    const go = () => a.run('all', `/job-open?${qs({ type: 'issue' })}`, (r) => { a.setMsg({ tone: 'ok', text: `已開「${r.title}」：${r.started}` }); onDone?.() })
    const again = (t) => a.run(t.id, `/job-open?${qs({ type: 'issue', bug: t.id, issue: t.number, name: t.標題 })}`, (r) => { a.setMsg({ tone: 'ok', text: `已開「${r.title}」：${r.started}` }); onDone?.() })
    const reproPath = (t) => `/job-open?${qs({ type: 'write', module: t.模組 && t.模組 !== '—' ? t.模組 : '', need: `補重現測試:${t.id.replace(/-/g, '')}|${t.頁面 && t.頁面 !== '—' ? t.頁面 : ''}|${t.標題.split('_').slice(2).join('_') || t.標題}` })}`
    const repro = (t) => a.run(t.id, reproPath(t), (r) => { a.setMsg({ tone: 'ok', text: `已開「${r.title}」：${r.started}` }); onDone?.() })
    // 11-25 使用者：一鍵補重現測試 → 開著的 issue 裡沒有重現測試的，逐筆開工單（已關閉的多半修好了，不補）
    const noTest = openRows.filter((t) => t.狀態 === '已發 issue' && !t.canRetest && !t.noBug)
    const reproAll = async () => {
      let ok = 0; const bad = []
      for (const [i, t] of noTest.entries()) {
        setBulk(`開工單 ${i + 1}/${noTest.length}`)
        try { const r = await ctx.rest(reproPath(t), REST); if (r?.error) bad.push(`#${t.number}：${r.error}`); else ok++ } catch (e) { bad.push(`#${t.number}：${e.message || e}`) }
      }
      setBulk(''); a.setMsg({ tone: bad.length ? 'warn' : 'ok', text: `已開 ${ok} 張補重現測試工單（進度看「工單」頁）${bad.length ? `；失敗：${bad.join('、')}` : ''}` }); onDone?.()
    }
    const chip = (text, color, tip) => jsx('span', { title: tip, style: { fontSize: 11, padding: '1px 7px', borderRadius: 99, whiteSpace: 'nowrap', color: color || 'var(--ui-text-secondary)', boxShadow: `inset 0 0 0 1px ${color || 'rgba(127,127,127,.4)'}` }, children: text })
    return jsxs('div', { style: { ...box, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6 }, children: [
      jsx('style', { children: lightCss }, 'lc'), // 展開詳細的按鈕樣式（單獨開這頁時待核對頁沒載入，11-25 白框看不到字）
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, children: [
        solo ? null : jsx('span', { style: { ...title, fontSize: 13 }, children: 'Issue 追蹤' }),
        jsxs('span', { style: { ...muted, fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }, children: [
          jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: BOARD_COLOR['Done(Testing)'] } }), '待測',
          jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: BOARD_COLOR.QC完成, marginLeft: 6 } }), 'QC完成',
          jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: BOARD_COLOR.問題修正, marginLeft: 6 } }), '問題修正',
          jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: BOARD_COLOR['Done(未部屬)'], marginLeft: 6 } }), '未部屬',
          jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: BOARD_COLOR.Archived, marginLeft: 6 } }), 'Archived',
          jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: 'rgba(127,127,127,.45)', marginLeft: 6 } }), '其他',
          waiting ? jsx('span', { style: { width: 8, height: 8, borderRadius: 2, background: '#F2C879', marginLeft: 6 } }) : null, waiting ? '待發' : null
        ] }),
        jsx('span', { style: { ...muted, fontSize: 11, flex: 1, minWidth: 120 }, children: `看板 ${watchAt ? hhmm(watchAt) : '還沒讀過'} 更新${me ? `・只列 ${me} 開的 issue` : ''}・分組是照 GitHub 和最後一次測試算的` }),
        noTest.length ? jsx(Act, { sm: true, busy: !!bulk, onClick: reproAll, title: '開著的 issue 裡還沒有重現測試的，每筆開一張「補重現測試」工單（AI 寫、綠了 commit 進 repo（由人推）、Notion 重測方式寫進去）', children: bulk || `補重現測試（${noTest.length} 筆）` }) : null,
        jsx(Act, { sm: true, kind: need ? '' : 'ghost', busy: a.busy === 'all', disabled: !need, onClick: go, title: '看板 Done(Testing)、還沒重測過的逐筆跑重現測試（沒有重現測試的列成要手動看）；還在 → 問題修正、已修好 → QC完成', children: need ? `重新比對（${need} 筆 Done(Testing) 待重測）` : 'Done(Testing) 的都重測過了' })
      ] }),
      jsx(Msg, { msg: a.msg }),
      ...others.map(rowOf),
      ...groups.map((g) => jsxs('div', { style: { marginTop: 10 }, children: [
        jsxs('button', { key: 'h', className: 'qa-light', disabled: g.name !== '結案', onClick: () => setShowClosed(!showClosed), style: { display: 'flex', gap: 8, alignItems: 'baseline', width: '100%', textAlign: 'left', background: 'none', border: 0, padding: '4px 2px', cursor: g.name === '結案' ? 'pointer' : 'default' }, children: [
          jsx('span', { key: 'n', style: { fontSize: 13, fontWeight: 600, color: g.tone }, children: `${g.name === '結案' ? (showClosed ? '▾ ' : '▸ ') : ''}${g.name}（${g.rows.length}）` }),
          jsx('span', { key: 't', style: { ...muted, fontSize: 11 }, children: g.todo })
        ] }),
        ...(g.name !== '結案' || showClosed ? g.rows.map(rowOf) : [])
      ] }, g.name)),
      lost.length ? jsxs('div', { key: 'lost', style: { marginTop: 10 }, children: [
        jsxs('div', { key: 'h', style: { display: 'flex', gap: 8, alignItems: 'baseline', padding: '4px 2px' }, children: [
          jsx('span', { key: 'n', style: { fontSize: 13, fontWeight: 600, color: TONE.warn }, children: `寫已發，但沒有號碼（${lost.length}）` }),
          jsx('span', { key: 't', style: { ...muted, fontSize: 11 }, children: '發過 → 到 Notion 填「issue 號碼」；沒發過 → 狀態改回「待發 issue」' })
        ] }),
        ...lost.map((t) => jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 10, padding: '7px 2px', borderBottom: '1px solid var(--ui-stroke-tertiary)' }, children: [
          jsx('div', { key: 't', style: { flex: 1, minWidth: 0, fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: t.標題, children: t.標題.replace(/_/g, ' › ') }),
          t.驗證 ? jsx('span', { key: 'v', style: { ...muted, fontSize: 11, whiteSpace: 'nowrap' }, children: t.驗證 }) : null,
          jsx(Act, { key: 'o', sm: true, onClick: () => ctx.os.openExternal(t.url), children: 'Notion ↗' })
        ] }, t.id))
      ] }) : null
    ] })
    function rowOf(t) {
        const r = t.retest
        const color = t.狀態 !== '已發 issue' ? '#F2C879' : BOARD_COLOR[t.board] || 'rgba(127,127,127,.45)'
        // 回傳 [列, 草稿]：`return A, B` 只會回 B（11-25 列整個消失）
        return [jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 10, padding: '7px 2px', borderBottom: '1px solid var(--ui-stroke-tertiary)' }, children: [
          jsx('span', { title: t.board || t.狀態, style: { width: 8, height: 8, borderRadius: 2, flex: '0 0 auto', background: color } }),
          // 11-27：Notion 沒有缺陷連到的 issue（noBug）→ 直接顯示 issue 標題，不給 Trace／重測
          t.noBug ? jsxs('div', { style: { flex: 1, minWidth: 0 }, children: [
            jsx('div', { style: { fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: t.標題, children: t.標題.replace(/^\s*(fix|refactor):\s*(bug 修正|UI版面重構)\s*-\s*/i, '') }),
            jsx('div', { style: { ...muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: '選它是哪一筆缺陷，連起來才能重測' })
          ] })
          : jsxs('div', { style: { flex: 1, minWidth: 0 }, children: [
            jsx('div', { style: { fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: `${t.模組 || '—'} › ${t.頁面 || '—'}` }),
            jsx('div', { style: { ...muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: t.標題, children: t.標題.split('_').slice(2).join('_') || t.標題 })
          ] }),
          // 看板欄位＋重測結果（滑過看原因／時間）；Done 還沒重測＝橘點
          jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flex: '0 0 auto' }, children: [
            t.board ? chip(t.board, null, `看板「${t.board}」${t.boardSince ? `，${hhmm(t.boardSince)} 起` : ''}；issue ${t.issueState === 'CLOSED' ? '已關' : '開著'}`) : null,
            r ? chip(r.verdict, VERDICT_TONE[r.verdict], `${hhmm(r.at)} 重測：${r.detail || r.verdict}${r.test ? `\n${r.test}` : ''}`) : null,
            t.needRetest ? jsx('span', { title: '看板 Done(Testing)、還沒重測', style: { width: 8, height: 8, borderRadius: 99, background: 'rgb(232,135,72)' } }) : null,
            t.狀態 === '已發 issue' && !t.noBug ? jsx(TraceBtn, { ctx, id: t.id }) : null,
            t.狀態 !== '已發 issue' || t.noBug ? null
            : t.canRetest ? jsx(Act, { sm: true, kind: 'ghost', busy: a.busy === t.id, onClick: () => again(t), title: '不管看板、測過沒，只重測這一筆', children: '再測一次' })
            // 11-25 使用者：沒有重現測試的也要能單筆重測 → 先開「補重現測試」工單（固定流程 write_test.mjs），寫好後這裡變「再測一次」
            : jsx(Act, { sm: true, kind: 'ghost', busy: a.busy === t.id, onClick: () => repro(t), title: '這筆還沒有重現測試：開一張工單讓 AI 寫（綠了 commit 進 repo（由人推）、Notion 重測方式寫進去），之後就能「再測一次」', children: '補重現測試' })
          ] }),
          jsx('div', { style: { width: 64, flex: '0 0 auto', display: 'flex', justifyContent: 'flex-end' }, children:
            t.issue ? jsx(Act, { sm: true, onClick: () => ctx.os.openExternal(t.issue), children: `#${t.issue.split('/').pop()} ↗` })
            : jsx('span', { style: { ...muted, fontSize: 11, whiteSpace: 'nowrap' }, children: '排程中' }) })
        ] }, `${t.id}-${t.number || ''}`),
        t.noBug ? jsx(PickBug, { key: `p-${t.id}`, ctx, t, onDone }) : null,
        // 待發的可以展開看要發的內容（11-25 使用者：要看草稿）
        t.狀態 !== '已發 issue' ? jsx('div', { style: { padding: '0 2px 6px 18px' }, children: jsx(BugDetail, { ctx, id: t.id }) }, `d-${t.id}`) : null]
    }
  }

  // 待送後端草稿卡（12-30 使用者：後端跟發 issue 一樣要人確定才送）：內容照共用表那筆會長的樣子，按「送給後端」才建
  function BackendDrafts({ ctx, list, ready, why, onDone }) {
    if (!list.length) return jsx('div', { style: muted, children: '沒有待送後端的缺陷' })
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }, children: [
      jsx('div', { key: 'h', style: muted, children: ready ? '程式不會自己送。每張先看內容 → 按「送給後端」→ 在跟後端共用的表建一筆（截圖一起帶過去）。後端改到 Done(Testing) 後再測。' : `找不到跟後端共用的表（${why || '「後端缺陷（QA 回報）」'}），先看草稿；找得到才送得出去` }),
      ...list.map((t) => jsx(BackendDraft, { key: t.id, ctx, t, ready, onDone }))
    ] })
  }
  function BackendDraft({ ctx, t, ready, onDone }) {
    const a = useAction(ctx)
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'backend-draft', t.id], queryFn: () => ctx.rest(`/backend-draft?id=${t.id}`, REST) })
    const d = q.data && q.data.ok ? q.data : null
    const err = q.data?.error || (q.error && String(q.error.message || q.error))
    return jsxs('div', { style: { ...box, display: 'grid', gap: 10, padding: '14px 16px' }, children: [
      jsxs('div', { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, children: [
        jsx('span', { key: 'w', style: { fontSize: 12, color: 'var(--ui-text-secondary)' }, children: `${t.模組 || '—'} › ${t.頁面 || '—'}` }),
        jsx('span', { key: 'sp', style: { flex: 1 } }),
        jsx(Confirm, { key: 's', sm: true, label: '送給後端', ask: '在跟後端共用的表建這一筆？後端的人會看到', busy: a.busy === 's', disabled: !ready || !d || !!a.busy, title: ready ? '在共用表建一筆，內容就是下面這些' : '找不到跟後端共用的表', onDo: () => a.run('s', `/backend-send?id=${t.id}`, (r) => { a.setMsg({ tone: 'ok', text: `${r.how}：編號 ${r.no}` }); onDone?.() }) })
      ] }),
      jsx(Msg, { key: 'm', msg: a.msg }),
      !q.data && !q.error ? jsx(Loading, { key: 'l' }) : null,
      err ? jsx('div', { key: 'e', style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: err }) : null,
      d ? jsx('div', { key: 't', style: { fontSize: 15, fontWeight: 700, color: 'var(--ui-text-primary)', wordBreak: 'break-word' }, children: d.title }) : null,
      d?.api ? jsx('div', { key: 'a', style: { ...muted, fontSize: 12, wordBreak: 'break-all' }, children: `API：${d.api}` }) : null,
      d ? jsx('pre', { key: 'b', style: { margin: 0, padding: '10px 12px', borderRadius: 8, background: 'rgba(0,0,0,.22)', color: 'var(--ui-text-primary)', fontSize: 12.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'inherit' }, children: d.sections.map((x) => `## ${x.h}\n${x.lines.map((l, i) => (x.numbered ? `${i + 1}. ${l}` : l)).join('\n')}`).join('\n\n') }) : null,
      d?.images?.length ? jsx('div', { key: 'g', style: { display: 'flex', gap: 10, flexWrap: 'wrap' }, children: d.images.map((u, i) => jsx('img', { key: i, src: u, alt: `截圖 ${i + 1}`, title: '點開看大圖', onClick: () => ctx.os.openExternal(u), style: { height: 150, maxWidth: '100%', borderRadius: 8, cursor: 'zoom-in' } })) }) : d ? jsx('div', { key: 'ns', style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: '還沒有截圖' }) : null
    ] })
  }

  // 待發 issue 草稿卡（11-25 使用者：要能看內容、一步去 GitHub 發、截圖要有紅框）：
  //   標題＋內文照 bug_issue.mjs 的格式（issue 內容規範）；「去 GitHub 發」開預填好的新 issue 頁，人自己 Submit；
  //   截圖由 draftIssue 先傳到 GitHub（user-attachments），已在預填內文；失敗時 shotErr 提示手動貼。
  function IssueDraft({ ctx, t }) {
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'bug-detail', t.id], queryFn: () => ctx.rest(`/todo-bug-detail?id=${t.id}`, REST) })
    const d = q.data?.草稿
    const err = q.data?.error || d?.error || (q.error && String(q.error.message || q.error))
    const cardBox = { ...box, display: 'grid', gap: 10, padding: '14px 16px' }
    return jsxs('div', { style: cardBox, children: [
      jsxs('div', { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, children: [
        jsx('span', { key: 'w', style: { fontSize: 12, color: 'var(--ui-text-secondary)' }, children: `${t.模組 || '—'} › ${t.頁面 || '—'}` }),
        jsx('span', { key: 'sp', style: { flex: 1 } }),
        jsx(Act, { key: 'g', sm: true, disabled: !d?.newUrl, onClick: () => ctx.os.openExternal(d.newUrl), title: d && !d.newUrl ? '.env 沒設 GITHUB_ISSUE_REPO' : '開 GitHub 新 issue 頁，標題和內文已填好', children: '去 GitHub 發 ↗' })
      ] }),
      !q.data && !q.error ? jsx(Loading, { key: 'l' }) : null,
      err ? jsx('div', { key: 'e', style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: err }) : null,
      // 11-27 使用者：發之前要跟現有 issue 對、要有截圖（#715 人先發了、卡片又沒截圖）
      d?.可能重複?.length ? jsxs('div', { key: 'dup', style: { display: 'grid', gap: 4, fontSize: 12, color: 'var(--ui-yellow)' }, children: [
        jsx('span', { key: 'h', children: 'GitHub 上可能已經有人發了（還開著、標題有同一頁）。是同一張：把網址貼到 Notion「下一步」，幾分鐘內自動改成已發 issue' }),
        ...d.可能重複.map((x) => jsx('a', { key: x.url, href: '#', onClick: (e) => { e.preventDefault(); ctx.os.openExternal(x.url) }, style: { color: 'var(--ui-text-primary)', textDecoration: 'underline', wordBreak: 'break-word' }, children: `#${x.number} ${x.title}` }))
      ] }) : null,
      d?.缺截圖 ? jsx('div', { key: 'ns', style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: '還沒有截圖：先補紅框截圖再發' }) : null,
      d?.traceErr ? jsx('div', { key: 'te', style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: `trace 沒附上（${d.traceErr}）：內文先寫「跟 QA 拿」，要附可以在缺陷詳細下載 trace 再拖進 GitHub` }) : null,
      d?.title ? jsx('div', { key: 't', style: { fontSize: 15, fontWeight: 700, color: 'var(--ui-text-primary)', wordBreak: 'break-word' }, children: d.title }) : null,
      d?.body ? jsx('pre', { key: 'b', style: { margin: 0, padding: '10px 12px', borderRadius: 8, background: 'rgba(0,0,0,.22)', color: 'var(--ui-text-primary)', fontSize: 12.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'inherit' }, children: d.body }) : null,
      d?.images?.length ? jsxs('div', { key: 's', style: { display: 'grid', gap: 6 }, children: [
        jsx('span', { key: 'h', style: { ...muted, fontSize: 11 }, children: d.shotErr ? `截圖沒自動帶過去（${d.shotErr}）：點開看大圖，貼進 GitHub 內文的「## 截圖」` : `截圖 ${d.images.length} 張（已放進 GitHub 內文）` }),
        jsx('div', { key: 'g', style: { display: 'flex', gap: 10, flexWrap: 'wrap' }, children: d.images.map((u, i) => jsx('img', { key: i, src: u, alt: `截圖 ${i + 1}`, title: '點開看大圖', onClick: () => ctx.os.openExternal(u), style: { height: 150, maxWidth: '100%', borderRadius: 8, cursor: 'zoom-in', boxShadow: '0 2px 8px rgba(0,0,0,.3)' } })) })
      ] }) : null
    ] })
  }

  // 淺色決定卡（照 Figma 381:2696「問題（要你回答）」）：左上標籤＋模組 › 頁面、粗體問題、為什麼、選項（點選＝單選）、補充說明、底部「送出後會…」＋送出。
  // 先選再送＝兩步，不會手滑；送出後卡片留著顯示結果，稍後整份重讀
  // 11-17 使用者：深色模式要看得清楚 → 改跟 Hermes 主題變數走（以前寫死淺灰底深字，深色模式一亮一暗）
  const LC = { bg: 'color-mix(in srgb, var(--ui-text-primary) 9%, var(--ui-bg-elevated))', ink: 'var(--ui-text-primary)', sub: 'var(--ui-text-secondary)', faint: 'rgba(127,127,127,.14)', pick: 'rgba(127,127,127,.20)' }
  const lightCss = `
.qa-lc-opt{display:flex;align-items:center;gap:10px;width:100%;border:0;font:inherit;font-size:13px;text-align:left;padding:7px 10px;border-radius:8px;cursor:pointer;color:${LC.ink};background:transparent}
.qa-lc-opt:hover{background:${LC.faint}}
.qa-lc-opt.on{background:${LC.pick};font-weight:600}
.qa-lc-btn{border:0;border-radius:999px;height:30px;padding:0 16px;font:inherit;font-size:13px;cursor:pointer;background:${LC.ink};color:var(--ui-bg-elevated, #111);box-shadow:0 2px 6px rgba(0,0,0,.18);transition:transform .12s}
.qa-lc-btn:hover:not(:disabled){transform:translateY(-1px)}
.qa-lc-btn:disabled{opacity:1;cursor:default;background:transparent;box-shadow:none;outline:1px dashed rgba(127,127,127,.5);outline-offset:-1px;color:var(--ui-text-tertiary)}
.qa-lc-link{border:0;background:transparent;font:inherit;font-size:12px;color:${LC.sub};cursor:pointer;padding:2px 4px;border-radius:6px}
.qa-lc-link:hover{background:${LC.faint}}
`
  // 清單只顯示「模組 › 頁面＋一句問題」，點了才展開作答（11-17 銳評 P1）
  function DecideCard(props) {
    const [open, setOpen] = useState(false)
    if (open || props.done) return jsx(DecideFull, { ...props, onFold: () => setOpen(false) })
    return jsxs('button', { type: 'button', className: 'qa-opt', onClick: () => setOpen(true), title: '點開作答',
      style: { padding: '10px 12px', background: LC.faint, borderRadius: 10, gap: 10 }, children: [
        jsx('span', { style: { ...muted, whiteSpace: 'nowrap', maxWidth: '40%', overflow: 'hidden', textOverflow: 'ellipsis' }, children: props.where }),
        jsx('span', { style: { flex: 1, minWidth: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: props.question }),
        jsx('span', { style: { fontSize: 12, color: 'var(--ui-yellow)', whiteSpace: 'nowrap' }, children: '作答 ›' })
      ] })
  }
  function DecideFull({ tag, where, side, question, why, options, hints, mark, note: wantNote, ownAnswer, after, onOpen, onSend, onDrop, done, extra, onFold }) {
    const [pick, setPick] = useState('')
    const [own, setOwn] = useState('')
    const [note, setNote] = useState('')
    const [busy, setBusy] = useState(false)
    const [err, setErr] = useState('')
    const choice = own.trim() || pick
    const doing = async (f) => {
      setBusy(true); setErr('')
      try { await f() } catch (e) { setErr(String(e.message || e)) }
      setBusy(false)
    }
    const send = () => doing(() => onSend(choice, note.trim()))
    const radio = (on) => jsx('span', { style: { width: 14, height: 14, borderRadius: 99, flex: '0 0 auto', boxShadow: `inset 0 0 0 ${on ? 4 : 1.5}px ${LC.ink}` } })
    const inputStyle = { width: '100%', boxSizing: 'border-box', border: 0, outline: 'none', borderRadius: 8, background: LC.faint, color: LC.ink, padding: '8px 10px', fontSize: 12, fontFamily: 'inherit' }
    return jsxs('div', { style: { background: LC.bg, color: LC.ink, borderRadius: 14, padding: '16px', display: 'flex', flexDirection: 'column', gap: 8, boxShadow: '0 12px 32px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.6)' }, children: [
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: LC.sub, minWidth: 0 }, children: [
        tag ? jsx('span', { style: { padding: '1px 7px', borderRadius: 99, boxShadow: `inset 0 0 0 1px ${LC.sub}`, whiteSpace: 'nowrap' }, children: tag }) : null,
        jsx('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }, children: where }),
        jsx('span', { style: { flex: 1 } }),
        side ? jsx('span', { style: { whiteSpace: 'nowrap' }, children: side }) : null,
        onOpen ? jsx('button', { type: 'button', className: 'qa-lc-link', onClick: onOpen, title: '在瀏覽器開 Notion', children: 'Notion ↗' }) : null,
        onFold && !done ? jsx('button', { type: 'button', className: 'qa-lc-link', onClick: onFold, children: '收起' }) : null
      ] }),
      jsx('div', { style: { fontSize: 15, fontWeight: 700, lineHeight: 1.45, wordBreak: 'break-word' }, children: question }),
      why ? jsx('div', { style: { fontSize: 12, color: LC.sub, lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 76, overflow: 'auto' }, children: why }) : null,
      extra || null,
      done
        ? jsx('div', { style: { fontSize: 13, fontWeight: 600, padding: '8px 0' }, children: `✓ ${done}` })
        : jsxs('div', { style: { display: 'grid', gap: 2 }, children: [
          ...options.map((o) => jsxs('button', {
            key: o, type: 'button', className: `qa-lc-opt${pick === o && !own.trim() ? ' on' : ''}`, onClick: () => { setPick(o); setOwn('') }, title: hints?.[o],
            children: [radio(pick === o && !own.trim()), jsx('span', { style: { flex: 1 }, children: o }),
              mark?.[o] ? jsx('span', { style: { fontSize: 10, padding: '1px 6px', borderRadius: 99, background: LC.faint, color: LC.sub }, children: mark[o] }) : null,
              hints?.[o] ? jsx('span', { style: { fontSize: 11, color: LC.sub, fontWeight: 400 }, children: hints[o] }) : null]
          })),
          ownAnswer ? jsx('input', { key: 'own', value: own, placeholder: options.length ? '或自己打答案' : '答案', onChange: (e) => setOwn(e.target.value), style: { ...inputStyle, marginTop: 8 } }) : null
        ] }),
      !done && wantNote ? jsx('input', { value: note, placeholder: '補充說明（選填）', onChange: (e) => setNote(e.target.value), style: inputStyle }) : null,
      err ? jsx('div', { style: { fontSize: 12, color: 'var(--ui-yellow)' }, children: err }) : null,
      done ? null : jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 10, borderTop: `1px solid ${LC.faint}`, paddingTop: 16, marginTop: 8 }, children: [
        jsx('span', { style: { flex: 1, fontSize: 11, color: LC.sub }, children: !choice ? '還不能送出：先選一個選項或打答案' : typeof after === 'function' ? after(choice) : after }),
        onDrop ? jsx('button', { type: 'button', className: 'qa-lc-link', disabled: busy, onClick: () => doing(onDrop), title: '這題過期了、不重要：關掉，不重跑工單', children: '不用回答' }) : null,
        jsx('button', { type: 'button', className: 'qa-lc-btn', disabled: !choice || busy, onClick: send, children: busy ? '送出中…' : '送出' })
      ] })
    ] })
  }
  // 卡片的動作：呼叫 API，錯誤丟出去讓卡片顯示；成功回傳要顯示的「✓ …」
  const callOrThrow = async (ctx, path) => {
    const r = await ctx.rest(path, REST)
    if (r?.error) throw new Error(r.error)
    return r
  }

  // 核對結果六個（使用者 11-13 確認）；送出後的說明
  const CHECK_HINT = {
    '是缺陷（前端）': '補重現測試、備好 GitHub issue 草稿', '是缺陷（後端）': '補重現測試、備好給後端共用表的草稿', 待優化: '可以更好、但不算缺陷', 不是缺陷: '測試或資料的問題，不用處理'
  }
  // 送出後卡片留著顯示接下來會怎樣（11-13 使用者：選待發 issue 之後看得到後續）
  const CHECK_DONE = {
    '是缺陷（前端）': '已核對（前端）→ AI 補重現測試；issue 草稿在「待發 issue」，你去 GitHub 按 Submit 才發', '是缺陷（後端）': '已核對（後端）→ AI 補重現測試；草稿在「待送後端」，你按「送給後端」才送',
    待優化: '待優化 → 下次同一個失敗不再問', 不是缺陷: '不是缺陷 → 下次同一個失敗不再問'
  }
  const CHECK_AFTER = {
    '是缺陷（前端）': '送出後：AI 補重現測試；issue 草稿放到「待發 issue」，你看過去 GitHub 按 Submit 才發', '是缺陷（後端）': '送出後：AI 補重現測試；草稿放到「待送後端」，你看過按「送給後端」才送共用表',
    待優化: '送出後：記成待優化，不發 issue；下次同一個失敗不再問', 不是缺陷: '送出後：記成不是缺陷；下次同一個失敗不再問'
  }
  // 11-26：拿掉轉交的按鈕（按了只是改回待接單，跟重跑一樣）
  const JOB_DO = { 重跑: 'retry', 不做了: 'drop' }
  const JOB_HINT = { 重跑: '', 不做了: '工單改成退回' }

  // 模組、頁名左邊已經有了，網址不用給人看
  const shortQ = (c) => String(c.問題 || '').split(`${c.模組} › ${c.頁面}`).join('這頁').replace(/（\/[^（）]*）/g, '')
  function QuestionCard({ ctx, c, onDone }) {
    const [done, setDone] = useState('')
    return jsx(DecideCard, {
      tag: '問你', where: `${c.模組} › ${c.頁面}`, question: shortQ(c), onDrop: async () => { const r = await callOrThrow(ctx, `/todo-close?${qs({ id: c.id })}`); if (r && r.ok === false) throw new Error(r.message || '沒關成'); setDone('不用回答了'); onDone() }, why: c.why ? `為什麼問：${c.why}` : '', options: c.選項, ownAnswer: true, note: true,
      after: c.fallback ? `沒回的話：${c.fallback}` : '送出後：答案留言在工單卡上，寫測試／文件草稿的卡自動接著做', extra: jsx(NotionFold, { ctx, url: c.url, children: jsx('div', { style: { color: LC.sub }, children: `問題 ${c.id}` }) }), done,
      // 頁面物件對不上的卡（12-15）：回答後背景修頁面物件、重跑工單，r.pom 說現在在做什麼
      onSend: async (choice, note) => { const r = await callOrThrow(ctx, `/todo-answer?${qs({ id: c.id, choice, note })}`); setDone(`已回答：${choice}${r?.pom ? `；${r.pom}` : ''}`); onDone() }
    })
  }
  // 12-30 使用者：是缺陷要分前端（GitHub issue）、後端（跟後端共用的表）→「已核對」拆成兩個選項；「待發 issue」併進是缺陷（前端）
  const SIDE_PICK = { '是缺陷（前端）': '前端', '是缺陷（後端）': '後端' }
  const checkOptions = (checkTo) => checkTo.flatMap((o) => (o === '已核對' ? Object.keys(SIDE_PICK) : o === '待發 issue' ? [] : [o]))
  function BugCard({ ctx, b, checkTo, onDone }) {
    const [done, setDone] = useState('')
    return jsx(DecideCard, {
      tag: '待核對', where: `${b.模組} › ${b.頁面}`, side: (b.類型 || []).join('、'),
      question: b.標題.split('_').slice(2).join('_') || b.標題, why: b.說明, options: checkOptions(checkTo), hints: CHECK_HINT,
      after: (to) => CHECK_AFTER[to] || '選一個核對結果', done,
      extra: jsx(BugDetail, { ctx, id: b.id }),
      onSend: async (pick) => { const side = SIDE_PICK[pick], to = side ? '已核對' : pick; await callOrThrow(ctx, `/todo-bug?${qs({ id: b.id, to, ...(side ? { side } : {}) })}`); setDone(CHECK_DONE[pick] || `狀態改成「${to}」`); onDone() }
    })
  }
  // 工單待決策一張：有工單頁那份資料就畫完整工單卡＋「不做了」；還沒讀到就先用簡單的卡
  function WaitingJob({ ctx, x, full, onDone }) {
    const a = useAction(ctx)
    if (!full) return jsx(WaitingJobCard, { ctx, j: x, onDone })
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }, children: [
      jsx(ResultRow, { key: 'r', ctx, j: full, onDone, decideHere: true }),
      jsxs('div', { key: 'd', style: { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }, children: [
        jsx(Msg, { key: 'm', msg: a.msg }),
        jsx(Confirm, { key: 'x', sm: true, kind: 'ghost', label: '不做了', ask: '這張改成退回？', busy: a.busy === 'drop', disabled: !!a.busy, title: JOB_HINT.不做了, onDo: () => a.run('drop', `/todo-job?${qs({ id: x.id, do: JOB_DO.不做了 })}`, () => onDone()) })
      ] })
    ] })
  }
  function WaitingJobCard({ ctx, j, onDone }) {
    const [done, setDone] = useState('')
    return jsx(DecideCard, {
      tag: '等你決定', where: j.固定流程 ? '固定流程' : '沒配到固定流程', question: j.標題, why: j.結果, options: Object.keys(JOB_DO),
      hints: { ...JOB_HINT, 重跑: j.固定流程 ? '固定流程從頭重跑' : '改回待接單、重新派工' },
      after: '選好按送出', extra: jsx(NotionFold, { ctx, url: j.url }), done,
      onSend: async (label) => { const r = await callOrThrow(ctx, `/todo-job?${qs({ id: j.id, do: JOB_DO[label] })}`); setDone(r.how || label); onDone() }
    })
  }

  // 上方三個切換：數字＋說明；有待辦＝亮、沒有＝安靜
  // big：缺陷用大格（11-17 使用者：錯誤要比給人確認的問題醒目）
  function Tile({ label, value, sub, tone, active, onClick, big }) {
    return jsxs('button', {
      type: 'button', onClick,
      style: {
        ...box, flex: big ? '2 1 240px' : '1 1 150px', textAlign: 'left', cursor: 'pointer', color: 'inherit', border: 0, font: 'inherit',
        background: active ? 'rgba(127,127,127,.16)' : 'var(--ui-bg-elevated)',
        boxShadow: active ? 'inset 0 1px 0 rgba(255,255,255,.1), 0 0 0 1px rgba(144,185,211,.25), 0 6px 18px rgba(0,0,0,.16)' : box.boxShadow
      },
      children: [
        jsx('div', { style: muted, children: label }),
        jsx('div', { style: { fontSize: big ? 36 : 20, fontWeight: 600, color: value ? TONE[tone] : 'var(--ui-text-tertiary)' }, children: value }),
        sub ? jsx('div', { style: muted, children: sub }) : null
      ]
    })
  }

  // ---- 更版（12-29）：.89 現在哪版、更新後要測什麼；issue 由 AI 看一次，人看兩張截圖確認 ----
  const LOOK_TONE = { 還在: TONE.warn, 有問題: TONE.warn, 修好了: TONE.ok, 正常: TONE.ok, 看不出來: TONE.none, 沒看成: TONE.none }
  const md = (t) => (t ? new Date(t).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }) : '—')
  function LookCard({ ctx, x, onDone, busyAll }) {
    const a = useAction(ctx)
    const [open, setOpen] = useState(false)
    const s = useQuery({ ...Q, queryKey: ['qa-map', 'look-shots', x.t, x.at], enabled: !!x.at && !!x.有圖, queryFn: () => ctx.rest(`/issue-look-shots?${qs({ t: x.t })}`, REST) })
    const [big, setBig] = useState('')
    const pic = (label, src) => jsxs('div', { key: label, style: { display: 'grid', gap: 4, minWidth: 0 }, children: [
      jsx('span', { key: 'l', style: muted, children: label }),
      src ? jsx('img', { key: 'i', src, alt: `${x.標題} ${label}`, title: '點一下放大／縮小', onClick: () => setBig(big === label ? '' : label), style: { width: '100%', borderRadius: 8, cursor: big === label ? 'zoom-out' : 'zoom-in' } })
        : jsx('div', { key: 'n', style: { ...muted, padding: '24px 0', textAlign: 'center', background: 'rgba(127,127,127,.10)', borderRadius: 8 }, children: '沒有截圖' })
    ] })
    const say = (ok) => a.run('c', `/issue-look-confirm?${qs({ t: x.t, ok })}`, () => onDone())
    // 字級跟其他卡一樣（12-30 使用者：這裡字太大）：沒設會吃到瀏覽器預設 16px
    return jsxs('div', { style: { ...box, display: 'grid', gap: 10, fontSize: 13 }, children: [
      jsxs('div', { key: 'h', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }, children: [
        jsx('b', { key: 'a', style: { color: x.在跑 ? TONE.info : LOOK_TONE[x.答案] || TONE.none }, children: x.在跑 ? 'AI 正在看…' : x.答案 || '還沒看' }),
        jsx('a', { key: 't', href: '#', onClick: (e) => { e.preventDefault(); ctx.os.openExternal(x.url) }, style: { flex: 1, minWidth: 200, color: 'var(--ui-text-primary)' }, children: x.n ? `#${x.n} ${x.標題}` : x.標題 }), x.附註 ? jsx('span', { key: 'z', style: muted, children: x.附註 }) : null,
        x.確認 ? jsx('span', { key: 'c', style: { color: x.確認 === '對' ? TONE.ok : TONE.warn, fontSize: 12 }, children: x.確認 === '對' ? '✓ 你確認過' : '你說 AI 看錯' }) : null,
        jsx(Act, { key: 'r', sm: true, kind: 'ghost', busy: a.busy === 'r', disabled: busyAll, title: busyAll ? '上一批還在看' : '', onClick: () => a.run('r', `/issue-look?${qs({ t: x.t })}`, () => onDone()), children: x.答案 ? '再看一次' : '叫 AI 看' })
      ] }),
      x.看到 && !x.在跑 ? jsx('div', { key: 's', style: { fontSize: 13, lineHeight: 1.6, wordBreak: 'break-word' }, children: x.看到 }) : null,
      x.有圖 && !x.在跑 ? jsx('div', { key: 'p', style: { display: 'grid', gridTemplateColumns: big ? 'minmax(0,1fr)' : 'repeat(2, minmax(0, 1fr))', gap: 12 }, children: !s.data ? jsx(Loading, {}) : (x.n ? [['原本（issue 附的）', s.data.原本], ['現在（AI 截的）', s.data.現在]] : [['AI 截的', s.data.現在]]).filter(([l]) => !big || big === l).map(([l, u]) => pic(l, u)) }) : null,
      x.答案 && !x.在跑 ? jsxs('div', { key: 'b', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }, children: [
        x.有圖 && !x.確認 && x.答案 !== '看不出來' ? jsx(Act, { key: 'y', sm: true, busy: a.busy === 'c', onClick: () => say('yes'), children: `對，${x.答案}` }) : null,
        x.有圖 && !x.確認 && x.答案 !== '看不出來' ? jsx(Act, { key: 'n', sm: true, kind: 'ghost', busy: a.busy === 'c', onClick: () => say('no'), children: '不對' }) : null,
        jsx(Act, { key: 'd', sm: true, kind: 'ghost', onClick: () => setOpen(!open), children: open ? '收起步驟' : 'AI 做了什麼' }),
        jsx(Msg, { key: 'm', msg: a.msg })
      ] }) : jsx(Msg, { key: 'm', msg: a.msg }),
      open ? jsx('ul', { key: 'o', style: { ...muted, margin: 0, paddingLeft: 18, lineHeight: 1.7 }, children: [...x.步驟, ...x.其他.map((o) => `另外看到：${o}`), ...x.changed.map((c) => `送出過：${c}`)].map((l, i) => jsx('li', { children: l }, i)) }) : null
    ] })
  }
  function ReleaseView({ ctx, q }) {
    const v = useQuery({ ...Q, queryKey: ['qa-map', 'release-scope'], queryFn: () => ctx.rest('/release-scope', REST) })
    const l = useQuery({ ...Q, queryKey: ['qa-map', 'issue-looks'], queryFn: () => ctx.rest('/issue-looks', REST), refetchInterval: (x) => (x.state.data?.busy ? 5_000 : 30_000) })
    const note = v.data?.通知 || {}
    const a = useAction(ctx)
    const th = { textAlign: 'left', padding: '6px 10px', fontWeight: 600, fontSize: 12, color: 'var(--ui-text-secondary)', whiteSpace: 'nowrap' }
    const td = { padding: '7px 10px', fontSize: 13, verticalAlign: 'top', borderTop: '1px solid var(--ui-stroke-tertiary)' }
    const what = (m) => (m.error ? `讀不到：${m.error}` : [m.頁面.map((p) => p.name).join('、'), m.新頁.length && `新頁：${m.新頁.map((p) => p.name).join('、')}`, m.抽測.length && `只改到共用，抽測 ${m.抽測.map((p) => p.name).join('、')}`, m.選單沒有.length && `改了但選單沒有：${m.選單沒有.join('、')}`].filter(Boolean).join('；') || (m.commits.length ? '只改到共用' : '沒有改動'))
    const rows = v.data?.模組 || [], base = v.data?.網址 || ''
    // 結果是 .89 哪一版看的：更新過了，舊答案不算，要重看
    const fresh = (r) => { const m = r?.版本 && rows.find((y) => y.代碼.toLowerCase() === r.模組.toLowerCase()); return m && m.現在 && m.現在 !== r.版本 ? { 在跑: r.在跑, 附註: `更新前看的是「${r.答案}」，要重看` } : r }
    const items = (l.data?.items || []).map((x) => { const { t, n, 標題, url } = x; return { t, n, 標題, url, ...fresh(x) } }).filter((x) => hit(q, x.標題, `#${x.n}`, x.答案))
    const done = rows.filter((m) => m.已更新)
    const pages = rows.flatMap((m) => [...m.頁面, ...m.新頁, ...m.抽測].map((p) => { const r = l.data?.pages?.[p.url]; const f = fresh(r); return { ...f, t: p.url, 標題: `${m.名稱} › ${p.name}`, url: base + p.url, 附註: [m.抽測.includes(p) && '只改到共用，抽測', m.新頁.includes(p) && '新頁', f?.附註].filter(Boolean).join('；') } })).filter((x) => hit(q, x.標題, x.答案))
    const vErr = v.data?.error || (v.error && String(v.error.message || v.error)), lErr = l.data?.error || (l.error && String(l.error.message || l.error))
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }, children: [
      v.data?.模組 ? jsx('div', { key: 'nt', style: { fontSize: 13, color: note.亮 || done.length ? TONE.info : 'var(--ui-text-secondary)' }, children: [
        done.length ? '' : note.亮 ? `前端已部屬「${note.版本}」：先確認沒有測試在跑，再到 .89 執行更新腳本` : note.error ? '' : '前端沒有新的部屬',
        done.length ? `.89 已更新 ${done.length} 個模組，還沒測完` : '', note.error || ''].filter(Boolean).join('；') }) : null,
      vErr ? jsx('div', { key: 've', style: { color: TONE.warn, fontSize: 13 }, children: `版本讀不到：${vErr}` }) : !v.data?.模組 ? jsx(Loading, { key: 'vl' }) : jsx('div', { key: 'v', style: { ...box, overflowX: 'auto' }, children: jsxs('table', { style: { width: '100%', borderCollapse: 'collapse' }, children: [
        jsx('thead', { key: 'h', children: jsx('tr', { children: ['模組', '.89 現在', `${v.data.來源 || ''} 最新`, 'commit', done.length ? '要測' : '更新後要測'].map((h) => jsx('th', { style: th, children: h }, h)) }) }),
        jsx('tbody', { key: 'b', children: v.data.模組.map((m) => jsxs('tr', { children: [jsx('td', { key: 1, style: { ...td, whiteSpace: 'nowrap' }, children: m.名稱 }), jsx('td', { key: 2, style: { ...td, fontWeight: 600 }, children: m.已更新 ? `${md(m.現在)} 已更新` : md(m.現在) }), jsx('td', { key: 3, style: td, children: md(m.最新) }), jsx('td', { key: 4, style: td, title: m.commits.map((c) => c.說明).join('\n'), children: m.error ? '—' : m.commits.length }), jsx('td', { key: 5, style: { ...td, color: m.error ? TONE.warn : undefined }, children: what(m) })] }, m.代碼)) })
      ] }) }),
      jsxs('div', { key: 'ih', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }, children: [
        jsx('span', { key: 't', style: { ...title, fontSize: 14 }, children: `前端說改好、沒有重現測試的 issue${l.data?.items ? `（${l.data.items.length}）` : ''}` }),
        jsx('span', { key: 's', style: { ...muted, flex: 1 }, children: '有重現測試的會自動跑（工單「Issue 重測」）；這裡的要 AI 去 .89 看。更新前看到「還在」是正常的' }),
        items.length ? jsx(Act, { key: 'g', sm: true, busy: a.busy === 'all', disabled: l.data?.busy, onClick: () => a.run('all', `/issue-look?${qs({ t: items.map((x) => x.t).join(',') })}`, () => l.refetch()), children: l.data?.busy ? 'AI 正在看…' : 'AI 全部看一次' }) : null
      ] }),
      jsx(Msg, { key: 'm', msg: a.msg }),
      lErr ? jsx('div', { key: 'le', style: { color: TONE.warn, fontSize: 13 }, children: `issue 讀不到：${lErr}` }) : !l.data ? jsx(Loading, { key: 'll' }) : !items.length ? jsx('div', { key: 'n', style: muted, children: q ? `沒有符合「${q}」的` : '看板上沒有要 AI 看的 issue（有重現測試的會自動跑）' }) : null,
      ...items.map((x) => jsx(LookCard, { key: x.t, ctx, x, busyAll: l.data.busy, onDone: () => l.refetch() })),
      pages.length ? jsxs('div', { key: 'ph', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }, children: [
        jsx('span', { key: 't', style: { ...title, fontSize: 14 }, children: `改到的頁面（${pages.length}）` }),
        jsx('span', { key: 's', style: { ...muted, flex: 1 }, children: 'AI 照這次的程式改動去操作' }),
        jsx(Act, { key: 'g', sm: true, busy: a.busy === 'pages', disabled: l.data?.busy, onClick: () => a.run('pages', `/issue-look?${qs({ t: pages.map((x) => x.t).join(',') })}`, () => l.refetch()), children: l.data?.busy ? 'AI 正在看…' : 'AI 全部看一次' })
      ] }) : null,
      ...pages.map((x) => jsx(LookCard, { key: x.t, ctx, x, busyAll: l.data?.busy, onDone: () => l.refetch() })),
      done.length ? jsxs('div', { key: 'dn', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }, children: [
        jsx('span', { key: 's', style: { ...muted, flex: 1 }, children: '都看完了就記下來，下次從這版開始算' }),
        jsx(Confirm, { key: 'c', label: '這版測過了', busy: a.busy === 'tested', onDo: () => a.run('tested', '/release-tested', (r) => { a.setMsg({ tone: 'ok', text: `記下了：${r.記了.join('、')}` }); v.refetch() }) })
      ] }) : null
    ] })
  }

  // tab／setTab 由外面給（右邊側卡當切換）時，不再畫上面三格，避免重複（11-24 使用者）
  function TodoBlock({ ctx, bare, tab: tabP, setTab: setTabP, q }) {
    const [tabS, setTabS] = useState(null)
    const ext = !!setTabP
    const tab = ext ? tabP : tabS
    const setTab = ext ? setTabP : setTabS
    const t = useQuery({ ...Q, queryKey: ['qa-map', 'todo'], queryFn: () => ctx.rest('/todo', REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 10_000 : 30_000) })
    const d = t.data && t.data.ok ? t.data : null
    const drop = useAction(ctx)
    const later = () => setTimeout(() => t.refetch(), 1500) // 做完的列先留著顯示結果，稍後整份重讀
    // 工單待決策用工單頁同一份資料（/recent-jobs，3 秒快取）：/todo 要整份讀 Notion、快取 30 秒，
    // 剛變成等人決定的單工單頁已經寫「1 張在等你決定」，點過來這裡卻是空的（12-31 使用者）→ 數字、清單都以這份為準，/todo 只在它還沒讀到時頂著
    const wq = useQuery({ ...Q, queryKey: ['qa-map', 'recent-jobs'], queryFn: () => ctx.rest('/recent-jobs', REST), refetchInterval: 30_000 })
    const waitingJobs = wq.data && !wq.data.error ? wq.data.waiting || [] : null
    const jobList = waitingJobs ? waitingJobs.map((w) => ({ ...w, 標題: w.title, 模組: w.module, 結果: w.result })) : d?.jobs
    const tabs = [
      { key: 'b', label: '待核對缺陷', n: d?.bugs.length ?? '—', sub: 'Bug Tracker「待核對」', big: true },
      { key: 'q', label: '問題', n: d?.questions.length ?? '—', sub: '點選項直接回答' },
      { key: 'j', label: '工單待決策', n: jobList?.length ?? '—', sub: '重跑／不做了' },
      // 12-30 使用者：發 issue 一定人按 Submit → 待發的草稿卡也是「要你處理」，放在這裡一起數
      { key: 'iw', label: '待發 issue', n: d ? d.tracked.filter((x) => x.狀態 !== '已發 issue').length : '—', sub: '看草稿、去 GitHub 發' },
      { key: 'be', label: '待送後端', n: d ? (d.toBackend || []).length : '—', sub: '看草稿、送給後端' }
    ]
    const active = tab || tabs.find((x) => x.n)?.key || 'b'
    // 工單待決策畫成完整的工單卡（逐條判斷、回答、重跑都在這裡；12-30 只留一邊）
    const none = jsx('div', { style: { ...muted, padding: '6px 2px' }, children: q ? `沒有符合「${q}」的` : '沒有，不用處理' })
    // 一次只放 4 張（12 張缺陷卡會把最近結果推到很下面）；按「再看」每次多 4 張
    const [more, setMore] = useState(0)
    // 缺陷依模組篩（11-17 使用者）：空字串＝全部
    const [bmod, setBmod] = useState('')
    useEffect(() => setMore(0), [active, bmod, q])
    const bugMods = d ? [...new Set(d.bugs.map((b) => b.模組 || '未分模組'))] : []
    const find = (x) => hit(q, x.標題, x.問題, x.模組, x.頁面, x.類型, x.選項, x.結果, /^QC-/.test(x.id || "") ? x.id : "")
    const list = (active === 'j' ? jobList || [] : !d ? [] : active === 'q' ? d.questions : d.bugs.filter((b) => !bmod || (b.模組 || '未分模組') === bmod)).filter(find)
    const cap = 8 + more
    // 11-25 使用者：側欄「已發／待發 issue」點了要直接看到 Issue 追蹤（以前放在待核對缺陷頁最底下，點了像沒反應）
    const tiles = ext ? null : jsx('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' }, children: tabs.map((x) =>
      jsx(Tile, { key: x.key, label: x.label, value: x.n, sub: x.sub, tone: 'warn', big: x.big, active: x.key === active, onClick: () => setTab(x.key) })) })
    if (active === 'be') return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 }, children: [tiles,
      !d ? jsx(Loading, { key: 'l' }) : jsx(BackendDrafts, { key: 'b', ctx, list: (d.toBackend || []).filter((x) => hit(q, x.標題, x.模組, x.頁面)), ready: d.sharedDb, why: d.sharedDbError, onDone: later })] })
    if (active === 'iw' || active === 'id') return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 }, children: [tiles,
      !d ? jsx(Loading, { key: 'l' }) : jsx(IssueTrack, { key: 't', ctx, solo: true, q, unsent: d.unsent, only: active === 'iw' ? 'wait' : 'done', tracked: d.tracked, need: d.needRetest, watchAt: d.watchAt, me: d.watchMe, onDone: later })] })
    const card = (x) => (active === 'q' ? jsx(QuestionCard, { ctx, c: x, onDone: later }, x.id)
      : active === 'b' ? jsx(BugCard, { ctx, b: x, checkTo: d.checkTo, onDone: later }, x.id)
        : jsx(WaitingJob, { ctx, x, full: waitingJobs?.find((w) => sameJob(w.id, x.id)), onDone: () => { wq.refetch(); later() } }, x.id))
    const ready = active === 'j' ? !!jobList : !!d
    const rows = !ready ? null : !list.length ? none : list.slice(0, cap).map(card)
    const rest = ready && list.length > cap ? jsx('div', { style: { display: 'flex', justifyContent: 'center' }, children: jsx(Act, { kind: 'ghost', onClick: () => setMore(more + 8), children: `再看 ${Math.min(8, list.length - cap)} 筆（還有 ${list.length - cap} 筆）` }) }) : null
    return jsxs('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 }, children: [
      bare ? null : jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8 }, children: [
        jsx('span', { style: { ...title, fontSize: 14 }, children: '待處理' }),
        jsx('span', { style: muted, children: '選好按送出，直接處理完' })
      ] }),
      tiles,
      d && active === 'b' && bugMods.length > 1 ? jsx('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' }, children: [['', `全部 ${d.bugs.length}`], ...bugMods.map((m) => [m, `${m} ${d.bugs.filter((b) => (b.模組 || '未分模組') === m).length}`])].map(([k, label]) =>
        jsx('button', { key: k || 'all', type: 'button', className: `qa-pill${bmod === k ? ' on' : ''}`, style: { fontSize: 12, padding: '3px 10px' }, onClick: () => setBmod(k), children: label })) }) : null,
      jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, alignItems: 'start' }, children: [
        jsx('style', { children: lightCss }, 'lc'),
        !t.data ? jsx(Loading, {}) : null,
        t.data && !d ? jsx('div', { style: muted, children: t.data.pending ? '還在讀，稍後自動更新' : /^(這台電腦)?沒連上網路/.test(t.data.error || '') ? t.data.error : `讀取失敗：${t.data.error || t.error?.message}` }) : null,
        rows
      ] }),
      rest,
      active === 'q' && list.length > 1 ? jsxs('div', { key: 'dropall', style: { display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }, children: [
        jsx(Msg, { key: 'm', msg: drop.msg }),
        jsx(Confirm, { key: 'b', sm: true, kind: 'ghost', label: `這 ${list.length} 題都不用回答`, busy: !!drop.busy, title: '全部關掉，不重跑工單', onDo: () => drop.run('all', `/todo-close?${qs({ id: list.map((x) => x.id).join(',') })}`, (r) => { if (r && r.ok === false) drop.setMsg({ tone: 'warn', text: r.message || '沒關成' }); t.refetch() }) })
      ] }) : null,
      // 11-25：Issue 追蹤移到「待發 issue」「已發 issue」兩個頁籤，這裡不再重複放
    ] })
  }

  // 「詳細 ↗」改成 Notion 官方標誌（11-18 使用者；單色版，跟著文字顏色，深底顯示白色）
  // 看板模式（QA_QUEUE=kanban，D49）工單、問題的網址是 hermes://kanban/qa/<卡>：連結文字跟著改，不再叫人去 Notion（缺陷照舊在 Notion）
  const isKb = (u) => /^hermes:\/\/kanban/.test(String(u || ''))
  const JobLinkIcon = ({ url }) => (isKb(url) ? '看板 ↗' : jsx(NotionIcon, {}))
  const jobLinkTitle = (url) => (isKb(url) ? '在 Hermes 看板（qa）看這張工單' : '在 Notion 開這張工單')
  const NotionIcon = () => jsx('svg', { width: 16, height: 16, viewBox: '0 0 24 24', 'aria-label': 'Notion', style: { display: 'block' }, children:
    jsx('path', { fill: 'currentColor', d: 'M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z' }) })
  const actions = (children) => jsx('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }, children })

  // ---- 看板脈搏（12-09）：kanban 狀態一動，辦公室畫面立刻重抓，不等各自的輪詢 ----
  // 外掛只能一問一答（不能 SSE），所以每 1.5 秒問一次 /pulse（只回一個數字）；數字變了就叫已訂閱的查詢 refetch。原本的 refetchInterval 照舊當保底。
  // 全頁共用一個計時器：有人訂閱才跑，分頁在背景（document.hidden）就不問。
  const pulseSubs = new Set()
  const pulse = { v: undefined, timer: null, busy: false }
  const pulseTick = (ctx) => {
    if (document.hidden || pulse.busy) return
    pulse.busy = true
    Promise.resolve(ctx.rest('/pulse', { timeoutMs: 5_000 })).then((r) => {
      const v = r && r.v
      if (v == null) return
      const changed = pulse.v !== undefined && v !== pulse.v
      pulse.v = v
      if (changed) pulseSubs.forEach((f) => f())
    }).catch(() => { /* 問不到就算了，等下一輪或原本的輪詢 */ }).finally(() => { pulse.busy = false })
  }
  function usePulse(ctx, queries) {
    const qs = useRef(queries); qs.current = queries
    useEffect(() => {
      const f = () => qs.current.forEach((q) => q.refetch())
      pulseSubs.add(f)
      if (!pulse.timer) pulse.timer = setInterval(() => pulseTick(ctx), 1_500)
      return () => { pulseSubs.delete(f); if (!pulseSubs.size) { clearInterval(pulse.timer); pulse.timer = null; pulse.v = undefined } }
    }, [])
  }

  // ---- 最近結果：工單通過／失敗、看報告（trace）、只重跑失敗的、重跑 ----
  // 寫測試需求對話（11-25 使用者：開單那格要能跟 AI 一來一回）：/write-chat 一輪約 40 秒；AI 說需求清楚了才回填「要測什麼／預期結果」、開單鈕才亮
  // 對話存在外面（11-25 使用者：換頁回來對話不見）：按模組記在這台瀏覽器；AI 回覆中離開，回來照樣等到結果
  const CHAT_KEY = 'qa-write-chat'
  const chatStore = (() => { try { return JSON.parse(localStorage.getItem(CHAT_KEY) || '{}') } catch { return {} } })()
  const chatSubs = new Set()
  const chatOf = (m) => (chatStore[m] ||= { log: [], need: null })
  const chatSave = () => { try { localStorage.setItem(CHAT_KEY, JSON.stringify(Object.fromEntries(Object.entries(chatStore).map(([k, v]) => [k, { log: v.log, need: v.need, imgs: v.imgs || [] }])))) } catch { /* 存不了就只留在這次畫面 */ } chatSubs.forEach((f) => f()) }
  // 改既有測試（11-25）：每支測試一段對話，跟「寫新的」分開
  const chatKey = (m, edit) => (edit ? `${m}|改|${edit}` : m)
  const MAX_IMGS = 5
  // 貼圖：存一張小縮圖（localStorage 放得下）＋上傳原圖拿 id
  const readImg = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('讀不到圖')); r.readAsDataURL(file) })
  const thumbOf = (url) => new Promise((ok) => { const im = new Image(); im.onload = () => { const s = Math.min(1, 120 / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.7)) }; im.onerror = () => ok(''); im.src = url })
  function WriteChat({ ctx, module, pages, edit = '', onNeed, onOpen, opening, sent }) {
    const [, force] = useState(0)
    useEffect(() => { const f = () => force((n) => n + 1); chatSubs.add(f); return () => chatSubs.delete(f) }, [])
    const ckey = chatKey(module, edit)
    const st = chatOf(ckey)
    // 圖全部留在 st.imgs（每輪都帶給 AI、開單放進 Notion）；送出過的標 sent，改顯示在那則泡泡裡（11-25 使用者：送出後圖還留在輸入框上面，像沒送出去）
    const imgs = (st.imgs || []).filter((x) => !x.sent)
    const thumbOfId = (id) => (st.imgs || []).find((x) => x.id === id)?.thumb
    const [upBusy, setUpBusy] = useState(false)
    const fileRef = useRef(null)
    const addFiles = async (files) => {
      const list = [...(files || [])].filter((f) => /^image\/(png|jpe?g)$/.test(f.type))
      if (!list.length) return
      const s = chatOf(ckey)
      if ((s.imgs || []).length + list.length > MAX_IMGS) { setErr(`最多 ${MAX_IMGS} 張圖`); return }
      setUpBusy(true); setErr('')
      try {
        for (const f of list) {
          if (f.size > 5 * 1024 * 1024) throw new Error(`${f.name || '圖'} 超過 5MB`)
          const url = await readImg(f)
          const r = await ctx.rest('/write-image', { method: 'POST', body: { name: f.name || 'paste.png', b64: url }, timeoutMs: 60_000 })
          if (r?.error) throw new Error(r.error)
          s.imgs = [...(s.imgs || []), { id: r.id, thumb: await thumbOf(url) }]
          chatSave()
        }
      } catch (e) { setErr(String(e.message || e)) } finally { setUpBusy(false) }
    }
    const dropImg = (id) => { const s = chatOf(ckey); s.imgs = (s.imgs || []).filter((x) => x.id !== id); chatSave() }
    const cur = useRef(module); cur.current = module
    const alive = useRef(true); useEffect(() => () => { alive.current = false }, [])
    const { log, need } = st
    const busy = !!st.pending
    const [text, setText] = useState('')
    const [err, setErr] = useState('')
    // 換模組／回到這頁：把這個模組記著的需求交回表單
    useEffect(() => { setErr('') }, [module])
    // 需求跟著記著的對話走：回到這頁、或離開期間 AI 回好了，都把需求交回表單（開單用的是表單那份）
    useEffect(() => { onNeed(need) }, [ckey, need])
    const clear = () => { st.log = []; st.need = null; st.imgs = []; chatSave() }
    // 開單成功（sent 加一）才清掉對話；失敗留著，錯誤訊息顯示在下面、可以直接再按開單
    const sent0 = useRef(sent)
    useEffect(() => { if (sent !== sent0.current) { sent0.current = sent; clear() } }, [sent])
    const ask = (next, t) => {
      const mod = module, s = chatOf(ckey)
      s.log = next; s.pending = true; chatSave(); setErr('')
      // 先送出拿 id、再每 3 秒問結果（桌面版外掛 60 秒沒回就 504）
      const wait = async () => {
        const k = await ctx.rest(`/write-chat?${qs({ module: mod, pages: pages.join('|'), h: JSON.stringify(next.map((m) => ({ who: m.who, text: m.text }))), edit, imgs: (s.imgs || []).map((x) => x.id).join('|') })}`, REST)
        if (k?.error) return k
        for (let i = 0; i < 100; i++) { await new Promise((ok) => setTimeout(ok, 3000)); const r = await ctx.rest(`/write-chat-result?${qs({ id: k.id })}`, REST); if (!r?.pending) return r }
        return { error: 'AI 5 分鐘沒回，請重送' }
      }
      wait()
        .then((r) => { if (r?.error) throw new Error(r.error); s.log = [...next, { who: 'AI', text: r.reply || '（AI 沒回話）' }]; s.need = r.ready ? r.需求 : null;  })
        .catch((e) => {
          // 失敗：那句拿回輸入框，它帶的圖也放回輸入框上面
          const back = new Set(next[next.length - 1]?.imgs || [])
          s.imgs = (s.imgs || []).map((x) => (back.has(x.id) ? { ...x, sent: false } : x))
          s.log = next.slice(0, -1); if (alive.current) { setErr(String(e.message || e)); if (t) setText(t) }
        })
        .finally(() => { s.pending = false; chatSave() })
    }
    const send = () => {
      const t = text.trim()
      if ((!t && !imgs.length) || busy || upBusy) return
      // 需求已清楚、人回「好」＝直接開單，不再問 AI
      if (need && !imgs.length && /^(好|好的|ok|OK|可以|對|確認|開單|沒問題|是)[。!！.]?$/i.test(t)) { setText(''); onOpen(); return }
      const ids = imgs.map((x) => x.id)
      const s = chatOf(ckey)
      s.imgs = (s.imgs || []).map((x) => (ids.includes(x.id) ? { ...x, sent: true } : x))
      setText(''); ask([...log, { who: '人', text: t || `（附圖 ${ids.length} 張，請看圖）`, ...(ids.length ? { imgs: ids } : {}) }], t)
    }
    // 重新整理時 AI 還沒回：最後一句是人說的、又沒在等 → 給「重送」
    const orphan = !busy && log.length && log[log.length - 1].who !== 'AI'
    const bubble = (m, i) => jsx('div', { key: i, style: { alignSelf: m.who === 'AI' ? 'flex-start' : 'flex-end', maxWidth: '85%', padding: '7px 11px', borderRadius: 10, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: m.who === 'AI' ? 'rgba(255,255,255,.06)' : 'rgba(111,184,196,.18)', color: 'var(--ui-text-primary)' }, children: m.imgs?.length ? [
      jsx('div', { key: 'g', style: { display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', marginBottom: 6 }, children: m.imgs.map((id) => thumbOfId(id)
        ? jsx('img', { key: id, src: thumbOfId(id), alt: '附圖', style: { height: 64, borderRadius: 6, display: 'block' } })
        : jsx('div', { key: id, style: { height: 64, width: 64, borderRadius: 6, background: 'rgba(255,255,255,.06)', fontSize: 11, display: 'grid', placeItems: 'center' }, children: '圖' })) }),
      jsx('div', { key: 't', children: m.text })
    ] : m.text })
    return jsxs('div', { style: { display: 'grid', gap: 8 }, children: [
      // 還沒開始對話不顯示對話區（11-25 截圖：空對話區放例子，看起來像第二個輸入框）
      !log.length && !busy ? null : jsxs('div', { key: 'log', style: { display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 360, overflow: 'auto', padding: 10, borderRadius: 10, background: 'rgba(0,0,0,.18)' }, children: [
        ...log.map(bubble),
        // AI 在想＝左側 AI 泡泡（11-25 使用者：灰字放中間看不出是誰在講、該不該打字）
        busy ? jsx('div', { key: 'b', className: 'qa-live', style: { alignSelf: 'flex-start', padding: '7px 11px', borderRadius: 10, fontSize: 13, background: 'rgba(255,255,255,.06)', color: 'var(--ui-text-secondary)' }, children: 'AI 正在看規格…（約 40 秒，先不用打字）' }) : null
      ] }),
      need ? jsxs('div', { key: 'n', style: { fontSize: 12, lineHeight: 1.7, padding: '8px 10px', borderRadius: 8, boxShadow: 'inset 3px 0 0 var(--ui-green)', background: 'rgba(120,190,140,.08)' }, children: [
        jsxs('div', { key: 't', style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [jsx('span', { key: 's', style: { color: 'var(--ui-green)', fontWeight: 600, flex: 1 }, children: '需求清楚了' }), jsx(Act, { key: 'go', kind: 'primary', sm: true, busy: opening, disabled: opening, onClick: onOpen, children: '開單' })] }),
        jsx('div', { key: 'p', children: `頁面：${need.頁面.join('、') || '—'}` }),
        jsx('div', { key: 'w', children: `要測什麼：${need.要測什麼}` }),
        jsx('div', { key: 'e', children: `預期結果：${need.預期結果}` })
      ] }) : null,
      imgs.length ? jsx('div', { key: 'imgs', style: { display: 'flex', gap: 8, flexWrap: 'wrap' }, children: imgs.map((x) => jsxs('div', { key: x.id, style: { position: 'relative' }, children: [
        x.thumb ? jsx('img', { key: 'i', src: x.thumb, alt: '附圖', style: { height: 56, borderRadius: 6, display: 'block', boxShadow: '0 2px 6px rgba(0,0,0,.25)' } }) : jsx('div', { key: 'i', style: { height: 56, width: 56, borderRadius: 6, background: 'rgba(255,255,255,.06)', fontSize: 11, display: 'grid', placeItems: 'center' }, children: '圖' }),
        busy ? null : jsx('button', { key: 'x', type: 'button', title: '拿掉這張', onClick: () => dropImg(x.id), style: { position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 9, border: 'none', cursor: 'pointer', fontSize: 11, lineHeight: '18px', padding: 0, background: 'rgba(0,0,0,.7)', color: '#fff' }, children: '×' })
      ] })) }) : null,
      jsxs('div', { key: 'in', style: { display: 'flex', gap: 8, alignItems: 'flex-end' }, onDragOver: (e) => e.preventDefault(), onDrop: (e) => { e.preventDefault(); if (!busy) addFiles(e.dataTransfer?.files) }, children: [
        jsx('textarea', { key: 't', value: text, rows: 2, maxLength: 1500, disabled: busy, placeholder: busy ? 'AI 回覆中，請稍候…' : log.length ? '回答 AI 的問題（Enter 送出，Shift+Enter 換行；可以 Ctrl+V 貼圖）' : edit ? '哪裡錯、應該怎樣？例：送出後狀態應該是「待核可」，測試寫成「已核可」（可以 Ctrl+V 貼圖）' : '要測什麼？例：帳號管理輸入不存在的關鍵字，下面筆數卻還是全部（Enter 送出；可以 Ctrl+V 貼圖）', onChange: (e) => setText(e.target.value), onPaste: (e) => { const fs_ = [...(e.clipboardData?.files || [])]; if (fs_.length) { e.preventDefault(); addFiles(fs_) } }, onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }, style: { flex: 1, minWidth: 0, fontSize: 13, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--ui-stroke-secondary)', background: 'transparent', color: 'var(--ui-text-primary)', resize: 'vertical', fontFamily: 'inherit' } }),
        jsx('input', { key: 'f', ref: fileRef, type: 'file', accept: 'image/png,image/jpeg', multiple: true, style: { display: 'none' }, onChange: (e) => { addFiles(e.target.files); e.target.value = '' } }),
        jsx(Act, { key: 'img', kind: 'ghost', disabled: busy || upBusy || imgs.length >= MAX_IMGS, busy: upBusy, title: `附圖（最多 ${MAX_IMGS} 張；也可以直接貼上或拖進來）`, onClick: () => fileRef.current?.click(), children: '附圖' }),
        jsx(Act, { key: 's', disabled: (!text.trim() && !imgs.length) || busy || upBusy || !module, onClick: send, children: busy ? '等 AI' : '送出' })
      ] }),
      orphan ? jsxs('div', { key: 'o', style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: TONE.warn }, children: ['上次離開時 AI 還沒回這一句', jsx(Act, { key: 'b', sm: true, onClick: () => ask(log), children: '重送' })] }) : null,
      log.length && !busy ? jsx(Act, { key: 'r', sm: true, kind: 'ghost', onClick: clear, children: '重新開始' }) : null,
      err ? jsx('div', { key: 'err', style: { fontSize: 12, color: TONE.warn }, children: err }) : null
    ] })
  }

  // 寫測試做到一半要問你（11-27 使用者：開完工單中間才冒出的問題，用彈窗跟 AI 談出結論再送出去）：
  // 第一句是 AI 卡住的問題；/write-chat 帶 job＝AI 讀這張單的需求＋它當時的選項／建議；結論 ready 才能「送出結論」
  // → /todo-answer（答案＝結論）→ todo_actions 看查重鍵「寫測試:<工單>」自動從頭重跑。對話跟開單前那段一樣存在這台瀏覽器
  const askChatKey = (jid, qc) => `ask|${jid}|${qc}`
  function AskChat({ ctx, j, qc, question, onClose, onDone }) {
    const [, force] = useState(0)
    useEffect(() => { const f = () => force((n) => n + 1); chatSubs.add(f); return () => chatSubs.delete(f) }, [])
    useEffect(() => { const esc = (e) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc) }, [])
    const a = useAction(ctx)
    const key = askChatKey(j.id, qc)
    const st = chatOf(key)
    if (!st.log.length) st.log = [{ who: 'AI', text: `我寫這張測試寫到一半卡住，要先問你：\n${question || '（問題見工單結果）'}` }]
    const { log } = st
    const done = st.done || ''
    const busy = !!st.pending
    const [text, setText] = useState('')
    const [err, setErr] = useState('')
    const endRef = useRef(null)
    useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [log.length, busy])
    const talk = (next, t) => {
      const s = chatOf(key)
      s.log = next; s.pending = true; s.done = ''; chatSave(); setErr('')
      const wait = async () => {
        const k = await ctx.rest(`/write-chat?${qs({ job: j.id, module: j.module || '', h: JSON.stringify(next.map((m) => ({ who: m.who, text: m.text }))) })}`, REST)
        if (k?.error) return k
        for (let i = 0; i < 100; i++) { await new Promise((ok) => setTimeout(ok, 3000)); const r = await ctx.rest(`/write-chat-result?${qs({ id: k.id })}`, REST); if (!r?.pending) return r }
        return { error: 'AI 5 分鐘沒回，請重送' }
      }
      wait()
        .then((r) => { if (r?.error) throw new Error(r.error); s.log = [...next, { who: 'AI', text: r.reply || '（AI 沒回話）' }]; s.done = r.ready ? r.結論 : '' })
        .catch((e) => { s.log = next.slice(0, -1); setErr(String(e.message || e)); if (t) setText(t) })
        .finally(() => { s.pending = false; chatSave() })
    }
    const oneLine = (x) => String(x || '').replace(/\s*\n+\s*/g, '；').trim().slice(0, 1500)
    // 送出：答案寫進問題，寫測試的卡會自動從頭重跑；成功才清掉這段對話
    const submit = (choice, note) => a.run('answer', `/todo-answer?${qs({ id: qc, choice, note: oneLine(note) })}`, (r) => {
      delete chatStore[key]; chatSave(); onDone(r.rerun ? `已回答 ${qc}，已從頭重跑` : `已回答 ${qc}`); onClose()
    })
    const send = () => {
      const t = text.trim()
      if (!t || busy) return
      // 結論出來了、人回「好」＝直接送出結論
      if (done && /^(好|好的|ok|OK|可以|對|確認|送出|沒問題|是)[。!！.]?$/i.test(t)) { setText(''); submit('照對話結論', done); return }
      setText(''); talk([...log, { who: '人', text: t }], t)
    }
    const orphan = !busy && log.length > 1 && log[log.length - 1].who !== 'AI'
    const bubble = (m, i) => jsx('div', { key: i, style: { alignSelf: m.who === 'AI' ? 'flex-start' : 'flex-end', maxWidth: '85%', padding: '7px 11px', borderRadius: 10, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: m.who === 'AI' ? 'rgba(255,255,255,.06)' : 'rgba(111,184,196,.18)', color: 'var(--ui-text-primary)' }, children: m.text })
    return jsx('div', { onClick: onClose, style: { position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }, children: jsxs('div', {
      onClick: (e) => e.stopPropagation(), role: 'dialog', 'aria-modal': 'true', 'aria-label': '寫測試要先問你',
      style: { ...box, width: 'min(620px, 100%)', maxHeight: '90vh', padding: '18px 20px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gridTemplateRows: 'auto auto minmax(0,1fr) auto', gap: 10, background: 'color-mix(in srgb, var(--ui-text-primary) 8%, var(--ui-bg-elevated))', boxShadow: '0 20px 50px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.08)' },
      children: [
        jsxs('div', { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [
          jsx('div', { key: 't', style: { ...title, fontSize: 15, flex: 1 }, children: `寫測試要先問你（${qc}）` }),
          jsx(Act, { key: 'x', sm: true, kind: 'ghost', onClick: onClose, title: '先關掉；對話會留著，之後在最近結果按「跟 AI 談」接著談', children: '稍後再說' })
        ] }),
        jsx('div', { key: 'j', style: { ...muted, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: j.title, children: `工單：${j.title}` }),
        jsxs('div', { key: 'log', style: { display: 'flex', flexDirection: 'column', gap: 6, overflow: 'auto', minHeight: 120, padding: 10, borderRadius: 10, background: 'rgba(0,0,0,.18)' }, children: [
          ...log.map(bubble),
          busy ? jsx('div', { key: 'b', className: 'qa-live', style: { alignSelf: 'flex-start', padding: '7px 11px', borderRadius: 10, fontSize: 13, background: 'rgba(255,255,255,.06)', color: 'var(--ui-text-secondary)' }, children: 'AI 正在看這張單的需求和規格…（約 40 秒，先不用打字）' }) : null,
          jsx('div', { key: 'end', ref: endRef })
        ] }),
        jsxs('div', { key: 'f', style: { display: 'grid', gap: 8 }, children: [
          done ? jsxs('div', { key: 'n', style: { fontSize: 12, lineHeight: 1.7, padding: '8px 10px', borderRadius: 8, boxShadow: 'inset 3px 0 0 var(--ui-green)', background: 'rgba(120,190,140,.08)' }, children: [
            jsxs('div', { key: 't', style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [
              jsx('span', { key: 's', style: { color: 'var(--ui-green)', fontWeight: 600, flex: 1 }, children: '談出結論了' }),
              jsx(Act, { key: 'go', kind: 'primary', sm: true, busy: a.busy === 'answer', disabled: !!a.busy || busy, onClick: () => submit('照對話結論', done), title: '當成答案留言在工單卡上，這張寫測試工單照這個結論從頭重跑', children: '送出結論' })
            ] }),
            jsx('div', { key: 'c', style: { whiteSpace: 'pre-wrap', wordBreak: 'break-word' }, children: done })
          ] }) : null,
          jsxs('div', { key: 'in', style: { display: 'flex', gap: 8, alignItems: 'flex-end' }, children: [
            jsx('textarea', { key: 't', value: text, rows: 2, maxLength: 1500, disabled: busy, autoFocus: true, placeholder: busy ? 'AI 回覆中，請稍候…' : done ? '結論沒問題就回「好」或按「送出結論」；要改就直接說' : '回答 AI 的問題（Enter 送出，Shift+Enter 換行）', onChange: (e) => setText(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }, style: { flex: 1, minWidth: 0, fontSize: 13, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--ui-stroke-secondary)', background: 'transparent', color: 'var(--ui-text-primary)', resize: 'vertical', fontFamily: 'inherit' } }),
            jsx(Act, { key: 's', disabled: !text.trim() || busy || !!a.busy, onClick: send, children: busy ? '等 AI' : '送出' })
          ] }),
          jsxs('div', { key: 'x', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }, children: [
            orphan ? jsxs('span', { key: 'o', style: { color: TONE.warn, display: 'inline-flex', gap: 6, alignItems: 'center' }, children: ['上次離開時 AI 還沒回這一句', jsx(Act, { key: 'b', sm: true, onClick: () => talk(log), children: '重送' })] }) : null,
            jsx('span', { key: 'sp', style: { flex: 1 } }),
            // 不想談：打的這句直接當答案（以前最近結果那格的做法）
            jsx(Act, { key: 'd', sm: true, kind: 'ghost', disabled: !text.trim() || busy || !!a.busy, busy: a.busy === 'answer' && !done, onClick: () => submit('我的回答', text), title: '不跟 AI 談，輸入框這句直接當答案留言在工單卡上、從頭重跑', children: '直接用這句當答案' })
          ] }),
          err ? jsx('div', { key: 'err', style: { fontSize: 12, color: TONE.warn }, children: err }) : null,
          jsx(Msg, { key: 'm', msg: a.msg })
        ] })
      ]
    }) })
  }
  // 自動跳一次（11-27 使用者：要彈窗）：同一張單同一張卡只跳一次，記在這台瀏覽器；同一張單在畫面上出現好幾列也只跳一個
  const ASK_POPPED = 'qa-ask-popped'
  const askPopped = new Set((() => { try { return JSON.parse(localStorage.getItem(ASK_POPPED) || '[]') } catch { return [] } })())
  const takeAskPop = (k) => { if (askPopped.has(k)) return false; askPopped.add(k); try { localStorage.setItem(ASK_POPPED, JSON.stringify([...askPopped].slice(-200))) } catch { /* 存不了就只在這次畫面記 */ } return true }

  // 工單的每條失敗（11-26 使用者：以那一項為單位）：看 trace 只開它的、看報告跳到它、AI 只給建議（12-29：跑完就先看好），照建議做或自己選都是人按
  const KIND_LABEL = { new: ['新失敗', 'warn'], known: ['已知缺陷', 'none'], notbug: ['不是缺陷', 'none'], later: ['待優化', 'none'], seed: ['環境', 'none'], login: ['環境', 'none'], notrun: ['沒跑起來', 'none'], still: ['已知缺陷還在', 'none'], pom: ['畫面改了？', 'warn'], env: ['環境', 'none'], stale: ['知識過時', 'none'], script: ['腳本', 'none'] } // still：test.fail 如預期失敗、沒對到 Notion 缺陷 id（fail_items，11-27 乙）
  // 人直接決定這條（12-29 使用者：待決策要有按鈕）：寫進 Notion 缺陷表，跟自己在 Notion 上改一樣；下次同一個失敗不再問
  function DecideBox({ ctx, j, x, kind, onClose, onDone }) {
    const a = useAction(ctx)
    const isBug = kind === 'bug'
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'decide-opt', j.id, x.n], queryFn: () => ctx.rest(`/flow-decide-options?${qs({ id: j.id, n: x.n })}`, REST), enabled: isBug, staleTime: 0 })
    const o = q.data
    const [same, setSame] = useState('')
    const [title, setTitle] = useState(null)
    const [type, setType] = useState('功能邏輯')
    // 12-30 使用者：前端走 GitHub issue、後端走跟後端共用的表 → 開新單一定要選
    const [side, setSide] = useState('')
    const [note, setNote] = useState('')
    const t = title ?? o?.title ?? ''
    const isLater = kind === 'later'
    const args = !isBug ? { do: isLater ? 'later' : 'no', note: note.trim() } : same ? { do: 'same', bug: same } : { do: 'bug', title: t.trim(), type, side }
    const ready = isBug ? o && !o.error && (same || (/^[^_]+_[^_]+_.+/.test(t.trim()) && side)) : isLater || note.trim()
    const send = () => a.run('send', `/flow-decide?${qs({ id: j.id, n: x.n, also: (x.also || []).join(','), ...args })}`, onDone)
    const row = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }
    const opt = (v, text) => jsx('option', { key: v, value: v, style: { color: '#222' }, children: text })
    return jsxs('div', { style: { display: 'grid', gap: 6, flex: '1 1 100%', padding: '8px 10px', borderRadius: 8, background: 'rgba(127,127,127,.08)' }, children: [
      isBug && !o && !q.error ? jsx('div', { key: 'l', style: muted, children: '讀 Notion 缺陷表…' }) : null,
      o?.error || q.error ? jsx('div', { key: 'e', style: { fontSize: 12, color: TONE.warn }, children: o?.error || String(q.error.message || q.error) }) : null,
      isBug && o && !o.error ? jsx('select', { key: 's', value: same, onChange: (e) => setSame(e.target.value), 'aria-label': '開新單或併到已有的缺陷', style: { ...field, width: '100%' }, children: [opt('', '開新的缺陷單'), ...o.bugs.map((b) => opt(b.id, `併到：${b.title}［${b.status}］`))] }) : null,
      isBug && o && !o.error && !same ? jsxs('div', { key: 'n', style: row, children: [
        jsx('input', { key: 't', value: t, maxLength: 200, 'aria-label': '缺陷標題', placeholder: '模組_頁面_問題', onChange: (e) => setTitle(e.target.value), style: { ...field, flex: '1 1 260px' } }),
        jsx('select', { key: 'y', value: type, 'aria-label': '類型', onChange: (e) => setType(e.target.value), style: field, children: o.types.map((v) => opt(v, v)) }),
        jsx('select', { key: 'fb', value: side, 'aria-label': '前端還是後端', title: '前端：備 GitHub issue 草稿；後端：備給後端共用表的草稿', onChange: (e) => setSide(e.target.value), style: field, children: [opt('', '前端還是後端？'), opt('前端', '前端'), opt('後端', '後端')] })
      ] }) : null,
      !isBug ? jsx('input', { key: 'w', value: note, maxLength: 200, autoFocus: true, 'aria-label': isLater ? '想怎麼改' : '為什麼不是缺陷', placeholder: isLater ? '想怎麼改？可以不填' : '為什麼不是缺陷？（例：規格就是這樣）', onChange: (e) => setNote(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && ready && !a.busy) send() }, style: { ...field, width: '100%', boxSizing: 'border-box' } }) : null,
      jsxs('div', { key: 'b', style: row, children: [
        jsx(Act, { key: 'ok', sm: true, kind: 'primary', busy: a.busy === 'send', disabled: !ready || !!a.busy, onClick: send, children: !isBug ? '記到 Notion' : same ? '併到這筆' : '開單到 Notion' }),
        jsx(Act, { key: 'no', sm: true, kind: 'ghost', disabled: !!a.busy, onClick: onClose, children: '取消' })
      ] }),
      jsx(Msg, { key: 'm', msg: a.msg })
    ] })
  }
  function FailItem({ ctx, j, x, ranTests, analyzable, onChanged }) {
    const a = useAction(ctx)
    const [aiRun, setAiRun] = useState(false)
    const [aiMsg, setAiMsg] = useState(null)
    const [box, setBox] = useState('') // 開著哪個決定框：bug｜no
    // AI 分析在背景跑（約 1～5 分鐘）：每 4 秒問一次好了沒；畫面重開也接得回來（同一條已在跑就不重開）
    const poll = async (startIt) => {
      setAiRun(true); setAiMsg(null)
      for (let i = 0; i < 400; i++) {
        let r
        try { r = await ctx.rest(`/flow-analyze?${qs({ id: j.id, n: x.n, start: startIt && i === 0 })}`, REST) } catch (e) { r = { error: String(e.message || e) } }
        if (r?.error) { setAiMsg({ tone: 'warn', text: r.error }); break }
        if (!r.running) {
          const res = r.result || {}
          setAiMsg(res.ok ? { tone: 'ok', text: `AI：${res.note}` } : { tone: 'warn', text: res.error || 'AI 分析沒有結果' })
          onChanged(); break
        }
        await new Promise((ok) => setTimeout(ok, 4000))
      }
      setAiRun(false)
    }
    const [label, tone] = KIND_LABEL[x.kind] || ['', 'none']
    const noTrace = ranTests && !x.trace
    const canAI = analyzable && x.kind === 'new' && !x.ai
    // 頁面物件對不上（12-15）：x.card＝問人的卡號；! 開頭＝開卡失敗的原因
    const pom = x.kind === 'pom'
    const [pomNote, setPomNote] = useState('')
    const POM_OPT = { 改版: '改版（照現在的畫面修頁面物件，修完重跑）', 缺陷: '缺陷（畫面不該變，開缺陷單）' }
    const answerPom = (k) => a.run(k, `/todo-answer?${qs({ id: x.card, choice: POM_OPT[k] })}`, (r) => { setPomNote(r?.pom || `已回答：${k}`); onChanged() })
    const pomRow = !pom ? null
      : x.card?.startsWith('!') ? jsx('div', { key: 'pe', style: { color: TONE.warn, wordBreak: 'break-word' }, children: `問你的卡沒開成（${x.card.slice(1)}），要人看` })
      : pomNote ? jsx('div', { key: 'pn', style: { color: TONE.info }, children: pomNote })
      : x.card ? jsxs('div', { key: 'pa', style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }, children: [
          jsx('span', { key: 'q', style: muted, children: '這是…' }),
          jsx(Confirm, { key: 'r', sm: true, label: '改版：修好頁面物件、重跑', ask: '照現在的畫面修頁面物件，修完重跑這張單？', busy: a.busy === '改版', disabled: !!a.busy, onDo: () => answerPom('改版') }),
          jsx(Confirm, { key: 'b', sm: true, kind: 'ghost', label: '缺陷：開缺陷單', ask: '畫面不該變，開缺陷單？（頁面物件不動）', busy: a.busy === '缺陷', disabled: !!a.busy, onDo: () => answerPom('缺陷') })
        ] }) : null
    const links = [
      x.trace ? jsx(Act, { key: 'tr', sm: true, kind: 'ghost', busy: a.busy === 'trace', disabled: !!a.busy, onClick: () => a.run('trace', `/flow-trace?${qs({ id: j.id, n: x.n })}`), title: '只開這一條的 Trace Viewer：每一步的畫面、網路、錯誤', children: '看過程' }) : null,
      ranTests && !pom ? jsx(Act, { key: 'rp', sm: true, kind: 'ghost', busy: a.busy === 'report', disabled: !!a.busy, onClick: () => a.run('report', `/flow-report?${qs({ id: j.id, n: x.n })}`, (r) => { if (!r.opened) ctx.os.openExternal(r.url) }), title: '開報告並跳到這一條', children: '報告' }) : null
    ]
    const said = x.kind === 'known' && x.bug ? `已知缺陷「${x.bug.title}」` : x.kind === 'notbug' ? `決定過不是缺陷「${x.bug.title}」` : x.kind === 'later' ? `待優化「${x.bug.title}」` : x.reason
    // 不用你決定的（已知缺陷、環境…）：一行帶過
    if (!canAI && !pom && !x.ai) return jsxs('div', { style: { display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', fontSize: 12 }, children: [
      jsx('span', { key: 't', style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ui-text-secondary)' }, title: `${x.name}：${said}`, children: `${x.name}　${said}` }),
      ...links, jsx(Msg, { key: 'm', msg: a.msg })
    ] })
    // 已經處理的：一行打勾
    if (x.ai) return jsxs('div', { style: { display: 'flex', gap: 8, alignItems: 'center', padding: '8px 14px', fontSize: 13, borderRadius: 10, background: 'rgba(127,127,127,.08)' }, children: [
      jsx(Icon, { key: 'i', name: 'check', size: 14, color: TONE.ok }),
      jsx('span', { key: 't', style: { flex: 1, minWidth: 0, overflowWrap: 'anywhere' }, children: `${x.name}　→ ${x.ai}` }), ...links, jsx(Msg, { key: 'm', msg: a.msg })
    ] })
    const go = (k, d) => a.run(k, `/flow-decide?${qs({ id: j.id, n: x.n, also: (x.also || []).join(','), do: d })}`, onChanged)
    const pick = (k, text, tip) => jsx(Act, { key: k, kind: box === k ? 'primary' : '', disabled: aiRun || !!a.busy, onClick: () => setBox(box === k ? '' : k), title: tip, children: text })
    return jsxs('div', { style: { display: 'flex', gap: 16, flexWrap: 'wrap', padding: 14, borderRadius: 12, background: 'rgba(127,127,127,.10)' }, children: [
      jsx(FailShot, { key: 'shot', ctx, id: j.id, n: x.shot || (x.trace && x.version !== 'API') ? x.n : 0, name: x.name }), // x.shot：探索 AI 發現時截的圖（12-31）
      jsxs('div', { key: 'main', style: { flex: '1 1 320px', minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignContent: 'start', gap: 8 }, children: [
        jsxs('div', { key: 'h', children: [
          jsx('div', { key: 'r', style: { fontSize: 15, fontWeight: 600, lineHeight: 1.5, color: 'var(--ui-text-primary)', overflowWrap: 'anywhere' }, children: plainReason(x.reason).split(/[｜|]\s*證據[：:]/)[0] }),
          jsx('div', { key: 'n', style: { ...muted, marginTop: 2 }, children: [x.name, x.versions || x.version && `${x.version}版`, pom && label].filter(Boolean).join('・') })
        ] }),
        x.suggest ? jsx(Clamp, { key: 'sg', text: `AI 建議：${x.suggest}`, color: TONE.info }) : null,
        /[｜|]\s*證據[：:]/.test(x.reason) ? jsx(Clamp, { key: 'ev', text: `證據：${x.reason.split(/[｜|]\s*證據[：:]/)[1].trim()}`, color: 'var(--ui-text-secondary)' }) : null,
        x.near ? jsx('div', { key: 'nr', style: muted, children: `同一支測試有已知缺陷「${x.near.title}」，但這次原因不同` }) : null,
        pomRow,
        aiRun ? jsx('div', { key: 'w', className: 'qa-live', style: { color: TONE.info, fontSize: 12 }, children: 'AI 分析中…約 1～5 分鐘' }) : null,
        jsx(Msg, { key: 'm', msg: aiMsg && !(x.suggest && aiMsg.tone === 'ok') ? aiMsg : a.msg }),
        jsxs('div', { key: 'b', style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }, children: [
          canAI && x.suggest ? jsx(Act, { key: 'ok', kind: box ? '' : 'primary', busy: a.busy === 'ok', disabled: aiRun || !!a.busy, onClick: () => go('ok', 'ai'), title: '照 AI 的建議處理：是缺陷就開單到 Notion', children: x.same ? `照建議做（${x.same + 1} 條）` : '照建議做' }) : null,
          canAI ? pick('bug', '是缺陷', '在 Notion 開一筆缺陷，或併到已有的那筆') : null,
          canAI ? pick('later', '待優化', '可以更好、但不算缺陷：記到 Notion，下次同一個失敗不再問') : null,
          canAI ? pick('no', '不是缺陷', '寫原因記到 Notion，下次同一個失敗不再問') : null,
          canAI && !x.suggest ? jsx(Act, { key: 'ai', kind: 'ghost', busy: aiRun, disabled: aiRun || noTrace, onClick: () => poll(true), title: noTrace ? '這條的 trace 不見了，要重跑工單才能分析' : 'AI 看這一條、查有沒有重複，給你建議（不會自己開單）', children: '問 AI' }) : null,
          jsx('span', { key: 'sp', style: { flex: 1 } }), ...links
        ] }),
        canAI && box ? jsx(DecideBox, { key: box, ctx, j, x, kind: box, onClose: () => setBox(''), onDone: () => { setBox(''); onChanged() } }) : null
      ] })
    ] })
  }
  // 失敗那一刻的畫面；沒有截圖（舊工單）、API 版（空白頁）就不佔位置
  function FailShot({ ctx, id, n, name }) {
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'flow-shot', id, n], enabled: !!n, staleTime: Infinity, queryFn: () => ctx.rest(`/flow-shot?${qs({ id, n })}`, REST) })
    const [big, setBig] = useState(false)
    if (!q.data?.圖) return null
    return jsx('img', { src: q.data.圖, alt: `${name} 失敗時的畫面`, title: big ? '點一下縮小' : '點一下放大', onClick: () => setBig(!big), style: { width: big ? '100%' : 260, maxWidth: '100%', alignSelf: 'flex-start', borderRadius: 8, cursor: big ? 'zoom-out' : 'zoom-in' } })
  }
  // 長的話先給兩行，點了看全部
  function Clamp({ text, color }) {
    const [open, setOpen] = useState(false)
    return jsx('div', { onClick: () => setOpen(!open), title: open ? '點一下收起' : '點一下看全部', style: { fontSize: 13, lineHeight: 1.6, color, cursor: 'pointer', overflowWrap: 'anywhere', ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }, children: text })
  }
  // 失敗訊息 → 人話：拿掉 Playwright 的比對原文，只留測試寫的那句
  const plainReason = (t) => String(t || '').replace(/^如預期失敗，但不是斷言不符（沒走到檢查那步）：/, '').replace(/^Error:\s*/, '').replace(/\s*(expect\(|Expected[: ]|Received[: ]).*$/s, '').replace(/[：:]\s*$/, '') || String(t || '')
  // 同一條流程的 API 版、畫面版合成一張，一起決定；其他（探索的好幾個發現名字一樣）照舊一條一張
  const mergeVersions = (items) => items.reduce((out, x) => {
    const y = x.kind === 'new' && !x.ai && x.version ? out.find((o) => o.kind === 'new' && !o.ai && o.version && o.name === x.name && ![o.version, ...(o.others || [])].includes(x.version)) : null
    if (!y) return [...out, x]
    // 截圖、過程用畫面版那條：看得到畫面
    const lead = x.version === '畫面' ? { ...x, suggest: x.suggest || y.suggest } : y, rest = lead === y ? x : y
    const m = { ...lead, also: [...(y.also || []), rest.n], others: [...(y.others || []), rest.version] }
    m.versions = [...m.others, m.version].map((v) => `${v}版`).join('、')
    return out.map((o) => (o === y ? m : o))
  }, [])
  function FailItems({ ctx, j, ranTests, onDone }) {
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'flow-items', j.id, j.updated], queryFn: () => ctx.rest(`/flow-items?id=${j.id}`, REST), refetchInterval: (x) => (x.state.data?.pending ? 3_000 : false) })
    if (q.data?.pending || (!q.data && !q.error)) return jsx('div', { style: { ...muted, marginTop: 6 }, children: '讀失敗清單中…' })
    const items = mergeVersions(q.data?.items || [])
    if (!items.length) return null
    const card = (x) => jsx(FailItem, { key: x.n, ctx, j, x, ranTests, analyzable: q.data.analyzable, onChanged: () => { q.refetch(); onDone() } })
    const mine = items.filter((x) => x.kind === 'new' || x.kind === 'pom' || x.ai), rest = items.filter((x) => !mine.includes(x))
    const names = [...new Set(rest.map((x) => (KIND_LABEL[x.kind] || ['其他'])[0].replace('還在', '')))].join('、')
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10, marginTop: 4 }, children: [
      ...mine.map(card),
      rest.length ? jsx(Details, { key: 'rest', label: `${names} ${rest.length}（不用處理）`, children: jsx('div', { children: rest.map(card) }) }) : null
    ] })
  }

  // 待決策的下一步：照結果文字判斷（各流程結果第一行的寫法：scripts/flow/*.mjs 的 render）
  function nextStep(j, { qc, askQ, ranTests }) {
    // 看板模式：工單在 Hermes 看板，不叫人去 Notion 改狀態（卡移到完成＝完成、封存＝退回）
    const say = (t) => (isKb(j.url) ? t.replace('到 Notion 把狀態改成完成', '到 Hermes 看板把這張卡移到完成').replace('到 Notion 改狀態', '到 Hermes 看板改這張卡的狀態').replace('到 Notion 把狀態改成退回', '到 Hermes 看板把這張卡封存（＝退回）') : t)
    return say(nextStepText(j, { qc, askQ, ranTests }))
  }
  function nextStepText(j, { qc, askQ, ranTests }) {
    const r = [j.result, j.detail].filter(Boolean).join(' ')
    if (askQ) return `按「跟 AI 談（${qc}）」回答它的問題，談完送出會自動重跑`
    if (qc) return `在下面回答問題 ${qc}，送出後自動重跑`
    if (/全部略過/.test(r)) return '全部略過＝這次什麼都沒驗到。按「展開」看略過原因（常見：.89 沒有那類資料），補好資料再按「重跑」'
    if (/新失敗要看/.test(r) && /探索即測試/.test(r)) return '每條按「是缺陷」或「不是缺陷」，全部按完這張單自動完成；AI 看錯、有它不知道的規則，就按「重跑」跟它說清楚再測一次'
    if (/新失敗要看/.test(r) || (j.fail && ranTests)) return '每條新失敗看 AI 的建議，同意按「照建議做」，不同意自己選「是缺陷」或「不是缺陷」（不確定可以先看 Trace），全部按完這張單自動完成；看起來是環境不穩就按「重跑失敗」'
    if (/要上\s*\.?89\s*看/.test(r)) return '按「報告」看 AI 列出要確認的地方，上 .89 看過；文件沒問題就到 Notion 把狀態改成完成，要改文件就開「比對文件」重比'
    if (/文件要改/.test(r)) return '按「報告」核對差異和草稿；核對完到 Notion 改狀態'
    if (/沒寫成|沒推|沒跑起來|沒跑：/.test(r)) return '按「展開」看沒做成的原因，處理後按「重跑」；不做了就到 Notion 把狀態改成退回'
    return '按「展開」看完整結果；要再跑按「重跑」，不做了到 Notion 把狀態改成退回'
  }

  // 今天的只寫時:分，其他天加月/日
  // 這一次跑的「開始 → 結束」：開始用這次開始跑的時間（重跑的卡不寫第一次開單的時間）；跨天時結束也帶日期（12-18）
  const span = (from, to) => {
    if (!to) return hhmm(from)
    const b = new Date(to), hm = b.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })
    return `${hhmm(from)} → ${new Date(from).toDateString() === b.toDateString() ? hm : `${b.getMonth() + 1}/${b.getDate()} ${hm}`}`
  }
  // 使用者自己停的工單（結果開頭的字；舊的寫「人工停止」）：畫面兩處都用這個認
  const STOPPED_RE = /人工停止|已停掉|按了「停掉」|關掉了看畫面的瀏覽器/
  const hhmm =(t) => { const d = new Date(t); if (isNaN(d)) return ''; const hm = d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }); return d.toDateString() === new Date().toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}` }
  // AI 用哪個模型（12-29 使用者：要能直接在這裡比不同模型）：清單是現問 Claude Code 和 Hermes 的（ai_models.mjs），第一次約 20 秒
  // label／def：設定裡每件 AI 工作用（AiUses）；def 空的＝照 Hermes 自己的設定
  function ModelPick({ ctx, value, onChange, label = 'AI 模型', def, disabled }) {
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'ai-models'], queryFn: () => ctx.rest('/ai-models', REST), refetchInterval: (x) => (x.state.data?.pending ? 5_000 : false) })
    const d = q.data, base = def ?? d?.default ?? '', list = d?.models || [], v = value || base
    return jsxs('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }, children: [
      jsx('span', { key: 'l', style: { ...muted, ...(def == null ? {} : { minWidth: 170 }) }, children: label }),
      jsxs('select', { key: 's', value: v, disabled: disabled || !list.length, 'aria-label': label, onChange: (e) => onChange(e.target.value), style: { ...field, minWidth: 220 }, children: [
        !list.length ? jsx('option', { key: 'w', value: v, children: !d?.pending && (q.error || d?.error) ? '讀不到清單，用預設' : '讀取中…' }) : null,
        list.length && def === '' ? jsx('option', { key: 'h', value: '', style: { color: '#222' }, children: '照 Hermes 的設定（預設）' }) : null,
        ...(list.length && v && !list.some((m) => m.id === v) ? [jsx('option', { key: v, value: v, style: { color: '#222' }, children: `${v}（現在連不到）` })] : []),
        ...[...new Set(list.map((m) => m.group))].map((g) => jsx('optgroup', { key: g, label: g, style: { color: '#222' }, children: list.filter((m) => m.group === g).map((m) => jsx('option', { key: m.id, value: m.id, style: { color: '#222' }, children: `${m.name}${m.id === base ? '（預設）' : ''}` })) }))
      ] }),
      ...(def == null ? d?.notes || [] : []).map((n) => jsx('span', { key: n, style: { fontSize: 12, color: TONE.warn }, children: n }))
    ] })
  }
  // 設定：每件 AI 工作用哪個模型（清單、預設都由 ai_models.mjs USES 給）；選了就存，下一次叫 AI 生效
  function AiUses({ ctx }) {
    const a = useAction(ctx)
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'ai-uses'], queryFn: () => ctx.rest('/ai-uses', REST) })
    const save = (key, model) => a.run(key, `/ai-uses?${qs({ use: key, model })}`, () => q.refetch())
    return jsxs('div', { style: { display: 'grid', gap: 6 }, children: [
      jsx('div', { key: 't', style: muted, children: 'AI 模型（選了就存，下一次叫 AI 生效；探索測試在開單時選。選 Claude 的，資料和截圖會送到 Anthropic）' }),
      ...(q.data?.uses || []).map((u) => jsx(ModelPick, { key: u.key, ctx, label: u.name, def: u.default, value: u.model, disabled: !!a.busy, onChange: (m) => save(u.key, m) })),
      !q.data?.uses ? jsx('div', { key: 'w', style: muted, children: q.error || q.data?.error ? '讀不到 AI 設定' : '讀取中…' }) : null,
      jsx(Msg, { key: 'm', msg: a.msg })
    ] })
  }
  // 探索重跑前選模型、補充給 AI（12-29 使用者：有些小邏輯要跟它說）：帶出上次的，改完送出就重跑
  // 寫測試、補重現測試也能補充（12-31 使用者：照缺陷步驟測不出已修好，要跟 AI 說先篩小一點的資料再匯出）；模型照設定頁，不在這裡選
  function HintBox({ ctx, j, explore = true, onClose, onDone }) {
    const a = useAction(ctx)
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'flow-again', j.id], queryFn: () => ctx.rest(`/flow-again?id=${j.id}`, REST) })
    const [text, setText] = useState(null)
    const [model, setModel] = useState('')
    const v = text ?? q.data?.hint ?? ''
    const m = model || q.data?.model || ''
    const send = () => a.run('go', `/flow-rerun-again?${qs({ id: j.id, model: explore ? m : '', hint: v.split(/\s*\n\s*/).filter(Boolean).join('；') })}`, (r) => (r.ok === false ? a.setMsg({ tone: 'warn', text: r.message || '沒重跑成' }) : onDone()))
    return jsxs('div', { style: { ...slot, padding: '8px 10px', display: 'grid', gap: 6 }, children: [
      explore ? jsx(ModelPick, { key: 'mp', ctx, value: m, onChange: setModel }) : null,
      jsx('div', { key: 'l', style: muted, children: explore ? '要跟 AI 說什麼？（這張單每一頁都會照這個測；留空＝不補充）' : /^Issue 重測/.test(j.title || '') ? '要跟 AI 說什麼？（有寫：照這個重寫重現測試，寫好自動再測一次；留空＝照現在的測試重測）' : '要跟 AI 說什麼？（重寫測試時照這個調整步驟；留空＝不補充）' }),
      jsx('textarea', { key: 't', value: v, maxLength: 900, rows: 3, autoFocus: true, 'aria-label': '補充給 AI 的話', placeholder: explore ? '例：這頁沒資料是正常的，.89 沒接 Rapid7。先把日期選到 2026/05，再看四個圖表有沒有跟著變' : '例：我手動測過已修好。資料太多會跑很久，先篩出一筆小的資料再按匯出', onChange: (e) => setText(e.target.value), style: { ...field, height: 'auto', padding: '8px 10px', lineHeight: 1.6, resize: 'vertical', width: '100%', boxSizing: 'border-box' } }),
      jsxs('div', { key: 'b', style: { display: 'flex', gap: 6 }, children: [
        jsx(Act, { key: 'g', sm: true, kind: 'primary', busy: a.busy === 'go', disabled: !!a.busy || (!q.data && !q.error), onClick: send, children: '從頭重跑' }),
        jsx(Act, { key: 'c', sm: true, kind: 'ghost', disabled: !!a.busy, onClick: onClose, children: '取消' })
      ] }),
      jsx(Msg, { key: 'm', msg: a.msg })
    ] })
  }
  // decideHere：待處理頁的「工單待決策」才放決定用的東西（逐條是缺陷／待優化、回答、重跑）；工單頁只放連結過去（12-30 使用者：只留一邊）
  function ResultRow({ ctx, j, onDone, badge, ahead = 0, decideHere = false }) {
    const a = useAction(ctx)
    const [note, setNote] = useState('')
    const [more, setMore] = useState(false)
    const [hintOpen, setHintOpen] = useState(false)
    const running = j.status === '處理中'
    const elsewhere = j.status === '等人決定' && !decideHere
    const willShow = j.flow && !running && j.status === '等人決定' && /條新失敗要看/.test(j.detail || j.result || '') // 下面會列每條失敗：上面就不重複講
    const trace = () => markSeen() || a.run('trace', `/flow-trace?id=${j.id}`, (r) => setNote(`已開 ${r.opened} 個 trace（每支失敗一個視窗）`))
    // 看過＝按了看報告／看 trace（沒有報告的單＝按詳細）（11-18 使用者：要細到有沒有點進去看報告）
    const report = () => markSeen() || a.run('report', `/flow-report?id=${j.id}`, (r) => { setNote(r.folder ? '已開報告' : `報告：通過 ${r.passed}・失敗 ${r.failed}`); if (!r.opened) ctx.os.openExternal(r.url) })
    const failed = () => a.run('failed', `/job-open?${qs({ type: 'failed', job: j.id })}`, (r) => { setNote(`已開「${r.title}」：${r.started}`); onDone() })
    const rerun = () => a.run('rerun', `/flow-rerun?id=${j.id}`, () => { setNote('已從頭重跑，辦公室「進行中」看進度'); onDone() })
    // 等人決定＋結果裡有問題編號：這列直接回答（11-24 使用者：決策的地方沒地方輸入）；寫測試的卡送出後腳本自動重跑
    // 11-27：原本寫成 /QC-d+/（少了反斜線），從 11-24 起這格永遠不出現
    const qc = j.status === '等人決定' && decideHere ? (String(j.result || '').match(/QC-\d+/) || [])[0] : ''
    // 寫測試做到一半要問你 → 彈窗跟 AI 談（第一次看到自動跳一次）
    const askQ = qc && /^(寫測試|補重現測試)[：:]/.test(j.title || '') ? (String(j.result || '').match(/要先問你：(.+?)(?:｜|$)/) || [])[1] || '' : ''
    const [askOpen, setAskOpen] = useState(false)
    useEffect(() => { if (askQ && takeAskPop(`${j.id}|${qc}`)) setAskOpen(true) }, [askQ, qc])
    const [ans, setAns] = useState('')
    const answer = () => a.run('answer', `/todo-answer?${qs({ id: qc, choice: ans.trim() })}`, (r) => { setNote(r.rerun ? `已回答 ${qc}，已從頭重跑` : `已回答 ${qc}`); setAns(''); onDone() })
    // 新開（待接單）＝湖青；剛跑完（10 分鐘內結束）＝依結果綠／黃（11-18 使用者：剛跑完跟新工單顏色要不一樣）
    const since = (t) => (t ? (Date.now() - new Date(t).getTime()) / 60000 : Infinity)
    const isNew = j.status === '待接單'
    // 人工停掉的不算跑完（11-18 使用者）：不上色，標「已停掉」
    const stopped = STOPPED_RE.test(j.result || '')
    const justDone = !isNew && !running && !stopped && since(j.updated) < 10
    // 顏色照狀態分開：完成＝綠、失敗＝橘、等人決定＝黃（不用紅，平台規則）
    const DONE_TINT = { 完成: '120,190,140', 失敗: '232,135,72', 等人決定: '214,178,90' }
    const tint = isNew ? '111,184,196' : justDone ? (DONE_TINT[j.status] || '') : ''
    // 看過＝點過這列任何按鈕（展開、看報告、詳細…）；剛跑完看過就變暗（11-18 使用者）。記在這台瀏覽器
    const seenKey = `${j.id}@${j.updated}`
    const [seen, setSeen] = useState(() => { try { return (JSON.parse(localStorage.getItem('qa-seen-jobs') || '[]')).includes(seenKey) } catch { return false } })
    const markSeen = () => { if (seen) return; setSeen(true); try { const l = JSON.parse(localStorage.getItem('qa-seen-jobs') || '[]'); localStorage.setItem('qa-seen-jobs', JSON.stringify([seenKey, ...l].slice(0, 200))) } catch { /* 存不了就只在這次畫面變暗 */ } window.dispatchEvent(new Event('qa-seen')) }
    const dim = justDone && seen
    // 11-26 新格式寫「跑了 N 支測試檔」（舊格式寫「跑了什麼：…spec.ts」）；跑一輪也有 trace
    const ranTests = /\.spec\.ts|跑了什麼|跑了 \d+ 支測試檔/.test(j.detail || j.result || '') && !/探索即測試/.test(j.detail || j.result || '')
    // 24 小時內跑完、還沒按看報告＝看報告鈕發光（跟分類鈕的數字同一套條件）
    const unread = !seen && !isNew && !running && !stopped && j.updated && Date.now() - new Date(j.updated).getTime() < 864e5
    // 不認得的狀態（例：之後加的「全部略過」）不當成完成：不上綠色、不寫「剛完成」（安全預設，11-27）
    const known = j.status in JOB_TONE
    const tag = isNew ? '新' : justDone && known ? `${j.status === '失敗' ? '剛失敗' : j.status === '等人決定' ? '剛完成・待決策' : '剛完成'}${dim ? '・看過' : ''}` : ''
    // 待決策（和不認得的狀態）寫出下一步（11-27 實測：「待決策」只是文字、展開也看不到該做什麼）
    // 頁面物件對不上（12-15）：改版／缺陷在失敗那條直接回答，不顯示通用的「下一步」、回答框、重跑失敗
    const pomOnly = /畫面跟頁面物件對不上|問你改版還是缺陷/.test(j.result || '') // 後者：12-15 前的寫法
    const next = !elsewhere && !running && !isNew && !pomOnly && !willShow && (j.status === '等人決定' || !known) ? nextStep(j, { qc, askQ, ranTests }) : ''
    // 摘要只留一句（12-15 使用者：太亂太多字）：拿掉狀態前綴、通過／失敗數（右上角有）、「跑了 N 支…」之後的細節（在「完整結果」）
    const head = headline(j.result)
    // ⚠ 開頭的行（改過受測系統資料…）獨立一行、可以換行：以前接在「測了什麼」那長行後面被截掉（12-18 #10 重測）
    // 工單內容有時換行被換成空白：⚠ 那段切到下一個「種子：／報告：／測了什麼：」為止
    const warns = [...String(j.detail || j.result || '').matchAll(/⚠[^\n⚠]*/g)].map((m) => m[0].split(/\s+(?:種子|報告|測了什麼|跑了什麼)：|\s+新失敗(?=\s|$)|\s+跑了 \d+ 支/)[0].trim()).filter((w) => !/條新失敗要看/.test(w) && !(/AI 改了受測系統的資料/.test(w) && !/實際送出/.test(w))) // 沒真的送出＝沒改，不用提醒
    // 探索沒有「失敗 N」這種數字，看結果有沒有寫新失敗
    const isExplore = /探索即測試/.test(`${j.detail || ''}${j.result || ''}`) || /^測試[：:]/.test(j.title || '')
    // Issue 重測（再測一次）也能補充（12-31 使用者）：照補充重寫那筆的重現測試，寫好自動回來再測；留空＝照常重測
    const isWrite = !isExplore && (/^(寫測試|補重現測試)[：:]/.test(j.title || '') || /^Issue 重測[：:].*（再測一次）$/.test(j.title || ''))
    const showItems = !elsewhere && j.flow && (j.fail || /條新失敗要看|新失敗都處理過/.test(j.detail || j.result || '')) && !running && (more || j.status === '等人決定' || /^⚠ \d+ 條新失敗要看/.test(head))
    const link = { background: 'none', border: 0, padding: '2px 4px', fontSize: 12, color: 'var(--ui-text-secondary)', cursor: 'pointer' }
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 6, padding: tint ? '10px 12px' : '10px 4px', borderBottom: '1px solid var(--ui-stroke-tertiary)', ...(tint && j.status !== '等人決定' ? { background: `rgba(${tint},${dim ? .04 : .10})`, boxShadow: `inset 3px 0 0 rgba(${tint},${dim ? .35 : 1})`, borderRadius: 8 } : {}) }, children: [
      // 上：標題、時間、一句話摘要｜右上：狀態、通過／失敗
      jsxs('div', { key: 'top', style: { display: 'flex', gap: 12, alignItems: 'flex-start' }, children: [
        jsxs('div', { key: 'l', style: { flex: 1, minWidth: 0 }, children: [
          tag && tint && j.status !== '等人決定' ? jsx('span', { style: { display: 'inline-block', fontSize: 11, padding: '0 6px', marginBottom: 2, borderRadius: 6, color: `rgba(${tint},${dim ? .55 : 1})`, border: `1px solid rgba(${tint},${dim ? .25 : .5})` }, children: tag }) : null,
          jsx('div', { style: { fontSize: 15, fontWeight: 600, color: 'var(--ui-text-primary)', overflowWrap: 'anywhere' }, children: j.title }),
          j.created ? jsx('div', { style: { ...muted, fontSize: 11, whiteSpace: isNew ? 'normal' : 'nowrap' }, title: `開單 ${new Date(j.created).toLocaleString('zh-TW', { hour12: false })}${j.updated ? `，最後更新 ${new Date(j.updated).toLocaleString('zh-TW', { hour12: false })}` : ''}`,
            // 排隊的單沒開始跑：不寫「開 → 結束」（12-30 使用者：10:25 → 10:25 看起來像跑完了）
            children: isNew ? `${hhmm(j.created)} 開單・排隊中${ahead ? `，前面還有 ${ahead} 張寫測試／補重現測試` : ''}` : span(j.started || j.created, !running && j.updated) }) : null,
          head && !willShow ? jsx('div', { style: { fontSize: 12, marginTop: 2, color: 'var(--ui-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: j.result, children: head }) : null,
          ...warns.map((w, i) => jsx('div', { key: 'w' + i, style: { fontSize: 12, marginTop: 2, color: TONE.warn, overflowWrap: 'anywhere' }, children: w }))
        ] }),
        jsxs('div', { key: 'r', style: { display: 'grid', justifyItems: 'end', gap: 2, fontSize: 12, whiteSpace: 'nowrap' }, children: [
          j.status === '等人決定' ? null : jsxs('span', { key: 's', className: running ? 'qa-live' : '', style: { display: 'inline-flex', alignItems: 'center', gap: 5, color: TONE[JOB_TONE[j.status]] || muted.color }, children: [jsx(Icon, { key: 'i', name: ({ 完成: 'check', 失敗: 'alert', 等人決定: 'help', 處理中: 'play-circle' })[j.status] || 'clock', size: 14 }), j.status === '等人決定' ? '待決策' : j.status] }),
          j.pass || j.fail ? jsxs('span', { key: 'c', children: [
            jsx('span', { key: 'p', style: { color: TONE.ok }, children: `通過 ${j.pass}` }), jsx('span', { key: 'd', style: muted, children: '・' }),
            jsx('span', { key: 'f', style: { color: j.fail ? TONE.warn : 'var(--ui-text-tertiary)' }, children: `失敗 ${j.fail}` })
          ] }) : null,
          badge ? jsx('span', { key: 'g', children: badge }) : null
        ] })
      ] }),
      // 中：每條失敗（各自的 Trace、改版／缺陷、AI 分析）
      showItems ? jsx(FailItems, { key: 'items', ctx, j, ranTests, onDone }) : null,
      askQ && !note ? jsxs('div', { key: 'ask', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }, children: [
        jsx('span', { key: 'q', style: { fontSize: 12, color: TONE.warn, flex: '1 1 200px', minWidth: 0, wordBreak: 'break-word' }, children: `要先問你：${askQ}` }),
        jsx(Act, { key: 'b', sm: true, kind: 'primary', onClick: () => setAskOpen(true), title: '開對話框跟 AI 談，談出結論再送出（送出後自動重跑）', children: `跟 AI 談（${qc}）` })
      ] }) : null,
      askOpen ? jsx(AskChat, { key: 'chat', ctx, j, qc, question: askQ, onClose: () => setAskOpen(false), onDone: (t) => { setNote(t); onDone() } }) : null,
      qc && !askQ && !pomOnly && !note ? jsxs('div', { key: 'qc', style: { display: 'flex', gap: 6 }, children: [
        jsx('input', { key: 'i', value: ans, placeholder: `回答 ${qc}（送出後自動重跑）`, onChange: (e) => setAns(e.target.value), style: { flex: 1, minWidth: 0, fontSize: 12, padding: '5px 8px', borderRadius: 6, border: '1px solid var(--ui-stroke-secondary)', background: 'transparent', color: 'var(--ui-text-primary)' } }),
        jsx(Act, { key: 's', sm: true, busy: a.busy === 'answer', disabled: !ans.trim() || !!a.busy, onClick: answer, children: '送出' })
      ] }) : null,
      elsewhere ? jsxs('div', { key: 'go', style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: TONE.warn }, children: [
        jsx('span', { key: 't', children: '這張在等你決定' }),
        jsx(Act, { key: 'b', sm: true, kind: 'primary', onClick: toDecide, title: '到「待處理」的工單待決策：逐條判斷、回答、重跑或不做了都在那裡', children: '到待處理決定 →' })
      ] }) : null,
      next && !note && !showItems ? jsx('div', { key: 'next', style: { fontSize: 12, color: TONE.warn, lineHeight: 1.5, wordBreak: 'break-word' }, children: `下一步：${next}` }) : null,
      note ? jsx('div', { key: 'note', style: { fontSize: 11, color: TONE.info }, children: note }) : null,
      more && j.detail ? jsx('pre', { key: 'detail', style: { ...slot, margin: 0, padding: '6px 9px', fontSize: 11, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'var(--ui-text-secondary)', fontFamily: 'inherit' }, children: unflat(j.detail) }) : null,
      jsx(Msg, { key: 'msg', msg: a.msg }),
      hintOpen && !running ? jsx(HintBox, { key: 'hint', ctx, j, explore: isExplore, onClose: () => setHintOpen(false), onDone: () => { setHintOpen(false); setNote('已照你補充的從頭重跑，辦公室「進行中」看進度'); onDone() } }) : null,
      // 下：報告、重跑；完整結果、看板是小連結（12-15 使用者：按鈕太多）
      jsxs('div', { key: 'act', style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }, children: [
        j.flow ? jsx(Act, { key: 'r', sm: true, kind: j.status === '等人決定' ? 'ghost' : unread ? 'glow' : '', busy: a.busy === 'report', disabled: !!a.busy, onClick: report, title: '開這次測試的報告', children: [jsx(Icon, { key: 'i', name: 'eye', size: 13 }), '報告'] }) : null,
        // 每條失敗自己有 Trace；沒列出失敗時才在這裡放整張單的 Trace
        j.flow && j.fail && !running && ranTests && !showItems ? jsx(Act, { key: 't', sm: true, kind: 'link', busy: a.busy === 'trace', disabled: !!a.busy, onClick: trace, title: '失敗的測試直接開 Trace Viewer：每一步的畫面、網路、錯誤', children: [jsx(Icon, { key: 'i', name: 'eye', size: 13 }), 'Trace'] }) : null,
        !elsewhere && j.flow && j.fail && !running && ranTests && !pomOnly ? jsx(Confirm, { key: 'f', sm: true, label: '重跑失敗', ask: '開單重跑失敗？', busy: a.busy === 'failed', disabled: !!a.busy, onDo: failed }) : null,
        j.flow && !running && (isExplore || (isWrite && !elsewhere)) ? jsx(Act, { key: 'h', sm: true, kind: hintOpen ? 'primary' : 'ghost', disabled: !!a.busy, onClick: () => setHintOpen(!hintOpen), title: isExplore ? '重跑前可以換模型、補充幾句話給 AI' : '重跑前可以補充幾句話給 AI（例：要先篩資料才測得出來）', children: '重跑' })
          : !elsewhere && j.flow && !running ? jsx(Confirm, { key: 'a', sm: true, kind: 'ghost', label: '重跑', ask: '從頭重跑？', busy: a.busy === 'rerun', disabled: !!a.busy, onDo: rerun }) : null,
        jsx('span', { key: 'sp', style: { flex: 1 } }),
        j.detail ? jsx('button', { key: 'm', type: 'button', style: link, onClick: () => { markSeen(); setMore(!more) }, title: '完整結果：跑了什麼、每條失敗、報告路徑', children: more ? '收起完整結果 ▴' : '完整結果 ▾' }) : null,
        jsx('button', { key: 'n', type: 'button', style: link, onClick: () => { markSeen(); ctx.os.openExternal(j.url) }, title: jobLinkTitle(j.url), children: jsx(JobLinkIcon, { url: j.url }) })
      ] })
    ] })
  }

  // 看板存的結果換行被壓成空白（12-15）：在段落開頭補回換行，完整結果才好讀
  const unflat = (t) => /\n/.test(t || '') ? t : String(t || '').replace(/\s+(?=・|跑了 \d+ 支|不是受測系統|新失敗 |已知缺陷|略過原因|報告：)/g, '\n')
  // 工單結果的一句話摘要（12-15）：「等人決定：✗ 沒跑完：…（通過 0、失敗 1…） 跑了 1 支…」→「✗ 沒跑完：…」
  const headline = (r) => String(r || '').replace(/^(等人決定|完成|失敗|退回|處理中)[：:]\s*/, '').replace(/^⚠\s*/, '').split(/（通過|（失敗|（已知|\s跑了 \d+ 支|\s測了什麼：|\s報告：|\sAI 試過的改法|；停掉前進度：|\s*⚠/)[0].replace(/\S*\/([^/\s，]+?)(?:\.(?:flow|api|ui))?\.spec\.ts/g, '「$1」').split('｜')[0].trim() // ⚠ 那段卡片另外一行顯示；檔案路徑、內部步驟在「完整結果」
  // 做完的：一行一張，點了才展開整張卡
  function DoneRow({ j, children }) {
    const [open, setOpen] = useState(false)
    const t = TONE[JOB_TONE[j.status]] || muted.color
    // 失敗有兩種：測了沒過、根本沒跑起來（程式或 AI 沒開成，跟受測系統無關）（12-29：7 張都沒跑，畫面只寫失敗）
    const never = j.status === '失敗' && !j.pass && !j.fail && /載入失敗|沒跑起來|沒開起來|開不起來|用錯 Node/.test(j.result || '')
    return jsxs('div', { style: { borderBottom: '1px solid var(--ui-stroke-tertiary)' }, children: [
      jsxs('button', { key: 'b', type: 'button', className: 'qa-opt', 'aria-expanded': open, onClick: () => setOpen(!open), style: { width: '100%', display: 'flex', gap: 10, alignItems: 'center', padding: '9px 4px', background: 'none', border: 0, textAlign: 'left', font: 'inherit', cursor: 'pointer' }, children: [
        jsx(Icon, { key: 'i', name: ({ 完成: 'check', 失敗: 'alert' })[j.status] || 'clock', size: 15, color: t }),
        jsx('span', { key: 't', style: { flex: '1 1 auto', minWidth: 0, fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: headline(j.result), children: j.title }),
        jsx('span', { key: 's', style: { fontSize: 12, color: t, whiteSpace: 'nowrap' }, children: j.status === '完成' && (j.pass || j.fail) ? `通過 ${j.pass}${j.fail ? `・失敗 ${j.fail}` : ''}` : never ? '沒跑起來' : j.status }),
        jsx('span', { key: 'd', style: { ...muted, whiteSpace: 'nowrap', minWidth: 74, textAlign: 'right' }, children: hhmm(j.updated || j.created) })
      ] }),
      open ? children : null
    ] })
  }

  // 12-30 使用者：待決策只在「待處理」做（工單頁只列、不做決定），拿掉「待決策」分類
  const JOB_CATS = [['all', '全部'], ['run', '執行中'], ['fail', '失敗'], ['done', '完成']]
  // 工單頁 → 待處理的「工單待決策」：切到待處理那頁，再叫它切到那一格
  const toDecide = () => { window.dispatchEvent(new CustomEvent('qa-todo-tab', { detail: 'j' })); goTo('todo') }
  const sameJob = (a, b) => String(a || '').replace(/-/g, '') === String(b || '').replace(/-/g, '')
  const JOB_TONE = { 完成: 'ok', 等人決定: 'warn', 失敗: 'fail', 退回: 'none', 處理中: 'info', 待接單: 'none' }

  const dur = (sec) => {
    const s = Math.max(0, Math.round(Date.now() / 1000 - sec))
    return s < 60 ? `${s} 秒` : s < 3600 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${Math.floor(s / 3600)} 小時 ${Math.floor((s % 3600) / 60)} 分`
  }
  const clock = (sec) => new Date(sec * 1000).toLocaleTimeString('zh-TW', { hour12: false })

  const Label = ({ children, hint }) => jsxs('div', { style: { fontSize: 12, color: 'var(--ui-text-secondary)', display: 'flex', gap: 6, alignItems: 'baseline' }, children: [children, hint ? jsx('span', { style: { ...muted, fontSize: 11 }, children: hint }) : null] })
  // 開單表單的選擇記在瀏覽器（11-25 使用者：切到哪個頁籤、哪一頁再回來都要跟離開時一樣）
  function usePersist(key, init) {
    const k = `qa-form:${key}`
    const [v, setV] = useState(() => { try { const x = localStorage.getItem(k); return x == null ? init : JSON.parse(x) } catch { return init } })
    const set = (x) => setV((old) => { const nv = typeof x === 'function' ? x(old) : x; try { localStorage.setItem(k, JSON.stringify(nv)) } catch { /* 只留在這次畫面 */ } return nv })
    return [v, set]
  }
  const Pill = ({ on, onClick, children, title: tip }) => jsx('button', { type: 'button', className: `qa-pill${on ? ' on' : ''}`, onClick, title: tip, children })

  // 模組＝資料夾、頁面在裡面（12-23 使用者）。清單以線上選單為準：線上有的照順序列；線上多出來的標「＋」；
  // metadata 有、線上沒有的灰掉畫刪除線標「－」，不能選。勾資料夾＝整個模組；勾裡面的頁＝只測那幾頁。single＝只能選一頁（比對文件）
  function PageTree({ mods, picked, pages, onChange, busyMods, single, skipOff }) {
    const [open, setOpen] = usePersist('tree-open', [])
    const [find, setFind] = useState('')
    const f = find.trim().toLowerCase()
    const gone = (x) => x.menu === '選單沒有'
    const names = (m) => m.pages.map((p) => p.name)
    const selOf = (m) => (picked.includes(m.module) ? names(m).filter((n) => pages.includes(n)) : [])
    // 拿掉一個模組的頁；同名的頁別的勾選模組也有（IPAM 固網／行網 儀表板）就留著
    const without = (m, list) => { const others = mods.filter((x) => x !== m && picked.includes(x.module)).flatMap(names); return list.filter((n) => !names(m).includes(n) || others.includes(n)) }
    const togMod = (m) => onChange(picked.includes(m.module) ? picked.filter((x) => x !== m.module) : [...picked, m.module], without(m, pages))
    const togPage = (m, p) => {
      const on = selOf(m).includes(p.name)
      if (single) return onChange(on ? [] : [m.module], on ? [] : [p.name])
      if (!on) return onChange(picked.includes(m.module) ? picked : [...picked, m.module], [...new Set([...pages, p.name])])
      const rest = pages.filter((n) => n !== p.name)
      // 最後一頁也拿掉＝這個模組不測了（不能變成「整個模組」）
      onChange(names(m).some((n) => rest.includes(n)) ? picked : picked.filter((x) => x !== m.module), rest)
    }
    const Box = (on, half) => jsx('span', { className: `bx${on || half ? ' on' : ''}`, children: on ? '✓' : half ? '–' : '' })
    const rows = []
    for (const m of mods) {
      const list = f && !m.module.toLowerCase().includes(f) ? m.pages.filter((p) => p.name.toLowerCase().includes(f)) : m.pages
      if (f && !list.length) continue
      const busy = busyMods.includes(m.module) && !picked.includes(m.module)
      const off = gone(m), sel = selOf(m), whole = picked.includes(m.module) && !sel.length && !single
      const isOpen = !!f || open.includes(m.module)
      const add = m.pages.filter((p) => p.menu === '新頁面').length, del = m.pages.filter(gone).length
      rows.push(jsxs('div', { className: `qa-tr${whole ? ' sel' : ''}${off ? ' gone' : m.menu === '新頁面' ? ' add' : ''}`, style: { fontWeight: 600 }, children: [
        single ? null : jsx('button', { key: 'b', type: 'button', disabled: busy || (off && !picked.includes(m.module)), 'aria-label': `選整個模組 ${m.module}`, title: busy ? '這個模組正在執行，結束才能再開' : off ? '線上選單沒有這個模組' : '測整個模組', onClick: () => togMod(m), children: Box(whole, sel.length > 0) }),
        jsxs('button', { key: 'o', type: 'button', className: 'nm', 'aria-expanded': isOpen, onClick: () => setOpen(isOpen ? open.filter((x) => x !== m.module) : [...open, m.module]), children: [`${isOpen ? '▾' : '▸'} `, m.module] }),
        jsx('span', { key: 'n', className: 'tg', style: busy ? { color: 'var(--ui-yellow)', paddingRight: 8 } : { paddingRight: 8 }, children: busy ? '執行中' : off ? '線上沒有' : [sel.length ? `已選 ${sel.length} ／ ` : whole ? '整個模組 ／ ' : '', `${m.pages.length - del} 頁`, add ? `　＋${add} 新` : '', del ? `　－${del} 線上沒有` : ''].join('') })
      ] }, m.module))
      if (isOpen) for (const p of list) {
        const on = sel.includes(p.name), g = off || gone(p), skip = skipOff && p.skip, no = busy || ((g || skip) && !on), add1 = p.menu === '新頁面'
        const tip = g ? '線上選單沒有這頁：可能拿掉、改名，或這個帳號看不到。線上又出現就會恢復' : skip ? `不探索：${p.skip}` : add1 ? `${p.url}（線上新出現、還沒探索：測之前會先探索）` : p.url
        rows.push(jsx('div', { className: `qa-tr${on ? ' sel' : g ? ' gone' : add1 ? ' add' : ''}`, title: tip, style: { paddingLeft: 26, ...(skip && !g ? { opacity: .5 } : {}) }, children: jsxs('button', { type: 'button', disabled: no, onClick: () => togPage(m, p), style: { display: 'flex', alignItems: 'center', gap: 8, width: '100%', minWidth: 0 }, children: [
          Box(on), jsx('span', { key: 's', className: 'sg', children: g ? '−' : add1 ? '+' : '' }), jsx('span', { key: 'n', className: 'nm', children: p.name }),
          jsx('span', { key: 't', className: 'tg', children: g ? '線上沒有' : skip ? (/連外/.test(p.skip) ? '要連外' : /404|沒有這頁/.test(p.skip) ? '打不開' : /範圍外/.test(p.skip) ? '範圍外' : '不探索') : add1 ? '新，還沒探索' : '' })
        ] }) }, `${m.module}|${p.url}`))
      }
    }
    return jsxs('div', { style: { display: 'grid', gap: 8 }, children: [
      jsx('input', { key: 'f', value: find, placeholder: '搜尋模組或頁面', onChange: (e) => setFind(e.target.value), style: { ...field, width: '100%', boxSizing: 'border-box' } }),
      jsx('div', { key: 't', className: 'qa-tree', children: rows.length ? rows : jsx('div', { style: { ...muted, padding: '8px 10px' }, children: '找不到' }) })
    ] })
  }

  // 頁面下拉（照 Figma 151:7945）：搜尋框＋依模組分組＋勾選；multi＝可勾多頁（11-13 使用者：選要測哪幾頁）
  function PagePicker({ groups, value, onChange, multi, placeholder, skipOff }) {
    const [open, setOpen] = useState(false)
    const [find, setFind] = useState('')
    const wrap = useRef(null)
    useEffect(() => {
      if (!open) return
      const off = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false) }
      document.addEventListener('mousedown', off)
      return () => document.removeEventListener('mousedown', off)
    }, [open])
    const has = (p) => value.includes(p)
    const toggle = (p) => { if (multi) onChange(has(p) ? value.filter((x) => x !== p) : [...value, p]); else { onChange(has(p) ? [] : [p]); setOpen(false) } }
    const f = find.trim().toLowerCase()
    const shown = groups.map((g) => ({ ...g, pages: g.pages.filter((p) => !f || p.name.toLowerCase().includes(f) || g.module.toLowerCase().includes(f)) })).filter((g) => g.pages.length)
    const text = !value.length ? placeholder : multi ? `已選 ${value.length} 頁：${value.join('、')}` : value[0]
    return jsxs('div', { ref: wrap, style: { position: 'relative' }, children: [
      jsxs('button', {
        type: 'button', onClick: () => setOpen(!open), disabled: !groups.length,
        // 底色淺一點、加邊框（11-18 使用者：下拉跟背景太像、看不出是可以點的欄位）
        style: { ...field, background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.16)', width: '100%', display: 'flex', alignItems: 'center', gap: 8, cursor: groups.length ? 'pointer' : 'default', textAlign: 'left' },
        children: [
          jsx('span', { style: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: value.length ? 'var(--ui-text-primary)' : 'var(--ui-text-secondary)' }, children: groups.length ? text : '先選模組' }),
          jsx('span', { style: { ...muted, fontSize: 10 }, children: open ? '▲' : '▼' })
        ]
      }),
      open ? jsxs('div', {
        // 往下開、貼著欄位、底色不透明（不用 backdrop-filter，霧玻璃上會留殘影）
        // 11-27 實測：浮在上面（absolute）會蓋住底部開單鈕、被外框切掉 → 改成排在欄位下面、把下面的東西往下推
        style: { position: 'relative', marginTop: 4, borderRadius: 12, overflow: 'hidden', background: 'linear-gradient(var(--ui-bg-elevated), var(--ui-bg-elevated)), #222c30', boxShadow: '0 12px 32px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.06)' },
        children: [
          jsx('div', { style: { padding: 8 }, children: jsx('input', { autoFocus: true, value: find, placeholder: '搜尋頁面或模組', onChange: (e) => setFind(e.target.value), style: { ...field, width: '100%', boxSizing: 'border-box' } }) }),
          jsxs('div', { style: { maxHeight: 260, overflow: 'auto', padding: '0 6px 6px' }, children: [
            shown.length ? null : jsx('div', { style: { ...muted, padding: '8px 10px' }, children: '找不到' }),
            ...shown.map((g) => jsxs('div', { children: [
              jsx('div', { style: { ...muted, fontSize: 11, padding: '8px 10px 3px' }, children: g.module }),
              // 探索不碰的頁（explore_exclude.txt）：照列、灰掉、滑鼠移上去看原因（11-18 使用者）
              ...g.pages.map((p) => (skipOff && p.skip) ? jsxs('button', { type: 'button', className: 'qa-opt', disabled: true, title: `不探索：${p.skip}`, style: { opacity: .45, cursor: 'not-allowed' }, children: [
                jsx('span', { style: { flex: 1 }, children: p.name }),
                jsx('span', { style: { fontSize: 10, color: 'var(--ui-text-tertiary)', whiteSpace: 'nowrap' }, children: /連外/.test(p.skip) ? '要連外' : /404|沒有這頁/.test(p.skip) ? '打不開' : /範圍外/.test(p.skip) ? '範圍外' : '不探索' })
              ] }, p.name) : jsxs('button', { type: 'button', className: `qa-opt${p.menu === '新頁面' ? ' new' : ''}`, onClick: () => toggle(p.name), title: p.menu === '新頁面' ? `${p.url}（系統選單上新偵測到、還沒探索：測之前會先探索這頁）` : p.url,
                // 選了的頁：湖青底＋左邊色條＋字變亮（11-18 使用者：選了看不出來）
                style: has(p.name) ? { background: 'rgba(111,184,196,.16)', boxShadow: 'inset 3px 0 0 #6FB8C4', color: 'var(--ui-text-primary)', fontWeight: 600 } : undefined, children: [
                jsx('span', { style: { flex: 1 }, children: p.name }),
                // 系統選單狀態（nav_order 寫）：新頁面＝整列淡湖青底（上面 className，12-17 使用者：用顏色分）；選單沒有＝系統上可能拿掉了（不開卡，又出現就自動清掉）
                p.menu === '選單沒有' ? jsx('span', { title: '系統選單上找不到這頁：可能拿掉或改名；又出現在選單上會自動清掉', style: { fontSize: 10, whiteSpace: 'nowrap', color: 'var(--ui-text-tertiary)' }, children: '選單上找不到' }) : null,
                has(p.name) ? jsx('span', { style: { color: TONE.info, fontSize: 13 }, children: '✓' }) : null
              ] }, p.name))
            ] }, g.module))
          ] }),
          jsxs('div', { style: { ...muted, fontSize: 11, padding: '7px 12px', background: 'rgba(0,0,0,.10)', display: 'flex', alignItems: 'center', gap: 8 }, children: [
            jsx('span', { key: 't', style: { flex: 1 }, children: multi ? '依模組分組；只列選了的模組，可以勾多頁' : '依模組分組' }),
            // 圖例：有新偵測到的頁才出現
            shown.some((g) => g.pages.some((p) => p.menu === '新頁面')) ? jsxs('span', { key: 'n', style: { display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }, children: [jsx('span', { style: { width: 10, height: 10, borderRadius: 3, background: 'rgba(111,184,196,.35)' } }), '新偵測到'] }) : null
          ] })
        ]
      }) : null
    ] })
  }

  // 交辦工作：開始測試（模組多選＋頁面多選）、重測功能、已更版一頁。後端 /job-open → scripts/flow/open_job.mjs（開單前先對派工規則）
  // 比對文件：跟開始測試共用模組／頁面的選擇，送 type=doccheck → 固定流程 doc_compare.mjs。「已更版」不再有按鈕（11-24 使用者）；12-15 起開跑前也不確認畫面了，頁面物件是測試走到哪、對不上才問（pom/lib/對不上.ts）
  // 篩選（11-18 使用者：畫面上選不到篩選測試）：跑 篩選.api.spec.ts，只讀 API、不開瀏覽器；只有有頁面物件的頁（catalog filter:true）
  const ASSIGN_TABS = [['test', '探索測試'], ['retest', '業務流程'], ['filter', '篩選'], ['doc', '比對文件'], ['write', '寫測試']]
  // 11-24 改版：頁籤改成類型卡，每張一句說明＋圖示
  const ASSIGN_INFO = { test: ['search', '每頁點一遍，邊做邊判定'], retest: ['branch', '跑一條流程的 API＋畫面版'], filter: ['tag', '每個篩選欄位打 API 驗'], doc: ['refresh', '重拍＋換頁面物件＋比文件'], write: ['wrench', '描述流程，交 AI 寫兩版'] }
  function AssignCard({ ctx, onOpened, bare, busyMods = [] }) {
    const cat = useQuery({ ...Q, queryKey: ['qa-map', 'catalog'], queryFn: () => ctx.rest('/catalog', REST), refetchInterval: (x) => (x.state.data?.modules ? 60_000 : 10_000) }) // 60 秒：系統選單在背景更新
    // 重讀系統選單（12-17 使用者：環境列那行字拿掉，只在「模組」旁邊放一個重讀圖示）：新模組、新頁面用顏色標在模組格子、頁面清單上
    const nav = useQuery({ ...Q, queryKey: ['qa-map', 'nav-status'], queryFn: () => ctx.rest('/nav-status', REST), refetchInterval: (x) => (x.state.data?.running ? 3_000 : 60_000) })
    const navA = useAction(ctx)
    const nv = nav.data
    const navBusy = navA.busy === 'nav' || !!nv?.running
    useEffect(() => { if (nv?.at && !nv.running) cat.refetch() }, [nv?.at, nv?.running])
    const navTip = nv?.running ? '正在重讀系統選單…' : `重讀線上選單（幾秒）${nv?.at ? `；上次 ${ago(new Date(nv.at).toISOString())}` : ''}${nv?.at && !nv.ok && nv.msg ? `：${nv.msg}` : ''}`
    // 清單是哪時候讀的；讀不到線上就講原因，並說明現在顯示的是上次的（12-23：不能一直轉、不能不講）
    const navAt = nv?.線上時間 ? ago(new Date(nv.線上時間).toISOString()) : ''
    const navLine = !nv ? null : jsx('div', { key: 'navl', style: { fontSize: 11, color: nv.ok === false && !nv.running ? 'var(--ui-yellow)' : 'var(--ui-text-tertiary)' }, children: nv.running ? '正在讀線上選單…' : nv.ok === false ? `${nv.msg || '讀不到線上選單'}。${navAt ? `下面是 ${navAt}讀到的` : '下面是 metadata 記的'}` : navAt ? `線上選單${nv.環境 ? ` ${nv.環境}` : ''}，${navAt}讀的` : '' })
    const mods = cat.data?.modules || []
    const [tab0, setTab] = usePersist('tab', 'test')
    const tab = ASSIGN_TABS.some(([k]) => k === tab0) ? tab0 : 'test' // 舊版存的「update」（已更版，11-24 拿掉）退回探索測試
    const [picked, setPicked] = usePersist('picked', [])
    const [pages, setPages] = usePersist('pages', [])
    const [rmod, setRmod] = usePersist('rmod', '')
    const [feature, setFeature] = usePersist('feature', '')
    const [ffind, setFfind] = usePersist('ffind', '')
    const [fpage, setFpage] = usePersist('fpage', '') // 業務流程依頁面分（11-18 使用者）：''＝全部、'其他'＝測試檔頭沒寫頁面的
    const [rkind, setRkind] = usePersist('rkind', '') // ''＝API＋畫面都跑、api、flow（11-17 使用者）
    const [headed, setHeaded] = usePersist('headed', false)
    // D5（12-01）：Hermes 在沒有螢幕的伺服器上（外掛 QA_OPEN_MODE=web）不能開瀏覽器視窗 → 藏起「看畫面」，開單端也會忽略
    const noScreen = !!cat.data?.headless
    // 寫測試（11-20 使用者）：辦公室開單，Hermes 固定流程 write_test.mjs 叫 AI 寫
    // 寫測試選的模組記住（11-25 使用者：切到比對文件再回來，模組跳回第一個、對話像不見了）
    const [wmod, setWmod] = usePersist('wmod', '')
    const [wflow, setWflow] = useState('')
    const [wpages, setWpages] = usePersist('wpages', [])
    // 寫新的／改既有的（11-25 使用者：AI 寫錯的測試要能在這裡改）
    const [wmode, setWmode] = usePersist('wmode', 'new')
    const [wedit, setWedit] = usePersist('wedit', '')
    const [wneed, setWneed] = useState('')
    const [wexp, setWexp] = useState('')
    const [wsent, setWsent] = useState(0) // 寫測試開單成功次數：對話元件看到它變才清空 // 預期結果（11-25 使用者：送出前先把需求確認完，不要只寫 TEST 就開單）
    const a = useAction(ctx)
    // 「✓ 已開單」要撐過面板重建（12-18 #28：不到 10 秒就不見、選擇也被清掉）：存在 usePersist，
    // 只有真的換分頁才清（以前 [tab] 的 effect 在每次重建時也會跑一次）
    const [ok, setOk] = usePersist('opened-ok', '')
    const prevTab = useRef(tab)
    useEffect(() => { if (prevTab.current === tab) return; prevTab.current = tab; setOk(''); a.setMsg(null); setPicked([]); setPages([]) }, [tab])
    // 開始選下一張的模組就收掉「已開單」（使用者已經往下做了）
    useEffect(() => { if (picked.length && ok) setOk('') }, [picked.length])

    const byName = (n) => mods.find((m) => m.module === n)
    const isFilter = tab === 'filter'
    // 篩選版本（11-18 使用者：篩選也要有畫面版）：''＝API＋畫面、api、flow
    const [fver, setFver] = usePersist('fver', '')
    const modList = isFilter ? mods.filter((m) => m.pages.some((p) => p.filter)) : mods
    const plan = picked.map((n) => {
      const mine = (byName(n)?.pages || []).filter((p) => pages.includes(p.name)).map((p) => p.name)
      return { module: n, pages: mine, how: mine.length ? '探索這幾頁' : '探索整個模組的全部頁（不跑業務流程）' }
    })
    const retestMods = mods.filter((m) => m.retest)
    const rm = byName(rmod) || retestMods[0]
    // 業務流程清單（測試檔頭，flows.mjs）：只顯示名稱；kinds＝有哪幾版
    const flowList = rm?.flows || []
    // 頁面清單照導覽列順序（catalog pages 已排好），只列有流程的頁；沒對到頁的流程歸「其他」
    const flowPages = (rm?.pages || []).map((p) => p.name).filter((n) => flowList.some((x) => (x.pages || []).includes(n)))
    const hasOther = flowList.some((x) => !(x.pages || []).length)
    const onPage = (x) => !fpage || (fpage === '其他' ? !(x.pages || []).length : (x.pages || []).includes(fpage))
    const feats = flowList.filter((x) => (!ffind.trim() || x.name.includes(ffind.trim())) && onPage(x))
    const kindsOf = (name) => { if (name === '全部') return ['api', 'flow']; const x = flowList.find((y) => y.name === name); return x ? [x.api.length && 'api', x.flow.length && 'flow'].filter(Boolean) : [] }
    // 引導：篩到只剩一條能跑的流程就自動選；選了的流程被篩掉就不算選
    const fitFeats = feats.filter((x) => !rkind || kindsOf(x.name).includes(rkind))
    const sel = feature === '全部' ? '全部' : feature && fitFeats.some((x) => x.name === feature) ? feature : fitFeats.length === 1 ? fitFeats[0].name : ''
    const wm = byName(wmod) || mods[0] // 寫測試：所有模組都能選（測試資料夾還沒有的，第一次寫時 Claude 建）
    const wtodo = wm?.todo || []
    // 這個模組已有測試的流程（11-25 使用者：選流程就好，API 版／畫面版改哪支 AI 判斷）→ 值＝這條流程的測試檔「a|b」
    const wflows = (wm?.flows || []).map((f) => ({ label: `${f.code ? f.code + ' ' : ''}${f.name}`, key: [...new Set([...(f.api || []), ...(f.flow || [])])].join('|'), api: (f.api || []).length, ui: (f.flow || []).length })).filter((f) => f.key)
    const editing = wmode === 'edit'
    const wed = editing && wflows.some((f) => f.key === wedit) ? wedit : ''

    // 11-27 實測：按下後表單清空、只看到「處理中…」10～15 秒，提示 4 秒就消失 → 寫出開了哪幾張、留 20 秒
    const done = (r) => {
      const list = r.jobs || [r]
      const names = list.map((j) => j.title).filter(Boolean)
      setOk(`已開單：${names.length ? names.join('、') : `${list.length} 張工單`}；到「工單」頁看進度`)
      onOpened && onOpened(list)
    }
    // 開單前提示（11-17 使用者）：會排隊、會灌種子時先跳框說清楚
    const [ask, setAsk] = useState(null)
    const warnings = () => {
      const w = []
      const rounds = tab === 'test' ? plan.filter((p) => !p.pages.length) : []
      // 11-17 起種子分模組：一張單一個模組＝跟別的模組同時跑（只有開頭補 QA 帳號／代碼表那幾秒要等）
      if (rounds.length > 1) w.push(`一次選 ${rounds.length} 個模組會開 ${rounds.length} 張單，各自拿模組的鎖，可以同時跑；只有開頭補共用的 QA 帳號、代碼表那幾秒會輪流。`)
      if (rounds.length && busyMods.length) w.push(`現在 ${[...new Set(busyMods)].join('、')} 正在跑，${rounds.map((p) => p.module).join('、')} 會跟它同時跑（不同模組不互相干擾）。`)
      // 寫測試：送出前一定先看一次 AI 會照什麼寫（11-25 使用者）
      if (tab === 'write' && editing) w.push('送出前確認，AI 只改這條流程的測試（改 API 版還是畫面版它判斷）：', `流程：${wflows.find((f) => f.key === wed)?.label || wed}`, `要改什麼：${wneed.trim()}`, `改完的預期結果：${wexp.trim()}`, ...((chatOf(chatKey(wm.module, wed)).imgs || []).length ? [`附圖 ${chatOf(chatKey(wm.module, wed)).imgs.length} 張（也會放進工單）`] : []))
      else if (tab === 'write') w.push('送出前確認，AI 會照這份寫 API＋畫面版：', `模組：${wm.module}${wpages.length ? ` › ${wpages.join('、')}` : '（沒選頁面）'}`, `要測什麼：${wneed.trim()}`, `預期結果：${wexp.trim()}`, ...(wpages.length ? [] : ['沒選頁面：AI 會自己從描述找頁，找不到會在工單上問你。']))
      if (tab === 'test' && picked.filter((m) => m.startsWith('IPAM')).length > 1) w.push('IPAM 固網和行網不能同時寫，會一個接一個跑。')
      return w
    }
    // 開跑前檢查（12-11 使用者：種子、帳密、受測系統連不連得上，在按「開始」那一刻才講）：
    // 擋住的（連不上、登入失敗）不開單；種子要補這類跑的時候會自動處理的，併進確認框先講一聲。檢查本身沒做成不擋開單。
    const [checking, setChecking] = useState(false)
    const [blocked, setBlocked] = useState(false)
    // 要用 AI 的單（比對文件、寫測試）：最近一次叫 AI 失敗就先講（12-17 #20），不擋開單（AI 可能已經好了）
    const aiNote = (ai) => !usesAIOf(tab) || !ai || ai.ok ? [] : [`最近一次叫 AI 沒回答（${new Date(ai.at).toLocaleString('zh-TW', { hour12: false })}）。這種測試要用 AI，現在開單多半會失敗；先按最上面的「檢查」看。`, { small: ai.why }]
    const usesAIOf = (t) => t === 'doc' || t === 'write'
    const [aiModel, setAiModel] = useState('')
    const trySubmit = async () => {
      const w = warnings()
      if (tab !== 'test' && tab !== 'filter' && tab !== 'retest' && !usesAIOf(tab)) { if (w.length) setAsk(w); else submit(); return }
      setChecking(true)
      let r
      try { r = await ctx.rest(`/ready?${qs({ modules: tab === 'retest' ? rm?.module : picked.join('|') })}`, REST) } catch (e) { r = { error: String(e.message || e) } }
      setChecking(false)
      const bad = r?.blockers || []
      setBlocked(bad.length > 0)
      // 有 blockers 先講原因（12-15 實測：plugin_api 遇到 ok:false 會補 error「失敗」，以前先看 error，真正的原因被蓋掉）
      const lines = bad.length ? bad.flatMap((b) => [b.what, `→ ${b.fix}`, ...(b.detail ? [{ small: b.detail }] : [])])
        : r?.error ? [`開跑前檢查沒做成（${r.error}），不擋開單。`, ...w]
        : [...(r?.notes || []), ...aiNote(r?.ai), ...w]
      if (lines.length) setAsk(lines); else submit()
    }
    const submit = () => {
      setAsk(null)
      if (tab === 'filter') return a.run('go', `/job-open?${qs({ type: 'filter', modules: picked.join('|'), pages: pages.join('|'), kind: fver, headed: headed && fver !== 'api' })}`, (r) => { done(r); setPages([]); setPicked([]) })
      if (tab === 'doc') return a.run('go', `/job-open?${qs({ type: 'doccheck', modules: picked.join('|'), pages: pages.join('|') })}`, (r) => { done(r); setPages([]); setPicked([]) })
      if (tab === 'test') return a.run('go', `/job-open?${qs({ type: 'test', modules: picked.join('|'), pages: pages.join('|'), model: aiModel })}`, (r) => { done(r); setPages([]); setPicked([]) })
      if (tab === 'retest') return a.run('go', `/job-open?${qs({ type: 'retest', module: rm.module, flow: sel, kind: rkind, headed: headed && rkind !== 'api' })}`, (r) => { done(r); setFeature('') })
      if (tab === 'write') {
        const wk = chatKey(wm.module, editing ? wed : '')
        return a.run('go', `/job-open?${qs({ type: 'write', module: wm.module, flow: '', edit: editing ? wed : '', imgs: (chatOf(wk).imgs || []).map((x) => x.id).join('|'), need: [!editing && wpages.length ? `經過的頁面：${wpages.join('、')}` : '', wneed.trim(), `預期結果：${wexp.trim()}`].filter(Boolean).join(String.fromCharCode(10)) })}`, (r) => { done(r); if (r.shotErr) setOk(`已開單，但圖沒放進工單：${r.shotErr}`); setWpages([]); setWneed(''); setWexp(''); setWsent((n) => n + 1) })
      }
    }
    const can = tab === 'doc' ? picked.length === 1 && pages.length === 1 : (tab === 'test' || tab === 'filter') ? picked.length : tab === 'retest' ? rm && sel : tab === 'write' ? wm && (!editing || wed) && wneed.trim().length >= 6 && wexp.trim().length >= 4 : false
    const why = can ? '' : tab === 'doc' ? (picked.length !== 1 ? '比對文件一次只選一個模組' : '比對文件一次只比一頁：選一頁') : (tab === 'test' || tab === 'filter') ? '先選至少一個模組' : tab === 'write' ? (editing && !wed ? '先選要改的流程' : wneed.trim().length < 6 ? '寫「要測什麼」：誰在哪頁做什麼' : '寫「預期結果」：做完要在哪頁看到什麼') : tab === 'retest' ? (!rm ? '先選模組' : fitFeats.length ? '先點上面「流程」裡的一條' : '這個篩選條件下沒有流程') : ''
    const goLabel = tab === 'filter' ? (picked.length > 1 ? `開始篩選測試（${picked.length} 張工單）` : '開始篩選測試') : tab === 'doc' ? '開始比對' : tab === 'test' ? (picked.length > 1 ? `開始測試（${picked.length} 張工單）` : '開始測試') : tab === 'write' ? '開單' : rkind === 'api' ? '跑 API 版' : rkind === 'flow' ? '跑畫面版' : '跑 API＋畫面版'

    const body = !cat.data ? jsx(Loading, {})
      : cat.data.error ? jsx('div', { style: muted, children: cat.data.pending ? '選單還在讀，稍後自動更新' : cat.data.error })
        : (tab === 'test' || tab === 'doc' || tab === 'filter') ? [
          bare ? null : jsx(Label, { key: 'l1', hint: tab === 'doc' ? '一次只比一頁' : '勾資料夾＝整個模組；點開可以只勾幾頁', children: '模組與頁面' }),
          navLine,
          jsx(PageTree, { key: 'm', mods: isFilter ? modList.map((m) => ({ ...m, pages: m.pages.filter((p) => p.filter) })) : modList, picked, pages, onChange: (m, p) => { setPicked(m); setPages(p) }, busyMods, single: tab === 'doc', skipOff: tab === 'test' }),
          tab === 'doc' ? null : jsx('div', { key: 'mall', style: { display: 'flex', gap: 6 }, children: [
            jsx(Act, { key: 'a', sm: true, onClick: () => { setPicked(modList.filter((m) => !busyMods.includes(m.module) && m.menu !== '選單沒有').map((m) => m.module)); setPages([]) }, children: '全選' }),
            jsx(Act, { key: 'c', sm: true, kind: 'ghost', disabled: !picked.length, onClick: () => { setPicked([]); setPages([]) }, children: '清除' })
          ] }),
          plan.length && !bare ? jsx('div', { key: 'plan', style: { ...slot, padding: '8px 10px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3 }, children: plan.map((p) => jsxs('div', { style: { fontSize: 12, display: 'flex', gap: 6 }, children: [
            jsx('span', { style: { color: 'var(--ui-text-primary)', whiteSpace: 'nowrap' }, children: p.module }),
            jsx('span', { style: { flex: 1, minWidth: 0, color: 'var(--ui-text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: p.pages.join('、'), children: p.pages.length ? `${p.pages.length} 頁：${p.pages.join('、')}` : tab === 'doc' ? '還沒選頁' : '整個模組' }),
            jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, children: tab === 'doc' ? '→ AI 看文件圖文 vs 現在畫面' : tab === 'filter' ? '→ 每個篩選欄位打 API 驗' : `→ ${p.how}` })
          ] }, p.module)) }) : null,
          tab === 'test' ? jsx(ModelPick, { key: 'aim', ctx, value: aiModel, onChange: setAiModel }) : null,
          tab === 'filter' ? jsx('div', { key: 'fv', style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }, children: [
            ...[['', 'API＋畫面'], ['api', '只跑 API'], ['flow', '只跑畫面版']].map(([k, label]) => jsx(Pill, { key: k || 'both', on: fver === k, onClick: () => setFver(k), children: label })),
            noScreen ? null : jsxs('label', { key: 'hd', style: { display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, marginLeft: 8, color: fver === 'api' ? 'var(--ui-text-tertiary)' : 'var(--ui-text-secondary)', cursor: fver === 'api' ? 'default' : 'pointer' }, title: fver === 'api' ? 'API 版沒有畫面' : '在這台電腦開瀏覽器視窗跑畫面版，看得到每一步', children: [
              jsx('input', { type: 'checkbox', checked: headed && fver !== 'api', disabled: fver === 'api', onChange: (e) => setHeaded(e.target.checked) }), '看畫面（開瀏覽器）'
            ] })
          ] }) : null,
          tab === 'filter' ? jsx('span', { key: 'fh', style: { ...muted, fontSize: 11, cursor: 'help', justifySelf: 'start' }, children: 'ⓘ 篩選怎麼測（滑鼠移上來看）', title: '只讀、不開瀏覽器、不用 AI：每頁的每個分頁 × 每個篩選欄位，從當下資料挑一個真的存在的值去篩，檢查筆數變少（或一樣）、第一頁每一筆都符合。只列有頁面物件的頁；沒列到的頁要先有頁面物件。' }) : null,
        ]
          : tab === 'retest' ? [
            jsx(Label, { key: 'l1', hint: '只有寫好測試的模組', children: '模組' }),
            jsx('div', { key: 'm', style: { display: 'flex', flexWrap: 'wrap', gap: 6 }, children: retestMods.filter((m) => (m.flows || []).length).map((m) => jsx(Pill, { key: m.module, on: rm?.module === m.module, onClick: () => { setRmod(m.module); setFeature(''); setFpage('') }, children: m.module })) }),
            flowPages.length ? jsx(Label, { key: 'lp', hint: '一條流程可能跨好幾頁，每頁都會列', children: '頁面' }) : null,
            flowPages.length ? jsx('div', { key: 'pg', style: { display: 'flex', flexWrap: 'wrap', gap: 5 }, children: ['', ...flowPages, ...(hasOther ? ['其他'] : [])].map((n) => jsx('button', { key: n || '*', type: 'button', className: `qa-pill${fpage === n ? ' on' : ''}`, style: { padding: '2px 10px', fontSize: 12 }, onClick: () => setFpage(fpage === n ? '' : n), children: n ? `${n} ${flowList.filter((x) => (n === '其他' ? !(x.pages || []).length : (x.pages || []).includes(n))).length}` : '全部' })) }) : null,
            jsx(Label, { key: 'l2', hint: sel === '全部' ? `已選全部 ${flowList.length} 條` : sel ? `${feats.length}／${flowList.length} 條・已選 1 條` : `${feats.length}／${flowList.length} 條・點一條才能跑`, children: '流程' }),
            jsx('input', { key: 'f', value: ffind, placeholder: '篩選流程（例：配發）', onChange: (e) => setFfind(e.target.value), style: field }),
            jsx('div', { key: 'fs', style: { display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 200, overflow: 'auto', padding: 2 }, children: [
              // 全部（11-25 使用者）：整個模組的業務流程一次跑，一張單
              jsx(Pill, { key: '*all', on: sel === '全部', onClick: () => setFeature(sel === '全部' ? '' : '全部'), title: `這個模組全部 ${flowList.length} 條流程一次跑（一張工單）`, children: `全部 ${flowList.length} 條` }),
              ...feats.map((x) => {
              const ks = kindsOf(x.name)
              const fits = !rkind || ks.includes(rkind)
              return jsx(Pill, { key: x.name, on: sel === x.name, onClick: () => fits && setFeature(sel === x.name ? '' : x.name), children: [x.name, jsx('span', { key: 't', style: { marginLeft: 6, fontSize: 10, opacity: fits ? .75 : .4 }, children: ks.map((k) => ({ api: 'API', flow: '畫面' })[k]).join('・') })] })
            })] }),
            jsx(Label, { key: 'l3', children: '版本' }),
            jsx('div', { key: 'k', style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }, children: [
              ...[['', 'API＋畫面'], ['api', '只跑 API'], ['flow', '只跑畫面版']].map(([k, label]) => jsx(Pill, { key: k || 'both', on: rkind === k, onClick: () => { setRkind(k); if (feature && k && !kindsOf(feature).includes(k)) setFeature('') }, children: label })),
              noScreen ? null : jsxs('label', { key: 'hd', style: { display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, marginLeft: 8, color: rkind === 'api' ? 'var(--ui-text-tertiary)' : 'var(--ui-text-secondary)', cursor: rkind === 'api' ? 'default' : 'pointer' }, title: rkind === 'api' ? 'API 版沒有畫面' : '在這台電腦開瀏覽器視窗跑，看得到每一步', children: [
                jsx('input', { type: 'checkbox', checked: headed && rkind !== 'api', disabled: rkind === 'api', onChange: (e) => setHeaded(e.target.checked) }), '看畫面（開瀏覽器）'
              ] })
            ] }),
            jsx('div', { key: 'h', style: { ...muted, fontSize: 11 }, children: '流程後面標的是有哪幾版測試（來自業務流程規格）。開單後馬上跑，結果寫在工單（Hermes 看板 qa）。' })
          ] : tab === 'write' ? [
            jsx(Label, { key: 'l1', children: '模組' }),
            jsx('div', { key: 'm', style: { display: 'flex', flexWrap: 'wrap', gap: 6 }, children: mods.map((m) => jsx(Pill, { key: m.module, on: wm?.module === m.module, title: chatOf(m.module).log.length ? '這個模組有還沒開單的對話' : undefined, onClick: () => { setWmod(m.module); setWpages([]) }, children: chatOf(m.module).log.length ? [m.module, jsx('span', { key: 'd', style: { display: 'inline-block', width: 7, height: 7, borderRadius: 9, marginLeft: 6, background: 'var(--ui-blue)', verticalAlign: 'middle' } })] : m.module })) }),
            jsx(Label, { key: 'lm', children: '要做什麼' }),
            jsx('div', { key: 'mode', style: { display: 'flex', gap: 6 }, children: [['new', '寫新的'], ['edit', '改既有的']].map(([k, label]) => jsx(Pill, { key: k, on: wmode === k, onClick: () => { setWmode(k) }, children: label })) }),
            ...(editing ? [
              jsx(Label, { key: 'le', hint: '選流程就好，API 版／畫面版要改哪支 AI 會判斷', children: '要改的流程' }),
              // 11-25 截圖：原生下拉在深色主題是淺底淺字看不到 → 清單，每條流程一列、整列點
              wflows.length
                ? jsx('div', { key: 'ed', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2, maxHeight: 260, overflow: 'auto', padding: 6, borderRadius: 10, background: 'rgba(0,0,0,.18)' }, children: wflows.map((f) =>
                  jsxs('button', { key: f.key, type: 'button', title: f.key.split('|').join('\n'), onClick: () => { setWedit(f.key) }, style: { display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', background: wed === f.key ? 'rgba(111,184,196,.18)' : 'transparent', boxShadow: wed === f.key ? 'inset 3px 0 0 var(--ui-blue)' : 'none' }, children: [
                    jsx('span', { key: 'n', style: { flex: 1, minWidth: 0, fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: f.label }),
                    jsx('span', { key: 'k', style: { fontSize: 11, color: 'var(--ui-text-tertiary)', whiteSpace: 'nowrap' }, children: [f.api ? 'API' : '', f.ui ? '畫面' : ''].filter(Boolean).join('＋') })
                  ] })) })
                : jsx('div', { key: 'ed', style: { ...muted, fontSize: 12 }, children: '這個模組還沒有測試' })
            ] : [
              jsx(Label, { key: 'l2', children: '頁面（選填）' }),
              jsx(PagePicker, { key: 'p', groups: wm ? [{ module: wm.module, pages: wm.pages || [] }] : [], value: wpages, onChange: (v) => { setWpages(v) }, multi: true, placeholder: '流程會經過的頁，可複選' })
            ]),
            jsx(Label, { key: 'l3', hint: editing ? '說哪裡錯、應該怎樣，可以貼圖' : '跟 AI 講要測什麼，它會照規格追問到需求清楚；可以貼圖', children: '需求對話' }),
            editing && !wed ? jsx('div', { key: 'chat', style: { ...muted, fontSize: 12 }, children: '先選要改的流程' }) : jsx(WriteChat, { key: 'chat', ctx, module: wm?.module || '', pages: editing ? [] : wpages, edit: wed, onNeed: (n) => { setWneed(n ? n.要測什麼 : ''); setWexp(n ? n.預期結果 : ''); if (n && !wpages.length && n.頁面.length) setWpages(n.頁面) }, onOpen: submit, opening: a.busy === 'go', sent: wsent }),
            ok ? jsx('div', { key: 'wok', style: { fontSize: 12, color: TONE.ok }, children: `✓ ${ok}` }) : null,
            jsx(Msg, { key: 'wmsg', msg: a.msg }),
            jsx('div', { key: 'h', style: { ...muted, fontSize: 11 }, children: editing ? '開單後 AI（Claude）判斷要改 API 版還是畫面版、只改這條流程的測試，上 .89 跑；綠了 commit 進 repo（由人推上 GitHub）。AI 判斷是規格寫錯會在工單上問你。' : '開單後 AI（Claude）照業務流程規格寫 API＋畫面版、上 .89 跑；兩版都綠 commit 進 repo（由人推上 GitHub）。預期結果查不到會在工單上問你。' })
          ] : null

    // 主頁（bare）：左＝① 測試類型 ② 設定；右＝預計建立＋開始鈕（Figma 563:14903）
    if (bare) {
      const multi = tab === 'test' || tab === 'doc' || tab === 'filter'
      const nJobs = tab === 'doc' ? (can ? 1 : 0) : multi ? picked.length : can ? 1 : 0
      const stepCard = (key, kids) => jsx('div', { key, style: { padding: '18px 20px', borderRadius: 16, background: CARD_BG, boxShadow: '0 6px 18px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.06)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }, children: kids })
      // 11-25 使用者：右側「預計建立」下面空一大塊 → 改成滿寬、底部固定的開單列
      const chip = { padding: '3px 10px', borderRadius: 8, background: 'rgba(255,255,255,.07)', fontSize: 12, color: 'var(--ui-text-primary)', whiteSpace: 'nowrap' }
      return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }, children: [
          stepCard('s1', [
            jsx(StepHead, { key: 'h', n: 1, text: '測試類型' }),
            jsx('div', { key: 't', style: { display: 'flex', gap: 10, flexWrap: 'wrap' }, children: ASSIGN_TABS.map(([k, label]) => jsxs('button', { key: k, type: 'button', className: `qa-type${tab === k ? ' on' : ''}`, title: ASSIGN_INFO[k][1], onClick: () => setTab(k), children: [
              jsx(Icon, { name: ASSIGN_INFO[k][0], size: 18, color: tab === k ? '#20292C' : ACC }),
              jsx('span', { style: { fontSize: 13, fontWeight: 700 }, children: label })
            ] })) })
          ]),
          stepCard('s2', [multi ? jsxs('div', { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 6 }, children: [
            jsx(StepHead, { key: 's', n: 2, text: '模組與頁面' }),
            jsx(Act, { key: 'r', sm: true, kind: 'ghost', busy: navBusy, disabled: navBusy, onClick: () => navA.run('nav', '/nav-refresh', () => nav.refetch()), title: navTip, children: jsx(Icon, { name: 'refresh', size: 13 }) })
          ] }) : jsx(StepHead, { key: 'h', n: 2, text: '設定' }), ...[].concat(body)]),
        // 寫測試在對話裡開單（11-25 使用者）→ 不顯示開單列
        tab === 'write' ? null : jsxs('div', { key: 'bar', style: { position: 'sticky', bottom: 12, zIndex: 5, padding: '12px 16px', borderRadius: 16, background: CARD_BG, boxShadow: '0 8px 24px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.06)', display: 'grid', gap: 8 }, children: [
          jsxs('div', { key: 'row', style: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }, children: [
            jsxs('div', { key: 'n', style: { display: 'flex', alignItems: 'baseline', gap: 6, whiteSpace: 'nowrap' }, children: [jsx('span', { key: 'v', style: { fontSize: 26, fontWeight: 700, color: 'var(--ui-text-primary)' }, children: nJobs }), jsx('span', { key: 'u', style: { ...muted, fontSize: 12 }, children: '張工單' })] }),
            jsxs('div', { key: 'c', style: { flex: 1, minWidth: 0, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }, children: [
              ...(multi ? plan : []).map((p) => jsx('span', { key: p.module, style: chip, title: p.pages.join('、'), children: `${p.module}・${p.pages.length ? `${p.pages.length} 頁` : tab === 'doc' ? '還沒選頁' : '整個模組'}` })), // 比對文件沒有「整個模組」（一次只比一頁，11-27）
              ...(multi && tab === 'test' && picked.filter((m) => m.startsWith('IPAM')).length > 1 ? [jsx('span', { key: 'ipam', style: { ...chip, color: 'var(--ui-yellow)', background: 'rgba(242,200,121,.10)' }, children: 'IPAM 固網、行網依序執行' })] : []),
              a.busy === 'go' ? jsx('span', { key: 'busy', className: 'qa-live', style: { fontSize: 12, color: TONE.info }, children: '正在開工單，開好會寫在這裡' })
                : ok ? jsx('span', { key: 'ok', style: { fontSize: 12, color: TONE.ok }, children: `✓ ${ok}` }) : !why ? null : jsx('span', { key: 'why', style: { ...muted, fontSize: 12 }, children: why }),
              jsx(Msg, { key: 'e', msg: a.msg })
            ] }),
            jsx('button', { key: 'go', type: 'button', className: 'qa-go', style: { width: 'auto', minWidth: 160, padding: '12px 28px' }, disabled: !can || a.busy === 'go' || checking, title: why || '開工單並開始；建立後到「工單」頁看進度', onClick: trySubmit, children: a.busy === 'go' ? '開單中…' : checking ? '檢查環境中…' : goLabel })
          ] }),
          ask ? jsx(AskBox, { key: 'ask', lines: ask, blocked, okLabel: busyMods.length ? '確定，排隊開單' : '確定開單', onOk: submit, onCancel: () => setAsk(null) }) : null
        ] })
      ] })
    }
    return jsxs('div', { style: { ...box, display: 'flex', flexDirection: 'column', gap: 10 }, children: [
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 4 }, children: [
        bare ? null : jsx('span', { style: { ...title, marginRight: 8 }, children: '交辦工作' }),
        ...ASSIGN_TABS.map(([k, label]) => jsx('button', { key: k, type: 'button', className: `qa-tab${tab === k ? ' on' : ''}`, onClick: () => setTab(k), children: label }))
      ] }),
      ...[].concat(body),
      ok ? jsx('div', { key: 'next', style: { fontSize: 12, color: TONE.ok }, children: `✓ ${ok}` }) : null,
      ask ? jsx(AskBox, { key: 'ask', lines: ask, blocked, okLabel: busyMods.length ? '確定，排隊開單' : '確定開單', onOk: submit, onCancel: () => setAsk(null) }) : null,
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }, children: [
        jsx('div', { style: { flex: 1, minWidth: 0 }, children: [
          jsx(Msg, { key: 'e', msg: a.msg }),
          !ok && why && tab !== 'write' ? jsx('div', { key: 'why', style: { ...muted, fontSize: 11 }, children: `還不能按：${why}` }) : null
        ] }),
        jsx(Act, { kind: 'primary', busy: a.busy === 'go', disabled: !can, onClick: trySubmit, title: why || '開工單並開始', children: goLabel })
      ] })
    ] })
  }

  // 進行中：Notion 處理中的工單——目前步驟、花了多久、停掉（固定流程）、看 log、開 Notion
  // blocked：開了單也一定失敗（連不上、帳密錯），只留一個「知道了」，不給確定開單（12-11 開跑前檢查）
  function AskBox({ lines, onOk, onCancel, okLabel = '確定開單', title: head = '開單前確認', blocked = false }) {
    useEffect(() => { const esc = (e) => { if (e.key === 'Escape') onCancel() }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc) }, [])
    return jsx('div', { onClick: onCancel, style: { position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }, children: jsxs('div', {
      onClick: (e) => e.stopPropagation(), role: 'dialog',
      style: { ...box, width: 'min(440px, 100%)', padding: '18px 20px', display: 'grid', gap: 12, background: 'color-mix(in srgb, var(--ui-text-primary) 8%, var(--ui-bg-elevated))', boxShadow: '0 20px 50px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.08)' },
      children: [
        jsx('div', { style: { ...title, fontSize: 15 }, children: blocked ? '現在還不能開始' : head }),
        ...lines.map((t, i) => typeof t === 'object' && t?.small ? jsx('div', { style: { fontSize: 11, lineHeight: 1.5, color: 'var(--ui-text-tertiary)', userSelect: 'text', wordBreak: 'break-word' }, children: t.small }, i) : jsx('div', { style: { fontSize: 13, lineHeight: 1.6, color: 'var(--ui-text-primary)' }, children: t }, i)),
        jsxs('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }, children: [
          jsx(Act, { kind: blocked ? 'primary' : 'ghost', onClick: onCancel, children: blocked ? '知道了' : '取消' }),
          blocked ? null : jsx(Act, { kind: 'primary', onClick: onOk, children: okLabel })
        ] })
      ]
    }) })
  }
  // 剛開出去的單（還沒進「進行中」）：結束了＝最近工單那列（看報告、只重跑失敗的、重跑、詳細）＋等人決定時「去處理」；等接單＝可以停掉
  function NewJobRow({ ctx, p, onDone, queue }) {
    const a = useAction(ctx)
    const [note, setNote] = useState('')
    if (p.j) return jsxs('div', { style: { display: 'grid', gap: 4 }, children: [
      jsx(ResultRow, { ctx, j: p.j, onDone }),
      p.j.status === '等人決定' ? jsx('div', { style: { display: 'flex', justifyContent: 'flex-end' }, children: jsx(Act, { sm: true, onClick: () => flashTo('todo'), children: '去處理（要你處理）' }) }) : null
    ] })
    // 看板模式（D49）：工單在 Hermes 看板 qa，連結切到看板頁（openExternal 認得 hermes://kanban/）
    const kb = queue === 'kanban'
    const url = p.id ? (kb ? 'hermes://kanban/qa' : `https://app.notion.com/p/${String(p.id).replace(/-/g, '')}`) : ''
    return jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, background: 'rgba(127,127,127,.07)', fontSize: 13, flexWrap: 'wrap' }, children: [
      jsx('span', { className: 'qa-live', style: { width: 7, height: 7, borderRadius: 9, flex: '0 0 auto', background: TONE.info } }),
      jsx('span', { style: { flex: '1 1 200px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: p.title }),
      jsx('span', { style: muted, children: note || '已開始，讀取進度中…' }),
      actions([
        p.id ? jsx(Confirm, { key: 's', sm: true, label: '停掉', ask: '確定停掉？', busy: a.busy === 'stop', disabled: !!a.busy, onDo: () => a.run('stop', `/flow-stop?id=${p.id}`, (r) => { setNote(r.message || '已停掉'); onDone() }) }) : null,
        url ? jsx(Act, { key: 'n', sm: true, kind: 'ghost', onClick: () => ctx.os.openExternal(url), title: kb ? '在 Hermes 看板（qa）看這張工單' : '在 Notion 開這張工單', children: kb ? '看板 ↗' : jsx(NotionIcon, {}) }) : null
      ]),
      jsx(Msg, { msg: a.msg })
    ] })
  }
  // 工單種類只看標題開頭（open_job 開單時就寫好：「篩選：」「業務流程：」…），執行中卡片和工單頁篩選都用這一個（12-18 #31：
  // 以前執行中卡片從進度猜，篩選單的規則也是「指定測試路徑」，被猜成業務流程）
  const KIND_NAME = { 測試: '探索即測試', 探索: '探索', 已更版: '更版比對' }
  const kindOf = (j) => { const t = String(j?.title || ''); const p = (t.match(/^([^：:]{1,8})[：:]/) || [])[1] || (/^重測/.test(t) ? '功能重測' : ''); return KIND_NAME[p] || p || '其他' }
  // 即時畫面（12-08 使用者）：每 0.25 秒跟 plugin_api /live-frame 拿最新一幀，換了才更新（沒換回 204）。
  // 不用串流：qa 不是 gateway 的主 profile，外掛一問一答整包回傳，串流送不出去。網址帶目前的 profile（外掛裝在 qa profile）
  function LiveFrame({ job }) {
    const [src, setSrc] = useState('')
    useEffect(() => {
      let stop = false, since = '', url = ''
      const profile = new URLSearchParams(location.search).get('profile') || ''
      const loop = async () => {
        while (!stop) {
          try {
            const r = await fetch(`/api/plugins/qa-map/live-frame?${qs({ job, profile, since })}`, { credentials: 'same-origin', cache: 'no-store' })
            if (r.status === 200 && (r.headers.get('content-type') || '').startsWith('image/')) {
              since = r.headers.get('X-Frame-At') || ''
              const next = URL.createObjectURL(await r.blob())
              if (!stop) { setSrc(next); if (url) URL.revokeObjectURL(url); url = next } else URL.revokeObjectURL(next)
            }
          } catch { /* 斷線就下一輪再試 */ }
          await new Promise((ok) => setTimeout(ok, 250))
        }
      }
      loop()
      return () => { stop = true; if (url) URL.revokeObjectURL(url) }
    }, [job])
    const box = { width: '100%', borderRadius: 8, background: 'rgba(0,0,0,.35)', minHeight: 120, border: '1px solid var(--ui-stroke-tertiary)' }
    // 12-30 使用者：寬螢幕上整張 1280×720 撐滿卡片寬、框框爆掉 → 限高、照比例縮、置中
    return src ? jsx('img', { src, alt: '即時畫面', style: { ...box, display: 'block', width: 'auto', maxWidth: '100%', maxHeight: 'min(60vh, 520px)', objectFit: 'contain', margin: '0 auto' } })
      : jsx('div', { style: { ...box, display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--ui-text-secondary)' }, children: '等瀏覽器畫面…' })
  }
  function RunningJob({ ctx, j }) {
    const a = useAction(ctx)
    const [log, setLog] = useState(null)
    const [note, setNote] = useState('')
    const now = j.cards.find((c) => c.raw === 'running') || j.cards.find((c) => c.raw === 'blocked')
    const doneN = j.cards.filter((c) => c.raw === 'done' || c.raw === 'skipped').length
    const showLog = () => (log ? setLog(null) : a.run('log', `/flow-log?id=${j.id}`, (r) => setLog(r.lines)))
    // 停掉前講清楚會少什麼（11-18 使用者：產頁面物件時停掉會不會沒紀錄，要彈窗說）
    const [stopAsk, setStopAsk] = useState(false)
    // 即時畫面（12-08 使用者）：按了才開（LiveFrame），測試端有人看才錄
    const [watch, setWatch] = useState(false)
    const stepNow = j.live?.step?.name || now?.what || ''
    const doneSteps = j.cards.filter((c) => c.raw === 'done').map((c) => c.what)
    const stopLines = [
      stepNow ? `現在在：${stepNow}` : '',
      `做完的步驟：${doneSteps.length ? doneSteps.join('、') : '還沒有'}`,
      '停掉之後：工單改「退回」（算你不做了，要的話可以再按重跑），結果寫停在哪一步；後面的步驟不會跑，不會有完整報告，也不會開後續工單。',
      
      /快照/.test(stepNow) ? '快照做到一半：已拍好的留著，下次重跑會接著用（30 分鐘內）或重拍。' : '',
      /探索/.test(stepNow) ? '探索做到一半：不會有報告；AI 每一步做了什麼留在工單資料夾。它新增的資料不會自動刪。' : '',
      '要結果的話，之後在最近結果按「重跑」從頭跑。',
    ].filter(Boolean)
    const doStop = () => { setStopAsk(false); a.run('stop', `/flow-stop?id=${j.id}`, (r) => setNote(r.message || '已停掉')) }
    useEffect(() => { // log 開著時跟著更新
      if (!log) return
      const t = setInterval(async () => { try { const r = await ctx.rest(`/flow-log?id=${j.id}`, REST); if (r.lines) setLog(r.lines) } catch { /* 下一輪再試 */ } }, 5000)
      return () => clearInterval(t)
    }, [!!log])
    // 剛開 3 分鐘內＝新單：左邊湖青色條＋淡湖青底＋「新」標籤（11-18 使用者：新舊單要分得出來）
    const fresh = j.since && Date.now() / 1000 - j.since < 180
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, padding: '10px 12px', borderRadius: 10, background: fresh ? 'rgba(111,184,196,.10)' : 'rgba(127,127,127,.07)', boxShadow: fresh ? 'inset 3px 0 0 #6FB8C4' : 'none', transition: 'background .6s ease, box-shadow .6s ease' }, children: [
      jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8 }, children: [
        fresh ? jsx('span', { style: { fontSize: 11, padding: '1px 6px', borderRadius: 6, color: '#6FB8C4', border: '1px solid rgba(111,184,196,.5)', whiteSpace: 'nowrap' }, children: '新' }) : null,
        // 測試種類（11-18 使用者：看不出是一般測試還是業務流程）：從「派工方式：固定流程（規則）」判斷
        jsx('span', { style: { fontSize: 11, padding: '1px 6px', borderRadius: 6, color: 'var(--ui-text-secondary)', background: 'rgba(127,127,127,.15)', whiteSpace: 'nowrap' }, children: kindOf(j) }),
        jsx('span', { style: { ...title, fontSize: 13, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: j.title, children: j.title }),
        j.since ? jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, children: `${hhmm(j.since * 1000)} 開始・已 ${dur(j.since)}` }) : null
      ] }),
      // 步驟條：每步一小格，做完＝白、正在做＝湖青、其他＝淡
      j.cards.length ? jsx('div', { style: { display: 'flex', gap: 3 }, children: j.cards.map((c, i) => jsx('div', {
        title: `${c.who}：${c.what}（${c.status}）`,
        style: { flex: 1, height: 4, borderRadius: 3, background: c.raw === 'done' ? 'var(--ui-text-primary)' : c.raw === 'running' ? '#6FB8C4' : c.raw === 'blocked' ? TONE.warn : 'rgba(127,127,127,.25)', opacity: c.raw === 'skipped' ? 0.35 : 1, boxShadow: c.raw === 'running' ? '0 0 8px rgba(111,184,196,.7)' : 'none' }
      }, i)) }) : null,
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }, children: [
        jsx('span', { className: now?.raw === 'running' ? 'qa-live' : '', style: { width: 7, height: 7, borderRadius: 9, background: now?.raw === 'blocked' ? TONE.warn : TONE.info, boxShadow: `0 0 8px ${now?.raw === 'blocked' ? TONE.warn : TONE.info}`, flex: '0 0 auto' } }),
        jsx('span', { style: { flex: 1, minWidth: 0, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: now ? `${now.who}：${now.what}${now.status && now.status !== '正在做' ? `（${now.status}）` : ''}` : j.cards.length ? '準備下一步' : '還沒開始' }),
        // 11-27 實測：「跑測試 3/6 步」的 3 是做完幾步、看起來差一 → 正在做的寫「第 N 步／共 M 步」，沒有正在做的才寫做完幾步
        j.cards.length ? jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, title: `做完 ${doneN} 步（含不用做的）`, children: now ? `第 ${j.cards.indexOf(now) + 1} 步／共 ${j.cards.length} 步` : `做完 ${doneN}／${j.cards.length} 步` }) : null
      ] }),
      // 流程叫 AI 模型一直沒回應（11-18 使用者：跑 19 分鐘看不出在空等）
      now?.ai_stalled ? jsx('div', { style: { fontSize: 12, color: TONE.warn }, children: `AI 模型沒回應（最近一次 ${now.ai_stalled}），流程在重試；約 27 分鐘後自動放棄，可先停掉` }) : null,
      // 探索頁數進度（11-17 使用者：看到「唯讀 7/7、點進去送出 3/6」才感覺有在動）
      ...(j.explore?.modules || []).map((m) => jsxs('div', { key: 'ex-' + m.code, style: { display: 'grid', gap: 4 }, children: [
        ...m.parts.map((p) => jsxs('div', { key: p.label, style: { display: 'grid', gridTemplateColumns: 'minmax(72px, auto) minmax(0, 1fr) auto', gap: 8, alignItems: 'center', fontSize: 11 }, children: [
          jsx('span', { style: { color: 'var(--ui-text-secondary)', whiteSpace: 'nowrap' }, children: (j.explore.modules.length > 1 ? m.module + ' ' : '') + p.label }),
          jsx('div', { style: { height: 6, borderRadius: 4, background: 'rgba(127,127,127,.2)', overflow: 'hidden' }, children: jsx('div', { style: { width: (p.total ? Math.round(p.done / p.total * 100) : 0) + '%', height: '100%', borderRadius: 4, background: p.done >= p.total ? 'var(--ui-text-primary)' : '#6FB8C4', transition: 'width .4s ease' } }) }),
          jsx('span', { style: { color: 'var(--ui-text-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }, children: `${p.done}/${p.total}` })
        ] }, p.label))
      ] }, 'ex-' + m.code)),
      j.explore?.last ? jsx('div', { style: { ...muted, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: j.explore.last, children: `最後做完：${j.explore.last}` }) : null,
      j.live?.step ? jsx('div', { style: { fontSize: 12, color: 'var(--ui-text-secondary)' }, children: `現在：${j.live.step.name}（${j.live.step.at} 開始）` }) : null,
      j.live?.step?.detail ? jsx('div', { style: { ...muted, fontSize: 11, fontFamily: 'var(--font-mono, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: j.live.step.detail, children: `└ ${j.live.step.detail}` }) : null,
      j.live?.text ? jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, minWidth: 0 }, children: [
        jsx('span', { className: j.live.ago < 120 ? 'qa-live' : '', style: { width: 6, height: 6, borderRadius: 9, flex: '0 0 auto', background: j.live.ago < 120 ? TONE.info : 'rgba(127,127,127,.5)' } }),
        jsx('span', { style: { flex: 1, minWidth: 0, color: 'var(--ui-text-secondary)', fontFamily: 'var(--font-mono, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: j.live.text, children: j.live.text }),
        jsx('span', { style: { ...muted, fontSize: 11, whiteSpace: 'nowrap' }, children: j.live.ago < 60 ? '剛剛' : `${Math.floor(j.live.ago / 60)} 分鐘沒新進度` })
      ] }) : null,
      j.progress ? jsx('div', { style: { ...muted, fontSize: 11 }, children: `${j.said ?? j.progress}${j.eta != null ? (() => { const left = Math.round(j.eta - (j.since ? (Date.now() / 1000 - j.since) / 60 : 0)); return left > 0 ? `・還要約 ${left} 分鐘` : '・比上次久了，還在跑' })() : ''}` }) : null,
      actions([
        j.flow ? jsx(Act, { key: 's', sm: true, busy: a.busy === 'stop', disabled: !!a.busy, onClick: () => setStopAsk(true), children: '停掉' }) : null,
        stopAsk ? jsx(AskBox, { key: 'sa', title: '停掉這張工單？', lines: stopLines, okLabel: '停掉', onOk: doStop, onCancel: () => setStopAsk(false) }) : null,
        j.flow ? jsx(Act, { key: 'w', sm: true, kind: watch ? 'primary' : 'ghost', onClick: () => setWatch(!watch), children: watch ? '收起畫面' : '即時畫面' }) : null,
        j.flow ? jsx(Act, { key: 'l', sm: true, kind: log ? 'primary' : 'ghost', busy: a.busy === 'log', disabled: !!a.busy, onClick: showLog, children: log ? '收起詳細' : '詳細（log）' }) : jsx(Act, { key: 'n', sm: true, kind: 'ghost', onClick: () => ctx.os.openExternal(j.url), title: jobLinkTitle(j.url), children: jsx(JobLinkIcon, { url: j.url }) }),
        note ? jsx('span', { key: 'm', style: { ...muted, fontSize: 11 }, children: note }) : null
      ]),
      jsx(Msg, { msg: a.msg }),
      watch ? jsxs('div', { style: { display: 'grid', gap: 4 }, children: [
        jsx(LiveFrame, { job: j.id }),
        jsx('div', { style: { ...muted, fontSize: 11 }, children: '瀏覽器有動才會更新；還沒開瀏覽器（補種子、準備資料）時是空白或上一張' })
      ] }) : null,
      log ? jsx(Act, { sm: true, kind: 'ghost', onClick: () => ctx.os.openExternal(j.url), children: isKb(j.url) ? '在 Hermes 看板看這張工單 ↗' : '在 Notion 開工單原表 ↗' }) : null,
      log && !log.length ? jsx('div', { style: { ...muted, fontSize: 11 }, children: '還沒有輸出' }) : null,
      log && log.length ? jsx('pre', { style: { ...slot, margin: 0, padding: '8px 10px', fontSize: 11, lineHeight: 1.5, maxHeight: 200, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: 'var(--ui-text-secondary)', fontFamily: 'var(--font-mono, monospace)' }, children: log.join('\n') }) : null
    ] })
  }
  // q＝MainPage 的 /jobs-progress 查詢（共用一份，外掛一次只處理一個請求，不重複抓）
  // 資料是舊的（後端讀最新的失敗、給了上一次的）：伺服器每個指令都會帶 stale（office_view withStale），畫面都用這個講（12-18）
  const StaleNote = ({ stale, what }) => stale ? jsx('div', { style: { fontSize: 12, color: TONE.warn }, children: `${what}停在 ${new Date(stale.since * 1000).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}，之後的變化暫時看不到（讀最新的失敗：${stale.why}），會自動重試` }) : null

  function RunningCard({ bump, q, bare, quiet }) {
    const { data, error, refetch } = q
    useEffect(() => { if (bump) { const t = setTimeout(refetch, 2000); return () => clearTimeout(t) } }, [bump])
    const head = jsxs('div', { style: { display: 'flex', alignItems: 'baseline', gap: 8 }, children: [
      jsx('span', { style: title, children: '執行中' }), jsx('span', { style: muted, children: data?.jobs ? `${data.jobs.length} 張工單` : '' }),
      jsx(StaleNote, { stale: data?.stale, what: '執行中清單' })
    ] })
    const inner = !data && error ? jsx('div', { style: muted, children: '工單還在讀（外掛忙），10 秒後自動再試' })
      : !data ? jsx(Loading, {})
        : data.error ? jsx('div', { style: muted, children: data.error })
          : !data.jobs.length && quiet ? null
          : !data.jobs.length ? jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, children: [
            jsx('span', { style: { ...muted, flex: 1 }, children: bare ? '沒有在跑的工單' : '還沒有工單在跑。按「＋ 交辦工作」選模組開始，這裡就會出現每一步。' }),
            // bare＝放在主頁 ② 區塊裡，標題列已經有「＋ 交辦工作」，不再重複一顆（11-17 使用者）
            bare ? null : jsx(Act, { kind: 'primary', sm: true, onClick: () => goTo('assign', 'main'), children: '＋ 交辦工作' })
          ] })
            // 新開的在上面（11-18 使用者）：照開始時間新→舊
            : [...data.jobs].sort((a, b) => (b.since || 0) - (a.since || 0)).map((j) => jsx(RunningJob, { ctx: q.ctx, j }, j.id))
    // bare：放在主頁「② 進行中」區塊裡，標題由區塊給，不重複
    return jsxs('div', { style: { ...(bare ? {} : box), display: 'flex', flexDirection: 'column', gap: 10 }, children: [bare ? null : head, ...[].concat(inner)] })
  }

  // ---- 環境與系統（辦公室最上面一條）：環境鎖、清殘留的鎖、開跑前檢查、健康檢查 ----
  // 檢查跑超過幾秒 → 後端丟背景（/bg?key=&start=1），這裡每 3 秒問一次跑完沒
  function useBg(ctx, key) {
    const [st, setSt] = useState({ running: false, result: null })
    const poll = useRef(null)
    const ask = async (start) => {
      try { const r = await ctx.rest(`/bg?${qs({ key, start })}`, REST); setSt(r); return r } catch { return null }
    }
    useEffect(() => { ask(false); return () => clearTimeout(poll.current) }, [])
    const loop = async (start) => {
      const r = await ask(start)
      if (r?.running) poll.current = setTimeout(() => loop(false), 3000)
    }
    return { ...st, start: () => { setSt((s) => ({ ...s, running: true })); loop(true) } }
  }
  // AI 判斷頁（11-24）：固定流程（LangGraph）步驟圖，正在跑的步驟亮燈；AI 步驟標「AI」；下面列最近 AI 判了什麼
  function FlowBoard({ ctx }) {
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'flow-board'], queryFn: () => ctx.rest('/flow-board', REST), refetchInterval: 5_000 })
    usePulse(ctx, [q])
    const d = q.data
    // 回的資料沒有 graph（舊版後台、預覽假資料）時不要整頁當掉
    if (!Array.isArray(d?.graph)) return jsx(Section, { icon: 'branch', label: '固定流程', children: jsx('div', { style: muted, children: q.error || d ? '讀不到' : '讀取中…' }) })
    const run = (d.jobs || []).filter((j) => j.running)
    const nameOf = (flow, key) => d.graph.find((g) => g.flow === flow)?.steps.find((s) => s.key === key)?.what || key
    const graph = [...d.graph].sort((a, b) => run.filter((j) => j.flow === b.flow).length - run.filter((j) => j.flow === a.flow).length)
    const node = (g, s, i) => {
      const here = run.filter((j) => j.flow === g.flow && j.step === s.key)
      return [
        i ? jsx('span', { key: 'a' + i, style: { color: 'var(--ui-text-tertiary)', fontSize: 12 }, children: '→' }) : null,
        jsxs('span', { key: s.key, className: here.length ? 'qa-live' : '', title: here.map((j) => j.title).join('\n') || s.what, style: {
          display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 9px', borderRadius: 8, fontSize: 12, whiteSpace: 'nowrap',
          color: here.length ? '#11161A' : 'var(--ui-text-primary)',
          background: here.length ? ACC : 'rgba(255,255,255,.06)',
          boxShadow: s.ai ? `0 0 0 1px ${here.length ? ACC : 'rgba(229,180,90,.55)'}` : 'none'
        }, children: [
          s.ai ? jsx('span', { key: 'ai', style: { fontSize: 10, fontWeight: 700, color: here.length ? '#11161A' : TONE.warn }, children: 'AI' }) : null,
          s.what,
          here.length ? jsx('span', { key: 'n', style: { fontWeight: 700 }, children: `×${here.length}` }) : null
        ] })
      ]
    }
    return jsxs('div', { style: { display: 'grid', gap: 16, minWidth: 0 }, children: [
      jsx(Section, { key: 'g', icon: 'branch', label: '固定流程', right: jsx('span', { style: muted, children: run.length ? `${run.length} 張在跑（亮的那步）` : '目前沒有在跑' }), children: [
        ...graph.map((g) => {
          const n = run.filter((j) => j.flow === g.flow).length
          return jsxs('div', { key: g.flow, style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, padding: '10px 12px', borderRadius: 10, background: n ? 'rgba(144,185,211,.08)' : 'rgba(0,0,0,.14)' }, children: [
            jsx('span', { style: { fontSize: 13, fontWeight: 600, color: 'var(--ui-text-primary)' }, children: g.flow }),
            jsx('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }, children: g.steps.flatMap((s, i) => node(g, s, i)) })
          ] })
        }),
        run.length ? jsx('div', { key: 'r', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 4 }, children: run.map((j) => jsxs('div', { key: j.id, style: { fontSize: 12, display: 'flex', gap: 8 }, children: [
          jsx('span', { style: { color: 'var(--ui-text-primary)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, children: j.title }),
          jsx('span', { style: { color: ACC, whiteSpace: 'nowrap' }, children: nameOf(j.flow, j.step) })
        ] })) }) : null,
        jsx('div', { key: 'l', style: { ...muted, fontSize: 11 }, children: '框黃邊、標 AI 的步驟才會叫 AI，其他步驟不用 AI' })
      ] }),
      jsx(Section, { key: 'ai', icon: 'eye', label: '最近 AI 判斷', children: (d.ai || []).length ? d.ai.slice(0, 15).map((a, i) => jsx(AiRow, { key: i, a, step: nameOf(a.flow, a.step) })) : jsx('div', { style: muted, children: '還沒有 AI 判斷紀錄' }) })
    ] })
  }
  // 最近 AI 判斷的一筆：列表只顯示一句白話（ai）；沒成功時的完整原因（why）收在「詳細」，按了才展開（12-18 #16）
  function AiRow({ a, step }) {
    const [open, setOpen] = useState(false)
    // minmax(0,1fr)：AI 判斷的長句不換行，不設會把欄撐寬、右邊次數和時間被擠出框（12-30 使用者：字爆掉）
    return jsxs('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, fontSize: 12, padding: '8px 12px', borderRadius: 10, background: 'rgba(0,0,0,.16)' }, children: [
      jsxs('div', { key: 'r', style: { display: 'flex', gap: 10, alignItems: 'center' }, children: [
        jsxs('div', { style: { flex: 1, minWidth: 0 }, children: [
          jsx('div', { style: { color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: a.title, children: `${a.title} › ${step}` }),
          jsx('div', { style: { ...muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: a.ai, children: a.ai || '（舊紀錄沒有記判斷內容）' })
        ] }),
        a.why ? jsx('button', { key: 'd', type: 'button', className: 'qa-act ghost sm', onClick: () => setOpen(!open), children: open ? '▾ 收起' : '▸ 詳細' }) : null,
        jsx('span', { key: 't', style: { ...muted, whiteSpace: 'nowrap' }, children: `${a.calls || 1} 次・${Math.round((a.ms || 0) / 1000)} 秒・${ago(a.at)}` })
      ] }),
      open && a.why ? jsx('div', { key: 'w', style: { ...muted, whiteSpace: 'pre-wrap', wordBreak: 'break-all', padding: '6px 8px', borderRadius: 6, background: 'rgba(0,0,0,.18)' }, children: a.why }) : null
    ] })
  }

  // 健康檢查一項：✓ 正常、! 不正常、– 沒資料判斷（unknown，灰色；例：還沒叫過 AI）。兩個明細面板共用
  const healthRow = (x, key) => jsxs('div', { style: { fontSize: 12, display: 'flex', gap: 8 }, children: [
    jsx('span', { style: { color: x.unknown ? 'rgba(127,127,127,.7)' : x.ok ? TONE.ok : TONE.warn, width: 12 }, children: x.unknown ? '–' : x.ok ? '✓' : '!' }),
    jsx('span', { style: { color: 'var(--ui-text-primary)', whiteSpace: 'nowrap' }, children: x.name }),
    jsx('span', { style: { color: 'var(--ui-text-secondary)', flex: 1, minWidth: 0, overflowWrap: 'anywhere' }, children: x.note + (x.fix ? `　→ ${x.fix}` : '') })
  ] }, key)

  function SystemBar({ ctx }) {
    const env = useQuery({ ...Q, queryKey: ['qa-map', 'env-status'], queryFn: () => ctx.rest('/env-status', REST), refetchInterval: 20_000 })
    const health = useBg(ctx, 'health')
    const a = useAction(ctx)
    const [open, setOpen] = useState('')
    const [cleared, setCleared] = useState('')
    const locks = env.data?.locks || []
    const stale = locks.filter((l) => l.stale)
    const h = health.result
    const hBad = h?.items?.filter((x) => !x.ok) || []
    // 11-24 改版：小膠囊，前面的圖示顏色＝狀態
    const ENV_ICON = { 受測系統: 'server', 帳密: 'tag', 環境鎖: 'flag', Hermes: 'check', 前置檢查: 'check' }
    const item = (label, value, tone, extra) => jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, maxWidth: '100%', flex: '0 1 auto', padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,.04)' }, children: [
      jsx('span', { className: tone === 'warn' && label === '環境鎖' ? 'qa-live' : '', style: { display: 'flex' }, children: jsx(Icon, { name: ENV_ICON[label] || 'check', size: 14, color: tone === 'none' ? 'rgba(127,127,127,.7)' : TONE[tone] }) }),
      jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, children: label }),
      jsx('span', { style: { fontSize: 12, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }, title: value, children: value }),
      extra || null
    ] })
    const lockText = !env.data ? '讀取中' : env.data.error ? '讀不到' : !locks.length ? '空閒'
      : locks.map((l) => `${l.scope}・${l.purpose || l.owner}${l.since ? `（${ago(l.since)}）` : ''}${l.stale ? '・殘留' : ''}`).join('；')
    const ranAgo = (r) => (r?.at ? ago(new Date(r.at * 1000).toISOString()) : '')
    // 受測系統網址（.env TEST_BASE_URL）：可以改成 .90 這種
    const tgt = useQuery({ ...Q, queryKey: ['qa-map', 'env-target'], queryFn: () => ctx.rest('/env-target', REST) })
    // 跟「開始測試」共用同一份讀選單狀態：換環境、換帳號後馬上問一次，讀完模組清單自己換（12-24）
    const navQ = useQuery({ ...Q, queryKey: ['qa-map', 'nav-status'], queryFn: () => ctx.rest('/nav-status', REST) })
    const [edit, setEdit] = useState(null)
    const saveTarget = () => a.run('target', `/env-target?${qs({ url: edit })}`, (r) => { setEdit(null); setCleared(`受測系統改成 ${r.url}`); tgt.refetch(); navQ.refetch() })
    const targetRow = edit == null
      ? item('受測系統', tgt.data?.url || (tgt.data?.error ? '讀不到' : '讀取中'), tgt.data?.url ? 'ok' : 'none',
          jsx(Act, { sm: true, kind: 'ghost', disabled: !!a.busy, onClick: () => setEdit((tgt.data?.url || '').replace(/^https?:\/\//, '').replace(/\/$/, '')), children: '改' }))
      : jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 100%', flexWrap: 'wrap' }, children: [
          jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, children: '受測系統' }),
          jsx('input', { autoFocus: true, value: edit, placeholder: '10.11.233.90', onChange: (e) => setEdit(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') saveTarget(); if (e.key === 'Escape') setEdit(null) }, style: { ...field, flex: '1 1 160px', width: 'auto' } }),
          jsx(Act, { sm: true, busy: a.busy === 'target', disabled: !edit.trim() || !!a.busy, onClick: saveTarget, children: '儲存' }),
          jsx(Act, { sm: true, kind: 'ghost', onClick: () => setEdit(null), children: '取消' })
        ] })
    // 受測系統帳密（.env TEST_USERNAME／TEST_PASSWORD）：密碼不顯示，留空＝不改
    const cred = useQuery({ ...Q, queryKey: ['qa-map', 'env-cred'], queryFn: () => ctx.rest('/env-cred', REST) })
    const [ce, setCe] = useState(null)
    const saveCred = () => a.run('cred', `/env-cred?${qs({ user: ce.user, password: ce.pw })}`, (r) => { setCe(null); setCleared(`帳號改成 ${r.user}${ce.pw ? '（密碼已更新）' : ''}`); cred.refetch(); navQ.refetch() })
    const credRow = ce == null
      ? item('帳密', cred.data?.user ? `${cred.data.user}${cred.data.hasPassword ? '・密碼已設' : '・沒有密碼'}` : (cred.data?.error ? '讀不到' : cred.data ? '沒設' : '讀取中'), cred.data?.user && cred.data?.hasPassword ? 'ok' : cred.data ? 'warn' : 'none',
          jsx(Act, { sm: true, kind: 'ghost', disabled: !!a.busy, onClick: () => setCe({ user: cred.data?.user || '', pw: '' }), children: '改' }))
      : jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 100%', flexWrap: 'wrap' }, children: [
          jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, children: '帳密' }),
          jsx('input', { autoFocus: true, value: ce.user, placeholder: '帳號', onChange: (e) => setCe({ ...ce, user: e.target.value }), onKeyDown: (e) => { if (e.key === 'Escape') setCe(null) }, style: { ...field, flex: '1 1 120px', width: 'auto' } }),
          // 眼睛：按了顯示密碼，看自己打得對不對（11-25 使用者）
          jsxs('span', { style: { position: 'relative', display: 'flex', flex: '1 1 140px', minWidth: 0 }, children: [
            jsx('input', { type: ce.show ? 'text' : 'password', value: ce.pw, placeholder: '密碼（留空＝不改）', autoComplete: 'new-password', spellCheck: false, onChange: (e) => setCe({ ...ce, pw: e.target.value }), onKeyDown: (e) => { if (e.key === 'Enter' && ce.user.trim()) saveCred(); if (e.key === 'Escape') setCe(null) }, style: { ...field, flex: 1, width: 'auto', minWidth: 0, paddingRight: 30 } }),
            jsx('button', { type: 'button', title: ce.show ? '隱藏密碼' : '顯示密碼', 'aria-label': ce.show ? '隱藏密碼' : '顯示密碼', 'aria-pressed': !!ce.show, onClick: () => setCe({ ...ce, show: !ce.show }),
              style: { position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', display: 'flex', padding: 4, border: 0, borderRadius: 6, background: 'transparent', cursor: 'pointer', opacity: ce.show ? 1 : 0.55 },
              children: jsx(Icon, { name: 'eye', size: 14, color: ce.show ? 'var(--ui-text-primary)' : 'var(--ui-text-secondary)' }) })
          ] }),
          jsx(Act, { sm: true, busy: a.busy === 'cred', disabled: !ce.user.trim() || !!a.busy, onClick: saveCred, children: '儲存' }),
          jsx(Act, { sm: true, kind: 'ghost', onClick: () => setCe(null), children: '取消' })
        ] })
    // 11-24 精簡：殘留的鎖（拿鎖的程式已經不在）自動清，不用人按
    const staleKey = stale.map((l) => l.scope).join(',')
    useEffect(() => {
      if (!staleKey || a.busy) return
      a.run('clear', '/env-clear', (r) => { if (r.cleared?.length) setCleared(`自動清掉殘留鎖 ${r.cleared.length} 把（${staleKey}）`); env.refetch() })
    }, [staleKey])
    // 一個狀態燈：哪項有問題就寫哪項
    const running = health.running
    const bad = [
      h && (h.error || hBad.length) ? `環境檢查：${h.error ? '沒做成' : `${hBad.length} 項不正常`}` : '',
      cred.data && !(cred.data.user && cred.data.hasPassword) ? '帳密沒設' : '',
      env.data?.error ? '環境鎖讀不到' : ''
    ].filter(Boolean)
    const tone = running ? 'info' : bad.length ? 'warn' : h ? 'ok' : 'none'
    const status = running ? '檢查中…' : bad.length ? bad.join('・') : h ? `環境正常（${ranAgo(h)}）` : '還沒檢查'
    const host = (tgt.data?.url || '').replace(/^https?:\/\//, '').replace(/\/$/, '')
    const busyLocks = locks.filter((l) => !l.stale)
    const checkAll = () => { health.start(); setOpen('check') }
    // 12-31 使用者：寫「1 項不正常」卻看不到是哪項 → 不正常的排最上面；檢查中也先列上一次的結果（標明是上一次）
    const detailAll = open === 'check' ? [
      running ? jsx('div', { key: 'run', style: { fontSize: 12, color: TONE.info }, children: h ? '檢查中…（下面是上一次的結果，跑完會換掉）' : '檢查中…（AI 那項要真的問一句，最久約 90 秒）' }) : null,
      ...(h ? [...(h.items || [])].sort((x, y) => (x.ok && !x.unknown) - (y.ok && !y.unknown)).map((x, i) => healthRow(x, `h${i}`)).concat(h.error ? [jsx('div', { key: 'he', style: muted, children: h.error })] : []) : [])
    ] : null
    const panel = open === 'set' ? [targetRow, credRow, jsx(AiUses, { key: 'ai', ctx })] : detailAll
    return jsxs('div', { style: { padding: '8px 14px', borderRadius: 12, background: 'rgba(0,0,0,.22)', boxShadow: 'inset 0 2px 6px rgba(0,0,0,.35)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, minWidth: 0 }, children: [
      jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', minWidth: 0 }, children: [
        jsxs('div', { style: { display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }, children: [
          jsx('span', { className: tone === 'warn' ? 'qa-live' : '', style: { width: 9, height: 9, borderRadius: 999, flex: 'none', background: tone === 'none' ? 'rgba(127,127,127,.7)' : TONE[tone] } }),
          h || running ? jsx('button', { type: 'button', onClick: () => setOpen(open === 'check' ? '' : 'check'), title: open === 'check' ? '收起' : '看每一項', style: { all: 'unset', cursor: 'pointer', fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: bad.length ? 'underline dotted' : 'none' }, children: status })
            : jsx('span', { style: { fontSize: 13, color: 'var(--ui-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: status, children: status })
        ] }),
        jsx('span', { style: { ...muted, whiteSpace: 'nowrap' }, children: `${host || '…'}・${cred.data?.user || '…'}` }),
        busyLocks.length ? jsx('span', { style: { ...muted, whiteSpace: 'nowrap', cursor: 'help' }, title: lockText, children: `使用中 ${busyLocks.length} 個模組` }) : null,
        jsx('span', { key: 'sp', style: { flex: 1 } }),
        actions([
          jsx(Act, { key: 'k', sm: true, busy: running, onClick: checkAll, title: 'Hermes 後台／外掛／排程（只讀）。種子、帳密在按「開始測試」時才檢查', children: [jsx(Icon, { key: 'i', name: 'check', size: 13 }), '檢查'] }),
          jsx(Act, { key: 's', sm: true, kind: 'ghost', onClick: () => setOpen(open === 'set' ? '' : 'set'), title: '受測系統網址、帳密、AI 模型', children: jsx(Icon, { name: 'sliders', size: 14 }) }),
          panel ? jsx(Act, { key: 'x', sm: true, kind: 'ghost', onClick: () => setOpen(''), children: '收起' }) : null
        ])
      ] }),
      cleared || a.msg ? jsx('div', { style: { fontSize: 11, color: a.msg ? TONE.warn : TONE.ok }, children: a.msg?.text || cleared }) : null,
      panel ? jsx('div', { style: { display: 'grid', gap: 6, borderTop: '1px solid var(--ui-stroke-tertiary)', paddingTop: 8 }, children: panel }) : null
    ] })
  }

  // ---- 單一儀表板（D39，11-13 使用者定案）：一般使用者只看這一頁，只放五樣——
  //   ① 要你處理 ② 進行中 ③ 最近結果 ④ 各模組缺陷 ⑤ 環境狀態；Notion 原表、log、trace 收進「詳細」，平常不露出。
  //   資料只走外掛 API（以後換本機資料庫只改外掛）。辦公室、儀表板兩個入口都開這一頁。
  function Section({ n, label, hint, right, children, at, icon, iconColor }) {
    return jsx('div', { id: at ? `qa-at-${at}` : undefined, style: { background: CARD_BG, boxShadow: '0 6px 18px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.06)', padding: '18px 20px', scrollMarginTop: 12, borderRadius: 16, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, minWidth: 0 }, children: [
      jsxs('div', { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, children: [
        icon ? jsx(Icon, { name: icon, size: 18, color: iconColor || ACC }) : null,
        jsx('span', { style: { ...title, fontSize: 15, fontWeight: 700 }, children: label }),
        hint ? jsx('span', { style: { ...muted, flex: 1, minWidth: 0 }, children: hint }) : jsx('span', { style: { flex: 1 } }),
        right || null
      ] }),
      jsx('div', { key: 'b', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, minWidth: 0 }, children })
    ] })
  }
  // 「詳細」收合：平常不露出的東西（Notion 原表、log、trace）
  function Details({ label = '詳細', children, hint }) {
    const [open, setOpen] = useState(false)
    return jsxs('div', { style: { display: 'grid', gap: 10 }, children: [
      jsxs('button', { type: 'button', className: 'qa-act ghost', style: { justifySelf: 'start' }, onClick: () => setOpen(!open), children: [`${open ? '▾' : '▸'} ${label}`, hint ? jsx('span', { style: { ...muted, fontSize: 11, marginLeft: 8 }, children: hint }) : null] }),
      open ? children : null
    ] })
  }

  function MainPage({ ctx }) {
    const jq = useQuery({ ...Q, queryKey: ['qa-map', 'jobs-progress'], queryFn: () => ctx.rest('/jobs-progress', REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 5_000 : 5_000) })
    jq.ctx = ctx
    const dash = useQuery({ ...Q, queryKey: ['qa-map', 'dashboard'], queryFn: () => ctx.rest('/dashboard', REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 10_000 : 30_000) })
    const relQ = useQuery({ ...Q, queryKey: ['qa-map', 'release-scope'], queryFn: () => ctx.rest('/release-scope', REST), refetchInterval: 300_000 }) // 更版亮燈
    const jobsQ = useQuery({ ...Q, queryKey: ['qa-map', 'recent-jobs'], queryFn: () => ctx.rest('/recent-jobs', REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 10_000 : 30_000) })
    usePulse(ctx, [jq, jobsQ])
    const todoN = useTodoCount(ctx)
    const [assign, setAssign] = useState(false)
    const [justOpened, setJustOpened] = useState([])
    const [, tick] = useState(0)
    useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t) }, [])
    // 模組名單（判斷哪些模組正在跑）：跟 AssignCard 共用 react-query 快取，不多打一次
    const catQ = useQuery({ ...Q, queryKey: ['qa-map', 'catalog'], queryFn: () => ctx.rest('/catalog', REST), refetchInterval: (x) => (x.state.data?.modules ? 60_000 : 10_000) }) // 60 秒：.89 選單在背景更新（環境列「.89 選單」）
    const catMods = { current: (catQ.data?.modules || []).map((m) => m.module) }
    const [bump, setBump] = useState(0)
    const [sec, setSec0] = useState(() => { try { return localStorage.getItem('qa-map.sec') || 'jobs' } catch { return 'jobs' } })
    const setSec = (s) => { setSec0(s); try { localStorage.setItem('qa-map.sec', s) } catch { /* 私密視窗 */ } }
    switchSec = (name) => setSec(SEC_OF[name] || 'jobs')
    usePendingJump()
    openAssign = () => setSec('assign')
    closeDrawers = () => setAssign(false)

    const jobs = jq.data?.jobs || []
    const health = dash.data && !dash.data.error ? dash.data.health : null
    const jd = jobsQ.data && !jobsQ.data.error ? jobsQ.data : { waiting: [], recent: [] }
    // 剛開的單（11-17 使用者：開完看不到消息）：還在跑的交給下方「進行中」；沒在跑的顯示真實狀態——等人接單／已經結束（等人決定、失敗、完成）
    const sameId = (a, b) => String(a || '').replace(/-/g, '') === String(b || '').replace(/-/g, '')
    const newest = (p) => jd.recent.find((j) => (p.id ? sameId(j.id, p.id) : j.title === p.title))
    // 剛開的單還沒出現在進行中時，每 3 秒抓一次（固定流程一開單就在跑，只是畫面還沒讀到）
    useEffect(() => { if (!justOpened.length) return; const t = setInterval(() => jq.refetch(), 3000); return () => clearInterval(t) }, [justOpened.length])
    const waitingNew = justOpened.filter((p) => Date.now() - p.at < 15 * 60_000 && !jobs.some((j) => (p.id ? sameId(j.id, p.id) : j.title === p.title)))
      .map((p) => { const j = newest(p); return { ...p, j: j && j.status !== '處理中' ? j : null } })
      .filter((p) => p.j || Date.now() - p.at < 120_000)
    // 剛跑完的單（11-18 使用者：跑完跳到下面找不到）：看過它在「進行中」、後來消失了 → 留在「開出去的單」30 分鐘
    const seenRun = useRef(new Set())
    const [doneAt, setDoneAt] = useState(() => { try { return JSON.parse(localStorage.getItem('qa-map-done') || '{}') } catch { return {} } })
    useEffect(() => {
      if (!jq.data) return
      const now = new Set(jobs.map((j) => String(j.id || '').replace(/-/g, '')))
      const gone = [...seenRun.current].filter((id) => !now.has(id))
      seenRun.current = now
      if (!gone.length) return
      setDoneAt((d) => {
        const n = { ...d }; gone.forEach((id) => { n[id] = Date.now() })
        Object.keys(n).forEach((k) => { if (Date.now() - n[k] > 30 * 60_000) delete n[k] })
        try { localStorage.setItem('qa-map-done', JSON.stringify(n)) } catch { /* 存不了就只留這次 */ }
        return n
      })
      setTimeout(() => jobsQ.refetch(), 1500)
    }, [jq.data])
    const justDone = jd.recent.filter((j) => { const t = doneAt[String(j.id || '').replace(/-/g, '')]; return t && Date.now() - t < 30 * 60_000 && j.status !== '處理中' })
      .filter((j) => !waitingNew.some((p) => p.j && sameId(p.j.id, j.id)))
    // 同標題的工單合併成一列，標 ×N（最新那張代表）；按 ×N 展開看較早的幾張（11-27 實測：只看得到最後一張）
    const recent = jd.recent.reduce((a, j) => { const g = a.find((x) => x.j.title === j.title); if (g) { g.n++; g.older.push(j) } else a.push({ j, n: 1, older: [] }); return a }, [])
    const [openGrp, setOpenGrp] = useState('')
    // 工單分類（11-18）：在跑＝進行中＋剛開＋待接單；其餘照 Notion 狀態
    const [jobCat, setJobCat] = useState('all')
    const [jobQ, setJobQ] = useState('')
    const runIds = jobs.map((j) => j.id)
    const queued = recent.filter(({ j }) => j.status === '待接單' && !waitingNew.some((p) => sameId(p.id, j.id))
      // 本機已經在跑、Notion 還沒更新成處理中（11-18 截圖：同一張單在跑＋待接單各一列）
      && !runIds.some((id) => sameId(id, j.id)))
    const finished = recent.filter(({ j }) => j.status !== '待接單' && !(j.status === '處理中' && runIds.some((id) => sameId(id, j.id))))
    const byStatus = (st) => finished.filter(({ j }) => j.status === st)
    // 待決策：伺服器給的那份（同一個測試只算最新那張，跟待處理頁同一套）；舊版伺服器沒給就照狀態
    const isPending = ({ j }) => (jd.pending ? jd.pending.some((id) => sameId(id, j.id)) : j.status === '等人決定')
    const decideN = finished.filter(isPending).length
    const waitN = jd.pending ? jd.pending.length : decideN // 最近 40 張外面的待決策也算
    // 工單清單還沒讀到（機器忙）時不要顯示 0，像工單都不見了（12-17 #5）
    const listed = !!(jobsQ.data && !jobsQ.data.error)
    const catN = { run: jobs.length + queued.length + waitingNew.filter((p) => !p.j).length, decide: listed ? decideN : '…', fail: listed ? byStatus('失敗').length : '…', done: listed ? byStatus('完成').length : '…' }
    // 沒看過的新結果（11-18 使用者：分類鈕上要像手機的提醒點，標新的有幾張）：24 小時內跑完、這台沒點開過的。不用紅（平台規則），用橘
    const [, setSeenTick] = useState(0)
    useEffect(() => { const f = () => setSeenTick((n) => n + 1); window.addEventListener('qa-seen', f); return () => window.removeEventListener('qa-seen', f) }, [])
    let seenList = []; try { seenList = JSON.parse(localStorage.getItem('qa-seen-jobs') || '[]') } catch { /* 讀不到＝都算沒看過 */ }
    const unreadJ = (j) => !STOPPED_RE.test(j.result || '') && j.updated && Date.now() - new Date(j.updated).getTime() < 864e5 && !seenList.includes(`${j.id}@${j.updated}`)
    const unseenRows = (st) => (st ? byStatus(st) : finished).filter(({ j }) => unreadJ(j))
    const Dot = (n, small) => n ? jsx('span', { key: 'dot', title: `${n} 張新結果還沒看報告`, style: { position: 'absolute', top: small ? -5 : -6, right: small ? -5 : -6, minWidth: small ? 14 : 16, height: small ? 14 : 16, padding: '0 4px', boxSizing: 'border-box', borderRadius: 8, background: 'rgb(232,135,72)', color: '#fff', fontSize: small ? 9 : 10, fontWeight: 700, lineHeight: small ? '14px' : '16px', textAlign: 'center', boxShadow: '0 0 0 2px var(--ui-bg-elevated, #1b1f24)' }, children: n > 99 ? '99+' : n }) : null
    const CAT_ST = { all: '', decide: '等人決定', fail: '失敗', done: '完成' }
    const newN = Object.fromEntries(Object.entries(CAT_ST).map(([k, st]) => [k, unseenRows(st).length]))
    const openCat = (k) => setJobCat(k) // 點分類不算看過：要按到看報告才算（11-18 使用者）
    const shown0 = (jobCat === 'all' ? finished : jobCat === 'fail' ? byStatus('失敗') : jobCat === 'done' ? byStatus('完成') : []).filter(({ j }) => hit(jobQ, j.title, j.module, j.status, [j.result, j.detail].map((x) => String(x || '').replace(/https?:\/\/\S+/g, ''))))
    // 再細分（11-18 使用者：完成底下分模組／測試類型）：類型取標題「：」前面（測試、已更版、比對文件、業務流程…），模組取工單的模組欄
    const [fMod, setFMod] = useState('')
    const [fKind, setFKind] = useState('')
    const modsOf = (j) => String(j.module || '').split('、').filter(Boolean)
    // 兩排互相連動（11-18 使用者：選了 IPAM 4 張，類型卻還算全部 12 張）：模組那排照已選的類型算，類型那排照已選的模組算
    const byKind = shown0.filter(({ j }) => !fKind || kindOf(j) === fKind)
    const byMod = shown0.filter(({ j }) => !fMod || modsOf(j).includes(fMod))
    const subMods = [...new Set(byKind.flatMap(({ j }) => modsOf(j)))]
    const subKinds = [...new Set(byMod.map(({ j }) => kindOf(j)))]
    const shown = shown0.filter(({ j }) => (!fMod || modsOf(j).includes(fMod)) && (!fKind || kindOf(j) === fKind))
    // 寫測試、補重現測試一次只跑一張（12-30）：排隊的這類單寫出前面還有幾張同類的（在跑的＋比它早開、也在排的）
    const isWriteJob = (x) => /^(寫測試|補重現測試)[：:]/.test(x.title || '')
    const aheadOf = (j) => j.status !== '待接單' || !isWriteJob(j) ? 0
      : jobs.filter(isWriteJob).length + queued.filter(({ j: x }) => x.id !== j.id && isWriteJob(x) && new Date(x.created) < new Date(j.created)).length
    const row = ({ j, n, older = [] }) => {
      const open = n > 1 && openGrp === j.url
      const reload = () => setTimeout(() => jobsQ.refetch(), 1500)
      return jsxs('div', { key: j.url, style: { position: 'relative' }, children: [
        jsx(ResultRow, { ctx, j, onDone: reload, ahead: aheadOf(j), badge: n > 1 ? jsx('button', { type: 'button', onClick: () => setOpenGrp(open ? '' : j.url), title: open ? '收起較早的幾張' : `同標題還有 ${n - 1} 張較早的工單，按這裡展開`, style: { fontSize: 11, padding: '1px 7px', borderRadius: 8, cursor: 'pointer', border: '1px solid var(--ui-stroke-tertiary)', background: open ? 'rgba(255,255,255,.08)' : 'transparent', color: 'var(--ui-text-secondary)', fontFamily: 'inherit' }, children: open ? `×${n} 收起 ▴` : `×${n} 較早 ${n - 1} 張 ▾` }) : null }),
        open ? jsx('div', { style: { marginLeft: 18, paddingLeft: 10, borderLeft: '2px solid var(--ui-stroke-tertiary)', opacity: .85 }, children: older.map((o) => jsx(ResultRow, { key: o.url || o.id, ctx, j: o, onDone: reload })) }) : null
      ] })
    }

    // 11-24 改版（Figma 五張重新設計草稿）：左側導覽＋每頁「左內容、右摘要卡」
    const todoQ = useQuery({ ...Q, queryKey: ['qa-map', 'todo'], queryFn: () => ctx.rest('/todo', REST), refetchInterval: (x) => (x.state.data?.pending || x.state.error ? 10_000 : 30_000) })
    const td = todoQ.data && todoQ.data.ok ? todoQ.data : null
    const newVer = !!relQ.data?.通知?.亮
    const [todoTab, setTodoTab] = useState(null)
    useEffect(() => { const f = (e) => setTodoTab(e.detail); window.addEventListener('qa-todo-tab', f); return () => window.removeEventListener('qa-todo-tab', f) }, [])
    const [todoQ2, setTodoQ2] = useState('')
    const todoAct = todoTab || (td?.bugs.length ? 'b' : td?.questions.length ? 'q' : td?.jobs.length ? 'j' : 'b')
    const NAV = [
      ['assign', '開始測試', 'play'],
      // 11-24：執行中＝藍、等你決定＝黃、有新結果沒看＝橘點
      ['jobs', '工單', 'list', jobs.length ? `${jobs.length} 執行中` : '', jobs.length ? ACC : false, newN.all],
      ['todo', '待處理', 'inbox', newVer ? `${todoN ? `${todoN}・` : ''}有新版` : todoN || '', newVer ? ACC : !!todoN],
      ['map', '各模組缺陷', 'grid'],
      ['staff', 'AI 判斷', 'sparkle']
    ]
    // 11-24 使用者：視窗窄時摘要卡掉到最底下很怪 → 窄的時候改放最上面（container query，看內容區寬度不看整個視窗）
    const two = (key, main, side) => jsx('div', { key, className: 'qa-two-w', children: jsxs('div', { className: 'qa-two', children: [
      jsx('div', { key: 'm', style: { minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }, children: main }),
      jsx('div', { key: 's', className: 'qa-side', children: side })
    ] }) })
    const pickOne = (key, label, list, val, set, cnt) => list.length > 1 ? jsx('select', { key, value: val, 'aria-label': label, onChange: (e) => set(e.target.value), style: { ...field, maxWidth: 190 }, children: ['', ...list].map((v) => jsx('option', { key: v || '*', value: v, style: { color: '#222' }, children: v ? `${v} ${cnt(v)}` : `全部${label}` })) }) : null
    // 待決策不在這裡做（12-30）：只有看不懂的狀態放最上面，待決策照時間跟其他結束的放一起、卡上有「到待處理決定」
    const mustPick = shown.filter((x) => !(x.j.status in JOB_TONE)), rested = shown.filter((x) => !mustPick.includes(x))
    const doneRow = (g) => jsx(DoneRow, { key: g.j.url, j: g.j, children: row(g) })
    const busyNow = jobs.length || queued.length || waitingNew.some((p) => !p.j)
    const catPills = jsx('div', { key: 'cats', style: { display: 'flex', gap: 6, flexWrap: 'wrap' }, children: JOB_CATS.map(([k, label]) => jsx('button', { key: k, type: 'button', className: `qa-pill${jobCat === k ? ' on' : ''}`, onClick: () => openCat(k), style: { position: 'relative' }, children: [`${label}${catN[k] != null ? ` ${catN[k]}` : ''}`] })) })
    const issued = (td?.tracked || []).filter((t) => t.狀態 === '已發 issue').length

    const pageOf = {
      assign: () => jsx('div', { key: 'sa', id: 'qa-at-assign', children: jsx(AssignCard, { ctx, bare: true, busyMods: jobs.map((j) => j.title || '').filter((t) => !/^(比對文件|寫文件草稿)/.test(t)) /* 文件類的單只讀、不拿鎖、不佔模組（11-18 使用者） */.flatMap((t) => (catMods.current || []).filter((m) => t.includes(m))),
        onOpened: (list) => { setJustOpened((p) => [...(list || []).map((j) => ({ id: j.id, title: j.title, at: Date.now() })), ...p]); setBump((n) => n + 1); [3000, 10000, 25000].forEach((ms) => setTimeout(() => { jq.refetch(); jobsQ.refetch() }, ms)) } }) }),
      // 11-25 使用者：右邊「工單 N 張」跟上面篩選鈕重複（數字、未讀點都一樣）→ 拿掉，內容整個寬度
      jobs: () => jsx('div', { key: 'sj', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }, children: [
        jsxs('div', { key: 'cq', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }, children: [catPills, jsx('span', { key: 'sp', style: { flex: 1 } }),
          pickOne('fm', '模組', subMods, fMod, setFMod, (v) => byKind.filter(({ j }) => modsOf(j).includes(v)).length), pickOne('fk', '類型', subKinds, fKind, setFKind, (v) => byMod.filter(({ j }) => kindOf(j) === v).length),
          jsx(SearchBox, { key: 'q', value: jobQ, onChange: setJobQ, placeholder: '查工單', n: jobQ ? shown0.length : null })] }),
        jobsQ.isLoading ? jsx(Loading, { key: 'l' }) : null,
        jobsQ.data?.error ? jsx('div', { key: 'e', style: muted, children: jobsQ.data.error }) : null,
        // 清單讀最新的失敗、給的是舊的：講清楚，免得以為剛跑完的工單不見了（12-18）
        jsx(StaleNote, { key: 'st', stale: jobsQ.data?.stale, what: '工單清單' }),
        // 12-29 使用者：太醜、看不到重點 → 要你決定的放最上面、在跑的其次、做完的一行一張
        waitN ? jsxs('div', { key: 'todo', style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: TONE.warn }, children: [
          jsx('span', { key: 't', children: `${waitN} 張工單在等你決定` }),
          jsx(Act, { key: 'b', sm: true, kind: 'primary', onClick: toDecide, children: '到待處理決定 →' })
        ] }) : null,
        mustPick.length ? jsx(Section, { key: 'must', at: 'results', icon: 'help', iconColor: TONE.warn, label: `狀態看不懂（${mustPick.length}）`, children: [
          ...mustPick.slice(0, 5).map(row),
          mustPick.length > 5 ? jsx(Details, { key: 'more', label: `再看 ${mustPick.length - 5} 張`, children: mustPick.slice(5).map(row) }) : null
        ] }) : null,
        (jobCat === 'all' && busyNow) || jobCat === 'run' ? jsx(Section, { key: 'run', at: 'running', icon: 'play-circle', label: '執行中', children: [
          ...waitingNew.filter((p) => !p.j).map((p) => jsx(NewJobRow, { key: 'new-' + (p.id || p.title) + p.at, ctx, p, queue: jq.data?.queue, onDone: () => setTimeout(() => { jq.refetch(); jobsQ.refetch() }, 1500) })),
          jsx(RunningCard, { key: 'run', bump, q: jq, bare: true, quiet: waitingNew.some((p) => !p.j) }),
          // 12-30 使用者：排隊的單看不出在等什麼。4＝qa_runner 的 QA_RUNNER_MAX 預設值（畫面拿不到伺服器實際設定）
          queued.length ? jsx('div', { key: 'qnote', style: { ...muted, fontSize: 12 }, children: `${queued.length} 張排隊中：同時最多跑 4 張（寫測試、補重現測試一次只跑一張），現在 ${jobs.length} 張在跑，前面跑完會自動接` }) : null,
          ...queued.map(row)
        ] }) : null,
        rested.length ? jsx(Section, { key: 'done', at: mustPick.length ? undefined : 'results', icon: 'check', iconColor: TONE.ok, label: '已結束', children: [
          jsx('div', { key: 'list', children: rested.slice(0, jobQ ? 50 : 8).map(doneRow) }),
          rested.length > 8 && !jobQ ? jsx(Details, { key: 'more', label: `再看 ${rested.length - 8} 張`, children: jsx('div', { children: rested.slice(8).map(doneRow) }) }) : null
        ] }) : null,
        !shown.length && jobCat !== 'run' && jobsQ.data && !jobsQ.data.error ? jsx('div', { key: 'none', style: muted, children: jobQ ? `沒有符合「${jobQ}」的工單` : '沒有工單' }) : null
      ] }),
      // 11-24 使用者：問題統一放待處理一頁（含已知缺陷清單），各模組缺陷只放圖表
      // 11-25 使用者：右邊選單把下面空間浪費掉 → 選單改上方一排頁籤、內容整個寬度；待發／已發 issue 分開兩頁
      todo: () => {
        const known = health ? (health.known || []).filter((b) => b.last !== '修好了' && b.last !== '已修好').length : null
        const tabsDef = [
          ['b', 'search', '待核對缺陷', td?.bugs.length, TONE.warn], ['q', 'help', '問題', td?.questions.length, TONE.warn], ['j', 'flag', '工單待決策', td?.jobs.length, TONE.warn],
          null,
          ['iw', 'clock', '待發 issue', td ? (td.tracked || []).length - issued : null, TONE.warn], ['id', 'ext', '已發 issue', td ? issued : null, TONE.ok], ['k', 'alert', '已知缺陷', known, TONE.fail],
          null,
          ['up', 'refresh', '更版', newVer ? '有新版' : '', TONE.info]
        ]
        const bar = jsx('div', { key: 'tabs', style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }, children: tabsDef.map((x, i) => !x
          ? jsx('span', { key: 'sep' + i, style: { width: 1, height: 22, background: 'rgba(127,127,127,.35)', margin: '0 6px' } })
          : jsxs('button', { key: x[0], type: 'button', className: `qa-pill${todoAct === x[0] ? ' on' : ''}`, onClick: () => setTodoTab(x[0]), style: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 13 }, children: [
            jsx(Icon, { key: 'i', name: x[1], size: 14, color: todoAct === x[0] ? 'currentColor' : x[4] }), x[2], jsx('b', { key: 'n', style: { color: todoAct === x[0] ? 'inherit' : x[3] ? x[4] : 'var(--ui-text-tertiary)' }, children: x[3] ?? '—' })
          ] })) })
        const label = { b: '待核對缺陷', q: '問題', j: '工單待決策', k: '已知缺陷', iw: '待發 issue', id: '已發 issue', up: '更版' }[todoAct]
        return jsxs('div', { key: 's1', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14 }, children: [
          jsxs('div', { key: 'bq', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }, children: [bar, jsx(SearchBox, { key: 'q', value: todoQ2, onChange: setTodoQ2, placeholder: `查${label}`, style: { marginLeft: 'auto' } })] }),
          jsx(Section, { key: 't', at: 'todo', icon: todoAct === 'k' ? 'alert' : todoAct === 'iw' ? 'clock' : todoAct === 'id' ? 'ext' : todoAct === 'up' ? 'refresh' : 'inbox', iconColor: todoAct === 'k' ? TONE.fail : undefined, label, children: todoAct === 'k'
            ? (health ? jsx(KnownList, { ctx, known: health.known || [], q: todoQ2 }) : jsx(Loading, {}))
            : todoAct === 'up' ? jsx(ReleaseView, { ctx, q: todoQ2 })
            : jsx(TodoBlock, { ctx, bare: true, tab: todoAct, setTab: setTodoTab, q: todoQ2 }) })
        ] })
      },
      map: () => jsx(Section, { key: 's4', at: 'map', icon: 'package', label: '模組狀態', children: jsx(RoundCard, { ctx, health, only: 'known', noList: true }) }),
      // 固定流程圖（在跑的步驟亮燈）＋最近 AI 判斷。12-02：沒有員工，AI 只在流程節點被叫（規則在各節點的 skill）
      staff: () => jsx('div', { key: 'st', style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }, children: jsx(FlowBoard, { ctx }) }),
    }
    return jsx(Page, { children: [
      // 11-24 使用者：一頁太亂 → 分頁；環境狀態每頁都在最上面（12-29：麵包屑跟頁籤講同一件事，拿掉）
      // 11-24：窄的時候導覽會掉到內容上面，sticky 會蓋住內容 → 窄時改成橫排、不黏
      jsx('div', { key: 'cols', className: 'qa-cols-w', children: jsxs('div', { className: 'qa-cols', children: [
        jsx('nav', { key: 'nav', className: 'qa-navcol', children: NAV.map(([k, label, icon, n, warn, fresh]) =>
          jsxs('button', { key: k, type: 'button', className: `qa-nav${sec === k ? ' on' : ''}`, onClick: () => setSec(k), children: [
            jsx(Icon, { name: icon, size: 15, color: sec === k ? ACC : 'currentColor' }),
            jsx('span', { style: { flex: 1 }, children: label }),
            n ? jsx('span', { style: { fontSize: 11, fontWeight: warn ? 600 : 400, color: typeof warn === 'string' ? warn : warn ? 'var(--ui-yellow)' : 'var(--ui-text-tertiary)' }, children: n }) : null,
            fresh ? jsx('span', { title: `${fresh} 張新結果還沒看`, style: { minWidth: 16, height: 16, padding: '0 4px', boxSizing: 'border-box', borderRadius: 8, background: 'rgb(232,135,72)', color: '#fff', fontSize: 10, fontWeight: 700, lineHeight: '16px', textAlign: 'center' }, children: fresh > 99 ? '99+' : fresh }) : null
          ] })) }),
        jsxs('div', { key: 'main', style: { flex: '1 1 min(640px, 100%)', minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }, children: [
          jsx(SystemBar, { key: 'bar', ctx }),
          (pageOf[sec] || pageOf.jobs)()
        ] })
      ] }) }),

      jsx(UpdateGate, { key: 'update-gate', ctx })
    ] })
  }
  // Hermes 更新中／更新卡在一半（11-26 使用者：更新中就整個系統中間跳彈窗擋住，不要等到寫測試才撞到「AI 沒回答」）。
  // 判斷在 scripts/flow/hermes_update.mjs；查不到（外掛忙、出錯）就不擋，退回原本的行為。更新好了自動消失
  // 怎麼修由 hermes_update.mjs 依平台給（Windows 本機／Linux 容器），畫面不寫死
  function UpdateGate({ ctx }) {
    const q = useQuery({ ...Q, queryKey: ['qa-map', 'hermes-update'], queryFn: () => ctx.rest('/hermes-update', REST), refetchInterval: (x) => (x.state.data?.state && x.state.data.state !== 'ok' ? 5_000 : 15_000) })
    const s = q.data?.state
    if (s !== 'updating' && s !== 'unfinished') return null
    const stuck = s === 'unfinished'
    return jsx('div', { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': stuck ? 'Hermes 更新沒做完' : 'Hermes 正在更新',
      style: { position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(3,10,16,.62)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)' },
      children: jsxs('div', { style: { ...box, width: 'min(440px, 100%)', padding: '20px 22px', display: 'grid', gap: 12 }, children: [
        jsxs('div', { key: 'h', style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [
          jsx('span', { className: stuck ? '' : 'qa-live', style: { width: 10, height: 10, borderRadius: 10, flex: 'none', background: stuck ? TONE.warn : TONE.info } }),
          jsx('span', { style: { ...title, fontSize: 16 }, children: stuck ? 'Hermes 更新沒做完' : 'Hermes 正在更新' })
        ] }),
        stuck
          ? jsxs('div', { key: 'b', style: { display: 'grid', gap: 10, fontSize: 13, color: 'var(--ui-text-primary)' }, children: [
            jsx('div', { key: 'w', children: '更新卡在一半，AI 暫時叫不到：寫測試、看錯誤、寫文件都會失敗，先不要開工單。照下面做完，這個視窗會自己消失：' }),
            jsx('ol', { key: 'o', style: { margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }, children: (q.data?.fix || []).map((t, i) => jsx('li', { children: t }, i)) })
          ] })
          : jsx('div', { key: 'b', style: { fontSize: 13, color: 'var(--ui-text-primary)' }, children: '更新期間 AI 叫不到，先不要開工單或寫測試。通常幾分鐘就好，好了這個視窗會自己消失。' }),
        q.data?.since ? jsx('div', { key: 't', style: muted, children: `從 ${new Date(q.data.since).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })} 開始` }) : null
      ] })
    })
  }

  let openAssign = null

  // 辦公室、儀表板兩個入口都開同一頁（D39）
  // 每一頁拿到的 ctx 都先過這裡（12-18 #26）：所有 API 呼叫只在這一處處理兩件事——
  //   ① 後台做超過 45 秒回 { later: 號碼 }：每 3 秒拿號碼去 /later 問，做完把原本的結果交回呼叫的地方（呼叫端不用知道有轉背景）
  //   ② 後台沒在時間內回（外掛主機 60 秒切斷、網路斷）：丟出一句白話，不顯示主機的英文原文
  //   ③ 後台快取剛被清（按了任何按鈕都會清）、3 秒內讀不完回 { pending, error }：再等幾次；還是沒好就交回上一份讀到的，
  //      不讓整塊換成「還在讀」（12-30 使用者：操作到一半整個畫面爆掉）。畫面在重讀時本來就留著舊的，等新的到了才換
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
  const NO_ANSWER = '後台這次沒在時間內回應（機器忙或剛重開），稍後再試一次'
  const busy = (r) => !!(r?.pending && r.error)
  // 12-31 使用者：沒網路時畫面只寫「讀取失敗：fetch failed」看不懂，要直接說沒網路。
  // 只認「連不上網際網路」的字樣（Node 的 fetch failed、查不到網域）；ECONNREFUSED／EHOSTUNREACH 是連不到受測系統，不算
  const OFFLINE = '沒連上網路，讀不到 Notion／GitHub：請檢查網路，連上後會自動更新'
  const NET_DOWN = /fetch failed|Failed to fetch|NetworkError|ENOTFOUND|EAI_AGAIN|getaddrinfo|ENETUNREACH/i
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false
  const plainNet = (r) => (r?.error && NET_DOWN.test(String(r.error)) ? { ...r, error: OFFLINE } : r)
  const lastGood = new Map()
  const laterCtxs = new WeakMap()
  function laterCtx(ctx) {
    if (!laterCtxs.has(ctx)) {
      const ask = async (path, opts) => {
        try { return plainNet(await ctx.rest(path, opts)) } catch (e) { throw Object.assign(new Error(offline() ? '這台電腦沒連上網路，連上後會自動更新' : NO_ANSWER), { cause: e }) }
      }
      const rest = async (path, opts) => {
        let r = await ask(path, opts)
        for (let i = 0; r?.later && i < 400; i++) { await sleep(3000); r = await ask(`/later?${qs({ id: r.later })}`, opts) } // 最多等 20 分鐘
        if (r?.later) return { error: '還在處理，等一下再按一次看結果' }
        for (let i = 0; busy(r) && i < 5; i++) { await sleep(3000); r = await ask(path, opts) }
        if (busy(r)) return lastGood.get(path) || r
        if (r && !r.error) lastGood.set(path, r)
        return r
      }
      laterCtxs.set(ctx, Object.create(ctx, { rest: { value: rest } }))
    }
    return laterCtxs.get(ctx)
  }
  const Main = ({ ctx }) => jsx(MainPage, { ctx: laterCtx(ctx) })
  return { DashboardPage: Main, OfficePage: Main, MainPage: Main }
}
