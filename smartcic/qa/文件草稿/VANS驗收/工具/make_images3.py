"""依 images3.json 產生驗收文件用的圖：畫紅框（原圖座標）→ 裁切；框線粗細依圖寬等比，縮進 Word 後看得到。"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(r'C:\Users\2600066\Desktop\2600408\PlaywrightAgent\docs-capture')
spec = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
manifest = {}
def render(it, name):
    im = Image.open(ROOT / it['base']).convert('RGB')
    lw = max(4, round(im.width / 330))
    dr = ImageDraw.Draw(im)
    for x1, y1, x2, y2 in it.get('rects', []):
        dr.rectangle([x1 - 2, y1 - 2, x2 + 2, y2 + 2], outline=(230, 0, 0), width=lw)
    if 'crop' in it:
        im = im.crop(tuple(it['crop']))
    p = out / f'{name}.png'
    im.save(p)
    r = {'path': str(p), 'w': im.width, 'h': im.height}
    if 'maxh' in it: r['maxh'] = it['maxh']
    return r
for key, v in spec.items():
    if key.startswith('_'): continue
    manifest[key] = {'exp': render(v['exp'], f'{key}_exp'),
                     'act': [[render(it, f'{key}_act{r}{c}') for c, it in enumerate(row, 1)] for r, row in enumerate(v['act'], 1)]}
(out / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(manifest), 'items')
