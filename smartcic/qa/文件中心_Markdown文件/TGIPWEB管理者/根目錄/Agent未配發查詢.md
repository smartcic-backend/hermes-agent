此模組提供 TGIPWEB 管理者針對 Agent 資料的管理功能，協助管理者查找「未配發」的 Agent 資產，並可查看 Agent 明細與刪除不需要的資料。

[[toc]]

- [基本表單功能說明](http://10.11.233.86/markdown/#/%E5%9F%BA%E6%9C%AC%E5%8A%9F%E8%83%BD%E4%BB%8B%E7%B4%B9/4eadad7c251cfd9f8cd3fb4fcc97089b8949bbad6173863715256658206c3ab9)

---

# 主要功能說明

此頁以清單方式呈現未配發的 Agent 資料（例如 IPAddress、Hostname、作業系統、建立/更新時間），管理者可開啟 Agent 明細查看詳細資訊，並可刪除單筆或批次刪除不需要的 Agent 資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/ChsW22w4.png)

## Agent資料

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/d2BjRSHL.png)

用於查看單筆 Agent 的明細資訊。點選清單中的 **Agent資料** 後會開啟明細頁，並以下列三個頁籤呈現：

### 基本資料

顯示該主機的基本硬體/系統與 Agent 版本資訊（例如 Hostname、CPU 核心數、記憶體、廠牌/型號、開機時間、序號、系統架構、系統類型/類別、作業系統與版本、位元等）。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/AYs7vy90.png)

### 資安查核

顯示資安檢查項目的啟用狀態與結果（例如 NTP、Share Check、Password Complexity 等），用於快速確認相關資安檢核是否有資料回報。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/cWRhdrD4.png)

### 詳細資料

以「項目名稱」分類呈現 Agent 回報的詳細資料；點選左側項目後，右側會顯示該項目的內容明細，方便逐項查看。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/gDylR9LQ.png)

## 刪除

用於移除單筆 Agent 資料。
	
![圖片](/esmanageapi/media/markdown/img/8i1333D9.png)

點擊後會有彈跳視窗警告使用者是否刪除此筆 Agent 資料。

![圖片](/esmanageapi/media/markdown/img/rInzAstw.png)

## 批次刪除

可勾選多筆資料後，一次對勾選的項目進行「刪除已選」操作。表頭的勾選框可 **全選目前表單** 的資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/90hNz4hB.png)

# 按鈕功能

## 進階搜尋

用於以條件篩選未配發 Agent 清單（例如 IP、Hostname 等），協助快速找到目標資料。

![圖片](/esmanageapi/media/markdown/TGIPWEB管理者/img/cK68y4JR.png)