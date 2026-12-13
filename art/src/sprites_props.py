"""The 30 disguisable household props as grainy picture-book cut-outs -> public/art/props.webp + client/game/props-atlas.json.

Each painter draws on a 360 x 420 sheet standing on y=G, centred on X. HEIGHTS is the drawn height in metres
(a little taller than the catalogue height, so props read well next to the 1.15 m kids).
"""
import sys
from atlas import *  # noqa: F401,F403

W, H, X, G = 360, 420, 180, 396
DARK, STEEL, WOOD, WOOD_D, CREAM, LEAF, LEAF_D = "#1c2c66", "#c3d6ee", "#c9743a", "#8a4526", "#f3ead6", "#4fae52", "#1f7a48"


def arc(cx, cy, rx, ry, a, b, n=20):
    return ell(cx, cy, rx, ry, a, b, n)


def leaf(s, x, y, ang, L, w, c):
    P = petal(x, y, ang, L, w, n=16, curl=0.12)
    s.shape(P, c, wobble=0.4, line=1.6, shade=0.2)
    s.ink([(x + np.cos(ang) * L * 0.15, y + np.sin(ang) * L * 0.15), (x + np.cos(ang) * L * 0.75, y + np.sin(ang) * L * 0.75)], 1.2, strength=0.4)


def pressure_cooker(s):
    s.rod([(X + 95, G - 120), (X + 160, G - 126)], 20, DARK)
    s.rod([(X - 95, G - 118), (X - 122, G - 118)], 18, DARK)
    s.cylinder(X, G, 98, 92, 92, STEEL)
    s.wash(s.mask([(X - 70, G - 105), (X - 48, G - 105), (X - 46, G - 30), (X - 66, G - 36)], 0)[0], "#ffffff", 0.0)
    s.flat(s.mask([(X - 70, G - 108), (X - 50, G - 104), (X - 48, G - 26), (X - 66, G - 32)], 0)[0], "#fff8ea", 0.55)
    s.oval(X, G - 128, 100, 32, "#a9c2e4")
    s.blob([(X - 84, G - 132), (X - 50, G - 160), (X, G - 168), (X + 50, G - 160), (X + 84, G - 132), (X, G - 112)], "#e0ecf8")
    s.oval(X, G - 166, 20, 11, DARK)
    s.rod([(X, G - 172), (X, G - 196)], 13, "#d9573f")
    s.oval(X + 42, G - 152, 8, 6, "#d9573f", line=1.4)
    for k, dx in enumerate((-14, 4, 20)):
        s.ink(np.stack([X + dx + np.sin(np.linspace(0, 5, 14)) * 6, G - 206 - np.linspace(0, 26, 14)], 1), 2.4, "#aeb9d6", 0.5)


def gas_cylinder(s):
    s.cylinder(X, G, 78, 78, 24, "#a8362f")
    s.blob([(X - 92, G - 52), (X - 92, G - 190), (X - 66, G - 236), (X, G - 250), (X + 66, G - 236), (X + 92, G - 190), (X + 92, G - 52), (X + 60, G - 20), (X, G - 12), (X - 60, G - 20)], "#dc4a3f")
    s.ink(arc(X, G - 128, 92, 24, 8, 172), 2.2, strength=0.5)
    s.blob([(X - 34, G - 108), (X + 34, G - 108), (X + 34, G - 62), (X - 34, G - 62)], CREAM, line=1.6)
    s.blob([(X, G - 102), (X + 13, G - 80), (X, G - 67), (X - 13, G - 80)], LAMP, line=1.2)
    for dx in (-46, 46):
        s.rod([(X + dx, G - 238), (X + dx, G - 282)], 12, "#b93c33")
    s.rod([(X - 50, G - 284), (X + 50, G - 284)], 14, "#dc4a3f")
    s.cylinder(X, G - 240, 15, 18, 22, "#d8b25a")


def tulsi_pot(s):
    for a, L in [(-2.5, 80), (-2.0, 95), (-1.57, 104), (-1.1, 95), (-0.6, 80)]:
        s.rod([(X, G - 190), (X + np.cos(a) * L * 0.9, G - 200 + np.sin(a) * L)], 5, "#7b6a3e", line=1.0)
    r = np.random.default_rng(3)
    for _ in range(46):
        a = r.uniform(-2.9, -0.2); d = r.uniform(15, 92)
        leaf(s, X + np.cos(a) * d, G - 205 + np.sin(a) * d, a + r.uniform(-0.7, 0.7), r.uniform(28, 42), 10, LEAF if r.random() < 0.6 else LEAF_D)
    s.box(X - 84, G - 2, 168, 26, 22, "#c9743e")
    s.box(X - 64, G - 34, 128, 98, 16, "#e08b50")
    s.box(X - 84, G - 132, 168, 34, 34, "#d27a43")
    s.oval(X, G - 182, 66, 12, "#6b4a35", line=1.4)
    s.blob([(X - 25, G - 48), (X - 25, G - 92), (X, G - 116), (X + 25, G - 92), (X + 25, G - 48)], "#a8552c", line=1.6)
    s.blob([(X, G - 92), (X + 8, G - 72), (X, G - 62), (X - 8, G - 72)], HONEY, line=1.0)
    for dx in (-66, -33, 0, 33, 66):
        s.oval(X + dx, G - 148, 6, 6, CREAM, line=1.0, shade=0)


