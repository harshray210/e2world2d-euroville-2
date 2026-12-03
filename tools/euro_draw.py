"""Euroville 2 v4: hand-made pixel-art buildings, drawn in code in the E2 World building style
(flat colours, tile/slate roof patterns, light top edge, dark bottom edge, 1 px #231a2e outline),
at 1 sprite pixel = 1 world pixel, so they match the characters and the other E2 buildings.
Every function returns an RGBA numpy array of exactly the requested size."""
import math, random
import numpy as np

OUT = (35, 26, 46)

def hexc(s):
    s = s.lstrip('#'); return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))
def tone(c, k):
    c = hexc(c) if isinstance(c, str) else c
    return tuple(int(max(0, min(255, v + (255 - v) * k if k > 0 else v * (1 + k)))) for v in c)

class Cv:
    def __init__(s, w, h):
        s.w, s.h = w, h; s.a = np.zeros((h, w, 4), np.uint8)
    def P(s, x, y, w, h, c):
        c = hexc(c) if isinstance(c, str) else c
        x0, y0, x1, y1 = max(0, int(x)), max(0, int(y)), min(s.w, int(x + w)), min(s.h, int(y + h))
        if x1 > x0 and y1 > y0: s.a[y0:y1, x0:x1, :3] = c[:3]; s.a[y0:y1, x0:x1, 3] = 255
    def px(s, x, y, c): s.P(x, y, 1, 1, c)
    def clear(s, x, y, w, h):
        x0, y0, x1, y1 = max(0, int(x)), max(0, int(y)), min(s.w, int(x + w)), min(s.h, int(y + h))
        if x1 > x0 and y1 > y0: s.a[y0:y1, x0:x1] = 0
    def mask(s, m, c):
        c = hexc(c) if isinstance(c, str) else c
        s.a[m, :3] = c[:3]; s.a[m, 3] = 255
    def grid(s):
        return np.mgrid[0:s.h, 0:s.w]
    def ellipse(s, cx, cy, rx, ry, c, clear=False):
        Y, X = s.grid(); m = ((X + .5 - cx) / max(rx, .5)) ** 2 + ((Y + .5 - cy) / max(ry, .5)) ** 2 <= 1
        if clear: s.a[m] = 0
        else: s.mask(m, c)
        return m
    def poly(s, pts, c):
        Y, X = s.grid(); X = X + .5; Y = Y + .5; inside = np.zeros((s.h, s.w), bool); n = len(pts)
        for i in range(n):
            (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
            cond = ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / ((y2 - y1) or 1e-9) + x1)
            inside ^= cond
        s.mask(inside, c); return inside
    def line(s, x0, y0, x1, y1, c, t=1):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            f = i / max(n, 1); s.P(round(x0 + (x1 - x0) * f - (t - 1) / 2), round(y0 + (y1 - y0) * f - (t - 1) / 2), t, t, c)
    def outline(s):
        al = s.a[..., 3] > 0
        p = np.pad(al, 1)
        nb = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
        e = ~al & nb
        s.a[e, :3] = OUT; s.a[e, 3] = 255
        return s.a

