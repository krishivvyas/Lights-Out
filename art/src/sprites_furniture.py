"""Big furniture as grainy picture-book cut-outs -> public/art/furniture.webp + client/game/furniture-atlas.json.

Pieces are assembled from boxes and painted in the game camera's own projection (58 degrees down): a box shows its
front face foreshortened by cos(58) and its top by sin(58), so the picture covers exactly the tiles it stands on.
Every piece that can stand along a side wall is painted twice: "<kind>" faces the viewer, "<kind>:side" faces right.
"""
import sys
from atlas import *  # noqa: F401,F403

PITCH = np.radians(58)
CO, SI = float(np.cos(PITCH)), float(np.sin(PITCH))
PP = 220   # paint pixels per metre
PX = 110   # atlas pixels per metre
DARK, STEEL, WOOD_D, CREAM, LEAF = "#1c2c66", "#c3d6ee", "#8a4526", "#f3ead6", "#4fae52"
BOOKS = ["#e2401f", "#1f6fe0", "#58a65c", "#f9c02e", "#8a3fae", "#f3ead6", "#fb8a2e", "#12a596"]


class Piece:
    """local metres: x 0..L along the piece, z 0 (back) .. D (front), y up"""
    def __init__(self, L, D, H, side, seed, extra=0.5):
        self.L, self.D, self.H, self.side = L, D, H, side
        self.fw, self.fd = (D, L) if side else (L, D)
        self.m = 24
        self.W = int(self.fw * PP + self.m * 2)
        self.Hp = int((self.fd * SI + (H + extra) * CO) * PP + self.m * 2)
        self.s = Sprite(self.W, self.Hp, seed)
        self.base = self.Hp - self.m

    def at(self, x, y, z):
        if self.side:
            x, z = z, x  # turned (and mirrored): the x = 0 end is at the back
        return (self.m + x * PP, self.base - (y * CO + (self.fd - z) * SI) * PP)

    def quad(self, pts, c, rnd=None, r=10, **kw):
        kw.pop("wobble", None)
        return self.s.shape(soft_corners([self.at(*p) for p in pts], rnd, r), c, **kw)

    def box(self, x, y, z, w, h, d, c, top=None, line=2.4, **kw):
        c = col(c)
        t = y + h
        self.quad([(x, t, z), (x + w, t, z), (x + w, t, z + d), (x, t, z + d)], tint(c, 0.24) if top is None else top, rnd=(0, 1), r=16, shade=0.14, light=0.12, line=line)
        if h > 0.015:
            if self.side:
                self.quad([(x + w, t, z), (x + w, t, z + d), (x + w, y, z + d), (x + w, y, z)], mul(c, 0.9), rnd=(2, 3), line=line, **kw)
            else:
                self.quad([(x, t, z + d), (x + w, t, z + d), (x + w, y, z + d), (x, y, z + d)], c, rnd=(2, 3), line=line, **kw)

    def front(self, x, y, w, h, c, z=None, **kw):
        """panel on the front face (invisible from the side)"""
        if not self.side:
            z = self.D if z is None else z
            self.quad([(x, y + h, z), (x + w, y + h, z), (x + w, y, z), (x, y, z)], c, **kw)

    def knob(self, x, y, c=HONEY, r=7, z=None):
        if not self.side:
            X, Y = self.at(x, y, self.D if z is None else z)
            self.s.oval(X, Y, r, r * 0.8, c, line=1.6)

    def disc(self, x, y, z, r, c, **kw):
        X, Y = self.at(x, y, z)
        self.s.oval(X, Y, r * PP, r * PP * SI, c, **kw)

    def ball(self, x, y, z, rx, ry, c, **kw):
        X, Y = self.at(x, y, z)
        self.s.oval(X, Y, rx * PP, ry * PP, c, **kw)

    def line(self, pts, w=2.4, c=None, k=0.8):
        self.s.ink([self.at(*p) for p in pts], w, c, k)

    def rug(self, x, z, w, d, y, c, **kw):
        """soft rounded cloth / cushion lying on a surface"""
        pts = [(x, y, z + d * 0.1), (x + w * 0.1, y, z), (x + w * 0.9, y, z), (x + w, y, z + d * 0.1), (x + w, y, z + d * 0.9), (x + w * 0.9, y, z + d), (x + w * 0.1, y, z + d), (x, y, z + d * 0.9)]
        return self.s.blob([self.at(*p) for p in pts], c, **kw)


