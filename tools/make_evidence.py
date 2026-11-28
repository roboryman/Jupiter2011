#!/usr/bin/env python3
"""
RECOVERED IMAGES, DRAWN IN CODE  (tools/make_evidence.py)

Draws three of the "recovered" photos in img/evidence/ from scratch, so the
game does not ship images whose author or licence is unknown:

    wreck.jpg     Odyssey 9, down on the ice of Europa
    specimen.jpg  a Kies in a sample jar
    gunfire.jpg   07:31, someone shooting at something on the ice

Each scene is painted with simple shapes and noise, then given the same
"recovered footage" treatment as the other photos (washed-out colour, blur,
colour fringing, scanlines, grain, vignette).

    python3 tools/make_evidence.py      (needs Pillow and numpy)

Not needed to play the game: the JPEGs are committed.
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.environ.get('EVIDENCE_OUT') or os.path.join(os.path.dirname(__file__), '..', 'img', 'evidence')
MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'


# ------------------------------------------------------------------ helpers
def noise(h, w, scale, seed, octaves=4):
    """Smooth value noise in 0..1 (sum of upscaled random grids)."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w))
    amp, total = 1.0, 0.0
    for o in range(octaves):
        gh, gw = max(2, int(h / scale) + 2), max(2, int(w / scale) + 2)
        grid = Image.fromarray((rng.random((gh, gw)) * 255).astype(np.uint8))
        out += amp * np.asarray(grid.resize((w, h), Image.BICUBIC), dtype=float) / 255
        total += amp
        amp *= 0.5
        scale /= 2
    return out / total


def layer(w, h):
    """A transparent RGBA layer to draw shapes on."""
    return Image.new('RGBA', (w, h), (0, 0, 0, 0))


def over(base, top, blur=0):
    """Composite an RGBA layer over a float RGB array (0..1)."""
    if blur:
        top = top.filter(ImageFilter.GaussianBlur(blur))
    t = np.asarray(top, dtype=float) / 255
    a = t[..., 3:4]
    return base * (1 - a) + t[..., :3] * a


def g(v):
    """Grey 0..1 -> 0..255 tuple."""
    c = int(max(0, min(1, v)) * 255)
    return (c, c, c)


def rgb(r, gg, b, a=1.0):
    return (int(r * 255), int(gg * 255), int(b * 255), int(a * 255))


def recovered(arr, keep=0.25, blur=1.5, seed=0, lift=0.07):
    """The 'recovered footage' look shared by every photo in the game."""
    rng = np.random.default_rng(seed)
    h, w, _ = arr.shape
    lum = (arr * [0.3, 0.59, 0.11]).sum(axis=2, keepdims=True)
    arr = lum + (arr - lum) * keep
    img = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(img, dtype=float) / 255
    a = lift + a * (0.92 - lift)
    # colour fringing
    a[..., 0] = np.roll(a[..., 0], 2, axis=1)
    a[..., 2] = np.roll(a[..., 2], -1, axis=1)
    # a few torn lines
    for _ in range(6):
        y, n = rng.integers(0, h - 4), rng.integers(1, 4)
        a[y:y + n] = np.roll(a[y:y + n], rng.integers(-6, 7), axis=1)
    # scanlines, grain, vignette
    a[::2] *= 0.86
    a += rng.normal(0, 0.03, a.shape[:2])[..., None]
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    a *= np.clip(1.08 - 0.42 * d ** 2, 0.35, 1)[..., None]
    a[:, :2, 0] = np.maximum(a[:, :2, 0], 0.55)   # the red edge every tape has
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


