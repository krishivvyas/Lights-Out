"""UI kit icons, emote stickers, award stickers and role cards — painted watercolour stickers with a paper rim."""
from common import *  # noqa: F401,F403
from kid2d import kid
import numpy as np
from PIL import Image, ImageFilter

S = 256
C = S / 2
WHITE = hexc("#ffffff")
CREAM = MOON_CREAM


def dilate(m, r):
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r * 2 + 1))
    return np.asarray(im, np.float32) / 255


def new(seed):
    p = Watercolor(S, S, seed=seed, paper_tone=PAPER_HEX)
    p.paper()
    return p


def finish(p, shape_mask, name, out=128, rim=8):
    back = blur(dilate(shape_mask, rim), 1.5)
    back = smoothstep(0.3, 0.6, back)
    im = to_rgb(p).convert("RGBA")
    a = np.asarray(im).copy()
    a[..., 3] = (back * 255).astype(np.uint8)
    save(Image.fromarray(a, "RGBA"), name, quality=86, size=(out, out))


def disc(p, colour, r=0.44, strength=0.85):
    m = blob(p, C, C, S * r, S * r, rough=0.04, soft=1.8, ragged=0.15)
    p.glaze(m, colour, strength, edge=0.7, gran=0.5, variation=0.3)
    return m


def solid(p, m, colour, s=0.95, edge=0.6, lift=True):
    if lift:
        p.lift(m, 1.0)
    p.glaze(m, colour, s, edge=edge, gran=0.35)


def ink(p, pts, w=7, s=0.85):
    p.line(np.asarray(pts, np.float32), w, INK, s)


def star(cx, cy, r, k=4, inner=0.35):
    pts = []
    for i in range(k * 2):
        a = i * np.pi / k - np.pi / 2
        rr = r if i % 2 == 0 else r * inner
        pts.append((cx + np.cos(a) * rr, cy + np.sin(a) * rr))
    return pts


# ---------------------------------------------------------------- glyphs (paint inside the disc)
def g_ghost(p, cx=C, cy=C, u=1.0, colour=None):
    w, h = 62 * u, 82 * u
    xs = np.linspace(cx - w, cx + w, 7)
    bottom = [(x, cy + h * (0.75 if i % 2 else 0.95)) for i, x in enumerate(xs)]
    top = [(cx + w * np.cos(a), cy - h * 0.2 - h * 0.75 * np.sin(a)) for a in np.linspace(0, np.pi, 24)]
    m = poly(p, top + bottom, soft=1.5)
    solid(p, m, colour if colour is not None else hexc("#eef6f4"), 0.6)
    p.glaze(m * np.clip((p.XX - cx) / w, 0, 1), GHOST, 0.5, edge=0.2)
    for sx in (-1, 1):
        p.glaze(ellipse(p, cx + sx * 20 * u, cy - 18 * u, 8 * u, 11 * u, 1), INK, 1.0)
    p.glaze(ellipse(p, cx, cy + 12 * u, 9 * u, 12 * u, 1), INK, 0.9)
    return m


def g_transform(p):
    box = poly(p, [(C - 48, C - 10), (C + 32, C - 10), (C + 32, C + 62), (C - 48, C + 62)], soft=1.5)
    lid = poly(p, [(C - 48, C - 10), (C - 24, C - 34), (C + 56, C - 34), (C + 32, C - 10)], soft=1.5)
    side = poly(p, [(C + 32, C - 10), (C + 56, C - 34), (C + 56, C + 38), (C + 32, C + 62)], soft=1.5)
    solid(p, box, hexc("#d9a35e"))
    solid(p, lid, hexc("#ecc183"))
    solid(p, side, hexc("#a8743f"))
    for (x, y, r) in [(C - 52, C - 58, 22), (C + 44, C - 72, 15), (C + 70, C + 4, 11)]:
        solid(p, poly(p, star(x, y, r), soft=1), HONEY)


def g_poke(p):
    stick = p.band([(C - 70, C + 70), (C + 30, C - 30)], 22, soft=1.5)
    solid(p, stick, hexc("#b9824e"))
    burst = poly(p, star(C + 44, C - 44, 46, k=7, inner=0.5), soft=1.2)
    solid(p, burst, HONEY)
    p.glaze(poly(p, star(C + 44, C - 44, 22, k=7, inner=0.5), soft=1), LAMP, 0.9)


