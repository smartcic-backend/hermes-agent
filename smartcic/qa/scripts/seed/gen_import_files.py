"""從官方範本產生「匯入測試」要用的各種檔案（離線，不連系統）。

規劃見 專案管理/規劃_匯入功能測試.md 第三節。輸出到 state/import-files/<入口>/，同時寫 manifest.json
（每個檔案的用途與預期），測試可以直接讀。所有資料值都用 QA- 開頭，方便找出來清掉。

用法：python scripts/seed/gen_import_files.py
只動範本的「資料列」，表頭一律從範本讀，不寫死中文欄位名稱（範本改版也跟著走）。
"""
import json
import shutil
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[2]  # scripts/seed/ → 專案根
SRC = ROOT / "tests" / "_共用附件"
OUT = ROOT / "state" / "import-files"

# 入口 → 範本檔、資料工作表（名稱含此字，找不到用第一個）、必填欄位（0 起算，〔待確認〕處留空由人補）
ENTRIES = {
    "IP配發申請匯入_官方": {
        "template": "匯入範本/IP配發申請_官方範本.xlsx", "sheet_hint": "匯入內容", "hostname_col": 2, "required": [3, 7, 8],
        # 官方樣本列是「請填寫…」的佔位文字，不能當合法資料；合法樣本自己組。機房位置用代號 A32001（機房地點管理的「代號」欄）
        "base": ["TRUE", "FALSE", "QA-import", "A32001", "QA-sys", "QA-use", "NA_無作業系統", "admin", "admin", "admin"],
        # 要實測的情境：欄位索引 → (檔名, 說明, 值, 預期)
        "extras": [
            (3, "X_機房位置填名稱", "機房位置填「名稱」而不是代號", "A32001 中壢吉林次交換局-TFN", "〔待實測〕代號 vs 名稱哪個會成功；官方說明寫要填 CODE"),
            (3, "X_機房位置不存在", "機房位置填不存在的代號", "QA-NOT-EXIST", "整份拒絕、有訊息（官方說明：機房位置不正確無法匯入）"),
            (7, "X_一級維運不存在", "一級維運填不存在的帳號", "QA-no-such-user", "整份拒絕、有訊息（官方說明：維運要是系統登入帳號）"),
            (0, "X_IP旗標非TRUE", "IP 欄填 YES（官方只定義 TRUE/FALSE）", "YES", "整份拒絕或當成 FALSE，不能 500"),
        ],
    },
    "IP配發申請匯入": {"template": "新增IP配發申請表.xlsx", "sheet_hint": "匯入", "hostname_col": 2, "required": []},
    "IP資產明細變更匯入": {"template": "IP資產變更.xlsx", "sheet_hint": "", "hostname_col": 1, "required": [0]},
    "滲透測試報告批次新增": {"template": "批次新增上傳範本.xlsx", "sheet_hint": "匯入", "hostname_col": None, "required": []},
}


def pick_sheet(wb, hint):
    for ws in wb.worksheets:
        if hint and hint in ws.title:
            return ws
    return wb.worksheets[0]


def base_row(ws, entry):
    if entry.get("base"):
        return list(entry["base"])
    return [c.value for c in ws[2]]


def load(entry):
    wb = openpyxl.load_workbook(SRC / entry["template"])
    return wb, pick_sheet(wb, entry["sheet_hint"])


