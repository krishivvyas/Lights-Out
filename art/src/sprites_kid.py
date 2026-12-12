"""In-game night-owl kid: painted cut-out sprites, one atlas per pyjama colour (public/art/kid-<n>.webp).

Atlas: COLS x ROWS cells of CELL_W x CELL_H. Frame order is FRAMES below (mirrored in client/game/sprites.ts).
"side" frames face right; the client mirrors them for left.
"""
import sys
from painter import *  # noqa: F401,F403

CELL_W, CELL_H = 160, 192
COLS, ROWS = 6, 4
PW, PH = CELL_W * 2, CELL_H * 2
GROUND = 366           # feet line in paint pixels (the client plants this on the floor)
SKIN = "#f6cfab"
BLUSH = "#ef8d80"

FRAMES = [
    "front-idle", "front-a", "front-b", "side-idle", "side-a", "side-b",
    "back-idle", "back-a", "back-b", "front-blink", "front-oh", "front-dizzy",
    "torch-front-idle", "torch-front-a", "torch-front-b", "torch-side-idle", "torch-side-a", "torch-side-b",
    "torch-back-idle", "torch-back-a", "torch-back-b", "ghost-front", "ghost-side", "ghost-back",
]


def star_pts(cx, cy, r, rot=0.0):
    return [(cx + np.cos(rot + i * np.pi / 5 - np.pi / 2) * (r if i % 2 == 0 else r * 0.45),
             cy + np.sin(rot + i * np.pi / 5 - np.pi / 2) * (r if i % 2 == 0 else r * 0.45)) for i in range(10)]


def stars(s, m, places, c):
    for x, y, r in places:
        st, _ = s.mask(star_pts(x, y, r, 0.2), 0)
        s.p.lift(st * m, 0.75)
        s.wash(st * m, HONEY, 0.45, 0)


def torch(s, x, y, ang, scale=1.0):
    """pocket torch pointing along `ang` (radians, y down)"""
    c, n = np.array([np.cos(ang), np.sin(ang)]), np.array([-np.sin(ang), np.cos(ang)])
    o = np.array([x, y])
    L = 34 * scale
    q = lambda a, b: tuple(o + c * a * scale + n * b * scale)
    s.shape([q(-12, -8), q(22, -8), q(22, 8), q(-12, 8)], "#7d8796", wobble=0.2, line=1.8)
    s.shape([q(20, -9), q(34, -15), q(34, 15), q(20, 9)], "#d9573f", wobble=0.2, line=1.8)
    s.shape([q(33, -15), q(39, -14), q(39, 14), q(33, 15)], "#ffe9a8", wobble=0.2, line=1.4, shade=0)
    return o + c * L


def face(s, cx, cy, mood, side=False):
    ey, dx = cy - 2, 21
    eyes = [(cx + 17, ey)] if side else [(cx - dx, ey), (cx + dx, ey)]
    for x, y in eyes:
        if mood == "blink":
            s.ink(ell(x, y - 3, 8, 7, 20, 160, 10), 3.2)
        elif mood == "dizzy":
            t = np.linspace(0, 4.4 * np.pi, 46)
            s.ink(np.stack([x + np.cos(t) * t * 0.82, y + np.sin(t) * t * 0.82], 1), 2.4)
        else:
            r = 10.5 if mood == "oh" else 8.5
            s.oval(x, y, r * 0.88, r * 1.15, "#33283a", wobble=0, shade=0, light=0, line=0)
            s.oval(x - 2.6, y - 4, 3.1, 3.6, "#ffffff", wobble=0, shade=0, light=0, line=0)
            s.oval(x + 2.6, y + 4, 1.6, 1.8, "#cfd6ee", wobble=0, shade=0, light=0, line=0)
    cheeks = [(cx + 8, cy + 18)] if side else [(cx - 34, cy + 16), (cx + 34, cy + 16)]
    for x, y in cheeks:
        s.wash(s.mask(ell(x, y, 10, 7), 0)[0], BLUSH, 0.6, 3)
    mx, my = (cx + 27, cy + 18) if side else (cx, cy + 17)
    if mood in ("oh", "dizzy"):
        s.oval(mx, my + 3, 6, 8 if mood == "oh" else 5, "#8c3b3f", wobble=0, shade=0, light=0, line=1.4)
    elif side:
        s.ink(ell(mx - 2, my - 3, 8, 6, 20, 130, 10), 2.8)
    else:
        s.ink(ell(mx, my - 4, 9, 7, 25, 155, 12), 2.8)


def hood_ear(s, base, tip, w, c, inner=True):
    b, t = np.array(base, np.float32), np.array(tip, np.float32)
    d = t - b
    n = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-6)
    s.blob([b - n * w, b - n * w * 0.75 + d * 0.5, t - d * 0.04 - n * 3, t, t - d * 0.04 + n * 3, b + n * w * 0.75 + d * 0.5, b + n * w, b - d * 0.2], c)
    if inner:
        s.blob([b - n * w * 0.5 + d * 0.12, t - d * 0.3, b + n * w * 0.5 + d * 0.12], mul(c, 0.62), line=0, shade=0, light=0)


