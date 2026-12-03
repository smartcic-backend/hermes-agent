此模組提供 PGW 的 APN 設定查詢與維護，可新增、複製、編輯、刪除 APN 設定。這裡設好的 PGW＋APN 才能在 [IPAM行動網路管理 › 行動網路配發](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/26ada75d2d583076bcd52d70e7c7e7b43d3fbe35ae46718d813c842fa0b7354e) 使用。

[[toc]]

---

# 主要功能說明

左邊是 PGW 清單，右邊是選取的 PGW 底下的 APN 列表。預設顯示第一台 PGW；要看其他 PGW，點左邊的 PGW 名稱即可。

![一開始的畫面](/esmanageapi/media/markdown/IPAM行動網路管理/img/1CwdUn2i.png)

## PGW 清單

左邊列出所有 PGW 名稱（來自 [IPAM行動網路管理 › 系統設定](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/5dd7b4391cc6ce22c510eca341502033e12f9d33ce985531ff963ffda72eb56f) 的 PGW 類別）。點選後，右邊的 APN 列表會切換成該 PGW 的內容。

上方的 **搜尋關鍵字** 可輸入 PGW 名稱快速找到。

![PGW 清單](/esmanageapi/media/markdown/IPAM行動網路管理/img/jZOksYeE.png)

## APN 列表

右邊的表格列出這台 PGW 底下每一組 APN 的設定，也就是行動網路配發 PGW、APN 下拉可選的組合。

![APN 列表](/esmanageapi/media/markdown/IPAM行動網路管理/img/lyaOlz4I.png)

## 列上的功能按鈕

每一列最右邊有三個圖示按鈕，由左到右為 **複製**、**編輯**、**刪除**。

![列上的功能按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/y79c1Aij.png)

在列表的 **啟用狀態** 開關上點一下，就會直接啟用或停用這組 APN。

### 複製

![複製按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/YfqfSsF0.png)

按 **複製**，開啟「新增 PGW」視窗並帶入這一列的設定。改 APN 後按 **儲存**，就能快速建一組相似的設定。

![複製開出的新增視窗](/esmanageapi/media/markdown/IPAM行動網路管理/img/3PVEVDlw.png)

### 編輯

![編輯按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/7CTLLHRy.png)

按 **編輯**，開啟「編輯 PGW」視窗，修改後按 **儲存**。

![編輯 PGW](/esmanageapi/media/markdown/IPAM行動網路管理/img/y5Tyvp8m.png)

### 刪除

![刪除按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/rC0mmjQO.png)

按 **刪除** 並確認後，這組 APN 設定會從列表移除，畫面顯示「刪除成功」。

![刪除確認](/esmanageapi/media/markdown/IPAM行動網路管理/img/kIfPs0jY.png)

![刪除成功](/esmanageapi/media/markdown/IPAM行動網路管理/img/se8yAWG9.png)

# 按鈕功能

## 搜尋條件

![搜尋列](/esmanageapi/media/markdown/IPAM行動網路管理/img/mGfMkWNd.png)

按 **搜尋條件** 右端的篩選圖示，設定條件篩選 APN 列表；按 **確認** 套用、按 **清除** 清空條件。

![搜尋條件](/esmanageapi/media/markdown/IPAM行動網路管理/img/7uq2Dpt9.png)

## 新增

按 **新增**，開啟「新增 PGW」視窗：

1. 在 **PGW** 確認要新增的設備。
2. 在 **APN** 選擇要設定的 APN（必填）。選項來自系統設定的 APN (ip-pool)，若尚未建立，請先至該處新增。
3. 視需要選擇 **配發方式**、RADIUS、VAS 等欄位。**配發方式** 決定這組在行動網路配發能用一般、直接或內部配發；RADIUS、VAS 的選項也來自系統設定，若尚未建立，請先至該處新增。
4. 按 **儲存**。

同一台 PGW 下，APN 不可重複。

![新增 PGW](/esmanageapi/media/markdown/IPAM行動網路管理/img/QRCukcNi.png)

按 **＋** 可以再加一組 APN 欄位，一次新增多組設定；按該組右下角的刪除鈕可以移除那一組。

![加一組 APN](/esmanageapi/media/markdown/IPAM行動網路管理/img/mAEY3spE.png)

儲存後，畫面顯示「資料新增成功」，列表會多出一列（紅框為新增的 twm.iot）。

![資料新增成功](/esmanageapi/media/markdown/IPAM行動網路管理/img/T79ZGcF2.png)
