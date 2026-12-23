"""Sticker icons, emotes, award rosettes, role cards, locker swatches and the particle sheet."""
import sys
from grain import *  # noqa: F401,F403
from kid import FRAMES, Pose, kid, replace, torch_prop, Rig
from hats import HATS
import sprites_props as SP

N, C = 256, 128
CREAM = "#fff4d8"


def sticker(s, name, size=128, rim=6, q=90):
    save(s.finish((size, size), rim=rim, rim_colour=CREAM), name + ".webp", quality=q)


def moonface(s, c="#f8cb50", r=96, y=C):
    s.oval(C, y, r, r * 0.97, c, shade=0.3, light=0.25)


def cheeks(s, dx=56, y=150):
    for x in (-dx, dx):
        s.wash(s.mask(ell(C + x, y, 17, 12))[0], "#f4663f", 0.75, 2)


def eye(s, x, y, r=1.0, look=(0, 0)):
    s.dot(x, y, 19 * r, "#fffdf4", 23 * r)
    s.dot(x + look[0], y + 3 + look[1], 11.5 * r, "#1c1226", 14 * r)
    s.dot(x - 4 + look[0], y - 4 + look[1], 4.2 * r, "#ffffff")


def arc_ink(s, x, y, rx, ry, a, b, w=8, c=None):
    s.ink(ell(x, y, rx, ry, a, b, 20), w, c)


def ghost_shape(s, c="#dffaf5", x=C, y=C, k=1.0):
    P = [(-70, 30), (-66, -44), (-30, -88), (30, -88), (66, -44), (70, 30), (78, 84), (48, 70), (26, 92), (0, 72), (-26, 92), (-48, 70), (-78, 84)]
    return s.blob([(x + a * k, y + b * k) for a, b in P], c)


# ------------------------------------------------------------------ action icons
def i_transform(s):
    s.shape(soft_corners([(60, 110), (196, 110), (196, 214), (60, 214)], None, 18), "#2590ee")
    s.shape(soft_corners([(46, 84), (210, 84), (210, 122), (46, 122)], None, 12), "#ec3f22")
    s.flat(s.mask([(114, 84), (142, 84), (142, 214), (114, 214)])[0], "#f8cb50")
    for x, y, r in ((128, 50, 30), (66, 48, 18), (192, 44, 20)):
        s.shape(star_pts(x, y, r, 0.15), "#f8cb50", light=0)


def i_poke(s):
    s.rod([(64, 196), (100, 168)], 62, "#1566cc")
    s.blob([(86, 178), (82, 128), (112, 104), (156, 112), (166, 150), (150, 188), (116, 200)], "#f7c49f", warm=True)
    s.paint(s.band([(134, 124), (206, 66)], 34, 28), "#f7c49f", warm=True)
    for a in ((122, 148), (126, 170)):
        s.ink([(a[0], a[1]), (a[0] + 30, a[1] - 4)], 5, "#b86c4c", 0.8)
    for a in (-1.5, -0.7, 0.1):
        s.rod([(206 + np.cos(a) * 18, 66 + np.sin(a) * 18), (206 + np.cos(a) * 32, 66 + np.sin(a) * 32)], 10, "#f8cb50", line=0)


def i_hop(s):
    s.oval(C, 222, 58, 12, "#0f3f7d", shade=0)
    s.shape(soft_corners([(82, 70), (174, 70), (174, 158), (82, 158)], None, 16), "#ef3f78")
    s.shape(soft_corners([(72, 54), (184, 54), (184, 86), (72, 86)], None, 10), "#f8cb50")
    for d in (-1, 1):
        s.rod(curve([(C + d * 74, 208), (C + d * 96, 172), (C + d * 84, 132)]), 11, "#12b0a2", line=0)
    for x in (108, 128, 148):
        s.rod([(x, 178), (x, 200)], 8, "#fff8ea", line=0)


def i_listen(s):
    s.blob([(92, 60), (140, 40), (184, 74), (182, 124), (150, 152), (146, 190), (112, 214), (84, 192), (92, 150), (78, 106)], "#f7c49f", warm=True)
    arc_ink(s, 134, 108, 28, 36, 190, 420, 9, "#b86c4c")
    for k, r in enumerate((30, 52)):
        s.rod(ell(78, 108, r, r, 130, 230, 16), 10, "#f8cb50", line=0)


