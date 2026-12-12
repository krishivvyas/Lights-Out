"""Cut-out sprite painter: transparent watercolour shapes with a soft sepia pen line, on a transparent cell.

A thin layer over the claude-drawing `Watercolor` class made for small game sprites:
  - every shape is an opaque piece of painted paper (lift, then glaze), so later shapes sit in front of earlier ones
  - fine paper grain, gentle dried rims, light from the upper left, shade pooled on the lower right
  - the finished silhouette gets a pale paper rim, like a picture cut out with scissors
Coordinates are in cell pixels at paint resolution (sprites are painted at 2x and scaled down).
"""
from common import *  # noqa: F401,F403
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SS = 2


def mul(c, k):
    return np.clip(np.asarray(c, np.float32) * k, 0, 1)


def tint(c, k, to=(1, 1, 1)):
    c = np.asarray(c, np.float32)
    return c + (np.asarray(to, np.float32) - c) * k


def col(c):
    if isinstance(c, str):
        return hexc(c)
    if isinstance(c, int):
        return hexc("#%06x" % c)
    return np.asarray(c, np.float32)


def ell(cx, cy, rx, ry, a0=0.0, a1=360.0, n=48, rot=0.0):
    t = np.radians(np.linspace(a0, a1, n))
    x, y = np.cos(t) * rx, np.sin(t) * ry
    c, s = np.cos(rot), np.sin(rot)
    return np.stack([cx + x * c - y * s, cy + x * s + y * c], 1)


def smooth(pts, per=10):
    """closed Catmull-Rom curve through the points (round, hand-drawn outlines)"""
    P = np.asarray(pts, np.float32)
    n = len(P)
    out = []
    t = np.linspace(0, 1, per, endpoint=False)[:, None]
    for i in range(n):
        a, b, c, d = P[(i - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (-a + 3 * b - 3 * c + d) * t ** 3))
    return np.vstack(out)


