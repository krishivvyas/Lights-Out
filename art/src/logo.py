"""LIGHTS OUT wordmark (full + compact), favicon and PWA icons."""
from common import *  # noqa: F401,F403
from PIL import Image, ImageFilter
import numpy as np


def dilate(m, r):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.asarray(im, np.float32) / 255


def paint_letters(p, tm, seed_shift=0):
    """watercolour letters inside text mask tm: periwinkle base, indigo pooled at the top, granulated"""
    m = p.soften(tm, 1.2, 0.12)
    p.glaze(m, PERIWINKLE, 0.95, edge=0.5, gran=0.5, variation=0.3)
    top = np.clip(1.15 - (p.YY - p.YY[tm > 0.5].min()) / max(1, np.ptp(p.YY[tm > 0.5])), 0, 1)
    p.glaze(m * top, MIDNIGHT, 0.75, edge=0.9, gran=0.7, bloom=1, variation=0.35)


def wordmark():
    W, H = 2050, 520
    p = Watercolor(W, H, seed=4412, paper_tone=PAPER_HEX)
    p.paper()
    f = font(FONT_DISPLAY, 250)
    total = sum(f.getlength(c) + 6 for c in "LIGHTS") + 70 + f.getlength("O") + 6 + sum(f.getlength(c) + 6 for c in "UT")
    x0 = (W - total) / 2
    tm_l = text_mask(H, W, "LIGHTS", f, (x0, 330), anchor="ls", spacing=6)
    xo = x0 + sum(f.getlength(c) + 6 for c in "LIGHTS") + 70
    tm_o = text_mask(H, W, "O", f, (xo, 330), anchor="ls")
    o_w = f.getlength("O")
    tm_ut = text_mask(H, W, "UT", f, (xo + o_w + 6, 330), anchor="ls", spacing=6)

    # moon "O": honey halo, cream moon with soft craters, ring keeps the letterform
    ys, xs = np.nonzero(tm_o > 0.5)
    cx, cy = xs.mean(), ys.mean()
    r = (xs.max() - xs.min()) / 2
    p.glaze(blob(p, cx, cy, r * 1.25, r * 1.25, rough=0.12, soft=28, ragged=0.4), HONEY, 0.55, edge=0.1, gran=0.3)
    moon = ellipse(p, cx, cy, r * 0.98, r * 0.98, soft=2)
    p.glaze(p.soften(moon, 1.5, 0.1), MOON_CREAM, 0.9, edge=0.5, gran=0.3)
    p.glaze(p.soften(moon * (p.XX > cx - r * 0.1) * np.clip((p.XX - cx) / r + 0.4, 0, 1), 6, 0.3), HONEY, 0.5, edge=0.2, gran=0.4)
    for dx, dy, rr in [(-0.3, -0.25, 0.16), (0.25, 0.2, 0.12), (-0.05, 0.38, 0.08)]:
        p.glaze(blob(p, cx + dx * r, cy + dy * r, rr * r, rr * r * 0.85, rough=0.25, soft=2), hexc("#d9b87a"), 0.45, edge=0.8)
    p.glaze(p.soften(np.clip(tm_o - dilate(moon, 0) * 0.0, 0, 1) * (1 - ellipse(p, cx, cy, r * 0.78, r * 0.78, 2)), 1.2, 0.1), LAMP, 0.7, edge=0.6, gran=0.4)

    paint_letters(p, tm_l)
    paint_letters(p, tm_ut)
    # warm light spilling from the moon onto neighbouring letters
    p.glaze(p.soften(np.clip(tm_l + tm_ut, 0, 1), 1.2, 0.1) * np.clip(1 - np.abs(p.XX - cx) / (r * 3.2), 0, 1), LAMP, 0.35, edge=0.2)
    p.splatter(MOON_BLUE, n=26, box=(60, 60, W - 60, H - 80), size=(1.5, 4.5), strength=0.6)
    p.splatter(LAMP, n=10, box=(xo - 60, 40, xo + o_w + 60, H - 60), size=(1.5, 3.5), strength=0.6)

    # tagline
    ft = font(FONT_ROUND, 58)
    tag = text_mask(H, W, "hide as anything. seek in the dark.", ft, (W / 2, 450), anchor="ms")
    p.glaze(p.soften(tag, 0.8, 0.05), MOON_BLUE, 0.9, edge=0.3, gran=0.3)

    # paper-cut sticker backing so it reads on the dark key art
    allm = np.clip(tm_l + tm_ut + moon + tag, 0, 1)
    back = blur(dilate(allm, 22), 6)
    back = smoothstep(0.35, 0.6, back + (p.noise(14, 3) - 0.5) * 0.25)
    im = to_rgb(p).convert("RGBA")
    a = np.asarray(im).copy()
    a[..., 3] = (back * 255).astype(np.uint8)
    out = Image.fromarray(a, "RGBA")
    out = out.crop(out.getbbox())
    save(out, "logo.webp", quality=88)
    save(out, "logo-small.webp", quality=86, size=(600, int(600 * out.size[1] / out.size[0])))


