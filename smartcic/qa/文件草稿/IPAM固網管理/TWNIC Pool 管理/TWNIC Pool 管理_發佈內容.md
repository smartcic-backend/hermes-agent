此模組提供公司向 TWNIC 申請到的公有 IP 網段（TWNIC Pool）的管理功能。Pool 建好後，才能在 [IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc) 從 Pool 切出網段配發出去。

[[toc]]

---

# 主要功能說明

此頁以**卡片**列出所有 TWNIC Pool，每張卡片顯示 Pool 網段、已配發百分比與各服務類別所佔的比例，可在此新增、編輯 Pool。

![一開始的畫面](/esmanageapi/media/markdown/IPAM固網管理/img/KVrrJzdC.png)

## 固定網路／行動網路頁籤

切換要管理的 Pool 類型：

- **固定網路**：固網用的 Pool，到 [IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc) 切網段配發。
- **行動網路**：行網用的 Pool。建好後會自動出現在 [IPAM行動網路管理 › IP Pool管理 › Public Pool](http://10.11.233.89/markdown/#/IPAM%E8%A1%8C%E5%8B%95%E7%B6%B2%E8%B7%AF%E7%AE%A1%E7%90%86/5b4224016d4de26af4207cec79776eec6eaef227cd7ca8ec133dc5a4b2b5c57e)，標籤是「行網配發」。

![頁籤](/esmanageapi/media/markdown/IPAM固網管理/img/eAqNy6lh.png)

**行動網路頁籤：**

![行動網路頁籤](/esmanageapi/media/markdown/IPAM固網管理/img/Y7DWy238.png)

## Pool 卡片

每張卡片顯示：

- **網段**：Pool 的網段與 CIDR，例如 198.18.64.0/20。
- **備註**、**申請時間**、**業務部門**。
- **啟用／停用**：目前狀態。
- **已配發 %／剩餘 %**：進度條與百分比。
- **服務類別比例**：各服務類別（IA、FTTX、IDC 等）佔此 Pool 的比例；項目較多時按 **展開** 看全部。

點卡片上的 **已配發** 連結，固定網路頁籤的卡片會跳到 [IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc)，只列出從這個 Pool 切出的配發（例如點 198.18.64.0/20，列表只剩 198.18.64.0/20 切出的網段）。

![Pool 卡片](/esmanageapi/media/markdown/IPAM固網管理/img/YkSHpE9R.png)

按卡片上的 **展開**，會列出全部的服務類別比例，再按 **收合** 回到原來的樣子：

![展開後的卡片](/esmanageapi/media/markdown/IPAM固網管理/img/nbjnc9MO.png)

### 編輯

![編輯按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/jFu0MS3e.png)

按卡片右上角的編輯圖示，開啟「編輯固定網路 TWNIC Pool」視窗。**IP Pool 與 CIDR 建立後不能修改**（灰色），可修改業務部門、備註、啟用狀態與申請時間，按 **確定** 儲存。

![編輯Pool](/esmanageapi/media/markdown/IPAM固網管理/img/wr68bLnE.png)

# 按鈕功能

## IPv4／IPv6

切換顯示 IPv4 或 IPv6 的 Pool。

![IPv4／IPv6](/esmanageapi/media/markdown/IPAM固網管理/img/CKk3uqdw.png)

**IPv6 頁籤：**

![IPv6 列表](/esmanageapi/media/markdown/IPAM固網管理/img/q5GXZq8m.png)

## 搜尋

在搜尋框輸入網段關鍵字，篩選要顯示的 Pool。

![搜尋](/esmanageapi/media/markdown/IPAM固網管理/img/zMKcRRV9.png)

## 進階篩選

按搜尋框右端的篩選圖示，設定條件篩選 Pool；按 **確認** 套用、按 **清除** 清空條件。

![進階篩選](/esmanageapi/media/markdown/IPAM固網管理/img/qcwFIFDA.png)

## 匯出資料

將目前頁籤的 Pool 清單下載成 Excel 檔。

![匯出資料](/esmanageapi/media/markdown/IPAM固網管理/img/3w0dqdB8.png)

## 新增Pool

![新增Pool 按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/7KC8KZ4n.png)

按 **新增Pool** 開啟新增視窗：

1. 填 **IP Pool** 的起始網段，在右側 **/** 填 CIDR。
2. 選 **業務部門**（選項在 [IPAM固網管理 › 系統設定](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/d35be9f3fb1ef3fd543e801d04570ce4b4a6cfec7a2380a899487489b327f1d4) 維護），視需要填 **備註**。
3. 按 **確定**。

![新增Pool](/esmanageapi/media/markdown/IPAM固網管理/img/34HzizmU.png)

新增成功會出現提示，新的 Pool 會出現在卡片列表中：

![新增成功](/esmanageapi/media/markdown/IPAM固網管理/img/Fw3AFMsb.png)

![新增後的卡片](/esmanageapi/media/markdown/IPAM固網管理/img/4qzGEkSi.png)
