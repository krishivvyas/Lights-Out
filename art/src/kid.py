"""The night-owl kid: one posable picture-book figure used everywhere (game sheets, portraits, key art, cards).

A `Pose` is plain numbers; `kid(s, cx, ground, k, colour, pose, look)` paints it on a `Sprite` and returns the hat
anchor. Local units: the kid is ~280 tall (feet at 0, up is negative y), head centre at y = -190.
"""
from dataclasses import dataclass, replace
from grain import *  # noqa: F401,F403

#        skin       hair       style
KIDS = [("#f7c49f", "#4a2717", "tuft"), ("#b97a4e", "#1d1412", "curls"), ("#f9d3b4", "#b5482a", "bunches"), ("#8c5636", "#1b1213", "puffs"),
        ("#e3a878", "#2a1a17", "bob"), ("#fad6ba", "#d98b2b", "tuft"), ("#c98d5e", "#33201a", "bob"), ("#7d4c30", "#17100f", "curls")]
BLUSH = "#f4765f"


@dataclass
class Pose:
    view: str = "front"          # front / side (faces right) / back
    footL: tuple = (-20, 0)      # x, lift
    footR: tuple = (20, 0)
    handL: tuple = (-60, -82)    # relative to centre, ground
    handR: tuple = (60, -82)
    bob: float = 0.0             # up
    lean: float = 0.0            # degrees, whole upper body
    tilt: float = 0.0            # head
    squash: float = 0.0          # >0 squat
    eyes: str = "open"           # open blink wide happy dizzy shut left right
    mouth: str = "smile"         # smile o grin wobble yawn none
    torch: str = ""              # "" down side up
    ghost: int = -1              # wisp phase


class Rig:
    """local points -> page pixels, through an optional chain of parents"""
    def __init__(self, cx, g, k, rot=0.0, pivot=(0, 0), sx=1.0, sy=1.0, move=(0, 0), parent=None):
        self.cx, self.g, self.k, self.rot, self.pv, self.sx, self.sy, self.mv, self.parent = cx, g, k, np.radians(rot), pivot, sx, sy, move, parent

    def __call__(self, pts):
        P = np.atleast_2d(np.asarray(pts, np.float32))
        x, y = (P[:, 0] - self.pv[0]) * self.sx, (P[:, 1] - self.pv[1]) * self.sy
        c, n = np.cos(self.rot), np.sin(self.rot)
        Q = np.stack([x * c - y * n + self.pv[0] + self.mv[0], x * n + y * c + self.pv[1] + self.mv[1]], 1)
        return self.parent(Q) if self.parent is not None else Q * self.k + (self.cx, self.g)


def stripes(s, R, m, ys, w, c, x0=-80, x1=80, bend=6):
    t = np.linspace(-1, 1, 12)
    for y in ys:
        s.flat(s.band(R(np.stack([x0 + (x1 - x0) * (t + 1) / 2, y + bend * (1 - t * t)], 1)), w * R.k) * m, c, 0.95)


def torch_prop(s, R, x, y, ang, k=1.0):
    a = np.radians(ang)
    c, n = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
    q = lambda u, v: np.array([x, y]) + c * u * k + n * v * k
    s.shape(R([q(-16, -8), q(22, -8), q(22, 8), q(-16, 8)]), "#33518f", light=0, line=1)
    s.shape(R([q(18, -9), q(36, -17), q(36, 17), q(18, 9)]), "#ec3415", light=0, line=1)
    s.shape(R([q(34, -17), q(42, -15), q(42, 15), q(34, 17)]), "#fff0b0", shade=0, light=0, line=0)
    s.flat(s.band(R([q(2, -4), q(9, -4)]), 4 * R.k), "#f8cb50")


def eyes(s, H, pose, side):
    k = H.k
    for x in ([26] if side else [-27, 27]):
        y, e = 4, pose.eyes
        if e in ("blink", "shut"):
            s.ink(H(ell(x, y - 4, 12, 9, 20, 160, 12)), 4.6 * k)
        elif e == "happy":
            s.ink(H(ell(x, y + 7, 12, 13, 200, 340, 12)), 5 * k)
        elif e == "dizzy":
            t = np.linspace(0, 4.2 * np.pi, 46)
            s.flat(s.mask(H(ell(x, y, 17, 19)))[0], "#fff8ea")
            s.ink(H(np.stack([x + np.cos(t) * t * 1.05, y + np.sin(t) * t * 1.15], 1)), 3 * k)
        else:
            r, pr = (1.18, 0.62) if e == "wide" else (1.0, 1.0)
            w = 13 if side else 15.5
            s.flat(s.mask(H(ell(x, y, w * r, 19 * r)))[0], "#fff8ea")
            px = x + {"left": -6, "right": 6}.get(e, 0) + (3 if side else -np.sign(x) * 2.5)
            s.flat(s.mask(H(ell(px, y + 2, 9.5 * pr, 12.5 * pr)))[0], "#1c1226")
            s.flat(s.mask(H(ell(px - 3, y - 3, 3.4, 4)))[0], "#ffffff")
            s.ink(H(ell(x, y - 1, w * r + 1, 19 * r, 205, 335, 12)), 3 * k)