# ------------------------------------------------------------------ THE WRECK
def wreck():
    W, H = 640, 518
    random.seed(11)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    hor = 200
    sky = 0.04 + 0.12 * np.clip(yy / hor, 0, 1)
    arr = np.repeat(sky[..., None], 3, axis=2)

    # Jupiter, huge and low on the right, lit from the left
    cx, cy, r = 760, 40, 300
    nx, ny = (xx - cx) / r, (yy - cy) / r
    inside = nx ** 2 + ny ** 2 < 1
    nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
    L = np.array([-0.85, 0.15, 0.5]); L /= np.linalg.norm(L)
    lit = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    bands = 0.72 + 0.28 * np.sin(ny * 26 + noise(H, W, 40, 3, 3) * 5)
    jup = (lit * bands)[..., None] * np.array([0.86, 0.76, 0.62])
    arr = np.where(inside[..., None], arr * 0.4 + jup, arr)

    # the ice: brighter towards the camera, cracked and lumpy
    tex = noise(H, W, 60, 5) * 0.6 + noise(H, W, 9, 6, 2) * 0.4
    ground = (0.34 + 0.3 * np.clip((yy - hor) / (H - hor), 0, 1)) * (0.75 + 0.5 * tex)
    ridge = hor + 12 * np.sin(xx / 70) + 18 * noise(1, W, 80, 7)[0] - 10
    gmask = yy > ridge
    arr = np.where(gmask[..., None], ground[..., None] * np.array([0.92, 0.95, 1.0]), arr)
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    for _ in range(26):   # cracks
        x, y = random.uniform(0, W), random.uniform(hor + 20, H)
        pts = [(x, y)]
        for _ in range(random.randint(3, 7)):
            x += random.uniform(-40, 40); y += random.uniform(-6, 10)
            pts.append((x, y))
        d.line(pts, fill=rgb(0.15, 0.16, 0.18, 0.7), width=random.choice([1, 1, 2]))
    arr = over(arr, lay, 0.8)

    # shadow under the hull
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    d.ellipse((60, 250, 600, 330), fill=rgb(0.05, 0.05, 0.06, 0.85))
    arr = over(arr, lay, 14)

    # the hull: a long cylinder on its side, nose crushed, back half torn open
    base = [(70, 210), (110, 150), (190, 118), (330, 112), (450, 130), (530, 170), (560, 215),
            (520, 262), (420, 282), (260, 290), (130, 276), (80, 250)]
    hull = []
    for i, (x0, y0) in enumerate(base):           # dent the outline
        x1, y1 = base[(i + 1) % len(base)]
        for t in (0, 0.33, 0.66):
            hull.append((x0 + (x1 - x0) * t + random.uniform(-6, 6), y0 + (y1 - y0) * t + random.uniform(-6, 6)))
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon(hull, fill=255)
    mask = np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), dtype=float)[..., None] / 255
    grime = 0.55 + 0.9 * noise(H, W, 16, 9, 4)
    shade = np.clip(0.5 - (yy - 112) / 260, 0.06, 0.5) * grime
    shade = np.clip(shade, 0.03, 0.62)[..., None]
    arr = arr * (1 - mask) + mask * shade * np.array([0.95, 0.96, 1.0])
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    for i in range(9):   # ribs
        x = 150 + i * 42
        d.line([(x, 118 + abs(i - 4) * 2), (x - 18, 284)], fill=rgb(0.06, 0.06, 0.07, 0.45), width=2)
    nose = [(96, 168), (128, 150), (150, 160), (176, 132), (196, 150), (188, 178), (210, 196), (176, 214), (150, 236), (128, 222), (98, 230), (112, 200)]
    d.polygon(nose, fill=rgb(0.02, 0.02, 0.025, 0.96))                                                      # crushed nose
    d.polygon([(430, 128), (470, 140), (500, 160), (480, 158), (470, 190), (458, 176), (446, 214), (432, 186), (420, 222), (405, 160)],
              fill=rgb(0.02, 0.02, 0.03, 0.95))                                                             # torn open
    for (x, y) in ((470, 140), (455, 178), (436, 190)):                                                     # bent plates
        d.polygon([(x, y), (x + random.uniform(14, 26), y - random.uniform(6, 14)), (x + random.uniform(4, 12), y + random.uniform(4, 10))],
                  fill=rgb(0.32, 0.33, 0.35, 0.9))
    for _ in range(60):   # scorch and scratches
        x, y = random.uniform(110, 540), random.uniform(120, 280)
        d.line([(x, y), (x + random.uniform(-25, 25), y + random.uniform(-4, 4))], fill=rgb(0.04, 0.04, 0.05, 0.5), width=1)
    arr = over(arr, lay, 0.9)

    # a solar panel snapped off and stuck in the ice, and debris
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    panel = [(470, 300), (600, 262), (618, 330), (488, 372)]
    d.polygon(panel, fill=rgb(0.2, 0.22, 0.27))
    for t in np.linspace(0, 1, 7)[1:-1]:
        a0 = (470 + 130 * t, 300 - 38 * t); a1 = (488 + 130 * t, 372 - 42 * t)
        d.line([a0, a1], fill=rgb(0.5, 0.52, 0.56, 0.7), width=1)
    for t in np.linspace(0, 1, 4)[1:-1]:
        d.line([(470 + 18 * t, 300 + 72 * t), (600 + 18 * t, 262 + 68 * t)], fill=rgb(0.5, 0.52, 0.56, 0.7), width=1)
    for _ in range(22):
        x, y, s = random.uniform(40, 600), random.uniform(290, 500), random.uniform(3, 14)
        pts = [(x + s * math.cos(a) * random.uniform(0.5, 1.2), y + s * 0.5 * math.sin(a) * random.uniform(0.5, 1.2))
               for a in np.linspace(0, 2 * math.pi, 6)[:-1]]
        d.polygon(pts, fill=rgb(*([random.uniform(0.08, 0.2)] * 3), 0.85))
    arr = over(arr, lay, 0.9)

    # ice dust drifted against the hull, and a haze over everything
    drift = np.exp(-((yy - 292) / 18) ** 2) * (xx > 60) * (xx < 580) * noise(H, W, 30, 12, 3)
    arr = arr + (drift * 0.22)[..., None]
    arr = arr * 0.85 + 0.05
    return recovered(arr, keep=0.18, blur=2.1, seed=1, lift=0.09)