def i_boo(s):
    ghost_shape(s)
    for dx in (-26, 26):
        s.dot(C + dx, 100, 13, "#1c1226", 18)
    s.dot(C, 146, 19, "#8c1f22", 25); s.dot(C, 160, 11, "#f7725c", 9)
    cheeks(s, 50, 130)


def i_mic(s, off=False):
    s.rod(ell(C, 120, 56, 58, 0, 180, 20), 13, "#0f3f7d", line=0)
    s.rod([(C, 178), (C, 214)], 14, "#0f3f7d", line=0); s.rod([(92, 218), (164, 218)], 15, "#0f3f7d", line=0)
    s.paint(s.band([(C, 76), (C, 128)], 72), "#9fb3c9" if off else "#ec3f22", light=0.3)
    for y in (72, 94, 116):
        s.ink([(104, y), (152, y)], 5, "#fff4d8", 0.7)
    if off:
        s.rod([(52, 46), (206, 210)], 22, "#ec3415")


def i_battery(s):
    s.shape(soft_corners([(96, 34), (160, 34), (160, 66), (96, 66)], None, 8), "#9fb3c9")
    s.shape(soft_corners([(66, 56), (190, 56), (190, 224), (66, 224)], None, 22), "#48a857")
    s.flat(s.mask([(66, 56), (190, 56), (190, 98), (66, 98)])[0] * (s.sil > 0.5), "#0f3f7d")
    s.shape([(142, 92), (92, 160), (124, 160), (112, 212), (166, 136), (134, 136)], "#f8cb50", light=0)


def i_settings(s):
    for a in np.linspace(0, 2 * np.pi, 8, endpoint=False):
        s.rod([(C + np.cos(a) * 60, C + np.sin(a) * 60), (C + np.cos(a) * 88, C + np.sin(a) * 88)], 36, "#7cb9ee", line=0, shade=0)
    s.oval(C, C, 72, 72, "#7cb9ee"); s.oval(C, C, 30, 30, "#0f3f7d", shade=0)


def i_share(s):
    for a, b in (((78, 130), (178, 72)), ((78, 130), (178, 190))):
        s.rod([a, b], 15, "#0f3f7d", line=0)
    s.oval(74, 130, 36, 36, "#f8cb50"); s.oval(182, 70, 34, 34, "#ef3f78"); s.oval(182, 192, 34, 34, "#12b0a2")


def i_crown(s):
    HATS["crown"](s, C, 140, 1.22, "front", "#fff")


def i_ghost(s):
    ghost_shape(s)
    for dx in (-24, 24):
        s.dot(C + dx, 104, 12, "#1c1226", 16); s.dot(C + dx - 4, 97, 4.5, "#ffffff")
    cheeks(s, 46, 132); arc_ink(s, C, 130, 13, 11, 20, 160, 7)


def i_hanger(s):
    HATS["cap"](s, C, 118, 1.05, "front", "#fff")
    s.shape(star_pts(206, 62, 28, 0.2), "#f8cb50", light=0)


def i_star(s):
    s.shape(star_pts(C, C + 8, 104, 0.0, 0.52), "#f8cb50", light=0.3, shade=0.4)


def i_daily(s):
    s.shape(soft_corners([(48, 56), (208, 56), (208, 214), (48, 214)], None, 18), CREAM)
    s.shape(soft_corners([(48, 56), (208, 56), (208, 104), (48, 104)], (0, 1), 18), "#ec3f22", line=0)
    for x in (88, 168):
        s.rod([(x, 40), (x, 72)], 14, "#0f3f7d", line=0)
    s.shape(star_pts(C, 160, 42, 0.1), "#f8cb50", light=0)


def i_lock(s):
    s.rod(ell(C, 108, 42, 48, 180, 360, 20), 20, "#9fb3c9", line=0)
    s.shape(soft_corners([(62, 106), (194, 106), (194, 214), (62, 214)], None, 22), "#f8cb50")
    s.dot(C, 150, 14, "#0a1f4d"); s.flat(s.band([(C, 152), (C, 182)], 11), "#0a1f4d")