def g_hop(p):
    block = poly(p, [(C - 30, C + 30), (C + 30, C + 30), (C + 30, C + 72), (C - 30, C + 72)], soft=1.5)
    solid(p, block, hexc("#d9a35e"))
    a = np.linspace(np.pi * 0.95, np.pi * 0.05, 30)
    pts = np.stack([C + 70 * np.cos(a), C + 30 - 95 * np.sin(a)], 1)
    arc = p.band(pts, 16, soft=1.2)
    solid(p, arc, CREAM)
    head = poly(p, [(C + 86, C + 24), (C + 54, C + 22), (C + 72, C + 56)], soft=1.2)
    solid(p, head, CREAM)


def g_listen(p):
    ear = blob(p, C + 6, C, 52, 72, rough=0.03, soft=1.5)
    solid(p, ear, hexc("#f3c9a5"))
    p.glaze(ear * np.clip((p.XX - C) / 50, 0, 1), BLUSH_C, 0.4)
    a = np.linspace(-0.4 * np.pi, 0.75 * np.pi, 30)
    ink(p, np.stack([C + 8 + 26 * np.cos(a), C - 8 + 34 * np.sin(a)], 1), 9)
    for r in (60, 84):
        a = np.linspace(-0.5, 0.5, 14)
        p.line(np.stack([C - 30 - r * np.cos(a), C + r * np.sin(a)], 1), 7, CREAM, 0.9)


def g_boo(p):
    g_ghost(p)
    for i, (x, y) in enumerate([(C + 70, C - 70), (C - 78, C - 60)]):
        solid(p, poly(p, star(x, y, 18, k=5, inner=0.45), soft=1), HONEY)


def mic_shape(p):
    cap = np.maximum(ellipse(p, C, C - 30, 28, 28, 1.2), ellipse(p, C, C + 6, 28, 28, 1.2))
    cap = np.maximum(cap, poly(p, [(C - 28, C - 30), (C + 28, C - 30), (C + 28, C + 6), (C - 28, C + 6)], soft=1.2))
    solid(p, cap, hexc("#c8ccd4"))
    a = np.linspace(0, np.pi, 20)
    p.line(np.stack([C + 44 * np.cos(a), C + 6 + 40 * np.sin(a)], 1), 10, CREAM, 0.0)
    holder = p.band(np.stack([C + 44 * np.cos(a), C + 6 + 40 * np.sin(a)], 1), 11, soft=1)
    solid(p, holder, CREAM)
    stand = p.band([(C, C + 46), (C, C + 74)], 11, soft=1)
    base = p.band([(C - 26, C + 76), (C + 26, C + 76)], 11, soft=1)
    solid(p, np.clip(stand + base, 0, 1), CREAM)
    for y in (C - 30, C - 14, C + 2):
        ink(p, [(C - 16, y), (C + 16, y)], 4, 0.5)


def g_mic(p):
    mic_shape(p)


def g_mic_off(p):
    mic_shape(p)
    slash = p.band([(C - 72, C - 72), (C + 72, C + 72)], 18, soft=1.2)
    solid(p, slash, TORCH)


def g_battery(p):
    body = poly(p, [(C - 70, C - 34), (C + 56, C - 34), (C + 56, C + 34), (C - 70, C + 34)], soft=1.5)
    nub = poly(p, [(C + 56, C - 14), (C + 72, C - 14), (C + 72, C + 14), (C + 56, C + 14)], soft=1.2)
    solid(p, np.clip(body + nub, 0, 1), CREAM)
    for k in range(3):
        x = C - 58 + k * 38
        solid(p, poly(p, [(x, C - 22), (x + 30, C - 22), (x + 30, C + 22), (x, C + 22)], soft=1), SAGE)
    p.glaze(p.band([(C - 72, C - 36), (C + 58, C - 36), (C + 58, C + 36), (C - 72, C + 36), (C - 72, C - 36)], 5, 1), INK, 0.6)


