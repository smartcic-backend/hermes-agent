// 自動化測試外掛的網頁版（hermes dashboard，http://127.0.0.1:9137/qa-map）：儀表板、辦公室兩個頁籤。
// 畫面跟桌面版共用 ../../ui.js；這支只放網頁版的轉接：
//   jsx／jsxs → React.createElement；useQuery → 下面的小 hook（網頁版 SDK 沒有 react-query）；
//   ctx.rest → SDK.fetchJSON('/api/plugins/qa-map' + path)（自動帶驗證）；ctx.os.openExternal → window.open。
// 網頁版是一般 <script>（不是 ES module），不能 import；SDK 從 window.__HERMES_PLUGIN_SDK__ 拿。
// 下面「// @@include ../../ui.js」那行由 員工/hermes/setup.mjs 同步時換成 ui.js 全文；repo 這份不能直接給瀏覽器載。
(function () {
  'use strict'
  const SDK = window.__HERMES_PLUGIN_SDK__
  if (!SDK || !window.__HERMES_PLUGINS__) return
  const React = SDK.React
  const { useState, useEffect, useRef } = SDK.hooks

  // react/jsx-runtime 的 jsx(type, props, key)：children 已經在 props 裡，createElement 吃得下
  const jsx = (type, props, key) => React.createElement(type, key === undefined ? props : { ...props, key })
  const jsxs = jsx

  // react-query useQuery 的最小版：queryFn、refetchInterval（數字／false／(q) => 數字）、refetch；queryKey 變了就重抓。
  // 失敗不重試（跟桌面版 retry:false 一樣），靠 refetchInterval 下一輪再抓；錯誤時保留上一次的 data。
  function useQuery({ queryKey, queryFn, refetchInterval }) {
    const [st, setSt] = useState({ data: undefined, error: null, isLoading: true })
    const fn = useRef(queryFn)
    fn.current = queryFn
    const every = useRef(refetchInterval)
    every.current = refetchInterval
    const last = useRef({ data: undefined, error: null })
    const run = async () => {
      try {
        const data = await fn.current()
        last.current = { data, error: null }
        setSt({ data, error: null, isLoading: false })
      } catch (error) {
        last.current = { data: last.current.data, error }
        setSt((s) => ({ data: s.data, error, isLoading: false }))
      }
    }
    const key = JSON.stringify(queryKey || [])
    useEffect(() => {
      let alive = true
      let timer = null
      const loop = async () => {
        await run()
        if (!alive) return
        const ms = typeof every.current === 'function' ? every.current({ state: last.current }) : every.current
        if (ms) timer = setTimeout(loop, ms)
      }
      loop()
      return () => { alive = false; clearTimeout(timer) }
    }, [key])
    return { ...st, refetch: run }
  }

  // ctx.rest 的 timeoutMs：逾時丟「did not answer」，畫面會顯示「資料還在讀、會自動再試」（跟桌面版 504 同一句）
  const rest = (p, opts) => {
    const call = SDK.fetchJSON(`/api/plugins/qa-map${p}`)
    if (!opts?.timeoutMs) return call
    return Promise.race([call, new Promise((_, reject) => setTimeout(() => reject(new Error(`plugin 'qa-map' did not answer within ${Math.round(opts.timeoutMs / 1000)}s`)), opts.timeoutMs))])
  }
  // 看板模式（D49）工單連結是 hermes://kanban/<看板>[/<卡>]：先替看板頁選好看板（它記在 localStorage），再切過去（同一個網頁儀表板的 /kanban 頁籤）
  const openExternal = (url) => {
    const m = String(url).match(/^hermes:\/\/kanban\/([^/#?]+)/)
    if (!m) return window.open(url, '_blank', 'noopener')
    try { localStorage.setItem('hermes.kanban.selectedBoard', m[1]) } catch { /* 私密視窗：進去再自己選 */ }
    window.location.assign('/kanban')
  }
  const ctx = { rest, os: { openExternal } }

  // @@include ../../ui.js

  // 今日進度的「開始 →」要切頁：網頁版是同一頁的兩個頁籤，切頁籤就好
  let setTabFromGuide = null
  const navigate = (page) => { if (setTabFromGuide) setTabFromGuide(page) }
  const { MainPage } = makeQaMapUI({ jsx, jsxs, useState, useEffect, useRef, useQuery, Button: SDK.components.Button, navigate })

  // 桌面版主題變數（--ui-*）網頁版沒有：對到網頁儀表板的顏色，沒有的給中性色
  const THEME = {
    '--ui-bg-editor': 'transparent',
    '--ui-bg-elevated': 'var(--color-card, rgba(127,127,127,.06))',
    '--ui-bg-chrome': 'rgba(127,127,127,.10)',
    '--ui-stroke-secondary': 'var(--color-border, rgba(127,127,127,.35))',
    '--ui-stroke-tertiary': 'rgba(127,127,127,.20)',
    '--ui-text-primary': 'var(--color-card-foreground, currentColor)',
    '--ui-text-secondary': 'var(--color-text-secondary, currentColor)',
    '--ui-text-tertiary': 'var(--color-muted-foreground, rgba(127,127,127,.95))',
    '--ui-accent': 'var(--color-primary, #6366f1)',
    '--ui-yellow': '#F2C879',
    '--ui-blue': '#90B9D3', // 灰調藍（平台美感規則：不用高飽和）
    '--ui-green': '#C5E2CB'
  }
  // D39：只有一頁（五區），不再分辦公室／儀表板頁籤
  function QaMapPage() {
    return jsx('div', { style: { ...THEME, display: 'flex', flexDirection: 'column', minHeight: '100%' }, children: jsx('div', { style: { flex: 1, minHeight: 0 }, children: jsx(MainPage, { ctx }) }) })
  }

  window.__HERMES_PLUGINS__.register('qa-map', QaMapPage)
})()
