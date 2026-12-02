此模組提供設備 Loopback IP 的配發，以及 WAN 服務（甲端、乙端互連 IP）的管理功能。配發前需先在 [IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc) 配出子類別為 **Loopback** 或 **WAN** 的網段，當作來源。

[[toc]]

---

# 主要功能說明

此頁列出已配發的 Loopback IP 與 WAN 服務，可在此新增、編輯、取消。

![一開始的畫面](/esmanageapi/media/markdown/IPAM固網管理/img/iet4hMlC.png)

## Loopback 服務／WAN 服務頁籤

切換要管理的項目：

- **Loopback 服務**：配發給設備當作識別用的單一 IP（/32）。
- **WAN 服務**：配發給一條互連線路的網段（例如 /30），甲端、乙端各用一個 IP。

![頁籤](/esmanageapi/media/markdown/IPAM固網管理/img/t2MRKIBZ.png)

## Loopback 列表

每一列是一個 Loopback IP，欄位有 **IP Address**、**區域**、**用途**、**狀態**。

### 展開明細

按列最左邊的箭頭，可看到來源網段、說明、建立日期。

![Loopback 展開明細](/esmanageapi/media/markdown/IPAM固網管理/img/UJvHqm4L.png)

### 編輯

![編輯按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/G4a3SeLa.png)

按 **編輯** 圖示，可修改 **NE 區域**、**用途**、**說明**；**來源網段與 IP Address 不能修改**。

![編輯視窗](/esmanageapi/media/markdown/IPAM固網管理/img/aoVBQoXn.png)

### 取消

![取消按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/BY7rsU8W.png)

按 **取消** 並確認後，這筆 Loopback 配發就會取消，這個 IP 可以再配給其他設備。

![取消確認](/esmanageapi/media/markdown/IPAM固網管理/img/Vow4zNmD.png)

## WAN 服務列表

切到 **WAN 服務** 頁籤，每一列是一條 WAN 線路，欄位有 **WAN 配發網段**、**區域**、**甲端**（IP、Device、Port）、**乙端**（IP、Device、Port）、**用途**、**狀態**。

![WAN 服務](/esmanageapi/media/markdown/IPAM固網管理/img/zqHqU43K.png)

### 展開明細

按列最左邊的箭頭，可看到來源網段、說明、建立日期。

![WAN 展開明細](/esmanageapi/media/markdown/IPAM固網管理/img/PbJgZ2X0.png)

### 編輯

![編輯按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/mB4rKQi4.png)

按 **編輯** 圖示，可修改 **NE 區域**、**甲端 IP**、**乙端 IP**、**Device**、**Port**、**用途**、**說明**；**網段來源與配發網段（含 /30）不能修改**。

![編輯 WAN 服務視窗](/esmanageapi/media/markdown/IPAM固網管理/img/i0NNkljs.png)

### 取消

![取消按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/hNVDgZyC.png)

按 **取消** 並確認後，這條 WAN 配發就會取消，這段網段可以再配給其他線路。

![取消確認](/esmanageapi/media/markdown/IPAM固網管理/img/58lJN1Aw.png)

取消後會出現「取消成功」，這一列就不會再出現在列表上。

![取消後的列表](/esmanageapi/media/markdown/IPAM固網管理/img/3pFjimmd.png)

# 按鈕功能

## IPv4／IPv6

切換顯示 IPv4 或 IPv6。IPv6 的欄位與操作跟 IPv4 相同。

![IPv4／IPv6](/esmanageapi/media/markdown/IPAM固網管理/img/h8qHisJP.png)

**IPv6 頁籤（Loopback 服務）：**

![IPv6 列表](/esmanageapi/media/markdown/IPAM固網管理/img/S15hhdl6.png)

## 區域

依區域（全區、內湖、中和、台中、高雄）篩選列表；區域選項在 [IPAM固網管理 › 系統設定](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/d35be9f3fb1ef3fd543e801d04570ce4b4a6cfec7a2380a899487489b327f1d4) 的「區域」類別維護。

![區域](/esmanageapi/media/markdown/IPAM固網管理/img/aPxaenNO.png)

## 搜尋

在搜尋框輸入關鍵字篩選列表，兩個頁籤可搜尋的內容不同。

**Loopback 服務頁籤：** 輸入 IP Address。

![Loopback 服務頁籤搜尋框](/esmanageapi/media/markdown/IPAM固網管理/img/mFJvYD6g.png)

**WAN 服務頁籤：** 輸入配發網段。

![WAN 服務頁籤搜尋框](/esmanageapi/media/markdown/IPAM固網管理/img/gWzksvmH.png)

搜尋框內的標籤（例如「狀態：已配發」）是目前套用的篩選條件，按 × 可清除。

## 進階篩選

按搜尋框右端的篩選圖示，開啟進階篩選，可設定更多條件，按 **確認** 套用、按 **清除** 清空條件。

**Loopback 服務頁籤：**
![Loopback 進階篩選](/esmanageapi/media/markdown/IPAM固網管理/img/Ce2U91KB.png)

**WAN 服務頁籤：**

![WAN 進階篩選](/esmanageapi/media/markdown/IPAM固網管理/img/QNLAGNPs.png)

## 匯出資料

將目前頁籤的清單下載成 Excel 檔。

![匯出資料](/esmanageapi/media/markdown/IPAM固網管理/img/z1i9qfsl.png)

## 新增配發

![新增配發按鈕](/esmanageapi/media/markdown/IPAM固網管理/img/H9GDUBn5.png)

依目前所在的頁籤，開啟「新增 Loopback 服務」或「新增 WAN 服務」視窗。

### 新增 Loopback 服務

1. 選 **NE 區域**（選項在 [IPAM固網管理 › 系統設定](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/d35be9f3fb1ef3fd543e801d04570ce4b4a6cfec7a2380a899487489b327f1d4) 的「區域」類別維護）。
2. 選 **來源網段**（選項會標示可配百分比）。來源網段是 [IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc) 中子類別為 **Loopback** 的配發；下拉是空的時，要先去那頁配一段子類別為 Loopback 的網段。
3. 點選要用的 IP（系統會先自動選好）。
4. 填 **用途**、**說明**，按 **確定**。

![新增 Loopback](/esmanageapi/media/markdown/IPAM固網管理/img/n1WyEKk8.png)

### 新增 WAN 服務

1. 選 **網段來源**：[IPAM固網管理 › 固定網路配發](http://10.11.233.89/markdown/#/IPAM%E5%9B%BA%E7%B6%B2%E7%AE%A1%E7%90%86/2217f5fac2884f04be4efb7a18b38ca31bc5551a289a0ef76e1763055e6a77cc) 中子類別為 **WAN** 的配發網段，例如 203.0.113.48/28；下拉是空的時，要先去那頁配一段子類別為 WAN 的網段。
2. 點選下方一段可用的網段，系統會自動帶入 **甲端 IP** 與 **乙端 IP**。
3. 選 **NE 區域**，填甲端與乙端的 **Device**、**Port**。
4. 填 **用途**、**說明**，按 **確定**。

![新增 WAN](/esmanageapi/media/markdown/IPAM固網管理/img/CjStf62g.png)