def potted_plant(s):
    for a, L, w in [(-2.75, 120, 27), (-0.4, 120, 27), (-2.3, 150, 30), (-0.85, 150, 30), (-1.9, 175, 30), (-1.25, 175, 30), (-1.57, 190, 32), (-2.95, 80, 22), (-0.2, 80, 22)]:
        leaf(s, X, G - 128, a, L, w, LEAF if L > 130 else LEAF_D)
    s.cylinder(X, G, 78, 56, 92, "#e0602a", top="#6b4a35")
    s.shape(np.vstack([arc(X, G - 100, 86, 26, 0, 180), arc(X, G - 128, 86, 26, 180, 0)]), "#f2793c")
    s.ink(arc(X, G - 46, 64, 20, 15, 165), 4, CREAM, 0.7)


def chair_stack(s):
    c = hexc("#1f7ef0")
    for x in (-82, 82):
        s.rod([(X + x * 0.86, G - 130), (X + x, G - 6)], 14, c * 0.8)
    for x in (-62, 62):
        s.rod([(X + x * 0.9, G - 130), (X + x, G - 34)], 11, c * 0.65)
    for k in range(4):
        y = G - 128 - k * 22
        s.blob([(X - 88, y), (X - 80, y - 46), (X, y - 54), (X + 80, y - 46), (X + 88, y), (X, y + 12)], c * (1 if k % 2 else 0.86))
    y = G - 240
    s.blob([(X - 80, y + 4), (X - 86, y - 70), (X - 60, y - 124), (X, y - 136), (X + 60, y - 124), (X + 86, y - 70), (X + 80, y + 4), (X, y + 12)], c)
    for dx in (-40, -13, 14, 41):
        s.blob([(X + dx - 8, y - 22), (X + dx - 8, y - 92), (X + dx, y - 100), (X + dx + 8, y - 92), (X + dx + 8, y - 22)], "#2f4f7c", line=1.4, shade=0, light=0)


def cooler(s):
    for dx in (-78, 78):
        s.oval(X + dx, G - 8, 13, 10, DARK)
    s.box(X - 106, G - 14, 212, 238, 44, "#f6f0e2")
    s.shape([(X - 84, G - 52), (X + 84, G - 52), (X + 84, G - 168), (X - 84, G - 168)], "#3f6fc0", line=2, light=0)
    s.oval(X, G - 110, 50, 50, "#22459a", line=1.8)
    for a in (0.3, 2.4, 4.5):
        s.blob([(X, G - 110), (X + np.cos(a) * 42, G - 110 + np.sin(a) * 42), (X + np.cos(a + 0.7) * 42, G - 110 + np.sin(a + 0.7) * 42)], "#a9bfd0", line=1.2)
    for k in range(6):
        s.ink([(X - 82, G - 64 - k * 18), (X + 82, G - 64 - k * 18)], 3.4, "#f4f1e8", 0.9)
    s.shape([(X - 84, G - 188), (X + 84, G - 188), (X + 84, G - 234), (X - 84, G - 234)], "#6fb8cf", line=1.8)
    s.oval(X - 52, G - 211, 13, 13, CREAM, line=1.6)
    s.oval(X - 14, G - 211, 13, 13, CREAM, line=1.6)
    s.ink([(X - 52, G - 211), (X - 46, G - 220)], 2.4)
    s.ink([(X - 14, G - 211), (X - 14, G - 222)], 2.4)
    s.oval(X + 56, G - 211, 7, 7, "#d9573f", line=1.2)


def tv_lace(s):
    s.rod([(X - 10, G - 310), (X - 62, G - 384)], 5, DARK, line=1)
    s.rod([(X + 10, G - 310), (X + 56, G - 388)], 5, DARK, line=1)
    s.box(X - 112, G, 224, 100, 48, "#c26a34")
    s.ink([(X, G - 96), (X, G - 6)], 2)
    s.oval(X - 14, G - 52, 5, 5, HONEY, line=1.2); s.oval(X + 14, G - 52, 5, 5, HONEY, line=1.2)
    lace = [(X - 118, G - 140), (X + 118, G - 140), (X + 118, G - 92)]
    for k in range(9):
        x = X + 118 - k * 236 / 9
        lace += [tuple(p) for p in arc(x - 13, G - 92, 13, 18, 0, 180, 8)]
    s.shape(lace, CREAM, line=1.6)
    for k in range(9):
        s.oval(X + 105 - k * 26.2, G - 90, 4, 4, "#c9b48f", line=0, shade=0, light=0)
    s.box(X - 98, G - 122, 196, 164, 28, "#263a86")
    s.blob([(X - 80, G - 144), (X - 80, G - 266), (X + 38, G - 266), (X + 38, G - 144)], "#8fb0d8")
    s.flat(s.mask([(X - 66, G - 200), (X - 20, G - 258), (X + 2, G - 258), (X - 64, G - 176)], 0)[0], "#fff8ea", 0.45)
    s.oval(X + 68, G - 240, 13, 13, STEEL, line=1.6); s.oval(X + 68, G - 206, 13, 13, STEEL, line=1.6)
    for k in range(4):
        s.ink([(X + 54, G - 178 + k * 10), (X + 82, G - 178 + k * 10)], 2.4, "#cfd6ee", 0.7)


