#!/usr/bin/env python3
"""Euroville 2 (v3): rebuild the island from Harsh's reference painting as real game objects.
  ground  -> map.json tiles (water, sand, paths, grass, forest floor, peaks) + field decals (tulips, lavender, wheat, snow)
  objects -> every building / monument cut out of the painting (grabCut), pixel-cleaned, packed into euro-atlas-*.webp,
             placed as BUILDINGS with a solid footprint at the base (they y-sort, so you can walk behind them)
  trees   -> map.trees (the game's own pine / round trees) where the painting has trees; palms on the beaches
  data    -> euro-fill.js (objects, decals, props, labels, doors, boats, ferry, people)
The E2 island, its trees and M.rail are copied through untouched.  Run from the repo root:
  python3 tools/gen_euro3.py      (needs numpy, scipy, Pillow, opencv-python-headless)"""
import json, base64, math, random
import numpy as np, cv2
from scipy import ndimage
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
random.seed(5); np.random.seed(5)
T = 16
OCEAN, SHALLOW, LAKE, SAND, GRASS, FOREST, PATH, ROCK, SNOW = range(9)
TX0, TY0, TW, TH = 360, 208, 448, 224
X0, Y0 = TX0 * T, TY0 * T
PAD = 105
K = (TH * T) / 941.0                                   # world px per painting px
ref = Image.open('ref/euroville-ref.png').convert('RGB')
RW, RH = ref.size
A = np.array(ref).astype(int)
R_, G_, B_ = A[..., 0], A[..., 1], A[..., 2]
MX, MN = A.max(2), A.min(2)
SAT = (MX - MN) / (MX + 1)
YY, XX = np.mgrid[0:RH, 0:RW]
def wxy(ix, iy): return X0 + (ix + PAD) * K, Y0 + iy * K

def box(m, x0, y0, x1, y1): m[y0:y1, x0:x1] = True; return m
Z0 = lambda: np.zeros((RH, RW), bool)

# ------------------------------------------------------------------ 1. pixel classes
water1 = ndimage.binary_opening((B_ > R_ + 70) & (B_ >= G_ - 8) & (R_ < 100), iterations=1)
surf = (G_ > R_ + 50) & (B_ > R_ + 50) & (B_ > G_ - 30)          # light turquoise surf: only counts when it joins the sea
lab, _ = ndimage.label(water1 | surf)
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
sea = np.isin(lab, list(edge)); lake = water1 & ~sea
water = sea | lake
peaks = box(Z0(), 370, 0, 1300, 64) | box(Z0(), 1230, 0, 1340, 52) | box(Z0(), 180, 0, 380, 30)
peaks &= ~water
alps_ground = box(Z0(), 380, 55, 1100, 190) & (MN > 175) & (SAT < 0.16)          # snowy village ground
tulip_zone = box(Z0(), 150, 168, 422, 252)
tulip = tulip_zone & (SAT > 0.45) & (MX > 150) & ~((G_ > R_) & (G_ > B_ + 30) & (MX < 150))
lav = (B_ > G_ + 15) & (R_ > G_ + 5) & (B_ > 80) & ~water
wheat = (R_ > 195) & (G_ > 140) & (B_ < 90) & (R_ - G_ < 70)
sand = (R_ > 210) & (G_ > 175) & (B_ > 105) & (R_ - B_ < 135) & (R_ >= B_ + 25) & ~peaks
sand &= ndimage.distance_transform_edt(~sea) < 40          # beaches only by the sea; inland beige is paving
pathc = (R_ > 150) & (G_ > 115) & (B_ > 70) & (R_ - B_ > 35) & (SAT < 0.55) & ~sand
plazac = (MN > 150) & (SAT < 0.16) & ~peaks & ~alps_ground
green = (G_ >= R_ - 5) & (G_ > B_ + 18)
tree = green & (MX < 128)
grass = green & ~tree

