"""Hats: a separate layer that sits on the kid's head (springy in the game, cosmetic in the locker).

HATS[id](s, x, y, k, view, colour): (x, y) is the crown of the head (top centre), k the scale, view front/side/back
(side faces right). The atlas is public/art/hats.webp: one row per view, one column per hat; the eight nightcaps (one
per pyjama colour) come first, then the unlockable hats in HAT_IDS order (mirrored in shared/cosmetics.ts).
"""
from grain import *  # noqa: F401,F403


class At:
    def __init__(self, s, x, y, k):
        self.s, self.x, self.y, self.k = s, x, y, k

    def __call__(self, pts):
        return np.asarray(pts, np.float32) * self.k + (self.x, self.y)

    def blob(self, pts, c, **kw): return self.s.blob(self(pts), c, **kw)
    def shape(self, pts, c, **kw): return self.s.shape(self(pts), c, **kw)
    def oval(self, x, y, rx, ry, c, **kw): return self.s.oval(*self([(x, y)])[0], rx * self.k, ry * self.k, c, **kw)
    def rod(self, pts, w, c, **kw): return self.s.rod(self(curve(pts)), w * self.k, c, **kw)
    def ink(self, pts, w, c=None, a=0.85): self.s.ink(self(curve(pts)), w * self.k, c, a)
    def dot(self, x, y, r, c): self.s.dot(*self([(x, y)])[0], r * self.k, c)
    def brim(self, rx, y, ry, h, c, **kw):
        """a soft band around the head"""
        return self.shape(np.vstack([ell(0, y, rx, ry, 180, 360, 20), ell(0, y + h, rx, ry, 0, 180, 20)]), c, **kw)


