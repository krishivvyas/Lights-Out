"""Home-screen scene in four layers (sky, hills, cut-open house, front bank) so the client can parallax them and let the
animated kids walk between the last two; plus the flattened key art and the 1200 x 630 share card."""
from grain import *  # noqa: F401,F403
from kid import FRAMES, kid
from hats import HATS
import sprites_props as SP

W, H = 1920, 1080


def sky():
    g = GrainBook(W, H, seed=11, keep_stages=False)
    g.paper()
    g.bands(g.full(), ["navy", "cobalt_deep", "cobalt", "cobalt_bright"], [250, 520, 800], angle=-7)
    g.mottle(g.full(), "cobalt_deep", cover=0.16, angle=-7)
    moon = g.ellipse(1078, 150, 76) - g.ellipse(1116, 131, 67)
    g.glow(g.ellipse(1070, 155, 165), "cobalt_bright", 0.5)
    g.fill(moon, "cream", angle=-30)
    r = np.random.default_rng(4)
    P = np.stack([r.uniform(0, W, 150), r.uniform(0, 760, 150)], 1)
    P = P[np.hypot(P[:, 0] - 1070, P[:, 1] - 155) > 150]
    g.dots(P, r.uniform(1.6, 5.0, len(P)), "cream")
    for x, y, q in ((180, 130, 15), (620, 90, 12), (820, 250, 13), (1270, 110, 11), (420, 330, 10), (1800, 360, 13), (90, 480, 10)):
        g.fill(g.poly(star_pts(x, y, q, 0.2)), "window", dry=0, edge=0.4)
    for cx, cy, w in ((500, 210, 260), (1180, 400, 220), (60, 380, 200), (1850, 560, 230)):
        c = g.ellipse(cx, cy, w * .5, w * .1) | g.ellipse(cx - w * .16, cy - w * .07, w * .2, w * .12) | g.ellipse(cx + w * .12, cy - w * .1, w * .24, w * .15)
        g.fill(c, "ultramarine", angle=0, alpha=0.85, dry=0.4, streak=0.5)
    g.finish()
    im = g.render()
    return im if isinstance(im, Image.Image) else Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8))


def pine(s, x, base, h, w, c1="#0f3a30", c2="#1f6a46"):
    s.rod([(x, base), (x, base - h * 0.9)], 12, "#4a1f1c", line=0)
    n = int(h / 34)
    for i in range(n):
        t = i / n
        y = base - h * 0.1 - t * h * 0.82
        ww = w * (1 - t) ** 0.85 + 12
        for d in (-1, 1):
            s.shape(petal(x, y - 16, np.pi / 2 + d * -1.18 if d < 0 else np.pi / 2 - 1.18, ww, 15 + 10 * (1 - t), curl=0.1 * d), c1 if (i + (d > 0)) % 2 else c2, light=0.06, line=1)
    s.shape(petal(x, base - h * 0.82, -np.pi / 2, h * 0.2, 13), c2, line=0)


def bank(s, y, amp, c, seed, slope=0.0):
    t = np.linspace(-40, W + 40, 60)
    ys = y + amp * np.sin(t / 310 + seed) + amp * 0.4 * np.sin(t / 130 + seed * 2) + slope * (t - W / 2)
    s.shape(np.vstack([np.stack([t, ys], 1), [(W + 40, H + 40), (-40, H + 40)]]), c, shade=0, light=0, line=0, angle=-5)
    return lambda x: float(np.interp(x, t, ys))


def hills():
    s = Sprite(W, H, 12, 1.1)
    f = bank(s, 770, 34, "#12508f", 1.0)
    for x, h in ((80, 150), (170, 200), (300, 130), (700, 160), (820, 120), (1010, 150), (1820, 190), (1880, 140)):
        s.shape([(x - h * .24, f(x) + 8), (x, f(x) - h), (x + h * .24, f(x) + 8)], "#0c3a74", shade=0, light=0, line=0)
    f = bank(s, 862, 26, "#176a55", 2.4)
    for x, h, w in ((60, 420, 130), (250, 300, 100), (1860, 460, 140)):
        pine(s, x, f(x) + 14, h, w)
    for x, y, r in ((420, 0, 46), (500, 8, 58), (590, 4, 44), (960, 6, 40)):
        s.oval(x, f(x) + y, r * 1.2, r, "#1f7a4c", line=1)
    return s.finish(rim=0)


