"""Packs the spruce textures for the app. Run after bake-distance.mjs, with Pillow and NumPy installed.

Writes to public/winter:
  spruce-far-colour.webp     distant trees, with their exact coverage as alpha
  spruce-far-normal.webp     their normals, multiplied by that coverage, at 5 bits per channel
  spruce-needles-*.webp      the needle textures shared by both mesh levels, lossless
"""
import zlib
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).parents[2]
SOURCE = ROOT / "assets/winter-clearing/trees/blender"
OUT = ROOT / "public/winter"
# Eight 320 px views of eight 480 px varieties, as in src/graphics/spruces.ts.
WIDTH, HEIGHT = 2560, 3840


def baked(name):
    data = zlib.decompress((SOURCE / f"Spruce-{name}.bin").read_bytes())
    # Stored bottom row first.
    return np.frombuffer(data, np.uint8).reshape(HEIGHT, WIDTH, 4)[::-1]


def save(pixels, name, **options):
    path = OUT / f"spruce-{name}.webp"
    Image.fromarray(pixels).save(path, "WEBP", method=6, **options)
    print(path.name, path.stat().st_size)


colour, normal = baked("colour"), baked("normal")
alpha = colour[..., 3:]
if not np.array_equal(alpha, normal[..., 3:]):
    raise SystemExit("The two bakes do not match. Run bake-distance.mjs again.")
# WebP holds straight alpha. The browser multiplies it back in.
straight = np.clip(np.rint(colour[..., :3] * 255.0 / np.maximum(alpha, 1)), 0, 255).astype(np.uint8)
save(np.dstack([straight, alpha]), "far-colour", quality=90, alpha_quality=100, use_sharp_yuv=True)
step = 255 / 31
save(np.where(alpha > 0, np.rint(np.rint(normal[..., :3] / step) * step), 0).astype(np.uint8), "far-normal", lossless=True, quality=100)
for suffix, name in (("BC", "colour"), ("N", "normal"), ("AO", "shade")):
    save(np.asarray(Image.open(SOURCE / f"Spruce-{suffix}.png")), f"needles-{name}", lossless=True, quality=100, exact=True)
