此模組提供 IP Pool 的查詢與管理，分為 Public Pool 與 Private Pool 兩個頁籤。

[[toc]]

---

# 主要功能說明

進入頁面預設顯示 Public Pool。上方的頁籤可切換到 Private Pool。

![一開始的畫面](/esmanageapi/media/markdown/IPAM行動網路管理/img/UCRXmybP.png)

## 頁籤

上方有 **Public Pool**、**Private Pool** 兩個頁籤，點文字即可切換。

![頁籤](/esmanageapi/media/markdown/IPAM行動網路管理/img/2zH6vmco.png)

## Public Pool 卡片

每張卡片顯示一個網段、配發來源標籤（固網配發或行網配發）、用量條，以及已配發與剩餘的比例。標「固網配發」的是固網在 [IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc) 以業務類型「行動網路」配過來的；標「行網配發」的是在 [IPAM行動網路管理 › TWNIC Pool › 行動網路](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/7134140e721b056d4d9e22b8f2b0eb6aa0b90366c471ee29b527272f63dd8819) 建立的，卡片說明顯示「System-generated mobile source projection.」是系統自動產生的文字，屬正常。

![卡片](/esmanageapi/media/markdown/IPAM行動網路管理/img/rNcDeLpC.png)

點卡片上的 **已配發** 連結，會跳到 [行動網路配發](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/26ada75d2d583076bcd52d70e7c7e7b43d3fbe35ae46718d813c842fa0b7354e)，只列出這個網段的配發。這些 Public Pool 就是行動網路配發外部網路 Pool 的選項。

## Private Pool

### NE 群組清單

左邊列出各 NE 群組，每個群組下方顯示已配發與剩餘比例。點群組名稱，右邊的列表會切換成該群組的網段。群組來自 [IPAM行動網路管理 › 系統設定](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/5dd7b4391cc6ce22c510eca341502033e12f9d33ce985531ff963ffda72eb56f) 的網段群組；這裡的 Private Pool 是 [IPAM行動網路管理 › 行動網路配發](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/26ada75d2d583076bcd52d70e7c7e7b43d3fbe35ae46718d813c842fa0b7354e) UE Pool 的選項。

![NE 群組清單](/esmanageapi/media/markdown/IPAM行動網路管理/img/xwspz4fB.png)

### 列表

右邊的表格欄位依序為：勾選框、Private Pool（網段）、NE區域、使用率、建立日期、狀態、功能。勾選一列後，工具列會出現 **批次刪除**。

![Private Pool 列表](/esmanageapi/media/markdown/IPAM行動網路管理/img/0Fd54qRP.png)

### 列上的功能按鈕

每一列最右邊有三個圖示按鈕，由左到右為 **複製**、**編輯**、**刪除**。

![列上的功能按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/GRSnJ6wb.png)

#### 複製

按列上的複製圖示，開啟「新增 Private Pool」視窗，並帶入這一列的設定。改起始網段後儲存，就能快速建一組相似的網段。

![複製按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/ZC4ccpKH.png)

![新增 Private Pool（帶入設定）](/esmanageapi/media/markdown/IPAM行動網路管理/img/UDcEeFg1.png)

#### 編輯

按列上的編輯圖示，開啟「編輯 Private Pool」視窗，可修改群組、NE 區域、備註與啟用狀態，按 **儲存** 生效。

![編輯按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/OwYgtpEQ.png)

![編輯 Private Pool](/esmanageapi/media/markdown/IPAM行動網路管理/img/roITSOpi.png)

#### 刪除

按列上的刪除圖示，出現「確認刪除？」，按 **確認** 後刪除，畫面顯示「刪除成功」。

![刪除按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/4yAaqTvb.png)

![刪除確認](/esmanageapi/media/markdown/IPAM行動網路管理/img/m2v0dNZ3.png)

![刪除成功](/esmanageapi/media/markdown/IPAM行動網路管理/img/3TaLICcG.png)

# 按鈕功能

## IPv4、IPv6

工具列左邊的 **IPv4**、**IPv6** 兩顆按鈕，用來切換要顯示的網段類型。

![IPv4、IPv6](/esmanageapi/media/markdown/IPAM行動網路管理/img/3p14SyB5.png)

切到 **IPv6** 會列出 IPv6 網段。

![IPv6 網段](/esmanageapi/media/markdown/IPAM行動網路管理/img/tQ5EeYZO.png)

## 搜尋

搜尋框的提示文字是「請輸入欲搜尋的網段」，輸入網段即可篩選列表。搜尋框右側是進階篩選圖示。Public Pool 與 Private Pool 的搜尋框相同。

![搜尋列](/esmanageapi/media/markdown/IPAM行動網路管理/img/oFO1MtKA.png)

## 匯出資料

把目前頁籤的網段清單下載成 Excel。

![匯出資料](/esmanageapi/media/markdown/IPAM行動網路管理/img/5W9cXWwO.png)

## 進階篩選

按搜尋框右側的進階篩選圖示，開啟篩選面板。

**Public Pool 頁籤：**

可依配發來源、建立時間篩選，按 **清除** 或 **確認**。

![Public Pool 進階篩選](/esmanageapi/media/markdown/IPAM行動網路管理/img/0lnFo4Nc.png)

**Private Pool 頁籤：**

可依區域、狀態、建立時間篩選，按 **清除** 或 **確認**。

![Private Pool 進階篩選](/esmanageapi/media/markdown/IPAM行動網路管理/img/ntAfqp4q.png)

## 新增

在 Private Pool 按 **新增**，開啟「新增 Private Pool」視窗：

1. 選擇 **NE 區域**。
2. 填寫 **起始網段**，選擇 **CIDR** 與 **網段數量**。
3. 視需要填寫 **備註**。
4. 按 **儲存**。

視窗下方的分配預覽會列出將建立的網段。

![新增按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/0wZQfJxt.png)

![新增 Private Pool](/esmanageapi/media/markdown/IPAM行動網路管理/img/Zdr1H2YJ.png)

儲存後，畫面顯示「資料新增成功」，列表會多出新的網段。

![資料新增成功（紅框為提示，列表框出新增的網段）](/esmanageapi/media/markdown/IPAM行動網路管理/img/gG5Hhb8i.png)

## 批次刪除

在 Private Pool 勾選列表中的網段，工具列會出現 **批次刪除**。勾選後按 **批次刪除** 並確認，勾選的網段會一起刪除。

![批次刪除按鈕](/esmanageapi/media/markdown/IPAM行動網路管理/img/O0ZyvPOE.png)

![批次刪除確認](/esmanageapi/media/markdown/IPAM行動網路管理/img/VWN7e6VF.png)
