"""Grain sprites: picture-book cut-outs on a transparent cell, painted with the claude-drawing `GrainBook` brush.

Look (art/STYLE.md): one big flat chalky shape per thing, no outline. Form comes from ONE flat darker shape on the lower
right and ONE dry lighter scumble on the upper left. A shape laid over another drops a thin dark contact edge on it, so
things separate without lines. Coordinates are paint pixels (sprites are painted at 2x and scaled down).
"""
from common import *  # noqa: F401,F403
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from grainbook import GrainBook, Region

SS = 2
_TEX = {}


def mul(c, k):
    return np.clip(col(c) * k, 0, 1)


def tint(c, k, to=(1, 0.97, 0.9)):
    c = col(c)
    return c + (np.asarray(to, np.float32) - c) * k


def col(c):
    if isinstance(c, str):
        return hexc(c)
    if isinstance(c, (int, np.integer)):
        return hexc("#%06x" % c)
    return np.asarray(c, np.float32)


def deep(c, k=0.62):
    """shade colour: darker AND cooler (night leaks into every shadow)"""
    return np.clip(col(c) * k * np.array([0.94, 0.9, 1.1], np.float32) + np.array([0.0, 0.0, 0.035], np.float32), 0, 1)


def ell(cx, cy, rx, ry, a0=0.0, a1=360.0, n=48, rot=0.0):
    t = np.radians(np.linspace(a0, a1, n))
    x, y = np.cos(t) * rx, np.sin(t) * ry
    c, s = np.cos(rot), np.sin(rot)
    return np.stack([cx + x * c - y * s, cy + x * s + y * c], 1)


def smooth(pts, per=10):
    """closed Catmull-Rom curve through the points"""
    P = np.asarray(pts, np.float32)
    a, b, c, d = (np.roll(P, r, 0)[:, None] for r in (1, 0, -1, -2))
    t = np.linspace(0, 1, per, endpoint=False)[None, :, None]
    return (0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (-a + 3 * b - 3 * c + d) * t ** 3)).reshape(-1, 2)


def curve(pts, per=10):
    """open Catmull-Rom curve"""
    P = np.asarray(pts, np.float32)
    if len(P) < 3:
        return P
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
        t = np.linspace(0, 1, per, endpoint=False)[:, None]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.vstack(out + [P[-2][None]])


def soft_corners(pts, which=None, r=9):
    """round some corners of a polygon (picture-book furniture has no hard edges)"""
    P = [np.asarray(p, np.float32) for p in pts]
    n, out = len(P), []
    for i, p in enumerate(P):
        if which is not None and i not in which:
            out.append(p)
            continue
        a, b = P[i - 1] - p, P[(i + 1) % n] - p
        la, lb = np.hypot(*a), np.hypot(*b)
        q = min(r, la * 0.4, lb * 0.4)
        A, B = p + a / max(la, 1e-3) * q, p + b / max(lb, 1e-3) * q
        for t in np.linspace(0, 1, 6):
            out.append((1 - t) ** 2 * A + 2 * t * (1 - t) * p + t * t * B)
    return out


def star_pts(cx, cy, r, rot=0.0, inner=0.48):
    return [(cx + np.cos(rot + i * np.pi / 5 - np.pi / 2) * (r if i % 2 == 0 else r * inner),
             cy + np.sin(rot + i * np.pi / 5 - np.pi / 2) * (r if i % 2 == 0 else r * inner)) for i in range(10)]


def petal(x, y, ang, L, w, n=12, curl=0.12):
    """leaf / petal outline from (x, y) along `ang` (radians)"""
    t = np.linspace(0, 1, n)
    half = w * np.sin(np.pi * t ** 0.8) ** 0.9
    bend = curl * L * t * t
    up = np.stack([t * L, bend - half], 1)
    dn = np.stack([t * L, bend + half], 1)[::-1]
    P = np.vstack([up, dn])
    c, s = np.cos(ang), np.sin(ang)
    return np.stack([x + P[:, 0] * c - P[:, 1] * s, y + P[:, 0] * s + P[:, 1] * c], 1)


class _Page(GrainBook):
    """GrainBook whose textures are shared between sprites of one size"""
    def __init__(self, W, H, seed, k):
        super().__init__(W, H, seed=seed, keep_stages=False)
        self.k = k
        key = (W, H, round(k, 2))
        if key not in _TEX:
            s, self.seed = self.seed, 7
            self._textures()
            _TEX[key] = (self.T, self.G, self.EN, self.MOT, self.SP, self._streaks)
            self.seed = s
        self.T, self.G, self.EN, self.MOT, self.SP, self._streaks = _TEX[key]