# ------------------------------------------------------------------ 2. structure seeds -> objects
roof = (R_ > 135) & (G_ < 118) & (B_ < 100) & (R_ - G_ > 45)
roof2 = (R_ > 150) & (G_ > 70) & (G_ < 150) & (B_ < 110) & (R_ - G_ > 50)
slate = ((MX - MN) < 30) & (MX > 60) & (MX < 175) & (B_ >= R_ - 5)
white = (MN > 205) & (SAT < 0.1) & (XX > 1280) & (YY < 470)
dome = (B_ > R_ + 50) & (B_ > G_ + 10) & (R_ < 130) & (XX > 1300) & (YY < 260) & ~sea
chalet = (R_ > 70) & (R_ < 170) & (G_ < R_ - 15) & (B_ < G_ + 5) & box(Z0(), 380, 30, 1100, 200)
slate2 = ((B_ - R_) > 10) & ((B_ - R_) < 60) & (MX > 50) & (MX < 150) & (G_ <= B_) & ~water
seed = (roof | roof2 | slate | slate2 | white | dome | chalet) & ~tulip_zone & ~peaks & ~water & ~ndimage.binary_dilation(lav, iterations=1)
seed = ndimage.binary_opening(seed, iterations=1)

# landmarks: hand boxes in painting px (x0, y0, x1, y1); these get their own higher-quality asset
LANDMARKS = [
    ('euro-eiffel', 'Eiffel Tower', (140, 560, 216, 714), 'eiffel'), ('euro-colosseum', 'Colosseum', (734, 680, 812, 754), 'colosseum'),
    ('euro-pantheon', 'Pantheon', (802, 682, 862, 758), 'pantheon'), ('euro-sagrada', 'Sagrada Familia', (488, 758, 560, 870), 'sagradain'),
    ('euro-pisa', 'Leaning Tower', (1214, 574, 1280, 682), 'pisain'), ('euro-observatory', 'Observatory', (1160, 68, 1236, 136), 'euroobs'),
    ('euro-temple', 'Greek Temple', (1478, 68, 1568, 134), None), ('euro-temple-2', 'Small Temple', (1558, 134, 1597, 187), None), ('euro-temple-3', 'Old Columns', (1473, 52, 1501, 106), None),
    ('euro-castle-w', 'Stone Castle', (498, 266, 596, 340), 'eurocastle'), ('euro-castle-bf', 'Forest Castle', (803, 266, 888, 340), None),
    ('euro-gate', 'Triumphal Gate', (1048, 280, 1142, 332), None), ('euro-mill-1', 'Windmill', (178, 236, 246, 306), None),
    ('euro-mill-2', 'Windmill', (262, 222, 338, 296), None), ('euro-station', 'Station', (148, 78, 332, 152), None),
    ('euro-lighthouse', 'Lighthouse', (1468, 790, 1518, 874), None), ('euro-tunnel-1', 'Tunnel', (796, 36, 838, 96), None)]
lm_mask = Z0()
for _, _, (x0, y0, x1, y1), _ in LANDMARKS: lm_mask[y0:y1, x0:x1] = True
seed &= ~lm_mask
slab, sn = ndimage.label(ndimage.binary_dilation(seed, iterations=2))
objs = []
for i, sl in enumerate(ndimage.find_objects(slab)):
    ys, xs = sl; h = ys.stop - ys.start; w = xs.stop - xs.start
    cnt = int((seed[sl] & (slab[sl] == i + 1)).sum())
    if cnt < 22: continue
    if min(w, h) < 5 or cnt / (w * h) < 0.16: continue             # thin lines: rails, fences, shadows
    if cnt > 3500: continue
    objs.append(('e3-b%d' % len(objs), None, (xs.start, ys.start, xs.stop, ys.stop), None))

