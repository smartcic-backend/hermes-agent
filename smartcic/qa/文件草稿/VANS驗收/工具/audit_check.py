import json,sys,re
from collections import Counter
sys.stdout.reconfigure(encoding='utf-8')
a=json.load(open(sys.argv[1],encoding='utf-8-sig'))
items=a['items']
def sec(it): return (it['headingNum'] or '').rstrip('.')
print('pages',a['pages'],'items',len(items))
# --- 1 structure
print('\n## 1 結構')
summary=a['summary']
sumpairs=re.findall(r'(\d\.\d\.\d+)\|([^|]*)',summary)
sumd={k:v.strip() for k,v in sumpairs}
toc=[t for t in a['toc'] if t]
for it in items:
    n=sec(it); h=it['heading']; f=it['func']
    issues=[]
    if '-' in h:
        tail=h.split('-',1)[1].strip()
        if tail!=f: issues.append(f'小標後段「{tail}」≠測試功能「{f}」')
    else: issues.append('小標沒有「模組-功能」格式')
    if not f: issues.append('測試功能空白')
    if not ''.join(p['text'] for p in it['paras']).strip(): issues.append('測試內容空白')
    r3=[i for i in it['images'] if i.get('row')==3]; r4=[i for i in it['images'] if i.get('row')==4]
    if not r3: issues.append('預期圖缺')
    if not r4: issues.append('實際圖缺')
    if n not in sumd: issues.append('總表沒有這一項')
    elif sumd[n]!=f: issues.append(f'總表名稱「{sumd[n]}」≠測試功能「{f}」')
    tocline=[t for t in toc if t.startswith(n+'.\t') or t.startswith(n+'\t')]
    if not tocline: issues.append('目錄找不到')
    else:
        tt=tocline[0].split('\t')
        if len(tt)>=3 and tt[1].strip()!=h: issues.append(f'目錄文字「{tt[1]}」≠小標')
        if len(tt)>=3 and tt[-1].strip()!=str(it['pageStart']): issues.append(f'目錄頁碼{tt[-1]}≠實際{it["pageStart"]}')
    labs=it['labels']; 
    if labs[2]!='預期測試結果:': issues.append(f'標籤「{labs[2]}」')
    print(f"{n:7} {h[:30]:30} " + ('OK' if not issues else ' / '.join(issues)))
print('stats:',a['stats'])
# --- 2 layout
print('\n## 2 版面')
for it in items:
    n=sec(it); iss=[]
    if it['pageStart']!=it['pageEnd']: iss.append(f"跨頁 {it['pageStart']}-{it['pageEnd']}")
    for im in it['images']:
        if 'floating' in im: iss.append(f"浮動圖 row{im['row']}"); continue
        if abs(im['sw']-im['sh'])>1.5: iss.append(f"圖變形 row{im['row']} 縮放 寬{im['sw']}% 高{im['sh']}%")
    fm=Counter((p['size'],p['rule'],p['ls'],p['after']) for p in it['paras'] if p['text'])
    fonts=Counter(p['font'] for p in it['paras'] if p['text'])
    print(f"{n:7} {'；'.join(iss) or 'OK':40} 格式={dict(fm)} 字型={dict(fonts)} imgs={[(i.get('w'),i.get('h')) for i in it['images']]}")
# --- 3 wording
print('\n## 3 用字')
for it in items:
    n=sec(it); iss=[]
    paras=[p['text'] for p in it['paras'] if p['text']]
    if not paras: continue
    first=paras[0]
    if not first.startswith('本功能提供使用者'): iss.append('開頭不是「本功能提供使用者」')
    if '驗收項目說明如下' not in first: iss.append('開頭句沒有「驗收項目說明如下：」')
    for t in paras:
        if t.count('「')!=t.count('」'): iss.append(f'「」不成對：{t[:25]}')
        if t.count('（')!=t.count('）') or t.count('(')!=t.count(')'): iss.append(f'括號不成對：{t[:25]}')
        if re.search(r'[\u4e00-\u9fff]\([^)]*[\u4e00-\u9fff]|[\u4e00-\u9fff]\)',t): iss.append(f'中文用半形括號：{t[:25]}')
        if '  ' in t: iss.append(f'連續空白：{t[:25]}')
        if re.search(r'[，。；：、]\s|\s[，。；：、]',t): iss.append(f'標點旁空白：{t[:25]}')
        if re.search(r'[\u4e00-\u9fff],|,[\u4e00-\u9fff]',t): iss.append(f'中文用半形逗號：{t[:25]}')
        if re.search(r'[\u4e00-\u9fff]:|(?<!\w):[\u4e00-\u9fff]',t): iss.append(f'中文用半形冒號：{t[:25]}')
    heads=[t for t in paras if re.match(r'^[一二三四五六七八九十]、',t)]
    nums=[t[0] for t in heads]
    exp='一二三四五六七八九十'[:len(nums)]
    if ''.join(nums)!=exp: iss.append(f'編號不連續：{"".join(nums)}')
    styles=Counter('冒號' if re.match(r'^[一二三四五六七八九十]、[^：\s]{1,14}：',t) else ('空格' if re.match(r'^[一二三四五六七八九十]、\S{1,14}\s',t) else ('獨立行' if len(t)<=16 else '其他')) for t in heads)
    endp=Counter(t[-1] for t in paras)
    nopunct=[t[:20] for t in paras if t[-1] not in '。：；」）' ]
    if nopunct: iss.append(f'句尾無標點 {len(nopunct)} 段：{nopunct[:2]}')
    h=it['heading']
    if re.search(r'-\s|\s-',h): iss.append(f'小標「-」旁有空格')
    if re.search(r'[A-Za-z0-9]\s+[\u4e00-\u9fff]|[\u4e00-\u9fff]\s+[A-Za-z0-9]', it['func']) : pass
    print(f"{n:7} 短標題寫法={dict(styles)} " + ('；'.join(iss) or 'OK'))
