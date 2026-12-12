"""Round avatar portraits of the night-owl kid in each of the 8 pyjama colours."""
from common import *  # noqa: F401,F403
from kid2d import kid
import numpy as np
from PIL import Image

MOODS = ["smile", "grin", "smile", "sleepy", "smile", "grin", "smile", "smile"]


def portrait(i, colour):
    S = 384
    p = Watercolor(S, S, seed=700 + i, paper_tone=PAPER_HEX)
    p.paper()
    disc = blob(p, S / 2, S / 2, S * 0.47, S * 0.47, rough=0.04, soft=2, ragged=0.15)
    p.glaze(disc, MOON_BLUE, 0.75, edge=0.7, gran=0.7, variation=0.3)
    p.glaze(disc * np.clip(1 - p.YY / S * 1.3, 0, 1), MIDNIGHT, 0.6, edge=0, gran=0.6)
    # little moon + stars behind
    p.lift(ellipse(p, S * 0.78, S * 0.24, 20, 20, 1.2) * disc, 0.9)
    p.glaze(ellipse(p, S * 0.78, S * 0.24, 20, 20, 1.2), HONEY, 0.5)
    for _ in range(7):
        x, y = p.rng.uniform(S * 0.12, S * 0.9), p.rng.uniform(S * 0.1, S * 0.45)
        p.lift(ellipse(p, x, y, 2.6, 2.6, 0.7) * disc, 0.9)
    k = kid(p, S / 2, S * 1.28, S * 1.05, colour, facing=0.15 if i % 2 else -0.15, mood=MOODS[i])
    im = to_rgb(p).convert("RGBA")
    a = np.asarray(im).copy()
    clip = np.clip(disc * 1.3, 0, 1)
    a[..., 3] = (clip * 255).astype(np.uint8)
    return Image.fromarray(a, "RGBA")


if __name__ == "__main__":
    for i, c in enumerate(CHAR_HEX):
        save(portrait(i, c), f"portrait-{i}.webp", quality=84, size=(192, 192))