def g_settings(p):
    pts = []
    for i in range(32):
        a = i / 32 * 2 * np.pi
        r = 74 if (i // 2) % 2 == 0 else 54
        pts.append((C + r * np.cos(a + 0.2), C + r * np.sin(a + 0.2)))
    gear = poly(p, pts, soft=1.5)
    solid(p, gear, hexc("#c8ccd4"))
    hole = ellipse(p, C, C, 24, 24, 1.2)
    p.lift(hole, 1.0)
    p.glaze(hole, MOON_BLUE, 0.85)


def g_share(p):
    nodes = [(C + 48, C - 52), (C - 50, C), (C + 48, C + 52)]
    for a, b in ((0, 1), (1, 2)):
        solid(p, p.band([nodes[a], nodes[b]], 12, 1), CREAM)
    for x, y in nodes:
        solid(p, ellipse(p, x, y, 26, 26, 1.2), HONEY)


def crown_mask(p, cx=C, cy=C, u=1.0):
    pts = [(cx - 72 * u, cy + 40 * u), (cx - 80 * u, cy - 40 * u), (cx - 38 * u, cy), (cx, cy - 62 * u),
           (cx + 38 * u, cy), (cx + 80 * u, cy - 40 * u), (cx + 72 * u, cy + 40 * u)]
    return poly(p, pts, soft=1.5)


def g_crown(p):
    m = crown_mask(p)
    solid(p, m, HONEY)
    p.glaze(m * np.clip((p.YY - C + 10) / 60, 0, 1), LAMP, 0.6)
    for x in (C - 40, C, C + 40):
        solid(p, ellipse(p, x, C + 22, 9, 9, 1), TORCH)


# ---------------------------------------------------------------- emote faces
def face(p, tint=CREAM):
    m = ellipse(p, C, C + 6, 84, 80, 1.5)
    solid(p, m, hexc("#f6d27a") if tint is None else tint)
    return m


def eyes(p, kind="dot", y=C - 8):
    for sx in (-1, 1):
        x = C + sx * 30
        if kind == "dot":
            p.glaze(ellipse(p, x, y, 9, 12, 1), INK, 1.0)
            p.lift(ellipse(p, x - 3, y - 4, 3, 3, 0.6), 0.9)
        elif kind == "happy":
            ink(p, [(x - 14, y + 4), (x, y - 8), (x + 14, y + 4)], 8)
        elif kind == "closed":
            ink(p, [(x - 14, y), (x, y + 8), (x + 14, y)], 7)
        elif kind == "side":
            p.lift(ellipse(p, x, y, 18, 20, 1), 1.0)
            p.glaze(ellipse(p, x, y, 18, 20, 1), WHITE * 0.98, 0.2)
            p.glaze(ellipse(p, x + 9, y + 2, 8, 10, 1), INK, 1.0)
            p.line(np.stack([x + 18 * np.cos(np.linspace(0, 2 * np.pi, 30)), y + 20 * np.sin(np.linspace(0, 2 * np.pi, 30))], 1), 4, INK, 0.6)


def cheeks(p):
    for sx in (-1, 1):
        p.glaze(ellipse(p, C + sx * 52, C + 22, 15, 9, 1.5), BLUSH_C, 0.5)


def e_laugh(p):
    face(p, None); eyes(p, "happy"); cheeks(p)
    m = ellipse(p, C, C + 30, 30, 22, 1) * (p.YY > C + 24)
    p.glaze(m, INK, 0.9)
    p.glaze(ellipse(p, C, C + 44, 14, 6, 1), TORCH, 0.7)
    solid(p, blob(p, C + 70, C - 18, 9, 14, soft=1), hexc("#9fd0f0"))


def e_shush(p):
    face(p, None); eyes(p, "closed"); cheeks(p)
    ink(p, [(C - 16, C + 36), (C + 16, C + 36)], 7)
    finger = p.band([(C + 4, C + 72), (C + 4, C + 10)], 20, soft=1.2)
    solid(p, finger, hexc("#f3c9a5"))
    p.glaze(p.band([(C + 4, C + 72), (C + 4, C + 10)], 20, 1) - p.band([(C + 4, C + 72), (C + 4, C + 10)], 14, 1), INK, 0.4)


def e_eyes(p):
    face(p, None); eyes(p, "side"); cheeks(p)
    ink(p, [(C - 10, C + 38), (C + 12, C + 36)], 7)


def e_ghost(p):
    g_ghost(p, u=1.05)


def e_thumbs(p):
    fist = blob(p, C - 4, C + 28, 56, 44, rough=0.04, soft=1.5)
    thumb = blob(p, C - 10, C - 34, 20, 40, rot=0.15, rough=0.03, soft=1.5)
    m = np.clip(fist + thumb, 0, 1)
    solid(p, m, hexc("#f3c9a5"))
    for y in (C + 12, C + 32, C + 52):
        ink(p, [(C + 8, y), (C + 44, y)], 5, 0.5)
    cuff = poly(p, [(C - 70, C + 2), (C - 48, C + 2), (C - 48, C + 74), (C - 70, C + 74)], soft=1.2)
    solid(p, cuff, hexc("#6fb3e0"))


def e_angry(p):
    face(p, hexc("#f2a089"))
    eyes(p, "dot", C - 2)
    ink(p, [(C - 50, C - 36), (C - 16, C - 22)], 9)
    ink(p, [(C + 50, C - 36), (C + 16, C - 22)], 9)
    a = np.linspace(np.pi * 1.15, np.pi * 1.85, 20)
    ink(p, np.stack([C + 28 * np.cos(a), C + 62 + 22 * np.sin(a)], 1), 8)


def e_sleepy(p):
    face(p, None); eyes(p, "closed"); cheeks(p)
    p.glaze(ellipse(p, C, C + 36, 10, 8, 1), INK, 0.8)
    f = font(FONT_ROUND, 44)
    p.glaze(text_mask(S, S, "z", f, (C + 62, C - 46), "mm"), MOON_BLUE, 1.0)
    p.glaze(text_mask(S, S, "z", font(FONT_ROUND, 30), (C + 88, C - 78), "mm"), MOON_BLUE, 1.0)


def e_party(p):
    face(p, None); eyes(p, "happy"); cheeks(p)
    m = ellipse(p, C, C + 30, 26, 18, 1) * (p.YY > C + 26)
    p.glaze(m, INK, 0.9)
    hat = poly(p, [(C - 40, C - 56), (C + 40, C - 56), (C + 6, C - 118)], soft=1.2)
    solid(p, hat, hexc("#c49be8"))
    solid(p, ellipse(p, C + 6, C - 118, 10, 10, 1), HONEY)
    for i in range(10):
        a = p.rng.uniform(0, 2 * np.pi)
        x, y = C + 100 * np.cos(a), C + 100 * np.sin(a)
        solid(p, ellipse(p, x, y, 6, 4, 1), hexc(CHAR_HEX[i % 8]), lift=False)


# ---------------------------------------------------------------- award glyphs
def a_lamp(p):
    pole = p.band([(C, C - 30), (C, C + 60)], 9, 1)
    base = ellipse(p, C, C + 64, 30, 9, 1)
    shade_ = poly(p, [(C - 26, C - 70), (C + 26, C - 70), (C + 46, C - 24), (C - 46, C - 24)], soft=1.2)
    solid(p, np.clip(pole + base, 0, 1), hexc("#7a4a33"))
    solid(p, shade_, HONEY)
    p.glaze(poly(p, [(C - 46, C - 24), (C + 46, C - 24), (C + 80, C + 50), (C - 80, C + 50)], soft=8), HONEY, 0.25, edge=0)


def a_laugh(p):
    e_laugh(p)


def a_sniper(p):
    for r, col in ((74, TORCH), (52, CREAM), (32, TORCH), (14, CREAM)):
        solid(p, ellipse(p, C, C, r, r, 1.2), col)
    ink(p, [(C - 88, C), (C + 88, C)], 5, 0.6)
    ink(p, [(C, C - 88), (C, C + 88)], 5, 0.6)


def a_poker(p):
    g_poke(p)


def a_chaos(p):
    g_ghost(p, u=0.9)
    a = np.linspace(0, 3 * np.pi, 50)
    r = np.linspace(8, 26, 50)
    ink(p, np.stack([C + 62 + r * np.cos(a), C - 62 + r * np.sin(a)], 1), 5, 0.7)


def a_ninja(p):
    head = ellipse(p, C, C, 72, 70, 1.5)
    solid(p, head, hexc("#3b3f5a"))
    band = poly(p, [(C - 70, C - 22), (C + 70, C - 22), (C + 70, C + 12), (C - 70, C + 12)], soft=1) * head
    solid(p, band, hexc("#f3c9a5"))
    for sx in (-1, 1):
        p.glaze(ellipse(p, C + sx * 26, C - 5, 8, 9, 1), INK, 1.0)
    tail = p.band([(C + 64, C - 10), (C + 96, C - 30), (C + 108, C - 6)], 12, 1)
    solid(p, tail, TORCH)


BLUSH_C = hexc("#e88a7a")

ICONS = {
    "transform": (g_transform, hexc("#86a883")), "poke": (g_poke, TORCH), "hop": (g_hop, hexc("#6fb3e0")),
    "listen": (g_listen, hexc("#c49be8")), "boo": (g_boo, GHOST), "mic": (g_mic, SAGE), "mic-off": (g_mic_off, hexc("#8b8fa6")),
    "battery": (g_battery, MOON_BLUE), "settings": (g_settings, MOON_BLUE), "share": (g_share, MOON_BLUE),
    "crown": (g_crown, MOON_BLUE), "ghost": (g_ghost, GHOST),
}
EMOTES = [("laugh", e_laugh), ("shush", e_shush), ("eyes", e_eyes), ("ghost", e_ghost),
          ("thumbs", e_thumbs), ("angry", e_angry), ("sleepy", e_sleepy), ("party", e_party)]
AWARDS = [("lamp", a_lamp, HONEY), ("laugh", a_laugh, hexc("#f2a65a")), ("sniper", a_sniper, TORCH),
          ("poker", a_poker, hexc("#d9a35e")), ("chaos", a_chaos, GHOST), ("ninja", a_ninja, MOON_BLUE)]


def build_icons():
    for i, (name, (fn, bg)) in enumerate(ICONS.items()):
        p = new(1000 + i)
        d = disc(p, bg)
        fn(p)
        finish(p, d, f"icon-{name}.webp")


def build_emotes():
    for i, (name, fn) in enumerate(EMOTES):
        p = new(2000 + i)
        fn(p)
        sil = np.clip((1 - (p.img / p.base).min(axis=2)) * 25, 0, 1)
        finish(p, blur(sil, 1.0), f"emote-{name}.webp", rim=10)


def build_awards():
    for i, (name, fn, col) in enumerate(AWARDS):
        p = new(3000 + i)
        # rosette: scalloped disc + two ribbon tails
        tails = np.clip(poly(p, [(C - 50, C + 40), (C - 14, C + 50), (C - 30, C + 124), (C - 46, C + 106), (C - 66, C + 120)], soft=1.2)
                        + poly(p, [(C + 50, C + 40), (C + 14, C + 50), (C + 30, C + 124), (C + 46, C + 106), (C + 66, C + 120)], soft=1.2), 0, 1)
        solid(p, tails, TORCH)
        pts = [(C + (100 if k % 2 == 0 else 90) * np.cos(k / 32 * 2 * np.pi), C + (100 if k % 2 == 0 else 90) * np.sin(k / 32 * 2 * np.pi)) for k in range(32)]
        ros = poly(p, pts, soft=1.2)
        solid(p, ros, col)
        inner = ellipse(p, C, C, 80, 80, 1.2)
        p.lift(inner, 1.0)
        p.glaze(inner, CREAM, 0.5)
        # paint glyph scaled into the inner disc by drawing on a sub-canvas
        q = new(3100 + i)
        fn(q)
        sub = Image.fromarray((np.clip(q.img / q.base, 0, 1) * 255).astype(np.uint8)).resize((150, 150), Image.LANCZOS)
        t = np.ones((S, S, 3), np.float32)
        t[C_i - 75:C_i + 75, C_i - 75:C_i + 75] = np.asarray(sub, np.float32) / 255
        p.img *= np.where(inner[..., None] > 0.5, t, 1.0)
        finish(p, np.clip(ros + tails, 0, 1), f"award-{name}.webp", out=160)


C_i = int(C)


def build_role_cards():
    W, H = 360, 500
    for i, (role, title, col, kc) in enumerate([("hider", "HIDER", SAGE, CHAR_HEX[1]), ("seeker", "SEEKER", TORCH, CHAR_HEX[0]),
                                                ("ghost", "GHOST", GHOST, None)]):
        p = Watercolor(W, H, seed=4000 + i, paper_tone=PAPER_HEX)
        p.paper()
        card = poly(p, [(10, 10), (W - 10, 10), (W - 10, H - 10), (10, H - 10)], soft=2, ragged=0.2)
        p.glaze(card, MOON_BLUE, 0.8, edge=0.7, gran=0.6)
        p.glaze(card * np.clip(1 - p.YY / H, 0, 1), MIDNIGHT, 0.6, edge=0, gran=0.5)
        win = poly(p, [(34, 34), (W - 34, 34), (W - 34, H - 120), (34, H - 120)], soft=2)
        p.lift(win, 0.6)
        p.glaze(win, col, 0.55, edge=0.8, gran=0.5)
        if role == "hider":
            kid(p, W / 2 - 40, H - 140, 230, kc, facing=0.4, mood="grin")
            leaves = p.blobs([(W / 2 + 70 + dx, H - 230 + dy, 46, 36) for dx, dy in [(-30, 0), (30, -10), (0, -50), (-20, -80), (30, -70)]], soft=2)
            solid(p, leaves, hexc("#5aa06a"))
            pot = poly(p, [(W / 2 + 30, H - 210), (W / 2 + 110, H - 210), (W / 2 + 98, H - 140), (W / 2 + 42, H - 140)], soft=1.5)
            solid(p, pot, hexc("#d9824a"))
        elif role == "seeker":
            beam = poly(p, [(W / 2 + 40, H - 250), (W - 34, H - 380), (W - 34, H - 170)], soft=12)
            p.lift(beam, 0.6)
            p.glaze(beam, HONEY, 0.6, edge=0)
            kid(p, W / 2 - 20, H - 140, 250, kc, facing=0.4, mood="grin")
            solid(p, poly(p, [(W / 2 + 20, H - 262), (W / 2 + 56, H - 270), (W / 2 + 60, H - 246), (W / 2 + 24, H - 238)], soft=1), hexc("#c8ccd4"))
        else:
            q_off = 0
            g = g_ghost_card(p, W / 2, H / 2 - 40)
        f = font(FONT_DISPLAY, 64)
        tm = text_mask(H, W, title, f, (W / 2, H - 46), "ms", spacing=3)
        p.lift(p.soften(tm, 0.8, 0.05), 1.0)
        p.glaze(tm, CREAM, 0.6)
        p.glaze(tm * np.clip((p.YY - (H - 100)) / 60, 0, 1), col, 0.7)
        im = to_rgb(p).convert("RGBA")
        a = np.asarray(im).copy()
        a[..., 3] = (np.clip(card * 1.3, 0, 1) * 255).astype(np.uint8)
        save(Image.fromarray(a, "RGBA"), f"role-{role}.webp", quality=84)


def g_ghost_card(p, cx, cy):
    w, h = 95, 120
    xs = np.linspace(cx - w, cx + w, 9)
    bottom = [(x, cy + h * (0.7 if i % 2 else 0.95)) for i, x in enumerate(xs)]
    top = [(cx + w * np.cos(a), cy - h * 0.2 - h * 0.8 * np.sin(a)) for a in np.linspace(0, np.pi, 30)]
    m = poly(p, top + bottom, soft=2)
    p.lift(m, 1.0)
    p.glaze(m, hexc("#eef6f4"), 0.5, edge=0.6)
    p.glaze(m * np.clip((p.XX - cx) / w, 0, 1), GHOST, 0.5, edge=0.2)
    for sx in (-1, 1):
        p.glaze(ellipse(p, cx + sx * 30, cy - 30, 11, 15, 1), INK, 1.0)
    p.glaze(ellipse(p, cx, cy + 14, 14, 18, 1), INK, 0.9)
    return m


if __name__ == "__main__":
    build_icons()
    build_emotes()
    build_awards()
    build_role_cards()