def save(wb, path, manifest, purpose, expect, group):
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)
    manifest.append({"file": path.name, "group": group, "purpose": purpose, "expect": expect})


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    for name, entry in ENTRIES.items():
        d = OUT / name
        man = []
        wb, ws = load(entry)
        header = [c.value for c in ws[1]]
        ncols = len([h for h in header if h is not None])
        hc = entry["hostname_col"]

        # A. 官方範本原封不動（直接複製）
        d.mkdir(parents=True, exist_ok=True)
        shutil.copy(SRC / entry["template"], d / "A_官方範本原封不動.xlsx")
        man.append({"file": "A_官方範本原封不動.xlsx", "group": "A", "purpose": "範本不改直接匯入",
                    "expect": "成功；失敗代表範本本身有問題（B6 類）"})

        # B. 合法資料：保留範本第 2 列當樣板，hostname 改成 QA-唯一值，1 列與 3 列各一份
        for n in (1, 3):
            wb, ws = load(entry)
            sample = base_row(ws, entry)
            ws.delete_rows(2, ws.max_row)
            for i in range(n):
                row = list(sample)
                if hc is not None:
                    row[hc] = f"QA-import-{n}-{i + 1}"
                ws.append(row)
            save(wb, d / f"B_合法_{n}列.xlsx", man, f"{n} 列合法資料（hostname=QA-import-{n}-N）",
                 f"成功；列表用 QA-import 查得到；筆數剛好 +{n}；欄位逐欄跟檔案一致", "B")

        # D. 欄位問題
        wb, ws = load(entry)
        ws.delete_rows(2, ws.max_row)
        save(wb, d / "D_只有表頭沒有資料.xlsx", man, "表頭正確、0 筆資料", "明確訊息（沒有資料可匯入），不是 4xx/5xx", "D")

        wb, ws = load(entry)
        ws.delete_cols(1)
        save(wb, d / "D_缺第一欄.xlsx", man, "刪掉第一個欄位（表頭與資料都少一欄）", "拒絕並說明缺欄位；不寫半套", "D")

        wb, ws = load(entry)
        ws.cell(row=1, column=1).value = "QA-錯誤表頭"
        save(wb, d / "D_表頭錯誤.xlsx", man, "第一個表頭改成不存在的名稱", "拒絕並說明表頭不符", "D")

        wb, ws = load(entry)
        sample = base_row(ws, entry)
        ws.delete_rows(2, ws.max_row)
        for _ in range(2):
            ws.append(list(sample[:hc] + [f"QA-import-dup"] + sample[hc + 1:]) if hc is not None else list(sample))
        save(wb, d / "D_重複兩列.xlsx", man, "兩列完全相同", "明確訊息或只收一筆；不能兩筆都寫入而不提醒〔規則待確認〕", "D")

        if hc is not None:
            wb, ws = load(entry)
            sample = base_row(ws, entry)
            ws.delete_rows(2, ws.max_row)
            row = list(sample)
            row[hc] = "QA-" + "長" * 300
            ws.append(row)
            save(wb, d / "D_欄位超長.xlsx", man, "hostname 300 字", "明確訊息；不是 500", "D")

            wb, ws = load(entry)
            sample = base_row(ws, entry)
            ws.delete_rows(2, ws.max_row)
            row = list(sample)
            row[hc] = "QA-<script>alert(1)</script>';--"
            ws.append(row)
            save(wb, d / "D_特殊字元.xlsx", man, "hostname 含 HTML／SQL 特殊字元", "當一般文字存；不執行、不報 500", "D")

        for col in entry["required"]:
            wb, ws = load(entry)
            sample = base_row(ws, entry)
            ws.delete_rows(2, ws.max_row)
            row = list(sample)
            row[col] = None
            ws.append(row)
            save(wb, d / f"D_必填空白_第{col + 1}欄.xlsx", man, f"第 {col + 1} 欄留空（範本內該欄看起來必填〔待確認〕）", "明確訊息指出哪欄；不寫入", "D")

        # X. 情境檔（只有有 extras 的入口）：1 列壞 + 1 列好的混合檔，驗證「整份拒絕、不寫半套」
        for col, fname, desc, val, expect in entry.get("extras", []):
            wb, ws = load(entry)
            ws.delete_rows(2, ws.max_row)
            good = base_row(ws, entry)
            if hc is not None:
                good[hc] = "QA-import-good"
            bad = list(good)
            if hc is not None:
                bad[hc] = "QA-import-bad"
            bad[col] = val
            ws.append(bad)
            save(wb, d / f"{fname}.xlsx", man, desc, expect, "C")
            wb, ws = load(entry)
            ws.delete_rows(2, ws.max_row)
            ws.append(good)
            ws.append(bad)
            save(wb, d / f"{fname}_混合(1好1壞).xlsx", man, desc + "，同檔另有 1 列合法資料", "整份拒絕，合法那列也不能進去", "C")

        # E. 檔案問題
        (d / "E_空檔.xlsx").write_bytes(b"")
        man.append({"file": "E_空檔.xlsx", "group": "E", "purpose": "0 byte 的 .xlsx", "expect": "拒絕並說明；不是 405/500"})
        (d / "E_假xlsx.xlsx").write_text("這不是 Excel 檔，只是改了副檔名", encoding="utf-8")
        man.append({"file": "E_假xlsx.xlsx", "group": "E", "purpose": "文字檔改副檔名成 .xlsx", "expect": "拒絕並說明；不是 405/500"})
        shutil.copy(d / "A_官方範本原封不動.xlsx", d / "E_錯副檔名.txt")
        man.append({"file": "E_錯副檔名.txt", "group": "E", "purpose": "正確的 xlsx 內容但副檔名 .txt", "expect": "拒絕並說明副檔名（B9：隨意上傳 → 405）"})
        shutil.copy(d / "A_官方範本原封不動.xlsx", d / "E_檔名含中文與空白 (1).xlsx")
        man.append({"file": "E_檔名含中文與空白 (1).xlsx", "group": "E", "purpose": "檔名有中文、空白、括號", "expect": "跟 A 一樣的結果"})

        (d / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{name}: {len(man)} 個檔案 → {d.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
