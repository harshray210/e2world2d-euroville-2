#!/usr/bin/env python3
"""Euroville 2 (v5; v3/v4 history in git): rebuild the island from Harsh's reference painting as real game objects.
  ground  -> map.json tiles (water, sand, paths, grass, forest floor, peaks) + field decals (tulips, lavender, wheat, snow)
  objects -> every building / monument cut out of the painting found in the painting, redrawn as pixel art and packed into euro-landmarks-0.webp and euro-houses-0.webp,
             placed as BUILDINGS with a solid footprint at the base (they y-sort, so you can walk behind them)
  trees   -> map.trees (the game's own pine / round trees) where the painting has trees; palms on the beaches
  data    -> euro-fill.js (objects, decals, props, labels, doors, boats, ferry, people)
The E2 island, its trees and M.rail are copied through untouched.  Run from the repo root:
  python3 tools/gen_euro5.py      (needs numpy, scipy, Pillow, opencv-python-headless)"""
import json, base64, math, random
import numpy as np, cv2
from scipy import ndimage
from PIL import Image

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
seed = ndimage.binary_opening(seed, iterations=1) & ~wheat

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
# v5: roofs found more completely (dark slate too), big roof blobs split into a grid of single houses, and every
# roof box extended down over its painted facade, so each house stands where its front door is in the picture
darkroof = (MX < 125) & (MX > 35) & ~green & ~water & (SAT < .5) & (ndimage.distance_transform_edt(~sea) > 10) & ~peaks & ~lm_mask & ~tulip_zone & ~lav
seed0 = seed.copy(); seed = seed | ndimage.binary_opening(darkroof, iterations=1)
natural = green | water | lav | tulip
def detect():
    lab, n = ndimage.label(ndimage.binary_dilation(seed, iterations=1))
    boxes = []; CELL = 22
    for i, sl in enumerate(ndimage.find_objects(lab)):
        ys, xs = sl; m = seed[sl] & (lab[sl] == i + 1)
        cnt = m.sum(); h, w = m.shape
        if cnt < 14 or min(w, h) < 4 or cnt / (w * h) < .14: continue
        if w <= 34 and h <= 30: parts = [(xs.start, ys.start, xs.stop, ys.stop)]
        else:
            parts = []
            nx, ny = max(1, round(w / CELL)), max(1, round(h / CELL))
            for gy in range(ny):
                for gx in range(nx):
                    cy0, cy1 = gy * h // ny, (gy + 1) * h // ny; cx0, cx1 = gx * w // nx, (gx + 1) * w // nx
                    c = m[cy0:cy1, cx0:cx1]
                    if c.mean() < .2 or c.sum() < 14: continue
                    yy, xx = np.where(c)
                    parts.append((xs.start + cx0 + xx.min(), ys.start + cy0 + yy.min(), xs.start + cx0 + xx.max() + 1, ys.start + cy0 + yy.max() + 1))
        for (x0, y0, x1, y1) in parts:
            pw_, ph_ = x1 - x0, y1 - y0
            dfrac = (darkroof[y0:y1, x0:x1] & ~seed0[y0:y1, x0:x1]).sum() / max(1, seed[y0:y1, x0:x1].sum())
            if pw_ < 7 or pw_ / ph_ < .4: continue
            if dfrac > .75 and (pw_ < 11 or ph_ < 7 or pw_ / ph_ > 3.5): continue
            rh = y1 - y0; y = y1
            lim = y1 + max(5, int(rh * 1.6))
            while y < min(lim, RH - 1):
                row = natural[y, x0:x1]; sd = seed[y, x0:x1]
                if row.mean() > .45 or (sd.mean() > .5 and y > y1 + 3): break
                y += 1
            boxes.append((x0, y0, x1, max(y, y1 + 3)))
    return boxes