# ------------------------------------------------------------------ THE SPECIMEN
def creature(W, H, seed):
    """The Kies in the jar, drawn upright on its own layer (rotated later)."""
    random.seed(seed)
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    teeth = layer(W, H); dt = ImageDraw.Draw(teeth)
    # tendrils first, behind the body: thick, red, lined with small teeth
    starts = [(282, 196, -1), (360, 200, 1), (300, 262, -1), (338, 282, 1), (312, 330, -1), (330, 356, 1), (270, 160, -1)]
    for (sx, sy, side) in starts:
        ph, length = random.uniform(0, 6), random.uniform(110, 170)
        pts = []
        for i in range(48):
            t = i / 47
            pts.append((sx + side * length * t * 0.85 + 18 * math.sin(ph + t * 7),
                        sy + length * t * 0.5 + 14 * math.cos(ph + t * 5), 17 * (1 - t) + 3))
        for i in range(len(pts) - 1):
            (x0, y0, w0), (x1, y1, _) = pts[i], pts[i + 1]
            d.line([(x0, y0), (x1, y1)], fill=rgb(0.5, 0.07, 0.06), width=int(w0))
            if i % 3 == 1:
                ang = math.atan2(y1 - y0, x1 - x0) + math.pi / 2
                for sgn in (-1, 1):
                    bx, by = x0 + sgn * math.cos(ang) * w0 / 2, y0 + sgn * math.sin(ang) * w0 / 2
                    tx, ty = bx + sgn * math.cos(ang) * 6, by + sgn * math.sin(ang) * 6
                    dt.polygon([(bx - 2, by), (bx + 2, by), (tx, ty)], fill=rgb(0.7, 0.66, 0.56))
    flesh = rgb(0.46, 0.31, 0.29)
    d.rectangle((308, 214, 336, 380), fill=flesh)                       # the shaft
    for y0, y1, x1 in ((330, 346, 368), (354, 366, 356), (370, 380, 372)):
        d.rectangle((336, y0, x1, y1), fill=flesh)                      # the bit
    d.ellipse((250, 104, 394, 244), fill=flesh)                         # the bow: the head
    d.ellipse((292, 162, 352, 222), fill=rgb(0.05, 0.01, 0.01))         # the hole: the mouth
    for k in range(18):                                                  # teeth all the way round
        a = k / 18 * 2 * math.pi
        bx, by = 322 + 31 * math.cos(a), 192 + 31 * math.sin(a)
        tx, ty = 322 + 18 * math.cos(a), 192 + 18 * math.sin(a)
        dt.polygon([(bx + 3.5 * math.sin(a), by - 3.5 * math.cos(a)), (bx - 3.5 * math.sin(a), by + 3.5 * math.cos(a)), (tx, ty)],
                   fill=rgb(0.78, 0.74, 0.62))
    for ex, ey, er in ((286, 140, 10), (356, 134, 8)):                  # two eyes, not quite level
        d.ellipse((ex - er, ey - er * 0.75, ex + er, ey + er * 0.75), fill=rgb(0.62, 0.62, 0.55))
        d.ellipse((ex - er * 0.35, ey - er * 0.35, ex + er * 0.35, ey + er * 0.35), fill=rgb(0.1, 0.08, 0.06))
    lay.alpha_composite(teeth)
    return lay


