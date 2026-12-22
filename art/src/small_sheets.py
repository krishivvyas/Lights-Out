"""Half-size copies of the kid sprite sheets for phones (kid-N.webp -> kid-N-s.webp).
A full sheet is 1600x1344 (8.6 MB in memory once decoded); phones draw the kid ~100 px tall, so half is plenty.
Run after sprites_kid.py:  python art/src/small_sheets.py"""
from pathlib import Path
from PIL import Image

ART = Path(__file__).resolve().parents[2] / "public" / "art"
for n in range(8):
    src = Image.open(ART / f"kid-{n}.webp").convert("RGBA")
    # Pillow resizes RGBA with premultiplied alpha, so the cut-out edges stay clean
    small = src.resize((src.width // 2, src.height // 2), Image.LANCZOS)
    small.save(ART / f"kid-{n}-s.webp", "WEBP", quality=82, method=6)
    print(f"kid-{n}-s.webp", small.size, (ART / f"kid-{n}-s.webp").stat().st_size // 1024, "KB")
