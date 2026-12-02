// 自動化測試的兩頁：儀表板（11-12 問題地圖併入）、辦公室，放在 Hermes 桌面版側欄。
// 資料：ctx.rest → dashboard/plugin_api.py → 平台 API（分類邏輯只在平台）＋Hermes 看板。
// trace、截圖、Notion 用系統瀏覽器開（trace 含登入資訊，只在本機開，不上傳）。
import {
  Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  useQuery, ROUTES_AREA, SIDEBAR_NAV_AREA, host
} from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'
import { useEffect, useRef, useState } from 'react'

// 畫面在 ../ui.js（跟網頁版共用）；這支只放桌面版才有的東西。下一行由 員工/hermes/setup.mjs 同步時換成 ui.js 全文
// @@include ../ui.js

// 今日進度的「開始 →」要切頁：桌面版用 host.navigate 走側欄同一組路由
const navigate = (page) => host.navigate(page === 'office' ? '/qa-office' : '/qa-dashboard')
const { DashboardPage, OfficePage } = makeQaMapUI({ jsx, jsxs, useState, useEffect, useRef, useQuery, Button, navigate })

export default {
  id: 'qa-map',
  name: '自動化測試',
  register(hostCtx) {
    // 看板模式（D49）工單連結是 hermes://kanban/<看板>：切到桌面版自己的看板頁（看板頁沒有「開某張卡」的網址，選哪個看板它自己記）
    const ctx = Object.create(hostCtx)
    Object.defineProperty(ctx, 'os', { value: { ...hostCtx.os, openExternal: (url) => (/^hermes:\/\/kanban\//.test(String(url)) ? host.navigate('/kanban') : hostCtx.os.openExternal(url)) } })
    hostCtx.registerMany([
      { id: 'dashboard', area: ROUTES_AREA, data: { path: '/qa-dashboard' }, render: () => jsx(DashboardPage, { ctx }) },
      { id: 'office', area: ROUTES_AREA, data: { path: '/qa-office' }, render: () => jsx(OfficePage, { ctx }) },
      { id: 'page', area: ROUTES_AREA, data: { path: '/qa-map' }, render: () => jsx(DashboardPage, { ctx }) },
      // D39：側欄只留一個入口（三個路徑都開同一頁，舊連結不會壞）
      { id: 'nav-dashboard', area: SIDEBAR_NAV_AREA, data: { path: '/qa-dashboard', label: '自動化測試', codicon: 'dashboard' } }
    ])
  }
}