lawn_y = (R_ > 120) & (G_ > 120) & (B_ < 70) & (abs(R_ - G_) < 45)
strong_green = (G_ >= R_ - 8) & (G_ > B_ + 35) & (SAT > 0.45)
def cut(bx, landmark):
    x0, y0, x1, y1 = bx
    w, h = x1 - x0, y1 - y0
    if landmark:
        cx0, cy0, cx1, cy1 = x0, y0, x1, y1
    else:
        cx0, cy0 = max(0, x0 - 3), max(0, y0 - 3)
        cx1, cy1 = min(RW, x1 + 3), min(RH, y1 + min(14, max(4, int(h * 0.55))))
    crop = A[cy0:cy1, cx0:cx1].astype(np.uint8)
    ch, cw = crop.shape[:2]
    gr = strong_green[cy0:cy1, cx0:cx1] | water[cy0:cy1, cx0:cx1] | (landmark & lawn_y[cy0:cy1, cx0:cx1])
    m = np.full((ch, cw), cv2.GC_PR_BGD, np.uint8)
    if landmark:
        inner = np.zeros((ch, cw), bool); inner[2:ch - 1, 2:cw - 2] = True
        core = np.zeros((ch, cw), bool); core[int(ch * .3):int(ch * .85), int(cw * .3):int(cw * .7)] = True
        m[inner] = cv2.GC_PR_FGD
        m[core & ~gr] = cv2.GC_FGD
        sd = core & ~gr
    else:
        inner = np.zeros((ch, cw), bool)
        inner[y0 - cy0:y1 - cy0 + max(2, int(h * 0.45)), x0 - cx0:x1 - cx0] = True
        m[inner] = cv2.GC_PR_FGD
        sd = seed[cy0:cy1, cx0:cx1]
        m[sd] = cv2.GC_FGD
        m[(sand | grass)[cy0:cy1, cx0:cx1] & ~sd] = cv2.GC_PR_BGD
    m[gr & ~sd] = cv2.GC_BGD
    m[0, :] = cv2.GC_BGD; m[:, 0] = cv2.GC_BGD; m[:, -1] = cv2.GC_BGD
    if not landmark: m[-1, :] = cv2.GC_BGD
    try:
        bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
        cv2.grabCut(cv2.cvtColor(crop, cv2.COLOR_RGB2BGR), m, None, bg, fg, 5, cv2.GC_INIT_WITH_MASK)
    except cv2.error:
        pass
    alpha = ((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD)) & ~(gr & ~sd)
    if not landmark: alpha = ndimage.binary_opening(alpha, iterations=1)
    alpha = ndimage.binary_closing(alpha, iterations=2 if landmark else 1)
    alpha = ndimage.binary_fill_holes(alpha)
    if landmark: alpha &= ~(gr & ~sd)
    la, ln = ndimage.label(alpha)
    if ln > 1:
        keep = set(np.unique(la[sd & alpha])) - {0}
        alpha = np.isin(la, list(keep)) if keep else (la == 1 + int(np.argmax(ndimage.sum(alpha, la, range(1, ln + 1)))))
    if not landmark and alpha.sum() > 6:      # houses: a neat outline, not a ragged blob
        cs, _ = cv2.findContours(alpha.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        hull = cv2.convexHull(np.vstack(cs)); hm = np.zeros_like(alpha, np.uint8); cv2.fillPoly(hm, [hull], 1); alpha = hm.astype(bool)
    ys, xs = np.where(alpha)
    if not len(ys): return None
    by0, by1, bx0, bx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return crop[by0:by1, bx0:bx1], alpha[by0:by1, bx0:bx1], (cx0 + bx0, cy0 + by0)

OUTL = np.array([42, 32, 54])
def epx(ix):
    """Scale2x (EPX): doubles a palette-index image and keeps diagonal edges smooth: classic pixel-art upscaling"""
    p = np.pad(ix, 1, mode='edge'); P = ix; A_, B, C, D = p[:-2, 1:-1], p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1]
    o = np.repeat(np.repeat(P, 2, 0), 2, 1)
    o[0::2, 0::2] = np.where((C == A_) & (C != D) & (A_ != B), A_, P)
    o[0::2, 1::2] = np.where((A_ == B) & (A_ != C) & (B != D), B, P)
    o[1::2, 0::2] = np.where((D == C) & (D != B) & (C != A_), C, P)
    o[1::2, 1::2] = np.where((B == D) & (B != A_) & (D != C), D, P)
    return o
