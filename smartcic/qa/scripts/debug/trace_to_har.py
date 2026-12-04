# 把 Playwright 的 trace.zip 轉成標準 HAR 檔（請求／回應內容都內嵌），可用 Chrome DevTools 或 routeFromHAR 讀。
# trace 裡的網路紀錄本來就是 HAR 格式的 entry，只是內容另存在 resources/<sha1>，這裡把它們塞回去。
# 用法：python scripts/debug/trace_to_har.py <trace.zip 或含 trace.zip 的資料夾> [輸出資料夾]
#   給資料夾時會遞迴找所有 trace.zip，每個輸出一個 .har（檔名取 trace.zip 所在資料夾名稱）。
# 注意：HAR 含登入 token、測試帳密、客戶資料，只能走內部管道，不要 commit。
import base64, json, os, sys, zipfile

TEXT_MIME = ('json', 'text', 'javascript', 'xml', 'html', 'css', 'svg', 'x-www-form-urlencoded')


def is_text(mime):
    return any(t in (mime or '') for t in TEXT_MIME)


def convert(zip_path, out_path):
    with zipfile.ZipFile(zip_path) as z:
        names = set(z.namelist())

        def body(sha1):
            p = 'resources/' + sha1
            return z.read(p) if p in names else None

        entries, pages = [], {}
        for n in sorted(x for x in names if x.endswith('.network')):
            for line in z.read(n).decode('utf-8').splitlines():
                if not line.strip():
                    continue
                ev = json.loads(line)
                if ev.get('type') != 'resource-snapshot':
                    continue
                e = ev['snapshot']
                pd = e['request'].get('postData')
                if pd and pd.get('_sha1'):
                    b = body(pd.pop('_sha1'))
                    if b is not None:
                        pd['text'] = b.decode('utf-8', 'replace')
                c = e['response'].get('content', {})
                if c.get('_sha1'):
                    b = body(c.pop('_sha1'))
                    if b is not None:
                        if is_text(c.get('mimeType')):
                            c['text'] = b.decode('utf-8', 'replace')
                        else:
                            c['text'], c['encoding'] = base64.b64encode(b).decode(), 'base64'
                        c['size'] = len(b)
                if e.get('pageref'):
                    pages.setdefault(e['pageref'], e['startedDateTime'])
                entries.append(e)
    entries.sort(key=lambda e: e['startedDateTime'])
    har = {'log': {
        'version': '1.2',
        'creator': {'name': 'trace_to_har.py', 'version': '1'},
        'pages': [{'id': k, 'startedDateTime': v, 'title': k, 'pageTimings': {}} for k, v in pages.items()],
        'entries': entries,
    }}
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(har, f, ensure_ascii=False)
    return len(entries)


def main():
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else None
    zips = [src] if src.endswith('.zip') else [
        os.path.join(r, f) for r, _, fs in os.walk(src) for f in fs if f == 'trace.zip']
    for zp in zips:
        name = os.path.basename(os.path.dirname(os.path.abspath(zp))) + '.har'
        dest = os.path.join(out_dir or os.path.dirname(zp), name)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        print(f'{convert(zp, dest):5d} 筆  {dest}')


if __name__ == '__main__':
    main()
