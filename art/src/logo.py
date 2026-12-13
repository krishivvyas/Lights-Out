"""The wordmark: fat hand-cut letters (our own shapes, no font), and the app icons.

public/art/logo-letters.webp holds the nine letters in equal cells, so the home screen can drop and flicker them one by
one; logo.webp / logo-small.webp are the assembled two-line and one-line versions.
"""
from grain import *  # noqa: F401,F403

CELL = 260          # paint pixels per letter cell
LETTERS = "LIGHTSOUT"
COLS = ["#f8cb50", "#fbf0d6", "#ef5d8c", "#f8cb50", "#7cb9ee", "#fbf0d6", "#f8cb50", "#ec3f22", "#ec3f22"]
TILT = [-5, 4, -3, 3, -4, 6, 0, 4, -5]
WIDTH = {"!": 0.44, "B": 0.82, "N": 0.86, "K": 0.82, "C": 0.86, "A": 0.88, "E": 0.8, "D": 0.86}
WIDTH.update(L=0.72, I=0.42, G=0.9, H=0.86, T=0.82, S=0.8, O=0.98, U=0.86)


def strokes(ch):
    """letter skeletons on a 0..1 box (x to the right, y down)"""
    return dict(
        L=[[(.26, .16), (.24, .82)], [(.24, .82), (.74, .80)]],
        I=[[(.5, .16), (.5, .84)]],
        G=[curve([(.78, .28), (.56, .15), (.28, .28), (.2, .52), (.3, .76), (.56, .84), (.78, .72), (.79, .55)]), [(.79, .55), (.56, .55)]],
        H=[[(.22, .16), (.22, .84)], [(.78, .16), (.78, .84)], [(.22, .5), (.78, .5)]],
        T=[[(.16, .19), (.84, .17)], [(.5, .18), (.5, .84)]],
        S=[curve([(.76, .27), (.54, .15), (.28, .24), (.3, .43), (.52, .5), (.74, .6), (.74, .77), (.48, .85), (.22, .74)])],
        B=[[(.26, .16), (.26, .84)], curve([(.26, .17), (.56, .16), (.68, .31), (.54, .46), (.28, .48)]), curve([(.28, .48), (.62, .5), (.76, .66), (.6, .83), (.26, .84)])],
        N=[[(.22, .84), (.22, .16)], [(.22, .17), (.78, .83)], [(.78, .84), (.78, .16)]],
        K=[[(.24, .16), (.24, .84)], [(.76, .17), (.28, .54)], [(.42, .46), (.78, .83)]],
        C=[curve([(.78, .28), (.56, .15), (.28, .28), (.2, .52), (.3, .76), (.56, .85), (.78, .73)])],
        A=[[(.2, .84), (.5, .16)], [(.5, .16), (.8, .84)], [(.32, .62), (.68, .62)]],
        E=[[(.28, .16), (.28, .84)], [(.28, .17), (.76, .16)], [(.28, .5), (.68, .49)], [(.28, .83), (.78, .82)]],
        D=[[(.26, .16), (.26, .84)], curve([(.26, .17), (.6, .2), (.8, .5), (.6, .8), (.26, .83)])],
        U=[curve([(.22, .16), (.2, .52), (.28, .77), (.5, .85), (.72, .77), (.8, .52), (.78, .16)])],
    )[ch]


def letter(i, ch=None, c=None, tilt=None, eyes=True):
    ch, c, rot = ch or LETTERS[i % 9], c or COLS[i % 9], np.radians(TILT[i % 9] if tilt is None else tilt)
    s = Sprite(CELL, CELL, 300 + i, 0.9)
    m0 = CELL / 2

    def at(P):
        P = (np.asarray(P, np.float32) - 0.5) * CELL * 0.86
        return np.stack([P[:, 0] * np.cos(rot) - P[:, 1] * np.sin(rot) + m0, P[:, 0] * np.sin(rot) + P[:, 1] * np.cos(rot) + m0], 1)

    if ch == "O" and eyes:                       # the O is a wide-awake moon peeking out of the dark
        s.oval(m0 + 7, m0 + 11, 104, 104, "#0a1f4d", shade=0, light=0)
        s.oval(m0, m0, 104, 104, "#f8cb50")
        s.oval(m0, m0, 78, 78, "#0a2a60", shade=0, light=0)
        for dx in (-29, 29):
            s.oval(m0 + dx, m0 - 2, 25, 30, "#fff8ea", line=0, shade=0)
            s.dot(m0 + dx - 4, m0 + 2, 14, "#1c1226", 18)
            s.dot(m0 + dx - 9, m0 - 6, 5, "#ffffff")
        return s.finish(rim=4)
    m = np.zeros((CELL, CELL), np.float32)
    if ch == "!":
        m = np.maximum(s.mask(at([(.36, .12), (.64, .12), (.58, .6), (.42, .6)]))[0], s.mask(ell(*at([(.5, .78)])[0], 27, 27))[0])
    elif ch == "O":
        m = s.band(at(ell(.5, .5, .31, .34)), 54)
    else:
        for q in strokes(ch):
            m = np.maximum(m, s.band(at(q), 54))
    s.paint(s.shift(m, 7, 11), "#0a1f4d", shade=0, light=0)
    s.paint(m, c, shade=0.34, light=0.3)
    return s.finish(rim=4)


