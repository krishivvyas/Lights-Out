"""The night-owl kid in watercolour: owl-eared pyjama hood, chunky body, torch badge.
kid(p, cx, ground_y, s, colour) paints one and returns its silhouette mask (for alpha)."""
from common import *  # noqa: F401,F403
import numpy as np

SKIN = hexc("#f3c9a5")
BLUSH = hexc("#e88a7a")


def shade(c, k):
    return np.clip(c * k, 0, 1)


def kid(p, cx, gy, s, colour, facing=0.0, mood="smile", torch=True, eyes_only=False):
    """s = total height in px. facing -1..1 shifts the face sideways. Returns silhouette mask."""
    col = hexc(colour) if isinstance(colour, str) else colour
    hr = s * 0.30                       # hood radius
    hx, hy = cx, gy - s + hr * 1.05     # hood centre
    bw, bh = s * 0.30, s * 0.40         # body half-width, height
    by = gy - bh * 0.55
    fx = hx + facing * hr * 0.18

    # silhouette pieces
    body = blob(p, cx, by, bw, bh * 0.62, rough=0.05, soft=1.6, ragged=0.12)
    feet = np.maximum(ellipse(p, cx - bw * 0.5, gy - s * 0.035, s * 0.11, s * 0.055, 1.2),
                      ellipse(p, cx + bw * 0.5, gy - s * 0.035, s * 0.11, s * 0.055, 1.2))
    arms = np.maximum(blob(p, cx - bw * 0.98, by - bh * 0.05, s * 0.07, s * 0.13, rot=0.35, rough=0.05, soft=1.2),
                      blob(p, cx + bw * 0.98, by - bh * 0.05, s * 0.07, s * 0.13, rot=-0.35, rough=0.05, soft=1.2))
    hood = ellipse(p, hx, hy, hr, hr * 0.94, 1.6)
    ears = np.maximum(poly(p, [(hx - hr * 0.85, hy - hr * 0.35), (hx - hr * 0.78, hy - hr * 1.32), (hx - hr * 0.28, hy - hr * 0.86)], soft=1.2),
                      poly(p, [(hx + hr * 0.85, hy - hr * 0.35), (hx + hr * 0.78, hy - hr * 1.32), (hx + hr * 0.28, hy - hr * 0.86)], soft=1.2))
    sil = np.clip(body + feet + arms + hood + ears, 0, 1)
    p.lift(sil, 1.0)  # paint on clean paper even over a dark backdrop

    # paint: pyjama base, darker rim on the shadow side, belly patch
    p.glaze(np.clip(body + arms + hood + ears, 0, 1), col, 0.92, edge=0.7, gran=0.35, variation=0.2)
    side = np.clip((p.XX - cx) / (s * 0.35), 0, 1)
    p.glaze(np.clip(body + arms + hood, 0, 1) * side, shade(col, 0.55), 0.35, edge=0.2, gran=0.4)
    p.glaze(feet, shade(col, 0.6), 0.9, edge=0.6)
    belly = ellipse(p, cx, by + bh * 0.08, bw * 0.58, bh * 0.4, 1.5)
    p.lift(belly, 0.55)
    # inner ear tufts
    for sx in (-1, 1):
        tuft = poly(p, [(hx + sx * hr * 0.72, hy - hr * 0.55), (hx + sx * hr * 0.74, hy - hr * 1.12), (hx + sx * hr * 0.42, hy - hr * 0.8)], soft=1)
        p.glaze(tuft, shade(col, 0.6), 0.6, edge=0.4)

    # face
    face = ellipse(p, fx, hy + hr * 0.1, hr * 0.74, hr * 0.68, 1.5)
    p.lift(face, 1.0)
    p.glaze(face, SKIN, 0.85, edge=0.45, gran=0.2)
    ex = hr * 0.3
    ey = hy + hr * 0.02
    er = max(1.8, hr * (0.12 if mood != "scared" else 0.15))
    for sx in (-1, 1):
        x = fx + sx * ex
        if mood == "sleepy":
            p.line([(x - er, ey), (x, ey + er * 0.6), (x + er, ey)], max(1.5, er * 0.45), INK, 0.85)
        else:
            e = ellipse(p, x, ey, er * 0.85, er, 1.0)
            p.glaze(e, INK, 1.0, edge=0.2, gran=0.0)
            p.lift(ellipse(p, x - er * 0.3, ey - er * 0.35, er * 0.3, er * 0.3, 0.6), 0.95)
        p.glaze(ellipse(p, x + sx * er * 0.9, ey + er * 1.7, er * 1.1, er * 0.65, 1.5), BLUSH, 0.45, edge=0.1)
    my = ey + er * 2.2
    if mood == "scared":
        p.glaze(ellipse(p, fx, my + er * 0.2, er * 0.5, er * 0.65, 1), INK, 0.85)
    elif mood == "grin":
        p.glaze(ellipse(p, fx, my, er * 0.9, er * 0.55, 1) * (p.YY > my - er * 0.1), INK, 0.8)
    else:
        p.line([(fx - er * 0.55, my), (fx, my + er * 0.4), (fx + er * 0.55, my)], max(1.2, er * 0.32), INK, 0.8)

    # torch badge
    if torch:
        tx, ty, tr = cx + bw * 0.38, by - bh * 0.12, s * 0.05
        p.lift(ellipse(p, tx, ty, tr, tr, 1), 1.0)
        p.glaze(ellipse(p, tx, ty, tr, tr, 1), LAMP, 0.95, edge=0.5)
        p.glaze(ellipse(p, tx, ty, tr * 0.45, tr * 0.45, 0.8), HONEY, 0.6)
    return sil
