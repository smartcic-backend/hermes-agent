import sys
import numpy as np
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
im = np.array(Image.open(src).convert('RGB')).astype(int)[:, 497:]
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]
gray = (r == g) & (g == b)
v = r
yy = np.arange(H)[:, None].repeat(W, 1)
xx = np.arange(W)[None, :].repeat(H, 0)
s = 1.45
search = (yy >= 112*s) & (yy <= 155*s) & (xx < 1800*s)
header = (yy >= 170*s) & (yy <= 236*s)
body = (yy > 236*s) | ((yy > 80*s) & (yy < 170*s) & ~search)
# body: pure-gray light pixels are watermark -> white (row lines / tags are slightly bluish, untouched)
m = body & gray & (v >= 175) & (v <= 254)
im[m] = 255
# search box: bg 230, watermark darker
m = search & gray & (v >= 200) & (v < 230)
im[m] = 230
# header: bg ~94, watermark lighter
m = header & (abs(r - b) <= 3) & (v >= 97) & (v <= 140)
im[m] = (94, 94, 95)
Image.fromarray(im.astype('uint8')).save(out)