def nightcap(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    c = col(colour)
    pale = tint(c, 0.62) if c.min() < 0.75 else hexc("#7cb9ee")
    d = -1 if view == "side" else 1                       # the tail flops behind when walking sideways
    body = [(-66 * d, 34), (-58 * d, -8), (-30 * d, -44), (14 * d, -58), (58 * d, -46), (88 * d, -14), (100 * d, 16), (90 * d, 22), (70 * d, -2), (62 * d, 14), (66 * d, 34), (0, 22)]
    m = q.blob(body, c)
    for a, b in (((-46 * d, -40), (-6 * d, 16)), ((-8 * d, -64), (30 * d, 10)), ((42 * d, -62), (62 * d, 4))):
        s.flat(s.band(q(curve([a, ((a[0] + b[0]) / 2 + 9 * d, (a[1] + b[1]) / 2 - 4), b])), 11 * k) * m, pale, 0.95)
    q.brim(71, 22, 13, 17, "#fbf0d6")
    q.oval(97 * d, 27, 16, 16, "#fff8ea")


def paper_boat(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    if view == "side":
        q.shape([(-44, 18), (0, -74), (48, 18)], "#e9d9b4", shade=0.4)
        q.shape([(-62, -12), (62, -18), (50, 34), (-50, 34)], "#fbf0d6")
        q.ink([(-46, 2), (48, -2)], 3, "#7b6a8c", 0.5); q.ink([(-42, 14), (44, 11)], 3, "#7b6a8c", 0.5)
    else:
        q.shape([(-50, 16), (0, -82), (50, 16)], "#e9d9b4", shade=0.4)
        q.shape([(-96, -22), (-40, 6), (40, 6), (96, -22), (66, 36), (-66, 36)], "#fbf0d6")
        for j, w in enumerate((50, 44)):
            q.ink([(-w, 16 + j * 10), (w, 16 + j * 10)], 3, "#7b6a8c", 0.5)
        q.oval(-34, 20, 9, 9, "#ec3415", line=0)


def marigold(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    n = 9
    for layer in (0, 1):
        for i in range(n):
            a = np.pi * (i + (0.5 if layer else 0)) / (n - 1) * (1 if not layer else 1)
            X, Y = -np.cos(a) * 72, 26 - np.sin(a) * (16 if layer else 30)
            if layer and i == n - 1:
                continue
            c = ["#fc9a28", "#f8cb50", "#ec5a1c"][(i + layer) % 3]
            q.oval(X, Y, 18, 17, c, light=0)
            for b in range(5):
                t = b * 1.257
                q.dot(X + np.cos(t) * 9, Y + np.sin(t) * 8, 3.2, mul(c, 0.72))
            q.dot(X, Y, 4.5, "#8a3d12")


def cricket_cap(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    c = "#1f4fae"
    if view == "side":
        q.blob([(44, 10), (84, 14), (108, 30), (70, 34), (36, 30)], "#163a85")
    q.blob([(-72, 34), (-68, -16), (-34, -48), (30, -48), (66, -16), (72, 34), (0, 40)], c)
    for dx in (-30, 0, 30):
        q.ink([(dx * 0.2, -46), (dx * 1.1, -18), (dx * 1.5, 26)], 3, "#7cb9ee", 0.7)
    q.oval(0, -48, 8, 6, "#f8cb50", line=0)
    if view == "front":
        q.blob([(-64, 20), (0, 10), (64, 20), (58, 42), (0, 50), (-58, 42)], "#163a85")
        s.flat(s.mask(star_pts(*q([(0, -14)])[0], 17 * k))[0], "#f8cb50")


def chef(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    for X, Y, r in ((-44, -44, 34), (44, -46, 34), (-18, -66, 36), (22, -68, 36), (0, -40, 40)):
        q.oval(X, Y, r, r * 0.92, "#fff8ea", shade=0.16, line=0)
    q.shape([(-58, -34), (58, -34), (66, 34), (-66, 34)], "#fff8ea", shade=0.2, line=0)
    for dx in (-38, -13, 13, 38):
        q.ink([(dx, -30), (dx * 1.1, 10)], 3, "#b9a7c0", 0.55)
    q.brim(68, 16, 11, 16, "#f3e2c0")


def turban(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    c = "#d4245f"
    if view == "back":
        q.blob([(-10, 20), (14, 20), (30, 84), (4, 90), (-14, 80)], mul(c, 0.8))
    q.blob([(-76, 34), (-80, -8), (-48, -50), (0, -62), (48, -50), (80, -8), (76, 34), (0, 30)], c)
    for a in ([(-78, 16), (-20, -30), (46, -50)], [(-74, 32), (0, -12), (70, -30)], [(78, 10), (40, 4), (6, 22)], [(-60, -34), (-30, -46), (0, -60)]):
        q.ink(a, 5, "#f7a3bd", 0.75)
        q.ink([(u, v + 6) for u, v in a], 4, mul(c, 0.66), 0.7)
    if view != "back":
        X = 0 if view == "front" else 36
        q.blob([(X - 5, -34), (X - 14, -72), (X + 2, -100), (X + 16, -74), (X + 6, -34)], "#12b0a2")
        q.oval(X, -28, 12, 14, "#f8cb50"); q.dot(X, -28, 6, "#ec3415")


def party(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    m = q.shape([(-40, 22), (2, -108), (40, 22), (0, 32)], "#12b0a2")
    for X, Y, c in ((-18, 4, "#f8cb50"), (12, 12, "#ef5d8c"), (8, -24, "#fff8ea"), (-8, -42, "#ef5d8c"), (6, -66, "#f8cb50"), (28, 2, "#fff8ea"), (-30, 20, "#fff8ea")):
        s.flat(s.mask(q(ell(X, Y, 8, 8)))[0] * m, c)
    for a in range(9):
        t = a / 9 * 2 * np.pi
        q.rod([(2, -106), (2 + np.cos(t) * 24, -106 + np.sin(t) * 22)], 6, ["#ec3415", "#f8cb50", "#ef5d8c"][a % 3], line=0, shade=0)


def saucepan(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    if view != "back":
        q.rod([(60, -14), (132, -26)] if view == "front" else [(-60, -14), (-132, -24)], 17, "#3a2a4a")
    else:
        q.rod([(-60, -14), (-132, -26)], 17, "#3a2a4a")
    q.shape(np.vstack([[(-72, 30), (-66, -44)], ell(0, -44, 66, 18, 180, 360, 16), [(66, -44), (72, 30)], ell(0, 28, 72, 14, 0, 180, 16)]), "#b9c9dc")
    q.ink([(-48, -32), (-50, 16)], 9, "#fff8ea", 0.8)
    q.brim(76, 18, 13, 12, "#8ea4bf")


def moonband(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    for sx in (-1, 1):
        q.rod([(sx * 24, 10), (sx * 34, -28), (sx * 46, -56)], 6, "#fbf0d6", line=0)
        if sx < 0:
            X, Y, r = sx * 50, -74, 24
            a = ell(X, Y, r, r, 40, 320, 26); b = ell(X + 11, Y, r * 0.74, r * 0.74, 310, 50, 20)
            q.shape(np.vstack([a, b]), "#f8cb50")
        else:
            q.shape(star_pts(sx * 50, -74, 27, 0.2), "#f8cb50")
    q.shape(np.vstack([ell(0, 30, 74, 34, 190, 350, 24), ell(0, 34, 70, 22, 350, 190, 24)]), "#8a5bd6")


def owl(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    c = "#8c5a37"
    for sx in (-1, 1):
        q.blob([(sx * 30, -30), (sx * 62, -84), (sx * 72, -20)], mul(c, 0.8))
    q.blob([(-76, 36), (-78, -14), (-44, -48), (44, -48), (78, -14), (76, 36), (0, 30)], c)
    if view == "back":
        for r in range(3):
            for i in range(-2, 3):
                q.ink(ell(i * 26 + (13 if r % 2 else 0), -20 + r * 17, 11, 10, 10, 170, 8), 4, "#d2a56c", 0.8)
        return
    X = 0 if view == "front" else 30
    for sx in (-1, 1):
        if view == "side" and sx < 0:
            continue
        q.oval(X + sx * 27, -10, 25, 25, "#fbf0d6", line=0); q.dot(X + sx * 27, -9, 14, "#f8cb50"); q.dot(X + sx * 27, -9, 8, "#1c1226")
    q.shape([(X - 9, -4), (X + 9, -4), (X, 18)] if view == "front" else [(X + 48, -8), (X + 66, 4), (X + 46, 12)], "#fc9a28", line=0)


def crown(s, x, y, k, view, colour):
    q = At(s, x, y, k)
    m = q.shape([(-62, 32), (-72, -44), (-38, -14), (0, -64), (38, -14), (72, -44), (62, 32), (0, 42)], "#f8cb50")
    for X, Y in ((-72, -46), (0, -66), (72, -46)):
        q.oval(X, Y, 9, 9, "#ec3415", line=0)
    s.flat(s.band(q([(-64, 26), (0, 35), (64, 26)]), 6 * k) * m, "#d08a1c")
    for X, c in ((-36, "#12b0a2"), (0, "#ef5d8c"), (36, "#12b0a2")):
        q.oval(X, 8, 8, 10, c, line=0)


HATS = dict(nightcap=nightcap, paperboat=paper_boat, marigold=marigold, cap=cricket_cap, chef=chef, turban=turban, party=party, saucepan=saucepan, moonband=moonband, owl=owl, crown=crown)
HAT_IDS = [h for h in HATS if h != "nightcap"]
CELL = 128           # atlas cell; the anchor (crown) sits at (CELL/2, ANCHOR_Y); drawn at the kid sheets' scale
ANCHOR_Y = 74

if __name__ == "__main__":
    cols = [("nightcap", c) for c in CHAR_HEX] + [(h, "#ffffff") for h in HAT_IDS]
    A = Image.new("RGBA", (CELL * len(cols), CELL * 3))
    for r, view in enumerate(("front", "side", "back")):
        for i, (h, c) in enumerate(cols):
            s = Sprite(CELL * 2, CELL * 2, 900 + i)
            HATS[h](s, CELL, ANCHOR_Y * 2, 0.9, view, c)
            A.paste(s.finish((CELL, CELL)), (i * CELL, r * CELL))
    save(A, "hats.webp", quality=90)
