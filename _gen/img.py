#!/usr/bin/env python3
"""Generates the Observer site imagery with cairo + numpy.

Hero: a dark "instrument" plate. A long horizontal wire carries an agent's traffic; at the centre
sits an aperture (the Observer). Left of it the traffic is tangled — loops, stray arcs, frayed
strands. Right of it a single calm line. Everything is drawn, no stock.

Usage: python3 _gen/img.py            -> writes ../assets/*.webp (via magick) + .png masters
"""
import math, random, subprocess, os, sys
import cairo
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
os.makedirs(OUT, exist_ok=True)

VOID = (0.035, 0.045, 0.055)
BONE = (0.937, 0.914, 0.863)
BRASS = (0.79, 0.61, 0.29)
VERM = (0.91, 0.32, 0.15)
VERD = (0.16, 0.70, 0.54)


def save(surf, name, w, h):
    png = os.path.join(OUT, name + '.png')
    surf.write_to_png(png)
    webp = os.path.join(OUT, name + '.webp')
    subprocess.run(['magick', png, '-quality', '86', '-define', 'webp:method=6', webp], check=True)
    os.remove(png)
    print('wrote', webp, os.path.getsize(webp) // 1024, 'KB')


# ----------------------------------------------------------------------------- hero
def hero(W=2400, H=1500, seed=7):
    random.seed(seed)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(surf)

    # base gradient
    g = cairo.LinearGradient(0, 0, W, H)
    g.add_color_stop_rgba(0, *VOID, 1)
    g.add_color_stop_rgba(0.55, 0.05, 0.065, 0.08, 1)
    g.add_color_stop_rgba(1, 0.02, 0.025, 0.035, 1)
    c.set_source(g)
    c.paint()

    # faint grid
    c.set_source_rgba(*BONE, 0.035)
    c.set_line_width(1)
    step = 60
    for x in range(0, W, step):
        c.move_to(x, 0); c.line_to(x, H)
    for y in range(0, H, step):
        c.move_to(0, y); c.line_to(W, y)
    c.stroke()

    cx, cy = W * 0.66, H * 0.52
    # glow behind aperture
    rg = cairo.RadialGradient(cx, cy, 10, cx, cy, 520)
    rg.add_color_stop_rgba(0, *BRASS, 0.22)
    rg.add_color_stop_rgba(0.5, *BRASS, 0.05)
    rg.add_color_stop_rgba(1, *BRASS, 0.0)
    c.set_source(rg)
    c.paint()

    # ---- the aperture: concentric rings, brass ticks
    for r, a, lw in ((150, 0.55, 2.5), (128, 0.35, 1.2), (196, 0.25, 1.0), (230, 0.12, 1.0)):
        c.set_source_rgba(*BRASS, a)
        c.set_line_width(lw)
        c.arc(cx, cy, r, 0, math.tau)
        c.stroke()
    for i in range(72):
        a = i * math.tau / 72
        major = i % 6 == 0
        r0 = 150
        r1 = 150 + (16 if major else 7)
        c.set_source_rgba(*BRASS, 0.8 if major else 0.45)
        c.set_line_width(2 if major else 1)
        c.move_to(cx + math.cos(a) * r0, cy + math.sin(a) * r0)
        c.line_to(cx + math.cos(a) * r1, cy + math.sin(a) * r1)
        c.stroke()

    # ---- left side: tangled strands (the unobserved agent)
    def strand(color, alpha, width, amp, freq, phase, loops=0, dashed=False):
        """A traffic strand. Alpha ramps in from x=0 so the left third stays dark for the headline."""
        x_end = cx - 170
        pts = []
        x = 0
        while x < x_end:
            t = x / x_end
            env = amp * (0.15 + 1.9 * t ** 1.6)
            y = cy + math.sin(x * freq + phase) * env + math.sin(x * freq * 3.1 + phase * 2) * env * 0.3
            pts.append((x, y, t))
            x += 5
        if dashed:
            c.set_dash([10, 14])
        for i in range(1, len(pts)):
            x0, y0, t0 = pts[i - 1]
            x1, y1, t1 = pts[i]
            a = alpha * min(1.0, max(0.0, (t1 - 0.30) / 0.35)) ** 1.4
            if a <= 0.004:
                continue
            c.set_source_rgba(*color, a)
            c.set_line_width(width)
            c.move_to(x0, y0); c.line_to(x1, y1); c.stroke()
        c.set_dash([])
        return [(x, y) for x, y, _ in pts]

    strands = []
    # soft glow behind the tangle
    tg = cairo.RadialGradient(cx - 420, cy, 20, cx - 420, cy, 520)
    tg.add_color_stop_rgba(0, *VERM, 0.16); tg.add_color_stop_rgba(1, *VERM, 0)
    c.set_source(tg); c.paint()
    strands.append(strand(VERM, 0.95, 3.0, 46, 0.011, 0.3))
    strands.append(strand(VERM, 0.65, 2.0, 64, 0.0085, 2.1))
    strands.append(strand(VERM, 0.45, 1.4, 80, 0.0125, 3.3))
    strands.append(strand(BONE, 0.40, 1.3, 74, 0.007, 4.0))
    strands.append(strand(BONE, 0.26, 1.0, 96, 0.006, 5.3, dashed=True))
    strands.append(strand(BONE, 0.20, 1.0, 58, 0.015, 0.9, dashed=True))
    strands.append(strand(VERM, 0.35, 1.0, 58, 0.013, 1.2, dashed=True))

    # loops: circular knots drawn on the vermilion strand near the aperture
    knots = [(cx - 560, cy + 30, 48), (cx - 470, cy - 44, 34), (cx - 390, cy + 22, 62), (cx - 300, cy - 12, 28), (cx - 230, cy + 36, 22)]
    for (kx, ky, kr) in knots:
        for k in range(3):
            c.set_source_rgba(*VERM, 0.75 - k * 0.2)
            c.set_line_width(2.2 - k * 0.5)
            c.arc(kx, ky + k * 6, kr + k * 7, 0, math.tau * 1.15)
            c.stroke()
        # node
        c.set_source_rgba(*VERM, 0.95)
        c.arc(kx + kr, ky, 5, 0, math.tau)
        c.fill()

    # sparks (stray claims) flying off the tangle
    random.seed(3)
    for i in range(90):
        a = random.uniform(-math.pi, math.pi)
        d = random.uniform(260, 560)
        x = cx - 500 + math.cos(a) * d * 0.9
        y = cy + math.sin(a) * d * 0.35
        if x > cx - 220 or x < W * 0.34:
            continue
        c.set_source_rgba(*(VERM if random.random() < 0.6 else BONE), random.uniform(0.2, 0.8))
        c.arc(x, y, random.uniform(0.8, 2.4), 0, math.tau)
        c.fill()

    # ---- right side: one calm line, verdigris
    c.set_source_rgba(*VERD, 0.95)
    c.set_line_width(2.6)
    c.move_to(cx + 170, cy)
    c.line_to(W, cy)
    c.stroke()
    # glow along it, then the crisp core
    c.set_source_rgba(*VERD, 0.18)
    c.set_line_width(12)
    c.move_to(cx + 170, cy); c.line_to(W, cy)
    c.stroke()
    # ticks along the clean line (observations)
    for i in range(1, 26):
        x = cx + 170 + i * 62
        if x > W:
            break
        c.set_source_rgba(*VERD, 0.6)
        c.set_line_width(1)
        c.move_to(x, cy - 7); c.line_to(x, cy + 7)
        c.stroke()

    # ---- aperture core: a dark pupil with brass rim
    c.set_source_rgba(0.02, 0.025, 0.03, 1)
    c.arc(cx, cy, 126, 0, math.tau)
    c.fill()
    # a sliver of brass reflection
    rg2 = cairo.RadialGradient(cx - 40, cy - 50, 5, cx, cy, 126)
    rg2.add_color_stop_rgba(0, *BRASS, 0.45)
    rg2.add_color_stop_rgba(0.4, *BRASS, 0.08)
    rg2.add_color_stop_rgba(1, *BRASS, 0.0)
    c.set_source(rg2)
    c.arc(cx, cy, 126, 0, math.tau)
    c.fill()
    # pupil line through it: red entering, green leaving (verdict)
    c.set_source_rgba(*VERM, 0.9); c.set_line_width(2)
    c.move_to(cx - 120, cy); c.line_to(cx - 6, cy); c.stroke()
    c.set_source_rgba(*VERD, 0.9)
    c.move_to(cx + 6, cy); c.line_to(cx + 120, cy); c.stroke()
    c.set_source_rgba(*BONE, 0.9); c.set_line_width(1.5)
    c.arc(cx, cy, 6, 0, math.tau); c.stroke()

    # vignette
    arr = np.ndarray(shape=(H, W), dtype=np.float32)
    # use numpy to build vignette mask then draw via surface
    yy, xx = np.mgrid[0:H, 0:W]
    nx = (xx - W / 2) / (W / 2); ny = (yy - H / 2) / (H / 2)
    v = np.clip(1.0 - 0.85 * (nx ** 2 + ny ** 2) * 0.55, 0.25, 1.0)
    img = np.ndarray(shape=(H, W, 4), dtype=np.uint8, buffer=surf.get_data())
    img[:, :, :3] = (img[:, :, :3].astype(np.float32) * v[..., None]).astype(np.uint8)
    surf.mark_dirty()
    save(surf, 'hero-observer', W, H)


# ----------------------------------------------------------------------------- plates (square-ish)
def plate_tangle(W=1400, H=1000, seed=11):
    """Left: an agent's trace as a tangled loop knot. Used for the 'Attention' chapter."""
    random.seed(seed)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(surf)
    c.set_source_rgba(*VOID, 1); c.paint()
    c.set_source_rgba(*BONE, 0.04); c.set_line_width(1)
    for x in range(0, W, 50):
        c.move_to(x, 0); c.line_to(x, H)
    for y in range(0, H, 100):
        c.move_to(0, y); c.line_to(W, y)
    c.stroke()
    cx, cy = W * 0.5, H * 0.5
    # one continuous path that spirals into a knot then exits
    c.set_line_width(3.2)
    pts = []
    for i in range(3200):
        t = i / 3200
        ang = t * math.tau * 6.5
        r = 420 * (1 - t) ** 1.3 + 22
        x = cx + math.cos(ang) * r * 1.35
        y = cy + math.sin(ang) * r * 0.78
        pts.append((x, y))
    for i, (x, y) in enumerate(pts):
        c.move_to(*pts[i - 1]) if i else c.move_to(x, y)
        c.line_to(x, y)
    grad = cairo.LinearGradient(0, 0, W, 0)
    grad.add_color_stop_rgba(0, *BONE, 0.35)
    grad.add_color_stop_rgba(0.5, *VERM, 0.95)
    grad.add_color_stop_rgba(1, *VERM, 0.9)
    c.set_source(grad); c.stroke()
    # center burned point
    rg = cairo.RadialGradient(cx, cy, 2, cx, cy, 160)
    rg.add_color_stop_rgba(0, *VERM, 0.6); rg.add_color_stop_rgba(1, *VERM, 0)
    c.set_source(rg); c.paint()
    c.set_source_rgba(*BONE, 0.9); c.arc(cx, cy, 4, 0, math.tau); c.fill()
    save(surf, 'plate-loop', W, H)


def plate_ledger(W=1400, H=1000):
    """A hash chain: blocks joined by links, one link highlighted (tamper-evident)."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(surf)
    c.set_source_rgba(*VOID, 1); c.paint()
    n = 7
    bw, bh = 140, 220
    gap = (W - 2 * 110 - n * bw) / (n - 1)
    y = H * 0.5 - bh / 2
    for i in range(n):
        x = 140 + i * (bw + gap)
        hot = i == 4
        c.set_source_rgba(*(VERM if hot else BRASS), 0.95 if hot else 0.9)
        c.set_line_width(2.4)
        c.rectangle(x, y, bw, bh); c.stroke()
        c.set_source_rgba(*(VERM if hot else BRASS), 0.06 if hot else 0.035)
        c.rectangle(x, y, bw, bh); c.fill()
        # hash texture
        c.set_source_rgba(*(VERM if hot else BONE), 0.75)
        c.set_line_width(1.6)
        for k in range(7):
            xx = x + 14 + k * 19
            c.move_to(xx, y + 26); c.line_to(xx + (8 if (k + i) % 3 else -4), y + bh - 56); c.stroke()
        c.set_source_rgba(*BONE, 0.8)
        c.set_line_width(1.4)
        c.rectangle(x + 12, y + bh - 36, bw - 24, 14); c.stroke()
        if i < n - 1:
            # link
            c.set_source_rgba(*BRASS, 0.7)
            c.set_line_width(1.6)
            c.move_to(x + bw, y + bh / 2); c.line_to(x + bw + gap, y + bh / 2); c.stroke()
            c.set_line_width(1)
            for s in range(3):
                c.arc(x + bw + gap / 2, y + bh / 2, 6 + s * 5, 0, math.tau); c.stroke()
    # caption hairlines
    c.set_source_rgba(*BRASS, 0.7); c.set_line_width(1.2)
    c.move_to(110, y + bh + 70); c.line_to(W - 110, y + bh + 70); c.stroke()
    c.move_to(110, y - 70); c.line_to(W - 110, y - 70); c.stroke()
    save(surf, 'plate-ledger', W, H)


def plate_verdict(W=1400, H=1000):
    """A claim splitting into three verdicts: pass (entailed), unverified, contradicted."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(surf)
    c.set_source_rgba(*VOID, 1); c.paint()
    sx, sy = 200, H * 0.5
    c.set_source_rgba(*BONE, 0.9); c.arc(sx, sy, 7, 0, math.tau); c.fill()
    outs = [(W - 220, H * 0.2, VERD, 'entailed'), (W - 220, H * 0.5, BRASS, 'unverified'), (W - 220, H * 0.8, VERM, 'contradicted')]
    for (ex, ey, col, _) in outs:
        c.set_source_rgba(*col, 0.9); c.set_line_width(2)
        c.move_to(sx, sy)
        mx = (sx + ex) / 2
        c.curve_to(mx, sy, mx, ey, ex, ey)
        c.set_source_rgba(*col, 0.18); c.set_line_width(9); c.stroke_preserve()
        c.set_source_rgba(*col, 0.9); c.set_line_width(2); c.stroke()
        c.set_source_rgba(*col, 1); c.arc(ex, ey, 7, 0, math.tau); c.fill()
        c.set_line_width(1)
        c.arc(ex, ey, 18, 0, math.tau); c.stroke()
    save(surf, 'plate-verdict', W, H)


def plate_cover(W=1600, H=1000):
    """Open Graph cover: wordmark + aperture."""
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(surf)
    c.set_source_rgba(*VOID, 1); c.paint()
    cx, cy = W * 0.78, H * 0.5
    rg = cairo.RadialGradient(cx, cy, 10, cx, cy, 380)
    rg.add_color_stop_rgba(0, *BRASS, 0.25); rg.add_color_stop_rgba(1, *BRASS, 0)
    c.set_source(rg); c.paint()
    for r, a in ((150, 0.8), (128, 0.45), (196, 0.3)):
        c.set_source_rgba(*BRASS, a); c.set_line_width(2)
        c.arc(cx, cy, r, 0, math.tau); c.stroke()
    for i in range(72):
        a = i * math.tau / 72
        r1 = 150 + (16 if i % 6 == 0 else 7)
        c.set_source_rgba(*BRASS, 0.8 if i % 6 == 0 else 0.45); c.set_line_width(1.5)
        c.move_to(cx + math.cos(a) * 150, cy + math.sin(a) * 150)
        c.line_to(cx + math.cos(a) * r1, cy + math.sin(a) * r1); c.stroke()
    c.set_source_rgba(*VERM, 0.9); c.set_line_width(2)
    c.move_to(0, cy); c.line_to(cx - 8, cy); c.stroke()
    c.set_source_rgba(*VERD, 0.9)
    c.move_to(cx + 8, cy); c.line_to(W, cy); c.stroke()
    save(surf, 'cover', W, H)


if __name__ == '__main__':
    which = sys.argv[1:] or ['hero', 'loop', 'ledger', 'verdict', 'cover']
    if 'hero' in which: hero()
    if 'loop' in which: plate_tangle()
    if 'ledger' in which: plate_ledger()
    if 'verdict' in which: plate_verdict()
    if 'cover' in which: plate_cover()