class Sprite:
    def __init__(self, W, H, seed=1, k=0.75):
        self.W, self.H, self.k = W, H, k
        self.p = _Page(W, H, seed, k)
        self.rng = np.random.default_rng(seed + 99)
        self.sil = np.zeros((H, W), np.float32)
        self.YY, self.XX = np.mgrid[0:H, 0:W].astype(np.float32)

    # ---- masks
    def mask(self, pts, wobble=0.0):
        P = np.asarray(pts, np.float32).copy()
        if wobble:
            n = len(P)
            k = np.arange(n) / max(1, n) * 2 * np.pi
            a, b = self.rng.uniform(0, 6.28, 2)
            P[:, 0] += wobble * np.sin(k * 3 + a)
            P[:, 1] += wobble * np.sin(k * 4 + b)
        im = Image.new("L", (self.W * SS, self.H * SS), 0)
        ImageDraw.Draw(im).polygon([(float(x) * SS, float(y) * SS) for x, y in P], fill=255)
        return np.asarray(im.resize((self.W, self.H), Image.BOX), np.float32) / 255, P

    def band(self, pts, width, w1=None):
        """round-ended ribbon (width may change to w1)"""
        im = Image.new("L", (self.W * SS, self.H * SS), 0)
        d = ImageDraw.Draw(im)
        P = np.asarray(pts, np.float32)
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        n = max(2, int(L[-1] / 1.5))
        s = np.linspace(0, L[-1], n)
        r = np.linspace(width, width if w1 is None else w1, n) * SS / 2
        for x, y, q in zip(np.interp(s, L, P[:, 0]) * SS, np.interp(s, L, P[:, 1]) * SS, r):
            d.ellipse((x - q, y - q, x + q, y + q), fill=255)
        return np.asarray(im.resize((self.W, self.H), Image.BOX), np.float32) / 255

    @staticmethod
    def shift(m, dx, dy):
        o = np.zeros_like(m)
        H, W = m.shape
        dx, dy = int(round(dx)), int(round(dy))
        o[max(0, dy):H + min(0, dy), max(0, dx):W + min(0, dx)] = m[max(0, -dy):H + min(0, -dy), max(0, -dx):W + min(0, -dx)]
        return o

    def _fill(self, m, c, **kw):
        ys, xs = np.nonzero(m > 0.02)
        if not len(xs):
            return
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        self.p.fill(Region(y0, x0, m[y0:y1, x0:x1]), c, seed=int(self.rng.integers(1 << 30)), **kw)

    # ---- paint
    def paint(self, m, colour, shade=0.3, light=0.16, line=2.0, clip=None, cut=True, angle=None, edge=0.6, warm=False):
        """one flat grainy shape; shade / light set the strength of the flat form shadow and the dry highlight"""
        if clip is not None:
            m = m * clip
        ys, xs = np.nonzero(m > 0.05)
        if not len(xs):
            return m
        c = col(colour)
        w, h = np.ptp(xs) + 1, np.ptp(ys) + 1
        size = min(w, h)
        ang = (90 if h > w * 1.3 else 0 if w > h * 1.3 else -35) if angle is None else angle
        if line:  # contact edge dropped on whatever is behind
            lo = 2 if size < 30 else 3
            sh = np.clip(np.maximum(self.shift(m, lo, lo), self.shift(m, -1, 1)) - m, 0, 1) * self.sil
            self._fill(sh, "#2c1a44", alpha=0.36, dry=0, edge=0, streak=0, mottle=0)
        # first coat, so the paper never shows through a small sprite
        C = self.p.C
        C += (np.clip(m * 1.5, 0, 1))[..., None] * (c * 0.94 - C)
        self._fill(m, c, angle=ang, streak=0.34, grain=1.0, mottle=0.16, dry=0.16, dry_px=4 * self.k, edge=edge, soft=0.8, rim=0.05, hi=tint(c, 0.17), lo=deep(c, 0.87))
        if shade and size > 12:
            d = np.clip(size * 0.17, 3, 26)
            cres = np.clip(m - self.shift(m, -d, -d * 0.8), 0, 1) * (m > 0.5)
            self._fill(cres, np.clip(c * [0.86, 0.68, 0.64], 0, 1) if warm else deep(c, 0.74), alpha=min(1, shade * 2.4), angle=ang, dry=0.35, dry_px=5 * self.k, edge=1.3, soft=1.4, streak=0.3, mottle=0.1, skip=0.7)
        if light and size > 18:
            d = np.clip(size * 0.15, 3, 20)
            hl = np.clip(self.shift(m, d * 0.5, d * 0.45) - self.shift(m, d * 1.6, d * 1.4), 0, 1) * m
            self._fill(hl, np.clip(tint(c, 0.16) * 1.22, 0, 1), alpha=min(1, light * 4), angle=ang, pressure=0.62, dry=0.3, dry_px=4 * self.k, edge=1.6, soft=1.4, streak=0.5, mottle=0, skip=0.8)
        if cut:
            self.sil = np.maximum(self.sil, m)
        return m

    def shape(self, pts, colour, wobble=0.0, **kw):
        m, _ = self.mask(pts, wobble)
        return self.paint(m, colour, **kw)

    def blob(self, pts, colour, **kw):
        return self.shape(smooth(pts), colour, **kw)

    def oval(self, cx, cy, rx, ry, colour, rot=0.0, **kw):
        return self.shape(ell(cx, cy, rx, ry, rot=rot), colour, **kw)

    def rod(self, pts, width, colour, w1=None, **kw):
        return self.paint(self.band(pts, width, w1), colour, shade=kw.pop("shade", 0.22), light=kw.pop("light", 0.0), **kw)

    def ink(self, pts, width=2.0, colour=None, strength=0.85, clip=None):
        """a crayon stroke on top of what's painted (never extends the silhouette)"""
        m = self.band(pts, width, max(1.0, width * 0.7))
        if clip is not None:
            m = m * clip
        self._fill(m, "#2a1c2e" if colour is None else colour, alpha=min(1, strength), dry=0, edge=0.5, soft=0.35, streak=0.2, mottle=0)

    def flat(self, m, colour, alpha=1.0, **kw):
        """plain flat colour inside what's already painted (stripes, patches, eyes)"""
        kw.setdefault("dry", 0.0)
        kw.setdefault("edge", 0.5)
        kw.setdefault("soft", 0.5)
        kw.setdefault("streak", 0.2)
        self._fill(m, colour, alpha=alpha, mottle=0, **kw)

    def dot(self, x, y, r, colour, ry=None, alpha=1.0):
        self.flat(self.mask(ell(x, y, r, r if ry is None else ry, n=28))[0], colour, alpha)

    def wash(self, m, colour, strength=0.4, soft=4):
        self._fill(blur(m, soft * 0.5) if soft else m, colour, alpha=min(1, strength * 1.3), dry=0.2, dry_px=4 * self.k, edge=1.0, soft=1.0, streak=0.3, mottle=0)

    def glow(self, cx, cy, r, amount=0.8, colour="#fff0b8"):
        for q, a in ((1.0, 0.35), (0.62, 0.6)):
            d = np.hypot(self.XX - cx, self.YY - cy) / (r * q)
            self._fill((d < 1).astype(np.float32) * self.sil, colour, alpha=a * amount, dry=0.6, edge=1.8, soft=2.4, skip=0.7, streak=0.3, mottle=0)

    # ---- common solids, drawn for a camera that looks down a little
    def cylinder(self, cx, base, rt, rb, h, colour, k=0.34, top=None, **kw):
        yb, yt = base - rb * k, base - rb * k - h
        side = np.vstack([ell(cx, yb, rb, rb * k, 0, 180, 24), ell(cx, yt, rt, rt * k, 180, 360, 24)])
        m = self.shape(side, colour, **kw)
        self.oval(cx, yt, rt, rt * k, tint(colour, 0.3) if top is None else top, shade=0.12, light=0, line=0)
        return m

    def box(self, x0, base, w, h, d, colour, top=None, line=2.2, **kw):
        c = col(colour)
        m = self.shape(soft_corners([(x0, base - h), (x0 + w, base - h), (x0 + w, base), (x0, base)], (2, 3) if d > 0 else None), c, line=line, **kw)
        if d > 0:
            self.shape(soft_corners([(x0, base - h - d), (x0 + w, base - h - d), (x0 + w, base - h + 1), (x0, base - h + 1)], (0, 1), 12), tint(c, 0.3) if top is None else top, shade=0.0, light=0.1, line=line)
        return m

    # ---- output
    def finish(self, out=None, rim=2.0, opacity=1.0, rim_colour="#241a3a"):
        """-> RGBA; a thin night-coloured edge keeps the silhouette readable on any floor"""
        s = np.clip(self.sil, 0, 1)
        fr = np.clip(blur(s, 0.8) + (self.p.EN - 0.5) * 0.28 + 0.03 * self.p.G, 0, 1) * (blur(s, 0.8) > 0.02)
        body = np.clip((fr - 0.36) / 0.3, 0, 1)
        g = body
        if rim:
            grown = Image.fromarray((s * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(int(round(rim)) * 2 + 1))
            g = np.clip((blur(np.asarray(grown, np.float32) / 255, 0.9) - 0.25) / 0.5, 0, 1)
        rgb = np.clip(self.p.C, 0, 1) * body[..., None] + col(rim_colour) * (1 - body[..., None])
        im = Image.fromarray((np.dstack([np.clip(rgb, 0, 1), np.maximum(g, body) * opacity]) * 255).astype(np.uint8), "RGBA")
        return im.resize(out, Image.LANCZOS) if out else im