def kid(frame, colour, seed):
    s = Sprite(PW, PH, seed)
    c = col(colour)
    dark, pale = mul(c, 0.66), tint(c, 0.6, (1, 0.97, 0.9))
    parts = frame.split("-")
    has_torch = parts[0] == "torch"
    ghost = parts[0] == "ghost"
    if has_torch or ghost:
        parts = parts[1:]
    view = parts[0]
    pose = parts[1] if len(parts) > 1 else "idle"
    mood = pose if pose in ("blink", "oh", "dizzy") else "smile"
    step = {"a": 1, "b": -1}.get(pose, 0)
    up = 7 if step else 0          # passing pose rides higher
    cx = 160
    g = GROUND
    hy = 176 - up                  # head centre
    by = 288 - up                  # body centre
    if ghost:
        c, dark, pale = tint(c, 0.8, (0.66, 0.93, 0.90)), tint(c, 0.8, (0.36, 0.66, 0.68)), np.array([0.93, 1, 0.98], np.float32)

    # ---- feet (slippers) or a wispy ghost tail
    def foot(x, y, w=27, h=15):
        s.oval(x, y - h, w, h, dark)
        s.ink(ell(x, y - h - 2, w * 0.6, h * 0.5, 190, 350, 12), 1.8, strength=0.5)
    if ghost:
        pass
    elif view == "side":
        foot(cx - 10 - step * 24, g - (9 if step < 0 else 0), 30)
        foot(cx + 10 + step * 24, g - (9 if step > 0 else 0), 30)
    else:
        foot(cx - 27, g - (11 if step > 0 else 0))
        foot(cx + 27, g - (11 if step < 0 else 0))

    # ---- arms behind / body / arms in front
    def arm(x0, y0, x1, y1, w=29):
        s.paint(s.band([(x0, y0), ((x0 + x1) / 2 + np.sign(x1 - x0) * 4, (y0 + y1) / 2), (x1, y1)], w), c)
        s.oval(x1, y1 + 3, 12, 11, SKIN, line=1.8)

    if view == "side":
        arm(cx + 2, by - 24, cx + 26 * step + 6, by + 22, 26)
    elif view == "back" and has_torch:
        torch(s, cx + 62, by - 22 + step * 3, -1.25, 1.1)
    body = [(cx - 40, by - 52), (cx - 56, by - 8), (cx - 60, by + 36), (cx - 42, by + 62), (cx, by + 67), (cx + 42, by + 62), (cx + 60, by + 36), (cx + 56, by - 8), (cx + 40, by - 52)]
    if view == "side":
        body = [(cx - 34, by - 52), (cx - 50, by - 4), (cx - 50, by + 38), (cx - 32, by + 62), (cx + 2, by + 67), (cx + 36, by + 60), (cx + 50, by + 34), (cx + 46, by - 6), (cx + 32, by - 52)]
    if ghost:
        w = {"front": 8, "side": -38, "back": -8}[view]
        body = [(cx - 38, by - 52), (cx - 53, by - 8), (cx - 50, by + 26), (cx - 34 + w * 0.4, by + 46), (cx - 26 + w, by + 70), (cx - 8 + w * 0.8, by + 54),
                (cx + 8 + w * 1.3, by + 78), (cx + 18 + w * 0.7, by + 52), (cx + 42 + w * 0.3, by + 38), (cx + 53, by - 4), (cx + 38, by - 52)]
    m = s.blob(body, c)
    if view == "front":
        belly = s.blob([(cx - 28, by - 22), (cx - 37, by + 20), (cx - 24, by + 48 - (20 if ghost else 0)), (cx, by + 53 - (20 if ghost else 0)), (cx + 24, by + 48 - (20 if ghost else 0)), (cx + 37, by + 20), (cx + 28, by - 22), (cx, by - 34)], pale, line=1.2, shade=0.15)
        # owl-feather scallops on the tummy
        for r, y in enumerate((by - 4, by + 14, by + 32)):
            for k in range(-1 - r % 2, 2):
                x = cx + (k + (0.5 if r % 2 else 0)) * 20
                s.ink(ell(x, y, 8, 7, 15, 165, 10), 1.9, c * 0.75, 0.8, clip=belly)
    elif view == "side":
        s.blob([(cx + 22, by - 20), (cx + 18, by + 22), (cx + 28, by + 50), (cx + 44, by + 34), (cx + 45, by), (cx + 36, by - 26)], pale, line=1.2, shade=0.15, clip=m)
        # stubby tail feathers
        if not ghost:
            s.blob([(cx - 42, by + 26), (cx - 72, by + 38), (cx - 66, by + 50), (cx - 40, by + 48)], dark)
    else:
        for dx in (-13, 0, 13):
            if ghost:
                break
            s.blob([(cx + dx - 9, by + 36), (cx + dx * 1.5 - 9, by + 62), (cx + dx * 1.5, by + 70), (cx + dx * 1.5 + 9, by + 62), (cx + dx + 9, by + 36)], dark, line=1.6)
        stars(s, m, [(cx - 30, by - 10, 9), (cx + 26, by + 8, 8), (cx + 2, by - 4, 7)], c)

    if view == "front":
        if has_torch:
            arm(cx - 46, by - 30, cx - 60, by + 14 + step * 8)
            torch(s, cx + 56, by - 4 + step * 3, 1.15, 1.2)
            arm(cx + 46, by - 30, cx + 54, by - 6 + step * 3)
        else:
            arm(cx - 46, by - 30, cx - 62, by + 12 + step * 10)
            arm(cx + 46, by - 30, cx + 62, by + 12 - step * 10)
    elif view == "back":
        arm(cx - 46, by - 30, cx - 62, by + 12 - step * 10)
        arm(cx + 46, by - 30, cx + 62, by + (-8 if has_torch else 12 + step * 10))
    else:
        if has_torch:
            torch(s, cx + 62, by - 22 + step * 3, 0.06, 1.25)
            arm(cx - 2, by - 26, cx + 50, by - 18 + step * 3)
        else:
            arm(cx - 4, by - 26, cx - 8 - step * 28, by + 20)

    # ---- head: owl hood with ear tufts
    tilt = 5 if mood == "dizzy" else 0
    if view == "side":
        hood_ear(s, (cx + 22, hy - 58), (cx + 34, hy - 108), 16, c, False)
        s.blob([(cx - 74, hy + 4), (cx - 66, hy - 46), (cx - 22, hy - 76), (cx + 30, hy - 70), (cx + 62, hy - 36), (cx + 68, hy + 10), (cx + 48, hy + 52), (cx, hy + 68), (cx - 50, hy + 52)], c)
        hood_ear(s, (cx - 20, hy - 56), (cx - 34, hy - 116), 21, c)
        f = s.blob([(cx + 6, hy + 2), (cx + 14, hy - 34), (cx + 42, hy - 42), (cx + 64, hy - 22), (cx + 71, hy + 8), (cx + 60, hy + 38), (cx + 30, hy + 50), (cx + 10, hy + 34)], SKIN, line=1.8, shade=0.14)
        face(s, cx + 26, hy + 2, mood, side=True)
        s.blob([(cx + 42, hy - 46), (cx + 70, hy - 34), (cx + 80, hy - 18), (cx + 54, hy - 24)], LAMP, line=1.6)
        s.wash(s.mask(ell(cx - 34, hy + 12, 24, 40), 0)[0], dark, 0.16, 8)
        del f
    else:
        hood_ear(s, (cx - 48, hy - 48), (cx - 68 + tilt, hy - 110), 22, c, view == "front")
        hood_ear(s, (cx + 48, hy - 48), (cx + 68 + tilt, hy - 110), 22, c, view == "front")
        m = s.blob([(cx - 80, hy + 4), (cx - 70, hy - 44), (cx - 32, hy - 72), (cx + 32, hy - 72), (cx + 70, hy - 44), (cx + 80, hy + 4), (cx + 62, hy + 48), (cx, hy + 67), (cx - 62, hy + 48)], c)
        if view == "front":
            s.blob([(cx - 58, hy + 10), (cx - 52, hy - 26), (cx - 22, hy - 38), (cx, hy - 28), (cx + 22, hy - 38), (cx + 52, hy - 26), (cx + 58, hy + 10), (cx + 42, hy + 42), (cx, hy + 54), (cx - 42, hy + 42)], SKIN, line=1.8, shade=0.14)
            s.blob([(cx - 12, hy - 42), (cx, hy - 46), (cx + 12, hy - 42), (cx + 5, hy - 22), (cx, hy - 15), (cx - 5, hy - 22)], LAMP, line=1.6)  # beak on the brim
            face(s, cx, hy + 6, mood)
        else:
            stars(s, m, [(cx - 36, hy - 18, 11), (cx + 34, hy - 34, 9), (cx + 14, hy + 18, 12), (cx - 22, hy + 34, 8), (cx + 52, hy + 12, 7)], c)
            s.ink([(cx, hy - 70), (cx + 2, hy - 20), (cx, hy + 60)], 1.6, strength=0.3)
    return s.finish(None)


def atlas(i, colour):
    A = Image.new("RGBA", (CELL_W * COLS, CELL_H * ROWS))
    for k, fr in enumerate(FRAMES):
        im = kid(fr, colour, 4000 + k).resize((CELL_W, CELL_H), Image.LANCZOS)
        A.paste(im, ((k % COLS) * CELL_W, (k // COLS) * CELL_H))
    return A


if __name__ == "__main__":
    only = [int(a) for a in sys.argv[1:] if a.isdigit()]
    if "proof" in sys.argv:
        FRAMES[:] = ["front-idle", "side-a", "back-b", "torch-front-idle", "torch-side-b", "torch-back-idle", "ghost-front", "ghost-side", "ghost-back"]
    for i, c in enumerate(CHAR_HEX):
        if only and i not in only:
            continue
        save(atlas(i, c), f"kid-{i}.webp", quality=88)
