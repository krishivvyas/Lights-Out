"""Home-screen key art, layered for parallax: sky (opaque), house + kids (alpha), torch beam (alpha).
Also a flattened 1920x1080, three loading screens and the 1200x630 share card."""
from common import *  # noqa: F401,F403
from kid2d import kid
import numpy as np
from PIL import Image

W, H = 1920, 1080


def sky_layer():
    p = Watercolor(W, H, seed=8101, paper_tone=PAPER_HEX)
    p.paper()
    mx, my, mr = 1480, 250, 120
    moon = ellipse(p, mx, my, mr, mr, 2)
    halo = np.clip(1 - np.hypot(p.XX - mx, p.YY - my) / 520, 0, 1) ** 1.6
    allsky = np.ones((H, W), np.float32)
    # sky: periwinkle, then indigo pooled at the top, kept off the moon and thinned in its halo
    p.glaze(allsky * (1 - moon) * (1 - 0.55 * halo), PERIWINKLE, 0.85, edge=0, gran=0.5, variation=0.3)
    top = np.clip(1.05 - p.YY / (H * 0.9), 0, 1) * (1 - moon) * (1 - 0.8 * halo)
    p.glaze(top, MOON_BLUE, 0.9, edge=0, gran=0.45, bloom=2, variation=0.35)
    p.glaze(top * np.clip(1 - p.YY / (H * 0.55), 0, 1), MIDNIGHT, 0.75, edge=0, gran=0.45, variation=0.3)
    p.glaze(halo * (1 - moon), HONEY, 0.25, edge=0, gran=0.2)
    # moon
    p.glaze(moon, MOON_CREAM, 0.8, edge=0.6, gran=0.3)
    p.glaze(moon * np.clip((p.XX - mx) / mr + 0.3, 0, 1), HONEY, 0.45, edge=0.2, gran=0.4)
    for dx, dy, rr in [(-0.35, -0.2, 0.17), (0.2, 0.25, 0.12), (0.4, -0.3, 0.08)]:
        p.glaze(blob(p, mx + dx * mr, my + dy * mr, rr * mr, rr * mr * 0.85, rough=0.25, soft=2), hexc("#d6b77c"), 0.45, edge=0.8)
    # clouds drifting across
    for cx, cy, w in [(380, 300, 340), (1120, 180, 260), (1760, 470, 300), (720, 520, 220)]:
        c = p.blobs([(cx + dx * w, cy + dy * w * 0.4, w * r, w * r * 0.55) for dx, dy, r in
                     [(-0.5, 0.1, 0.35), (-0.1, -0.15, 0.45), (0.35, 0.05, 0.4), (0.7, 0.15, 0.28)]], soft=12, ragged=0.4)
        p.lift(c, 0.45)
        p.glaze(c * np.clip((p.YY - cy) / 60 + 0.5, 0, 1), PERIWINKLE, 0.35, edge=0.6)
    # stars
    for _ in range(90):
        x, y = p.rng.uniform(0, W), p.rng.uniform(0, H * 0.62)
        if np.hypot(x - mx, y - my) < mr * 1.6:
            continue
        r = p.rng.uniform(1.5, 3.8)
        p.lift(ellipse(p, x, y, r, r, 0.8), 0.95)
    return p