def mouth(s, H, kind, side):
    k = H.k
    x, y = (34, 32) if side else (0, 33)
    if kind == "smile":
        s.ink(H(ell(x, y - 5, 10, 8, 20, 160, 12)), 4 * k)
    elif kind in ("o", "yawn"):
        r = 1.0 if kind == "o" else 1.35
        s.flat(s.mask(H(ell(x, y + 3, 7.5 * r, 10 * r)))[0], "#8c1f22")
        s.flat(s.mask(H(ell(x, y + 8 * r, 5 * r, 4 * r)))[0], "#f7725c")
    elif kind == "grin":
        m = s.mask(H(ell(x, y - 5, 14, 15, 0, 180, 16)))[0]
        s.flat(m, "#8c1f22")
        s.flat(s.mask(H(ell(x, y + 9, 8, 5)))[0] * m, "#f7725c")
    elif kind == "wobble":
        t = np.linspace(-1, 1, 20)
        s.ink(H(np.stack([x + t * 13, y + np.sin(t * 8) * 3.2], 1)), 4 * k)


def hair_back(s, H, style, c, view):
    side = view == "side"
    if style == "bunches":
        for sx in ((-1,) if side else (-1, 1)):
            s.blob(H([(sx * 62, 0), (sx * 92, -14), (sx * 104, 16), (sx * 92, 46), (sx * 70, 30)]), c)
    elif style == "puffs":
        for sx in ((-0.6,) if side else (-1, 1)):
            s.oval(*H([(sx * 60, -50)])[0], 30 * H.k, 28 * H.k, c)
    elif style == "bob":
        s.blob(H([(-78, -10), (-84, 34), (-74, 62), (-30, 56), (20, 50), (30, 10), (50, -20), (0, -60)] if side else
                 [(-78, -10), (-84, 34), (-74, 62), (-30, 56), (30, 56), (74, 62), (84, 34), (78, -10), (0, -60)]), c)


CAP_SIDE = {
    "tuft": [(-74, 14), (-72, -38), (-34, -72), (28, -72), (62, -44), (60, -26), (30, -34), (14, -16), (-4, -30), (-14, 4), (-28, 24), (-56, 40)],
    "curls": [(-78, 20), (-80, -20), (-64, -58), (-24, -80), (26, -78), (62, -52), (62, -28), (34, -26), (14, -38), (0, -14), (-12, 6), (-28, 34), (-60, 42)],
    "bunches": [(-74, 8), (-70, -40), (-32, -72), (28, -72), (64, -42), (58, -22), (24, -38), (-4, -18), (-18, 14), (-52, 34)],
    "puffs": [(-74, 6), (-68, -40), (-30, -70), (28, -70), (60, -46), (30, -44), (0, -34), (-16, 0), (-34, 24), (-58, 34)],
    "bob": [(-82, 48), (-80, -20), (-60, -56), (-20, -74), (30, -72), (66, -42), (64, -22), (40, -20), (6, -22), (-4, 10), (-8, 52), (-40, 64)]}
CAP_FRONT = {
    "tuft": [(-76, 0), (-70, -44), (-32, -74), (30, -74), (70, -44), (76, 0), (62, -22), (36, -26), (18, -42), (-8, -22), (-30, -38), (-52, -20), (-64, -14)],
    "curls": [(-82, 4), (-82, -34), (-56, -66), (-22, -80), (22, -80), (56, -66), (82, -34), (82, 4), (64, -16), (48, -34), (28, -26), (10, -40), (-12, -28), (-32, -40), (-52, -22), (-66, -14)],
    "bunches": [(-76, 4), (-70, -44), (-32, -74), (30, -74), (70, -44), (76, 4), (58, -18), (30, -30), (2, -52), (-26, -30), (-56, -18)],
    "puffs": [(-74, -8), (-66, -46), (-30, -72), (30, -72), (66, -46), (74, -8), (54, -34), (22, -46), (-22, -46), (-54, -34)],
    "bob": [(-82, 30), (-80, -30), (-44, -72), (44, -72), (80, -30), (82, 30), (66, 30), (60, -18), (30, -24), (0, -22), (-30, -24), (-60, -18), (-66, 30)]}