ICONS = {"icon-" + k: f for k, f in dict(transform=i_transform, poke=i_poke, hop=i_hop, listen=i_listen, boo=i_boo, mic=i_mic, battery=i_battery, settings=i_settings,
                                         share=i_share, crown=i_crown, ghost=i_ghost, locker=i_hanger, star=i_star, daily=i_daily, lock=i_lock).items()}
ICONS["icon-mic-off"] = lambda s: i_mic(s, True)


# ------------------------------------------------------------------ hider class powers
def p_teleport(s):
    """a swirl of night with a star in it: in here, out over there"""
    s.oval(C, C + 6, 96, 96, "#8a5bd6", shade=0.35, light=0.2)
    for k, (r, c) in enumerate(((74, "#12b0a2"), (50, "#2590ee"), (28, "#0a1f4d"))):
        s.oval(C + k * 6, C + 6 - k * 4, r, r * 0.96, c, shade=0.2, light=0.1)
    s.rod(curve([(C - 70, C + 40), (C - 40, C - 64), (C + 50, C - 70), (C + 78, C + 6)]), 13, "#fff4d8", line=0, shade=0)
    s.shape(star_pts(C + 14, C - 6, 30, 0.2), "#f8cb50", light=0)
    for x, y, r in ((52, 46, 16), (210, 196, 14), (204, 52, 10)):
        s.shape(star_pts(x, y, r, 0.1), "#f8cb50", light=0)


def p_toy(s):
    """a squeaky rubber duck mid-squeak"""
    s.blob([(54, 168), (70, 130), (118, 124), (168, 134), (206, 120), (214, 158), (196, 204), (128, 220), (74, 210)], "#f8cb50", warm=True)
    s.oval(104, 102, 50, 48, "#f8cb50", shade=0.25, light=0.25)
    s.blob([(58, 104), (24, 110), (30, 126), (62, 122)], "#ec3f22")
    eye(s, 112, 92, 0.75)
    s.ink(curve([(132, 168), (160, 150), (184, 170)]), 9, "#c08412", 0.9)
    for a in (-1.25, -0.75, -0.25):
        s.rod([(176 + np.cos(a) * 26, 96 + np.sin(a) * 26), (176 + np.cos(a) * 50, 96 + np.sin(a) * 50)], 10, "#ec3f22", line=0, shade=0)


def p_saint(s):
    """a golden halo over a small heart with wings"""
    s.rod(ell(C, 66, 74, 26, 0, 360, 40), 20, "#f8cb50", line=0, shade=0.15)
    for d in (-1, 1):
        s.blob([(C + d * 30, 150), (C + d * 92, 104), (C + d * 112, 128), (C + d * 98, 168), (C + d * 70, 190), (C + d * 36, 186)], "#fffdf4", shade=0.25)
    s.shape(np.vstack([ell(C - 22, 150, 30, 30, 140, 330, 16), ell(C + 22, 150, 30, 30, 210, 400, 16), [(C, 214)]]), "#ef5d8c", light=0.2)


def p_sprint(s):
    """a red sneaker kicking up dust, with speed lines behind it"""
    for k, y in enumerate((92, 128, 164)):
        s.rod([(26 + k * 10, y), (88 + k * 6, y)], 10, "#fff4d8", line=0, shade=0)
    s.oval(84, 196, 30, 22, "#e8d9c0", shade=0.2, light=0.1)
    s.oval(60, 180, 20, 15, "#e8d9c0", shade=0.2, light=0.1)
    # sole, then the shoe on it
    s.shape(soft_corners([(86, 176), (226, 176), (232, 202), (92, 206)], None, 12), "#fff8ea")
    s.blob([(92, 178), (96, 118), (130, 82), (164, 92), (176, 128), (222, 146), (228, 180)], "#ec3f22", warm=True)
    s.blob([(118, 100), (150, 84), (168, 98), (148, 122)], "#fff4d8")
    for x in (138, 154, 170):
        s.rod([(x - 8, 120 + (x - 138) * 0.4), (x + 8, 132 + (x - 138) * 0.4)], 6, "#fff8ea", line=0, shade=0)
    s.rod(curve([(186, 152), (208, 160), (222, 172)]), 7, "#f8cb50", line=0, shade=0)


POWERS = {"icon-teleport": (p_teleport, 901), "icon-toy": (p_toy, 902), "icon-saint": (p_saint, 903), "icon-sprint": (p_sprint, 904)}