def rice_sack(s):
    s.blob([(X - 34, G - 206), (X - 48, G - 250), (X - 16, G - 238), (X + 4, G - 258), (X + 20, G - 238), (X + 50, G - 248), (X + 34, G - 206)], "#f3d48c")
    s.blob([(X - 92, G - 18), (X - 106, G - 90), (X - 88, G - 168), (X - 36, G - 208), (X + 36, G - 208), (X + 90, G - 166), (X + 106, G - 88), (X + 94, G - 18), (X, G)], "#fbe6b2")
    s.rod([(X - 40, G - 208), (X + 40, G - 208)], 13, "#c4574a")
    s.blob([(X - 54, G - 60), (X - 54, G - 128), (X + 54, G - 128), (X + 54, G - 60)], "#d9694f", line=1.6)
    for a in (-2.4, -1.9, -1.57, -1.24, -0.74):
        s.ink([(X, G - 72), (X + np.cos(a) * 40, G - 76 + np.sin(a) * 42)], 2.6, CREAM)
    for x0, y0, x1, y1 in [(-30, -200, -62, -150), (30, -200, 58, -156), (-6, -200, -10, -160)]:
        s.ink([(X + x0, G + y0), (X + x1, G + y1)], 1.8, strength=0.4)


def bucket_mug(s):
    s.ink(arc(X - 20, G - 150, 84, 76, 180, 360), 6, "#8d97a6")
    s.paint(s.band(arc(X - 20, G - 150, 84, 80, 180, 360), 7), STEEL, line=1.2)
    s.cylinder(X - 20, G, 90, 68, 126, "#2590ee", top="#9fdcf0")
    s.ink(arc(X - 20, G - 116, 86, 28, 10, 170), 2.4, strength=0.5)
    s.flat(s.mask(ell(X - 50, G - 152, 22, 6), 0)[0], "#fff8ea", 0.6)
    s.paint(s.band(arc(X + 122, G - 34, 20, 22, -90, 90), 8), "#ef3f78", line=1.4)
    s.cylinder(X + 92, G + 2, 32, 28, 54, "#e8708c", top="#a73f58")


def mosquito_racket(s):
    s.cylinder(X, G, 66, 70, 22, "#c26a34")
    s.rod([(X + 2, G - 34), (X, G - 160)], 24, "#22357a")
    s.oval(X + 1, G - 76, 5, 8, "#d9573f", line=1)
    s.rod([(X, G - 156), (X, G - 190)], 14, "#e8b93d")
    s.oval(X, G - 278, 82, 98, "#f4c84a")
    s.oval(X, G - 278, 66, 82, "#e6eef2", shade=0.1)
    m = s.mask(ell(X, G - 278, 65, 81), 0)[0]
    for k in range(-4, 5):
        s.ink([(X + k * 15, G - 370), (X + k * 15, G - 186)], 1.5, "#6f8cc0", 0.9, clip=m)
        s.ink([(X - 80, G - 278 + k * 17), (X + 80, G - 278 + k * 17)], 1.5, "#6f8cc0", 0.9, clip=m)


def slipper_stand(s):
    cols = ["#ef3f78", "#2590ee", "#f4c84a", "#4fae52", "#b48ae0", "#f0894e"]
    s.box(X - 104, G, 208, 220, 34, "#b8622f")
    for r in range(3):
        y = G - 14 - r * 70
        s.shape([(X - 92, y), (X + 92, y), (X + 92, y - 56), (X - 92, y - 56)], "#4a1f1c", line=1.8, light=0)
        for k in range(2):
            c = hexc(cols[(r * 2 + k) % 6])
            for dx in (-18, 18):
                x = X - 46 + k * 92 + dx
                s.blob([(x - 14, y - 4), (x - 13, y - 28), (x, y - 38), (x + 13, y - 28), (x + 14, y - 4)], c, line=1.6)
                s.ink([(x - 12, y - 16), (x, y - 28), (x + 12, y - 16)], 3, c * 0.5)


def matka(s):
    s.oval(X, G - 14, 72, 22, "#a8835a")
    s.blob([(X - 60, G - 24), (X - 108, G - 88), (X - 92, G - 152), (X - 44, G - 184), (X + 44, G - 184), (X + 92, G - 152), (X + 108, G - 88), (X + 60, G - 24), (X, G - 12)], "#d6551f")
    s.cylinder(X, G - 162, 52, 42, 24, "#bc4416")
    s.oval(X, G - 208, 58, 17, "#96481f"); s.oval(X, G - 216, 13, 8, "#f0a640")
    s.ink(arc(X, G - 112, 104, 26, 12, 168), 5, CREAM, 0.9)
    s.ink(arc(X, G - 72, 100, 26, 14, 166), 5, CREAM, 0.9)
    for k in range(7):
        a = np.radians(28 + k * 21)
        s.oval(X + np.cos(a) * 102, G - 92 + np.sin(a) * 26, 7, 7, HONEY, line=1, shade=0)