def specimen():
    W, H = 640, 479
    random.seed(23)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    arr = np.repeat((0.05 + 0.05 * noise(H, W, 120, 2))[..., None], 3, axis=2) * np.array([0.9, 1.0, 1.0])
    # a strip light on the right, and the bench
    arr += np.exp(-((xx - 560) / 26) ** 2)[..., None] * 0.3 * np.clip(1 - yy / 380, 0, 1)[..., None]
    bench = yy > 392
    arr = np.where(bench[..., None], (0.2 + 0.08 * noise(H, W, 30, 4))[..., None] * np.array([0.9, 0.95, 1.0]), arr)

    jx0, jx1, jy0, jy1 = 175, 465, 70, 410
    jar = Image.new('L', (W, H), 0)
    ImageDraw.Draw(jar).rounded_rectangle((jx0 + 4, jy0 + 30, jx1 - 4, jy1 - 4), radius=26, fill=255)
    jm = np.asarray(jar, dtype=float)[..., None] / 255
    # the liquid
    arr = arr * (1 - jm) + jm * (np.array([0.14, 0.2, 0.16]) * (0.8 + 0.4 * noise(H, W, 50, 13))[..., None])

    # the Kies, tilted, half-floating, with skin
    body = creature(W, H, 29).rotate(-13, resample=Image.BICUBIC, center=(322, 240), translate=(4, 6))
    b = np.asarray(body, dtype=float) / 255
    skin = (0.7 + 0.6 * noise(H, W, 7, 31, 3))[..., None]
    lightk = np.clip(1.25 - (xx - 240) / 300, 0.5, 1.2)[..., None]
    col = b[..., :3] * skin * lightk
    a = b[..., 3:4] * jm
    arr = arr * (1 - a) + col * a

    # murk: the liquid is not clean, and things float in it
    murk = noise(H, W, 26, 41, 3)
    arr = arr * (1 - jm * 0.35) + jm * 0.35 * (np.array([0.16, 0.22, 0.17]) * (0.6 + 0.8 * murk)[..., None])
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    for _ in range(90):
        x, y, r = random.uniform(jx0 + 10, jx1 - 10), random.uniform(jy0 + 40, jy1 - 10), random.uniform(0.6, 2.6)
        d.ellipse((x - r, y - r, x + r, y + r), fill=rgb(0.7, 0.72, 0.66, random.uniform(0.2, 0.6)))
    arr = over(arr, lay, 0.8)

    # the glass: rim, lid, highlights, a label
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    d.rounded_rectangle((jx0, jy0, jx1, jy1), radius=30, outline=rgb(0.7, 0.75, 0.76, 0.6), width=4)
    d.rectangle((jx0 - 8, jy0 - 34, jx1 + 8, jy0 + 6), fill=rgb(0.13, 0.14, 0.15))
    for y in range(jy0 - 30, jy0 + 4, 6):
        d.line([(jx0 - 8, y), (jx1 + 8, y)], fill=rgb(0.26, 0.27, 0.29), width=1)
    d.rectangle((jx0 + 12, jy0 + 20, jx0 + 24, jy1 - 30), fill=rgb(1, 1, 1, 0.16))
    d.rectangle((jx1 - 30, jy0 + 30, jx1 - 25, jy1 - 60), fill=rgb(1, 1, 1, 0.09))
    d.rectangle((215, 362, 425, 398), fill=rgb(0.72, 0.72, 0.66, 0.9))
    try:
        d.text((226, 365), 'EUROPA  S-07', font=ImageFont.truetype(MONO, 15), fill=rgb(0.1, 0.1, 0.1))
        d.text((226, 382), 'BIO  \u00b7  DO NOT OPEN', font=ImageFont.truetype(MONO, 11), fill=rgb(0.15, 0.15, 0.15))
    except OSError:
        pass
    arr = over(arr, lay, 0.9)
    return recovered(arr, keep=0.5, blur=2.0, seed=2, lift=0.06)