def pixelize(rgb, alpha, scale, colors):
    """pixel-art clean-up: smooth the painting noise, reduce to a small palette, scale up 4x with Scale2x twice,
    hard alpha and a 1 px dark outline"""
    sm = cv2.bilateralFilter(rgb, 5, 40, 5) if scale == 4 else rgb
    im = Image.fromarray(sm)
    if scale == 4:                                 # landmarks: a little more detail, start from a 2x smooth upscale
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 90, 2))
        alpha = np.repeat(np.repeat(alpha, 2, 0), 2, 1)
    q = im.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE)
    pal = np.array(q.getpalette()[:colors * 3]).reshape(-1, 3)
    ix = np.array(q).astype(np.int32)
    ix = np.where(alpha, ix, colors)                # index 'colors' = transparent
    ix = epx(ix) if scale == 4 else epx(epx(ix))
    al = ix != colors
    q = np.zeros(ix.shape + (3,), np.uint8); q[al] = pal[ix[al]]
    edge = al & ~ndimage.binary_erosion(al, iterations=1)
    q[edge] = (q[edge] * 0.35 + OUTL * 0.65).astype(np.uint8)
    return np.dstack([q, (al * 255).astype(np.uint8)])

sprites = []    # (id, label, rgba, painting x0, y0, scale, room)
for bid, label, bx, room in LANDMARKS:
    r = cut(bx, True)
    if r is None: continue
    rgb, al, (px0, py0) = r
    sprites.append((bid, label, pixelize(rgb, al, 4, 48), px0, py0, 4, room))
for bid, label, bx, room in objs:
    r = cut(bx, False)
    if r is None: continue
    rgb, al, (px0, py0) = r
    if al.sum() < 25: continue
    # skip blobs that are really snowfields, woods or rocks rather than a building
    sub = A[py0:py0 + al.shape[0], px0:px0 + al.shape[1]][al]
    smn, smx = sub.min(1), sub.max(1)
    snowy = ((smn > 195) & (smx - smn < 30)).mean(); greenish = ((sub[:, 1] >= sub[:, 0] - 8) & (sub[:, 1] > sub[:, 2] + 30)).mean()
    warm = ((sub[:, 0] > sub[:, 1] + 12) & (sub[:, 1] >= sub[:, 2] - 5)).mean()
    if 370 < px0 < 1110 and py0 < 200 and warm < 0.3: continue      # Alps: only the wooden chalets, not snowy woods or rocks
    if greenish > 0.3 or (snowy > 0.35 and px0 < 1280) or (al.size > 900 and al.mean() > 0.8 and greenish > 0.18): continue
    sprites.append((bid, label, pixelize(cv2.bilateralFilter(rgb, 5, 35, 5), al, 2, 12), px0, py0, 3, room))
print('sprites', len(sprites))

# ------------------------------------------------------------------ 3. atlases (shelf packing)
def pack(items, width=2048, name='euro-atlas'):
    items = sorted(items, key=lambda s: -s[2].shape[0])
    sheets, placed = [], {}
    x = y = rowh = 0; sheet = []
    for s in items:
        h, w = s[2].shape[:2]
        if x + w > width: x = 0; y += rowh + 1; rowh = 0
        if y + h > 2048: sheets.append((sheet, y + rowh)); sheet = []; x = y = rowh = 0
        sheet.append((s, x, y)); x += w + 1; rowh = max(rowh, h)
    sheets.append((sheet, y + rowh))
    files = []
    for k, (sheet, hh) in enumerate(sheets):
        canvas = np.zeros((hh + 1, width, 4), np.uint8)
        fn = '%s-%d.webp' % (name, k)
        for s, x, y in sheet:
            h, w = s[2].shape[:2]; canvas[y:y + h, x:x + w] = s[2]; placed[s[0]] = (fn, x, y, w, h)
        Image.fromarray(canvas, 'RGBA').save(fn, lossless=True, quality=100, method=6)
        files.append(fn)
    return placed, files
lm_items = [s for s in sprites if s[5] == 4]
hs_items = [s for s in sprites if s[5] == 3]
placed, files = pack(lm_items, name='euro-atlas-landmarks')
p2, f2 = pack(hs_items, name='euro-atlas-houses')
placed.update(p2); files += f2

# ------------------------------------------------------------------ 4. ground tiles
covered = np.zeros((RH, RW), bool)
for s in sprites:
    h, w = s[2].shape[0] // 4, s[2].shape[1] // 4
    covered[s[4]:s[4] + h, s[3]:s[3] + w] |= True
