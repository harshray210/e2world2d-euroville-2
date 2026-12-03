#!/usr/bin/env python3
"""Euroville 2 generator.
Rebuilds the Euroville half of map.json (tiles, band, trees) and writes euro-fill.js
(decals, props, buildings, folk, critters, ferry/rail geometry) for the new mega map.
The E2 island (west part of map.json) and M.rail are copied through untouched.
Run from the repo root:  python3 tools/gen_euro2.py   (needs numpy, scipy, Pillow)
Layout is described in normalised island coordinates, see P(nx, ny)."""
import json, base64, math, random
import numpy as np
from scipy import ndimage
from PIL import Image

random.seed(11)
T = 16
OCEAN, SHALLOW, LAKE, SAND, GRASS, FOREST, PATH, ROCK, SNOW = range(9)
S = 2.25                                    # sprite px -> world px (same as the old Euroville)
TX0, TY0, TW, TH = 360, 208, 448, 224       # footprint of Euroville in the world grid (unchanged)
BX0, BY0, BW, BH = 368, 214, 428, 204       # island box in tiles

src = json.load(open('map.json'))
W, H = src['w'], src['h']
tiles = np.frombuffer(base64.b64decode(src['tiles']), dtype=np.uint8).reshape(H, W).copy()
band = np.frombuffer(base64.b64decode(src['band']), dtype=np.uint8).reshape(H, W).copy()

# ---- 1. clear the old Euroville footprint to open sea -------------------------------------------
tiles[TY0:TY0 + TH, TX0:TX0 + TW] = OCEAN
band[TY0:TY0 + TH, TX0:TX0 + TW] = 0
trees = [t for t in src['trees'] if not (TX0 * T <= t[0] < (TX0 + TW) * T and TY0 * T <= t[1] < (TY0 + TH) * T)]
removed_trees = len(src['trees']) - len(trees)

def P(nx, ny):
    """normalised island coords -> world pixels"""
    return int((BX0 + nx * BW) * T), int((BY0 + ny * BH) * T)

def tile_of(nx, ny):
    return int(BX0 + nx * BW), int(BY0 + ny * BH)

yy, xx = np.mgrid[0:H, 0:W].astype(float)
nx_ = (xx - BX0) / BW
ny_ = (yy - BY0) / BH

def noise(seed, f1=1.0):
    r = random.Random(seed)
    a = [(r.uniform(2, 9) * f1, r.uniform(2, 9) * f1, r.uniform(0, 6.3), r.uniform(0, 6.3)) for _ in range(6)]
    def f(x, y):
        return sum(math.sin(x * p + c) * math.sin(y * q + d) for p, q, c, d in a) / len(a)
    return f
n1 = noise(3)
NZ = np.vectorize(n1)(nx_, ny_)

# ---- 2. island mask (rounded rectangle, wobbly coast) -------------------------------------------
u = np.abs((nx_ - 0.5) / 0.5)
v = np.abs((ny_ - 0.5) / 0.5)
d = (u ** 5 + v ** 4.2) ** (1 / 4.5)
land = (d + NZ * 0.05) < 0.98
# carve a bay in the south-east for the lighthouse islet to sit offshore
bay = ((xx - (BX0 + 0.985 * BW)) ** 2 / 38 ** 2 + (yy - (BY0 + 1.0 * BH)) ** 2 / 26 ** 2) < 1
land &= ~bay
land &= (xx >= TX0 + 8) & (xx < TX0 + TW - 8) & (yy >= TY0 + 6) & (yy < TY0 + TH - 6)
# keep the biggest piece only
lab, nlab = ndimage.label(land)
sizes = ndimage.sum(land, lab, range(1, nlab + 1))
land = lab == (1 + int(np.argmax(sizes)))
# lighthouse islet
LHX, LHY = BX0 + int(0.972 * BW) + 6, BY0 + int(0.968 * BH)
isl = ((xx - LHX) ** 2 + (yy - LHY) ** 2) < 9.5 ** 2 + NZ * 14
isl &= (xx < TX0 + TW - 6) & (yy < TY0 + TH - 5)
land |= isl

dist_ocean = ndimage.distance_transform_edt(land)         # tiles from the sea
dist_land = ndimage.distance_transform_edt(~land)

t = np.full((H, W), OCEAN, dtype=np.uint8)
t[land] = GRASS
t[(~land) & (dist_land <= 2.2)] = SHALLOW
reg = np.zeros((H, W), bool); reg[TY0:TY0 + TH, TX0:TX0 + TW] = True

# ---- 3. mountains along the top edge ------------------------------------------------------------
top_h = 0.10 + 0.026 * np.vectorize(noise(5))(nx_, ny_ * 0 + 1.3)
mount = land & (ny_ < top_h) & (nx_ > 0.20) & (dist_ocean > 1.5)
mount |= land & (ny_ < 0.06) & (nx_ > 0.19)
mount &= land
t[mount] = ROCK
# band: tall at the north, stepping down to the south foot (cliffs are drawn where the south neighbour is lower)
south_edge = np.zeros(W, int)
for x in range(TX0, TX0 + TW):
    col = np.where(mount[:, x])[0]
    south_edge[x] = col.max() if len(col) else 0
