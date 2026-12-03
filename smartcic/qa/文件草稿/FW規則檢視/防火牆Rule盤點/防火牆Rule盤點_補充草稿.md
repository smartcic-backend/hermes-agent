此模組提供 FW 規則相關資料的檢視與盤點功能，協助使用者依稽核事件查看規則內容，並可針對 Source / Destination / Service 等物件進行明細查閱。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用來進行防火牆 Rule 的盤點與確認作業。你可以先選擇稽核事件，再透過搜尋條件篩選 Rule 清單，並針對每筆 Rule 的連線資訊（Source / Destination / Service）進行檢視與編輯。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/MhdFtwu2.png)
## 稽核事件

用於切換要盤點的稽核事件，選擇後清單會顯示該事件所包含的 Rule 資料。

![圖片](/esmanageapi/media/markdown/img/OzTVNBC1.png)

## Source / Destination / Service 明細

在 Rule 清單中，點選 Source、Destination、Service 的物件可開啟明細視窗，查看該物件的詳細設定（例如 host、network、service-tcp、address-range 等資訊）。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/pxGYkjo4.png)

## Group 明細

當 Rule 物件為 **group** 類型時，會以表單方式呈現群組內容，並可透過上方的**關鍵字搜尋**快速查找群組內的資料。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/1BY3knYB.png)

## 撤銷

<!-- 依據：前端程式碼（已確認的列：不保留隱藏、保留改成「撤銷」icon-recycle）；本次截圖 01、02；按下後的動作取自程式碼 updateFwConfirm 送出的欄位 -->
用於撤銷已確認 Rule 的確認紀錄。只有已經確認過的 Rule 才會出現此按鈕（橘色回收圖示）；尚未確認的 Rule 顯示的是 **保留**、**不保留** 按鈕。

![撤銷按鈕](01-撤銷按鈕.png)

按下後會跳出提示視窗「確認要撤銷確認紀錄嗎？」。按 **確認** 會清除這筆 Rule 的確認紀錄（確認狀態、是否保留、確認者、確認部門與確認時間），並顯示「撤銷確認紀錄成功」，這筆 Rule 會回到未確認狀態，可重新選擇保留或不保留；按 **取消** 則不撤銷。

![撤銷確認](02-撤銷確認.png)

## 相關協辦單

<!-- 依據：前端程式碼（comments 動作 icon-list「相關協辦單」→ 開啟「<Rule 名稱> - 相關表單」視窗）；本次截圖 03、04（人名已打馬賽克） -->
用於查看這筆 Rule 相關的協辦單（清單圖示）。

![相關協辦單按鈕](03-相關協辦單按鈕.png)

按下後會開啟「〔Rule 名稱〕 - 相關表單」視窗，列出這筆 Rule 的 **協辨單號**、**負責人**、**確認者**、**確認時間**、**狀態**、**保留原因** 與 **備註**；按 **關閉** 離開。

![相關協辦單視窗](04-相關協辦單視窗.png)

# 按鈕功能

## 進階搜尋

當資料筆數較多時，可使用「進階搜尋」依條件快速篩選。你可以依 Rule 名稱、確認狀態、啟用狀態、確認者/部門、不保留原因，以及觸發數量是否為 0 等條件查詢。


![圖片](/esmanageapi/media/markdown/FW規則檢視/img/XMhPHEJb.png)

## 匯出資料
將目前稽核事件的盤點結果匯出成 Excel 檔，供離線查閱、彙整或回覆稽核使用。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/CC5wHoY0.png)