ROOMS = [  # x0, y0, x1, y1, wall, floor
    (1000, 420, 1330, 610, "#f58ab0", "#c9743a"), (1346, 420, 1700, 610, "#f8cb50", "#b65a2a"),
    (1000, 626, 1330, 850, "#35b3a6", "#f0cf9c"), (1346, 626, 1700, 850, "#f0794f", "#c9743a")]


def put(A, name, x, base, hpx, flip=False):
    """a real game prop, painted big"""
    s = Sprite(SP.W, SP.H, 700 + len(name), 0.9)
    getattr(SP, name)(s)
    im = s.finish(rim=3)
    im = im.crop(im.getbbox())
    f = hpx / im.height
    im = im.resize((max(1, int(im.width * f)), int(hpx)), Image.LANCZOS)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    A.alpha_composite(im, (int(x - im.width / 2), int(base - hpx)))


def who(A, x, base, hpx, colour, frame, hat="nightcap", flip=False):
    k = 1.14
    s = Sprite(360, 440, 50 + colour, 0.8)
    p = FRAMES[frame]
    a = kid(s, 180, 420, k, CHAR_HEX[colour], p, colour)
    HATS[hat](s, a["x"], a["y"] + 8, 0.92 * k, p.view, CHAR_HEX[colour])
    im = s.finish(rim=3)
    f = hpx / 330
    im = im.resize((int(360 * f), int(440 * f)), Image.LANCZOS)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    A.alpha_composite(im, (int(x - im.width / 2), int(base - 420 * f)))


def house():
    s = Sprite(W, H, 13, 1.1)
    # chimney, roof, shell
    s.shape([(1530, 300), (1530, 150), (1600, 150), (1600, 340)], "#bc2814")
    s.shape(soft_corners([(1518, 162), (1518, 136), (1612, 136), (1612, 162)], None, 6), "#922814")
    s.shape(soft_corners([(976, 404), (976, 870), (1724, 870), (1724, 404)], None, 12), "#ec3f22", light=0, angle=90)
    s.shape(soft_corners([(920, 412), (1180, 172), (1520, 172), (1780, 412)], None, 16), "#0f3f7d", angle=0)
    for r in range(5):           # roof tiles
        y = 208 + r * 42
        x0, x1 = 1180 - (y - 172) * 1.083, 1520 + (y - 172) * 1.083
        for x in np.arange(x0 + 20 + (r % 2) * 22, x1 - 16, 44):
            s.ink(ell(x, y, 20, 15, 10, 170, 10), 5, "#2f74c4", 0.7)
    s.shape(soft_corners([(1262, 372), (1262, 262), (1350, 200), (1438, 262), (1438, 372)], (1, 2, 3), 10), "#ec3f22", light=0)
    s.shape(soft_corners([(1296, 356), (1296, 268), (1404, 268), (1404, 356)], None, 8), "#ffd76a", shade=0)
    s.ink([(1350, 270), (1350, 354)], 7, "#6b1d12"); s.ink([(1298, 312), (1402, 312)], 7, "#6b1d12")
    for x0, y0, x1, y1, wc, fc in ROOMS:
        m = s.shape([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], wc, shade=0, light=0, angle=90)
        s.flat(m * (s.YY > y1 - 30), fc, streak=0.7)
        cx = (x0 + x1) / 2
        s._fill(m * s.mask([(cx - 16, y0 + 34), (cx + 16, y0 + 34), (cx + 130, y1 - 30), (cx - 130, y1 - 30)])[0], "#fff0b8", alpha=0.42, dry=0.5, edge=1.6, streak=0.5, mottle=0)
        s.ink([(cx, y0), (cx, y0 + 18)], 4, "#2a1c2e")
        s.shape([(cx - 22, y0 + 36), (cx - 10, y0 + 16), (cx + 10, y0 + 16), (cx + 22, y0 + 36)], "#1566cc", line=1, light=0)
    A = s.finish(rim=0)
    # upstairs: bedroom and study
    put(A, "toy_box", 1058, 600, 96); put(A, "floor_lamp", 1290, 602, 150); put(A, "cushion", 1210, 602, 40)
    who(A, 1168, 602, 128, 5, "jump", "party")
    put(A, "book_pile", 1400, 602, 76); put(A, "potted_plant", 1652, 602, 116); put(A, "tv_lace", 1560, 602, 124)
    who(A, 1478, 602, 126, 4, "shush", "nightcap")
    # downstairs: kitchen and living room
    put(A, "water_filter", 1042, 842, 128); put(A, "gas_cylinder", 1292, 842, 116); put(A, "stool", 1120, 842, 64)
    who(A, 1210, 842, 136, 3, "crouch", "saucepan")
    put(A, "harmonium", 1430, 842, 84); put(A, "pedestal_fan", 1655, 842, 160); put(A, "matka", 1570, 842, 78)
    who(A, 1506, 842, 134, 2, "oh", "marigold")
    return A