mb = np.zeros((H, W), np.uint8)
for x in range(TX0, TX0 + TW):
    for y in np.where(mount[:, x])[0]:
        mb[y, x] = max(1, min(5, 5 - (south_edge[x] - y) // 3))
band[mount] = mb[mount]
snow = mount & (mb >= 3)
t[snow] = SNOW
t[mount & ~snow] = ROCK
# the very edge of the sea beach stays rock-free
t[mount & (dist_ocean <= 1.5)] = SAND

def ell(cx, cy, rx, ry, wob=0.0, seed=1):
    f = noise(seed)
    w = np.vectorize(f)(nx_, ny_)
    return (((nx_ - cx) / rx) ** 2 + ((ny_ - cy) / ry) ** 2 + wob * w) < 1

# ---- 4. lakes ------------------------------------------------------------------------------------
big_lake = ell(0.47, 0.525, 0.25, 0.085, 0.35, 21) & land
big_lake |= ell(0.30, 0.52, 0.07, 0.05, 0.3, 22) & land
small_lake = ell(0.575, 0.125, 0.03, 0.03, 0.3, 23) & land            # pine-forest lake
frozen = ell(0.52, 0.27, 0.03, 0.03, 0.3, 24) & land                # frozen lake at the foot of the Alps
isl_lake = [ell(cx, cy, 0.018, 0.022, 0.2, 40 + i) for i, (cx, cy) in enumerate([(0.60, 0.50), (0.645, 0.545), (0.56, 0.55)])]
for m in isl_lake: big_lake &= ~m
for m in (big_lake, small_lake, frozen):
    t[m] = LAKE
# snowy rim round the frozen lake
rim = (ndimage.binary_dilation(frozen, iterations=3)) & ~frozen & land
t[rim & (t != ROCK)] = SNOW
band[rim] = np.maximum(band[rim], 1)

# ---- 5. forest and sand ---------------------------------------------------------------------------
pine = ell(0.40, 0.25, 0.13, 0.11, 0.5, 31) & land & (t == GRASS)
t[pine] = FOREST
clearings = {'castle_w': (0.38, 0.37), 'castle_e': (0.47, 0.30)}
for nm, (cx, cy) in clearings.items():
    c = ell(cx, cy, 0.03, 0.06, 0.2, 32) & (t == FOREST)
    t[c] = GRASS
# beaches: the whole south coast (and the west harbour strip)
south_sand = land & (dist_ocean <= 5.5) & (ny_ > 0.70) & (t == GRASS)
west_sand = land & (dist_ocean <= 3.5) & (nx_ < 0.06) & (ny_ > 0.40) & (ny_ < 0.85) & (t == GRASS)
isle_sand = isl & (dist_ocean <= 4) & (t == GRASS)
t[south_sand | west_sand | isle_sand] = SAND
t[ndimage.binary_dilation(big_lake, iterations=1) & (t == GRASS) & ~big_lake] = SAND   # lake shore
# the lighthouse islet is a rocky sand-and-stone islet
t[isl & (t == GRASS)] = ROCK
t[isl & (dist_ocean <= 3.5) & (t == ROCK)] = SAND
band[isl & (t == ROCK)] = 1

# ---- 6. canals (NW polder canals + Venice) -------------------------------------------------------
canals = []           # list of (tx0,ty0,tx1,ty1) rectangles, 2 tiles wide
bridges = []          # (px,py,w,h) world-px rects that stay walkable
def canal_h(ny, nx0, nx1, wd=2):
    x0, y = tile_of(nx0, ny); x1, _ = tile_of(nx1, ny); canals.append((x0, y, x1, y + wd - 1))
def canal_v(nx, ny0, ny1, wd=2):
    x, y0 = tile_of(nx, ny0); _, y1 = tile_of(nx, ny1); canals.append((x, y0, x + wd - 1, y1))
# NW polder: a grid of canals between rows of tulip fields (below the station)
for ny in (0.13, 0.20, 0.27, 0.335):
    canal_h(ny, 0.015, 0.235)
for nx in (0.05, 0.12, 0.19):
    canal_v(nx, 0.13, 0.335)
# Paris: the Seine runs east to west and meets the western sea
canal_h(0.735, 0.0, 0.31)
# flower town river winding south to the lake
canal_v(0.145, 0.37, 0.50)
# Venice (east): three canals out to the sea and cross channels
for ny in (0.43, 0.50, 0.57):
    canal_h(ny, 0.835, 0.999)
for nx in (0.845, 0.905, 0.965):
    canal_v(nx, 0.43, 0.57)
# rivers: forest river, north-east waterfall river
def river(pts, wd=2):
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        x0, y0 = ax * BW + BX0, ay * BH + BY0; x1, y1 = bx * BW + BX0, by * BH + BY0
        n = int(max(abs(x1 - x0), abs(y1 - y0)))
        for i in range(n + 1):
            s_ = i / n; x = int(x0 + (x1 - x0) * s_); y = int(y0 + (y1 - y0) * s_)
            canals.append((x, y, x + wd - 1, y + wd - 1))
river([(0.30, 0.19), (0.34, 0.24), (0.31, 0.29), (0.36, 0.33), (0.40, 0.31), (0.46, 0.35)], 1)
river([(0.755, 0.04), (0.77, 0.12), (0.76, 0.20), (0.79, 0.28), (0.78, 0.38), (0.80, 0.43)], 2)
waterline_rects = list(canals)
for x0, y0, x1, y1 in canals:
    sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
    m = land[sl] & (t[sl] != ROCK) & (t[sl] != SNOW)
    t[sl][m] = LAKE
# canals reach the sea at the coast: also open the shore end
for y in range(TY0, TY0 + TH):
    for x in range(TX0, TX0 + TW):
        pass

# ---- 7. paths: winding dirt roads between the hubs -----------------------------------------------
HUB = {
    'station': (0.085, 0.085), 'tulips': (0.14, 0.20), 'canalside': (0.10, 0.30), 'flower': (0.10, 0.44),
    'harbour': (0.035, 0.50), 'waterfront': (0.33, 0.405), 'castle_w': (0.38, 0.37), 'forest_w': (0.36, 0.24),
    'castle_e': (0.47, 0.30), 'alps': (0.335, 0.115), 'observatory': (0.70, 0.17), 'greek': (0.885, 0.13),
    'greekvil': (0.925, 0.26), 'square': (0.63, 0.41), 'venice': (0.885, 0.50), 'paris': (0.12, 0.80),
    'lavender': (0.34, 0.69), 'rome': (0.40, 0.84), 'barcelona': (0.29, 0.80), 'pisa': (0.80, 0.76),
    'vineyards': (0.88, 0.66), 'wheat': (0.90, 0.84), 'tunnel': (0.46, 0.105), 'east_road': (0.77, 0.28),
    'lake_w': (0.20, 0.52), 'lake_s': (0.46, 0.65), 'lake_e': (0.73, 0.55), 'italy': (0.62, 0.83),
    'chalets2': (0.53, 0.11), 'eiffel': (0.12, 0.65)
}
ROADS = [('station', 'tulips'), ('tulips', 'canalside'), ('canalside', 'flower'), ('flower', 'harbour'),
         ('flower', 'lake_w'), ('lake_w', 'waterfront'), ('waterfront', 'castle_w'), ('castle_w', 'forest_w'),
         ('forest_w', 'alps'), ('alps', 'tunnel'), ('tunnel', 'chalets2'), ('chalets2', 'observatory'),
         ('forest_w', 'castle_e'), ('castle_e', 'square'), ('square', 'observatory'), ('observatory', 'east_road'),
         ('east_road', 'greek'), ('greek', 'greekvil'), ('greekvil', 'venice'), ('east_road', 'square'),
         ('square', 'venice'), ('square', 'lake_e'), ('lake_e', 'pisa'), ('pisa', 'vineyards'), ('venice', 'vineyards'),
         ('vineyards', 'wheat'), ('pisa', 'wheat'), ('flower', 'eiffel'), ('eiffel', 'paris'),
         ('lake_w', 'paris'), ('paris', 'barcelona'), ('barcelona', 'rome'), ('barcelona', 'lavender'),
         ('lavender', 'lake_s'), ('lake_s', 'rome'), ('rome', 'italy'), ('italy', 'pisa'), ('lake_e', 'lake_s'),
         ('lake_w', 'lake_s'), ('harbour', 'paris'), ('station', 'alps'), ('tulips', 'waterfront')]
pathmask = np.zeros((H, W), bool)
def draw_road(a, b, wd=1):
    ax, ay = HUB[a]; bx, by = HUB[b]
    x0, y0 = ax * BW + BX0, ay * BH + BY0; x1, y1 = bx * BW + BX0, by * BH + BY0
    n = int(max(abs(x1 - x0), abs(y1 - y0)))
    ph = random.uniform(0, 6)
    L = math.hypot(x1 - x0, y1 - y0) or 1
    ox, oy = -(y1 - y0) / L, (x1 - x0) / L
    for i in range(n + 1):
        s = i / n
        off = math.sin(s * math.pi * 3 + ph) * 3.0 * math.sin(s * math.pi)
        x = x0 + (x1 - x0) * s + ox * off; y = y0 + (y1 - y0) * s + oy * off
        pathmask[int(y) - wd + 1:int(y) + wd + 1, int(x) - wd + 1:int(x) + wd + 1] = True
for a, b in ROADS:
    draw_road(a, b)
ok = land & (t != LAKE) & (t != ROCK) & (t != SNOW) & (t != OCEAN) & (t != SHALLOW)
t[pathmask & ok & (t != SAND)] = PATH
t[pathmask & ok & (t == SAND)] = PATH
# roads through the forest become clearings, handled by PATH

# ---- 8. write the tile arrays back and mark bridges ----------------------------------------------
tiles[reg] = t[reg]
band_new = band.copy()
tiles_out = tiles

def is_land_px(px, py):
    return tiles_out[int(py) >> 4, int(px) >> 4] in (SAND, GRASS, FOREST, PATH)

# bridges: where a road crosses a canal or river the crossing tiles become plank ground
wl = np.zeros((H, W), bool)
for x0, y0, x1, y1 in waterline_rects:
    wl[y0:y1 + 1, x0:x1 + 1] = True
wl &= (tiles_out == LAKE) & reg
cross = wl & pathmask & ~(big_lake | small_lake | frozen)
for yy_, xx_ in zip(*np.where(ndimage.binary_dilation(cross, iterations=1) & wl)):
    tiles_out[yy_, xx_] = PATH
bridge_decals = []
labc, nc = ndimage.label(ndimage.binary_dilation(cross, iterations=1))
for i in range(1, nc + 1):
    ys, xs = np.where(labc == i)
    bridge_decals.append(['dock', int(xs.min() * T), int(ys.min() * T), int((xs.max() - xs.min() + 1) * T), int((ys.max() - ys.min() + 1) * T)])
print('bridges', len(bridge_decals))
# ---- 9. connectivity guard: every region hub must be reachable on foot ---------------------------
walk = np.isin(tiles_out, (SAND, GRASS, FOREST, PATH))
lab2, _ = ndimage.label(walk, structure=np.ones((3, 3)))
def hub_tile(nm):
    nx, ny = HUB[nm]; return tile_of(nx, ny)
main = lab2[hub_tile('rome')[1], hub_tile('rome')[0]]
unreach = [h for h in HUB if lab2[hub_tile(h)[1], hub_tile(h)[0]] != main]
print('hubs not on the main landmass:', unreach)

# ---- 10. trees -----------------------------------------------------------------------------------
Z = {}   # landmark ground points (px), filled below
def near_any(px, py, pts, r):
    return any((px - a) ** 2 + (py - b) ** 2 < r * r for a, b in pts)
new_trees = []
rng = random.Random(5)
for ty in range(TY0, TY0 + TH):
    for tx in range(TX0, TX0 + TW):
        c = tiles_out[ty, tx]
        nxx = (tx - BX0) / BW; nyy = (ty - BY0) / BH
        p = 0.0; kind = 1
        if c == FOREST:
            p = 0.55; kind = 0
        elif c == GRASS:
            p = 0.012; kind = rng.choice((0, 1, 1))
            # cypress / pine lines along the south-east and Rome olive groves
            if 0.50 < nxx < 0.62 and 0.70 < nyy < 0.80: p = 0.13; kind = 1     # olive groves
            if 0.66 < nxx < 0.80 and 0.74 < nyy < 0.86: p = 0.05; kind = 0     # Pisa cypresses
            if 0.04 < nxx < 0.17 and 0.40 < nyy < 0.56: p = 0.07; kind = 1     # flower-town round trees
            if 0.0 < nyy < 0.4 and nxx > 0.55: p = 0.03; kind = 0
        elif c == SAND and nyy > 0.7:
            p = 0.0
        if p and rng.random() < p:
            new_trees.append([tx * T + rng.randrange(4, 12), ty * T + rng.randrange(6, 15), kind])

trees += new_trees

# =================================================================================================
# 11. places: landmarks, towns, shops, fields, harbour, beach
# =================================================================================================
SPR = {   # code-drawn sprites (see euro-sprites.js): name -> (w, h) in world px
    'cottage': (38, 40), 'cottage2': (38, 40), 'blossom': (34, 42), 'blossom2': (34, 42), 'greekhouse': (46, 40), 'greekdome': (46, 52),
    'ruin': (96, 52), 'column': (14, 46), 'haussmann': (104, 86), 'gate': (150, 86), 'halftimber': (84, 84), 'tallship': (150, 140),
    'mansion': (140, 92), 'theatre': (120, 100), 'church': (64, 100), 'market': (112, 68), 'tower': (36, 110), 'townhouse': (50, 74),
    'townhouse2': (50, 74), 'palazzo': (70, 80), 'olive': (24, 26), 'chalet2': (62, 56), 'windmill2': (80, 128), 'arch': (90, 60)}
def size_of(key):
    if key.startswith('gen:'):
        return SPR[key[4:]]
    w, h = Image.open(key).size
    return int(round(w / S)), int(round(h / S))

BLD, DECALS, PROPS, VEH, SPOTS_HINT = [], [], [], [], []
occ = []                     # occupied rectangles (x0, y0, x1, y1)
Zpt = {}
walkable_kinds = (SAND, GRASS, PATH, FOREST)
bid = [0]
def land_ok(px, py):
    return tiles_out[int(py) >> 4, int(px) >> 4] in walkable_kinds
def overlap(r):
    return any(r[0] < o[2] and r[2] > o[0] and r[1] < o[3] and r[3] > o[1] for o in occ)
def building(key, x, y, name=None, frac=0.7, bh=18, force=False, solid=True):
    """x,y = ground point at the middle of the facade. returns True if placed"""
    w, h = size_of(key)
    foot = (x - w * 0.34, y - 10, x + w * 0.34, y)
    rect = (x - w / 2 + 4, y - 20, x + w / 2 - 4, y + 4)
    if not force:
        if not all(land_ok(a, b) for a in (foot[0], x, foot[2]) for b in (foot[1], foot[3])): return None
        if overlap(rect): return None
    occ.append(rect)
    bid[0] += 1
    i = name or ('e2-%s-%d' % (key.split('.')[0].replace('gen:', '').replace('euro-', ''), bid[0]))
    BLD.append([i, key, int(x), int(y), w, h, frac if solid else 0, bh])
    return i
def dec(t, x, y, w, h, k=None):
    DECALS.append([t, int(x), int(y), int(w), int(h)] + ([k] if k else []))
def prop(n, x, y, sw=0, sh=0, fr=None):
    PROPS.append([n, int(x), int(y), sw, sh] + ([fr] if fr is not None else []))
def walkable_prop(n, x, y, *a):
    if land_ok(x, y): prop(n, x, y, *a)
def street(cx, cy, half, kinds, rows=(-36, 66), cobble=True, gap=6, frac=0.7):
    out = []
    if cobble: dec('cobble', cx - half, cy - 26, 2 * half, 40)
    for dy in rows:
        x = cx - half
        while x < cx + half:
            key = random.choice(kinds)
            w, h = size_of(key)
            r = building(key, x + w / 2, cy + dy + random.randint(-4, 4), frac=frac)
            if r: out.append(r)
            x += w + gap
    return out
def plaza(cx, cy, w, h, fountain=True):
    dec('plaza', cx - w / 2, cy - h / 2, w, h)
    if fountain: prop('fountain', cx - 20, cy - 8, 40, 16)
def rect_free(nx0, ny0, nx1, ny1, maxn=None):
    pass

pxy = lambda nx, ny: P(nx, ny)
HOUSES_EU = ['euro-house-terrace.webp', 'euro-house-brick.webp', 'euro-house-paris.webp']
# ---------- shops: each is ('file', look, line) ----------
SHOPS = {}
def shop(key, x, y, look, line):
    i = building(key, x, y, force=True, frac=0.68, bh=20)
    if i: SHOPS[i] = (x, y, look, line)

# ---------- 11a. NW: station, tulips, canals, windmills ----------
sx, sy = pxy(0.085, 0.085); sy += 30
Zpt['station'] = (sx, sy)
building('euro-station.webp', sx, sy, name='euro-station', force=True, frac=0.0)
BLD[-1][6] = 0; BLD[-1][7] = 28
BLD[-1][6] = 0.38
plaza(sx, sy + 70, 300, 100, fountain=False)
dec('cobble', sx - 150, sy + 6, 300, 30)
for dx in (-110, -60, 60, 110): prop('flowers', sx + dx, sy + 90)
# tulip cells between the canals
cx_edges = [0.015, 0.05, 0.12, 0.19, 0.235]
cy_edges = [0.13, 0.20, 0.27, 0.335]
kk = 0
for i in range(len(cx_edges) - 1):
    for j in range(len(cy_edges) - 1):
        x0, y0 = pxy(cx_edges[i], cy_edges[j]); x1, y1 = pxy(cx_edges[i + 1], cy_edges[j + 1])
        kk += 1
        dec('tulips', x0 + 36, y0 + 36, (x1 - x0) - 72, (y1 - y0) - 72, (kk % 3) + 1)
        occ.append((x0, y0, x1, y1))
for nx_, ny_ in ((0.245, 0.17), (0.245, 0.30)):
    x, y = pxy(nx_, ny_)
    building('euro-barn.webp', x, y, force=True, frac=0.7)
for nx_, ny_ in ((0.035, 0.375), (0.12, 0.385)):
    x, y = pxy(nx_, ny_); i = building('euro-windmill.webp', x, y, force=True, frac=0.4)
Zpt['dutch'] = pxy(0.08, 0.37)
for nx_ in (0.07, 0.10, 0.155, 0.185):
    building('gen:cottage', *pxy(nx_, 0.395), force=True, frac=0.7)
Zpt['tulips'] = pxy(0.13, 0.235)

# ---------- 11b. alps: chalets, viaduct, tunnel ----------
ax, ay = pxy(0.335, 0.125)
Zpt['alpine_village'] = (ax, ay); Zpt['alps'] = (ax, ay - 40)
dec('plaza', ax - 150, ay + 6, 300, 90)
for k, (dx, dy) in enumerate([(-250, -10), (-170, 40), (-90, -14), (-10, 30), (80, -10), (170, 40), (250, -14), (-200, 110), (-60, 114), (110, 116), (230, 120)]):
    building('euro-chalet.webp', ax + dx, ay + dy, name='euro-chalet-%d' % k, force=True, frac=0.0)
    BLD[-1][6] = 0.6; BLD[-1][7] = 20
building('euro-viaduct.webp', ax + 20, ay + 190, name='euro-viaduct-1', force=True, frac=0.0)
shop('euro-shop-chocolate.webp', ax - 330, ay + 190, 'the chocolate shop', 'Chocolat. Snow on the roof, cocoa in the doorway.')
shop('euro-shop-ski.webp', ax + 330, ay + 190, 'the ski shop', 'Ski Hire. The window is mostly skis, honestly.')
tx_, ty_ = pxy(0.46, 0.11); Zpt['tunnel'] = (tx_, ty_)
building('euro-tunnel.webp', tx_, ty_, name='euro-tunnel-1', force=True, frac=0.0); BLD[-1][6] = 0.0
cx2, cy2 = pxy(0.53, 0.125)
for k, (dx, dy) in enumerate([(-100, 0), (0, 30), (100, -10), (-40, 100), (70, 105)]):
    building('euro-chalet.webp', cx2 + dx, cy2 + dy, name='euro-chalet-b%d' % k, force=True, frac=0.0); BLD[-1][6] = 0.6; BLD[-1][7] = 20
shop('euro-shop-fondue.webp', cx2 + 10, cy2 + 190, 'the fondue chalet', 'String lights, melted cheese, and a very happy cowbell.')
# observatory hill
ox, oy = pxy(0.70, 0.17); Zpt['observatory'] = (ox, oy)
dec('plaza', ox - 90, oy - 4, 180, 70)
building('euro-observatory.webp', ox, oy, name='euro-observatory', force=True, frac=0.6, bh=24)
# castles
cwx, cwy = pxy(0.38, 0.375); Zpt['castle_w'] = (cwx, cwy)
building('euro-castle-west.webp', cwx, cwy, name='euro-castle-w', force=True, frac=0.0); BLD[-1][6] = 0.0
cex, cey = pxy(0.47, 0.305); Zpt['castle_e'] = (cex, cey); Zpt['black_forest'] = (cex, cey)
building('euro-castle-swan.webp', cex, cey, name='euro-castle-bf', force=True, frac=0.0); BLD[-1][6] = 0.0
# grand houses at the start of the east town (r0c2 bottom)
gx, gy = pxy(0.62, 0.28)
street(gx, gy, 220, ['euro-house-brick.webp', 'euro-house-timber.webp', 'euro-house-timber2.webp', 'gen:halftimber'])

# ---------- 11c. Greece (NE) ----------
gkx, gky = pxy(0.885, 0.125); Zpt['greek'] = (gkx, gky)
dec('plaza', gkx - 170, gky + 6, 340, 120)
building('euro-greek.webp', gkx, gky, name='euro-temple', force=True, frac=0.0); BLD[-1][6] = 0.0
building('gen:ruin', gkx - 190, gky + 40, force=True, frac=0.0)
for dx in (150, 180): building('gen:column', gkx + dx, gky + 30, force=True, frac=0.5, bh=6)
rx_, ry_ = pxy(0.80, 0.10); dec('cobble', rx_ - 60, ry_ - 50, 120, 100)
vx0, vy0 = pxy(0.925, 0.26); Zpt['greekvil'] = (vx0, vy0)
dec('cobble', vx0 - 200, vy0 - 12, 400, 34)
for rowdy in (-30, 60, 130):
    x = vx0 - 200
    while x < vx0 + 200:
        key = random.choice(['gen:greekhouse', 'gen:greekhouse', 'gen:greekdome', 'euro-whitehouse.webp'])
        w, h = size_of(key)
        building(key, x + w / 2, vy0 + rowdy + random.randint(-3, 3), frac=0.7)
        x += w + 8
shop('euro-shop-taverna.webp', vx0 - 60, vy0 + 215, 'the taverna', 'White walls, a blue door, and the smell of the sea in the grill.')
shop('euro-shop-souvenir.webp', vx0 + 200, vy0 + 220, 'the souvenir shop', 'Plates, postcards, and a little blue-eye charm for luck.')

# ---------- 11d. west harbour, flower town, Paris ----------
def coast_x(ny):
    ty = int(BY0 + ny * BH)
    for x in range(TX0, TX0 + TW):
        if tiles_out[ty, x] in (SAND, GRASS, PATH): return x * T
    return BX0 * T
hy = {k: int(BY0 + v * BH) * T for k, v in (('a', 0.405), ('b', 0.455), ('f', 0.505), ('c', 0.585), ('d', 0.635))}
for k in ('a', 'b', 'c', 'd'):
    cxp = coast_x(0.405 if k == 'a' else 0.455 if k == 'b' else 0.585 if k == 'c' else 0.635)
    dec('dock', cxp - 220, hy[k], 240, 16)
fx = coast_x(0.505)
FER = dict(pier=[fx - 232, hy['f'], 248, 36])
FER['walk'] = [FER['pier'][0] - 6, FER['pier'][1] - 5, 260, 46]
FER['sign'] = [FER['pier'][0] + 218, FER['pier'][1] - 22]
FER['stand'] = [FER['pier'][0] + 212, FER['pier'][1] + 18]
FER['moor'] = [FER['pier'][0] + 20, FER['pier'][1] + 18]
dec('dock', *FER['pier'])
hbx, hby = fx, hy['f']
Zpt['harbour'] = (fx - 100, hy['f'] + 60); Zpt['ferry'] = tuple(FER['stand'])
# tall ship + moored boats (vehicles are kind sailboat, boardable)
shipx = coast_x(0.43) - 330; shipy = hy['b'] + 150
building('gen:tallship', shipx, shipy, name='e2-tallship', force=True, frac=0.0); BLD[-1][6] = 0
VEH_SAIL = [('Sailboat Harbour 1', fx - 260, hy['c'] - 40), ('Sailboat Harbour 2', fx - 260, hy['a'] - 60), ('Sailboat Harbour 3', fx - 300, hy['d'] + 50), ('Sailboat Harbour 4', fx - 260, hy['b'] + 54)]
for n, x, y in VEH_SAIL: VEH.append([n, 'sailboat', '#c9a26a', '#f4ead2', int(x), int(y)])
# harbour houses & fish shop behind the docks
hx0 = coast_x(0.43) + 80
street(hx0 + 150, hy['b'] + 10 + 110, 200, ['gen:cottage', 'gen:cottage2'], rows=(-30, 50))

# flower town: plaza + fountain, church north, cottages in gardens, blossom trees
fx0, fy0 = pxy(0.105, 0.445); Zpt['flower_town'] = (fx0, fy0)
plaza(fx0, fy0, 240, 190)
building('gen:church', fx0, fy0 - 140, name='euro-church-flower', force=True, frac=0.6)
for ring in range(2):
    for a in range(0, 360, 24 if ring == 0 else 18):
        rad = (150 if ring == 0 else 215) + random.randint(-10, 10)
        x = fx0 + math.cos(math.radians(a)) * rad * 1.5; y = fy0 + 20 + math.sin(math.radians(a)) * rad * 0.8
        k = random.choice(['gen:cottage', 'gen:cottage2', 'gen:blossom', 'gen:blossom2', 'gen:blossom'])
        i = building(k, x, y, frac=0.6 if 'cottage' in k else 0.2, bh=10)
        if i is not None and 'cottage' in k: prop('flowers', x + 24, y - 2)
for k in range(24):
    building(random.choice(['gen:blossom', 'gen:blossom2']), fx0 + random.randint(-420, 420), fy0 + random.randint(-170, 220), frac=0.2, bh=8)
# Paris
ex, ey = pxy(0.115, 0.715); Zpt['eiffel'] = (ex, ey)
building('euro-eiffel.webp', ex, ey, name='euro-eiffel', force=True, frac=0.7)
dec('plaza', ex - 150, ey + 4, 300, 60); plaza(ex, ey + 4, 0, 0, False)
px0, py0 = pxy(0.13, 0.80); Zpt['paris'] = (px0, py0)
plaza(px0 + 300, py0 + 40, 340, 220)
building('gen:theatre', px0 + 560, py0 - 40, name='euro-theatre', force=True, frac=0.6, bh=22)
street(px0 - 30, py0 - 20, 200, ['gen:haussmann'], rows=(-30, 80), frac=0.7)
street(px0 + 300, py0 + 190, 330, ['gen:haussmann', 'euro-house-paris.webp'], rows=(0,), cobble=True)
shop('euro-shop-librairie.webp', px0 - 160, py0 + 250, 'the bookshop', 'Librairie shelves, floor to ceiling. The stairs creak on purpose.')
shop('euro-shop-cafe-paris.webp', px0 + 90, py0 + 270, 'Café Lumière', 'A table on the terrace. Someone is already arguing about the weather.')
shop('euro-shop-boulangerie.webp', px0 + 330, py0 + 275, 'the boulangerie', 'Warm bread, a striped awning, and a very serious baker.')
shop('euro-shop-boutique.webp', px0 + 580, py0 + 265, 'the boutique', 'Atelier in the window. The mannequins have better coats than you.')
shop('euro-shop-crepe.webp', px0 + 800, py0 + 250, 'the crêpe stand', 'Butter, sugar, maybe Nutella. The line is the point.')

# ---------- 11e. Barcelona, lavender, Rome ----------
bx_, by_ = pxy(0.285, 0.785); Zpt['barcelona'] = (bx_, by_)
building('euro-sagrada.webp', bx_, by_, name='euro-sagrada', force=True, frac=0.7, bh=24)
plaza(bx_ + 10, by_ + 24, 280, 110, False)
street(bx_ + 10, by_ + 150, 230, ['euro-house-spain.webp', 'euro-house-med.webp'], rows=(-8, 78))
shop('euro-shop-tapas.webp', bx_ - 130, by_ + 330, 'the tapas bar', 'Ham in the window, tiles on the wall, a stool if you are lucky.')
shop('euro-shop-mercado.webp', bx_ + 170, by_ + 320, 'the fruit market', 'Mercado crates, oranges piled like a still life.')
lx0, ly0 = pxy(0.345, 0.685); Zpt['provence'] = (lx0, ly0)
for (a, b, c, d, t_) in ((-170, -20, 380, 190, 'lavender'), (-120, 150, 320, 160, 'lavender'), (260, 140, 300, 160, 'vineyard'), (330, -30, 300, 150, 'vineyard')):
    dec(t_, lx0 + a, ly0 + b, c, d); occ.append((lx0 + a, ly0 + b, lx0 + a + c, ly0 + b + d))
building('euro-villa.webp', lx0 + 110, ly0 + 330, name='euro-provence-villa', force=True, frac=0.0); BLD[-1][6] = 0.6; BLD[-1][7] = 24
shop('euro-shop-lavender.webp', lx0 - 150, ly0 + 330, 'the lavender shop', 'Lavande soap, bundles, and a field that goes on forever.')
rx0, ry0 = pxy(0.405, 0.845); Zpt['rome'] = (rx0, ry0)
dec('plaza', rx0 - 300, ry0 - 20, 760, 200); dec('cobble', rx0 - 300, ry0 + 60, 760, 44)
building('euro-colosseum.webp', rx0 - 130, ry0, name='euro-colosseum', force=True, frac=0.0); BLD[-1][6] = 0.0
building('euro-pantheon.webp', rx0 + 210, ry0 + 10, name='euro-pantheon', force=True, frac=0.0); BLD[-1][6] = 0.0
prop('fountain', rx0 + 30, ry0 + 120, 40, 16)
shop('euro-shop-pizzeria.webp', rx0 - 250, ry0 + 280, 'Pizzeria Roma', 'The oven is older than the waiter, and twice as proud.')
shop('euro-shop-gelateria.webp', rx0 + 40, ry0 + 290, 'the gelateria', 'A row of colours. The pistachio is not messing around.')
shop('euro-shop-trattoria.webp', rx0 + 340, ry0 + 285, 'Trattoria Nonna', 'Vines on the wall, sauce in the air, a table if you ask nicely.')
building('euro-house-timber.webp', rx0 + 500, ry0 + 100, force=True, frac=0.7)
building('gen:palazzo', rx0 - 420, ry0 + 100, force=True, frac=0.7)
for k in range(6): dec('vineyard' if k % 2 else 'farmland', *pxy(0.50 + 0.03 * (k % 3), 0.70 + 0.045 * (k // 3)), 140, 120)

# ---------- 11f. centre: lake town, castle cottages, park & square ----------
# north shore of the lake: first LAKE tile from the north in each column
def lake_top(px):
    tx = int(px) >> 4
    col = np.where(tiles_out[TY0:TY0 + TH, tx] == LAKE)[0]
    return None if not len(col) else (TY0 + int(col.min())) * T
wf_n = 0
for row, off in ((0, -26), (1, -130)):
    x = pxy(0.245, 0)[0]
    while x < pxy(0.60, 0)[0]:
        key = random.choice(['gen:townhouse', 'gen:townhouse2', 'euro-house-terrace.webp', 'gen:townhouse'])
        w, h = size_of(key); lt = lake_top(x + w / 2)
        if lt and building(key, x + w / 2, lt + off, frac=0.7): wf_n += 1
        x += w + 4
mx = pxy(0.42, 0)[0]; mt = lake_top(mx)
Zpt['geneva'] = pxy(0.46, 0.52)
Zpt['waterfront'] = (mx, mt - 200)
building('gen:mansion', mx, mt - 18, name='euro-mansion', force=True, frac=0.7, bh=20)
plaza(mx, mt - 250, 260, 150)
for dx in (-90, 90): prop('bench', mx + dx, mt - 232, 26, 6)
# west shore row
x_, y_ = pxy(0.205, 0.45)
street(x_ - 10, y_, 150, ['gen:townhouse', 'euro-house-terrace.webp'], rows=(-10, 80), cobble=False)
# cottages along the path near the castle
for k in range(6): building(random.choice(['gen:cottage', 'gen:cottage2']), *pxy(0.30 + 0.017 * k, 0.405 - 0.04), frac=0.7)
# lake islets east: cottages
for (cx, cy) in ((0.60, 0.50), (0.645, 0.545), (0.56, 0.55)):
    x, y = pxy(cx, cy); building('gen:cottage', x, y + 4, force=True, frac=0.7)
# sailboats on the lake
for k, (cx, cy) in enumerate([(0.30, 0.52), (0.36, 0.50), (0.42, 0.55), (0.52, 0.51), (0.68, 0.52), (0.64, 0.50)]):
    x, y = pxy(cx, cy)
    if tiles_out[int(y) >> 4, int(x) >> 4] == LAKE: VEH.append(['Sailboat Lake %d' % (k + 1), 'sailboat', '#c9a26a', '#f4ead2', x, y])
# east square: triumphal gate, half-timbered houses, market hall, park + tower
sqx, sqy = pxy(0.635, 0.375); Zpt['square'] = (sqx, sqy); Zpt['berlin'] = (sqx, sqy)
building('gen:gate', sqx, sqy, name='euro-gate', force=True, frac=0.0); BLD[-1][6] = 0
plaza(sqx, sqy + 130, 420, 190)
for k, dx in enumerate((-250, 0, 250)): building('gen:halftimber', sqx + dx, sqy + 300, force=True, frac=0.7)
building('gen:market', sqx + 250, sqy + 150, force=True, frac=0.6)
for dx, dy in ((-300, 130), (-310, 230)): building('euro-house-med.webp', sqx + dx, sqy + dy, force=True, frac=0.7)
pkx, pky = pxy(0.705, 0.47); Zpt['park'] = (pkx, pky)
building('gen:tower', pkx, pky, name='euro-park-tower', force=True, frac=0.6, bh=14)
for a in range(0, 360, 30):
    x = pkx + math.cos(math.radians(a)) * 150; y = pky + 40 + math.sin(math.radians(a)) * 90
    if land_ok(x, y): prop('hedge', x, y)
for dx in (-90, 90): prop('bench', pkx + dx, pky + 60, 26, 6)

# ---------- 11g. Venice ----------
vx, vy = pxy(0.895, 0.50); Zpt['venice'] = (vx, vy)
dec('plaza', vx - 90, vy - 40, 200, 100)
building('euro-campanile.webp', vx - 20, vy - 30, name='euro-campanile', force=True, frac=0.55, bh=22)
building('gen:church', vx + 70, vy - 10, name='euro-church-venice', force=True, frac=0.6)
for ny in (0.395, 0.465, 0.535, 0.595):
    for nx in (0.855, 0.885, 0.915, 0.945, 0.975):
        x, y = pxy(nx, ny)
        if ny == 0.465 and nx in (0.885, 0.915): continue
        building(random.choice(['euro-house-venice.webp', 'euro-house-venice2.webp', 'euro-house-venice3.webp', 'gen:palazzo']), x, y, frac=0.7)
shop('euro-shop-masks.webp', vx - 190, vy + 330, 'the mask shop', 'Maschere. A gold one stares back at you.')
shop('euro-shop-glass.webp', vx + 70, vy + 340, 'the glass shop', 'Vetro. Vases like trapped water and light.')
for nx_, ny_ in ((0.80, 0.36), (0.82, 0.38), (0.86, 0.36)): dec('vineyard', *pxy(nx_, ny_), 170, 110)
for a, b in ((0.86, 0.64), (0.90, 0.67), (0.93, 0.64)): dec('vineyard', *pxy(a, b), 170, 120)
building('euro-venice.webp', *pxy(0.845, 0.60), force=True, frac=0.0); BLD[-1][6] = 0.7; BLD[-1][7] = 24

# ---------- 11h. Italy town, Pisa, wheat, lighthouse isle ----------
ix, iy = pxy(0.62, 0.84); Zpt['italy'] = (ix, iy); Zpt['tuscany'] = (ix, iy)
plaza(ix, iy, 300, 170)
building('gen:church', ix, iy - 110, name='euro-church-italy', force=True, frac=0.6)
street(ix, iy + 150, 250, ['euro-house-med.webp', 'gen:palazzo', 'euro-house-spain.webp'], rows=(-6, 80))
shop('euro-shop-winery.webp', ix - 140, iy + 340, 'the enoteca', 'Barrels, a chalk menu, and a very patient cat.')
dec('vineyard', ix - 420, iy - 130, 260, 200); dec('wheat', ix + 260, iy - 140, 300, 200)
psx, psy_ = pxy(0.80, 0.745); Zpt['pisa'] = (psx, psy_)
building('euro-pisa.webp', psx, psy_, name='euro-pisa', force=True, frac=0.55, bh=20)
plaza(psx, psy_ + 10, 240, 90, False)
for k, (nx, ny) in enumerate([(0.86, 0.80), (0.92, 0.77), (0.89, 0.86), (0.95, 0.84)]):
    x, y = pxy(nx, ny); dec('wheat', x, y, 300, 190); building('euro-barn.webp', x - 40, y - 10, force=True, frac=0.7)
for nx, ny in ((0.69, 0.71), (0.70, 0.78)): dec('wheat', *pxy(nx, ny), 270, 170)
lhx, lhy = LHX * T, LHY * T + 10
Zpt['lighthouse'] = (lhx, lhy)
building('euro-lighthouse.webp', lhx, lhy, name='euro-lighthouse', force=True, frac=0.55, bh=22)
Zpt['beaches'] = pxy(0.55, 0.955)


# ---------- 11h2. fill: scattered cottages, villas and farmsteads between the towns ----------
def scatter(nx0, ny0, nx1, ny1, kinds, n, frac=0.7, tries=400):
    placed = 0
    for _ in range(tries):
        if placed >= n: break
        x, y = pxy(random.uniform(nx0, nx1), random.uniform(ny0, ny1))
        k = random.choice(kinds)
        w, h = size_of(k)
        pts = [(x + a, y + b) for a in (-w * .34, 0, w * .34) for b in (-10, 0)]
        if any(tiles_out[int(b) >> 4, int(a) >> 4] not in (GRASS, SAND) for a, b in pts): continue
        if building(k, x, y, frac=frac): placed += 1; walkable_prop('flowers', x + w * .4, y + 2) if random.random() < .3 else None
    return placed
COT = ['gen:cottage', 'gen:cottage2', 'euro-house-med.webp', 'euro-house-spain.webp']
scatter(0.22, 0.62, 0.70, 0.71, COT, 34)                      # south shore of the lake
scatter(0.66, 0.38, 0.84, 0.62, ['euro-house-med.webp', 'gen:palazzo', 'gen:townhouse', 'euro-house-terrace.webp'], 40)   # east centre
scatter(0.55, 0.21, 0.74, 0.35, ['euro-house-brick.webp', 'euro-house-timber.webp', 'gen:halftimber', 'euro-house-timber2.webp', 'gen:townhouse2'], 26)   # grand houses
scatter(0.72, 0.30, 0.86, 0.40, ['euro-barn.webp', 'gen:cottage'], 6)
scatter(0.02, 0.60, 0.11, 0.72, ['gen:cottage', 'gen:cottage2', 'gen:blossom'], 14)
scatter(0.10, 0.86, 0.26, 0.92, ['gen:cottage', 'gen:cottage2'], 8)
scatter(0.70, 0.62, 0.99, 0.72, ['euro-house-med.webp', 'gen:cottage'], 12)
scatter(0.45, 0.20, 0.56, 0.34, ['gen:cottage', 'gen:cottage2'], 3)
scatter(0.04, 0.52, 0.10, 0.60, ['gen:cottage', 'gen:blossom2', 'gen:blossom'], 10)
scatter(0.88, 0.07, 0.98, 0.22, ['gen:greekhouse', 'gen:greekdome'], 8)
scatter(0.78, 0.55, 0.84, 0.64, ['gen:palazzo'], 5)
scatter(0.30, 0.20, 0.40, 0.33, ['gen:cottage2'], 3)
for nx, ny in ((0.76, 0.22), (0.80, 0.18), (0.78, 0.34), (0.74, 0.27)): dec('vineyard', *pxy(nx, ny), 150, 100)
for k in range(70):          # olive groves (round trees) in the north-east
    x, y = pxy(random.uniform(0.72, 0.90), random.uniform(0.17, 0.36))
    if tiles_out[int(y) >> 4, int(x) >> 4] == GRASS: trees.append([int(x), int(y), 1])

# ---------- 11i. beach props along the whole south coast ----------
for nx in np.arange(0.06, 0.88, 0.016):
    ty = None
    for y in range(TY0 + TH - 8, TY0, -1):
        if tiles_out[y, int(BX0 + nx * BW)] == SAND: ty = y; break
    if ty is None: continue
    x = (BX0 + nx * BW) * T; y = (ty - 3) * T
    r = random.random()
    if r < 0.35: walkable_prop('palm', x, y)
    elif r < 0.60: walkable_prop('umbrella', x, y, 4, 3, int(random.random() * 2)); walkable_prop('towel', x + 16, y + 10, 0, 0, int(random.random() * 2))
    elif r < 0.68: walkable_prop('bench', x, y + 14, 26, 6)
    elif r < 0.75: prop('flowers', x, y - 40) if land_ok(x, y - 40) else None
for nx, ny in ((0.04, 0.70), (0.045, 0.86), (0.06, 0.80), (0.07, 0.92)): walkable_prop('palm', *pxy(nx, ny))

# ---------- 11j. cypress/pine lines along roads in the south & east (as map trees) ----------
for a, b in (('rome', 'italy'), ('italy', 'pisa'), ('pisa', 'wheat'), ('lake_e', 'pisa'), ('barcelona', 'rome')):
    ax0, ay0 = HUB[a]; bx0, by0 = HUB[b]
    for i in range(0, 40):
        s_ = i / 40; x = (BX0 + (ax0 + (bx0 - ax0) * s_) * BW) * T; y = (BY0 + (ay0 + (by0 - ay0) * s_) * BH) * T + 20
        if land_ok(x, y) and i % 2 == 0: trees.append([int(x), int(y), 0])

# ---------- 12. remove trees under anything; folk, critters ----------
def under_something(tx, ty):
    for o in occ:
        if o[0] - 14 < tx < o[2] + 14 and o[1] - 70 < ty < o[3] + 10: return True
    for d in DECALS:
        if d[0] != 'dock' and d[1] - 10 < tx < d[1] + d[3] + 10 and d[2] - 6 < ty < d[2] + d[4] + 12: return True
    return False
trees = [t_ for t_ in trees if not (TX0 * T <= t_[0] < (TX0 + TW) * T and TY0 * T <= t_[1] < (TY0 + TH) * T) or not under_something(t_[0], t_[1])]

FOLK_SRC = json.load(open('tools/folk-src.json'))
homes = [Zpt['paris'], Zpt['paris'], Zpt['flower_town'], Zpt['flower_town'], Zpt['dutch'], Zpt['dutch'], Zpt['barcelona'], Zpt['barcelona'],
         Zpt['rome'], Zpt['rome'], Zpt['venice'], Zpt['venice'], Zpt['waterfront'], Zpt['alps'], Zpt['alpine_village'], Zpt['provence'],
         Zpt['castle_e'], Zpt['greekvil'], Zpt['lighthouse'], Zpt['beaches'], Zpt['italy'], Zpt['square'], Zpt['observatory'], Zpt['pisa'], Zpt['harbour'], Zpt['italy']]
folk = []
for i, f in enumerate(FOLK_SRC):
    hx, hy_ = homes[i % len(homes)]
    f = dict(f); f['home'] = [int(hx + 60 + (i % 3) * 22), int(hy_ + 90 + (i % 2) * 20)]; f['street'] = [f['home'][0] + 70, f['home'][1] + 24]
    folk.append(f)
critters = []
CR_SRC = json.load(open('tools/critters-src.json'))
farm = [pxy(0.20, 0.30), pxy(0.27, 0.25), pxy(0.88, 0.80), pxy(0.92, 0.84), pxy(0.70, 0.74), pxy(0.62, 0.74), pxy(0.86, 0.38), pxy(0.60, 0.66)]
for i, c in enumerate(CR_SRC):
    fx_, fy_ = farm[i % len(farm)]
    c = dict(c); c['home'] = [int(fx_ + 30 + (i % 4) * 28), int(fy_ + 100 + (i % 3) * 22)]
    critters.append(c)

# ---------- 13. ferry route over open water + decorative rail ----------
wp = [(5060, 1705), (5420, 2100), (5520, 3100), (5480, 4200), (FER['moor'][0] - 260, FER['moor'][1] - 150), (FER['moor'][0] - 90, FER['moor'][1]), tuple(FER['moor'])]
def water_px(x, y):
    return tiles_out[int(y) >> 4, int(x) >> 4] in (OCEAN, SHALLOW, LAKE) if int(x) >> 4 >= TX0 else True
bad = [w_ for w_ in wp if not water_px(*w_)]
print('ferry waypoints not on water:', bad, 'moor', FER['moor'])
rail_n = [(0.085, 0.14), (0.045, 0.26), (0.04, 0.42), (0.045, 0.60), (0.07, 0.74), (0.13, 0.90), (0.28, 0.925), (0.45, 0.93), (0.62, 0.925),
          (0.78, 0.89), (0.90, 0.80), (0.965, 0.62), (0.975, 0.35), (0.93, 0.19), (0.80, 0.115), (0.62, 0.115), (0.46, 0.115), (0.30, 0.11), (0.19, 0.095), (0.085, 0.14)]
for i, (a, b) in enumerate(rail_n): Zpt['rail%d' % i] = pxy(a, b)
LOOP = ['rail%d' % i for i in range(len(rail_n))]

# ---------- 14. write everything ----------
tiles[reg] = t[reg] if False else tiles[reg]
src_out = dict(w=W, h=H, tiles=base64.b64encode(tiles_out.tobytes()).decode(), band=base64.b64encode(band.tobytes()).decode(),
               trees=trees, rail=src['rail'])
json.dump(src_out, open('map.json', 'w'), separators=(',', ':'))
fill = dict(bld=BLD, decals=DECALS + bridge_decals, props=PROPS, vehicles=VEH, shops={k: list(v) for k, v in SHOPS.items()}, folk=folk, critters=critters,
            Z={k: list(v) for k, v in Zpt.items()}, loop=LOOP, ferry=FER, ferryPath=[list(p) for p in wp],
            walk=[FER['walk']], sprites=SPR)
open('euro-fill.js', 'w').write('window.E2EuroFill = ' + json.dumps(fill, separators=(',', ':')) + ';\n')
print('buildings', len(BLD), 'decals', len(DECALS) + len(bridge_decals), 'props', len(PROPS), 'trees (euro)', sum(1 for t_ in trees if t_[0] >= TX0 * T and t_[1] >= TY0 * T), 'removed old trees', removed_trees)
