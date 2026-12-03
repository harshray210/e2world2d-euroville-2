#!/usr/bin/env python3
"""Euroville 2, painted-ground version.
Turns ref/euroville-ref.png (Harsh's reference painting) into
  - euro-ground.webp : the ground layer for the Euroville island (drawn by euroville.js, not by tiles)
  - map.json         : the Euroville part rebuilt as a collision / walk mask (water, buildings, mountains)
  - euro-fill.js     : landmark spots, boats, ferry, people, animals (no generated buildings or trees)
  - map.webp         : the Euroville part of the in-game map picture
The E2 island part of map.json, its trees and M.rail are copied through untouched.
Run from the repo root: python3 tools/gen_euro2_image.py   (needs numpy, scipy, Pillow)"""
import json, base64, math, random
import numpy as np
from scipy import ndimage
from PIL import Image, ImageFilter, ImageDraw

Image.MAX_IMAGE_PIXELS = None
random.seed(3)
T = 16
OCEAN, SHALLOW, LAKE, SAND, GRASS, FOREST, PATH, ROCK, SNOW = range(9)
TX0, TY0, TW, TH = 360, 208, 448, 224
X0, Y0 = TX0 * T, TY0 * T
PAD = 105                                   # sea added left and right so the painting fills the footprint
K = (TH * T) / 941.0                        # world px per painting px (3.8087)

ref = Image.open('ref/euroville-ref.png').convert('RGB')
RW, RH = ref.size
WP = RW + 2 * PAD                           # padded width 1882
def wxy(ix, iy):                            # painting px -> world px
    return int(X0 + (ix + PAD) * K), int(Y0 + iy * K)

# ---------- 1. ground picture -----------------------------------------------------------------
pad = Image.new('RGB', (WP, RH))
pad.paste(ref, (PAD, 0))
for x0, x1, dst in ((0, 3, 0), (RW - 3, RW, PAD + RW)):          # sea pad: the edge columns stretched and blurred
    strip = ref.crop((x0, 0, x1, RH)).resize((PAD, RH), Image.BICUBIC).filter(ImageFilter.GaussianBlur(5))
    pad.paste(strip, (dst, 0))
big = pad.resize((WP * 2, RH * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.4, percent=70, threshold=2))
# soft edges: the painting fades into the game's own sea so there is no hard seam
al = np.ones((RH * 2, WP * 2), np.float32)
fx = 70 * 2; fy = 16 * 2
ramp = lambda n, f: np.clip(np.arange(n) / f, 0, 1)
al *= np.minimum(ramp(WP * 2, fx), ramp(WP * 2, fx)[::-1])[None, :]
al *= np.minimum(ramp(RH * 2, fy), ramp(RH * 2, fy)[::-1])[:, None]
rgba = big.convert('RGBA'); rgba.putalpha(Image.fromarray((al * 255).astype(np.uint8)))
rgba.save('euro-ground.webp', quality=80, method=5)

# ---------- 2. walk mask ------------------------------------------------------------------------
a = np.array(pad).astype(int)
R_, G_, B_ = a[..., 0], a[..., 1], a[..., 2]
mx, mn = a.max(2), a.min(2)
water = (B_ > R_ + 70) & (B_ >= G_ - 8) & (R_ < 100)
water = ndimage.binary_opening(water, iterations=1)
lab, n = ndimage.label(water)
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
sea = np.isin(lab, list(edge))
lakew = water & ~sea
roof = (R_ > 135) & (G_ < 118) & (B_ < 100) & (R_ - G_ > 45)
grey = ((mx - mn) < 26) & (mx > 55) & (mx < 190)
snowy = (mn > 205)
solid = roof | grey
# painted peaks are solid; the snowy village below them is not
solid[:, :] |= False
def rect(m, x0, y0, x1, y1):                # painting coords (unpadded), x shifted by PAD
    m[y0:y1, x0 + PAD:x1 + PAD] = True
hard = np.zeros(solid.shape, bool)
for r in [(370, 0, 1300, 62), (1230, 0, 1340, 52),                                  # mountain peaks
          (155, 600, 205, 705),                                                     # Eiffel Tower
          (748, 690, 800, 745), (808, 695, 852, 748), (495, 780, 552, 862),         # Colosseum, Pantheon, Sagrada
          (1225, 590, 1270, 672), (1170, 80, 1228, 128),                            # Pisa, observatory
          (1485, 85, 1560, 130), (1545, 140, 1590, 180),                            # Greek temples
          (505, 285, 590, 330), (815, 285, 880, 330), (1060, 290, 1130, 322),       # castles, gate
          (190, 262, 235, 300), (275, 245, 325, 290), (190, 100, 290, 145),         # windmills, station hall
          (1475, 805, 1510, 866)]:                                                  # lighthouse
    rect(hard, *r)
tulips = np.zeros(solid.shape, bool); rect(tulips, 150, 170, 420, 250)
solid &= ~tulips; solid &= ~snowy
solid |= hard
solid &= ~water