def dedupe(bs):
    bs = sorted(bs, key=lambda b: -(b[2] - b[0]) * (b[3] - b[1])); keep = []
    for b in bs:
        a = (b[2] - b[0]) * (b[3] - b[1]); ok = True
        for k in keep:
            ix = max(0, min(b[2], k[2]) - max(b[0], k[0])); iy = max(0, min(b[3], k[3]) - max(b[1], k[1]))
            if ix * iy > .55 * a: ok = False; break
        if ok: keep.append(b)
    return keep
MANUAL = [(150, 583, 212, 612)]          # the Haussmann block behind the Eiffel Tower (inside the tower's box)
boxes = dedupe(detect()) + MANUAL
objs = []
for bx in sorted(boxes, key=lambda b: (b[1], b[0])):
    x0, y0, x1, y1 = bx
    sub = A[y0:y1, x0:x1].reshape(-1, 3)
    grey = ((sub.max(1) - sub.min(1)) / (sub.max(1) + 1) < .14) & (sub.max(1) > 70) & (sub.max(1) < 200)
    if ndimage.distance_transform_edt(~sea)[min(RH - 1, y1), min(RW - 1, (x0 + x1) // 2)] < 22 and grey.mean() > .5: continue   # coastal rocks
    objs.append(('e5-b%d' % len(objs), None, bx, None))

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

# ------------------------------------------------------------------ v4: every building redrawn as pixel art
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import euro_draw as D
import euro_draw5 as D5
DRAW = {'euro-eiffel': D.eiffel, 'euro-colosseum': D.colosseum, 'euro-pantheon': D.pantheon, 'euro-sagrada': D5.sagrada, 'euro-pisa': D.pisa,
        'euro-observatory': D.observatory, 'euro-temple': lambda w, h: D.temple(w, h, 0), 'euro-temple-2': lambda w, h: D.temple(w, h, 2),
        'euro-temple-3': lambda w, h: D.temple(w, h, 1), 'euro-castle-w': lambda w, h: D5.castle(w, h, '#cfc4b0', '#3e5a70'),
        'euro-castle-bf': lambda w, h: D5.castle(w, h, '#d8ccb4', '#4a6a5a'), 'euro-gate': D.gate, 'euro-mill-1': D.windmill, 'euro-mill-2': D.windmill,
        'euro-station': D.station, 'euro-lighthouse': D.lighthouse, 'euro-tunnel-1': D.tunnel}
WALLS = {'haussmann': [(232, 220, 196), (226, 212, 184), (238, 228, 208)], 'italian': [(236, 200, 150), (240, 214, 170), (226, 176, 128), (238, 190, 140), (244, 222, 186)],
         'villa': [(240, 214, 170), (246, 226, 190)], 'palazzo': [(226, 160, 120), (232, 188, 132), (210, 120, 100), (236, 206, 160), (200, 140, 110)],
         'chalet': [(150, 96, 56), (140, 88, 50), (162, 106, 64)], 'greek': [(246, 246, 242)], 'chapel': [(246, 246, 242)],
         'townhouse': [(214, 190, 160), (196, 170, 150), (226, 214, 190), (186, 150, 130), (210, 200, 176)], 'mansion': [(232, 224, 206)],
         'dutch': [(170, 80, 60), (160, 72, 56), (180, 92, 66)], 'timber': [(240, 232, 212), (236, 224, 200)], 'market': [(226, 200, 150)]}
def region(cx, cy):
    if cx > 1380 and cy < 340: return 'greece'
    if 370 < cx < 1110 and cy < 200: return 'alps'
    if 1290 < cx < 1590 and 430 < cy < 650: return 'venice'
    if cx < 430 and 500 < cy < 800: return 'paris'
    if cx < 470 and cy < 330: return 'dutch'
    if 430 < cx < 1010 and 380 < cy < 560: return 'lake'
    if (cx < 430 and 330 <= cy <= 500) or (450 < cx < 1110 and 190 < cy < 380): return 'timber'
    return 'south'
def roof_colour(sub):
    """the painted roof colour: the most common saturated (or slate) colour in the top half of the cut-out"""
    q = (sub // 24) * 24 + 12
    keys, cnt = np.unique(q.reshape(-1, 3), axis=0, return_counts=True)
    best = keys[np.argmax(cnt)]
    return tuple(int(v) for v in best)
sprites = []    # (id, label, rgba, painting x0, y0, kind, room, painting w, h)
for bid, label, bx, room in LANDMARKS:
    r = cut(bx, True)
    if r is None: continue
    rgb, al, (px0, py0) = r
    ph, pw = al.shape
    w, h = round(pw * K), round(ph * K)
    if bid == 'euro-station':                   # the station building only: the painted tracks stay ground
        h = round(h * .78)
    img = DRAW[bid](w, h)
    if bid not in ('euro-castle-w', 'euro-castle-bf', 'euro-sagrada', 'euro-tunnel-1'): img = D5.enrich(img)
    sprites.append((bid, label, img, px0, py0, 'landmark', room, pw, ph))
houses = []
for bid, label, bx, room in objs:
    px0, py0 = bx[0], bx[1]
    al = np.ones((bx[3] - bx[1], bx[2] - bx[0]), bool)
    sub = A[py0:py0 + al.shape[0], px0:px0 + al.shape[1]][al]
    smn, smx = sub.min(1), sub.max(1)
    snowy = ((smn > 195) & (smx - smn < 30)).mean(); greenish = ((sub[:, 1] >= sub[:, 0] - 8) & (sub[:, 1] > sub[:, 2] + 30)).mean()
    warm = ((sub[:, 0] > sub[:, 1] + 12) & (sub[:, 1] >= sub[:, 2] - 5)).mean()
    if 370 < px0 < 1110 and py0 < 200 and warm < 0.3: continue
    if greenish > 0.42 or (snowy > 0.45 and px0 < 1280): continue
    ph, pw = al.shape
    top = A[py0:py0 + max(1, ph // 2), px0:px0 + pw].reshape(-1, 3)
    sat = (top.max(1) - top.min(1)) / (top.max(1) + 1)
    roofpx = top[(sat > .35) & (top[:, 0] > top[:, 2] + 30)]
    greyroof = (sat < .22).mean() > .5
    blue = ((sub[:, 2] > sub[:, 0] + 50) & (sub[:, 2] > 120)).mean()
    cx, cy = px0 + pw / 2, py0 + ph / 2
    reg = region(cx, cy)
    if reg == 'greece': kind = 'chapel' if blue > .08 else 'greek'
    elif reg == 'alps': kind = 'chalet'
    elif reg == 'venice': kind = 'palazzo'
    elif reg == 'paris': kind = 'haussmann' if len(roofpx) < .22 * len(top) else 'italian'
    elif reg == 'dutch': kind = 'dutch'
    elif reg == 'lake': kind = 'townhouse' if greyroof or len(roofpx) < 10 else 'italian'
    elif reg == 'timber': kind = 'timber'
    else: kind = 'townhouse' if greyroof and len(roofpx) < 10 else ('villa' if pw * ph > 900 else 'italian')
    if kind in ('greek', 'chapel'): rc = (238, 236, 228)
    elif kind in ('haussmann', 'townhouse') or len(roofpx) < 10: rc = roof_colour(top) if greyroof else (96, 108, 128)
    else: rc = roof_colour(roofpx)
    if kind in ('haussmann', 'townhouse', 'mansion') and max(rc) - min(rc) > 60: rc = (96, 108, 128)
    if kind not in ('greek', 'chapel', 'chalet') and (rc[1] >= rc[0] - 4 or max(rc) - min(rc) < 25 and kind not in ('haussmann', 'townhouse', 'mansion')):
        rc = (96, 108, 128) if kind in ('haussmann', 'townhouse', 'mansion') else random.Random(int(px0) * 7 + int(py0)).choice([(196, 92, 60), (184, 82, 52), (206, 110, 70), (170, 76, 56)])
    if kind == 'haussmann': rc = random.Random(int(px0) + int(py0)).choice([(92, 106, 132), (100, 114, 140), (84, 96, 122), (110, 118, 136)])
    houses.append(dict(bid=bid, px0=px0, py0=py0, pw=pw, ph=ph, kind=kind, roof=rc, area=pw * ph, reg=reg))
# one market hall (the biggest southern building), one lake-town mansion (the biggest lake-town house)
for reg, kinds in (('south', ['market', 'townhall', 'church']), ('lake', ['mansion', 'townhall']), ('paris', ['townhall']), ('timber', ['church', 'townhall']),
                   ('venice', ['church']), ('dutch', ['church'])):
    c = sorted([hh for hh in houses if hh['reg'] == reg and hh['kind'] not in ('market', 'mansion', 'townhall', 'church')], key=lambda q: -q['area'])
    for hh, kind in zip(c, kinds): hh['kind'] = kind
WALLS.update(townhall=[(230, 214, 180), (236, 222, 196)], church=[(226, 214, 190), (232, 222, 204)])
TYPECOUNT = {}; SHOPS = 0
for k, hh in enumerate(houses):
    W0, H0 = max(34, round(hh['pw'] * K)), max(34, round(hh['ph'] * K))
    # big blobs are really several houses side by side (and one behind the other): split into a grid of houses
    nr = 1
    units = []
    for r_ in range(nr):
        rh = round(H0 / nr)
        nc = 1 if hh['kind'] in ('market', 'mansion', 'townhall', 'church') else max(1, round(W0 / max(60, rh * 1.25)))
        cuts = [round(W0 * i / nc) for i in range(nc + 1)]
        for i in range(nc): units.append((cuts[i], cuts[i + 1] - cuts[i], r_ * rh, rh))
    for j, (ux, uw, uy, uh0) in enumerate(units):
        seed = k * 31 + j
        rnd = random.Random(seed)
        uw = max(34, uw - (rnd.choice([0, 2, 4]) if len(units) > 1 else 0))
        uh = max(34, uh0 - (rnd.choice([0, 0, 4, 8]) if len(units) > 1 else 0))
        if hh['kind'] == 'chalet': uh = max(40, min(uh, int(uw * .78)))
        elif hh['kind'] in ('greek', 'chapel'): uh = max(36, min(uh, int(uw * .85)))
        elif hh['kind'] not in ('palazzo', 'townhall', 'church', 'haussmann'): uh = max(34, min(uh, int(uw * 1.25)))
        wall = rnd.choice(WALLS[hh['kind']])
        roof = tuple(int(max(0, min(255, v + rnd.randint(-10, 10)))) for v in hh['roof'])
        shop = hh['reg'] in ('paris', 'lake', 'venice', 'south', 'timber', 'dutch') and rnd.random() < .3
        img = D5.house(hh['kind'], uw, uh, roof, wall, seed, shop=shop)
        SHOPS += shop
        TYPECOUNT[hh['kind']] = TYPECOUNT.get(hh['kind'], 0) + 1
        sprites.append(('%s%s' % (hh['bid'], '' if len(units) == 1 else '-%d' % j), None, img, hh['px0'] + ux / K, hh['py0'] + (uy + uh0 - hh['ph'] * K) / K, hh['kind'], None, uw / K, hh['ph']))
print('sprites', len(sprites), 'house types', TYPECOUNT, 'shop fronts', SHOPS)

# ------------------------------------------------------------------ 3. sprite sheets (shelf packing)
def pack(items, width=2048, name='euro-sheet'):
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
placed, files = pack([s for s in sprites if s[5] == 'landmark'], name='euro-landmarks')
p2, f2 = pack([s for s in sprites if s[5] != 'landmark'], name='euro-houses')
placed.update(p2); files += f2

# ------------------------------------------------------------------ 4. ground tiles
covered = np.zeros((RH, RW), bool)
for s in sprites:
    covered[int(s[4]):int(s[4] + s[8]), int(s[3]):int(s[3] + s[7]) + 1] |= True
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
tc = mode3(mode3(mode3(tc)))
# the Alpine village lies under snow in the picture: its grass becomes snowfield
ay0, ay1 = int(55 * TH / RH), int(195 * TH / RH); ax0, ax1 = int((380 + PAD) * K / T), int((1110 + PAD) * K / T)
bright = ndimage.uniform_filter(((MN > 160) & (SAT < .2)).astype(float), 15)
for ty in range(ay0, ay1):
    for tx in range(ax0, ax1):
        iy_, ix_ = min(RH - 1, int((ty + .5) * T / K)), int((tx + .5) * T / K) - PAD
        if 0 <= ix_ < RW and tc[ty, tx] in (1, 2, 3, 4) and bright[iy_, ix_] > .2: tc[ty, tx] = 8
# v5: smooth the lumpy edges: specks of one land class (under 5 tiles) take the class around them
for v in (1, 2, 3, 4, 5, 6, 7):
    lb, nb = ndimage.label(tc == v)
    if not nb: continue
    sz = ndimage.sum(np.ones_like(lb), lb, range(1, nb + 1))
    for i in np.where(sz < 5)[0]:
        m = lb == i + 1; ring = ndimage.binary_dilation(m) & ~m
        vals = tc[ring]; vals = vals[(vals != 10) & (vals != 11)]
        if len(vals): tc[m] = np.bincount(vals).argmax()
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

# v5: cobbled town squares where the painting has light paving, vineyard rows and olive groves where it has them
plz = np.zeros((TH, TW), bool)
pf = ndimage.uniform_filter(plazac.astype(float), 3)
ysT = (np.arange(TH + 1) * RH / TH).astype(int); xsT = ((np.arange(TW + 1) * (RW + 2 * PAD) / TW) - PAD).astype(int)
for ty in range(TH):
    for tx in range(TW):
        x0_, x1_ = max(0, xsT[tx]), min(RW, xsT[tx + 1])
        if x1_ <= x0_: continue
        blk = plazac[ysT[ty]:ysT[ty + 1], x0_:x1_]
        if blk.mean() > .45 and tiles_new[ty, tx] == PATH: plz[ty, tx] = True
plz = ndimage.binary_opening(plz, iterations=1)
vx0, vx1 = int((1290 + PAD) * K / T), int((1600 + PAD) * K / T); vy0, vy1 = int(430 * K / T), int(650 * K / T)
plz[vy0:vy1, vx0:vx1] |= tiles_new[vy0:vy1, vx0:vx1] == PATH          # Venice: paved campi and fondamenta
for (tx, ty, w, h) in rects_of(plz): DEC.append(['plaza', (TX0 + tx) * T, (TY0 + ty) * T, w * T, h * T])
VINES = [(430, 582, 498, 640), (790, 600, 888, 660), (1062, 580, 1150, 640), (1102, 585, 1162, 660), (1380, 288, 1448, 330), (1352, 342, 1440, 393), (1480, 367, 1608, 428)]
def ptile_box(b):
    (a, c_), (d, e) = (int((b[0] + PAD) * K) // T, int(b[1] * K) // T), (int((b[2] + PAD) * K) // T, int(b[3] * K) // T)
    return a, c_, d, e
for b in VINES:
    a, c_, d, e = ptile_box(b)
    vm = np.zeros((TH, TW), bool); vm[c_:e, a:d] = True
    vm &= (tiles_new == GRASS)
    vm = ndimage.binary_opening(vm, iterations=1)
    for (tx, ty, w, h) in rects_of(vm): DEC.append(['vineyard', (TX0 + tx) * T, (TY0 + ty) * T, w * T, h * T])

# ------------------------------------------------------------------ 4b. the painted railway, traced by hand (decoration only;
# Euroville has no train of its own, and the E2 train's M.rail / STOPS are not touched)
RAIL = [[(140, 122), (95, 132), (70, 160), (57, 220), (55, 300), (58, 360), (75, 392)],
        [(140, 122), (420, 124), (445, 140), (470, 178), (520, 190), (700, 190), (812, 182), (900, 180), (1000, 196)],
        [(820, 84), (820, 185)],
        [(372, 500), (375, 400), (392, 320), (430, 285), (500, 262), (560, 252)],
        [(350, 441), (330, 490), (360, 550), (400, 590), (425, 640), (428, 720), (432, 771)],
        [(432, 771), (500, 771), (600, 752), (700, 722), (800, 692), (845, 640), (912, 581), (1062, 546), (1212, 541), (1282, 581), (1312, 641), (1312, 721), (1285, 741)],
        [(432, 771), (600, 811), (812, 826), (962, 821), (1112, 791), (1192, 741), (1285, 741)],
        [(1000, 541), (1000, 500), (988, 440), (988, 330), (1000, 270), (1050, 255), (1200, 250), (1290, 262), (1302, 300), (1302, 440), (1290, 500), (1290, 541)]]
track = {}
def ptile(ix, iy): return int((ix + PAD) * K) // T, int(iy * K) // T
for line in RAIL:
    for (ax, ay), (bx2, by2) in zip(line, line[1:]):
        (tx0, ty0), (tx1, ty1) = ptile(ax, ay), ptile(bx2, by2)
        n = max(abs(tx1 - tx0), abs(ty1 - ty0), 1)
        horiz = abs(tx1 - tx0) >= abs(ty1 - ty0)
        prev = None
        for i in range(n + 1):
            tx = round(tx0 + (tx1 - tx0) * i / n); ty = round(ty0 + (ty1 - ty0) * i / n)
            if prev and prev[0] != tx and prev[1] != ty:          # keep the line 4-connected
                track.setdefault((tx, prev[1]), 1 if horiz else 2)
            track.setdefault((tx, ty), 1 if horiz else 2); prev = (tx, ty)
for (tx, ty), k in track.items():
    if 0 <= tx < TW and 0 <= ty < TH and tiles_new[ty, tx] in (GRASS, PATH, SAND, SNOW):
        tiles_new[ty, tx] = PATH if tiles_new[ty, tx] != SNOW else tiles_new[ty, tx]
        h = (tx - 1, ty) in track or (tx + 1, ty) in track; v = (tx, ty - 1) in track or (tx, ty + 1) in track
        DEC.append(['track', (TX0 + tx) * T, (TY0 + ty) * T, T, T, 3 if h and v else (1 if h else 2)])

# ------------------------------------------------------------------ 5. trees and palms
TREES = []
fr = ndimage.uniform_filter(tree.astype(float), 5)
for iy in range(3, RH - 3, 5):
    for ix in range(3, RW - 3, 5):
        if fr[iy, ix] > 0.62 and not covered[iy, ix] and not peaks[iy, ix]:
            jx, jy = ix + random.uniform(-1.5, 1.5), iy + random.uniform(-1.5, 1.5)
            x, y = wxy(jx, jy)
            mc = A[max(0, iy - 3):iy + 4, max(0, ix - 2):ix + 3].reshape(-1, 3).mean(0)
            sat_ = (mc.max() - mc.min()) / (mc.max() + 1)
            south = iy >= 330 or ix > 1330
            if not south: kind = 0 if (random.random() > 0.12 or iy < 200) else 1
            elif mc.max() < 82 and ix > 380: kind = 2                     # dark slim cypress
            elif sat_ < .45 and mc[1] > mc[0] and ix > 380: kind = 3        # grey-green olive
            else: kind = 3 if random.random() < (.6 if ix > 1330 else .35) else (1 if random.random() > .1 else 0)
            TREES.append([int(x), int(y), kind])

src = json.load(open('map.json'))
Wd, Hd = src['w'], src['h']
tiles = np.frombuffer(base64.b64decode(src['tiles']), dtype=np.uint8).reshape(Hd, Wd).copy()
band = np.frombuffer(base64.b64decode(src['band']), dtype=np.uint8).reshape(Hd, Wd).copy()
tiles[TY0:TY0 + TH, TX0:TX0 + TW] = tiles_new
band[TY0:TY0 + TH, TX0:TX0 + TW] = band_new
trees = [t for t in src['trees'] if not (X0 <= t[0] < X0 + TW * T and Y0 <= t[1] < Y0 + TH * T)]
for t in TREES:
    if tiles[t[1] >> 4, t[0] >> 4] in (GRASS, PATH, SAND) and ((t[0] >> 4) - TX0, (t[1] >> 4) - TY0) not in track: trees.append(t)

# ------------------------------------------------------------------ 6. objects -> BUILDINGS data
BLD = []
for bid, label, rgba, px0, py0, kind, room, pw, ph in sprites:
    fn, ax, ay, aw, ah = placed[bid]
    x0, y0 = wxy(px0, py0)
    w, h = aw, ah                                   # sheet pixels are world pixels
    x = x0 + (pw * K - w) / 2; y = y0 + ph * K - h  # stand on the bottom of the building's spot in the picture
    fh = max(10, int(h * (0.22 if kind == 'landmark' else 0.36)))
    solid = [round(w * 0.1), h - fh, round(w * 0.8), fh - 2]
    BLD.append([bid, fn, ax, ay, aw, ah, round(x), round(y), w, h, solid, room or 0])

def walk_tile(tx, ty): return tiles[ty, tx] in (GRASS, SAND, PATH)
rects = [(b[6] - 6, b[7] - 6, b[6] + b[8] + 6, b[7] + b[9] + 6) for b in BLD]   # v5: spawn and meeting spots clear of the whole picture, not just the footprint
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

FOUNTAINS = [(332, 688), (860, 437), (1167, 330), (930, 660), (232, 432), (616, 640)]
for ix, iy in FOUNTAINS:
    x, y = wxy(ix, iy); PROPS.append(['fountain', int(x) - 24, int(y) - 30, 30, 10])
TOWNS = [(60, 560, 430, 760), (100, 330, 360, 470), (430, 380, 1010, 560), (1290, 430, 1600, 650), (560, 560, 1300, 800), (380, 280, 520, 330), (1040, 250, 1280, 400)]
bx_rects = [(b[6], b[7], b[6] + b[8], b[7] + b[9]) for b in BLD]
def near_bld(x, y, pad=8): return any(a - pad <= x <= c + pad and b - pad <= y <= d + pad for a, b, c, d in bx_rects)
def in_town(ix, iy): return any(a <= ix < c and b <= iy < d for a, b, c, d in TOWNS)
nl = nb = nh = nf = 0
for ty in range(2, TH - 2):
    for tx in range(2, TW - 2):
        x, y = (TX0 + tx) * T, (TY0 + ty) * T
        ix, iy = x / K - PAD - X0 / K, (y - Y0) / K
        if not in_town(ix, iy) or (tx, ty) in track: continue
        t = tiles_new[ty, tx]; nbh = tiles_new[ty - 1:ty + 2, tx - 1:tx + 2]
        h_ = (tx * 7349 + ty * 1931) % 97
        if t == PATH and (nbh == GRASS).sum() >= 3 and h_ < 9 and not near_bld(x + 8, y + 8, 4):
            PROPS.append(['lamp', x + 3, y - 14, 2, 2]); nl += 1
        elif t == PATH and plz[ty, tx] and 9 <= h_ < 13 and not near_bld(x + 8, y + 8, 6):
            PROPS.append(['bench', x - 6, y + 2, 24, 4]); nb += 1
        elif t == GRASS and (nbh == PATH).sum() >= 3 and h_ < 14 and not near_bld(x + 8, y + 8, 2):
            PROPS.append(['hedge', x - 12, y - 2, 36, 6]); nh += 1
        elif t == GRASS and 20 <= h_ < 24 and not near_bld(x + 8, y + 8, 0):
            PROPS.append(['flowers', x, y + 2, 0, 0]); nf += 1
print('town props: lamps', nl, 'benches', nb, 'hedges', nh, 'flower beds', nf)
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
