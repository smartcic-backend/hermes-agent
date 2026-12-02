此模組提供 FW 規則相關資料的檢視與管理功能，協助管理者設定並同步防火牆 Rule 資料，並可查看同步結果與統計資訊。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁用來管理防火牆 Rule 的同步作業與同步紀錄。你可以在清單中查看每次同步事件的基本資訊（對應防火牆、AccessLayer 名稱、建立者/時間等），並可新增、複製、編輯或刪除同步事件。

![圖片](/esmanageapi/media/markdown/img/zVldAU3N.png)

## 新增

用於新增一筆防火牆 Rule 同步事件。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/CNsp2WZW.png)

進入後即可設定稽核事件、描述與要同步的防火牆/條件等內容後儲存，建立同步設定。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/uOXk8eo2.png)

## 同步狀態

![圖片](/esmanageapi/media/markdown/img/blI0EhWv.png)

用於查看該筆同步事件的執行結果與詳細資料。點選同步狀態後會開啟明細視窗，並分為三個頁籤呈現：

### 同步資料

顯示本次同步的結果摘要，包含同步訊息、Policy 名稱、同步時間、Rule 統計（例如協辦單號數量、Rule 總數量）與防火牆物件統計（例如 host、network、service-tcp、service-udp、address-range 等）。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/2Dr45ic9.png)

### 部門統計

以部門為單位彙整本次同步的 Rule 數量，方便快速查看各部門所涉及的規則規模。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/8FMJbNag.png)

### 使用者統計

以使用者為單位彙整本次同步的 Rule 數量，並顯示帳號、部門與顯示名稱，方便追蹤各使用者相關的規則數量分布。

![圖片](/esmanageapi/media/markdown/FW規則檢視/img/Ao2aQX6d.png)

## 複製

用於快速建立一筆與既有同步事件設定相同的新同步事件，減少重複設定時間。

![圖片](/esmanageapi/media/markdown/資產管理/img/crg5ZRcx.png)

按下 **複製** 後會進入新增畫面，並自動帶入原同步事件的設定內容，使用者可再依需求調整後按下 **儲存** 建立新同步事件。



## 編輯

用於修改既有同步事件的設定內容。儲存後會直接影響該筆同步事件的設定。

![圖片](/esmanageapi/media/markdown/資產管理/img/XQDLooEg.png)

按下 **編輯** 後會開啟修改畫面，並自動帶入原同步事件的設定內容，使用者可再依需求調整後按下 **儲存** 編輯同步事件。



## 刪除

用於移除該筆同步事件。刪除後該同步事件將不再執行，請確認不再需要後再操作。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆同步事件資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批量刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/img/3HzemqSu.png)