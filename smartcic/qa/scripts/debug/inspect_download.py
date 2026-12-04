"""檢查一個下載檔：真實格式、副檔名對不對、CSV 編碼／BOM、表頭、資料筆數。輸出一行 JSON。
用法：python scripts/debug/inspect_download.py <檔案>
給 tests/_agents_trial/_匯出/匯出檢查.spec.ts 用（2026-10-08，B20「.csv 其實是 xlsx」之後補的檢查）。
"""
import csv
import io
import json
import os
import sys
import zipfile

sys.stdout.reconfigure(encoding="utf-8")  # -I 模式會忽略 PYTHONIOENCODING，Windows 預設 cp950 會把中文印壞
path = sys.argv[1]
ext = os.path.splitext(path)[1].lower().lstrip('.')
data = open(path, 'rb').read()
out = {'ext': ext, 'size': len(data)}

if data[:4] == b'PK\x03\x04':
    try:
        names = zipfile.ZipFile(io.BytesIO(data)).namelist()
        out['real'] = 'xlsx' if any(n.startswith('xl/') for n in names) else 'zip'
    except zipfile.BadZipFile:
        out['real'] = 'zip(壞的)'
elif data[:4] == b'%PDF':
    out['real'] = 'pdf'
elif data[:8] == b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1':
    out['real'] = 'xls'
else:
    out['real'] = 'text'

if out['real'] == 'xlsx':
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    out['sheets'] = wb.sheetnames
    ws = wb[wb.sheetnames[0]]
    rows = [r for r in ws.iter_rows(values_only=True) if any(c not in (None, '') for c in r)]
    out['headers'] = [str(c).strip() for c in (rows[0] if rows else ()) if c not in (None, '')]
    out['rows'] = max(len(rows) - 1, 0)
elif out['real'] == 'text':
    out['bom'] = data[:3] == b'\xef\xbb\xbf'
    try:
        text = data.decode('utf-8-sig')
        out['encoding'] = 'utf-8'
    except UnicodeDecodeError:
        try:
            text = data.decode('big5')
            out['encoding'] = 'big5'
        except UnicodeDecodeError:
            text = data.decode('utf-8', errors='replace')
            out['encoding'] = '無法判斷'
    rows = [r for r in csv.reader(io.StringIO(text)) if any(c.strip() for c in r)]
    out['headers'] = [c.strip() for c in (rows[0] if rows else []) if c.strip()]
    out['rows'] = max(len(rows) - 1, 0)

# 副檔名和內容一致嗎
ok = {'xlsx': out['real'] == 'xlsx', 'xls': out['real'] in ('xls', 'xlsx'), 'csv': out['real'] == 'text',
      'pdf': out['real'] == 'pdf', 'zip': out['real'] in ('zip', 'xlsx')}
out['extMatches'] = ok.get(ext, True)
print(json.dumps(out, ensure_ascii=False))