# ------------------------------------------------------------------ emotes: the moon makes faces
def e_laugh(s):
    moonface(s); cheeks(s)
    for d in (-1, 1):
        arc_ink(s, C + d * 36, 112, 19, 18, 200, 340, 9)
        s.shape(petal(C + d * 66, 118, np.pi / 2 - d * 0.5, 44, 12), "#2590ee", light=0, line=0)
    m = s.mask(ell(C, 136, 40, 48, 0, 180, 24))[0]
    s.flat(m, "#8c1f22"); s.flat(s.mask(ell(C, 176, 24, 16))[0] * m, "#f7725c"); s.flat(s.mask([(94, 136), (162, 136), (156, 147), (100, 147)])[0], "#fffdf4")


def e_shush(s):
    moonface(s); cheeks(s, 60, 146)
    for d in (-1, 1):
        eye(s, C + d * 34, 106, 0.95, (7, 0))
    s.paint(s.band([(134, 238), (128, 152)], 30, 27), "#f7c49f", warm=True); s.blob([(98, 250), (100, 210), (136, 198), (172, 212), (170, 250)], "#f7c49f", warm=True)


def e_eyes(s):
    for x in (76, 180):
        s.oval(x, C, 48, 66, "#fffdf4", shade=0.14, light=0)
        s.dot(x + 12, C + 14, 25, "#1c1226", 34); s.dot(x + 4, C - 4, 9, "#ffffff")


def e_thumbs(s):
    s.rod([(66, 176), (84, 176)], 74, "#1566cc")
    s.paint(s.band(curve([(122, 130), (134, 92), (132, 48)]), 48, 36), "#f7c49f", warm=True)
    s.blob([(98, 126), (160, 110), (202, 122), (206, 196), (176, 220), (108, 216), (92, 170)], "#f7c49f", warm=True)
    for y in (142, 166, 190):
        s.ink([(160, y), (200, y - 2)], 6, "#b86c4c", 0.8)


def e_angry(s):
    moonface(s, "#ee5a3a"); cheeks(s)
    for d in (-1, 1):
        eye(s, C + d * 34, 124, 0.85, (-d * 5, 0)); s.ink([(C + d * 62, 78), (C + d * 14, 100)], 14)
    arc_ink(s, C, 184, 28, 20, 200, 340, 9)
    for d in (-1, 1):
        for k in range(3):
            s.oval(C + d * (86 + k * 12), 54 - k * 12, 15 - k * 2, 13 - k * 2, CREAM, line=0, shade=0, light=0)


def e_sleepy(s):
    moonface(s); cheeks(s)
    for d in (-1, 1):
        arc_ink(s, C + d * 36, 112, 20, 12, 10, 170, 8)
    s.dot(C + 6, 160, 15, "#8c1f22", 17)
    for x, y, r in ((190, 78, 15), (216, 46, 10)):
        for q in ([(-1, -1), (1, -1)], [(1, -1), (-1, 1)], [(-1, 1), (1, 1)]):
            s.rod([(x + a * r, y + b * r) for a, b in q], r * 0.55, "#fffdf4", line=0, shade=0)


def e_party(s):
    moonface(s, y=144, r=88); cheeks(s, 52, 162)
    for d in (-1, 1):
        arc_ink(s, C + d * 33, 134, 17, 16, 200, 340, 8)
    m = s.mask(ell(C, 158, 28, 32, 0, 180, 24))[0]
    s.flat(m, "#8c1f22"); s.flat(s.mask(ell(C, 184, 18, 11))[0] * m, "#f7725c")
    HATS["party"](s, C + 4, 90, 0.6, "front", "#fff")
    rng = np.random.default_rng(1)
    for i in range(14):
        a = i / 14 * 2 * np.pi
        x, y = C + np.cos(a) * rng.uniform(104, 116), 138 + np.sin(a) * rng.uniform(98, 108)
        s.oval(x, y, 8, 6, ["#ec3415", "#12b0a2", "#ef5d8c", "#2590ee"][i % 4], rot=a, line=0, shade=0, light=0)


EMOTES = dict(laugh=e_laugh, shush=e_shush, eyes=e_eyes, ghost=i_boo, thumbs=e_thumbs, angry=e_angry, sleepy=e_sleepy, party=e_party)