def front():
    s = Sprite(W, H, 14, 1.1)
    f = bank(s, 878, 12, "#2f8f4e", 0.3)
    rng = np.random.default_rng(3)
    for _ in range(90):
        x = rng.uniform(0, W)
        y = rng.uniform(f(x) + 20, H)
        for a in (-0.45, 0.05, 0.5):
            s.ink([(x, y), (x + np.sin(a) * 20, y - 26)], 5, "#1f6f43", 0.85)
    for _ in range(34):
        x = rng.uniform(20, W - 20)
        y = rng.uniform(f(x) + 30, H - 16)
        c = ["#f8cb50", "#fbf0d6", "#ef5d8c"][int(rng.integers(3))]
        for i in range(5):
            s.dot(x + np.cos(i * 1.257) * 8, y + np.sin(i * 1.257) * 8, 5.5, c)
        s.dot(x, y, 4.5, "#8a3d12")
    # garden path to the door step
    s._fill(s.mask(curve([(1335, 878), (1300, 930), (1380, 1000), (1330, 1100), (1480, 1100), (1500, 1000), (1410, 930), (1425, 878)]))[0] * (s.sil > 0.5), "#f0cf9c", alpha=0.95, streak=0.6, edge=1.2, mottle=0.1)
    return s.finish(rim=0)


if __name__ == "__main__":
    L = [sky().convert("RGBA"), hills(), house(), front()]
    for im, n, q in zip(L, ("key-sky", "key-hills", "key-house", "key-front"), (70, 78, 82, 74)):
        save(im if n != "key-sky" else im.convert("RGB"), n + ".webp", quality=q, size=(1600, 900))
    flat = L[0].copy()
    for im in L[1:]:
        flat.alpha_composite(im)
    # the seeker outside, torch on
    b = Sprite(W, H, 15, 1.1)
    for k, (spread, reach) in enumerate(((132, 1000), (84, 930))):      # two flat steps of light, like paper
        m = b.mask(np.vstack([[(478, 866)], ell(reach - 60, 878, 60, spread, -90, 90, 24), [(478, 890)]]))[0]
        flat.alpha_composite(Image.fromarray((np.dstack([np.ones((H, W, 3), np.float32) * hexc("#ffe39a"), m * (0.30, 0.34)[k]]) * 255).astype(np.uint8), "RGBA"))
    who(flat, 360, 1010, 300, 0, "torch-side-1", "nightcap")
    save(flat.convert("RGB"), "key-art.webp", quality=76, size=(1600, 900))
    card = flat.resize((1200, 675), Image.LANCZOS).crop((0, 22, 1200, 652)).convert("RGBA")
    lg = Image.open(os.path.join(OUT, "logo.webp")).convert("RGBA")
    card.alpha_composite(lg.resize((430, int(430 * lg.height / lg.width)), Image.LANCZOS), (70, 60))
    save(card.convert("RGB").quantize(128, dither=Image.Dither.NONE), "share-card.png"); save(card.convert("RGB"), "share-card.webp", quality=82)