def front_layer():
    p = Watercolor(W, H, seed=8202, paper_tone=PAPER_HEX)
    p.paper()
    alpha = np.zeros((H, W), np.float32)
    # rolling hill
    xs = np.linspace(-50, W + 50, 14)
    ys = 860 + 60 * np.sin(xs / 300) + p.rng.normal(0, 8, len(xs))
    hill = poly(p, list(zip(xs, ys)) + [(W + 50, H + 20), (-50, H + 20)], soft=3, ragged=0.3)
    p.glaze(hill, hexc("#4f6d8f"), 0.9, edge=0.5, gran=0.7, variation=0.35)
    p.glaze(hill * np.clip((p.YY - 860) / 220, 0, 1), MIDNIGHT, 0.7, edge=0, gran=0.6)
    alpha = np.maximum(alpha, hill)

    # the house: body, roof, chimney, porch
    hx0, hx1, hy0, hy1 = 470, 1180, 470, 900
    body = poly(p, [(hx0, hy0), (hx1, hy0), (hx1, hy1), (hx0, hy1)], soft=2)
    roof = poly(p, [(hx0 - 60, hy0 + 10), (825, 215), (hx1 + 60, hy0 + 10)], soft=2)
    chim = poly(p, [(1000, 360), (1065, 360), (1065, 230), (1000, 230)], soft=2)
    p.lift(np.clip(body + roof + chim, 0, 1), 1.0)
    p.glaze(body, hexc("#a98fb8"), 0.85, edge=0.6, gran=0.5, bloom=2, variation=0.35)
    p.glaze(body * np.clip((p.XX - hx0) / (hx1 - hx0), 0, 1), MOON_BLUE, 0.55, edge=0.1, gran=0.6)
    p.glaze(roof, hexc("#5a3f6e"), 0.9, edge=0.7, gran=0.6, variation=0.3)
    p.glaze(roof * np.clip((p.XX - 825) / 400, 0, 1), MIDNIGHT, 0.6, edge=0, gran=0.6)
    for k in range(6):  # shingle rows
        y = 260 + k * 38
        t = (y - 215) / (hy0 + 10 - 215)
        p.line([(825 - (825 - hx0 + 60) * t + 10, y), (825 + (hx1 + 60 - 825) * t - 10, y)], 2.2, MIDNIGHT, 0.4)
    p.glaze(chim, hexc("#8c5a5a"), 0.9, edge=0.6, gran=0.5)
    alpha = np.maximum(alpha, np.clip(body + roof + chim, 0, 1))

    def window(x, y, w, h, lit, curtain=None):
        m = poly(p, [(x, y), (x + w, y), (x + w, y + h), (x, y + h)], soft=1.2, ragged=0.08)
        p.lift(m, 1.0)
        if lit:
            p.glaze(m, HONEY, 0.95, edge=0.5, gran=0.2)
            p.glaze(m * np.clip((p.YY - y) / h, 0, 1), LAMP, 0.6, edge=0.3)
        else:
            p.glaze(m, MIDNIGHT, 0.95, edge=0.5, gran=0.6)
        if curtain:
            for sx in (0, 1):
                cm = poly(p, [(x + sx * w * 0.7, y), (x + w * 0.3 + sx * w * 0.7, y), (x + w * (0.18 + 0.82 * sx) - sx * 2, y + h)], soft=1.2)
                p.glaze(cm, hexc(curtain), 0.85, edge=0.5)
        p.line([(x + w / 2, y), (x + w / 2, y + h)], 5, INK, 0.75)
        p.line([(x, y + h / 2), (x + w, y + h / 2)], 5, INK, 0.75)
        p.line([(x - 6, y + h + 4), (x + w + 6, y + h + 4)], 8, INK, 0.6)
        return m

    window(540, 540, 150, 140, True, "#d9573f")
    window(760, 540, 150, 140, False)
    window(980, 540, 150, 140, True, "#86a883")
    window(760, 300, 130, 110, True)   # attic: the seeker's window
    window(540, 730, 150, 140, False)
    # door with warm keyhole glow
    door = poly(p, [(790, 900), (790, 735), (835, 705), (880, 735), (880, 900)], soft=1.5)
    p.lift(door, 1.0)
    p.glaze(door, hexc("#6b4a33"), 0.9, edge=0.7, gran=0.5)
    p.glaze(ellipse(p, 862, 820, 7, 7, 1), HONEY, 0.9)
    window(980, 730, 150, 140, False)

    # bushes and a garden lamp
    for bx, by, bw in [(430, 905, 120), (1230, 905, 150), (1600, 890, 110), (160, 915, 140)]:
        b = p.blobs([(bx + dx * bw, by + dy * bw, bw * r, bw * r * 0.8) for dx, dy, r in
                     [(-0.4, -0.05, 0.45), (0, -0.25, 0.55), (0.45, -0.05, 0.45)]], soft=3, ragged=0.3)
        p.lift(b, 1.0)
        p.glaze(b, hexc("#3f6b5c"), 0.92, edge=0.7, gran=0.6, variation=0.3)
        p.glaze(b * np.clip((p.XX - bx) / bw, 0, 1), MIDNIGHT, 0.5, edge=0)
        alpha = np.maximum(alpha, b)

    # kids: two hiders peeking, one disguised as a potted plant (eyes give it away), one seeker with a torch
    alpha = np.maximum(alpha, kid(p, 1340, 935, 190, CHAR_HEX[1], facing=-0.4, mood="scared"))
    alpha = np.maximum(alpha, kid(p, 300, 925, 170, CHAR_HEX[2], facing=0.4, mood="grin"))
    # potted plant with eyes
    pot = poly(p, [(1460, 930), (1530, 930), (1520, 990), (1470, 990)], soft=1.5)
    p.lift(pot, 1.0)
    p.glaze(pot, hexc("#d9824a"), 0.9, edge=0.6)
    leaves = p.blobs([(1495 + dx, 900 + dy, 34, 26) for dx, dy in [(-28, 0), (26, -6), (0, -30), (-12, -52), (18, -40)]], soft=2, ragged=0.3)
    p.lift(leaves, 1.0)
    p.glaze(leaves, SAGE, 0.95, edge=0.7, gran=0.5)
    for ex in (1485, 1507):
        p.lift(ellipse(p, ex, 902, 7, 8, 1), 1.0)
        p.glaze(ellipse(p, ex + 1, 904, 3.5, 4.5, 0.8), INK, 1.0)
    alpha = np.maximum(alpha, np.clip(pot + leaves, 0, 1))
    # seeker on the right, torch pointing left
    alpha = np.maximum(alpha, kid(p, 1760, 960, 230, CHAR_HEX[0], facing=-0.5, mood="grin"))
    torch = poly(p, [(1650, 850), (1700, 838), (1706, 862), (1656, 874)], soft=1.2)
    p.lift(torch, 1.0)
    p.glaze(torch, hexc("#c8ccd4"), 0.9, edge=0.6)
    p.glaze(ellipse(p, 1652, 862, 8, 14, 1), HONEY, 0.95)
    alpha = np.maximum(alpha, torch)
    p.splatter(MIDNIGHT, n=40, box=(0, 860, W, H), size=(1.5, 5), strength=0.6)
    return p, alpha