def books(q, x0, x1, y, h, z, d, seed):
    r = np.random.default_rng(seed)
    x = x0
    while x < x1 - 0.05:
        w = r.uniform(0.05, 0.1)
        hh = h * r.uniform(0.68, 0.95)
        q.box(x, y, z, min(w, x1 - x), hh, d, BOOKS[int(r.integers(len(BOOKS)))], line=1.5, shade=0.12)
        x += w + 0.004


def bed(q):
    L, D = q.L, q.D
    q.box(0, 0, 0, 0.1, 0.95, D, "#b65a2a")
    q.box(0.08, 0.08, 0.03, L - 0.1, 0.22, D - 0.06, "#96481f")
    q.box(0.1, 0.3, 0.04, L - 0.16, 0.18, D - 0.08, "#fbf4e4")
    for z in (0.14, D / 2 + 0.06):
        q.rug(0.14, z, 0.46, D / 2 - 0.2, 0.56, "#ffffff", line=2)
    q.box(0.72, 0.34, 0.0, L - 0.76, 0.2, D, "#1566cc")
    q.quad([(0.72, 0.545, 0), (0.95, 0.545, 0), (0.95, 0.545, D), (0.72, 0.545, D)], "#f8cb50", line=1.8)
    r = np.random.default_rng(8)
    for k in range(13):
        x, z = 1.08 + (k % 4) * 0.23, 0.2 + (k // 4) * 0.46 + (k % 2) * 0.16
        if z < D - 0.1 and x < L - 0.08:
            X, Y = q.at(x, 0.55, z)
            a = r.uniform(0, 6)
            s = [(X + np.cos(a + i * np.pi / 5) * (15 if i % 2 == 0 else 7), Y + np.sin(a + i * np.pi / 5) * (15 if i % 2 == 0 else 7) * 0.85) for i in range(10)]
            q.s.shape(s, HONEY, wobble=0, line=1.2, shade=0, light=0)
    q.box(L - 0.07, 0, 0, 0.07, 0.5, D, "#b65a2a")


def almirah(q):
    L, D, H = q.L, q.D, q.H
    q.box(0, 0, 0.1, L, H, D - 0.1, "#2fa7a0")
    q.front(0.05, 0.16, L / 2 - 0.07, H - 0.26, "#4cc2b8", line=2)
    q.front(L / 2 + 0.02, 0.16, L / 2 - 0.07, H - 0.26, "#4cc2b8", line=2)
    q.front(L / 2 + 0.1, H * 0.48, L / 2 - 0.23, H * 0.36, "#d5f5ee", line=1.8)
    q.knob(L / 2 - 0.07, H * 0.5); q.knob(L / 2 + 0.06, H * 0.42)
    q.box(0.12, H, 0.25, 0.56, 0.2, 0.42, "#e2401f")
    q.line([(0.4, H + 0.2, 0.25), (0.4, H + 0.2, 0.67), (0.4, H, 0.67)], 4, HONEY)


def sofa(q):
    L, D = q.L, q.D
    c = "#e8432a"
    q.box(0, 0.05, 0.02, L, 0.8, 0.26, c)
    q.box(0.16, 0.05, 0.26, L - 0.32, 0.26, D - 0.3, "#bc2814")
    n = 2
    w = (L - 0.36) / n
    for k in range(n):
        q.box(0.18 + k * w, 0.3, 0.28, w - 0.02, 0.14, D - 0.34, "#fb7350", line=2.2)
    q.box(0, 0.05, 0.1, 0.19, 0.56, D - 0.12, c)
    q.box(L - 0.19, 0.05, 0.1, 0.19, 0.56, D - 0.12, c)
    q.rug(0.28, 0.2, 0.42, 0.38, 0.56, HONEY, line=2)
    q.rug(L - 0.68, 0.22, 0.4, 0.36, 0.56, "#7cbbe6", line=2)


def dining_table(q):
    L, D, H = q.L, q.D, q.H
    for x in (0.08, L - 0.16):
        q.box(x, 0, 0.08, 0.09, H - 0.06, 0.09, "#9c5026", line=1.8)
        q.box(x, 0, D - 0.18, 0.09, H - 0.06, 0.09, "#9c5026", line=1.8)
    q.box(0, H - 0.08, 0, L, 0.08, D, "#d98442")
    q.quad([(0.35, H + 0.005, -0.0), (L - 0.35, H + 0.005, 0.0), (L - 0.35, H + 0.005, D), (0.35, H + 0.005, D)], "#f3ead6", line=1.8)
    for x in (0.48, L - 0.48):
        q.line([(x, H + 0.01, 0.02), (x, H + 0.01, D - 0.02)], 5, "#d9573f")
    q.disc(L / 2, H + 0.02, D / 2, 0.19, "#8fc7cf", line=2)
    for dx, dz, c in ((-0.07, 0.02, "#e8883d"), (0.06, 0.03, "#d9573f"), (0.0, -0.06, "#9ac26a")):
        q.ball(L / 2 + dx, H + 0.1, D / 2 + dz, 0.07, 0.07, c, line=1.8)
    for x, z in ((0.22, D * 0.5), (L - 0.22, D * 0.5)):
        q.disc(x, H + 0.01, z, 0.11, "#ffffff", line=1.8)


def counter(q):
    L, D, H = q.L, q.D, q.H
    q.box(0, 0, 0, L, H - 0.08, D, "#1c8f86")
    n = int(round(L / 0.5))
    w = L / n
    for k in range(n):
        q.front(k * w + 0.035, 0.1, w - 0.07, H - 0.28, "#35b3a6", line=1.8)
        q.knob(k * w + w * (0.78 if k % 2 == 0 else 0.22), H * 0.66, r=6)
    q.box(-0.0, H - 0.08, 0, L, 0.08, D, "#d8cfc0", top="#efe7d8")
    y = H + 0.005
    q.quad([(0.2, y, 0.18), (0.85, y, 0.18), (0.85, y, 0.72), (0.2, y, 0.72)], "#b5cbe8", line=2)
    q.quad([(0.27, y, 0.25), (0.78, y, 0.25), (0.78, y, 0.65), (0.27, y, 0.65)], "#6d8fc4", line=1.6, light=0)
    q.line([(0.52, H + 0.3, 0.1), (0.52, H + 0.3, 0.3)], 9, "#dfe6ee"); q.line([(0.52, H, 0.1), (0.52, H + 0.3, 0.1)], 9, "#dfe6ee")
    x0 = L - 1.15
    q.box(x0, H, 0.2, 0.85, 0.05, 0.5, "#22357a")
    for dx in (0.22, 0.63):
        q.disc(x0 + dx, H + 0.06, 0.45, 0.14, "#6b7488", line=1.8); q.disc(x0 + dx, H + 0.07, 0.45, 0.07, LAMP, line=1.4)
    if L > 2:
        q.rug(1.2, 0.28, 0.42, 0.4, H + 0.02, "#f0a640", line=2)
        q.ball(1.36, H + 0.08, 0.5, 0.07, 0.06, "#d9573f", line=1.6); q.ball(1.5, H + 0.06, 0.42, 0.05, 0.05, "#9ac26a", line=1.6)


def fridge(q):
    L, D, H = q.L, q.D, q.H
    q.box(0.04, 0, 0.1, L - 0.08, H, D - 0.12, "#ffd05a")
    z = D - 0.02
    q.line([(0.05, H * 0.62, z), (L - 0.05, H * 0.62, z)], 4)
    q.front(L - 0.2, H * 0.68, 0.055, 0.34, "#eef2f6", z=z, line=1.6, wobble=0)
    q.front(L - 0.2, H * 0.22, 0.055, 0.5, "#eef2f6", z=z, line=1.6, wobble=0)
    q.front(0.16, H * 0.74, 0.22, 0.22, "#fff6da", z=z, line=1.4); q.front(0.44, H * 0.8, 0.13, 0.13, "#ef3f78", z=z, line=1.4)
    q.front(0.2, H * 0.4, 0.26, 0.3, "#f6cf7a", z=z, line=1.4)
    q.box(0.18, H, 0.3, 0.5, 0.2, 0.36, "#e3bf74")


def desk(q):
    L, D, H = q.L, q.D, q.H
    q.box(0.03, 0, 0.06, 0.07, H - 0.06, D - 0.12, "#9c5026")
    q.box(L - 0.56, 0, 0.04, 0.52, H - 0.06, D - 0.06, "#c26a34")
    for k in range(3):
        q.front(L - 0.52, 0.06 + k * 0.22, 0.44, 0.19, "#d98442", z=D - 0.02, line=1.8); q.knob(L - 0.3, 0.155 + k * 0.22, r=6, z=D - 0.02)
    q.box(0, H - 0.07, 0, L, 0.07, D, "#d98442")
    y = H + 0.005
    q.quad([(0.6, y, 0.34), (1.02, y, 0.3), (1.06, y, 0.78), (0.64, y, 0.82)], "#fffaf0", line=1.8, light=0)
    for k in range(4):
        q.line([(0.68, y, 0.42 + k * 0.09), (0.96, y, 0.4 + k * 0.09)], 2, "#8b9bd6")
    q.line([(1.12, y, 0.4), (1.2, y, 0.7)], 7, "#f9c02e")
    for k, c in enumerate(("#1f6fe0", "#e2401f", "#58a65c")):
        q.box(L - 0.5 + k * 0.02, H + k * 0.07, 0.26, 0.38, 0.07, 0.32, c, line=1.8)
    q.disc(0.24, H + 0.02, 0.28, 0.12, "#12a596", line=1.8)
    q.line([(0.24, H, 0.28), (0.24, H + 0.42, 0.28)], 8, "#0e7a70")
    X, Y = q.at(0.24, H + 0.4, 0.28)
    q.s.shape([(X - 20, Y - 26), (X + 20, Y - 26), (X + 38, Y + 18), (X - 38, Y + 18)], "#2fd0bc"); q.s.oval(X, Y + 18, 38, 8, "#fff1c4", line=1.6)


def bookshelf(q):
    L, D, H = q.L, q.D, q.H
    z0, d = 0.16, D - 0.18
    if q.side:
        q.box(0, 0, z0, L, H, d, "#b8622f")
    else:
        q.box(0, 0, z0, L, H, d, "#b8622f")
        n = 4
        for k in range(n):
            y = 0.07 + k * (H - 0.1) / n
            h = (H - 0.1) / n - 0.06
            q.front(0.07, y, L - 0.14, h, "#4a1f1c", z=z0 + d, line=1.6, light=0)
            r = np.random.default_rng(40 + k)
            x = 0.09
            while x < L - 0.18:
                w = r.uniform(0.055, 0.1)
                if r.random() < 0.12:
                    x += 0.12
                    continue
                q.front(x, y, w, h * r.uniform(0.62, 0.92), BOOKS[int(r.integers(len(BOOKS)))], z=z0 + d, line=1.3, shade=0.12, wobble=0.2)
                x += w + 0.006
    X, Y = q.at(L * 0.22, H, z0 + d * 0.5)
    q.s.cylinder(X, Y + 8, 22, 17, 24, "#e0602a")
    for a in (-2.5, -2.0, -1.57, -1.1, -0.6):
        q.s.shape(petal(X, Y - 26, a, 50, 10, n=14), LEAF, line=1.4)
    q.box(L - 0.7, H, z0 + 0.16, 0.46, 0.16, 0.36, "#fb8a2e", line=2)


def wash_basin(q):
    L, D, H = q.L, q.D, q.H
    q.box(L / 2 - 0.13, 0, 0.3, 0.26, H - 0.12, 0.26, "#e9edf0")
    q.box(0.1, H - 0.2, 0.12, L - 0.2, 0.2, D - 0.26, "#f7f9fa")
    X, Y = q.at(L / 2, H + 0.005, 0.5)
    q.s.oval(X, Y, 0.3 * PP, 0.24 * PP, "#bfe0e8", line=2.2)
    q.s.oval(X, Y + 4, 8, 6, "#6f8cc0", line=1)
    q.line([(L / 2, H, 0.17), (L / 2, H + 0.2, 0.17), (L / 2, H + 0.2, 0.34)], 10, "#b7c3cf")
    q.ball(0.22, H + 0.05, 0.28, 0.055, 0.045, "#e8a0b4", line=1.6)


def shelf_rack(q):
    L, D, H = q.L, q.D, q.H
    z0, d = 0.12, D - 0.16
    q.box(0, 0, z0, L, 0.05, d, "#6f8cc0")
    n = 3
    r = np.random.default_rng(12)
    for k in range(n):
        y = 0.08 + k * (H - 0.1) / n
        h = (H - 0.1) / n
        if not q.side:
            q.front(0.03, y, L - 0.06, h, "#203070", z=z0 + 0.02, line=0, light=0)
        x = 0.1
        while x < L - 0.3:
            w = r.uniform(0.28, 0.5)
            w = min(w, L - 0.08 - x)
            c = ["#f0a640", "#e08a3c", "#4d94ea", "#ee5a3a", "#62b560"][int(r.integers(5))]
            hh = h * r.uniform(0.45, 0.72)
            q.box(x, y + 0.03, z0 + 0.06, w, hh, d - 0.12, c, line=1.8)
            q.front(x + w * 0.3, y + 0.03 + hh * 0.35, w * 0.4, hh * 0.3, "#f3ead6", z=z0 + d - 0.06, line=1.2, shade=0)
            x += w + 0.05
        if q.side or k < n:
            for zz in ((z0 + d - 0.05),):
                q.box(0, y - 0.02, zz, L, 0.05, 0.05, "#8fb0dc", line=1.6)
    for x in (0, L - 0.06):
        q.box(x, 0, z0 + d - 0.06, 0.06, H, 0.06, "#8fb0dc", line=1.8)
    q.box(0, H - 0.04, z0, L, 0.05, d, "#8fb0dc")
    q.box(0.2, H, z0 + 0.14, 0.6, 0.24, 0.42, "#f0a640"); q.line([(0.5, H + 0.24, z0 + 0.14), (0.5, H + 0.24, z0 + 0.56), (0.5, H, z0 + 0.56)], 8, "#f3e2b8")
    q.disc(L - 0.45, H + 0.02, z0 + 0.36, 0.17, "#e2401f", line=2); q.disc(L - 0.45, H + 0.1, z0 + 0.36, 0.1, "#dd8371", line=1.8)


def jhoola(q):
    L, D = q.L, q.D
    for x in (0.02, L - 0.1):
        q.box(x, 0, 0.0, 0.08, 1.35, 0.1, WOOD_D, line=1.8)
    q.box(0.2, 0.42, 0.18, L - 0.4, 0.07, D - 0.28, "#e08a3c")
    for k in range(1, 5):
        z = 0.18 + k * (D - 0.28) / 5
        q.line([(0.22, 0.5, z), (L - 0.22, 0.5, z)], 1.8, None, 0.5)
    q.rug(0.3, 0.26, L - 0.6, D - 0.46, 0.54, "#ec3f22", line=2.2)
    q.rug(L - 0.72, 0.3, 0.36, 0.34, 0.62, "#f6cf7a", line=2)
    q.box(0.2, 0.5, 0.14, L - 0.4, 0.34, 0.06, "#c9743a")
    for x in (0.27, L - 0.27):
        for z in (0.2, D - 0.16):
            q.line([(x, 0.5, z), (x, 1.36, 0.12)], 3.6, "#8d97a6", 0.95)
    q.box(0, 1.32, 0.0, L, 0.09, 0.12, "#a5552a")


def wardrobe(q):
    L, D, H = q.L, q.D, q.H
    c = "#c26a34"
    q.box(0.02, 0, 0.1, L - 0.04, H - 0.07, D - 0.14, c)
    z = D - 0.04
    for x in (0.08, L / 2 + 0.03):
        q.front(x, 0.14, L / 2 - 0.11, H - 0.34, "#d98442", z=z, line=2.2)
        q.front(x + 0.08, 0.24, L / 2 - 0.27, H * 0.36, "#eaa45c", z=z, line=1.6)
        q.front(x + 0.08, H * 0.52, L / 2 - 0.27, H * 0.3, "#eaa45c", z=z, line=1.6)
    q.knob(L / 2 - 0.08, H * 0.48, z=z, r=8); q.knob(L / 2 + 0.08, H * 0.48, z=z, r=8)
    q.box(0, H - 0.08, 0.06, L, 0.08, D - 0.08, "#9c5026")
    q.box(0.2, H, 0.24, 0.72, 0.24, 0.46, "#2c74d8"); q.line([(0.36, H + 0.24, 0.24), (0.36, H + 0.24, 0.7), (0.36, H, 0.7)], 7, "#c26a34"); q.line([(0.76, H + 0.24, 0.24), (0.76, H + 0.24, 0.7), (0.76, H, 0.7)], 7, "#c26a34")
    q.rug(L - 0.8, 0.24, 0.6, 0.46, H + 0.06, "#f58ab0", line=2.2)
    q.line([(L - 0.74, H + 0.07, 0.48), (L - 0.26, H + 0.07, 0.48)], 3, "#f3ead6")


def tv_cabinet(q):
    L, D, H = q.L, q.D, q.H
    q.box(0, 0, 0.08, L, H, D - 0.12, "#ab5a2c")
    z = D - 0.04
    for k in range(3):
        w = L / 3
        q.front(k * w + 0.05, 0.08, w - 0.1, H - 0.16, "#c26a34" if k != 1 else "#4a1f1c", z=z, line=2); 
        if k != 1:
            q.knob(k * w + w / 2, H * 0.52, z=z)
    q.front(L / 3 + 0.12, 0.1, 0.36, 0.14, "#263a86", z=z, line=1.6)
    if q.side:
        q.box(0.4, H, 0.36, 1.1, 0.62, 0.14, "#1c2c66")
    else:
        q.box(0.4, H + 0.04, 0.36, 1.1, 0.72, 0.12, "#1c2c66")
        q.front(0.46, H + 0.11, 0.98, 0.58, "#7fa3d0", z=0.485, line=1.8)
        q.front(0.54, H + 0.36, 0.3, 0.26, "#b9d2ee", z=0.49, line=0, shade=0, light=0)
    X, Y = q.at(L - 0.2, H, 0.5)
    q.s.cylinder(X, Y + 8, 20, 15, 24, "#e0602a")
    for a in (-2.4, -1.9, -1.4, -0.8):
        q.s.shape(petal(X, Y - 24, a, 46, 10, n=14), LEAF, line=1.4)
    q.disc(0.2, H + 0.02, 0.5, 0.1, "#f6cf7a", line=1.8)


def shoe_rack(q):
    L, D, H = q.L, q.D, q.H
    q.box(0.04, 0, 0.16, L - 0.08, H, D - 0.22, "#c9743a")
    for k in range(3):
        q.front(0.1, 0.07 + k * 0.3, L - 0.2, 0.27, "#bb8d66", z=D - 0.06, line=2); q.knob(L / 2, 0.24 + k * 0.3, z=D - 0.06)
    for x in (0.2, 0.36):
        q.rug(x, 0.3, 0.13, 0.32, H + 0.03, "#ef3f78", line=1.8)
    X, Y = q.at(L - 0.26, H, 0.48)
    q.s.cylinder(X, Y + 8, 20, 22, 36, "#7cbbe6")
    for dx, c in ((-14, "#f6cf7a"), (2, "#e07a9a"), (16, "#f2ab60")):
        q.s.ink([(X, Y - 34), (X + dx, Y - 60)], 3, "#1f7a48"); q.s.oval(X + dx, Y - 64, 11, 10, c, line=1.6)


# kind: (painter, L, D, H, can stand along a side wall)
PIECES = dict(bed=(bed, 2, 2, 0.6, True), almirah=(almirah, 1, 1, 2.0, False), sofa=(sofa, 2, 1, 0.9, True), dining_table=(dining_table, 2, 1, 0.8, True),
              counter=(counter, 3, 1, 0.95, True), fridge=(fridge, 1, 1, 1.8, False), desk=(desk, 2, 1, 0.78, True), bookshelf=(bookshelf, 2, 1, 1.9, True),
              wash_basin=(wash_basin, 1, 1, 0.9, False), shelf_rack=(shelf_rack, 2, 1, 1.8, True), jhoola=(jhoola, 2, 1, 1.4, True), wardrobe=(wardrobe, 2, 1, 2.1, True),
              tv_cabinet=(tv_cabinet, 2, 1, 0.6, True), shoe_rack=(shoe_rack, 1, 1, 1.0, False))
INSET = 0.05  # keep a hair of floor around every piece

if __name__ == "__main__":
    items, meta = {}, {}
    i = 0
    for k, (fn, L, D, H, turn) in PIECES.items():
        for side in ((False, True) if turn else (False,)):
            i += 1
            q = Piece(L - INSET * 2, D - INSET, H, side, 6000 + i, extra=0.75)
            fn(q)
            im, box = trim(q.s.finish(None, rim=3))
            name = k + (":side" if side else "")
            f = PX / PP
            items[name] = im.resize((round(im.size[0] * f), round(im.size[1] * f)), Image.LANCZOS)
            # ox: picture centre relative to footprint centre; oy: how far the picture starts below the footprint's front edge
            meta[name] = (((box[0] + box[2]) / 2 - q.W / 2) / PP, (box[3] - q.base) / PP)
    A, at = pack(items, 1400)
    save(A, "furniture.webp", quality=88)
    write_meta("furniture-atlas", A.size, {k: dict(x=x, y=y, w=w, h=h, ww=round(w / PX, 3), wh=round(h / PX, 3), ox=round(float(meta[k][0]), 3), oy=round(float(meta[k][1]), 3)) for k, (x, y, w, h) in at.items()})
    b = Image.new("RGBA", A.size, (70, 78, 120, 255)); b.alpha_composite(A); b.convert("RGB").save(os.path.join(ROOT, "screenshots", "furn-proof.png"))
