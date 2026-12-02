此模組提供各部門內部使用的私有 IP 網段（SD Private Pool）的建立、編輯、刪除與匯出。此網段與行動網路配發的 UE Pool 無關。

[[toc]]

---

# 主要功能說明

此頁依部門列出私有 IP 網段。

![一開始的畫面](/esmanageapi/media/markdown/IPAM行動網路管理/img/zsqepvCk.png)

## 部門頁籤

切換部門：**IP網路部**、**固定網路部**、**NT & SITC**、**RAN**、**CS**、**TST**、**Other**。

![部門頁籤](/esmanageapi/media/markdown/IPAM行動網路管理/img/Gw7s1R8F.png)

## Pool 列表

每一列是一段私有網段，欄位有 **Private Pool**、**建立日期**、**說明**、**功能**。列最左邊有勾選框，表頭的勾選框可全選。點 **Private Pool** 欄位標題可排序。

![Pool 列表](/esmanageapi/media/markdown/IPAM行動網路管理/img/L7oxp1Y6.png)

### 編輯

![編輯按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/8MU1Q2yJ.png)

按 **編輯** 圖示，可修改 **說明**；**部門** 建立後不能修改（灰色）。

![編輯視窗](/esmanageapi/media/markdown/IPAM行動網路管理/img/7uDMIgE9.png)

### 刪除

![刪除按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/r7zfLlm8.png)

按 **刪除** 圖示，會出現確認框，按 **確認** 後這段網段會從列表移除，並出現「刪除成功」。

![刪除確認](/esmanageapi/media/markdown/IPAM行動網路管理/img/L3ZXnAop.png)

![刪除成功](/esmanageapi/media/markdown/IPAM行動網路管理/img/aXzHiaRf.png)

# 按鈕功能

## 搜尋

在搜尋框輸入網段，篩選列表。

![搜尋](/esmanageapi/media/markdown/IPAM行動網路管理/img/GKMDQGXY.png)

## 進階篩選

按搜尋框右端的篩選圖示，可輸入 **說明** 關鍵字，或設定 **建立日期** 區間，按 **確認** 套用、按 **清除** 清空條件。

![進階篩選](/esmanageapi/media/markdown/IPAM行動網路管理/img/9pHo0Yt0.png)

## 批次刪除

勾選一列或多列後，工具列會出現 **批次刪除**，按下並確認後，勾選的網段會一起刪除。

![批次刪除](/esmanageapi/media/markdown/IPAM行動網路管理/img/6grfEgFZ.png)

![批次刪除確認](/esmanageapi/media/markdown/IPAM行動網路管理/img/dtslKHW4.png)

## 匯出資料

按 **匯出資料**，在「SD 私有網路匯出資料」視窗的 **資料匯出** 下拉選擇方式，按 **確定匯出** 下載 Excel 檔。

![匯出資料](/esmanageapi/media/markdown/IPAM行動網路管理/img/Am20epho.png)

![匯出對話框](/esmanageapi/media/markdown/IPAM行動網路管理/img/BUIlf98J.png)

- **依部門匯出資料**：只匯出目前所在部門的網段。
- **交叉比對匯出資料**：把各部門的網段排成一張對照表，每段一列；目前有網段的部門各佔一欄，沒有網段的部門不會出現；網段屬於哪個部門，就在那個部門的欄位顯示它的說明。

![交叉比對匯出檔的範例](/esmanageapi/media/markdown/IPAM行動網路管理/img/SGiOuXYL.png)

## 新增 Pool

按 **新增 Pool**，開啟「新增 SD Private Pool」視窗：

![新增 Pool 按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/ZbB2aqwF.png)

1. 選 **部門**，填 **起始網段**。
2. 選 **大小**，填 **網段數量**。
3. 下方「分配預覽」會列出將建立的網段，按 **儲存**。

![新增 Pool 視窗](/esmanageapi/media/markdown/IPAM行動網路管理/img/btrGPbrt.png)

新增成功會出現提示：

![新增成功](/esmanageapi/media/markdown/IPAM行動網路管理/img/hJDDLHFQ.png)