def head(s, H, pose, skin, hairc, style):
    k, view = H.k, pose.view
    side = view == "side"
    hair_back(s, H, style, hairc, view)
    if view == "back":
        s.blob(H([(-74, 2), (-66, -44), (-30, -70), (30, -70), (66, -44), (74, 2), (64, 42), (26, 60), (-26, 60), (-64, 42)]), hairc, light=0.1)
        for q in ([(-6, -60), (4, -24), (-2, 16)], [(-40, -40), (-38, -6), (-46, 24)], [(38, -44), (42, -8), (38, 26)]):
            s.ink(H(curve(q)), 3 * k, tint(hairc, 0.25), 0.65)
        return
    if not side:
        for x in (-70, 70):
            s.oval(*H([(x, 10)])[0], 13 * k, 16 * k, skin, warm=True)
    s.blob(H([(-70, 2), (-62, -42), (-28, -66), (26, -66), (58, -42), (66, -6), (74, 10), (66, 26), (56, 48), (20, 64), (-26, 62), (-60, 42)] if side else
             [(-72, 4), (-64, -42), (-30, -66), (30, -66), (64, -42), (73, 4), (60, 44), (24, 64), (-24, 64), (-60, 44)]), skin, light=0.08, warm=True)
    for x in ([12] if side else [-46, 46]):
        s.wash(s.mask(H(ell(x, 28, 14, 10)))[0], BLUSH, 0.62, 2)
    eyes(s, H, pose, side)
    if not side:
        s.flat(s.mask(H(ell(0, 18, 6.5, 5)))[0], np.clip(mul(skin, 0.84) * [1.06, 0.92, 0.88], 0, 1))
    if pose.mouth != "none":
        mouth(s, H, pose.mouth, side)
    s.blob(H((CAP_SIDE if side else CAP_FRONT)[style]), hairc, light=0.1)
    if style == "tuft":
        s.blob(H([(-8, -66), (-2, -98), (10, -84), (24, -100), (24, -66)]), hairc, line=0)