# ------------------------------------------------------------------ awards: a rosette with a little picture
def rosette(s, c):
    for d in (-1, 1):
        s.shape([(C + d * 18, 180), (C + d * 64, 168), (C + d * 78, 250), (C + d * 46, 234), (C + d * 24, 252)], deep(c, 0.8), light=0)
    P = []
    for i in range(28):
        a = i / 28 * 2 * np.pi
        r = 106 if i % 2 else 92
        P.append((C + np.cos(a) * r, 112 + np.sin(a) * r))
    s.blob(P, c); s.oval(C, 112, 74, 74, "#fbf0d6", shade=0.08, light=0)


def a_lamp(s):
    rosette(s, "#f8a52c")
    s.rod([(C, 156), (C, 100)], 9, "#8a4526", line=0); s.oval(C, 160, 26, 8, "#8a4526")
    s.shape([(98, 104), (110, 56), (146, 56), (158, 104)], "#ec3f22"); s.shape([(82, 148), (98, 106), (158, 106), (174, 148)], "#ffe39a", shade=0, light=0, line=0)


def a_laugh(s):
    rosette(s, "#ef3f78")
    s.oval(C, 112, 50, 50, "#f8cb50")
    for d in (-1, 1):
        arc_ink(s, C + d * 18, 104, 10, 10, 200, 340, 6)
    s.flat(s.mask(ell(C, 118, 24, 27, 0, 180, 20))[0], "#8c1f22")


def a_sniper(s):
    rosette(s, "#2590ee")
    for r, c in ((54, "#ec3f22"), (38, "#fffdf4"), (22, "#ec3f22"), (8, "#fffdf4")):
        s.oval(C, 112, r, r, c, shade=0, light=0, line=0)


def a_poker(s):
    rosette(s, "#12b0a2")
    s.rod([(84, 148), (104, 132)], 36, "#1566cc"); s.blob([(98, 138), (98, 106), (126, 96), (146, 112), (138, 140)], "#f7c49f", warm=True)
    s.paint(s.band([(130, 108), (168, 76)], 20, 17), "#f7c49f", warm=True); s.shape(star_pts(174, 66, 14), "#f8cb50", line=0, light=0)


def a_chaos(s):
    rosette(s, "#8a5bd6")
    for k, (w, y) in enumerate(((46, 74), (38, 92), (28, 110), (19, 127), (10, 144))):
        s.oval(C + (k % 2) * 6 - 3, y, w, 10, ["#7cb9ee", "#2590ee"][k % 2], shade=0, light=0, line=1)
    s.shape(star_pts(84, 130, 14), "#f8cb50", line=0, light=0); s.oval(172, 128, 11, 9, "#ec3f22", line=0)


def a_ninja(s):
    rosette(s, "#1c2c66")
    s.oval(C, 112, 50, 50, "#1c2c66"); s.shape(soft_corners([(82, 96), (174, 96), (174, 124), (82, 124)], None, 10), "#f7c49f", shade=0, light=0, line=0)
    for d in (-1, 1):
        s.dot(C + d * 18, 110, 6, "#1c1226", 8)
    s.shape([(172, 92), (208, 76), (204, 94), (212, 110), (174, 106)], "#ec3f22", light=0)


AWARDS = dict(lamp=a_lamp, laugh=a_laugh, sniper=a_sniper, poker=a_poker, chaos=a_chaos, ninja=a_ninja)


# ------------------------------------------------------------------ role cards 360 x 500 and portraits
def rays(s, cx, cy, c, n=14):
    for i in range(n):
        a = i / n * 2 * np.pi
        s._fill(s.mask([(cx, cy), (cx + np.cos(a) * 900, cy + np.sin(a) * 900), (cx + np.cos(a + 0.2) * 900, cy + np.sin(a + 0.2) * 900)])[0] * (s.sil > .5), c, alpha=0.5, edge=1.2, dry=0.3, mottle=0)


def card(bg, fg):
    s = Sprite(720, 1000, 61, 1.1)
    s.shape(soft_corners([(16, 16), (704, 16), (704, 984), (16, 984)], None, 70), bg, shade=0, light=0)
    full = s.sil > 0.5
    rays(s, 360, 430, fg)
    return s, full


