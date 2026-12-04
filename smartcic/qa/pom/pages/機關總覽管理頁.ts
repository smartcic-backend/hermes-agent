// 由 scripts/pom-gen/gen_pom.mjs 產生（2026-11-24）。要改請改資料或產生器再重產，不要手改這個檔。
// 來源：錄製腳本 2 支、探索結果 有、實際打開頁面驗證 有。
// 需要人確認的項目見 pom/review/機關總覽管理.md。這裡沒有任何 expect——斷言只寫在測試裡。
import type { Page } from '@playwright/test';
import { ListPage, type ListPageConfig } from '../lib/ListPage';

export const 機關總覽管理設定: ListPageConfig = {
  "path": "/gcb/#/orgManage",
  "listApi": "/assetsmanagerapi/assetsmanager/assets-inspect-data/agg-query/",
  "statusParam": null,
  "tabs": {},
  "filterOpener": ".AdvanceFilter button.el-button.is-text.el-tooltip__trigger",
  "textFields": {
    "請輸入 IP": null,
    "請輸入 Hostname": null,
    "請輸入作業系統": null
  },
  "selectFields": {
    "負責人": null
  },
  "rowActions": {},
  "pageButtons": [
    "機關管理",
    "機關設備管理"
  ],
  "dialogs": {
    "機關管理": {
      "fields": [
        {
          "name": "請輸入欲搜尋的機關名稱",
          "kind": "text",
          "unlabeled": true,
          "role": "textbox",
          "ariaName": "請輸入欲搜尋的機關名稱"
        }
      ],
      "buttons": [
        "",
        "",
        "新增機關",
        "",
        "",
        "",
        "1~5列 / 共5列",
        "1~0列 / 共0列",
        "1~4列 / 共4列"
      ]
    },
    "新增機關資訊": {
      "fields": [
        {
          "name": "機關OID",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 機關OID"
        },
        {
          "name": "機關名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 機關名稱"
        },
        {
          "name": "資產群組",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 資產群組"
        }
      ],
      "buttons": [
        "取消",
        "儲存"
      ]
    },
    "編輯機關資訊": {
      "fields": [
        {
          "name": "機關OID",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 機關OID"
        },
        {
          "name": "機關名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 機關名稱"
        },
        {
          "name": "資產群組",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 資產群組"
        }
      ],
      "buttons": [
        "取消",
        "儲存"
      ]
    },
    "提醒｜刪除": {
      "fields": [],
      "buttons": [
        "取消",
        "確認"
      ]
    },
    "機關設備管理": {
      "fields": [
        {
          "name": "機關OID",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 機關OID ："
        },
        {
          "name": "機關名稱",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 機關名稱 ："
        },
        {
          "name": "資產群組",
          "kind": "text",
          "required": true,
          "role": "textbox",
          "ariaName": "* 資產群組 ："
        },
        {
          "name": "輸入關鍵字查詢 ~ 輸入關鍵字查詢",
          "kind": "checkbox",
          "unlabeled": true
        },
        {
          "name": "未配置設備 0/2182",
          "role": "checkbox",
          "ariaName": "未配置設備 0/2182"
        },
        {
          "name": "輸入關鍵字查詢",
          "role": "textbox",
          "ariaName": "輸入關鍵字查詢"
        },
        {
          "name": "10.0.1.204 ISSC1TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "10.0.1.204 ISSC1TNES ianpeng 彭英樹"
        },
        {
          "name": "10.0.19.30 CO23504-MD-PC peterhhlin 林欣勳",
          "role": "checkbox",
          "ariaName": "10.0.19.30 CO23504-MD-PC peterhhlin 林欣勳"
        },
        {
          "name": "10.0.23.100 mrfcho1-mrfc-2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.0.23.100 mrfcho1-mrfc-2 vincenwu 吳志誠"
        },
        {
          "name": "10.0.23.101 mrfcho1-mrfc-1 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.0.23.101 mrfcho1-mrfc-1 vincenwu 吳志誠"
        },
        {
          "name": "10.0.23.102 mrfcho1-mrfc-2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.0.23.102 mrfcho1-mrfc-2 vincenwu 吳志誠"
        },
        {
          "name": "10.0.23.103 mrfcho1-mrfp-3 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.0.23.103 mrfcho1-mrfp-3 vincenwu 吳志誠"
        },
        {
          "name": "10.0.23.104 mrfcho1-mrfp-4 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.0.23.104 mrfcho1-mrfp-4 vincenwu 吳志誠"
        },
        {
          "name": "10.0.23.129 cscfcho1-oam1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.129 cscfcho1-oam1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.130 cscfcho1-oam2 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.130 cscfcho1-oam2 whchen 陳汶河"
        },
        {
          "name": "10.0.23.131 cscfcho1-oam1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.131 cscfcho1-oam1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.133 cscfcho1-cif1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.133 cscfcho1-cif1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.134 cscfcho1-cif2 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.134 cscfcho1-cif2 whchen 陳汶河"
        },
        {
          "name": "10.0.23.135 cscfcho1-cif1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.135 cscfcho1-cif1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.145 cmrepocho1-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.145 cmrepocho1-1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.146 cmrepocho1-2 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.146 cmrepocho1-2 whchen 陳汶河"
        },
        {
          "name": "10.0.23.147 cmrepocho1-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.147 cmrepocho1-1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.153 cmrepocho1-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.153 cmrepocho1-1 whchen 陳汶河"
        },
        {
          "name": "10.0.23.154 cmrepocho1-2 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.23.154 cmrepocho1-2 whchen 陳汶河"
        },
        {
          "name": "10.0.23.168 ENUMCHO1-master01 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.0.23.168 ENUMCHO1-master01 alanlin 林國鈞"
        },
        {
          "name": "10.0.23.169 ENUMCHO1-edge01 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.0.23.169 ENUMCHO1-edge01 alanlin 林國鈞"
        },
        {
          "name": "10.0.23.170 ENUMCHO1-edge02 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.0.23.170 ENUMCHO1-edge02 alanlin 林國鈞"
        },
        {
          "name": "10.0.23.171 ENUMCHO1-master02 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.0.23.171 ENUMCHO1-master02 alanlin 林國鈞"
        },
        {
          "name": "10.0.23.184 ENUMCHO1-master01 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.0.23.184 ENUMCHO1-master01 alanlin 林國鈞"
        },
        {
          "name": "10.0.23.187 ENUMCHO1-master02 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.0.23.187 ENUMCHO1-master02 alanlin 林國鈞"
        },
        {
          "name": "10.0.25.33 subprovcho1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.25.33 subprovcho1 whchen 陳汶河"
        },
        {
          "name": "10.0.25.34 subprovcho1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.0.25.34 subprovcho1 whchen 陳汶河"
        },
        {
          "name": "10.0.88.1 lrc1vm44 null null",
          "role": "checkbox",
          "ariaName": "10.0.88.1 lrc1vm44 null null"
        },
        {
          "name": "10.177.53.37 jce-ems-wk-12-ubuntu yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "10.177.53.37 jce-ems-wk-12-ubuntu yifanwu 吳仡釩"
        },
        {
          "name": "10.177.53.38 jce-ems-wk-13-ubuntu yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "10.177.53.38 jce-ems-wk-13-ubuntu yifanwu 吳仡釩"
        },
        {
          "name": "10.32.10.67 B114032-CPPortal-01 jamescnwang 王俊男",
          "role": "checkbox",
          "ariaName": "10.32.10.67 B114032-CPPortal-01 jamescnwang 王俊男"
        },
        {
          "name": "10.32.10.69 B114032-CPPortal-02 jamescnwang 王俊男",
          "role": "checkbox",
          "ariaName": "10.32.10.69 B114032-CPPortal-02 jamescnwang 王俊男"
        },
        {
          "name": "10.32.10.71 B114032-CPBackup-01 jamescnwang 王俊男",
          "role": "checkbox",
          "ariaName": "10.32.10.71 B114032-CPBackup-01 jamescnwang 王俊男"
        },
        {
          "name": "10.32.10.72 C11401-CPTIP-01 jamescnwang 王俊男",
          "role": "checkbox",
          "ariaName": "10.32.10.72 C11401-CPTIP-01 jamescnwang 王俊男"
        },
        {
          "name": "10.32.1.102 nmstrap03 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.102 nmstrap03 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.103 nmstrap04 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.103 nmstrap04 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.111 snmpforward01 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "10.32.1.111 snmpforward01 abelpan 潘柏安"
        },
        {
          "name": "10.32.1.112 snmpforward02 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "10.32.1.112 snmpforward02 abelpan 潘柏安"
        },
        {
          "name": "10.32.1.146 nmsalarm02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.146 nmsalarm02 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.147 nmsap04 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.147 nmsap04 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.148 nmstrap02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.148 nmstrap02 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.149 nmstrap01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.149 nmstrap01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.153 nmsap05 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.153 nmsap05 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.159 netflow3 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.159 netflow3 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.160 netflow9 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.160 netflow9 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.165 nmsalarm01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.165 nmsalarm01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.167 nmsap01-RH dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.167 nmsap01-RH dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.174 nmsap04-RH-BK dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.174 nmsap04-RH-BK dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.187 fflownbi3 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.187 fflownbi3 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.197 netflow2 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.197 netflow2 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.198 netflow8 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.198 netflow8 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.220 fflownbi2 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.220 fflownbi2 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.221 flowdcn01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.221 flowdcn01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.224 netflow19 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.224 netflow19 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.225 netflow_qa jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.225 netflow_qa jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.227 ansible02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.227 ansible02 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.232 NTMS-Dev jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.232 NTMS-Dev jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.233 FNMSAP12 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.233 FNMSAP12 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.30 fflownbi5 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.30 fflownbi5 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.31 fflownbi6 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.31 fflownbi6 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.32 QAnew dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.32 QAnew dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.50 netflow75_qa jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.50 netflow75_qa jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.1.85 nmsm4000 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.1.85 nmsm4000 dennishuang 黃室儒"
        },
        {
          "name": "10.32.1.89 flowdcn02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.1.89 flowdcn02 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.3.101 CO11401-CCTV01 eroslin 林相得",
          "role": "checkbox",
          "ariaName": "10.32.3.101 CO11401-CCTV01 eroslin 林相得"
        },
        {
          "name": "10.32.3.102 CO11401-CCTV02 eroslin 林相得",
          "role": "checkbox",
          "ariaName": "10.32.3.102 CO11401-CCTV02 eroslin 林相得"
        },
        {
          "name": "10.32.31.133 ISSN1TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "10.32.31.133 ISSN1TNES ianpeng 彭英樹"
        },
        {
          "name": "10.32.37.10 FNINOAMP2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.10 FNINOAMP2 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.14 FNINDB2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.14 FNINDB2 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.3 FNINAP1 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.3 FNINAP1 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.4 FNINAP2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.4 FNINAP2 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.6 FNINDB1 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.6 FNINDB1 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.7 FNINDB2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.7 FNINDB2 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.8 FNINOAMP1 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.8 FNINOAMP1 vincenwu 吳志誠"
        },
        {
          "name": "10.32.37.9 FNINOAMP2 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "10.32.37.9 FNINOAMP2 vincenwu 吳志誠"
        },
        {
          "name": "10.32.9.102 nmsdb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.102 nmsdb01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.103 nmsdb02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.103 nmsdb02 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.107 dispatchdb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.107 dispatchdb01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.108 dispatchdb02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.108 dispatchdb02 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.114 netperfdb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.114 netperfdb01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.115 netperfdb02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.115 netperfdb02 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.124 nmslogdcn02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.124 nmslogdcn02 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.125 nmslogdcn03 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.125 nmslogdcn03 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.130 aluoms1 alixgee 葛建宏",
          "role": "checkbox",
          "ariaName": "10.32.9.130 aluoms1 alixgee 葛建宏"
        },
        {
          "name": "10.32.9.135 aluoms2 alixgee 葛建宏",
          "role": "checkbox",
          "ariaName": "10.32.9.135 aluoms2 alixgee 葛建宏"
        },
        {
          "name": "10.32.9.18 ntmsap01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.18 ntmsap01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.195 dispatchdb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.195 dispatchdb01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.204 dispatch-ap01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.204 dispatch-ap01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.214 NOC11407-OCOM-EMS2 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.214 NOC11407-OCOM-EMS2 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.239 netperfdb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.239 netperfdb01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.240 nmsdb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.240 nmsdb01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.43 nmslogdcn01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.43 nmslogdcn01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.44 cmcp_ap02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.44 cmcp_ap02 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.59 cmcp_ap01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.59 cmcp_ap01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.64 nmsftp01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "10.32.9.64 nmsftp01 dennishuang 黃室儒"
        },
        {
          "name": "10.32.9.71 cmcpdb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.71 cmcpdb01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.72 cmcpdb02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.72 cmcpdb02 jiffyhuang 黃俊清"
        },
        {
          "name": "10.32.9.83 TNMS01 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "10.32.9.83 TNMS01 jeffliao 廖昌哲"
        },
        {
          "name": "10.32.9.92 cmcpdb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "10.32.9.92 cmcpdb01 jiffyhuang 黃俊清"
        },
        {
          "name": "10.64.0.172 CO40804DOOR01 johnnyyang 楊勝興",
          "role": "checkbox",
          "ariaName": "10.64.0.172 CO40804DOOR01 johnnyyang 楊勝興"
        },
        {
          "name": "10.64.0.23 CO40804-DOOR02 johnnyyang 楊勝興",
          "role": "checkbox",
          "ariaName": "10.64.0.23 CO40804-DOOR02 johnnyyang 楊勝興"
        },
        {
          "name": "10.64.0.35 TFN-Client-10 alexmhchen 陳明孝",
          "role": "checkbox",
          "ariaName": "10.64.0.35 TFN-Client-10 alexmhchen 陳明孝"
        },
        {
          "name": "10.64.13.50 H54007-HMI01 jimmyhung 洪傳明",
          "role": "checkbox",
          "ariaName": "10.64.13.50 H54007-HMI01 jimmyhung 洪傳明"
        },
        {
          "name": "10.64.13.51 H54007-CCTV01 jimmyhung 洪傳明",
          "role": "checkbox",
          "ariaName": "10.64.13.51 H54007-CCTV01 jimmyhung 洪傳明"
        },
        {
          "name": "10.96.0.138 TWM-DCN-138 asachen 陳力榮",
          "role": "checkbox",
          "ariaName": "10.96.0.138 TWM-DCN-138 asachen 陳力榮"
        },
        {
          "name": "10.96.9.173 CO80603-CCTV01 jonathanchen 陳建能",
          "role": "checkbox",
          "ariaName": "10.96.9.173 CO80603-CCTV01 jonathanchen 陳建能"
        },
        {
          "name": "172.18.101.167 sTIP-TEST-Map melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.167 sTIP-TEST-Map melvinkung 龔永安"
        },
        {
          "name": "172.18.101.168 stip-db1 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.168 stip-db1 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.169 stip-db2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.169 stip-db2 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.170 stip-db2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.170 stip-db2 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.171 stip-dg melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.171 stip-dg melvinkung 龔永安"
        },
        {
          "name": "172.18.101.174 sTIP-PROD-Map1 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.174 sTIP-PROD-Map1 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.175 sTIP-PROD-Map2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.175 sTIP-PROD-Map2 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.176 sTIP-PROD-Addr1 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.176 sTIP-PROD-Addr1 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.177 sTIP-PROD-Addr2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.101.177 sTIP-PROD-Addr2 melvinkung 龔永安"
        },
        {
          "name": "172.18.101.184 ipmg03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.101.184 ipmg03 rubychen 陳倢縈"
        },
        {
          "name": "172.18.104.103 IPM202201 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.104.103 IPM202201 melvinkung 龔永安"
        },
        {
          "name": "172.18.104.106 splunk-logtest gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.106 splunk-logtest gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.107 IPS-Manager alixgee 葛建宏",
          "role": "checkbox",
          "ariaName": "172.18.104.107 IPS-Manager alixgee 葛建宏"
        },
        {
          "name": "172.18.104.15 IP-DLC-EMS01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.104.15 IP-DLC-EMS01 dennishuang 黃室儒"
        },
        {
          "name": "172.18.104.16 IP-DLC-EMS02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.104.16 IP-DLC-EMS02 dennishuang 黃室儒"
        },
        {
          "name": "172.18.104.161 vans-tg-ap1 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.104.161 vans-tg-ap1 samsonyao 姚希仁"
        },
        {
          "name": "172.18.104.162 vans-tg-db1 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.104.162 vans-tg-db1 samsonyao 姚希仁"
        },
        {
          "name": "172.18.104.17 IP-DLC-EMS01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.104.17 IP-DLC-EMS01 dennishuang 黃室儒"
        },
        {
          "name": "172.18.104.33 splunk-msui-01 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.33 splunk-msui-01 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.34 splunk-msui-02 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.34 splunk-msui-02 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.50 DCN-TGIPWEB-TEST ansonwang 王聖安",
          "role": "checkbox",
          "ariaName": "172.18.104.50 DCN-TGIPWEB-TEST ansonwang 王聖安"
        },
        {
          "name": "172.18.104.51 DCN-TGIPWEB-PROD ansonwang 王聖安",
          "role": "checkbox",
          "ariaName": "172.18.104.51 DCN-TGIPWEB-PROD ansonwang 王聖安"
        },
        {
          "name": "172.18.104.54 splunk-manager-02 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.54 splunk-manager-02 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.55 splunk-forwarder-13 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.55 splunk-forwarder-13 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.56 splunk-forwarder-14 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.56 splunk-forwarder-14 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.57 splunk-search-11 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.57 splunk-search-11 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.58 splunk-search-12 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.58 splunk-search-12 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.59 splunk-index-master-201 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.59 splunk-index-master-201 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.60 splunk-index-201 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.60 splunk-index-201 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.61 splunk-index-202 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.61 splunk-index-202 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.62 splunk-deploy-server-02 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.62 splunk-deploy-server-02 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.63 splunk-forwarder-15 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.63 splunk-forwarder-15 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.64 splunk-forwarder-16 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.64 splunk-forwarder-16 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.65 splunk-forwarder-17 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.65 splunk-forwarder-17 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.66 splunk-deploy-server-01 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.66 splunk-deploy-server-01 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.67 splunk-index-203 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.67 splunk-index-203 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.77 splunk-index-109 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.77 splunk-index-109 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.78 splunk-index-110 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.78 splunk-index-110 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.79 splunk-forwarder-10 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.79 splunk-forwarder-10 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.104.80 splunk-forwarder-11 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.104.80 splunk-forwarder-11 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.107.10 NEO-GTA-FS01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.107.10 NEO-GTA-FS01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.107.193 MDVPN01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.107.193 MDVPN01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.107.194 MDVPN02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.107.194 MDVPN02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.107.196 NiRMWeb1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.107.196 NiRMWeb1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.107.197 NiRMData1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.107.197 NiRMData1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.107.198 NiRMDB1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.107.198 NiRMDB1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.107.3 NiRM-Data-03 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.107.3 NiRM-Data-03 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.107.4 NiRM-Data-04 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.107.4 NiRM-Data-04 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.107.6 NOPSCAN abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.107.6 NOPSCAN abelpan 潘柏安"
        },
        {
          "name": "172.18.107.8 NEO-GTA-WEB01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.107.8 NEO-GTA-WEB01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.107.9 NEO-GTA-RPO01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.107.9 NEO-GTA-RPO01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.108.1 IPMETL700 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.1 IPMETL700 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.100 MLAP-Web_APP samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.100 MLAP-Web_APP samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.101 MLAP-MAP_Server samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.101 MLAP-MAP_Server samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.102 MLAP-NodeJS samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.102 MLAP-NodeJS samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.103 MLAP-ES samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.103 MLAP-ES samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.104 MLAP-SMS_API samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.104 MLAP-SMS_API samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.105 MLAP-PRTG samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.105 MLAP-PRTG samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.106 TGMDBSQL1 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.106 TGMDBSQL1 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.114 TGMDBAP1 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.114 TGMDBAP1 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.115 TGMDBAP2 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.115 TGMDBAP2 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.116 TGMDBFSW gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.116 TGMDBFSW gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.117 TGMDBSQL1 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.117 TGMDBSQL1 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.118 TGMDBSQL2 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.118 TGMDBSQL2 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.119 TGMDBAP3 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.119 TGMDBAP3 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.120 TGMDBSQL3 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.120 TGMDBSQL3 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.121 TGMDBSQL1 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.121 TGMDBSQL1 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.122 TGMDBAP2 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.108.122 TGMDBAP2 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.108.123 IPMETL302 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.123 IPMETL302 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.124 IPMETL303 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.124 IPMETL303 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.125 IPMETL304 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.125 IPMETL304 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.126 IPMETL305 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.126 IPMETL305 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.127 TACM-QA06 raytseng 曾緯誠",
          "role": "checkbox",
          "ariaName": "172.18.108.127 TACM-QA06 raytseng 曾緯誠"
        },
        {
          "name": "172.18.108.145 JCEAI6 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.108.145 JCEAI6 ianpeng 彭英樹"
        },
        {
          "name": "172.18.108.153 ESBVM8 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.153 ESBVM8 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.154 ESBVM9 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.154 ESBVM9 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.157 ESBVM12 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.157 ESBVM12 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.158 ESBVM13 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.158 ESBVM13 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.159 5grtm01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.159 5grtm01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.160 5grtm02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.160 5grtm02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.178 AIDB-00 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.178 AIDB-00 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.179 AIAP-00 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.179 AIAP-00 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.180 AIAP-01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.180 AIAP-01 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.181 AIAP-02 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.181 AIAP-02 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.183 APISERVER rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.183 APISERVER rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.184 API5GAPP00 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.184 API5GAPP00 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.185 IPMETL306 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.185 IPMETL306 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.186 IPMETL402 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.186 IPMETL402 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.187 IPMETL405 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.187 IPMETL405 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.188 IPMETL406 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.188 IPMETL406 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.189 IPMETL1000 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.189 IPMETL1000 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.190 IPMETL601 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.190 IPMETL601 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.191 IPMETL22 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.191 IPMETL22 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.192 IPMETL213 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.192 IPMETL213 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.193 IPMETL214 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.193 IPMETL214 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.194 IPMETL301 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.194 IPMETL301 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.195 IPMETL307 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.195 IPMETL307 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.196 IPMETL308 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.196 IPMETL308 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.197 IPMETL309 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.197 IPMETL309 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.198 IPMETL310 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.198 IPMETL310 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.199 IPMETL311 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.199 IPMETL311 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.2 IPMETL701 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.2 IPMETL701 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.200 IPMETL312 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.200 IPMETL312 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.201 IPMETL315 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.201 IPMETL315 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.202 IPMETL316 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.202 IPMETL316 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.203 IPMETL319 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.203 IPMETL319 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.204 IPMETL320 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.204 IPMETL320 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.205 IPMETL600 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.205 IPMETL600 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.206 IPMETL21 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.206 IPMETL21 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.207 IPMETL23 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.207 IPMETL23 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.208 IPMETL24 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.208 IPMETL24 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.209 IPMETL29 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.209 IPMETL29 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.210 IPMETL210 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.210 IPMETL210 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.211 IPMETL212 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.211 IPMETL212 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.212 IPMETL317 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.212 IPMETL317 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.213 IPMETL404 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.213 IPMETL404 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.214 IPMETL900 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.214 IPMETL900 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.215 IPMETL901 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.215 IPMETL901 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.216 IPMETL1001 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.216 IPMETL1001 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.217 IPM5GETL00 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.217 IPM5GETL00 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.218 IPM5GETL06 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.218 IPM5GETL06 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.219 IPM5GETL01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.219 IPM5GETL01 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.220 IPM5GETL02 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.220 IPM5GETL02 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.221 IPM5GETL03 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.221 IPM5GETL03 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.222 IPM5GETL04 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.222 IPM5GETL04 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.223 IPM5GETL05 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.223 IPM5GETL05 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.224 IPM001 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.224 IPM001 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.225 IPM002 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.225 IPM002 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.226 IPM003 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.226 IPM003 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.227 IPM004 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.227 IPM004 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.228 IPM-AIDB-00 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.228 IPM-AIDB-00 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.229 IPM-AIAP-00 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.229 IPM-AIAP-00 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.230 IPM-AIAP-01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.230 IPM-AIAP-01 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.231 IOPSAPP01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.231 IOPSAPP01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.232 IOPSWEB rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.232 IOPSWEB rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.233 IOPSAPP02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.233 IOPSAPP02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.234 IOPSAPP03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.234 IOPSAPP03 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.235 IOPSAPP04 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.235 IOPSAPP04 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.236 IOPSAPP05 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.236 IOPSAPP05 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.237 IOPSAPi00 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.237 IOPSAPi00 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.238 IOPS5GAPP00 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.238 IOPS5GAPP00 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.239 IOPS5GAPP01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.239 IOPS5GAPP01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.240 IOPS5GAPP02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.108.240 IOPS5GAPP02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.108.3 IPMETL702 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.3 IPMETL702 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.4 IPMETL703 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.4 IPMETL703 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.43 TACM-QA01 raytseng 曾緯誠",
          "role": "checkbox",
          "ariaName": "172.18.108.43 TACM-QA01 raytseng 曾緯誠"
        },
        {
          "name": "172.18.108.44 TACM-QA02 andyko 柯昭毅",
          "role": "checkbox",
          "ariaName": "172.18.108.44 TACM-QA02 andyko 柯昭毅"
        },
        {
          "name": "172.18.108.45 TACM-QA03 charlescheng 鄭智鴻",
          "role": "checkbox",
          "ariaName": "172.18.108.45 TACM-QA03 charlescheng 鄭智鴻"
        },
        {
          "name": "172.18.108.46 TACM-QA04 charlescheng 鄭智鴻",
          "role": "checkbox",
          "ariaName": "172.18.108.46 TACM-QA04 charlescheng 鄭智鴻"
        },
        {
          "name": "172.18.108.47 TACM-QA05 vdraychen 陳柏叡(派遣)",
          "role": "checkbox",
          "ariaName": "172.18.108.47 TACM-QA05 vdraychen 陳柏叡(派遣)"
        },
        {
          "name": "172.18.108.48 IPMETL20 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.48 IPMETL20 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.49 IPMETL25 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.49 IPMETL25 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.5 IPMETL800 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.5 IPMETL800 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.6 IPMETL801 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.6 IPMETL801 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.65 IPMETL26 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.65 IPMETL26 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.66 JCEML1 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.108.66 JCEML1 ianpeng 彭英樹"
        },
        {
          "name": "172.18.108.67 JCEML2 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.108.67 JCEML2 ianpeng 彭英樹"
        },
        {
          "name": "172.18.108.68 JCEML3 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.108.68 JCEML3 ianpeng 彭英樹"
        },
        {
          "name": "172.18.108.69 JCEML4 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.108.69 JCEML4 ianpeng 彭英樹"
        },
        {
          "name": "172.18.108.7 IPMETL802 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.7 IPMETL802 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.70 JCEML5 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.108.70 JCEML5 ianpeng 彭英樹"
        },
        {
          "name": "172.18.108.71 CSAI1 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.71 CSAI1 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.72 CSAI2 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.72 CSAI2 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.73 CSAI3 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.73 CSAI3 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.74 CSAI4 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.74 CSAI4 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.75 CSAI5 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.75 CSAI5 samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.8 IPMETL803 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.8 IPMETL803 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.9 IPMETL804 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.9 IPMETL804 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.95 IPMETL300 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.108.95 IPMETL300 melvinkung 龔永安"
        },
        {
          "name": "172.18.108.96 MLAP-Orch samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.96 MLAP-Orch samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.97 MLAP-RT_REDIS samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.97 MLAP-RT_REDIS samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.98 MLAP-NRT_REDIS samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.98 MLAP-NRT_REDIS samsonyao 姚希仁"
        },
        {
          "name": "172.18.108.99 MLAP-MariaDB samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.108.99 MLAP-MariaDB samsonyao 姚希仁"
        },
        {
          "name": "172.18.1.102 newcnmweb01-BK dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.1.102 newcnmweb01-BK dennishuang 黃室儒"
        },
        {
          "name": "172.18.111.100 mrfmqn1-mrfc-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.100 mrfmqn1-mrfc-1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.101 mrfmqn1-mrfc-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.101 mrfmqn1-mrfc-1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.102 mrfmqn1-mrfc-2 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.102 mrfmqn1-mrfc-2 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.103 mrfmqn1-mrfp-3 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.103 mrfmqn1-mrfp-3 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.104 mrfmqn1-mrfp-4 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.104 mrfmqn1-mrfp-4 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.129 cscfmqn1-oam1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.129 cscfmqn1-oam1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.130 cscfmqn1-oam2 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.130 cscfmqn1-oam2 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.131 cscfmqn1-oam1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.131 cscfmqn1-oam1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.133 cscfmqn1-cif1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.133 cscfmqn1-cif1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.134 cscfmqn1-cif2 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.134 cscfmqn1-cif2 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.135 cscfmqn1-cif1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.135 cscfmqn1-cif1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.145 cmrepomqn1-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.145 cmrepomqn1-1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.146 cmrepomqn1-2 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.146 cmrepomqn1-2 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.147 cmrepomqn1-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.147 cmrepomqn1-1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.153 cmrepomqn1-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.153 cmrepomqn1-1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.154 cmrepomqn1-2 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.154 cmrepomqn1-2 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.168 ENUMMQN1-master02 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.168 ENUMMQN1-master02 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.169 ENUMMQN1-edge03 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.169 ENUMMQN1-edge03 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.170 ENUMMQN1-edge04 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.170 ENUMMQN1-edge04 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.184 ENUMMQN1-master02 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.184 ENUMMQN1-master02 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.225 subprovmqn1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.225 subprovmqn1 alanlin 林國鈞"
        },
        {
          "name": "172.18.111.226 subprovmqn1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.111.226 subprovmqn1 alanlin 林國鈞"
        },
        {
          "name": "172.18.1.115 cnmnbiadm jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.18.1.115 cnmnbiadm jiffyhuang 黃俊清"
        },
        {
          "name": "172.18.1.12 cnmnbiadm02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.18.1.12 cnmnbiadm02 jiffyhuang 黃俊清"
        },
        {
          "name": "172.18.1.131 vping1 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.1.131 vping1 dennishuang 黃室儒"
        },
        {
          "name": "172.18.1.132 vping2 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.1.132 vping2 dennishuang 黃室儒"
        },
        {
          "name": "172.18.1.133 vping3 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.1.133 vping3 dennishuang 黃室儒"
        },
        {
          "name": "172.18.1.139 vping4 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.1.139 vping4 dennishuang 黃室儒"
        },
        {
          "name": "172.18.116.1 sdl22y-db-access-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.1 sdl22y-db-access-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.10 sdl22y-db-access-vm9 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.10 sdl22y-db-access-vm9 nickchang 張維恭"
        },
        {
          "name": "172.18.116.11 sdl22y-db-access-vm10 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.11 sdl22y-db-access-vm10 nickchang 張維恭"
        },
        {
          "name": "172.18.116.12 sdl22y-db-access-vm11 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.12 sdl22y-db-access-vm11 nickchang 張維恭"
        },
        {
          "name": "172.18.116.129 sdl12z-db-access-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.129 sdl12z-db-access-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.130 sdl12z-db-access-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.130 sdl12z-db-access-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.131 sdl12z-db-access-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.131 sdl12z-db-access-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.132 sdl12z-db-access-vm3 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.132 sdl12z-db-access-vm3 nickchang 張維恭"
        },
        {
          "name": "172.18.116.133 sdl12z-db-access-vm4 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.133 sdl12z-db-access-vm4 nickchang 張維恭"
        },
        {
          "name": "172.18.116.134 sdl12z-db-access-vm5 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.134 sdl12z-db-access-vm5 nickchang 張維恭"
        },
        {
          "name": "172.18.116.135 sdl12z-db-access-vm6 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.135 sdl12z-db-access-vm6 nickchang 張維恭"
        },
        {
          "name": "172.18.116.136 sdl12z-db-access-vm7 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.136 sdl12z-db-access-vm7 nickchang 張維恭"
        },
        {
          "name": "172.18.116.137 sdl12z-db-access-vm8 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.137 sdl12z-db-access-vm8 nickchang 張維恭"
        },
        {
          "name": "172.18.116.138 sdl12z-db-access-vm9 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.138 sdl12z-db-access-vm9 nickchang 張維恭"
        },
        {
          "name": "172.18.116.139 sdl12z-db-access-vm10 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.139 sdl12z-db-access-vm10 nickchang 張維恭"
        },
        {
          "name": "172.18.116.14 sdl22y-db-storage-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.14 sdl22y-db-storage-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.140 sdl12z-db-access-vm11 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.140 sdl12z-db-access-vm11 nickchang 張維恭"
        },
        {
          "name": "172.18.116.142 sdl12z-db-storage-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.142 sdl12z-db-storage-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.143 sdl12z-db-storage-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.143 sdl12z-db-storage-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.144 sdl12z-db-storage-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.144 sdl12z-db-storage-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.145 sdl12z-db-storage-vm3 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.145 sdl12z-db-storage-vm3 nickchang 張維恭"
        },
        {
          "name": "172.18.116.146 sdl12z-db-storage-vm4 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.146 sdl12z-db-storage-vm4 nickchang 張維恭"
        },
        {
          "name": "172.18.116.147 sdl12z-db-storage-vm5 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.147 sdl12z-db-storage-vm5 nickchang 張維恭"
        },
        {
          "name": "172.18.116.148 sdl12z-db-storage-vm6 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.148 sdl12z-db-storage-vm6 nickchang 張維恭"
        },
        {
          "name": "172.18.116.149 sdl12z-db-storage-vm7 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.149 sdl12z-db-storage-vm7 nickchang 張維恭"
        },
        {
          "name": "172.18.116.15 sdl22y-db-storage-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.15 sdl22y-db-storage-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.150 sdl12z-db-storage-vm8 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.150 sdl12z-db-storage-vm8 nickchang 張維恭"
        },
        {
          "name": "172.18.116.151 sdl12z-db-storage-vm9 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.151 sdl12z-db-storage-vm9 nickchang 張維恭"
        },
        {
          "name": "172.18.116.152 sdl12z-db-storage-vm10 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.152 sdl12z-db-storage-vm10 nickchang 張維恭"
        },
        {
          "name": "172.18.116.153 sdl12z-db-storage-vm11 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.153 sdl12z-db-storage-vm11 nickchang 張維恭"
        },
        {
          "name": "172.18.116.154 sdl12z-db-storage-vm12 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.154 sdl12z-db-storage-vm12 nickchang 張維恭"
        },
        {
          "name": "172.18.116.155 sdl12z-db-storage-vm13 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.155 sdl12z-db-storage-vm13 nickchang 張維恭"
        },
        {
          "name": "172.18.116.156 sdl12z-db-storage-vm14 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.156 sdl12z-db-storage-vm14 nickchang 張維恭"
        },
        {
          "name": "172.18.116.157 sdl12z-db-storage-vm15 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.157 sdl12z-db-storage-vm15 nickchang 張維恭"
        },
        {
          "name": "172.18.116.158 sdl12z-db-storage-vm16 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.158 sdl12z-db-storage-vm16 nickchang 張維恭"
        },
        {
          "name": "172.18.116.159 sdl12z-db-storage-vm17 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.159 sdl12z-db-storage-vm17 nickchang 張維恭"
        },
        {
          "name": "172.18.116.16 sdl22y-db-storage-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.16 sdl22y-db-storage-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.160 sdl12z-db-storage-vm18 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.160 sdl12z-db-storage-vm18 nickchang 張維恭"
        },
        {
          "name": "172.18.116.161 sdl12z-db-storage-vm19 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.161 sdl12z-db-storage-vm19 nickchang 張維恭"
        },
        {
          "name": "172.18.116.162 sdl12z-db-storage-vm20 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.162 sdl12z-db-storage-vm20 nickchang 張維恭"
        },
        {
          "name": "172.18.116.163 sdl12z-db-storage-vm21 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.163 sdl12z-db-storage-vm21 nickchang 張維恭"
        },
        {
          "name": "172.18.116.164 sdl12z-db-storage-vm22 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.164 sdl12z-db-storage-vm22 nickchang 張維恭"
        },
        {
          "name": "172.18.116.165 sdl12z-db-storage-vm23 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.165 sdl12z-db-storage-vm23 nickchang 張維恭"
        },
        {
          "name": "172.18.116.166 sdl12z-db-storage-vm24 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.166 sdl12z-db-storage-vm24 nickchang 張維恭"
        },
        {
          "name": "172.18.116.167 sdl12z-db-storage-vm25 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.167 sdl12z-db-storage-vm25 nickchang 張維恭"
        },
        {
          "name": "172.18.116.168 sdl12z-db-storage-vm26 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.168 sdl12z-db-storage-vm26 nickchang 張維恭"
        },
        {
          "name": "172.18.116.169 sdl12z-db-storage-vm27 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.169 sdl12z-db-storage-vm27 nickchang 張維恭"
        },
        {
          "name": "172.18.116.17 sdl22y-db-storage-vm3 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.17 sdl22y-db-storage-vm3 nickchang 張維恭"
        },
        {
          "name": "172.18.116.170 sdl12z-ops-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.170 sdl12z-ops-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.171 sdl12z-ops-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.171 sdl12z-ops-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.172 sdl12z-ops-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.172 sdl12z-ops-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.173 sdl12z-diag-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.173 sdl12z-diag-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.174 sdl12z-diag-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.174 sdl12z-diag-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.175 sdl12z-diag-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.175 sdl12z-diag-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.176 sdl12z-tele-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.176 sdl12z-tele-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.177 sdl12z-tele-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.177 sdl12z-tele-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.178 sdl12z-tele-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.178 sdl12z-tele-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.179 sdl12z-ntf-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.179 sdl12z-ntf-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.18 sdl22y-db-storage-vm4 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.18 sdl22y-db-storage-vm4 nickchang 張維恭"
        },
        {
          "name": "172.18.116.180 sdl12z-ntf-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.180 sdl12z-ntf-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.181 sdl12z-ntf-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.181 sdl12z-ntf-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.187 sdl12z-diag-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.187 sdl12z-diag-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.188 sdl12z-ops-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.188 sdl12z-ops-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.189 sdl12z-tele-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.189 sdl12z-tele-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.19 sdl22y-db-storage-vm5 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.19 sdl22y-db-storage-vm5 nickchang 張維恭"
        },
        {
          "name": "172.18.116.190 sdl12z-sync-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.190 sdl12z-sync-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.191 sdl12z-sync-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.191 sdl12z-sync-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.192 sdl12z-sync-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.192 sdl12z-sync-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.198 sdl12z-ntf-sync-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.198 sdl12z-ntf-sync-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.199 sdl12z-ntf-sync-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.199 sdl12z-ntf-sync-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.2 sdl22y-db-access-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.2 sdl22y-db-access-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.20 sdl22y-db-storage-vm6 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.20 sdl22y-db-storage-vm6 nickchang 張維恭"
        },
        {
          "name": "172.18.116.200 sdl12z-ntf-sync-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.200 sdl12z-ntf-sync-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.21 sdl22y-db-storage-vm7 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.21 sdl22y-db-storage-vm7 nickchang 張維恭"
        },
        {
          "name": "172.18.116.22 sdl22y-db-storage-vm8 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.22 sdl22y-db-storage-vm8 nickchang 張維恭"
        },
        {
          "name": "172.18.116.23 sdl22y-db-storage-vm9 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.23 sdl22y-db-storage-vm9 nickchang 張維恭"
        },
        {
          "name": "172.18.116.24 sdl22y-db-storage-vm10 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.24 sdl22y-db-storage-vm10 nickchang 張維恭"
        },
        {
          "name": "172.18.116.25 sdl22y-db-storage-vm11 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.25 sdl22y-db-storage-vm11 nickchang 張維恭"
        },
        {
          "name": "172.18.116.26 sdl22y-db-storage-vm12 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.26 sdl22y-db-storage-vm12 nickchang 張維恭"
        },
        {
          "name": "172.18.116.27 sdl22y-db-storage-vm13 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.27 sdl22y-db-storage-vm13 nickchang 張維恭"
        },
        {
          "name": "172.18.116.28 sdl22y-db-storage-vm14 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.28 sdl22y-db-storage-vm14 nickchang 張維恭"
        },
        {
          "name": "172.18.116.29 sdl22y-db-storage-vm15 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.29 sdl22y-db-storage-vm15 nickchang 張維恭"
        },
        {
          "name": "172.18.116.3 sdl22y-db-access-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.3 sdl22y-db-access-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.30 sdl22y-db-storage-vm16 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.30 sdl22y-db-storage-vm16 nickchang 張維恭"
        },
        {
          "name": "172.18.116.31 sdl22y-db-storage-vm17 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.31 sdl22y-db-storage-vm17 nickchang 張維恭"
        },
        {
          "name": "172.18.116.32 sdl22y-db-storage-vm18 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.32 sdl22y-db-storage-vm18 nickchang 張維恭"
        },
        {
          "name": "172.18.116.33 sdl22y-db-storage-vm19 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.33 sdl22y-db-storage-vm19 nickchang 張維恭"
        },
        {
          "name": "172.18.116.34 sdl22y-db-storage-vm20 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.34 sdl22y-db-storage-vm20 nickchang 張維恭"
        },
        {
          "name": "172.18.116.35 sdl22y-db-storage-vm21 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.35 sdl22y-db-storage-vm21 nickchang 張維恭"
        },
        {
          "name": "172.18.116.36 sdl22y-db-storage-vm22 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.36 sdl22y-db-storage-vm22 nickchang 張維恭"
        },
        {
          "name": "172.18.116.37 sdl22y-db-storage-vm23 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.37 sdl22y-db-storage-vm23 nickchang 張維恭"
        },
        {
          "name": "172.18.116.38 sdl22y-db-storage-vm24 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.38 sdl22y-db-storage-vm24 nickchang 張維恭"
        },
        {
          "name": "172.18.116.39 sdl22y-db-storage-vm25 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.39 sdl22y-db-storage-vm25 nickchang 張維恭"
        },
        {
          "name": "172.18.116.4 sdl22y-db-access-vm3 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.4 sdl22y-db-access-vm3 nickchang 張維恭"
        },
        {
          "name": "172.18.116.40 sdl22y-db-storage-vm26 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.40 sdl22y-db-storage-vm26 nickchang 張維恭"
        },
        {
          "name": "172.18.116.41 sdl22y-db-storage-vm27 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.41 sdl22y-db-storage-vm27 nickchang 張維恭"
        },
        {
          "name": "172.18.116.42 sdl22y-ops-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.42 sdl22y-ops-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.43 sdl22y-ops-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.43 sdl22y-ops-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.44 sdl22y-ops-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.44 sdl22y-ops-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.45 sdl22y-diag-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.45 sdl22y-diag-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.46 sdl22y-diag-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.46 sdl22y-diag-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.47 sdl22y-diag-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.47 sdl22y-diag-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.48 sdl22y-tele-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.48 sdl22y-tele-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.49 sdl22y-tele-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.49 sdl22y-tele-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.5 sdl22y-db-access-vm4 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.5 sdl22y-db-access-vm4 nickchang 張維恭"
        },
        {
          "name": "172.18.116.50 sdl22y-tele-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.50 sdl22y-tele-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.51 sdl22y-ntf-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.51 sdl22y-ntf-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.52 sdl22y-ntf-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.52 sdl22y-ntf-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.53 sdl22y-ntf-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.53 sdl22y-ntf-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.59 sdl22y-diag-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.59 sdl22y-diag-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.6 sdl22y-db-access-vm5 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.6 sdl22y-db-access-vm5 nickchang 張維恭"
        },
        {
          "name": "172.18.116.60 sdl22y-ops-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.60 sdl22y-ops-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.61 sdl22y-tele-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.61 sdl22y-tele-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.62 sdl22y-sync-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.62 sdl22y-sync-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.63 sdl22y-sync-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.63 sdl22y-sync-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.64 sdl22y-sync-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.64 sdl22y-sync-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.7 sdl22y-db-access-vm6 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.7 sdl22y-db-access-vm6 nickchang 張維恭"
        },
        {
          "name": "172.18.116.70 sdl22y-ntf-sync-vm0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.70 sdl22y-ntf-sync-vm0 nickchang 張維恭"
        },
        {
          "name": "172.18.116.71 sdl22y-ntf-sync-vm1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.71 sdl22y-ntf-sync-vm1 nickchang 張維恭"
        },
        {
          "name": "172.18.116.72 sdl22y-ntf-sync-vm2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.72 sdl22y-ntf-sync-vm2 nickchang 張維恭"
        },
        {
          "name": "172.18.116.8 sdl22y-db-access-vm7 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.8 sdl22y-db-access-vm7 nickchang 張維恭"
        },
        {
          "name": "172.18.116.9 sdl22y-db-access-vm8 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.116.9 sdl22y-db-access-vm8 nickchang 張維恭"
        },
        {
          "name": "172.18.117.10 NCDR-Service2 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.10 NCDR-Service2 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.100 narc02mn rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.117.100 narc02mn rubychen 陳倢縈"
        },
        {
          "name": "172.18.117.101 narc02br rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.117.101 narc02br rubychen 陳倢縈"
        },
        {
          "name": "172.18.117.106 narc02ldap rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.117.106 narc02ldap rubychen 陳倢縈"
        },
        {
          "name": "172.18.117.107 narc02brngn rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.117.107 narc02brngn rubychen 陳倢縈"
        },
        {
          "name": "172.18.117.116 narc01mn ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.117.116 narc01mn ianpeng 彭英樹"
        },
        {
          "name": "172.18.117.117 narc01br ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.117.117 narc01br ianpeng 彭英樹"
        },
        {
          "name": "172.18.117.12 NCDR-DB1 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.12 NCDR-DB1 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.122 narc01ldap ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.117.122 narc01ldap ianpeng 彭英樹"
        },
        {
          "name": "172.18.117.14 NCDR-DB2 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.14 NCDR-DB2 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.16 NCDR-DB3 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.16 NCDR-DB3 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.18 NCDR-DB4 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.18 NCDR-DB4 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.24 NCDR-Service3 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.24 NCDR-Service3 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.26 NCDR-DB5 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.26 NCDR-DB5 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.28 NCDR-DB6 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.28 NCDR-DB6 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.33 IPMHadoop01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.33 IPMHadoop01 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.34 IPMHadoop02 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.34 IPMHadoop02 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.35 IPMHadoop03 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.35 IPMHadoop03 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.36 IPMHadoop04 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.36 IPMHadoop04 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.37 IPMHadoop05 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.37 IPMHadoop05 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.38 IPMHadoop06 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.38 IPMHadoop06 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.39 IPMHadoop07 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.117.39 IPMHadoop07 melvinkung 龔永安"
        },
        {
          "name": "172.18.117.4 NCDR-Master1 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.4 NCDR-Master1 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.6 NCDR-Master2 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.6 NCDR-Master2 abelpan 潘柏安"
        },
        {
          "name": "172.18.117.8 NCDR-Service1 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.117.8 NCDR-Service1 abelpan 潘柏安"
        },
        {
          "name": "172.18.12.145 CHOWFSDE01 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.12.145 CHOWFSDE01 joeyhung 洪永昌"
        },
        {
          "name": "172.18.12.147 CHOWFSDE02 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.12.147 CHOWFSDE02 joeyhung 洪永昌"
        },
        {
          "name": "172.18.12.149 CHOWFSPB01 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.12.149 CHOWFSPB01 joeyhung 洪永昌"
        },
        {
          "name": "172.18.12.151 CHOWFSPB02 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.12.151 CHOWFSPB02 joeyhung 洪永昌"
        },
        {
          "name": "172.18.12.153 CHOWFSPB01 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.12.153 CHOWFSPB01 joeyhung 洪永昌"
        },
        {
          "name": "172.18.12.187 CHOWFNAS02 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.12.187 CHOWFNAS02 joeyhung 洪永昌"
        },
        {
          "name": "172.18.122.146 nrtra17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.146 nrtra17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.162 nrtra16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.162 nrtra16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.18 nrtra01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.18 nrtra01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.19 nrtra03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.19 nrtra03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.196 nrtra16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.196 nrtra16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.197 nrtra17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.197 nrtra17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.20 nrtra05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.20 nrtra05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.21 nrtra07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.21 nrtra07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.22 nrtra09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.22 nrtra09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.23 nrtra11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.23 nrtra11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.34 nrtra02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.34 nrtra02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.35 nrtra04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.35 nrtra04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.36 nrtra06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.36 nrtra06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.37 nrtra08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.37 nrtra08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.38 nrtra10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.38 nrtra10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.39 nrtra12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.39 nrtra12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.50 nrtra13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.50 nrtra13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.51 nrtra15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.51 nrtra15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.58 nrtra14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.58 nrtra14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.68 nrtra01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.68 nrtra01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.69 nrtra02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.69 nrtra02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.70 nrtra03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.70 nrtra03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.71 nrtra04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.71 nrtra04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.72 nrtra05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.72 nrtra05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.73 nrtra06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.73 nrtra06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.74 nrtra07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.74 nrtra07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.75 nrtra08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.75 nrtra08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.76 nrtra09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.76 nrtra09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.77 nrtra10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.77 nrtra10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.78 nrtra11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.78 nrtra11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.79 nrtra12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.79 nrtra12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.80 nrtra13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.80 nrtra13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.81 nrtra14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.81 nrtra14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.122.82 nrtra15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.122.82 nrtra15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.146 nrtrw17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.146 nrtrw17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.162 nrtrw16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.162 nrtrw16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.163 nrtrw18 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.163 nrtrw18 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.18 nrtrw01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.18 nrtrw01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.19 nrtrw03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.19 nrtrw03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.196 nrtrw16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.196 nrtrw16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.197 nrtrw17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.197 nrtrw17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.198 nrtrw18 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.198 nrtrw18 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.20 nrtrw05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.20 nrtrw05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.21 nrtrw07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.21 nrtrw07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.22 nrtrw09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.22 nrtrw09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.23 nrtrw11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.23 nrtrw11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.34 nrtrw02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.34 nrtrw02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.35 nrtrw04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.35 nrtrw04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.36 nrtrw06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.36 nrtrw06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.37 nrtrw08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.37 nrtrw08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.38 nrtrw10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.38 nrtrw10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.39 nrtrw12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.39 nrtrw12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.50 nrtrw13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.50 nrtrw13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.51 nrtrw15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.51 nrtrw15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.58 nrtrw14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.58 nrtrw14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.68 nrtrw01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.68 nrtrw01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.69 nrtrw02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.69 nrtrw02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.70 nrtrw03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.70 nrtrw03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.71 nrtrw04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.71 nrtrw04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.72 nrtrw05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.72 nrtrw05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.73 nrtrw06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.73 nrtrw06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.74 nrtrw07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.74 nrtrw07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.75 nrtrw08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.75 nrtrw08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.76 nrtrw09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.76 nrtrw09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.77 nrtrw10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.77 nrtrw10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.78 nrtrw11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.78 nrtrw11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.79 nrtrw12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.79 nrtrw12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.80 nrtrw13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.80 nrtrw13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.81 nrtrw14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.81 nrtrw14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.127.82 nrtrw15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.127.82 nrtrw15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.146 nrtry17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.146 nrtry17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.162 nrtry16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.162 nrtry16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.18 nrtry01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.18 nrtry01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.19 nrtry03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.19 nrtry03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.196 nrtry16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.196 nrtry16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.197 nrtry17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.197 nrtry17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.20 nrtry05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.20 nrtry05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.21 nrtry07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.21 nrtry07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.22 nrtry09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.22 nrtry09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.23 nrtry11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.23 nrtry11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.34 nrtry02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.34 nrtry02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.35 nrtry04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.35 nrtry04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.36 nrtry06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.36 nrtry06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.37 nrtry08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.37 nrtry08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.38 nrtry10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.38 nrtry10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.39 nrtry12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.39 nrtry12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.50 nrtry13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.50 nrtry13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.51 nrtry15 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.51 nrtry15 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.58 nrtry14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.130.58 nrtry14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.130.68 nrtry01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.68 nrtry01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.69 nrtry02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.69 nrtry02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.70 nrtry03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.70 nrtry03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.71 nrtry04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.71 nrtry04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.72 nrtry05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.72 nrtry05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.73 nrtry06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.73 nrtry06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.74 nrtry07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.74 nrtry07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.75 nrtry08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.75 nrtry08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.76 nrtry09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.76 nrtry09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.77 nrtry10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.77 nrtry10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.78 nrtry11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.78 nrtry11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.79 nrtry12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.79 nrtry12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.80 nrtry13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.80 nrtry13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.81 nrtry14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.81 nrtry14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.130.82 nrtry15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.130.82 nrtry15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.1.35 MSS01TS ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.1.35 MSS01TS ianpeng 彭英樹"
        },
        {
          "name": "172.18.139.146 nrtrz17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.146 nrtrz17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.162 nrtrz16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.162 nrtrz16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.163 nrtrz18 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.163 nrtrz18 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.18 nrtrz01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.18 nrtrz01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.19 nrtrz03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.19 nrtrz03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.196 nrtrz16 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.196 nrtrz16 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.197 nrtrz17 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.197 nrtrz17 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.198 nrtrz18 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.198 nrtrz18 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.20 nrtrz05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.20 nrtrz05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.21 nrtrz07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.21 nrtrz07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.22 nrtrz09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.22 nrtrz09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.23 nrtrz11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.23 nrtrz11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.34 nrtrz02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.34 nrtrz02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.35 nrtrz04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.35 nrtrz04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.36 nrtrz06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.36 nrtrz06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.37 nrtrz08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.37 nrtrz08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.38 nrtrz10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.38 nrtrz10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.39 nrtrz12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.39 nrtrz12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.50 nrtrz13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.50 nrtrz13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.51 nrtrz15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.51 nrtrz15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.58 nrtrz14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.58 nrtrz14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.68 nrtrz01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.68 nrtrz01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.69 nrtrz02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.69 nrtrz02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.70 nrtrz03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.70 nrtrz03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.71 nrtrz04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.71 nrtrz04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.72 nrtrz05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.72 nrtrz05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.73 nrtrz06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.73 nrtrz06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.74 nrtrz07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.74 nrtrz07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.75 nrtrz08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.75 nrtrz08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.76 nrtrz09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.76 nrtrz09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.77 nrtrz10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.77 nrtrz10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.78 nrtrz11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.78 nrtrz11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.79 nrtrz12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.79 nrtrz12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.80 nrtrz13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.80 nrtrz13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.81 nrtrz14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.81 nrtrz14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.139.82 nrtrz15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.139.82 nrtrz15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.1.5 netbackup carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "172.18.1.5 netbackup carolchang 章雅媛"
        },
        {
          "name": "172.18.150.161 CLA-0 masonlee 李茂盛",
          "role": "checkbox",
          "ariaName": "172.18.150.161 CLA-0 masonlee 李茂盛"
        },
        {
          "name": "172.18.150.165 CLA-0 masonlee 李茂盛",
          "role": "checkbox",
          "ariaName": "172.18.150.165 CLA-0 masonlee 李茂盛"
        },
        {
          "name": "172.18.150.169 CLA-1 masonlee 李茂盛",
          "role": "checkbox",
          "ariaName": "172.18.150.169 CLA-1 masonlee 李茂盛"
        },
        {
          "name": "172.18.150.173 CLA-1 masonlee 李茂盛",
          "role": "checkbox",
          "ariaName": "172.18.150.173 CLA-1 masonlee 李茂盛"
        },
        {
          "name": "172.18.15.100 SRMGW04TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.100 SRMGW04TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.102 SRMGW04TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.102 SRMGW04TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.14 SRMGW01TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.14 SRMGW01TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.144 ePDGW02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.144 ePDGW02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.146 SRMGW02TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.146 SRMGW02TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.20 SRMGW01TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.20 SRMGW01TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.22 VMGW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.22 VMGW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.24 SRMGW02TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.24 SRMGW02TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.29 SRMGW03TNES01 duclin 林國彥",
          "role": "checkbox",
          "ariaName": "172.18.15.29 SRMGW03TNES01 duclin 林國彥"
        },
        {
          "name": "172.18.15.31 SRMGW03TNES02 duclin 林國彥",
          "role": "checkbox",
          "ariaName": "172.18.15.31 SRMGW03TNES02 duclin 林國彥"
        },
        {
          "name": "172.18.15.33 ePDGW01TNES marktsai 蔡宗穎",
          "role": "checkbox",
          "ariaName": "172.18.15.33 ePDGW01TNES marktsai 蔡宗穎"
        },
        {
          "name": "172.18.15.36 SMFW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.36 SMFW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.38 SMFW02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.38 SMFW02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.40 AMFW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.40 AMFW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.42 AMFW02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.42 AMFW02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.44 vNTASW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.44 vNTASW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.46 vCSCFW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.46 vCSCFW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.48 vMGCFW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.48 vMGCFW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.50 vASBCW01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.50 vASBCW01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.73 vASBCW02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.73 vASBCW02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.77 CMMEW03TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.77 CMMEW03TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.79 CMMEW04TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.79 CMMEW04TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.82 vNTASW02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.82 vNTASW02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.84 CMMEW05TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.84 CMMEW05TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.15.86 CMMEW06TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.15.86 CMMEW06TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.16.42 rtmsrv03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.16.42 rtmsrv03 rubychen 陳倢縈"
        },
        {
          "name": "172.18.16.43 rtmsrv04 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.16.43 rtmsrv04 rubychen 陳倢縈"
        },
        {
          "name": "172.18.16.54 MCX02TNES alexchuang 莊坤達",
          "role": "checkbox",
          "ariaName": "172.18.16.54 MCX02TNES alexchuang 莊坤達"
        },
        {
          "name": "172.18.1.73 newcnmweb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.1.73 newcnmweb01 dennishuang 黃室儒"
        },
        {
          "name": "172.18.177.134 CHORSC02A joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.177.134 CHORSC02A joeyhung 洪永昌"
        },
        {
          "name": "172.18.177.136 CHORSC02B joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.177.136 CHORSC02B joeyhung 洪永昌"
        },
        {
          "name": "172.18.177.139 chowfdb01 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.177.139 chowfdb01 joeyhung 洪永昌"
        },
        {
          "name": "172.18.177.141 chowfdb02 joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.177.141 chowfdb02 joeyhung 洪永昌"
        },
        {
          "name": "172.18.179.193 vdraz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.193 vdraz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.194 vdraz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.194 vdraz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.195 vdraz01-oame-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.195 vdraz01-oame-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.210 vdraz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.210 vdraz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.211 vdraz01-oame-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.211 vdraz01-oame-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.225 vdrasmz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.225 vdrasmz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.226 vdrasmz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.226 vdrasmz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.227 vdrasmz01-oame-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.227 vdrasmz01-oame-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.242 vdrasmz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.242 vdrasmz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.243 vdrasmz01-oame-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.243 vdrasmz01-oame-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.49 vpcrfz01-ioho-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.49 vpcrfz01-ioho-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.50 vpcrfz01-ioho-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.50 vpcrfz01-ioho-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.51 vpcrfz01-ioho-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.51 vpcrfz01-ioho-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.59 vpcrfz01-maestro nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.59 vpcrfz01-maestro nickchang 張維恭"
        },
        {
          "name": "172.18.179.65 vpcrfz01-oame-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.65 vpcrfz01-oame-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.66 vpcrfz01-oame-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.66 vpcrfz01-oame-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.67 vpcrfz01-oame-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.67 vpcrfz01-oame-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.68 vpcrfz01-cdr-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.68 vpcrfz01-cdr-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.69 vpcrfz01-cdr-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.69 vpcrfz01-cdr-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.70 vpcrfz01-ioho-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.70 vpcrfz01-ioho-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.71 vpcrfz01-ioho-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.71 vpcrfz01-ioho-0 nickchang 張維恭"
        },
        {
          "name": "172.18.179.72 vpcrfz01-ioho-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.72 vpcrfz01-ioho-1 nickchang 張維恭"
        },
        {
          "name": "172.18.179.91 vpcrfz01-maestro nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.179.91 vpcrfz01-maestro nickchang 張維恭"
        },
        {
          "name": "172.18.180.193 vdray01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.193 vdray01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.194 vdray01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.194 vdray01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.195 vdray01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.195 vdray01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.210 vdray01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.210 vdray01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.211 vdray01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.211 vdray01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.225 vdrasmy01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.225 vdrasmy01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.226 vdrasmy01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.226 vdrasmy01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.227 vdrasmy01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.227 vdrasmy01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.242 vdrasmy01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.242 vdrasmy01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.243 vdrasmy01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.180.243 vdrasmy01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.180.49 vpcrfy01-ioho-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.49 vpcrfy01-ioho-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.50 vpcrfy01-ioho-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.50 vpcrfy01-ioho-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.51 vpcrfy01-ioho-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.51 vpcrfy01-ioho-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.59 vpcrfy01-maestro leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.59 vpcrfy01-maestro leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.65 vpcrfy01-oame-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.65 vpcrfy01-oame-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.66 vpcrfy01-oame-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.66 vpcrfy01-oame-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.67 vpcrfy01-oame-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.67 vpcrfy01-oame-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.68 vpcrfy01-cdr-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.68 vpcrfy01-cdr-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.69 vpcrfy01-cdr-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.69 vpcrfy01-cdr-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.70 vpcrfy01-ioho-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.70 vpcrfy01-ioho-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.71 vpcrfy01-ioho-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.71 vpcrfy01-ioho-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.72 vpcrfy01-ioho-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.72 vpcrfy01-ioho-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.180.91 vpcrfy01-maestro leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.180.91 vpcrfy01-maestro leonardlin 林冽佑"
        },
        {
          "name": "172.18.182.193 vcscfz01-oam-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.193 vcscfz01-oam-1 nickchang 張維恭"
        },
        {
          "name": "172.18.182.194 vcscfz01-oam-2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.194 vcscfz01-oam-2 nickchang 張維恭"
        },
        {
          "name": "172.18.182.197 vcscfz01-cift-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.197 vcscfz01-cift-1 nickchang 張維恭"
        },
        {
          "name": "172.18.182.198 vcscfz01-cift-2 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.198 vcscfz01-cift-2 nickchang 張維恭"
        },
        {
          "name": "172.18.182.33 vcscfz01cmr01 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.33 vcscfz01cmr01 nickchang 張維恭"
        },
        {
          "name": "172.18.182.34 vcscfz01cmr02 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.34 vcscfz01cmr02 nickchang 張維恭"
        },
        {
          "name": "172.18.182.49 vcscfz01cmr01 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.49 vcscfz01cmr01 nickchang 張維恭"
        },
        {
          "name": "172.18.182.50 vcscfz01cmr02 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.50 vcscfz01cmr02 nickchang 張維恭"
        },
        {
          "name": "172.18.182.72 venumz01-master04 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.72 venumz01-master04 nickchang 張維恭"
        },
        {
          "name": "172.18.182.73 venumz01-edge07 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.73 venumz01-edge07 nickchang 張維恭"
        },
        {
          "name": "172.18.182.74 venumz01-edge08 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.74 venumz01-edge08 nickchang 張維恭"
        },
        {
          "name": "172.18.182.88 venumz01-master04 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.88 venumz01-master04 nickchang 張維恭"
        },
        {
          "name": "172.18.19.101 CHOIPPROBE04A joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.19.101 CHOIPPROBE04A joeyhung 洪永昌"
        },
        {
          "name": "172.18.19.136 CHOIPPROBE04B joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.19.136 CHOIPPROBE04B joeyhung 洪永昌"
        },
        {
          "name": "172.18.19.148 MCW03TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.19.148 MCW03TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.19.151 S-JHO-10-CCTV01 ycchang 張永忠",
          "role": "checkbox",
          "ariaName": "172.18.19.151 S-JHO-10-CCTV01 ycchang 張永忠"
        },
        {
          "name": "172.18.19.153 S-JHO-10-CCTV02 ycchang 張永忠",
          "role": "checkbox",
          "ariaName": "172.18.19.153 S-JHO-10-CCTV02 ycchang 張永忠"
        },
        {
          "name": "172.18.19.2 S-JHO-10-CCTV03 ycchang 張永忠",
          "role": "checkbox",
          "ariaName": "172.18.19.2 S-JHO-10-CCTV03 ycchang 張永忠"
        },
        {
          "name": "172.18.19.65 CBC-MAP-B chinghesignchou 周慶賢",
          "role": "checkbox",
          "ariaName": "172.18.19.65 CBC-MAP-B chinghesignchou 周慶賢"
        },
        {
          "name": "172.18.19.89 CHOIPPROBE03B joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.19.89 CHOIPPROBE03B joeyhung 洪永昌"
        },
        {
          "name": "172.18.19.97 CHOIPPROBE03A joeyhung 洪永昌",
          "role": "checkbox",
          "ariaName": "172.18.19.97 CHOIPPROBE03A joeyhung 洪永昌"
        },
        {
          "name": "172.18.20.164 vseppw01-control-01 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.20.164 vseppw01-control-01 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.20.165 vseppw01-control-02 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.20.165 vseppw01-control-02 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.20.166 vseppw01-control-03 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.20.166 vseppw01-control-03 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.202.193 vcscfy01-oam-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.193 vcscfy01-oam-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.194 vcscfy01-oam-2 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.194 vcscfy01-oam-2 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.196 vcscfy01-oam-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.196 vcscfy01-oam-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.197 vcscfy01-cift-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.197 vcscfy01-cift-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.198 vcscfy01-cift-2 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.198 vcscfy01-cift-2 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.199 vcscfy01-cift-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.199 vcscfy01-cift-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.33 vcscfy01cmr01 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.33 vcscfy01cmr01 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.34 vcscfy01cmr02 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.34 vcscfy01cmr02 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.35 vcscfy01cmr01 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.35 vcscfy01cmr01 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.49 vcscfy01cmr01 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.49 vcscfy01cmr01 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.50 vcscfy01cmr02 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.202.50 vcscfy01cmr02 leonardlin 林冽佑"
        },
        {
          "name": "172.18.202.72 venumy01-master03 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.202.72 venumy01-master03 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.202.73 venumy01-edge05 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.202.73 venumy01-edge05 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.202.74 venumy01-edge06 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.202.74 venumy01-edge06 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.202.88 venumy01-master03 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.202.88 venumy01-master03 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.208.194 ltetrw01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.194 ltetrw01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.196 ltetrw03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.196 ltetrw03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.198 ltetrw05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.198 ltetrw05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.200 ltetrw07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.200 ltetrw07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.202 ltetrw09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.202 ltetrw09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.204 ltetrw11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.204 ltetrw11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.206 ltetrw13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.206 ltetrw13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.208 ltetrw15 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.208 ltetrw15 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.210 ltetrw17 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.210 ltetrw17 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.221 MEGAP-W26 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.221 MEGAP-W26 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.226 ltetrw02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.226 ltetrw02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.228 ltetrw04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.228 ltetrw04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.230 ltetrw06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.230 ltetrw06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.232 ltetrw08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.232 ltetrw08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.234 ltetrw10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.234 ltetrw10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.236 ltetrw12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.236 ltetrw12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.238 ltetrw14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.238 ltetrw14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.208.240 ltetrw16 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.208.240 ltetrw16 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.194 ltetrx01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.194 ltetrx01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.196 ltetrx03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.196 ltetrx03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.198 ltetrx05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.198 ltetrx05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.200 ltetrx07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.200 ltetrx07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.202 ltetrx09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.202 ltetrx09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.204 ltetrx11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.204 ltetrx11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.206 ltetrx13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.206 ltetrx13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.221 MEGAP-X34 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.221 MEGAP-X34 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.226 ltetrx02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.226 ltetrx02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.228 ltetrx04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.228 ltetrx04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.230 ltetrx06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.230 ltetrx06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.232 ltetrx08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.232 ltetrx08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.234 ltetrx10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.234 ltetrx10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.236 ltetrx12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.236 ltetrx12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.238 ltetrx14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.209.238 ltetrx14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.209.253 MEGAP-X32 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.209.253 MEGAP-X32 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.210.194 ltetry01 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.194 ltetry01 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.196 ltetry03 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.196 ltetry03 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.198 ltetry05 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.198 ltetry05 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.200 ltetry07 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.200 ltetry07 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.202 ltetry09 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.202 ltetry09 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.204 ltetry11 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.204 ltetry11 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.206 ltetry13 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.206 ltetry13 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.208 ltetry15 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.208 ltetry15 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.221 MEGAP-Y28 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.221 MEGAP-Y28 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.226 ltetry02 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.226 ltetry02 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.228 ltetry04 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.228 ltetry04 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.230 ltetry06 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.230 ltetry06 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.232 ltetry08 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.232 ltetry08 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.234 ltetry10 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.234 ltetry10 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.236 ltetry12 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.236 ltetry12 jameshuang 黃文裕"
        },
        {
          "name": "172.18.210.238 ltetry14 jameshuang 黃文裕",
          "role": "checkbox",
          "ariaName": "172.18.210.238 ltetry14 jameshuang 黃文裕"
        },
        {
          "name": "172.18.2.106 nfmp02-nhu02-1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.106 nfmp02-nhu02-1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.2.108 nfmp02-nhu02-2 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.108 nfmp02-nhu02-2 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.211.194 ltetrz01 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.194 ltetrz01 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.196 ltetrz03 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.196 ltetrz03 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.198 ltetrz05 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.198 ltetrz05 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.200 ltetrz07 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.200 ltetrz07 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.202 ltetrz09 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.202 ltetrz09 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.204 ltetrz11 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.204 ltetrz11 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.206 ltetrz13 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.206 ltetrz13 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.208 ltetrz15 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.208 ltetrz15 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.221 MEGAP-Z25 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.221 MEGAP-Z25 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.226 ltetrz02 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.226 ltetrz02 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.228 ltetrz04 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.228 ltetrz04 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.230 ltetrz06 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.230 ltetrz06 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.232 ltetrz08 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.232 ltetrz08 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.234 ltetrz10 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.234 ltetrz10 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.236 ltetrz12 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.236 ltetrz12 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.211.238 ltetrz14 kevinchuang 莊勝凱",
          "role": "checkbox",
          "ariaName": "172.18.211.238 ltetrz14 kevinchuang 莊勝凱"
        },
        {
          "name": "172.18.2.127 NHU2F-RADIUS-EMS-01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "172.18.2.127 NHU2F-RADIUS-EMS-01 carolchang 章雅媛"
        },
        {
          "name": "172.18.2.148 SMR-DELTA-N1-1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.148 SMR-DELTA-N1-1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.2.149 SMR-DELTA-N2-1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.149 SMR-DELTA-N2-1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.216.193 ltetrw01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.193 ltetrw01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.194 ltetrw02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.194 ltetrw02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.195 ltetrw03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.195 ltetrw03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.196 ltetrw04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.196 ltetrw04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.197 ltetrw05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.197 ltetrw05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.198 ltetrw06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.198 ltetrw06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.199 ltetrw07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.199 ltetrw07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.200 ltetrw08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.200 ltetrw08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.201 ltetrw09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.201 ltetrw09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.202 ltetrw10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.202 ltetrw10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.203 ltetrw11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.203 ltetrw11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.204 ltetrw12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.204 ltetrw12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.205 ltetrw13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.205 ltetrw13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.206 ltetrw14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.206 ltetrw14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.207 ltetrw15 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.207 ltetrw15 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.208 ltetrw16 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.208 ltetrw16 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.209 ltetrw17 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.209 ltetrw17 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.216.90 MEGAP-W26 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.216.90 MEGAP-W26 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.2.170 SMR-DELTA-C-1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.170 SMR-DELTA-C-1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.2.171 SMR-DELTA-S-1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.171 SMR-DELTA-S-1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.217.135 MEGAP-X32 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.135 MEGAP-X32 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.163 MEGAP-X32 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.163 MEGAP-X32 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.193 ltetrx01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.193 ltetrx01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.194 ltetrx02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.194 ltetrx02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.195 ltetrx03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.195 ltetrx03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.196 ltetrx04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.196 ltetrx04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.197 ltetrx05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.197 ltetrx05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.198 ltetrx06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.198 ltetrx06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.199 ltetrx07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.199 ltetrx07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.200 ltetrx08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.200 ltetrx08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.201 ltetrx09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.201 ltetrx09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.202 ltetrx10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.202 ltetrx10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.203 ltetrx11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.203 ltetrx11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.204 ltetrx12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.204 ltetrx12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.205 ltetrx13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.205 ltetrx13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.217.206 ltetrx14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.206 ltetrx14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.2.173 SMRServerDELTA jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.173 SMRServerDELTA jeffliao 廖昌哲"
        },
        {
          "name": "172.18.217.98 MEGAP-X34 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.217.98 MEGAP-X34 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.193 ltetry01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.193 ltetry01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.194 ltetry02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.194 ltetry02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.195 ltetry03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.195 ltetry03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.196 ltetry04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.196 ltetry04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.197 ltetry05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.197 ltetry05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.198 ltetry06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.198 ltetry06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.199 ltetry07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.199 ltetry07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.200 ltetry08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.200 ltetry08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.201 ltetry09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.201 ltetry09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.202 ltetry10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.202 ltetry10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.203 ltetry11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.203 ltetry11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.204 ltetry12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.204 ltetry12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.205 ltetry13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.205 ltetry13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.206 ltetry14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.206 ltetry14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.207 ltetry15 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.207 ltetry15 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.218.92 MEGAP-Y28 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.218.92 MEGAP-Y28 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.193 ltetrz01 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.193 ltetrz01 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.194 ltetrz02 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.194 ltetrz02 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.195 ltetrz03 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.195 ltetrz03 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.196 ltetrz04 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.196 ltetrz04 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.197 ltetrz05 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.197 ltetrz05 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.198 ltetrz06 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.198 ltetrz06 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.199 ltetrz07 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.199 ltetrz07 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.200 ltetrz08 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.200 ltetrz08 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.201 ltetrz09 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.201 ltetrz09 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.202 ltetrz10 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.202 ltetrz10 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.203 ltetrz11 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.203 ltetrz11 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.204 ltetrz12 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.204 ltetrz12 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.205 ltetrz13 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.205 ltetrz13 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.206 ltetrz14 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.206 ltetrz14 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.207 ltetrz15 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.207 ltetrz15 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.219.89 MEGAP-Z25 hungchaochen 陳泓肇",
          "role": "checkbox",
          "ariaName": "172.18.219.89 MEGAP-Z25 hungchaochen 陳泓肇"
        },
        {
          "name": "172.18.2.26 ipmg01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.2.26 ipmg01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.2.27 ipmg02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.2.27 ipmg02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.230.112 iCES03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.230.112 iCES03 rubychen 陳倢縈"
        },
        {
          "name": "172.18.230.193 IOPSDB01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.230.193 IOPSDB01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.230.196 IPMDB1-01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.196 IPMDB1-01 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.197 IPMDB2-01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.197 IPMDB2-01 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.198 IPMDB2-03 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.198 IPMDB2-03 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.199 IPMHadoop08 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.199 IPMHadoop08 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.200 IPMHadoop09 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.200 IPMHadoop09 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.201 IPMHadoop10 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.201 IPMHadoop10 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.202 IPMHadoop11 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.202 IPMHadoop11 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.203 IPMHadoop12 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.203 IPMHadoop12 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.204 IPMHadoop13 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.204 IPMHadoop13 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.205 IPMHadoop14 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.205 IPMHadoop14 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.206 IPMHadoop15 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.206 IPMHadoop15 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.207 IPMHadoop16 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.207 IPMHadoop16 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.208 IPMHadoop17 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.208 IPMHadoop17 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.209 IPMHadoop18 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.209 IPMHadoop18 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.210 IPMHadoop19 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.210 IPMHadoop19 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.211 IPMHadoop20 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.211 IPMHadoop20 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.212 IPMHadoop21 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.212 IPMHadoop21 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.233 iPMHadoop22 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.233 iPMHadoop22 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.234 iPMHadoop23 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.234 iPMHadoop23 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.239 IPMHadoop26 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.239 IPMHadoop26 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.243 IPMHadoop27 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.230.243 IPMHadoop27 melvinkung 龔永安"
        },
        {
          "name": "172.18.230.65 iCES01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.230.65 iCES01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.230.67 iCES02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.230.67 iCES02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.230.69 iCES03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.230.69 iCES03 rubychen 陳倢縈"
        },
        {
          "name": "172.18.2.32 5GCTS ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.2.32 5GCTS ianpeng 彭英樹"
        },
        {
          "name": "172.18.2.35 SMR-VM5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.35 SMR-VM5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.2.36 SMR-VM6 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.36 SMR-VM6 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.236.113 cmdmqn1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "172.18.236.113 cmdmqn1 whchen 陳汶河"
        },
        {
          "name": "172.18.236.225 AAAA01 jackweng 翁志明",
          "role": "checkbox",
          "ariaName": "172.18.236.225 AAAA01 jackweng 翁志明"
        },
        {
          "name": "172.18.236.226 AAAA02 jackweng 翁志明",
          "role": "checkbox",
          "ariaName": "172.18.236.226 AAAA02 jackweng 翁志明"
        },
        {
          "name": "172.18.2.37 SMR-VM7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.37 SMR-VM7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.237.17 AAAW01 jackweng 翁志明",
          "role": "checkbox",
          "ariaName": "172.18.237.17 AAAW01 jackweng 翁志明"
        },
        {
          "name": "172.18.237.18 AAAW02 jackweng 翁志明",
          "role": "checkbox",
          "ariaName": "172.18.237.18 AAAW02 jackweng 翁志明"
        },
        {
          "name": "172.18.237.33 cmdcho1 vincenwu 吳志誠",
          "role": "checkbox",
          "ariaName": "172.18.237.33 cmdcho1 vincenwu 吳志誠"
        },
        {
          "name": "172.18.2.38 SMR-VM8 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.2.38 SMR-VM8 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.241.10 arc1vm10 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.10 arc1vm10 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.106 arc1_access_2 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.106 arc1_access_2 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.11 arc1vm11 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.11 arc1vm11 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.12 arc1vm12 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.12 arc1vm12 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.13 arc1vm13 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.13 arc1vm13 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.14 arc1vm14 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.14 arc1vm14 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.15 arc1vm15 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.15 arc1vm15 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.16 arc1vm16 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.16 arc1vm16 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.17 arc1vm17 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.17 arc1vm17 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.170 arc1_access_1 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.170 arc1_access_1 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.18 arc1vm18 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.18 arc1vm18 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.19 arc1vm19 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.19 arc1vm19 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.20 arc1vm20 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.20 arc1vm20 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.21 arc1vm21 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.21 arc1vm21 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.22 arc1vm22 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.22 arc1vm22 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.23 arc1vm23 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.23 arc1vm23 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.28 arc1vm28 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.28 arc1vm28 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.29 arc1vm29 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.29 arc1vm29 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.3 arc1vm3 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.3 arc1vm3 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.30 arc1vm66 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.30 arc1vm66 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.31 arc1vm67 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.31 arc1vm67 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.34 arc1vm70 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.34 arc1vm70 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.38 arc1vm85 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.38 arc1vm85 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.39 arc1vm86 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.39 arc1vm86 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.4 arc1vm4 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.4 arc1vm4 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.5 arc1vm5 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.5 arc1vm5 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.6 arc1vm6 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.6 arc1vm6 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.7 arc1vm7 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.7 arc1vm7 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.8 arc1vm8 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.8 arc1vm8 ianpeng 彭英樹"
        },
        {
          "name": "172.18.241.9 arc1vm9 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.241.9 arc1vm9 ianpeng 彭英樹"
        },
        {
          "name": "172.18.242.10 arc2vm10 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.10 arc2vm10 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.106 arc2_access_2 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.106 arc2_access_2 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.11 arc2vm11 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.11 arc2vm11 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.12 arc2vm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.12 arc2vm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.13 arc2vm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.13 arc2vm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.14 arc2vm14 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.14 arc2vm14 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.15 arc2vm15 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.15 arc2vm15 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.16 arc2vm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.16 arc2vm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.17 arc2vm17 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.17 arc2vm17 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.170 arc2_access_1 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.170 arc2_access_1 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.18 arc2vm18 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.18 arc2vm18 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.19 arc2vm19 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.19 arc2vm19 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.20 arc2vm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.20 arc2vm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.21 arc2vm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.21 arc2vm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.22 arc2vm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.22 arc2vm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.23 arc2vm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.23 arc2vm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.28 arc2vm28 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.28 arc2vm28 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.29 arc2vm29 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.29 arc2vm29 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.3 arc2vm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.3 arc2vm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.30 arc2vm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.30 arc2vm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.31 arc2vm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.31 arc2vm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.34 arc2vm70 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.34 arc2vm70 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.38 arc2vm85 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.38 arc2vm85 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.39 arc2vm86 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.39 arc2vm86 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.4 arc2vm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.4 arc2vm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.5 arc2vm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.5 arc2vm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.6 arc2vm6 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.6 arc2vm6 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.7 arc2vm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.7 arc2vm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.8 arc2vm8 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.8 arc2vm8 rubychen 陳倢縈"
        },
        {
          "name": "172.18.242.9 arc2vm9 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.242.9 arc2vm9 rubychen 陳倢縈"
        },
        {
          "name": "172.18.243.10 arc31vm10 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.10 arc31vm10 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.106 arc31_access_2 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.106 arc31_access_2 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.11 arc31vm11 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.11 arc31vm11 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.12 arc31vm12 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.12 arc31vm12 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.13 arc31vm13 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.13 arc31vm13 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.14 arc31vm14 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.14 arc31vm14 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.15 arc31vm15 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.15 arc31vm15 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.16 arc31vm16 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.16 arc31vm16 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.17 arc31vm17 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.17 arc31vm17 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.170 arc31_access_1 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.170 arc31_access_1 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.18 arc31vm18 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.18 arc31vm18 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.19 arc31vm19 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.19 arc31vm19 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.20 arc31vm20 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.20 arc31vm20 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.21 arc31vm21 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.21 arc31vm21 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.22 arc31vm22 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.22 arc31vm22 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.23 arc31vm23 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.23 arc31vm23 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.24 arc31vm24 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.24 arc31vm24 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.25 arc31vm25 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.25 arc31vm25 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.26 arc31vm26 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.26 arc31vm26 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.27 arc31vm27 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.27 arc31vm27 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.28 arc31vm28 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.28 arc31vm28 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.29 arc31vm29 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.29 arc31vm29 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.3 arc31vm3 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.3 arc31vm3 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.30 arc31vm66 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.30 arc31vm66 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.31 arc31vm67 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.31 arc31vm67 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.32 arc31vm68 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.32 arc31vm68 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.33 arc31vm69 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.33 arc31vm69 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.34 arc31vm70 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.34 arc31vm70 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.35 arc31vm71 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.35 arc31vm71 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.38 arc31vm85 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.38 arc31vm85 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.39 arc31vm86 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.39 arc31vm86 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.4 arc31vm4 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.4 arc31vm4 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.43 arc31vm150 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.43 arc31vm150 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.44 arc31vm151 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.44 arc31vm151 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.45 arc31vm152 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.45 arc31vm152 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.46 arc31vm46 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.46 arc31vm46 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.47 arc31vm47 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.47 arc31vm47 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.48 arc31vm48 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.48 arc31vm48 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.5 arc31vm5 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.5 arc31vm5 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.57 arc31vm47 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.57 arc31vm47 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.58 arc31vm71 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.58 arc31vm71 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.6 arc31vm6 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.6 arc31vm6 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.7 arc31vm7 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.7 arc31vm7 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.8 arc31vm8 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.8 arc31vm8 ianpeng 彭英樹"
        },
        {
          "name": "172.18.243.9 arc31vm9 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.243.9 arc31vm9 ianpeng 彭英樹"
        },
        {
          "name": "172.18.244.10 arc41vm10 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.10 arc41vm10 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.106 arc41_access_2 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.106 arc41_access_2 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.11 arc41vm11 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.11 arc41vm11 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.12 arc41vm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.12 arc41vm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.13 arc41vm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.13 arc41vm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.14 arc41vm14 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.14 arc41vm14 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.15 arc41vm15 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.15 arc41vm15 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.16 arc41vm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.16 arc41vm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.17 arc41vm17 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.17 arc41vm17 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.170 arc41_access_1 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.170 arc41_access_1 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.18 arc41vm18 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.18 arc41vm18 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.19 arc41vm19 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.19 arc41vm19 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.20 arc41vm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.20 arc41vm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.21 arc41vm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.21 arc41vm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.22 arc41vm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.22 arc41vm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.23 arc41vm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.23 arc41vm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.24 arc41vm24 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.24 arc41vm24 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.25 arc41vm25 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.25 arc41vm25 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.26 arc41vm26 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.26 arc41vm26 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.27 arc41vm27 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.27 arc41vm27 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.28 arc41vm28 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.28 arc41vm28 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.29 arc41vm29 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.29 arc41vm29 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.3 arc41vm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.3 arc41vm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.30 arc41vm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.30 arc41vm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.31 arc41vm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.31 arc41vm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.32 arc41vm68 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.32 arc41vm68 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.33 arc41vm69 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.33 arc41vm69 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.34 arc41vm70 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.34 arc41vm70 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.35 ARC41vm71 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.35 ARC41vm71 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.38 arc41vm85 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.38 arc41vm85 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.39 arc41vm86 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.39 arc41vm86 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.4 arc41vm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.4 arc41vm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.43 arc41vm150 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.43 arc41vm150 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.44 arc41vm151 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.44 arc41vm151 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.45 arc41vm152 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.45 arc41vm152 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.46 ARC41vm46 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.46 ARC41vm46 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.47 ARC41vm47 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.47 ARC41vm47 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.48 ARC41vm48 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.48 ARC41vm48 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.5 arc41vm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.5 arc41vm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.57 ARC41vm47 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.57 ARC41vm47 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.58 arc41vm70 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.58 arc41vm70 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.6 arc41vm6 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.6 arc41vm6 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.7 arc41vm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.7 arc41vm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.8 arc41vm8 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.8 arc41vm8 rubychen 陳倢縈"
        },
        {
          "name": "172.18.244.9 arc41vm9 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.244.9 arc41vm9 rubychen 陳倢縈"
        },
        {
          "name": "172.18.245.10 arc11vm10 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.10 arc11vm10 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.106 arc11_access_2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.106 arc11_access_2 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.11 arc11vm11 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.11 arc11vm11 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.12 arc11vm12 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.12 arc11vm12 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.13 arc11vm13 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.13 arc11vm13 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.14 arc11vm14 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.14 arc11vm14 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.15 arc11vm15 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.15 arc11vm15 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.16 arc11vm16 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.16 arc11vm16 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.17 arc11vm17 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.17 arc11vm17 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.170 arc11_access_1 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.170 arc11_access_1 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.18 arc11vm18 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.18 arc11vm18 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.19 arc11vm19 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.19 arc11vm19 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.20 arc11vm20 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.20 arc11vm20 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.21 arc11vm21 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.21 arc11vm21 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.22 arc11vm22 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.22 arc11vm22 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.23 arc11vm23 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.23 arc11vm23 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.24 arc11vm24 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.24 arc11vm24 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.25 arc11vm25 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.25 arc11vm25 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.26 arc11vm26 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.26 arc11vm26 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.27 arc11vm27 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.27 arc11vm27 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.28 arc11vm28 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.28 arc11vm28 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.29 arc11vm29 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.29 arc11vm29 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.3 arc11vm3 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.3 arc11vm3 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.30 arc11vm66 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.30 arc11vm66 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.31 arc11vm67 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.31 arc11vm67 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.32 arc11vm68 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.32 arc11vm68 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.33 arc11vm69 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.33 arc11vm69 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.34 arc11vm70 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.34 arc11vm70 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.35 arc11vm71 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.35 arc11vm71 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.38 arc11vm85 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.38 arc11vm85 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.39 arc11vm86 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.39 arc11vm86 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.4 arc11vm4 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.4 arc11vm4 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.43 arc11vm150 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.43 arc11vm150 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.44 arc11vm151 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.44 arc11vm151 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.45 arc11vm152 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.45 arc11vm152 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.46 arc11vm46 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.46 arc11vm46 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.47 arc11vm47 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.47 arc11vm47 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.48 arc11vm48 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.48 arc11vm48 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.5 arc11vm5 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.5 arc11vm5 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.57 arc11vm29 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.57 arc11vm29 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.58 arc11vm70 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.58 arc11vm70 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.6 arc11vm6 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.6 arc11vm6 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.7 arc11vm7 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.7 arc11vm7 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.8 arc11vm8 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.8 arc11vm8 melvinkung 龔永安"
        },
        {
          "name": "172.18.245.9 arc11vm9 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.245.9 arc11vm9 melvinkung 龔永安"
        },
        {
          "name": "172.18.246.10 arc21vm10 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.10 arc21vm10 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.11 arc21vm11 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.11 arc21vm11 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.12 arc21vm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.12 arc21vm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.13 arc21vm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.13 arc21vm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.14 arc21vm14 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.14 arc21vm14 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.15 arc21vm15 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.15 arc21vm15 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.16 arc21vm16 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.16 arc21vm16 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.17 arc21vm17 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.17 arc21vm17 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.170 arc21_access_1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.170 arc21_access_1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.18 arc21vm18 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.18 arc21vm18 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.19 arc21vm19 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.19 arc21vm19 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.20 arc21vm20 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.20 arc21vm20 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.21 arc21vm21 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.21 arc21vm21 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.22 arc21vm22 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.22 arc21vm22 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.23 arc21vm23 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.23 arc21vm23 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.24 arc21vm24 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.24 arc21vm24 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.25 arc21vm25 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.25 arc21vm25 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.26 arc21vm26 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.26 arc21vm26 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.27 arc21vm27 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.27 arc21vm27 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.28 arc21vm28 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.28 arc21vm28 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.29 arc21vm29 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.29 arc21vm29 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.3 arc21vm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.3 arc21vm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.30 arc21vm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.30 arc21vm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.31 arc21vm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.31 arc21vm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.32 arc21vm68 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.32 arc21vm68 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.33 arc21vm69 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.33 arc21vm69 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.34 arc21vm70 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.34 arc21vm70 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.35 arc21vm71 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.35 arc21vm71 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.38 arc21vm85 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.38 arc21vm85 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.39 arc21vm86 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.39 arc21vm86 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.4 arc21vm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.4 arc21vm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.40 arc21vm73 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.40 arc21vm73 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.41 arc21vm74 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.41 arc21vm74 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.42 arc21vm75 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.42 arc21vm75 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.43 arc21vm150 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.43 arc21vm150 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.44 arc21vm151 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.44 arc21vm151 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.45 arc21vm152 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.45 arc21vm152 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.5 arc21vm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.5 arc21vm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.57 arc21vm29 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.57 arc21vm29 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.58 arc21vm71 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.58 arc21vm71 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.6 arc21vm6 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.6 arc21vm6 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.7 arc21vm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.7 arc21vm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.8 arc21vm8 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.8 arc21vm8 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.246.9 arc21vm9 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.246.9 arc21vm9 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.247.10 arc1vm16 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.10 arc1vm16 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.100 arc2vm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.100 arc2vm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.101 arc2vm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.101 arc2vm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.102 arc2vm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.102 arc2vm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.103 arc2vm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.103 arc2vm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.104 arc2vm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.104 arc2vm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.105 arc2vm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.105 arc2vm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.106 arc2vm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.106 arc2vm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.107 arc2vm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.107 arc2vm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.108 arc2vm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.108 arc2vm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.109 arc2vm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.109 arc2vm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.11 arc1vm20 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.11 arc1vm20 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.110 arc2vm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.110 arc2vm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.115 arc2vm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.115 arc2vm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.116 arc2vm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.116 arc2vm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.12 arc1vm21 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.12 arc1vm21 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.13 arc1vm22 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.13 arc1vm22 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.14 arc1vm23 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.14 arc1vm23 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.164 arc31vm3 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.164 arc31vm3 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.165 arc31vm4 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.165 arc31vm4 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.166 arc31vm5 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.166 arc31vm5 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.167 arc31vm7 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.167 arc31vm7 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.168 arc31vm12 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.168 arc31vm12 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.169 arc31vm13 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.169 arc31vm13 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.170 arc31vm16 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.170 arc31vm16 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.171 arc31vm20 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.171 arc31vm20 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.172 arc31vm21 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.172 arc31vm21 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.173 arc31vm22 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.173 arc31vm22 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.174 arc31vm23 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.174 arc31vm23 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.175 arc31vm24 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.175 arc31vm24 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.176 arc31vm25 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.176 arc31vm25 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.177 arc31vm26 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.177 arc31vm26 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.178 arc31vm27 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.178 arc31vm27 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.179 arc31vm66 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.179 arc31vm66 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.180 arc31vm67 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.180 arc31vm67 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.181 arc31vm68 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.181 arc31vm68 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.182 arc31vm69 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.182 arc31vm69 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.19 arc1vm66 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.19 arc1vm66 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.20 arc1vm67 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.20 arc1vm67 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.228 arc41vm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.228 arc41vm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.229 arc41vm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.229 arc41vm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.230 arc41vm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.230 arc41vm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.231 arc41vm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.231 arc41vm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.232 arc41vm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.232 arc41vm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.233 arc41vm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.233 arc41vm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.234 arc41vm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.234 arc41vm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.235 arc41vm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.235 arc41vm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.236 arc41vm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.236 arc41vm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.237 arc41vm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.237 arc41vm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.238 arc41vm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.238 arc41vm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.239 arc41vm24 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.239 arc41vm24 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.240 arc41vm25 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.240 arc41vm25 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.241 arc41vm26 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.241 arc41vm26 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.242 arc41vm27 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.242 arc41vm27 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.243 arc41vm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.243 arc41vm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.244 arc41vm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.244 arc41vm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.245 arc41vm68 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.245 arc41vm68 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.246 arc41vm69 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.247.246 arc41vm69 rubychen 陳倢縈"
        },
        {
          "name": "172.18.247.4 arc1vm3 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.4 arc1vm3 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.5 arc1vm4 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.5 arc1vm4 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.6 arc1vm5 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.6 arc1vm5 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.7 arc1vm7 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.7 arc1vm7 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.8 arc1vm12 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.8 arc1vm12 ianpeng 彭英樹"
        },
        {
          "name": "172.18.247.9 arc1vm13 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.247.9 arc1vm13 ianpeng 彭英樹"
        },
        {
          "name": "172.18.248.100 arc21vm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.100 arc21vm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.101 arc21vm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.101 arc21vm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.102 arc21vm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.102 arc21vm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.103 arc21vm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.103 arc21vm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.104 arc21vm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.104 arc21vm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.105 arc21vm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.105 arc21vm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.106 arc21vm16 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.106 arc21vm16 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.107 arc21vm20 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.107 arc21vm20 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.108 arc21vm21 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.108 arc21vm21 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.109 arc21vm22 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.109 arc21vm22 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.110 arc21vm23 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.110 arc21vm23 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.111 arc21vm24 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.111 arc21vm24 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.112 arc21vm25 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.112 arc21vm25 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.113 arc21vm26 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.113 arc21vm26 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.114 arc21vm27 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.114 arc21vm27 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.115 arc21vm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.115 arc21vm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.116 arc21vm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.116 arc21vm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.117 arc21vm68 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.117 arc21vm68 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.118 arc21vm69 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.248.118 arc21vm69 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.248.36 arc11vm3 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.36 arc11vm3 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.37 arc11vm4 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.37 arc11vm4 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.38 arc11vm5 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.38 arc11vm5 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.39 arc11vm7 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.39 arc11vm7 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.40 arc11vm12 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.40 arc11vm12 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.41 arc11vm13 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.41 arc11vm13 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.42 arc11vm16 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.42 arc11vm16 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.43 arc11vm20 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.43 arc11vm20 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.44 arc11vm21 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.44 arc11vm21 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.45 arc11vm22 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.45 arc11vm22 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.46 arc11vm23 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.46 arc11vm23 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.47 arc11vm24 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.47 arc11vm24 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.48 arc11vm25 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.48 arc11vm25 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.49 arc11vm26 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.49 arc11vm26 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.50 arc11vm27 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.50 arc11vm27 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.51 arc11vm66 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.51 arc11vm66 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.52 arc11vm67 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.52 arc11vm67 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.53 arc11vm68 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.53 arc11vm68 melvinkung 龔永安"
        },
        {
          "name": "172.18.248.54 arc11vm69 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.248.54 arc11vm69 melvinkung 龔永安"
        },
        {
          "name": "172.18.249.225 deafww11 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.249.225 deafww11 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.249.226 deafww12 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.249.226 deafww12 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.249.227 deafww12 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.249.227 deafww12 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.249.97 deafwa11 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.249.97 deafwa11 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.249.98 deafwa12 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.249.98 deafwa12 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.249.99 deafwa12 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.249.99 deafwa12 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.2.75 TNMR27-01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.2.75 TNMR27-01 dennishuang 黃室儒"
        },
        {
          "name": "172.18.2.76 TNMR27-02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.2.76 TNMR27-02 dennishuang 黃室儒"
        },
        {
          "name": "172.18.30.1 S-NEO-08-HMI01 johnnyliu 劉振偉",
          "role": "checkbox",
          "ariaName": "172.18.30.1 S-NEO-08-HMI01 johnnyliu 劉振偉"
        },
        {
          "name": "172.18.30.129 CBC-MAP-A chinghesignchou 周慶賢",
          "role": "checkbox",
          "ariaName": "172.18.30.129 CBC-MAP-A chinghesignchou 周慶賢"
        },
        {
          "name": "172.18.30.148 EPCTS ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.30.148 EPCTS ianpeng 彭英樹"
        },
        {
          "name": "172.18.30.18 VoLTETS ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.30.18 VoLTETS ianpeng 彭英樹"
        },
        {
          "name": "172.18.30.2 S-NEO-08-CCTV01 johnnyliu 劉振偉",
          "role": "checkbox",
          "ariaName": "172.18.30.2 S-NEO-08-CCTV01 johnnyliu 劉振偉"
        },
        {
          "name": "172.18.30.84 nfmp01-neo8-1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.30.84 nfmp01-neo8-1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.30.86 nfmp01-neo8-2 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.30.86 nfmp01-neo8-2 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.3.101 splunk_forwarder_18 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.101 splunk_forwarder_18 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.106 splunk_search_14 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.106 splunk_search_14 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.113 splunk_index_113 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.113 splunk_index_113 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.31.226 SRMGY01TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.226 SRMGY01TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.228 SRMGY02TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.228 SRMGY02TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.230 SRMGY03TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.230 SRMGY03TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.232 SRMGY04TNES01 frankhsieh 謝東守",
          "role": "checkbox",
          "ariaName": "172.18.31.232 SRMGY04TNES01 frankhsieh 謝東守"
        },
        {
          "name": "172.18.3.125 splunk-license-manager-01 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.125 splunk-license-manager-01 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.31.52 CMGY01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.52 CMGY01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.54 CMMY01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.54 CMMY01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.61 MCY03TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.61 MCY03TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.64 vNTASY01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.64 vNTASY01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.66 vCSCFY01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.66 vCSCFY01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.84 vMGCFY01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.84 vMGCFY01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.31.86 vASBCY01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.31.86 vASBCY01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.3.20 splunk-index-104 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.20 splunk-index-104 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.25 A7-JDSU-AP1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.3.25 A7-JDSU-AP1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.3.26 A7-JDSU-AP2 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.3.26 A7-JDSU-AP2 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.3.28 splunk-index-105 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.28 splunk-index-105 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.32 splunk-index-106 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.32 splunk-index-106 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.36 tcc_inad1_new samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.3.36 tcc_inad1_new samsonyao 姚希仁"
        },
        {
          "name": "172.18.3.37 tcc_inad2_new samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.3.37 tcc_inad2_new samsonyao 姚希仁"
        },
        {
          "name": "172.18.3.38 tcc-inad3-2016 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.3.38 tcc-inad3-2016 samsonyao 姚希仁"
        },
        {
          "name": "172.18.3.39 tcc_inad4_new samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.3.39 tcc_inad4_new samsonyao 姚希仁"
        },
        {
          "name": "172.18.3.42 tcc_inad5 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.3.42 tcc_inad5 samsonyao 姚希仁"
        },
        {
          "name": "172.18.3.44 splunk-index-107 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.44 splunk-index-107 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.50 splunk-index-108 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.50 splunk-index-108 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.51 splunk-search-01 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.51 splunk-search-01 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.53 twmism-RH gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.53 twmism-RH gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.60 splunk-search-02 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.60 splunk-search-02 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.36.1 SRMGY01TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.36.1 SRMGY01TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.36.135 CMGY02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.36.135 CMGY02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.36.15 S-TCH-02-HMI01 frankhsieh 謝東守",
          "role": "checkbox",
          "ariaName": "172.18.36.15 S-TCH-02-HMI01 frankhsieh 謝東守"
        },
        {
          "name": "172.18.3.62 splunk-search-03 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.62 splunk-search-03 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.36.223 S-TCH-02-CCTV03 frankhsieh 謝東守",
          "role": "checkbox",
          "ariaName": "172.18.36.223 S-TCH-02-CCTV03 frankhsieh 謝東守"
        },
        {
          "name": "172.18.36.23 VASBCY02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.36.23 VASBCY02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.36.3 SRMGY02TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.36.3 SRMGY02TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.36.5 SRMGY03TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.36.5 SRMGY03TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.36.7 SRMGY04TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.36.7 SRMGY04TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.3.73 splunk-search-04 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.73 splunk-search-04 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.79 splunk-search-05 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.79 splunk-search-05 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.81 splunk-forwarder-01 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.81 splunk-forwarder-01 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.84 splunk-forwarder-02 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.84 splunk-forwarder-02 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.85 splunk-forwarder-03 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.85 splunk-forwarder-03 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.3.89 splunk-forwarder-04 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.89 splunk-forwarder-04 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.39.136 venumw01-master01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.39.136 venumw01-master01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.39.137 venumw01-edge01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.39.137 venumw01-edge01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.39.138 venumw01-edge02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.39.138 venumw01-edge02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.39.152 venumw01-master01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.39.152 venumw01-master01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.39.49 vpcrfw01-ioho-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.39.49 vpcrfw01-ioho-1 donywu 吳樹東"
        },
        {
          "name": "172.18.39.50 vpcrfw01-ioho-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.39.50 vpcrfw01-ioho-0 donywu 吳樹東"
        },
        {
          "name": "172.18.39.51 vpcrfw01-ioho-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.39.51 vpcrfw01-ioho-1 donywu 吳樹東"
        },
        {
          "name": "172.18.3.96 splunk-forwarder-05 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.3.96 splunk-forwarder-05 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.39.65 vpcrfw01-oame-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.39.65 vpcrfw01-oame-1 donywu 吳樹東"
        },
        {
          "name": "172.18.39.66 vpcrfw01-oame-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.66 vpcrfw01-oame-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.39.67 vpcrfw01-oame-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.67 vpcrfw01-oame-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.39.68 vpcrfw01-cdr-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.68 vpcrfw01-cdr-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.39.69 vpcrfw01-cdr-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.69 vpcrfw01-cdr-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.39.70 vpcrfw01-ioho-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.39.70 vpcrfw01-ioho-1 donywu 吳樹東"
        },
        {
          "name": "172.18.39.71 vpcrfw01-ioho-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.71 vpcrfw01-ioho-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.39.72 vpcrfw01-ioho-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.72 vpcrfw01-ioho-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.39.91 vpcrfw01-maestro leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.39.91 vpcrfw01-maestro leonardlin 林冽佑"
        },
        {
          "name": "172.18.4.103 S-NHU-02-CCTV01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.4.103 S-NHU-02-CCTV01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.4.152 S-NHU-02-CCTV02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.4.152 S-NHU-02-CCTV02 rubychen 陳倢縈"
        },
        {
          "name": "172.18.4.199 S-NEO-06-SM01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.4.199 S-NEO-06-SM01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.4.200 S-NEO-06-GR rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.4.200 S-NEO-06-GR rubychen 陳倢縈"
        },
        {
          "name": "172.18.4.207 S-NEO-06-Web rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.4.207 S-NEO-06-Web rubychen 陳倢縈"
        },
        {
          "name": "172.18.42.154 S-TAN-02-CCTV02 ckchen 陳志剛",
          "role": "checkbox",
          "ariaName": "172.18.42.154 S-TAN-02-CCTV02 ckchen 陳志剛"
        },
        {
          "name": "172.18.4.228 S-NEO-06-BackUp rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.4.228 S-NEO-06-BackUp rubychen 陳倢縈"
        },
        {
          "name": "172.18.43.112 vNTASZ01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.112 vNTASZ01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.114 vCSCFZ01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.114 vCSCFZ01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.116 vMGCFZ01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.116 vMGCFZ01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.118 vASBCZ01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.118 vASBCZ01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.122 vASBCZ02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.122 vASBCZ02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.126 MCZ02TNES williamyang 楊煒男",
          "role": "checkbox",
          "ariaName": "172.18.43.126 MCZ02TNES williamyang 楊煒男"
        },
        {
          "name": "172.18.43.128 SRMGZ01TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.128 SRMGZ01TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.130 SRMGZ02TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.130 SRMGZ02TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.132 SRMGZ03TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.132 SRMGZ03TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.134 SRMGZ04TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.43.134 SRMGZ04TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.43.161 SRMGZ01TNES02 cjchang 張啟榮",
          "role": "checkbox",
          "ariaName": "172.18.43.161 SRMGZ01TNES02 cjchang 張啟榮"
        },
        {
          "name": "172.18.43.163 SRMGZ02TNES02 cjchang 張啟榮",
          "role": "checkbox",
          "ariaName": "172.18.43.163 SRMGZ02TNES02 cjchang 張啟榮"
        },
        {
          "name": "172.18.43.165 SRMGZ03TNES02 cjchang 張啟榮",
          "role": "checkbox",
          "ariaName": "172.18.43.165 SRMGZ03TNES02 cjchang 張啟榮"
        },
        {
          "name": "172.18.43.167 SRMGZ04TNES02 cjchang 張啟榮",
          "role": "checkbox",
          "ariaName": "172.18.43.167 SRMGZ04TNES02 cjchang 張啟榮"
        },
        {
          "name": "172.18.43.49 cjn04-data menghantsou 鄒孟翰",
          "role": "checkbox",
          "ariaName": "172.18.43.49 cjn04-data menghantsou 鄒孟翰"
        },
        {
          "name": "172.18.43.58 CJN-CloudSRM-01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "172.18.43.58 CJN-CloudSRM-01 carolchang 章雅媛"
        },
        {
          "name": "172.18.4.5 POC-EPO-SERVER abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.4.5 POC-EPO-SERVER abelpan 潘柏安"
        },
        {
          "name": "172.18.49.152 S-CJN-04-CCTV02 boninghuang 黃柏寧",
          "role": "checkbox",
          "ariaName": "172.18.49.152 S-CJN-04-CCTV02 boninghuang 黃柏寧"
        },
        {
          "name": "172.18.49.153 S-CJN-04-Guard boninghuang 黃柏寧",
          "role": "checkbox",
          "ariaName": "172.18.49.153 S-CJN-04-Guard boninghuang 黃柏寧"
        },
        {
          "name": "172.18.49.154 S-CJN-04-CCTV boninghuang 黃柏寧",
          "role": "checkbox",
          "ariaName": "172.18.49.154 S-CJN-04-CCTV boninghuang 黃柏寧"
        },
        {
          "name": "172.18.53.193 vdraw01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.193 vdraw01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.194 vdraw01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.194 vdraw01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.195 vdraw01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.195 vdraw01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.210 vdraw01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.210 vdraw01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.211 vdraw01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.211 vdraw01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.225 vdrasmw01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.225 vdrasmw01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.226 vdrasmw01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.226 vdrasmw01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.227 vdrasmw01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.227 vdrasmw01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.242 vdrasmw01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.242 vdrasmw01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.53.243 vdrasmw01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.53.243 vdrasmw01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.55.115 CMGA01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.115 CMGA01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.117 CMMA01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.117 CMMA01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.127 SRMGA03TNES01 tigerpan 潘如琥",
          "role": "checkbox",
          "ariaName": "172.18.55.127 SRMGA03TNES01 tigerpan 潘如琥"
        },
        {
          "name": "172.18.55.129 SRMGA03TNES02 tigerpan 潘如琥",
          "role": "checkbox",
          "ariaName": "172.18.55.129 SRMGA03TNES02 tigerpan 潘如琥"
        },
        {
          "name": "172.18.55.13 SRMGA01TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.13 SRMGA01TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.131 ePDGA01TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.131 ePDGA01TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.138 ePDGA02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.138 ePDGA02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.142 SRMGA04TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.142 SRMGA04TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.15 SRMGA04TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.15 SRMGA04TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.153 S-MQN-04-HMI01 tigerpan 潘如琥",
          "role": "checkbox",
          "ariaName": "172.18.55.153 S-MQN-04-HMI01 tigerpan 潘如琥"
        },
        {
          "name": "172.18.55.171 S-MQN-04-CCTV01 tigerpan 潘如琥",
          "role": "checkbox",
          "ariaName": "172.18.55.171 S-MQN-04-CCTV01 tigerpan 潘如琥"
        },
        {
          "name": "172.18.55.181 SMFA01TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.181 SMFA01TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.183 SMFA02TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.183 SMFA02TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.185 AMFA01TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.185 AMFA01TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.187 AMFA02TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.187 AMFA02TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.189 vNTASA01TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.189 vNTASA01TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.191 vCSCFA01TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.191 vCSCFA01TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.193 vMGCFA01TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.193 vMGCFA01TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.195 vASBCA01TNES gavinluo 羅志仁",
          "role": "checkbox",
          "ariaName": "172.18.55.195 vASBCA01TNES gavinluo 羅志仁"
        },
        {
          "name": "172.18.55.199 vASBCA02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.199 vASBCA02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.39 SRMGA02TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.39 SRMGA02TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.41 CMGA02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.41 CMGA02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.43 CMMEA03TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.43 CMMEA03TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.45 CMMEA04TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.45 CMMEA04TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.47 SRMGA02TNES02 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.47 SRMGA02TNES02 ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.65 vNTASA02TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.65 vNTASA02TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.74 CMMEA05TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.74 CMMEA05TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.76 CMMEA06TNES ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.76 CMMEA06TNES ianpeng 彭英樹"
        },
        {
          "name": "172.18.55.9 SRMGA01TNES01 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.55.9 SRMGA01TNES01 ianpeng 彭英樹"
        },
        {
          "name": "172.18.62.1 sdl21w-db-access-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.1 sdl21w-db-access-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.10 sdl21w-db-access-vm9 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.10 sdl21w-db-access-vm9 donywu 吳樹東"
        },
        {
          "name": "172.18.62.11 sdl21w-db-access-vm10 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.11 sdl21w-db-access-vm10 donywu 吳樹東"
        },
        {
          "name": "172.18.62.12 sdl21w-db-access-vm11 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.12 sdl21w-db-access-vm11 donywu 吳樹東"
        },
        {
          "name": "172.18.62.129 sdla21w-sdla-processing-0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.129 sdla21w-sdla-processing-0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.130 sdla21w-sdla-processing-1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.130 sdla21w-sdla-processing-1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.131 sdla21w-sdla-processing-2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.131 sdla21w-sdla-processing-2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.132 sdla21w-sdla-processing-3 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.132 sdla21w-sdla-processing-3 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.133 sdla21w-sdla-processing-4 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.133 sdla21w-sdla-processing-4 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.134 sdla21w-sdla-processing-5 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.134 sdla21w-sdla-processing-5 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.135 sdla21w-sdla-processing-6 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.135 sdla21w-sdla-processing-6 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.137 sdla21w-sdla-operation-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.137 sdla21w-sdla-operation-0 donywu 吳樹東"
        },
        {
          "name": "172.18.62.138 sdla21w-sdla-operation-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.138 sdla21w-sdla-operation-1 donywu 吳樹東"
        },
        {
          "name": "172.18.62.139 sdla21w-sdla-operation-2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.139 sdla21w-sdla-operation-2 donywu 吳樹東"
        },
        {
          "name": "172.18.62.14 sdl21w-db-storage-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.14 sdl21w-db-storage-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.140 sdla21w-sdla-operation-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.140 sdla21w-sdla-operation-1 donywu 吳樹東"
        },
        {
          "name": "172.18.62.141 sdla21w-sdla-db-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.141 sdla21w-sdla-db-0 donywu 吳樹東"
        },
        {
          "name": "172.18.62.142 sdla21w-sdla-db-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.142 sdla21w-sdla-db-1 donywu 吳樹東"
        },
        {
          "name": "172.18.62.143 sdla21w-sdla-db-2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.143 sdla21w-sdla-db-2 donywu 吳樹東"
        },
        {
          "name": "172.18.62.15 sdl21w-db-storage-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.15 sdl21w-db-storage-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.16 sdl21w-db-storage-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.16 sdl21w-db-storage-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.161 pgw21w-pgw-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.161 pgw21w-pgw-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.162 pgw21w-pgw-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.162 pgw21w-pgw-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.164 pgw21w-pgwlb-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.164 pgw21w-pgwlb-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.165 pgw21w-pgwlb-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.165 pgw21w-pgwlb-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.166 pgw21w-pgwops-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.166 pgw21w-pgwops-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.167 pgw21w-pgwops-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.167 pgw21w-pgwops-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.168 pgw21w-pgwops-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.168 pgw21w-pgwops-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.169 pgw21w-pgwops-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.169 pgw21w-pgwops-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.62.17 sdl21w-db-storage-vm3 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.17 sdl21w-db-storage-vm3 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.170 pgw21w-pgwlb-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.170 pgw21w-pgwlb-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.62.18 sdl21w-db-storage-vm4 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.18 sdl21w-db-storage-vm4 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.19 sdl21w-db-storage-vm5 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.19 sdl21w-db-storage-vm5 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.2 sdl21w-db-access-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.2 sdl21w-db-access-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.20 sdl21w-db-storage-vm6 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.20 sdl21w-db-storage-vm6 donywu 吳樹東"
        },
        {
          "name": "172.18.62.21 sdl21w-db-storage-vm7 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.21 sdl21w-db-storage-vm7 donywu 吳樹東"
        },
        {
          "name": "172.18.62.22 sdl21w-db-storage-vm8 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.22 sdl21w-db-storage-vm8 donywu 吳樹東"
        },
        {
          "name": "172.18.62.225 vcscfw01cmr01 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.62.225 vcscfw01cmr01 leonardlin 林冽佑"
        },
        {
          "name": "172.18.62.226 vcscfw01cmr02 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.62.226 vcscfw01cmr02 leonardlin 林冽佑"
        },
        {
          "name": "172.18.62.227 vcscfw01cmr01 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.227 vcscfw01cmr01 donywu 吳樹東"
        },
        {
          "name": "172.18.62.23 sdl21w-db-storage-vm9 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.23 sdl21w-db-storage-vm9 donywu 吳樹東"
        },
        {
          "name": "172.18.62.24 sdl21w-db-storage-vm10 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.24 sdl21w-db-storage-vm10 donywu 吳樹東"
        },
        {
          "name": "172.18.62.241 vcscfw01cmr01 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.241 vcscfw01cmr01 donywu 吳樹東"
        },
        {
          "name": "172.18.62.242 vcscfw01cmr02 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.242 vcscfw01cmr02 donywu 吳樹東"
        },
        {
          "name": "172.18.62.25 sdl21w-db-storage-vm11 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.25 sdl21w-db-storage-vm11 donywu 吳樹東"
        },
        {
          "name": "172.18.62.26 sdl21w-db-storage-vm12 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.26 sdl21w-db-storage-vm12 donywu 吳樹東"
        },
        {
          "name": "172.18.62.27 sdl21w-db-storage-vm13 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.27 sdl21w-db-storage-vm13 donywu 吳樹東"
        },
        {
          "name": "172.18.62.28 sdl21w-db-storage-vm14 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.28 sdl21w-db-storage-vm14 donywu 吳樹東"
        },
        {
          "name": "172.18.62.29 sdl21w-db-storage-vm15 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.29 sdl21w-db-storage-vm15 donywu 吳樹東"
        },
        {
          "name": "172.18.62.3 sdl21w-db-access-vm2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.3 sdl21w-db-access-vm2 donywu 吳樹東"
        },
        {
          "name": "172.18.62.30 sdl21w-db-storage-vm16 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.30 sdl21w-db-storage-vm16 donywu 吳樹東"
        },
        {
          "name": "172.18.62.31 sdl21w-db-storage-vm17 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.31 sdl21w-db-storage-vm17 donywu 吳樹東"
        },
        {
          "name": "172.18.62.32 sdl21w-db-storage-vm18 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.32 sdl21w-db-storage-vm18 donywu 吳樹東"
        },
        {
          "name": "172.18.62.33 sdl21w-db-storage-vm19 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.33 sdl21w-db-storage-vm19 donywu 吳樹東"
        },
        {
          "name": "172.18.62.34 sdl21w-db-storage-vm20 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.34 sdl21w-db-storage-vm20 donywu 吳樹東"
        },
        {
          "name": "172.18.62.35 sdl21w-db-storage-vm21 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.35 sdl21w-db-storage-vm21 donywu 吳樹東"
        },
        {
          "name": "172.18.62.36 sdl21w-db-storage-vm22 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.36 sdl21w-db-storage-vm22 donywu 吳樹東"
        },
        {
          "name": "172.18.62.37 sdl21w-db-storage-vm23 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.37 sdl21w-db-storage-vm23 donywu 吳樹東"
        },
        {
          "name": "172.18.62.38 sdl21w-db-storage-vm24 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.38 sdl21w-db-storage-vm24 donywu 吳樹東"
        },
        {
          "name": "172.18.62.39 sdl21w-db-storage-vm25 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.39 sdl21w-db-storage-vm25 donywu 吳樹東"
        },
        {
          "name": "172.18.62.4 sdl21w-db-access-vm3 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.4 sdl21w-db-access-vm3 donywu 吳樹東"
        },
        {
          "name": "172.18.62.40 sdl21w-db-storage-vm26 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.40 sdl21w-db-storage-vm26 donywu 吳樹東"
        },
        {
          "name": "172.18.62.41 sdl21w-db-storage-vm27 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.41 sdl21w-db-storage-vm27 donywu 吳樹東"
        },
        {
          "name": "172.18.62.42 sdl21w-ops-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.42 sdl21w-ops-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.43 sdl21w-ops-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.43 sdl21w-ops-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.44 sdl21w-ops-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.44 sdl21w-ops-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.45 sdl21w-diag-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.45 sdl21w-diag-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.46 sdl21w-diag-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.46 sdl21w-diag-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.47 sdl21w-diag-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.47 sdl21w-diag-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.48 sdl21w-tele-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.48 sdl21w-tele-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.49 sdl21w-tele-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.49 sdl21w-tele-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.5 sdl21w-db-access-vm4 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.5 sdl21w-db-access-vm4 donywu 吳樹東"
        },
        {
          "name": "172.18.62.50 sdl21w-tele-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.50 sdl21w-tele-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.51 sdl21w-ntf-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.51 sdl21w-ntf-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.52 sdl21w-ntf-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.52 sdl21w-ntf-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.53 sdl21w-ntf-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.53 sdl21w-ntf-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.59 sdl21w-diag-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.59 sdl21w-diag-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.6 sdl21w-db-access-vm5 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.6 sdl21w-db-access-vm5 donywu 吳樹東"
        },
        {
          "name": "172.18.62.60 sdl21w-ops-vm1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.60 sdl21w-ops-vm1 donywu 吳樹東"
        },
        {
          "name": "172.18.62.61 sdl21w-tele-vm1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.61 sdl21w-tele-vm1 donywu 吳樹東"
        },
        {
          "name": "172.18.62.62 sdl21w-sync-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.62 sdl21w-sync-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.63 sdl21w-sync-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.62.63 sdl21w-sync-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.62.64 sdl21w-sync-vm2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.64 sdl21w-sync-vm2 donywu 吳樹東"
        },
        {
          "name": "172.18.62.7 sdl21w-db-access-vm6 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.7 sdl21w-db-access-vm6 donywu 吳樹東"
        },
        {
          "name": "172.18.62.70 sdl21w-ntf-sync-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.70 sdl21w-ntf-sync-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.62.71 sdl21w-ntf-sync-vm1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.71 sdl21w-ntf-sync-vm1 donywu 吳樹東"
        },
        {
          "name": "172.18.62.72 sdl21w-ntf-sync-vm2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.72 sdl21w-ntf-sync-vm2 donywu 吳樹東"
        },
        {
          "name": "172.18.62.8 sdl21w-db-access-vm7 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.8 sdl21w-db-access-vm7 donywu 吳樹東"
        },
        {
          "name": "172.18.62.9 sdl21w-db-access-vm8 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.62.9 sdl21w-db-access-vm8 donywu 吳樹東"
        },
        {
          "name": "172.18.63.1 vhssw01-hss01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.1 vhssw01-hss01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.10 vhssw01-alb02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.10 vhssw01-alb02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.11 vhssw01hlr-01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.11 vhssw01hlr-01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.12 vhssw01hlr-02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.12 vhssw01hlr-02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.13 vhssw01hlr-03 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.13 vhssw01hlr-03 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.130 vcmrw01-cmr01 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.130 vcmrw01-cmr01 donywu 吳樹東"
        },
        {
          "name": "172.18.63.131 vcmrw01-cmr02 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.131 vcmrw01-cmr02 donywu 吳樹東"
        },
        {
          "name": "172.18.63.14 vhssw01hlr-04 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.14 vhssw01hlr-04 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.15 vhssw01hlr-05 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.15 vhssw01hlr-05 donywu 吳樹東"
        },
        {
          "name": "172.18.63.16 vhssw01hlr-06 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.16 vhssw01hlr-06 donywu 吳樹東"
        },
        {
          "name": "172.18.63.17 vhssw01hlr-07 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.17 vhssw01hlr-07 donywu 吳樹東"
        },
        {
          "name": "172.18.63.18 vhssw01hlr-08 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.18 vhssw01hlr-08 donywu 吳樹東"
        },
        {
          "name": "172.18.63.19 vhssw01hlr-09 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.19 vhssw01hlr-09 donywu 吳樹東"
        },
        {
          "name": "172.18.63.193 vcscfw01-oam-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.63.193 vcscfw01-oam-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.63.194 vcscfw01-oam-2 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.63.194 vcscfw01-oam-2 leonardlin 林冽佑"
        },
        {
          "name": "172.18.63.196 vcscfw01-oam-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.196 vcscfw01-oam-1 donywu 吳樹東"
        },
        {
          "name": "172.18.63.197 vcscfw01-cift-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.63.197 vcscfw01-cift-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.63.198 vcscfw01-cift-2 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.63.198 vcscfw01-cift-2 leonardlin 林冽佑"
        },
        {
          "name": "172.18.63.199 vcscfw01-cift-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.199 vcscfw01-cift-1 donywu 吳樹東"
        },
        {
          "name": "172.18.63.2 vhssw01-hss02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.2 vhssw01-hss02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.20 vhssw01hlr-10 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.20 vhssw01hlr-10 donywu 吳樹東"
        },
        {
          "name": "172.18.63.21 vhssw01hlr-11 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.21 vhssw01hlr-11 donywu 吳樹東"
        },
        {
          "name": "172.18.63.22 vhssw01hlr-12 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.22 vhssw01hlr-12 donywu 吳樹東"
        },
        {
          "name": "172.18.63.23 vhssw01hlr-13 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.23 vhssw01hlr-13 donywu 吳樹東"
        },
        {
          "name": "172.18.63.24 vhssw01hlr-14 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.24 vhssw01hlr-14 donywu 吳樹東"
        },
        {
          "name": "172.18.63.25 vhssw01hlr-15 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.25 vhssw01hlr-15 donywu 吳樹東"
        },
        {
          "name": "172.18.63.26 vhssw01hlr-16 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.26 vhssw01hlr-16 donywu 吳樹東"
        },
        {
          "name": "172.18.63.27 vhssw01hlr-17 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.27 vhssw01hlr-17 donywu 吳樹東"
        },
        {
          "name": "172.18.63.28 vhssw01hlr-18 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.28 vhssw01hlr-18 donywu 吳樹東"
        },
        {
          "name": "172.18.63.29 vhssw01hlr-19 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.29 vhssw01hlr-19 donywu 吳樹東"
        },
        {
          "name": "172.18.63.3 vhssw01-hss03 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.3 vhssw01-hss03 donywu 吳樹東"
        },
        {
          "name": "172.18.63.30 vhssw01hlr-20 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.30 vhssw01hlr-20 donywu 吳樹東"
        },
        {
          "name": "172.18.63.31 vhssw01hlr-21 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.31 vhssw01hlr-21 donywu 吳樹東"
        },
        {
          "name": "172.18.63.32 vhssw01hlr-22 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.32 vhssw01hlr-22 donywu 吳樹東"
        },
        {
          "name": "172.18.63.33 vhssw01hlr-23 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.33 vhssw01hlr-23 donywu 吳樹東"
        },
        {
          "name": "172.18.63.34 vhssw01hlr-24 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.34 vhssw01hlr-24 donywu 吳樹東"
        },
        {
          "name": "172.18.63.35 vhssw01hlr-25 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.35 vhssw01hlr-25 donywu 吳樹東"
        },
        {
          "name": "172.18.63.36 vhssw01slb-01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.36 vhssw01slb-01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.37 vhssw01slb-02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.37 vhssw01slb-02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.38 vhssw01-oam01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.38 vhssw01-oam01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.39 vhssw01-oam01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.39 vhssw01-oam01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.4 vhssw01-hss04 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.4 vhssw01-hss04 donywu 吳樹東"
        },
        {
          "name": "172.18.63.40 vhssw01-oam02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.40 vhssw01-oam02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.41 vcmrw01-cmr02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.41 vcmrw01-cmr02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.42 vcmrw01-cmr01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.42 vcmrw01-cmr01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.43 vcmrw01-cmr02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.43 vcmrw01-cmr02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.44 vhssw01-hss07 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.44 vhssw01-hss07 donywu 吳樹東"
        },
        {
          "name": "172.18.63.5 vhssw01-hss05 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.5 vhssw01-hss05 donywu 吳樹東"
        },
        {
          "name": "172.18.63.6 vhssw01-hss06 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.63.6 vhssw01-hss06 donywu 吳樹東"
        },
        {
          "name": "172.18.63.7 vhssw01-dlb01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.7 vhssw01-dlb01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.8 vhssw01-dlb02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.8 vhssw01-dlb02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.63.9 vhssw01-alb01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.63.9 vhssw01-alb01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.65.136 venuma01-master02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.65.136 venuma01-master02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.65.137 venuma01-edge03 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.65.137 venuma01-edge03 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.65.138 venuma01-edge04 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.65.138 venuma01-edge04 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.65.152 venuma01-master02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.65.152 venuma01-master02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.65.49 vpcrfa01-ioho-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.65.49 vpcrfa01-ioho-1 donywu 吳樹東"
        },
        {
          "name": "172.18.65.50 vpcrfa01-ioho-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.65.50 vpcrfa01-ioho-0 donywu 吳樹東"
        },
        {
          "name": "172.18.65.51 vpcrfa01-ioho-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.65.51 vpcrfa01-ioho-1 donywu 吳樹東"
        },
        {
          "name": "172.18.65.65 vpcrfa01-oame-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.65.65 vpcrfa01-oame-1 donywu 吳樹東"
        },
        {
          "name": "172.18.65.66 vpcrfa01-oame-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.65.66 vpcrfa01-oame-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.65.67 vpcrfa01-oame-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.65.67 vpcrfa01-oame-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.65.68 vpcrfa01-cdr-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.65.68 vpcrfa01-cdr-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.65.69 vpcrfa01-cdr-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.65.69 vpcrfa01-cdr-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.65.70 vpcrfa01-ioho-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.65.70 vpcrfa01-ioho-1 donywu 吳樹東"
        },
        {
          "name": "172.18.65.71 vpcrfa01-ioho-0 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.65.71 vpcrfa01-ioho-0 leonardlin 林冽佑"
        },
        {
          "name": "172.18.65.72 vpcrfa01-ioho-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.65.72 vpcrfa01-ioho-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.67.193 vdraa01-oame-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.67.193 vdraa01-oame-0 donywu 吳樹東"
        },
        {
          "name": "172.18.67.194 vdraa01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.67.194 vdraa01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.67.195 vdraa01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.67.195 vdraa01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.67.210 vdraa01-oame-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.67.210 vdraa01-oame-0 donywu 吳樹東"
        },
        {
          "name": "172.18.67.211 vdraa01-oame-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.67.211 vdraa01-oame-1 donywu 吳樹東"
        },
        {
          "name": "172.18.67.225 vdrasma01-oame-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.67.225 vdrasma01-oame-0 donywu 吳樹東"
        },
        {
          "name": "172.18.67.226 vdrasma01-oame-0 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.67.226 vdrasma01-oame-0 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.67.227 vdrasma01-oame-1 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.67.227 vdrasma01-oame-1 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.67.242 vdrasma01-oame-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.67.242 vdrasma01-oame-0 donywu 吳樹東"
        },
        {
          "name": "172.18.67.243 vdrasma01-oame-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.67.243 vdrasma01-oame-1 donywu 吳樹東"
        },
        {
          "name": "172.18.68.1 sdl11a-db-access-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.1 sdl11a-db-access-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.10 sdl11a-db-access-vm9 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.10 sdl11a-db-access-vm9 donywu 吳樹東"
        },
        {
          "name": "172.18.68.11 sdl11a-db-access-vm10 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.11 sdl11a-db-access-vm10 donywu 吳樹東"
        },
        {
          "name": "172.18.68.12 sdl11a-db-access-vm11 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.12 sdl11a-db-access-vm11 donywu 吳樹東"
        },
        {
          "name": "172.18.68.129 sdla11a-sdla-processing-0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.129 sdla11a-sdla-processing-0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.130 sdla11a-sdla-processing-1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.130 sdla11a-sdla-processing-1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.131 sdla11a-sdla-processing-2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.131 sdla11a-sdla-processing-2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.132 sdla11a-sdla-processing-3 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.132 sdla11a-sdla-processing-3 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.133 sdla11a-sdla-processing-4 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.133 sdla11a-sdla-processing-4 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.134 sdla11a-sdla-processing-5 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.134 sdla11a-sdla-processing-5 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.135 sdla11a-sdla-processing-6 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.135 sdla11a-sdla-processing-6 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.137 sdla11a-sdla-operation-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.137 sdla11a-sdla-operation-0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.138 sdla11a-sdla-operation-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.138 sdla11a-sdla-operation-1 donywu 吳樹東"
        },
        {
          "name": "172.18.68.139 sdla11a-sdla-operation-2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.139 sdla11a-sdla-operation-2 donywu 吳樹東"
        },
        {
          "name": "172.18.68.14 sdl11a-db-storage-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.14 sdl11a-db-storage-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.140 sdla11a-sdla-operation-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.140 sdla11a-sdla-operation-0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.141 sdla11a-sdla-db-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.141 sdla11a-sdla-db-0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.142 sdla11a-sdla-db-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.142 sdla11a-sdla-db-1 donywu 吳樹東"
        },
        {
          "name": "172.18.68.143 sdla11a-sdla-db-2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.143 sdla11a-sdla-db-2 donywu 吳樹東"
        },
        {
          "name": "172.18.68.15 sdl11a-db-storage-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.15 sdl11a-db-storage-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.16 sdl11a-db-storage-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.16 sdl11a-db-storage-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.161 pgw11a-pgw-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.161 pgw11a-pgw-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.162 pgw11a-pgw-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.162 pgw11a-pgw-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.164 pgw11a-pgwlb-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.164 pgw11a-pgwlb-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.165 pgw11a-pgwlb-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.165 pgw11a-pgwlb-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.166 pgw11a-pgwops-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.166 pgw11a-pgwops-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.167 pgw11a-pgwops-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.167 pgw11a-pgwops-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.168 pgw11a-pgwops-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.168 pgw11a-pgwops-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.169 pgw11a-pgwops-vm1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.169 pgw11a-pgwops-vm1 donywu 吳樹東"
        },
        {
          "name": "172.18.68.17 sdl11a-db-storage-vm3 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.17 sdl11a-db-storage-vm3 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.170 pgw11a-pgwlb-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.170 pgw11a-pgwlb-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.18 sdl11a-db-storage-vm4 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.18 sdl11a-db-storage-vm4 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.19 sdl11a-db-storage-vm5 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.19 sdl11a-db-storage-vm5 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.2 sdl11a-db-access-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.2 sdl11a-db-access-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.20 sdl11a-db-storage-vm6 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.20 sdl11a-db-storage-vm6 donywu 吳樹東"
        },
        {
          "name": "172.18.68.21 sdl11a-db-storage-vm7 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.21 sdl11a-db-storage-vm7 donywu 吳樹東"
        },
        {
          "name": "172.18.68.22 sdl11a-db-storage-vm8 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.22 sdl11a-db-storage-vm8 donywu 吳樹東"
        },
        {
          "name": "172.18.68.225 vcscfa01cmr01 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.68.225 vcscfa01cmr01 leonardlin 林冽佑"
        },
        {
          "name": "172.18.68.226 vcscfa01cmr02 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.68.226 vcscfa01cmr02 leonardlin 林冽佑"
        },
        {
          "name": "172.18.68.227 vcscfa01cmr01 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.227 vcscfa01cmr01 donywu 吳樹東"
        },
        {
          "name": "172.18.68.23 sdl11a-db-storage-vm9 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.23 sdl11a-db-storage-vm9 donywu 吳樹東"
        },
        {
          "name": "172.18.68.24 sdl11a-db-storage-vm10 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.24 sdl11a-db-storage-vm10 donywu 吳樹東"
        },
        {
          "name": "172.18.68.241 vcscfa01cmr01 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.241 vcscfa01cmr01 donywu 吳樹東"
        },
        {
          "name": "172.18.68.242 vcscfa01cmr02 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.242 vcscfa01cmr02 donywu 吳樹東"
        },
        {
          "name": "172.18.68.25 sdl11a-db-storage-vm11 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.25 sdl11a-db-storage-vm11 donywu 吳樹東"
        },
        {
          "name": "172.18.68.26 sdl11a-db-storage-vm12 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.26 sdl11a-db-storage-vm12 donywu 吳樹東"
        },
        {
          "name": "172.18.68.27 sdl11a-db-storage-vm13 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.27 sdl11a-db-storage-vm13 donywu 吳樹東"
        },
        {
          "name": "172.18.68.28 sdl11a-db-storage-vm14 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.28 sdl11a-db-storage-vm14 donywu 吳樹東"
        },
        {
          "name": "172.18.68.29 sdl11a-db-storage-vm15 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.29 sdl11a-db-storage-vm15 donywu 吳樹東"
        },
        {
          "name": "172.18.68.3 sdl11a-db-access-vm2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.3 sdl11a-db-access-vm2 donywu 吳樹東"
        },
        {
          "name": "172.18.68.30 sdl11a-db-storage-vm16 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.30 sdl11a-db-storage-vm16 donywu 吳樹東"
        },
        {
          "name": "172.18.68.31 sdl11a-db-storage-vm17 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.31 sdl11a-db-storage-vm17 donywu 吳樹東"
        },
        {
          "name": "172.18.68.32 sdl11a-db-storage-vm18 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.32 sdl11a-db-storage-vm18 donywu 吳樹東"
        },
        {
          "name": "172.18.68.33 sdl11a-db-storage-vm19 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.33 sdl11a-db-storage-vm19 donywu 吳樹東"
        },
        {
          "name": "172.18.68.34 sdl11a-db-storage-vm20 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.34 sdl11a-db-storage-vm20 donywu 吳樹東"
        },
        {
          "name": "172.18.68.35 sdl11a-db-storage-vm21 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.35 sdl11a-db-storage-vm21 donywu 吳樹東"
        },
        {
          "name": "172.18.68.36 sdl11a-db-storage-vm22 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.36 sdl11a-db-storage-vm22 donywu 吳樹東"
        },
        {
          "name": "172.18.68.37 sdl11a-db-storage-vm23 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.37 sdl11a-db-storage-vm23 donywu 吳樹東"
        },
        {
          "name": "172.18.68.38 sdl11a-db-storage-vm24 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.38 sdl11a-db-storage-vm24 donywu 吳樹東"
        },
        {
          "name": "172.18.68.39 sdl11a-db-storage-vm25 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.39 sdl11a-db-storage-vm25 donywu 吳樹東"
        },
        {
          "name": "172.18.68.4 sdl11a-db-access-vm3 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.4 sdl11a-db-access-vm3 donywu 吳樹東"
        },
        {
          "name": "172.18.68.40 sdl11a-db-storage-vm26 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.40 sdl11a-db-storage-vm26 donywu 吳樹東"
        },
        {
          "name": "172.18.68.41 sdl11a-db-storage-vm27 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.41 sdl11a-db-storage-vm27 donywu 吳樹東"
        },
        {
          "name": "172.18.68.42 sdl11a-ops-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.42 sdl11a-ops-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.43 sdl11a-ops-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.43 sdl11a-ops-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.44 sdl11a-ops-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.44 sdl11a-ops-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.45 sdl11a-diag-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.45 sdl11a-diag-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.46 sdl11a-diag-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.46 sdl11a-diag-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.47 sdl11a-diag-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.47 sdl11a-diag-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.48 sdl11a-tele-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.48 sdl11a-tele-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.49 sdl11a-tele-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.49 sdl11a-tele-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.5 sdl11a-db-access-vm4 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.5 sdl11a-db-access-vm4 donywu 吳樹東"
        },
        {
          "name": "172.18.68.50 sdl11a-tele-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.50 sdl11a-tele-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.51 sdl11a-ntf-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.51 sdl11a-ntf-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.52 sdl11a-ntf-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.52 sdl11a-ntf-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.53 sdl11a-ntf-vm2 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.53 sdl11a-ntf-vm2 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.59 sdl11a-diag-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.59 sdl11a-diag-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.6 sdl11a-db-access-vm5 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.6 sdl11a-db-access-vm5 donywu 吳樹東"
        },
        {
          "name": "172.18.68.60 sdl11a-ops-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.60 sdl11a-ops-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.61 sdl11a-tele-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.61 sdl11a-tele-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.62 sdl11a-sync-vm0 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.62 sdl11a-sync-vm0 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.63 sdl11a-sync-vm1 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.68.63 sdl11a-sync-vm1 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.68.64 sdl11a-sync-vm2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.64 sdl11a-sync-vm2 donywu 吳樹東"
        },
        {
          "name": "172.18.68.7 sdl11a-db-access-vm6 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.7 sdl11a-db-access-vm6 donywu 吳樹東"
        },
        {
          "name": "172.18.68.70 sdl11a-ntf-sync-vm0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.70 sdl11a-ntf-sync-vm0 donywu 吳樹東"
        },
        {
          "name": "172.18.68.71 sdl11a-ntf-sync-vm1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.71 sdl11a-ntf-sync-vm1 donywu 吳樹東"
        },
        {
          "name": "172.18.68.72 sdl11a-ntf-sync-vm2 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.72 sdl11a-ntf-sync-vm2 donywu 吳樹東"
        },
        {
          "name": "172.18.68.8 sdl11a-db-access-vm7 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.8 sdl11a-db-access-vm7 donywu 吳樹東"
        },
        {
          "name": "172.18.68.9 sdl11a-db-access-vm8 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.68.9 sdl11a-db-access-vm8 donywu 吳樹東"
        },
        {
          "name": "172.18.69.1 vhssa01-hss01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.1 vhssa01-hss01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.10 vhssa01-alb02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.10 vhssa01-alb02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.11 vhssa01hlr-01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.11 vhssa01hlr-01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.12 vhssa01hlr-02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.12 vhssa01hlr-02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.13 vhssa01hlr-03 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.13 vhssa01hlr-03 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.130 vcmra01-cmr01 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.130 vcmra01-cmr01 donywu 吳樹東"
        },
        {
          "name": "172.18.69.131 vcmra01-cmr02 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.131 vcmra01-cmr02 donywu 吳樹東"
        },
        {
          "name": "172.18.69.14 vhssa01hlr-04 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.14 vhssa01hlr-04 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.15 vhssa01hlr-05 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.15 vhssa01hlr-05 donywu 吳樹東"
        },
        {
          "name": "172.18.69.16 vhssa01hlr-06 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.16 vhssa01hlr-06 donywu 吳樹東"
        },
        {
          "name": "172.18.69.17 vhssa01hlr-07 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.17 vhssa01hlr-07 donywu 吳樹東"
        },
        {
          "name": "172.18.69.18 vhssa01hlr-08 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.18 vhssa01hlr-08 donywu 吳樹東"
        },
        {
          "name": "172.18.69.19 vhssa01hlr-09 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.19 vhssa01hlr-09 donywu 吳樹東"
        },
        {
          "name": "172.18.69.193 vcscfa01-oam-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.69.193 vcscfa01-oam-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.69.194 vcscfa01-oam-2 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.69.194 vcscfa01-oam-2 leonardlin 林冽佑"
        },
        {
          "name": "172.18.69.196 vcscfa01-oam-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.196 vcscfa01-oam-1 donywu 吳樹東"
        },
        {
          "name": "172.18.69.197 vcscfa01-cift-1 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.69.197 vcscfa01-cift-1 leonardlin 林冽佑"
        },
        {
          "name": "172.18.69.198 vcscfa01-cift-2 leonardlin 林冽佑",
          "role": "checkbox",
          "ariaName": "172.18.69.198 vcscfa01-cift-2 leonardlin 林冽佑"
        },
        {
          "name": "172.18.69.199 vcscfa01-cift-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.199 vcscfa01-cift-1 donywu 吳樹東"
        },
        {
          "name": "172.18.69.2 vhssa01-hss02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.2 vhssa01-hss02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.20 vhssa01hlr-10 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.20 vhssa01hlr-10 donywu 吳樹東"
        },
        {
          "name": "172.18.69.21 vhssa01hlr-11 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.21 vhssa01hlr-11 donywu 吳樹東"
        },
        {
          "name": "172.18.69.22 vhssa01hlr-12 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.22 vhssa01hlr-12 donywu 吳樹東"
        },
        {
          "name": "172.18.69.23 vhssa01hlr-13 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.23 vhssa01hlr-13 donywu 吳樹東"
        },
        {
          "name": "172.18.69.24 vhssa01hlr-14 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.24 vhssa01hlr-14 donywu 吳樹東"
        },
        {
          "name": "172.18.69.25 vhssa01hlr-15 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.25 vhssa01hlr-15 donywu 吳樹東"
        },
        {
          "name": "172.18.69.26 vhssa01hlr-16 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.26 vhssa01hlr-16 donywu 吳樹東"
        },
        {
          "name": "172.18.69.27 vhssa01hlr-17 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.27 vhssa01hlr-17 donywu 吳樹東"
        },
        {
          "name": "172.18.69.28 vhssa01hlr-18 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.28 vhssa01hlr-18 donywu 吳樹東"
        },
        {
          "name": "172.18.69.29 vhssa01hlr-19 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.29 vhssa01hlr-19 donywu 吳樹東"
        },
        {
          "name": "172.18.69.3 vhssa01-hss03 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.3 vhssa01-hss03 donywu 吳樹東"
        },
        {
          "name": "172.18.69.30 vhssa01hlr-20 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.30 vhssa01hlr-20 donywu 吳樹東"
        },
        {
          "name": "172.18.69.31 vhssa01hlr-21 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.31 vhssa01hlr-21 donywu 吳樹東"
        },
        {
          "name": "172.18.69.32 vhssa01hlr-22 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.32 vhssa01hlr-22 donywu 吳樹東"
        },
        {
          "name": "172.18.69.33 vhssa01hlr-23 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.33 vhssa01hlr-23 donywu 吳樹東"
        },
        {
          "name": "172.18.69.34 vhssa01hlr-24 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.34 vhssa01hlr-24 donywu 吳樹東"
        },
        {
          "name": "172.18.69.35 vhssa01hlr-25 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.35 vhssa01hlr-25 donywu 吳樹東"
        },
        {
          "name": "172.18.69.36 vhssa01slb-01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.36 vhssa01slb-01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.37 vhssa01slb-02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.37 vhssa01slb-02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.38 vhssa01-oam02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.38 vhssa01-oam02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.39 vhssa01-oam01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.39 vhssa01-oam01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.4 vhssa01-hss04 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.4 vhssa01-hss04 donywu 吳樹東"
        },
        {
          "name": "172.18.69.40 vhssa01-oam02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.40 vhssa01-oam02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.41 vcmra01-cmr01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.41 vcmra01-cmr01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.42 vcmra01-cmr01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.42 vcmra01-cmr01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.43 vcmra01-cmr02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.43 vcmra01-cmr02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.44 vhssa01-hss07 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.44 vhssa01-hss07 donywu 吳樹東"
        },
        {
          "name": "172.18.69.5 vhssa01-hss05 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.5 vhssa01-hss05 donywu 吳樹東"
        },
        {
          "name": "172.18.69.6 vhssa01-hss06 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.69.6 vhssa01-hss06 donywu 吳樹東"
        },
        {
          "name": "172.18.69.7 vhssa01-dlb01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.7 vhssa01-dlb01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.8 vhssa01-dlb02 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.8 vhssa01-dlb02 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.69.9 vhssa01-alb01 yuanfangchang 張永芳",
          "role": "checkbox",
          "ariaName": "172.18.69.9 vhssa01-alb01 yuanfangchang 張永芳"
        },
        {
          "name": "172.18.72.106 edennet_access jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.72.106 edennet_access jeffliao 廖昌哲"
        },
        {
          "name": "172.18.75.10 vrcvm10 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.10 vrcvm10 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.11 vrcvm11 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.11 vrcvm11 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.12 vrcvm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.12 vrcvm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.13 vrcvm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.13 vrcvm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.14 vrcvm14 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.14 vrcvm14 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.15 vrcvm15 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.15 vrcvm15 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.16 vrcvm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.16 vrcvm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.17 vrcvm17 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.17 vrcvm17 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.18 vrcvm18 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.18 vrcvm18 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.19 vrcvm19 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.19 vrcvm19 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.196 vrcvm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.196 vrcvm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.197 vrcvm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.197 vrcvm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.198 vrcvm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.198 vrcvm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.199 vrcvm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.199 vrcvm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.20 vrcvm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.20 vrcvm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.200 vrcvm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.200 vrcvm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.201 vrcvm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.201 vrcvm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.202 vrcvm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.202 vrcvm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.203 vrcvm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.203 vrcvm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.204 vrcvm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.204 vrcvm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.205 vrcvm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.205 vrcvm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.206 vrcvm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.206 vrcvm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.207 vrcvm24 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.207 vrcvm24 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.208 vrcvm25 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.208 vrcvm25 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.209 vrcvm26 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.209 vrcvm26 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.21 vrcvm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.21 vrcvm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.210 vrcvm27 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.210 vrcvm27 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.211 vrcvm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.211 vrcvm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.212 vrcvm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.212 vrcvm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.213 vrcvm68 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.213 vrcvm68 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.214 vrcvm69 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.214 vrcvm69 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.22 vrcvm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.22 vrcvm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.228 vrcvm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.228 vrcvm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.229 vrcvm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.229 vrcvm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.23 vrcvm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.23 vrcvm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.230 vrcvm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.230 vrcvm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.231 vrcvm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.231 vrcvm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.232 vrcvm12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.232 vrcvm12 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.233 vrcvm13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.233 vrcvm13 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.234 vrcvm16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.234 vrcvm16 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.235 vrcvm20 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.235 vrcvm20 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.236 vrcvm21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.236 vrcvm21 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.237 vrcvm22 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.237 vrcvm22 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.238 vrcvm23 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.238 vrcvm23 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.239 vrcvm24 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.239 vrcvm24 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.24 vrcvm24 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.24 vrcvm24 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.240 vrcvm25 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.240 vrcvm25 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.241 vrcvm26 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.241 vrcvm26 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.242 vrcvm27 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.242 vrcvm27 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.243 vrcvm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.243 vrcvm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.244 vrcvm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.244 vrcvm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.245 vrcvm68 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.245 vrcvm68 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.246 vrcvm69 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.246 vrcvm69 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.25 vrcvm25 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.25 vrcvm25 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.26 vrcvm26 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.26 vrcvm26 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.27 vrcvm27 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.27 vrcvm27 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.3 vrcvm3 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.3 vrcvm3 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.30 vrcvm66 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.30 vrcvm66 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.31 vrcvm67 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.31 vrcvm67 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.32 vrcvm68 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.32 vrcvm68 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.33 vrcvm69 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.33 vrcvm69 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.36 vrcvm81 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.36 vrcvm81 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.37 vrcvm82 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.37 vrcvm82 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.38 vrcvm85 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.38 vrcvm85 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.39 vrcvm86 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.39 vrcvm86 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.4 vrcvm4 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.4 vrcvm4 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.43 vrcvm150 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.43 vrcvm150 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.44 vrcvm151 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.44 vrcvm151 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.45 vrcvm152 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.45 vrcvm152 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.46 vrcvm44 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.46 vrcvm44 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.5 vrcvm5 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.5 vrcvm5 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.6 vrcvm6 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.6 vrcvm6 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.7 vrcvm7 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.7 vrcvm7 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.8 vrcvm8 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.8 vrcvm8 rubychen 陳倢縈"
        },
        {
          "name": "172.18.75.9 vrcvm9 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.75.9 vrcvm9 rubychen 陳倢縈"
        },
        {
          "name": "172.18.78.132 lrc1vm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.132 lrc1vm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.133 lrc1vm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.133 lrc1vm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.134 lrc1vm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.134 lrc1vm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.135 lrc1vm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.135 lrc1vm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.136 lrc1vm16 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.136 lrc1vm16 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.137 lrc1vm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.137 lrc1vm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.138 lrc1vm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.138 lrc1vm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.139 lrc1vm68 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.139 lrc1vm68 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.140 lrc1vm69 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.140 lrc1vm69 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.141 lrc1vm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.141 lrc1vm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.142 lrc1vm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.142 lrc1vm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.143 lrc1vm20 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.143 lrc1vm20 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.144 lrc1vm21 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.144 lrc1vm21 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.145 lrc1vm22 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.145 lrc1vm22 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.146 lrc1vm23 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.146 lrc1vm23 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.147 lrc1vm24 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.147 lrc1vm24 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.148 lrc1vm25 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.148 lrc1vm25 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.149 lrc1vm26 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.149 lrc1vm26 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.78.150 lrc1vm27 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.78.150 lrc1vm27 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.164 lrc2vm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.164 lrc2vm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.165 lrc2vm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.165 lrc2vm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.166 lrc2vm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.166 lrc2vm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.167 lrc2vm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.167 lrc2vm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.168 lrc2vm16 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.168 lrc2vm16 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.169 lrc2vm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.169 lrc2vm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.170 lrc2vm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.170 lrc2vm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.171 lrc2vm68 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.171 lrc2vm68 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.172 lrc2vm69 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.172 lrc2vm69 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.173 lrc2vm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.173 lrc2vm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.174 lrc2vm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.174 lrc2vm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.175 lrc2vm20 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.175 lrc2vm20 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.176 lrc2vm21 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.176 lrc2vm21 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.177 lrc2vm22 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.177 lrc2vm22 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.178 lrc2vm23 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.178 lrc2vm23 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.179 lrc2vm24 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.179 lrc2vm24 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.180 lrc2vm25 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.180 lrc2vm25 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.181 lrc2vm26 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.181 lrc2vm26 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.79.182 lrc2vm27 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.79.182 lrc2vm27 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.80.10 lrc1vm10 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.10 lrc1vm10 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.106 lrc1_access_2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.106 lrc1_access_2 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.11 lrc1vm11 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.11 lrc1vm11 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.12 lrc1vm12 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.12 lrc1vm12 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.13 lrc1vm13 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.13 lrc1vm13 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.14 lrc1vm14 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.14 lrc1vm14 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.15 lrc1vm15 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.15 lrc1vm15 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.16 lrc1vm16 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.16 lrc1vm16 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.17 lrc1vm17 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.17 lrc1vm17 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.170 lrc1_access_1 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.170 lrc1_access_1 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.18 lrc1vm18 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.18 lrc1vm18 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.19 lrc1vm19 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.19 lrc1vm19 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.20 lrc1vm20 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.20 lrc1vm20 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.21 lrc1vm21 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.21 lrc1vm21 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.22 lrc1vm22 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.22 lrc1vm22 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.23 lrc1vm23 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.23 lrc1vm23 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.24 lrc1vm24 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.24 lrc1vm24 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.25 lrc1vm25 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.25 lrc1vm25 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.26 lrc1vm26 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.26 lrc1vm26 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.27 lrc1vm27 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.27 lrc1vm27 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.28 lrc1vm28 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.28 lrc1vm28 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.29 lrc1vm29 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.29 lrc1vm29 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.3 lrc1vm3 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.3 lrc1vm3 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.33 lrc1vm44 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.33 lrc1vm44 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.35 lrc1vm46 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.35 lrc1vm46 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.36 lrc1vm47 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.36 lrc1vm47 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.4 lrc1vm4 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.4 lrc1vm4 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.40 lrc1vm66 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.40 lrc1vm66 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.41 lrc1vm67 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.41 lrc1vm67 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.42 lrc1vm68 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.42 lrc1vm68 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.43 lrc1vm69 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.43 lrc1vm69 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.44 lrc1vm70 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.44 lrc1vm70 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.46 lrc1vm81 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.46 lrc1vm81 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.47 lrc1vm82 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.47 lrc1vm82 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.49 lrc1vm85 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.49 lrc1vm85 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.5 lrc1vm5 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.5 lrc1vm5 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.50 lrc1vm86 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.50 lrc1vm86 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.6 lrc1vm6 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.6 lrc1vm6 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.7 lrc1vm7 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.7 lrc1vm7 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.8 lrc1vm8 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.8 lrc1vm8 melvinkung 龔永安"
        },
        {
          "name": "172.18.80.9 lrc1vm9 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.80.9 lrc1vm9 melvinkung 龔永安"
        },
        {
          "name": "172.18.8.1 INADAP32 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.1 INADAP32 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.100 null null",
          "role": "checkbox",
          "ariaName": "172.18.8.100 null null"
        },
        {
          "name": "172.18.8.129 INADAP11 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.129 INADAP11 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.130 INADAP12 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.130 INADAP12 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.144 netbackup03 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "172.18.8.144 netbackup03 carolchang 章雅媛"
        },
        {
          "name": "172.18.8.145 SiteScope1 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.145 SiteScope1 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.146 INADAP36 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.146 INADAP36 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.147 SiteScope2 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.147 SiteScope2 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.148 INADAP37 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.148 INADAP37 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.152 iNADAP14 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.152 iNADAP14 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.153 iNADAP15 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.153 iNADAP15 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.2 INADAP33 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.2 INADAP33 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.212 TOP9 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "172.18.8.212 TOP9 alanlin 林國鈞"
        },
        {
          "name": "172.18.8.218 null null",
          "role": "checkbox",
          "ariaName": "172.18.8.218 null null"
        },
        {
          "name": "172.18.8.28 iNADAP20 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.28 iNADAP20 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.3 INADAP34 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.3 INADAP34 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.30 iNADAP18 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.30 iNADAP18 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.31 iNADAP19 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.31 iNADAP19 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.34 ntmsap03 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.18.8.34 ntmsap03 jiffyhuang 黃俊清"
        },
        {
          "name": "172.18.8.35 ntmsap02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.18.8.35 ntmsap02 jiffyhuang 黃俊清"
        },
        {
          "name": "172.18.8.4 INADAP35 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.4 INADAP35 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.51 ESBDB1 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.51 ESBDB1 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.52 ESBDB2 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.52 ESBDB2 samsonyao 姚希仁"
        },
        {
          "name": "172.18.8.53 ESBDB1 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.53 ESBDB1 samsonyao 姚希仁"
        },
        {
          "name": "172.18.87.10 lrc2vm10 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.10 lrc2vm10 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.106 lrc2_access_2 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.106 lrc2_access_2 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.11 lrc2vm11 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.11 lrc2vm11 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.12 lrc2vm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.12 lrc2vm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.13 lrc2vm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.13 lrc2vm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.14 lrc2vm14 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.14 lrc2vm14 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.15 lrc2vm15 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.15 lrc2vm15 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.16 lrc2vm16 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.16 lrc2vm16 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.17 lrc2vm17 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.17 lrc2vm17 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.170 lrc2_access_1 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.170 lrc2_access_1 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.18 lrc2vm18 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.18 lrc2vm18 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.19 lrc2vm19 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.19 lrc2vm19 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.20 lrc2vm20 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.20 lrc2vm20 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.21 lrc2vm21 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.21 lrc2vm21 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.22 lrc2vm22 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.22 lrc2vm22 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.23 lrc2vm23 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.23 lrc2vm23 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.24 lrc2vm24 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.24 lrc2vm24 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.25 lrc2vm25 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.25 lrc2vm25 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.26 lrc2vm26 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.26 lrc2vm26 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.27 lrc2vm27 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.27 lrc2vm27 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.28 lrc2vm28 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.28 lrc2vm28 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.29 lrc2vm29 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.29 lrc2vm29 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.3 lrc2vm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.3 lrc2vm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.33 lrc2vm44 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.33 lrc2vm44 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.35 lrc2vm46 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.35 lrc2vm46 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.36 lrc2vm47 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.36 lrc2vm47 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.8.74 inadap05 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.74 inadap05 samsonyao 姚希仁"
        },
        {
          "name": "172.18.87.4 lrc2vm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.4 lrc2vm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.40 lrc2vm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.40 lrc2vm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.41 lrc2vm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.41 lrc2vm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.42 lrc2vm68 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.42 lrc2vm68 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.43 lrc2vm69 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.43 lrc2vm69 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.44 lrc2vm70 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.44 lrc2vm70 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.45 lrc2vm71 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.45 lrc2vm71 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.46 lrc2vm81 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.46 lrc2vm81 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.47 lrc2vm82 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.47 lrc2vm82 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.49 lrc2vm85 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.49 lrc2vm85 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.8.75 iNADAP06 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.75 iNADAP06 samsonyao 姚希仁"
        },
        {
          "name": "172.18.87.5 lrc2vm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.5 lrc2vm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.50 lrc2vm86 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.50 lrc2vm86 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.8.76 INADAP07 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.76 INADAP07 samsonyao 姚希仁"
        },
        {
          "name": "172.18.87.6 lrc2vm6 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.6 lrc2vm6 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.8.77 inadap08 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.77 inadap08 samsonyao 姚希仁"
        },
        {
          "name": "172.18.87.7 lrc2vm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.7 lrc2vm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.8 lrc2vm8 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.8 lrc2vm8 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.87.9 lrc2vm9 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.87.9 lrc2vm9 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.8.93 INADAP13 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.8.93 INADAP13 samsonyao 姚希仁"
        },
        {
          "name": "172.18.90.10 nwrc2vm10 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.10 nwrc2vm10 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.106 nwrc2_access jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.106 nwrc2_access jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.11 nwrc2vm11 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.11 nwrc2vm11 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.12 nwrc2vm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.12 nwrc2vm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.13 nwrc2vm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.13 nwrc2vm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.14 nwrc2vm14 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.14 nwrc2vm14 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.15 nwrc2vm15 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.15 nwrc2vm15 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.16 nwrc2vm16 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.16 nwrc2vm16 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.17 nwrc2vm17 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.17 nwrc2vm17 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.18 nwrc2vm18 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.18 nwrc2vm18 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.19 nwrc2vm19 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.19 nwrc2vm19 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.20 nwrc2vm20 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.20 nwrc2vm20 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.21 nwrc2vm21 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.21 nwrc2vm21 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.22 nwrc2vm22 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.22 nwrc2vm22 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.23 nwrc2vm23 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.23 nwrc2vm23 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.24 nwrc2vm24 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.24 nwrc2vm24 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.25 nwrc2vm25 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.25 nwrc2vm25 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.3 nwrc2vm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.3 nwrc2vm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.30 nwrc2vm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.30 nwrc2vm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.31 nwrc2vm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.31 nwrc2vm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.34 nwrc2vm70 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.34 nwrc2vm70 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.36 nwrc2vm81 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.36 nwrc2vm81 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.38 nwrc2vm85 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.38 nwrc2vm85 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.39 nwrc2vm86 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.39 nwrc2vm86 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.4 nwrc2vm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.4 nwrc2vm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.5 nwrc2vm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.5 nwrc2vm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.6 nwrc2vm6 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.6 nwrc2vm6 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.7 nwrc2vm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.7 nwrc2vm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.8 nwrc2vm8 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.8 nwrc2vm8 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.90.9 nwrc2vm9 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.90.9 nwrc2vm9 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.119 IDM-CM01 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.119 IDM-CM01 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.9.12 tdmpmap02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.9.12 tdmpmap02 dennishuang 黃室儒"
        },
        {
          "name": "172.18.9.125 SSO-MAINTAIN yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.125 SSO-MAINTAIN yifanwu 吳仡釩"
        },
        {
          "name": "172.18.9.13 tdmpma02-BK dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.18.9.13 tdmpma02-BK dennishuang 黃室儒"
        },
        {
          "name": "172.18.9.139 iNADAP25 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.139 iNADAP25 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.140 iNADAP26 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.140 iNADAP26 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.141 iNADAP27 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.141 iNADAP27 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.142 iNADAP28 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.142 iNADAP28 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.143 iNADAP29 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.143 iNADAP29 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.144 iNADAP30 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.144 iNADAP30 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.145 iNADAP31 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.145 iNADAP31 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.150 DCN-VPN-AD-02 alixgee 葛建宏",
          "role": "checkbox",
          "ariaName": "172.18.9.150 DCN-VPN-AD-02 alixgee 葛建宏"
        },
        {
          "name": "172.18.9.151 DCN-VPN-AD-01 alixgee 葛建宏",
          "role": "checkbox",
          "ariaName": "172.18.9.151 DCN-VPN-AD-01 alixgee 葛建宏"
        },
        {
          "name": "172.18.9.166 INADAP01 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.166 INADAP01 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.167 INADAP02new samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.167 INADAP02new samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.168 INADAP03 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.168 INADAP03 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.169 INADAP04 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.169 INADAP04 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.17 splunk-search-08 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.17 splunk-search-08 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.9.172 INADAP09 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.172 INADAP09 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.173 INADAP10 samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.18.9.173 INADAP10 samsonyao 姚希仁"
        },
        {
          "name": "172.18.9.18 splunk-search-09 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.18 splunk-search-09 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.9.186 sop1 menghantsou 鄒孟翰",
          "role": "checkbox",
          "ariaName": "172.18.9.186 sop1 menghantsou 鄒孟翰"
        },
        {
          "name": "172.18.9.189 TACD-BACKUP-VM jerryshchen 陳信宏",
          "role": "checkbox",
          "ariaName": "172.18.9.189 TACD-BACKUP-VM jerryshchen 陳信宏"
        },
        {
          "name": "172.18.9.19 splunk-search-10 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.19 splunk-search-10 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.9.2 splunk-index-111 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.2 splunk-index-111 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.9.20 splunk-forwarder-06 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.20 splunk-forwarder-06 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.92.10 nwrc3vm10 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.10 nwrc3vm10 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.11 nwrc3vm11 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.11 nwrc3vm11 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.12 nwrc3vm12 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.12 nwrc3vm12 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.13 nwrc3vm13 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.13 nwrc3vm13 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.14 nwrc3vm14 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.14 nwrc3vm14 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.15 nwrc3vm15 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.15 nwrc3vm15 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.16 nwrc3vm16 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.16 nwrc3vm16 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.17 nwrc3vm17 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.17 nwrc3vm17 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.18 nwrc3vm18 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.18 nwrc3vm18 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.19 nwrc3vm19 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.19 nwrc3vm19 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.20 nwrc3vm20 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.20 nwrc3vm20 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.21 nwrc3vm21 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.21 nwrc3vm21 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.22 nwrc3vm22 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.22 nwrc3vm22 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.23 nwrc3vm23 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.23 nwrc3vm23 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.24 nwrc3vm24 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.24 nwrc3vm24 ianpeng 彭英樹"
        },
        {
          "name": "172.18.9.225 idmptdb1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.225 idmptdb1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.92.25 nwrc3vm25 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.25 nwrc3vm25 ianpeng 彭英樹"
        },
        {
          "name": "172.18.9.226 idmptdb2 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.226 idmptdb2 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.92.26 nwrc3vm26 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.26 nwrc3vm26 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.27 nwrc3vm27 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.27 nwrc3vm27 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.28 nwrc3vm28 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.28 nwrc3vm28 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.29 nwrc3vm29 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.29 nwrc3vm29 ianpeng 彭英樹"
        },
        {
          "name": "172.18.9.23 splunk-forwarder-07 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.23 splunk-forwarder-07 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.92.3 nwrc3vm3 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.3 nwrc3vm3 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.30 nwrc3vm66 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.30 nwrc3vm66 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.31 nwrc3vm67 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.31 nwrc3vm67 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.32 nwrc3vm68 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.32 nwrc3vm68 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.33 nwrc3vm69 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.33 nwrc3vm69 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.34 nwrc3vm70 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.34 nwrc3vm70 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.36 nwrc3vm81 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.36 nwrc3vm81 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.37 nwrc3vm82 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.37 nwrc3vm82 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.38 nwrc3vm85 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.38 nwrc3vm85 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.39 nwrc3vm86 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.39 nwrc3vm86 ianpeng 彭英樹"
        },
        {
          "name": "172.18.9.24 WSUS-JeremyWu abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.9.24 WSUS-JeremyWu abelpan 潘柏安"
        },
        {
          "name": "172.18.92.4 nwrc3vm4 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.4 nwrc3vm4 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.5 nwrc3vm5 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.5 nwrc3vm5 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.6 nwrc3vm6 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.6 nwrc3vm6 ianpeng 彭英樹"
        },
        {
          "name": "172.18.9.27 splunk_search_13 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.27 splunk_search_13 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.92.7 nwrc3vm7 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.7 nwrc3vm7 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.8 nwrc3vm8 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.8 nwrc3vm8 ianpeng 彭英樹"
        },
        {
          "name": "172.18.92.9 nwrc3vm9 ianpeng 彭英樹",
          "role": "checkbox",
          "ariaName": "172.18.92.9 nwrc3vm9 ianpeng 彭英樹"
        },
        {
          "name": "172.18.9.33 WSUS2 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.18.9.33 WSUS2 abelpan 潘柏安"
        },
        {
          "name": "172.18.9.36 NHU-5GCNADCM-01 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.9.36 NHU-5GCNADCM-01 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.38 splunk-forwarder-08 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.38 splunk-forwarder-08 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.94.10 nwrc1vm10 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.10 nwrc1vm10 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.11 nwrc1vm11 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.11 nwrc1vm11 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.12 nwrc1vm12 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.12 nwrc1vm12 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.13 nwrc1vm13 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.13 nwrc1vm13 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.14 nwrc1vm14 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.14 nwrc1vm14 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.15 nwrc1vm15 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.15 nwrc1vm15 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.16 nwrc1vm16 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.16 nwrc1vm16 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.17 nwrc1vm17 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.17 nwrc1vm17 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.18 nwrc1vm18 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.18 nwrc1vm18 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.19 nwrc1vm19 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.19 nwrc1vm19 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.20 nwrc1vm20 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.20 nwrc1vm20 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.21 nwrc1vm21 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.21 nwrc1vm21 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.22 nwrc1vm22 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.22 nwrc1vm22 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.23 nwrc1vm23 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.23 nwrc1vm23 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.24 nwrc1vm24 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.24 nwrc1vm24 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.25 nwrc1vm25 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.25 nwrc1vm25 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.3 nwrc1vm3 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.3 nwrc1vm3 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.30 nwrc1vm66 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.30 nwrc1vm66 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.31 nwrc1vm67 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.31 nwrc1vm67 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.34 nwrc1vm70 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.34 nwrc1vm70 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.36 nwrc1vm81 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.36 nwrc1vm81 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.38 nwrc1vm85 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.38 nwrc1vm85 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.39 nwrc1vm86 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.39 nwrc1vm86 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.4 nwrc1vm4 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.4 nwrc1vm4 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.5 nwrc1vm5 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.5 nwrc1vm5 melvinkung 龔永安"
        },
        {
          "name": "172.18.9.46 splunk-forwarder-09 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.46 splunk-forwarder-09 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.94.6 nwrc1vm6 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.6 nwrc1vm6 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.7 nwrc1vm7 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.7 nwrc1vm7 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.8 nwrc1vm8 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.8 nwrc1vm8 melvinkung 龔永安"
        },
        {
          "name": "172.18.94.9 nwrc1vm9 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.94.9 nwrc1vm9 melvinkung 龔永安"
        },
        {
          "name": "172.18.9.56 NHU-IMSNADCM-01 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.18.9.56 NHU-IMSNADCM-01 melvinkung 龔永安"
        },
        {
          "name": "172.18.9.7 splunk-index-112 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.7 splunk-index-112 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.97.10 nwgcvm10 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.10 nwgcvm10 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.11 nwgcvm11 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.11 nwgcvm11 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.12 nwgcvm12 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.12 nwgcvm12 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.13 nwgcvm13 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.13 nwgcvm13 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.14 nwgcvm14 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.14 nwgcvm14 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.19 nwgcvm44 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.19 nwgcvm44 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.20 nwgcvm45 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.20 nwgcvm45 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.21 nwgcvm46 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.21 nwgcvm46 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.22 nwgcvm47 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.22 nwgcvm47 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.26 nwgcvm66 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.26 nwgcvm66 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.27 nwgcvm67 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.27 nwgcvm67 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.28 nwgcvm68 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.28 nwgcvm68 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.29 nwgcvm69 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.29 nwgcvm69 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.73 idmcluster yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.73 idmcluster yifanwu 吳仡釩"
        },
        {
          "name": "172.18.97.3 nwgcvm3 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.3 nwgcvm3 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.31 nwgcvm77 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.31 nwgcvm77 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.32 nwgcvm78 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.32 nwgcvm78 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.33 nwgcvm85 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.33 nwgcvm85 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.34 nwgcvm86 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.34 nwgcvm86 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.35 nwgcvm81 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.35 nwgcvm81 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.36 nwgcvm82 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.36 nwgcvm82 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.37 nwgcvm83 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.37 nwgcvm83 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.38 nwgcvm88 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.38 nwgcvm88 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.39 nwgcvm89 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.39 nwgcvm89 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.4 nwgcvm4 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.4 nwgcvm4 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.44 nwgcvm99 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.44 nwgcvm99 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.75 idmlas01 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.75 idmlas01 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.97.5 nwgcvm5 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.5 nwgcvm5 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.97.6 nwgcvm6 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.6 nwgcvm6 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.77 idmsds1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.77 idmsds1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.97.7 nwgcvm7 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.7 nwgcvm7 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.78 idmsds1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.78 idmsds1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.97.8 nwgcvm8 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.8 nwgcvm8 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.79 idmsds2 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.79 idmsds2 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.97.9 nwgcvm9 jeffliao 廖昌哲",
          "role": "checkbox",
          "ariaName": "172.18.97.9 nwgcvm9 jeffliao 廖昌哲"
        },
        {
          "name": "172.18.9.8 splunk-search-06 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.8 splunk-search-06 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.9.80 idmptdb2 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.80 idmptdb2 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.9.81 idmap1 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.81 idmap1 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.9.82 idmap2 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.82 idmap2 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.9.85 idmlas02 yifanwu 吳仡釩",
          "role": "checkbox",
          "ariaName": "172.18.9.85 idmlas02 yifanwu 吳仡釩"
        },
        {
          "name": "172.18.9.9 splunk-search-07 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.18.9.9 splunk-search-07 gavinhuang 黃志帆"
        },
        {
          "name": "172.18.99.164 vseppa01-control-01 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.99.164 vseppa01-control-01 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.99.165 vseppa01-control-02 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.99.165 vseppa01-control-02 jerrylai 賴昊辰"
        },
        {
          "name": "172.18.99.166 vseppa01-control-03 jerrylai 賴昊辰",
          "role": "checkbox",
          "ariaName": "172.18.99.166 vseppa01-control-03 jerrylai 賴昊辰"
        },
        {
          "name": "172.27.21.100 OSSCITRIXAP06 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.100 OSSCITRIXAP06 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.103 sTIPEdu melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.103 sTIPEdu melvinkung 龔永安"
        },
        {
          "name": "172.27.21.105 sTIP-TEST-Schd melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.105 sTIP-TEST-Schd melvinkung 龔永安"
        },
        {
          "name": "172.27.21.106 sTIP-report melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.106 sTIP-report melvinkung 龔永安"
        },
        {
          "name": "172.27.21.118 OSSCITRIXLIC02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.118 OSSCITRIXLIC02 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.119 OSSCITRIXLIC01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.119 OSSCITRIXLIC01 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.12 OSSCITRIXAP18 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.12 OSSCITRIXAP18 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.129 Lynx02 abelpan 潘柏安",
          "role": "checkbox",
          "ariaName": "172.27.21.129 Lynx02 abelpan 潘柏安"
        },
        {
          "name": "172.27.21.13 OSS01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.13 OSS01 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.138 TGCITRIXAP04 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.138 TGCITRIXAP04 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.14 OSS02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.14 OSS02 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.140 OSSCITRIXAP10 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.140 OSSCITRIXAP10 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.141 TGCITRIXAP06 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.141 TGCITRIXAP06 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.142 OSSCITRIXAP11 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.142 OSSCITRIXAP11 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.143 NetflowAI01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.143 NetflowAI01 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.144 NetflowAI04 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.144 NetflowAI04 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.15 OSS03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.15 OSS03 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.153 TGMDP-AP2 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.27.21.153 TGMDP-AP2 gavinhuang 黃志帆"
        },
        {
          "name": "172.27.21.175 nmsap07 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.175 nmsap07 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.176 nmsap02 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.176 nmsap02 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.177 nmsap03-RH dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.177 nmsap03-RH dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.178 nmsap08 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.178 nmsap08 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.179 nmsweb02-RH dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.179 nmsweb02-RH dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.183 mrgweb02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.183 mrgweb02 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.184 mrgweb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.184 mrgweb01 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.19 OSSCITRIXAP07 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.19 OSSCITRIXAP07 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.190 sTIP-PROD-Schd melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.190 sTIP-PROD-Schd melvinkung 龔永安"
        },
        {
          "name": "172.27.21.191 sTIP-Web1 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.191 sTIP-Web1 melvinkung 龔永安"
        },
        {
          "name": "172.27.21.192 sTIP-Web2 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.192 sTIP-Web2 melvinkung 龔永安"
        },
        {
          "name": "172.27.21.199 TGCITRIXDC02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.199 TGCITRIXDC02 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.2 nmsweb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.2 nmsweb01 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.20 OSSCITRIXAP21 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.20 OSSCITRIXAP21 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.200 OSSCITRIXDC01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.200 OSSCITRIXDC01 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.201 OSSCITRIXDC02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.201 OSSCITRIXDC02 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.233 TGCITRIXAP01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.233 TGCITRIXAP01 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.234 TGCITRIXAP02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.234 TGCITRIXAP02 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.235 OSSCITRIXAP12 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.235 OSSCITRIXAP12 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.237 nmsqaap01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.237 nmsqaap01 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.240 OemsWebST dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.240 OemsWebST dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.241 rgqaweb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.241 rgqaweb01 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.243 DCN_MA alixgee 葛建宏",
          "role": "checkbox",
          "ariaName": "172.27.21.243 DCN_MA alixgee 葛建宏"
        },
        {
          "name": "172.27.21.244 OSSCITRIXAP13 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.244 OSSCITRIXAP13 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.245 OSSCITRIXAP14 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.245 OSSCITRIXAP14 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.3 nmsweb03 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.3 nmsweb03 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.34 nmsweb02-RH-BK dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.34 nmsweb02-RH-BK dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.38 ESB-Report samsonyao 姚希仁",
          "role": "checkbox",
          "ariaName": "172.27.21.38 ESB-Report samsonyao 姚希仁"
        },
        {
          "name": "172.27.21.41 PlanetAP01 gavinhuang 黃志帆",
          "role": "checkbox",
          "ariaName": "172.27.21.41 PlanetAP01 gavinhuang 黃志帆"
        },
        {
          "name": "172.27.21.46 OSSCITRIXAP16 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.46 OSSCITRIXAP16 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.47 OSSCITRIXAP15 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.47 OSSCITRIXAP15 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.48 OSSCITRIXAP17 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.48 OSSCITRIXAP17 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.5 nmsqaweb01 dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.5 nmsqaweb01 dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.60 sTIP-Web3 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.60 sTIP-Web3 melvinkung 龔永安"
        },
        {
          "name": "172.27.21.61 sTIP-Web4 melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.61 sTIP-Web4 melvinkung 龔永安"
        },
        {
          "name": "172.27.21.65 nmsalvripweb dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.65 nmsalvripweb dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.67 GIS-AP4V melvinkung 龔永安",
          "role": "checkbox",
          "ariaName": "172.27.21.67 GIS-AP4V melvinkung 龔永安"
        },
        {
          "name": "172.27.21.7 NetflowWeb01 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.7 NetflowWeb01 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.70 OSSCITRIXAP01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.70 OSSCITRIXAP01 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.71 OSSCITRIXAP04 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.71 OSSCITRIXAP04 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.8 NetflowWeb02 jiffyhuang 黃俊清",
          "role": "checkbox",
          "ariaName": "172.27.21.8 NetflowWeb02 jiffyhuang 黃俊清"
        },
        {
          "name": "172.27.21.81 nmsalrvipweb-BK dennishuang 黃室儒",
          "role": "checkbox",
          "ariaName": "172.27.21.81 nmsalrvipweb-BK dennishuang 黃室儒"
        },
        {
          "name": "172.27.21.92 OSSCITRIXAP02 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.92 OSSCITRIXAP02 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.93 OSSCITRIXAP05 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.93 OSSCITRIXAP05 rubychen 陳倢縈"
        },
        {
          "name": "172.27.21.99 OSSCITRIXAP03 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.27.21.99 OSSCITRIXAP03 rubychen 陳倢縈"
        },
        {
          "name": "192.168.168.1 netbackup carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.168.1 netbackup carolchang 章雅媛"
        },
        {
          "name": "192.168.168.100 netbackup03 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.168.100 netbackup03 carolchang 章雅媛"
        },
        {
          "name": "192.168.168.3 CJN-CloudSRM-01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.168.3 CJN-CloudSRM-01 carolchang 章雅媛"
        },
        {
          "name": "192.168.168.5 CJN-CloudSRM-01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.168.5 CJN-CloudSRM-01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.100 netbackup03 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.100 netbackup03 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.105 iCES02 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.105 iCES02 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.106 rtmsrv04 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.106 rtmsrv04 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.12 stip-db1 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.12 stip-db1 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.134 aluoms2 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.134 aluoms2 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.161 ESBDB1 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.161 ESBDB1 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.162 ESBDB2 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.162 ESBDB2 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.221 IOPSDB01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.221 IOPSDB01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.224 IPMDB1-01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.224 IPMDB1-01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.225 IPMDB2-01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.225 IPMDB2-01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.226 IPMDB2-03 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.226 IPMDB2-03 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.23 NEO-GTA-RPO01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.23 NEO-GTA-RPO01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.3 NEO-GTA-WEB01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.3 NEO-GTA-WEB01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.5 NEO-GTA-FS01 carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.5 NEO-GTA-FS01 carolchang 章雅媛"
        },
        {
          "name": "192.168.252.61 QAnew carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.61 QAnew carolchang 章雅媛"
        },
        {
          "name": "192.168.252.99 netbackup carolchang 章雅媛",
          "role": "checkbox",
          "ariaName": "192.168.252.99 netbackup carolchang 章雅媛"
        },
        {
          "name": "已選擇設備 0/0",
          "role": "checkbox",
          "ariaName": "已選擇設備 0/0"
        },
        {
          "name": "未配置設備 0/0",
          "role": "checkbox",
          "ariaName": "未配置設備 0/0"
        },
        {
          "name": "未配置設備 0/2214",
          "role": "checkbox",
          "ariaName": "未配置設備 0/2214"
        },
        {
          "name": "10.0.25.65 CLA-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "10.0.25.65 CLA-0 donywu 吳樹東"
        },
        {
          "name": "10.0.25.69 CLA-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "10.0.25.69 CLA-0 donywu 吳樹東"
        },
        {
          "name": "10.0.25.73 CLA-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "10.0.25.73 CLA-1 donywu 吳樹東"
        },
        {
          "name": "10.0.25.77 CLA-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "10.0.25.77 CLA-1 donywu 吳樹東"
        },
        {
          "name": "10.32.38.1 CLA-0 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.32.38.1 CLA-0 whchen 陳汶河"
        },
        {
          "name": "10.32.38.13 CLA-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.32.38.13 CLA-1 alanlin 林國鈞"
        },
        {
          "name": "10.32.38.5 CLA-0 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.32.38.5 CLA-0 alanlin 林國鈞"
        },
        {
          "name": "10.32.38.9 CLA-1 alanlin 林國鈞",
          "role": "checkbox",
          "ariaName": "10.32.38.9 CLA-1 alanlin 林國鈞"
        },
        {
          "name": "10.64.38.65 CLA-0 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.64.38.65 CLA-0 whchen 陳汶河"
        },
        {
          "name": "10.64.38.69 CLA-0 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.64.38.69 CLA-0 whchen 陳汶河"
        },
        {
          "name": "10.64.38.73 CLA-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.64.38.73 CLA-1 whchen 陳汶河"
        },
        {
          "name": "10.64.38.77 CLA-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.64.38.77 CLA-1 whchen 陳汶河"
        },
        {
          "name": "10.96.38.65 CLA-0 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.96.38.65 CLA-0 whchen 陳汶河"
        },
        {
          "name": "10.96.38.69 CLA-0 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.96.38.69 CLA-0 whchen 陳汶河"
        },
        {
          "name": "10.96.38.73 CLA-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.96.38.73 CLA-1 whchen 陳汶河"
        },
        {
          "name": "10.96.38.77 CLA-1 whchen 陳汶河",
          "role": "checkbox",
          "ariaName": "10.96.38.77 CLA-1 whchen 陳汶河"
        },
        {
          "name": "172.18.107.200 MDVPN01 rubychen 陳倢縈",
          "role": "checkbox",
          "ariaName": "172.18.107.200 MDVPN01 rubychen 陳倢縈"
        },
        {
          "name": "172.18.176.161 CLA-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.176.161 CLA-0 nickchang 張維恭"
        },
        {
          "name": "172.18.176.165 CLA-0 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.176.165 CLA-0 nickchang 張維恭"
        },
        {
          "name": "172.18.176.169 CLA-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.176.169 CLA-1 nickchang 張維恭"
        },
        {
          "name": "172.18.176.173 CLA-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.176.173 CLA-1 nickchang 張維恭"
        },
        {
          "name": "172.18.182.196 vcscfz01-oam-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.196 vcscfz01-oam-1 nickchang 張維恭"
        },
        {
          "name": "172.18.182.199 vcscfz01-cift-1 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.199 vcscfz01-cift-1 nickchang 張維恭"
        },
        {
          "name": "172.18.182.35 vcscfz01cmr01 nickchang 張維恭",
          "role": "checkbox",
          "ariaName": "172.18.182.35 vcscfz01cmr01 nickchang 張維恭"
        },
        {
          "name": "172.18.25.161 CLA-0 marktsai 蔡宗穎",
          "role": "checkbox",
          "ariaName": "172.18.25.161 CLA-0 marktsai 蔡宗穎"
        },
        {
          "name": "172.18.25.165 CLA-0 marktsai 蔡宗穎",
          "role": "checkbox",
          "ariaName": "172.18.25.165 CLA-0 marktsai 蔡宗穎"
        },
        {
          "name": "172.18.25.169 CLA-1 marktsai 蔡宗穎",
          "role": "checkbox",
          "ariaName": "172.18.25.169 CLA-1 marktsai 蔡宗穎"
        },
        {
          "name": "172.18.25.173 CLA-1 marktsai 蔡宗穎",
          "role": "checkbox",
          "ariaName": "172.18.25.173 CLA-1 marktsai 蔡宗穎"
        },
        {
          "name": "172.18.64.161 CLA-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.64.161 CLA-0 donywu 吳樹東"
        },
        {
          "name": "172.18.64.165 CLA-0 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.64.165 CLA-0 donywu 吳樹東"
        },
        {
          "name": "172.18.64.169 CLA-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.64.169 CLA-1 donywu 吳樹東"
        },
        {
          "name": "172.18.64.173 CLA-1 donywu 吳樹東",
          "role": "checkbox",
          "ariaName": "172.18.64.173 CLA-1 donywu 吳樹東"
        }
      ],
      "buttons": [
        "",
        "",
        "取消",
        "儲存"
      ]
    }
  }
};