cls = np.full((RH, RW), 1, np.uint8)                # 1 grass
cls[tree] = 2; cls[slate] = 3; cls[pathc] = 3; cls[plazac] = 3; cls[sand] = 4; cls[lav] = 5; cls[wheat] = 6; cls[tulip] = 7
cls[alps_ground] = 8; cls[peaks] = 9; cls[lake] = 10; cls[sea] = 11
known = ~covered | water
idx = ndimage.distance_transform_edt(~known, return_distances=False, return_indices=True)
cls = cls[idx[0], idx[1]]                           # ground under buildings = the nearest visible ground
padc = np.full((RH, RW + 2 * PAD), 11, np.uint8); padc[:, PAD:PAD + RW] = cls
def tile_vote(c):
    th, tw = TH, TW
    out = np.zeros((th, tw), np.uint8)
    ys = (np.arange(th + 1) * padc.shape[0] / th).astype(int); xs = (np.arange(tw + 1) * padc.shape[1] / tw).astype(int)
    for ty in range(th):
        blk = c[ys[ty]:ys[ty + 1]]
        for tx in range(tw):
            v = blk[:, xs[tx]:xs[tx + 1]].ravel()
            bc = np.bincount(v, minlength=12)
            if bc[10] + bc[11] >= 0.45 * len(v): out[ty, tx] = 11 if bc[11] >= bc[10] else 10
            else: bc[10] = bc[11] = 0; out[ty, tx] = int(np.argmax(bc))
    return out
tc = tile_vote(padc)
# tidy the tile picture: tiny ponds become land, and every land tile takes the majority of its 3x3 neighbours (twice)
wl, wn = ndimage.label(tc == 10)
for i, sz in enumerate(ndimage.sum(np.ones_like(wl), wl, range(1, wn + 1))):
    if sz < 8: tc[wl == i + 1] = 0
def mode3(c):
    out = c.copy(); H, W = c.shape
    pc = np.pad(c, 1, mode='edge')
    stack = np.stack([pc[dy:dy + H, dx:dx + W] for dy in range(3) for dx in range(3)])
    for v in range(1, 10):
        cnt = (stack == v).sum(0)
        if v == 1: best, bc = np.full_like(c, 1), cnt
        else: m = cnt > bc; best[m] = v; bc[m] = cnt[m]
    land = (c != 10) & (c != 11)
    out[land] = best[land]; return out
tc = mode3(mode3(tc))
tc[tc == 0] = 1
MAP = {1: GRASS, 2: GRASS, 3: PATH, 4: SAND, 5: GRASS, 6: GRASS, 7: GRASS, 8: GRASS, 9: ROCK, 10: LAKE, 11: OCEAN}
tiles_new = np.vectorize(MAP.get)(tc).astype(np.uint8)
land = ~np.isin(tiles_new, (OCEAN, LAKE))
tiles_new[ndimage.binary_dilation(land, iterations=1) & (tiles_new == OCEAN)] = SHALLOW
# peaks: snow on the tops, rock below; band steps for the cliff shading
band_new = np.zeros_like(tiles_new)
pk = tiles_new == ROCK
dist_s = ndimage.distance_transform_edt(pk)
band_new[pk] = np.clip(dist_s[pk].astype(int), 1, 5)
tiles_new[pk & (band_new >= 3)] = SNOW

# field decals: greedy rectangles over tiles of one class
def rects_of(mask):
    m = mask.copy(); out = []
    for ty in range(m.shape[0]):
        tx = 0
        while tx < m.shape[1]:
            if not m[ty, tx]: tx += 1; continue
            x1 = tx
            while x1 < m.shape[1] and m[ty, x1]: x1 += 1
            y1 = ty + 1
            while y1 < m.shape[0] and m[y1, tx:x1].all(): y1 += 1
            m[ty:y1, tx:x1] = False; out.append((tx, ty, x1 - tx, y1 - ty)); tx = x1
    return out