def role(name):
    if name == "hider":
        s, full = card("#1566cc", "#0d4ea3")
        for x, y, r in ((110, 120, 20), (600, 170, 26), (560, 80, 14), (90, 330, 14)):
            s.flat(s.mask(star_pts(x, y, r))[0], "#f8cb50")
        s.oval(360, 900, 300, 46, "#0b3f86", shade=0, light=0, line=0)
        a = kid(s, 360, 900, 2.05, CHAR_HEX[4], replace(FRAMES["shush"], eyes="right"), 4)
        HATS["nightcap"](s, a["x"], a["y"] + 14, 1.9, "front", CHAR_HEX[4])
        plant = Sprite(SP.W * 2, SP.H * 2, 5, 1.1)     # peeking out from behind a plant
        im = s.finish(rim=0)
        q = Sprite(SP.W, SP.H, 71, 0.9); SP.potted_plant(q); p = q.finish(rim=3); p = p.crop(p.getbbox()).resize((430, 520), Image.LANCZOS)
        im.alpha_composite(p.crop((40, 0, 430, 500)), (0, 486))
        q = Sprite(SP.W, SP.H, 72, 0.9); SP.cushion(q); p = q.finish(rim=3); p = p.crop(p.getbbox()).resize((330, 136), Image.LANCZOS)
        im.alpha_composite(p, (376, 806))
        del plant
        return im
    if name == "seeker":
        s, full = card("#f8a52c", "#f8cb50")
        s.oval(360, 910, 280, 44, "#d9791a", shade=0, light=0, line=0)
        a = kid(s, 350, 905, 2.35, CHAR_HEX[0], replace(FRAMES["torch-front-idle"], handR=(104, -150), torch="up", eyes="wide", mouth="grin", handL=(-62, -96)), 0)
        HATS["nightcap"](s, a["x"], a["y"] + 14, 2.2, "front", CHAR_HEX[0])
        return s.finish(rim=0)
    s, full = card("#0e7a70", "#12a596")
    a = kid(s, 360, 860, 2.3, CHAR_HEX[6], FRAMES["ghost-boo"], 6)
    HATS["nightcap"](s, a["x"], a["y"] + 14, 2.1, "front", "#9be8df")
    for x, y in ((120, 160), (600, 220), (110, 700), (620, 740)):
        ghost_shape(s, "#bdf3ec", x, y, 0.5)
        for dx in (-12, 12):
            s.dot(x + dx, y - 14, 6, "#1c1226", 8)
    return s.finish(rim=0)


def portrait(i):
    s = Sprite(384, 384, 80 + i, 1.0)
    bg = ["#1566cc", "#f8cb50", "#12b0a2", "#f58ab0", "#f8a52c", "#8a5bd6", "#ec5a3a", "#2c74d8"][i]
    s.oval(192, 192, 184, 184, bg, shade=0, light=0)
    disc = s.sil.copy()
    rays(s, 192, 260, tint(bg, 0.25), 12)
    f = ["front-idle", "front-laugh", "front-look", "front-idle", "front-talk", "front-laugh", "front-idle", "front-look"][i]
    a = kid(s, 192, 560, 1.75, CHAR_HEX[i], FRAMES[f], i)
    HATS["nightcap"](s, a["x"], a["y"] + 12, 1.62, "front", CHAR_HEX[i])
    s.sil = s.sil * disc
    return s.finish((192, 192), rim=0)


# ------------------------------------------------------------------ particles: white-ish or coloured cells, 64 px
FX = ["puff-a", "puff-b", "puff-c", "star", "spark", "heart", "petal", "leaf", "bubble", "moon", "confetti", "note", "zzz", "bang", "dizzy", "print"]


