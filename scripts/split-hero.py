# Tách ảnh scripts/hero-source.png thành nền + 4 khối (public/assets/hero-*.webp) cho hiệu ứng trang chủ (public/hero.js).
# Chạy: pip install pillow numpy scipy && python scripts/split-hero.py   (sửa polygon P nếu thay ảnh nguồn)
import sys, os, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'hero-source.png')
OUT = os.path.join(HERE, '..', 'public', 'assets')
K = 1200 / 640  # toạ độ polygon đo trên ảnh chụp 640 px

P = {
 'left':  [(35,150),(90,128),(180,120),(272,112),(278,196),(246,198),(243,240),(242,288),(300,283),(352,292),(368,310),(366,352),(330,362),(300,372),(262,402),(250,420),(232,405),(205,385),(160,420),(120,447),(60,452),(16,442),(16,420),(40,380),(35,300)],
 'crm':   [(240,185),(392,185),(392,292),(318,296),(246,293)],
 'right': [(450,205),(475,215),(570,258),(600,300),(608,420),(612,470),(622,520),(606,564),(520,556),(470,522),(455,482),(430,420),(392,386),(386,360),(420,325),(450,312)],
 'flow':  [(90,592),(115,560),(205,524),(300,528),(400,545),(432,560),(500,640),(506,662),(480,676),(350,694),(250,692),(150,676),(92,642)],
}
ORDER = ['left', 'right', 'flow', 'crm']  # thứ tự xếp lớp (crm trên cùng)

im = Image.open(SRC).convert('RGB'); W, H = im.size
arr = np.asarray(im).astype(np.float32)

def mask_of(pts, grow=0):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon([(x * K, y * K) for x, y in pts], fill=255)
    a = np.asarray(m).astype(np.float32) / 255
    return a

if len(sys.argv) > 1 and sys.argv[1] == 'debug':
    d = im.copy(); dr = ImageDraw.Draw(d)
    cols = {'left': 'red', 'crm': 'blue', 'right': 'green', 'flow': 'magenta'}
    for k, pts in P.items(): dr.polygon([(x * K, y * K) for x, y in pts], outline=cols[k], width=4)
    d.resize((640, 856)).save(os.path.join(HERE, 'hero-polygons-debug.png'))
    sys.exit()

SOFT = 7
masks = {k: np.clip(gaussian_filter(mask_of(P[k]), SOFT), 0, 1) for k in P}
union = np.max([masks[k] for k in P], axis=0)
# nền phẳng: điền vùng đã cắt bằng trung bình có trọng số đa tỉ lệ từ vùng không bị cắt
valid = 1 - np.clip(gaussian_filter((union > 0.02).astype(np.float32), 12) * 3, 0, 1)
sm = 4; small = arr[::sm, ::sm]; vs = valid[::sm, ::sm]
fill = np.zeros_like(small); got = np.zeros(vs.shape, np.float32)
for sg in (6, 14, 30, 60, 120):
    num = np.stack([gaussian_filter(small[..., c] * vs, sg) for c in range(3)], -1); den = gaussian_filter(vs, sg)[..., None]
    est = num / np.maximum(den, 1e-6); ok = ((den[..., 0] > 0.25) & (got == 0))
    fill[ok] = est[ok]; got[ok] = 1
fill = np.stack([gaussian_filter(fill[..., c], 3) for c in range(3)], -1)
fill_full = np.asarray(Image.fromarray(np.clip(fill, 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32)
base = arr * (1 - union[..., None]) + fill_full * union[..., None]
Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'hero-base.webp'), quality=90, method=6)
for k in ORDER:
    a = (masks[k] * 255).astype(np.uint8)
    ys, xs = np.where(a > 2); box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    rgba = np.dstack([arr.astype(np.uint8), a])
    Image.fromarray(rgba, 'RGBA').save(OUT + f'\\hero-{k}.webp', quality=90, method=6, lossless=False)
    print(k, box)
