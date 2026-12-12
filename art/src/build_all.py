"""Rebuild every LIGHTS OUT art asset into public/art/ (about 8 minutes)."""
import runpy, os, time
here = os.path.dirname(os.path.abspath(__file__))
os.chdir(here)
for script in ["logo.py", "textures.py", "portraits.py", "icons.py", "keyart.py", "sprites_kid.py", "sprites_props.py", "sprites_furniture.py"]:
    t = time.time()
    print(f"== {script}")
    runpy.run_path(os.path.join(here, script), run_name="__main__")
    print(f"   ({time.time() - t:.1f}s)")
total = sum(os.path.getsize(os.path.join(here, "..", "..", "public", "art", f)) for f in os.listdir(os.path.join(here, "..", "..", "public", "art")))
print(f"public/art total: {total / 1024 / 1024:.2f} MB")