def fx(name):
    s = Sprite(N, N, 90 + FX.index(name), 1.0)
    if name.startswith("puff"):
        k = "abc".index(name[-1])
        rng = np.random.default_rng(k + 4)
        n = 7
        for i in range(n):
            a = i / n * 2 * np.pi + k
            s.oval(C + np.cos(a) * (40 + k * 12), C + np.sin(a) * (40 + k * 12), rng.uniform(38, 52) - k * 7, rng.uniform(38, 50) - k * 7, "#fffdf4", line=0, shade=0.12, light=0)
        if k < 2:
            s.oval(C, C, 56, 56, "#fffdf4", line=0, shade=0, light=0)
        arc_ink(s, C, C, 30, 28, 20, 250, 7, "#c9bfd6")
        return s.finish((64, 64), rim=0)
    if name == "star": s.shape(star_pts(C, C, 110, 0.1, 0.5), "#f8cb50", light=0.3)
    elif name == "spark": s.shape([(C + np.cos(i * np.pi / 4) * (112 if i % 2 == 0 else 24), C + np.sin(i * np.pi / 4) * (112 if i % 2 == 0 else 24)) for i in range(8)], "#fff0b0", shade=0, light=0)
    elif name == "heart": s.blob([(C, 220), (40, 130), (44, 66), (92, 46), (C, 88), (164, 46), (212, 66), (216, 130)], "#ef3f78", light=0.3)
    elif name == "petal": s.shape(petal(44, 196, -0.8, 210, 46), "#fc9a28", light=0.2); s.ink([(60, 180), (160, 84)], 8, "#c9551a", 0.7)
    elif name == "leaf": s.shape(petal(40, 200, -0.8, 220, 54), "#4fae52", light=0.2); s.ink([(50, 190), (176, 76)], 9, "#1f7a48", 0.8)
    elif name == "bubble":
        s.oval(C, C, 104, 104, "#bfe9ff", shade=0.1, light=0); s.dot(C, C, 84, "#e6f7ff"); arc_ink(s, C, C, 72, 72, 190, 250, 16, "#ffffff")
    elif name == "moon": s.shape(np.vstack([ell(C, C, 106, 106, 45, 315, 40), ell(C + 50, C, 80, 80, 300, 60, 30)]), "#f8cb50", light=0.2)
    elif name == "confetti": s.shape(soft_corners([(60, 70), (206, 50), (196, 200), (50, 190)], None, 14), "#fffdf4", shade=0.12, light=0)
    elif name == "note": s.rod([(150, 60), (150, 180)], 18, "#0a2a60", line=0); s.oval(118, 188, 42, 32, "#0a2a60", line=0); s.rod(curve([(150, 60), (190, 84), (200, 120)]), 18, "#0a2a60", line=0)
    elif name == "zzz":
        for q in ([(60, 64), (192, 64)], [(192, 64), (60, 196)], [(60, 196), (196, 196)]):
            s.rod(q, 34, "#fffdf4", line=0, shade=0)
    elif name == "bang":
        s.shape([(92, 24), (170, 24), (148, 168), (112, 168)], "#ec3415"); s.oval(130, 212, 26, 26, "#ec3415")
    elif name == "dizzy": s.shape(star_pts(C, C, 110, 0.3, 0.5), "#f8cb50"); s.dot(106, 124, 9, "#1c1226", 12); s.dot(148, 124, 9, "#1c1226", 12)
    elif name == "print": s.oval(C, 150, 44, 62, "#bdf3ec", line=0, shade=0); s.oval(C, 62, 30, 26, "#bdf3ec", line=0, shade=0)
    return s.finish((64, 64), rim=5, rim_colour=CREAM if name in ("star", "heart", "bang", "dizzy", "note") else "#ffffff")


if __name__ == "__main__":
    only = sys.argv[1:]
    want = lambda k: not only or k in only
    if want("icons"):
        for n, f in ICONS.items():
            s = Sprite(N, N, abs(hash(n)) % 1000); f(s); sticker(s, n)
        for n, f in EMOTES.items():
            s = Sprite(N, N, 200 + len(n)); f(s); sticker(s, "emote-" + n)
        for n, f in AWARDS.items():
            s = Sprite(N, N, 300 + len(n)); f(s); sticker(s, "award-" + n, 160)
    if want("icons") or want("powers"):
        for n, (f, seed) in POWERS.items():
            s = Sprite(N, N, seed); f(s); sticker(s, n)
    if want("roles"):
        for n in ("hider", "seeker", "ghost"):
            save(role(n), f"role-{n}.webp", quality=84, size=(360, 500))
    if want("portraits"):
        for i in range(8):
            save(portrait(i), f"portrait-{i}.webp", quality=86)
    if want("fx"):
        A = Image.new("RGBA", (64 * 8, 128))
        for i, n in enumerate(FX):
            A.paste(fx(n), ((i % 8) * 64, (i // 8) * 64))
        save(A, "fx.webp", quality=90)