DEC = []
for c, name in ((5, 'lavender'), (6, 'wheat'), (7, 'tulips'), (8, 'snow')):
    mm = ndimage.binary_opening(tc == c, iterations=1) if c != 8 else (tc == c)
    for i, (tx, ty, w, h) in enumerate(rects_of(mm)):
        d = [name, (TX0 + tx) * T, (TY0 + ty) * T, w * T, h * T]
        if name == 'tulips': d.append(1 + (tx // 3 + ty) % 3)
        DEC.append(d)

# ------------------------------------------------------------------ 5. trees and palms
TREES = []
fr = ndimage.uniform_filter(tree.astype(float), 5)
for iy in range(3, RH - 3, 5):
    for ix in range(3, RW - 3, 5):
        if fr[iy, ix] > 0.62 and not covered[iy, ix] and not peaks[iy, ix]:
            jx, jy = ix + random.uniform(-1.5, 1.5), iy + random.uniform(-1.5, 1.5)
            x, y = wxy(jx, jy)
            kind = 0 if (iy < 330 or random.random() < 0.12) else 1
            TREES.append([int(x), int(y), kind])

src = json.load(open('map.json'))
Wd, Hd = src['w'], src['h']
tiles = np.frombuffer(base64.b64decode(src['tiles']), dtype=np.uint8).reshape(Hd, Wd).copy()
band = np.frombuffer(base64.b64decode(src['band']), dtype=np.uint8).reshape(Hd, Wd).copy()
tiles[TY0:TY0 + TH, TX0:TX0 + TW] = tiles_new
band[TY0:TY0 + TH, TX0:TX0 + TW] = band_new
trees = [t for t in src['trees'] if not (X0 <= t[0] < X0 + TW * T and Y0 <= t[1] < Y0 + TH * T)]
for t in TREES:
    if tiles[t[1] >> 4, t[0] >> 4] in (GRASS, PATH, SAND): trees.append(t)

# ------------------------------------------------------------------ 6. objects -> BUILDINGS data
BLD = []
for bid, label, rgba, px0, py0, sc, room in sprites:
    fn, ax, ay, aw, ah = placed[bid]
    x, y = wxy(px0, py0)
    w, h = round(aw / 4 * K), round(ah / 4 * K)
    fh = max(10, int(h * (0.22 if sc == 4 else 0.3)))
    solid = [round(w * 0.14), h - fh, round(w * 0.72), fh - 2]
    BLD.append([bid, fn, ax, ay, aw, ah, round(x), round(y), w, h, solid, room or 0])

def walk_tile(tx, ty): return tiles[ty, tx] in (GRASS, SAND, PATH)
rects = [(b[6] + b[10][0], b[7] + b[10][1], b[6] + b[10][0] + b[10][2], b[7] + b[10][1] + b[10][3]) for b in BLD]
def free(x, y):
    tx, ty = int(x) >> 4, int(y) >> 4
    for r in range(0, 40):
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if max(abs(dx), abs(dy)) != r or not walk_tile(tx + dx, ty + dy): continue
                cx, cy = (tx + dx) * T + 8, (ty + dy) * T + 8
                if not any(a <= cx <= c and b <= cy <= d for a, b, c, d in rects): return [cx, cy]
    return [tx * T + 8, ty * T + 8]
def fp(ix, iy): return free(*wxy(ix, iy))

LM = dict(station=(236, 160), tulips=(285, 215), dutch=(255, 312), alpine_village=(936, 120), alps=(936, 92), tunnel=(817, 100),
          castle_w=(547, 345), castle_e=(845, 345), observatory=(1199, 142), greek=(1519, 140), greekvil=(1440, 205),
          flower_town=(236, 440), harbour=(150, 440), eiffel=(178, 720), paris=(330, 720), barcelona=(522, 875), rome=(800, 765),
          venice=(1409, 540), italy=(960, 690), pisa=(1247, 690), lighthouse=(1493, 880), beaches=(780, 905), provence=(525, 720),
          square=(1094, 340), geneva=(816, 541), waterfront=(571, 470))
Zp = {k: fp(*v) for k, v in LM.items()}
Zp['geneva'] = [int(v) for v in wxy(*LM['geneva'])]

# palms along the beaches, benches/umbrellas a few
PROPS = []
for iy in range(560, RH, 9):
    for ix in range(20, RW - 20, 14):
        x, y = wxy(ix, iy)
        if tiles[int(y) >> 4, int(x) >> 4] == SAND and (tiles[(int(y) >> 4) - 3:(int(y) >> 4) + 4, (int(x) >> 4) - 3:(int(x) >> 4) + 4] <= SHALLOW).any() and random.random() < 0.18:
            PROPS.append(['palm' if random.random() < 0.6 else 'umbrella', int(x), int(y), 4 if random.random() < .6 else 0, 3])

VEH = []
def water_at(ix, iy, kinds=(LAKE,)):
    x, y = wxy(ix, iy); return tiles[int(y) >> 4, int(x) >> 4] in kinds
for k, (ix, iy) in enumerate([(780, 495), (840, 478), (900, 492), (700, 520), (960, 470), (610, 500)]):
    if water_at(ix, iy): VEH.append(['Sailboat Lake %d' % (k + 1), 'sailboat', '#c9a26a', '#f4ead2', *[int(v) for v in wxy(ix, iy)]])
for k, (ix, iy) in enumerate([(95, 470), (92, 500)]):
    if water_at(ix, iy, (LAKE, OCEAN, SHALLOW)): VEH.append(['Sailboat Harbour %d' % (k + 1), 'sailboat', '#c9a26a', '#f4ead2', *[int(v) for v in wxy(ix, iy)]])

px_, py_ = [int(v) for v in wxy(106, 441)]
FER = dict(pier=[px_, py_, 100, 36], walk=[px_ - 6, py_ - 5, 112, 46], sign=[px_ + 78, py_ - 22], stand=[px_ + 92, py_ + 18], moor=[px_ - 34, py_ + 18])
DEC.append(['dock', px_, py_, 100, 36])
wp = [(5060, 1705), (5420, 2100), (5520, 3100), (5520, 4200), (5900, 4700), wxy(-40, 410), wxy(60, 425), wxy(92, 436), tuple(FER['moor'])]
wp = [[int(a), int(b)] for a, b in wp]
print('ferry waypoints not on water:', [p for p in wp if tiles[p[1] >> 4, p[0] >> 4] not in (OCEAN, SHALLOW, LAKE)])

FOLK = json.load(open('tools/folk-src.json'))
homes = ['paris', 'paris', 'flower_town', 'flower_town', 'dutch', 'dutch', 'barcelona', 'barcelona', 'rome', 'rome', 'venice', 'venice', 'waterfront',
         'alpine_village', 'alpine_village', 'provence', 'castle_e', 'greekvil', 'beaches', 'beaches', 'italy', 'square', 'observatory', 'pisa', 'harbour', 'italy']
folk = []
for i, f in enumerate(FOLK):
    z = Zp[homes[i % len(homes)]]; h = free(z[0] + (i % 5) * 20 - 40, z[1] + 10 + (i % 3) * 14)
    f = dict(f); f['home'] = h; f['street'] = [h[0] + 40, h[1]]; folk.append(f)
CR = json.load(open('tools/critters-src.json'))
farm = [(285, 215), (1250, 760), (1330, 690), (1500, 700), (1480, 640), (700, 620), (720, 560), (1300, 310)]
crit = []
for i, c in enumerate(CR):
    c = dict(c); c['home'] = fp(farm[i % len(farm)][0] + (i % 4) * 5, farm[i % len(farm)][1] + (i % 3) * 5); crit.append(c)

json.dump(dict(w=Wd, h=Hd, tiles=base64.b64encode(tiles.tobytes()).decode(), band=base64.b64encode(band.tobytes()).decode(), trees=trees, rail=src['rail']),
          open('map.json', 'w'), separators=(',', ':'))
fill = dict(shops={}, bld=BLD, decals=DEC, props=PROPS, vehicles=VEH, folk=folk, critters=crit, Z=Zp, loop=[], ferry=FER, ferryPath=wp)
open('euro-fill.js', 'w').write('window.E2EuroFill = ' + json.dumps(fill, separators=(',', ':')) + ';\n')
print('objects', len(BLD), 'decals', len(DEC), 'trees', len(TREES), 'props', len(PROPS), 'atlases', files)