def kid(s, cx, ground, k, colour, pose, look=0):
    """paint; returns the hat anchor {x, y, rot}: top centre of the head in page pixels, rotation in degrees"""
    skin, hairc, style = KIDS[look % 8]
    c = col(colour)
    pale = tint(c, 0.62) if c.min() < 0.75 else hexc("#7cb9ee")
    slip = deep(c, 0.6)
    spirit = pose.ghost >= 0
    if spirit:
        g = hexc("#bdf3ec")
        c, pale, slip = tint(c, 0.74, hexc("#9be8df")), np.array([0.93, 1, 0.98], np.float32), tint(deep(c), 0.6, g)
        skin, hairc = tint(skin, 0.7, hexc("#d3f7f1")), tint(hairc, 0.62, hexc("#3f9f9c"))
    side, view, sq = pose.view == "side", pose.view, pose.squash
    hip = -54 - pose.bob + sq * 24
    B = Rig(cx, ground, k)                                                        # feet space
    U = Rig(cx, ground, k, rot=pose.lean, pivot=(0, hip))                         # upper body
    T = Rig(cx, ground, k, pivot=(0, hip), sx=1 + sq * 0.22, sy=1 - sq * 0.25, parent=U)
    H = Rig(cx, ground, k, rot=pose.tilt, pivot=(0, 60), sx=1 + sq * 0.07, sy=1 - sq * 0.08, move=(0, -190 - pose.bob + sq * 40), parent=U)
    shoulder = -118 - pose.bob + sq * 34

    def arm(sx, hand):
        h = np.array(hand, np.float32)
        a = np.array([4 if side else sx * 34, shoulder + 6], np.float32)
        mid = (a + h) / 2 + np.array([np.sign(h[0] - a[0] + 1e-3) * 7, 5])
        P = curve([a, mid, h], 8)
        m = s.paint(s.band(U(P), 30 * k, 25 * k), c if not side or sx > 0 else mul(c, 0.84), light=0)
        d = P[-1] - P[-4]
        d = d / (np.hypot(*d) + 1e-6)
        nn = np.array([-d[1], d[0]])
        for u in (6, 22):
            q = P[-1] - d * u
            s.flat(s.band(U([q - nn * 16, q + nn * 16]), 6 * k) * m, pale)
        s.oval(*U([h + d * 7])[0], 12.5 * k, 12 * k, skin, light=0, warm=True)

    def leg(foot, hx):
        if spirit:
            return
        x, lift = foot
        P = curve([(hx, hip + 2), ((hx + x) / 2 + (6 if side else np.sign(hx) * 3), (hip - lift) / 2 - 4), (x, -lift - 14)], 8)
        m = s.paint(s.band(B(P), 34 * k, 28 * k), c if not side or hx > 0 else mul(c, 0.84), light=0)
        s.flat(s.band(B([(x - 20, -lift - 27), (x + 20, -lift - 27)]), 6 * k) * m, pale)
        y = -lift
        if side:
            s.blob(B([(x - 17, y - 20), (x + 2, y - 24), (x + 22, y - 18), (x + 31, y - 6), (x + 26, y), (x - 14, y), (x - 20, y - 8)]), slip)
        else:
            s.oval(*B([(x, y - 11)])[0], 23 * k, 13 * k, slip)

    if side:
        arm(-1, pose.handL)
    leg(pose.footL, -6 if side else -19)
    leg(pose.footR, 6 if side else 19)
    if view == "back":
        if pose.torch:
            torch_prop(s, U, pose.handR[0] + 2, pose.handR[1] - 14, -78, 1.15)
        arm(-1, pose.handL)
        arm(1, pose.handR)
    # ---- torso: a pear (or a wisp)
    ty = shoulder - 10
    if spirit:
        w, dx = pose.ghost * np.pi, -16 if side else 0
        sw = [np.sin(w + i * 1.7) * 9 for i in range(6)]
        body = [(-38, ty), (-50, hip - 14), (-54 + dx * .3, hip + 14), (-46 + dx + sw[0], -8), (-26 + dx + sw[1], -26), (-12 + dx + sw[2], 4), (8 + dx * .8 + sw[3], -24),
                (26 + dx * .7 + sw[4], -4), (44 + dx * .4 + sw[5], -28), (54, hip + 10), (50, hip - 14), (38, ty)]
        m = s.blob(U(body), c)
    else:
        W, my = 0.86 if side else 1, (ty + hip) / 2
        m = s.blob(T([(-34 * W, ty), (-48 * W, my), (-54 * W, hip - 2), (-40 * W, hip + 17), (0, hip + 21), (40 * W, hip + 17), (54 * W, hip - 2), (48 * W, my), (34 * W, ty)]), c)
    stripes(s, T, m, [ty + 22, ty + 46, ty + 70], 9, pale)
    if view == "front":
        for y in (ty + 36, ty + 60):
            s.flat(s.mask(T(ell(0, y + 5, 4.5, 4.5)))[0], "#fff8ea")

    def front_hand(sx, h, up):
        if (h[1] <= -150) != up:
            return
        if sx == 1 and pose.torch:
            torch_prop(s, U, h[0] + 2, h[1] + (-10 if up else 12), -60 if up else 62, 1.2)
        arm(sx, h)

    if view == "front":
        front_hand(-1, pose.handL, False)
        front_hand(1, pose.handR, False)
    if view == "front":  # the little torch badge
        bx, by = T([(19, ty + 40)])[0]
        s.flat(s.mask(star_pts(bx, by, 16 * k, 0.15))[0], "#8a3d12")
        s.flat(s.mask(star_pts(bx, by - k, 13 * k, 0.15))[0], "#ffd94f")
    head(s, H, pose, skin, hairc, style)
    if view == "front":
        front_hand(-1, pose.handL, True)
        front_hand(1, pose.handR, True)
    if side:
        if pose.torch:
            torch_prop(s, U, pose.handR[0] + 14, pose.handR[1] - 2, -4, 1.2)
        arm(1, pose.handR)
    top = H([(0, -66)])[0]
    return dict(x=float(top[0]), y=float(top[1]), rot=float(pose.lean + pose.tilt))


# ------------------------------------------------------------------ the animation, pose by pose
STEPS = 6


def walk(view, i, torch=False):
    f = 2 * np.pi * i / STEPS
    s, c = float(np.sin(f)), float(np.cos(f))
    up = 4 + 6 * abs(s)                                  # highest in the passing pose
    if view == "side":
        A, sw = 30, 2 * np.sin(2 * f)
        p = Pose("side", footL=(-A * c - 4, max(0, s) * 22), footR=(A * c - 4, max(0, -s) * 22), handL=(36 * c + 4, -78 - abs(c) * 12), handR=(-36 * c + 4, -78 - abs(c) * 12),
                 bob=up, lean=6, tilt=-3 + sw)
        return replace(p, handR=(58, -100 + sw), torch="side", lean=4) if torch else p
    d = 1 if view == "front" else -1
    p = Pose(view, footL=(-20, max(0, s) * 24), footR=(20, max(0, -s) * 24), handL=(-60 - 4 * s, -84 - d * s * 16), handR=(60 - 4 * s, -84 + d * s * 16),
             bob=up, lean=3.5 * s, tilt=-5 * s)
    if torch:
        p = replace(p, handR=(56, -92 + 4 * s) if d > 0 else (64, -104 + 4 * s), torch="down" if d > 0 else "up")
    return p