def arch_win(c, x, y, w, h, frame, glass='#5a7fa8', light='#9cc8e8'):
    c.P(x - 1, y, w + 2, h + 1, frame); c.P(x, y + 1, w, h - 1, glass)
    if w >= 3: c.clear(x, y, 1, 1); c.clear(x + w - 1, y, 1, 1); c.P(x, y, 1, 1, frame); c.P(x + w - 1, y, 1, 1, frame)
    c.P(x, y + 1, max(1, w // 2), 1, light)

def window(c, x, y, w, h, frame, glass='#7fc4e8', shutters=None):
    c.P(x - 1, y - 1, w + 2, h + 2, frame); c.P(x, y, w, h, glass); c.P(x, y, w, 1, '#b8e4f8')
    if w >= 5: c.P(x + w // 2, y, 1, h, frame)
    if shutters: c.P(x - 3, y, 2, h, shutters); c.P(x + w + 1, y, 2, h, shutters)

def door(c, x, y, w, h, col='#8a5a34', frame='#3a2a22'):
    c.P(x - 1, y - 1, w + 2, h + 1, frame); c.P(x, y, w, h, col); c.P(x + w // 2, y, 1, h, tone(col, -.3)); c.px(x + w // 2 - 2, y + h // 2, '#f2c12e')

# ---------------------------------------------------------------- houses
HOUSE_TYPES = ['haussmann', 'italian', 'villa', 'palazzo', 'chalet', 'greek', 'chapel', 'townhouse', 'mansion', 'dutch', 'timber', 'market']

def house(kind, w, h, roof, wall, seed):
    """One house front in 3/4 view: roof on top, wall with windows and a door below."""
    rnd = random.Random(seed)
    c = Cv(w, h)
    W, H = w - 2, h - 2                        # leave a pixel each side for the outline
    ox, oy = 1, 1
    def P(x, y, ww, hh, col): c.P(ox + x, oy + y, ww, hh, col)
    wallH = max(16, min(int(H * rnd.uniform(.42, .55)), 64))
    if kind in ('greek',): wallH = max(16, int(H * .62))
    if kind in ('haussmann', 'palazzo', 'mansion', 'market'): wallH = max(18, int(H * .58))
    rH = H - wallH
    rD, rL, wD, wL = tone(roof, -.25), tone(roof, .22), tone(wall, -.18), tone(wall, .3)
    # ---- roof
    if kind == 'chalet':
        snow, snowD = (246, 249, 253), (196, 214, 236)
        P(0, 0, W, rH, snow)
        for y in range(2, rH, 5): P(0, y + 3, W, 1, snowD)
        P(0, rH - 3, W, 3, tone(roof, -.1)); P(0, rH - 1, W, 1, rD)            # wooden eave under the snow
        for x in range(2, W - 2, 7): P(x, rH - 1, 2, 2 + (x * 7) % 3, (220, 236, 250))   # icicles
    elif kind in ('greek', 'chapel'):
        P(0, 0, W, rH, wL); P(1, 1, W - 2, rH - 2, (238, 236, 228)); P(0, rH - 2, W, 2, wD)
        if kind == 'chapel':
            r = max(6, min(W // 5, rH - 2))
            Y, X = np.mgrid[0:c.h, 0:c.w]; cx = ox + W / 2; cy = oy + rH
            m = ((X + .5 - cx) / r) ** 2 + ((Y + .5 - cy) / r) ** 2 <= 1
            m &= Y < cy; c.mask(m, (40, 96, 196))
            m2 = m & (X + .5 < cx - r * .3); c.mask(m2, (78, 140, 226))
            P(W // 2, rH - r - 4, 1, 4, (240, 220, 120)); P(W // 2 - 1, rH - r - 3, 3, 1, (240, 220, 120))
    elif kind in ('haussmann', 'townhouse', 'mansion'):
        P(0, 0, W, rH, roof)
        for y in range(0, rH, 3): P(0, y + 2, W, 1, rD)
        P(0, 0, W, 1, rL); P(0, rH - 2, W, 2, rD)
        if rH >= 12:                                                            # dormers
            for x in range(6, W - 10, 14 if kind != 'mansion' else 16):
                P(x, rH - 11, 8, 9, wL); P(x + 1, rH - 9, 6, 6, (120, 170, 210)); P(x - 1, rH - 12, 10, 2, rD)
        for x in (rnd.randint(2, max(3, W // 3)), rnd.randint(W // 2, max(W // 2 + 1, W - 8))):   # chimneys
            if rH > 8: P(x, 0, 5, 5, (168, 98, 80)); P(x, 0, 5, 1, (200, 130, 110))
    elif kind in ('palazzo', 'market'):
        P(0, 0, W, rH, roof)
        for y in range(0, rH, 4):
            P(0, y + 3, W, 1, rD)
            for x in range((y // 4 % 2) * 3, W, 6): P(x, y, 1, 3, rD)
        P(0, 0, W, 1, rL); P(0, rH - 3, W, 3, wL); P(0, rH - 1, W, 1, wD)        # cornice
        if kind == 'market':
            P(W // 2 - 8, 0, 16, rH - 3, (200, 230, 240)); 
            for x in range(W // 2 - 8, W // 2 + 8, 4): P(x, 0, 1, rH - 3, (150, 190, 210))
    else:                                                                       # tiled pitched roofs
        P(0, 0, W, rH, roof)
        for y in range(0, rH, 4):
            P(0, y + 3, W, 1, rD)
            for x in range((y // 4 % 2) * 3, W, 6): P(x, y, 1, 3, rD)
        P(0, max(0, rH // 2 - 2), W, 2, rL); P(0, 0, W, 1, rL); P(0, rH - 2, W, 2, rD)
        if kind in ('italian', 'villa', 'timber', 'dutch') and rH > 10 and rnd.random() < .7:
            x = rnd.randint(3, max(4, W - 10)); P(x, 1, 6, 7, (176, 104, 82)); P(x - 1, 0, 8, 2, (120, 70, 56))
        if kind == 'dutch' and W > 30:                                          # stepped gable end
            for i in range(4): P(W - 8 + i * 2, rH - 4 - i * 3, 8 - i * 2, 4 + i * 3, wall)
    gable = kind in ('chalet', 'dutch') or (kind in ('timber', 'italian', 'villa') and W < 90 and rnd.random() < .55)
    if gable and rH > 6:
        Y, X = np.mgrid[0:c.h, 0:c.w]
        Xr = (X - ox + .5) / W; Yr = (Y - oy + .5) / rH
        flat = .18 if kind == 'chalet' else .0               # chalets: wide, low gable with a short ridge
        outside = (Yr < 1) & (Y >= oy) & (Yr < (1 - (np.abs(Xr - .5) - flat) / (.5 - flat)).clip(0, 1) * 0 + (np.abs(Xr - .5) - flat).clip(0) / (.5 - flat))
        c.a[outside] = 0
        # bargeboards along the slopes
        edge = (~outside) & (Yr < 1) & (Y >= oy)
        e2 = np.pad(outside, 1)[1:-1, :-2] | np.pad(outside, 1)[1:-1, 2:] | np.pad(outside, 1)[:-2, 1:-1]
        c.mask(edge & e2, tone(roof, -.4) if kind != 'chalet' else (120, 80, 50))
        if rH > 16 and kind != 'chalet':                       # little gable window
            window(c, ox + W // 2 - 3, oy + rH // 2, 6, 6, wL)
    # ---- wall
    y0 = rH
    P(0, y0, W, wallH, wall); P(0, y0, W, 2, wD); P(0, H - 3, W, 3, wD)
    if kind == 'dutch':
        for y in range(y0 + 3, H - 3, 4):
            P(0, y + 3, W, 1, wD)
            for x in range(((y - y0) // 4 % 2) * 4, W, 8): P(x, y, 1, 3, wD)
    if kind == 'timber':
        beam = (92, 58, 38)
        P(0, y0 + 2, W, 2, beam); P(0, y0 + wallH // 2, W, 2, beam)
        for x in range(0, W, 12): P(x, y0 + 2, 2, wallH - 4, beam); c.line(ox + x, oy + y0 + 4, ox + x + 10, oy + y0 + wallH // 2, beam)
    if kind == 'chalet':
        for x in range(0, W, 5): P(x, y0 + 2, 1, wallH - 5, wD)
        P(0, y0 + wallH // 2, W, 2, tone(wall, -.3))                             # balcony
        for x in range(2, W, 4): P(x, y0 + wallH // 2 - 4, 1, 4, tone(wall, -.3))
    # windows
    ww = max(6, min(12, W // 11)); wh = min(int(ww * 1.45), max(8, wallH // 2 - 4))
    dw = 8 if W < 50 else 10
    dx = W // 2 - dw // 2 + (rnd.choice([-1, 0, 1]) * W // 5 if kind not in ('market', 'chapel', 'mansion') else 0)
    gap = int(ww * {'haussmann': 1.9, 'palazzo': 2.1, 'townhouse': 2.4, 'mansion': 2.1, 'greek': 3.0, 'chalet': 2.8}.get(kind, 2.6))
    shut = {'italian': (70, 120, 70), 'villa': (70, 120, 70), 'palazzo': (60, 110, 90), 'dutch': (40, 110, 70), 'chalet': (150, 60, 50)}.get(kind)
    rows = [y0 + 5]
    if kind != 'chalet' and (wallH >= 50 or (kind in ('haussmann', 'palazzo', 'mansion') and wallH >= 36)): rows.append(y0 + 5 + wh + 7)
    for ry in rows:
        if ry + wh > H - 4: continue
        for x in range(5, W - ww - 3, gap):
            if abs(x + ww / 2 - (dx + dw / 2)) < dw and ry + wh > H - 20: continue
            if kind == 'palazzo': arch_win(c, ox + x, oy + ry, ww, wh, wL)
            else: window(c, ox + x, oy + ry, ww, wh, wL, shutters=shut if W > 26 else None)
            if kind == 'haussmann' and ry == rows[0]:
                P(x - 2, ry + wh + 1, ww + 4, 1, (40, 40, 52))                    # iron balcony
                for bx in range(x - 2, x + ww + 2, 2): P(bx, ry + wh - 2, 1, 3, (40, 40, 52))
    dh = min(16, wallH - 6)
    if kind == 'market':
        for x in range(4, W - 12, 14): P(x, H - dh - 3, 10, dh, (70, 46, 34)); P(x + 1, H - dh - 2, 8, 2, (240, 210, 120))
        P(2, y0 + 2, W - 4, 4, (200, 60, 50))
        for x in range(2, W - 2, 6): P(x, y0 + 2, 3, 4, (250, 246, 236))
    else:
        dcol = {'greek': (40, 96, 196), 'chapel': (40, 96, 196), 'haussmann': (40, 60, 90), 'palazzo': (90, 50, 40)}.get(kind, (138, 90, 52))
        door(c, ox + dx, oy + H - dh - 1, dw, dh, dcol)
    if kind == 'chapel':
        P(W // 2 - 3, y0 + 3, 6, 6, (40, 96, 196)); P(W // 2 - 1, y0 + 4, 2, 4, (240, 220, 120))
    if kind in ('italian', 'villa') and rnd.random() < .5 and W > 34:                    # flower boxes
        for x in range(5, W - ww - 3, gap): P(x - 1, y0 + 5 + wh + 1, ww + 2, 2, (210, 70, 90))
    return c.outline()

# ---------------------------------------------------------------- landmarks
STONE = '#e3cfa2'
def eiffel(w, h):
    c = Cv(w, h); cx = w / 2; br = (124, 78, 48); brD = (86, 52, 34); brL = (170, 116, 72)
    top, base = 4, h - 2
    def half(y):                       # half width of the tower at height y
        t = min(1, max(0, (y - top) / (base - top)))
        return 1.5 + (w / 2 - 3) * (t ** 2.1)
    Y, X = c.grid(); Xc = X + .5 - cx
    hw = np.vectorize(half)(np.arange(h) + .5)[:, None]
    sil = (np.abs(Xc) <= hw) & (Y >= top) & (Y <= base)
    leg = sil & (np.abs(Xc) >= hw - np.maximum(2.5, hw * .36))
    edge = sil & (np.abs(Xc) >= hw - 1.6)
    lat = sil & ((((X + Y) % 5) == 0) | (((X - Y) % 5) == 0))
    body = leg | lat | edge | (sil & (hw < 6))
    # big arch between the legs at the bottom
    ay = base - (base - top) * .17; ar = hw[int(base)] * .62
    arch = ((Xc / ar) ** 2 + ((Y + .5 - base) / (base - ay)) ** 2 <= 1)
    body &= ~(arch & ~edge) | (np.abs(Xc) > ar)
    c.mask(body & (Xc <= 0), brL); c.mask(body & (Xc > 0), br); c.mask(edge & (Xc > 0), brD)
    for f, t in ((.17, 3), (.47, 3), (.77, 2)):            # the three platforms
        y = int(top + (base - top) * (1 - f)) if f != .77 else int(top + (base - top) * .3)
        hwp = half(y) + 3; c.P(cx - hwp, y, 2 * hwp, t, brD); c.P(cx - hwp, y, 2 * hwp, 1, brL)
        for x in range(int(cx - hwp) + 1, int(cx + hwp) - 1, 3): c.px(x, y - 1, brD)
    c.P(cx - 1, 0, 2, top + 2, (90, 90, 100)); c.px(cx - 1, 0, (230, 60, 50))
    return c.outline()

def colosseum(w, h):
    c = Cv(w, h); cx = w / 2; st, stD, stL, stDD = (218, 182, 128), (178, 140, 92), (240, 214, 168), (120, 90, 60)
    rx, ry = w / 2 - 2, h * .24; topY = ry + 2; wallH = h - topY - ry * .0 - 4 - ry
    wallH = h - 4 - (topY + ry)
    Y, X = c.grid(); Xc = X + .5 - cx
    rimc = ((Xc / rx) ** 2 + ((Y + .5 - topY) / ry) ** 2 <= 1)
    c.mask(rimc, stL)
    inner = ((Xc / (rx * .72)) ** 2 + ((Y + .5 - topY - 2) / (ry * .62)) ** 2 <= 1); c.mask(inner, stD)
    arena = ((Xc / (rx * .5)) ** 2 + ((Y + .5 - topY - 3) / (ry * .38)) ** 2 <= 1); c.mask(arena, (222, 196, 146))
    for k in range(1, 4):                                                     # seat rings
        e = np.abs(((Xc / (rx * (.5 + k * .07))) ** 2 + ((Y + .5 - topY - 2.5) / (ry * (.38 + k * .08))) ** 2) - 1) < .06
        c.mask(e & inner & ~arena, stDD)
    # front wall: from the rim's front edge down
    yb = topY + ry * np.sqrt(np.clip(1 - (Xc / rx) ** 2, 0, 1))
    wall = (np.abs(Xc) <= rx) & (Y + .5 >= yb) & (Y + .5 <= yb + wallH)
    c.mask(wall, st); c.mask(wall & (Xc > rx * .55), stD)
    tiers = 4; th = wallH / tiers
    for t in range(tiers):
        band = wall & (np.abs(Y + .5 - (yb + t * th)) < 1); c.mask(band, stL if t == 0 else stD)
    # arches
    for x in range(int(cx - rx) + 5, int(cx + rx) - 4, 9):
        xc = x + 2 - cx
        if abs(xc) > rx - 4: continue
        ybx = topY + ry * math.sqrt(max(0, 1 - (xc / rx) ** 2))
        for t in range(tiers):
            ay = ybx + t * th + 3
            ah = max(3, th - 5)
            if t == 0 and x % 2 == 0: continue
            c.P(x, ay + 1, 5, ah - 1, (60, 42, 32)); c.P(x + 1, ay, 3, 1, (60, 42, 32))
    # ruined right side: notch out the top-right of the wall
    notch = wall & (Xc > rx * .35) & (Y + .5 < yb + th * (1 + 1.5 * (Xc / rx - .35)))
    c.a[notch & ~rimc] = 0
    c.P(cx - rx, h - 4, 2 * rx, 2, stD)
    return c.outline()

def pantheon(w, h):
    c = Cv(w, h); cx = w / 2; st, stD, stL = (226, 210, 178), (180, 160, 128), (246, 236, 214)
    dome = (172, 172, 168); domeL = (206, 206, 200)
    dr = w * .42; dy = h * .42
    Y, X = c.grid(); Xc = X + .5 - cx
    dm = ((Xc / dr) ** 2 + ((Y + .5 - dy) / (dr * .85)) ** 2 <= 1) & (Y + .5 <= dy)
    c.mask(dm, dome); c.mask(dm & (Xc < -dr * .2), domeL)
    for k in range(1, 5):
        e = np.abs(((Xc / (dr * k / 5)) ** 2 + ((Y + .5 - dy) / (dr * .85 * k / 5)) ** 2) - 1) < .05
        c.mask(e & dm, (150, 150, 146))
    c.ellipse(cx, dy - dr * .82, 4, 2, (90, 90, 96))
    c.P(cx - dr, dy - 2, 2 * dr, h * .16, st); c.P(cx - dr, dy - 2, 2 * dr, 2, stL)  # drum
    # portico
    pt = int(dy + h * .1); pw = w * .86; px0 = cx - pw / 2
    c.poly([(px0 - 2, pt), (cx, pt - h * .14), (px0 + pw + 2, pt)], stL)
    c.poly([(px0 + 6, pt - 2), (cx, pt - h * .14 + 4), (px0 + pw - 6, pt - 2)], st)
    c.P(px0 - 2, pt, pw + 4, 5, stD); c.P(px0 - 2, pt, pw + 4, 1, stL)
    colTop, colBot = pt + 5, h - 8
    c.P(px0, colTop, pw, colBot - colTop, (70, 56, 46))
    n = 8; sp = pw / n
    for i in range(n):
        x = px0 + i * sp + sp * .2; cw = max(3, sp * .55)
        c.P(x, colTop, cw, colBot - colTop, st); c.P(x, colTop, 1, colBot - colTop, stL); c.P(x + cw - 1, colTop, 1, colBot - colTop, stD)
        c.P(x - 1, colTop, cw + 2, 2, stL)
    for i in range(3): c.P(px0 - 2 - i * 2, colBot + i * 2, pw + 4 + i * 4, 2, stD if i % 2 else st)
    return c.outline()

def sagrada(w, h):
    c = Cv(w, h); st, stD, stL = (216, 190, 140), (170, 142, 98), (238, 220, 180)
    base = h - 2; facadeTop = int(h * .58)
    c.P(4, facadeTop, w - 8, base - facadeTop, st); c.P(4, facadeTop, w - 8, 2, stL)
    for x in range(8, w - 10, 6): c.P(x, facadeTop + 4, 2, base - facadeTop - 8, stD)
    # central portal
    pw = w * .28; c.ellipse(w / 2, base - h * .16, pw / 2, h * .12, (70, 50, 40)); c.P(w / 2 - pw / 2, base - h * .16, pw, h * .16, (70, 50, 40))
    c.ellipse(w / 2, base - h * .25, w * .09, w * .09, (210, 120, 60))
    def spire(x, wid, top):
        bot = facadeTop + 6
        c.P(x, top + wid * 2, wid, bot - top - wid * 2, st); c.P(x, top + wid * 2, 1, bot - top - wid * 2, stL); c.P(x + wid - 1, top + wid * 2, 1, bot - top - wid * 2, stD)
        c.poly([(x, top + wid * 2), (x + wid / 2, top), (x + wid, top + wid * 2)], stL)
        for y in range(int(top + wid * 2 + 3), bot - 4, 5): c.P(x + wid / 2 - 1, y, 2, 3, (90, 66, 50))
        c.ellipse(x + wid / 2, top + 1, 2, 2, (230, 80, 60))
    sw = max(8, int(w * .11))
    spire(int(w * .5 - sw * .6), int(sw * 1.2), 2)
    spire(int(w * .30 - sw / 2), sw, int(h * .1)); spire(int(w * .70 - sw / 2), sw, int(h * .1))
    spire(int(w * .13 - sw / 2), sw, int(h * .2)); spire(int(w * .87 - sw / 2), sw, int(h * .2))
    return c.outline()

def pisa(w, h):
    c = Cv(w, h); m, mD, mL = (238, 230, 212), (196, 186, 166), (252, 248, 238)
    tw = w * .52; lean = (w - tw - 8) / h; base = h - 6
    tiers = 8; th = (base - 10) / tiers
    for y in range(8, base):
        cxy = 4 + tw / 2 + lean * (base - y)
        for x in range(int(cxy - tw / 2), int(cxy + tw / 2)):
            f = (x + .5 - (cxy - tw / 2)) / tw
            col = mL if f < .3 else m if f < .7 else mD
            c.px(x, y, col)
    for t in range(tiers + 1):
        y = base - t * th; cxy = 4 + tw / 2 + lean * (base - y)
        c.P(cxy - tw / 2 - 2, y - 2, tw + 4, 3, mD); c.P(cxy - tw / 2 - 2, y - 2, tw + 4, 1, mL)
        if t < tiers:
            for k in range(6):
                ax = cxy - tw / 2 + 3 + k * (tw - 6) / 6
                c.P(ax, y - th + 4, max(2, tw / 12), th - 7, (120, 110, 100)); c.px(ax, y - th + 4, mD)
    cxy = 4 + tw / 2 + lean * (base - 8 - th * .0)
    c.P(cxy - tw * .35, 2, tw * .7, 8, m); c.P(cxy - tw * .35, 2, tw * .7, 1, mL)
    c.P(4 + lean * 2, base, tw + 6, 4, (200, 196, 180))
    return c.outline()

def tower_round(c, x, y0, y1, wid, wall, roof):
    wD, wL = tone(wall, -.2), tone(wall, .25)
    c.P(x, y0, wid, y1 - y0, wall); c.P(x, y0, max(1, wid // 4), y1 - y0, wL); c.P(x + wid - max(1, wid // 4), y0, max(1, wid // 4), y1 - y0, wD)
    c.poly([(x - 2, y0), (x + wid / 2, y0 - wid * 1.3), (x + wid + 2, y0)], roof)
    c.poly([(x - 2, y0), (x + wid / 2, y0 - wid * 1.3), (x + wid / 2, y0)], tone(roof, .2))
    for yy in range(int(y0 + 6), int(y1 - 6), 12): arch_win(c, x + wid // 2 - 1, yy, 3, 5, wD, '#2a2440', '#4a4a70')

def castle(w, h, wall='#cfc4b0', roof='#3e5a70'):
    c = Cv(w, h); wD, wL = tone(wall, -.2), tone(wall, .25)
    base = h - 2; cwTop = int(h * .58)
    c.P(4, cwTop, w - 8, base - cwTop, wall); c.P(4, cwTop, w - 8, 2, wL)
    for x in range(4, w - 6, 6): c.P(x, cwTop - 4, 4, 4, wall)                    # crenels
    for y in range(cwTop + 6, base - 2, 6):
        for x in range(4 + (y // 6 % 2) * 5, w - 6, 10): c.P(x, y, 1, 3, wD)
    kw = int(w * .32); kx = w // 2 - kw // 2; kt = int(h * .28)
    c.P(kx, kt, kw, cwTop - kt + 4, wall); c.P(kx, kt, 2, cwTop - kt, wL); c.P(kx + kw - 2, kt, 2, cwTop - kt, wD)
    for x in range(kx, kx + kw - 2, 5): c.P(x, kt - 3, 3, 3, wall)
    for yy in range(kt + 6, cwTop - 4, 11):
        for xx in range(kx + 4, kx + kw - 5, 8): arch_win(c, xx, yy, 3, 6, wD, '#2a2440', '#4a4a70')
    tower_round(c, kx + kw // 2 - 6, kt - 2, kt + 10, 12, wall, roof)
    tw = max(12, int(w * .13))
    tower_round(c, 2, int(h * .42), base, tw, wall, roof); tower_round(c, w - tw - 2, int(h * .42), base, tw, wall, roof)
    tower_round(c, int(w * .24), int(h * .36), cwTop + 2, tw - 2, wall, roof); tower_round(c, int(w * .76) - tw + 2, int(h * .36), cwTop + 2, tw - 2, wall, roof)
    gw = max(14, w // 8); c.ellipse(w / 2, base - 16, gw / 2, 7, (50, 36, 30)); c.P(w / 2 - gw / 2, base - 16, gw, 16, (50, 36, 30))
    for x in range(int(w / 2 - gw / 2) + 2, int(w / 2 + gw / 2), 3): c.P(x, base - 16, 1, 16, (110, 100, 96))
    return c.outline()

def temple(w, h, ruin=0):
    c = Cv(w, h); m, mD, mL = (236, 226, 200), (190, 176, 146), (250, 244, 228)
    base = h - 2; stepH = 3
    for i in range(3): c.P(2 + i * 3, base - (i + 1) * stepH, w - 4 - i * 6, stepH, mD if i % 2 else m)
    sty = base - 3 * stepH
    entH = max(6, int(h * .1)); colTop = int(h * .32) if ruin < 2 else int(h * .2)
    n = max(2, int((w - 16) / 14)) if ruin < 2 else 2
    sp = (w - 20) / max(1, n - 1)
    for i in range(n):
        x = 10 + i * sp - 3
        ct = colTop + (0 if ruin == 0 or i % 3 else int(h * .12))
        c.P(x, ct, 7, sty - ct, m); c.P(x, ct, 2, sty - ct, mL); c.P(x + 5, ct, 2, sty - ct, mD)
        for yy in range(int(ct) + 4, sty, 6): c.px(x + 3, yy, mD)
        c.P(x - 2, ct, 11, 3, mL)
    if ruin == 0:
        c.P(4, colTop - entH, w - 8, entH, m); c.P(4, colTop - entH, w - 8, 2, mL); c.P(4, colTop - 3, w - 8, 2, mD)
        c.poly([(2, colTop - entH), (w / 2, colTop - entH - h * .14), (w - 2, colTop - entH)], mL)
        c.poly([(10, colTop - entH - 1), (w / 2, colTop - entH - h * .14 + 4), (w - 10, colTop - entH - 1)], m)
    elif ruin == 1:
        c.P(4, colTop - entH, w * .7, entH, m); c.P(4, colTop - entH, w * .7, 2, mL)
    else:
        c.P(6, colTop - entH, w - 12, entH, m); c.P(6, colTop - entH, w - 12, 2, mL)
    return c.outline()

def windmill(w, h):
    c = Cv(w, h); wood, woodD, woodL = (150, 92, 52), (106, 62, 36), (186, 124, 74)
    cx = w / 2; base = h - 2; topY = int(h * .38); tb = w * .2; tt = w * .12
    c.poly([(cx - tb, base), (cx - tt, topY), (cx + tt, topY), (cx + tb, base)], wood)
    c.poly([(cx - tb, base), (cx - tt, topY), (cx - tt * .3, topY), (cx - tb * .3, base)], woodL)
    for y in range(topY + 6, base, 6): c.P(cx - tb, y, 2 * tb, 1, woodD)
    door(c, int(cx - 4), base - 12, 8, 12, (90, 60, 40))
    arch_win(c, int(cx - 2), topY + 14, 4, 6, woodD, '#2a2440', '#4a4a70')
    c.poly([(cx - tt - 5, topY + 2), (cx, topY - h * .1), (cx + tt + 5, topY + 2)], (120, 60, 40))
    hy = topY - 2; L = min(w, h) * .48
    sail, sailD = (246, 240, 226), (150, 120, 90)
    for a in (math.pi / 4, 3 * math.pi / 4, 5 * math.pi / 4, 7 * math.pi / 4):
        ex, ey = cx + math.cos(a) * L, hy + math.sin(a) * L
        nx, ny = -math.sin(a), math.cos(a)
        p1 = (cx + math.cos(a) * L * .25, hy + math.sin(a) * L * .25)
        q = [p1, (ex, ey), (ex + nx * L * .18, ey + ny * L * .18), (p1[0] + nx * L * .1, p1[1] + ny * L * .1)]
        c.poly(q, sail)
        for k in range(1, 5):
            f = .25 + .75 * k / 5
            c.line(cx + math.cos(a) * L * f, hy + math.sin(a) * L * f, cx + math.cos(a) * L * f + nx * L * .16, hy + math.sin(a) * L * f + ny * L * .16, sailD)
        c.line(cx, hy, ex, ey, woodD, 2)
    c.ellipse(cx, hy, 3, 3, (70, 50, 40))
    return c.outline()

def observatory(w, h):
    c = Cv(w, h); wall, wD, wL = (232, 230, 226), (190, 188, 186), (250, 250, 248)
    base = h - 2; cx = w / 2; bw = w * .7; bt = int(h * .5)
    c.P(cx - bw / 2, bt, bw, base - bt, wall); c.P(cx - bw / 2, bt, 3, base - bt, wL); c.P(cx + bw / 2 - 3, bt, 3, base - bt, wD)
    c.P(cx - bw / 2 - 2, bt, bw + 4, 3, wD)
    dr = bw / 2
    Y, X = c.grid(); Xc = X + .5 - cx
    dm = ((Xc / dr) ** 2 + ((Y + .5 - bt) / (dr * .9)) ** 2 <= 1) & (Y + .5 <= bt)
    c.mask(dm, (176, 184, 196)); c.mask(dm & (Xc < -dr * .3), (214, 220, 230)); c.mask(dm & (Xc > dr * .5), (140, 148, 162))
    c.mask(dm & (np.abs(Xc - 4) < 4), (40, 44, 60))
    c.line(cx + 2, bt - dr * .5, cx + dr * .9, bt - dr * 1.05, (90, 96, 110), 4)
    door(c, int(cx - 5), base - 14, 10, 14, (60, 70, 90))
    for x in (cx - bw / 2 + 8, cx + bw / 2 - 14): window(c, int(x), bt + 10, 6, 9, wD)
    return c.outline()

def lighthouse(w, h):
    c = Cv(w, h); cx = w / 2; base = h - 2; tb, tt = w * .2, w * .13; topY = int(h * .22)
    hw = w * .42; c.P(cx - hw, base - 22, 2 * hw, 22, (236, 232, 222)); c.P(cx - hw - 2, base - 26, 2 * hw + 4, 5, (190, 80, 60))
    door(c, int(cx + hw - 16), base - 12, 8, 12)
    c.poly([(cx - tb, base - 20), (cx - tt, topY), (cx + tt, topY), (cx + tb, base - 20)], (246, 244, 238))
    c.poly([(cx + tb * .4, base - 20), (cx + tt * .4, topY), (cx + tt, topY), (cx + tb, base - 20)], (206, 202, 196))
    for f in (.3, .6):
        y = topY + (base - 20 - topY) * f; hwb = tt + (tb - tt) * f
        c.P(cx - hwb, y, 2 * hwb, 8, (200, 60, 50))
    c.P(cx - tt - 4, topY - 3, 2 * tt + 8, 4, (60, 60, 70))
    c.P(cx - tt + 1, topY - 15, 2 * tt - 2, 12, (250, 230, 120)); c.P(cx - tt + 1, topY - 15, 3, 12, (255, 250, 200))
    for x in range(int(cx - tt + 1), int(cx + tt), 5): c.P(x, topY - 15, 1, 12, (60, 60, 70))
    c.ellipse(cx, topY - 15, tt + 1, tt * .8, (200, 50, 44)); c.clear(0, topY - 15, w, 1)
    c.P(cx - tt, topY - 16, 2 * tt, 1, (200, 50, 44)); c.P(cx - 1, topY - 15 - tt - 3, 2, 4, (60, 60, 70))
    return c.outline()

def station(w, h):
    c = Cv(w, h); wall, wD, wL = (238, 222, 190), (196, 176, 140), (252, 242, 222); roof = (196, 92, 58)
    base = h - 2
    # glass train shed behind (no rails)
    sh = int(h * .3); c.P(w * .2, 6, w * .6, sh, (176, 210, 226))
    for x in range(int(w * .2), int(w * .8), 12): c.P(x, 6, 1, sh, (120, 150, 170))
    for y in range(6, 6 + sh, 8): c.P(w * .2, y, w * .6, 1, (230, 244, 250))
    c.P(w * .2, 4, w * .6, 3, (90, 100, 120))
    # long front wing
    wt = int(h * .5); c.P(4, wt, w - 8, base - wt, wall); c.P(4, wt, w - 8, 2, wD); c.P(4, base - 3, w - 8, 3, wD)
    c.P(2, wt - 14, w - 4, 14, roof)
    for y in range(wt - 14, wt, 4):
        c.P(2, y + 3, w - 4, 1, tone(roof, -.25))
        for x in range(2 + (y // 4 % 2) * 3, w - 2, 6): c.P(x, y, 1, 3, tone(roof, -.25))
    for x in range(12, w - 16, 18):
        if abs(x - w / 2) < 50: continue
        arch_win(c, x, wt + 8, 9, 16, wL)
    # central pavilion with clock
    pw = int(w * .2); px = w // 2 - pw // 2; pt = int(h * .22)
    c.P(px, pt, pw, base - pt, wall); c.P(px, pt, 3, base - pt, wL); c.P(px + pw - 3, pt, 3, base - pt, wD)
    c.poly([(px - 4, pt), (w / 2, pt - h * .16), (px + pw + 4, pt)], roof)
    c.ellipse(w / 2, pt + 14, 9, 9, (250, 248, 236)); c.ellipse(w / 2, pt + 14, 9, 9, (250, 248, 236))
    c.line(w / 2, pt + 14, w / 2, pt + 8, (40, 30, 40)); c.line(w / 2, pt + 14, w / 2 + 4, pt + 14, (40, 30, 40))
    for k in range(3): c.ellipse(px + pw * (k + .5) / 3, base - 16, 6, 6, (60, 44, 36)); c.P(px + pw * (k + .5) / 3 - 6, base - 16, 12, 16, (60, 44, 36))
    for x in (12, w - 40): c.P(x, base - 34, 28, 10, (40, 60, 110))
    return c.outline()

def tunnel(w, h):
    c = Cv(w, h); rock, rockD, rockL = (150, 146, 140), (110, 106, 102), (190, 186, 180)
    rm = c.poly([(0, h - 2), (w * .1, h * .25), (w * .4, 2), (w * .7, h * .12), (w, h * .3), (w, h - 2)], rock)
    Y, X = c.grid()
    c.mask(rm & ((Y % 7) == 0) & (((X + (Y // 7 % 2) * 6) % 12) < 6), rockD)
    c.mask(rm & ((Y % 7) == 1) & (((X + (Y // 7 % 2) * 6) % 12) < 4), rockL)
    snow = c.poly([(w * .18, h * .2), (w * .4, 2), (w * .66, h * .12), (w * .5, h * .2)], (246, 249, 253))
    aw = w * .56; ay = h * .45
    c.ellipse(w / 2, ay, aw / 2 + 5, aw / 2 + 5, (206, 196, 176)); c.P(w / 2 - aw / 2 - 5, ay, aw + 10, h - ay, (206, 196, 176))
    c.ellipse(w / 2, ay, aw / 2, aw / 2, (24, 20, 30)); c.P(w / 2 - aw / 2, ay, aw, h - ay, (24, 20, 30))
    for k in range(-3, 4):
        a = math.pi / 2 + k * .4; c.P(w / 2 + math.cos(a) * (aw / 2 + 2) - 2, ay - math.sin(a) * (aw / 2 + 2) - 2, 4, 4, (170, 160, 142))
    return c.outline()

def gate(w, h):
    c = Cv(w, h); m, mD, mL = (232, 220, 190), (186, 170, 136), (248, 240, 218)
    base = h - 2; atH = int(h * .22); at = int(h * .3)
    c.P(2, base - 6, w - 4, 6, mD)
    n = 6; sp = (w - 16) / (n - 1)
    for i in range(n):
        x = 8 + i * sp - 4; c.P(x, at + atH, 8, base - 6 - at - atH, m); c.P(x, at + atH, 2, base - 6 - at - atH, mL); c.P(x + 6, at + atH, 2, base - 6 - at - atH, mD)
    c.P(2, at, w - 4, atH, m); c.P(2, at, w - 4, 2, mL); c.P(2, at + atH - 3, w - 4, 3, mD)
    for x in range(8, w - 10, 10): c.P(x, at + 6, 6, atH - 11, mD)
    c.P(w * .3, at - 6, w * .4, 6, m)
    qg = (70, 120, 100); qx = w / 2
    c.poly([(qx - 18, at - 6), (qx - 14, at - 18), (qx - 4, at - 22), (qx + 4, at - 22), (qx + 14, at - 18), (qx + 18, at - 6)], qg)
    c.P(qx - 1, at - 30, 2, 9, qg); c.P(qx - 4, at - 30, 8, 2, qg)
    return c.outline()
