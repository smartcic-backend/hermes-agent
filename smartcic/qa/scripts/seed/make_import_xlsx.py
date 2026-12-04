"""從官方匯入範本產生一份 xlsx：表頭照範本，資料列由參數給。給測試在執行當下用（例如用原始值產生還原檔）。

用法：python scripts/seed/make_import_xlsx.py <範本路徑> <輸出路徑> '<JSON 二維陣列>' [工作表名稱]
"""
import json
import sys

import openpyxl

template, out, rows_json = sys.argv[1], sys.argv[2], sys.argv[3]
sheet = sys.argv[4] if len(sys.argv) > 4 else None
wb = openpyxl.load_workbook(template)
ws = wb[sheet] if sheet else wb.worksheets[0]
ws.delete_rows(2, ws.max_row)
for row in json.loads(rows_json):
    ws.append(row)
wb.save(out)