# ------------------------------------------------------------------ 07:31
def gunfire():
    W, H = 640, 441
    random.seed(31)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    hor = 175
    arr = np.repeat((0.02 + 0.03 * np.clip(yy / hor, 0, 1))[..., None], 3, axis=2)
    tex = noise(H, W, 40, 8)
    ground = (0.07 + 0.09 * np.clip((yy - hor) / (H - hor), 0, 1)) * (0.7 + 0.6 * tex)
    arr = np.where((yy > hor + 6 * np.sin(xx / 50))[..., None], ground[..., None] * np.array([0.9, 0.95, 1.05]), arr)

    # the muzzle flash lights the ice around it
    mx, my = 214, 252
    dist = np.sqrt((xx - mx) ** 2 + ((yy - my) * 1.4) ** 2)
    arr += (np.exp(-dist / 120) * 0.55)[..., None] * np.array([1.0, 0.75, 0.45])

    # things on the ice: small, key-shaped, all looking at the light
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    eyes = layer(W, H); de = ImageDraw.Draw(eyes)
    for _ in range(34):
        x = random.uniform(300, 630); y = random.uniform(hor + 8, 330)
        s = 0.45 + (y - hor) / 160
        c = rgb(0.03, 0.03, 0.04, 0.95)
        d.ellipse((x - 9 * s, y - 22 * s, x + 9 * s, y - 4 * s), fill=c)
        d.rectangle((x - 2.5 * s, y - 6 * s, x + 2.5 * s, y + 14 * s), fill=c)
        d.rectangle((x + 2.5 * s, y + 6 * s, x + 7 * s, y + 10 * s), fill=c)
        for ex in (-3.5, 3.5):
            de.ellipse((x + ex * s - 1.4 * s, y - 15 * s - 1.4 * s, x + ex * s + 1.4 * s, y - 15 * s + 1.4 * s), fill=rgb(1, 0.35, 0.25))
    arr = over(arr, lay, 1.2)

    # tracers
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    for _ in range(7):
        y1 = random.uniform(190, 300)
        x0 = mx + random.uniform(40, 120)
        d.line([(x0, my + (y1 - my) * 0.2), (x0 + random.uniform(90, 200), my + (y1 - my) * 0.7)], fill=rgb(1, 0.85, 0.55, 0.85), width=2)
    arr = over(arr, lay, 1.5)

    # the one shooting: a suited figure from behind, lit along one side
    lay = layer(W, H); d = ImageDraw.Draw(lay)
    c = rgb(0.03, 0.03, 0.035)
    d.ellipse((70, 150, 150, 232), fill=c)                     # helmet
    d.rounded_rectangle((52, 205, 168, 330), radius=26, fill=c)  # body and pack
    d.rounded_rectangle((60, 320, 104, 441), radius=12, fill=c)  # legs
    d.rounded_rectangle((116, 320, 160, 441), radius=12, fill=c)
    d.polygon([(150, 228), (214, 240), (216, 258), (150, 262)], fill=c)  # arm and gun
    d.rectangle((180, 238, 220, 254), fill=c)
    rim = layer(W, H); dr = ImageDraw.Draw(rim)
    dr.arc((70, 150, 150, 232), -80, 40, fill=rgb(1, 0.78, 0.5, 0.8), width=3)
    dr.line([(168, 232), (168, 320)], fill=rgb(1, 0.78, 0.5, 0.6), width=3)
    arr = over(arr, lay, 1.3)
    arr = over(arr, rim, 2.0)

    # the flash itself, blown out
    fl = np.exp(-np.sqrt((xx - 228) ** 2 + ((yy - my) * 1.8) ** 2) / 18)
    star = np.exp(-np.abs(yy - my) / 2.5) * np.exp(-np.abs(xx - 228) / 70) + np.exp(-np.abs(xx - 228) / 2.5) * np.exp(-np.abs(yy - my) / 30)
    arr += ((fl * 1.6 + star * 0.8)[..., None]) * np.array([1.0, 0.9, 0.7])

    img = recovered(arr, keep=0.3, blur=1.5, seed=3)
    # the camera's own date stamp
    d = ImageDraw.Draw(img)
    try:
        f = ImageFont.truetype(MONO, 16)
        d.text((22, 18), 'REC', font=f, fill=(235, 235, 225))
        d.ellipse((62, 22, 72, 32), fill=(220, 60, 50))
        d.text((W - 160, H - 36), '07:31:12', font=f, fill=(235, 235, 225))
        d.text((W - 160, H - 56), 'CAM 2  EVA', font=ImageFont.truetype(MONO, 12), fill=(200, 200, 190))
    except OSError:
        pass
    return img.filter(ImageFilter.GaussianBlur(0.6))


if __name__ == '__main__':
    for name, fn in (('wreck', wreck), ('specimen', specimen), ('gunfire', gunfire)):
        path = os.path.join(OUT, name + '.jpg')
        fn().save(path, quality=74, optimize=True, progressive=True)
        print('wrote', os.path.relpath(path))
