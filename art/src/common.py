"""Shared helpers for LIGHTS OUT art scripts (grainy picture book, painted in code).

Uses the claude-drawing GrainBook library (numpy + Pillow). Set CLAUDE_DRAWING_LIB to its lib/ folder
if it is not at the default location.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFont

LIB = os.environ.get("CLAUDE_DRAWING_LIB", os.path.expanduser("~/.claude/skills/claude-drawing/lib"))
sys.path.insert(0, LIB)

from grainbook import GrainBook, Region, hexc  # noqa: E402
from core import blob_pts, spline, blur, polygon_mask, text_mask, smoothstep, noise2d  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "art")
os.makedirs(OUT, exist_ok=True)

# palette (see art/STYLE.md)
NIGHT = hexc("#0a1f4d")
MIDNIGHT = hexc("#0a2a60")
MOON_BLUE = hexc("#0763bd")
PERIWINKLE = hexc("#7cb9ee")
MOON_CREAM = hexc("#fbf0d6")
LAMP = hexc("#fc9a28")
HONEY = hexc("#f8cb50")
TORCH = hexc("#ec3415")
SAGE = hexc("#457a3a")
GHOST = hexc("#8fe3da")
INK = hexc("#2a1c2e")
PAPER_HEX = "#f1e2c6"
CHAR_HEX = ["#f58a25", "#2f86e6", "#ef5d8c", "#48a857", "#8a5bd6", "#f3c02c", "#12b0a2", "#f6ead0"]

FONT_DISPLAY = "C:/Windows/Fonts/georgiab.ttf"
FONT_ROUND = "C:/Windows/Fonts/comicbd.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, int(size))
    except OSError:
        return ImageFont.load_default(int(size))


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