def chai_flask(s):
    s.paint(s.band(arc(X + 46, G - 128, 34, 48, -80, 80), 15), "#b81f52", line=1.6)
    s.cylinder(X - 10, G, 62, 64, 186, "#ef3f78")
    s.ink(arc(X - 10, G - 60, 63, 20, 6, 174), 8, CREAM, 0.85)
    for dx, dy in [(-30, -112), (6, -138), (30, -100), (-4, -92)]:
        for a in range(5):
            s.oval(X - 10 + dx + np.cos(a * 1.257) * 8, G + dy + np.sin(a * 1.257) * 8, 5, 5, CREAM, line=0, shade=0, light=0)
        s.oval(X - 10 + dx, G + dy, 4, 4, HONEY, line=0, shade=0, light=0)
    s.cylinder(X - 10, G - 196, 46, 54, 24, CREAM)
    s.cylinder(X - 10, G - 224, 38, 40, 30, "#f7efdd")
    s.cylinder(X + 104, G + 2, 28, 21, 46, "#f7efdd", top="#b9774a")
    s.ink(np.stack([X + 104 + np.sin(np.linspace(0, 5, 12)) * 6, G - 70 - np.linspace(0, 34, 12)], 1), 2.6, "#aeb9d6", 0.5)


def school_bag(s):
    s.paint(s.band(arc(X, G - 222, 26, 24, 180, 360), 10), "#33558f", line=1.4)
    s.blob([(X - 88, G - 8), (X - 98, G - 90), (X - 84, G - 182), (X - 44, G - 222), (X + 44, G - 222), (X + 84, G - 182), (X + 98, G - 90), (X + 88, G - 8), (X, G + 2)], "#1f6fe0")
    s.ink(np.vstack([arc(X, G - 138, 78, 62, 180, 360)]), 2.6, strength=0.7)
    s.blob([(X - 66, G - 16), (X - 70, G - 88), (X - 54, G - 108), (X + 54, G - 108), (X + 70, G - 88), (X + 66, G - 16)], "#6b9ae8")
    s.ink([(X - 64, G - 84), (X + 64, G - 84)], 3, HONEY, 0.95)
    s.rod([(X + 28, G - 84), (X + 30, G - 66)], 5, HONEY, line=1)
    st = []
    for i in range(10):
        a = -np.pi / 2 + i * np.pi / 5
        st.append((X - 4 + np.cos(a) * (22 if i % 2 == 0 else 10), G - 46 + np.sin(a) * (22 if i % 2 == 0 else 10)))
    s.shape(st, HONEY, line=1.6, wobble=0)
    for dx in (-58, 58):
        s.rod([(X + dx, G - 196), (X + dx, G - 124)], 14, "#33558f"); s.oval(X + dx, G - 124, 9, 7, HONEY, line=1.2)


def cricket_bat(s):
    s.cylinder(X, G, 78, 82, 22, "#96481f")
    a = 0.16
    R = lambda x, y: (X + 4 + x * np.cos(a) - y * np.sin(a), G - 34 + x * np.sin(a) + y * np.cos(a))
    s.shape([R(-34, 0), R(34, 0), R(36, -190), R(16, -216), R(-16, -216), R(-36, -190)], "#eccb94")
    s.ink([R(0, -8), R(0, -186)], 2, strength=0.35)
    s.shape([R(-35, -100), R(35, -100), R(35, -128), R(-35, -128)], "#d9573f", line=1.4)
    s.rod([R(0, -214), R(0, -320)], 24, "#22357a")
    for k in range(6):
        s.ink([R(-12, -232 - k * 15), R(12, -238 - k * 15)], 2.2, "#aab4ca", 0.8)
    s.oval(X + 74, G - 38, 25, 25, "#c8453a"); s.ink(arc(X + 82, G - 38, 10, 24, 100, 260), 2.4, CREAM)


