"""Frame-by-frame animation sheets: public/art/kid-<n>.webp (one per pyjama colour) + client/game/kid-frames.json.

67 drawn poses per kid (kid.FRAMES): six-frame walk cycles front / side / back, with and without torch, blinks, talking,
laughing, the caught beat, dizzy, crouch, jump, cheering, poking, yawning and the ghost. "side" faces right (the client
mirrors it). The JSON also holds where the crown of the head is in every frame, so a hat can ride on it.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from kid import *  # noqa: F401,F403

CELL_W, CELL_H, COLS = 160, 192, 10
SCALE, GROUND = 1.14, 366            # paint pixels (2x the sheet)
NAMES = list(FRAMES)
ROWS = -(-len(NAMES) // COLS)


def sheet(i):
    A = Image.new("RGBA", (CELL_W * COLS, CELL_H * ROWS))
    at = {}
    for n, f in enumerate(NAMES):
        s = Sprite(CELL_W * 2, CELL_H * 2, 4000 + n)
        h = kid(s, CELL_W, GROUND, SCALE, CHAR_HEX[i], FRAMES[f], i)
        A.paste(s.finish((CELL_W, CELL_H)), ((n % COLS) * CELL_W, (n // COLS) * CELL_H))
        at[f] = [n, round(h["x"] / 2, 1), round(h["y"] / 2, 1), round(h["rot"], 1)]
    save(A, f"kid-{i}.webp", quality=74)
    return at


if __name__ == "__main__":
    only = [int(a) for a in sys.argv[1:] if a.isdigit()] or range(8)
    with ProcessPoolExecutor(min(8, os.cpu_count() or 2)) as ex:
        at = list(ex.map(sheet, only))[0]
    with open(os.path.join(ROOT, "client", "game", "kid-frames.json"), "w", encoding="utf8", newline="\n") as f:
        f.write(json.dumps({"cell": [CELL_W, CELL_H], "cols": COLS, "rows": ROWS, "ground": GROUND / 2, "frames": at}, separators=(",", ":")) + "\n")