_S = Pose("side", footL=(-14, 0), footR=(8, 0), handL=(16, -80), handR=(-6, -78), bob=2)
_T = Pose("front", handR=(56, -92), torch="down")
FRAMES = {f"{v}-{i}": walk(v, i) for v in ("front", "side", "back") for i in range(STEPS)}
FRAMES.update({f"torch-{v}-{i}": walk(v, i, True) for v in ("front", "side", "back") for i in range(STEPS)})
FRAMES.update({
    "front-idle": Pose(), "side-idle": _S, "back-idle": Pose("back"),
    "torch-front-idle": _T, "torch-side-idle": replace(_S, handR=(58, -100), torch="side"), "torch-back-idle": Pose("back", handR=(64, -104), torch="up"),
    "front-blink": Pose(eyes="blink"), "front-look": Pose(eyes="left", tilt=-5),
    "front-talk": Pose(mouth="o", bob=2), "front-laugh": Pose(eyes="happy", mouth="grin", bob=4, handL=(-46, -96), handR=(46, -96), tilt=4),
    "side-blink": replace(_S, eyes="blink"), "torch-front-blink": replace(_T, eyes="blink"),
    "oh": Pose(eyes="wide", mouth="o", handL=(-78, -172), handR=(78, -172), bob=12, footL=(-28, 6), footR=(28, 6)),
    "dizzy-a": Pose(eyes="dizzy", mouth="wobble", lean=-7, tilt=-9, handL=(-72, -100), handR=(60, -70), footL=(-26, 0), footR=(22, 0)),
    "dizzy-b": Pose(eyes="dizzy", mouth="wobble", lean=7, tilt=9, handL=(-60, -70), handR=(72, -100), footL=(-22, 0), footR=(26, 0)),
    "crouch": Pose(eyes="shut", squash=1.0, handL=(-46, -60), handR=(46, -60), footL=(-28, 0), footR=(28, 0)),
    "jump": Pose(eyes="happy", mouth="grin", bob=26, handL=(-84, -186), handR=(84, -186), footL=(-30, 26), footR=(30, 30)),
    "cheer-a": Pose(eyes="happy", mouth="grin", bob=6, handL=(-86, -190), handR=(62, -90), tilt=7, lean=3, footR=(24, 8)),
    "cheer-b": Pose(eyes="happy", mouth="grin", bob=6, handL=(-62, -90), handR=(86, -190), tilt=-7, lean=-3, footL=(-24, 8)),
    "shush": Pose(eyes="left", mouth="none", handR=(10, -172), tilt=4, lean=2),
    "poke-front": replace(_T, handL=(-22, -52), lean=4, tilt=6, squash=0.4, eyes="wide", mouth="o"),
    "poke-side": replace(_S, handL=(92, -92), handR=(46, -112), torch="side", lean=14, footL=(-34, 0), footR=(26, 0), eyes="wide", mouth="o"),
    "poke-back": Pose("back", handL=(-50, -168), handR=(64, -104), torch="up", lean=-4, squash=0.3),
    "yawn": Pose(eyes="shut", mouth="yawn", handL=(-80, -180), handR=(80, -184), tilt=-6, bob=4),
    "ghost-front-a": Pose(ghost=0, bob=10, handL=(-60, -118), handR=(60, -104)),
    "ghost-front-b": Pose(ghost=1, bob=10, handL=(-60, -104), handR=(60, -118), tilt=4),
    "ghost-side-a": Pose("side", ghost=0, bob=10, handL=(34, -110), handR=(46, -104), lean=8),
    "ghost-side-b": Pose("side", ghost=1, bob=10, handL=(38, -102), handR=(42, -114), lean=8),
    "ghost-back-a": Pose("back", ghost=0, bob=10, handL=(-60, -114), handR=(60, -104)),
    "ghost-back-b": Pose("back", ghost=1, bob=10, handL=(-60, -104), handR=(60, -114)),
    "ghost-boo": Pose(ghost=0, bob=14, handL=(-80, -178), handR=(80, -178), eyes="wide", mouth="yawn"),
})