def carrom_board(s):
    for dx in (-112, 112):
        s.rod([(X + dx, G - 60), (X + dx, G - 6)], 15, WOOD_D)
    s.box(X - 140, G - 48, 280, 24, 136, "#8a3d1c")
    s.shape([(X - 118, G - 88), (X + 118, G - 88), (X + 118, G - 192), (X - 118, G - 192)], "#fbd78e", line=2)
    cy = G - 140
    s.shape([(X - 88, cy + 36), (X + 88, cy + 36), (X + 88, cy - 36), (X - 88, cy - 36)], "#fbd78e", line=1.8, shade=0, light=0)
    s.oval(X, cy, 36, 26, "#f0b45c", line=1.8); s.oval(X, cy, 9, 7, "#d9573f", line=1.2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            s.oval(X + sx * 106, cy + sy * 42, 11, 8, "#3b2f3a", line=1)
    for x, y, c in [(-40, -14, CREAM), (-22, 18, DARK), (28, -18, DARK), (44, 12, CREAM), (14, 20, CREAM), (-60, 10, DARK), (62, -20, "#ef3f78")]:
        s.oval(X + x, cy + y, 10, 7.5, c, line=1.4)


def laundry_pile(s):
    s.blob([(X - 132, G - 12), (X - 118, G - 64), (X - 60, G - 82), (X + 20, G - 74), (X + 92, G - 82), (X + 130, G - 40), (X + 120, G - 4), (X, G + 2)], "#8a5bd6")
    s.blob([(X - 92, G - 62), (X - 74, G - 118), (X - 10, G - 128), (X + 30, G - 92), (X + 8, G - 52), (X - 50, G - 46)], "#f3ead6")
    s.blob([(X - 4, G - 62), (X + 14, G - 120), (X + 72, G - 124), (X + 104, G - 84), (X + 80, G - 48)], "#7cbbe6")
    s.blob([(X - 48, G - 108), (X - 22, G - 164), (X + 34, G - 166), (X + 62, G - 122), (X + 20, G - 92)], "#f2ab60")
    s.blob([(X - 10, G - 158), (X + 2, G - 184), (X + 40, G - 180), (X + 44, G - 152), (X + 18, G - 146)], "#e07a9a")
    for q in [[(-70, -76), (-40, -100), (-4, -108)], [(20, -80), (48, -104), (84, -96)], [(-26, -126), (6, -146), (36, -142)], [(-104, -30), (-50, -48), (10, -38)], [(40, -30), (80, -50), (112, -38)]]:
        s.ink([(X + a, G + b) for a, b in q], 2, strength=0.45)
    s.rod([(X + 66, G - 14), (X + 120, G - 10)], 22, "#58a65c"); s.ink([(X + 80, G - 24), (X + 80, G - 2)], 3, CREAM); s.ink([(X + 96, G - 22), (X + 96, G)], 3, CREAM)


def floor_lamp(s):
    s.cylinder(X, G, 48, 52, 10, WOOD_D)
    s.rod([(X, G - 22), (X, G - 280)], 10, "#a5552a")
    s.rod([(X + 34, G - 284), (X + 34, G - 226)], 3, HONEY, line=0.8); s.oval(X + 34, G - 222, 5, 6, HONEY, line=1)
    s.shape(np.vstack([arc(X, G - 272, 82, 20, 0, 180), arc(X, G - 376, 46, 12, 180, 360)]), "#ec3f22", light=0.05)
    s.oval(X, G - 376, 46, 12, "#fff0c8")
    for k in (-0.6, -0.2, 0.2, 0.6):
        s.ink([(X + k * 46, G - 366), (X + k * 82, G - 256)], 1.6, "#c98d3f", 0.5)
    for kx, ky in ((-40, -300), (2, -288), (42, -304), (-20, -336), (22, -340), (-58, -272), (58, -270)):
        s.dot(X + kx, G + ky, 8, "#fbd78e")
    s.glow(X, G - 262, 60, 0.45)
    for k in range(11):
        a = np.radians(8 + k * 16.4)
        x, y = X + np.cos(a) * 82, G - 272 + np.sin(a) * 20
        s.rod([(x, y), (x, y + 12)], 4, "#d9573f", line=0.8)


def cushion(s):
    s.blob([(X - 138, G - 44), (X - 112, G - 92), (X - 40, G - 112), (X + 40, G - 112), (X + 112, G - 92), (X + 138, G - 44), (X + 96, G - 8), (X, G), (X - 96, G - 8)], "#ec3f22")
    s.ink(arc(X, G - 46, 136, 32, 4, 176), 4, "#f6cf7a", 0.9)
    for a in np.linspace(np.pi, 2 * np.pi, 7):
        s.ink([(X + np.cos(a) * 18, G - 78 + np.sin(a) * 8), (X + np.cos(a) * 92, G - 74 + np.sin(a) * 30)], 1.8, strength=0.4)
    s.oval(X, G - 80, 13, 9, HONEY, line=1.6)
    for dx in (-138, 138):
        s.rod([(X + dx * 0.97, G - 44), (X + dx * 1.1, G - 20)], 9, HONEY, line=1.2)


def stool(s):
    for a, b in ((-58, -84), (58, 84)):
        s.rod([(X + a * 0.8, G - 120), (X + b * 0.72, G - 38)], 14, "#93461f")
    s.rod([(X - 74, G - 48), (X + 74, G - 48)], 10, "#9c5026")
    for a, b in ((-70, -92), (70, 92)):
        s.rod([(X + a, G - 120), (X + b, G - 4)], 18, "#c26a34")
    s.cylinder(X, G - 98, 102, 100, 18, "#d98442", top="#f0a95e")
    for r in (0.75, 0.5, 0.25):
        s.ink(arc(X, G - 150, 102 * r, 34 * r, 0, 360, 30), 1.6, strength=0.35)


def dustbin(s):
    s.cylinder(X, G, 88, 70, 152, "#2f9e78")
    for k in range(-2, 3):
        s.ink([(X + k * 32, G - 152 + abs(k) * -3), (X + k * 26, G - 18 - abs(k) * 4)], 2.4, strength=0.4)
    s.cylinder(X, G - 146, 94, 94, 18, "#1d7a5e")
    s.blob([(X - 92, G - 196), (X - 60, G - 222), (X, G - 232), (X + 60, G - 222), (X + 92, G - 196), (X, G - 166)], "#2f9e78")
    s.paint(s.band(arc(X, G - 226, 24, 18, 180, 360), 9), DARK, line=1.2)
    s.blob([(X + 34, G - 172), (X + 50, G - 156), (X + 58, G - 124), (X + 44, G - 134), (X + 36, G - 120), (X + 26, G - 168)], CREAM, line=1.4)


def pedestal_fan(s):
    s.cylinder(X, G, 66, 72, 12, "#cfd8e2")
    s.rod([(X, G - 26), (X, G - 214)], 15, STEEL)
    s.blob([(X - 22, G - 180), (X + 22, G - 180), (X + 20, G - 208), (X - 20, G - 208)], "#b9c5d3")
    c = (X, G - 292)
    s.oval(*c, 96, 96, "#dbe9f2", shade=0.12)
    for a in (0.5, 2.6, 4.7):
        q = lambda r, b: (c[0] + np.cos(a + b) * r, c[1] + np.sin(a + b) * r)
        s.blob([q(14, 0), q(52, -0.25), q(80, 0.1), q(80, 0.65), q(44, 0.6)], "#7cc3dc", line=1.8)
    m = s.mask(ell(*c, 95, 95), 0)[0]
    for r in (36, 58, 78):
        s.ink(ell(*c, r, r), 1.7, "#6f7c90", 0.65)
    for k in range(12):
        a = k * np.pi / 6
        s.ink([(c[0] + np.cos(a) * 18, c[1] + np.sin(a) * 18), (c[0] + np.cos(a) * 96, c[1] + np.sin(a) * 96)], 1.5, "#6f7c90", 0.6, clip=m)
    s.paint(s.band(ell(*c, 95, 95), 7), "#eef2f6", line=1.4)
    s.oval(*c, 19, 19, "#d9573f", line=1.8)


def steel_trunk(s):
    s.box(X - 138, G, 276, 112, 74, "#ec5a8a")
    s.shape([(X - 138, G - 78), (X + 138, G - 78), (X + 138, G - 112), (X - 138, G - 112)], "#f58ab0", line=2)
    for dx in (-92, 92):
        s.shape([(X + dx - 9, G - 2), (X + dx + 9, G - 2), (X + dx + 9, G - 184), (X + dx - 9, G - 184)], "#c22d63", line=1.6, light=0)
    s.blob([(X - 14, G - 64), (X - 14, G - 98), (X + 14, G - 98), (X + 14, G - 64)], HONEY, line=1.8)
    s.ink([(X, G - 80), (X, G - 72)], 4)
    for k in range(5):
        a = k * 1.257
        for sx in (-46, 46):
            s.oval(X + sx + np.cos(a) * 11, G - 42 + np.sin(a) * 11, 7, 7, "#ef3f78", line=1)
    for sx in (-46, 46):
        s.oval(X + sx, G - 42, 6, 6, HONEY, line=1)


def harmonium(s):
    s.shape([(X - 112, G - 128), (X + 112, G - 128), (X + 126, G - 196), (X - 126, G - 196)], "#bc2814", line=2)
    for k in range(1, 5):
        s.ink([(X - 112 - k * 2.8, G - 128 - k * 13.6), (X + 112 + k * 2.8, G - 128 - k * 13.6)], 2.6, "#f0c98a", 0.7)
    s.box(X - 138, G, 276, 72, 72, "#a63a1c", top="#d0562a")
    s.shape([(X - 120, G - 76), (X + 120, G - 76), (X + 120, G - 116), (X - 120, G - 116)], "#fbf6e8", line=1.8)
    for k in range(1, 12):
        s.ink([(X - 120 + k * 20, G - 115), (X - 120 + k * 20, G - 77)], 1.6)
        if k % 7 not in (3, 0):
            s.shape([(X - 126 + k * 20, G - 116), (X - 114 + k * 20, G - 116), (X - 114 + k * 20, G - 93), (X - 126 + k * 20, G - 93)], "#3b3038", wobble=0, line=0, shade=0, light=0)
    for k in range(5):
        s.oval(X - 88 + k * 44, G - 36, 10, 10, HONEY, line=1.6)


def broom(s):
    s.rod([(X + 6, G - 196), (X + 40, G - 392)], 17, "#d98442")
    r = np.random.default_rng(5)
    s.blob([(X - 80, G - 2), (X - 54, G - 90), (X - 16, G - 182), (X + 24, G - 186), (X + 54, G - 96), (X + 66, G - 4), (X, G + 2)], "#e3bf74")
    for k in range(16):
        u = k / 15
        s.ink([(X - 12 + u * 34, G - 176), (X - 74 + u * 134 + r.uniform(-4, 4), G - 8)], 1.9, "#a87e3c", 0.6)
    for y, c in ((-168, "#d9573f"), (-142, "#2590ee"), (-116, "#d9573f")):
        w = 22 + (y + 168) * 0.32
        s.ink(arc(X + 3, G + y - 5, w, 9, 5, 175), 7, c, 0.95)


def water_filter(s):
    s.box(X - 78, G, 156, 20, 40, WOOD)
    s.cylinder(X, G - 30, 72, 72, 112, "#d9eef4")
    s.wash(s.mask(np.vstack([arc(X, G - 54, 70, 22, 0, 180), arc(X, G - 112, 70, 22, 180, 0)]), 0)[0], "#5fb6d8", 0.6, 2)
    s.ink(arc(X, G - 112, 70, 22, 0, 180), 2, "#ffffff", 0.0)
    s.cylinder(X, G - 154, 74, 74, 118, "#7cc9de")
    s.flat(s.mask([(X - 54, G - 270), (X - 38, G - 266), (X - 38, G - 178), (X - 54, G - 184)], 0)[0], "#fff8ea", 0.5)
    s.cylinder(X, G - 284, 50, 76, 16, "#4f9fbd")
    s.oval(X, G - 326, 13, 9, CREAM)
    s.blob([(X, G - 236), (X + 18, G - 206), (X, G - 188), (X - 18, G - 206)], CREAM, line=1.4)
    s.rod([(X, G - 62), (X, G - 44)], 16, "#d9573f"); s.rod([(X - 14, G - 66), (X + 14, G - 66)], 9, "#d9573f")


def toy_box(s):
    # teddy + ball + a pencil peeking out
    s.rod([(X + 66, G - 120), (X + 92, G - 252)], 13, HONEY); s.oval(X + 93, G - 258, 8, 9, "#d9573f", line=1.2)
    s.oval(X + 30, G - 172, 42, 42, "#7cbbe6"); s.ink(arc(X + 22, G - 172, 20, 41, -80, 80), 4, CREAM)
    for dx in (-30, 30):
        s.oval(X - 46 + dx, G - 236, 16, 16, "#b98a5e"); s.oval(X - 46 + dx, G - 235, 8, 8, "#e3c29a", line=0)
    s.oval(X - 46, G - 196, 46, 42, "#c99a6c"); s.oval(X - 46, G - 184, 19, 14, "#ecd2ac", line=1.2)
    s.oval(X - 46, G - 190, 6, 5, "#3b2f3a", line=0, shade=0, light=0)
    for dx in (-18, 18):
        s.oval(X - 46 + dx, G - 204, 5, 6, "#3b2f3a", line=0, shade=0, light=0)
    s.box(X - 122, G, 244, 138, 0, "#f8cb50")
    s.shape([(X - 130, G - 124), (X + 130, G - 124), (X + 130, G - 150), (X - 130, G - 150)], "#f0a92a")
    for k, (c, L) in enumerate(zip(["#f6cf7a", "#86c6e8", "#9ad08f"], "ABC")):
        x = X - 68 + k * 68
        s.blob([(x - 24, G - 34), (x - 24, G - 84), (x + 24, G - 84), (x + 24, G - 34)], c, line=1.8)
        pts = {"A": [[(-11, 14), (0, -14), (11, 14)], [(-6, 4), (6, 4)]], "B": [[(-8, -14), (-8, 14)], [(-8, -14), (7, -8), (-8, 0), (9, 7), (-8, 14)]], "C": [[(10, -10), (-4, -14), (-11, 0), (-4, 14), (10, 10)]]}[L]
        for q in pts:
            s.ink([(x + a, G - 59 + b) for a, b in q], 4.4, "#fffaf0", 0.95)


def suitcase(s):
    s.paint(s.band([(X - 32, G - 222), (X - 32, G - 258), (X + 32, G - 258), (X + 32, G - 222)], 12), DARK, line=1.4)
    for dx in (-70, 70):
        s.oval(X + dx, G - 8, 12, 10, DARK)
    s.blob([(X - 104, G - 16), (X - 110, G - 116), (X - 100, G - 218), (X, G - 226), (X + 100, G - 218), (X + 110, G - 116), (X + 104, G - 16), (X, G - 10)], "#2c74d8")
    for dx in (-60, 60):
        s.rod([(X + dx, G - 218), (X + dx, G - 18)], 18, "#c26a34"); s.blob([(X + dx - 13, G - 106), (X + dx - 13, G - 134), (X + dx + 13, G - 134), (X + dx + 13, G - 106)], HONEY, line=1.6)
    s.blob([(X - 26, G - 60), (X - 24, G - 98), (X + 26, G - 94), (X + 24, G - 56)], "#ef3f78", line=1.4); s.oval(X, G - 77, 11, 11, CREAM, line=0)
    s.blob([(X - 28, G - 148), (X - 24, G - 190), (X + 28, G - 186), (X + 24, G - 146)], "#86c6a0", line=1.4)
    s.ink([(X - 14, G - 160), (X, G - 178), (X + 14, G - 160)], 3, CREAM)


def sewing_machine(s):
    for dx in (-102, 102):
        s.rod([(X + dx * 0.86, G - 140), (X + dx, G - 4)], 12, DARK)
    s.ink([(X - 94, G - 30), (X + 94, G - 30)], 7, DARK)
    s.paint(s.band(ell(X + 52, G - 70, 38, 38), 7), "#22357a", line=1.2)
    s.box(X - 128, G - 128, 256, 18, 56, "#c9743a")
    c = "#0f6c8a"
    s.box(X - 78, G - 168, 176, 22, 14, c)
    s.blob([(X + 44, G - 182), (X + 44, G - 262), (X + 88, G - 262), (X + 94, G - 182)], c)
    s.blob([(X - 92, G - 254), (X - 92, G - 296), (X - 40, G - 308), (X + 62, G - 306), (X + 94, G - 286), (X + 90, G - 248), (X + 20, G - 250)], c)
    s.ink([(X - 60, G - 276), (X + 40, G - 280)], 4, HONEY, 0.9)
    s.rod([(X - 72, G - 252), (X - 72, G - 196)], 8, STEEL, line=1.2)
    s.oval(X + 108, G - 270, 20, 34, STEEL); s.oval(X + 108, G - 270, 7, 12, DARK, line=0)
    s.cylinder(X - 4, G - 302, 13, 13, 24, "#ef3f78")
    s.blob([(X - 124, G - 160), (X - 100, G - 192), (X - 52, G - 186), (X - 60, G - 156)], "#f2ab60", line=1.6)


def book_pile(s):
    cols = ["#e2401f", "#1f6fe0", "#58a65c", "#f9c02e", "#8a3fae"]
    y = G
    for k, c in enumerate(cols):
        w, h, dx = [262, 246, 254, 222, 200][k], [44, 36, 40, 32, 36][k], [0, 12, -8, 8, -6][k]
        x0 = X - w / 2 + dx
        s.box(x0, y, w, h, 46, c)
        s.shape([(x0 + 14, y - 6), (x0 + w - 2, y - 6), (x0 + w - 2, y - h + 6), (x0 + 14, y - h + 6)], "#fbf3df", line=1.2, shade=0.1)
        for j in range(1, 4):
            s.ink([(x0 + 18, y - 6 - j * (h - 12) / 4), (x0 + w - 4, y - 6 - j * (h - 12) / 4)], 1.1, "#b7a98c", 0.7)
        s.shape([(x0, y), (x0 + 22, y), (x0 + 22, y - h), (x0, y - h)], c, line=1.6, light=0)
        y -= h
    s.rod([(X + 30, y - 18), (X + 34, y + 22)], 10, "#d9573f", line=1)
    # reading glasses on top
    for dx in (-46, 2):
        s.ink(ell(X + dx, y - 20, 19, 12), 4)
    s.ink([(X - 27, y - 22), (X - 17, y - 22)], 4)


HEIGHTS = dict(pressure_cooker=0.55, gas_cylinder=0.88, tulsi_pot=0.98, potted_plant=1.0, chair_stack=1.05, cooler=0.98, tv_lace=1.05,
               rice_sack=0.8, bucket_mug=0.68, mosquito_racket=0.95, slipper_stand=0.78, matka=0.72, chai_flask=0.72, school_bag=0.76, cricket_bat=1.0,
               carrom_board=0.62, laundry_pile=0.6, floor_lamp=1.38, cushion=0.4, stool=0.58, dustbin=0.72, pedestal_fan=1.3, steel_trunk=0.6,
               harmonium=0.62, broom=1.1, water_filter=1.0, toy_box=0.82, suitcase=0.82, sewing_machine=0.92, book_pile=0.68)
PX = 150  # atlas pixels per metre

if __name__ == "__main__":
    items, meta = {}, {}
    for i, (k, hm) in enumerate(HEIGHTS.items()):
        if len(sys.argv) > 1 and k not in sys.argv[1:]:
            continue
        s = Sprite(W, H, 5000 + i)
        globals()[k](s)
        im, box = trim(s.finish(None, rim=3))
        f = hm * PX / im.size[1]
        w = im.size[0] * f
        if w > 0.96 * PX:
            f *= 0.96 * PX / w
        cx = ((box[0] + box[2]) / 2 - X) * f / PX  # horizontal offset of the trimmed picture from its foot centre
        items[k] = im.resize((max(1, round(im.size[0] * f)), max(1, round(im.size[1] * f))), Image.LANCZOS)
        meta[k] = cx
    A, at = pack(items, 1024)
    if len(sys.argv) == 1:
        save(A, "props.webp", quality=90)
        write_meta("props-atlas", A.size, {k: dict(x=x, y=y, w=w, h=h, ww=round(w / PX, 3), wh=round(h / PX, 3), ox=round(float(meta[k]), 3)) for k, (x, y, w, h) in at.items()})
    b = Image.new("RGBA", A.size, (70, 78, 120, 255)); b.alpha_composite(A); b.convert("RGB").save(os.path.join(ROOT, "screenshots", "props-proof.png"))