class Sprite:
    def __init__(self, W, H, seed=1):
        self.W, self.H = W, H
        self.p = Watercolor(W, H, seed=seed, paper_tone="#fffdf8")
        # fine tooth only: coarse mottling reads as dirt at 100 px
        self.p.tooth = np.clip(0.5 + (self.p.noise(2.2, 2) - 0.5) * 0.8 + (self.p.noise(9, 2) - 0.5) * 0.35, 0, 1)
        self.rng = np.random.default_rng(seed + 99)
        self.sil = np.zeros((H, W), np.float32)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        self.XX, self.YY = xx, yy

    # ---- masks
    def mask(self, pts, wobble=0.6):
        P = np.asarray(pts, np.float32).copy()
        if wobble:
            n = len(P)
            k = np.arange(n) / max(1, n) * 2 * np.pi
            a, b, c, d = self.rng.uniform(0, 6.28, 4)
            P[:, 0] += wobble * (np.sin(k * 3 + a) + 0.6 * np.sin(k * 7 + b))
            P[:, 1] += wobble * (np.sin(k * 4 + c) + 0.6 * np.sin(k * 6 + d))
        im = Image.new("L", (self.W * SS, self.H * SS), 0)
        ImageDraw.Draw(im).polygon([(float(x) * SS, float(y) * SS) for x, y in P], fill=255)
        return np.asarray(im.resize((self.W, self.H), Image.BOX), np.float32) / 255, P

    def band(self, pts, width):
        im = Image.new("L", (self.W * SS, self.H * SS), 0)
        d = ImageDraw.Draw(im)
        q = [(float(x) * SS, float(y) * SS) for x, y in pts]
        d.line(q, fill=255, width=max(1, int(width * SS)), joint="curve")
        r = width * SS / 2
        for x, y in (q[0], q[-1]):
            d.ellipse((x - r, y - r, x + r, y + r), fill=255)
        return np.asarray(im.resize((self.W, self.H), Image.BOX), np.float32) / 255

    # ---- paint
    def paint(self, m, colour, shade=0.28, light=0.16, line=2.2, clip=None, gran=0.22, cut=True):
        """one piece of painted paper: base wash, light upper left, shade lower right, pen line around it"""
        if clip is not None:
            m = m * clip
        ys, xs = np.nonzero(m > 0.05)
        if not len(xs):
            return m
        c = col(colour)
        p = self.p
        # opaque: cover whatever is behind
        p.img = p.img * (1 - m[..., None]) + p.base * m[..., None]
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        w, h = max(6, x1 - x0), max(6, y1 - y0)
        u, v = (self.XX - x0) / w, (self.YY - y0) / h
        p.glaze(m, c, 0.94, edge=0.3, gran=gran, variation=0.12)
        if shade:
            p.glaze(m * np.clip((u * 0.75 + v * 0.85 - 0.72) * 1.7, 0, 1), mul(c, 0.55) * [0.95, 0.92, 1.05], shade * 1.5, edge=0.0, gran=gran, variation=0.1)
        if light:
            p.lift(m * np.clip((0.62 - u * 0.8 - v * 0.75) * 1.8, 0, 1), light * 2)
        if line:
            self.outline(m, line, c)
        if cut:
            self.sil = np.maximum(self.sil, m)
        return m

    def outline(self, m, width=2.2, c=None, strength=0.8):
        inner = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(width * 0.62)), np.float32) / 255
        ring = np.clip((m - inner) * 2.6, 0, 1) * m
        ink = INK if c is None else INK * 0.72 + mul(c, 0.4) * 0.28
        pressure = 0.75 + 0.5 * self.p.noise(40, 2)
        self.p.img *= 1 - (np.clip(ring * strength * pressure, 0, 1))[..., None] * (1 - ink)

    def shape(self, pts, colour, wobble=0.6, **kw):
        m, _ = self.mask(pts, wobble)
        return self.paint(m, colour, **kw)

    def blob(self, pts, colour, **kw):
        return self.shape(smooth(pts), colour, **kw)

    def oval(self, cx, cy, rx, ry, colour, rot=0.0, **kw):
        return self.shape(ell(cx, cy, rx, ry, rot=rot), colour, wobble=kw.pop("wobble", 0.5), **kw)

    def rod(self, pts, width, colour, **kw):
        return self.paint(self.band(pts, width), colour, line=kw.pop("line", 1.6), shade=kw.pop("shade", 0.2), light=kw.pop("light", 0.0), **kw)

    def ink(self, pts, width=2.0, colour=None, strength=0.85, clip=None):
        """a pen stroke on top of what's painted (never extends the silhouette)"""
        m = self.band(pts, width) * strength
        if clip is not None:
            m = m * clip
        if colour is None:
            self.p.img *= 1 - m[..., None] * (1 - INK)
        else:  # body colour (gouache): covers, so pale lines show on dark paint
            self.p.img = self.p.img * (1 - m[..., None]) + self.p.base * col(colour) * m[..., None]

    def wash(self, m, colour, strength=0.4, soft=4):
        """transparent glaze on top (blush, stains, stripes)"""
        self.p.glaze(blur(m, soft) if soft else m, col(colour), strength, edge=0, gran=0.15, variation=0.1)

    def glow(self, cx, cy, r, amount=0.8):
        d = np.hypot(self.XX - cx, self.YY - cy) / r
        self.p.lift(np.clip(1 - d, 0, 1) ** 1.5 * self.sil, amount)

    # ---- common solids, drawn for a camera that looks down a little
    def cylinder(self, cx, base, rt, rb, h, colour, k=0.34, top=None, **kw):
        """standing cylinder / bucket / pot: side wall + elliptical top. base = y of the front of the foot"""
        yb, yt = base - rb * k, base - rb * k - h
        side = np.vstack([ell(cx, yb, rb, rb * k, 0, 180, 24), ell(cx, yt, rt, rt * k, 180, 360, 24)])
        m = self.shape(side, colour, **kw)
        self.oval(cx, yt, rt, rt * k, tint(col(colour), 0.22) if top is None else top, shade=0.1, light=0.05)
        return m

    def box(self, x0, base, w, h, d, colour, top=None, line=2.2, **kw):
        """upright box: front face w x h standing on y=base, with a top face d px deep above it"""
        c = col(colour)
        if d > 0:
            self.shape([(x0, base - h - d), (x0 + w, base - h - d), (x0 + w, base - h + 1), (x0, base - h + 1)], tint(c, 0.25) if top is None else top, shade=0.1, light=0.1, line=line)
        return self.shape([(x0, base - h), (x0 + w, base - h), (x0 + w, base), (x0, base)], c, line=line, **kw)

    # ---- output
    def finish(self, out=None, rim=3.5, opacity=1.0):
        """-> RGBA with a thin cut-paper rim around the silhouette"""
        s = Image.fromarray((np.clip(self.sil, 0, 1) * 255).astype(np.uint8))
        r = int(round(rim))
        grown = s.filter(ImageFilter.MaxFilter(r * 2 + 1)) if r else s
        a = np.asarray(grown.filter(ImageFilter.GaussianBlur(1.1)), np.float32) / 255
        a = np.clip((a - 0.25) / 0.5, 0, 1) if r else np.asarray(s, np.float32) / 255
        rgb = np.clip(self.p.img, 0, 1)
        m = np.clip(self.sil, 0, 1)[..., None]
        rimc = np.array([0.93, 0.89, 0.80], np.float32)
        rgb = rgb * m + rimc * (1 - m)  # rim colour also fills the transparent area, so mipmaps never bleed dark
        im = Image.fromarray((np.dstack([rgb, a * opacity]) * 255).astype(np.uint8), "RGBA")
        return im.resize(out, Image.LANCZOS) if out else im
