"""Grainy picture-book surfaces: seamless 512 px maps multiplied over the room colours in-game, a rug and wall decor."""
from grain import *  # noqa: F401,F403

S = 512


def page(seed, tone="#ffffff", k=0.9):
    s = Sprite(S, S, seed, k)
    s.p.C[:] = col(tone)
    return s


def wrap(arr, axes=(0, 1)):
    """cross-fade with the half-rolled copy so opposite edges match"""
    for ax in axes:
        n = arr.shape[ax]
        t = np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n / 2) * 4, 0, 1)
        w = (t * t * (3 - 2 * t)).reshape([-1 if i == ax else 1 for i in range(3)])
        arr = arr * w + np.roll(arr, n // 2, ax) * (1 - w)
    return arr


def out(arr, name, q=80):
    save(Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGB"), name, quality=q)


def rect(s, x0, y0, x1, y1, c, r=8, **kw):
    s.flat(s.mask(soft_corners([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], None, r))[0], c, **kw)


def wood():
    s = page(1, "#c9a183")
    rng = np.random.default_rng(5)
    h = S // 6
    for row in range(6):
        y = row * h
        tone = np.array([1.0, 0.975, 0.93], np.float32) * (0.94 + 0.06 * rng.random())
        rect(s, -40, y + 3, S + 40, y + h - 2, tone, 2, streak=0.7, edge=0.9)
        for _ in range(3):
            yy = y + rng.uniform(14, h - 14)
            t = np.linspace(-20, S + 20, 9)
            s.ink(np.stack([t, yy + np.sin(t / S * 4 * np.pi + row) * 4], 1), 2.4, "#c79a7c", 0.45)
        if row % 2:
            for x in (128, 384):
                s.ink([(x, y + 4), (x, y + h - 3)], 4, "#a87a60", 0.75)
        else:
            for x in (0, 256, S):
                s.ink([(x, y + 4), (x, y + h - 3)], 4, "#a87a60", 0.75)
    out(wrap(s.p.C, (1,)), "tex-floor-wood.webp")


def tiles():
    s = page(2, "#9fb3c9")
    n, c = 4, S // 4
    rng = np.random.default_rng(6)
    for i in range(n):
        for j in range(n):
            tone = np.array([1.0, 0.99, 0.96] if (i + j) % 2 else [0.80, 0.86, 0.93], np.float32) * (0.97 + 0.03 * rng.random())
            rect(s, i * c + 3, j * c + 3, (i + 1) * c - 3, (j + 1) * c - 3, tone, 12, streak=0.4)
            if not (i + j) % 2:
                s.flat(s.mask(star_pts((i + 0.5) * c, (j + 0.5) * c, 15, 0.0, 0.42))[0], "#ffffff", 0.7)
    out(s.p.C, "tex-floor-tile.webp")


def grass():
    s = page(3, "#cfe6c8")
    rng = np.random.default_rng(7)
    for _ in range(16):
        x, y = rng.uniform(0, S, 2)
        s.flat(s.mask(ell(x, y, rng.uniform(50, 110), rng.uniform(30, 60)))[0], "#b3d6ad" if rng.random() < 0.6 else "#e2f0cf", 0.7, edge=2.0, soft=3, dry=0.4, streak=0.8)
    for _ in range(120):
        x, y = rng.uniform(10, S - 10, 2)
        for a in (-0.5, 0.0, 0.45):
            L = rng.uniform(12, 22)
            s.ink([(x, y), (x + np.sin(a) * L * 0.7, y - L)], 4, "#7fb083", 0.8)
    for _ in range(16):
        x, y = rng.uniform(20, S - 20, 2)
        for i in range(5):
            s.dot(x + np.cos(i * 1.257) * 6, y + np.sin(i * 1.257) * 6, 4.2, "#ffffff")
        s.dot(x, y, 3.2, "#ffd27a")
    out(wrap(s.p.C), "tex-grass.webp", 74)


def wall():
    s = page(4, "#ffffff")
    s.flat(np.ones((S, S), np.float32), "#f7efe6", streak=0.8, edge=0, angle=90)
    rng = np.random.default_rng(8)
    for j in range(4):       # a quiet printed wallpaper: little moons and dots
        for i in range(4):
            x, y = (i + (0.5 if j % 2 else 0.0)) * 128 + 32, j * 128 + 64
            if (i + j) % 2:
                s.flat(s.mask(np.vstack([ell(x, y, 15, 15, 40, 320, 24), ell(x + 7, y, 11, 11, 310, 50, 18)]))[0], "#dccdcf", 0.75)
            else:
                s.dot(x, y, 6, "#dccdcf", alpha=0.75)
    del rng
    out(wrap(s.p.C), "tex-wall.webp")


def paper():
    """quiet paper grain for buttons, cards and panels in the menus"""
    s = Sprite(256, 256, 8, 0.9)
    s.p.C[:] = 1.0
    s.flat(np.ones((256, 256), np.float32), "#fdfbf6", streak=0.25, edge=0)
    a = wrap(s.p.C)
    a = a / np.percentile(a, 60, axis=(0, 1))  # most of it stays pure white, so colours keep their punch
    out(np.clip(1 - (1 - a) * 0.75, 0, 1), "paper.webp", 70)


def rug():
    s = Sprite(S, S, 9, 0.9)
    c = S / 2
    for i in range(44):        # fringe
        a = i / 44 * 2 * np.pi
        s.rod([(c + np.cos(a) * 222, c + np.sin(a) * 222), (c + np.cos(a) * 246, c + np.sin(a) * 246)], 9, "#fbf0d6", line=0, shade=0)
    for r, colr in ((228, "#ec3f22"), (190, "#f8cb50"), (172, "#1566cc"), (108, "#fbf0d6"), (84, "#ec3f22")):
        s.oval(c, c, r, r, colr, shade=0, light=0, line=0)
    for i in range(14):
        a = i / 14 * 2 * np.pi
        s.flat(s.mask(star_pts(c + np.cos(a) * 140, c + np.sin(a) * 140, 22, a + np.pi / 2))[0], "#f8cb50")
        b = a + np.pi / 14
        s.dot(c + np.cos(b) * 209, c + np.sin(b) * 209, 8, "#fbf0d6")
    s.flat(s.mask(np.vstack([ell(c, c, 50, 50, 40, 320, 40), ell(c + 24, c, 38, 38, 310, 50, 30)]))[0], "#f8cb50")
    save(s.finish((256, 256), rim=0), "rug-round.webp", quality=84)


def decor():
    """clock, calendar, family photo, poster, mirror: one 640 x 128 strip"""
    C = 256
    A = Image.new("RGBA", (C * 5, C))
    s = Sprite(C, C, 21)
    s.oval(128, 128, 108, 108, "#ec3f22"); s.oval(128, 128, 84, 84, "#fbf0d6", shade=0.1)
    for k in range(12):
        a = k * np.pi / 6
        s.dot(128 + np.cos(a) * 68, 128 + np.sin(a) * 68, 6 if k % 3 == 0 else 3.5, "#2a1c2e")
    s.ink([(128, 128), (128, 76)], 9); s.ink([(128, 128), (164, 144)], 9); s.dot(128, 128, 9, "#f8cb50")
    A.paste(s.finish(), (0, 0))
    s = Sprite(C, C, 22)
    s.shape(soft_corners([(48, 30), (208, 30), (208, 232), (48, 232)], None, 12), "#fbf0d6")
    s.shape(soft_corners([(48, 30), (208, 30), (208, 92), (48, 92)], (0, 1), 12), "#1566cc", line=0)
    s.flat(s.mask(np.vstack([ell(128, 61, 20, 20, 40, 320, 24), ell(138, 61, 15, 15, 310, 50, 18)]))[0], "#f8cb50")
    for r in range(4):
        for k in range(5):
            s.dot(74 + k * 27, 118 + r * 29, 8, "#ec3415" if (r, k) == (2, 3) else "#7cb9ee")
    A.paste(s.finish(), (C, 0))
    s = Sprite(C, C, 23)
    s.shape(soft_corners([(30, 36), (226, 36), (226, 220), (30, 220)], None, 12), "#d98442")
    s.shape([(54, 60), (202, 60), (202, 196), (54, 196)], "#7cb9ee", shade=0, light=0)
    s.flat(s.mask([(54, 160), (120, 146), (202, 164), (202, 196), (54, 196)])[0], "#4fae52")
    for x, y, c, h in ((98, 170, "#ef5d8c", "#2a1a17"), (150, 164, "#f3c02c", "#b5482a")):
        s.oval(x, y, 22, 27, c, line=0); s.oval(x, y - 42, 21, 20, "#f7c49f", line=0); s.blob([(x - 23, y - 44), (x - 14, y - 64), (x + 14, y - 64), (x + 23, y - 44), (x, y - 54)], h, line=0)
        s.dot(x - 7, y - 40, 2.6, "#1c1226"); s.dot(x + 7, y - 40, 2.6, "#1c1226")
    A.paste(s.finish(), (C * 2, 0))
    s = Sprite(C, C, 24)
    s.shape(soft_corners([(54, 18), (202, 18), (202, 238), (54, 238)], None, 8), "#0a2a60")
    s.flat(s.mask([(54, 120), (202, 100), (202, 238), (54, 238)])[0], "#0763bd")
    s.oval(128, 92, 40, 40, "#f8cb50", line=0, shade=0.1)
    s.flat(s.mask([(54, 206), (100, 176), (150, 200), (202, 170), (202, 238), (54, 238)])[0], "#1f5a3e")
    for x, y in ((78, 44), (184, 52), (86, 140), (176, 150), (70, 90)):
        s.flat(s.mask(star_pts(x, y, 9))[0], "#fff8ea")
    A.paste(s.finish(), (C * 3, 0))
    s = Sprite(C, C, 25)
    s.oval(128, 128, 84, 110, "#f0a92a"); s.oval(128, 128, 64, 90, "#bfe3f7", shade=0)
    s.flat(s.mask([(92, 100), (112, 74), (150, 168), (132, 190)])[0], "#ffffff", 0.85)
    A.paste(s.finish(), (C * 4, 0))
    save(A, "decor-atlas.webp", quality=86, size=(640, 128))


def window():
    """night outside: one painted window, used for every window in the house"""
    s = Sprite(256, 320, 31)
    s.shape(soft_corners([(6, 6), (250, 6), (250, 314), (6, 314)], None, 14), "#fbf0d6")
    s.shape([(28, 28), (228, 28), (228, 292), (28, 292)], "#0b4fae", shade=0, light=0)
    s.flat(s.mask([(28, 28), (228, 28), (228, 110), (28, 130)])[0], "#0a3274")
    s.flat(s.mask(curve([(28, 236), (90, 216), (160, 240), (228, 214), (228, 292), (28, 292)]))[0], "#0f5a4a")
    s.flat(s.mask(np.vstack([ell(172, 84, 32, 32, 45, 315, 30), ell(188, 84, 24, 24, 300, 60, 24)]))[0], "#f8cb50")
    for x, y, r in ((58, 60, 8), (96, 108, 6), (60, 178, 7), (200, 170, 7), (106, 48, 5)):
        s.flat(s.mask(star_pts(x, y, r))[0], "#fff8ea")
    s.ink([(128, 28), (128, 292)], 13, "#fbf0d6"); s.ink([(28, 160), (228, 160)], 13, "#fbf0d6")
    save(s.finish(), "window.webp", quality=84, size=(128, 160))


if __name__ == "__main__":
    wood(); tiles(); grass(); wall(); paper(); rug(); decor(); window()