def frac(m):                                # fraction of each tile covered by m
    im = Image.fromarray(m.astype(np.float32), mode='F').resize((TW, TH), Image.BOX)
    return np.array(im)
fw, fs, fl, fso = frac(water), frac(sea), frac(lakew), frac(solid)
tiles_new = np.full((TH, TW), GRASS, np.uint8)
tiles_new[fso > 0.30] = ROCK
iswater = fw > 0.35
tiles_new[iswater & (fs >= fl)] = OCEAN
tiles_new[iswater & (fs < fl)] = LAKE
tiles_new[(tiles_new == OCEAN)] = OCEAN
# a thin shallow ring in the sea next to land for boats' wake art (harmless)
land = ~np.isin(tiles_new, (OCEAN, LAKE))
ring = ndimage.binary_dilation(land, iterations=1) & (tiles_new == OCEAN)
tiles_new[ring] = SHALLOW
# tiny solid specks are not worth blocking the player
sl, sn = ndimage.label(tiles_new == ROCK)
for i in range(1, sn + 1):
    if (sl == i).sum() < 2 and True:
        tiles_new[sl == i] = GRASS

src = json.load(open('map.json'))
W, H = src['w'], src['h']
tiles = np.frombuffer(base64.b64decode(src['tiles']), dtype=np.uint8).reshape(H, W).copy()
band = np.frombuffer(base64.b64decode(src['band']), dtype=np.uint8).reshape(H, W).copy()
tiles[TY0:TY0 + TH, TX0:TX0 + TW] = tiles_new
band[TY0:TY0 + TH, TX0:TX0 + TW] = np.where(tiles_new == ROCK, 3, 0)
trees = [t for t in src['trees'] if not (X0 <= t[0] < X0 + TW * T and Y0 <= t[1] < Y0 + TH * T)]   # the painting has its own trees

def walk_tile(tx, ty):
    return tiles[ty, tx] in (GRASS, SAND, PATH)
def nearest_walk(x, y, maxr=40):
    tx, ty = int(x) >> 4, int(y) >> 4
    for r in range(0, maxr):
        for dy in range(-r, r + 1):
            for dx in range(-r, r + 1):
                if max(abs(dx), abs(dy)) == r and walk_tile(tx + dx, ty + dy):
                    return tx + dx, ty + dy
    return tx, ty
def free_px(ix, iy):
    x, y = wxy(ix, iy); tx, ty = nearest_walk(x, y); return tx * T + 8, ty * T + 8

# ---------- 3. landmarks (painting coords) -> spots, labels, doors ------------------------------
LM = dict(station=(236, 150), tulips=(285, 215), dutch=(255, 300), alpine_village=(936, 118), alps=(936, 90), tunnel=(815, 80),
          castle_w=(547, 333), castle_e=(850, 333), observatory=(1199, 134), greek=(1519, 132), greekvil=(1440, 200),
          flower_town=(236, 440), harbour=(150, 440), eiffel=(180, 708), paris=(330, 720), barcelona=(522, 868), rome=(800, 752),
          venice=(1409, 540), italy=(960, 690), pisa=(1247, 680), lighthouse=(1493, 870), beaches=(780, 905), provence=(525, 720),
          square=(1094, 335), geneva=(816, 541), waterfront=(571, 470))
Z = {k: list(free_px(*v)) for k, v in LM.items()}
Z['geneva'] = list(wxy(*LM['geneva']))          # centre of the lake (water)
Z['lighthouse'] = list(free_px(1493, 874))
DOORS = [('euro-eiffel', 'eiffel', 180, 708), ('euro-colosseum', 'colosseum', 775, 750), ('euro-pantheon', 'pantheon', 830, 754),
         ('euro-sagrada', 'sagradain', 522, 866), ('euro-pisa', 'pisain', 1247, 678), ('euro-observatory', 'euroobs', 1199, 134),
         ('euro-castle-w', 'eurocastle', 547, 335)]
bld = []
for i, (bid, room, ix, iy) in enumerate(DOORS):
    fx_, fy_ = free_px(ix, iy)
    bld.append([bid, int(fx_), int(fy_ + 6), 40, 24])

# ---------- 4. boats, plane, ride vehicles --------------------------------------------------------
def water_px(ix, iy, kind=(LAKE, OCEAN, SHALLOW)):
    x, y = wxy(ix, iy); return tiles[y >> 4, x >> 4] in kind
VEH = []
for k, (ix, iy) in enumerate([(780, 495), (840, 478), (900, 492), (700, 520), (960, 470), (610, 500)]):
    if water_px(ix, iy, (LAKE,)): VEH.append(['Sailboat Lake %d' % (k + 1), 'sailboat', '#c9a26a', '#f4ead2', *wxy(ix, iy)])
for k, (ix, iy) in enumerate([(95, 470), (92, 500)]):
    if water_px(ix, iy): VEH.append(['Sailboat Harbour %d' % (k + 1), 'sailboat', '#c9a26a', '#f4ead2', *wxy(ix, iy)])
