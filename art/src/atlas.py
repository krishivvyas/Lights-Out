"""Shelf-pack trimmed sprites into one atlas and record where they are (client/game/<name>.json)."""
import json
from painter import *  # noqa: F401,F403

GAME = os.path.join(ROOT, "client", "game")


def trim(im):
    box = im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    return im.crop(box), box


def pack(items, width, pad=4):
    """items: {name: RGBA} -> (atlas, {name: (x, y, w, h)})"""
    order = sorted(items, key=lambda k: -items[k].size[1])
    x = y = pad
    row = 0
    at = {}
    for k in order:
        w, h = items[k].size
        if x + w + pad > width:
            x, y, row = pad, y + row + pad, 0
        at[k] = (x, y, w, h)
        x += w + pad
        row = max(row, h)
    H = y + row + pad
    A = Image.new("RGBA", (width, H), (237, 227, 204, 0))
    for k, (x, y, w, h) in at.items():
        A.paste(items[k], (x, y))
    return A, at


def write_meta(name, size, entries):
    path = os.path.join(GAME, name + ".json")
    with open(path, "w", encoding="utf8", newline="\n") as f:
        f.write(json.dumps({"size": list(size), "sprites": entries}, indent=0, separators=(",", ":")) + "\n")
    print("  wrote", os.path.relpath(path, ROOT))
