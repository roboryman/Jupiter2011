#!/usr/bin/env python3
"""
RECOVERED PHOTOS  (tools/treat_photo.py)

Turns a source image into one of the game's "recovered" photos in
img/evidence/: crops it, scales it to the game's size, and gives it the look
every photo shares (washed-out colour, blur, colour fringing, torn lines,
scanlines, grain, vignette, a red edge).

    python3 tools/treat_photo.py SOURCE OUT.jpg [--crop X0,Y0,X1,Y1] [--keep 0.25]
                                               [--blur 0.8] [--width 640] [--seed 1]

    --crop   the part of SOURCE to keep, in pixels (default: all of it)
    --keep   how much of the original colour survives, 0..1 (default 0.25)
    --blur   softness before the grain (default 0.8; lower for small sources)
    --width  output width in pixels (default 640, the size the game expects)

Needs Pillow and numpy. Not needed to play the game: the JPEGs are committed.
Credit every source image in img/evidence/CREDITS.md.
"""
import argparse

import numpy as np
from PIL import Image, ImageFilter


def recovered(arr, keep=0.25, blur=0.8, seed=0, lift=0.07):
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


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('source')
    p.add_argument('out')
    p.add_argument('--crop', help='X0,Y0,X1,Y1')
    p.add_argument('--keep', type=float, default=0.25)
    p.add_argument('--blur', type=float, default=0.8)
    p.add_argument('--width', type=int, default=640)
    p.add_argument('--seed', type=int, default=1)
    a = p.parse_args()

    img = Image.open(a.source).convert('RGB')
    if a.crop:
        img = img.crop(tuple(int(v) for v in a.crop.split(',')))
    h = round(img.height * a.width / img.width)
    img = img.resize((a.width, h), Image.LANCZOS)
    arr = np.asarray(img, dtype=float) / 255
    recovered(arr, keep=a.keep, blur=a.blur, seed=a.seed).save(a.out, quality=84, optimize=True)
    print('wrote', a.out, f'{a.width}x{h}')


if __name__ == '__main__':
    main()