VEH.append(['Euroville Plane', 'plane', '#2f6fe0', '#ffd23f', Z['station'][0] + 60, Z['station'][1] + 90])
VEH.append(['Paris Hatch', 'hatch', '#e0604f', '#f8e4b1', *free_px(310, 745)])
VEH.append(['Rome Scooter', 'buggy', '#2f9a7a', '#121c3c', *free_px(760, 770)])
for ix, iy in [(1365, 520), (1465, 540)]:
    if water_px(ix, iy, (LAKE,)): VEH.append(['Venice Boat', 'boat', '#d8232a', '#ffffff', *wxy(ix, iy)]); break

# ---------- 5. ferry to the west harbour ----------------------------------------------------------
px_, py_ = wxy(106, 441)
FER = dict(pier=[px_, py_, 100, 36])
FER['walk'] = [px_ - 6, py_ - 5, 112, 46]
FER['sign'] = [px_ + 78, py_ - 22]
FER['stand'] = [px_ + 92, py_ + 18]
FER['moor'] = [px_ - 34, py_ + 18]
def lakeish(x, y): return tiles[int(y) >> 4, int(x) >> 4] in (OCEAN, SHALLOW, LAKE)
wp = [(5060, 1705), (5420, 2100), (5520, 3100), (5520, 4200), (5900, 4700), wxy(-40, 410), wxy(60, 425), wxy(92, 436), tuple(FER['moor'])]
bad = [p for p in wp if not lakeish(*p)]
print('ferry waypoints not on water:', bad, 'moor', FER['moor'])

# ---------- 6. folk and animals on walkable ground ------------------------------------------------
FOLK = json.load(open('tools/folk-src.json'))
homes = ['paris', 'paris', 'flower_town', 'flower_town', 'dutch', 'dutch', 'barcelona', 'barcelona', 'rome', 'rome', 'venice', 'venice', 'waterfront',
         'alpine_village', 'alpine_village', 'provence', 'castle_e', 'greekvil', 'beaches', 'beaches', 'italy', 'square', 'observatory', 'pisa', 'harbour', 'italy']
folk = []
for i, f in enumerate(FOLK):
    z = Z[homes[i % len(homes)]]
    hx, hy = free_px((z[0] - X0) / K - PAD + (i % 5) * 6 - 12, (z[1] - Y0) / K + 4 + (i % 3) * 4)
    f = dict(f); f['home'] = [hx, hy]; f['street'] = [min(hx + 50, hx + 50), hy]; folk.append(f)
CR = json.load(open('tools/critters-src.json'))
farm = [(285, 215), (1250, 760), (1330, 690), (1500, 700), (1480, 640), (700, 620), (720, 560), (1300, 310)]
crit = []
for i, c in enumerate(CR):
    fx_, fy_ = farm[i % len(farm)]
    c = dict(c); c['home'] = list(free_px(fx_ + (i % 4) * 5, fy_ + (i % 3) * 5)); crit.append(c)

# ---------- 7. write -------------------------------------------------------------------------------
json.dump(dict(w=W, h=H, tiles=base64.b64encode(tiles.tobytes()).decode(), band=base64.b64encode(band.tobytes()).decode(), trees=trees, rail=src['rail']),
          open('map.json', 'w'), separators=(',', ':'))
fill = dict(bld=bld, decals=[], props=[], vehicles=VEH, shops={}, folk=folk, critters=crit, Z=Z, loop=[], ferry=FER, ferryPath=[list(map(int, p)) for p in wp],
            ground=dict(x=X0, y=Y0, w=TW * T, h=TH * T), doors=[[d[0], d[1]] for d in DOORS])
open('euro-fill.js', 'w').write('window.E2EuroFill = ' + json.dumps(fill, separators=(',', ':')) + ';\n')

# ---------- 8. in-game map picture --------------------------------------------------------------
mp = Image.open('map.webp').convert('RGB')
mp.paste(pad.resize((TW * 8, TH * 8), Image.LANCZOS), (TX0 * 8, TY0 * 8))
mp.save('map.webp', quality=82, method=4)

# debug previews
dbg = np.array(pad).copy(); dbg[tiles_new.repeat(1, 0).shape[0] * 0:0] = 0
prev = Image.fromarray(np.array(pad)).resize((TW * 2, TH * 2), Image.LANCZOS)
pv = np.array(prev); tl = np.kron(tiles_new, np.ones((2, 2), np.uint8))
pv[tl == ROCK] = (pv[tl == ROCK] * 0.4 + np.array([255, 0, 0]) * 0.6).astype(np.uint8)
pv[np.isin(tl, (LAKE, OCEAN, SHALLOW))] = (pv[np.isin(tl, (LAKE, OCEAN, SHALLOW))] * 0.6 + np.array([0, 0, 255]) * 0.4).astype(np.uint8)
Image.fromarray(pv).save('/tmp/mask_preview.png')
print('rock tiles', int((tiles_new == ROCK).sum()), 'water', int(iswater.sum()))
