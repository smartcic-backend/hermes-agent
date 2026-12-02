此模組提供 FW 規則相關資料的檢視與盤點功能，協助使用者依稽核事件查看規則內容，並可針對 Source / Destination / Service 等物件進行明細查閱。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用來進行防火牆 Rule 的盤點與確認作業。你可以先選擇稽核事件，再透過搜尋條件篩選 Rule 清單，並針對每筆 Rule 的連線資訊（Source / Destination / Service）進行檢視與編輯。

![圖片](/esmanageapi/media/markdown/img/TZ6Y4fbp.png)

## 稽核事件

用於切換要盤點的稽核事件，選擇後清單會顯示該事件所包含的 Rule 資料。

![圖片](/esmanageapi/media/markdown/img/OzTVNBC1.png)

## Source / Destination / Service 明細

在 Rule 清單中，點選 Source、Destination、Service 的物件可開啟明細視窗，查看該物件的詳細設定（例如 host、network、service-tcp、address-range 等資訊）。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/pxGYkjo4.png)

## Group 明細

當 Rule 物件為 **group** 類型時，會以表單方式呈現群組內容，並可透過上方的**關鍵字搜尋**快速查找群組內的資料。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/1BY3knYB.png)

# 按鈕功能

## 進階搜尋

當資料筆數較多時，可使用「進階搜尋」依條件快速篩選。你可以依 Rule 名稱、確認狀態、啟用狀態、確認者/部門、不保留原因，以及觸發數量是否為 0 等條件查詢。

![圖片](/esmanageapi/media/markdown/img/FjHvnP7Q.png)