def line(ims, word, tight=0.8):
    """assemble letters into one line (paint pixels)"""
    xs, x = [], 0
    for i, ch in word:
        w = WIDTH[ch] * CELL
        xs.append(x + w / 2 - CELL / 2)
        x += w * tight + 22
    A = Image.new("RGBA", (int(x + CELL * 0.4), CELL + 24))
    for (i, _), px in zip(word, xs):
        A.alpha_composite(ims[i], (max(0, int(px + CELL * 0.12)), 12 + (-8 if i % 2 else 6)))
    return A.crop(A.getbbox())


def word(text, cols, name, w):
    """a comic word sticker (BONK! BOO! CAUGHT!) in the same cut-out letters"""
    ims = [letter(i, ch, cols[i % len(cols)], (-9, 6, -4, 8, -7, 5, -8)[i % 7], False) for i, ch in enumerate(text)]
    im = line(ims, list(enumerate(text)), 0.74)
    save(im, name, quality=86, size=(w, int(w * im.height / im.width)))


def app_icon(size=512):
    s = Sprite(size, size, 77, 1.1)
    s.shape(soft_corners([(0, 0), (size, 0), (size, size), (0, size)], None, 110), "#0763bd", shade=0, light=0)
    full = (s.sil > 0.5).astype(np.float32)
    s.flat(full * (s.YY < 230 + 20 * np.sin(s.XX / 60)), "#0a2a60", edge=1.5)
    s.flat(full * s.mask([(256, 270), (560, 330), (560, 560), (330, 560)])[0], "#f8cb50", 0.8, edge=1.5)
    for x, y, r in ((80, 90, 12), (420, 80, 14), (340, 50, 8), (60, 240, 9)):
        s.flat(s.mask(star_pts(x, y, r))[0], "#fff8ea")
    c = size / 2
    s.oval(c, c + 20, 178, 178, "#f8cb50", shade=0.2); s.oval(c, c + 20, 136, 136, "#0a1f4d", shade=0, light=0, line=0)
    for dx in (-50, 50):
        s.oval(c + dx, c + 14, 43, 54, "#fff8ea", line=0, shade=0); s.dot(c + dx - 6, c + 22, 25, "#1c1226", 32); s.dot(c + dx - 15, c + 8, 9, "#ffffff")
    return s.finish(rim=0)


if __name__ == "__main__":
    word("BONK!", ["#f8cb50", "#fc9a28"], "word-bonk.webp", 384)
    word("BOO!", ["#9be8df", "#dffaf5"], "word-boo.webp", 320)
    word("CAUGHT!", ["#ec3f22", "#f8cb50"], "word-caught.webp", 640)
    word("HIDE!", ["#f8cb50", "#fbf0d6", "#ef5d8c", "#7cb9ee"], "word-hide.webp", 480)
    word("SEEK!", ["#ec3f22", "#fbf0d6"], "word-seek.webp", 480)
    ims = [letter(i) for i in range(9)]
    A = Image.new("RGBA", (CELL * 9, CELL))
    for i, im in enumerate(ims):
        A.paste(im, (i * CELL, 0))
    save(A, "logo-letters.webp", quality=88, size=(150 * 9, 150))
    idx = list(enumerate(LETTERS))
    a, b = line(ims, idx[:6]), line(ims, idx[6:])
    L = Image.new("RGBA", (a.width, a.height + int(b.height * 0.86)))
    L.alpha_composite(a, (0, 0)); L.alpha_composite(b, ((a.width - b.width) // 2, int(a.height * 0.86)))
    save(L, "logo.webp", quality=88, size=(760, int(760 * L.height / L.width)))
    one = Image.new("RGBA", (a.width + b.width + 70, max(a.height, b.height)))
    one.alpha_composite(a, (0, 0)); one.alpha_composite(b, (a.width + 70, 0))
    save(one, "logo-small.webp", quality=86, size=(600, int(600 * one.height / one.width)))
    ic = app_icon()
    save(ic.quantize(128), "icon-512.png"); save(ic, "icon-192.png", size=(192, 192)); save(ic, "favicon.png", size=(64, 64))
    ic.resize((64, 64), Image.LANCZOS).save(os.path.join(ROOT, "public", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
