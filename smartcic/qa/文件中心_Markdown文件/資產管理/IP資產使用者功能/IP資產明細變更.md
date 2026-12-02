此模組提供使用者查閱與維護 IP 資產資料的功能，協助使用者更新資產資訊並確保資料一致性。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現 IP 資產資料，使用者可針對單筆 IP 進行資料維護與更新。

![圖片](/esmanageapi/media/markdown/img/25C2OG1w.png)

## 編輯

用於變更單筆 IP 資產的明細內容，包含基本資訊與使用狀態相關欄位。按下編輯後會開啟明細變更視窗，讓使用者更新資料並儲存。

![圖片](/esmanageapi/media/markdown/資產管理/img/NEZgi2ej.png)

此編輯畫面用來更新該筆 IP 的資產明細資料，包含 **Hostname、作業系統、防毒軟體、設備型態（實體/虛擬）、機房位置、系統名稱與系統用途** 等資訊，並可同步維護外部資料來源狀態欄位（例如 **GCB、WSUS、Rapid7、SIEM、Nmap**）。完成後按下 **儲存** 即套用至該筆 IP。

![圖片](/esmanageapi/media/markdown/資產管理/img/BTDIU8UM.png)

## 匯出

用於將目前清單結果匯出為 Excel 檔案，方便離線保存或後續彙整。匯出內容會以目前清單顯示的結果為準；匯出的格式可以拿來參考用在匯入的檔案。

![圖片](/esmanageapi/media/markdown/資產管理/img/B5OZsAYv.png)

## 匯入

以 Excel 的檔案批次匯入多個 IP 資產明細變更；格式可以參考匯出的檔案格式。

![圖片](/esmanageapi/media/markdown/資產管理/img/ujhXoZ4m.png)

# 按鈕功能

提供額外的輔助功能，協助你快速定位清單資料。此區操作只會影響**目前清單的查詢結果**。

## 進階搜尋

當資料筆數較多時，可使用「進階搜尋」依條件快速篩選。你可以依 **IP**、**Hostname** 以及 **一級維運 / 二級維運** 等條件查詢，快速找到需要變更的 IP 資產明細。

![圖片](/esmanageapi/media/markdown/img/YZid0vc4.png)
