"""Rebuild every LIGHTS OUT picture into public/art/ (a few minutes; each script runs in its own process)."""
import os, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__))
env = {**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}
t = time.time()
# logo first: the share card in keyart.py uses it
for batch in (["logo.py", "textures.py", "hats.py"], ["icons.py", "sprites_props.py"], ["keyart.py", "sprites_furniture.py"], ["sprites_kid.py"], ["small_sheets.py"]):
    jobs = [(s, subprocess.Popen([sys.executable, s], cwd=here, env=env)) for s in batch]
    for s, j in jobs:
        if j.wait():
            sys.exit(f"{s} failed")
out = os.path.join(here, "..", "..", "public", "art")
print(f"public/art total: {sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) / 1024 / 1024:.2f} MB, {time.time() - t:.0f}s")