def icon_art(S, full_bleed):
    """moon + lit window mark. full_bleed=True paints a square (maskable PWA); else a round sticker."""
    p = Watercolor(S, S, seed=9031, paper_tone=PAPER_HEX)
    p.paper()
    c = S / 2
    bg = np.ones((S, S), np.float32) if full_bleed else blob(p, c, c, S * 0.47, S * 0.47, rough=0.05, soft=2, ragged=0.15)
    p.glaze(bg, MOON_BLUE, 0.9, edge=0.6 if not full_bleed else 0, gran=0.6, variation=0.3)
    p.glaze(bg * np.clip(1.2 - p.YY / S * 1.4, 0, 1), MIDNIGHT, 0.7, edge=0.0, gran=0.6)
    # moon (crescent) — lifted back to paper then glazed cream
    mr = S * 0.26
    mx, my = c - S * 0.05, c - S * 0.04
    moon = ellipse(p, mx, my, mr, mr, soft=1.5) * (1 - ellipse(p, mx + mr * 0.45, my - mr * 0.25, mr * 0.85, mr * 0.85, soft=1.5))
    p.lift(p.soften(moon, 1.2, 0.08), 1.0)
    p.glaze(p.soften(moon, 1.2, 0.08), MOON_CREAM, 0.9, edge=0.5, gran=0.25)
    # warm lit window, bottom right
    wx, wy, ww = c + S * 0.24, c + S * 0.24, S * 0.16
    win = np.clip(np.minimum(ww / 2 - np.abs(p.XX - wx), ww / 2 - np.abs(p.YY - wy)) / 1.5, 0, 1)
    glow = blob(p, wx, wy, ww * 1.05, ww * 1.05, soft=14, ragged=0.3) * bg
    p.lift(glow, 0.55)
    p.glaze(glow, HONEY, 0.6, edge=0.05)
    p.lift(win, 1.0)
    p.glaze(p.soften(win, 1, 0.05), HONEY, 0.95, edge=0.4)
    p.glaze(p.soften(win * (p.YY > wy), 1, 0.05), LAMP, 0.6, edge=0.4)
    bar = (np.abs(p.XX - wx) < S * 0.012) | (np.abs(p.YY - wy) < S * 0.012)
    p.glaze(p.soften((bar * win).astype(np.float32), 0.8, 0.0), MIDNIGHT, 0.85, edge=0)
    if full_bleed:
        return to_rgb(p)
    im = to_rgb(p).convert("RGBA")
    a = np.asarray(im).copy()
    a[..., 3] = (np.clip(bg * 1.4, 0, 1) * 255).astype(np.uint8)
    return Image.fromarray(a, "RGBA")


def icons():
    sticker = icon_art(512, full_bleed=False)
    save(sticker, "logo-compact.webp", quality=88, size=(256, 256))
    fav = sticker.resize((64, 64), Image.LANCZOS)
    save(fav, "favicon.png")
    fav.save(os.path.join(ROOT, "public", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    sq = icon_art(512, full_bleed=True)
    save(sq.quantize(256, dither=Image.FLOYDSTEINBERG), "icon-512.png")
    save(sq, "icon-192.png", size=(192, 192))


if __name__ == "__main__":
    wordmark()
    icons()
