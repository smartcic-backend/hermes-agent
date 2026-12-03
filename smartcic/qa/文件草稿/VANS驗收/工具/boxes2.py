"""Draw red highlight rectangles (manual coords) on IPAM screenshots, optional crop."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(r'C:\Users\2600066\Desktop\2600408\PlaywrightAgent\docs-capture')
OUT = Path(sys.argv[1]); OUT.mkdir(exist_ok=True)
spec = json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
for name, imgs in spec.items():
    for i, it in enumerate(imgs, 1):
        im = Image.open(ROOT / it['base']).convert('RGB')
        dr = ImageDraw.Draw(im)
        for x1, y1, x2, y2 in it.get('rects', []):
            dr.rectangle([x1 - 2, y1 - 2, x2 + 2, y2 + 2], outline=(230, 0, 0), width=4)
        if 'crop' in it:
            im = im.crop(tuple(it['crop']))
        im.save(OUT / f'{name}_{i}.png')
        print(name, i, im.size)
