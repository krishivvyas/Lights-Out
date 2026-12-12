"""Shared helpers for LIGHTS OUT art scripts (storybook watercolour, painted in code).

Uses the claude-drawing watercolour library (numpy + Pillow). Set CLAUDE_DRAWING_LIB to its lib/ folder
if it is not at the default location.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFont

LIB = os.environ.get("CLAUDE_DRAWING_LIB", os.path.expanduser("~/.claude/skills/claude-drawing/lib"))
sys.path.insert(0, LIB)

from watercolor import Watercolor, hexc  # noqa: E402
from core import blob_pts, spline, blur, polygon_mask, text_mask, smoothstep, noise2d  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "art")
os.makedirs(OUT, exist_ok=True)

# palette (see art/STYLE.md)
MIDNIGHT = hexc("#232d66")
MOON_BLUE = hexc("#3a4c9a")
PERIWINKLE = hexc("#8b9bd6")
MOON_CREAM = hexc("#f6ecd2")
LAMP = hexc("#f2a03d")
HONEY = hexc("#f6cf7a")
TORCH = hexc("#d9573f")
SAGE = hexc("#86a883")
GHOST = hexc("#7fd1c7")
INK = hexc("#3b2f3a")
PAPER_HEX = "#fbf8f1"
CHAR_HEX = ["#f2a65a", "#6fb3e0", "#e07a9a", "#8fd18b", "#c49be8", "#f2d35a", "#5ad1c4", "#e8e2d6"]

FONT_DISPLAY = "C:/Windows/Fonts/georgiab.ttf"
FONT_ROUND = "C:/Windows/Fonts/comicbd.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, int(size))
    except OSError:
        return ImageFont.load_default(int(size))


def blob(p, cx, cy, rx, ry, rot=0.0, rough=0.2, soft=3.0, ragged=0.3, n=120):
    return p.shape(blob_pts(cx, cy, rx, ry, rough=rough, n=n, seed=p._seed(), rot=rot), soft=soft, ragged=ragged)


def ellipse(p, cx, cy, rx, ry, soft=1.5):
    d = ((p.XX - cx) / rx) ** 2 + ((p.YY - cy) / ry) ** 2
    return np.clip((1 - d) * min(rx, ry) / (2 * soft), 0, 1)


def poly(p, pts, soft=2.0, ragged=0.15):
    return p.shape(np.asarray(pts, np.float32), soft=soft, ragged=ragged)


def to_rgba(p, cut=0.03):
    """Paint on white paper -> RGBA: colour-to-alpha against the paper tone (subtractive glazes become alpha)."""
    img = np.clip(p.img, 0, 1)
    base = np.clip(p.base, 1e-3, 1)
    t = np.clip(img / base, 0, 1)
    a = 1 - t.min(axis=2)
    a = np.clip((a - cut) / (1 - cut), 0, 1)
    safe = np.maximum(a, 1e-4)[..., None]
    col = np.clip((img - base * (1 - a[..., None])) / safe, 0, 1)
    rgba = np.dstack([col, a])
    return Image.fromarray((rgba * 255).astype(np.uint8), "RGBA")


def to_rgb(p):
    return Image.fromarray((np.clip(p.img, 0, 1) * 255).astype(np.uint8), "RGB")


def save(im, name, quality=86, size=None, lossless=False):
    if size:
        im = im.resize(size, Image.LANCZOS)
    path = os.path.join(OUT, name)
    if name.endswith(".png") or name.endswith(".ico"):
        im.save(path)
    else:
        im.save(path, "WEBP", quality=quality, method=6, lossless=lossless)
    kb = os.path.getsize(path) / 1024
    flag = "  <-- OVER 300KB" if kb > 300 else ""
    print(f"  {name:32s} {im.size[0]}x{im.size[1]}  {kb:6.1f} KB{flag}")
    return path


def make_tileable(arr):
    """Cross-fade an (H, W[, C]) array with its half-rolled copy so opposite edges match."""
    H, W = arr.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    wx = np.minimum(xx, W - 1 - xx) / (W / 2)
    wy = np.minimum(yy, H - 1 - yy) / (H / 2)
    w = np.clip(np.minimum(wx, wy) * 2.2, 0, 1)
    w = w * w * (3 - 2 * w)
    rolled = np.roll(np.roll(arr, H // 2, 0), W // 2, 1)
    if arr.ndim == 3:
        w = w[..., None]
    return arr * w + rolled * (1 - w)


def stroke_line(p, pts, width, colour, strength=0.7):
    p.stroke(np.asarray(pts, np.float32), width, colour, strength=strength, dry=0.1, taper=(0.1, 0.15), jitter=0.15)
