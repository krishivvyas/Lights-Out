"""Seamless 512x512 low-contrast watercolour textures (multiplied over room colours in-game),
a rug, and a wall-decor sprite atlas."""
from common import *  # noqa: F401,F403
import numpy as np
from PIL import Image

S = 512


def detail(p, mean=0.93, spread=0.07, warm=(1.0, 0.985, 0.955), tile=True):
    """paint -> near-white multiply map: luminance re-centred to `mean`, contrast clamped to ±spread"""
    lum = p.img.mean(axis=2)
    if tile:
        lum = make_tileable(lum)
    z = (lum - lum.mean()) / (lum.std() + 1e-6)
    v = np.clip(mean + z * spread / 2.2, mean - spread * 1.6, 1.0)
    rgb = np.clip(v[..., None] * np.array(warm, np.float32), 0, 1)
    return Image.fromarray((rgb * 255).astype(np.uint8), "RGB")


def wood():
    p = Watercolor(S, S, seed=101, paper_tone=PAPER_HEX)
    p.paper()
    plank_h = S // 8
    for row in range(8):
        y0 = row * plank_h
        off = (row * 197) % S
        joints = [off, (off + S // 2 + 40) % S]
        tone = hexc("#c9a27a") * (0.9 + 0.2 * p.rng.random())
        band = ((p.YY >= y0 + 2) & (p.YY < y0 + plank_h - 2)).astype(np.float32)
        p.glaze(p.soften(band, 1.0, 0.1), tone, 0.35 + 0.15 * p.rng.random(), edge=0.5, gran=0.5, variation=0.4)
        # grain streaks
        for _ in range(5):
            yy = y0 + p.rng.uniform(6, plank_h - 6)
            xs = np.linspace(-20, S + 20, 12)
            ys = yy + np.cumsum(p.rng.normal(0, 1.2, 12))
            p.stroke(np.stack([xs, ys], 1), p.rng.uniform(1.5, 3), hexc("#8a6040"), strength=0.25, dry=0.5)
        for jx in joints:
            p.line([(jx, y0 + 1), (jx, y0 + plank_h - 1)], 2.0, hexc("#5a3e2c"), 0.5)
        p.line([(-5, y0 + 1), (S + 5, y0 + 1)], 2.2, hexc("#5a3e2c"), 0.45)
    save(detail(p, 0.9, 0.09, (1.0, 0.975, 0.94), tile=False), "tex-floor-wood.webp", quality=82)


def tiles():
    p = Watercolor(S, S, seed=202, paper_tone=PAPER_HEX)
    p.paper()
    n = 4
    c = S // n
    for i in range(n):
        for j in range(n):
            m = np.zeros((S, S), np.float32)
            m[j * c + 4:(j + 1) * c - 4, i * c + 4:(i + 1) * c - 4] = 1
            p.glaze(p.soften(m, 1.5, 0.15), hexc("#b9c7c4") * (0.92 + 0.12 * p.rng.random()), 0.45, edge=0.8, gran=0.4, variation=0.35)
    for k in range(n + 1):
        p.line([(k * c, -4), (k * c, S + 4)], 3, hexc("#7c8784"), 0.5)
        p.line([(-4, k * c), (S + 4, k * c)], 3, hexc("#7c8784"), 0.5)
    save(detail(p, 0.92, 0.08, (0.985, 0.995, 1.0), tile=False), "tex-floor-tile.webp", quality=82)


def grass():
    p = Watercolor(S, S, seed=606, paper_tone=PAPER_HEX)
    p.paper()
    for _ in range(26):
        x, y = p.rng.uniform(0, S, 2)
        p.glaze(blob(p, x, y, p.rng.uniform(50, 120), p.rng.uniform(40, 90), rough=0.3, soft=14, ragged=0.5), hexc("#7fa57a"), 0.35, edge=0.5, gran=0.4)
    for _ in range(230):  # little tufts of three blades
        x, y = p.rng.uniform(0, S, 2)
        for a in (-0.5, 0.0, 0.5):
            L = p.rng.uniform(9, 17)
            p.line([(x, y), (x + np.sin(a) * L * 0.7, y - L)], 2.2, hexc("#3f6a4a"), 0.55)
    save(detail(p, 0.86, 0.14, (0.97, 1.0, 0.95)), "tex-grass.webp", quality=80)


def plaster():
    p = Watercolor(S, S, seed=303, paper_tone=PAPER_HEX)
    p.paper()
    for _ in range(14):
        x, y = p.rng.uniform(0, S, 2)
        p.glaze(blob(p, x, y, p.rng.uniform(60, 160), p.rng.uniform(40, 120), rough=0.3, soft=18, ragged=0.5),
                hexc("#d8cbb6"), 0.35, edge=0.6, gran=0.5, bloom=1)
    p.glaze(np.ones((S, S), np.float32), hexc("#e8dfd0"), 0.3, edge=0, gran=0.8, variation=0.5)
    save(detail(p, 0.95, 0.06), "tex-wall.webp", quality=80)


def rug():
    R = 512
    p = Watercolor(R, R, seed=404, paper_tone=PAPER_HEX)
    p.paper()
    c = R / 2
    outer = blob(p, c, c, R * 0.46, R * 0.46, rough=0.03, soft=2, ragged=0.15)
    p.glaze(outer, hexc("#c4574a"), 0.8, edge=0.7, gran=0.5, variation=0.3)
    for k, (rr, col) in enumerate([(0.38, "#e8b04e"), (0.32, "#7a4a8c"), (0.24, "#e9d9b8"), (0.12, "#c4574a")]):
        ring = blob(p, c, c, R * rr, R * rr, rough=0.03, soft=2, ragged=0.15)
        p.lift(ring, 0.5)
        p.glaze(ring, hexc(col), 0.75, edge=0.7, gran=0.4)
    # little diamonds around the middle band
    for a in np.linspace(0, 2 * np.pi, 16, endpoint=False):
        x, y = c + np.cos(a) * R * 0.28, c + np.sin(a) * R * 0.28
        d = R * 0.025
        p.glaze(poly(p, [(x, y - d), (x + d, y), (x, y + d), (x - d, y)], soft=1), hexc("#e8b04e"), 0.8, edge=0.5)
    im = to_rgb(p).convert("RGBA")
    a = np.asarray(im).copy()
    a[..., 3] = (np.clip(outer * 1.3, 0, 1) * 255).astype(np.uint8)
    save(Image.fromarray(a, "RGBA"), "rug-round.webp", quality=82, size=(256, 256))


def decor():
    """five wall-decor sprites in one 640x128 atlas: clock, calendar, photo, poster, mirror"""
    C = 256
    p = Watercolor(C * 5, C, seed=505, paper_tone=PAPER_HEX)
    p.paper()
    alpha = np.zeros((C, C * 5), np.float32)

    def frame(x0, y0, x1, y1, col, strength=0.85):
        m = poly(p, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], soft=1.2, ragged=0.08)
        p.glaze(m, hexc(col), strength, edge=0.7, gran=0.4)
        return m

    # 0 wall clock
    cx = C * 0.5
    m = ellipse(p, cx, C / 2, C * 0.42, C * 0.42, 1.5)
    p.glaze(m, hexc("#7a4a33"), 0.85, edge=0.6, gran=0.4)
    face = ellipse(p, cx, C / 2, C * 0.34, C * 0.34, 1.5)
    p.lift(face, 1.0)
    p.glaze(face, MOON_CREAM, 0.7, edge=0.4)
    for k in range(12):
        a = k / 12 * 2 * np.pi
        p.line([(cx + np.cos(a) * C * 0.28, C / 2 + np.sin(a) * C * 0.28), (cx + np.cos(a) * C * 0.31, C / 2 + np.sin(a) * C * 0.31)], 3, INK, 0.8)
    p.line([(cx, C / 2), (cx, C / 2 - C * 0.22)], 5, INK, 0.9)
    p.line([(cx, C / 2), (cx + C * 0.14, C / 2 + C * 0.06)], 5, INK, 0.9)
    alpha = np.maximum(alpha, m)

    # 1 calendar
    x = C * 1
    m = frame(x + C * 0.2, C * 0.12, x + C * 0.8, C * 0.9, "#f3ead6", 0.5)
    frame(x + C * 0.2, C * 0.12, x + C * 0.8, C * 0.36, "#d9573f", 0.85)
    for r in range(4):
        for k in range(5):
            gx, gy = x + C * (0.27 + k * 0.105), C * (0.46 + r * 0.11)
            p.glaze(ellipse(p, gx, gy, 6, 6, 1), INK, 0.5)
    p.line([(x + C * 0.5, C * 0.05), (x + C * 0.5, C * 0.14)], 3, INK, 0.8)
    alpha = np.maximum(alpha, m)

    # 2 photo frame (two little stick people + moon)
    x = C * 2
    m = frame(x + C * 0.15, C * 0.15, x + C * 0.85, C * 0.85, "#b8864e", 0.9)
    inner = poly(p, [(x + C * 0.24, C * 0.24), (x + C * 0.76, C * 0.24), (x + C * 0.76, C * 0.76), (x + C * 0.24, C * 0.76)], soft=1)
    p.lift(inner, 1.0)
    p.glaze(inner, PERIWINKLE, 0.6, edge=0.6, gran=0.5)
    p.glaze(ellipse(p, x + C * 0.62, C * 0.36, 16, 16, 1), MOON_CREAM, 0.9)
    for k, col in enumerate(["#f2a65a", "#6fb3e0"]):
        bx = x + C * (0.38 + 0.16 * k)
        p.glaze(blob(p, bx, C * 0.62, 18, 26, soft=1.5), hexc(col), 0.85, edge=0.6)
        p.glaze(ellipse(p, bx, C * 0.5, 12, 12, 1), hexc("#f3c9a5"), 0.85)
    alpha = np.maximum(alpha, m)

    # 3 poster (moon + stars)
    x = C * 3
    m = frame(x + C * 0.22, C * 0.08, x + C * 0.78, C * 0.92, "#3a4c9a", 0.85)
    p.glaze(poly(p, [(x + C * 0.22, C * 0.08), (x + C * 0.78, C * 0.08), (x + C * 0.78, C * 0.5), (x + C * 0.22, C * 0.5)]), MIDNIGHT, 0.6, edge=0.3)
    moon = ellipse(p, x + C * 0.5, C * 0.42, 34, 34, 1.5)
    p.lift(moon, 1.0)
    p.glaze(moon, HONEY, 0.8, edge=0.5)
    for _ in range(9):
        sx, sy = x + p.rng.uniform(C * 0.27, C * 0.73), p.rng.uniform(C * 0.14, C * 0.85)
        p.lift(ellipse(p, sx, sy, 3.5, 3.5, 0.8), 1.0)
    alpha = np.maximum(alpha, m)

    # 4 round mirror
    x = C * 4
    m = ellipse(p, x + C * 0.5, C * 0.5, C * 0.3, C * 0.4, 1.5)
    p.glaze(m, hexc("#c49a5a"), 0.85, edge=0.6)
    gl = ellipse(p, x + C * 0.5, C * 0.5, C * 0.24, C * 0.34, 1.5)
    p.lift(gl, 1.0)
    p.glaze(gl, hexc("#bcd2e6"), 0.6, edge=0.7, gran=0.3)
    sheen = poly(p, [(x + C * 0.38, C * 0.3), (x + C * 0.46, C * 0.26), (x + C * 0.6, C * 0.66), (x + C * 0.52, C * 0.7)], soft=4)
    p.lift(sheen, 0.7)
    alpha = np.maximum(alpha, m)

    im = to_rgb(p).convert("RGBA")
    a = np.asarray(im).copy()
    a[..., 3] = (np.clip(alpha * 1.2, 0, 1) * 255).astype(np.uint8)
    save(Image.fromarray(a, "RGBA"), "decor-atlas.webp", quality=84, size=(640, 128))


if __name__ == "__main__":
    wood()
    tiles()
    grass()
    plaster()
    rug()
    decor()