def beam_rgba():
    """warm torch cone from the seeker's lamp, sweeping left over the garden"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ox, oy = 1650, 862
    ang = np.arctan2(yy - oy, xx - ox)
    target = np.arctan2(900 - oy, 1250 - ox)
    da = np.abs(np.angle(np.exp(1j * (ang - target))))
    d = np.hypot(xx - ox, yy - oy)
    cone = np.clip(1 - da / 0.26, 0, 1) ** 1.2 * np.clip(1 - d / 820, 0, 1) ** 0.8 * np.clip(d / 40, 0, 1)
    rng = np.random.default_rng(3)
    n = np.asarray(Image.fromarray((rng.random((H // 8, W // 8)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
    a = np.clip(cone * (0.75 + 0.25 * n) * 0.8, 0, 1)
    rgb = np.ones((H, W, 3), np.float32) * HONEY
    return Image.fromarray((np.dstack([rgb, a]) * 255).astype(np.uint8), "RGBA")


def text_over(img, lines, y, size=46, colour=(246, 236, 210)):
    from PIL import ImageDraw
    d = ImageDraw.Draw(img)
    f = font(FONT_ROUND, size)
    for i, s in enumerate(lines):
        d.text((img.size[0] / 2 + 3, y + i * size * 1.3 + 3), s, font=f, fill=(20, 24, 60), anchor="ms")
        d.text((img.size[0] / 2, y + i * size * 1.3), s, font=f, fill=colour, anchor="ms")


TIPS = [
    "Hiders: stand still. Real props don't wobble.",
    "Seekers: listen. Giggles carry in the dark.",
    "A prop in the wrong room is a prop to poke.",
    "Caught? Become a ghost and BOO the seeker.",
    "Batteries hide in the house. Keep your torch alive.",
]

if __name__ == "__main__":
    sky = to_rgb(sky_layer())
    fp, fa = front_layer()
    front = to_rgb(fp).convert("RGBA")
    arr = np.asarray(front).copy()
    arr[..., 3] = (np.clip(fa * 1.2, 0, 1) * 255).astype(np.uint8)
    front = Image.fromarray(arr, "RGBA")
    beam = beam_rgba()
    save(sky, "key-sky.webp", quality=78, size=(1600, 900))
    save(front, "key-front.webp", quality=82, size=(1600, 900))
    save(beam, "key-beam.webp", quality=70, size=(960, 540))
    flat = sky.convert("RGBA")
    flat.alpha_composite(front)
    flat.alpha_composite(beam)
    save(flat.convert("RGB"), "key-art.webp", quality=80, size=(1600, 900))
    logo = Image.open(os.path.join(OUT, "logo.webp"))
    # loading screens: crops of the key art with a tip
    for i, (cx, cy) in enumerate([(700, 560), (1300, 620), (960, 540)]):
        w, h = 1280, 720
        box = (int(np.clip(cx - w / 2, 0, W - w)), int(np.clip(cy - h / 2, 0, H - h)))
        im = flat.crop((box[0], box[1], box[0] + w, box[1] + h)).convert("RGB")
        text_over(im, [TIPS[i]], h - 60, 42)
        save(im, f"loading-{i}.webp", quality=76)
    # share card 1200x630
    card = flat.resize((1200, 675), Image.LANCZOS).crop((0, 20, 1200, 650)).convert("RGBA")
    lg = logo.resize((760, int(760 * logo.size[1] / logo.size[0])), Image.LANCZOS)
    card.alpha_composite(lg, ((1200 - lg.size[0]) // 2, 40))
    c2 = card.convert("RGB")
    text_over(c2, ["Join my house — tap the link to play!"], 600, 38)
    save(c2, "share-card.webp", quality=82)
    c2.save(os.path.join(OUT, "share-card.png"))
