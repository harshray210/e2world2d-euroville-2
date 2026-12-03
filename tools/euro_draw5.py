"""Euroville 2 v5: richer pixel-art houses (storeys, roof shapes, balconies, shutters, flower boxes, shops,
textures, side shading, gardens at the foot) and extra detail passes for the landmarks.
Uses the canvas helpers of euro_draw (v4); every function returns an RGBA array of exactly the requested size."""
import math, random
import numpy as np
from euro_draw import Cv, tone, hexc, OUT
import euro_draw as D4

def _hash(x, y, s=0):
    return ((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) & 1023

FLOWERS = [(232, 70, 96), (250, 210, 70), (246, 246, 250), (200, 110, 220), (250, 140, 60), (226, 60, 60)]

class H:
    """a house canvas with the drawing origin one pixel in (room for the outline)"""
    def __init__(s, w, h, seed):
        s.c = Cv(w, h); s.W, s.H = w - 2, h - 2; s.r = random.Random(seed); s.seed = seed
    def P(s, x, y, w, h, col): s.c.P(1 + x, 1 + y, w, h, col)
    def px(s, x, y, col): s.c.P(1 + x, 1 + y, 1, 1, col)
    def poly(s, pts, col): return s.c.poly([(1 + x, 1 + y) for x, y in pts], col)
    def region(s, x, y, w, h):
        Y, X = s.c.grid(); return (X >= 1 + x) & (X < 1 + x + w) & (Y >= 1 + y) & (Y < 1 + y + h)

    # ---------------------------------------------------------------- textures
    def tex_tiles(s, m, col, row=4, brick=6):
        """terracotta / clay tiles: dark row lines, staggered joints, a light lip on every tile, lighter near the ridge"""
        Y, X = s.c.grid(); D, L = tone(col, -.28), tone(col, .2)
        ys = Y[m]; y0 = ys.min() if len(ys) else 0; y1 = ys.max() if len(ys) else 1
        s.c.mask(m, col)
        s.c.mask(m & ((Y - y0) < (y1 - y0) * .3), tone(col, .08))
        s.c.mask(m & (((Y - y0) % row) == row - 1), D)
        s.c.mask(m & (((Y - y0) % row) == 0) & (((X + ((Y - y0) // row % 2) * (brick // 2)) % brick) == 1), L)
        s.c.mask(m & (((X + ((Y - y0) // row % 2) * (brick // 2)) % brick) == 0) & (((Y - y0) % row) != row - 1), tone(col, -.15))
    def tex_slate(s, m, col):
        Y, X = s.c.grid(); D, L = tone(col, -.25), tone(col, .18)
        s.c.mask(m, col)
        s.c.mask(m & ((Y % 3) == 2), D)
        s.c.mask(m & ((Y % 3) == 0) & (((X + (Y // 3 % 2) * 2) % 4) == 0), L)
    def tex_zinc(s, m, col):
        Y, X = s.c.grid(); s.c.mask(m, col)
        s.c.mask(m & ((X % 4) == 0), tone(col, -.2)); s.c.mask(m & ((X % 4) == 1), tone(col, .15))
    def tex_snow(s, m):
        Y, X = s.c.grid(); s.c.mask(m, (246, 249, 253))
        s.c.mask(m & (((X * 7 + Y * 13) % 23) == 0), (206, 222, 242)); s.c.mask(m & ((Y % 6) == 5) & ((X // 3) % 4 != 0), (222, 234, 248))
    def tex_wall(s, m, col, style):
        Y, X = s.c.grid(); D = tone(col, -.1)
        s.c.mask(m, col)
        if style == 'brick':
            s.c.mask(m & ((Y % 4) == 3), tone(col, -.22)); s.c.mask(m & ((((X + (Y // 4 % 2) * 4) % 8) == 0)), tone(col, -.18))
            s.c.mask(m & ((Y % 4) == 0) & ((X * 5 + Y) % 11 == 0), tone(col, .12))
        elif style == 'stone':
            s.c.mask(m & ((Y % 5) == 4), tone(col, -.16)); s.c.mask(m & ((((X + (Y // 5 % 2) * 5) % 10) == 0)), tone(col, -.14))
            s.c.mask(m & ((Y % 5) == 0) & (((X + (Y // 5 % 2) * 5) % 10) < 3), tone(col, .1))
        elif style == 'plank':
            s.c.mask(m & ((X % 5) == 0), tone(col, -.25)); s.c.mask(m & ((X % 5) == 1), tone(col, .1))
            s.c.mask(m & (((X // 5 * 7 + Y) % 17) == 0), tone(col, -.18))
        else:                                                              # stucco: soft mottling
            h = (X * 31 + Y * 17 + (X * Y) % 7) % 29
            s.c.mask(m & (h == 0), D); s.c.mask(m & (h == 7), tone(col, .08))

    # ---------------------------------------------------------------- parts
    def window(s, x, y, w, h, frame, style='rect', shut=None, box=None, iron=False, glass=(70, 112, 158)):
        P = s.P
        if style == 'arch':
            P(x - 1, y, w + 2, h + 1, frame); P(x, y + 1, w, h - 1, glass)
            P(x, y, w, 1, frame); P(x + 1, y + 1, w - 2, 1, glass) if w > 3 else None
            s.px(x, y + 1, frame); s.px(x + w - 1, y + 1, frame)
            P(x + 1, y + 2, max(1, w // 2 - 1), 1, (156, 200, 232))
        else:
            P(x - 1, y - 1, w + 2, h + 2, frame); P(x, y, w, h, glass)
            P(x, y, w, 1, (40, 64, 96)); P(x, y + 1, max(1, w // 2), 1, (170, 214, 240)); s.px(x, y + 2, (140, 190, 228))
        if w >= 5: P(x + w // 2, y + 1, 1, h - 1, frame)
        if h >= 8: P(x, y + h // 2, w, 1, frame)
        P(x - 2, y + h, w + 4, 1, tone(frame, -.25))                       # sill
        if shut:
            for sx in (x - 3, x + w + 1):
                P(sx, y - 1, 2, h + 1, shut)
                for yy in range(y, y + h, 2): P(sx, yy, 2, 1, tone(shut, -.25))
        if box:
            P(x - 1, y + h + 1, w + 2, 2, (120, 70, 44))
            for i in range(w + 2): s.px(x - 1 + i, y + h + (i % 2), box if (i + s.seed) % 3 else (70, 150, 60))
        if iron:
            P(x - 2, y + h - 3, w + 4, 1, (34, 34, 44)); P(x - 2, y + h + 1, w + 4, 1, (34, 34, 44))
            for bx in range(x - 2, x + w + 2, 2): P(bx, y + h - 2, 1, 3, (34, 34, 44))
    def door(s, x, y, w, h, col, frame, arch=True, steps=True):
        P = s.P
        P(x - 1, y - 1, w + 2, h + 1, frame); P(x, y, w, h, col)
        if arch and w >= 5:
            P(x - 2, y - 3, w + 4, 2, frame); P(x, y - 1, w, 1, (240, 200, 110)); s.px(x - 1, y - 2, tone(frame, .2))
        P(x + 1, y + 2, w - 2, h - 4, tone(col, -.18)) if w > 4 and h > 6 else None
        P(x + w // 2, y, 1, h, tone(col, -.35)); s.px(x + w // 2 - 2, y + h // 2, (242, 193, 46))
        if steps: P(x - 2, y + h, w + 4, 1, (176, 170, 160))
    def awning(s, x, y, w, col):
        P = s.P
        for i in range(5):
            P(x - (i // 2), y + i, w + (i // 2) * 2, 1, col)
            for sx in range(x - (i // 2), x + w + (i // 2), 6): P(sx, y + i, 3, 1, (250, 246, 236))
        for sx in range(x - 2, x + w + 2, 3): s.px(sx, y + 5, tone(col, -.3))
    def lamp(s, x, y0):
        P = s.P; P(x, y0 - 13, 1, 13, (40, 40, 52)); P(x - 1, y0 - 1, 3, 1, (40, 40, 52)); P(x - 1, y0 - 16, 3, 3, (255, 226, 120)); P(x - 1, y0 - 17, 3, 1, (40, 40, 52))
    def bush(s, x, y, w, h, flowers=None):
        Y, X = s.c.grid(); cx, cy = 1 + x + w / 2, 1 + y + h / 2
        m = ((X + .5 - cx) / (w / 2)) ** 2 + ((Y + .5 - cy) / (h / 2)) ** 2 <= 1
        s.c.mask(m, (52, 128, 52)); s.c.mask(m & (Y + .5 < cy - h * .1) & (X + .5 < cx + w * .1), (84, 164, 66))
        s.c.mask(m & (Y + .5 > cy + h * .25), (36, 98, 46))
        if flowers: s.c.mask(m & (((X * 5 + Y * 3) % 7) == 0) & (Y + .5 < cy + h * .2), flowers)

def _storeys(wallH, fh): return max(1, int(round(wallH / fh)))

def house(kind, w, h, roof, wall, seed, shop=False, body=False):
    if kind in ('townhall', 'church', 'mansion') and w > 60 and not body:
        return grand(kind, w, h, roof, wall, seed)
    s = H(w, h, seed); r = s.r; P = s.P; W, Hh = s.W, s.H
    roof = tuple(roof); wall = tuple(wall)
    sd = 0 if kind in ('greek', 'chapel') else max(3, min(10, W // 11))     # the visible right side (3/4 view)
    Wf = W - sd
    foot = 3                                                             # ground strip with plants
    base = Hh - foot
    # proportions
    frac = {'greek': .7, 'chapel': .62, 'haussmann': .6, 'palazzo': .62, 'mansion': .56, 'market': .55, 'townhall': .55, 'church': .5,
            'chalet': .5, 'dutch': .55, 'timber': .52, 'townhouse': .56, 'italian': .55, 'villa': .52}.get(kind, .54)
    wallH = max(16, int(base * frac + r.uniform(-.03, .03) * base))
    rH = base - wallH
    wy = rH                                                              # top of the wall
    # wall palette / texture
    wstyle = {'dutch': 'brick', 'chalet': 'plank', 'palazzo': 'stucco', 'timber': 'stucco'}.get(kind, 'stucco')
    if kind == 'townhouse' and r.random() < .3: wstyle = 'brick'; wall = r.choice([(176, 96, 70), (160, 84, 64), (190, 120, 90)])
    if kind == 'italian' and r.random() < .15: wstyle = 'stone'
    front = s.region(0, wy, Wf, wallH); side = s.region(Wf, wy - (0 if sd == 0 else 0), sd, wallH)
    s.tex_wall(front, wall, wstyle)
    if sd: s.tex_wall(side, tone(wall, -.22), wstyle)
    # rusticated base / plinth, stone quoins, cornice and string courses
    trim = tone(wall, .35) if kind not in ('chalet', 'dutch') else (226, 220, 206)
    if kind in ('palazzo', 'mansion', 'townhall', 'haussmann') and wallH > 30:
        s.tex_wall(s.region(0, base - 12, Wf, 12), tone(wall, -.08), 'stone')
        for y in range(wy + 2, base, 4): P(0, y, 3, 3, trim); P(Wf - 3, y, 3, 3, trim); P(0, y + 2, 2, 1, tone(trim, -.2))
    if kind == 'chalet': s.tex_wall(s.region(0, base - 8, W, 8), (150, 146, 140), 'stone')
    if kind == 'timber':
        bm = (92, 58, 38); Y, X = s.c.grid(); cell = 12
        s.c.mask(front & ((((X - 1) % cell) < 2) | (((Y - 1 - wy) % 9) < 2)), bm)
        s.c.mask(front & (np.abs(((X - 1) % cell) - ((Y - 1 - wy) % cell)) < 1), bm)
    P(0, base - 2, W, 2, tone(wall, -.3))                                # plinth
    fh = {'haussmann': 17, 'palazzo': 18, 'mansion': 18, 'townhall': 19, 'greek': 18, 'chalet': 19}.get(kind, 18)
    n = _storeys(wallH - 4, fh); fh = (wallH - 4) / n
    if kind not in ('greek', 'chapel', 'chalet'):
        P(0, wy, W, 3, trim); P(0, wy + 3, W, 1, tone(wall, -.35))           # cornice with a shadow under it
        for x in range(1, Wf, 3): s.px(x, wy + 2, tone(trim, -.2))            # dentils
        for k in range(1, n): P(0, int(wy + 4 + k * fh) - 1, Wf, 1, tone(trim, -.05))
    # ---- windows, storey by storey
    shutc = r.choice({'italian': [(70, 120, 70), (60, 104, 120), (170, 110, 60), (90, 130, 80)], 'villa': [(70, 120, 70), (80, 120, 150)],
                      'palazzo': [(60, 110, 90), (110, 70, 50), None], 'dutch': [(40, 110, 70), (230, 230, 220)], 'chalet': [(150, 60, 50), (60, 110, 70)],
                      'greek': [(40, 96, 196), (50, 120, 200)], 'timber': [(40, 90, 60), None], 'townhouse': [None, (70, 100, 130)]}.get(kind, [None]))
    frame = (236, 232, 220) if kind not in ('chalet', 'timber') else (110, 70, 44)
    if kind == 'dutch': frame = (240, 240, 236)
    style = 'arch' if kind in ('palazzo', 'townhall', 'church', 'mansion') or (kind == 'italian' and r.random() < .35) else 'rect'
    ww = max(5, min(9, int(Wf / 10))); 
    whh = max(6, min(int(fh - 7), int(ww * 1.7)))
    gap = max(ww + 6, int(ww * (r.choice([2.0, 2.3, 2.6]) if kind not in ('haussmann', 'greek', 'chapel') else (1.8 if kind == 'haussmann' else 3.2))))
    ncol = max(1, (Wf - 6) // gap); x0 = (Wf - (ncol * gap - (gap - ww))) // 2
    cols = [x0 + i * gap for i in range(ncol)]
    dw = 8 if Wf < 60 else 10; dh = min(int(fh) - 2, 15)
    dcx = cols[ncol // 2] + ww // 2 if ncol else Wf // 2
    if kind not in ('market', 'church', 'townhall', 'mansion') and ncol > 2 and r.random() < .5: dcx = cols[r.choice([0, ncol - 1])] + ww // 2
    box = r.choice(FLOWERS) if kind in ('italian', 'villa', 'chalet', 'dutch', 'timber', 'palazzo', 'greek') and r.random() < .75 else None
    shop = shop and kind in ('italian', 'townhouse', 'haussmann', 'palazzo', 'dutch', 'timber') and Wf >= 40
    for k in range(n):
        ry = int(wy + 4 + (n - 1 - k) * fh + (fh - whh) / 2) - (1 if k == 0 else 0)
        ground = k == 0
        for cx in cols:
            if ground and (abs(cx + ww // 2 - dcx) < dw // 2 + ww // 2 + 1 or shop): continue
            iron = kind == 'haussmann' and (k == 1 or k == n - 1) and k > 0
            sty = 'arch' if (style == 'arch' and (k == 0 or kind == 'palazzo')) else style
            s.window(cx, ry, ww, whh, frame, sty, shut=shutc if Wf > 26 else None, box=box if (k > 0 or n == 1) and r.random() < .8 else None, iron=iron)
        if kind == 'haussmann' and k > 0 and (k == 1 or k == n - 1):      # continuous wrought-iron balcony
            by = ry + whh
            P(2, by - 3, Wf - 4, 1, (34, 34, 44)); P(2, by + 1, Wf - 4, 1, (34, 34, 44)); P(2, by + 2, Wf - 4, 1, tone(wall, -.3))
            for bx in range(2, Wf - 2, 2): P(bx, by - 2, 1, 3, (34, 34, 44))
        if kind == 'palazzo' and k == 1 and r.random() < .6:                # a stone balcony with balusters
            bx0 = cols[ncol // 2] - 4; bw = ww + 8; by = ry + whh
            P(bx0, by - 2, bw, 1, trim); P(bx0, by + 1, bw, 2, tone(trim, -.15))
            for bx in range(bx0, bx0 + bw, 2): P(bx, by - 1, 1, 2, trim)
    if kind == 'chalet':                                                   # full-width wooden balcony
        by = int(wy + 4 + fh * (n - 1)) + whh + 6 if n > 1 else wy + 3 + whh + 3
        by = min(by, base - dh - 3)
        P(0, by, W, 2, (110, 66, 38)); P(0, by - 5, W, 1, (126, 78, 44))
        for x in range(1, W, 3): P(x, by - 4, 1, 4, (126, 78, 44))
        for x in range(1, W - 1): s.px(x, by - 6, r.choice(FLOWERS) if (x + seed) % 2 else (70, 150, 60))
    # ---- ground floor: shop front or door
    if shop:
        sw = Wf - 8; sx = 4; top = base - dh - 4
        P(sx, top, sw, dh + 2, (70, 48, 36)); P(sx + 1, top + 2, sw - 2, dh - 2, (110, 150, 180))
        for x in range(sx + 1, sx + sw - 1, 7): P(x, top + 2, 1, dh - 2, (70, 48, 36))
        for x in range(sx + 3, sx + sw - 3, 4): s.px(x, top + dh - 2, r.choice(FLOWERS))     # goods in the window
        s.door(sx + sw // 2 - 3, base - dh + 1, 7, dh - 1, (90, 56, 34), (60, 40, 30), arch=False)
        ac = r.choice([(200, 56, 50), (40, 120, 80), (40, 90, 170), (220, 150, 40), (150, 60, 120)])
        s.awning(sx, top - 6, sw, ac)
        sy = top - 12
        if sy > wy + 4:
            P(sx + sw // 4, sy, sw // 2, 5, (60, 44, 32)); P(sx + sw // 4 + 1, sy + 1, sw // 2 - 2, 3, (232, 210, 150))
            for x in range(sx + sw // 4 + 3, sx + sw // 4 + sw // 2 - 3, 2): s.px(x, sy + 2, (80, 50, 30))
    elif kind == 'market':
        for x in range(3, Wf - 10, 12):
            P(x, base - dh - 2, 9, dh, (70, 46, 34)); P(x + 1, base - dh - 4, 7, 2, tone(wall, -.2)); s.px(x + 4, base - dh - 4, wall)
        s.awning(2, wy + 5, Wf - 4, (200, 56, 50))
    else:
        dcol = {'greek': (40, 96, 196), 'chapel': (40, 96, 196), 'haussmann': (40, 60, 90), 'palazzo': (100, 56, 40), 'dutch': (40, 100, 70),
                'chalet': (120, 70, 40)}.get(kind, r.choice([(138, 90, 52), (120, 60, 50), (60, 100, 80), (60, 80, 120)]))
        s.door(dcx - dw // 2, base - dh, dw, dh, dcol, (60, 44, 34) if kind not in ('greek', 'chapel') else (220, 220, 214), arch=kind != 'chalet')
        if kind in ('haussmann', 'townhouse', 'italian', 'palazzo', 'mansion', 'townhall') and r.random() < .55 and Wf > 34:
            s.lamp(dcx + dw // 2 + 4 if dcx < Wf - 14 else dcx - dw // 2 - 5, base)
    # ---- roof
    rtop = 0
    rD = tone(roof, -.3)
    if kind in ('haussmann', 'townhall') or (kind == 'mansion' and r.random() < .5):
        # mansard: steep zinc/slate slope with dormers, a flat crest on top
        crest = max(2, rH // 4)
        m = np.zeros_like(front)
        m |= s.poly([(0, rH), (3, crest), (Wf - 3, crest), (Wf, rH)], roof)
        s.tex_slate(m, roof)
        crestm = s.region(3, rtop, Wf - 6, crest); s.tex_zinc(crestm, tone(roof, -.1))
        P(3, rtop, Wf - 6, 1, (34, 34, 44))
        for x in range(5, Wf - 6, 3): s.px(x, rtop - 0, (34, 34, 44))
        if sd: s.tex_slate(s.poly([(Wf, rH), (Wf - 3, crest), (W - 2, crest + 2), (W, rH)], tone(roof, -.2)), tone(roof, -.2))
        if rH >= 12:
            for cx in cols:
                dwh = min(rH - crest - 2, 10); dy = rH - dwh - 1
                if dwh < 6: break
                P(cx - 1, dy, ww + 2, dwh, (236, 232, 222)); P(cx, dy + 2, ww, dwh - 3, (70, 112, 158)); P(cx, dy + 2, ww, 1, (40, 60, 90))
                P(cx - 2, dy - 1, ww + 4, 2, (236, 232, 222)); s.px(cx + ww // 2, dy - 2, (236, 232, 222))
        for x in (r.randint(4, max(5, Wf // 3)), r.randint(Wf // 2, max(Wf // 2 + 1, Wf - 10))):  # chimney stacks with pots
            P(x, rtop, 7, crest + 2, (176, 104, 82)); P(x, rtop, 7, 1, (206, 140, 116))
            for px_ in range(x + 1, x + 6, 2): P(px_, rtop - 0, 1, 2, (210, 120, 90))
    elif kind in ('greek', 'chapel'):
        P(0, rH - 3, W, 3, tone(wall, .4)); P(0, rH - 1, W, 1, tone(wall, -.2))
        if kind == 'chapel' or r.random() < .25:
            rr = max(5, min(Wf // 4, rH + 4))
            Y, X = s.c.grid(); cx = 1 + Wf / 2; cy = 1 + rH
            m = (((X + .5 - cx) / rr) ** 2 + ((Y + .5 - cy) / rr) ** 2 <= 1) & (Y < cy)
            s.c.mask(m, (40, 96, 196)); s.c.mask(m & (X + .5 < cx - rr * .3), (78, 140, 226)); s.c.mask(m & (X + .5 > cx + rr * .5), (30, 70, 150))
            P(int(Wf / 2), max(0, rH - rr - 5), 1, 5, (240, 220, 120)); P(int(Wf / 2) - 1, max(0, rH - rr - 4), 3, 1, (240, 220, 120))
        if r.random() < .5:                                               # bougainvillea over the wall
            bx = r.choice([0, Wf - 12]); s.bush(bx, wy - 2, 12, 9, (220, 60, 150))
    elif kind in ('chalet', 'dutch', 'timber', 'church') or (kind in ('italian', 'villa', 'townhouse') and r.random() < .35 and Wf < 110):
        # front-facing gable; the long roof slope runs back on the right
        apex = Wf / 2
        if kind == 'dutch' and r.random() < .6:                          # stepped gable in brick
            steps = 4; sw_ = Wf / (2 * steps + 1)
            for i in range(steps + 1):
                yy = rH - (i + 1) * rH / (steps + 1)
                P(int(i * sw_), int(yy), int(Wf - 2 * i * sw_), int(rH - yy) + 1, wall)
                P(int(i * sw_), int(yy), int(Wf - 2 * i * sw_), 1, (236, 232, 222))
            s.tex_wall(s.region(0, 0, Wf, rH) & (s.c.a[..., 3] > 0), wall, 'brick')
            if sd: s.tex_tiles(s.poly([(apex, 2), (apex + sd, 2), (W, rH), (Wf, rH)], tone(roof, -.15)) & ~s.region(0, 0, Wf, rH), tone(roof, -.15))
            s.window(int(apex) - 3, int(rH * .45), 6, 7, frame)
        else:
            if sd: s.tex_tiles(s.poly([(apex, 0), (apex + sd + 2, 0), (W, rH), (Wf, rH)], tone(roof, -.15)), tone(roof, -.15))
            outer = s.poly([(-1, rH + 1), (apex, -1), (Wf + 1, rH + 1)], roof)
            thick = max(3, rH // 5)
            inner = s.poly([(thick, rH + 1), (apex, thick + 1), (Wf - thick, rH + 1)], wall)
            if kind == 'chalet':
                s.tex_snow(outer & ~inner); s.tex_wall(inner, wall, 'plank')
                s.c.mask(outer & ~inner & ~np.roll(outer & ~inner, -2, 0), (196, 214, 236))
                for x in range(0, Wf, 5): P(x, rH, 1, 2 + (x * 7) % 3, (220, 236, 250))
            else:
                s.tex_tiles(outer & ~inner, roof)
                s.tex_wall(inner, wall, 'brick' if kind == 'dutch' else ('plank' if kind == 'chalet' else 'stucco'))
            if kind == 'timber':
                Y, X = s.c.grid(); s.c.mask(inner & ((((X - 1) % 10) < 1)), (92, 58, 38))
            if rH > 14: s.window(int(apex) - 3, int(rH * .5), 6, min(8, rH // 3), frame, 'arch' if kind != 'chalet' else 'rect', shut=shutc if kind == 'chalet' else None)
            if kind == 'church':
                s.c.ellipse(1 + apex, 1 + rH * .62, 4, 4, (180, 60, 90)); s.c.ellipse(1 + apex, 1 + rH * .62, 2, 2, (240, 200, 90))
    else:
        # hip roof: front slope as a trapezoid, a hip triangle on the right, ridge cap on top
        ins = max(3, min(rH, Wf // 5))
        ridge = max(0, rH // 6)
        fr = s.poly([(0, rH), (ins, ridge), (Wf - ins, ridge), (Wf, rH)], roof)
        if kind in ('townhouse',) and max(roof) - min(roof) < 50: s.tex_slate(fr, roof)
        else: s.tex_tiles(fr, roof)
        if sd: s.tex_tiles(s.poly([(Wf - ins, ridge), (Wf, rH), (W, rH - 1), (W - 2, ridge + 2)], tone(roof, -.2)), tone(roof, -.2))
        P(ins, ridge, Wf - 2 * ins, 1, tone(roof, .3))
        P(0, rH - 1, Wf, 1, rD)
        if rH > 10 and r.random() < .8:
            x = r.randint(ins + 1, max(ins + 2, Wf - ins - 7)); P(x, max(0, ridge - 4), 6, 8, (176, 104, 82)); P(x - 1, max(0, ridge - 5), 8, 2, (110, 66, 52))
        if rH > 16 and Wf > 50 and r.random() < .5:                         # dormer
            dx = Wf // 2 - 5; P(dx, rH - 11, 10, 9, wall); s.window(dx + 2, rH - 8, 6, 5, frame); s.poly([(dx - 2, rH - 10), (dx + 5, rH - 16), (dx + 12, rH - 10)], roof)
    # ---- foot: hedges, flower beds, a bench of grass
    P(0, base, W, foot, (92, 160, 64)); P(0, base, W, 1, (70, 130, 56))
    for x in range(0, W, 4): s.px(x + (seed % 3), base + 1 + (x % 2), (120, 190, 80))
    if kind not in ('market',):
        for side_x in (1, Wf - 10):
            if abs(side_x + 5 - dcx) < dw and not shop: continue
            if r.random() < .7: s.bush(side_x, base - 6, 9 + r.randint(0, 3), 8, r.choice(FLOWERS) if r.random() < .6 else None)
    return s.c.outline()

def grand(kind, w, h, roof, wall, seed):
    """town hall (central clock tower), church (bell tower with a spire), mansion (two corner turrets)"""
    r = random.Random(seed + 5)
    tw = max(12, (w - 2) // 6) | 0
    sp = int(tw * (2.0 if kind == 'church' else 1.1))
    tm = sp + max(6, h // 8)
    body = house(kind, w, h - tm, roof, wall, seed, body=True)
    s = H(w, h, seed); s.c.a[tm:] = body
    s.c.a[s.c.a[..., 3] > 0] = s.c.a[s.c.a[..., 3] > 0]
    W = s.W; sd = max(3, min(10, W // 11)); Wf = W - sd
    frame = (236, 232, 220); stone = tone(wall, .08)
    if kind == 'townhall': xs = [Wf // 2 - tw // 2]
    elif kind == 'church': xs = [Wf - tw - 3]
    else: xs = [1, Wf - tw - 1]
    cap = (64, 76, 96) if kind != 'mansion' else tuple(roof)
    baseY = h - 2 - 3
    for tx in xs:
        top = sp
        bot = baseY - 2 if kind != 'townhall' else tm + int((h - tm) * .42)
        m = s.region(tx, top, tw, bot - top)
        s.tex_wall(m, stone, 'stone'); s.tex_wall(s.region(tx + tw - 3, top, 3, bot - top), tone(stone, -.2), 'stone'); s.P(tx - 1, bot - 2, tw + 2, 2, tone(stone, -.3))
        s.P(tx - 1, top, tw + 2, 2, tone(stone, .3)); s.P(tx - 1, top + 2, tw + 2, 1, tone(stone, -.3))
        if kind != 'mansion':
            cy = top + 4 + tw // 2; rr = tw * .33
            s.c.ellipse(1 + tx + tw / 2, 1 + cy, rr + 1, rr + 1, (60, 50, 40)); s.c.ellipse(1 + tx + tw / 2, 1 + cy, rr, rr, (248, 244, 232))
            s.P(tx + tw // 2, int(cy - rr + 1), 1, int(rr), (30, 30, 30)); s.P(tx + tw // 2, cy, int(rr * .7), 1, (30, 30, 30))
            s.window(tx + tw // 2 - 2, cy + int(rr) + 4, 4, 8, frame, 'arch', glass=(40, 36, 44))
        else:
            s.window(tx + tw // 2 - 2, top + 6, 4, 7, frame, 'arch'); s.window(tx + tw // 2 - 2, top + 20, 4, 7, frame, 'arch')
        s.poly([(tx - 2, top + 1), (tx + tw / 2, 0), (tx + tw + 2, top + 1)], cap)
        s.poly([(tx + tw / 2, 0), (tx + tw + 2, top + 1), (tx + tw / 2 + 1, top + 1)], tone(cap, -.25))
        s.P(int(tx + tw / 2), 0, 1, 2, (240, 200, 80))
    return s.c.outline()

KINDS = ['haussmann', 'italian', 'villa', 'palazzo', 'chalet', 'greek', 'chapel', 'townhouse', 'mansion', 'dutch', 'timber', 'market', 'townhall', 'church']

# ---------------------------------------------------------------- landmark detail passes
def enrich(a, light_left=True, stone=True):
    """shade the right third darker, the left edge lighter, add a faint stone texture; keeps the outline"""
    a = a.copy(); al = a[..., 3] > 0; h, w = al.shape
    Y, X = np.mgrid[0:h, 0:w]
    body = al & ~((a[..., 0] == OUT[0]) & (a[..., 1] == OUT[1]) & (a[..., 2] == OUT[2]))
    rgb = a[..., :3].astype(int)
    if stone:
        lum = rgb.sum(-1)
        tex = body & (lum > 330) & ((((Y % 5) == 4) | (((X + (Y // 5 % 2) * 4) % 8) == 0)))
        rgb[tex] = (rgb[tex] * .92).astype(int)
    xs = np.where(body.any(0))[0]
    if len(xs):
        x0, x1 = xs.min(), xs.max(); f = (X - x0) / max(1, x1 - x0)
        dark = body & (f > .7); rgb[dark] = (rgb[dark] * (1 - .14 * (f[dark] - .7) / .3)[:, None]).astype(int)
        lit = body & (f < .12); rgb[lit] = np.minimum(255, rgb[lit] + 14)
    a[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    return a

def flag(a, x, y, col=(220, 50, 50)):
    h, w = a.shape[:2]
    for yy in range(8):
        if 0 <= y + yy < h and 0 <= x < w: a[y + yy, x] = (60, 50, 50, 255)
    for yy in range(4):
        for xx in range(1, 7 - yy // 2):
            if 0 <= y + yy < h and 0 <= x + xx < w: a[y + yy, x + xx] = (*col, 255)
    return a

def castle(w, h, wall, roofc):
    a = D4.castle(w, h, wall, roofc)
    a = enrich(a)
    # flags on every spire tip (the topmost opaque pixel of each local peak column)
    al = a[..., 3] > 0; top = np.where(al.any(0), al.argmax(0), h)
    for x in range(2, w - 2):
        if top[x] < top[x - 1] and top[x] <= top[x + 1] and top[x] < h * .4 and top[x] >= 9:
            flag(a, x, top[x] - 8, (220, 50, 50) if x % 2 else (40, 90, 200))
    # crenellations on wall tops
    return a

def sagrada(w, h):
    a = D4.sagrada(w, h); a = enrich(a, stone=True)
    al = a[..., 3] > 0; top = np.where(al.any(0), al.argmax(0), h)
    for x in range(1, w - 1):                                   # little crosses / fruit pinnacles on the spires
        if top[x] < top[x - 1] and top[x] <= top[x + 1] and top[x] >= 4:
            for d in range(1, 4): a[top[x] - d, x] = (240, 200, 70, 255)
            a[top[x] - 2, x - 1] = (240, 200, 70, 255); a[top[x] - 2, x + 1] = (240, 200, 70, 255)
    # rows of little openings up the spires
    Y, X = np.mgrid[0:h, 0:w]; rgb = a[..., :3].astype(int); lum = rgb.sum(-1)
    holes = al & (lum > 360) & ((Y % 7) == 3) & ((X % 4) == 1) & (Y < h * .55)
    a[holes, :3] = (90, 70, 60)
    return a