export type 機關總覽管理分頁 = never;
export type 機關總覽管理文字欄位 = "請輸入 IP" | "請輸入 Hostname" | "請輸入作業系統";
export type 機關總覽管理下拉欄位 = "負責人";
export type 機關總覽管理列操作 = never;
export type 機關總覽管理視窗 = "機關管理" | "新增機關資訊" | "編輯機關資訊" | "提醒｜刪除" | "機關設備管理";
export type 機關總覽管理頁面按鈕 = "機關管理" | "機關設備管理";

export class 機關總覽管理頁 extends ListPage {
  constructor(page: Page) {
    super(page, 機關總覽管理設定);
  }
  // 型別收窄：只能傳這一頁真的有的分頁、欄位、列操作，打錯字在編譯時就會被抓到
  override 切換分頁(名稱: 機關總覽管理分頁) { return super.切換分頁(名稱); }
  override 篩選文字(欄位: 機關總覽管理文字欄位, 值: string) { return super.篩選文字(欄位, 值); }
  override 篩選下拉(欄位: 機關總覽管理下拉欄位, 帳號或選項: string) { return super.篩選下拉(欄位, 帳號或選項); }
  override 讀取下拉選項(欄位: 機關總覽管理下拉欄位) { return super.讀取下拉選項(欄位); }
  override 列操作(含文字: string, 動作: 機關總覽管理列操作) { return super.列操作(含文字, 動作); }
  override 填視窗(標題: 機關總覽管理視窗, 值: Record<string, string>) { return super.填視窗(標題, 值); }
  override 按視窗按鈕(標題: 機關總覽管理視窗, 按鈕: string) { return super.按視窗按鈕(標題, 按鈕); }
  override 按頁面按鈕(名稱: 機關總覽管理頁面按鈕) { return super.按頁面按鈕(名稱); }
}
